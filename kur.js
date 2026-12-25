/* iPhone, ana ekrana eklenen simgede adresin tamamını saklasın diye manifest yalnızca diğer cihazlara eklenir. */
(function () {
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && 'ontouchend' in document);
  if (!ios) { var l = document.createElement('link'); l.rel = 'manifest'; l.href = 'uygulama.webmanifest'; document.head.appendChild(l); }
  if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
})();
