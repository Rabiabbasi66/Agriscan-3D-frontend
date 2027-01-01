// Central API client for the image scanner, auth and prediction history.
//
// All inference goes to the FastAPI backend (backend/models/best.pt). There is
// no second classifier and no mock mode: if the backend cannot answer, the scan
// fails visibly rather than silently using different weights.
//
// VITE_API_BASE_URL configures the backend origin. In development an unset or
// malformed value falls back to localhost; in a production build it is a hard
// error — silently pointing a deployed app at localhost helps nobody.
const env = import.meta.env ?? {}
const envApiBaseUrl = (env.VITE_API_BASE_URL || '').trim()
const isProdBuild = Boolean(env.PROD)

if (isProdBuild && !/^https?:\/\//.test(envApiBaseUrl)) {
  throw new Error(
    'VITE_API_BASE_URL is not set. Production builds must point at the ' +
    'deployed FastAPI backend (e.g. https://your-api.onrender.com).'
  )
}

const API_BASE_URL = /^https?:\/\//.test(envApiBaseUrl)
  ? envApiBaseUrl
  : 'http://localhost:8000'

// Bearer tokens for the tab session only (sessionStorage, never persisted
// across browser restarts). Never read a token from a VITE_ env var: anything
// prefixed VITE_ is inlined into the public browser bundle. Tokens come only
// from login or the refresh endpoint.
const TOKEN_STORAGE_KEY = 'agriscan.auth.token'
const REFRESH_STORAGE_KEY = 'agriscan.auth.refresh'

const readStored = (key) => {
  try {
    return sessionStorage.getItem(key) || null
  } catch {
    return null
  }
}

const writeStored = (key, value) => {
  try {
    if (value) sessionStorage.setItem(key, value)
    else sessionStorage.removeItem(key)
  } catch {
    // Storage unavailable (private mode etc.) — tokens stay in memory only.
  }
}

let authToken = readStored(TOKEN_STORAGE_KEY)
let refreshToken = readStored(REFRESH_STORAGE_KEY)

// Incremented whenever the session is replaced or cleared. In-flight refresh
// responses from an older session are ignored instead of resurrecting it.
let sessionEpoch = 0
let refreshPromise = null

const notifySessionExpired = () => {
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('agriscan:session-expired'))
  }
}

// ── Cold-start handling ─────────────────────────────────────────────────
// The Modal backend scales to zero when idle, so the first request after a
// quiet period can take ~15 s (container start + model load). On page load we
// fire a free /health probe to start the wake-up early; while the backend is
// still "cold", any API call slower than SLOW_REQUEST_MS emits
// 'agriscan:server-waking' so the UI can show a friendly notice instead of a
// raw error, and 'agriscan:server-ready' once it settles. A single polite
// retry is attempted when a cold request fails at the network level.
const SLOW_REQUEST_MS = 3000
const RETRY_DELAY_MS = 1500
let backendHot = false
let prewarmStarted = false

const emitWakeEvent = (type) => {
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent(type))
  }
}

/** Fire-and-forget liveness probe — starts the backend waking up early. */
export const prewarmBackend = () => {
  if (prewarmStarted || typeof fetch !== 'function') return
  prewarmStarted = true
  fetch(`${API_BASE_URL}/health`, { cache: 'no-store' })
    .then((res) => { if (res.ok) backendHot = true })
    .catch(() => { /* backend may be down — real calls will surface errors */ })
}

const apiFetch = async (url, init = {}, retried = false) => {
  let woke = false
  const slowTimer = setTimeout(() => {
    if (!backendHot) {
      woke = true
      emitWakeEvent('agriscan:server-waking')
    }
  }, SLOW_REQUEST_MS)
  try {
    const response = await fetch(url, init)
    if (response.ok) backendHot = true
    return response
  } catch (err) {
    if (!retried && woke) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
      return apiFetch(url, init, true)
    }
    throw err
  } finally {
    clearTimeout(slowTimer)
    if (woke) emitWakeEvent('agriscan:server-ready')
  }
}

export const hasAuthToken = () => Boolean(authToken || refreshToken)

