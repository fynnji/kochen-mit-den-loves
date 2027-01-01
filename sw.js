/* Kochen mit den Loves – speichert die App auf dem Gerät.
   Start immer sofort aus dem Speicher; im Hintergrund wird die neueste Version geholt.
   Gibt es eine neue Version, sagt der Service Worker der App Bescheid (sie lädt beim nächsten Öffnen neu). */
const CACHE = "kml-app-v7";
const FILES = ["./", "shim.js", "supabase.js", "manifest.webmanifest", "apple-touch-icon.png", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function refresh(c, key, url, old) {
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) return null;
    if (old && /html|javascript/.test(res.headers.get("content-type") || "")) {
      const [a, b] = await Promise.all([old.clone().text(), res.clone().text()]);
      if (a !== b) (await self.clients.matchAll()).forEach(cl => cl.postMessage({ kml: "update" }));
    }
    await c.put(key, res.clone());
    return res;
  } catch (e) { return null; }
}
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin) return; // Datenbank-Anfragen nicht anfassen
  const nav = r.mode === "navigate", key = nav ? "./" : u.pathname.endsWith("/index.html") ? "./" : r;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(key, { ignoreSearch: true });
    const net = refresh(c, key, nav ? r.url : r, hit);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || Response.error();
  })());
});
