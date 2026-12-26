// Auth refresh-flow tests for src/services/api.js (no extra dependencies).
// Run with: npm test
import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)) },
  removeItem: (key) => { store.delete(key) },
  clear: () => store.clear(),
}

const api = await import('../src/services/api.js')
const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  delete globalThis.window
  store.clear()
  api.clearAuthToken()
})

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
})

const TOKEN_KEY = 'agriscan.auth.token'
const REFRESH_KEY = 'agriscan.auth.refresh'

test('attaches the access token to authenticated requests', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  const calls = []
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), auth: init.headers?.Authorization })
    return jsonResponse(200, { data: { email: 'user@example.com' } })
  }

  const me = await api.fetchMe()

  assert.equal(me.data.email, 'user@example.com')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].auth, 'Bearer access-1')
})

test('an expired access token refreshes once, retries, and stores the rotated refresh token', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  let refreshCalls = 0
  let meCalls = 0

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      refreshCalls += 1
      assert.equal(init.method, 'POST')
      assert.equal(JSON.parse(init.body).refresh_token, 'refresh-1')
      return jsonResponse(200, { access_token: 'fresh', refresh_token: 'refresh-2', token_type: 'bearer' })
    }
    if (target.endsWith('/auth/me')) {
      meCalls += 1
      return init.headers?.Authorization === 'Bearer fresh'
        ? jsonResponse(200, { data: { email: 'ok@example.com' } })
        : jsonResponse(401, { detail: 'Invalid or expired token' })
    }
    throw new Error(`Unexpected request: ${target}`)
  }

  const me = await api.fetchMe()

  assert.equal(me.data.email, 'ok@example.com')
  assert.equal(refreshCalls, 1)
  assert.equal(meCalls, 2)
  assert.equal(store.get(TOKEN_KEY), 'fresh')
  assert.equal(store.get(REFRESH_KEY), 'refresh-2')
})

test('concurrent 401 responses share one refresh request', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  let refreshCalls = 0

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      refreshCalls += 1
      await new Promise((resolve) => setTimeout(resolve, 10))
      return jsonResponse(200, { access_token: 'fresh', refresh_token: 'refresh-2' })
    }
    if (target.includes('/api/v1/predictions')) {
      if (init.headers?.Authorization !== 'Bearer fresh') return jsonResponse(401, { detail: 'expired' })
      return jsonResponse(200, { data: [], total: 0, page: 1, page_size: 20, total_pages: 0 })
    }
    throw new Error(`Unexpected request: ${target}`)
  }

  const results = await Promise.all([
    api.getPredictions(),
    api.getPredictions(),
    api.getPredictions(),
  ])

  assert.equal(refreshCalls, 1)
  results.forEach((result) => assert.ok(result && Array.isArray(result.data)))
})

test('a 401 that arrives after another refresh uses the new token without refreshing again', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  let refreshCalls = 0
  let predictionCalls = 0

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      refreshCalls += 1
      return jsonResponse(200, { access_token: 'fresh', refresh_token: 'refresh-2' })
    }
    if (target.includes('/api/v1/predictions')) {
      predictionCalls += 1
      // Second original request answers late, after the first refresh finished.
      if (predictionCalls === 2) await new Promise((resolve) => setTimeout(resolve, 25))
      if (init.headers?.Authorization !== 'Bearer fresh') return jsonResponse(401, { detail: 'expired' })
      return jsonResponse(200, { data: [], total: 0, page: 1, page_size: 20, total_pages: 0 })
    }
    throw new Error(`Unexpected request: ${target}`)
  }

  const results = await Promise.all([api.getPredictions(), api.getPredictions()])

  assert.equal(refreshCalls, 1)
  results.forEach((result) => assert.ok(result))
})

test('an invalid refresh token clears the session, fires one event, and never loops', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'bad-refresh' })
  let refreshCalls = 0
  let expiredEvents = 0
  globalThis.window = {
    dispatchEvent: (event) => {
      if (event.type === 'agriscan:session-expired') expiredEvents += 1
      return true
    },
  }

  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      refreshCalls += 1
      return jsonResponse(401, { detail: 'Invalid refresh token' })
    }
    return jsonResponse(401, { detail: 'Invalid or expired token' })
  }

  const me = await api.fetchMe()

  assert.equal(me, null)
  assert.equal(refreshCalls, 1)
  assert.equal(expiredEvents, 1)
  assert.equal(api.hasAuthToken(), false)
  assert.equal(store.has(TOKEN_KEY), false)
  assert.equal(store.has(REFRESH_KEY), false)

  // A later call must not try to refresh again or send a bearer token.
  const seenAuth = []
  globalThis.fetch = async (url, init = {}) => {
    seenAuth.push(init.headers?.Authorization)
    return jsonResponse(401, { detail: 'Invalid or expired token' })
  }
  const after = await api.getPredictions()
  assert.equal(after, null)
  assert.equal(refreshCalls, 1)
  assert.equal(seenAuth.length, 1)
  assert.equal(seenAuth[0], undefined)
})

test('logout during an in-flight refresh does not restore the old session', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  let releaseRefresh
  const refreshGate = new Promise((resolve) => { releaseRefresh = resolve })

  globalThis.fetch = async (url, init = {}) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      await refreshGate
      return jsonResponse(200, { access_token: 'fresh', refresh_token: 'refresh-2' })
    }
    if (init.headers?.Authorization === 'Bearer fresh') return jsonResponse(200, { data: { email: 'x' } })
    return jsonResponse(401, { detail: 'expired' })
  }

  const pending = api.fetchMe()
  await new Promise((resolve) => setTimeout(resolve, 5))
  api.clearAuthToken()
  releaseRefresh()
  const me = await pending

  assert.equal(me, null)
  assert.equal(api.hasAuthToken(), false)
  assert.equal(store.has(TOKEN_KEY), false)
  assert.equal(store.has(REFRESH_KEY), false)
})

