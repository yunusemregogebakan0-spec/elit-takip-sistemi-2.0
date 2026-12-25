/* Uygulama açılamazsa boş ekran yerine ne yapılacağını söyler. En eski tarayıcıda da çalışacak biçimde yazıldı. */
(function () {
  function bak() {
    if (window.ETS_ACILDI) return;
    var k = document.getElementById('kok'); if (!k) return;
    k.innerHTML = '<div class="kapak"><div><h1>Elit Eğitim</h1></div><div class="kart"><h2>Sayfa açılamadı</h2><p>İnternetini kontrol edip yeniden dene. Yine açılmazsa tarayıcını güncelle ya da bağlantıyı başka bir tarayıcıda aç.</p><button class="ana" id="yenidenAc">Yeniden dene</button></div></div>';
    document.getElementById('yenidenAc').onclick = function () { location.reload(); };
  }
  if (document.readyState === 'complete') bak(); else window.addEventListener('load', bak);
})();