/** Store a freshly issued token pair (login). Replaces the whole session. */
export const setAuthTokens = ({ accessToken, refreshToken: nextRefresh } = {}) => {
  sessionEpoch += 1
  refreshPromise = null
  authToken = accessToken || null
  writeStored(TOKEN_STORAGE_KEY, authToken)
  if (nextRefresh !== undefined) {
    refreshToken = nextRefresh || null
    writeStored(REFRESH_STORAGE_KEY, refreshToken)
  }
}

/** Drop both tokens locally. An in-flight refresh can no longer restore them. */
export const clearAuthToken = () => {
  sessionEpoch += 1
  refreshPromise = null
  authToken = null
  refreshToken = null
  writeStored(TOKEN_STORAGE_KEY, null)
  writeStored(REFRESH_STORAGE_KEY, null)
}

const authHeader = (token) => (token ? { Authorization: `Bearer ${token}` } : {})

/**
 * Exchange the stored refresh token for a new access token.
 * Single-flight: concurrent 401s share one request. Invalid refresh tokens
 * clear the session and notify AuthContext; transient failures (network/5xx)
 * keep the session so a later attempt can succeed.
 */
const refreshAccessToken = (failedToken = null) => {
  // Another request already refreshed while this one was in flight.
  if (authToken && failedToken !== authToken) return Promise.resolve(authToken)
  if (!refreshToken) return Promise.resolve(null)
  if (refreshPromise) return refreshPromise

  const epoch = sessionEpoch
  const usedRefresh = refreshToken

  const promise = (async () => {
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/v1/auth/refresh-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: usedRefresh }),
      })

      if (epoch !== sessionEpoch) return null

      if (!response.ok) {
        if ([400, 401, 403, 422].includes(response.status)) {
          clearAuthToken()
          notifySessionExpired()
        }
        return null
      }

      const body = await response.json().catch(() => null)
      if (epoch !== sessionEpoch) return null

      const nextAccess = typeof body?.access_token === 'string' ? body.access_token : null
      if (!nextAccess) return null

      authToken = nextAccess
      writeStored(TOKEN_STORAGE_KEY, authToken)

      // Rotation-ready: keep a new refresh token when the server sends one.
      if (typeof body.refresh_token === 'string' && body.refresh_token) {
        refreshToken = body.refresh_token
        writeStored(REFRESH_STORAGE_KEY, refreshToken)
      }
      return nextAccess
    } catch (error) {
      console.error('Token Refresh Error:', error)
      return null
    } finally {
      if (refreshPromise === promise) refreshPromise = null
    }
  })()

  refreshPromise = promise
  return promise
}

/**
 * Authenticated fetch with one refresh-and-retry on 401. Never retries more
 * than once, so an invalid session ends in a visible failure, not a loop.
 * Returns authState so callers can tell an expired session (unauthenticated)
 * from a temporary network or server failure (transient).
 */
const authorizedFetch = async (url, init = {}) => {
  const usedToken = authToken
  const request = (token) => apiFetch(url, {
    ...init,
    headers: { ...init.headers, ...authHeader(token) },
  })

  let response = await request(usedToken)
  let authState = response.status === 401 || response.status === 403 ? 'unauthenticated' : 'ok'
  if (response.status === 401 && (refreshToken || refreshPromise)) {
    const nextToken = await refreshAccessToken(usedToken)
    if (nextToken) {
      response = await request(nextToken)
      authState = response.status === 401 || response.status === 403 ? 'unauthenticated' : 'ok'
    } else {
      // Invalid refresh token clears storage; a transient refresh failure keeps it.
      authState = hasAuthToken() ? 'transient' : 'unauthenticated'
    }
  }
  return { response, authState }
}

