const CACHE = 'lumina-v2'
const ASSETS = ['/', '/manifest.json']

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS))
  )
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return

  const url = new URL(e.request.url)

  // Solo manejamos peticiones del mismo origen y dejamos /api/ siempre en vivo
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return
  }

  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy))
        }
        return res
      })
      .catch(() =>
        caches.match(e.request).then((r) => {
          if (r) return r
          if (e.request.mode === 'navigate') return caches.match('/')
          return new Response('', { status: 503, statusText: 'Offline' })
        })
      )
  )
})