export type Palette = 'cobalt' | 'vermilion' | 'evergreen'
export type Milestones = { ship?: string; read?: string; learned?: string }

export interface Stats {
  repoCount: number
  stars: number
  languages: { name: string; count: number }[]
  months: number[]
  velocityLabel: string
  scopeNote: string
  repos: { name: string; language: string | null; stars: number; description?: string | null }[]
  contributions?: { fullName: string; count: number }[]
}

export interface Narrative {
  title: string
  manifesto: string
  chapters: { title: string; body: string }[]
  signals: { title: string; body: string }[]
  northStar: string
  source: 'gateway' | 'offline' | 'sample'
}

export interface Review {
  slug: string
  handle: string
  displayName: string
  stats: Stats
  narrative: Narrative
  themePalette: Palette
  applauseCount: number
  createdAt: string
}