// Per-attempt timeout: Modal cold starts can take 10–20 s, so allow ample
// headroom while still failing visibly instead of hanging forever.
const PREDICT_TIMEOUT_MS = 90_000
const PREDICT_RETRY_DELAY_MS = 2_500

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const predictDisease = async (imageFile, { onRetry } = {}) => {
  const formData = new FormData()
  formData.append('file', imageFile)

  const post = (token) => apiFetch(`${API_BASE_URL}/api/v1/predict`, {
    method: 'POST',
    headers: { ...authHeader(token) },
    body: formData,
    signal: AbortSignal.timeout(PREDICT_TIMEOUT_MS),
  })

  // One 401 refresh per attempt. The cold-start retry below reuses the same
  // logic, so a session can refresh at most once per request path.
  // refreshTransient is true when a refresh attempt failed on a temporary
  // problem (network, 429 or 5xx): tokens are still kept, so the user must
  // retry later instead of being told to sign in again.
  const attempt = async () => {
    const usedToken = authToken
    let res = await post(usedToken)
    let refreshTransient = false
    if (res.status === 401 && (refreshToken || refreshPromise)) {
      const nextToken = await refreshAccessToken(usedToken)
      if (nextToken) res = await post(nextToken)
      else refreshTransient = hasAuthToken()
    }
    return { res, refreshTransient }
  }

  // One automatic retry: a serverless cold start often kills the first
  // request outright (connection reset / timeout), and the container is
  // warm by the second attempt.
  let result
  try {
    result = await attempt()
  } catch (firstError) {
    console.warn('Prediction attempt failed, retrying once:', firstError)
    if (typeof onRetry === 'function') onRetry()
    await sleep(PREDICT_RETRY_DELAY_MS)
    try {
      result = await attempt()
    } catch (error) {
      console.error('Prediction Error:', error)
      throw new Error('Could not reach the AI server. The backend may be waking up — please try again in a few seconds.')
    }
  }

  const { res: response, refreshTransient } = result
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : `Prediction failed (HTTP ${response.status})`
    console.error('Prediction Error:', response.status, detail)
    if (response.status === 401 && refreshTransient) {
      const error = new Error('Could not refresh your session right now. Please try again in a few seconds.')
      error.code = 'AUTH_TRANSIENT'
      throw error
    }
    const error = new Error(
      response.status === 401
        ? 'Your session has expired. Please sign in again.'
        : detail
    )
    // 415 = decodable image the plant-domain gate rejected (not a leaf).
    if (response.status === 415 && /^unsupported image/i.test(detail)) {
      error.code = 'UNSUPPORTED_IMAGE'
    }
    if (response.status === 401) error.code = 'SESSION_EXPIRED'
    throw error
  }

  return response.json()
}

/**
 * Register a new account: POST /api/v1/auth/register.
 * Returns { success, message, data: UserOut } or throws Error(message).
 */
export const registerUser = async ({ email, password, fullName, phone }) => {
  const response = await apiFetch(`${API_BASE_URL}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      full_name: fullName,
      phone: phone || null,
      role: 'farmer',
    }),
  })

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      (Array.isArray(body?.detail)
        ? body.detail.map((d) => d.msg).join('; ')
        : body?.detail) || 'Registration failed'
    )
  }
  return body
}

/**
 * Login: POST /api/v1/auth/login.
 * Returns { access_token, refresh_token, token_type, expires_in } or throws.
 */
export const loginUser = async ({ email, password }) => {
  const response = await apiFetch(`${API_BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      (Array.isArray(body?.detail)
        ? body.detail[0]?.msg
        : body?.detail) || 'Invalid email or password'
    )
  }
  return body
}

/**
 * Forgot password: POST /api/v1/auth/forgot-password.
 * The backend always answers the same generic 200 whether or not the email
 * exists, so callers must show that message verbatim and never branch on it.
 */
export const forgotPassword = async (email) => {
  const response = await apiFetch(`${API_BASE_URL}/api/v1/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  })

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      (Array.isArray(body?.detail)
        ? body.detail.map((d) => d.msg).join('; ')
        : body?.detail) || 'Could not process the request. Please try again.'
    )
  }
  return body
}

/**
 * Reset password: POST /api/v1/auth/reset-password.
 * `token` is the raw token from the emailed link — never stored or logged.
 */
export const resetPassword = async (token, newPassword) => {
  const response = await apiFetch(`${API_BASE_URL}/api/v1/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, new_password: newPassword }),
  })

  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      (Array.isArray(body?.detail)
        ? body.detail.map((d) => d.msg).join('; ')
        : body?.detail) || 'This reset link is invalid or has expired.'
    )
  }
  return body
}

/**
 * Read `?token=` from a reset link and immediately scrub it from the URL via
 * history.replaceState, so the token does not linger in history, screenshots
 * or referrers. `locationLike`/`historyLike` are injectable for tests.
 */
