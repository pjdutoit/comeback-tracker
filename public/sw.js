// Minimal offline support: cache the app shell. Data is cached by the app itself (localStorage).
const CACHE = 'comeback-v1'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Never cache GitHub API calls (private data) here.
  if (e.request.method !== 'GET' || url.hostname === 'api.github.com') return
  // Network first, fall back to cache.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok && (url.origin === self.location.origin || url.hostname.includes('fonts.g'))) {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy))
        }
        return res
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  )
})
