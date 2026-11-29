import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { requestJson } from './api'
import { layoutCommits } from './commitLayout'
import { buildScene, drawScene, readPalette } from './commitScene'
import './CommitGraph.css'

const initialCamera = { yaw: -0.62, pitch: 0.22, zoom: 1.1 }
const clamp = (value, lowest, highest) => Math.max(lowest, Math.min(highest, value))
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The rotating 3D tree. The camera lives in refs so dragging does not re-render React. */
function CommitCanvas({ layout, theme, branch, selectedSha, playing, onSelect, onStep }) {
  const canvasRef = useRef(null)
  const camera = useRef({ ...initialCamera })
  const hoveredRef = useRef(null)
  const placedRef = useRef([])
  const dragRef = useRef(null)
  const liveRef = useRef({})
  const motionRef = useRef({ focus: null, playhead: null })
  const scene = useMemo(() => buildScene(layout), [layout])
  const selectedIndex = layout.nodes.findIndex((node) => node.sha === selectedSha)

  useEffect(() => {
    liveRef.current = { selectedSha, selectedIndex, playing }
  }, [selectedSha, selectedIndex, playing])

  // Commit positions shift when older history is added, so the view jumps to match.
  useEffect(() => {
    motionRef.current = { focus: null, playhead: null }
  }, [scene])

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const palette = readPalette(canvas)
    const reducedMotion = prefersReducedMotion()
    let frame = 0
    let visible = true
    let swayTime = 0
    let previous = performance.now()

    const draw = (time) => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio)
        canvas.height = Math.round(height * ratio)
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)

      const { selectedSha: selected, selectedIndex: target, playing: isPlaying } = liveRef.current
      const motion = motionRef.current
      const ease = reducedMotion ? 1 : 0.14
      motion.focus = motion.focus === null ? target : motion.focus + (target - motion.focus) * ease
      const end = isPlaying ? target : scene.nodes.length
      motion.playhead = motion.playhead === null || !isPlaying || end < motion.playhead ? end : motion.playhead + (end - motion.playhead) * 0.3

      // A slow sway shows the depth; it holds still while someone is pointing at the tree.
      if (!reducedMotion && !dragRef.current && !hoveredRef.current) swayTime += time - previous
      previous = time

      placedRef.current = drawScene(context, scene, palette, {
        width,
        height,
        focus: motion.focus,
        playhead: motion.playhead,
        yaw: camera.current.yaw + Math.sin(swayTime / 2600) * 0.09,
        pitch: camera.current.pitch,
        // Narrow screens zoom out so the branches still fit.
        zoom: camera.current.zoom * clamp(width / 620, 0.7, 1),
        selected,
        hovered: hoveredRef.current,
        time: reducedMotion ? 0 : time,
        branch,
      })
      frame = visible ? requestAnimationFrame(draw) : 0
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && !frame) frame = requestAnimationFrame(draw)
    })
    observer.observe(canvas)
    frame = requestAnimationFrame(draw)

    // Plain scrolling moves the page; Ctrl or a pinch gesture zooms the tree.
    const zoomWithWheel = (event) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      camera.current.zoom = clamp(camera.current.zoom * Math.exp(-event.deltaY * 0.004), 0.5, 2.6)
    }
    canvas.addEventListener('wheel', zoomWithWheel, { passive: false })

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('wheel', zoomWithWheel)
    }
  }, [scene, theme, branch])

  const zoom = (factor) => { camera.current.zoom = clamp(camera.current.zoom * factor, 0.5, 2.6) }
  const resetView = () => { camera.current = { ...initialCamera } }

  const commitAt = (event) => {
    const bounds = canvasRef.current.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const reach = event.pointerType === 'touch' ? 24 : 15
    let best = null
    let bestDistance = reach
    for (const item of placedRef.current) {
      const distance = Math.hypot(item.x - x, item.y - y)
      if (distance <= bestDistance) {
        best = item.node.sha
        bestDistance = distance
      }
    }
    return best
  }

  const startDrag = (event) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { x: event.clientX, y: event.clientY, moved: false }
  }

  const move = (event) => {
    const drag = dragRef.current
    if (!drag) {
      hoveredRef.current = commitAt(event)
      event.currentTarget.style.cursor = hoveredRef.current ? 'pointer' : 'grab'
      return
    }
    const dx = event.clientX - drag.x
    const dy = event.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 5) return
    camera.current.yaw = clamp(camera.current.yaw + dx * 0.006, -1.3, 1.3)
    camera.current.pitch = clamp(camera.current.pitch + dy * 0.006, -1.2, 1.2)
    dragRef.current = { x: event.clientX, y: event.clientY, moved: true }
    event.currentTarget.style.cursor = 'grabbing'
  }

  const endDrag = (event) => {
    if (dragRef.current && !dragRef.current.moved) {
      const sha = commitAt(event)
      if (sha) onSelect(sha)
    }
    dragRef.current = null
    if (event.pointerType === 'touch') hoveredRef.current = null
  }

  const pressKey = (event) => {
    const steps = { ArrowLeft: -1, ArrowRight: 1, Home: -layout.nodes.length, End: layout.nodes.length }
    if (!(event.key in steps)) return
    event.preventDefault()
    onStep(steps[event.key])
  }

  return (
    <div className="history-stage">
      <canvas
        ref={canvasRef}
        className="history-canvas"
        tabIndex={0}
        role="application"
        aria-label="3D commit tree. Use the left and right arrow keys to move between commits."
        onPointerDown={startDrag}
        onPointerMove={move}
        onPointerUp={endDrag}
        onPointerCancel={() => { dragRef.current = null }}
        onPointerLeave={() => { hoveredRef.current = null }}
        onKeyDown={pressKey}
      />
      <div className="history-view-controls">
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1.2)}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}>−</button>
        <button type="button" aria-label="Reset view" onClick={resetView}>⟲</button>
      </div>
    </div>
  )
}

