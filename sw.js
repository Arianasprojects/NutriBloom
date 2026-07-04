const CACHE_NAME = "nutribloom-phase1-v2";
const APP_SHELL = ["./", "./index.html", "./src/styles.css", "./src/main.js"];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});
self.addEventListener("fetch", (event) => {
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});

