/* مزاج — محاسبة: كاش أوفلاين */
var CACHE = 'mazag-acc-1.9.24';
var ASSETS = [
  './', './index.html', './css/app.css?v=1.9.24',
  './js/core.js?v=1.9.24', './js/sync.js?v=1.9.24', './js/ui.js?v=1.9.24',
  './js/excel.js?v=1.9.24', './js/vendor/xlsx.full.min.js?v=1.9.24', './js/vendor/qrcode.js?v=1.9.24',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(ASSETS.map(function (u) { return c.add(new Request(u, { cache: 'reload' })); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return; // GitHub API وغيره: نت
  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req).then(function (r) { return r || caches.match('./index.html'); });
    })
  );
});
