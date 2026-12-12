'use strict';
var VERSION = 'tyler-app-v5';   // v5 (v27.14): only the site's own root is the offline copy (never start/ or privacy/); app.html and app.hash always come from the network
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
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // script.google.com, fonts etc. pass straight through
  if (url.pathname === ROOT + 'app.html' || url.pathname === ROOT + 'app.hash') return;   // the screen: the loader keeps its own copy (IndexedDB) and checks the hash
  var root = url.pathname === ROOT || url.pathname === ROOT + 'index.html';
  if (req.mode === 'navigate' && !root) return;   // any other page (start/, privacy/) passes straight through
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put('./index.html', copy); }); }   // never keep an error page as the offline copy
      return res;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
