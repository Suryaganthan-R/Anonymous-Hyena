import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterByStatus, paginate, searchSubmissions } from './submissionList.js'

const submissions = [
  { id: '1', name: 'ctrl_z', category: 'Tool', status: 'approved', submitterName: 'Asha', repoUrl: 'https://github.com/asha/ctrl_z' },
  { id: '2', name: 'Packet Lab', category: 'Research', status: 'pending', description: 'Network captures', submitterName: 'Ravi' },
  { id: '3', name: 'Hash Hunt', category: 'Tool', status: 'rejected', reviewNote: 'Needs a README', submitterName: 'Asha', description: null },
]
const ids = (items) => items.map((item) => item.id)

test('search ignores case and requires every word', () => {
  assert.deepEqual(ids(searchSubmissions(submissions, 'ASHA')), ['1', '3'])
  assert.deepEqual(ids(searchSubmissions(submissions, '  asha readme ')), ['3'])
  assert.deepEqual(ids(searchSubmissions(submissions, 'network')), ['2'])
  assert.deepEqual(ids(searchSubmissions(submissions, 'nothing')), [])
  assert.deepEqual(ids(searchSubmissions(submissions, '   ')), ['1', '2', '3'])
})

test('status filter keeps one status, or everything for all', () => {
  assert.deepEqual(ids(filterByStatus(submissions, 'pending')), ['2'])
  assert.deepEqual(ids(filterByStatus(submissions, 'all')), ['1', '2', '3'])
})

test('pages hold five items and report their range', () => {
  const items = Array.from({ length: 12 }, (_, index) => index + 1)
  assert.deepEqual(paginate(items, 1), { items: [1, 2, 3, 4, 5], page: 1, pageCount: 3, first: 1, last: 5 })
  assert.deepEqual(paginate(items, 3), { items: [11, 12], page: 3, pageCount: 3, first: 11, last: 12 })
})

test('an out of range page moves back, such as after deleting the last item on it', () => {
  assert.equal(paginate([1, 2, 3, 4, 5], 2).page, 1)
  assert.deepEqual(paginate([], 4), { items: [], page: 1, pageCount: 1, first: 0, last: 0 })
})
