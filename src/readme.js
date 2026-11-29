const palettes = {
  cyber: { text: '#e6e8ff', muted: '#a9acd0', background: '#0a0918', surface: '#15132e', line: '#3b2d66', link: '#22e6ff' },
  neobrutalism: { text: '#0a0a0a', muted: '#33302a', background: '#ffffff', surface: '#fff4dc', line: '#0a0a0a', link: '#2b44e8' },
}

const hasScheme = (value) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(value)

/**
 * A standalone page for GitHub's rendered README. It is shown in a sandboxed
 * frame, so nothing in it can run or reach this site. Links and images written
 * relative to the repository are pointed back at GitHub.
 */
export const buildReadmeDocument = (html, { repoUrl, branch, theme }) => {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  const ref = String(branch).split('/').map(encodeURIComponent).join('/')
  const resolve = (value, kind) => {
    try {
      return new URL(value.replace(/^\/+/, ''), `${repoUrl}/${kind}/${ref}/`).href
    } catch {
      return value
    }
  }

  parsed.querySelectorAll('script, base, meta').forEach((element) => element.remove())
  parsed.querySelectorAll('img[src], source[src]').forEach((element) => {
    const source = element.getAttribute('src')
    if (!hasScheme(source)) element.setAttribute('src', resolve(source, 'raw'))
  })
  parsed.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href')
    if (href.startsWith('#')) link.setAttribute('href', `${repoUrl}${href}`)
    else if (!hasScheme(href)) link.setAttribute('href', resolve(href, 'blob'))
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  })

  const color = palettes[theme] || palettes.cyber
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><style>
    :root { color-scheme: ${theme === 'neobrutalism' ? 'light' : 'dark'}; }
    body { margin: 0; padding: 4px 18px 18px; background: ${color.background}; color: ${color.text}; font: 15px/1.65 system-ui, -apple-system, "Segoe UI", sans-serif; overflow-wrap: anywhere; }
    h1, h2, h3, h4 { line-height: 1.3; margin: 1.3em 0 0.5em; }
    h1, h2 { padding-bottom: 0.3em; border-bottom: 1px solid ${color.line}; }
    a { color: ${color.link}; }
    img, video { max-width: 100%; height: auto; }
    pre { overflow: auto; padding: 12px; border: 1px solid ${color.line}; border-radius: 6px; background: ${color.surface}; overflow-wrap: normal; }
    code { font-family: ui-monospace, monospace; font-size: 0.9em; }
    :not(pre) > code { padding: 0.1em 0.35em; border-radius: 4px; background: ${color.surface}; }
    table { display: block; max-width: 100%; overflow: auto; border-collapse: collapse; overflow-wrap: normal; }
    th, td { padding: 6px 12px; border: 1px solid ${color.line}; }
    blockquote { margin: 0; padding: 0 1em; border-left: 4px solid ${color.line}; color: ${color.muted}; }
    hr { border: 0; border-top: 1px solid ${color.line}; }
    .anchor, .octicon { display: none; }
  </style></head><body>${parsed.body.innerHTML}</body></html>`
}
