/* Uygulamanın kabuğunu saklar: yavaş internette de hemen açılır. Öğrenci kayıtları burada tutulmaz. */
const SURUM = 'ets-36dac22ea7', DOSYALAR = ["./", "stil.css?v=a0fc364cee", "uygulama.js?v=a0fc364cee", "kur.js?v=a0fc364cee", "eski.js?v=a0fc364cee", "kurum.js?v=e3b0c44298", "simge-192.png", "yazi/figtree-latin.woff2", "yazi/figtree-latin-ext.woff2", "yazi/gabarito-latin.woff2", "yazi/gabarito-latin-ext.woff2"];
self.addEventListener('install', o => { o.waitUntil(caches.open(SURUM).then(c => c.addAll(DOSYALAR)).then(() => self.skipWaiting())); });
self.addEventListener('activate', o => { o.waitUntil(caches.keys().then(l => Promise.all(l.filter(x => x.indexOf('ets-') === 0 && x !== SURUM).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', o => {
  const u = new URL(o.request.url);
  if (o.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/ornek/') > -1) return;
  if (o.request.mode === 'navigate') {
    /* Önce internetten en yeni sayfa, 4 saniyede gelmezse saklanan */
    o.respondWith(Promise.race([fetch(o.request), new Promise((k, h) => setTimeout(h, 4000))]).catch(() => caches.match('./').then(y => y || fetch(o.request))));
    return;
  }
  o.respondWith(caches.match(o.request).then(y => y || fetch(o.request)));
});
