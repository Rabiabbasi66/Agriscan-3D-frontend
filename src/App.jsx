import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react'
import Navbar from './components/Navbar'
import FarmViewer3D from './components/FarmViewer3D'
import StatsCards from './components/StatsCards'
import ScanDashboard from './components/ScanDashboard'
import ImageScanner from './components/ImageScanner'
import PredictionHistory from './components/PredictionHistory'
import ChatAdvisor from './components/ChatAdvisor'
import FieldHealthMap from './components/FieldHealthMap'
const TeamSection = lazy(() => import('./components/TeamSection'))

// The team chunk (~150KB incl. framer-motion) is only fetched once the
// section scrolls near the viewport, keeping initial load fast.
function TeamSectionLazy() {
  const ref = useRef(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || near) return undefined
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setNear(true); io.disconnect() } },
      { rootMargin: '600px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  return (
    <div ref={ref} style={near ? undefined : { minHeight: '70vh' }}>
      {near && (
        <Suspense fallback={<div className="agri-card p-8 text-center meta-text">Loading team…</div>}>
          <TeamSection />
        </Suspense>
      )}
    </div>
  )
}
import ErrorBoundary from './components/ErrorBoundary'
import FieldAnalytics from './components/FieldAnalytics'
import LoadingScreen from './components/LoadingScreen'
import SupportedCrops from './components/SupportedCrops'
import { AuthProvider } from './context/AuthContext'
import { normalizePrediction } from './services/api'
import { preloadModels } from './three/modelLoader'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

// Start the GLB downloads during module init so they overlap React's first
// render; modelLoader de-duplicates in-flight requests, so the scene reuses
// these downloads instead of fetching the same models again. A failed download
// falls back to procedural meshes, so the loading screen still completes.
const requiredModelsPromise = Promise.resolve()
  .then(() => preloadModels(['drone', 'corn', 'leaf']))
  .catch(() => null)

function HeroSection({ detections = null, selectedDetectionId = null, onDetectionSelect = null, scrollProgressRef = null, sceneControllerRef = null, flightPattern = 'lissajous', missionSpeed = null, missionRunning = null, missionAltitude = null, missionCaptureInterval = null, onSceneReady = null, onMissionRunningChange = null }) {
  return (
    <section className="hero-x" id="overview" aria-labelledby="hero-title">
      <div className="container-center hero-x-inner">
        <div className="hero-copy hero-enter hero-enter-1">
          <div className="hero-kicker">
            <i className="animate-blink" />
            AI-powered crop monitoring
          </div>

          <h1 className="hero-title" id="hero-title">
            AGRI<span>SCAN</span> 3D
          </h1>

          <p className="hero-lead hero-enter hero-enter-2">
            Virtual drone flyover with YOLOv8 AI disease detection. Pinpoint crop pathologies mapped directly to 3D field coordinates.
          </p>

          <div className="hero-actions hero-enter hero-enter-3">
            <button
              className="hero-cta"
              onClick={() => document.getElementById('image-scanner')?.scrollIntoView({ behavior: 'smooth' })}
            >
              START AI SCAN
            </button>
            <a href="#analytics" className="hero-cta-secondary">
              VIEW ANALYTICS
            </a>
          </div>

          <ul className="hero-facts hero-enter hero-enter-4">
            <li>
              <strong>YOLOv8</strong>
              <span>Disease detection</span>
            </li>
            <li>
              <strong>Three.js</strong>
              <span>Live 3D field</span>
            </li>
            <li>
              <strong>38 classes</strong>
              <span>PlantVillage crops</span>
            </li>
          </ul>
        </div>

        <div className="hero-visual hero-enter hero-enter-2">
          <div className="hero-stage">
            <ErrorBoundary title="3D view could not load" fallbackMessage="Your browser may not support WebGL, or the graphics driver failed. The rest of the app still works." minHeight="320px">
              <FarmViewer3D
                detections={detections}
                selectedDetectionId={selectedDetectionId}
                onSelectionChange={onDetectionSelect}
                scrollProgressRef={scrollProgressRef}
                sceneControllerRef={sceneControllerRef}
                flightPattern={flightPattern}
                missionSpeed={missionSpeed}
                missionRunning={missionRunning}
                missionAltitude={missionAltitude}
                missionCaptureInterval={missionCaptureInterval}
                onSceneReady={onSceneReady}
                onMissionRunningChange={onMissionRunningChange}
              />
            </ErrorBoundary>
          </div>
          <p className="hero-stage-caption">
            <span className="hero-stage-caption-desktop">Drag to rotate the 3D field · Scroll or pinch to zoom</span>
            <span className="hero-stage-caption-touch">Swipe sideways to rotate · Swipe up or down to scroll the page · Pinch to zoom</span>
          </p>
        </div>
      </div>
    </section>
  )
}

