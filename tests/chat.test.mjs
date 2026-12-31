// Disease Advisor client tests for src/services/api.js (no extra dependencies).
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
  store.clear()
  api.clearAuthToken()
})

const jsonResponse = (status, body, headers = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name) => headers[name] ?? headers[name.toLowerCase()] ?? null },
  json: async () => body,
})

test('chatWithAdvisor posts message, prediction_id and history with the JWT', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  let seen = null
  globalThis.fetch = async (url, init = {}) => {
    seen = { url: String(url), method: init.method, auth: init.headers?.Authorization, body: JSON.parse(init.body) }
    return jsonResponse(200, {
      answer: 'Early blight is a fungal disease.',
      sources: [{ title: 'Early Blight / Tomato', url: 'https://ipm.ucanr.edu/agriculture/tomato/early-blight/' }, { bad: true }],
      used_prediction: true,
    })
  }

  const result = await api.chatWithAdvisor({
    message: 'What is early blight?',
    predictionId: '64b7f1c2a3b4c5d6e7f80912',
    history: [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }],
  })

  assert.equal(seen.url.endsWith('/api/v1/chat'), true)
  assert.equal(seen.method, 'POST')
  assert.equal(seen.auth, 'Bearer access-1')
  assert.equal(seen.body.message, 'What is early blight?')
  assert.equal(seen.body.prediction_id, '64b7f1c2a3b4c5d6e7f80912')
  assert.deepEqual(seen.body.history, [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }])
  assert.equal(result.answer, 'Early blight is a fungal disease.')
  assert.deepEqual(result.sources, [{ title: 'Early Blight / Tomato', url: 'https://ipm.ucanr.edu/agriculture/tomato/early-blight/' }])
  assert.equal(result.usedPrediction, true)
})

test('chatWithAdvisor omits prediction_id and history when absent', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  let body = null
  globalThis.fetch = async (_url, init = {}) => {
    body = JSON.parse(init.body)
    return jsonResponse(200, { answer: 'ok', sources: [], used_prediction: false })
  }
  const result = await api.chatWithAdvisor({ message: 'hello' })
  assert.deepEqual(body, { message: 'hello', language: 'en' })
  assert.equal(result.usedPrediction, false)
})

test('chatWithAdvisor sends language=ur when requested', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  let body = null
  globalThis.fetch = async (_url, init = {}) => {
    body = JSON.parse(init.body)
    return jsonResponse(200, { answer: 'ok', sources: [], used_prediction: false })
  }
  await api.chatWithAdvisor({ message: 'hello', language: 'ur' })
  assert.equal(body.language, 'ur')
  await api.chatWithAdvisor({ message: 'hello', language: 'klingon' })
  assert.equal(body.language, 'en') // invalid values fall back to English
})

test('429 becomes a CHAT_RATE_LIMIT error with retryAfter seconds', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => jsonResponse(429, {
    detail: 'The Disease Advisor has reached its request limit for now. Please try again later.',
  }, { 'Retry-After': '12' })

  await assert.rejects(
    () => api.chatWithAdvisor({ message: 'hello' }),
    (error) => {
      assert.equal(error.code, 'CHAT_RATE_LIMIT')
      assert.equal(error.retryAfter, 12)
      assert.match(error.message, /request limit/i)
      return true
    },
  )
})

test('503 becomes a CHAT_BUSY error', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => jsonResponse(503, {
    detail: 'The Disease Advisor is busy right now. Please try again in a minute.',
  })

  await assert.rejects(
    () => api.chatWithAdvisor({ message: 'hello' }),
    (error) => {
      assert.equal(error.code, 'CHAT_BUSY')
      assert.match(error.message, /busy/i)
      return true
    },
  )
})

test('401 after a failed refresh becomes SESSION_EXPIRED and clears the session', async () => {
  api.setAuthTokens({ accessToken: 'expired', refreshToken: 'bad-refresh' })
  globalThis.fetch = async (url) => {
    const target = String(url)
    if (target.endsWith('/auth/refresh-token')) return jsonResponse(401, { detail: 'Invalid refresh token' })
    if (target.endsWith('/api/v1/chat')) return jsonResponse(401, { detail: 'Invalid or expired token' })
    throw new Error(`Unexpected request: ${target}`)
  }

  await assert.rejects(
    () => api.chatWithAdvisor({ message: 'hello' }),
    (error) => {
      assert.equal(error.code, 'SESSION_EXPIRED')
      assert.match(error.message, /sign in again/i)
      return true
    },
  )
  assert.equal(api.hasAuthToken(), false)
})

test('network failure becomes a CHAT_NETWORK error', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }

  await assert.rejects(
    () => api.chatWithAdvisor({ message: 'hello' }),
    (error) => {
      assert.equal(error.code, 'CHAT_NETWORK')
      assert.match(error.message, /could not reach/i)
      return true
    },
  )
})

test('an empty answer becomes a CHAT_ERROR', async () => {
  api.setAuthTokens({ accessToken: 'access-1', refreshToken: 'refresh-1' })
  globalThis.fetch = async () => jsonResponse(200, { answer: '  ', sources: [], used_prediction: false })

  await assert.rejects(
    () => api.chatWithAdvisor({ message: 'hello' }),
    (error) => {
      assert.equal(error.code, 'CHAT_ERROR')
      return true
    },
  )
})
