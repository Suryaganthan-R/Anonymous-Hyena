import { useEffect, useState } from 'react'
import TagList from './TagList'
import { requestJson } from './api'
import { plainText } from './plainText'
import { projectHref } from './routes'
import { paginate } from './submissionList'

const PROJECTS_PER_PAGE = 5

function EditForm({ project, onSave, onCancel }) {
  const [description, setDescription] = useState(project.description)
  const [helpSkills, setHelpSkills] = useState(project.helpSkills.join(', '))
  const [helpDetails, setHelpDetails] = useState(project.helpDetails)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSave({ description, helpSkills, helpDetails })
    } catch (cause) {
      setError(cause.message)
      setSaving(false)
    }
  }

  return (
    <form className="my-project-form" onSubmit={submit}>
      <label className="form-field">Project summary<textarea rows={4} maxLength={1200} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      <label className="form-field">Skills you’re looking for<input value={helpSkills} maxLength={260} onChange={(event) => setHelpSkills(event.target.value)} placeholder="React, Reverse engineering, Documentation" /></label>
      <label className="form-field">What help do you need?<textarea rows={3} maxLength={500} value={helpDetails} onChange={(event) => setHelpDetails(event.target.value)} placeholder="Tasks a contributor could pick up" /></label>
      <p className="panel-note">Separate up to 8 skills with commas.{project.status === 'approved' ? ' Changes are public as soon as you save, and staff are notified.' : ''}</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="my-project-actions">
        <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
        <button type="button" className="secondary-button" disabled={saving} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function OwnProject({ project, onSave, onRemove }) {
  const [mode, setMode] = useState('view')
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const state = project.hidden ? 'hidden' : project.status
  const rejected = project.status === 'rejected'

  const remove = async () => {
    setRemoving(true)
    setError('')
    try {
      await onRemove()
    } catch (cause) {
      setError(cause.message)
      setRemoving(false)
    }
  }

  return (
    <article className="detail-panel my-project">
      <div className="my-project-heading">
        <div><span className="mini-label">{project.category}</span><h2>{project.name}</h2></div>
        <span className={`review-status status-${state}`}>{state}</span>
      </div>
      {project.reviewNote && <p className="panel-note">Review note: {project.reviewNote}</p>}
      {mode === 'edit' ? (
        <EditForm project={project} onCancel={() => setMode('view')} onSave={async (changes) => { await onSave(changes); setMode('view') }} />
      ) : <>
        <p>{plainText(project.description) || 'No summary yet.'}</p>
        {project.helpDetails && <p className="panel-note">Help wanted: {project.helpDetails}</p>}
        <TagList tags={project.helpSkills} label="Skills wanted" />
        <p className="panel-note">{project.likes} {project.likes === 1 ? 'like' : 'likes'} · {project.interested} interested · Submitted {new Date(project.createdAt).toLocaleDateString()}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {mode === 'confirm' ? (
          <div className="my-project-actions">
            <span>{rejected ? 'Remove this submission?' : 'Withdraw this project? Its likes and interest requests are deleted too.'}</span>
            <button type="button" className="danger-button" disabled={removing} onClick={remove}>{removing ? 'Removing…' : rejected ? 'Yes, remove' : 'Yes, withdraw'}</button>
            <button type="button" className="secondary-button" disabled={removing} onClick={() => setMode('view')}>Keep it</button>
          </div>
        ) : (
          <div className="my-project-actions">
            {state === 'approved' && <a className="primary-button" href={projectHref(project.id)}>View page</a>}
            <a className="secondary-button" href={project.repoUrl} target="_blank" rel="noreferrer">Repository ↗</a>
            {!rejected && <button type="button" className="secondary-button" onClick={() => setMode('edit')}>Edit</button>}
            <button type="button" className="danger-button" onClick={() => setMode('confirm')}>{rejected ? 'Remove' : 'Withdraw'}</button>
          </div>
        )}
      </>}
    </article>
  )
}

function MyProjects({ onContribute }) {
  const [projects, setProjects] = useState(null)
  const [error, setError] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let cancelled = false
    requestJson('/api/my/projects')
      .then((result) => { if (!cancelled) setProjects(result.projects) })
      .catch((cause) => { if (!cancelled) setError(cause.message) })
    return () => { cancelled = true }
  }, [])

  const save = async (id, changes) => {
    const result = await requestJson(`/api/my/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(changes) })
    setProjects((current) => current.map((item) => item.id === id ? result.project : item))
  }

  const remove = async (id) => {
    await requestJson(`/api/my/projects/${encodeURIComponent(id)}`, { method: 'DELETE' })
    setProjects((current) => current.filter((item) => item.id !== id))
  }

  const pagination = paginate(projects || [], page, PROJECTS_PER_PAGE)

  return (
    <>
      <section className="page-heading">
        <div><span className="section-kicker">YOUR WORK</span><h1>My projects</h1></div>
        <button type="button" className="primary-button" onClick={onContribute}>Submit a project</button>
      </section>
      {error ? <p className="form-error" role="alert">{error}</p>
        : !projects ? <div className="empty-state-card">Loading your projects…</div>
          : !projects.length ? <div className="empty-state-card">You haven’t submitted a project yet.</div>
            : <div className="my-project-list">{pagination.items.map((project) => <OwnProject key={project.id} project={project} onSave={(changes) => save(project.id, changes)} onRemove={() => remove(project.id)} />)}</div>}
      {pagination.pageCount > 1 && <nav className="project-pagination" aria-label="My project pages">
        <button type="button" className="secondary-button" disabled={pagination.page === 1} onClick={() => setPage(pagination.page - 1)}>Previous</button>
        <span aria-live="polite">Page {pagination.page} of {pagination.pageCount}</span>
        <button type="button" className="secondary-button" disabled={pagination.page === pagination.pageCount} onClick={() => setPage(pagination.page + 1)}>Next</button>
      </nav>}
    </>
  )
}

export default MyProjects