function TechBanner() {
  const items = [
    { label: 'AI Engine', value: 'YOLOv8' },
    { label: '3D Renderer', value: 'Three.js r160' },
    { label: 'WebGL', value: 'Active' },
    { label: 'Backend API', value: 'FastAPI' },
    { label: 'Frontend', value: 'React 18' },
    { label: 'Model Input', value: '224 px · YOLOv8n-cls' },
    { label: 'Field Accuracy', value: 'Not measured' },
    { label: 'Telemetry', value: 'Nadir Pinhole' },
  ]

  // Two identical halves; each half repeats the items enough times to be
  // wider than any viewport, so the -50% loop never shows a gap.
  const half = [...items, ...items, ...items, ...items]
  const renderHalf = (key) => (
    <div key={key} className="tech-half" aria-hidden={key === 1}>
      {half.map((item, i) => (
        <div key={i} className="tech-item flex items-center gap-4 md:gap-6 shrink-0" style={{ animationDelay: `${(i % items.length) * 0.7}s` }}>
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '10.5px', fontWeight: 600, color: 'var(--muted-foreground)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {item.label}
          </span>
          <span style={{ fontFamily: "'DM Sans', sans-serif", fontSize: '13px', color: 'var(--foreground)', fontWeight: 650, letterSpacing: '0.01em' }}>
            {item.value}
          </span>
          <span style={{ color: 'var(--border)' }}>·</span>
        </div>
      ))}
    </div>
  )

  return (
    <div className="tech-strip w-full overflow-hidden py-3" aria-hidden="true">
      <div className="tech-track">
        {renderHalf(0)}
        {renderHalf(1)}
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container-center flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="site-footer-brand">
            AGRI<span>SCAN</span> 3D
          </div>
          <p className="max-w-md">
            Final Year Project · AgriScan 3D: WebGL-Based Virtual Drone Crop Mapping with AI-Powered Disease Detection
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-4 gap-y-2 md:gap-6">
          {[
            ['Overview', '#overview'],
            ['Scanner', '#image-scanner'],
            ['Advisor', '#disease-advisor'],
            ['History', '#prediction-history'],
            ['Analytics', '#analytics'],
            ['Crops', '#supported-crops'],
            ['Team', '#team'],
          ].map(([l, href]) => (
            <a key={l} href={href}>{l}</a>
          ))}
        </nav>
        <div className="footer-meta">
          Three.js · WebGL · YOLOv8 · FastAPI
        </div>
      </div>
    </footer>
  )
}