test('a transient refresh failure keeps the session for a later retry', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })

  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) return jsonResponse(503, { detail: 'unavailable' })
    return jsonResponse(401, { detail: 'expired' })
  }

  const me = await api.fetchMe()

  assert.equal(me, null)
  assert.equal(api.hasAuthToken(), true)
  assert.equal(store.get(REFRESH_KEY), 'refresh-1')
})

test('fetchSession reports a network failure as transient and keeps the stored session', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => {
    throw new Error('offline')
  }

  const result = await api.fetchSession()

  assert.equal(result.status, 'transient')
  assert.equal(result.user, null)
  assert.equal(api.hasAuthToken(), true)
  assert.equal(store.get(TOKEN_KEY), 'access-1')
  assert.equal(store.get(REFRESH_KEY), 'refresh-1')
})

test('fetchSession reports a temporary refresh failure as transient and keeps tokens', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) return jsonResponse(503, { detail: 'unavailable' })
    return jsonResponse(401, { detail: 'expired' })
  }

  const result = await api.fetchSession()

  assert.equal(result.status, 'transient')
  assert.equal(api.hasAuthToken(), true)
  assert.equal(store.get(REFRESH_KEY), 'refresh-1')
})

test('fetchSession treats a rejected refresh token as unauthenticated and clears tokens', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'bad-refresh' })
  globalThis.window = { dispatchEvent: () => true }
  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) return jsonResponse(401, { detail: 'Invalid refresh token' })
    return jsonResponse(401, { detail: 'expired' })
  }

  const result = await api.fetchSession()

  assert.equal(result.status, 'unauthenticated')
  assert.equal(api.hasAuthToken(), false)
  assert.equal(store.has(TOKEN_KEY), false)
  assert.equal(store.has(REFRESH_KEY), false)
})

test('predictDisease reports a temporary refresh failure as retryable and keeps the session', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'refresh-1' })
  let refreshCalls = 0
  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      refreshCalls += 1
      return jsonResponse(503, { detail: 'unavailable' })
    }
    return jsonResponse(401, { detail: 'expired' })
  }

  const file = new File([new Uint8Array([1, 2, 3])], 'leaf.jpg', { type: 'image/jpeg' })
  await assert.rejects(
    () => api.predictDisease(file),
    (error) => error.code === 'AUTH_TRANSIENT' && /try again/i.test(error.message),
  )

  assert.equal(refreshCalls, 1)
  assert.equal(api.hasAuthToken(), true)
  assert.equal(store.get(REFRESH_KEY), 'refresh-1')
})

test('predictDisease reports an invalid refresh token as an expired session', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'bad-refresh' })
  globalThis.window = { dispatchEvent: () => true }
  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) {
      return jsonResponse(401, { detail: 'Invalid refresh token' })
    }
    return jsonResponse(401, { detail: 'expired' })
  }

  const file = new File([new Uint8Array([1, 2, 3])], 'leaf.jpg', { type: 'image/jpeg' })
  await assert.rejects(
    () => api.predictDisease(file),
    (error) => error.code === 'SESSION_EXPIRED',
  )

  assert.equal(api.hasAuthToken(), false)
  assert.equal(store.has(REFRESH_KEY), false)
})

test('fetchSession treats a 401 with no refresh token as unauthenticated', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: null })
  globalThis.fetch = async () => jsonResponse(401, { detail: 'Invalid or expired token' })

  const result = await api.fetchSession()

  assert.equal(result.status, 'unauthenticated')
})

test('fetchSession treats a server error on /auth/me as transient', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => jsonResponse(500, { detail: 'server error' })

  const result = await api.fetchSession()

  assert.equal(result.status, 'transient')
  assert.equal(api.hasAuthToken(), true)
})

test('logoutSession revokes the refresh token and clears both local tokens', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  let seen = null
  globalThis.fetch = async (url, init = {}) => {
    seen = { url: String(url), method: init.method, body: JSON.parse(init.body) }
    return jsonResponse(200, { success: true, message: 'Logged out' })
  }

  await api.logoutSession()

  assert.ok(seen.url.endsWith('/api/v1/auth/logout'))
  assert.equal(seen.method, 'POST')
  assert.equal(seen.body.refresh_token, 'refresh-1')
  assert.equal(api.hasAuthToken(), false)
  assert.equal(store.has(TOKEN_KEY), false)
  assert.equal(store.has(REFRESH_KEY), false)
})

test('logoutSession clears local tokens even when the network fails and does not call the API without a token', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    throw new Error('offline')
  }
  await api.logoutSession()
  assert.equal(calls, 1)
  assert.equal(api.hasAuthToken(), false)

  await api.logoutSession()
  assert.equal(calls, 1)
})

test('normalizePrediction maps a classifier response and skips abstentions', () => {
  const detected = api.normalizePrediction({
    data: {
      crop: 'Tomato',
      disease: 'Late blight',
      class_name: 'Tomato___Late_blight',
      confidence: 87.5,
      detected: true,
      is_healthy: false,
    },
  })
  assert.equal(detected.length, 1)
  assert.equal(detected[0].confidence, 0.875)
  assert.equal(detected[0].severity, 'high')
  assert.equal(detected[0].bbox, null)

  const abstained = api.normalizePrediction({
    data: { crop: 'Tomato', disease: 'Late blight', confidence: 20, detected: false },
  })
  assert.deepEqual(abstained, [])
})
