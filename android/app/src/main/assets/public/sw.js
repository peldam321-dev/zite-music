// Zite PWA Service Worker — zero-white-screen shell + zero-lag HD artwork cache
const SHELL_CACHE = 'zite-shell-v5'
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
    ART_HOSTS.some(
      (h) =>
        url.hostname === h ||
        url.hostname.endsWith('.audiusindex.org') ||
        url.hostname.endsWith('.open-audio-validator.com') ||
        url.hostname.endsWith('.theblueprint.xyz') ||
        url.hostname.endsWith('.figment.io'),
    ) && /\.(jpg|jpeg|png|webp)(\?|$)/i.test(url.pathname)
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

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(['/']).catch(() => {})),
  )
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
          return cached || new Response('', { status: 404 })
        }
      }),
    )
    return
  }

  // Only handle same-origin HTML navigation requests — never intercept JS/CSS chunks with index.html
  if (url.origin !== self.location.origin || req.mode !== 'navigate') return

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone()
          void caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy))
        }
        return res
      })
      .catch(async () => {
        const cached = await caches.match('/')
        if (cached) return cached
        return new Response(
          '<!doctype html><html><body style="margin:0;background:#000;color:#fff;font-family:sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center"><div><h2 style="color:#00e65a">Zite</h2><p>Reconnecting…</p><button onclick="location.reload()" style="padding:10px 22px;border-radius:999px;border:0;background:#00e65a;color:#03150a;font-weight:700">Retry</button></div></body></html>',
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        )
      }),
  )
})