export default function App() {
  const [loading, setLoading] = useState(true)
  const [loadProgress, setLoadProgress] = useState(15)
  const [modelsReady, setModelsReady] = useState(false)
  const [sceneReady, setSceneReady] = useState(false)
  const [aiDetections, setAiDetections] = useState(null)
  const [selectedDetectionId, setSelectedDetectionId] = useState(null)
  // Scroll progress is pushed straight to the DOM/CSS var and the 3D
  // controller via refs — setState here would re-render the whole tree on
  // every scroll event.
  const scrollProgressRef = useRef(0)
  const sceneControllerRef = useRef(null)
  const [missionConfig, setMissionConfig] = useState({ speed: 4, pattern: 'lissajous', running: true, altitude: 10, captureInterval: 5 })
  const handleMissionConfigChange = useCallback(
    (c) => setMissionConfig(prev => ({ ...prev, ...c })),
    []
  )
  const handleMissionRunningChange = useCallback(
    (r) => setMissionConfig(prev => ({ ...prev, running: r })),
    []
  )
  // Called by FarmViewer3D once the WebGL scene has initialised (ok) or failed
  // to start (error). Either way the loading screen can finish.
  const handleSceneReady = useCallback(() => {
    setSceneReady(true)
    setLoadProgress(p => Math.max(p, 85))
  }, [])
  const sectionsRef = React.useRef(null)

  // Initialize GSAP ScrollTrigger
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger)
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    // Reduced motion: keep every section visible without scroll animation.
    if (reduceMotion) {
      return () => {
        ScrollTrigger.getAll().forEach(trigger => trigger.kill())
      }
    }

    // Scroll-reveal animations for all sections
    if (sectionsRef.current) {
      const sections = sectionsRef.current.querySelectorAll('.page-section')
      sections.forEach((section, index) => {
        gsap.fromTo(
          section,
          { opacity: 0, y: 60 },
          {
            opacity: 1,
            y: 0,
            duration: 0.8,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: section,
              start: 'top 85%',
              toggleActions: 'play none none reverse',
            },
            delay: index * 0.05,
          }
        )
      })
    }

    // Recalculate trigger positions once webfonts and images settle —
    // late layout shifts otherwise leave sections stuck at opacity 0.
    const refresh = () => ScrollTrigger.refresh()
    document.fonts?.ready.then(refresh).catch(() => {})
    window.addEventListener('load', refresh, { once: true })

    return () => {
      window.removeEventListener('load', refresh)
      ScrollTrigger.getAll().forEach(trigger => trigger.kill())
    }
  }, [])

  // Track scroll progress for hero section
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY
      const docHeight = document.documentElement.scrollHeight - window.innerHeight
      const progress = docHeight > 0 ? scrollTop / docHeight : 0
      scrollProgressRef.current = progress
      document.documentElement.style.setProperty('--scroll-p', String(progress))
      sceneControllerRef.current?.setScrollProgress(progress)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Loading milestones come from real work: GLB downloads, then WebGL scene
  // init. The loader never reaches 100% before both are settled.
  useEffect(() => {
    let cancelled = false
    requiredModelsPromise.then(() => {
      if (cancelled) return
      setModelsReady(true)
      setLoadProgress(p => Math.max(p, 60))
    })
    return () => { cancelled = true }
  }, [])

  // Safety fallback so a scene that cannot start never leaves the loader up.
  useEffect(() => {
    const id = setTimeout(() => setSceneReady(true), 8000)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!modelsReady || !sceneReady) return undefined
    setLoadProgress(100)
    const id = setTimeout(() => setLoading(false), 350)
    return () => clearTimeout(id)
  }, [modelsReady, sceneReady])

  const handleScanComplete = (rawResult) => {
    setAiDetections(rawResult ? normalizePrediction(rawResult) : null)
    setSelectedDetectionId(null)
    if (rawResult) {
      window.dispatchEvent(new CustomEvent('agriscan:scan-complete', { detail: rawResult }))
    }
  }

  return (
    <AuthProvider>
      <div style={{ background: 'var(--background)', minHeight: '100vh', transition: 'background-color 0.3s ease' }}>
        <LoadingScreen visible={loading} progress={loadProgress} />
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <Navbar />

        <main id="main-content" tabIndex={-1} style={{ outline: 'none' }}>
        <HeroSection
          detections={aiDetections}
          selectedDetectionId={selectedDetectionId}
          onDetectionSelect={setSelectedDetectionId}
          scrollProgressRef={scrollProgressRef}
          sceneControllerRef={sceneControllerRef}
          flightPattern={missionConfig.pattern}
          missionSpeed={missionConfig.speed}
          missionRunning={missionConfig.running}
          missionAltitude={missionConfig.altitude}
          missionCaptureInterval={missionConfig.captureInterval}
          onSceneReady={handleSceneReady}
          onMissionRunningChange={handleMissionRunningChange}
        />

        {/* Scroll-reveal sections */}
        <div ref={sectionsRef}>
          <section className="page-section">
            <div className="container-center">
              <ErrorBoundary><TechBanner /></ErrorBoundary>
            </div>
          </section>

          <section className="page-section">
            <div className="container-center">
              <ErrorBoundary><StatsCards /></ErrorBoundary>
            </div>
          </section>

          <section className="page-section">
            <div className="container-center">
              <ErrorBoundary>
                <ScanDashboard
                  onConfigChange={handleMissionConfigChange}
                  onRunningChange={handleMissionRunningChange}
                  running={missionConfig.running}
                />
              </ErrorBoundary>
            </div>
          </section>

          <section id="image-scanner" className="page-section">
            <div className="container-center">
              <ErrorBoundary>
                <ImageScanner
                  onScanComplete={handleScanComplete}
                  onDetectionSelect={setSelectedDetectionId}
                  selectedDetectionId={selectedDetectionId}
                />
              </ErrorBoundary>
            </div>
          </section>

          <section id="prediction-history" className="page-section">
            <div className="container-center">
              <ErrorBoundary><PredictionHistory /></ErrorBoundary>
            </div>
          </section>

          <section id="disease-advisor" className="page-section">
            <div className="container-center">
              <ErrorBoundary><ChatAdvisor /></ErrorBoundary>
            </div>
          </section>

          <section id="analytics" className="page-section">
            <div className="container-center">
              <ErrorBoundary><FieldAnalytics onDetectionSelect={setSelectedDetectionId} /></ErrorBoundary>
            </div>
          </section>

          <section className="page-section">
            <div className="container-center">
              <ErrorBoundary><FieldHealthMap /></ErrorBoundary>
            </div>
          </section>

          <section className="page-section">
            <div className="container-center">
              <ErrorBoundary><SupportedCrops /></ErrorBoundary>
            </div>
          </section>

          <section id="team" className="page-section">
            <div className="container-center">
              <ErrorBoundary>
                <TeamSectionLazy />
              </ErrorBoundary>
            </div>
          </section>
        </div>
        </main>

        <Footer />
      </div>
    </AuthProvider>
  )
}
