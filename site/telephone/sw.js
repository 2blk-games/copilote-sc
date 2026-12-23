// Garde l'écran d'attente sur le téléphone : l'icône marche même sans Internet, tant que le PC est là.
const CACHE = 'copilote-accueil-1';
const FICHIERS = ['./', 'accueil.js', 'accueil.css', 'icone.png', 'manifeste.json'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith('copilote-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
// Le réseau d'abord, pour qu'une correction arrive ; la copie si Internet manque ou traîne.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const copie = await c.match(e.request, { ignoreSearch: true });
    try {
      const r = await fetch(e.request, copie ? { signal: AbortSignal.timeout(2500) } : undefined);
      if (r.ok) c.put(e.request, r.clone());
      return r.ok || !copie ? r : copie;
    } catch (x) {
      if (copie) return copie;
      throw x;
    }
  })());
});
