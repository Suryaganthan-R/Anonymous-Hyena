export const SUBMISSIONS_PER_PAGE = 5

const searchableFields = ['name', 'description', 'category', 'submitterName', 'submitterGithub', 'repoOwner', 'repoUrl', 'reviewNote']

/** Submissions containing every word of the query in any searchable field. */
export const searchSubmissions = (submissions, query) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return submissions
  return submissions.filter((submission) => {
    const text = searchableFields.map((field) => submission[field] || '').join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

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
