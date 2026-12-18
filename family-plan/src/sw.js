/* Service worker: keeps the whole app on the phone so it opens with no signal. Built by vite.config.ts. */
const VERSION = '__VERSION__'
const CACHE = 'bozel-' + VERSION
const PRECACHE = __PRECACHE__

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bozel-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || url.pathname === '/seed.enc') return
  if (req.mode === 'navigate') {
    // App shell first: instant and works offline. A fresh copy is fetched for next time.
    e.respondWith(
      caches.match('/', { ignoreSearch: true, ignoreVary: true }).then((hit) => {
        const fresh = fetch('/', { cache: 'no-store' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)) } return res })
        if (hit) { fresh.catch(() => {}); return hit }
        return fresh
      }),
    )
    return
  }
  // Built files, photos and icons: from the phone first. Vary is ignored because script tags and
  // the install step ask for the same file with different request modes.
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && /^\/(assets|photos|icons)\//.test(url.pathname)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
      return res
    })),
  )
})
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch (_) { d = { title: 'Family Plan', body: e.data ? e.data.text() : '' } }
  e.waitUntil(self.registration.showNotification(d.title || 'Family Plan', { body: d.body || '', tag: d.tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: d.url || '/' } }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const target = (e.notification.data && e.notification.data.url) || '/'
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) if ('focus' in w) return w.focus()
    return self.clients.openWindow(target)
  }))
})
