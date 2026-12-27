/**
 * Owns the renderer, camera, scene graph and animation loop for the farm
 * viewer. The React component only creates/disposes the controller and mirrors
 * UI state into `setScanning()` / `setDroneSpeed()`; all Three.js details stay
 * in this module.
 *
 * `_updateDrone()` handles realistic flight kinematics (pitch, roll, banking),
 * OrbitControls delivers smooth interactive rotation/zoom, and
 * `onBeforeRender` is the hook for per-frame overlays.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createScene, createGround, createCrops, createDiseaseZones, createEnvironment } from './scene'
import { createDrone } from './drone'
import { getDronePositionInto, getDronePositionForPattern } from './dronePath'
import {
  DRONE,
  WEAK_GPU_PIXEL_BUDGET,
  computePixelRatio,
  estimateRenderPixels,
  isWeakGpuRenderer,
} from './config'
import { createAiMarkerGroup, rebuildAiMarkers, updateAppearAnimations, setHighlightedMarker } from './aiMarkers'

/** Default orbit target and camera offset for the field overview. */
const HOME_TARGET = new THREE.Vector3(0, 4, 0)
const HOME_OFFSET = new THREE.Vector3(45, 34, 55)

/** True on touch-first devices or narrow viewports (never based on canvas width). */
function isMobileDevice() {
  if (typeof window === 'undefined') return false
  const coarse = window.matchMedia?.('(pointer: coarse)').matches
  return Boolean(coarse) || window.innerWidth < 768
}

/** Short-lived probe context to read the GPU name before creating the renderer. */
function detectGpuRendererName() {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return ''
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const name = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '')
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
    return name
  } catch {
    return ''
  }
}