export const takeResetTokenFromUrl = (locationLike, historyLike) => {
  const params = new URLSearchParams(locationLike.search || '')
  const token = params.get('token') || ''
  if (token && historyLike && typeof historyLike.replaceState === 'function') {
    params.delete('token')
    const query = params.toString()
    const hash = locationLike.hash || ''
    historyLike.replaceState(
      null,
      '',
      `${locationLike.pathname}${query ? `?${query}` : ''}${hash}`
    )
  }
  return token
}

/**
 * Client-side mirror of the backend password rules (register / change /
 * reset all share them): 8-72 bytes, upper, lower, digit, special char.
 * Returns an error string, or null when the password is acceptable.
 */
export const validateNewPassword = (password) => {
  if (typeof password !== 'string') return 'Enter a password.'
  if (new TextEncoder().encode(password).length > 72) {
    return 'Password must be at most 72 bytes.'
  }
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Z]/.test(password)) return 'Password must contain an uppercase letter.'
  if (!/[a-z]/.test(password)) return 'Password must contain a lowercase letter.'
  if (!/[0-9]/.test(password)) return 'Password must contain a digit.'
  if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
    return 'Password must contain a special character.'
  }
  return null
}

/**
 * Logout: clear local tokens immediately, then best-effort revoke the refresh
 * token chain on the server. Never blocks or throws: the UI is logged out even
 * when the network is down, and the access token expires on its own.
 */
export const logoutSession = () => {
  const token = refreshToken
  clearAuthToken()
  if (!token) return Promise.resolve()
  return apiFetch(`${API_BASE_URL}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: token }),
  }).catch(() => null)
}

/**
 * Session probe: GET /api/v1/auth/me with an explicit outcome.
 * status: 'ok' | 'unauthenticated' | 'transient'.
 */
export const fetchSession = async () => {
  try {
    const { response, authState } = await authorizedFetch(`${API_BASE_URL}/api/v1/auth/me`)
    if (authState === 'unauthenticated') return { status: 'unauthenticated', user: null }
    if (authState === 'transient' || !response.ok) return { status: 'transient', user: null }
    const body = await response.json().catch(() => null)
    if (!body) return { status: 'transient', user: null }
    return { status: 'ok', user: body }
  } catch (error) {
    console.error('Auth me Error:', error)
    return { status: 'transient', user: null }
  }
}

/**
 * Current user profile: GET /api/v1/auth/me. Returns the body or null.
 */
export const fetchMe = async () => {
  const result = await fetchSession()
  return result.status === 'ok' ? result.user : null
}

/**
 * Authenticated prediction history (newest first): GET /api/v1/predictions.
 * Returns { data, total, page, page_size, total_pages } or null on failure.
 */
export const getPredictions = async ({ page = 1, pageSize = 20 } = {}) => {
  try {
    const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) })
    const { response } = await authorizedFetch(`${API_BASE_URL}/api/v1/predictions?${params}`)

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error('Prediction History Error:', error)
    return null
  }
}

/**
 * Single prediction (owner-only on the backend): GET /api/v1/predictions/{id}.
 * Returns { success, message, data } or null on failure.
 */
export const getPredictionById = async (predictionId) => {
  try {
    if (!predictionId) return null

    const { response } = await authorizedFetch(`${API_BASE_URL}/api/v1/predictions/${predictionId}`)

    if (!response.ok) {
      throw new Error(`HTTP Error: ${response.status}`)
    }

    return await response.json()
  } catch (error) {
    console.error('Prediction Detail Error:', error)
    return null
  }
}

/**
 * Disease Advisor chat: POST /api/v1/chat (login required).
 *
 * `history` is the earlier conversation as [{ role: 'user' | 'assistant', content }].
 * `predictionId` attaches one of the user's saved scans to the question.
 * `language` is 'en' or 'ur' (answer language; default 'en' on the backend).
 * Returns { answer, sources: [{ title, url }], usedPrediction }.
 * Throws Error(message) with .code for the UI to pick a friendly message:
 *   SESSION_EXPIRED (401), CHAT_RATE_LIMIT (429, with .retryAfter seconds),
 *   CHAT_BUSY (503), CHAT_INVALID (422), CHAT_NETWORK, CHAT_ERROR.
 */
const CHAT_TIMEOUT_MS = 60_000

export const chatWithAdvisor = async ({ message, predictionId = null, history = [], language = 'en' } = {}) => {
  const body = { message, language: language === 'ur' ? 'ur' : 'en' }
  if (predictionId) body.prediction_id = predictionId
  if (Array.isArray(history) && history.length) body.history = history.slice(-12)

  let response
  let authState = 'ok'
  try {
    const result = await authorizedFetch(`${API_BASE_URL}/api/v1/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
    })
    response = result.response
    authState = result.authState
  } catch (error) {
    console.error('Advisor Chat Error:', error?.name || 'network')
    const networkError = new Error('Could not reach the Disease Advisor. Check your connection and try again.')
    networkError.code = 'CHAT_NETWORK'
    throw networkError
  }

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = typeof payload?.detail === 'string' ? payload.detail : ''
    const error = new Error(detail || `The Disease Advisor could not answer (HTTP ${response.status}). Please try again.`)
    if (response.status === 401 || authState === 'unauthenticated') {
      error.code = 'SESSION_EXPIRED'
      error.message = 'Your session has expired. Please sign in again to use the Disease Advisor.'
    } else if (response.status === 429) {
      error.code = 'CHAT_RATE_LIMIT'
      error.message = detail || 'Too many messages in a short time. Please wait a moment and try again.'
      const retryAfter = Number(response.headers?.get?.('Retry-After'))
      error.retryAfter = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null
    } else if (response.status === 503) {
      error.code = 'CHAT_BUSY'
      error.message = detail || 'The Disease Advisor is busy right now. Please try again later.'
    } else if (response.status === 422) {
      error.code = 'CHAT_INVALID'
      error.message = detail || 'Please check your question and try again.'
    } else {
      error.code = 'CHAT_ERROR'
    }
    throw error
  }

  const answer = typeof payload?.answer === 'string' ? payload.answer.trim() : ''
  if (!answer) {
    const emptyError = new Error('The Disease Advisor returned an empty answer. Please try again.')
    emptyError.code = 'CHAT_ERROR'
    throw emptyError
  }

  return {
    answer,
    sources: Array.isArray(payload.sources)
      ? payload.sources.filter((s) => s && typeof s.title === 'string' && typeof s.url === 'string')
      : [],
    usedPrediction: payload.used_prediction === true,
  }
}

