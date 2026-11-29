import { useEffect, useState } from 'react'
import LikeButton from './LikeButton'
import { requestJson } from './api'
import { paginate } from './submissionList'
import './ProjectCommunity.css'

const INTERESTED_PER_PAGE = 3

function InterestForm({ user, saving, onSubmit }) {
  const [name, setName] = useState(user.name || '')
  const [email, setEmail] = useState(user.contactEmail || user.email || '')
  const [githubUrl, setGithubUrl] = useState(user.github ? `https://github.com/${user.github.login}` : '')

  const submit = (event) => {
    event.preventDefault()
    onSubmit({ name, email, githubUrl })
  }

  return (
    <form className="community-form" onSubmit={submit}>
      <h3>Interested in contributing?</h3>
      <label className="form-field">Name<input required maxLength={80} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="form-field">Email<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label className="form-field">GitHub profile link<input type="url" required maxLength={100} value={githubUrl} onChange={(event) => setGithubUrl(event.target.value)} placeholder="https://github.com/username" /></label>
      <p className="community-note">These details are shared with the project owner.</p>
      <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Sending…' : 'I’m interested'}</button>
    </form>
  )
}

function InterestedList({ people }) {
  const [page, setPage] = useState(1)
  const pagination = paginate(people, page, INTERESTED_PER_PAGE)

  return (
    <div className="community-interested">
      <h3>Interested contributors ({people.length})</h3>
      {people.length ? <ul>{pagination.items.map((person) => <li key={`${person.githubUrl} ${person.email}`}>
        <div><strong title={person.name}>{person.name}</strong><time dateTime={person.createdAt}>{new Date(person.createdAt).toLocaleDateString()}</time></div>
        <a href={`mailto:${person.email}`} title={person.email}>{person.email}</a>
        <a href={person.githubUrl} title={person.githubUrl} target="_blank" rel="noreferrer">{person.githubUrl.replace('https://', '')} ↗</a>
      </li>)}</ul> : <p className="community-note">Nobody yet. You’ll get a notification when someone is interested.</p>}
      {pagination.pageCount > 1 && <nav className="project-pagination community-pagination" aria-label="Interested contributor pages">
        <button type="button" className="secondary-button" aria-label="Previous page" disabled={pagination.page === 1} onClick={() => setPage(pagination.page - 1)}>←</button>
        <span aria-live="polite">Page {pagination.page} of {pagination.pageCount}</span>
        <button type="button" className="secondary-button" aria-label="Next page" disabled={pagination.page === pagination.pageCount} onClick={() => setPage(pagination.page + 1)}>→</button>
      </nav>}
    </div>
  )
}

/** Likes for a project, plus the interest form, or the responses for its owner. */
function ProjectCommunity({ projectId, user }) {
  const projectUrl = `/api/projects/${encodeURIComponent(projectId)}`
  const [community, setCommunity] = useState(null)
  const [error, setError] = useState('')
  const [liking, setLiking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    requestJson(`${projectUrl}/community`)
      .then((result) => { if (!cancelled) setCommunity(result) })
      .catch((cause) => { if (!cancelled) setError(cause.message) })
    return () => { cancelled = true }
  }, [projectUrl, attempt])

  const setLiked = async (liked) => {
    const previous = { liked: community.liked, likes: community.likes }
    setError('')
    setLiking(true)
    setCommunity((current) => ({ ...current, liked, likes: current.likes + (liked ? 1 : -1) }))
    try {
      const result = await requestJson(`${projectUrl}/like`, { method: 'PUT', body: JSON.stringify({ liked }) })
      setCommunity((current) => ({ ...current, ...result }))
    } catch (cause) {
      setCommunity((current) => ({ ...current, ...previous }))
      setError(cause.message)
    } finally {
      setLiking(false)
    }
  }

  const changeInterest = async (options) => {
    setError('')
    setSaving(true)
    try {
      const result = await requestJson(`${projectUrl}/interest`, options)
      setCommunity((current) => ({ ...current, interest: result.interest ?? null }))
    } catch (cause) {
      setError(cause.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="detail-panel community-panel">
      <span className="mini-label">Community</span>
      {!community ? (
        error
          ? <><p className="form-error" role="alert">{error}</p><button type="button" className="secondary-button" onClick={() => { setError(''); setAttempt((value) => value + 1) }}>Try again</button></>
          : <p className="community-note" role="status">Loading…</p>
      ) : (
        <div className="community-scroll">
          <LikeButton liked={community.liked} count={community.likes} disabled={liking} onChange={setLiked} />
          {error && <p className="form-error" role="alert">{error}</p>}
          {community.isOwner ? <InterestedList people={community.interested} /> : community.interest ? (
            <div className="community-sent" role="status">
              <h3>You’ve expressed interest</h3>
              <p className="community-note">The project owner can see these details:</p>
              <ul><li>{community.interest.name}</li><li>{community.interest.email}</li><li>{community.interest.githubUrl}</li></ul>
              <button type="button" className="secondary-button" disabled={saving} onClick={() => changeInterest({ method: 'DELETE' })}>{saving ? 'Withdrawing…' : 'Withdraw interest'}</button>
            </div>
          ) : <InterestForm user={user} saving={saving} onSubmit={(details) => changeInterest({ method: 'POST', body: JSON.stringify(details) })} />}
        </div>
      )}
    </div>
  )
}

export default ProjectCommunity
