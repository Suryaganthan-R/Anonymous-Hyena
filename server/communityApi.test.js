import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { AppDatabase } from './database.js'
import { handleApiRequest } from './api.js'
import { setMailTransport } from './mailer.js'
import { refreshStaleInsights } from './projectInsights.js'
import { SessionStore } from './sessionStore.js'
import { parseTags } from './tags.js'

const originalFetch = globalThis.fetch
const originalConsoleError = console.error
const originalMailFrom = process.env.MAIL_FROM
let database
let sessions
let sent

const callApi = async ({ method = 'GET', path, session, body }) => {
  const response = {
    writeHead(status) { this.status = status },
    end(content = '') { this.body = content },
  }
  const request = {
    method,
    url: path,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body))
    },
  }
  await handleApiRequest(request, response, session ? { session } : {}, sessions, database)
  return { status: response.status, body: JSON.parse(response.body || '{}') }
}

const addUser = (id, name) => database.upsertGoogleUser({ sub: id, email: `${id}@example.com`, name, picture: '' })
const addProject = (id = 'tool', { owner = 'owner', approved = true } = {}) => {
  database.createSubmission({
    id, repoOwner: owner, repoName: id, repoUrl: `https://github.com/${owner}/${id}`,
    description: 'A tool', repositoryDescription: '', category: 'Tool', defaultBranch: 'main',
    pushedAt: new Date().toISOString(), submittedBy: owner,
  })
  if (approved) database.reviewSubmission(id, 'staff', 'approved', '')
}
const interest = { name: 'Visitor', email: 'visitor@example.com', githubUrl: 'https://github.com/visitor', message: 'I can write tests.' }
const showInterest = (body = interest) => callApi({ method: 'POST', path: '/api/projects/tool/interest', session: 'visitor', body })
const notices = async (session) => (await callApi({ path: '/api/notifications', session })).body.notifications
const community = async (session) => (await callApi({ path: '/api/projects/tool/community', session })).body
const settle = () => new Promise((resolve) => setImmediate(resolve))

beforeEach(() => {
  database = new AppDatabase(':memory:')
  addUser('owner', 'Owner')
  addUser('visitor', 'Visitor')
  addUser('staff', 'Staff')
  database.updateRole('staff', 'manager')
  sessions = new Map([['owner', 'owner'], ['visitor', 'visitor'], ['staff', 'staff']])
  sent = []
  process.env.MAIL_FROM = 'alerts@example.com'
  setMailTransport({ sendMail: async (message) => { sent.push(message) } })
  console.error = () => {}
})

afterEach(() => {
  database.close()
  globalThis.fetch = originalFetch
  console.error = originalConsoleError
  setMailTransport(undefined)
  if (originalMailFrom === undefined) delete process.env.MAIL_FROM
  else process.env.MAIL_FROM = originalMailFrom
})

test('sessions survive a new server instance and only their hashes are stored', () => {
  const first = new SessionStore(database)
  first.set('secret-session-id', 'owner')
  const afterRestart = new SessionStore(database)
  assert.equal(afterRestart.get('secret-session-id'), 'owner')
  assert.equal(afterRestart.has('secret-session-id'), true)
  assert.equal(afterRestart.get('wrong'), undefined)
  assert.equal(afterRestart.get(undefined), undefined)
  const stored = database.connection.prepare('SELECT token_hash FROM sessions').all()
  assert.equal(stored.some((row) => row.token_hash === 'secret-session-id'), false)
  afterRestart.delete('secret-session-id')
  assert.equal(first.has('secret-session-id'), false)
})

test('expired sessions and sessions of deleted users stop working', () => {
  const store = new SessionStore(database)
  store.set('old', 'owner')
  database.connection.exec("UPDATE sessions SET expires_at = '2000-01-01T00:00:00Z'")
  assert.equal(store.has('old'), false)
  store.set('visitor-session', 'visitor')
  database.deleteUser('visitor')
  assert.equal(store.has('visitor-session'), false)
})

