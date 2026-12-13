import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { handleGenerate, writeEdition } from '../netlify/functions/generate-review.mts'
import { aggregateStats, fetchActivity, type Activity, type GitHubCommit, type GitHubRepo } from '../server/github.ts'
import { editorEvidence, offlineNarrative, parseGatewayNarrative } from '../server/narrative.ts'
import type { Review } from '../shared/model.ts'

function repo(name: string, changes: Partial<GitHubRepo> = {}): GitHubRepo {
  return {
    name, full_name: 'AtlasMaker/' + name, private: false, fork: false,
    created_at: '2025-06-01T12:00:00Z', pushed_at: '2026-08-01T12:00:00Z',
    stargazers_count: 8, language: 'Rust', description: 'A public field instrument.', ...changes,
  }
}

function commit(sha: string, date: string, fullName = 'AtlasMaker/tidepress', privateRepo = false): GitHubCommit {
  return { sha, commit: { author: { date } }, repository: { full_name: fullName, private: privateRepo } }
}

const activity: Activity = {
  handle: 'AtlasMaker', displayName: 'Atlas Maker',
  stats: aggregateStats([repo('tidepress')], {
    items: [commit('tidal1', '2026-06-10T08:00:00Z')], note: 'Indexed public commits.',
  }),
}
const notes = { ship: 'A ferry timetable', read: 'The Living Mountain', learned: 'Measure tidal drift' }
const local = { SHIPLOG_LOCAL: '1' }
const configured = { OPENAI_API_KEY: randomUUID(), OPENAI_BASE_URL: 'https://mock.invalid/v1' }

