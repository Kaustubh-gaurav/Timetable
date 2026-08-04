/* Offline shell. Bump CACHE when you change any file below,
   otherwise phones keep serving the old copy.                 */
const CACHE = "timetable-v28";

const SHELL = [
  "./",
  "index.html",
  "css/styles.css",
  "js/data.js",
  "js/quotes.js",
  "js/store.js",
  "js/schedule.js",
  "js/import.js",
  "js/edit.js",
  "js/share.js",   /* share link: temporary, delete this line with the file */
  "js/app.js",
  "manifest.webmanifest",
  "img/avatar.png",
  "img/frog.jpg",
  "img/paper.webp",   /* the page texture. paper-source.jpg is never fetched. */
  "img/subjects/psychotherapy.png",
  "img/subjects/dreams.png",
  "img/subjects/cultural.png",
  "img/subjects/research.png",
  "img/subjects/dissertation.png",
  /* internship.png goes here once the sticker exists. Listing a file that
     is not there makes install throw, which would strand everyone on the
     old version. */
  "icons/icon-192.png",
  "icons/icon-512.png",
];

/* GitHub Pages serves everything with max-age=600, so a plain fetch can be
   answered from the browser's own HTTP cache for ten minutes. That made
   network first quietly return stale files. "no-cache" forces the browser to
   check with the server every time, but it still sends the ETag, so an
   unchanged file comes back as a cheap 304 rather than a full download. */
const fresh = (url) => new Request(url, { cache: "no-cache", credentials: "same-origin" });

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(SHELL.map((url) =>
        fetch(fresh(url)).then((r) => {
          // Never cache an error page. Failing here leaves the old worker in
          // place, which is far better than a broken app pinned offline.
          if (!r.ok) throw new Error("shell fetch failed: " + url + " " + r.status);
          return c.put(url, r);
        })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first so edits show up straight away, cache as the fallback so
   the app still opens with no signal. */
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== self.location.origin) return;

  e.respondWith(
    fetch(fresh(e.request.url))
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match("index.html")))
  );
});
