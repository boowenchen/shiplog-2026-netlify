import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { Review } from '../shared/model.ts'
import { api, postJson } from './api.ts'
import { AlmanacCharts } from './charts.tsx'
import { Barcode, Icon, plateInfo, Seal } from './graphics.tsx'
import { cardPath, PageLink } from './navigation.tsx'
import { exportCollector } from './poster.ts'

const sourceLabels = { sample: 'Editorial sample', gateway: 'AI Gateway edition', offline: 'Offline synthesis' }

function Actions({ review }: { review: Review }) {
  const [count, setCount] = useState(review.applauseCount)
  const [clapping, setClapping] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [copying, setCopying] = useState(false)
  const [note, setNote] = useState('')
  const [manual, setManual] = useState(false)
  const shareUrl = new URL(cardPath(review.slug), window.location.origin).href

  async function applaud() {
    setClapping(true)
    setNote('')
    try {
      const result = await api<{ applauseCount: number }>('/api/reviews', postJson({ action: 'applaud', slug: review.slug }))
      setCount(result.applauseCount)
      setNote('Applause added to this edition.')
    } catch (e) { setNote(e instanceof Error ? e.message : 'Applause could not be saved.') }
    finally { setClapping(false) }
  }

  async function copy() {
    setManual(false)
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopying(true)
      setNote('Permanent link copied.')
    } catch {
      setManual(true)
      setNote('Select and copy the permanent link below.')
    }
  }
  useEffect(() => {
    if (!copying) return
    const timer = window.setTimeout(() => setCopying(false), 2200)
    return () => window.clearTimeout(timer)
  }, [copying])

  async function download() {
    setExporting(true)
    setNote('')
    try {
      await exportCollector(review)
      setNote('Collector card exported at 1200 × 630.')
    } catch { setNote('The poster could not be exported. Please try again.') }
    finally { setExporting(false) }
  }
  return <div className="reader-actions">
    <div className="action-row">
      <button className="button primary" onClick={() => void download()} disabled={exporting}><Icon name="download" size={17}/>{exporting ? 'Exporting…' : 'Export PNG'}</button>
      <button className="button secondary" onClick={() => void copy()}><Icon name={copying ? 'check' : 'link'} size={16}/>{copying ? 'Copied' : 'Copy link'}</button>
      <button className="button secondary applaud" onClick={() => void applaud()} disabled={clapping}><Icon name="clap" size={17}/>Applaud <b>{count.toLocaleString('en-US')}</b></button>
    </div>
    <p role="status" className="action-feedback">{note}</p>
    {manual && <input className="share-input" aria-label="Permanent link" value={shareUrl} readOnly onFocus={event => event.target.select()}/>}
  </div>
}

function Story({ review }: { review: Review }) {
  const [chapter, setChapter] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()
  const chapters = review.narrative.chapters
  const item = chapters[chapter]
  function keys(event: KeyboardEvent<HTMLButtonElement>) {
    let next
    switch (event.key) {
      case 'ArrowRight': next = (chapter + 1) % chapters.length; break
      case 'ArrowLeft': next = (chapter + chapters.length - 1) % chapters.length; break
      case 'Home': next = 0; break
      case 'End': next = chapters.length - 1; break
      default: return
    }
    event.preventDefault()
    setChapter(next)
    buttons.current[next]?.focus()
  }
  return <section className="story">
    <div className="section-kicker ink-kicker"><span className="kicker-line"/> Chapters 01—04</div>
    <h2>The <em>story.</em></h2>
    <div className="chapter-tabs" role="tablist" aria-label="Yearbook chapters">{chapters.map((c, i) =>
      <button key={i} id={id + '-tab-' + i} role="tab" aria-selected={chapter === i} aria-controls={id + '-panel'} tabIndex={chapter === i ? 0 : -1}
        onClick={() => setChapter(i)} ref={el => { buttons.current[i] = el }} onKeyDown={keys} aria-label={'Chapter ' + (i + 1) + ', ' + c.title}>Ch. 0{i + 1}</button>
    )}</div>
    <div className="chapter-page" id={id + '-panel'} role="tabpanel" aria-labelledby={id + '-tab-' + chapter} tabIndex={0}>
      <span className="chapter-index">0{chapter + 1}</span>
      <div><h3>{item.title}</h3><p>{item.body}</p></div>
    </div>
    <div className="signals"><h3>Craft signals</h3><ol>{review.narrative.signals.map((signal, i) =>
      <li key={i}><span>0{i + 1}</span><div><h4>{signal.title}</h4><p>{signal.body}</p></div></li>
    )}</ol></div>
    <div className="north-star"><span className="star-mark" aria-hidden="true">✳</span>
      <div><div className="mono">2027 North Star</div><p>{review.narrative.northStar}</p></div></div>
  </section>
}

function Edition({ review }: { review: Review }) {
  const plate = plateInfo[review.themePalette]
  return <>
    <section className={'reader-cover ' + review.themePalette}>
      <div className="reader-art">
        <div className="reader-art-label"><span className="tiny-block"/> ShipLog Press<span>Plate {plate.number}</span></div>
        <div className="reader-art-frame"><img src={'/plates/' + review.themePalette + '.webp'} alt={plate.subject}/><Seal/></div>
        <div className="reader-art-foot"><span>Fig. {plate.number} / {plate.name}</span><Barcode/></div>
      </div>
      <div className="reader-copy"><div className="section-kicker ink-kicker"><span className="kicker-line"/> 2026 Builder archetype</div>
        <h1>{review.narrative.title}</h1>
        <div className="reader-by"><strong>{review.displayName}</strong><span>@{review.handle}</span></div>
        <p className="manifesto">{review.narrative.manifesto}</p>
        <p className="source-tag"><span/>{sourceLabels[review.narrative.source]}</p>
        <Actions review={review}/>
      </div>
    </section>
    <div className="reader-spread"><Story review={review}/><AlmanacCharts review={review}/></div>
  </>
}

export function Reader({ slug }: { slug: string }) {
  const [review, setReview] = useState<Review | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    api<{ review: Review }>('/api/reviews?' + new URLSearchParams({ slug }), { signal: controller.signal })
      .then(result => { setReview(result.review); document.title = result.review.narrative.title + ' — ShipLog 2026' })
      .catch(e => { if (!controller.signal.aborted) setError(e.message) })
    return () => controller.abort()
  }, [slug, attempt])
  return <main className="reader" id="main-content"><div className="container">
    <div className="reader-nav"><PageLink href="/#almanac"><Icon name="back" size={16}/> Community almanac</PageLink><span>Yearbook / 2026</span></div>
    {error ? <div className="reader-message"><h1>Edition unavailable.</h1><p role="alert">{error}</p>
      <button className="button secondary" onClick={() => setAttempt(value => value + 1)}>Try again</button> <PageLink href="/" className="button primary">Return to the press</PageLink></div>
      : review ? <Edition review={review}/> : <div className="reader-message" role="status">Opening the yearbook…</div>}
  </div></main>
}
