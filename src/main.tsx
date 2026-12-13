import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import { useCallback, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Brand, Icon } from './graphics.tsx'
import { Home } from './home.tsx'
import { Navigation, PageLink } from './navigation.tsx'
import { Reader } from './reader.tsx'
import './style.css'

function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href))
  const slug = url.searchParams.get('card')
  const navigate = useCallback((path: string) => {
    if (path !== window.location.pathname + window.location.search + window.location.hash) history.pushState(null, '', path)
    setUrl(new URL(window.location.href))
  }, [])
  useLayoutEffect(() => {
    function restore() { setUrl(new URL(window.location.href)) }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  useLayoutEffect(() => {
    if (slug === null) document.title = 'ShipLog 2026 — The Builder Yearbook'
    if (url.hash === '#almanac' && slug === null) {
      document.getElementById('almanac')?.scrollIntoView({ block: 'start' })
    } else window.scrollTo(0, 0)
  }, [url, slug])
  return <Navigation.Provider value={navigate}>
    <a className="skip" href="#main-content">Skip to content</a>
    <header className="masthead"><div className="container masthead-inner">
      <Brand/>
      <nav aria-label="Main navigation">
        <PageLink href="/" className={'nav-link ' + (slug === null && !url.hash ? 'active' : '')}>Generator</PageLink>
        <PageLink href="/#almanac" className={'nav-link ' + (url.hash === '#almanac' ? 'active' : '')}>Almanac</PageLink>
      </nav>
      <PageLink className="nav-sample" href="/?card=orbital-architect" aria-label="Sample edition"><Icon name="book" size={16}/><span>Sample edition</span><Icon name="upRight" size={13}/></PageLink>
    </div></header>
    {slug !== null ? <Reader key={slug} slug={slug}/> : <Home/>}
    <footer className="footer"><div className="container footer-inner"><Brand/>
      <span>Independent builder yearbooks · 2026</span><PageLink href="/">Back to the press <Icon name="up" size={14}/></PageLink>
    </div></footer>
  </Navigation.Provider>
}

createRoot(document.getElementById('root')!).render(<App/>)
