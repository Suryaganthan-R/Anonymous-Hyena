import { useLayoutEffect, useState } from 'react'
import { applyTheme, initialTheme } from './theme'

/** The chosen theme, applied to the document before the browser paints. */
export const useTheme = () => {
  const [theme, setTheme] = useState(initialTheme)
  useLayoutEffect(() => applyTheme(theme), [theme])
  return [theme, setTheme]
}
