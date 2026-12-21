/* Kochen mit den Loves – speichert die App auf dem Gerät, damit sie auch im Flugmodus startet.
   Mit Netz wird immer die neueste Version geladen; ohne Netz die zuletzt gespeicherte. */
const CACHE = "kml-app-v1";
const FILES = ["./", "index.html", "shim.js", "supabase.js", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return; // Datenbank-Anfragen nicht anfassen
  const key = r.mode === "navigate" ? "./" : r;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(r.mode === "navigate" ? r.url : r, { signal: ctl.signal, cache: "no-cache" });
      clearTimeout(t);
      if (res.ok) c.put(key, res.clone());
      return res;
    } catch (err) {
      const hit = await c.match(key, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