/** A project's commits as an interactive tree, with a timeline that replays how it grew. */
function CommitGraph({ projectId, branch, theme }) {
  const [history, setHistory] = useState({ commits: [], page: 0, hasMore: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState('')
  const [playing, setPlaying] = useState(false)
  const historyUrl = `/api/projects/${encodeURIComponent(projectId)}/commits`

  useEffect(() => {
    let cancelled = false
    requestJson(`${historyUrl}?page=1`)
      .then((result) => { if (!cancelled) setHistory({ commits: result.commits, page: 1, hasMore: result.hasMore }) })
      .catch((cause) => { if (!cancelled) setError(cause.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [historyUrl, attempt])

  const layout = useMemo(() => layoutCommits(history.commits), [history.commits])
  const { nodes } = layout
  const foundIndex = nodes.findIndex((node) => node.sha === selected)
  const index = foundIndex === -1 ? nodes.length - 1 : foundIndex
  const commit = nodes[index]

  const selectIndex = useCallback((next) => {
    setPlaying(false)
    setSelected(nodes[clamp(next, 0, nodes.length - 1)]?.sha ?? '')
  }, [nodes])

  useEffect(() => {
    if (!playing) return undefined
    // The whole replay takes about twelve seconds, within a readable pace.
    const timer = window.setTimeout(() => {
      if (index >= nodes.length - 1) setPlaying(false)
      else setSelected(nodes[index + 1].sha)
    }, clamp(12_000 / nodes.length, 110, 700))
    return () => window.clearTimeout(timer)
  }, [playing, index, nodes])

  const togglePlay = () => {
    if (!playing && index >= nodes.length - 1) setSelected(nodes[0].sha)
    setPlaying((value) => !value)
  }

  const retry = () => {
    setError('')
    setLoading(true)
    setAttempt((value) => value + 1)
  }

  const loadOlder = async () => {
    setError('')
    setLoading(true)
    setPlaying(false)
    try {
      const result = await requestJson(`${historyUrl}?page=${history.page + 1}`)
      setSelected(commit.sha)
      setHistory((current) => {
        const known = new Set(current.commits.map((item) => item.sha))
        return { commits: [...current.commits, ...result.commits.filter((item) => !known.has(item.sha))], page: current.page + 1, hasMore: result.hasMore }
      })
    } catch (cause) {
      setError(cause.message)
    } finally {
      setLoading(false)
    }
  }

  if (!commit) {
    return (
      <div className="history-message" role="status">
        {loading ? <p>Loading commit history…</p> : error ? <><p>{error}</p><button type="button" className="secondary-button" onClick={retry}>Try again</button></> : <p>This repository has no commits yet.</p>}
      </div>
    )
  }

  const authors = new Set(nodes.map((node) => node.author)).size
  const day = (node) => new Date(node.date).toLocaleDateString()

  return (
    <>
      <p className="history-summary">
        {history.hasMore ? 'Latest ' : ''}{nodes.length} {nodes.length === 1 ? 'commit' : 'commits'} · {authors} {authors === 1 ? 'author' : 'authors'} · {day(nodes[0])} – {day(nodes.at(-1))}
      </p>

      <CommitCanvas layout={layout} theme={theme} branch={branch} selectedSha={commit.sha} playing={playing} onSelect={(sha) => { setPlaying(false); setSelected(sha) }} onStep={(step) => selectIndex(index + step)} />
      <p className="history-hint">Drag to rotate · Select a dot for details · Ctrl + scroll or pinch to zoom</p>

      <div className="history-timeline">
        <button type="button" className="secondary-button" disabled={nodes.length < 2} onClick={togglePlay}>{playing ? 'Pause' : 'Play evolution'}</button>
        <button type="button" className="secondary-button" aria-label="Older commit" disabled={index === 0} onClick={() => selectIndex(index - 1)}>←</button>
        <input type="range" aria-label="Timeline" aria-valuetext={`${commit.message}, ${day(commit)}`} min={0} max={nodes.length - 1} value={index} onChange={(event) => selectIndex(Number(event.target.value))} />
        <button type="button" className="secondary-button" aria-label="Newer commit" disabled={index === nodes.length - 1} onClick={() => selectIndex(index + 1)}>→</button>
      </div>

      <div className="history-commit" aria-live={playing ? 'off' : 'polite'}>
        <strong>{commit.message}</strong>
        <span>{commit.author} · {new Date(commit.date).toLocaleString()} · <code>{commit.sha.slice(0, 7)}</code>{commit.isMerge ? ' · Merge commit' : ''}</span>
        <a className="text-link" href={commit.url} target="_blank" rel="noreferrer">View commit on GitHub ↗</a>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {history.hasMore && <button type="button" className="secondary-button history-more" disabled={loading} onClick={loadOlder}>{loading ? 'Loading…' : 'Load older commits'}</button>}

      <details className="history-list">
        <summary>Commit list</summary>
        <ol reversed>
          {[...nodes].reverse().map((node) => (
            <li key={node.sha}>
              <button type="button" aria-current={node.sha === commit.sha} onClick={() => selectIndex(node.x)}><span>{node.message}</span><span>{node.author} · {day(node)}</span></button>
            </li>
          ))}
        </ol>
      </details>
    </>
  )
}

export default CommitGraph
