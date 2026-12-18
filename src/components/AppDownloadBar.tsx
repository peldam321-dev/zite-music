import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Download, Share, X } from 'lucide-react'
import { ZiteMark } from './ZiteBrand'

type PlatformId = 'android' | 'ios' | 'windows' | 'macos'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const AUTO_DISMISS_KEY = 'zite.autodl.dismissed.v2'

function detectPlatform(): PlatformId | null {
  if (typeof navigator === 'undefined') return null
  const ua = navigator.userAgent.toLowerCase()
  if (/android/.test(ua)) return 'android'
  if (/iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/win/.test(ua)) return 'windows'
  if (/mac/.test(ua)) return 'macos'
  return null
}

function isRunningInstalled(): boolean {
  if (typeof window === 'undefined') return false
  if (Capacitor.isNativePlatform()) return true
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true
  if ((navigator as { standalone?: boolean }).standalone === true) return true
  if (/electron/i.test(navigator.userAgent)) return true
  return false
}

function startFileDownload(url: string) {
  const link = document.createElement('a')
  link.href = url
  link.rel = 'noopener noreferrer'
  link.download = ''
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function AndroidGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.523 15.341a.9.9 0 1 1-.001-1.8.9.9 0 0 1 .001 1.8m-11.046 0a.9.9 0 1 1-.001-1.8.9.9 0 0 1 .001 1.8m11.405-6.02 1.997-3.459a.416.416 0 1 0-.72-.416l-2.022 3.503a12.14 12.14 0 0 0-10.274 0L4.84 5.446a.416.416 0 0 0-.72.416l1.998 3.459C2.688 11.186.343 14.658 0 18.761h24c-.344-4.103-2.688-7.575-6.118-9.44" />
    </svg>
  )
}

function AppleGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.33c.68-.82 1.13-1.97 1.01-3.11-.97.04-2.15.65-2.85 1.47-.62.72-1.17 1.89-1.02 3.01 1.09.08 2.19-.55 2.86-1.37" />
    </svg>
  )
}

function WindowsGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2 3.5 11 2.2v9.2H2V3.5zm10.2-1.5L22 .5v10.9h-9.8V2zM2 12.6h9v9.2L2 20.5v-7.9zm10.2 0H22v10.9l-9.8-1.5v-9.4z" />
    </svg>
  )
}

const PLATFORMS: Array<{ id: PlatformId; label: string; deviceName: string; sub: string; fileName: string }> = [
  { id: 'android', label: 'Android', deviceName: 'Android', sub: 'APK / App', fileName: 'Zite-Android.apk' },
  { id: 'ios', label: 'iOS', deviceName: 'iPhone & iPad', sub: 'iPhone & iPad', fileName: 'Zite for iOS' },
  { id: 'windows', label: 'Windows', deviceName: 'Windows', sub: 'Desktop App', fileName: 'Zite-Windows-Setup.exe' },
  { id: 'macos', label: 'macOS', deviceName: 'Mac', sub: 'Mac App', fileName: 'Zite-macOS.dmg' },
]

