// Tigerfit offline. Die App läuft immer aus dem Speicher des Geräts, auch mit Internet.
// Eine neue Fassung kommt nur, wenn in der App auf „Aktualisieren“ getippt wird. Welche Dateien dazugehören, steht in version.json.
const META = 'tigerfit-stand';
const current = async () => (await (await caches.open(META)).match('aktuell'))?.text();
async function fetchAll() {
  const info = await (await fetch('version.json?neu=' + Date.now(), { cache: 'no-store' })).json(), old = await current(), name = 'tigerfit-v' + info.v;
  if (name === old) return;
  try {
    // Erst alles laden, dann umschalten: Bricht die Verbindung ab, bleibt die alte Fassung vollständig
    const c = await caches.open(name);
    await Promise.all(['version.json', ...info.files].map(async f => { const r = await fetch(f + '?neu=' + info.v, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); }));
  } catch (e) { await caches.delete(name); throw e; }
  await (await caches.open(META)).put('aktuell', new Response(name));
  for (const n of await caches.keys()) if (n.startsWith('tigerfit-v') && n !== name) await caches.delete(n);
}
self.addEventListener('install', e => e.waitUntil(current().then(c => c || fetchAll()).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data === 'aktualisieren') e.waitUntil(fetchAll().then(() => e.ports[0].postMessage('ok'), () => e.ports[0].postMessage('fehler'))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.searchParams.has('neu')) return;
  e.respondWith((async () => { const n = await current(); return (n && await (await caches.open(n)).match(e.request, { ignoreSearch: true })) || fetch(e.request); })());
});
