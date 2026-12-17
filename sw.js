'use strict';
// v27.29: this old address is retired. Phones that still hold the old offline helper fetch this one, which removes the old
// offline copies (only this site's own: tyler-app-* and crest-fonts-*), signs itself off, and reloads open pages onto the moved page.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return /^(tyler-app-|crest-fonts-)/.test(k); }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.registration.unregister(); }).then(function () {
    return self.clients.matchAll({ type: 'window' });
  }).then(function (cs) {
    cs.forEach(function (c) { try { c.navigate(c.url); } catch (x) { } });
  }).catch(function () { }));
});
