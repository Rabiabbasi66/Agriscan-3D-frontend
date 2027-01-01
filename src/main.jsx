import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Self-hosted fonts (fontsource): same-origin woff2 files bundled by Vite,
// replacing the render-blocking Google Fonts CSS + cross-origin font chain.
// Latin subset only — the UI is English, so cyrillic/devanagari/etc. subsets
// would ship dead weight.
import '@fontsource/rajdhani/latin-400.css'
import '@fontsource/rajdhani/latin-500.css'
import '@fontsource/rajdhani/latin-600.css'
import '@fontsource/rajdhani/latin-700.css'
import '@fontsource/dm-sans/latin-300.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-600.css'
// Urdu-capable font for the Disease Advisor's Urdu mode (Noto Naskh Arabic
// covers the Arabic-script ranges Urdu uses; latin subset not needed).
import '@fontsource/noto-naskh-arabic/arabic-400.css'
import '@fontsource/noto-naskh-arabic/arabic-700.css'
import { ThemeProvider } from './context/ThemeContext'
import ForgotPasswordPage from './components/ForgotPasswordPage'
import ResetPasswordPage from './components/ResetPasswordPage'
import ServerWakeBanner from './components/ServerWakeBanner'
import { initSentry } from './services/observability'
import { prewarmBackend } from './services/api'

// Error monitoring is a no-op unless VITE_SENTRY_DSN is configured.
initSentry()
// Start waking the scale-to-zero backend as early as possible.
prewarmBackend()

// GLB downloads start at module init in App.jsx (the loading screen waits for
// them), so they overlap React's first render and the scene reuses them.

// The app has no router: the two password-reset paths are served the same
// index.html (see vercel.json rewrite) and rendered standalone here.
const pathname = window.location.pathname.replace(/\/+$/, '') || '/'
const page = pathname === '/forgot-password'
  ? <ForgotPasswordPage />
  : pathname === '/reset-password'
    ? <ResetPasswordPage />
    : <App />

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      {page}
      <ServerWakeBanner />
    </ThemeProvider>
  </React.StrictMode>,
)