/**
 * Normalise a /predict response into a flat detection list.
 *
 * The checkpoint is a classifier, so it yields no bounding boxes (`bbox` stays
 * null). `detected: false` means the model abstained, which returns an empty
 * list so the UI reports "no confident detection" instead of naming a disease.
 * A detection model's `detections: [{ class, confidence, bbox }]` is passed
 * through unchanged.
 */
export const normalizePrediction = (raw) => {
  if (!raw || typeof raw !== 'object') return []

  const data = raw.data && typeof raw.data === 'object' ? raw.data : null

  // Shape 1: object-detection endpoint with bounding boxes.
  const det = Array.isArray(raw.detections) ? raw.detections : null

  // Shape 2: classification result from the local FastAPI endpoint.
  const local = data && data.disease && data.detected !== false
    ? [{
        name: data.class_name || `${data.crop}___${data.disease}`,
        confidence: (Number(data.confidence) || 0) / 100,
        is_healthy: Boolean(data.is_healthy),
      }]
    : null

  const entries = det || local || []

  return entries
    .map((d, i) => {
      const label = typeof d.name === 'string' ? d.name
        : typeof d.class === 'string' ? d.class
        : 'Unknown'
      // A confidence above 1 is a percentage, not a probability.
      const conf = Math.min(Math.max(Number(d.confidence) || 0, 0), 100)
      const confidence = conf > 1 ? conf / 100 : conf
      const healthy = Boolean(d.is_healthy) || /healthy/i.test(label)
      return {
        id: `ai-${i}`,
        label,
        className: label,
        confidence,
        // Severity tier derived from confidence (the backend has no such field).
        severity: healthy ? 'healthy' : confidence >= 0.6 ? 'high' : confidence >= 0.35 ? 'medium' : 'low',
        bbox: Array.isArray(d.bbox) && d.bbox.length === 4 ? d.bbox.map(Number) : null,
      }
    })
    .filter(d => Number.isFinite(d.confidence))
}
