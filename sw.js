/* Offline shell. Bump CACHE when you change any file below,
   otherwise phones keep serving the old copy.                 */
const CACHE = "timetable-v14";

const SHELL = [
  "./",
  "index.html",
  "css/styles.css",
  "js/data.js",
  "js/quotes.js",
  "js/store.js",
  "js/app.js",
  "manifest.webmanifest",
  "img/avatar.png",
  "img/frog.jpg",
  "img/subjects/psychotherapy.png",
  "img/subjects/dreams.png",
  "img/subjects/cultural.png",
  "img/subjects/research.png",
  "img/subjects/dissertation.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first so edits to the timetable show up straight away,
   cache as the fallback so the app still opens with no signal.   */
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match("index.html")))
  );
});
