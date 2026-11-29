/* Draws the commit tree on a canvas with a small perspective projection. */

const spacing = 52
const focalLength = 900
const nearestDepth = 160
const laneColors = 6
const goldenAngle = 2.39996

/* The trunk runs along the time axis; other lanes are spread around it. */
const lanePosition = (lane) => {
  if (lane === 0) return { y: 0, z: 0 }
  const angle = (lane - 1) * goldenAngle - Math.PI / 2
  const radius = 76 + Math.floor((lane - 1) / laneColors) * 36
  return { y: Math.sin(angle) * radius, z: Math.cos(angle) * radius }
}

const smooth = (t) => t * t * (3 - 2 * t)

/* A path that changes lane within one commit step, at the start or the end. */
const branchPath = (parent, child, turnAtParent) => {
  const from = { x: parent.x * spacing, ...lanePosition(parent.lane) }
  const to = { x: child.x * spacing, ...lanePosition(child.lane) }
  if (parent.lane === child.lane) return [from, to]

  const turn = Math.min(spacing, to.x - from.x)
  const start = turnAtParent ? from.x : to.x - turn
  const curve = Array.from({ length: 11 }, (_, step) => {
    const t = step / 10
    return { x: start + turn * t, y: from.y + (to.y - from.y) * smooth(t), z: from.z + (to.z - from.z) * smooth(t) }
  })
  return turnAtParent ? [...curve, to] : [from, ...curve]
}

export const buildScene = ({ nodes }) => {
  const bySha = new Map(nodes.map((node) => [node.sha, node]))
  const points = nodes.map((node) => ({ x: node.x * spacing, ...lanePosition(node.lane) }))
  const edges = []
  for (const node of nodes) {
    node.parents.forEach((sha, index) => {
      const parent = bySha.get(sha)
      if (parent) {
        // A branch leaves its parent straight away; a merge arrives at the last step.
        const startsBranch = index === 0
        edges.push({ childX: node.x, lane: startsBranch ? node.lane : parent.lane, path: branchPath(parent, node, startsBranch) })
      } else {
        const end = points[node.x]
        edges.push({ childX: node.x, lane: node.lane, older: true, path: [{ ...end, x: end.x - spacing * 0.8 }, end] })
      }
    })
  }
  return { nodes, points, edges }
}

export const readPalette = (element) => {
  const style = window.getComputedStyle(element)
  const value = (name) => style.getPropertyValue(`--graph-${name}`).trim()
  return {
    lanes: Array.from({ length: laneColors }, (_, index) => value(`lane-${index + 1}`)),
    ink: value('ink'),
    muted: value('muted'),
    surface: value('surface'),
    line: value('line'),
    grid: value('grid'),
    outline: value('outline'),
    glow: Number(value('glow')) || 0,
    font: style.fontFamily,
  }
}

const createProjector = ({ width, height, focus, count, yaw, pitch, zoom }) => {
  const progress = count > 1 ? focus / (count - 1) : 0.5
  // Keeps the history on screen: the newest commit sits right of centre, the oldest left.
  const centerX = width * (0.3 + 0.38 * progress)
  const cosYaw = Math.cos(yaw)
  const sinYaw = Math.sin(yaw)
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  return ({ x, y, z }) => {
    const dx = x - focus * spacing
    const turnedX = dx * cosYaw - z * sinYaw
    const turnedZ = dx * sinYaw + z * cosYaw
    const tiltedY = y * cosPitch - turnedZ * sinPitch
    const depth = y * sinPitch + turnedZ * cosPitch
    if (focalLength + depth < nearestDepth) return null
    const scale = (focalLength / (focalLength + depth)) * zoom
    return { x: centerX + turnedX * scale, y: height / 2 + tiltedY * scale, scale, depth }
  }
}

const fog = (depth) => Math.max(0.22, Math.min(1, 1 - depth / 1500))

const strokePath = (context, projected) => {
  context.beginPath()
  let drawing = false
  for (const point of projected) {
    if (!point) drawing = false
    else if (drawing) context.lineTo(point.x, point.y)
    else {
      context.moveTo(point.x, point.y)
      drawing = true
    }
  }
  context.stroke()
}

const drawFloor = (context, project, palette, focus, count) => {
  context.strokeStyle = palette.grid
  context.lineWidth = 1
  const floor = 160
  const first = Math.max(-2, Math.floor(focus) - 40)
  const last = Math.min(count + 1, Math.ceil(focus) + 12)
  if (last <= first) return
  for (const z of [-160, -80, 0, 80, 160]) {
    strokePath(context, Array.from({ length: last - first + 1 }, (_, step) => project({ x: (first + step) * spacing, y: floor, z })))
  }
  for (let index = first; index <= last; index += 1) {
    if (index % 3 === 0) strokePath(context, [project({ x: index * spacing, y: floor, z: -160 }), project({ x: index * spacing, y: floor, z: 160 })])
  }
}

