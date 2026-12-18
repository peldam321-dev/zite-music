import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/ErrorBoundary'
import { initNativeShell } from './native'

initNativeShell()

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
