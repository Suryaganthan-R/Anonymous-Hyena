import cyberCss from './cyber.css?inline'
import neobrutalismCss from './neobrutalism.css?inline'

const STORAGE_KEY = 'anonymous-hyena-theme'
const stylesheets = { cyber: cyberCss, neobrutalism: neobrutalismCss }

const readStoredTheme = () => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return Object.hasOwn(stylesheets, stored) ? stored : 'cyber'
  } catch {
    return 'cyber'
  }
}

let styleElement = null

/*
 * Only the active theme's stylesheet is in the document, so neither theme has to
 * be scoped against the other. Both are bundled, which makes switching instant.
 */
export const applyTheme = (theme) => {
  if (!styleElement) {
    styleElement = document.createElement('style')
    document.head.append(styleElement)
  }
  if (styleElement.dataset.theme === theme) return
  styleElement.dataset.theme = theme
  styleElement.textContent = stylesheets[theme]
  try {
    window.localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Storage can be blocked; the choice then lasts until the page is reloaded.
  }
}

export const initialTheme = readStoredTheme()