function submission(data: unknown) {
  return new Request('http://localhost/api/generate-review', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
}

test('2026 aggregation uses UTC boundaries, public original repos and distinct authored SHAs', () => {
  const records = [
    repo('tidepress', { pushed_at: '2027-01-10T00:00:00Z' }),
    repo('tidepress', { pushed_at: '2027-01-10T00:00:00Z' }),
    repo('shore', { language: 'Go', stargazers_count: 4 }),
    repo('paper', { language: null, stargazers_count: 0, created_at: '2026-12-31T23:59:59Z', pushed_at: null }),
    repo('archive', { pushed_at: '2025-12-31T23:59:59Z' }),
    repo('next-year', { pushed_at: '2027-01-01T00:00:00Z' }),
    repo('fork', { fork: true, stargazers_count: 500 }),
    repo('private', { private: true, stargazers_count: 800 }),
  ]
  const resolved = aggregateStats(records, { note: 'Public commits.', items: [
    commit('jan', '2025-12-31T23:45:00-01:00'),
    commit('jan', '2025-12-31T23:45:00-01:00', 'someone/fork'),
    commit('dec', '2026-12-31T23:59:59Z', 'external/project'),
    commit('after', '2026-12-31T23:45:00-01:00'),
    commit('before', '2025-12-31T23:59:59Z'),
    commit('hidden', '2026-02-01T00:00:00Z', 'hidden/secret', true),
  ] })
  assert.equal(resolved.repoCount, 3)
  assert.equal(resolved.stars, 12)
  assert.deepEqual(resolved.repos.map(item => item.name), ['tidepress', 'shore', 'paper'])
  assert.deepEqual(resolved.languages, [{ name: 'Go', count: 1 }, { name: 'Rust', count: 1 }])
  assert.deepEqual(resolved.months, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
  assert.match(resolved.scopeNote, /Stars are current totals/)
})

test('commit search unavailability produces separately labeled real repository marks', () => {
  const resolved = aggregateStats([
    repo('one', { created_at: '2026-02-01T00:00:00Z', pushed_at: '2026-02-10T00:00:00Z' }),
    repo('two', { created_at: '2026-01-01T00:00:00Z', pushed_at: '2026-02-10T00:00:00Z' }),
  ], null, true)
  assert.deepEqual(resolved.months.slice(0, 3), [1, 2, 0])
  assert.equal(resolved.velocityLabel, 'Repository activity marks')
  assert.match(resolved.scopeNote, /Commit search was unavailable/)
  assert.match(resolved.scopeNote, /latest 300/)
})

test('contribution references count the sampled author once per SHA, prefer the upstream repo and keep five names', () => {
  const mirrored = commit('first', '2026-06-01T12:00:00Z', 'forks/mirror')
  mirrored.repository.fork = true
  const upstream = commit('first', '2026-06-01T12:00:00Z', 'Harbor/Tide')
  upstream.repository.fork = false
  const second = commit('second', '2026-07-01T12:00:00Z', 'harbor/tide')
  second.author = { login: 'atlasmaker' }
  const unrelated = commit('other', '2026-07-01T12:00:00Z', 'other/work')
  unrelated.author = { login: 'OtherUser' }
  const otherRecords = ['alpha', 'bravo', 'charlie', 'delta', 'echo'].map(name =>
    commit(name, '2026-08-01T12:00:00Z', 'group/' + name))
  const stats = aggregateStats([], {
    note: 'Sampled public commits.', items: [mirrored, upstream, second, unrelated, ...otherRecords,
      commit('hidden', '2026-06-01T00:00:00Z', 'private/work', true),
      commit('old', '2025-06-01T00:00:00Z', 'past/work')],
  }, false, 'AtlasMaker')
  assert.deepEqual(stats.contributions, [
    { fullName: 'Harbor/Tide', count: 2 }, { fullName: 'group/alpha', count: 1 },
    { fullName: 'group/bravo', count: 1 }, { fullName: 'group/charlie', count: 1 }, { fullName: 'group/delta', count: 1 },
  ])
  assert.deepEqual(stats.months, [0, 0, 0, 0, 0, 1, 1, 5, 0, 0, 0, 0])
  assert.equal(stats.repoCount, 0)
  assert.equal(stats.stars, 0)
  assert.deepEqual(stats.languages, [])
  assert.deepEqual(stats.repos, [])
})

test('fetcher follows repository pagination and restricts commit search to the public target year', async () => {
  const visited: string[] = []
  const fetched = await fetchActivity('atlasmaker', async input => {
    const url = new URL(String(input))
    assert.equal(url.origin, 'https://api.github.com')
    visited.push(url.pathname + url.search)
    if (url.pathname === '/users/atlasmaker') return Response.json({ login: 'AtlasMaker', name: 'Atlas Maker' })
    if (url.pathname === '/users/AtlasMaker/repos') {
      if (url.searchParams.get('page') === '1') {
        return Response.json([repo('first')], { headers: { link: '<https://api.github.com/next>; rel="next"' } })
      }
      return Response.json([repo('last')])
    }
    assert.equal(url.pathname, '/search/commits')
    assert.equal(url.searchParams.get('q'), 'author:AtlasMaker is:public author-date:2026-01-01..2026-12-31')
    return Response.json({ items: [commit('feb', '2026-02-01T01:00:00Z')], total_count: 1, incomplete_results: false })
  })
  assert.equal(visited.length, 4)
  assert.equal(fetched.handle, 'AtlasMaker')
  assert.equal(fetched.stats.repoCount, 2)
  assert.equal(fetched.stats.months[1], 1)
})

test('busy histories use quarterly samples and mark partial windows', async () => {
  let searches = 0
  const fetched = await fetchActivity('AtlasMaker', async input => {
    const url = new URL(String(input))
    if (url.pathname.endsWith('/repos')) return Response.json([])
    if (url.pathname.startsWith('/users/')) return Response.json({ login: 'AtlasMaker', name: null })
    const dates = url.searchParams.get('q')!.split('author-date:')[1]
    searches++
    return Response.json({
      total_count: dates === '2026-01-01..2026-12-31' ? 1580 : 130,
      incomplete_results: false, items: [commit(dates, dates.slice(0, 10) + 'T00:00:00Z')],
    })
  })
  assert.equal(searches, 5)
  assert.equal(fetched.displayName, 'AtlasMaker')
  assert.deepEqual(fetched.stats.months, [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0])
  assert.match(fetched.stats.scopeNote, /100 indexed public commits per quarter/)
})

test('real GitHub errors are surfaced without inventing telemetry', async () => {
  await assert.rejects(fetchActivity('missing', async () => new Response(null, { status: 404 })), /find that public GitHub account/)
  await assert.rejects(fetchActivity('limited', async () => new Response(null, { status: 429 })), /limiting public requests/)
  await assert.rejects(fetchActivity('offline', async () => { throw new Error('network offline') }), /could not be reached/)
  const partial = await fetchActivity('AtlasMaker', async input => {
    const url = new URL(String(input))
    if (url.pathname === '/search/commits') return new Response(null, { status: 429 })
    if (url.pathname.endsWith('/repos')) return Response.json([repo('tidepress')])
    return Response.json({ login: 'AtlasMaker' })
  })
  assert.equal(partial.stats.velocityLabel, 'Repository activity marks')
  assert.equal(partial.stats.months[7], 1)
})

test('offline printing is deterministic, grounded, and incorporates all three notes', () => {
  const story = offlineNarrative(activity, notes)
  assert.deepEqual(story, offlineNarrative(activity, notes))
  assert.equal(story.source, 'offline')
  assert.equal(story.chapters.length, 4)
  assert.equal(story.signals.length, 3)
  assert.match(story.title, /Systems/)
  assert.match(story.chapters[0].body, /tidepress/)
  assert.match(story.chapters[2].body, /June/)
  for (const note of Object.values(notes)) assert.ok(story.chapters[3].body.includes(note))
  assert.ok(story.northStar.includes(notes.learned))
  const empty = { ...activity, stats: aggregateStats([], { items: [], note: 'Complete query.' }) }
  assert.match(offlineNarrative(empty, {}).chapters[0].body, /No owned, non-fork repository/)
  assert.equal(JSON.parse(editorEvidence(activity, notes)).personalMilestones.read, notes.read)
})

test('gateway validation enforces the schema and requires a concrete repository when evidence exists', () => {
  const draft = offlineNarrative(activity, notes)
  const parsed = parseGatewayNarrative(JSON.stringify(draft), activity)
  assert.equal(parsed.source, 'gateway')
  assert.equal(parsed.chapters.length, 4)
  for (const invalid of [
    '{', JSON.stringify({ ...draft, title: '   ' }),
    JSON.stringify({ ...draft, chapters: draft.chapters.slice(1) }),
    JSON.stringify({ ...draft, signals: [draft.signals[0], draft.signals[0], draft.signals[0]] }),
    JSON.stringify({ ...draft, chapters: draft.chapters.map(chapter => ({ ...chapter, body: 'A generic story.' })) }),
    JSON.stringify({ ...draft, northStar: [] }),
  ]) assert.throws(() => parseGatewayNarrative(invalid, activity))
})

test('a contribution-only edition names the full destination and credits authorship without claiming ownership', () => {
  const contributor = { ...activity, stats: aggregateStats([], {
    items: [commit('a', '2026-06-01T01:00:00Z', 'Harbor/Tide')], note: 'Sampled public commits.',
  }) }
  const story = offlineNarrative(contributor, {})
  assert.match(story.chapters[0].body, /1 commit authored by @AtlasMaker in Harbor\/Tide/)
  assert.match(story.chapters[0].body, /0 public repositories owned by @AtlasMaker/)
  assert.match(story.northStar, /Harbor\/Tide/)
  assert.deepEqual(JSON.parse(editorEvidence(contributor, {})).stats.contributions, [{ fullName: 'Harbor/Tide', count: 1 }])
  assert.equal(parseGatewayNarrative(JSON.stringify(story), contributor).source, 'gateway')
  const ungrounded = { ...story, chapters: story.chapters.map(item => ({ ...item, body: 'A new year of community work.' })) }
  assert.throws(() => parseGatewayNarrative(JSON.stringify(ungrounded), contributor), /Missing repository evidence/)
})

test('only explicit local mode without credentials can use deterministic synthesis', async () => {
  const fail = async () => { throw new Error('gateway down') }
  assert.equal((await writeEdition(activity, notes, local, fail)).source, 'offline')
  for (const env of [
    {}, { ...local, NETLIFY: 'true' }, { ...local, NODE_ENV: 'production' }, { ...local, CONTEXT: 'deploy-preview' },
    { ...local, OPENAI_API_KEY: configured.OPENAI_API_KEY }, { ...local, OPENAI_BASE_URL: configured.OPENAI_BASE_URL },
  ]) await assert.rejects(writeEdition(activity, notes, env, fail), /Gateway is unavailable/)
  await assert.rejects(writeEdition(activity, notes, { ...configured, ...local }, fail), /could not finish/)
  await assert.rejects(writeEdition(activity, notes, configured, async () => '{}'), /could not finish/)
  const answer = JSON.stringify(offlineNarrative(activity, notes))
  assert.equal((await writeEdition(activity, notes, configured, async () => answer)).source, 'gateway')
})

test('the real zero-argument OpenAI SDK sends the 2026 evidence to the configured gateway URL', async t => {
  const previousKey = process.env.OPENAI_API_KEY
  const previousBase = process.env.OPENAI_BASE_URL
  process.env.OPENAI_API_KEY = configured.OPENAI_API_KEY
  process.env.OPENAI_BASE_URL = configured.OPENAI_BASE_URL
  try {
    let requestSeen = false
    t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      assert.equal(request.url, configured.OPENAI_BASE_URL + '/chat/completions')
      const body = await request.json()
      assert.equal(body.model, 'gpt-4o-mini')
      assert.equal(body.response_format.json_schema.strict, true)
      const evidence = JSON.parse(body.messages[1].content)
      assert.equal(evidence.stats.repos[0].name, 'tidepress')
      assert.deepEqual(evidence.personalMilestones, notes)
      requestSeen = true
      return Response.json({ choices: [{ message: { content: JSON.stringify(offlineNarrative(activity, notes)) } }] })
    })
    const story = await writeEdition(activity, notes)
    assert.ok(requestSeen)
    assert.equal(story.source, 'gateway')
  } finally {
    if (previousKey === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = previousKey
    if (previousBase === undefined) delete process.env.OPENAI_BASE_URL
    else process.env.OPENAI_BASE_URL = previousBase
  }
})

test('generation saves before returning a permanent, unique shareable edition', async () => {
  const written: Review[] = []
  const deps = {
    loadActivity: async (handle: string) => { assert.equal(handle, 'AtlasMaker'); return activity },
    env: local, save: async (review: Review) => { written.push(review); return review },
  }
  for (let i = 0; i < 2; i++) {
    const response = await handleGenerate(submission({ handle: ' @AtlasMaker ', milestones: notes }), deps)
    assert.equal(response.status, 201)
    const { review } = await response.json()
    assert.deepEqual(review, written[i])
    assert.match(review.slug, /^atlasmaker-2026-[a-f0-9]{32}$/)
    assert.equal(new URL('/?card=' + review.slug, 'https://example.test').searchParams.get('card'), review.slug)
    assert.equal(review.applauseCount, 0)
  }
  assert.notEqual(written[0].slug, written[1].slug)
  const managed = await handleGenerate(submission({ handle: 'Atlas_Studio' }), {
    ...deps, loadActivity: async () => ({ ...activity, handle: 'Atlas_Studio' }),
  })
  const { review } = await managed.json()
  assert.equal(review.handle, 'Atlas_Studio')
  assert.match(review.slug, /^atlas-studio-2026-[a-f0-9]{32}$/)
})

test('the API rejects malformed input before fetching or saving an edition', async () => {
  let fetched = 0
  const deps = { loadActivity: async () => { fetched++; return activity }, save: async (r: Review) => r, env: local }
  const checks: [Request, number][] = [
    [new Request('http://localhost/api/generate-review'), 405],
    [new Request('http://localhost', { method: 'POST', body: '{}' }), 415],
    [new Request('http://localhost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }), 400],
    [submission({ handle: '../escape' }), 400], [submission({ handle: 'a'.repeat(40) }), 400],
    [submission({ handle: 'ok', milestones: [] }), 400],
    [submission({ handle: 'ok', milestones: { read: 'x'.repeat(241) } }), 400],
    [submission({ handle: 'ok', milestones: { read: 42 } }), 400],
    [submission({ handle: 'ok', milestones: { read: 'x'.repeat(13000) } }), 413],
  ]
  for (const [req, expected] of checks) {
    const response = await handleGenerate(req, deps)
    assert.equal(response.status, expected)
    assert.equal(typeof (await response.json()).error, 'string')
  }
  assert.equal(fetched, 0)
})

test('a failed gateway cannot save and a failed insert cannot issue a permalink', async () => {
  let saves = 0
  const deps = { loadActivity: async () => activity, save: async () => { saves++; throw new Error('private DB error') } }
  const rejected = await handleGenerate(submission({ handle: 'AtlasMaker' }), {
    ...deps, env: configured, gateway: async () => 'invalid',
  })
  assert.equal(rejected.status, 502)
  assert.equal(saves, 0)
  const unsaved = await handleGenerate(submission({ handle: 'AtlasMaker' }), { ...deps, env: local })
  assert.equal(unsaved.status, 503)
  const body = await unsaved.json()
  assert.equal(body.review, undefined)
  assert.doesNotMatch(body.error, /private DB error/)
})
