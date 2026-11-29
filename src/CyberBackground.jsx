import { useEffect, useRef } from 'react'

const GRID = 48
const LINK_DISTANCE = 135
const POINTER_RADIUS = 220
const CYAN = '34, 230, 255'
const MAGENTA = '230, 76, 255'
const VIOLET = '155, 92, 255'

const random = (min, max) => min + Math.random() * (max - min)
const randomBit = () => (Math.random() > 0.5 ? '1' : '0')

const createNode = (width, height) => ({
  x: random(0, width),
  y: random(0, height),
  vx: random(-0.3, 0.3),
  vy: random(-0.3, 0.3),
  radius: random(1, 2.4),
  color: Math.random() > 0.65 ? CYAN : VIOLET,
})

const createStream = (x, height) => ({
  x,
  y: random(-height, height),
  speed: random(0.5, 1.6),
  bits: Array.from({ length: Math.round(random(7, 16)) }, randomBit),
})

/**
 * Full-screen animated backdrop: binary rain, a drifting node network with data
 * packets, and grid cells that light up around the pointer. Clicking sends out a
 * shockwave. Draws a single still frame when reduced motion is requested.
 */
function CyberBackground() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return undefined

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionQuery.matches
    let width = 0
    let height = 0
    let animationFrame = 0
    let lastFrame = 0
    let nodes = []
    let streams = []
    let packets = []
    let pulses = []
    const cells = new Map()
    const pointer = { x: 0, y: 0, active: false }

    const lightCell = (x, y, strength, color = CYAN) => {
      const column = Math.floor(x / GRID)
      const row = Math.floor(y / GRID)
      const key = `${column}:${row}`
      if ((cells.get(key)?.life ?? 0) < strength) cells.set(key, { column, row, life: strength, color })
    }

    const drawCells = (delta) => {
      for (const [key, cell] of cells) {
        cell.life -= 0.014 * delta
        if (cell.life <= 0) {
          cells.delete(key)
          continue
        }
        const x = cell.column * GRID
        const y = cell.row * GRID
        context.fillStyle = `rgba(${cell.color}, ${cell.life * 0.12})`
        context.fillRect(x + 1, y + 1, GRID - 2, GRID - 2)
        context.strokeStyle = `rgba(${cell.color}, ${cell.life * 0.5})`
        context.lineWidth = 1
        context.strokeRect(x + 0.5, y + 0.5, GRID - 1, GRID - 1)
      }
    }

    const drawStreams = (delta) => {
      context.font = '12px "JetBrains Mono", monospace'
      context.textAlign = 'center'
      for (const stream of streams) {
        stream.y += stream.speed * delta
        if (Math.random() < 0.04 * delta) stream.bits[Math.floor(Math.random() * stream.bits.length)] = randomBit()
        if (stream.y - stream.bits.length * 16 > height) Object.assign(stream, createStream(stream.x, height), { y: random(-200, 0) })

        const near = pointer.active ? Math.max(0, 1 - Math.abs(stream.x - pointer.x) / POINTER_RADIUS) : 0
        stream.bits.forEach((bit, index) => {
          const y = stream.y - index * 16
          if (y < -16 || y > height + 16) return
          const fade = 1 - index / stream.bits.length
          const lit = near && Math.abs(y - pointer.y) < POINTER_RADIUS ? near : 0
          const color = index === 0 || lit > 0.35 ? CYAN : VIOLET
          context.fillStyle = `rgba(${color}, ${fade * (0.22 + lit * 0.6)})`
          context.fillText(bit, stream.x, y)
        })
      }
    }

    const moveNodes = (delta) => {
      for (const node of nodes) {
        if (pointer.active) {
          const dx = pointer.x - node.x
          const dy = pointer.y - node.y
          const distance = Math.hypot(dx, dy)
          if (distance < POINTER_RADIUS && distance > 1) {
            // Pull nodes toward the pointer, but keep a clear ring around it.
            const force = distance > 90 ? 0.012 : -0.09 * (1 - distance / 90)
            node.vx += (dx / distance) * force * delta
            node.vy += (dy / distance) * force * delta
          }
        }

        const speed = Math.hypot(node.vx, node.vy)
        if (speed > 0.5) {
          const damping = 0.965 ** delta
          node.vx *= damping
          node.vy *= damping
        } else if (speed < 0.15) {
          node.vx += random(-0.03, 0.03)
          node.vy += random(-0.03, 0.03)
        }
        node.x += node.vx * delta
        node.y += node.vy * delta

        if (node.x < -10) node.x = width + 10
        if (node.x > width + 10) node.x = -10
        if (node.y < -10) node.y = height + 10
        if (node.y > height + 10) node.y = -10
      }
    }

    const drawNetwork = () => {
      const links = []
      context.lineWidth = 1
      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const a = nodes[first]
          const b = nodes[second]
          const distance = Math.hypot(a.x - b.x, a.y - b.y)
          if (distance >= LINK_DISTANCE) continue
          links.push([a, b])
          context.beginPath()
          context.moveTo(a.x, a.y)
          context.lineTo(b.x, b.y)
          context.strokeStyle = `rgba(${VIOLET}, ${(1 - distance / LINK_DISTANCE) * 0.4})`
          context.stroke()
        }
      }

      for (const node of nodes) {
        const distance = pointer.active ? Math.hypot(pointer.x - node.x, pointer.y - node.y) : Infinity
        const near = Math.max(0, 1 - distance / POINTER_RADIUS)
        if (near > 0) {
          context.beginPath()
          context.moveTo(node.x, node.y)
          context.lineTo(pointer.x, pointer.y)
          context.strokeStyle = `rgba(${CYAN}, ${near * 0.55})`
          context.stroke()
        }
        const color = near > 0.2 ? CYAN : node.color
        context.fillStyle = `rgba(${color}, ${0.14 + near * 0.2})`
        context.beginPath()
        context.arc(node.x, node.y, node.radius * (3.2 + near * 2), 0, Math.PI * 2)
        context.fill()
        context.fillStyle = `rgba(${color}, 0.9)`
        context.beginPath()
        context.arc(node.x, node.y, node.radius + near, 0, Math.PI * 2)
        context.fill()
      }
      return links
    }

    const drawPackets = (links, delta) => {
      if (links.length && packets.length < 14 && Math.random() < 0.12 * delta) {
        const [from, to] = links[Math.floor(Math.random() * links.length)]
        packets.push({ from, to, progress: 0, color: Math.random() > 0.5 ? CYAN : MAGENTA })
      }
      packets = packets.filter((packet) => {
        packet.progress += 0.02 * delta
        const { from, to, progress, color } = packet
        // Drop packets whose link has broken, for example after a screen wrap.
        if (progress >= 1 || Math.hypot(from.x - to.x, from.y - to.y) > LINK_DISTANCE * 1.4) return false
        const tail = Math.max(0, progress - 0.25)
        context.beginPath()
        context.moveTo(from.x + (to.x - from.x) * tail, from.y + (to.y - from.y) * tail)
        context.lineTo(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress)
        context.strokeStyle = `rgba(${color}, 0.95)`
        context.lineWidth = 2.4
        context.stroke()
        return true
      })
    }

    const drawPulses = (delta) => {
      pulses = pulses.filter((pulse) => {
        const previous = pulse.radius
        pulse.radius += 9 * delta
        pulse.life -= 0.018 * delta
        if (pulse.life <= 0) return false

        for (const node of nodes) {
          const dx = node.x - pulse.x
          const dy = node.y - pulse.y
          const distance = Math.hypot(dx, dy)
          if (distance > previous && distance <= pulse.radius && distance > 1) {
            node.vx += (dx / distance) * 3.2 * pulse.life
            node.vy += (dy / distance) * 3.2 * pulse.life
          }
        }
        for (let step = 0; step < 5; step += 1) {
          const angle = random(0, Math.PI * 2)
          lightCell(pulse.x + Math.cos(angle) * pulse.radius, pulse.y + Math.sin(angle) * pulse.radius, pulse.life * 0.8, MAGENTA)
        }
        context.lineWidth = 2
        context.strokeStyle = `rgba(${MAGENTA}, ${pulse.life * 0.8})`
        context.beginPath()
        context.arc(pulse.x, pulse.y, pulse.radius, 0, Math.PI * 2)
        context.stroke()
        context.strokeStyle = `rgba(${CYAN}, ${pulse.life * 0.45})`
        context.beginPath()
        context.arc(pulse.x, pulse.y, pulse.radius * 0.72, 0, Math.PI * 2)
        context.stroke()
        return true
      })
    }

    const drawPointer = (timestamp) => {
      if (!pointer.active) return
      const { x, y } = pointer
      const glow = context.createRadialGradient(x, y, 0, x, y, POINTER_RADIUS)
      glow.addColorStop(0, `rgba(${VIOLET}, 0.22)`)
      glow.addColorStop(0.5, `rgba(${CYAN}, 0.06)`)
      glow.addColorStop(1, `rgba(${CYAN}, 0)`)
      context.fillStyle = glow
      context.fillRect(x - POINTER_RADIUS, y - POINTER_RADIUS, POINTER_RADIUS * 2, POINTER_RADIUS * 2)

      const spin = timestamp * 0.0016
      context.lineWidth = 1.5
      context.strokeStyle = `rgba(${CYAN}, 0.8)`
      for (let arc = 0; arc < 3; arc += 1) {
        const start = spin + (arc * Math.PI * 2) / 3
        context.beginPath()
        context.arc(x, y, 24, start, start + 1.1)
        context.stroke()
      }
      context.strokeStyle = `rgba(${MAGENTA}, 0.6)`
      context.beginPath()
      context.arc(x, y, 33, -spin, -spin + 1.8)
      context.stroke()
    }

    const render = (timestamp, delta) => {
      context.clearRect(0, 0, width, height)
      if (pointer.active && delta) {
        lightCell(pointer.x, pointer.y, 1)
        if (Math.random() < 0.2) lightCell(pointer.x + random(-110, 110), pointer.y + random(-110, 110), 0.65, VIOLET)
      } else if (Math.random() < 0.035 * delta) {
        lightCell(random(0, width), random(0, height), 0.7, Math.random() > 0.5 ? VIOLET : CYAN)
      }
      drawCells(delta)
      drawStreams(delta)
      moveNodes(delta)
      drawPulses(delta)
      drawPackets(drawNetwork(), delta)
      drawPointer(timestamp)
    }

    const draw = (timestamp) => {
      // Cap the step so a backgrounded tab does not jump when it resumes.
      const delta = Math.min((timestamp - (lastFrame || timestamp - 16.67)) / 16.67, 2.5)
      lastFrame = timestamp
      render(timestamp, delta)
      animationFrame = window.requestAnimationFrame(draw)
    }

    const start = () => {
      window.cancelAnimationFrame(animationFrame)
      lastFrame = 0
      if (reducedMotion) {
        pointer.active = false
        pulses = []
        packets = []
        cells.clear()
        render(0, 0)
      } else {
        animationFrame = window.requestAnimationFrame(draw)
      }
    }

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const previousWidth = width
      const previousHeight = height
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)

      const count = Math.round(Math.min(95, Math.max(28, (width * height) / 15000)))
      for (const node of nodes) {
        node.x *= width / previousWidth
        node.y *= height / previousHeight
      }
      nodes = nodes.slice(0, count)
      while (nodes.length < count) nodes.push(createNode(width, height))
      // Mobile browsers resize while scrolling; keep the rain unless the width changes.
      if (width !== previousWidth) {
        streams = Array.from({ length: Math.ceil(width / 70) }, (_, index) => createStream(index * 70 + random(8, 56), height))
      }
      packets = []
      if (reducedMotion) render(0, 0)
    }

    const movePointer = (event) => {
      if (reducedMotion) return
      pointer.x = event.clientX
      pointer.y = event.clientY
      pointer.active = true
    }
    const pressPointer = (event) => {
      if (reducedMotion) return
      movePointer(event)
      pulses = [...pulses.slice(-4), { x: event.clientX, y: event.clientY, radius: 0, life: 1 }]
    }
    const liftPointer = (event) => { if (event.pointerType !== 'mouse') pointer.active = false }
    const leaveWindow = (event) => { if (!event.relatedTarget) pointer.active = false }
    const clearPointer = () => { pointer.active = false }
    const changeMotion = (event) => {
      reducedMotion = event.matches
      start()
    }

    resize()
    start()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', movePointer, { passive: true })
    window.addEventListener('pointerdown', pressPointer, { passive: true })
    window.addEventListener('pointerup', liftPointer, { passive: true })
    window.addEventListener('pointercancel', liftPointer, { passive: true })
    window.addEventListener('blur', clearPointer)
    document.addEventListener('pointerout', leaveWindow)
    motionQuery.addEventListener('change', changeMotion)

    return () => {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', movePointer)
      window.removeEventListener('pointerdown', pressPointer)
      window.removeEventListener('pointerup', liftPointer)
      window.removeEventListener('pointercancel', liftPointer)
      window.removeEventListener('blur', clearPointer)
      document.removeEventListener('pointerout', leaveWindow)
      motionQuery.removeEventListener('change', changeMotion)
    }
  }, [])

  return <canvas ref={canvasRef} className="network-canvas" aria-hidden="true" />
}

export default CyberBackground
