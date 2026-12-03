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
import { preloadModels } from './three/modelLoader'
import { ThemeProvider } from './context/ThemeContext'

// Start the GLB downloads during module init so they overlap React's first
// render; modelLoader de-duplicates in-flight requests, so the scene reuses
// these downloads instead of fetching the same models again.
preloadModels(['drone', 'corn', 'leaf'])

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>,
)
