import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Localhost only: a network-exposed dev server can be reached by other
    // devices and has had remote-code-execution advisories in Vite.
    host: '127.0.0.1',
    // The repo root also contains the Python backend (~39k files in
    // backend/venv plus ~54k dataset images). Watching all of it stalls the
    // dev server: chokidar crawls the tree on startup and keeps the Node event
    // loop busy, so the first page request is never answered and the browser
    // sits on a blank "loading" screen indefinitely. Only frontend sources
    // need watching.
    watch: {
      ignored: [
        '**/backend/**',
        '**/dist/**',
        '**/hf-space/**',
        '**/.freebuff/**',
      ],
    },
  },
  build: {
    // Vite 8 uses Rolldown. The old Rollup manualChunks object is gone.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-vendor', test: /node_modules[\\/]three[\\/]/ },
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
})
