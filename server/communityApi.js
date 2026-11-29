import { statusNotificationId } from './database.js'
import { getProjectInsights } from './projectInsights.js'
import { parseTags } from './tags.js'

const memberRoles = new Set(['user', 'manager', 'admin', 'superadmin'])
const staffRoles = new Set(['manager', 'admin', 'superadmin'])
const interestStatuses = new Set(['new', 'contacted', 'accepted'])

const ownProject = (project) => ({
  id: project.id,
  name: project.name,
  repoUrl: project.repoUrl,
  category: project.category,
  description: project.description,
  status: project.status,
  hidden: project.hidden,
  reviewNote: project.reviewNote,
  createdAt: project.createdAt,
  helpSkills: project.helpSkills,
  helpDetails: project.helpDetails,
  likes: project.likes,
  interested: project.interested,
})

const isPublished = (project) => project?.status === 'approved' && !project.hidden

/**
 * Routes for project details, a member's own projects, interest status and
 * contributor profiles. Returns false when the request is for none of them.
 */
export const handleCommunityRequest = async ({ request, response, method, pathname, user, database, send, readJson, denied, listPublicProjects }) => {
  const insightsMatch = pathname.match(/^\/api\/projects\/([^/]+)\/insights$/)
  if (method === 'GET' && insightsMatch) {
    if (denied(response, user, memberRoles)) return true
    const project = database.getSubmission(insightsMatch[1])
    if (!isPublished(project)) {
      send(response, 404, { error: 'Project not found.' })
      return true
    }
    const insights = await getProjectInsights(database, project)
    send(response, 200, {
      stats: insights?.statsFetchedAt
        ? { stars: insights.stars, openIssues: insights.openIssues, contributors: insights.contributors, languages: insights.languages }
        : null,
      // null means not available here; an empty string means the repository has none.
      readme: insights?.readmeFetchedAt ? insights.readmeHtml : null,
    })
    return true
  }

  const statusMatch = pathname.match(/^\/api\/projects\/([^/]+)\/interest-status$/)
  if (method === 'PATCH' && statusMatch) {
    if (denied(response, user, memberRoles)) return true
    const project = database.getSubmission(statusMatch[1])
    if (!isPublished(project) || project.submitterId !== user.id) {
      send(response, 404, { error: 'Project not found.' })
      return true
    }
    const body = await readJson(request)
    if (typeof body.personId !== 'string' || !interestStatuses.has(body.status)) {
      send(response, 400, { error: 'Choose a person and a valid status.' })
      return true
    }
    const person = database.getUserByPublicId(body.personId)
    const current = person && database.getInterest(project.id, person.id)
    if (!current) {
      send(response, 404, { error: 'That interest request no longer exists.' })
      return true
    }
    if (current.status !== body.status) {
      database.setInterestStatus(project.id, person.id, body.status)
      const id = statusNotificationId(project.id, person.id)
      if (body.status === 'new') {
        database.deleteNotification(id)
      } else {
        database.createNotification({
          id,
          userId: person.id,
          kind: 'interest_status',
          message: body.status === 'accepted'
            ? `The owner of "${project.name}" accepted your interest in contributing.`
            : `The owner of "${project.name}" marked your interest as contacted.`,
          submissionId: project.id,
        })
      }
    }
    send(response, 200, { personId: person.publicId, status: body.status })
    return true
  }

  if (method === 'GET' && pathname === '/api/my/projects') {
    if (denied(response, user, memberRoles)) return true
    send(response, 200, { projects: database.listOwnSubmissions(user.id).map(ownProject) })
    return true
  }

  const ownMatch = pathname.match(/^\/api\/my\/projects\/([^/]+)$/)
  if (ownMatch && (method === 'PATCH' || method === 'DELETE')) {
    if (denied(response, user, memberRoles)) return true
    const project = database.getSubmission(ownMatch[1])
    if (!project || project.submitterId !== user.id) {
      send(response, 404, { error: 'Project not found.' })
      return true
    }

    if (method === 'DELETE') {
      if (project.githubSyncStatus === 'syncing') {
        send(response, 409, { error: 'This project is being synchronized. Try again shortly.' })
        return true
      }
      database.deleteOwnSubmission(project.id, user.id)
      send(response, 200, { ok: true })
      return true
    }

    const body = await readJson(request)
    if (project.status === 'rejected') {
      send(response, 409, { error: 'A rejected project cannot be edited. Remove it and submit it again.' })
      return true
    }
    const description = typeof body.description === 'string' ? body.description.trim() : null
    const helpDetails = typeof body.helpDetails === 'string' ? body.helpDetails.trim() : null
    const helpSkills = parseTags(body.helpSkills)
    const error = description === null || description.length > 1200 ? 'Project summary must be 1,200 characters or fewer.'
      : !helpSkills ? 'List up to 8 skills of 30 characters or fewer.'
        : helpDetails === null || helpDetails.length > 500 ? 'Help details must be 500 characters or fewer.' : ''
    if (error) {
      send(response, 400, { error })
      return true
    }
    const before = database.listOwnSubmissions(user.id).find((item) => item.id === project.id)
    database.updateOwnProject(project.id, { description, helpSkills, helpDetails })

    // Edits to a published project go live at once, so staff are told to check them.
    const changedText = description !== before.description || helpDetails !== before.helpDetails
      || helpSkills.join('\n') !== before.helpSkills.join('\n')
    if (project.status === 'approved' && changedText) {
      for (const member of database.listUsers().filter((item) => staffRoles.has(item.role) && item.id !== user.id)) {
        database.createNotification({
          id: `edited:${project.id}:${member.id}`,
          userId: member.id,
          kind: 'project_edited',
          message: `${user.name} edited the published project "${project.name}".`,
          submissionId: project.id,
        })
      }
    }
    send(response, 200, { project: ownProject(database.listOwnSubmissions(user.id).find((item) => item.id === project.id)) })
    return true
  }

  const personMatch = pathname.match(/^\/api\/people\/([^/]+)$/)
  if (method === 'GET' && personMatch) {
    if (denied(response, user, memberRoles)) return true
    const person = database.getUserByPublicId(personMatch[1])
    if (!person) {
      send(response, 404, { error: 'Profile not found.' })
      return true
    }
    const projects = listPublicProjects(database, database.listApprovedSubmissions().filter((project) => project.submitterId === person.id))
    send(response, 200, {
      // Email addresses are not part of a profile.
      person: {
        id: person.publicId,
        name: person.name,
        bio: person.bio,
        skills: person.skills,
        githubLogin: person.github?.login || null,
        joinedAt: person.createdAt,
        isSelf: person.id === user.id,
      },
      projects,
      likesReceived: projects.reduce((sum, project) => sum + project.likes, 0),
    })
    return true
  }

  return false
}
