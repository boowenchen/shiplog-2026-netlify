import { useContext, useEffect, useRef, useState, type FormEvent } from 'react'
import type { Milestones, Review } from '../shared/model.ts'
import { sampleReviews } from '../server/samples.ts'
import { api, postJson } from './api.ts'
import { FeaturedPrint, Icon, plateInfo } from './graphics.tsx'
import { cardPath, Navigation, PageLink } from './navigation.tsx'

const prompts = [
  { key: 'ship', label: 'Proudest launch', placeholder: 'What did you put into the world?' },
  { key: 'read', label: 'Books read', placeholder: 'A book that stayed with you' },
  { key: 'learned', label: 'Lessons learned', placeholder: 'Something you see differently now' },
] as const

function Generator() {
  const navigate = useContext(Navigation)
  const [handle, setHandle] = useState('')
  const [milestones, setMilestones] = useState<Milestones>({})
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  async function generate(username: string) {
    if (busy) return
    const clean = username.trim().replace(/^@/, '')
    if (!/^[a-z\d_-]{1,39}$/i.test(clean) || !/[a-z\d]/i.test(clean)) {
      setError('Enter a public GitHub username, such as torvalds.')
      document.getElementById('github-handle')?.focus()
      return
    }
    setHandle(clean)
    setBusy(true)
    setError('')
    const controller = new AbortController()
    pending.current = controller
    try {
      const { review } = await api<{ review: Review }>('/api/generate-review', { ...postJson({ handle: clean, milestones }), signal: controller.signal })
      navigate(cardPath(review.slug))
    } catch (problem) {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : 'The yearbook could not be printed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    void generate(handle)
  }

  return <form className="generator" onSubmit={submit} aria-busy={busy}>
    <label htmlFor="github-handle" className="field-label">GitHub username</label>
    <div className="entry-row">
      <div className="handle-input"><Icon name="github" size={20}/><input id="github-handle" name="handle" value={handle}
        onChange={e => { setHandle(e.target.value); setError('') }} placeholder="Your GitHub handle" autoComplete="off" autoCapitalize="none" spellCheck={false}
        aria-invalid={!!error || undefined} aria-describedby={error ? 'generation-error' : undefined} disabled={busy} required/></div>
      <button type="submit" className="button primary unwrap" disabled={busy}>{busy ? 'Printing edition' : 'Unwrap My 2026'}{busy ? <span className="spinner"/> : <Icon name="arrow"/>}</button>
    </div>
    <div className="preset-row"><span>Try a handle</span>{['torvalds', 'biilmann', 'boowenchen'].map(preset =>
      <button type="button" key={preset} disabled={busy} aria-label={'Generate a yearbook for ' + preset} onClick={() => void generate(preset)}>{preset}</button>)}</div>
    <button type="button" className={'milestone-toggle' + (expanded ? ' open' : '')} onClick={() => setExpanded(!expanded)} aria-controls="milestones" aria-expanded={expanded}>
      <Icon name="plus" size={15}/> Add personal milestones <span>Optional</span>
    </button>
    {expanded && <div className="milestones" id="milestones">
      <p>Include only details you want in your public yearbook.</p>
      {prompts.map(({ key, label, placeholder }) => <label key={key}>{label}<textarea maxLength={240} rows={2} value={milestones[key] ?? ''} placeholder={placeholder}
        disabled={busy} onChange={e => setMilestones(old => ({ ...old, [key]: e.target.value }))}/></label>)}
    </div>}
    {busy && <p className="status-note" role="status">Reading @{handle}’s public GitHub activity and setting the type…</p>}
    {error && <p className="form-error" id="generation-error" role="alert">{error}</p>}
  </form>
}

function GalleryCard({ review }: { review: Review }) {
  const plate = plateInfo[review.themePalette]
  return <PageLink className={'gallery-card ' + review.themePalette} href={cardPath(review.slug)}>
    <div className="mini-cover">
      <div className="mini-run mono"><span>SL / {plate.number}</span><span>{review.narrative.source === 'sample' ? 'Editorial sample' : 'Community edition'}</span></div>
      <img src={'/plates/' + review.themePalette + '.webp'} alt="" loading="lazy"/>
    </div>
    <div className="mini-description"><h3>{review.narrative.title}</h3><span className="card-open"><Icon name="upRight" size={17}/></span></div>
    <div className="mini-meta"><span>@{review.handle}</span><span aria-label={review.applauseCount + ' applause'}><Icon name="clap" size={15}/>{review.applauseCount.toLocaleString('en-US')}</span></div>
  </PageLink>
}

function Gallery() {
  const [reviews, setReviews] = useState<Review[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [sort, setSort] = useState('latest')
  const [limit, setLimit] = useState(6)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    api<{ reviews: Review[] }>('/api/reviews', { signal: controller.signal })
      .then(data => setReviews(data.reviews))
      .catch(issue => { if (!controller.signal.aborted) setError(issue.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt])
  const editions = sort === 'applause' ? [...reviews].sort((a, b) => b.applauseCount - a.applauseCount) : reviews
  return <section id="almanac" className="gallery">
    <div className="container">
      <div className="section-kicker ink-kicker"><span className="kicker-line"/> The public collection</div>
      <div className="gallery-heading"><h2>Community <em>almanac.</em></h2>
        <label className="sort"><span className="sr-only">Sort editions</span><select value={sort} onChange={event => setSort(event.target.value)}>
          <option value="latest">Newest first</option><option value="applause">Most applauded</option>
        </select><Icon name="down" size={15}/></label>
      </div>
      {error ? <div role="alert" className="gallery-message">{error} <button className="text-button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div>
        : loading ? <div className="gallery-message" role="status">Opening the archive…</div>
        : <><div className="card-grid">{editions.slice(0, limit).map(review => <GalleryCard key={review.slug} review={review}/>)}</div>
          {editions.length > limit && <button className="button more" onClick={() => setLimit(value => value + 6)}>More editions <Icon name="down" size={15}/></button>}
        </>}
    </div>
  </section>
}

export function Home() {
  return <>
    <main id="main-content">
      <section className="hero container" id="generator">
        <div className="hero-copy">
          <div className="section-kicker"><span className="kicker-line"/> The builder yearbook <span className="kicker-divider">/</span> Vol. 01</div>
          <h1>Your year,<br/><em>in print.</em></h1>
          <p className="hero-intro">Turn your public GitHub activity and personal milestones into a collectible 2026 builder yearbook.</p>
          <Generator/>
        </div>
        <FeaturedPrint review={sampleReviews[0]}/>
      </section>
      <Gallery/>
    </main>
  </>
}
