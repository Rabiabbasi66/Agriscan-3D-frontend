import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  WEAK_GPU_PIXEL_BUDGET,
  computePixelRatio,
  estimateRenderPixels,
  isWeakGpuRenderer,
} from '../src/three/config.js'

test('weak GPU names are classified as low-power tier', () => {
  assert.equal(isWeakGpuRenderer('ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)'), true)
  assert.equal(isWeakGpuRenderer('Intel(R) HD Graphics 520'), true)
  assert.equal(isWeakGpuRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))'), true)
  assert.equal(isWeakGpuRenderer('Mali-G78'), true)
})

test('capable GPU names stay on the standard tier', () => {
  assert.equal(isWeakGpuRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)'), false)
  assert.equal(isWeakGpuRenderer('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)'), false)
  assert.equal(isWeakGpuRenderer('Apple M1'), false)
  assert.equal(isWeakGpuRenderer(''), false)
})

test('pixel ratio keeps normal caps for capable GPUs', () => {
  assert.equal(computePixelRatio({ width: 1366, height: 768, dpr: 1, lowQuality: false, isMobile: false, weakGpu: false }), 1)
  assert.equal(computePixelRatio({ width: 1920, height: 1080, dpr: 2, lowQuality: false, isMobile: false, weakGpu: false }), 2)
  assert.equal(computePixelRatio({ width: 375, height: 812, dpr: 3, lowQuality: false, isMobile: true, weakGpu: false }), 1.5)
  assert.equal(computePixelRatio({ width: 1920, height: 1080, dpr: 2, lowQuality: true, isMobile: false, weakGpu: false }), 1)
})

test('weak GPU large canvases are capped near the pixel budget', () => {
  // 1920x1080 at DPR 1 on a weak GPU -> about 0.75 ratio (~1.1 MP).
  const ratio = computePixelRatio({ width: 1920, height: 1080, dpr: 1, lowQuality: false, isMobile: false, weakGpu: true })
  assert.ok(ratio < 0.8 && ratio > 0.7)
  const pixels = 1920 * 1080 * ratio * ratio
  assert.ok(Math.abs(pixels - WEAK_GPU_PIXEL_BUDGET) < 5_000)
  // 1366x768 at DPR 1 is below the budget: keep full 1.0 ratio.
  assert.equal(computePixelRatio({ width: 1366, height: 768, dpr: 1, lowQuality: false, isMobile: false, weakGpu: true }), 1)
  // If MSAA is still active after a quality change, the budget cap stays on.
  const changed = computePixelRatio({ width: 1920, height: 1080, dpr: 1, lowQuality: true, isMobile: false, weakGpu: true, msaaActive: true })
  assert.ok(changed < 0.8 && changed > 0.7)
  // Low-power created with MSAA disabled can render at full DPR 1.
  assert.equal(computePixelRatio({ width: 1920, height: 1080, dpr: 1, lowQuality: true, isMobile: false, weakGpu: true, msaaActive: false }), 1)
})

test('canvas drawing code never assigns CSS var() strings to 2D styles', () => {
  for (const file of ['src/components/Minimap.jsx', 'src/components/FieldHealthMap.jsx']) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
    assert.equal(
      /\.(strokeStyle|fillStyle|shadowColor)\s*=\s*['"]var\(/.test(src),
      false,
      `${file} assigns a CSS var() string to a canvas 2D style`,
    )
  }
})

test('weak GPU large-canvas detection uses capped DPR pixels', () => {
  assert.ok(estimateRenderPixels(1920, 1080, 1) > WEAK_GPU_PIXEL_BUDGET)
  assert.ok(estimateRenderPixels(1366, 768, 1) <= WEAK_GPU_PIXEL_BUDGET)
  assert.ok(estimateRenderPixels(1366, 768, 1.25) > WEAK_GPU_PIXEL_BUDGET)
  // DPR above 2 is capped at 2, like the renderer.
  assert.equal(estimateRenderPixels(100, 100, 3), 100 * 100 * 2 * 2)
})
