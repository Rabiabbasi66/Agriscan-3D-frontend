import { useState, useEffect } from 'react'
import AlertFeed from './AlertFeed'
import SectionHeader from './SectionHeader'
import DemoBadge from './DemoBadge';

// Crops the deployed classifier actually knows (PlantVillage classes).
// Wheat/Rice/Cotton/Sugarcane are intentionally absent — the model cannot
// detect them, so offering them would be misleading.
const CROP_TYPES = ['Tomato', 'Corn', 'Potato', 'Apple', 'Grape', 'Soybean', 'Pepper', 'Cherry']
// Demo distribution for layout preview only — real per-disease breakdown comes
// from GET /api/v1/predictions once scans are saved by a signed-in user.
const DISEASE_TYPES = [
  { name: 'Healthy', count: 0, pct: 88.0 },
  { name: 'Late Blight', count: 3, pct: 4.2 },
  { name: 'Powdery Mildew', count: 2, pct: 2.8 },
  { name: 'Early Blight', count: 3, pct: 3.9 },
]

export default function ScanDashboard({ onConfigChange = null, onRunningChange = null, running: runningProp = null }) {
  const [config, setConfig] = useState({
    altitude: 10,
    speed: 4,
    pattern: 'grid',
    captureInterval: 5,
  })
  // Real surveyed coverage (0..1) from the 3D scene's mission state.
  const [coverage, setCoverage] = useState(0)
  // Controlled by App when provided, so the HUD pause/resume button and this
  // panel always show the same mission state.
  const [localRunning, setLocalRunning] = useState(true)
  const running = runningProp === null ? localRunning : runningProp
  const setRunning = (next) => {
    const value = typeof next === 'function' ? next(running) : next
    if (runningProp === null) setLocalRunning(value)
    onRunningChange?.(value)
  }

  // Push mission settings up to App so the 3D drone actually follows them.
  useEffect(() => {
    onConfigChange?.({
      speed: config.speed,
      pattern: config.pattern,
      altitude: config.altitude,
      captureInterval: config.captureInterval,
    })
  }, [config.speed, config.pattern, config.altitude, config.captureInterval, onConfigChange])

  useEffect(() => {
    const onMission = (event) => {
      const value = event?.detail?.coverage
      if (typeof value === 'number' && Number.isFinite(value)) {
        setCoverage(Math.min(1, Math.max(0, value)))
      }
    }
    window.addEventListener('agriscan:mission-update', onMission)
    return () => window.removeEventListener('agriscan:mission-update', onMission)
  }, [])

  const rangeStyle = { accentColor: 'var(--primary)' }

  return (
    <section className="py-10 md:py-12" id="detections">
      <SectionHeader
        label="Mission control"
        title="Scan Configuration & Detections"
        description="Configure the virtual drone flight — altitude, speed, pattern and capture interval — and watch live survey coverage and the detection breakdown below."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="agri-card panel-ink p-5 flex flex-col gap-5">
          <div className="card-heading" style={{ color: 'var(--foreground)' }}>
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: 'var(--primary)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
            </svg>
            <span style={{ textTransform: 'uppercase', fontSize: '14px', letterSpacing: '0.06em' }}>Drone Config</span>
          </div>

          <div>
            <div className="flex justify-between items-baseline mb-1.5">
              <span className="field-label">Altitude</span>
              <span className="field-value" style={{ fontSize: '12px' }}>{config.altitude}m</span>
            </div>
            <input
              type="range" min={5} max={30} step={1} value={config.altitude}
              onChange={e => setConfig(c => ({ ...c, altitude: Number(e.target.value) }))}
              aria-label="Drone altitude in meters"
              className="w-full" style={rangeStyle}
            />
            <div className="flex justify-between mt-0.5">
              <span className="meta-text" style={{ fontSize: '10.5px' }}>5m</span>
              <span className="meta-text" style={{ fontSize: '10.5px' }}>30m</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-baseline mb-1.5">
              <span className="field-label">Speed</span>
              <span className="field-value" style={{ fontSize: '12px' }}>{config.speed} m/s</span>
            </div>
            <input
              type="range" min={1} max={12} step={0.5} value={config.speed}
              onChange={e => setConfig(c => ({ ...c, speed: Number(e.target.value) }))}
              aria-label="Drone speed in meters per second"
              className="w-full" style={rangeStyle}
            />
          </div>

          <div>
            <div className="flex justify-between items-baseline mb-1.5">
              <span className="field-label">Capture Interval</span>
              <span className="field-value" style={{ fontSize: '12px' }}>{config.captureInterval} s</span>
            </div>
            <input
              type="range" min={1} max={15} step={1} value={config.captureInterval}
              onChange={e => setConfig(c => ({ ...c, captureInterval: Number(e.target.value) }))}
              aria-label="Capture interval in seconds"
              className="w-full" style={rangeStyle}
            />
            <div className="flex justify-between mt-0.5">
              <span className="meta-text" style={{ fontSize: '10.5px' }}>1s</span>
              <span className="meta-text" style={{ fontSize: '10.5px' }}>15s</span>
            </div>
          </div>

          <div>
            <span className="field-label" style={{ display: 'block', marginBottom: '8px' }}>Flight Pattern</span>
            <div className="grid grid-cols-3 gap-2">
              {['grid', 'spiral', 'crosshatch'].map(p => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={config.pattern === p}
                  onClick={() => setConfig(c => ({ ...c, pattern: p }))}
                  className="py-2 rounded-lg text-center transition-all duration-200"
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: '11px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    background: config.pattern === p ? 'var(--brand-soft)' : 'transparent',
                    border: `1px solid ${config.pattern === p ? 'var(--brand-line)' : 'var(--border)'}`,
                    color: config.pattern === p ? 'var(--primary)' : 'var(--muted-foreground)',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="field-label" style={{ display: 'block', marginBottom: '8px' }}>Crop Type · Read-only</span>
            <div className="flex flex-wrap gap-2">
              {CROP_TYPES.map(c => (
                <span
                  key={c}
                  className="px-2.5 py-1 rounded-md"
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: '11px',
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  {c}
                </span>
              ))}
            </div>
            <p className="meta-text mt-2" style={{ fontSize: '11.5px', lineHeight: 1.5 }}>
              Detected automatically by the AI model for each scan. It is not a manual mission setting.
            </p>
          </div>

          <button
            type="button"
            className="w-full py-3 rounded-lg font-display font-700 transition-all duration-200 mt-auto"
            style={{
              background: running ? 'transparent' : 'var(--primary)',
              border: `1px solid ${running ? 'var(--brand-line)' : 'var(--primary)'}`,
              color: running ? 'var(--primary)' : 'var(--primary-foreground)',
              fontSize: '13px',
              letterSpacing: '0.06em',
            }}
            onClick={() => setRunning(r => !r)}
          >
            {running ? '⏸  PAUSE SCAN' : '▶  LAUNCH SCAN'}
          </button>
        </div>

        <div className="agri-card p-5 flex flex-col gap-5">
          <div className="card-heading">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: 'var(--primary)' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span style={{ textTransform: 'uppercase', fontSize: '14px', letterSpacing: '0.06em' }}>Scan Progress</span>
          </div>

          <div className="flex items-center justify-center py-2">
            <div
              className="relative w-36 h-36"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(coverage * 100)}
              aria-label="Surveyed field coverage"
            >
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="42" fill="none" stroke="var(--secondary)" strokeWidth="7" />
                <circle
                  cx="50" cy="50" r="42" fill="none"
                  style={{ stroke: 'var(--primary)', strokeWidth: 7, strokeLinecap: 'round', strokeDasharray: `${2 * Math.PI * 42 * coverage} ${2 * Math.PI * 42}`, transition: 'stroke-dasharray 0.3s ease' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display font-700" style={{ color: 'var(--foreground)', fontSize: '2.2rem', lineHeight: 1 }}>
                  {Math.round(coverage * 100)}
                </span>
                <span className="meta-text" style={{ fontSize: '11px' }}>% covered</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="field-label">
              Detection Breakdown <DemoBadge />
            </span>
            {DISEASE_TYPES.map(dt => (
              <div key={dt.name}>
                <div className="flex items-center justify-between mb-1">
                  <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '12px', color: dt.name === 'Healthy' ? 'var(--success)' : 'var(--foreground)' }}>
                    {dt.name}
                  </span>
                  <span className="field-value" style={{ fontSize: '11px', color: 'var(--muted-foreground)', fontWeight: 500 }}>
                    {dt.pct}%
                  </span>
                </div>
                <div className="health-bar">
                  <div
                    className="health-bar-fill"
                    style={{
                      width: `${dt.pct}%`,
                      background: dt.name === 'Healthy' ? 'var(--leaf)' : 'var(--danger)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 mt-auto">
            {[
              { l: 'Images / session', v: '—' },
              { l: 'Inference timing', v: 'Shown per scan' },
              { l: 'Model', v: 'YOLOv8n-cls' },
              { l: 'Classes trained', v: '38' },
            ].map(s => (
              <div key={s.l} className="rounded-[10px] p-3" style={{ background: 'var(--surface-soft)', border: '1px solid var(--border)' }}>
                <div className="field-label" style={{ fontSize: '9.5px', marginBottom: '4px' }}>{s.l}</div>
                <div className="font-display font-700" style={{ color: 'var(--foreground)', fontSize: s.v.length > 10 ? '13px' : '17px', lineHeight: 1.2 }}>{s.v}</div>
              </div>
            ))}
          </div>
        </div>

        <AlertFeed />
      </div>
    </section>
  )
}
