import { createContext, useContext, type AnchorHTMLAttributes, type MouseEvent } from 'react'

export function cardPath(slug: string) {
  return '/?' + new URLSearchParams({ card: slug }).toString()
}

export const Navigation = createContext<(path: string) => void>(() => {})

export function PageLink({ href = '/', onClick, ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const navigate = useContext(Navigation)
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || props.target === '_blank') return
    event.preventDefault()
    navigate(href)
  }
  return <a href={href} onClick={follow} {...props} />
}
