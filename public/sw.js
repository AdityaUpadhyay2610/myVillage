const APP_CACHE = 'basudewa-app-v2'
const TILE_CACHE = 'basudewa-tiles-v2'

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/data/landmarks.json',
  '/data/village.json',
  '/data/people.json',
  '/data/contact.json',
  '/images/person-placeholder.svg',
  '/images/sample-fields.svg',
  '/images/sample-road.svg',
  '/images/sample-school.svg',
  '/images/sample-temple.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== TILE_CACHE)
          .map((key) => caches.delete(key)),
      ),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)

  // Cache-first for Esri satellite tiles (works offline after viewing or Save Offline)
  if (url.hostname.includes('arcgisonline.com') && url.pathname.includes('/tile/')) {
    event.respondWith(
      caches.open(TILE_CACHE).then(async (cache) => {
        const cached = await cache.match(request)
        if (cached) return cached
        try {
          const response = await fetch(request)
          if (response.ok) {
            cache.put(request, response.clone())
          }
          return response
        } catch {
          return cached || new Response('', { status: 503, statusText: 'Offline' })
        }
      }),
    )
    return
  }

  // Network-first with cache fallback for same-origin JSON data & navigation
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && (url.pathname.startsWith('/data/') || url.pathname.startsWith('/assets/') || request.mode === 'navigate')) {
            const copy = response.clone()
            caches.open(APP_CACHE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(async () => {
          const cached = await caches.match(request)
          if (cached) return cached
          if (request.mode === 'navigate') {
            return (await caches.match('/index.html')) || Response.error()
          }
          return Response.error()
        }),
    )
  }
})
