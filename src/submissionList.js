export const SUBMISSIONS_PER_PAGE = 5
export const USERS_PER_PAGE = 10

const searchableFields = ['name', 'description', 'category', 'submitterName', 'submitterGithub', 'repoOwner', 'repoUrl', 'reviewNote']

// Items whose values contain every word of the query.
const searchBy = (items, query, valuesOf) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return items
  return items.filter((item) => {
    const text = valuesOf(item).map((value) => value || '').join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Submissions containing every word of the query in any searchable field. */
export const searchSubmissions = (submissions, query) => searchBy(submissions, query, (submission) => searchableFields.map((field) => submission[field]))

/** Users matching every word of the query by name, email, GitHub login or role. */
export const searchUsers = (users, query) => searchBy(users, query, (user) => [user.name, user.email, user.github?.login, user.role])

/** A member's own projects matching every word by name, text, category, state or skill. */
export const searchOwnProjects = (projects, query) => searchBy(projects, query, (project) => [
  project.name, project.description, project.category, project.hidden ? 'hidden' : project.status,
  project.repoUrl, project.reviewNote, project.helpDetails, ...(project.helpSkills || []),
])

export const filterByStatus = (submissions, status) => status === 'all'
  ? submissions
  : submissions.filter((submission) => submission.status === status)

/** One page of items. A page number that is out of range is moved back into range. */
export const paginate = (items, page, pageSize = SUBMISSIONS_PER_PAGE) => {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const currentPage = Math.min(Math.max(1, page), pageCount)
  const start = (currentPage - 1) * pageSize
  const pageItems = items.slice(start, start + pageSize)
  return { items: pageItems, page: currentPage, pageCount, first: pageItems.length ? start + 1 : 0, last: start + pageItems.length }
}
