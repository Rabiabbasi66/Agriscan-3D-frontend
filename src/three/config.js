/**
 * Shared configuration for the 3D farm scene: the demo disease zones, the
 * severity palette and the drone flight constants. The scene builders and the
 * HUD both read from here so they cannot drift apart.
 */

/** Size of the square ground plane in world units. */
export const FIELD_SIZE = 120

/**
 * Demo disease zones shown when no AI scan is active.
 * x/z are world coordinates on the ground plane, radius in world units.
 */
export const DISEASE_ZONES = [
  { x: -18, z: -12, radius: 6, label: 'Leaf Blight', severity: 'high' },
  { x: 22, z: 8, radius: 4.5, label: 'Powdery Mildew', severity: 'medium' },
  { x: 5, z: 20, radius: 5, label: 'Root Rot', severity: 'high' },
  { x: -8, z: 16, radius: 3.5, label: 'Rust', severity: 'low' },
]

/** Material colours (hex numbers) per severity, used by the 3D markers. */
export const SEVERITY_HEX = {
  high: 0xdc4545,
  medium: 0xff9f1c,
  low: 0xf4d35e,
}

export const DRONE = {
  /** Vertical offset of the drone's downward spotlight below the body. */
  lightOffsetY: -3,
  /** Per-frame rotor spin while scanning. */
  rotorSpinActive: 0.5,
  /** Per-frame rotor spin while paused (slow idle). */
  rotorSpinIdle: 0.05,
}

/**
 * Integrated/mobile/software GPUs that cannot hold 60 FPS with 4x MSAA and a
 * shadow map at large canvas sizes. Measured on Intel UHD Graphics 620 at
 * 1915×1016: MSAA on ≈ 42 FPS, MSAA off ≈ 60 FPS.
 */
export const WEAK_GPU_PATTERN = /Intel\(R\) (?:UHD|HD) Graphics|Iris(?:\(R\)|\(TM\))? Plus Graphics|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Microsoft Basic Render|Software/i

/** Render-pixel budget (~1.10 MP) for weak GPUs on large canvases. */
export const WEAK_GPU_PIXEL_BUDGET = 1_100_000

/** True when a WebGL renderer name belongs to the weak-GPU class. */
export function isWeakGpuRenderer(name) {
  return WEAK_GPU_PATTERN.test(String(name || ''))
}

/** Render pixels before the pixel-ratio cap (capped at 2, like the renderer). */
export function estimateRenderPixels(width, height, dpr = 1) {
  const ratio = Math.min(dpr || 1, 2)
  return width * height * ratio * ratio
}

/**
 * Pixel ratio for the renderer. Low-power mode keeps ratio 1 (low MSAA off,
 * no shadows); weak GPUs keep large canvases near the measured pixel budget so
 * frame rate stays smooth. Standard devices keep the 1.5 mobile / 2 desktop cap.
 */
export function computePixelRatio({ width, height, dpr = 1, lowQuality, isMobile, weakGpu, msaaActive = !lowQuality }) {
  const deviceRatio = dpr || 1
  let ratio = lowQuality
    ? Math.min(deviceRatio, 1)
    : Math.min(deviceRatio, isMobile ? 1.5 : 2)
  // MSAA cannot be disabled after renderer creation: if it is still active on
  // a weak GPU, keep the canvas near the pixel budget even in low-power mode.
  if (weakGpu && msaaActive) {
    const budgetRatio = Math.sqrt(WEAK_GPU_PIXEL_BUDGET / Math.max(1, width * height))
    ratio = Math.min(ratio, Math.max(0.5, budgetRatio))
  }
  return ratio
}
