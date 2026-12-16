'use strict';
var VERSION = 'tyler-app-v6';   // v5 (v27.14): only the site's own root is the offline copy (never start/ or privacy/); app.html and app.hash always come from the network
// v6 (v27.17): a slow or dead connection opens the kept copy after 3 seconds instead of waiting for the network to give up; the two
// fonts (Outfit, Playfair Display) are kept in their own cache, so the app looks the same with no signal
var FONTS = 'crest-fonts-v1';
var NAV_WAIT_MS = 3000;
var PRECACHE = ['./', './index.html', './manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
var ROOT = (function () { try { return new URL('./', self.location.href).pathname; } catch (e) { return '/'; } })();   // '/tyler-app/' on the first house's site, '/' on housecrest.app

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(u).catch(function () { /* skip missing */ }); }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') { e.respondWith(fontFetch(req, url.host === 'fonts.gstatic.com')); return; }
  if (url.origin !== self.location.origin) return;   // script.google.com etc. pass straight through
  if (url.pathname === ROOT + 'app.html' || url.pathname === ROOT + 'app.hash') return;   // the screen: the loader keeps its own copy (IndexedDB) and checks the hash
  var root = url.pathname === ROOT || url.pathname === ROOT + 'index.html';
  if (req.mode === 'navigate' && !root) return;   // any other page (start/, privacy/) passes straight through
  if (req.mode === 'navigate') {
    var net = fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put('./index.html', copy); }); }   // never keep an error page as the offline copy
      return res;
    });
    if (e.waitUntil) { try { e.waitUntil(net.catch(function () { })); } catch (x) { /* the fresh copy is kept when it can be */ } }
    e.respondWith(new Promise(function (resolve) {
      var done = false;
      function give(r) { if (!done) { done = true; resolve(r); } }
      net.then(give, function () { caches.match('./index.html').then(give, function () { give(undefined); }); });
      if (typeof setTimeout === 'function') setTimeout(function () { caches.match('./index.html').then(function (hit) { if (hit) give(hit); }); }, NAV_WAIT_MS);   // v27.17: no answer yet: the kept copy (the loader then opens the kept screen)
    }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
// v27.17: the Google fonts. The stylesheet: the kept copy at once, a fresh one fetched behind it; the font files never change, so a kept one is final.
function fontFetch(req, final) {
  return caches.open(FONTS).then(function (c) {
    return c.match(req).then(function (hit) {
      if (hit && final) return hit;
      var net = fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; });
      if (hit) { net.catch(function () { }); return hit; }
      return net;
    });
  });
}

// v27.23 (36n, SETUP 103): phone alerts. Each family's backend sends {t: title, b: line, u: the app's address, g: tag} through the shared relay,
// locked for this phone. Shown as a House Crest alert; a tap opens (or brings forward) the app. Nothing is kept.
self.addEventListener('push', function (e) {
  var d = null;
  try { d = e.data ? e.data.json() : null; } catch (x) { d = null; }
  d = d && typeof d === 'object' ? d : {};
  var title = String(d.t || 'House Crest').slice(0, 80), opts = { body: String(d.b || '').slice(0, 240), icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { u: String(d.u || '') } };
  if (d.g) opts.tag = String(d.g).slice(0, 60);
  e.waitUntil(self.registration.showNotification(title, opts));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var home = new URL('./', self.location.href).href;   // only ever this site's own app
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(home) === 0 && 'focus' in cs[i]) return cs[i].focus(); }
    return self.clients.openWindow ? self.clients.openWindow(home) : null;
  }));
});