test('sign-in and sign-out work through the API with stored sessions', async () => {
  sessions = new SessionStore(database)
  sessions.set('cookie', 'owner')
  assert.equal((await callApi({ path: '/auth/session', session: 'cookie' })).status, 200)
  assert.equal((await callApi({ method: 'POST', path: '/auth/logout', session: 'cookie' })).status, 200)
  assert.equal((await callApi({ path: '/auth/session', session: 'cookie' })).status, 401)
})

test('public projects carry likes, activity, help wanted and a profile ID', async () => {
  addProject()
  await callApi({ method: 'PUT', path: '/api/projects/tool/like', session: 'visitor', body: { liked: true } })
  await callApi({ method: 'PATCH', path: '/api/my/projects/tool', session: 'owner', body: { description: 'A tool', helpSkills: 'React, testing, react', helpDetails: 'Need a UI' } })
  const [project] = (await callApi({ path: '/api/projects', session: 'visitor' })).body.projects
  assert.equal(project.likes, 1)
  assert.equal(project.recentActivity, 1)
  assert.deepEqual(project.helpSkills, ['React', 'testing'])
  assert.equal(project.helpDetails, 'Need a UI')
  assert.equal(project.maintainerId, database.getUser('owner').publicId)
  assert.notEqual(project.maintainerId, 'owner')
  assert.equal(project.contributors, null)
  assert.equal(JSON.stringify(project).includes('@example.com'), false)
})

test('owners see their projects in every state and can edit them', async () => {
  addProject('tool')
  addProject('waiting', { approved: false })
  const mine = await callApi({ path: '/api/my/projects', session: 'owner' })
  assert.deepEqual(mine.body.projects.map((project) => [project.id, project.status]), [['waiting', 'pending'], ['tool', 'approved']])
  assert.equal((await callApi({ path: '/api/my/projects', session: 'visitor' })).body.projects.length, 0)

  const body = { description: 'Better summary', helpSkills: ['Go'], helpDetails: '' }
  const edited = await callApi({ method: 'PATCH', path: '/api/my/projects/tool', session: 'owner', body })
  assert.equal(edited.body.project.description, 'Better summary')
  assert.equal(edited.body.project.status, 'approved')
  assert.match((await notices('staff'))[0].message, /Owner edited the published project "tool"/)
  await callApi({ method: 'PATCH', path: '/api/my/projects/tool', session: 'owner', body })
  assert.equal((await notices('staff')).length, 1)

  await callApi({ method: 'PATCH', path: '/api/my/projects/waiting', session: 'owner', body })
  assert.equal((await notices('staff')).length, 1)
})

test('project edits are validated and limited to the owner', async () => {
  addProject('tool')
  const valid = { description: 'x', helpSkills: [], helpDetails: '' }
  const edit = (body, session = 'owner') => callApi({ method: 'PATCH', path: '/api/my/projects/tool', session, body })
  assert.equal((await edit(valid, 'visitor')).status, 404)
  assert.equal((await edit(valid, 'staff')).status, 404)
  assert.equal((await callApi({ method: 'PATCH', path: '/api/my/projects/tool', body: valid })).status, 401)
  for (const invalid of [{ description: 'x'.repeat(1201) }, { helpSkills: Array.from({ length: 9 }, (_, i) => `s${i}`) }, { helpSkills: ['x'.repeat(31)] }, { helpSkills: 5 }, { helpDetails: 'x'.repeat(501) }]) {
    assert.equal((await edit({ ...valid, ...invalid })).status, 400, JSON.stringify(invalid))
  }
  addProject('declined', { approved: false })
  database.reviewSubmission('declined', 'staff', 'rejected', '')
  assert.equal((await callApi({ method: 'PATCH', path: '/api/my/projects/declined', session: 'owner', body: valid })).status, 409)
})

test('withdrawing a project removes it and its notifications', async () => {
  addProject()
  await showInterest()
  const remove = (session) => callApi({ method: 'DELETE', path: '/api/my/projects/tool', session })
  assert.equal((await remove('visitor')).status, 404)
  assert.equal((await remove()).status, 401)
  assert.equal((await remove('owner')).status, 200)
  assert.equal(database.getSubmission('tool'), undefined)
  assert.equal((await notices('owner')).length, 0)
})

