import { randomUUID } from 'node:crypto'
import { createOrganizationRepository, GithubOrgError } from './githubOrg.js'
import { getCommitHistory, GithubHistoryError, maxHistoryPage } from './githubHistory.js'
import { interestNotificationId } from './database.js'
import { emailInterestAlert, emailSubmissionAlert } from './mailer.js'
import { handleCommunityRequest } from './communityApi.js'
import { parseTags } from './tags.js'

const memberRoles = new Set(['user', 'manager', 'admin', 'superadmin'])
const staffRoles = new Set(['manager', 'admin', 'superadmin'])
const adminRoles = new Set(['admin', 'superadmin'])
const submissionCategories = new Set(['Tool', 'Research', 'Framework', 'Other'])
const assignableRoles = new Set(['user', 'manager', 'admin'])
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const githubLoginPattern = /^[a-z\d](?:[a-z\d-]{0,38})$/i

const send = (response, status, body, headers = {}) => {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers })
  response.end(JSON.stringify(body))
}

const readJson = async (request) => {
  if (!request.headers['content-type']?.includes('application/json')) {
    const error = new Error('Send this request as JSON.')
    error.status = 415
    throw error
  }

  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 32_768) {
      const error = new Error('The request is too large.')
      error.status = 413
      throw error
    }
    chunks.push(chunk)
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString() || '{}')
  } catch {
    const error = new Error('The request body must contain valid JSON.')
    error.status = 400
    throw error
  }
}

const publicProject = (project) => ({
  id: project.id,
  name: project.name,
  description: project.description || project.repositoryDescription,
  category: project.category,
  status: 'Published',
  maintainer: project.repoOwner,
  version: project.defaultBranch,
  contributors: 0,
  updated: project.pushedAt || project.createdAt,
  repoUrl: project.repoUrl,
  featured: project.featured,
})

export const listPublicProjects = (database, projects = database.listApprovedSubmissions()) => {
  const extras = database.getPublicProjectExtras()
  return projects.map((project) => ({ ...publicProject(project), ...extras.get(project.id) }))
}

const reviewProject = (project) => ({
  id: project.id,
  name: project.name,
  description: project.description,
  category: project.category,
  repoUrl: project.repoUrl,
  repoOwner: project.repoOwner,
  status: project.status,
  hidden: project.hidden,
  featured: project.featured,
  submitterName: project.submitterName,
  submitterGithub: project.submitterGithub,
  createdAt: project.createdAt,
  reviewedAt: project.reviewedAt,
  reviewNote: project.reviewNote,
  githubOrgRepoId: project.githubOrgRepoId,
  githubOrgRepoName: project.githubOrgRepoName,
  githubOrgRepoUrl: project.githubOrgRepoUrl,
  githubSyncStatus: project.githubSyncStatus,
  githubSyncedAt: project.githubSyncedAt,
})

// The user ID stays on the server.
const publicInterest = ({ personId, name, email, githubUrl, message, status, createdAt }) => ({ personId, name, email, githubUrl, message, status, createdAt })

/** A canonical profile link, or null when the value is not a GitHub profile. */
const githubProfileUrl = (value) => {
  try {
    const url = new URL(value)
    const segments = url.pathname.split('/').filter(Boolean)
    const isProfile = url.protocol === 'https:' && ['github.com', 'www.github.com'].includes(url.hostname)
      && segments.length === 1 && githubLoginPattern.test(segments[0])
    return isProfile ? `https://github.com/${segments[0]}` : null
  } catch {
    return null
  }
}

const currentUser = (cookies, sessions, database) => {
  const googleId = cookies.session && sessions.get(cookies.session)
  return googleId ? database.getUser(googleId) : null
}

const denied = (response, user, roles) => {
  if (!user) {
    send(response, 401, { error: 'Sign in with Google to continue.' })
    return true
  }
  if (!roles.has(user.role)) {
    send(response, 403, { error: 'You do not have permission to do that.' })
    return true
  }
  return false
}

