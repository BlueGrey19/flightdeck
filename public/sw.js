/* Flightdeck service worker. Keeps the app shell on the device so the app
 * opens offline (the board's own data is cached by app.js in localStorage).
 * The server replaces __SW_VERSION__ with a hash of public/, so every deploy
 * is a new worker with a fresh cache. Never touches /api/ or /auth/. */
var VERSION = '__SW_VERSION__';
var SHELL = 'tb-shell-' + VERSION;
var FONTS = 'tb-fonts';
var SHELL_FILES = [
  '/', '/index.html', '/app.js', '/styles.css', '/mascot.js', '/roam.js', '/timeutil.js', '/snipvars.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png', '/icons/favicon-32.png', '/icons/logo/logo-radar.svg',
  '/vendor/highlight.min.js'
];

self.addEventListener('install', function (e) {
  // No skipWaiting here: the page offers the update and decides when to switch.
  e.waitUntil(caches.open(SHELL).then(function (c) {
    return Promise.all(SHELL_FILES.map(function (u) {
      return fetch(new Request(u, { cache: 'reload' })).then(function (r) {
        if (!r.ok) throw new Error(u + ' ' + r.status);
        return c.put(u, r);
      });
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('tb-shell-') === 0 && k !== SHELL; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

function fromShell(req, fallbackUrl) {
  return caches.open(SHELL).then(function (c) {
    return c.match(fallbackUrl || req, { ignoreSearch: !!fallbackUrl }).then(function (hit) {
      return hit || fetch(req);
    });
  });
}

function staleWhileRevalidate(req) {
  return caches.open(FONTS).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
        return r;
      }, function () { return hit; });
      return hit || net;
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(staleWhileRevalidate(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0 || url.pathname.indexOf('/auth/') === 0 || url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') {
    e.respondWith(fromShell(req, '/index.html'));
    return;
  }
  e.respondWith(fromShell(req));
});
