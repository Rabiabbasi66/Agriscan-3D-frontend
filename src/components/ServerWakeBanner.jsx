// Fixed bottom banner shown while a cold Modal backend is waking up.
// Listens for 'agriscan:server-waking' / 'agriscan:server-ready' events that
// api.js emits for slow first requests. Bilingual: follows the advisor's
// stored language preference (agriscan.advisor.lang).
import React, { useEffect, useState } from 'react'
import { ADVISOR_LANG_KEY } from './advisorI18n'

const COPY = {
  en: {
    waking: 'Waking up the server, please wait…',
    ready: 'Server is awake — you can continue.',
  },
  ur: {
    waking: 'سرور جاگ رہا ہے، براہ کرم انتظار کریں…',
    ready: 'سرور تیار ہے — آپ جاری رکھ سکتے ہیں۔',
  },
}

const readLang = () => {
  try {
    return window.localStorage.getItem(ADVISOR_LANG_KEY) === 'ur' ? 'ur' : 'en'
  } catch {
    return 'en'
  }
}

export default function ServerWakeBanner() {
  const [state, setState] = useState(null) // 'waking' | 'ready' | null

  useEffect(() => {
    let readyTimer = null
    const onWaking = () => {
      setState('waking')
      // Safety: never leave the banner stuck if the ready event is missed.
      clearTimeout(readyTimer)
      readyTimer = setTimeout(() => setState((s) => (s === 'waking' ? null : s)), 90000)
    }
    const onReady = () => {
      setState('ready')
      clearTimeout(readyTimer)
      readyTimer = setTimeout(() => setState(null), 4000)
    }
    window.addEventListener('agriscan:server-waking', onWaking)
    window.addEventListener('agriscan:server-ready', onReady)
    return () => {
      clearTimeout(readyTimer)
      window.removeEventListener('agriscan:server-waking', onWaking)
      window.removeEventListener('agriscan:server-ready', onReady)
    }
  }, [])

  if (!state) return null
  const lang = readLang()
  const isWaking = state === 'waking'

  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: '20px',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        padding: '10px 18px',
        borderRadius: '10px',
        fontSize: '13px',
        fontWeight: 600,
        letterSpacing: '0.02em',
        color: 'var(--primary-foreground, #fff)',
        background: isWaking ? 'var(--primary, #16a34a)' : 'var(--foreground, #1f2937)',
        boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
        maxWidth: 'min(92vw, 480px)',
        textAlign: 'center',
        pointerEvents: 'none',
      }}
    >
      {isWaking ? COPY[lang].waking : COPY[lang].ready}
    </div>
  )
}
