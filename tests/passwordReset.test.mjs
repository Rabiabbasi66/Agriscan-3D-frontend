// Password reset client tests: api calls, URL token scrubbing and the
// client-side mirror of the backend password rules.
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

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
})

// ---------- forgotPassword ----------

test('forgotPassword posts the email and returns the generic body', async () => {
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url, init }
    return jsonResponse(200, { success: true, message: 'If this email is registered, a reset link has been sent' })
  }
  const body = await api.forgotPassword('farmer@agriscan.io')
  assert.equal(body.success, true)
  assert.match(seen.url, /\/api\/v1\/auth\/forgot-password$/)
  assert.equal(seen.init.method, 'POST')
  assert.deepEqual(JSON.parse(seen.init.body), { email: 'farmer@agriscan.io' })
})

test('forgotPassword throws the server detail on failure', async () => {
  globalThis.fetch = async () => jsonResponse(429, { detail: 'Too many requests. Please try again later.' })
  await assert.rejects(() => api.forgotPassword('a@b.io'), /Too many requests/)
})

// ---------- resetPassword ----------

test('resetPassword posts token and new_password, never stores them', async () => {
  let seen
  globalThis.fetch = async (url, init) => {
    seen = { url, init }
    return jsonResponse(200, { success: true, message: 'Password reset successfully.' })
  }
  await api.resetPassword('raw-token-xyz', 'NewPass@123')
  assert.match(seen.url, /\/api\/v1\/auth\/reset-password$/)
  assert.deepEqual(JSON.parse(seen.init.body), { token: 'raw-token-xyz', new_password: 'NewPass@123' })
  // Token must not leak into storage.
  assert.equal(store.size, 0)
})

test('resetPassword surfaces the invalid-link error', async () => {
  globalThis.fetch = async () => jsonResponse(400, { detail: 'This reset link is invalid or has expired. Please request a new one.' })
  await assert.rejects(() => api.resetPassword('bad', 'NewPass@123'), /invalid or has expired/)
})

// ---------- takeResetTokenFromUrl ----------

test('takeResetTokenFromUrl returns the token and scrubs it from the URL', () => {
  const calls = []
  const location = { search: '?token=abc123&utm=x', pathname: '/reset-password', hash: '' }
  const history = { replaceState: (...args) => calls.push(args) }
  const token = api.takeResetTokenFromUrl(location, history)
  assert.equal(token, 'abc123')
  assert.equal(calls.length, 1)
  assert.equal(calls[0][2], '/reset-password?utm=x')
})

test('takeResetTokenFromUrl keeps other params and returns empty without token', () => {
  const calls = []
  const history = { replaceState: (...args) => calls.push(args) }
  const token = api.takeResetTokenFromUrl(
    { search: '?foo=1', pathname: '/reset-password', hash: '#x' },
    history,
  )
  assert.equal(token, '')
  assert.equal(calls.length, 0)
})

// ---------- validateNewPassword (mirrors backend rules) ----------

test('validateNewPassword accepts a compliant password', () => {
  assert.equal(api.validateNewPassword('Strong@123'), null)
})

test('validateNewPassword rejects weak passwords', () => {
  assert.match(api.validateNewPassword(''), /at least 8/)
  assert.match(api.validateNewPassword('short1!'), /at least 8/)
  assert.match(api.validateNewPassword('alllowercase1!'), /uppercase/)
  assert.match(api.validateNewPassword('ALLUPPERCASE1!'), /lowercase/)
  assert.match(api.validateNewPassword('NoDigits@Here'), /digit/)
  assert.match(api.validateNewPassword('NoSpecial123'), /special/)
  assert.match(api.validateNewPassword('a'.repeat(80) + '@1A'), /72 bytes/)
})
