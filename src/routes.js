/*
 * Pages are addressed with the URL hash, so links can be shared and reloaded
 * without any web server rules.
 */
const home = { page: 'home', id: '' }

export const myProjectsHref = '#/my-projects'
export const projectHref = (id) => `#/projects/${encodeURIComponent(id)}`
export const profileHref = (id) => `#/people/${encodeURIComponent(id)}`

export const parseRoute = (hash) => {
  if (hash === myProjectsHref) return { page: 'my-projects', id: '' }
  const match = /^#\/(projects|people)\/([^/?]+)$/.exec(hash)
  if (!match) return home
  try {
    return { page: match[1] === 'projects' ? 'project' : 'profile', id: decodeURIComponent(match[2]) }
  } catch {
    return home
  }
}
