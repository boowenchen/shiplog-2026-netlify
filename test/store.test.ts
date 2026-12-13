import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { neonConfig } from '@neondatabase/serverless'
import reviews from '../netlify/functions/reviews.mts'
import type { Review } from '../shared/model.ts'
import { sampleReviews } from '../server/samples.ts'
import { closeStore, openStore, configureLocalStore } from '../server/store.ts'
import { connectEmbedded } from '../server/local-postgres.ts'

const envNames = [
  'SHIPLOG_LOCAL', 'SHIPLOG_DATA_DIR', 'NETLIFY_DB_URL', 'NETLIFY_DATABASE_URL', 'DATABASE_URL',
  'NETLIFY_DB_DRIVER', 'NETLIFY', 'NETLIFY_DEV', 'CONTEXT', 'NODE_ENV', 'AWS_LAMBDA_FUNCTION_NAME',
]
const endpoint = 'http://localhost/api/reviews'

function newEdition(slug: string): Review {
  const review = structuredClone(sampleReviews[0])
  review.slug = slug
  review.narrative.source = 'offline'
  review.createdAt = '2026-12-10T12:00:00.000Z'
  return review
}

function applauseRequest(slug: string) {
  return new Request(endpoint, { method: 'POST', body: JSON.stringify({ action: 'applaud', slug }) })
}