export default class FarmSceneController {
  /**
   * @param {HTMLElement} container element the canvas is appended to
   */
  constructor(container) {
    this.container = container
    this._rafId = null
    this._resizeObserver = null
    this._disposed = false

    const W = container.clientWidth || 800
    const H = container.clientHeight || 600
    const isMobile = isMobileDevice()
    this._isMobile = isMobile

    // Low-power mode: weak GPUs / small devices get pixelRatio 1, no MSAA
    // and no shadow map — the scene stays smooth instead of thrashing.
    // Auto-detected from cores/RAM, mobile width and the GPU name (a weak
    // integrated GPU only drops to low power when its canvas is large);
    // setQuality() can override.
    this._weakGpu = isWeakGpuRenderer(detectGpuRendererName())
    this.lowQuality = this._detectLowPower()

    this.renderer = new THREE.WebGLRenderer({ antialias: !this.lowQuality, alpha: false, powerPreference: this.lowQuality ? 'default' : 'high-performance' })
    // MSAA is fixed when the context is created; remember whether it is active
    // so later quality changes keep weak GPUs inside the measured pixel budget.
    this._msaaActive = Boolean(this.renderer.getContext().getContextAttributes()?.antialias)
    this.renderer.setSize(W, H)
    // Pixel-ratio clamp: 1 on low-power, 1.5 mobile, 2 desktop. Weak GPUs keep
    // large canvases near a measured render-pixel budget.
    this.renderer.setPixelRatio(this._computePixelRatio())
    // Soft PCF shadows + filmic tone mapping so metallic & composite drone materials
    // retain dynamic range and specular highlights without clipping.
    this.renderer.shadowMap.enabled = !this.lowQuality
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    // Shadows move slowly at most (15 Hz lighting tick below); don't re-render
    // the shadow map on every animation frame.
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.shadowMap.needsUpdate = true
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.2
    container.appendChild(this.renderer.domElement)

    const { scene, droneLight, droneFillLight, droneSpotLight, sun, rimLight, hemiLight, ambientLight } = createScene()
    this.scene = scene
    this.droneLight = droneLight
    this.droneFillLight = droneFillLight
    this.droneSpotLight = droneSpotLight
    this.sun = sun
    this.rimLight = rimLight
    this.hemiLight = hemiLight
    this.ambientLight = ambientLight

    // Smaller shadow map on phones; low-power mode disables shadows entirely.
    const shadowSize = isMobile ? 1024 : 2048
    this.sun.shadow.mapSize.set(shadowSize, shadowSize)

    // High-fidelity procedural reflection environment for realistic PBR response
    this.envMap = createEnvironment(this.renderer)
    this.scene.environment = this.envMap

    const { ground, grid } = createGround()
    this.groundMesh = ground // kept for marker picking
    this.scene.add(ground, grid)

    this.cropGroup = createCrops()
    this.scene.add(this.cropGroup)

    this.diseaseGroup = createDiseaseZones()
    this.scene.add(this.diseaseGroup)

    // Persistent group, rebuilt per scan by setAiMarkers()
    this.aiMarkerGroup = createAiMarkerGroup()
    this.scene.add(this.aiMarkerGroup)

    // Planned survey path: thin line showing the route before take-off.
    this._plannedPath = this._buildPlannedPath()
    this.scene.add(this._plannedPath)

    // Flown-path trail: fixed-size ring written in place each frame.
    const TRAIL_MAX = 300
    this._trailMax = TRAIL_MAX
    this._trailPositions = new Float32Array(TRAIL_MAX * 3)
    this._trailCount = 0
    this._trailGeometry = new THREE.BufferGeometry()
    this._trailGeometry.setAttribute('position', new THREE.BufferAttribute(this._trailPositions, 3))
    this._trailLine = new THREE.Line(
      this._trailGeometry,
      new THREE.LineBasicMaterial({ color: 0x00b4d8, transparent: true, opacity: 0.55 })
    )
    this._trailLine.frustumCulled = false
    this.scene.add(this._trailLine)

    // Camera footprint on the ground under the drone (nadir FOV proxy).
    this._footprint = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: 0x00b4d8, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })
    )
    this._footprint.rotation.x = -Math.PI / 2
    this._footprint.position.y = 0.06
    this.scene.add(this._footprint)

    // Shutter flash light fired on each simulated capture.
    this._captureFlash = 0
    this._captureLight = new THREE.PointLight(0xcfe8ff, 0, 22, 1.5)
    this.scene.add(this._captureLight)

    // Coverage grid: plots are "scanned" when the drone footprint passes over.
    this._coverage = { cols: 10, rows: 10, half: 24, cells: new Set() }
    this._coverageTimer = 0

    // Geofence boundary around the survey area (simulated keep-out zone).
    this._geofence = this._buildGeofence()
    this.scene.add(this._geofence)

    // Capture log: last simulated captures with position/altitude.
    this._captureLog = []

    // Simulated wind phase + time-of-day cycle + motion preference.
    this._windPhase = Math.random() * Math.PI * 2
    this._dayT = 0.3 // start mid-morning
    this._reducedMotion = false

    const { droneGroup, rotors } = createDrone(this.droneLight)
    this.droneGroup = droneGroup
    this.rotors = rotors
    this.scene.add(this.droneGroup)

    // Camera gets a neutral starting FOV here; _applyResponsive() sets the real
    // aspect, FOV and framing for the container shape (desktop / tablet / phone).
    this.camera = new THREE.PerspectiveCamera(55, W / H, 0.1, 500)
    this.camera.position.copy(HOME_TARGET).add(HOME_OFFSET)
    this._framing = null

    // Smooth OrbitControls setup
    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.05
    this.controls.screenSpacePanning = true
    this.controls.minDistance = 6
    this.controls.maxDistance = 150
    this.controls.maxPolarAngle = Math.PI / 2 - 0.04 // prevent camera flipping underground
    this.controls.minPolarAngle = 0.05
    this.controls.target.copy(HOME_TARGET)
    this.controls.autoRotate = false
    this.controls.autoRotateSpeed = 0.4

    /** Camera mode: 'overview' (orbits field) or 'drone' (tracks drone) */
    this.cameraMode = 'overview'
    // Responsive framing, touch rules and drone scale for the current container.
    this._applyResponsive({ force: true })

    this.tDrone = 0
    this.pulseT = 0
    this.scanning = true
    this.droneSpeed = 0.004
    this.flightPattern = 'lissajous'
    this.altitude = 10
    this.captureInterval = 5
    this.missionTime = 0
    this.captures = 0
    this._captureTimer = 0
    this._rtkActive = false
    this._rtkLanded = false
    this.scrollProgress = 0
    this._smoothScrollProgress = 0

    /** detectionId of the currently highlighted AI marker (or null). */
    this.selectedDetectionId = null

    /** Optional per-frame callback: (controller) => void, runs before render. */
    this.onBeforeRender = null

    // Drone position when the last scan was captured
    this.lastCapturePosition = null
    this._appearClock = 0
    this._lastFrameTime = null

    /** Raycaster reused for marker picking (no per-click allocation). */
    this._raycaster = new THREE.Raycaster()

    /** Scratch vectors for the per-frame drone path target (no frame allocations). */
    this._droneTarget = new THREE.Vector3()
    this._lookAheadTarget = new THREE.Vector3()
    this._flightDir = new THREE.Vector3()
    this._fpvDir = new THREE.Vector3()
    this._toHome = new THREE.Vector3()
    this._frameIndex = 0

    // Drag detection so orbit/zoom interactions do not trigger marker click events
    this._isDragging = false
    this._pointerDownPos = { x: 0, y: 0 }

    this._onPointerDown = (e) => {
      this._pointerDownPos = { x: e.clientX, y: e.clientY }
      this._isDragging = false
    }

    this._onPointerMove = (e) => {
      if (Math.hypot(e.clientX - this._pointerDownPos.x, e.clientY - this._pointerDownPos.y) > 5) {
        this._isDragging = true
      }
    }

    this.renderer.domElement.addEventListener('pointerdown', this._onPointerDown)
    this.renderer.domElement.addEventListener('pointermove', this._onPointerMove)

    // WebGL context loss: stop the loop cleanly, then resume when the browser
    // restores the context (common after GPU reset or tab sleep).
    this._contextLost = false
    this._onContextLost = (event) => {
      event.preventDefault()
      this._contextLost = true
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId)
        this._rafId = null
      }
    }
    this._onContextRestored = () => {
      this._contextLost = false
      this._lastFrameTime = null
      this.renderer.shadowMap.needsUpdate = true
      this._startLoop()
    }
    this.renderer.domElement.addEventListener('webglcontextlost', this._onContextLost, false)
    this.renderer.domElement.addEventListener('webglcontextrestored', this._onContextRestored, false)

    this._animate = this._animate.bind(this)
    this._onResize = this._onResize.bind(this)

    this._resizeObserver = new ResizeObserver(this._onResize)
    this._resizeObserver.observe(container)

    // Visibility-aware render loop: saves CPU/GPU when scrolled out of view
    this._visible = true
    this._intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (entry) {
          const wasVisible = this._visible
          this._visible = entry.isIntersecting
          if (!wasVisible && this._visible && !this._disposed) {
            this._lastFrameTime = performance.now()
            this._startLoop()
          }
        }
      },
      { threshold: 0 },
    )
    this._intersectionObserver.observe(container)

    this._startLoop()
  }

  /** Start or restart the animation frame loop. @private */
  _startLoop() {
    if (this._disposed || this._contextLost || !this._visible) {
      this._rafId = null
      return
    }
    if (this._rafId !== null) cancelAnimationFrame(this._rafId)
    this._rafId = requestAnimationFrame(this._animate)
  }

  /**
   * Responsive framing values for the current container shape. Narrow/portrait
   * containers pull the camera back and widen the vertical FOV so the whole
   * field and the drone stay inside the frame.
   * @private
   */
  _framingFor(width, height) {
    const aspect = Math.max(0.4, (width || 800) / Math.max(1, height || 600))
    const narrow = aspect < 1.05
    const factor = narrow
      ? Math.min(1.45, 1.22 + (1.05 - aspect) * 0.3)
      : 1
    return { aspect, factor, fov: narrow ? 60 : 55, narrow }
  }

  /** Default overview camera position for the current container shape. @private */
  _homePosition(out = new THREE.Vector3()) {
    const framing = this._framing || this._framingFor(this.container.clientWidth, this.container.clientHeight)
    return out.copy(HOME_TARGET).addScaledVector(HOME_OFFSET, framing.factor)
  }

  /**
   * Apply size-dependent camera, touch and drone-scale rules. Keeps the orbit
   * target on the field, disables pan for touch input, maps one finger to
   * rotate and two fingers to pinch-zoom, and re-frames the overview when the
   * container switches between wide and narrow shapes.
   * @private
   */
  _applyResponsive({ force = false } = {}) {
    const W = this.container.clientWidth || 800
    const H = this.container.clientHeight || 600
    const framing = this._framingFor(W, H)
    const prev = this._framing
    this._framing = framing

    this.camera.aspect = framing.aspect
    this.camera.fov = framing.fov
    this.camera.updateProjectionMatrix()

    const touch = this._isMobile || framing.narrow
    // Phones and narrow stages use a slightly larger drone so it reads clearly.
    this.droneBaseScale = touch ? 1.35 : 1

    // Touch scrolling: OrbitControls forces touch-action:none, which traps
    // vertical page swipes inside the canvas. With pan-y the browser keeps
    // vertical scroll (and fires pointercancel, which OrbitControls handles),
    // while horizontal one-finger drags still rotate and two-finger pinch
    // still zooms through the pointer handlers. Desktop keeps touch-action:none.
    const canvas = this.renderer.domElement
    canvas.style.touchAction = touch ? 'pan-y' : 'none'

    if (this.controls) {
      this.controls.enablePan = !touch
      this.controls.rotateSpeed = touch ? 0.85 : 1
      this.controls.zoomSpeed = touch ? 0.9 : 1
      this.controls.maxDistance = 150 * framing.factor
      if (touch) {
        this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }
      }
    }

    const tierChanged = !prev || prev.narrow !== framing.narrow
    if (this.cameraMode === 'overview' && (force || tierChanged)) {
      this._homePosition(this.camera.position)
      if (this.controls) {
        this.controls.target.copy(HOME_TARGET)
        this.controls.update()
      }
    }

    if (!force && tierChanged) {
      const nextLow = this._detectLowPower()
      if (nextLow !== this.lowQuality) {
        this.lowQuality = nextLow
        this.renderer.shadowMap.enabled = !nextLow
        this.renderer.shadowMap.needsUpdate = true
      }
    }
    return framing
  }

  /**
   * Switch camera mode: 'overview' (orbit field), 'drone' (chase/follow),
   * 'fpv' (drone-camera view), 'topdown' (map view).
   */
  setCameraMode(mode) {
    this.cameraMode = ['overview', 'drone', 'fpv', 'topdown'].includes(mode) ? mode : 'overview'
    // FPV drives the camera directly; orbit controls would fight it.
    this.controls.enabled = this.cameraMode !== 'fpv'
    if (mode === 'drone') {
      this.controls.target.copy(this.droneGroup.position)
      // If camera is very far, pull in closer for a thrilling inspection view
      if (this.camera.position.distanceTo(this.droneGroup.position) > 40) {
        const f = this._framing?.factor || 1
        this.camera.position.set(
          this.droneGroup.position.x + 14 * f,
          this.droneGroup.position.y + 8 * f,
          this.droneGroup.position.z + 14 * f
        )
      }
    } else if (mode === 'topdown') {
      const f = this._framing?.factor || 1
      this.controls.target.set(0, 0, 0)
      this.camera.position.set(0.01, 72 * f, 0.01)
    } else {
      this.controls.target.copy(HOME_TARGET)
    }
    this.controls.update()
  }

  /** Reset camera to the default isometric view overlooking the field. */
  resetCamera() {
    this.cameraMode = 'overview'
    this.controls.enabled = true
    this._homePosition(this.camera.position)
    this.controls.target.copy(HOME_TARGET)
    this.controls.update()
  }

  /** Toggle subtle cinematic auto-rotation. Returns the new active state. */
  toggleAutoRotate() {
    this.controls.autoRotate = !this.controls.autoRotate
    return this.controls.autoRotate
  }

  /** Pause/resume the drone scan (rotors + forward flight). */
  setScanning(value) {
    this.scanning = value
    if (value && this._rtkLanded) {
      // Simulated battery swap: resuming after an RTK landing starts a
      // fresh sortie (mission clock, captures and battery all reset).
      this._rtkLanded = false
      this.missionTime = 0
      this.captures = 0
      this._captureTimer = 0
    }
  }

  /** Update normalized scroll progress (0..1) for smooth scroll-driven drone choreography */
  setScrollProgress(progress) {
    this.scrollProgress = Math.max(0, Math.min(1, progress || 0))
  }

  /** Update the drone patrol speed (world advance per frame tick). */
  setDroneSpeed(value) {
    this.droneSpeed = value
  }

  /** Update the target flight altitude in metres (5–30 m, matches UI). */
  setAltitude(value) {
    const next = Math.min(30, Math.max(5, Number(value) || 0))
    if (next === this.altitude) return
    this.altitude = next
    // Preview line is flat, but the pattern sampler still needs the new value
    // for the target altitude; rebuild keeps the helper signature consistent.
    this._refreshPlannedPath()
  }

  /** Seconds between simulated captures on the mission clock (1–15 s). */
  setCaptureInterval(value) {
    const next = Math.min(15, Math.max(1, Number(value) || 0))
    if (Number.isFinite(next)) this.captureInterval = next
  }

  /** Replace the ground preview line for the active pattern. */
  _refreshPlannedPath() {
    if (!this._plannedPath) return
    this.scene.remove(this._plannedPath)
    this._plannedPath.geometry.dispose()
    this._plannedPath.material.dispose()
    this._plannedPath = this._buildPlannedPath()
    this.scene.add(this._plannedPath)
  }

  /**
   * Manual quality override: 'auto' re-enables detection, true forces
   * low-power (pixelRatio 1, no shadows), false forces full quality.
   * Antialiasing is fixed at renderer creation and cannot change live.
   */
  setQuality(low) {
    this.lowQuality = low === 'auto' ? this._detectLowPower() : Boolean(low)
    this.renderer.setPixelRatio(this._computePixelRatio())
    this.renderer.shadowMap.enabled = !this.lowQuality
    this.renderer.shadowMap.needsUpdate = true
  }

  _detectLowPower() {
    const cores = navigator.hardwareConcurrency || 8
    const memGB = navigator.deviceMemory || 8
    if (this._isMobile || cores <= 4 || memGB <= 4) return true
    if (!this._weakGpu) return false
    return estimateRenderPixels(
      this.container.clientWidth || 800,
      this.container.clientHeight || 600,
      window.devicePixelRatio || 1,
    ) > WEAK_GPU_PIXEL_BUDGET
  }

  /** Pixel ratio for the current container size and detected device tier. */
  _computePixelRatio() {
    return computePixelRatio({
      width: this.container.clientWidth || 800,
      height: this.container.clientHeight || 600,
      dpr: window.devicePixelRatio || 1,
      lowQuality: this.lowQuality,
      isMobile: this._isMobile,
      weakGpu: this._weakGpu,
      msaaActive: this._msaaActive,
    })
  }

  /** Switch survey flight pattern: 'lissajous' | 'grid' | 'spiral' | 'crosshatch'. */
  setFlightPattern(pattern) {
    this.flightPattern = ['grid', 'spiral', 'crosshatch'].includes(pattern) ? pattern : 'lissajous'
    // A new survey pattern restarts the mission clock, capture log, battery
    // and return-to-home state (simulated "battery swap").
    this.missionTime = 0
    this.captures = 0
    this._captureTimer = 0
    this._rtkActive = false
    this._rtkLanded = false
    this._trailCount = 0
    this._trailGeometry.setDrawRange(0, 0)
    this._coverage.cells.clear()
    this._captureLog.length = 0
    // Rebuild the planned-path overlay for the new pattern.
    this._refreshPlannedPath()
  }

  /** Honour prefers-reduced-motion: kills sway, pulses and wind drift. */
  setReducedMotion(value) {
    this._reducedMotion = !!value
  }

  /**
   * Geofence: thin amber rectangle marking the survey boundary.
   * @returns {THREE.Line}
   * @private
   */
  _buildGeofence() {
    const s = 26
    const y = 0.2
    const pts = [
      new THREE.Vector3(-s, y, -s), new THREE.Vector3(s, y, -s),
      new THREE.Vector3(s, y, s), new THREE.Vector3(-s, y, s),
      new THREE.Vector3(-s, y, -s),
    ]
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0xff9f1c, transparent: true, opacity: 0.5 })
    )
  }

  /**
   * Sample the active pattern over one loop into a thin preview line.
   * @returns {THREE.Line}
   * @private
   */
  _buildPlannedPath() {
    const N = 240
    const pts = []
    const v = new THREE.Vector3()
    const period = Math.PI * 2
    for (let i = 0; i <= N; i++) {
      getDronePositionForPattern((i / N) * period, v, this.flightPattern, this.altitude)
      // Flatten to a ground-level preview line (y = 0.15 clears the terrain).
      pts.push(new THREE.Vector3(v.x, 0.15, v.z))
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts)
    return new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({ color: 0x8fbc8f, transparent: true, opacity: 0.45 })
    )
  }

  /** Current live drone position (clone) for capture-time camera state. */
  getDroneLivePosition() {
    return this.droneGroup.position.clone()
  }

  /**
   * Mission state derived only from live controller state.
   * @returns {{ scanning: boolean, position: THREE.Vector3, altitude: number, loopProgress: number }}
   */
  getMissionState() {
    const pos = this.droneGroup.position
    const period = Math.PI * 2
    const loopProgress = ((this.tDrone % period) + period) % period / period
    return {
      scanning: this.scanning,
      position: pos.clone(),
      altitude: pos.y,
      loopProgress,
      pattern: this.flightPattern,
      elapsed: this.missionTime,
      captures: this.captures,
      battery: Math.max(0, 100 - this.missionTime * 0.1),
      rtk: this._rtkActive || this._rtkLanded,
      coverage: this._coverage.cells.size / (this._coverage.cols * this._coverage.rows),
      captureLog: this._captureLog.slice(),
      wind: this._reducedMotion ? 0 : Math.round((0.4 + 0.6 * Math.abs(Math.sin(this._windPhase + performance.now() * 0.0004))) * 10) / 10,
    }
  }

  /**
   * Replace the AI-scan markers with markers for `detections`.
   * @param {Array} detections normalised AI detections
   * @param {THREE.Vector3|null} [capturePosition] drone position at capture
   */
  setAiMarkers(detections, capturePosition = null) {
    if (capturePosition) {
      this.lastCapturePosition = capturePosition.clone()
    }
    const effective = capturePosition || this.lastCapturePosition
    const result = rebuildAiMarkers(this.aiMarkerGroup, detections, effective)
    this._appearClock = 0 // restart marker appear animation
    this.selectedDetectionId = null
    return result
  }

  /**
   * Ground point under a mouse event (used for marker picking).
   * Automatically ignores clicks that were part of an orbit drag.
   * @param {{clientX: number, clientY: number}} mouseEvent
   * @returns {THREE.Vector3|null} ground intersection, or null
   */
  pickGroundPoint(mouseEvent) {
    if (this._isDragging) return null
    const rect = this.container.getBoundingClientRect()
    const ndcX = ((mouseEvent.clientX - rect.left) / rect.width) * 2 - 1
    const ndcY = -((mouseEvent.clientY - rect.top) / rect.height) * 2 + 1
    this._raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera)
    const hits = this._raycaster.intersectObject(this.groundMesh, false)
    return hits.length > 0 ? hits[0].point : null
  }

  /**
   * Highlight the AI marker for a detection id; pass null to clear.
   * @param {string|null} detectionId
   * @returns {boolean}
   */
  highlightAiMarker(detectionId) {
    this.selectedDetectionId = detectionId || null
    return setHighlightedMarker(this.aiMarkerGroup, this.selectedDetectionId)
  }

  /**
   * Nearest AI marker to a ground point within `threshold` world units.
   * @param {THREE.Vector3|null} groundPoint
   * @param {number} [threshold=3.5]
   * @returns {number|null} marker index, or null when none matches
   */
  findNearestMarker(groundPoint, threshold = 3.5) {
    if (!groundPoint) return null
    let bestIndex = null
    let bestDistance = threshold
    this.aiMarkerGroup.children.forEach((marker, index) => {
      const dx = marker.position.x - groundPoint.x
      const dz = marker.position.z - groundPoint.z
      const dist = Math.sqrt(dx * dx + dz * dz)
      if (dist <= bestDistance) {
        bestDistance = dist
        bestIndex = index
      }
    })
    return bestIndex
  }

  /**
   * Realistic drone aerodynamics: banking into curves, pitching forward,
   * syncing searchlights, and scaling rotor spin smoothly.
   * Delta-time normalized for 60Hz/120Hz/144Hz displays.
   * @param {number} dtMs delta time in milliseconds
   * @private
   */
  _updateDrone(dtMs = 16.67) {
    const dtFactor = dtMs / 16.6667

    // Simulated battery: below 20% the drone breaks off and returns home (RTK).
    const battery = 100 - this.missionTime * 0.1
    if (this.scanning && battery <= 20 && !this._rtkLanded) {
      this._rtkActive = true
    }

    if (this.scanning && !this._rtkActive && !this._rtkLanded) {
      this.tDrone += this.droneSpeed * dtFactor
      // Simulated mission clock: one capture every captureInterval seconds.
      const dtSec = dtMs / 1000
      this.missionTime += dtSec
      this._captureTimer += dtSec
      if (this._captureTimer >= this.captureInterval) {
        this._captureTimer = 0
        this.captures += 1
        this._captureFlash = 1 // shutter flash on each simulated capture
        const p = this.droneGroup.position
        this._captureLog.push({
          t: +this.missionTime.toFixed(1),
          x: +p.x.toFixed(1),
          z: +p.z.toFixed(1),
          alt: +p.y.toFixed(1),
        })
        if (this._captureLog.length > 8) this._captureLog.shift()
      }
    }

    // Progressive coverage: mark grid cells under the camera footprint.
    this._coverageTimer += dtMs
    if (this.scanning && !this._rtkActive && this._coverageTimer >= 150) {
      this._coverageTimer = 0
      const { cols, rows, half, cells } = this._coverage
      const px = this.droneGroup.position.x
      const pz = this.droneGroup.position.z
      const cellW = (half * 2) / cols
      const cellH = (half * 2) / rows
      const reach = Math.max(1, Math.ceil((this.droneGroup.position.y * 0.4) / Math.min(cellW, cellH)))
      const c0 = Math.floor((px + half) / cellW)
      const r0 = Math.floor((pz + half) / cellH)
      for (let dr = -reach; dr <= reach; dr++) {
        for (let dc = -reach; dc <= reach; dc++) {
          const c = c0 + dc
          const r = r0 + dr
          if (c >= 0 && c < cols && r >= 0 && r < rows) cells.add(r * cols + c)
        }
      }
    }

    // Current target position along patrol curve
    this._droneTarget = getDronePositionForPattern(this.tDrone, this._droneTarget, this.flightPattern, this.altitude)

    if (this._rtkLanded) {
      // Hold position on the ground after landing.
      this._droneTarget.copy(this.droneGroup.position)
    } else if (this._rtkActive) {
      // RTK: head for the home point above field centre, land when close.
      this._droneTarget.set(0, 9, 0)
      const distHome = this.droneGroup.position.distanceTo(this._droneTarget)
      if (distHome < 2.5) {
        this._rtkActive = false
        this._rtkLanded = true
        this.scanning = false
        this.droneGroup.position.y = Math.max(this.droneGroup.position.y, 2.2)
      }
    }

    // Look ahead on the trajectory to compute natural heading, pitch & banking
    let nextTarget
    if (this._rtkActive) {
      // Aim the nose toward the home point during return.
      const toHome = this._toHome.subVectors(this._droneTarget, this.droneGroup.position)
      if (toHome.lengthSq() > 1e-6) {
        nextTarget = this._lookAheadTarget.copy(this.droneGroup.position)
          .addScaledVector(toHome.normalize(), 10)
      } else {
        nextTarget = getDronePositionForPattern(this.tDrone + 0.05, this._lookAheadTarget, this.flightPattern, this.altitude)
      }
    } else {
      const lookAheadT = this.tDrone + (this.scanning ? 0.05 : 0.001)
      nextTarget = getDronePositionForPattern(lookAheadT, this._lookAheadTarget, this.flightPattern, this.altitude)
    }
    const flightDir = this._flightDir.subVectors(nextTarget, this._droneTarget)

    // Smooth position interpolation with organic hover breathing and scroll choreography
    this._smoothScrollProgress = THREE.MathUtils.lerp(this._smoothScrollProgress, this.scrollProgress, 0.08 * dtFactor)
    this.droneGroup.position.lerp(this._droneTarget, 0.08 * dtFactor)
    const hoverOffset = Math.sin(performance.now() * 0.0025) * 0.12
    this.droneGroup.position.y += hoverOffset * 0.05 + this._smoothScrollProgress * 1.5

    // Simulated wind gusts: gentle drift on the airframe (disabled by
    // prefers-reduced-motion via setReducedMotion).
    if (!this._reducedMotion) {
      const nowMs = performance.now()
      this.droneGroup.position.x += Math.sin(nowMs * 0.0011 + this._windPhase) * 0.05 * dtFactor
      this.droneGroup.position.z += Math.cos(nowMs * 0.0009 + this._windPhase * 1.3) * 0.045 * dtFactor
    }

    // Subtle inspection scale on scroll, with the responsive drone base size.
    const baseScale = this.droneBaseScale || 1
    const scrollScale = baseScale * (1 + this._smoothScrollProgress * 0.14)
    this.droneGroup.scale.set(scrollScale, scrollScale, scrollScale)

    const speed = flightDir.length()
    if (speed > 1e-4) {
      // Aerodynamic flight angles + scroll banking
      const targetYaw = Math.atan2(flightDir.x, flightDir.z) + this._smoothScrollProgress * Math.PI * 0.35
      // Pitch forward when flying forward
      const targetPitch = this.scanning ? Math.min(0.2, speed * 0.25) : 0

      // Roll banking into curves
      const yawDelta = targetYaw - this.droneGroup.rotation.y
      const normalizedYawDelta = Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta))
      const targetRoll = this.scanning ? -normalizedYawDelta * 0.8 : 0

      this.droneGroup.rotation.y += normalizedYawDelta * 0.08 * dtFactor
      this.droneGroup.rotation.x = THREE.MathUtils.lerp(this.droneGroup.rotation.x, targetPitch, 0.06 * dtFactor)
      this.droneGroup.rotation.z = THREE.MathUtils.lerp(this.droneGroup.rotation.z, targetRoll, 0.06 * dtFactor)
    }

    // Flown-path trail: shift the ring left and append the live position.
    if (this.scanning && !this._rtkLanded) {
      const writeIdx = this._trailCount >= this._trailMax ? this._trailMax - 1 : this._trailCount
      if (this._trailCount >= this._trailMax) {
        this._trailPositions.copyWithin(0, 3)
      } else {
        this._trailCount += 1
      }
      const ti = writeIdx * 3
      this._trailPositions[ti] = this.droneGroup.position.x
      this._trailPositions[ti + 1] = this.droneGroup.position.y
      this._trailPositions[ti + 2] = this.droneGroup.position.z
      this._trailGeometry.setDrawRange(0, this._trailCount)
      this._trailGeometry.attributes.position.needsUpdate = true
    }

    // Camera footprint follows the drone; size scales with altitude (FOV proxy).
    this._footprint.position.x = this.droneGroup.position.x
    this._footprint.position.z = this.droneGroup.position.z
    const fp = Math.max(2, this.droneGroup.position.y * 0.85)
    this._footprint.scale.set(fp, fp * 0.75, 1)
    this._footprint.material.opacity = this.scanning ? 0.10 : 0.05

    // Shutter flash decay
    this._captureFlash = Math.max(0, this._captureFlash - dtFactor * 0.12)
    this._captureLight.position.copy(this.droneGroup.position)
    this._captureLight.position.y += 0.5
    this._captureLight.intensity = this._captureFlash * 5

    // Synchronize inspection searchlight
    if (this.droneSpotLight) {
      this.droneSpotLight.position.copy(this.droneGroup.position)
      this.droneSpotLight.position.y += DRONE.lightOffsetY || -0.5
      this.droneSpotLight.target.position.set(
        this.droneGroup.position.x,
        0,
        this.droneGroup.position.z
      )
    }

    // Synchronize fill & point lights
    if (this.droneLight) {
      this.droneLight.position.copy(this.droneGroup.position)
      this.droneLight.position.y += -1.5
    }

    if (this.droneFillLight) {
      this.droneFillLight.position.copy(this.droneGroup.position)
      this.droneFillLight.position.y += 2.0
    }

    // Rotor animations
    if (this.droneGroup.userData.mixer) {
      // Scale GLB animation: active flight (1.4x) vs gentle idle hover (0.08x)
      const timeScale = this.scanning ? 1.4 : 0.08
      if (this.droneGroup.userData.action) {
        this.droneGroup.userData.action.setEffectiveTimeScale(timeScale)
      }
      this.droneGroup.userData.mixer.update(dtMs / 1000)
    } else if (this.rotors) {
      const spin = this.scanning ? DRONE.rotorSpinActive : DRONE.rotorSpinIdle
      this.rotors.forEach(r => { r.rotation.y += spin * dtFactor })
    }
  }

  /** Camera tracking, disease pulses, simulated time-of-day. @private */
  _updateCameraAndEffects(dtMs = 16.67, updateLighting = true) {
    const dtFactor = dtMs / 16.6667
    this.pulseT += 0.04 * dtFactor

    // Simulated time-of-day: sun orbits once per ~4 min, driving light
    // intensity/colour. Cosmetic only — no real clock is implied.
    this._dayT = (this._dayT + dtMs / 240000) % 1
    if (updateLighting) {
      const a = this._dayT * Math.PI * 2
      const elev = Math.sin(a)
      const daylight = THREE.MathUtils.clamp(elev * 1.4 + 0.4, 0.06, 1)
      this.sun.position.set(Math.cos(a) * 60, Math.max(6, elev * 55 + 18), 30)
      this.sun.intensity = 0.35 + daylight * 2.5
      this.sun.color.setHSL(0.09 + daylight * 0.04, 0.55 - daylight * 0.25, 0.55 + daylight * 0.15)
      this.hemiLight.intensity = 0.22 + daylight * 0.55
      this.ambientLight.intensity = 0.12 + daylight * 0.3
      // Refresh the on-demand shadow map when the sun moves.
      this.renderer.shadowMap.needsUpdate = true
    }

    // Animate demo disease zones (skipped for reduced-motion users)
    if (!this._reducedMotion) {
      this.diseaseGroup.children.forEach(child => {
        if (child.userData.isPulse) {
          const scale = 1 + Math.sin(this.pulseT) * 0.3
          child.scale.setScalar(scale)
          child.material.opacity = (0.5 + Math.sin(this.pulseT) * 0.3) * Math.max(0, 1 - (scale - 1) * 2)
        }
      })

      // Animate AI detection marker pulses in sync
      this.aiMarkerGroup.children.forEach(marker => {
        const pulse = marker.userData.pulse
        if (pulse && pulse.userData.isPulse) {
          const scale = 1 + Math.sin(this.pulseT) * 0.3
          pulse.scale.setScalar(scale)
          pulse.material.opacity = (0.5 + Math.sin(this.pulseT) * 0.3) * Math.max(0, 1 - (scale - 1) * 2)
        }
      })
    }

    // Follow drone smoothly if active
    if (this.cameraMode === 'drone') {
      this.controls.target.lerp(this.droneGroup.position, 0.08 * dtFactor)
    }

    // FPV: camera rides just behind/above the drone, looking along its flight
    // direction (derived from the same look-ahead used for banking).
    if (this.cameraMode === 'fpv') {
      const p = this.droneGroup.position
      const dir = this._fpvDir.subVectors(this._lookAheadTarget, p)
      if (dir.lengthSq() > 1e-6) dir.normalize()
      this.camera.position.set(p.x - dir.x * 3, p.y + 1.4, p.z - dir.z * 3)
      this.camera.lookAt(p.x + dir.x * 30, p.y - 3, p.z + dir.z * 30)
    }

    this.controls.update()
  }

  /** Render loop. @private */
  _animate() {
    if (this._disposed || this._contextLost) return

    // Off-screen: stop loop to save CPU & GPU completely
    if (!this._visible) {
      this._lastFrameTime = performance.now()
      this._rafId = null
      return
    }

    this._rafId = requestAnimationFrame(this._animate)

    // Accurate, clamped delta time
    const now = performance.now()
    if (this._lastFrameTime === null) this._lastFrameTime = now
    const dtMs = Math.min(now - this._lastFrameTime, 100)
    this._lastFrameTime = now
    this._appearClock += dtMs

    if (this.aiMarkerGroup.children.length > 0) {
      updateAppearAnimations(this.aiMarkerGroup, this._appearClock)
    }

    this._updateDrone(dtMs)
    // Lighting/shadow refresh at 15 Hz (every 4th frame) keeps the slow sun
    // cycle smooth while cutting shadow-map GPU work by 75%.
    const updateLighting = (this._frameIndex++ % 4) === 0
    this._updateCameraAndEffects(dtMs, updateLighting)

    if (this.onBeforeRender) this.onBeforeRender(this)

    this.renderer.render(this.scene, this.camera)
  }

  /** Debounced resize handling with adaptive mobile framing. @private */
  _onResize() {
    if (this._resizePending) return
    this._resizePending = true
    requestAnimationFrame(() => {
      if (this._disposed) {
        this._resizePending = false
        return
      }
      const W = this.container.clientWidth
      const H = this.container.clientHeight
      if (W === 0 || H === 0) {
        this._resizePending = false
        return
      }
      const aspect = W / H
      this.camera.aspect = aspect

      // Framing first (updates _isMobile, FOV, camera position on tier change),
      // then pixel ratio and canvas size for the new container dimensions.
      this._applyResponsive()
      this.renderer.setPixelRatio(this._computePixelRatio())
      this.renderer.setSize(W, H)
      this.renderer.shadowMap.needsUpdate = true
      this._resizePending = false
    })
  }

  /**
   * Full teardown: releases GPU buffers (geometries, materials, textures,
   * shadow maps), removes listeners, and disposes OrbitControls. Safe to call twice.
   */
  dispose() {
    if (this._disposed) return
    this._disposed = true

    // Stop the async GLB loaders from adding new meshes to this scene after
    // teardown (the scene stays their parent until explicitly removed).
    if (this.cropGroup) this.cropGroup.userData.disposed = true
    if (this.diseaseGroup) this.diseaseGroup.userData.disposed = true

    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId)
      this._rafId = null
    }

    if (this._resizeObserver) this._resizeObserver.disconnect()
    if (this._intersectionObserver) this._intersectionObserver.disconnect()

    this.renderer.domElement.removeEventListener('pointerdown', this._onPointerDown)
    this.renderer.domElement.removeEventListener('pointermove', this._onPointerMove)
    this.renderer.domElement.removeEventListener('webglcontextlost', this._onContextLost, false)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this._onContextRestored, false)

    if (this.controls) {
      this.controls.dispose()
      this.controls = null
    }

    if (this.droneGroup.userData.mixer) {
      this.droneGroup.userData.mixer.stopAllAction()
    }

    if (this.envMap) {
      this.scene.environment = null
      this.envMap.dispose()
      this.envMap = null
    }

    if (this.sun && this.sun.shadow && this.sun.shadow.map) {
      this.sun.shadow.map.dispose()
    }

    this.scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose()
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
        mats.forEach(m => {
          if (m.map) m.map.dispose()
          m.dispose()
        })
      }
    })

    this.renderer.dispose()
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
