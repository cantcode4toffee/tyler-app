'use strict';
// v27.29: this old address is retired. Remove the old offline helper on this phone so the moved page is always what opens.
(function () {
  try {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then(function (rs) {
      rs.forEach(function (r) { if (r.scope.indexOf('/tyler-app/') !== -1) r.unregister(); });
    }).catch(function () { });
  } catch (e) { }
})();
