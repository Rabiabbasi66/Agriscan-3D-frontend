import React, { useEffect, useRef, useState } from 'react'
import DemoBadge from './DemoBadge';

// Simulated feed for demonstration — not real field detections and not
// connected to AI scans. Disease names below are real PlantVillage classes the
// trained classifier can actually output (see backend class map). Times,
// sectors and confidences are synthetic demo values, so no real coordinates
// are attached.
const INITIAL_ALERTS = [
  { id: 'a1', time: '14:32:18', disease: 'Late Blight', crop: 'Tomato', sector: 'Field A — Row 12–18', severity: 'high', confidence: 97.4 },
  { id: 'a2', time: '14:29:04', disease: 'Powdery Mildew', crop: 'Squash', sector: 'Field B — Row 4–7', severity: 'medium', confidence: 94.1 },
  { id: 'a3', time: '14:22:51', disease: 'Early Blight', crop: 'Potato', sector: 'Field C — Row 21–26', severity: 'high', confidence: 96.8 },
  { id: 'a4', time: '14:18:33', disease: 'Common Rust', crop: 'Corn (maize)', sector: 'Field A — Row 31–34', severity: 'low', confidence: 89.2 },
  { id: 'a5', time: '14:12:07', disease: 'Leaf Blight', crop: 'Grape', sector: 'Field D — Row 8–10', severity: 'medium', confidence: 91.5 },
  { id: 'a6', time: '14:06:44', disease: 'Healthy', crop: 'Tomato', sector: 'Field B — Row 14–20', severity: 'low', confidence: 99.1 },
]

const NEW_ALERTS = [
  { time: '', disease: 'Septoria Leaf Spot', crop: 'Tomato', sector: 'Field A — Row 5–9', severity: 'medium', confidence: 93.7 },
  { time: '', disease: 'Apple Scab', crop: 'Apple', sector: 'Field C — Row 14–17', severity: 'high', confidence: 98.2 },
]

const SEVERITY_CONFIG = {
  high: { color: 'var(--danger)', bg: 'var(--danger-soft)', label: 'HIGH' },
  medium: { color: 'var(--warning)', bg: 'var(--warning-soft)', label: 'MED' },
  low: { color: 'var(--success)', bg: 'var(--success-soft)', label: 'LOW' },
}

function getNow() {
  return new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export default function AlertFeed() {
  const [alerts, setAlerts] = useState(INITIAL_ALERTS)
  const [flash, setFlash] = useState(null)
  const listRef = useRef(null)
  const newIdxRef = useRef(0)
  const flashTimerRef = useRef(null)

  useEffect(() => {
    const interval = setInterval(() => {
      const template = NEW_ALERTS[newIdxRef.current % NEW_ALERTS.length]
      newIdxRef.current += 1
      const newAlert = {
        ...template,
        id: `auto-${Date.now()}`,
        time: getNow(),
      }
      setAlerts(prev => [newAlert, ...prev.slice(0, 14)])
      setFlash(newAlert.id)
      clearTimeout(flashTimerRef.current)
      flashTimerRef.current = setTimeout(() => setFlash(null), 1500)
    }, 8000)
    return () => {
      clearInterval(interval)
      clearTimeout(flashTimerRef.current)
    }
  }, [])

  return (
    <div className="agri-card h-full flex flex-col overflow-hidden">
      <div className="px-5 py-4 flex items-center justify-between gap-3" style={{ borderBottom: '1px solid var(--border)' }}>
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full animate-blink shrink-0" style={{ background: 'var(--danger)' }} />
          <span className="card-heading" style={{ letterSpacing: '0.04em', textTransform: 'uppercase', fontSize: '15px' }}>
            Detection Feed
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="meta-text" style={{ fontSize: '11px' }}>YOLOv8</span>
          <DemoBadge label="Demo feed" />
        </div>
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto p-3 flex flex-col gap-2" style={{ maxHeight: '420px' }}>
        {alerts.map((alert, i) => {
          const cfg = SEVERITY_CONFIG[alert.severity]
          const isNew = alert.id === flash
          return (
            <div
              key={alert.id}
              className="rounded-[10px] p-3 transition-all duration-500"
              style={{
                background: isNew ? 'var(--brand-soft)' : 'var(--surface-soft)',
                border: `1px solid ${isNew ? 'var(--brand-line)' : 'var(--border)'}`,
              }}
            >
              <div className="flex items-start justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span
                    className="px-1.5 py-0.5 rounded-md shrink-0"
                    style={{ background: cfg.bg, color: cfg.color, fontFamily: "'DM Sans', sans-serif", fontSize: '10px', fontWeight: 700, letterSpacing: '0.06em' }}
                  >
                    {cfg.label}
                  </span>
                  <span className="font-semibold truncate" style={{ color: alert.disease === 'Healthy' ? 'var(--success)' : 'var(--foreground)', fontSize: '13px' }}>
                    {alert.disease}
                  </span>
                </div>
                <span className="field-value" style={{ fontSize: '10px', color: 'var(--muted-foreground)', fontWeight: 500, letterSpacing: '0.02em', flexShrink: 0 }}>
                  {alert.time}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 min-w-0">
                <span className="meta-text truncate min-w-0" style={{ fontSize: '11.5px' }}>{alert.sector}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="meta-text" style={{ fontSize: '11px' }}>conf.</span>
                  <span className="field-value" style={{ fontSize: '11px', color: 'var(--foreground)' }}>{alert.confidence}%</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1" style={{ borderTop: '1px solid var(--border)', background: 'var(--surface-soft)' }}>
        <span className="meta-text" style={{ fontSize: '11.5px' }}>
          {alerts.length} events logged
        </span>
        <span className="meta-text" style={{ fontSize: '11.5px', color: 'var(--primary)', fontWeight: 600 }}>
          avg confidence {(alerts.reduce((s, a) => s + a.confidence, 0) / alerts.length).toFixed(1)}%
        </span>
      </div>
    </div>
  )
}
