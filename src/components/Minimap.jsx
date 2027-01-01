import { useEffect, useRef } from 'react'

/**
 * Simulated 2D mission minimap. Draws the survey field boundary, a faint grid,
 * the flown-path trail and the live drone position (green dot, matching the
 * Field Map convention). Reads position via `getPosition()` each frame — no
 * React state churn. The loop pauses when the map is off-screen or the tab is
 * hidden, and theme colours are cached instead of read every frame.
 */
export default function Minimap({ getPosition, size = 104 }) {
  const canvasRef = useRef(null)
  const trailRef = useRef([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = size * dpr
    canvas.height = size * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // Cache theme colours; refresh only when the root theme class/style changes.
    // Canvas 2D cannot parse CSS var() strings, so read concrete values here.
    const rootStyles = () => getComputedStyle(document.documentElement)
    let green = '#8FBC8F'
    let lineColor = 'rgba(143, 188, 143, 0.42)'
    let bgColor = '#102B20'
    const readTheme = () => {
      const styles = rootStyles()
      green = styles.getPropertyValue('--neon-green').trim() || '#8FBC8F'
      lineColor = styles.getPropertyValue('--brand-line').trim() || 'rgba(143, 188, 143, 0.42)'
      bgColor = styles.getPropertyValue('--term-bg-deep').trim() || '#102B20'
    }
    readTheme()
    const themeObserver = new MutationObserver(readTheme)
    // Theme toggling changes the root class; 'style' is excluded because
    // scroll progress updates an inline CSS variable every scroll event.
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    let raf = null
    let onScreen = true
    const canRun = () => onScreen && !document.hidden

    const draw = () => {
      raf = null
      if (!canRun()) return
      ctx.clearRect(0, 0, size, size)

      // Field boundary: world coords span roughly [-28, 28] on both axes.
      const half = 28
      const toPx = (v) => ((v + half) / (half * 2)) * size

      // Background
      ctx.fillStyle = bgColor
      ctx.fillRect(0, 0, size, size)

      // Grid lines every 10 world units
      ctx.strokeStyle = lineColor
      ctx.lineWidth = 1
      for (let g = -20; g <= 20; g += 10) {
        ctx.beginPath(); ctx.moveTo(toPx(g), 0); ctx.lineTo(toPx(g), size); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(0, toPx(g)); ctx.lineTo(size, toPx(g)); ctx.stroke()
      }

      // Field boundary
      ctx.strokeStyle = lineColor
      ctx.lineWidth = 1.5
      ctx.strokeRect(toPx(-24), toPx(-24), toPx(24) - toPx(-24), toPx(24) - toPx(-24))

      // Drone position + trail
      const pos = getPosition?.()
      if (pos) {
        const px = toPx(pos.x)
        const py = toPx(pos.z)
        const trail = trailRef.current
        trail.push({ x: px, y: py })
        if (trail.length > 60) trail.shift()

        if (trail.length > 1) {
          ctx.strokeStyle = lineColor
          ctx.lineWidth = 1.2
          ctx.beginPath()
          trail.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
          ctx.stroke()
        }

        // Drone dot with glow
        ctx.fillStyle = green
        ctx.shadowColor = green
        ctx.shadowBlur = 6
        ctx.beginPath()
        ctx.arc(px, py, 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
      }

      raf = requestAnimationFrame(draw)
    }

    const start = () => {
      if (raf !== null || !canRun()) return
      raf = requestAnimationFrame(draw)
    }
    const stop = () => {
      if (raf !== null) {
        cancelAnimationFrame(raf)
        raf = null
      }
    }
    const onVisibility = () => (document.hidden ? stop() : start())

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        onScreen = entry.isIntersecting
        if (onScreen) start()
        else stop()
      },
      { threshold: 0 },
    )
    intersectionObserver.observe(canvas)
    document.addEventListener('visibilitychange', onVisibility)
    start()

    return () => {
      stop()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      themeObserver.disconnect()
    }
  }, [getPosition, size])

  return (
    <div
      className="glass-panel p-1 pointer-events-none"
      title="Simulated mission minimap — drone position and flown path"
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Simulated drone minimap showing field boundary, flown path, and drone position"
        style={{ width: size, height: size, display: 'block', borderRadius: '4px' }}
      />
      <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '8px', fontWeight: 600, color: 'var(--muted-foreground)', textAlign: 'center', letterSpacing: '0.08em', marginTop: 2, textTransform: 'uppercase' }}>
        Demo data
      </div>
    </div>
  )
}
