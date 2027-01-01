// Production-hardening tests: Sentry scrubber, backend pre-warm probe.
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
const obs = await import('../src/services/observability.js')
const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  store.clear()
  api.clearAuthToken()
})

// ---------- observability scrubber ----------

test('scrubSentryEvent removes auth headers, bodies and message text', () => {
  const event = {
    request: {
      url: 'https://api.example.com/api/v1/chat',
      headers: {
        authorization: 'Bearer jwt',
        cookie: 'session=abc',
        'content-type': 'application/json',
      },
      data: { message: 'which pesticide?' },
    },
    extra: { password: 'x', token: 'y', count: 2 },
    contexts: { chat: { message: 'hello', lang: 'en' } },
    user: { id: 'u1', email: 'a@b.c' },
  }
  const out = obs.scrubSentryEvent(event)
  assert.equal(out.request.headers.authorization, '[Filtered]')
  assert.equal(out.request.headers.cookie, '[Filtered]')
  assert.equal(out.request.headers['content-type'], 'application/json')
  assert.equal(out.request.data, undefined)
  assert.equal(out.extra.password, '[Filtered]')
  assert.equal(out.extra.token, '[Filtered]')
  assert.equal(out.extra.count, 2)
  assert.equal(out.contexts.chat.message, '[Filtered]')
  assert.equal(out.contexts.chat.lang, 'en')
  assert.deepEqual(out.user, { id: 'u1' })
})

test('initSentry is a no-op without a DSN', async () => {
  assert.equal(await obs.initSentry(), false)
})

// ---------- prewarmBackend ----------

test('prewarmBackend fires one unauthenticated /health probe', async () => {
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init })
    return { ok: true }
  }
  api.prewarmBackend()
  api.prewarmBackend() // second call must be a no-op
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(calls.length, 1)
  assert.match(calls[0].url, /\/health$/)
  assert.equal(calls[0].init.cache, 'no-store')
  assert.equal(calls[0].init.headers, undefined) // no auth, no data sent
})

test('prewarmBackend ignores probe failures', async () => {
  // prewarmStarted is module state — reset modules for a fresh instance.
  const fresh = await import(`../src/services/api.js?fresh=${Date.now()}`)
  globalThis.fetch = async () => { throw new Error('offline') }
  fresh.prewarmBackend()
  await new Promise((r) => setTimeout(r, 10))
  // Reaching here without an unhandled rejection is the assertion.
})
