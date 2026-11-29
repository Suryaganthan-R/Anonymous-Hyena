import { githubReadHeaders, isRateLimited } from './githubHistory.js'

const refreshInterval = 15 * 60 * 1000

// Without a token GitHub allows 60 requests an hour, which commit history also uses.
const batchSize = () => process.env.GITHUB_READ_TOKEN?.trim() ? 100 : 5

/**
 * Saves the latest push date of the published projects that have waited longest
 * for a check. Stops early when GitHub cannot answer, leaving the rest queued.
 */
export const refreshProjectActivity = async (database, limit = batchSize()) => {
  for (const project of database.listProjectsForActivityCheck(limit)) {
    const url = `https://api.github.com/repos/${encodeURIComponent(project.repoOwner)}/${encodeURIComponent(project.name)}`
    let response
    let repository = null
    try {
      response = await fetch(url, { headers: githubReadHeaders(), signal: AbortSignal.timeout(10_000) })
      if (response.ok) repository = await response.json()
    } catch (cause) {
      console.error('Could not reach GitHub to refresh project dates:', cause.message)
      return
    }
    if (response.status === 401 || isRateLimited(response)) {
      console.error(`GitHub refused to refresh project dates (status ${response.status}).`)
      return
    }
    // A repository that is gone or now private keeps its last known date.
    database.saveActivityCheck(project.id, repository && !repository.private ? repository.pushed_at : null)
  }
}

/** Refreshes now and then on an interval, without keeping the process alive by itself. */
export const startActivityRefresh = (database) => {
  const run = async () => {
    try {
      await refreshProjectActivity(database)
    } catch (cause) {
      console.error('Could not refresh project dates:', cause)
    }
    setTimeout(run, refreshInterval).unref()
  }
  run()
}