export const handleApiRequest = async (request, response, cookies, sessions, database) => {
  const { method } = request
  const pathname = new URL(request.url, 'http://localhost').pathname
  const user = currentUser(cookies, sessions, database)

  if (method === 'GET' && pathname === '/auth/session') {
    return send(response, user ? 200 : 401, { user })
  }

  if (method === 'POST' && pathname === '/auth/logout') {
    sessions.delete(cookies.session)
    return send(response, 200, { ok: true }, { 'set-cookie': 'session=; Max-Age=0; HttpOnly; SameSite=Lax; Path=/' })
  }

  if (method === 'GET' && pathname === '/api/projects') {
    if (denied(response, user, memberRoles)) return true
    return send(response, 200, { projects: listPublicProjects(database) })
  }

  const commitsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/commits$/)
  if (method === 'GET' && commitsMatch) {
    if (denied(response, user, memberRoles)) return true
    const page = Number(new URL(request.url, 'http://localhost').searchParams.get('page') || 1)
    if (!Number.isInteger(page) || page < 1 || page > maxHistoryPage) return send(response, 400, { error: 'Choose a valid history page.' })
    const project = database.getSubmission(commitsMatch[1])
    if (!project || project.status !== 'approved' || project.hidden) return send(response, 404, { error: 'Project not found.' })
    try {
      return send(response, 200, await getCommitHistory(project, page))
    } catch (cause) {
      if (cause instanceof GithubHistoryError) return send(response, cause.status, { error: cause.message })
      throw cause
    }
  }

  if (await handleCommunityRequest({ request, response, method, pathname, user, database, send, readJson, denied, listPublicProjects })) return true

  const communityMatch = pathname.match(/^\/api\/projects\/([^/]+)\/(community|like|interest)$/)
  if (communityMatch) {
    const [, projectId, resource] = communityMatch
    const route = `${method} ${resource}`
    if (!['GET community', 'PUT like', 'POST interest', 'DELETE interest'].includes(route)) {
      return send(response, 404, { error: 'API route not found.' })
    }
    if (denied(response, user, memberRoles)) return true
    const project = database.getSubmission(projectId)
    if (!project || project.status !== 'approved' || project.hidden) return send(response, 404, { error: 'Project not found.' })
    const isOwner = project.submitterId === user.id

    if (route === 'GET community') {
      const interest = database.getInterest(project.id, user.id)
      return send(response, 200, {
        ...database.getLikes(project.id, user.id),
        isOwner,
        interest: interest ? publicInterest(interest) : null,
        // Contact details are only ever sent to the project owner.
        ...(isOwner ? { interested: database.listInterests(project.id).map(publicInterest) } : {}),
      })
    }

    if (route === 'PUT like') {
      const body = await readJson(request)
      if (typeof body.liked !== 'boolean') return send(response, 400, { error: 'Say whether the project is liked.' })
      return send(response, 200, database.setLike(project.id, user.id, body.liked))
    }

    if (route === 'DELETE interest') {
      return database.deleteInterest(project.id, user.id)
        ? send(response, 200, { ok: true })
        : send(response, 404, { error: 'You have not registered interest in this project.' })
    }

    if (isOwner) return send(response, 409, { error: 'This is your own project.' })
    const body = await readJson(request)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const githubUrl = githubProfileUrl(typeof body.githubUrl === 'string' ? body.githubUrl.trim() : '')
    if (!name || name.length > 80) return send(response, 400, { error: 'Name is required and must be 80 characters or fewer.' })
    if (!emailPattern.test(email) || email.length > 254) return send(response, 400, { error: 'Enter a valid email address.' })
    if (!githubUrl) return send(response, 400, { error: 'Enter your GitHub profile link, such as https://github.com/username.' })
    const message = typeof body.message === 'string' ? body.message.trim() : ''
    if (message.length > 500) return send(response, 400, { error: 'Your message must be 500 characters or fewer.' })
    if (!database.createInterest({ submissionId: project.id, userId: user.id, name, email, githubUrl, message })) {
      return send(response, 409, { error: 'You have already registered interest in this project.' })
    }
    database.createNotification({
      id: interestNotificationId(project.id, user.id),
      userId: project.submitterId,
      kind: 'project_interest',
      message: `${name} is interested in contributing to "${project.name}". Open the project to see their details.`,
      submissionId: project.id,
    })
    // Not awaited: a slow mail server must not delay the response.
    emailInterestAlert(database, { owner: database.getUser(project.submitterId), project, personName: name, personId: user.id })
    return send(response, 201, { interest: publicInterest(database.getInterest(project.id, user.id)) })
  }

  if (method === 'GET' && pathname === '/api/notifications') {
    if (denied(response, user, memberRoles)) return true
    return send(response, 200, { notifications: database.listNotifications(user.id) })
  }

  if (method === 'PATCH' && pathname === '/api/notifications') {
    if (denied(response, user, memberRoles)) return true
    const body = await readJson(request)
    const notificationIds = Array.isArray(body.ids) ? body.ids.filter((id) => typeof id === 'string').slice(0, 50) : []
    database.markNotificationsRead(user.id, notificationIds)
    return send(response, 200, { notifications: database.listNotifications(user.id) })
  }

  if (method === 'POST' && pathname === '/api/profile') {
    if (denied(response, user, memberRoles)) return true
    const body = await readJson(request)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const contactEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase() : ''
    const bio = typeof body.bio === 'string' ? body.bio.trim() : ''
    if (!name || name.length > 80) return send(response, 400, { error: 'Name is required and must be 80 characters or fewer.' })
    if (contactEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 254)) {
      return send(response, 400, { error: 'Enter a valid contact email address.' })
    }
    if (bio.length > 500) return send(response, 400, { error: 'Bio must be 500 characters or fewer.' })
    // Skills are left as they are when a request does not mention them.
    const skills = body.skills === undefined ? user.skills : parseTags(body.skills)
    if (!skills) return send(response, 400, { error: 'List up to 8 skills of 30 characters or fewer.' })
    database.updateProfile(user.id, { name, contactEmail, bio })
    return send(response, 200, { user: database.updateSkills(user.id, skills) })
  }

  if (method === 'POST' && pathname === '/api/projects') {
    if (denied(response, user, memberRoles)) return true
    if (!user.github) return send(response, 409, { error: 'Connect your GitHub account before submitting a repository.' })
    const body = await readJson(request)
    if (!submissionCategories.has(body.category)) return send(response, 400, { error: 'Choose a valid project category.' })
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    if (description.length > 1200) return send(response, 400, { error: 'Project summary must be 1,200 characters or fewer.' })

    let repositoryUrl
    let owner
    let repositoryName
    try {
      repositoryUrl = new URL(body.repoUrl)
      const segments = repositoryUrl.pathname.split('/').filter(Boolean)
      if (repositoryUrl.protocol !== 'https:' || repositoryUrl.hostname !== 'github.com' || segments.length !== 2) throw new Error()
      owner = decodeURIComponent(segments[0])
      repositoryName = decodeURIComponent(segments[1]).replace(/\.git$/i, '')
    } catch {
      return send(response, 400, { error: 'Enter a public GitHub repository URL, such as https://github.com/owner/project.' })
    }
    if (owner.toLowerCase() !== user.github.login.toLowerCase()) {
      return send(response, 403, { error: 'Submit a public repository owned by your connected GitHub account.' })
    }

    const githubResponse = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repositoryName)}`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'anonymous-hyena' },
    })
    if (githubResponse.status === 404) return send(response, 404, { error: 'That repository could not be found or is not public.' })
    if (!githubResponse.ok) return send(response, 502, { error: 'GitHub could not verify this repository. Try again shortly.' })
    const repository = await githubResponse.json()
    if (repository.private || repository.owner?.login?.toLowerCase() !== user.github.login.toLowerCase()) {
      return send(response, 403, { error: 'Only public repositories owned by your connected GitHub account can be submitted.' })
    }

    const repoUrl = `https://github.com/${repository.owner.login}/${repository.name}`
    if (database.findActiveSubmission(repoUrl)) {
      return send(response, 409, { error: 'This repository is already published or waiting for review.' })
    }

    const submission = {
      id: randomUUID(),
      repoOwner: repository.owner.login,
      repoName: repository.name,
      repoUrl,
      description,
      repositoryDescription: repository.description || '',
      category: body.category,
      defaultBranch: repository.default_branch || 'main',
      pushedAt: repository.pushed_at || new Date().toISOString(),
      submittedBy: user.id,
    }
    database.createSubmission(submission)
    emailSubmissionAlert(database, { submitterName: user.name, repositoryName: submission.repoName, repoUrl: submission.repoUrl })
    return send(response, 201, { submission: { id: submission.id, name: submission.repoName, status: 'pending' } })
  }

  if (method === 'GET' && pathname === '/api/admin/submissions') {
    if (denied(response, user, staffRoles)) return true
    return send(response, 200, { submissions: database.listSubmissions().map(reviewProject) })
  }

  if (method === 'PATCH' && pathname === '/api/admin/submissions') {
    if (denied(response, user, staffRoles)) return true
    const body = await readJson(request)
    if (typeof body.id !== 'string' || !['approved', 'rejected'].includes(body.status)) {
      return send(response, 400, { error: 'A submission ID and valid review decision are required.' })
    }
    const reviewNote = typeof body.reviewNote === 'string' ? body.reviewNote.trim().slice(0, 500) : ''
    const submission = database.reviewSubmission(body.id, user.id, body.status, reviewNote)
    if (submission && reviewNote) {
      const decision = body.status === 'approved' ? 'approved' : 'not approved'
      database.createNotification({
        userId: submission.submitterId,
        kind: 'project_review',
        message: `Your project "${submission.name}" was ${decision}. Reviewer note: ${reviewNote}`,
        submissionId: submission.id,
      })
    }
    return submission
      ? send(response, 200, { submission: reviewProject(submission) })
      : send(response, 404, { error: 'Submission not found.' })
  }

  const githubSyncMatch = pathname.match(/^\/api\/admin\/submissions\/([^/]+)\/github-sync$/)
  if (method === 'POST' && githubSyncMatch) {
    if (denied(response, user, staffRoles)) return true
    const submissionId = decodeURIComponent(githubSyncMatch[1])
    const submission = database.getSubmission(submissionId)
    if (!submission) return send(response, 404, { error: 'Submission not found.' })
    if (submission.status !== 'approved') return send(response, 409, { error: 'Only approved projects can be synchronized.' })
    if (submission.githubSyncStatus === 'synced') {
      return send(response, 200, { submission: reviewProject(submission), alreadySynced: true })
    }
    if (submission.githubSyncStatus === 'syncing') {
      return send(response, 409, { error: 'Synchronization is already in progress.' })
    }
    if (!database.claimGithubSync(submissionId)) {
      const current = database.getSubmission(submissionId)
      return current?.githubSyncStatus === 'synced'
        ? send(response, 200, { submission: reviewProject(current), alreadySynced: true })
        : send(response, 409, { error: 'Synchronization is already in progress.' })
    }
    try {
      const repository = await createOrganizationRepository(submission)
      return send(response, 201, { submission: reviewProject(database.saveGithubSync(submissionId, repository)) })
    } catch (cause) {
      database.markGithubSyncFailed(submissionId)
      if (cause instanceof GithubOrgError) return send(response, cause.status, { error: cause.message })
      throw cause
    }
  }

  if (method === 'PATCH' && pathname === '/api/admin/submissions/visibility') {
    if (denied(response, user, staffRoles)) return true
    const body = await readJson(request)
    if (typeof body.id !== 'string' || typeof body.hidden !== 'boolean') {
      return send(response, 400, { error: 'A project ID and hidden state are required.' })
    }
    const submission = database.setSubmissionHidden(body.id, body.hidden)
    return submission
      ? send(response, 200, { submission: reviewProject(submission) })
      : send(response, 404, { error: 'Approved project not found.' })
  }

  if (method === 'PATCH' && pathname === '/api/admin/submissions/showcase') {
    if (denied(response, user, adminRoles)) return true
    const body = await readJson(request)
    if (typeof body.id !== 'string' || typeof body.featured !== 'boolean') {
      return send(response, 400, { error: 'A project ID and featured state are required.' })
    }
    const submission = database.setSubmissionFeatured(body.id, body.featured)
    return submission
      ? send(response, 200, { submission: reviewProject(submission) })
      : send(response, 404, { error: 'Approved project not found.' })
  }

  if (method === 'DELETE' && pathname === '/api/admin/submissions') {
    if (denied(response, user, staffRoles)) return true
    const id = new URL(request.url, 'http://localhost').searchParams.get('id')
    if (!id) return send(response, 400, { error: 'A project ID is required.' })
    return database.deleteSubmission(id)
      ? send(response, 200, { ok: true })
      : send(response, 404, { error: 'Approved project not found.' })
  }

  if (method === 'GET' && pathname === '/api/admin/users') {
    if (denied(response, user, adminRoles)) return true
    return send(response, 200, { users: database.listUsers(), invites: database.listInvites() })
  }

  if (method === 'POST' && pathname === '/api/admin/users') {
    if (denied(response, user, adminRoles)) return true
    const body = await readJson(request)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return send(response, 400, { error: 'Enter a valid email address.' })
    }
    if (email === 'mistermanuniq@gmail.com') return send(response, 403, { error: 'The superadmin account cannot be invited or replaced.' })
    if (database.findUserByEmail(email)) return send(response, 409, { error: 'This email already belongs to a user.' })
    if (typeof body.role !== 'string' || !assignableRoles.has(body.role)) {
      return send(response, 400, { error: 'Choose a user, manager, or admin role.' })
    }
    if (name.length > 80) return send(response, 400, { error: 'Name must be 80 characters or fewer.' })
    try {
      const invite = database.createInvite({ email, name: name || email.split('@')[0], role: body.role, invitedBy: user.id })
      return send(response, 201, { invite })
    } catch (cause) {
      if (String(cause.message).includes('UNIQUE')) return send(response, 409, { error: 'An invitation already exists for this email.' })
      throw cause
    }
  }

  if (method === 'DELETE' && pathname === '/api/admin/users') {
    if (denied(response, user, adminRoles)) return true
    const id = new URL(request.url, 'http://localhost').searchParams.get('id')
    if (!id) return send(response, 400, { error: 'A user ID is required.' })
    if (id === user.id) return send(response, 400, { error: 'You cannot delete your own account.' })
    const target = database.getUser(id)
    if (!target) return send(response, 404, { error: 'User not found.' })
    if (target.role === 'superadmin') return send(response, 403, { error: 'The superadmin account is protected.' })
    database.deleteUser(id)
    return send(response, 200, { ok: true })
  }

  if (method === 'DELETE' && pathname === '/api/admin/invites') {
    if (denied(response, user, adminRoles)) return true
    const id = new URL(request.url, 'http://localhost').searchParams.get('id')
    if (!id) return send(response, 400, { error: 'An invitation ID is required.' })
    return database.deleteInvite(id)
      ? send(response, 200, { ok: true })
      : send(response, 404, { error: 'Invitation not found.' })
  }

  if (method === 'PATCH' && pathname === '/api/admin/users/role') {
    if (denied(response, user, adminRoles)) return true
    const body = await readJson(request)
    if (typeof body.id !== 'string' || !assignableRoles.has(body.role)) {
      return send(response, 400, { error: 'Choose a valid user, manager, or admin role.' })
    }
    const target = database.getUser(body.id)
    if (!target) return send(response, 404, { error: 'User not found.' })
    if (target.role === 'superadmin') return send(response, 403, { error: 'The superadmin role is protected.' })
    if (target.id === user.id && target.role !== body.role) return send(response, 400, { error: 'You cannot change your own role.' })
    return send(response, 200, { user: database.updateRole(target.id, body.role) })
  }

  if (method === 'POST' && pathname.startsWith('/api/')) {
    return send(response, 404, { error: 'API route not found.' })
  }

  return false
}

export const handleApiError = (response, cause) => {
  if (response.headersSent) return response.end()
  const status = Number.isInteger(cause.status) ? cause.status : 500
  if (status === 500) console.error('API request failed:', cause)
  return send(response, status, { error: status === 500 ? 'The server could not complete that request.' : cause.message })
}
