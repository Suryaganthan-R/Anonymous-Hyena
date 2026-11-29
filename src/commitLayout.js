/** Children before parents, newest first among those that are ready. */
const orderCommits = (commits) => {
  const bySha = new Map(commits.map((commit) => [commit.sha, commit]))
  const waitingChildren = new Map(commits.map((commit) => [commit.sha, 0]))
  for (const commit of bySha.values()) {
    for (const parent of commit.parents) {
      if (bySha.has(parent)) waitingChildren.set(parent, waitingChildren.get(parent) + 1)
    }
  }

  const time = (commit) => Date.parse(commit.date) || 0
  const ready = [...bySha.values()].filter((commit) => waitingChildren.get(commit.sha) === 0)
  const ordered = []
  while (ready.length) {
    let newest = 0
    for (let index = 1; index < ready.length; index += 1) {
      if (time(ready[index]) > time(ready[newest])) newest = index
    }
    const [commit] = ready.splice(newest, 1)
    ordered.push(commit)
    for (const parent of commit.parents) {
      if (!bySha.has(parent)) continue
      waitingChildren.set(parent, waitingChildren.get(parent) - 1)
      if (waitingChildren.get(parent) === 0) ready.push(bySha.get(parent))
    }
  }
  return ordered
}

/**
 * Places commits oldest to newest along x, each on a branch lane. Lane 0 is the
 * first-parent line of the newest commit; merged branches take the other lanes.
 */
export const layoutCommits = (commits) => {
  const ordered = orderCommits(commits)
  const expected = [] // lane -> sha of the commit that continues it
  const lanes = new Map()
  const freeLane = () => {
    let lane = 1
    while (expected[lane]) lane += 1
    return lane
  }

  ordered.forEach((commit, index) => {
    const matches = expected.flatMap((sha, lane) => (sha === commit.sha ? [lane] : []))
    const lane = index === 0 ? 0 : matches[0] ?? freeLane()
    for (const match of matches) expected[match] = null
    lanes.set(commit.sha, lane)

    const [first, ...merged] = commit.parents
    if (first) expected[lane] = first
    for (const parent of merged) {
      if (!expected.includes(parent)) expected[freeLane()] = parent
    }
  })

  const nodes = ordered.reverse().map((commit, x) => ({
    ...commit,
    x,
    lane: lanes.get(commit.sha),
    isMerge: commit.parents.length > 1,
  }))
  return { nodes, laneCount: nodes.reduce((count, node) => Math.max(count, node.lane + 1), 0) }
}
