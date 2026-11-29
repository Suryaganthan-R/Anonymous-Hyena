import { githubReadHeaders, isRateLimited } from './githubHistory.js'

const hour = 60 * 60 * 1000
const freshFor = 6 * hour
const retryAfter = 10 * 60 * 1000
const refreshInterval = 15 * 60 * 1000
const maxReadmeLength = 600_000
const pending = new Map()

class Unavailable extends Error {}

const request = async (project, path, accept) => {
  const repository = `${encodeURIComponent(project.repoOwner)}/${encodeURIComponent(project.name)}`
  const headers = githubReadHeaders()
  let response
  try {
    response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
      headers: accept ? { ...headers, accept } : headers,
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw new Unavailable('GitHub could not be reached.')
  }
  if (response.status === 401 || isRateLimited(response)) throw new Unavailable('GitHub refused the request.')
  return response
}

const json = async (response) => {
  if (!response.ok) throw new Unavailable(`GitHub answered ${response.status}.`)
  return response.json()
}

// With one result a page, the number of the last page is the number of contributors.
const countContributors = async (response) => {
  if (response.status === 204) return 0
  // GitHub refuses to list contributors for very large repositories.
  if (response.status === 403) return null
  const list = await json(response)
  const lastPage = /[?&]page=(\d+)>; rel="last"/.exec(response.headers.get('link') || '')
  return lastPage ? Number(lastPage[1]) : list.length
}

const shares = (bytesByLanguage) => {
  const total = Object.values(bytesByLanguage).reduce((sum, bytes) => sum + bytes, 0)
  return Object.entries(bytesByLanguage)
    .sort(([, a], [, b]) => b - a)
    .map(([name, bytes]) => ({ name, percent: total ? Math.round((bytes / total) * 1000) / 10 : 0 }))
}

const fetchStats = async (database, project) => {
  const response = await request(project, '')
  // A repository that was removed or made private must not keep showing cached content.
  const repository = response.status === 404 ? null : await json(response)
  if (!repository || repository.private) {
    database.clearInsights(project.id)
    return false
  }
  const [languages, contributors] = await Promise.all([
    request(project, '/languages').then(json),
    request(project, '/contributors?per_page=1').then(countContributors),
  ])
  database.saveStats(project.id, {
    stars: repository.stargazers_count ?? 0,
    openIssues: repository.open_issues_count ?? 0,
    contributors,
    languages: shares(languages),
  })
  return true
}

const fetchReadme = async (database, project) => {
  const response = await request(project, '/readme', 'application/vnd.github.html+json')
  if (response.status === 404) return database.saveReadme(project.id, '')
  if (!response.ok) throw new Unavailable(`GitHub answered ${response.status}.`)
  const html = await response.text()
  database.saveReadme(project.id, html.length > maxReadmeLength ? null : html)
}

const isDue = (fetchedAt, attemptedAt, now) => (!fetchedAt || now - Date.parse(fetchedAt) >= freshFor)
  && (!attemptedAt || now - Date.parse(attemptedAt) >= retryAfter)

const update = async (database, project, { readme }) => {
  const cached = database.getInsights(project.id)
  const now = Date.now()
  const attempt = async (part, task) => {
    database.markInsightsAttempt(project.id, part)
    try {
      return await task(database, project)
    } catch (cause) {
      console.error(`Could not refresh ${part} for ${project.repoOwner}/${project.name}: ${cause.message}`)
      return undefined
    }
  }
  // The figures come first: they reveal a repository whose README must no longer be read.
  const published = isDue(cached?.statsFetchedAt, cached?.statsAttemptedAt, now) ? await attempt('stats', fetchStats) : undefined
  if (published !== false && readme && isDue(cached?.readmeFetchedAt, cached?.readmeAttemptedAt, now)) await attempt('readme', fetchReadme)
}

/**
 * Repository figures and README, cached in the database. Anything GitHub cannot
 * provide right now is served from the last successful read.
 */
export const getProjectInsights = async (database, project) => {
  let task = pending.get(project.id)
  if (!task) {
    task = update(database, project, { readme: true }).finally(() => pending.delete(project.id))
    pending.set(project.id, task)
  }
  await task
  return database.getInsights(project.id)
}

// Without a token GitHub allows 60 requests an hour, shared with the other readers.
const batchSize = () => process.env.GITHUB_READ_TOKEN?.trim() ? 25 : 1

/** Keeps the figures shown on project cards current for projects nobody has opened. */
export const refreshStaleInsights = async (database, limit = batchSize()) => {
  const staleBefore = new Date(Date.now() - 24 * hour).toISOString()
  for (const project of database.listProjectsForStats(limit, staleBefore)) {
    await update(database, project, { readme: false })
  }
}

export const startInsightsRefresh = (database) => {
  const run = async () => {
    try {
      await refreshStaleInsights(database)
    } catch (cause) {
      console.error('Could not refresh project details:', cause)
    }
    setTimeout(run, refreshInterval).unref()
  }
  run()
}
