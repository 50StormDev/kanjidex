const CACHE_NAME = 'makidex-shell-v2'
const PRECACHE_URLS = ['/']
const SHELL_PATHS = new Set(['/', '/index.html', '/manifest.webmanifest', '/app-icon.svg'])

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request)
          if (response.ok) {
            await caches.open(CACHE_NAME).then((cache) => cache.put('/', response.clone()))
          }
          return response
        } catch {
          return (await caches.match('/', { ignoreVary: true })) || Response.error()
        }
      })(),
    )
    return
  }

  if (!SHELL_PATHS.has(url.pathname) && !url.pathname.startsWith('/assets/')) return
  event.respondWith(
    (async () => {
      const cached = await caches.match(url.href, { ignoreVary: true })
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok) {
        await caches.open(CACHE_NAME).then((cache) => cache.put(request, response.clone()))
      }
      return response
    })(),
  )
})
