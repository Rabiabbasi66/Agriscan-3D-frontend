// Consistent "Demo data" badge for every panel that shows simulated values.
// Keeps demo telemetry visually distinct from real AI output.
import React from 'react'

export default function DemoBadge({ label = 'Demo data' }) {
  return (
    <span
      className="pill pill-warning"
      title="Simulated demo data — not real field readings"
      style={{ padding: '0.15rem 0.5rem', fontSize: '9px', letterSpacing: '0.06em' }}
    >
      {label}
    </span>
  )
}