describe('PostgreSQL yearbook archive and public review routes', () => {
  const original = new Map<string, string | undefined>()
  let dataDir = ''

  before(async () => {
    configureLocalStore(connectEmbedded)
    for (const name of envNames) {
      original.set(name, process.env[name])
      delete process.env[name]
    }
    dataDir = await mkdtemp(join(tmpdir(), 'shiplog-store-test-'))
    process.env.SHIPLOG_LOCAL = '1'
    process.env.SHIPLOG_DATA_DIR = dataDir
  })
  after(async () => {
    try {
      await closeStore()
      if (dirname(resolve(dataDir)) === resolve(tmpdir()) && basename(dataDir).startsWith('shiplog-store-test-')) {
        await rm(dataDir, { recursive: true, force: true })
      }
    } finally {
      for (const [name, value] of original) {
        if (value === undefined) delete process.env[name]
        else process.env[name] = value
      }
    }
  })

  it('initializes once on simultaneous first requests and returns three complete editorial editions', async () => {
    const [first, concurrent] = await Promise.all([openStore(), openStore()])
    assert.equal(first, concurrent)
    const list = await first.list()
    assert.deepEqual(list, sampleReviews)
    for (const review of list) {
      assert.equal(review.narrative.source, 'sample')
      assert.equal(review.narrative.chapters.length, 4)
      assert.equal(review.narrative.signals.length, 3)
      assert.equal(review.stats.months.length, 12)
      assert.equal(review.stats.stars, review.stats.repos.reduce((n, r) => n + r.stars, 0))
      assert.equal(review.stats.repoCount, review.stats.languages.reduce((n, lang) => n + lang.count, 0))
    }
  })

  it('round-trips the full edition and refuses to overwrite a permanent slug', async () => {
    const store = await openStore()
    const edition = newEdition('durable-print')
    edition.displayName = "Eli's index & notes"
    assert.deepEqual(await store.create(edition), edition)
    await assert.rejects(store.create({ ...edition, displayName: 'replacement' }), { code: '23505' })
    assert.deepEqual(await store.get(edition.slug), edition)
    assert.equal(await store.get("x' OR 1=1 --"), null)
  })

  it('adds every concurrent applause atomically and reports an unknown slug', async () => {
    const store = await openStore()
    const edition = await store.create(newEdition('applause-test'))
    const results = await Promise.all(Array.from({ length: 8 }, () => store.applaud(edition.slug)))
    assert.deepEqual(results.sort((a, b) => Number(a) - Number(b)), [1, 2, 3, 4, 5, 6, 7, 8])
    assert.equal((await store.get(edition.slug))?.applauseCount, 8)
    assert.equal(await store.applaud('unknown-edition'), null)
  })

  it('preserves new editions and sample applause when the database closes and reopens', async () => {
    const store = await openStore()
    const edition = await store.create(newEdition('restart-test'))
    const count = await store.applaud(sampleReviews[0].slug)
    await closeStore()
    const reopened = await openStore()
    assert.deepEqual(await reopened.get(edition.slug), edition)
    assert.equal((await reopened.get(sampleReviews[0].slug))?.applauseCount, count)
    assert.equal((await reopened.list()).filter(r => r.narrative.source === 'sample').length, 3)
  })

  it('lists editions, resolves permalink slugs and persists a vote through the public API', async () => {
    const gallery = await reviews(new Request(endpoint))
    assert.equal(gallery.status, 200)
    const listed = (await gallery.json()).reviews as Review[]
    const edition = listed.find(review => review.slug === 'orbital-architect')!
    const vote = await reviews(applauseRequest(edition.slug))
    assert.equal(vote.status, 200)
    assert.deepEqual(await vote.json(), { applauseCount: edition.applauseCount + 1 })
    const detail = await reviews(new Request(`${endpoint}?slug=${edition.slug}`))
    assert.equal(detail.status, 200)
    assert.equal((await detail.json()).review.applauseCount, edition.applauseCount + 1)
  })

  it('returns 404 for unknown permalinks and votes without inserting a row', async () => {
    assert.equal((await reviews(new Request(endpoint + '?slug=never-printed'))).status, 404)
    assert.equal((await reviews(applauseRequest('never-printed'))).status, 404)
    assert.equal(await (await openStore()).get('never-printed'), null)
  })

  it('rejects invalid slugs, malformed requests and unsupported methods', async () => {
    for (const invalid of ['?slug=', '?slug=%2Funsafe', '?slug=two&slug=names']) {
      assert.equal((await reviews(new Request(endpoint + invalid))).status, 400)
    }
    for (const body of ['{', 'null', '{"action":"reset","slug":"orbital-architect"}']) {
      assert.equal((await reviews(new Request(endpoint, { method: 'POST', body }))).status, 400)
    }
    const response = await reviews(new Request(endpoint, { method: 'DELETE' }))
    assert.equal(response.status, 405)
    assert.equal(response.headers.get('Allow'), 'GET, POST')
  })

  it('requires a configured database on Netlify even when a local preview flag is present', async () => {
    process.env.CONTEXT = 'production'
    try {
      await assert.rejects(openStore(), /Netlify Database is not configured/)
      assert.equal((await reviews(new Request(endpoint))).status, 503)
    } finally {
      delete process.env.CONTEXT
    }
  })

  it('sends native Neon parameterized SQL to the Netlify serverless transport', async () => {
    // This transport contract uses a fictional connection and a local fetch spy.
    // The tests above execute the same statements on PostgreSQL.
    await closeStore()
    const savedFetch = neonConfig.fetchFunction
    const sent: { query?: string; params?: string[]; queries?: { query: string }[] }[] = []
    const connection = 'postgresql://test:fiction@ep-archive.us-east-2.aws.neon.tech/yearbook'
    neonConfig.fetchFunction = async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body))
      sent.push(body)
      const empty = { command: '', rowCount: 0, fields: [], rows: [] }
      return Response.json(body.queries ? { results: body.queries.map(() => empty) } : {
        command: 'UPDATE', rowCount: 1, fields: [{ name: 'applause_count', dataTypeID: 23 }], rows: [['4']],
      })
    }
    process.env.NETLIFY_DB_DRIVER = 'serverless'
    process.env.NETLIFY_DB_URL = connection
    process.env.NETLIFY_DATABASE_URL = 'unused'
    process.env.DATABASE_URL = 'unused'
    try {
      const response = await reviews(applauseRequest('ink'))
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { applauseCount: 4 })
      assert.ok(sent[0].queries?.some(s => s.query.includes('CREATE TABLE IF NOT EXISTS year_reviews')))
      assert.match(sent[1].query!, /applause_count = applause_count \+ 1 WHERE slug = \$1/)
      assert.deepEqual(sent[1].params, ['ink'])
    } finally {
      await closeStore()
      neonConfig.fetchFunction = savedFetch
      delete process.env.NETLIFY_DB_DRIVER
      delete process.env.NETLIFY_DB_URL
      delete process.env.NETLIFY_DATABASE_URL
      delete process.env.DATABASE_URL
    }
  })
})
