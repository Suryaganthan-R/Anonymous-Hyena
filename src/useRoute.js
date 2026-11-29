import { useEffect, useState } from 'react'
import { parseRoute } from './routes'

const returnKey = 'anonymous-hyena-return-route'

export const useRoute = () => {
  const [hash, setHash] = useState(() => window.location.hash)
  useEffect(() => {
    const update = () => setHash(window.location.hash)
    window.addEventListener('hashchange', update)
    window.addEventListener('popstate', update)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('popstate', update)
    }
  }, [])
  return parseRoute(hash)
}

/** Replaces the address without reloading, and tells useRoute about it. */
export const setAddress = (url, { replace = false } = {}) => {
  window.history[replace ? 'replaceState' : 'pushState'](null, '', url)
  window.dispatchEvent(new Event('popstate'))
}

/* Signing in leaves the site, so the page being viewed is remembered for the way back. */
export const saveReturnRoute = () => {
  try {
    const { hash } = window.location
    if (hash.startsWith('#/')) window.sessionStorage.setItem(returnKey, hash)
    else window.sessionStorage.removeItem(returnKey)
  } catch {
    // Storage can be blocked; sign-in then returns to the main page.
  }
}

export const takeReturnRoute = () => {
  try {
    const hash = window.sessionStorage.getItem(returnKey)
    window.sessionStorage.removeItem(returnKey)
    return hash?.startsWith('#/') ? hash : ''
  } catch {
    return ''
  }
}
