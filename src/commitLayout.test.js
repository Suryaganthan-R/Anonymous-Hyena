import assert from 'node:assert/strict'
import { test } from 'node:test'
import { layoutCommits } from './commitLayout.js'

const commit = (sha, parents, minute) => ({ sha, parents, date: `2026-01-01T00:${String(minute).padStart(2, '0')}:00Z` })
const summary = ({ nodes }) => nodes.map((node) => `${node.sha}:${node.lane}`)

test('a linear history stays on one lane, oldest first', () => {
  const layout = layoutCommits([commit('c', ['b'], 3), commit('b', ['a'], 2), commit('a', [], 1)])
  assert.deepEqual(summary(layout), ['a:0', 'b:0', 'c:0'])
  assert.equal(layout.laneCount, 1)
})

test('a merged branch takes its own lane and rejoins the trunk', () => {
  const layout = layoutCommits([
    commit('merge', ['main', 'feature'], 5),
    commit('main', ['base'], 4),
    commit('feature', ['base'], 3),
    commit('base', [], 1),
  ])
  assert.deepEqual(summary(layout), ['base:0', 'feature:1', 'main:0', 'merge:0'])
  assert.equal(layout.nodes.at(-1).isMerge, true)
})

test('lanes are reused after a branch has ended', () => {
  const layout = layoutCommits([
    commit('m2', ['t3', 'f2'], 9),
    commit('f2', ['t3'], 8),
    commit('t3', ['m1'], 7),
    commit('m1', ['t1', 'f1'], 6),
    commit('f1', ['t1'], 5),
    commit('t1', [], 1),
  ])
  assert.equal(layout.laneCount, 2)
})

test('parents are placed before children even when dates are out of order', () => {
  const layout = layoutCommits([commit('child', ['parent'], 1), commit('parent', [], 9)])
  assert.deepEqual(layout.nodes.map((node) => node.sha), ['parent', 'child'])
})

test('parents that are not loaded and duplicate commits are tolerated', () => {
  const layout = layoutCommits([commit('b', ['older'], 2), commit('b', ['older'], 2)])
  assert.deepEqual(summary(layout), ['b:0'])
  assert.deepEqual(layoutCommits([]), { nodes: [], laneCount: 0 })
})