test('owners can mark interest as contacted or accepted and the person is told', async () => {
  addProject()
  await showInterest()
  const { interested: [person] } = await community('owner')
  assert.equal(person.message, 'I can write tests.')
  assert.equal(person.status, 'new')
  const setStatus = (status, session = 'owner', personId = person.personId) => callApi({ method: 'PATCH', path: '/api/projects/tool/interest-status', session, body: { personId, status } })

  assert.equal((await setStatus('accepted', 'visitor')).status, 404)
  assert.equal((await setStatus('accepted', 'staff')).status, 404)
  assert.equal((await setStatus('rejected')).status, 400)
  assert.equal((await setStatus('accepted', 'owner', 'unknown')).status, 404)
  assert.equal((await setStatus('contacted')).status, 200)
  assert.equal((await setStatus('accepted')).status, 200)
  assert.equal((await community('visitor')).interest.status, 'accepted')
  const visitorNotices = await notices('visitor')
  assert.equal(visitorNotices.length, 1)
  assert.match(visitorNotices[0].message, /accepted your interest/)
  await setStatus('new')
  assert.equal((await notices('visitor')).length, 0)
  assert.equal((await showInterest({ ...interest, message: 'x'.repeat(501) })).status, 400)
})

test('profiles show projects, skills and likes without any email address', async () => {
  addProject('tool')
  addProject('hidden-one')
  database.setSubmissionHidden('hidden-one', true)
  await callApi({ method: 'POST', path: '/api/profile', session: 'owner', body: { name: 'Owner', contactEmail: 'private@example.com', bio: 'Builder', skills: 'Rust, Forensics' } })
  await callApi({ method: 'PUT', path: '/api/projects/tool/like', session: 'visitor', body: { liked: true } })
  const path = `/api/people/${database.getUser('owner').publicId}`
  const profile = await callApi({ path, session: 'visitor' })
  assert.deepEqual(profile.body.person.skills, ['Rust', 'Forensics'])
  assert.equal(profile.body.person.isSelf, false)
  assert.equal(profile.body.likesReceived, 1)
  assert.deepEqual(profile.body.projects.map((project) => project.id), ['tool'])
  assert.equal(JSON.stringify(profile.body).includes('@example.com'), false)
  assert.equal((await callApi({ path })).status, 401)
  assert.equal((await callApi({ path: '/api/people/owner', session: 'visitor' })).status, 404)
})

test('saving a profile without skills keeps them', async () => {
  const save = (extra) => callApi({ method: 'POST', path: '/api/profile', session: 'owner', body: { name: 'Owner', contactEmail: '', bio: '', ...extra } })
  await save({ skills: 'Go' })
  assert.deepEqual((await save({})).body.user.skills, ['Go'])
  assert.equal((await save({ skills: 'x'.repeat(31) })).status, 400)
  assert.deepEqual((await save({ skills: '' })).body.user.skills, [])
})

test('the owner is emailed about interest once a day for each person', async () => {
  addProject()
  await showInterest()
  await settle()
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'owner@example.com')
  assert.match(sent[0].text, /Visitor is interested/)
  assert.match(sent[0].text, /#\/projects\/tool/)
  assert.equal(sent[0].text.includes('visitor@example.com'), false)
  await callApi({ method: 'DELETE', path: '/api/projects/tool/interest', session: 'visitor' })
  await showInterest()
  await settle()
  assert.equal(sent.length, 1)
})

test('staff are each emailed about a new submission', async () => {
  database.linkGithub('owner', { id: 1, login: 'owner' })
  addUser('second-staff', 'Second')
  database.updateRole('second-staff', 'admin')
  globalThis.fetch = async () => new Response(JSON.stringify({ name: 'fresh', private: false, owner: { login: 'owner' } }), { status: 200 })
  const result = await callApi({ method: 'POST', path: '/api/projects', session: 'owner', body: { repoUrl: 'https://github.com/owner/fresh', category: 'Tool' } })
  await settle()
  assert.equal(result.status, 201)
  assert.deepEqual(sent.map((message) => message.to).sort(), ['second-staff@example.com', 'staff@example.com'])
})

