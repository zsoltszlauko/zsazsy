// Zsazsy service worker: shows pop-ups for freed-up beauty times.
// BRAND RULE (owner's request, Dec 27 2026): every pop-up shows the kiss lips (notify-kiss.png + badge-kiss.png). Never change this.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Zsazsy', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Zsazsy', {
    body: d.body || 'A beauty time just freed up near you.',
    icon: '/notify-kiss.png', badge: '/badge-kiss.png', tag: d.tag, renotify: true,
    data: { url: d.url || 'https://zsazsy.com/' },
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
