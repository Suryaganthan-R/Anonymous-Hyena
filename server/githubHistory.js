const pageSize = 100
export const maxHistoryPage = 50
const freshFor = 10 * 60 * 1000
const maxCachedRepositories = 200
const cache = new Map()

export class GithubHistoryError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.name = 'GithubHistoryError'
    this.status = status
  }
}

export const clearCommitHistoryCache = () => cache.clear()

/*
 * Reading public history needs no token, but GitHub then allows only 60 requests
 * an hour. GITHUB_READ_TOKEN must not have access to private repositories, or the
 * history of a project made private after approval would still be served. The
 * organization token is deliberately not reused here.
 */
export const githubReadHeaders = () => {
  const token = process.env.GITHUB_READ_TOKEN?.trim()
  return {
    accept: 'application/vnd.github+json',
    'user-agent': 'anonymous-hyena',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  }
}

export const isRateLimited = (response) => response.status === 429
  || (response.status === 403 && response.headers.get('x-ratelimit-remaining') === '0')

const fetchPage = async (project, page, head) => {
  const repository = `${encodeURIComponent(project.repoOwner)}/${encodeURIComponent(project.name)}`
  const url = new URL(`https://api.github.com/repos/${repository}/commits`)
  url.searchParams.set('per_page', pageSize)
  url.searchParams.set('page', page)
  if (head) url.searchParams.set('sha', head)

  let response
  try {
    response = await fetch(url.href, { headers: githubReadHeaders(), signal: AbortSignal.timeout(10_000) })
  } catch {
    throw new GithubHistoryError('GitHub could not be reached. Try again shortly.')
  }

  // GitHub answers 409 for a repository without any commits.
  if (response.status === 409) return { commits: [], hasMore: false }
  if (response.status === 404) throw new GithubHistoryError('This repository is no longer publicly available.', 404)
  if (isRateLimited(response)) {
    throw new GithubHistoryError('GitHub rate limit reached. Try again later.', 503)
  }
  const payload = response.ok ? await response.json().catch(() => null) : null
  if (!Array.isArray(payload)) throw new GithubHistoryError('GitHub could not provide the commit history.')

  return {
    commits: payload.map((item) => ({
      sha: item.sha,
      parents: item.parents.map((parent) => parent.sha),
      message: String(item.commit.message).split('\n')[0].slice(0, 200),
      author: item.author?.login || item.commit.author?.name || 'Unknown',
      date: item.commit.committer?.date || item.commit.author?.date,
      url: `https://github.com/${repository}/commit/${encodeURIComponent(item.sha)}`,
    })),
    hasMore: page < maxHistoryPage && /rel="next"/.test(response.headers.get('link') || ''),
  }
}

/** One page of a project's default branch history, newest first, cached for ten minutes. */
export const getCommitHistory = async (project, page) => {
  const key = `${project.repoOwner}/${project.name}`.toLowerCase()
  let entry = cache.get(key)
  if (!entry || Date.now() - entry.createdAt >= freshFor) {
    entry = { createdAt: Date.now(), pages: new Map() }
    cache.delete(key)
    cache.set(key, entry)
    if (cache.size > maxCachedRepositories) cache.delete(cache.keys().next().value)
  }

  // Concurrent visitors share one request; failures are not cached.
  const load = (number, head) => {
    let pending = entry.pages.get(number)
    if (!pending) {
      pending = fetchPage(project, number, head).catch((cause) => {
        entry.pages.delete(number)
        throw cause
      })
      entry.pages.set(number, pending)
    }
    return pending
  }

  const first = await load(1)
  if (page === 1) return first
  // Later pages start from the same newest commit, so they line up with the first.
  return first.hasMore ? load(page, first.commits[0].sha) : { commits: [], hasMore: false }
}
