import type { Stats } from '../shared/model.ts'

const API = 'https://api.github.com'
const YEAR = 2026
const YEAR_START = '2026-01-01'
const YEAR_END = '2026-12-31'
const REPO_PAGES = 3
const PAGE_SIZE = 100
const QUARTERS = [
  ['2026-01-01', '2026-03-31'], ['2026-04-01', '2026-06-30'],
  ['2026-07-01', '2026-09-30'], ['2026-10-01', '2026-12-31'],
]

export class GitHubError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Activity {
  handle: string
  displayName: string
  stats: Stats
}

export interface GitHubRepo {
  name: string
  full_name: string
  private: boolean
  fork: boolean
  created_at: string
  pushed_at: string | null
  stargazers_count: number
  language: string | null
  description: string | null
}

export interface GitHubCommit {
  sha: string
  commit: { author: { date: string } | null }
  author?: { login: string } | null
  repository: { full_name: string; private: boolean; fork?: boolean }
}

interface CommitSearch {
  total_count: number
  incomplete_results: boolean
  items: GitHubCommit[]
}

interface CommitWindow {
  items: GitHubCommit[]
  note: string
}

async function githubGet<T>(path: string, fetcher: typeof fetch) {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'ShipLog-2026',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN

  try {
    const res = await fetcher(API + path, { headers, signal: AbortSignal.timeout(9000) })
    if (res.status === 404) throw new GitHubError(404, 'We could not find that public GitHub account.')
    if (res.status === 403 || res.status === 429) {
      throw new GitHubError(429, 'GitHub is limiting public requests. Open a gallery edition or try again shortly.')
    }
    if (!res.ok) throw new GitHubError(502, 'GitHub could not return the public activity. Please try again.')
    return { data: await res.json() as T, hasNext: /rel="next"/.test(res.headers.get('link') || '') }
  } catch (error) {
    if (error instanceof GitHubError) throw error
    throw new GitHubError(502, 'GitHub could not be reached. Please try again.')
  }
}

async function publicRepos(handle: string, fetcher: typeof fetch) {
  const records: GitHubRepo[] = []
  for (let page = 1; page <= REPO_PAGES; page++) {
    const params = new URLSearchParams({
      sort: 'pushed', direction: 'desc', type: 'owner', per_page: String(PAGE_SIZE), page: String(page),
    })
    const { data, hasNext } = await githubGet<GitHubRepo[]>('/users/' + handle + '/repos?' + params, fetcher)
    if (!Array.isArray(data)) throw new GitHubError(502, 'GitHub returned an unreadable repository list.')
    records.push(...data)
    if (!hasNext) return { records, capped: false }
  }
  return { records, capped: true }
}

async function searchCommits(handle: string, start: string, end: string, fetcher: typeof fetch) {
  const params = new URLSearchParams({
    q: 'author:' + handle + ' is:public author-date:' + start + '..' + end,
    sort: 'author-date', order: 'desc', per_page: String(PAGE_SIZE),
  })
  const { data } = await githubGet<CommitSearch>('/search/commits?' + params, fetcher)
  if (!Array.isArray(data.items) || typeof data.total_count !== 'number') {
    throw new GitHubError(502, 'GitHub returned an unreadable commit index.')
  }
  return data
}

async function publicCommits(handle: string, fetcher: typeof fetch): Promise<CommitWindow | null> {
  const annual = await searchCommits(handle, YEAR_START, YEAR_END, fetcher).catch(() => null)
  if (!annual) return null
  if (!annual.incomplete_results && annual.total_count <= annual.items.length) {
    return { items: annual.items, note: 'Bars count distinct indexed public commits by UTC author month.' }
  }

  // Spread a busy builder's sample across the year instead of charting December alone.
  const quarterly = await Promise.all(QUARTERS.map(([start, end]) =>
    searchCommits(handle, start, end, fetcher))).catch(() => null)
  if (!quarterly) {
    return { items: annual.items, note: 'Bars sample up to the latest 100 indexed public commits. GitHub could not supply all four quarterly windows.' }
  }
  return {
    items: quarterly.flatMap(result => result.items),
    note: quarterly.some(result => result.incomplete_results || result.items.length < result.total_count)
      ? 'Bars sample up to the latest 100 indexed public commits per quarter, by UTC author month.'
      : 'Bars count distinct indexed public commits by UTC author month.',
  }
}

