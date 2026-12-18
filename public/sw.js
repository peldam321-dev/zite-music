// Zite PWA Service Worker — standalone WebAPK + zero-lag HD artwork cache
const SHELL_CACHE = 'zite-shell-v3'
const ART_CACHE = 'zite-art-v1'
const MAX_ART_ITEMS = 240

const ART_HOSTS = [
  'creatornode.audius.co',
  'cdn-images.dzcdn.net',
  'is1-ssl.mzstatic.com',
  'images.unsplash.com',
  'audius-discovery-3.altego.net',
  'v.monophonic.digital',
  'ichef.bbci.co.uk',
  'megaphone-images.spotifycdn.com',
  'image.simplecastcdn.com',
]

function isArtworkRequest(url, req) {
  if (req.destination === 'image') return true
  return (
    ART_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith('.audiusindex.org') || url.hostname.endsWith('.open-audio-validator.com') || url.hostname.endsWith('.theblueprint.xyz') || url.hostname.endsWith('.figment.io')) &&
    /\.(jpg|jpeg|png|webp)(\?|$)/i.test(url.pathname)
  )
}

async function trimArtCache() {
  const cache = await caches.open(ART_CACHE)
  const keys = await cache.keys()
  if (keys.length > MAX_ART_ITEMS) {
    const excess = keys.length - MAX_ART_ITEMS
    await Promise.all(keys.slice(0, excess).map((k) => cache.delete(k)))
  }
}

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== ART_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.pathname.startsWith('/api/')) return

  // Cache-first for HD artwork so covers load in 0ms with zero repeat mobile data
  if (isArtworkRequest(url, req)) {
    event.respondWith(
      caches.open(ART_CACHE).then(async (cache) => {
        const cached = await cache.match(req)
        if (cached) return cached
        try {
          const res = await fetch(req)
          if (res && (res.ok || res.type === 'opaque')) {
            void cache.put(req, res.clone()).then(() => trimArtCache())
          }
          return res
        } catch {
          return cached || Response.error()
        }
      }),
    )
    return
  }

  // Same-origin shell: network-first so updates land immediately
  if (url.origin !== self.location.origin) return
  event.respondWith(
    fetch(req).catch(() => caches.match(req).then((cached) => cached || caches.match('/'))),
  )
})
