import React, { useEffect, useState } from 'react'
import { getPredictions } from '../services/api'
import { useAuth } from '../context/AuthContext'
import SectionHeader from './SectionHeader'
import DemoBadge from './DemoBadge';

function AnimatedNumber({ target, suffix = '' }) {
  const [val, setVal] = useState(0)
  useEffect(() => {
    if (!Number.isFinite(target)) return
    let start = 0
    const step = target / 60
    const interval = setInterval(() => {
      start += step
      if (start >= target) { setVal(target); clearInterval(interval) }
      else setVal(Math.floor(start))
    }, 16)
    return () => clearInterval(interval)
  }, [target])
  if (!Number.isFinite(target)) return <>—</>
  return <>{val.toLocaleString()}{suffix}</>
}

const STATS = [
  {
    label: 'Field Health Score',
    demo: true,
    value: '84.2',
    sub: 'Overall crop vitality index',
    trend: '+2.4% vs last scan',
    trendUp: true,
    accent: 'var(--primary)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9 19V6l-2 2m2-2 2 2M3 12h18" />
      </svg>
    ),
  },
  {
    label: 'Diseased Zones',
    demo: true,
    value: '4',
    sub: 'Across 3 field sectors',
    trend: '+1 since yesterday',
    trendUp: false,
    accent: 'var(--danger)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <circle cx="12" cy="12" r="9" strokeWidth={1.6} />
        <path strokeLinecap="round" strokeWidth={1.6} d="M12 8v4m0 4h.01" />
      </svg>
    ),
  },
  {
    label: 'Area Scanned',
    demo: true,
    value: '142',
    sub: 'Hectares this session',
    trend: '93% of total field',
    trendUp: true,
    accent: 'var(--info)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064" />
      </svg>
    ),
  },
  {
    label: 'Field Accuracy',
    value: '—',
    sub: 'Not measured. Validation-split results are not field accuracy.',
    trend: 'Field testing needed',
    trendUp: true,
    accent: 'var(--warning)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      </svg>
    ),
  },
  {
    label: 'Drone Battery',
    demo: true,
    value: '73',
    sub: 'Estimated 41 min remaining',
    trend: 'Charging in 8 hrs',
    trendUp: true,
    accent: 'var(--warning)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    ),
  },
  {
    label: 'Scan Sessions',
    demo: true,
    value: '28',
    sub: 'This month',
    trend: '+6 vs last month',
    trendUp: true,
    accent: 'var(--primary)',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 5a2 2 0 002 2h2a2 2 0 002-2" />
      </svg>
    ),
  },
]

export default function StatsCards() {
  const { isLoggedIn } = useAuth()
  const [real, setReal] = useState(null)

  // Real aggregates from the user's saved predictions. Anonymous visitors
  // keep the demo figures (clearly labelled below).
  useEffect(() => {
    if (!isLoggedIn) { setReal(null); return }
    let cancelled = false
    getPredictions({ page: 1, pageSize: 100 }).then((res) => {
      if (cancelled || !res?.data?.length) return
      const items = res.data
      const diseased = items.filter((p) => p.is_healthy === false).length
      const confs = items.map((p) => Number(p.confidence) || 0)
      const avgRaw = confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : 0
      const avgConf = avgRaw <= 1 ? avgRaw * 100 : avgRaw
      const healthScore = items.length ? Math.round(((items.length - diseased) / items.length) * 1000) / 10 : 0
      setReal({
        scans: res.total ?? items.length,
        diseased,
        healthScore: healthScore.toFixed(1),
        avgConf: avgConf.toFixed(1),
      })
    })
    return () => { cancelled = true }
  }, [isLoggedIn])

  const displayStats = real
    ? [
        { ...STATS[0], value: real.healthScore, sub: `${real.scans} scans analysed`, trend: 'From your prediction history', trendUp: true },
        { ...STATS[1], value: String(real.diseased), sub: 'Diseased scans in history', trend: real.diseased ? 'Review in History' : 'All clear', trendUp: !real.diseased },
        { ...STATS[2], value: String(real.scans), sub: 'Total AI scans saved', trend: 'Your account', trendUp: true },
        { ...STATS[3], label: 'Mean Top-1 Confidence', value: real.avgConf, sub: 'Average confidence on your saved scans (not accuracy)', trend: 'YOLOv8n-cls', trendUp: true },
        { ...STATS[4], value: '—', sub: 'Simulated telemetry', trend: 'Mission Control', trendUp: true },
        { ...STATS[5], value: String(real.scans), sub: 'Prediction records', trend: 'MongoDB Atlas', trendUp: true },
      ]
    : STATS

  return (
    <section className="py-12 md:py-14">
      <SectionHeader
        label="Field overview"
        title="Field Intelligence Dashboard"
        description={real ? 'Metrics computed from your saved AI scans. Demo telemetry stays marked as demo.' : 'Values shown are demo data — sign in and run scans to see your real stats.'}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayStats.map((stat, i) => {
          const numeric = Number.isFinite(parseFloat(stat.value))
          const isPercent = stat.label.includes('Score') || stat.label.includes('Confidence') || stat.label.includes('Battery') || stat.label.includes('Accuracy')
          const suffix = numeric ? (isPercent ? '%' : stat.label === 'Area Scanned' ? ' ha' : '') : ''
          const showBar = numeric && (stat.label.includes('Score') || stat.label.includes('Battery') || stat.label.includes('Confidence'))
          return (
            <div
              key={stat.label}
              className="agri-card p-5 flex flex-col"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="field-label" style={{ color: 'var(--muted-foreground)' }}>{stat.label}</span>
                  {!real && stat.demo && (
                    <DemoBadge />
                  )}
                </div>
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{ color: stat.accent, background: 'var(--surface-soft)', border: '1px solid var(--border)' }}
                  aria-hidden="true"
                >
                  {stat.icon}
                </span>
              </div>

              <div className="flex items-baseline gap-1 mb-1.5">
                <span className="font-display font-600" style={{ color: 'var(--foreground)', fontSize: 'clamp(1.45rem, 2.1vw, 1.75rem)', lineHeight: 1.1, letterSpacing: '-0.01em' }}>
                  <AnimatedNumber target={parseFloat(stat.value)} />
                  {suffix}
                </span>
              </div>

              <p className="meta-text" style={{ lineHeight: 1.55, marginBottom: '0.85rem' }}>
                {stat.sub}
              </p>

              <div className="mt-auto flex items-center gap-1.5">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ background: stat.trendUp ? 'var(--success)' : 'var(--danger)' }}
                />
                <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11.5px', fontWeight: 600, color: stat.trendUp ? 'var(--success)' : 'var(--danger)' }}>
                  {stat.trend}
                </span>
              </div>

              {showBar && (
                <div className="health-bar mt-3">
                  <div
                    className="health-bar-fill"
                    style={{ width: `${Math.min(100, Math.max(0, parseFloat(stat.value) || 0))}%`, background: stat.accent }}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
