import { useId } from 'react'
import type { Palette, Review } from '../shared/model.ts'
import { PageLink, cardPath } from './navigation.tsx'

const glyphs = {
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
  upRight: <><path d="M5 18 18 5M6 5h12v12"/></>,
  back: <><path d="M19 12H5m6-6-6 6 6 6"/></>,
  up: <><path d="M12 20V5m-6 6 6-6 6 6"/></>,
  down: <path d="m6 9 6 6 6-6"/>,
  plus: <path d="M12 5v14M5 12h14"/>,
  download: <><path d="M12 3v11m-4-4 4 4 4-4M5 15v5h14v-5"/></>,
  link: <><path d="m9 15 6-6m-5-3 2-2a5 5 0 0 1 7 7l-2 2m-3 5-2 2a5 5 0 0 1-7-7l2-2"/></>,
  clap: <><path d="m8.3 13.2 1.2-6.7a1.3 1.3 0 0 1 2.6.5l-.5 3.3 3-6.5A1.3 1.3 0 0 1 17 5l-2.4 5.9 2.6-4.2a1.2 1.2 0 0 1 2.1 1.2L16.8 13l1.4-1.6a1.15 1.15 0 0 1 1.8 1.4l-3.1 5.3c-2.1 3.2-6.1 3.9-8.7 1.2L4 14.2a1.5 1.5 0 0 1 2.2-2z"/><path d="m4 5 1.6 1.5M7.7 2l.7 2"/></>,
  print: <><path d="M6 8V3h12v5M6 17H3V9h18v8h-3M6 14h12v7H6z"/><path d="M17 11h1"/></>,
  book: <><path d="M4 4h6c1.5 0 2 .8 2 2 0-1.2.5-2 2-2h6v15h-6c-1 0-2 .7-2 1.5 0-.8-1-1.5-2-1.5H4zM12 6v14"/></>,
  check: <path d="m4 12 5 5L20 6"/>,
  github: <path fill="currentColor" stroke="none" d="M12 .9A11.1 11.1 0 0 0 8.5 22.5c.6.1.8-.2.8-.5v-2c-3.4.7-4.1-1.5-4.1-1.5-.5-1.3-1.2-1.6-1.2-1.6-1-.7.1-.7.1-.7 1.1 0 1.7 1.2 1.7 1.2 1 1.6 2.5 1.1 3.2.9.1-.7.4-1.2.7-1.4-2.7-.3-5.5-1.4-5.5-6.2 0-1.4.5-2.5 1.2-3.3-.1-.3-.5-1.6.2-3.3 0 0 1-.3 3.4 1.3a11.9 11.9 0 0 1 6.1 0c2.4-1.6 3.4-1.3 3.4-1.3.7 1.7.3 3 .2 3.3.8.8 1.2 1.9 1.2 3.3 0 4.8-2.8 5.9-5.5 6.2.4.4.8 1.1.8 2.2V22c0 .3.2.6.8.5A11.1 11.1 0 0 0 12 .9Z"/>,
} as const

export function Icon({ name, size = 18 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{glyphs[name]}</svg>
}

export function Brand() {
  return <PageLink href="/" className="brand" aria-label="ShipLog 2026 home">
    <img src="/press.svg" width="34" height="34" alt="" />
    <span>ShipLog</span><small>2026</small>
  </PageLink>
}

export const plateInfo = {
  cobalt: { number: '01', subject: 'A spacecraft ascending through a bank of engraved clouds', name: 'Orbital study' },
  vermilion: { number: '02', subject: 'An engraved radio dish listening to the sky', name: 'Signal study' },
  evergreen: { number: '03', subject: 'An alpine ridge traced in evergreen ink', name: 'Terrain study' },
} satisfies Record<Palette, { number: string; subject: string; name: string }>

export function Seal() {
  const ring = useId().replace(/:/g, '')
  return <svg aria-hidden="true" className="press-seal" viewBox="0 0 100 100">
    <defs><path d="M50,50m-34,0a34,34 0 1,1 68,0a34,34 0 1,1 -68,0" id={ring}/></defs>
    <circle cx="50" cy="50" r="47" fill="currentColor"/>
    <circle cx="50" cy="50" r="42.5" fill="none" stroke="#fff0d9" strokeWidth="1" strokeDasharray="1 2"/>
    <text fill="#fff0d9" fontFamily="IBM Plex Mono, monospace" fontWeight="500" fontSize="8.2" letterSpacing="1.08"><textPath href={'#' + ring} textLength="211">SHIPLOG PRESS · COLLECTOR EDITION · </textPath></text>
    <text x="50" y="59" textAnchor="middle" fill="#fff0d9" fontFamily="Instrument Serif, Georgia, serif" fontStyle="italic" fontSize="39">26</text>
    <path d="M37 66h26" stroke="#fff0d9" strokeWidth="1.5"/>
  </svg>
}

export function Barcode() { return <span aria-hidden="true" className="barcode" /> }

export function FeaturedPrint({ review }: { review: Review }) {
  return <div className="press-stage">
    <i className="registration tl"/><i className="registration tr"/><i className="registration bl"/><i className="registration br"/>
    <PageLink href={cardPath(review.slug)} className="print-stack" aria-label={'Open sample edition, ' + review.narrative.title}>
      <div className="back-cover" aria-hidden="true"/>
      <div className="front-cover">
        <div className="cover-imprint"><span><b className="tiny-block"/> ShipLog Press</span><span>No. 001</span></div>
        <div className="cover-title">{review.narrative.title}</div>
        <div className="cover-image"><img src="/plates/cobalt.webp" alt={plateInfo.cobalt.subject} fetchPriority="high"/></div>
        <div className="cover-credit"><div><span>2026 Builder Yearbook</span><strong>{review.displayName}</strong></div><Barcode/></div>
        <Seal/>
      </div>
    </PageLink>
    <PageLink href={cardPath(review.slug)} className="specimen-link"><span className="specimen-dot"/> Open sample edition <Icon name="upRight" size={13}/></PageLink>
  </div>
}
