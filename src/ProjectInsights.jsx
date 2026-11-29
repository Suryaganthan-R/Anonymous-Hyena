import { useMemo } from 'react'
import { buildReadmeDocument } from './readme'

const maxLanguages = 5

const topLanguages = (languages) => {
  if (languages.length <= maxLanguages + 1) return languages
  const rest = languages.slice(maxLanguages).reduce((sum, language) => sum + language.percent, 0)
  return [...languages.slice(0, maxLanguages), { name: 'Other', percent: Math.round(rest * 10) / 10 }]
}

export function ProjectStats({ loading, stats }) {
  const languages = topLanguages(stats?.languages || [])
  return (
    <section className="detail-panel stats-panel" aria-label="Repository figures">
      <span className="mini-label">Repository figures</span>
      {!stats ? <p className="panel-note" role="status">{loading ? 'Loading repository figures…' : 'Repository figures aren’t available right now.'}</p> : (
        <div className="stats-body">
          <dl className="stat-tiles">
            <div><dt>Stars</dt><dd>{stats.stars.toLocaleString()}</dd></div>
            <div><dt>Contributors</dt><dd>{stats.contributors?.toLocaleString() ?? '—'}</dd></div>
            <div><dt>Open issues &amp; PRs</dt><dd>{stats.openIssues.toLocaleString()}</dd></div>
          </dl>
          <div className="languages">
            <h3>Languages</h3>
            {languages.length ? <>
              <div className="language-bar" aria-hidden="true">{languages.map((language, index) => <span key={language.name} className={`language-${index}`} style={{ flexGrow: Math.max(language.percent, 0.5) }} />)}</div>
              <ul>{languages.map((language, index) => <li key={language.name}><span className={`language-dot language-${index}`} aria-hidden="true" />{language.name} <span>{language.percent}%</span></li>)}</ul>
            </> : <p className="panel-note">No languages detected.</p>}
          </div>
        </div>
      )}
    </section>
  )
}

export function ReadmePanel({ loading, readme, project, theme }) {
  const page = useMemo(
    () => readme ? buildReadmeDocument(readme, { repoUrl: project.repoUrl, branch: project.version, theme }) : '',
    [readme, project.repoUrl, project.version, theme],
  )

  return (
    <section className="detail-panel readme-panel" aria-label="README">
      <span className="mini-label">README</span>
      {page ? <iframe className="readme-frame" title={`README of ${project.name}`} sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={page} />
        : <p className="panel-note" role="status">{loading ? 'Loading README…' : readme === '' ? 'This repository has no README.' : <>The README can’t be shown here right now. <a href={`${project.repoUrl}#readme`} target="_blank" rel="noreferrer">Read it on GitHub ↗</a></>}</p>}
    </section>
  )
}
