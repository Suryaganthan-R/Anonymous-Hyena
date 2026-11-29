import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterProjects, helpSkillOptions, trendingProjects } from './projectList.js'
import { parseRoute, profileHref, projectHref } from './routes.js'

const projects = [
  { name: 'Alpha', category: 'Tool', description: '', maintainer: 'a', updated: '2026-01-01', likes: 5, recentActivity: 0, helpSkills: ['React'] },
  { name: 'Beta', category: 'Research', description: '', maintainer: 'b', updated: '2026-03-01', likes: 1, recentActivity: 4, helpSkills: [], helpDetails: 'Docs' },
  { name: 'Gamma', category: 'Tool', description: '', maintainer: 'c', updated: '2026-02-01', likes: 5, recentActivity: 2, helpSkills: ['react', 'Go'] },
  { name: 'Delta', category: 'Tool', description: '', maintainer: 'd', updated: '2025-02-01' },
]
const names = (list) => list.map((project) => project.name)

test('projects sort by date, name or likes without changing the original list', () => {
  assert.deepEqual(names(filterProjects(projects, {})), ['Beta', 'Gamma', 'Alpha', 'Delta'])
  assert.deepEqual(names(filterProjects(projects, { sortBy: 'name' })), ['Alpha', 'Beta', 'Delta', 'Gamma'])
  assert.deepEqual(names(filterProjects(projects, { sortBy: 'likes' })), ['Gamma', 'Alpha', 'Beta', 'Delta'])
  assert.equal(projects[0].name, 'Alpha')
})

test('projects filter by help wanted, skill, category and search', () => {
  assert.deepEqual(names(filterProjects(projects, { help: 'any' })), ['Beta', 'Gamma', 'Alpha'])
  assert.deepEqual(names(filterProjects(projects, { help: 'skill:react' })), ['Gamma', 'Alpha'])
  assert.deepEqual(names(filterProjects(projects, { help: 'skill:react', query: 'go' })), ['Gamma'])
  assert.deepEqual(names(filterProjects(projects, { category: 'Research' })), ['Beta'])
})

test('skill options appear once each', () => {
  assert.deepEqual(helpSkillOptions(projects), [{ value: 'skill:go', label: 'Go' }, { value: 'skill:react', label: 'React' }])
})

test('trending lists only projects with recent activity, busiest first', () => {
  assert.deepEqual(names(trendingProjects(projects)), ['Beta', 'Gamma'])
  assert.deepEqual(names(trendingProjects(projects, 1)), ['Beta'])
})

test('page addresses are read back from the URL hash', () => {
  assert.deepEqual(parseRoute(projectHref('a b')), { page: 'project', id: 'a b' })
  assert.deepEqual(parseRoute(profileHref('abc')), { page: 'profile', id: 'abc' })
  assert.deepEqual(parseRoute('#/my-projects'), { page: 'my-projects', id: '' })
  for (const hash of ['', '#project-discovery', '#/projects/', '#/projects/a/b', '#/projects/%E0%A4%A']) {
    assert.equal(parseRoute(hash).page, 'home', hash)
  }
})
