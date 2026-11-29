import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { AppDatabase } from './database.js'
import { refreshProjectActivity } from './projectActivity.js'

const originalFetch = globalThis.fetch
const originalConsoleError = console.error
const submittedDate = '2026-01-01T00:00:00Z'
let database
let requested

const addProject = (id, { approved = true } = {}) => {
  database.createSubmission({
    id, repoOwner: 'user', repoName: id, repoUrl: `https://github.com/user/${id}`,
    description: '', repositoryDescription: '', category: 'Tool', defaultBranch: 'main',
    pushedAt: submittedDate, submittedBy: 'user-id',
  })
  if (approved) database.reviewSubmission(id, 'user-id', 'approved', '')
}
const pushedAt = (id) => database.getSubmission(id).pushedAt
const answer = (respond) => {
  globalThis.fetch = async (url) => {
    const name = url.split('/').at(-1)
    requested.push(name)
    return respond(name)
  }
}
const repository = (date, extra = {}) => new Response(JSON.stringify({ pushed_at: date, private: false, ...extra }), { status: 200 })

beforeEach(() => {
  database = new AppDatabase(':memory:')
  database.upsertGoogleUser({ sub: 'user-id', email: 'user@example.com', name: 'User', picture: '' })
  requested = []
  console.error = () => {}
})

afterEach(() => {
  database.close()
  globalThis.fetch = originalFetch
  console.error = originalConsoleError
})

test('published projects get the latest push date from GitHub', async () => {
  addProject('first')
  addProject('second')
  addProject('waiting', { approved: false })
  addProject('concealed')
  database.setSubmissionHidden('concealed', true)
  answer(() => repository('2026-11-25T00:00:00Z'))

  await refreshProjectActivity(database, 10)

  assert.deepEqual(requested, ['first', 'second'])
  assert.equal(pushedAt('first'), '2026-11-25T00:00:00Z')
  assert.equal(pushedAt('waiting'), submittedDate)
  assert.equal(pushedAt('concealed'), submittedDate)
})

test('limited batches take turns so every project is checked', async () => {
  for (const id of ['a', 'b', 'c']) addProject(id)
  answer(() => repository(submittedDate))

  await refreshProjectActivity(database, 2)
  await new Promise((resolve) => setTimeout(resolve, 5))
  await refreshProjectActivity(database, 2)

  assert.deepEqual(requested, ['a', 'b', 'c', 'a'])
})

test('missing or private repositories keep their date and do not block the queue', async () => {
  for (const id of ['gone', 'secret', 'fine']) addProject(id)
  answer((name) => {
    if (name === 'gone') return new Response('{}', { status: 404 })
    return repository('2026-11-25T00:00:00Z', { private: name === 'secret' })
  })

  await refreshProjectActivity(database, 10)

  assert.equal(pushedAt('gone'), submittedDate)
  assert.equal(pushedAt('secret'), submittedDate)
  assert.equal(pushedAt('fine'), '2026-11-25T00:00:00Z')
})

test('a rate limit or network failure stops the batch and retries the same project first', async () => {
  addProject('a')
  addProject('b')
  const failures = [
    () => new Response('{}', { status: 429 }),
    () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
    () => new Response('{}', { status: 401 }),
    () => { throw new Error('offline') },
  ]
  for (const failure of failures) {
    requested = []
    answer(failure)
    await refreshProjectActivity(database, 10)
    assert.deepEqual(requested, ['a'])
    assert.equal(pushedAt('a'), submittedDate)
  }
})
