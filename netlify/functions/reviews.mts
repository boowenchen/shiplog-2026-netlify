import { openStore } from '../../server/store.ts'

const validSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 140 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)

function json(value: unknown, status = 200, extraHeaders?: Record<string, string>) {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...extraHeaders } })
}

export default async function reviews(request: Request): Promise<Response> {
  const url = process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL
  try {
    if (request.method === 'GET') {
      const slugs = new URL(request.url).searchParams.getAll('slug')
      if (slugs.length && (slugs.length !== 1 || !validSlug(slugs[0]))) {
        return json({ error: 'This yearbook link is invalid.' }, 400)
      }
      const store = await openStore(url)
      if (!slugs.length) return json({ reviews: await store.list() })
      const review = await store.get(slugs[0])
      return review ? json({ review }) : json({ error: 'This yearbook could not be found.' }, 404)
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => null)
      if (body?.action !== 'applaud' || !validSlug(body.slug)) {
        return json({ error: 'Choose a valid yearbook to applaud.' }, 400)
      }
      const count = await (await openStore(url)).applaud(body.slug)
      return count === null ? json({ error: 'This yearbook could not be found.' }, 404) : json({ applauseCount: count })
    }
    return json({ error: 'This method is unavailable.' }, 405, { Allow: 'GET, POST' })
  } catch {
    return json({ error: 'The yearbook archive is temporarily unavailable. Please try again.' }, 503)
  }
}
