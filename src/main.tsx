import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { initNativeShell } from './native'

initNativeShell()

// Lock desktop OS (Windows, macOS, Linux, Electron) to Desktop UI even when window is narrowed
if (typeof navigator !== 'undefined' && typeof document !== 'undefined') {
  const ua = navigator.userAgent.toLowerCase()
  const isMobileUA =
    /android|iphone|ipad|ipod|mobile/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  if (!isMobileUA) {
    document.documentElement.classList.add('is-desktop-os')
  }
}

// Automatically recover if a cached PWA tries to load an outdated JS chunk after a fresh deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  const key = 'zite.chunk.reloaded'
  try {
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, '1')
      window.location.reload()
    }
  } catch {
    window.location.reload()
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore registration errors on unsupported environments
    })
  })
}
