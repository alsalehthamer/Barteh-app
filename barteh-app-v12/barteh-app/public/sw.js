const CACHE_NAME = 'barteh-v12-shell';
self.addEventListener('install', (e) => {
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (e) => {
  // تمرير الطلبات مباشرة للشبكة لضمان تحديث اللعب الأونلاين دائماً
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
});
