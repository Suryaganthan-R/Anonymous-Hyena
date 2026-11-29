import { useState } from 'react'
import CommitGraph from './CommitGraph'
import ProjectCommunity from './ProjectCommunity'
import { ProjectStats, ReadmePanel } from './ProjectInsights'
import TagList from './TagList'
import { myProjectsHref, profileHref } from './routes'
import { useInsights } from './useInsights'

function CopyLinkButton() {
  const [label, setLabel] = useState('Copy link')

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setLabel('Link copied')
    } catch {
      setLabel('Copy it from the address bar')
    }
    window.setTimeout(() => setLabel('Copy link'), 2500)
  }

  return <button type="button" className="secondary-button" onClick={copy} aria-live="polite">{label}</button>
}

/** Everything shown about one published project. */
function ProjectPage({ project, theme, user, visit }) {
  const insights = useInsights(project.id)
  const isOwner = project.maintainerId === user.publicId

  return (
    <>
      <section className="detail-hero">
        <div>
          <span className="section-kicker">{project.category}</span>
          <h1>{project.name}</h1>
          <p>{project.description}</p>
          <div className="hero-links">
            {project.repoUrl && <a className="primary-button repo-link" href={project.repoUrl} target="_blank" rel="noreferrer">View GitHub repository ↗</a>}
            <CopyLinkButton />
            {isOwner && <a className="secondary-button" href={myProjectsHref}>Manage project</a>}
          </div>
        </div>
        <span className="status-badge">{project.status || 'Published'}</span>
      </section>
      {(project.helpSkills?.length > 0 || project.helpDetails) && (
        <section className="detail-panel help-panel" aria-label="Looking for help">
          <span className="mini-label">Looking for help</span>
          {project.helpDetails && <p>{project.helpDetails}</p>}
          <TagList tags={project.helpSkills} label="Skills wanted" />
        </section>
      )}
      <ProjectStats {...insights} />
      <section className="detail-grid detail-grid-history">
        <div className="detail-side">
          <div className="detail-side-inner">
            <div className="detail-panel">
              <span className="mini-label">Repository metadata</span>
              <dl className="detail-list">
                <div><dt>Maintainer</dt><dd>{project.maintainerId ? <a className="profile-link" href={profileHref(project.maintainerId)}>{project.maintainer}</a> : project.maintainer}</dd></div>
                <div><dt>Default branch</dt><dd>{project.version}</dd></div>
                <div><dt>Updated</dt><dd>{new Date(project.updated).toLocaleDateString()}</dd></div>
              </dl>
            </div>
            <ProjectCommunity key={visit} projectId={project.id} user={user} />
          </div>
        </div>
        <div className="detail-panel history-panel">
          <span className="mini-label">Commit history</span>
          <CommitGraph projectId={project.id} branch={project.version} theme={theme} />
        </div>
      </section>
      <ReadmePanel {...insights} project={project} theme={theme} />
    </>
  )
}

export default ProjectPage
