// Keeps a copy of the app on the device so it opens at once, with or without a connection.
// The saved copy is shown first; the newest one is fetched behind it and used from the next opening.
var CACHE = "futari-v2";
var PAGE = "./index.html";
var FILES = ["./", PAGE, "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./icon-180.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function tellPages() {
  return self.clients.matchAll({ type: "window" }).then(function (list) {
    list.forEach(function (cl) { cl.postMessage({ type: "futari-updated" }); });
  });
}

// Fetch the newest page, save it, and tell open windows when it differs from the saved one.
function refreshPage(cache, saved) {
  return fetch(PAGE, { cache: "no-store" }).then(function (res) {
    if (!res.ok) return res;
    return res.clone().text().then(function (fresh) {
      var before = saved ? saved.text() : Promise.resolve(null);
      return before.then(function (old) {
        return cache.put(PAGE, new Response(fresh, { headers: { "Content-Type": "text/html; charset=utf-8" } })).then(function () {
          if (old !== null && old !== fresh) return tellPages();
        });
      });
    }).then(function () { return res; });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) {
    // Fonts: keep what has been loaded once so the app looks the same offline.
    if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
      e.respondWith(caches.open(CACHE).then(function (c) {
        return c.match(req).then(function (hit) {
          return hit || fetch(req).then(function (res) { c.put(req, res.clone()); return res; });
        });
      }));
    }
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(PAGE).then(function (hit) {
        if (!hit) return refreshPage(c, null);
        e.waitUntil(refreshPage(c, hit.clone()).catch(function () {}));
        return hit;
      });
    }).catch(function () { return fetch(req); }));
    return;
  }
  // Icons and the manifest: saved copy first, refreshed behind.
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; });
      if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
      return net;
    });
  }));
});