function yearMonth(stamp?: string | null) {
  if (!stamp) return -1
  const date = new Date(stamp)
  return date.getUTCFullYear() === YEAR ? date.getUTCMonth() : -1
}

export function aggregateStats(records: GitHubRepo[], commits: CommitWindow | null, capped = false, author?: string): Stats {
  const months = Array<number>(12).fill(0)
  const destinations = new Map<string, GitHubCommit['repository']>()
  const touched = new Set<string>()
  for (const entry of commits?.items || []) {
    const month = yearMonth(entry.commit.author?.date)
    if (entry.repository.private !== false || month < 0 || !entry.sha) continue
    if (author && entry.author?.login && entry.author.login.toLowerCase() !== author.toLowerCase()) continue
    touched.add(entry.repository.full_name.toLowerCase())
    const previous = destinations.get(entry.sha)
    if (previous) {
      if (previous.fork === true && entry.repository.fork === false) destinations.set(entry.sha, entry.repository)
      continue
    }
    destinations.set(entry.sha, entry.repository)
    months[month]++
  }

  const authorship = new Map<string, { fullName: string; count: number }>()
  for (const repo of destinations.values()) {
    const key = repo.full_name.toLowerCase()
    const existing = authorship.get(key)
    if (existing) existing.count++
    else authorship.set(key, { fullName: repo.full_name, count: 1 })
  }
  const contributions = Array.from(authorship.values())
    .sort((a, b) => b.count - a.count || a.fullName.localeCompare(b.fullName, 'en')).slice(0, 5)

  const languages = new Map<string, number>()
  const byName = new Map<string, Stats['repos'][number]>()
  for (const repo of records) {
    if (repo.private !== false || repo.fork) continue
    const key = repo.full_name.toLowerCase()
    if (byName.has(key)) continue
    const activeMonths = new Set([yearMonth(repo.created_at), yearMonth(repo.pushed_at)])
    activeMonths.delete(-1)
    if (!activeMonths.size && !touched.has(key)) continue
    if (!commits) for (const month of activeMonths) months[month]++
    if (repo.language) languages.set(repo.language, (languages.get(repo.language) || 0) + 1)
    byName.set(key, {
      name: repo.name, language: repo.language, stars: repo.stargazers_count,
      description: repo.description?.trim().slice(0, 240) || null,
    })
  }

  const repos = Array.from(byName.values()).sort((a, b) =>
    b.stars - a.stars || a.name.localeCompare(b.name, 'en'))
  const scope = [
    'Owned, non-fork repositories with a creation, latest push or indexed authored commit in 2026.',
    'Languages count repositories. Stars are current totals.',
    commits?.note || 'Commit search was unavailable. Each bar counts repositories opened or last pushed that month, once per repository.',
  ]
  if (capped) scope.push('The repository scan covers the latest 300 by push date.')
  return {
    repoCount: repos.length, stars: repos.reduce((sum, repo) => sum + repo.stars, 0),
    languages: Array.from(languages, ([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'en')),
    months, velocityLabel: commits ? 'Indexed authored commits' : 'Repository activity marks',
    scopeNote: scope.join(' '), repos: repos.slice(0, 12), contributions,
  }
}

export async function fetchActivity(handle: string, fetcher: typeof fetch = fetch): Promise<Activity> {
  const { data: profile } = await githubGet<{ login: string; name?: string | null }>(
    '/users/' + encodeURIComponent(handle), fetcher)
  // GitHub supplies the canonical spelling; public identifiers never become arbitrary URLs.
  if (typeof profile.login !== 'string' || !/^[a-z0-9_-]{1,39}$/i.test(profile.login)) {
    throw new GitHubError(502, 'GitHub returned an unreadable public profile.')
  }
  const [repos, commits] = await Promise.all([
    publicRepos(profile.login, fetcher), publicCommits(profile.login, fetcher),
  ])
  return {
    handle: profile.login,
    displayName: profile.name?.trim().slice(0, 120) || profile.login,
    stats: aggregateStats(repos.records, commits, repos.capped, profile.login),
  }
}
