import React, { useEffect, useRef, useState } from 'react'
import SectionHeader from './SectionHeader'
import DemoBadge from './DemoBadge';

const FIELD_ROWS = 18
const FIELD_COLS = 28

function cssVar(name, fallback) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function generateField() {
  const rows = []
  const diseasedPatches = [
    { cx: 5, cy: 4, r: 3 },
    { cx: 20, cy: 10, r: 2.5 },
    { cx: 8, cy: 13, r: 2 },
    { cx: 24, cy: 6, r: 1.8 },
  ]
  const diseaseNames = ['Early Blight', 'Powdery Mildew', 'Late Blight', 'Leaf Mold']

  for (let row = 0; row < FIELD_ROWS; row++) {
    const cols = []
    for (let col = 0; col < FIELD_COLS; col++) {
      let health = 0.75 + Math.random() * 0.25
      let disease = undefined
      diseasedPatches.forEach((p, i) => {
        const dist = Math.sqrt((col - p.cx) ** 2 + (row - p.cy) ** 2)
        if (dist < p.r) {
          health = Math.max(0.05, health - (1 - dist / p.r) * 0.85)
          if (dist < p.r * 0.6) disease = diseaseNames[i]
        }
      })
      cols.push({ x: col, y: row, health, disease })
    }
    rows.push(cols)
  }
  return rows
}

// Heat colours stay inside the official AgriScan palette: deep forest to sage
// for healthy cells, amber/orange for stress, and alert red for low health.
function healthColor(h) {
  if (h > 0.7) {
    const t = Math.min(1, Math.max(0, (h - 0.7) / 0.3))
    const r = Math.round(46 + t * (143 - 46))
    const g = Math.round(90 + t * (188 - 90))
    const b = Math.round(56 + t * (143 - 56))
    return `rgb(${r},${g},${b})`
  }
  if (h > 0.35) {
    const t = Math.min(1, Math.max(0, (h - 0.35) / 0.35))
    // Amber (#FF9F1C) to Leaf Green (#55A65A) — palette endpoints only.
    const r = Math.round(255 + t * (85 - 255))
    const g = Math.round(159 + t * (166 - 159))
    const b = Math.round(28 + t * (90 - 28))
    return `rgb(${r},${g},${b})`
  }
  const t = Math.min(1, Math.max(0, h / 0.35))
  const r = Math.round(220 + t * (255 - 220))
  const g = Math.round(69 + t * (159 - 69))
  const b = Math.round(69 + t * (28 - 69))
  return `rgb(${r},${g},${b})`
}

/**
 * Static field layer: cells, disease patches and grid lines. Painted once per
 * size change into an offscreen canvas instead of on every animation frame.
 */
