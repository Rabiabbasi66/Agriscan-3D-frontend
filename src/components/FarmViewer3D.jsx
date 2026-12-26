import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import FarmSceneController from '../three/FarmSceneController'
import Minimap from './Minimap'
import { DISEASE_ZONES } from '../three/config'

/** Format a world position for the marker info readout (virtual units). */
const formatPosition = (p) => `x ${p.x.toFixed(1)} · z ${p.z.toFixed(1)}`

/**
 * React shell around the Three.js farm scene. All WebGL work lives in
 * src/three/; this component owns the mount node, the capability badge and the
 * HUD overlay.
 *
 * `detections` (normalised AI scan results) become 3D markers; without them the
 * demo disease zones remain as the fallback visualisation.
 */
export default function FarmViewer3D({ detections = null, selectedDetectionId: selectedDetectionIdProp = null, onSelectionChange = null, scrollProgressRef = null, sceneControllerRef = null, flightPattern = 'lissajous', missionSpeed = null, missionRunning = null, missionAltitude = null, missionCaptureInterval = null, onSceneReady = null, onMissionRunningChange = null }) {
  const mountRef = useRef(null)
  const controllerRef = useRef(null)
  const [scanning, setScanning] = useState(true)
  const [droneSpeed, setDroneSpeed] = useState(0.004)
  const [selectedMeta, setSelectedMeta] = useState(null)
  const [selectedDetectionId, setSelectedDetectionId] = useState(null)
  const [mission, setMission] = useState(null)
  const [cameraMode, setCameraMode] = useState('overview')
  const [cameraModeLabel, setCameraModeLabel] = useState('FIELD VIEW')
  const [cameraModeIcon, setCameraModeIcon] = useState('🌐')
  const [autoRotate, setAutoRotate] = useState(false)
  const [heading, setHeading] = useState(0)
  const prevPosRef = useRef(null)
  // Latest controller-bound props, kept in a ref so the deferred scene init
  // can apply them even if the prop-sync effects already ran (no-op) before
  // the controller existed.
  const pendingPropsRef = useRef({ scanning: true, droneSpeed: 0.004, scrollProgress: 0, flightPattern: 'lissajous', detections: null, altitude: 10, captureInterval: 5 })
  pendingPropsRef.current = { scanning, droneSpeed, scrollProgress: scrollProgressRef?.current ?? 0, flightPattern, detections, altitude: missionAltitude ?? 10, captureInterval: missionCaptureInterval ?? 5 }

  // Computed once per detections change: the HUD reads it in several places and
  // re-renders on every mission tick.
  const diseaseCount = useMemo(
    () => (detections || []).filter(d => d.severity !== 'healthy').length,
    [detections],
  )
  // Without a scan, the four demo field zones are the visible markers.
  const zoneCount = detections ? diseaseCount : DISEASE_ZONES.length

  // Stable getter so Minimap's effect (and animation loop) is not torn down
  // every time this component re-renders on a mission tick.
  const getDronePosition = useCallback(() => controllerRef.current?.getDroneLivePosition(), [])

  // Click-to-inspect: raycast to the ground, snap to the nearest AI marker.
  const handleCanvasClick = useCallback((event) => {
    const controller = controllerRef.current
    if (!controller) return
    const idx = controller.findNearestMarker(controller.pickGroundPoint(event))
    const meta = idx === null ? null : controller.aiMarkerGroup.children[idx]?.userData.aiMeta || null
    setSelectedMeta(meta)
    // Propagate upward so the scanner report highlights the same row.
    const id = meta ? meta.detectionId ?? null : null
    setSelectedDetectionId(id)
    if (typeof onSelectionChange === 'function') onSelectionChange(id)
  }, [onSelectionChange])

  /** Focus + highlight the marker for a detection id (list → scene). */
  const focusAiMarker = useCallback((detectionId) => {
    const controller = controllerRef.current
    if (!controller) return
    const matched = controller.highlightAiMarker(detectionId)
    if (matched) {
      setSelectedDetectionId(detectionId)
      const marker = controller.aiMarkerGroup.children.find(
        m => m.userData.aiMeta && m.userData.aiMeta.detectionId === detectionId,
      )
      setSelectedMeta(marker ? marker.userData.aiMeta : null)
    } else {
      setSelectedDetectionId(null)
      setSelectedMeta(null)
    }
  }, [])

  // Clear the highlight when the marker set is replaced by a new scan.
  useEffect(() => {
    setSelectedDetectionId(null)
    setSelectedMeta(null)
  }, [detections])

  // External selection (e.g. Prediction History) drives focus.
  useEffect(() => {
    if (selectedDetectionIdProp !== null) {
      focusAiMarker(selectedDetectionIdProp)
    }
  }, [selectedDetectionIdProp, focusAiMarker])

  const [webglError, setWebglError] = useState(false)

  // Honour OS-level reduced-motion preference for sway/pulse/wind effects.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => controllerRef.current?.setReducedMotion?.(mq.matches)
    apply()
    mq.addEventListener?.('change', apply)
    return () => mq.removeEventListener?.('change', apply)
  }, [])

  // Create the scene controller once; dispose fully on unmount.
  // Deferred to idle time so React's first paint (hero text = LCP) is not
  // blocked by WebGL context creation, shader compilation and scene setup.
  useEffect(() => {
    if (!mountRef.current) return
    let controller
    let cancelled = false
    const init = () => {
      if (cancelled || !mountRef.current) return
      try {
        controller = new FarmSceneController(mountRef.current)
      } catch (err) {
        console.error('WebGL scene failed to initialise:', err)
        setWebglError(true)
        onSceneReady?.({ ok: false })
        return
      }
      controllerRef.current = controller
      if (sceneControllerRef) sceneControllerRef.current = controller

      // Apply props that may have changed while the controller was deferred.
      const p = pendingPropsRef.current
      controller.setScanning(p.scanning)
      controller.setDroneSpeed(p.droneSpeed)
      controller.setAltitude?.(p.altitude)
      controller.setCaptureInterval?.(p.captureInterval)
      controller.setScrollProgress(p.scrollProgress)
      controller.setFlightPattern?.(p.flightPattern)
      if (missionSpeed != null) controller.setDroneSpeed(missionSpeed * 0.001)
      if (missionRunning != null) controller.setScanning(missionRunning)
      if (p.detections?.length) {
        controller.setAiMarkers(p.detections, controller.getDroneLivePosition())
      }

      controller.container.addEventListener('click', handleCanvasClick)
      onSceneReady?.({ ok: true })
    }
    // requestIdleCallback where available; short timeout keeps the scene
    // appearing promptly even on busy main threads.
    const ric = window.requestIdleCallback || ((cb) => setTimeout(cb, 120))
    const cancelIdle = window.cancelIdleCallback || clearTimeout
    const idleId = ric(init, { timeout: 1500 })

    return () => {
      cancelled = true
      cancelIdle(idleId)
      if (controller) {
        controller.container.removeEventListener('click', handleCanvasClick)
        controller.dispose()
        controllerRef.current = null
        if (sceneControllerRef) sceneControllerRef.current = null
      }
    }
  }, [handleCanvasClick])

  // Mirror UI state into the controller without re-creating the scene.
  useEffect(() => {
    controllerRef.current?.setScanning(scanning)
  }, [scanning])

  useEffect(() => {
    controllerRef.current?.setDroneSpeed(droneSpeed)
  }, [droneSpeed])

  // scrollProgress is driven imperatively by App via scrollProgressRef /
  // sceneControllerRef — no prop effect needed here.

  useEffect(() => {
    controllerRef.current?.setFlightPattern?.(flightPattern)
  }, [flightPattern])

  useEffect(() => {
    if (missionSpeed != null) controllerRef.current?.setDroneSpeed(missionSpeed * 0.001)
  }, [missionSpeed])

  useEffect(() => {
    if (missionAltitude != null) controllerRef.current?.setAltitude?.(missionAltitude)
  }, [missionAltitude])

  useEffect(() => {
    if (missionCaptureInterval != null) controllerRef.current?.setCaptureInterval?.(missionCaptureInterval)
  }, [missionCaptureInterval])

  useEffect(() => {
    if (missionRunning != null) setScanning(missionRunning)
  }, [missionRunning])

  // Heading derived from real drone position deltas between mission ticks.
  useEffect(() => {
    const p = mission?.position
    if (!p) return
    const prev = prevPosRef.current
    if (prev) {
      const dx = p.x - prev.x
      const dz = p.z - prev.z
      if (dx * dx + dz * dz > 1e-8) {
        setHeading((Math.atan2(dx, dz) * 180 / Math.PI + 360) % 360)
      }
    }
    prevPosRef.current = { x: p.x, z: p.z }
  }, [mission])

  // HUD-only mission sampling at 4 Hz, never a scene rebuild. ALT renders to
  // one decimal place, so a tick that would not change that text (paused, or a
  // sub-0.05 m change) returns the previous state and React skips the render.
  const lastCoverageRef = useRef(-1)
  useEffect(() => {
    const id = setInterval(() => {
      const controller = controllerRef.current
      if (!controller) return
      const next = controller.getMissionState()
      // Share real surveyed coverage with Mission Control (throttled to actual
      // changes so the dashboard does not re-render on every tick).
      if (next.coverage !== lastCoverageRef.current) {
        lastCoverageRef.current = next.coverage
        window.dispatchEvent(new CustomEvent('agriscan:mission-update', { detail: { coverage: next.coverage } }))
      }
      setMission(prev => (
        prev
        && prev.scanning === next.scanning
        && Math.abs(prev.altitude - next.altitude) < 0.05
          ? prev
          : next
      ))
    }, 250)
    return () => clearInterval(id)
  }, [])

  // Detections → 3D markers. The controller disposes and rebuilds its marker
  // group; an empty list clears AI markers so the demo zones stay visible.
  useEffect(() => {
    if (controllerRef.current) {
      // Projected through the drone's nadir camera; aiMarkers falls back to
      // the survey grid without a position.
      const pos = controllerRef.current.getDroneLivePosition()
      controllerRef.current.setAiMarkers(detections || [], pos)
      setSelectedMeta(null)
    }
  }, [detections])

  if (webglError) {
    return (
      <div className="relative w-full h-full flex items-center justify-center">
        <div className="agri-card p-8 text-center max-w-sm" role="alert">
          <div className="field-label" style={{ color: 'var(--warning)', marginBottom: 8 }}>
            WebGL unavailable
          </div>
          <div style={{ color: 'var(--foreground)', fontSize: '14px', marginBottom: 6 }}>
            The 3D farm view could not start on this device.
          </div>
          <div style={{ color: 'var(--muted-foreground)', fontSize: '12px' }}>
            Please try a recent desktop browser with hardware acceleration enabled. Upload, history and analytics still work.
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" />

      {/* Soft edge vignette keeps HUD text readable without a scanline overlay. */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(16, 43, 32, 0.2) 0%, transparent 22%, transparent 76%, rgba(16, 43, 32, 0.26) 100%)',
        }}
      />

      {/* Top Status Bar: Responsive Flex. Max width keeps it clear of the side HUD cards. */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 w-max max-w-[calc(100%-8.75rem)] sm:max-w-[calc(100%-10rem)] md:max-w-[calc(100%-21rem)] flex items-center gap-1.5 md:gap-3 flex-wrap justify-center pointer-events-none z-10">
        <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 flex items-center gap-2 pointer-events-auto">
          <span className="w-2 h-2 rounded-full animate-blink shrink-0" style={{ background: scanning ? 'var(--primary)' : 'var(--muted-foreground)' }} />
          <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--primary)', letterSpacing: '0.08em' }}>
            {scanning ? 'SCANNING ACTIVE' : 'PAUSED'}
          </span>
        </div>
        <div className="glass-panel px-2 py-1 pointer-events-auto" title="All drone telemetry on this HUD is simulated">
          <span style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--muted-foreground)', letterSpacing: '0.08em' }}>
            SIMULATED
          </span>
        </div>
        <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 pointer-events-auto">
          <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
            ALT: <span style={{ color: 'var(--foreground)' }}>{mission ? `${mission.altitude.toFixed(1)}m` : '10.2m'}</span>
          </span>
        </div>
        <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden sm:block pointer-events-auto">
          <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
            HDG: <span style={{ color: 'var(--foreground)' }}>{heading.toFixed(0).padStart(3, '0')}°</span>
          </span>
        </div>
        <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden sm:block pointer-events-auto">
          <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
            SPD: <span style={{ color: 'var(--foreground)' }}>{(droneSpeed * 1000).toFixed(1)} m/s</span>
          </span>
        </div>
        {mission && (
          <>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                BAT: <span style={{ color: mission.battery > 30 ? 'var(--foreground)' : 'var(--warning)' }}>{mission.battery.toFixed(0)}%</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                T: <span style={{ color: 'var(--foreground)' }}>{Math.floor(mission.elapsed / 60)}:{String(Math.floor(mission.elapsed % 60)).padStart(2, '0')}</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                CAPT: <span style={{ color: 'var(--foreground)' }}>{mission.captures}</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                COV: <span style={{ color: 'var(--primary)' }}>{((mission.coverage || 0) * 100).toFixed(0)}%</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto" title="Simulated wind strength">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                WND: <span style={{ color: 'var(--foreground)' }}>{(mission.wind ?? 0).toFixed(1)}</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
                LAP: <span style={{ color: 'var(--foreground)' }}>{(mission.loopProgress * 100).toFixed(0)}%</span>
              </span>
            </div>
            <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden lg:block pointer-events-auto">
              <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--primary)', letterSpacing: '0.06em' }}>
                {String(mission.pattern || 'lissajous').toUpperCase()}
              </span>
            </div>
            {mission.rtk && (
              <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 pointer-events-auto" style={{ borderColor: 'var(--warning-line)' }}>
                <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--warning)', letterSpacing: '0.06em' }}>
                  ⏏ RTK
                </span>
              </div>
            )}
          </>
        )}
        {diseaseCount > 0 && (
          <div className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 hidden sm:flex items-center pointer-events-auto">
            <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--primary)', letterSpacing: '0.06em' }}>
              {diseaseCount} DISEASE MAPPED
            </span>
          </div>
        )}
      </div>

      {/* Top Right: renderer badge (WebGL) */}
      <div className="absolute top-3 right-2 md:right-4 z-10">
        <div className="glass-panel px-2 py-1 md:px-2.5 flex items-center gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--primary)' }} />
          <span style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--primary)', letterSpacing: '0.06em' }}>
            WEBGL
          </span>
        </div>
      </div>

      {/* 3D Camera & View Controls: Responsive Glass Toolbar */}
      <div className="absolute top-[6.5rem] right-2 sm:top-28 sm:right-4 flex items-center gap-1.5 z-10">
        <div className="glass-panel p-1 flex items-center gap-1 md:gap-1.5 shadow-lg">
          <button
            onClick={() => {
              const modes = ['overview', 'drone', 'fpv', 'topdown']
              const labels = { overview: 'FIELD VIEW', drone: 'CHASE', fpv: 'DRONE CAM', topdown: 'TOP-DOWN' }
              const icons = { overview: '🌐', drone: '🎯', fpv: '📷', topdown: '⬇' }
              const next = modes[(modes.indexOf(cameraMode) + 1) % modes.length]
              setCameraMode(next)
              controllerRef.current?.setCameraMode(next)
              setCameraModeLabel(labels[next])
              setCameraModeIcon(icons[next])
            }}
            className="px-2 py-1 md:px-2.5 text-xs font-mono rounded transition-colors flex items-center gap-1"
            style={{
              background: cameraMode !== 'overview' ? 'var(--brand-soft)' : 'transparent',
              color: cameraMode !== 'overview' ? 'var(--primary)' : 'var(--muted-foreground)',
              border: `1px solid ${cameraMode !== 'overview' ? 'var(--primary)' : 'transparent'}`,
            }}
            title="Cycle camera: field orbit → chase drone → drone camera → top-down map"
            aria-label={`Camera view: ${cameraModeLabel}. Click to cycle view.`}
          >
            <span className="hidden sm:inline">{cameraModeIcon} {cameraModeLabel}</span>
            <span className="sm:hidden">{cameraModeIcon}</span>
          </button>
          <button
            onClick={() => {
              controllerRef.current?.resetCamera()
              setCameraMode('overview')
              setCameraModeLabel('FIELD VIEW')
              setCameraModeIcon('🌐')
            }}
            className="px-1.5 py-1 md:px-2 text-xs font-mono rounded border border-transparent hover:border-green-500/30 transition-colors"
            style={{ color: 'var(--muted-foreground)', minWidth: 32, minHeight: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
            title="Reset camera angle to default overview"
            aria-label="Reset camera to default overview"
          >
            <span className="hidden sm:inline">↺ RESET</span>
            <span className="sm:hidden">↺</span>
          </button>
          <button
            onClick={() => {
              const active = controllerRef.current?.toggleAutoRotate()
              setAutoRotate(!!active)
            }}
            className="px-1.5 py-1 md:px-2 text-xs font-mono rounded transition-colors"
            style={{
              color: autoRotate ? 'var(--primary)' : 'var(--muted-foreground)',
              border: `1px solid ${autoRotate ? 'var(--primary)' : 'transparent'}`,
              minWidth: 32, minHeight: 32, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            }}
            title="Toggle subtle cinematic auto-rotation"
            aria-label="Toggle auto rotation"
            aria-pressed={autoRotate}
          >
            <span className="hidden sm:inline">↻ AUTO</span>
            <span className="sm:hidden">↻</span>
          </button>
        </div>
      </div>

      {/* OrbitControls Hint: Hidden on mobile touchscreens */}
      <div className="hidden sm:block absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none opacity-60 z-10">
        <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)', letterSpacing: '0.06em' }}>
          🖱️ Rotate: Drag · Zoom: Scroll · Pan: Right-Click
        </span>
      </div>

      {/* Capture log: last simulated captures with virtual position/altitude. Kept on the right side under the camera bar so it never covers the hero buttons. */}
      {mission && mission.captureLog && mission.captureLog.length > 0 && (
        <div className="absolute top-44 right-2 md:right-4 glass-panel px-2.5 py-2 z-10 hidden md:block pointer-events-none select-none" style={{ width: '190px', overflow: 'hidden' }}>
          <div style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--muted-foreground)', letterSpacing: '0.1em', marginBottom: 4, whiteSpace: 'nowrap' }}>
            CAPTURE LOG · SIM
          </div>
          {mission.captureLog.slice(-3).reverse().map((c, i) => (
            <div key={i} style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--foreground)', lineHeight: 1.6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              <span style={{ color: 'var(--primary)' }}>#{String(mission.captureLog.length - i).padStart(2, '0')}</span>
              {' '}t+{c.t}s · alt {c.alt}m
            </div>
          ))}
        </div>
      )}

      {/* Bottom Left Legend: Compact on mobile, inside a glass chip for contrast */}
      <div className="absolute bottom-3 left-2 md:bottom-4 md:left-4 glass-panel px-2 py-1.5 md:px-2.5 flex flex-col gap-1 z-10">
        {[{ color: 'var(--danger)', label: 'High Severity' }, { color: 'var(--warning)', label: 'Medium' }, { color: 'var(--gold-light)', label: 'Low Severity' }].map(item => (
          <div key={item.label} className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ background: item.color }} />
            <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '10px', fontWeight: 600, color: 'var(--foreground)', letterSpacing: '0.02em' }}>{item.label}</span>
          </div>
        ))}
      </div>

      {/* Bottom Right: mission minimap (above speed controls) */}
      <div className="absolute bottom-16 right-2 md:bottom-20 md:right-4 z-10 hidden sm:block">
        <Minimap getPosition={getDronePosition} />
      </div>

      {/* Bottom Right Controls: Speed Slider & Pause */}
      <div className="absolute bottom-3 right-2 md:bottom-4 md:right-4 flex items-center gap-2 z-10">
        <button
          type="button"
          onClick={() => {
            const next = !scanning
            setScanning(next)
            onMissionRunningChange?.(next)
          }}
          aria-label={scanning ? 'Pause simulated drone mission' : 'Resume simulated drone mission'}
          className="glass-panel px-2.5 py-1 md:px-3 md:py-1.5 text-xs font-semibold transition-all duration-200"
          style={{ fontFamily: 'sans-serif', letterSpacing: '0.06em', color: scanning ? 'var(--primary)' : 'var(--muted-foreground)' }}
        >
          {scanning ? '⏸ PAUSE' : '▶ RESUME'}
        </button>
        <div className="glass-panel px-2 py-1 md:px-2.5 md:py-1.5 flex items-center gap-1.5">
          <span style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--muted-foreground)' }}>SPD</span>
          <input
            type="range"
            min={0.001}
            max={0.012}
            step={0.001}
            value={droneSpeed}
            onChange={e => setDroneSpeed(Number(e.target.value))}
            aria-label="Drone speed"
            className="w-14 md:w-20 accent-green-400"
            style={{ accentColor: 'var(--primary)' }}
          />
        </div>
      </div>

      {selectedMeta && (
        <div className="absolute top-[12rem] left-2 sm:top-[12.5rem] md:top-28 md:left-4 glass-panel p-2.5 md:p-3 max-w-48 md:max-w-56 z-10" style={{ borderColor: 'var(--danger-line)' }}>
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-2 h-2 rounded-full animate-blink shrink-0" style={{ background: 'var(--neon-red)' }} />
            <span style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--neon-red)', letterSpacing: '0.08em' }}>
              DISEASE DETECTED
            </span>
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--foreground)', marginBottom: 2 }}>
            {String(selectedMeta.label || 'Unknown').replace(/_/g, ' ')}
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)' }}>
            CONF: <span style={{ color: 'var(--primary)' }}>{((selectedMeta.confidence || 0) * 100).toFixed(1)}%</span>
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)' }}>
            POS: <span style={{ color: 'var(--foreground)' }}>{selectedMeta.position ? formatPosition(selectedMeta.position) : '—'}</span>
          </div>
          {selectedMeta.severity && (
            <div style={{ fontFamily: 'monospace', fontSize: '10px', color: 'var(--muted-foreground)' }}>
              TIER: <span style={{ color: selectedMeta.severity === 'high' ? 'var(--neon-red)' : selectedMeta.severity === 'medium' ? 'var(--neon-orange)' : 'var(--primary)' }}>{String(selectedMeta.severity).toUpperCase()}</span>
            </div>
          )}
          <div style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--muted-foreground)', marginTop: 4, opacity: 0.8 }}>
            virtual camera projection · not GPS · decision support only
          </div>
        </div>
      )}

      {/* Top Left Disease Zones Indicator */}
      <div className="absolute top-[7.5rem] left-2 sm:top-20 md:top-4 md:left-4 glass-panel p-2 md:p-2.5 max-w-36 md:max-w-44 z-10">
        <div className="flex items-center gap-1.5 mb-1">
          <div className="w-1.5 h-1.5 rounded-full animate-blink shrink-0" style={{ background: 'var(--neon-red)' }} />
          <span style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--neon-red)', letterSpacing: '0.06em' }}>{zoneCount} ZONES DETECTED</span>
        </div>
        {DISEASE_ZONES.slice(0, 2).map(z => (
          <div key={z.label} className="flex items-center justify-between gap-2 mt-0.5">
            <span className="truncate" style={{ fontFamily: 'monospace', fontSize: '9px', color: 'var(--muted-foreground)' }}>{z.label}</span>
            <span className="shrink-0" style={{ fontFamily: 'monospace', fontSize: '9px', color: z.severity === 'high' ? 'var(--neon-red)' : 'var(--neon-orange)', letterSpacing: '0.04em' }}>{z.severity.toUpperCase()}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