test('a mail failure or missing mail settings never fails the request', async () => {
  addProject()
  setMailTransport({ sendMail: async () => { throw new Error('mail server down') } })
  assert.equal((await showInterest()).status, 201)
  await settle()
  setMailTransport(undefined)
  delete process.env.MAIL_FROM
  await callApi({ method: 'DELETE', path: '/api/projects/tool/interest', session: 'visitor' })
  assert.equal((await showInterest()).status, 201)
})

const github = (overrides = {}) => {
  const calls = []
  const replies = {
    repo: () => new Response(JSON.stringify({ private: false, stargazers_count: 7, open_issues_count: 3 })),
    languages: () => new Response(JSON.stringify({ JavaScript: 750, CSS: 250 })),
    contributors: () => new Response('[{}]', { headers: { link: '<https://api.github.com/x?per_page=1&page=2>; rel="next", <https://api.github.com/x?per_page=1&page=12>; rel="last"' } }),
    readme: () => new Response('<h1>Readme</h1>'),
    ...overrides,
  }
  globalThis.fetch = async (url) => {
    const part = /\/(languages|contributors|readme)/.exec(url)?.[1] || 'repo'
    calls.push(part)
    return replies[part]()
  }
  return calls
}
const insights = (session = 'visitor') => callApi({ path: '/api/projects/tool/insights', session })

test('project figures and README come from GitHub and are cached', async () => {
  addProject()
  const calls = github()
  const first = await insights()
  assert.deepEqual(first.body.stats, { stars: 7, openIssues: 3, contributors: 12, languages: [{ name: 'JavaScript', percent: 75 }, { name: 'CSS', percent: 25 }] })
  assert.equal(first.body.readme, '<h1>Readme</h1>')
  assert.equal(calls.length, 4)
  await insights()
  assert.equal(calls.length, 4)
  const [project] = (await callApi({ path: '/api/projects', session: 'visitor' })).body.projects
  assert.equal(project.contributors, 12)
  assert.equal((await callApi({ path: '/api/projects/tool/insights' })).status, 401)
})

test('a missing README is reported as empty and failures are not retried at once', async () => {
  addProject()
  github({ readme: () => new Response('{}', { status: 404 }) })
  assert.equal((await insights()).body.readme, '')

  database.connection.exec('DELETE FROM project_insights')
  const calls = github({ repo: () => new Response('{}', { status: 429 }), readme: () => new Response('{}', { status: 429 }) })
  assert.deepEqual((await insights()).body, { stats: null, readme: null })
  const afterFirst = calls.length
  await insights()
  assert.equal(calls.length, afterFirst)
})

test('cached content is kept through failures but dropped when a repository turns private', async () => {
  addProject()
  github()
  await insights()
  const expire = () => database.connection.exec("UPDATE project_insights SET stats_fetched_at = '2000-01-01', stats_attempted_at = '2000-01-01', readme_fetched_at = '2000-01-01', readme_attempted_at = '2000-01-01'")

  expire()
  github({ repo: () => { throw new Error('offline') }, readme: () => new Response('{}', { status: 500 }) })
  const offline = await insights()
  assert.equal(offline.body.stats.stars, 7)
  assert.equal(offline.body.readme, '<h1>Readme</h1>')

  expire()
  const calls = github({ repo: () => new Response(JSON.stringify({ private: true })) })
  assert.deepEqual((await insights()).body, { stats: null, readme: null })
  assert.deepEqual(calls, ['repo'])
})

test('the background refresh takes projects in turn without reading READMEs', async () => {
  addProject('tool')
  addProject('other')
  const calls = github()
  await refreshStaleInsights(database, 1)
  await refreshStaleInsights(database, 1)
  await refreshStaleInsights(database, 1)
  assert.equal(calls.includes('readme'), false)
  assert.equal(calls.length, 6)
})

test('tags are trimmed, deduplicated and limited', () => {
  assert.deepEqual(parseTags(' React ,react,, Node   JS '), ['React', 'Node JS'])
  assert.deepEqual(parseTags([]), [])
  assert.equal(parseTags([1]), null)
  assert.equal(parseTags(undefined), null)
})