export default function AppDownloadBar() {
  const [detected] = useState<PlatformId | null>(() => detectPlatform())
  const [installed] = useState<boolean>(() => isRunningInstalled())
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [showBanner, setShowBanner] = useState(false)
  const [downloading, setDownloading] = useState<{ platform: PlatformId; directUrl: string | null } | null>(null)
  const [justInstalled, setJustInstalled] = useState(false)

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault()
      setDeferredPrompt(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setJustInstalled(true)
      setDeferredPrompt(null)
      setShowBanner(false)
      setDownloading(null)
    }
    window.addEventListener('beforeinstallprompt', handler)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', handler)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  // Show sleek, subtle bottom download bar for detected device (once per browser session)
  useEffect(() => {
    if (installed || justInstalled || !detected) return
    try {
      if (window.sessionStorage.getItem(AUTO_DISMISS_KEY) === '1') return
    } catch {
      // ignore
    }
    const timer = window.setTimeout(() => setShowBanner(true), 900)
    return () => window.clearTimeout(timer)
  }, [detected, installed, justInstalled])

  if (installed || justInstalled) return null

  const dismissBanner = () => {
    setShowBanner(false)
    try {
      window.sessionStorage.setItem(AUTO_DISMISS_KEY, '1')
    } catch {
      // ignore
    }
  }

  const triggerInstallPrompt = async (): Promise<boolean> => {
    if (!deferredPrompt) return false
    await deferredPrompt.prompt()
    const choice = await deferredPrompt.userChoice
    if (choice.outcome === 'accepted') {
      setJustInstalled(true)
      setShowBanner(false)
      setDownloading(null)
    }
    setDeferredPrompt(null)
    return true
  }

  const handleDownload = async (id: PlatformId) => {
    dismissBanner()

    // Check if the live GitHub Release installer is published on /api/download
    try {
      const res = await fetch(`/api/download?platform=${id}&check=1`)
      if (res.ok) {
        const data = (await res.json()) as { available?: boolean; url?: string | null }
        if (data.available && data.url) {
          startFileDownload(data.url)
          setDownloading({ platform: id, directUrl: data.url })
          return
        }
      }
    } catch {
      // fall through to native browser install
    }

    // If native browser 1-click install prompt is available (Chrome/Edge on Android, Windows, macOS)
    if (id !== 'ios' && deferredPrompt) {
      await triggerInstallPrompt()
      return
    }

    // Show clean, minimal download status box with direct retry / iOS Add-to-Home action
    setDownloading({ platform: id, directUrl: null })
  }

  const renderIcon = (id: PlatformId) => {
    if (id === 'android') return <AndroidGlyph />
    if (id === 'ios' || id === 'macos') return <AppleGlyph />
    return <WindowsGlyph />
  }

  const detectedInfo = detected ? PLATFORMS.find((p) => p.id === detected) ?? null : null
  const activeInfo = downloading ? PLATFORMS.find((p) => p.id === downloading.platform) ?? null : null

  return (
    <>
      <div className="sz-apps" aria-label="Get Zite on your device">
        <span className="sz-apps-label">Get the Zite App</span>
        <div className="sz-apps-row">
          {PLATFORMS.map((p) => {
            const isCurrent = detected === p.id
            return (
              <button
                key={p.id}
                type="button"
                className={`sz-app-pill ${isCurrent ? 'is-current' : ''}`}
                onClick={() => void handleDownload(p.id)}
              >
                <span className="sz-app-icon">{renderIcon(p.id)}</span>
                <span className="sz-app-text">
                  <strong>{p.label}</strong>
                  <small>{p.sub}</small>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Subtle, non-AI floating app install bar for detected device */}
      {showBanner && detected && detectedInfo && !downloading && (
        <div className="sz-dl-toast" role="region" aria-label={`Get Zite for ${detectedInfo.deviceName}`}>
          <div className="sz-dl-toast-left">
            <span className="sz-dl-toast-logo" aria-hidden="true">
              <ZiteMark className="sz-dl-toast-mark" />
            </span>
            <div className="sz-dl-toast-copy">
              <strong>Zite for {detectedInfo.deviceName}</strong>
              <small>Stream faster with the native app</small>
            </div>
          </div>
          <div className="sz-dl-toast-actions">
            <button type="button" className="sz-dl-toast-btn" onClick={() => void handleDownload(detected)}>
              <Download size={14} /> Download
            </button>
            <button type="button" className="sz-dl-toast-close" onClick={dismissBanner} aria-label="Dismiss">
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Clean Spotify-style download status box ("If your download didn't start, click here") */}
      {downloading && activeInfo && (
        <div
          className="sz-dl-modal-scrim"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sz-dl-status-title"
          onClick={() => setDownloading(null)}
        >
          <div className="sz-dl-modal" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="sz-dl-toast-close sz-dl-modal-x"
              onClick={() => setDownloading(null)}
              aria-label="Close"
            >
              <X size={16} />
            </button>

            <div className="sz-dl-modal-head">
              <span className="sz-dl-toast-logo" aria-hidden="true">
                <ZiteMark className="sz-dl-toast-mark" />
              </span>
              <div>
                <h3 id="sz-dl-status-title">
                  {downloading.directUrl
                    ? `Downloading Zite for ${activeInfo.label}`
                    : `Install Zite on ${activeInfo.deviceName}`}
                </h3>
                <p>
                  {downloading.directUrl ? (
                    <>
                      Your installer (<code>{activeInfo.fileName}</code>) is downloading. If it doesn’t start automatically,{' '}
                      <a
                        className="sz-dl-retry"
                        href={downloading.directUrl}
                        download
                        rel="noopener noreferrer"
                      >
                        click here
                      </a>
                      .
                    </>
                  ) : downloading.platform === 'ios' ? (
                    <>
                      On iPhone &amp; iPad, tap <Share size={13} className="sz-inline-ico" /> <strong>Share</strong> in Safari and choose <strong>Add to Home Screen</strong>.
                    </>
                  ) : (
                    <>
                      Use your browser’s <strong>Install app</strong> button in the address bar, or{' '}
                      <button
                        type="button"
                        className="sz-dl-retry-btn"
                        onClick={() => {
                          if (deferredPrompt) void triggerInstallPrompt()
                          else window.open(`/api/download?platform=${downloading.platform}`, '_blank', 'noopener,noreferrer')
                        }}
                      >
                        click here to retry download
                      </button>
                      .
                    </>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
