// Sentry error monitoring — initialised only when VITE_SENTRY_DSN is set.
// Kept free of JSX and of a static @sentry/react import (dynamic import in
// initSentry) so it can be unit-tested under plain node --test.

const SENSITIVE_KEY = /pass(word|wd)?|token|secret|api[_-]?key|authorization|cookie|credential|message|messages|prompt|content|body/i
const SENSITIVE_HEADER = /authorization|cookie|set-cookie|x-api-key/i
const SCRUBBED = '[Filtered]'

const scrubValue = (value) => {
  if (Array.isArray(value)) return value.map(scrubValue)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SENSITIVE_KEY.test(k) ? SCRUBBED : scrubValue(v),
      ]),
    )
  }
  return value
}

/**
 * beforeSend hook: strip credentials, request bodies and message text.
 * sendDefaultPii is disabled at init, so no IPs/cookies are attached anyway.
 */
export const scrubSentryEvent = (event) => {
  const request = event.request
  if (request && typeof request === 'object') {
    if (request.headers && typeof request.headers === 'object') {
      request.headers = Object.fromEntries(
        Object.entries(request.headers).map(([k, v]) => [
          k,
          SENSITIVE_HEADER.test(k) ? SCRUBBED : v,
        ]),
      )
    }
    delete request.data
    delete request.body
  }
  for (const key of ['extra', 'contexts']) {
    if (event[key] && typeof event[key] === 'object') event[key] = scrubValue(event[key])
  }
  if (event.user && typeof event.user === 'object') {
    event.user = event.user.id ? { id: event.user.id } : {}
  }
  return event
}

/**
 * Init Sentry when a DSN is configured. Returns a promise resolving to true
 * when active. Never throws — monitoring must not break the app.
 */
export const initSentry = async () => {
  const env = import.meta.env || {}
  const dsn = (env.VITE_SENTRY_DSN || '').trim()
  if (!dsn) return false
  try {
    const Sentry = await import('@sentry/react')
    Sentry.init({
      dsn,
      environment: env.MODE || 'production',
      sendDefaultPii: false,
      tracesSampleRate: 0.1,
      beforeSend: scrubSentryEvent,
    })
    return true
  } catch {
    return false
  }
}
