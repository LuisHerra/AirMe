// Service worker mínimo de airMe: hace la app instalable (icono propio, sin la insignia de Chrome).
// No cachea datos: airMe es efímero por diseño. Solo guarda el "cascarón" para abrir sin red.
const SHELL = 'airme-shell-v1';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/airme/'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  // Solo navegaciones: red primero y, si no hay conexión, el cascarón guardado. La API nunca se cachea.
  if (req.mode !== 'navigate') return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(SHELL).then((c) => c.put('/airme/', copy));
        return res;
      })
      .catch(() => caches.match('/airme/'))
  );
});
