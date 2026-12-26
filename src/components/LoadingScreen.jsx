import React from 'react'

export default function LoadingScreen({ visible = true, progress = 0 }) {
  const statusLabel = progress < 40
    ? 'Preparing field data'
    : progress < 85
      ? 'Loading 3D field assets'
      : 'Calibrating field view'

  return (
    <div
      role={visible ? 'status' : undefined}
      aria-live={visible ? 'polite' : undefined}
      aria-label={visible ? 'Loading AgriScan 3D' : undefined}
      aria-hidden={visible ? undefined : true}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'radial-gradient(ellipse 80% 60% at 50% 20%, #173D2B 0%, #102B20 62%, #0B1F17 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2rem',
        opacity: visible ? 1 : 0,
        visibility: visible ? 'visible' : 'hidden',
        pointerEvents: visible ? 'auto' : 'none',
        transition: `opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear ${visible ? '0s' : '0.6s'}`,
      }}
    >
      <div style={{ position: 'relative', width: 88, height: 88 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            border: '1px solid rgba(201, 223, 196, 0.2)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 5,
            borderRadius: '50%',
            border: '2px solid transparent',
            borderTopColor: '#8FBC8F',
            animation: 'loader-spin 1s linear infinite',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 14,
            borderRadius: '50%',
            border: '1.5px solid transparent',
            borderBottomColor: 'rgba(85, 166, 90, 0.65)',
            animation: 'loader-spin 1.8s linear infinite reverse',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            animation: 'loader-hover 2.4s ease-in-out infinite',
          }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" strokeWidth="1.6" style={{ stroke: '#C9DFC4' }}>
            <circle cx="12" cy="12" r="3" />
            <line x1="12" y1="2" x2="12" y2="7" />
            <line x1="12" y1="17" x2="12" y2="22" />
            <line x1="2" y1="12" x2="7" y2="12" />
            <line x1="17" y1="12" x2="22" y2="12" />
            <circle cx="12" cy="2" r="1.5" />
            <circle cx="12" cy="22" r="1.5" />
            <circle cx="2" cy="12" r="1.5" />
            <circle cx="22" cy="12" r="1.5" />
          </svg>
        </div>
      </div>

      <div style={{ textAlign: 'center', padding: '0 1rem' }}>
        <h1
          className="font-display"
          style={{
            fontSize: 'clamp(28px, 6vw, 36px)',
            fontWeight: 700,
            letterSpacing: '0.1em',
            color: '#F5F7FA',
            margin: 0,
            lineHeight: 1.2,
          }}
        >
          AGRI<span style={{ color: '#8FBC8F' }}>SCAN</span>{' '}
          <span style={{ color: '#C9DFC4' }}>3D</span>
        </h1>
        <p
          style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 'clamp(11px, 2.4vw, 13px)',
            color: '#A9C4B2',
            letterSpacing: '0.02em',
            marginTop: 10,
            lineHeight: 1.65,
            maxWidth: 'min(460px, 88vw)',
            marginLeft: 'auto',
            marginRight: 'auto',
          }}
        >
          Virtual drone crop mapping with AI-powered disease detection
        </p>
      </div>

      <div style={{ width: 'min(260px, 80vw)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
        <div
          role={visible ? 'progressbar' : undefined}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
          aria-valuetext={`${Math.round(progress)}%`}
          aria-label="Loading progress"
          style={{
            width: '100%',
            height: 4,
            background: 'rgba(201, 223, 196, 0.16)',
            borderRadius: 999,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${progress}%`,
              background: 'linear-gradient(90deg, #2E5A38, #55A65A, #8FBC8F)',
              borderRadius: 999,
              transition: 'width 0.25s ease-out',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', padding: '0 2px' }}>
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', color: '#A9C4B2', letterSpacing: '0.04em' }}>
            {statusLabel}
          </span>
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '11px', color: '#C9DFC4', fontWeight: 700 }}>
            {Math.round(progress)}%
          </span>
        </div>
      </div>

      <style>{`
        @keyframes loader-spin {
          to { transform: rotate(360deg); }
        }
        @keyframes loader-hover {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  )
}
