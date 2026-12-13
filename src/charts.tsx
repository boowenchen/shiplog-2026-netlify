import { useId } from 'react'
import type { Review, Stats } from '../shared/model.ts'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const inks = ['#285cce', '#cc4e3c', '#277763', '#957128', '#5a687b', '#3e4654']

function LanguageChart({ languages }: { languages: Stats['languages'] }) {
  const id = useId()
  const total = languages.reduce((sum, item) => sum + item.count, 0)
  const sorted = [...languages].filter(item => item.count > 0).sort((a, b) => b.count - a.count)
  const items = sorted.slice(0, 5)
  if (sorted.length > 5) items.push({ name: 'Other', count: sorted.slice(5).reduce((a, b) => a + b.count, 0) })
  let offset = 0
  return <div className="chart-block">
    <div className="chart-title"><h3>Language mix</h3><span>Repositories</span></div>
    {total ? <><svg className="mix-chart" viewBox="0 0 400 21" role="img" aria-labelledby={id} preserveAspectRatio="none">
      <title id={id}>{items.map(item => item.name + ', ' + item.count + ' repositories').join('. ')}</title>
      {items.map((item, i) => { const x = offset; const width = item.count * 400 / total; offset += width
        return <rect key={item.name} x={x} y="0" width={width} height="21" fill={inks[i]} stroke="var(--paper)" strokeWidth="1"/>
      })}
    </svg><dl className="chart-legend">{items.map((item, i) => <div key={item.name}>
      <dt><i style={{ backgroundColor: inks[i] }}/>{item.name}</dt><dd>{Math.round(100 * item.count / total)}%</dd>
    </div>)}</dl></> : <p className="empty-chart">No public repository language was recorded in this edition.</p>}
  </div>
}

function ShippingChart({ stats }: { stats: Stats }) {
  const id = useId()
  const peak = Math.max(...stats.months, 1)
  return <div className="chart-block">
    <div className="chart-title"><h3>Shipping velocity</h3><span>Jan — Dec</span></div>
    <svg viewBox="0 0 360 126" role="img" aria-labelledby={id} className="velocity-chart">
      <title id={id}>{stats.velocityLabel + '. ' + months.map((m, i) => m + ' ' + (stats.months[i] ?? 0)).join(', ')}</title>
      {[12, 39, 66, 93].map(y => <line key={y} x1="2" y1={y} x2="358" y2={y} stroke="#c7c0b3" strokeDasharray="2 3"/>)}
      {months.map((month, i) => {
        const value = stats.months[i] ?? 0
        const h = Math.max(value ? 2 : 0, 80 * value / peak)
        return <g key={month}><title>{month + ' · ' + value}</title><rect x={8 + i * 29.8} y={93 - h} width="16" height={h} fill={value === peak ? '#ca4a36' : '#285cce'}/>
          <text x={16 + i * 29.8} y="113" textAnchor="middle" fontSize="10" fill="#444b53" fontFamily="IBM Plex Mono, monospace">{month[0]}</text>
        </g>
      })}
    </svg><p className="chart-caption">{stats.velocityLabel}</p>
  </div>
}

export function AlmanacCharts({ review }: { review: Review }) {
  const { stats } = review
  const owned = new Set(stats.repos.map(repo => (review.handle + '/' + repo.name).toLowerCase()))
  const elsewhere = (stats.contributions ?? []).filter(item => !owned.has(item.fullName.toLowerCase()))
  const sourceLink = (fullName: string, text: string) => {
    if (review.narrative.source === 'sample') return <span>{text}</span>
    return <a href={'https://github.com/' + fullName.split('/').map(encodeURIComponent).join('/')} target="_blank" rel="noreferrer">{text} ↗</a>
  }
  return <section className="telemetry">
    <div className="section-kicker ink-kicker"><span className="kicker-line"/> Field measurements</div>
    <h2>The <em>telemetry.</em></h2>
    <div className="stat-pair"><div><strong>{stats.repoCount.toLocaleString('en-US')}</strong><span>Repositories</span></div>
      <div><strong>{stats.stars.toLocaleString('en-US')}</strong><span>Stars at print</span></div></div>
    <LanguageChart languages={stats.languages}/><ShippingChart stats={stats}/>
    <p className="scope-note">{stats.scopeNote}</p>
    {(stats.repos.length > 0 || elsewhere.length > 0) && <div className="source-index">
      <div className="chart-title"><h3>Repository index</h3></div>
      <ul>{stats.repos.slice(0, 4).map(repo => <li key={repo.name}>
        {sourceLink(review.handle + '/' + repo.name, repo.name)}<span>{repo.stars.toLocaleString('en-US')} {repo.stars === 1 ? 'star' : 'stars'}</span>
      </li>)}
      {elsewhere.slice(0, 3).map(item => <li key={item.fullName}>
        {sourceLink(item.fullName, item.fullName)}<span>{item.count.toLocaleString('en-US')} {item.count === 1 ? 'commit' : 'commits'}</span>
      </li>)}</ul>
    </div>}
  </section>
}
