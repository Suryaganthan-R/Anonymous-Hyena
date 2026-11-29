import { useEffect, useState } from 'react'
import TagList from './TagList'
import { requestJson } from './api'
import { plainText } from './plainText'
import { projectHref } from './routes'

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0].toUpperCase()).join('')

/** A contributor's public profile. version changes when the viewer edits their own. */
function ProfilePage({ personId, version, onEdit }) {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    requestJson(`/api/people/${encodeURIComponent(personId)}`)
      .then((result) => { if (!cancelled) setProfile(result) })
      .catch((cause) => { if (!cancelled) setError(cause.message) })
    return () => { cancelled = true }
  }, [personId, version])

  if (error) return <div className="empty-state-card" role="alert">{error}</div>
  if (!profile) return <div className="empty-state-card">Loading profile…</div>

  const { person, projects, likesReceived } = profile
  return (
    <>
      <section className="detail-panel profile-card">
        <span className="profile-avatar" aria-hidden="true">{initials(person.name)}</span>
        <div className="profile-summary">
          <span className="mini-label">Contributor</span>
          <h1>{person.name}</h1>
          <p className="panel-note">
            {person.githubLogin && <><a className="profile-link" href={`https://github.com/${person.githubLogin}`} target="_blank" rel="noreferrer">github.com/{person.githubLogin} ↗</a> · </>}
            Joined {new Date(person.joinedAt).toLocaleDateString()}
          </p>
          {person.bio && <p>{person.bio}</p>}
          {person.skills.length ? <TagList tags={person.skills} label="Skills" /> : <p className="panel-note">No skills listed yet.</p>}
          {person.isSelf && <button type="button" className="secondary-button" onClick={onEdit}>Edit profile</button>}
        </div>
        <dl className="stat-tiles">
          <div><dt>Projects</dt><dd>{projects.length}</dd></div>
          <div><dt>Likes received</dt><dd>{likesReceived}</dd></div>
        </dl>
      </section>
      <section className="profile-projects" aria-label="Published projects">
        <h2>Published projects</h2>
        {projects.length ? <div className="project-grid">{projects.map((project) => <article key={project.id} className="project-card">
          <div className="project-meta"><h3>{project.name}</h3><p>{plainText(project.description)}</p></div>
          <div className="card-tags"><span>{project.category}</span><span>♥ {project.likes}</span></div>
          <TagList tags={project.helpSkills} label="Skills wanted" limit={3} />
          <a className="card-button" href={projectHref(project.id)}>View project →</a>
        </article>)}</div> : <div className="empty-state-card">No published projects yet.</div>}
      </section>
    </>
  )
}

export default ProfilePage
