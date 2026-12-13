import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer, preview } from 'vite'
import generate from '../netlify/functions/generate-review.mts'
import reviews from '../netlify/functions/reviews.mts'
import { openStore, closeStore, configureLocalStore } from '../server/store.ts'
import { connectEmbedded } from '../server/local-postgres.ts'

// Serve exactly the deployed handlers, including DB initialization and GitHub requests.
function apiMiddleware(request, response, next) {
  const url = new URL(request.url, 'http://127.0.0.1')
  const route = url.pathname.replace(/^\/\.netlify\/functions\//, '/api/')
  const handler = route === '/api/reviews' ? reviews : route === '/api/generate-review' ? generate : undefined
  if (!handler) return next()
  async function respond() {
    const chunks = []
    for await (const chunk of request) chunks.push(chunk)
    const init = { method: request.method, headers: request.headers }
    if (request.method !== 'GET' && request.method !== 'HEAD') init.body = Buffer.concat(chunks)
    const result = await handler(new Request(url, init))
    response.writeHead(result.status, Object.fromEntries(result.headers))
    response.end(Buffer.from(await result.arrayBuffer()))
  }
  respond().catch(() => {
    if (!response.headersSent) response.writeHead(500, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ error: 'The local press could not complete this request.' }))
  })
}

async function run() {
  process.env.SHIPLOG_LOCAL = '1'
  process.env.NODE_ENV ??= 'development'
  configureLocalStore(connectEmbedded)
  const dbUrl = process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL
  await openStore(dbUrl)
  const port = Number(process.env.PORT ?? 5173)
  const options = { host: '127.0.0.1', port, strictPort: true }
  const plugin = {
    name: 'shiplog-local-functions',
    configureServer(server) { server.middlewares.use(apiMiddleware) },
    configurePreviewServer(server) { server.middlewares.use(apiMiddleware) },
  }
  let vite
  let closing
  function stop() {
    if (!closing) closing = (async () => {
      try {
        if (vite) await vite.close()
      } finally {
        await closeStore()
        if (process.connected) process.disconnect()
      }
    })()
    return closing
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  process.on('message', message => { if (message === 'shutdown') void stop() })
  process.once('disconnect', stop)
  try {
    if (process.env.SHIPLOG_PREVIEW === '1') {
      vite = await preview({ configFile: false, plugins: [plugin], preview: options })
    } else {
      vite = await createServer({ configFile: false, plugins: [plugin], server: options })
      await vite.listen()
    }
    const address = vite.httpServer.address()
    const url = 'http://127.0.0.1:' + address.port
    console.log('ShipLog local press at ' + url)
    process.send?.({ url, pid: process.pid })
  } catch (error) {
    await stop()
    throw error
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await run()
}
