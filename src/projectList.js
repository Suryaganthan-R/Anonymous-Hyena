const wantsHelp = (project) => Boolean(project.helpSkills?.length || project.helpDetails)

/** Every skill some project is asking for, once each, in alphabetical order. */
export const helpSkillOptions = (projects) => {
  const skills = new Map()
  for (const skill of projects.flatMap((project) => project.helpSkills || [])) {
    if (!skills.has(skill.toLowerCase())) skills.set(skill.toLowerCase(), skill)
  }
  return [...skills].sort(([a], [b]) => a.localeCompare(b)).map(([value, label]) => ({ value: `skill:${value}`, label }))
}

// help is '' for every project, 'any' for those asking for help, or a skill option value.
const matchesHelp = (project, help) => {
  if (!help) return true
  if (help === 'any') return wantsHelp(project)
  return Boolean(project.helpSkills?.some((skill) => `skill:${skill.toLowerCase()}` === help))
}

const newestFirst = (a, b) => new Date(b.updated) - new Date(a.updated)

export const filterProjects = (projects, { query = '', category = 'All', help = '', sortBy = 'recent' }) => {
  const text = query.trim().toLowerCase()
  const results = projects.filter((project) => {
    if (category !== 'All' && project.category !== category) return false
    if (!matchesHelp(project, help)) return false
    const searchable = `${project.name} ${project.category} ${project.description} ${project.maintainer} ${(project.helpSkills || []).join(' ')}`.toLowerCase()
    return !text || searchable.includes(text)
  })
  return results.sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name)
    if (sortBy === 'likes') return (b.likes || 0) - (a.likes || 0) || newestFirst(a, b)
    return newestFirst(a, b)
  })
}

/** Projects with the most likes and interest lately. Quiet projects are left out. */
export const trendingProjects = (projects, limit = 3) => projects
  .filter((project) => project.recentActivity > 0)
  .sort((a, b) => b.recentActivity - a.recentActivity || (b.likes || 0) - (a.likes || 0) || newestFirst(a, b))
  .slice(0, limit)
