import React, { useEffect, useState } from 'react'
import { useTheme } from '../context/ThemeContext'

const LINKS = [
  { label: 'Overview', href: '#overview' },
  { label: 'Scanner', href: '#image-scanner' },
  { label: 'Advisor', href: '#disease-advisor' },
  { label: 'History', href: '#prediction-history' },
  { label: 'Analytics', href: '#analytics' },
  { label: 'Crops', href: '#supported-crops' },
  { label: 'Team', href: '#team' },
]

export default function Navbar() {
  const { isDark, toggleTheme } = useTheme()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [active, setActive] = useState('#overview')

  useEffect(() => {
    if (!mobileOpen) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false)
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('resize', onResize)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('resize', onResize)
    }
  }, [mobileOpen])

  useEffect(() => {
    const nodes = LINKS
      .map((link) => document.getElementById(link.href.slice(1)))
      .filter(Boolean)
    if (!nodes.length || typeof IntersectionObserver === 'undefined') return undefined
    const visible = new Map()
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.set(entry.target.id, entry.intersectionRatio)
        else visible.delete(entry.target.id)
      })
      let bestId = null
      let bestRatio = -1
      visible.forEach((ratio, id) => {
        if (ratio > bestRatio) {
          bestRatio = ratio
          bestId = id
        }
      })
      if (bestId) setActive(`#${bestId}`)
    }, { rootMargin: '-20% 0px -55% 0px', threshold: [0.15, 0.35, 0.6] })
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])

  const linkClass = (href) => `nav-link${active === href ? ' is-active' : ''}`

  return (
    <>
      {mobileOpen && (
        <button
          type="button"
          className="mobile-drawer-backdrop lg:hidden"
          aria-label="Close navigation menu"
          tabIndex={-1}
          onClick={() => setMobileOpen(false)}
        />
      )}

      <header className="site-header fixed top-0 left-0 right-0 z-50">
        <nav aria-label="Main navigation" className="container-center flex items-center justify-between gap-3" style={{ height: 68 }}>
          <a href="#overview" className="brand-link shrink-0" aria-label="AgriScan 3D home">
            <span className="brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 21c4-3 7-7 7-11a7 7 0 1 0-14 0c0 4 3 8 7 11z" />
                <path d="M12 11V3" />
              </svg>
            </span>
            <span className="brand-name font-display">
              AGRI<span className="brand-name-accent">SCAN</span>
              <span className="brand-name-3d">3D</span>
            </span>
          </a>

          <div className="hidden lg:flex items-center gap-1">
            {LINKS.map((link) => (
              <a key={link.href} href={link.href} className={linkClass(link.href)} aria-current={active === link.href ? 'true' : undefined}>
                {link.label}
              </a>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="nav-field-live hidden lg:inline-flex" title="WebGL scene status is shown in the field view">
              <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#55A65A' }} />
              FIELD LIVE
            </span>
            <button
              onClick={toggleTheme}
              className="nav-icon-btn"
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="5" />
                  <line x1="12" y1="1" x2="12" y2="3" />
                  <line x1="12" y1="21" x2="12" y2="23" />
                  <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                  <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                  <line x1="1" y1="12" x2="3" y2="12" />
                  <line x1="21" y1="12" x2="23" y2="12" />
                  <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                  <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <a href="#image-scanner" className="nav-scan hidden sm:inline-flex">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              SCAN NOW
            </a>

            <button
              onClick={() => setMobileOpen(v => !v)}
              className="nav-icon-btn nav-menu-btn lg:hidden"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="mobile-menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                {mobileOpen ? (
                  <>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </>
                ) : (
                  <>
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <line x1="3" y1="18" x2="21" y2="18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </nav>

        {mobileOpen && (
          <div id="mobile-menu" className="mobile-drawer lg:hidden animate-slide-down">
            <span className="mobile-drawer-label">Navigate</span>
            {LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={linkClass(link.href)}
                aria-current={active === link.href ? 'true' : undefined}
              >
                {link.label}
              </a>
            ))}
            <a
              href="#image-scanner"
              onClick={() => setMobileOpen(false)}
              className="nav-scan"
              style={{ marginTop: 12, justifyContent: 'center' }}
            >
              START AI CROP SCAN
            </a>
          </div>
        )}
      </header>
    </>
  )
}
