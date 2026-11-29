import { useEffect, useRef, useState } from 'react'
import { nextHeaderState } from './headerScroll'

// An open menu, or keyboard focus inside the header, keeps it on screen.
const inUse = 'details[open], .notification-popover, :focus-visible'

/** Hides a sticky header while the page scrolls down and shows it on the way up. */
export const useAutoHideHeader = () => {
  const ref = useRef(null)
  const [hidden, setHidden] = useState(false)
  const state = useRef({ hidden: false, anchor: 0 })

  useEffect(() => {
    const onScroll = () => {
      // Clamped so the rubber-band bounce on phones is not read as scrolling.
      const furthest = Math.max(document.documentElement.scrollHeight - window.innerHeight, 0)
      const y = Math.min(Math.max(window.scrollY, 0), furthest)
      state.current = nextHeaderState(state.current, y, Boolean(ref.current?.querySelector(inUse)))
      setHidden(state.current.hidden)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Moving to the header with the keyboard brings it back.
  const show = () => {
    state.current = { hidden: false, anchor: window.scrollY }
    setHidden(false)
  }

  return { ref, hidden, show }
}
