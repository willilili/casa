// Guarda la aplicación (no los datos) para que abra sin conexión.
// Archivos propios: primero la red, así las actualizaciones llegan solas. Librerías con versión fija: primero la copia.
const CAJA = 'nuestra-casa-4';
const PROPIOS = ['./', 'index.html', 'config.js', 'estilo.css', 'manifest.webmanifest', 'iconos/icono-180.png', 'iconos/icono-192.png',
  ...['main', 'lib', 'datos', 'logica', 'ui', 'inicio', 'calendario', 'captura', 'comidas', 'compra', 'casa', 'despensa', 'gastos'].map(n => `js/${n}.js`)];
const LIBRERIAS = ['https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.module.js', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js'];

self.addEventListener('install', e => e.waitUntil(caches.open(CAJA).then(c => c.addAll([...PROPIOS, ...LIBRERIAS])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nuestra-casa-') && k !== CAJA).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;
  if (LIBRERIAS.includes(r.url)) { e.respondWith(caches.match(r.url).then(x => x || fetch(r))); return; }
  if (u.origin !== location.origin) return;   // Supabase va siempre directo
  e.respondWith((async () => {
    const caja = await caches.open(CAJA), copia = () => caja.match(r, { ignoreSearch: true }).then(x => x || (r.mode === 'navigate' ? caja.match('./') : undefined));
    try {
      const red = await Promise.race([fetch(r, { cache: 'no-cache' }), new Promise((_, no) => setTimeout(no, 4000))]);
      if (red.ok) caja.put(r, red.clone());
      return red;
    } catch { return (await copia()) || fetch(r); }
  })());
});
