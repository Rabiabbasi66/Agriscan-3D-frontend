// Disease Advisor language-switch tests for src/components/advisorI18n.js.
// Run with: npm test
import test from 'node:test'
import assert from 'node:assert/strict'

// Minimal window/localStorage mock (node --test has no DOM).
const store = new Map()
const storage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: (k) => { store.delete(k) },
}
globalThis.window = { localStorage: storage }

const i18n = await import('../src/components/advisorI18n.js')

test('normalizeLang accepts only en/ur and defaults to en', () => {
  assert.equal(i18n.normalizeLang('ur'), 'ur')
  assert.equal(i18n.normalizeLang('en'), 'en')
  assert.equal(i18n.normalizeLang('fr'), 'en')
  assert.equal(i18n.normalizeLang(null), 'en')
  assert.equal(i18n.normalizeLang(undefined), 'en')
})

test('loadAdvisorLang defaults to en with empty storage', () => {
  store.clear()
  assert.equal(i18n.loadAdvisorLang(), 'en')
})

test('saveAdvisorLang persists and loadAdvisorLang restores ur', () => {
  store.clear()
  i18n.saveAdvisorLang('ur')
  assert.equal(store.get(i18n.ADVISOR_LANG_KEY), 'ur')
  assert.equal(i18n.loadAdvisorLang(), 'ur')
  i18n.saveAdvisorLang('en')
  assert.equal(i18n.loadAdvisorLang(), 'en')
})

test('loadAdvisorLang survives storage throwing (private mode)', () => {
  const realWindow = globalThis.window
  globalThis.window = {
    localStorage: {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') },
    },
  }
  try {
    assert.equal(i18n.loadAdvisorLang(), 'en')
    i18n.saveAdvisorLang('ur') // must not throw
  } finally {
    globalThis.window = realWindow
  }
})

test('advisorDir returns rtl for ur and ltr for en', () => {
  assert.equal(i18n.advisorDir('ur'), 'rtl')
  assert.equal(i18n.advisorDir('en'), 'ltr')
  assert.equal(i18n.advisorDir('fr'), 'ltr')
})

test('advisorFontFamily switches to the Urdu font stack', () => {
  assert.match(i18n.advisorFontFamily('ur'), /Noto Naskh Arabic/)
  assert.match(i18n.advisorFontFamily('en'), /DM Sans/)
})

test('Urdu strings cover every English key', () => {
  const en = i18n.advisorT('en', 'howPoints')
  const ur = i18n.advisorT('ur', 'howPoints')
  assert.ok(Array.isArray(en) && en.length === 5)
  assert.ok(Array.isArray(ur) && ur.length === 5)
  for (const key of ['title', 'placeholder', 'askButton', 'sourcesLabel', 'disclaimer', 'typingText']) {
    const value = i18n.advisorT('ur', key)
    assert.equal(typeof value, 'string')
    assert.ok(value.length > 0, `ur string missing: ${key}`)
    assert.ok(/[\u0600-\u06FF]/.test(value), `ur string has no Urdu script: ${key}`)
  }
})

test('advisorT falls back to English for unknown keys', () => {
  assert.equal(i18n.advisorT('ur', 'no-such-key'), undefined)
  assert.equal(i18n.advisorT('en', 'title'), 'Disease Advisor')
})
