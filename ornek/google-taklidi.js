/* Örnek sürüm: Google E-Tablolar yerine bellekte duran tablolar. Sunucu kodu (Kod.gs) aynen çalışır. */
(function (kok) {
  let tablolar = {}; const boyut = {};
  const bosluk = n => Array.from({ length: n }, () => '');
  class Alan {
    constructor(s, r, c, nr, nc) {
      if (!(r >= 1 && c >= 1 && nr >= 1 && nc >= 1) || r + nr - 1 > s.getMaxRows() || c + nc - 1 > s.getMaxColumns()) throw new Error('The coordinates of the range are outside the dimensions of the sheet. ' + s.ad + ' ' + [r, c, nr, nc]);
      Object.assign(this, { s, r, c, nr, nc });
    }
    getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => { const x = this.s.v[this.r - 1 + i]; return x && x[this.c - 1 + j] !== undefined ? x[this.c - 1 + j] : ''; })); }
    setValues(v) {
      if (v.length !== this.nr || v.some(x => x.length !== this.nc)) throw new Error('The number of rows or columns in the data does not match the range');
      if (v.some(x => x.some(h => h === undefined || h === null || (typeof h === 'object') || String(h).length > 50000))) throw new Error('Hücreye yazılamayan değer: ' + this.s.ad);
      v.forEach((x, i) => { const r = this.r - 1 + i; while (this.s.v.length <= r) this.s.v.push([]); x.forEach((h, j) => { while (this.s.v[r].length < this.c - 1 + j) this.s.v[r].push(''); this.s.v[r][this.c - 1 + j] = h; }); }); return this;
    }
    setNumberFormat() { return this; } setFontWeight() { return this; } setBackground() { return this; }
  }
  class Sayfa {
    constructor(ad) { this.ad = ad; if (!tablolar[ad]) tablolar[ad] = []; if (!boyut[ad]) boyut[ad] = [1000, 26]; }
    get v() { return tablolar[this.ad]; }
    getLastRow() { let n = this.v.length; while (n && this.v[n - 1].every(h => h === '')) n--; return n; }
    getLastColumn() { return Math.max(0, ...this.v.map(x => x.length)); }
    getMaxRows() { return boyut[this.ad][0]; } getMaxColumns() { return boyut[this.ad][1]; }
    insertRowsAfter(n, k) { boyut[this.ad][0] += k; } insertColumnsAfter(n, k) { boyut[this.ad][1] += k; } setFrozenRows() {}
    getName() { return this.ad; }
    getRange(r, c, nr, nc) { return new Alan(this, r, c, nr, nc); }
    getDataRange() { return new Alan(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
    deleteRow(n) { this.v.splice(n - 1, 1); boyut[this.ad][0]--; } clearContents() { tablolar[this.ad] = []; }
  }
  const kitap = { getSheetByName: ad => tablolar[ad] ? new Sayfa(ad) : null, insertSheet: ad => new Sayfa(ad), getSheets: () => Object.keys(tablolar).map(ad => new Sayfa(ad)), deleteSheet: x => { delete tablolar[x.ad]; }, setSpreadsheetTimeZone() {} };
  const onbellek = {};
  kok.SpreadsheetApp = { getActiveSpreadsheet: () => kitap, flush() {}, getUi() { throw new Error('Cannot call SpreadsheetApp.getUi() from this context.'); } };
  kok.CacheService = { getScriptCache: () => ({ get: k => k in onbellek ? onbellek[k] : null, put: (k, v) => { onbellek[k] = v; }, remove: k => { delete onbellek[k]; } }) };
  kok.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
  const rastgele = n => kok.crypto.getRandomValues(new Uint8Array(n));
  kok.Utilities = {
    sleep() {}, DigestAlgorithm: { SHA_256: 1 }, computeDigest: () => Array.from(rastgele(32), x => x > 127 ? x - 256 : x),
    getUuid() { const h = Array.from(rastgele(16), x => x.toString(16).padStart(2, '0')).join(''); return h.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'); },
    formatDate: (d, tz, b) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(d).slice(0, b.length),
  };
  const calistir = tamam => olmadi => new Proxy({}, { get: (_, ad) => {
    if (ad === 'withSuccessHandler') return f => calistir(f)(olmadi);
    if (ad === 'withFailureHandler') return f => calistir(tamam)(f);
    return (...arg) => setTimeout(() => {
      let sonuc; try { kok.bellekTemizle_(); if (/_$/.test(ad) || typeof kok[ad] !== 'function') throw new Error('İşlev yok'); sonuc = JSON.parse(JSON.stringify(kok[ad](...JSON.parse(JSON.stringify(arg, (k, v) => v === undefined ? null : v))))); } catch (h) { olmadi(h); return; }
      tamam(sonuc);
    }, 180);
  } });
  /* Örnekte gönderilecek bağlantılar da görünsün */
  if (typeof window !== 'undefined') kok.ScriptApp = { getService: () => ({ getUrl: () => 'https:\/\/script.google.com/macros/s/ORNEK/exec' }) };
  kok.ORNEK_RUN = calistir(() => {})(() => {});
  kok.TAKLIT = { al: () => tablolar, koy: t => { tablolar = t; } };
  kok.ORNEK_GIRIS = [{ kim: 'ORN-H1', ad: 'Fen hocası' }, { kim: 'ORN-H2', ad: 'Matematik hocası' }, { kim: 'idare', ad: 'İdare' }, { kim: 'ORN-R1', ad: 'Rehberlik' }, { kim: 'veli', ad: 'Veli' }];
  let hazir;
  kok.ORNEK_KOD = async kim => {
    const hot = kok.claude && kok.claude.hot;
    if (!hazir) hazir = Promise.race([new Promise(r => hot && hot.ready ? hot.ready(r) : r(hot && hot.data)), new Promise(r => setTimeout(r, 1200))]).then(d => {
      if (d && d.tablolar) tablolar = d.tablolar; else { kok.kurulum_(); kok.ornekEkle_(); }
      if (hot && hot.snapshot) hot.snapshot(() => ({ tablolar }));
    });
    await hazir;
    kok.bellekTemizle_();
    if (kim === 'veli') return kok.oku_('Öğrenciler').find(o => o['Öğrenci No'] === 'ORN-05')['Veli Anahtarı'];
    return kok.oku_('Kullanıcılar').find(k => kim === 'idare' ? k['Rol'] === 'İdare' : k['Kullanıcı No'] === kim)['Kod'];
  };
})(typeof window === 'undefined' ? globalThis : window);