function drawFieldLayer(ctx, W, H, field) {
  const cellW = W / FIELD_COLS
  const cellH = H / FIELD_ROWS

  // Deep forest base shows through the 1.5px cell gaps as fine field lines.
  ctx.fillStyle = '#0F241A'
  ctx.fillRect(0, 0, W, H)

  field.forEach(row => {
    row.forEach(cell => {
      ctx.fillStyle = healthColor(cell.health)
      ctx.fillRect(cell.x * cellW + 0.75, cell.y * cellH + 0.75, cellW - 1.5, cellH - 1.5)
    })
  })

  const patches = [
    { cx: 5, cy: 4, r: 3, colorVar: '--danger', fallback: '#DC4545' },
    { cx: 20, cy: 10, r: 2.5, colorVar: '--warning', fallback: '#FF9F1C' },
    { cx: 8, cy: 13, r: 2, colorVar: '--danger', fallback: '#DC4545' },
    { cx: 24, cy: 6, r: 1.8, colorVar: '--gold-light', fallback: '#8FBC8F' },
  ]
  patches.forEach(p => {
    const color = cssVar(p.colorVar, p.fallback)
    const px = (p.cx + 0.5) * cellW
    const py = (p.cy + 0.5) * cellH
    const rx = p.r * cellW
    const ry = p.r * cellH

    ctx.strokeStyle = color
    ctx.lineWidth = 1.5
    ctx.globalAlpha = 0.9
    ctx.beginPath()
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2)
    ctx.stroke()

    ctx.setLineDash([4, 4])
    ctx.lineWidth = 1
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    ctx.ellipse(px, py, rx * 1.35, ry * 1.35, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
  })

  ctx.globalAlpha = 0.07
  ctx.strokeStyle = '#C9DFC4'
  ctx.lineWidth = 0.5
  for (let c = 0; c <= FIELD_COLS; c++) {
    ctx.beginPath()
    ctx.moveTo(c * cellW, 0)
    ctx.lineTo(c * cellW, H)
    ctx.stroke()
  }
  for (let r = 0; r <= FIELD_ROWS; r++) {
    ctx.beginPath()
    ctx.moveTo(0, r * cellH)
    ctx.lineTo(W, r * cellH)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** Moving drone marker (scan radius, dot, cross hairs). */
function drawDrone(ctx, W, H, col, row) {
  const cellW = W / FIELD_COLS
  const cellH = H / FIELD_ROWS
  const dx = (col + 0.5) * cellW
  const dy = (row + 0.5) * cellH

  // Fixed light + tech colours read clearly on the dark forest map in both themes.
  ctx.globalAlpha = 0.55
  ctx.strokeStyle = '#F5F7FA'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(dx, dy, cellW * 2.5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1

  ctx.fillStyle = '#F5F7FA'
  ctx.beginPath()
  ctx.arc(dx, dy, 5.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#8FBC8F'
  ctx.beginPath()
  ctx.arc(dx, dy, 3.8, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = '#F5F7FA'
  ctx.lineWidth = 1
  ctx.globalAlpha = 0.85
  ctx.beginPath()
  ctx.moveTo(dx - 9, dy); ctx.lineTo(dx + 9, dy)
  ctx.moveTo(dx, dy - 9); ctx.lineTo(dx, dy + 9)
  ctx.stroke()
  ctx.globalAlpha = 1
}

const TOOLTIP_WIDTH = 176
const TOOLTIP_HEIGHT = 84

// Keep the tooltip inside the map box so the card's overflow never clips it.
function clampTooltip(x, y, width, height) {
  return {
    left: Math.min(Math.max(x + 12, 4), Math.max(4, width - TOOLTIP_WIDTH - 4)),
    top: Math.min(Math.max(y - 64, 4), Math.max(4, height - TOOLTIP_HEIGHT - 4)),
  }
}

function describeCell(cell) {
  return `${cell.disease ?? 'Healthy'}, health ${(cell.health * 100).toFixed(1)} percent, cell ${cell.x}, ${cell.y}`
}

export default function FieldHealthMap() {
  const canvasRef = useRef(null)
  const [field] = useState(generateField)
  const [hovered, setHovered] = useState(null)
  const [tooltip, setTooltip] = useState({ left: 0, top: 0 })
  const [announcement, setAnnouncement] = useState('')
  const tRef = useRef(0)

  // The drone marker is painted straight to the canvas: no React state update
  // per frame, so this section does not re-render at 60 fps.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let size = null
    let onScreen = true

    const setup = () => {
      const dpr = window.devicePixelRatio || 1
      const W = canvas.offsetWidth
      const H = canvas.offsetHeight
      if (!W || !H) return null

      canvas.width = W * dpr
      canvas.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const layer = document.createElement('canvas')
      layer.width = W * dpr
      layer.height = H * dpr
      const layerCtx = layer.getContext('2d')
      if (!layerCtx) return null
      layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawFieldLayer(layerCtx, W, H, field)

      return { layer, W, H }
    }

    const canRun = () => onScreen && !document.hidden
    const stop = () => {
      if (raf) {
        cancelAnimationFrame(raf)
        raf = 0
      }
    }
    const animate = () => {
      raf = 0
      if (!canRun()) return
      tRef.current += 0.018
      const t = tRef.current
      const col = Math.round(((Math.sin(t) * 0.5 + 0.5) * (FIELD_COLS - 2)) + 0.5)
      const row = Math.round(((Math.sin(t * 2) * 0.25 + 0.5) * (FIELD_ROWS - 2)) + 0.5)

      if (!size) size = setup()
      if (size) {
        ctx.drawImage(size.layer, 0, 0, size.W, size.H)
        drawDrone(ctx, size.W, size.H, col, row)
      }
      raf = requestAnimationFrame(animate)
    }
    const start = () => {
      if (raf || !canRun()) return
      raf = requestAnimationFrame(animate)
    }
    const onResize = () => {
      size = setup()
      if (!raf && canRun()) start()
    }
    const onVisibility = () => (document.hidden ? stop() : start())

    size = setup()
    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(canvas)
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
      resizeObserver.disconnect()
      intersectionObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [field])

  const handleMouseMove = (e) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top
    const col = Math.floor((mx / rect.width) * FIELD_COLS)
    const row = Math.floor((my / rect.height) * FIELD_ROWS)
    if (col >= 0 && col < FIELD_COLS && row >= 0 && row < FIELD_ROWS) {
      setHovered(field[row][col])
      setTooltip(clampTooltip(mx, my, rect.width, rect.height))
    }
  }

  const clearInspect = () => {
    setHovered(null)
    setAnnouncement('')
  }

  const handleKeyDown = (e) => {
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const move = moves[e.key]
    if (!move) return
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const [dx, dy] = move
    const baseCol = hovered ? hovered.x : 0
    const baseRow = hovered ? hovered.y : 0
    const col = Math.min(FIELD_COLS - 1, Math.max(0, baseCol + dx))
    const row = Math.min(FIELD_ROWS - 1, Math.max(0, baseRow + dy))
    const cell = field[row][col]
    setHovered(cell)
    setAnnouncement(describeCell(cell))
    const cx = ((col + 0.5) / FIELD_COLS) * rect.width
    const cy = ((row + 0.5) / FIELD_ROWS) * rect.height
    setTooltip(clampTooltip(cx, cy, rect.width, rect.height))
  }

  return (
    <section className="py-12 md:py-16" id="field-map">
      <SectionHeader
        label="Field map"
        title="2D Crop Health Overview"
        description="Top-down health map — hover cells to inspect. Green dot tracks the drone position."
        action={<DemoBadge />}
      />

      <div className="agri-card p-1 relative overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        <div className="relative" style={{ height: 'clamp(220px, 46vw, 340px)' }}>
          <canvas
            ref={canvasRef}
            role="img"
            tabIndex={0}
            aria-label="Simulated 2D crop health map. Move the pointer over cells, or focus the map and use the arrow keys, to inspect health values."
            className="w-full h-full block rounded cursor-crosshair"
            onMouseMove={handleMouseMove}
            onMouseLeave={clearInspect}
            onKeyDown={handleKeyDown}
            onBlur={clearInspect}
          />
          <p className="sr-only" role="status">{announcement}</p>

          {hovered && (
            <div
              className="absolute pointer-events-none px-3 py-2 z-20"
              aria-hidden="true"
              style={{
                left: tooltip.left,
                top: tooltip.top,
                minWidth: '160px',
                maxWidth: `${TOOLTIP_WIDTH}px`,
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius)',
                boxShadow: 'var(--shadow-card)',
              }}
            >
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2.5 h-2.5 rounded-sm" style={{ background: healthColor(hovered.health) }} />
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '12px', color: 'var(--foreground)', fontWeight: 650 }}>
                  {hovered.disease ?? 'Healthy'}
                </span>
              </div>
              <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', color: 'var(--muted-foreground)' }}>
                Health: <span style={{ color: hovered.health > 0.6 ? 'var(--success)' : 'var(--danger)', fontWeight: 650 }}>{(hovered.health * 100).toFixed(1)}%</span>
              </div>
              <div style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', color: 'var(--muted-foreground)' }}>
                Cell: ({hovered.x}, {hovered.y})
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 sm:px-4 py-3" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="field-label" style={{ fontSize: '9.5px' }}>HEALTH INDEX</span>
            <div className="flex items-center gap-1">
              {['#DC4545', '#FF9F1C', '#8FBC8F', '#55A65A', '#8FBC8F'].map((c, i) => (
                <div key={i} className="w-5 h-2.5 rounded-sm" style={{ background: c }} />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: 'var(--danger)' }}>Critical</span>
              <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', fontWeight: 600, color: 'var(--success)' }}>Healthy</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ background: '#55A65A', boxShadow: '0 0 0 2px rgba(85, 166, 90, 0.22)' }} />
            <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', color: 'var(--muted-foreground)' }}>Drone position</span>
          </div>
        </div>
      </div>
    </section>
  )
}