const shorten = (text, length) => (text.length > length ? `${text.slice(0, length - 1)}…` : text)

/* A solid backing keeps the label readable over the lines behind it. */
const drawLabel = (context, palette, point, width, lines) => {
  const maxCharacters = Math.max(16, Math.min(44, Math.floor(width / 9)))
  const text = lines.map((line) => shorten(line, maxCharacters))
  context.font = `600 12px ${palette.font}`
  const boxWidth = Math.max(...text.map((line) => context.measureText(line).width)) + 20
  const boxHeight = text.length * 16 + 10
  const left = Math.max(6, Math.min(width - boxWidth - 6, point.x - boxWidth / 2))
  const above = point.y - boxHeight - 18
  const top = above < 6 ? point.y + 18 : above

  context.globalAlpha = 1
  context.fillStyle = palette.surface
  context.strokeStyle = palette.line
  context.lineWidth = 1.5
  context.beginPath()
  context.roundRect(left, top, boxWidth, boxHeight, 6)
  context.fill()
  context.stroke()
  text.forEach((line, index) => {
    context.fillStyle = index === 0 ? palette.ink : palette.muted
    context.fillText(line, left + 10, top + 18 + index * 16)
  })
}

/** Draws one frame and returns where each visible commit landed, for hit testing. */
export const drawScene = (context, scene, palette, view) => {
  const { width, height, playhead, selected, hovered, time, branch } = view
  const { nodes, points, edges } = scene
  const project = createProjector({ ...view, count: nodes.length })
  const color = (lane) => palette.lanes[lane % laneColors]
  context.clearRect(0, 0, width, height)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  drawFloor(context, project, palette, view.focus, nodes.length)

  for (const edge of edges) {
    if (edge.childX > playhead + 0.05) continue
    const projected = edge.path.map(project)
    const anchor = projected.at(-1)
    if (!anchor) continue
    context.globalAlpha = fog(anchor.depth) * (edge.older ? 0.5 : 0.9)
    context.strokeStyle = color(edge.lane)
    context.lineWidth = Math.max(1, 3 * anchor.scale)
    context.shadowColor = color(edge.lane)
    context.shadowBlur = palette.glow
    context.setLineDash(edge.older ? [4, 6] : [])
    strokePath(context, projected)
  }
  context.setLineDash([])

  const placed = []
  for (const node of nodes) {
    if (node.x > playhead + 0.05) continue
    const point = project(points[node.x])
    if (!point || point.x < -30 || point.x > width + 30 || point.y < -30 || point.y > height + 30) continue
    placed.push({ ...point, node })
  }
  placed.sort((a, b) => b.depth - a.depth)

  for (const { x, y, scale, depth, node } of placed) {
    const radius = Math.max(2.5, (node.isMerge ? 9 : 8) * scale)
    const fill = color(node.lane)
    context.globalAlpha = fog(depth)
    context.shadowColor = fill
    context.shadowBlur = palette.glow * 1.6
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    if (node.isMerge) {
      context.fillStyle = palette.surface
      context.fill()
      context.strokeStyle = fill
      context.lineWidth = Math.max(1.5, 3.5 * scale)
      context.stroke()
    } else {
      const shine = context.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius)
      shine.addColorStop(0, '#ffffff')
      shine.addColorStop(0.45, fill)
      shine.addColorStop(1, fill)
      context.fillStyle = shine
      context.fill()
    }
    context.shadowBlur = 0
    if (palette.outline) {
      context.strokeStyle = palette.outline
      context.lineWidth = 1.5
      context.beginPath()
      context.arc(x, y, radius + (node.isMerge ? 2 : 0), 0, Math.PI * 2)
      context.stroke()
    }
    if (node.sha === selected || node.sha === hovered) {
      const pulse = node.sha === selected ? Math.sin(time / 280) * 2 : 0
      context.globalAlpha = 1
      context.strokeStyle = palette.ink
      context.lineWidth = 2
      context.beginPath()
      context.arc(x, y, radius + 7 + pulse, 0, Math.PI * 2)
      context.stroke()
    }
  }

  const find = (sha) => placed.find((item) => item.node.sha === sha)
  const newest = find(nodes.at(-1)?.sha)
  if (newest && newest.node.sha !== selected && newest.node.sha !== hovered) drawLabel(context, palette, newest, width, [branch])
  for (const item of [find(selected), hovered !== selected ? find(hovered) : null]) {
    if (item) drawLabel(context, palette, item, width, [item.node.message, `${item.node.author} · ${new Date(item.node.date).toLocaleDateString()}`])
  }
  context.globalAlpha = 1
  return placed
}
