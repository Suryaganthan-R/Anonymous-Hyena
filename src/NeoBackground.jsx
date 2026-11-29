import { useEffect, useRef } from 'react'

/** Quiet node network behind the Neobrutalism theme. Nodes react to the pointer. */
function NeoBackground() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return undefined

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let animationFrame = 0
    let pointer = null
    let dispersal = null
    let lastFrame = 0
    const nodes = Array.from({ length: 22 }, (_, index) => ({
      x: (index * 0.61803398875) % 1,
      y: (index * 0.75487766625) % 1,
      vx: Math.sin(index * 12.9898) * 0.16,
      vy: Math.cos(index * 7.233) * 0.16,
      radius: index % 6 === 0 ? 2.6 : 1.6,
      attractedTo: null,
      disperseCooldown: 0,
    }))

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const previousWidth = width
      const previousHeight = height
      width = window.innerWidth
      height = window.innerHeight
      for (const node of nodes) {
        node.x = previousWidth ? node.x * width / previousWidth : node.x * width
        node.y = previousHeight ? node.y * height / previousHeight : node.y * height
      }
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    const onPointerMove = (event) => {
      const now = performance.now()
      const distance = pointer ? Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) : 0
      const elapsed = pointer ? Math.max(now - pointer.updatedAt, 1) : 16
      const speed = Math.min(distance / elapsed, 3)
      if (pointer && (distance > 100 || speed > 1.2)) {
        dispersal = { x: pointer.x, y: pointer.y, strength: Math.max(distance / 140, speed), remaining: 14 }
      }
      pointer = {
        x: event.clientX,
        y: event.clientY,
        speed,
        updatedAt: now,
      }
    }
    const clearPointer = () => { pointer = null }
    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('blur', clearPointer)

    const draw = (timestamp) => {
      const delta = Math.min((timestamp - (lastFrame || timestamp)) / 16.67, 2)
      lastFrame = timestamp
      context.clearRect(0, 0, width, height)

      for (const node of nodes) {
        if (node.disperseCooldown > 0) node.disperseCooldown -= delta
        if (pointer && node.attractedTo && Math.hypot(pointer.x - node.attractedTo.x, pointer.y - node.attractedTo.y) > 300) {
          let dx = node.x - node.attractedTo.x
          let dy = node.y - node.attractedTo.y
          let distance = Math.hypot(dx, dy)
          if (distance < 1) {
            dx = node.attractedTo.x - pointer.x
            dy = node.attractedTo.y - pointer.y
            distance = Math.hypot(dx, dy) || 1
          }
          node.vx += (dx / distance) * 0.32
          node.vy += (dy / distance) * 0.32
          node.attractedTo = null
          node.disperseCooldown = 18
        }

        if (dispersal && !reducedMotion) {
          const dx = node.x - dispersal.x
          const dy = node.y - dispersal.y
          const distance = Math.hypot(dx, dy)
          if (distance < 220 && distance > 1) {
            const force = (1 - distance / 220) * 0.055 * dispersal.strength * (dispersal.remaining / 14)
            node.vx += (dx / distance) * force * delta
            node.vy += (dy / distance) * force * delta
          }
        }

        if (pointer && !reducedMotion && node.disperseCooldown <= 0) {
          const dx = node.x - pointer.x
          const dy = node.y - pointer.y
          const distance = Math.hypot(dx, dy)
          const fastMovement = pointer.speed > 1.2
          const influenceRadius = fastMovement ? 190 : 250
          if (distance < influenceRadius && distance > 1) {
            if (fastMovement) {
              const force = (1 - distance / influenceRadius) * 0.022 * delta
              node.vx += (dx / distance) * force
              node.vy += (dy / distance) * force
            } else {
              node.attractedTo ??= { x: pointer.x, y: pointer.y }
              const force = (1 - distance / influenceRadius) * 0.008 * delta
              node.vx -= (dx / distance) * force
              node.vy -= (dy / distance) * force
            }
          }
        }

      if (dispersal) {
        dispersal.remaining -= delta
        if (dispersal.remaining <= 0) dispersal = null
      }
        node.vx += Math.sin(timestamp * 0.00022 + node.y * 0.008) * 0.002 * delta
        node.vy += Math.cos(timestamp * 0.00019 + node.x * 0.008) * 0.002 * delta
        node.vx *= 0.995
        node.vy *= 0.995
        const speed = Math.hypot(node.vx, node.vy)
        if (speed > 0.42) {
          node.vx = (node.vx / speed) * 0.42
          node.vy = (node.vy / speed) * 0.42
        }
        if (!reducedMotion) {
          node.x += node.vx * delta
          node.y += node.vy * delta
        }

        if (node.x < -8) node.x = width + 8
        if (node.x > width + 8) node.x = -8
        if (node.y < -8) node.y = height + 8
        if (node.y > height + 8) node.y = -8
      }
      if (pointer) {
        pointer.speed *= 0.9 ** delta
        if (pointer.speed < 0.06) pointer.speed = 0
      }

      const linkDistance = Math.min(140, width * 0.15)
      const candidateLinks = []
      for (let first = 0; first < nodes.length; first += 1) {
        for (let second = first + 1; second < nodes.length; second += 1) {
          const dx = nodes[first].x - nodes[second].x
          const dy = nodes[first].y - nodes[second].y
          const distance = Math.hypot(dx, dy)
          if (distance < linkDistance) candidateLinks.push({ first, second, distance })
        }
      }
      candidateLinks.sort((first, second) => first.distance - second.distance)
      const linkCounts = Array(nodes.length).fill(0)
      for (const link of candidateLinks) {
        if (linkCounts[link.first] >= 3 || linkCounts[link.second] >= 3) continue
        linkCounts[link.first] += 1
        linkCounts[link.second] += 1
        context.beginPath()
        context.moveTo(nodes[link.first].x, nodes[link.first].y)
        context.lineTo(nodes[link.second].x, nodes[link.second].y)
        context.strokeStyle = `rgba(10, 10, 10, ${(1 - link.distance / linkDistance) * 0.45})`
        context.lineWidth = 1.5
        context.stroke()
      }

      for (const node of nodes) {
        context.beginPath()
        context.arc(node.x, node.y, node.radius, 0, Math.PI * 2)
        context.fillStyle = node.radius > 2 ? '#2b44e8' : '#0a0a0a'
        context.fill()
      }

      if (!reducedMotion) animationFrame = window.requestAnimationFrame(draw)
    }

    animationFrame = window.requestAnimationFrame(draw)
    return () => {
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('blur', clearPointer)
    }
  }, [])

  return <canvas ref={canvasRef} className="network-canvas" aria-hidden="true" />
}

export default NeoBackground
