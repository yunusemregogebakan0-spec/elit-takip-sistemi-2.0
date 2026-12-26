(function () {
'use strict';
/* ------------------------------------------------------------------ Excel'den yapıştırma */
const sade = m => String(m == null ? '' : m).toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/[çğışöüâîû]/g, h => ({ 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ş': 's', 'ö': 'o', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' }[h])).replace(/[^a-z0-9]+/g, ' ').trim();
const DERS_ADI = [['Türkçe', /\b(turkce|tur|trk)\b/], ['Matematik', /\b(matematik|mat)\b/], ['Fen Bilimleri', /\b(fen|fen bilimleri|fen bilgisi)\b/], ['İnkılap Tarihi', /\b(inkilap|ink|tc inkilap)\b/], ['Sosyal Bilgiler', /\b(sosyal|sos)\b/], ['Din Kültürü', /\b(din|dkab)\b/], ['İngilizce', /\b(ingilizce|ing|yabanci dil|dil)\b/]];
const sayiMi = h => /^-?\d+([.,]\d+)?$/.test(String(h).trim());
const sayi = h => Number(String(h).trim().replace(',', '.'));

/* Metni hücrelere böler: Excel sekmeyle, dosyalar noktalı virgülle ayırır; tırnaklı hücreler korunur. */
const hucrele = metin => {
  metin = String(metin).replace(/\r\n?/g, '\n');
  const ilk = metin.split('\n').find(s => s.trim()) || '', ayrac = ilk.includes('\t') ? '\t' : ilk.includes(';') ? ';' : /,.*,/.test(ilk) ? ',' : '\t';
  const satirlar = []; let satir = [], h = '', tirnak = false;
  for (let i = 0; i < metin.length; i++) {
    const c = metin[i];
    if (tirnak) { if (c === '"') { if (metin[i + 1] === '"') { h += '"'; i++; } else tirnak = false; } else h += c; continue; }
    if (c === '"' && !h.trim()) { tirnak = true; h = ''; } else if (c === ayrac) { satir.push(h.trim()); h = ''; } else if (c === '\n') { satir.push(h.trim()); satirlar.push(satir); satir = []; h = ''; } else h += c;
  }
  satir.push(h.trim()); satirlar.push(satir);
  const l = satirlar.filter(s => s.some(x => x)), en = Math.max(0, ...l.map(s => s.length));
  return l.map(s => { while (s.length < en) s.push(''); return s; });
};

const uzaklik = (a, b) => {
  let on = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const y = [i]; for (let j = 1; j <= b.length; j++) y[j] = Math.min(on[j] + 1, y[j - 1] + 1, on[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); on = y; }
  return on[b.length];
};
/* Ad eşleştirme: birebir, sonra kısaltma ve yazım farkı. İki aday varsa eşleştirmez, kullanıcıya sorar. */
const adEsle = (ad, ogrenciler) => {
  const a = sade(ad); if (!a) return null;
  const l = ogrenciler.map(o => [o, sade(o.ad)]), tam = l.filter(x => x[1] === a);
  if (tam.length === 1) return { id: tam[0][0].id, kesin: true };
  if (tam.length) return null;
  const p = a.split(' '), tek = f => { const u = l.filter(f); return u.length === 1 ? { id: u[0][0].id, kesin: false } : null; };
  return tek(x => { const q = x[1].split(' '); return q.length > 1 && p.length > 1 && q[q.length - 1] === p[p.length - 1] && (q[0] === p[0] || (p[0].length < 3 && q[0].startsWith(p[0])) || (q[0].length < 3 && p[0].startsWith(q[0]))); })
    || tek(x => x[1].replace(/ /g, '').startsWith(a.replace(/ /g, '')) && a.length >= 8)
    || tek(x => uzaklik(x[1], a) <= (a.length > 12 ? 2 : 1));
};

/* Deneme tablosu: başlık satırlarını bulur, sütunların hangi dersin doğrusu, yanlışı ya da neti olduğunu çıkarır. */
const denemeCoz = (metin, dersler) => {
  const t = hucrele(metin); if (!t.length) return null;
  let bas = t.findIndex(s => s.filter(sayiMi).length >= Math.max(1, Math.min(2, s.length - 1)) && s.some(h => h && !sayiMi(h) && /[a-zçğışöü]{2}/i.test(h)));
  if (bas < 0) return { hata: 'Tabloda öğrenci adı ve sayıların birlikte olduğu bir satır bulunamadı.' };
  const ust = t.slice(0, bas), govde = t.slice(bas), en = govde[0].length;
  /* Birleşik ders başlıkları yalnızca ilk hücrede yazar; sağa doğru doldurulur. */
  const dolu = ust.map((s, i) => { let son = ''; return s.map(h => { if (h) son = h; return i < ust.length - 1 && !h ? son : h; }); });
  const rol = Array.from({ length: en }, (_, j) => {
    const m = sade(dolu.map(s => s[j] || '').join(' ')), ham = dolu.map(s => String(s[j] || '')).join(' ');
    const adMi = govde.filter(s => s[j] && !sayiMi(s[j])).length > govde.length / 2;
    if (adMi) return /soyad/.test(m) && !/ad soyad|adi soyadi/.test(m) ? 'soyad' : /\b(sinif|sube|kitapcik|kit|veli|okul)\b/.test(m) ? '' : /[a-zçğışöü]{3}/i.test(govde.map(s => s[j]).join('')) ? 'ad' : '';
    if (/\b(toplam|top|genel|puan|sira|derece|agirlikli|no|numara|yuzdelik)\b/.test(m)) return '';
    const ders = DERS_ADI.find(d => d[1].test(m)), bilinen = ders && dersler.includes(ders[0]) ? ders[0] : dersler.find(d => m.includes(sade(d))) || (dersler.length === 1 && /\b(dogru|yanlis|net|d|y|n)\b/.test(m) ? dersler[0] : null);
    if (!bilinen) return '';
    if (/\b(bos|b)\b/.test(m)) return '';
    if (/\b(yanlis|y)\b/.test(m)) return bilinen + '|y';
    if (/\b(dogru|d)\b/.test(m)) return bilinen + '|d';
    return bilinen + '|n';
  });
  /* İki ad sütunu seçilirse ilki kalır. */
  let adVar = false; rol.forEach((r, j) => { if (r === 'ad') { if (adVar) rol[j] = ''; adVar = true; } });
  return { ust, govde, rol };
};
/* Sütun rollerine göre satırları sonuçlara çevirir. */
const denemeSatirlari = (c, ogrenciler, elle) => c.govde.map((s, i) => {
  const ad = [c.rol.indexOf('ad'), c.rol.indexOf('soyad')].filter(j => j > -1).map(j => s[j]).join(' ').trim(), sonuc = {}, sorun = [];
  c.rol.forEach((r, j) => {
    if (!r.includes('|') || s[j] === '') return;
    const [ders, tur] = r.split('|');
    if (!sayiMi(s[j])) { if (!/^[-–]$/.test(s[j])) sorun.push(ders + ' sütununda sayı yok: ' + s[j]); return; }
    (sonuc[ders] = sonuc[ders] || {})[tur] = sayi(s[j]);
  });
  /* Doğru sütunu varsa doğru ve yanlış esas alınır, net yeniden hesaplanır. */
  Object.keys(sonuc).forEach(d => { const x = sonuc[d]; sonuc[d] = 'd' in x ? { d: x.d, y: x.y || 0 } : 'n' in x ? { n: x.n } : { d: 0, y: x.y || 0 }; });
  const es = elle[i] !== undefined ? (elle[i] ? { id: elle[i], kesin: true } : null) : adEsle(ad, ogrenciler);
  return { i, ad, sonuc, sorun, id: es ? es.id : '', kesin: !!(es && es.kesin), atla: elle[i] === '' };
}).filter(x => x.ad && !/^(sinif |genel |kurum )?ortalama|^toplam/.test(sade(x.ad)));

/* Öğrenci listesi: ad, sınıf, şube, veli, telefon sütunlarını başlıktan ya da içerikten bulur. */
const ogrenciCoz = metin => {
  let t = hucrele(metin); if (!t.length) return [];
  const bul = {}, m = t[0].map(sade), baslikVar = m.some(x => /\b(ad|adi|ogrenci|soyad|sinif|veli|tel|telefon)\b/.test(x)) && !t[0].some(x => /\d{7}/.test(x));
  const sutun = (ad, f) => { const j = m.findIndex((x, i) => f(x) && !Object.values(bul).includes(i)); if (j > -1) bul[ad] = j; };
  if (baslikVar) {
    sutun('tel', x => /\b(tel|telefon|cep|gsm)\b/.test(x)); sutun('veli', x => /\bveli\b/.test(x)); sutun('sube', x => /^sube/.test(x)); sutun('sinif', x => /sinif/.test(x)); sutun('soyad', x => /^soyad/.test(x)); sutun('ad', x => /\b(ad|adi|ogrenci|isim)\b/.test(x) && !/\b(no|numara|numarasi)\b/.test(x));
    t = t.slice(1);
  } else {
    const oran = f => t[0].map((_, j) => t.filter(s => f(s[j])).length / t.length), en = (f, ad) => { const o = oran(f); o.forEach((x, j) => { if (Object.values(bul).includes(j)) o[j] = 0; }); const j = o.indexOf(Math.max(...o)); if (o[j] > .5) bul[ad] = j; };
    en(h => /^[\d\s()+-]{10,}$/.test(h), 'tel'); en(h => /^[5-8]\s*[-/. ]?\s*[a-zçğıöşü]{0,2}$/i.test(h), 'sinif'); en(h => /^[a-zçğıöşü]{1,2}$/i.test(h), 'sube'); en(h => /[a-zçğıöşü]{2,}\s+[a-zçğıöşü]{2,}/i.test(h), 'ad'); en(h => /[a-zçğıöşü]{2,}/i.test(h), 'veli');
  }
  return t.map(s => {
    const al = a => (bul[a] === undefined ? '' : s[bul[a]] || ''), sn = al('sinif').match(/([5-8])\s*\.?\s*(?:s[ıi]n[ıi]f)?\s*[-/. ]*\s*([a-zçğıöşü]{1,2})?$/i) || [];
    return { ad: [al('ad'), al('soyad')].filter(Boolean).join(' '), sinif: sn[1] || al('sinif').replace(/\D/g, ''), sube: (al('sube') || sn[2] || '').toLocaleUpperCase('tr'), veli: al('veli'), tel: al('tel') };
  }).filter(x => x.ad);
};

/* ---------------------------------------------------------------- araçlar */
const sec = s => document.querySelector(s);
const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KURUM = 'Elit Eğitim'; /* giriş ekranında ve Ayarlar boşken yazar */
const UYG = 'Elit Takip Sistemi 2.0';
const BB = 'BIREBIR'; /* ödevde grup yerine birebir öğrencileri */
const ISLENEN = 'İşlediğimiz yere kadar';
const WA = 'https:\/\/wa.me/';
const GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const GUNU = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const tar = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ekle = (s, n) => { const d = tar(s); d.setDate(d.getDate() + n); return iso(d); };
const gunNo = s => (tar(s).getDay() + 6) % 7 + 1;
const bicim = (s, o) => tar(s).toLocaleDateString('tr-TR', o);
const kisa = s => bicim(s, { day: 'numeric', month: 'short', weekday: 'short' });
const gunAy = s => bicim(s, { day: 'numeric', month: 'short' });
const uzun = s => bicim(s, { day: 'numeric', month: 'long', weekday: 'long' });
const net = n => (n == null ? '–' : String(Math.round(n * 100) / 100).replace('.', ','));
const yuzde = (a, b) => b ? '%' + Math.round(100 * a / b) : '–';
const say = (d, r) => Object.values(d).filter(x => r.test(x)).length;
const ikon = yol => '<svg viewBox="0 0 24 24" aria-hidden="true">' + yol + '</svg>';
const IKON = {
  genel: ikon('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'), yoklama: ikon('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M8.5 14l2.5 2.5 4.5-5"/>'),
  odev: ikon('<path d="M5 4h11l3 3v13H5zM9 11h6M9 15h6"/>'), birebir: ikon('<circle cx="8" cy="8" r="3.500"/><path d="M2 20c0-4 2.500-6 6-6s6 2 6 6M16 8h6M19 5v6"/>'),
  ogrenci: ikon('<path d="M2 9l10-5 10 5-10 5zM6 11.500v5c3 2.500 9 2.500 12 0v-5M22 9v6"/>'), deneme: ikon('<path d="M4 20V4M4 20h16M8 16l4-5 3 3 5-7"/>'),
  gorusme: ikon('<path d="M4 5h16v11H9l-5 4z"/>'), grup: ikon('<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 2.500-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.800 3 5.500"/>'),
  onay: ikon('<path d="M4 12.500l5 5L20 6.500"/>'), hoca: ikon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3-7 8-7s8 2.500 8 7"/>'), kapi: ikon('<path d="M6 21V4h12v17M3 21h18M14 12v1"/>'),
  paket: ikon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>'), duyuru: ikon('<path d="M4 10v4h4l7 5V5l-7 5zM18.500 9a4 4 0 0 1 0 6"/>'), ayar: ikon('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  ozet: ikon('<path d="M4 6h16M4 12h8M4 18h7M14.500 16.500l2.500 2.500 4.500-5"/>'), asagi: ikon('<path d="M6 9.500l6 6 6-6"/>'),
  arti: ikon('<path d="M12 5v14M5 12h14"/>'), ara: ikon('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'), gecmis: ikon('<path d="M4 12a8 8 0 1 0 2.500-5.800M4 4v4h4M12 8v4.500l3 2"/>'), karne: ikon('<path d="M6 3h12v18l-6-3.500L6 21zM9.500 8h5M9.500 12h5"/>'),
  menu: ikon('<path d="M4 7h16M4 12h16M4 17h16"/>'), yenile: ikon('<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>'), cik: ikon('<path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4"/>'), kisayol: ikon('<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M12 8v6M9.500 11.500L12 14l2.500-2.500"/>'),
};

/* ------------------------------------------------------------------ durum */
let V = null, FORM = null;
const S = { api: '', token: null, unite: '', karne: null, sekme: 'genel', gunAlt: 'kisa', ozetSuz: 'bekleyen', ofAcik: false, ofAra: '', once: '', sinif: '', alt: 'gunluk', kayitGun: '30', donem: 'otuz', bbGor: 'kayit', ara: '', gun: null, ekDersler: [], ders: null, odev: null, odevForm: null, grup: null, yukle: null, deneme: null, dosya: null, dosyaTur: 'hepsi', dosyaSay: 25, suz: 'guncel', ogGor: 'liste', takip: 'takip', secili: {}, mesaj: 'S', hata: '', linkler: null };
const kirli = () => [S.ders, S.odev, S.odevForm, S.grup, S.yukle].some(x => x && x.kirli);
const kapat = () => { S.ders = S.odev = S.odevForm = S.grup = S.yukle = S.deneme = S.dosya = S.karne = null; S.ara = S.unite = S.ofAra = ''; S.ofAcik = false; };
const ogr = id => V.ogrenciler.find(o => o.id === id) || { id, ad: 'Kayıtta olmayan öğrenci', sinif: '', sube: '' };
const sube = o => o.sinif ? o.sinif + '-' + o.sube : '';
const sirala = idler => idler.slice().sort((a, b) => ogr(a).ad.localeCompare(ogr(b).ad, 'tr'));
const buyuk = m => m.charAt(0).toLocaleUpperCase('tr') + m.slice(1);
const koy = (dizi, k) => { const i = dizi.findIndex(x => x.id === k.id); if (i < 0) dizi.push(k); else dizi[i] = k; };

/* ----------------------------------------------------------------- sunucu */
/* Kurumun Google adresine doğrudan bağlanır. Çerez göndermez, bu yüzden telefonda kaç Google hesabı açık olduğu önemli değildir.
   Bağlantı koparsa aynı istek numarasıyla yeniden dener; sunucu aynı numarayı ikinci kez işlemez. */
const rastgele = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), x => (x + 256).toString(16).slice(1)).join('');
const bekle = ms => new Promise(r => setTimeout(r, ms));
const agdan = async (ad, arg) => {
  const no = rastgele();
  for (let i = 0; ; i++) {
    const kes = window.AbortController ? new AbortController() : null, sure = setTimeout(() => kes && kes.abort(), 40000);
    try {
      const y = await fetch('https:\/\/script.google.com/macros/s/' + S.api + '/exec', { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ad, arg, no }), credentials: 'omit', redirect: 'follow', signal: kes ? kes.signal : undefined });
      const m = await y.text(); let c = null; try { c = JSON.parse(m); } catch (h) { /* Google hata sayfası */ }
      if (!c) throw new Error(y.status === 404 ? 'Kurumun adresi bulunamadı. İdareden yeni bağlantı iste.' : 'YANIT');
      if (!c.tamam) { const h = new Error(c.hata); h.sunucu = true; throw h; }
      return c.sonuc;
    } catch (h) {
      const dolu = h.sunucu && /^Sistem meşgul/.test(h.message); /* aynı anda çok kişi kaydediyor: hocaya sezdirmeden sırasını bekler */
      if ((h.sunucu && !dolu) || /adresi bulunamadı/.test(h.message)) throw h;
      if (i >= 2) throw dolu ? h : new Error(h.message === 'YANIT' ? 'Google şu an cevap vermiyor. Yazdıkların duruyor, birazdan yeniden dene.' : 'NetworkError');
      await bekle(900 * (i + 1) + Math.random() * 700);
    } finally { clearTimeout(sure); }
  }
};
let mesgul = 0;
const sor = (ad, ...arg) => new Promise((tamam, olmadi) => {
  if (!mesgul++) { const m = document.createElement('div'); m.className = 'mesgul'; document.body.appendChild(m); }
  const bitir = f => x => { if (!--mesgul) document.querySelectorAll('.mesgul').forEach(m => m.remove()); f(x); }, calistir = window.ORNEK_RUN || (window.google && google.script && google.script.run);
  if (!calistir) { agdan(ad, arg.filter(x => x !== undefined)).then(bitir(tamam), bitir(olmadi)); return; }
  calistir.withSuccessHandler(bitir(tamam)).withFailureHandler(bitir(olmadi))[ad](...arg.filter(x => x !== undefined).map(x => JSON.parse(JSON.stringify(x))));
});
const hataMetni = h => { const m = String(h && h.message || h).replace(/^(Error|Exception|Hata|İstisna):\s*/, ''); return /NetworkError|HTTP 0|Connection|Bağlantı hatası|Failed to fetch|Load failed/i.test(m) ? 'İnternet bağlantısı kurulamadı. Yazdıkların duruyor, bağlantı gelince yeniden dene.' : m; };
/* Oturum düşerse önce kayıtlı anahtarla sessizce yenilenir; olmazsa giriş ekranı açılır, yazılanlar bellekte kalır. */
const islem = async (ad, veri) => {
  for (let deneme = 0; ; deneme++) {
    try { return await sor(ad, S.token, veri); } catch (h) {
      const m = hataMetni(h);
      if (!m.includes('OTURUM')) { bildir(m); return null; }
      const a = sakli('hocaAnahtar') || (window.GIRIS && window.GIRIS.tur === 'hoca' && window.GIRIS.anahtar);
      if (a && !deneme) { try { const r = await sor('anahtarlaGir', a); if (r.veri.ben.id === V.ben.id) { S.token = r.token; continue; } } catch (x) { /* aşağıda giriş istenir */ } }
      S.token = null; S.hata = 'Oturumun süresi doldu. Yeniden girince kaldığın yerden devam edersin.'; ciz(); return null;
    }
  }
};
/* Örnek sayfa ile gerçek uygulama aynı adreste durduğu için kayıtları ayrı tutulur */
const sakli = (ad, deger) => { ad = (window.ORNEK_RUN ? 'ornek_' : 'ets_') + ad; try { if (deger === undefined) return localStorage.getItem(ad); if (deger === null) localStorage.removeItem(ad); else localStorage.setItem(ad, deger); } catch (h) { /* depolama kapalı olabilir */ } return null; };

/* ------------------------------------------------------ bildirim ve pencere */
let zaman, odak = null;
const bildir = (metin, geri) => {
  const ic = !sec('#pencere').hidden && sec('#pencere .hata'); if (ic) { ic.textContent = metin; ic.scrollIntoView({ block: 'nearest' }); return; }
  const b = sec('#bildirim'); clearTimeout(zaman);
  b.innerHTML = '<span>' + e(metin) + '</span>' + (geri ? '<button id="geriAl">Geri al</button>' : '');
  b.style.marginBottom = document.querySelector('main .kaydet') ? '64px' : '';
  b.classList.add('var');
  if (geri) sec('#geriAl').onclick = () => { b.classList.remove('var'); geri(); };
  zaman = setTimeout(() => b.classList.remove('var'), geri ? 8000 : 3500);
};
const ac = (html, kapaninca) => {
  const p = sec('#pencere'); odak = document.activeElement;
  p.innerHTML = html; p.hidden = false; p.scrollTop = 0; document.body.classList.add('kilit'); p.kapaninca = kapaninca || null;
  const i = p.querySelector('input:not([type=checkbox]):not([type=file]),select,textarea,button'); if (i && innerWidth > 900) i.focus();
};
const kapa = deger => { const p = sec('#pencere'), f = p.kapaninca; if (p.hidden) return; p.hidden = true; p.innerHTML = ''; p.kapaninca = null; document.body.classList.remove('kilit'); FORM = null; if (odak && odak.isConnected) odak.focus(); if (f) f(deger); };
const pencere = (baslik, metin, evet, hayir) => new Promise(ok => ac('<div><h2>' + e(baslik) + '</h2>' + (metin ? '<p>' + e(metin) + '</p>' : '') + '<div class="arac"><button class="ana" data-is="cevap" data-d="1">' + e(evet) + '</button>' + (hayir ? '<button data-is="cevap" data-d="">' + e(hayir) + '</button>' : '') + '</div></div>', d => ok(!!d)));
const birak = async () => !kirli() || await pencere('Kaydedilmedi', 'Bu ekrandaki değişiklikler kaydedilmedi. Çıkarsan silinir.', 'Kaydetmeden çık', 'Burada kal');

/* Alan listesinden form penceresi. kaydet(değerler) true dönerse kapanır. */
const form = f => {
  FORM = f;
  const alan = a => {
    const id = 'f_' + a.id, d = a.deger == null ? '' : a.deger, et = `<span>${e(a.etiket)}</span>`;
    if (a.tur === 'sec') return `<label for="${id}">${et}<select id="${id}">${a.bos ? `<option value="">${e(a.bos)}</option>` : ''}${a.secenek.map(o => o.grup ? `<optgroup label="${e(o.grup)}">${o.secenek.map(x => `<option value="${e(x[0])}" ${String(d) === String(x[0]) ? 'selected' : ''}>${e(x[1])}</option>`).join('')}</optgroup>` : `<option value="${e(o[0])}" ${String(d) === String(o[0]) ? 'selected' : ''}>${e(o[1])}</option>`).join('')}</select></label>`;
    if (a.tur === 'bolum') return `<div role="group" aria-label="${e(a.etiket)}"><span style="display:block;font-size:14px;color:var(--soluk);margin-bottom:4px">${e(a.etiket)}</span><div class="bolum" id="${id}" data-deger="${e(d)}">${a.secenek.map(o => `<button type="button" data-is="fBolum" data-d="${e(o[0])}" aria-pressed="${String(d) === String(o[0])}">${e(o[1])}</button>`).join('')}</div></div>`;
    if (a.tur === 'coklu') return `<div role="group" aria-label="${e(a.etiket)}"><span style="display:block;font-size:14px;color:var(--soluk);margin-bottom:4px">${e(a.etiket)}</span><div class="arac" id="${id}">${a.secenek.map(o => `<label class="tik"><input type="checkbox" value="${e(o[0])}" ${d.includes(o[0]) ? 'checked' : ''}><span>${e(o[1])}</span></label>`).join('')}</div></div>`;
    if (a.tur === 'tik') return `<label class="tik"><input type="checkbox" id="${id}" ${d ? 'checked' : ''}><span>${e(a.etiket)}</span></label>`;
    if (a.tur === 'uzun') return `<label for="${id}">${et}<textarea id="${id}" maxlength="${a.en || 1000}">${e(d)}</textarea></label>`;
    return `<label for="${id}">${et}<input id="${id}" type="${a.tur || 'text'}" ${a.tur === 'number' ? 'inputmode="decimal" step="any"' : ''} maxlength="${a.en || 200}" autocomplete="off" value="${e(d)}" ${a.ipucu ? `placeholder="${e(a.ipucu)}"` : ''}>${a.not ? `<small style="display:block;margin-top:4px">${e(a.not)}</small>` : ''}</label>`;
  };
  ac(`<form id="fp" class="${f.genis ? 'genis' : ''}"><h2>${e(f.baslik)}</h2>${f.tamam ? `<p class="oldu" role="status">${e(f.tamam)}</p>` : ''}${f.metin ? `<p>${e(f.metin)}</p>` : ''}${f.alanlar.map(alan).join('')}<p class="hata" role="alert"></p><div class="arac"><button class="ana">${e(f.dugme || 'Kaydet')}</button><button type="button" data-is="kapa">${e(f.vazgec || 'Vazgeç')}</button>${f.sil ? '<button type="button" class="yalin sil" data-is="fSil">' + e(f.silAd || 'Sil') + '</button>' : ''}</div></form>`);
  FORM = f;
};
const formDegerleri = () => {
  const c = {};
  FORM.alanlar.forEach(a => { const x = sec('#f_' + a.id); c[a.id] = a.tur === 'bolum' ? x.dataset.deger : a.tur === 'coklu' ? [...x.querySelectorAll('input:checked')].map(i => i.value) : a.tur === 'tik' ? x.checked : x.value.trim(); });
  return c;
};

/* ------------------------------------------------------- ortak ekran parçaları */
/* Hocaya ve veliye gönderilen kişisel bağlantı. # işaretinden sonrası GitHub'a gitmez, yalnızca telefonda okunur. */
const adresNo = a => (String(a || '').match(/\/macros\/s\/([\w-]{20,})\/exec/) || [])[1] || '';
const apiNo = () => S.api || adresNo(V.adres) || (window.ORNEK_RUN ? 'ORNEK' : '');
const baglanti = (tur, anahtar) => apiNo() ? V.site + '#' + tur + '=' + apiNo() + '.' + anahtar : '';
const RENK = s => '--r:var(--s' + (s || 8) + ')';
const harf = ad => e(ad.split(' ').filter(Boolean).slice(0, 2).map(x => x[0]).join('').toLocaleUpperCase('tr'));
const daire = o => `<span class="harf" style="${RENK(o.sinif)}">${harf(o.ad)}</span>`;
const baslik = (ad, metin, dugme) => `<div class="bas1"><div><h1>${e(ad)}</h1>${metin ? `<p>${e(metin)}</p>` : ''}</div>${dugme ? `<div class="arac">${dugme}</div>` : ''}</div>`;
const bolum = (ad, l, secili) => `<div class="bolum" role="group">${l.map(x => `<button data-is="bolum" data-a="${ad}" data-d="${x[0]}" aria-pressed="${secili === x[0]}">${x[1]}</button>`).join('')}</div>`;
const benimOgr = () => V.rol === 'hoca' ? [...new Set([...V.gruplar.flatMap(g => g.ogrenciler), ...V.birebirler.map(b => b.ogrenci)])] : V.ogrenciler.filter(o => o.aktif !== false).map(o => o.id);
const siniflar = () => ['5', '6', '7', '8'].filter(s => benimOgr().some(o => ogr(o).sinif === s));
const sinifUyar = idler => !S.sinif || idler.some(o => ogr(o).sinif === S.sinif);
const grupSinifi = g => (g && g.ogrenciler.length ? ogr(g.ogrenciler[0]).sinif : '') || '8';
const sinifSekmeleri = () => { const b = benimOgr(), l = siniflar(); return l.length < 2 ? '' : `<div class="sinif" role="group" aria-label="Sınıf"><button data-is="sinif" data-s="" aria-pressed="${!S.sinif}">Tümü</button>${l.map(s => `<button data-is="sinif" data-s="${s}" aria-pressed="${S.sinif === s}" style="${RENK(s)}">${s}. Sınıf <small>${b.filter(o => ogr(o).sinif === s).length}</small></button>`).join('')}</div>`; };
const ozetKart = l => `<div class="ozet">${l.map(x => `<div class="kart"><span>${e(x[0])}</span><b>${e(x[1])}</b><span>${e(x[2])}</span></div>`).join('')}</div>`;
const ikili = (liste, ayrinti, bosluk) => `<div class="iki ${ayrinti ? 'acik' : ''}"><section class="kart liste">${liste}</section><section class="kart ayrinti">${ayrinti || bosluk || ''}</section></div>`;
const kart = (ad, ic, dugme) => `<section class="kart">${ad ? `<div class="bas"><h3>${e(ad)}</h3>${dugme || ''}</div>` : ''}${ic}</section>`;
const geri = '<button class="yalin geri" data-is="geri">&larr; Listeye dön</button>';
const bos = (ad, metin, dugme) => `<div class="bos">${ad ? `<b>${e(ad)}</b>` : ''}${e(metin || '')}${dugme ? '<br>' + dugme : ''}</div>`;
const arama = ipucu => `<input type="search" id="ara" placeholder="${e(ipucu)}" aria-label="${e(ipucu)}" value="${e(S.ara)}">`;
const aranan = m => sade(m).includes(sade(S.ara));
const cubukla = (a, b, r) => `${yuzde(a, b)}<div class="cu"><i style="width:${b ? Math.round(100 * a / b) : 0}%;--c:${b && a / b < r ? 'var(--kirmizi)' : 'var(--mavi)'}"></i></div>`;
const telefon = t => { const r = String(t || '').replace(/\D/g, '').replace(/^90/, '').replace(/^0/, ''); return /^5\d{9}$/.test(r) ? '90' + r : ''; };
const ornekNo = t => t.startsWith('90500000');
/* WhatsApp düğmesi. Örnek numaralarda WhatsApp açılmaz, mesaj gösterilir. */
const waDugme = (tel, metin, yazi, sinif, is, veri) => { const no = telefon(tel); return no ? `<a class="dugme ${sinif || 'wa'}" data-is="${is || 'waAc'}" data-metin="${e(metin)}" ${ornekNo(no) ? 'data-ornek="1"' : ''} ${veri || ''} href="${WA + no}?text=${encodeURIComponent(metin)}" target="_blank" rel="noopener">${yazi}</a>` : '<small>Numara yok</small>'; };

/* Çizgi grafik: noktalar [{e, v, o}] v değer, o ortalama */
const grafik = (n, enBuyuk) => {
  if (!n.length) return '';
  const G = innerWidth < 700 ? 340 : 640, Y = 190, ust = 26, alt = 160, sol = 14, enk = Math.min(0, ...n.map(x => Math.min(x.v, x.o == null ? x.v : x.o))), enb = Math.max(...n.map(x => Math.max(x.v, x.o || 0))), t = Math.min(enBuyuk || Infinity, enb * 1.12 + 1);
  const x = i => n.length === 1 ? G / 2 : sol + 14 + i * (G - 2 * sol - 28) / (n.length - 1), y = v => alt - (v - enk) / ((t - enk) || 1) * (alt - ust), yol = a => n.map((p, i) => p[a] == null ? '' : (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[a]).toFixed(1)).join('');
  const ort = n.some(p => p.o != null);
  return `<svg class="grafik" viewBox="0 0 ${G} ${Y}" role="img" aria-label="${e(n.map(p => p.e + ': ' + net(p.v)).join(', '))}"><path d="M${sol} ${alt}H${G - sol}" stroke="var(--cizgi)"/>${ort ? `<path d="${yol('o')}" stroke="var(--soluk)" stroke-dasharray="4 5"/>` : ''}<path d="${yol('v')}" stroke="var(--vurgu)" stroke-width="3"/>${n.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="4.500" fill="var(--vurgu)" stroke="none"/><text class="deger" x="${x(i)}" y="${y(p.v) - 11}" text-anchor="middle">${net(p.v)}</text><text x="${x(i)}" y="${Y - 8}" text-anchor="middle">${e(p.e)}</text>`).join('')}</svg>${ort ? '<small>Kesikli çizgi sınıf ortalaması.</small>' : ''}`;
};

/* ------------------------------------------------------- takip değerlendirmesi */
/* oz: {g,y,d,o,b,net[]} son 30 gün. Nedenleri yazıyla döndürür. */
const nedenler = oz => {
  const l = []; if (!oz) return l;
  if (oz.y >= 2 && oz.g / oz.y < .8) l.push(oz.y - oz.g + ' derse gelmedi');
  if (oz.o >= 2 && oz.d / oz.o < .6) l.push(oz.o - oz.d + ' ödevi eksik');
  if (oz.net && oz.net.length > 1) { const s = oz.net[oz.net.length - 1], o = oz.net.slice(0, -1), ort = o.reduce((a, b) => a + b, 0) / o.length, f = Math.max(3, Math.abs(ort) * .1); if (s < ort - f) l.push('son denemede ' + net(ort - s) + ' net düştü'); }
  return l;
};

/* ----------------------------------------------------------- iskelet ve menü */
const marka = (logo, kurum) => (/^data:image\/(png|jpeg|webp);base64,/.test(logo || '') ? `<img class="logo" src="${e(logo)}" alt="${e(kurum || KURUM)}">` : `<b>${e(kurum || KURUM)}</b>`);
const MENU = {
  hoca: [['genel', 'Bugün', 'genel'], ['yoklama', 'Yoklama', 'yoklama', () => eksikDers()], ['odevler', 'Ödevler', 'odev', () => kontrolBekleyen().length], ['birebir', 'Birebir', 'birebir', () => gecenPlan().length], ['ogrenciler', 'Öğrencilerim', 'ogrenci'], ['denemeler', 'Denemeler', 'deneme'], ['gorusmeler', 'Veli görüşmeleri', 'gorusme'], ['gruplar', 'Gruplarım', 'grup']],
  idare: [['genel', 'Genel bakış', 'genel'], ['onay', 'Ödev onayı', 'onay', () => V.odevler.length], ['ogrenciler', 'Öğrenciler', 'ogrenci'], ['kapi', 'Kapı girişi', 'kapi'], ['ozet', 'Günlük özet', 'ozet', () => ozetGrupla(V.ozet.satir).filter(r => !r.m).length], ['denemeler', 'Denemeler', 'deneme'], ['kullanicilar', 'Hocalar ve girişler', 'hoca'], ['gruplar', 'Gruplar', 'grup'], ['paketler', 'Özel ders paketleri', 'paket'], ['gorusmeler', 'Görüşmeler', 'gorusme'], ['duyurular', 'Duyurular', 'duyuru'], ['ayarlar', 'Kurum ayarları', 'ayar']],
  rehberlik: [['genel', 'Takip listesi', 'genel'], ['gorusmeler', 'Görüşmeler', 'gorusme'], ['denemeler', 'Denemeler', 'deneme']],
};
const EKRAN = {};
/* Ekranın rengi, açık olan sınıfın rengidir: '5'..'8', renksiz ama dolu 'g', düz ekran '' */
const ekranRengi = () => {
  const ilk = l => (l.length ? ogr(l[0]).sinif : '') || 'g';
  if (S.dosya) return S.karne ? '' : S.dosya.ogrenci.sinif || 'g';
  if (S.yukle) return '';
  if (S.ders) return ilk(Object.keys(S.ders.durumlar));
  if (S.odev) return ilk(Object.keys(S.odev.durumlar));
  if (S.odevForm) return S.odevForm.hedef.length === 1 && S.odevForm.hedef[0] !== BB ? ilk(S.odevForm.ogr) : 'g';
  if (S.grup) return ilk(S.grup.ogr);
  if (S.deneme) return (V.rol === 'hoca' ? (V.denemeler.find(d => d.id === S.deneme) || {}).sinif : S.deneme.sinif) || 'g';
  if (V.rol === 'hoca' && S.sekme === 'genel' && V.gruplar.length) { const d = siradaki(); return d ? ilk(grupOgr(d)) : 'g'; }
  if (V.rol === 'idare' && S.sekme === 'genel' && V.ogrenciler.some(o => o.aktif)) return 'g';
  return '';
};
const kabuk = () => {
  const l = MENU[V.rol], aktif = S.dosya ? S.once : S.sekme, renk = ekranRengi(), roz = f => { const n = f ? f() : 0; return n ? `<span class="rozet" aria-label="${n} bekleyen">${n}</span>` : ''; };
  const altta = l.length > 4 ? l.slice(0, 4) : l, ayrintida = S.ders || S.odev || S.odevForm || S.grup || S.deneme, dugme = altta.map(m => `<button data-is="sekme" data-s="${m[0]}" ${aktif === m[0] ? 'aria-current="page"' : ''}>${IKON[m[2]]}${m[1].split(' ')[0]}${roz(m[3])}</button>`);
  if (V.rol !== 'rehberlik') dugme.splice(2, 0, `<button class="arti" data-is="eylemler" aria-label="Yeni kayıt">${IKON.arti}</button>`);
  return `${ornekSeridi()}<div class="cerceve"><aside class="menu" id="menu"><div class="marka">${marka(V.logo, V.kurum)}${UYG}</div>
  <nav aria-label="Bölümler">${l.map(m => `<button data-is="sekme" data-s="${m[0]}" ${aktif === m[0] ? 'aria-current="page"' : ''}>${IKON[m[2]]}${m[1]}${roz(m[3])}</button>`).join('')}<button data-is="kisayol">${IKON.kisayol}Ana ekrana ekle</button></nav>
  <div class="kim"><span class="harf">${harf(V.ben.ad)}</span><div><b>${e(V.ben.ad)}</b><small>${e({ hoca: V.ben.ders, idare: 'İdare', rehberlik: 'Rehberlik' }[V.rol])}</small></div><button class="yalin" data-is="cik" aria-label="Çıkış">${IKON.cik}</button></div></aside><div class="perde" data-is="menu"></div>
  <div class="${renk ? 'renkli' : ''}" style="--r:var(--s${renk || 'g'})"><header class="ust"><button class="m" data-is="menu" aria-label="Menüyü aç" aria-controls="menu">${IKON.menu}</button><span>${ayrintida || S.dosya ? e((l.find(m => m[0] === aktif) || ['', ''])[1]) : e(uzun(V.bugun))}</span><button data-is="ogrenciBul" aria-label="Öğrenci bul">${IKON.ara}</button><button data-is="yenile" aria-label="Bilgileri yenile">${IKON.yenile}</button></header>
  <main class="${ayrintida ? 'ayrintida' : ''}">${S.dosya ? (S.karne ? karneEkrani() : dosyaEkrani()) : S.yukle ? yukleEkrani() : EKRAN[V.rol + '.' + S.sekme]()}</main></div>
  <nav class="alt" aria-label="Kısa menü">${dugme.join('')}</nav></div>`;
};
/* Yalnızca kodsuz gezilen örnek sürümde görünür. */
const ornekSeridi = () => !window.ORNEK_GIRIS ? '' : `<div class="serit"><label for="ornekKim"><span>Örnek sürüm<i>, öğrenciler uydurma</i><i class="g">. Şu gözle bak:</i></span><select id="ornekKim" aria-label="Kimin gözünden bakılsın" data-is-c="ornek">${window.ORNEK_GIRIS.map(x => `<option value="${e(x.kim)}" ${S.ornek === x.kim ? 'selected' : ''}>${e(x.ad)}</option>`).join('')}</select></label></div>`;
const duyuruKutusu = () => V.duyurular.map(d => `<div class="duyuru"><b>${e(d.baslik)}</b>${e(d.metin)}</div>`).join('');

const RENKLER = { 5: '#00796e', 6: '#2a5bd7', 7: '#7d35c4', 8: '#cf4307', g: '#151d2e' };
const ciz = () => {
  sec('#kok').innerHTML = S.veli ? veliEkrani() : !S.api && !window.ORNEK_RUN && !window.google ? kurumEkrani() : !S.token || !V ? girisEkrani() : kabuk();
  /* Telefonun üst çubuğu da ekranın rengini alır */
  const m = sec('meta[name=theme-color]'), r = S.veli ? S.veli.ogrenci.sinif : !S.token || !V ? '8' : ekranRengi(); if (m) m.content = window.ORNEK_GIRIS ? '#ffd95e' : RENKLER[r] || '#eef1f6';
};
/* Bellekteki form değiştirildikten sonra: ekrandaki eski yazılar okunmadan yeniden çizer */
const yenidenCiz = () => { const y = pageYOffset; ciz(); scrollTo(0, y); };
const tazele = () => { const y = pageYOffset; formOku(); ciz(); scrollTo(0, y); };
const yukari = () => { ciz(); if (innerWidth < 900) scrollTo(0, 0); };

/* ================================================================== hoca: hesaplar */
const dersleri = t => {
  const m = new Map(), koyD = (g, ad, s, k) => { const a = g + '|' + s; if (!m.has(a)) m.set(a, { grupId: g, grup: ad, saat: s, tarih: t, kayit: k }); };
  V.dersler.filter(d => d.tarih === t).forEach(d => koyD(d.grupId, d.grup, d.saat, d));
  V.gruplar.forEach(g => { if (t >= g.saatBas) g.saatler.forEach(s => { if (s.g === gunNo(t)) koyD(g.id, g.ad, s.s, null); }); });
  S.ekDersler.filter(d => d.tarih === t).forEach(d => koyD(d.grupId, d.grup, d.saat, null));
  return [...m.values()].sort((a, b) => a.saat.localeCompare(b.saat));
};
const eksikler = () => { const l = []; for (let i = 0; i < 7; i++) dersleri(ekle(V.bugun, -i)).forEach(d => { if (!d.kayit) l.push(d); }); return l; };
const eksikDers = () => eksikler().length;
const grupOgr = d => d.kayit ? Object.keys(d.kayit.durumlar) : (V.gruplar.find(g => g.id === d.grupId) || { ogrenciler: [] }).ogrenciler;
const gunDersleri = t => dersleri(t).filter(d => sinifUyar(grupOgr(d)));
const odevDurumu = o => {
  if (o.onay === 'Onaylandı') return ['onayli', 'Onaylandı', 'm'];
  if (o.onay === 'Bekliyor') return ['bekliyor', 'İdare onayında', 's'];
  return o.teslim <= V.bugun ? ['kontrol', o.teslim === V.bugun ? 'Bugün teslim' : 'Kontrol et', 'k'] : ['suren', 'Teslim ' + kisa(o.teslim), 'g'];
};
const kontrolBekleyen = () => V.odevler.filter(o => odevDurumu(o)[0] === 'kontrol');
const gecenPlan = () => V.birebirler.filter(b => b.durum === 'Planlandı' && b.tarih < V.bugun);
const ozetle = (id, bas) => {
  bas = bas || ekle(V.bugun, -30);
  const y = V.dersler.filter(d => d.tarih >= bas).map(d => d.durumlar[id]).filter(x => x && x !== '-'), o = V.odevler.filter(d => d.teslim >= bas).map(d => d.durumlar[id]).filter(x => /^[YKN]$/.test(x || ''));
  const n = V.denemeler.slice().sort((a, b) => a.tarih.localeCompare(b.tarih)).map(d => (d.sonuc.find(s => s.o === id) || {}).x).filter(Boolean).map(x => x.n).slice(-6);
  return { y: y.length, g: y.filter(x => x !== 'Y').length, o: o.length, d: o.filter(x => x === 'Y').length, b: V.birebirler.filter(b => b.ogrenci === id && b.durum === 'Yapıldı' && b.tarih >= bas).length, net: n };
};
const topla = l => l.reduce((a, x) => { ['y', 'g', 'o', 'd', 'b'].forEach(k => { a[k] += x[k]; }); return a; }, { y: 0, g: 0, o: 0, d: 0, b: 0 });
/* Şu an ile ders saati arasındaki fark, yazıyla */
const dakika = s => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const fark = s => { const n = new Date(); if (iso(n) !== V.bugun) return ''; const f = dakika(s) - n.getHours() * 60 - n.getMinutes(), a = Math.abs(f); if (a > 180) return ''; const m = a >= 60 ? Math.floor(a / 60) + ' saat' + (a % 60 ? ' ' + a % 60 + ' dakika' : '') : a + ' dakika'; return a < 3 ? 'şimdi başlıyor' : f > 0 ? m + ' sonra' : m + ' önce başladı'; };
const siradaki = () => dersleri(V.bugun).find(d => !d.kayit) || null;
const sonrakiGun = () => { for (let i = 1; i < 8; i++) { const l = dersleri(ekle(V.bugun, i)); if (l.length) return l[0]; } return null; };
/* Grubun programına göre verilen günden sonraki ve önceki ders günü */
const sonrakiDers = (gid, t) => { const g = V.gruplar.find(x => x.id === gid); if (g) for (let i = 1; i < 15; i++) if (g.saatler.some(s => s.g === gunNo(ekle(t, i)))) return ekle(t, i); return ''; };
const oncekiDers = (gid, t) => { const k = V.dersler.filter(d => d.grupId === gid && d.tarih < t).map(d => d.tarih).sort().pop() || '', g = V.gruplar.find(x => x.id === gid); if (g) for (let i = 1; i < 15; i++) { const x = ekle(t, -i); if (x <= k) break; if (x >= g.saatBas && g.saatler.some(s => s.g === gunNo(x))) return x; } return k; };
const odevSiniri = () => ekle(V.bugun, -14);
/* Yoklaması girilmiş ama o gün ödev kaydı olmayan dersler */
const odevsiz = () => V.dersler.filter(d => d.tarih >= odevSiniri() && !d.odevYok && V.gruplar.some(g => g.id === d.grupId) && !V.odevler.some(o => o.grupId === d.grupId && o.verilis === d.tarih)).sort((a, b) => (b.tarih + b.saat).localeCompare(a.tarih + a.saat));
const bbOgr = () => [...new Set([...V.birebirler.map(b => b.ogrenci), ...V.paketler.filter(p => p.aktif).map(p => p.ogrenci)])];
const hedefOgr = id => id === BB ? bbOgr() : (V.gruplar.find(g => g.id === id) || { ogrenciler: [] }).ogrenciler;
const odevKimin = o => { if (o.grupId !== BB) return o.grup; const l = Object.keys(o.durumlar); return 'Birebir, ' + (l.length === 1 ? ogr(l[0]).ad : l.length + ' öğrenci'); };
const haftaBasi = () => ekle(V.bugun, 1 - gunNo(V.bugun));

/* ================================================================== hoca: bugün */
/* Ana ekranda yalnızca sıradaki ders ve kısayollar durur; bekleyen işler ile günün özeti alt sekmelerdedir */
const KISAYOL = [['odevYeni', 'odev', 'Ödev ver'], ['odevGecmis', 'gecmis', 'Geçmiş ödev gir'], ['bbYeni', 'birebir', 'Birebir ekle'], ['sekme', 'ogrenci', 'Öğrencilerim', 'data-s="ogrenciler"'], ['haftalikAc', 'gorusme', 'Haftalık veli özeti'], ['sekme', 'deneme', 'Denemeler', 'data-s="denemeler"']];
const sayac = n => (n ? ` <i class="say">${n}</i>` : '');
const bekleyenler = () => {
  const os = odevsiz(), eski = eksikler().filter(d => d.tarih < V.bugun), bb = V.birebirler.filter(b => b.durum === 'Planlandı' && b.tarih <= ekle(V.bugun, 2)).sort((a, b) => (a.tarih + a.saat).localeCompare(b.tarih + b.saat));
  return [...eski.map(d => [`<b>${e(d.grup)}</b><small>${e(kisa(d.tarih))} ${d.saat} yoklaması girilmedi</small>`, `<button data-is="dersAc" data-g="${e(d.grupId)}" data-t="${d.tarih}" data-s="${d.saat}">Yoklama al</button>`]),
    ...kontrolBekleyen().map(o => [`<b>${e(o.baslik)}</b><small>${e(odevKimin(o))}, ${e(odevDurumu(o)[1].toLocaleLowerCase('tr'))}</small>`, `<button data-is="odevAc" data-id="${e(o.id)}">Kontrol et</button>`]),
    ...(os.length ? [[`<b>${os.length} dersin ödevi girilmemiş</b><small>${e([...new Set(os.map(d => d.grup))].slice(0, 2).join(', '))}${new Set(os.map(d => d.grup)).size > 2 ? ' ve diğerleri' : ''}</small>`, '<button data-is="odevsizAc">Bak</button>']] : []),
    ...bb.map(b => [`<b>${e(ogr(b.ogrenci).ad)}</b><small>Birebir, ${b.tarih === V.bugun ? 'bugün' : e(kisa(b.tarih))} ${b.saat}${b.konu ? ', ' + e(b.konu) : ''}</small>`, b.tarih <= V.bugun ? `<button data-is="bbSonuc" data-id="${e(b.id)}" data-d="Yapıldı">Yapıldı</button>` : `<button class="yalin" data-is="bbDuzenle" data-id="${e(b.id)}">Düzenle</button>`])];
};
EKRAN['hoca.genel'] = () => {
  const l = dersleri(V.bugun);
  const ad = V.ben.ad.split(' ')[0];
  if (!V.gruplar.length) return `${duyuruKutusu()}${baslik('Hoş geldin ' + ad, 'Başlamak için bir grup kur: öğrencilerini seç, haftalık ders saatini ekle. Gerisi kendiliğinden gelir.')}${kart('', bos('Henüz grubun yok', 'Yoklama ve ödev gruplar üzerinden girilir.', '<button class="ana" data-is="grupYeni">İlk grubumu kur</button>'))}`;
  const n = siradaki(), diger = l.filter(d => !n || d.saat !== n.saat || d.grupId !== n.grupId), isler = bekleyenler(), oz = ozetGrupla(ozetHam()).filter(r => !r.m).length, sg = sonrakiGun();
  const kahraman = n ? `<div><div class="sa">${n.saat}</div><h1>${e(n.grup)}</h1><small>${grupOgr(n).length} öğrenci<span id="kalan" data-s="${n.saat}">${fark(n.saat) ? ', ' + fark(n.saat) : ''}</span></small></div><div><button class="ana" data-is="dersAc" data-g="${e(n.grupId)}" data-t="${n.tarih}" data-s="${n.saat}">Yoklama al</button></div>`
    : `<div><h1 style="font-size:36px;font-weight:800;margin:10px 0 6px">${l.length ? 'Bugünün yoklamaları tamam' : 'Bugün dersin yok, ' + e(ad)}</h1><small>${sg ? 'Sıradaki ders ' + e(uzun(sg.tarih)) + ' ' + sg.saat + ', ' + e(sg.grup) + '.' : 'Ders saatlerini Gruplarım bölümünden ekleyebilirsin.'}</small></div><div><button class="ana" data-is="dersEkle">Programda olmayan ders ekle</button></div>`;
  return `<section class="kahraman">${kahraman}</section>${duyuruKutusu()}
  ${diger.length ? `<div class="gunun">${diger.map(d => `<button data-is="dersAc" data-g="${e(d.grupId)}" data-t="${d.tarih}" data-s="${d.saat}" style="${RENK(ogr(grupOgr(d)[0]).sinif)}"><b>${d.saat}</b><small>${e(d.grup)}</small>${d.kayit ? `<small class="im m">${say(d.kayit.durumlar, /^[GK]/)} / ${Object.keys(d.kayit.durumlar).length} geldi</small>` : ''}</button>`).join('')}</div>` : ''}
  <div class="uclu">${bolum('gunAlt', [['kisa', 'Kısayollar'], ['bekleyen', 'Bekleyen' + sayac(isler.length)], ['ozet', 'Özet' + sayac(oz)]], S.gunAlt)}</div>
  ${S.gunAlt === 'bekleyen' ? kart('', isler.length ? `<ul class="satirlar">${isler.map(i => `<li class="satir dar"><span>${i[0]}</span>${i[1]}</li>`).join('')}</ul>` : bos('Hepsi tamam', 'Bekleyen yoklama, ödev ya da birebir yok.'))
    : S.gunAlt === 'ozet' ? kart(ozetAdi(), `<div id="ozetAlan">${ozetListe()}</div>`)
    : `<div class="hizli">${KISAYOL.map(k => `<button data-is="${k[0]}" ${k[3] || ''}>${IKON[k[1]]}${k[2]}</button>`).join('')}</div>`}`;
};

/* ================================================================== günlük özet (hocaya kısa, idareye ayrıntılı) */
/* Tek tek olaylar: c Y derse gelmedi, S ödevini yapmadı; m veliye ulaştırıldı. İdareninki sunucudan hazır gelir. */
const ozetBas = () => ekle(V.bugun, -7);
const ozetHam = () => {
  if (V.rol === 'idare') return V.ozet.satir;
  const l = [], al = (c, k, o, t, s, a) => l.push({ c, id: k.id, o, t, s, a, h: V.ben.ad, d: V.ben.ders, g: k.grup, m: k.mesajlar.includes(c + ':' + o) });
  V.dersler.forEach(d => { if (d.tarih >= ozetBas() && d.tarih < V.bugun) Object.keys(d.durumlar).forEach(o => { if (d.durumlar[o][0] === 'Y') al('Y', d, o, d.tarih, d.saat, d.konu); }); });
  V.odevler.forEach(x => { if (x.kontrol && x.kontrol >= ozetBas() && x.kontrol < V.bugun) Object.keys(x.durumlar).forEach(o => { if (x.durumlar[o] === 'N') al('S', x, o, x.kontrol, '', x.baslik); }); });
  return l;
};
/* Kayıt olan son gün: dün, dün ders yoksa ondan önceki ders günü */
const ozetGunu = () => (V.rol === 'idare' ? V.ozet.gun : [...V.dersler.map(d => d.tarih), ...V.odevler.map(o => o.kontrol)].filter(t => t && t >= ozetBas() && t < V.bugun).sort().pop() || '');
const ozetAdi = () => { const g = ozetGunu(); return !g || g === ekle(V.bugun, -1) ? 'Dünün özeti' : uzun(g) + ' özeti'; };
/* Aynı öğrencinin aynı günkü eksikleri tek satır, tek mesaj olur */
const ozetGrupla = l => { const m = new Map(); l.forEach(x => { const a = x.o + '|' + x.t + '|' + x.h; if (!m.has(a)) m.set(a, { a, o: x.o, t: x.t, h: x.h, d: x.d, g: x.g, isler: [], m: true }); const r = m.get(a); r.isler.push(x); if (!x.m) r.m = false; }); return [...m.values()].sort((a, b) => a.m - b.m || b.t.localeCompare(a.t) || ogr(a.o).ad.localeCompare(ogr(b.o).ad, 'tr')); };
const ustuste = id => { const i = V.odevler.map(o => [o.teslim, o.durumlar[id]]).filter(x => /^[YKN]$/.test(x[1] || '')).sort((a, b) => b[0].localeCompare(a[0])), n = i.findIndex(x => x[1] !== 'N'); return n < 0 ? i.length : n; };
const haberYazi = r => r.isler.map(x => (x.c === 'Y' ? 'Derse gelmedi.' : `“${x.a}” ödevini yapmadı.`)).join(' ');
const haberMesaji = r => `Sayın Velimiz, ${ogr(r.o).ad} ` + r.isler.map(x => (x.c === 'Y' ? `${uzun(x.t)} günü saat ${x.s} ${x.d} dersine katılmadı.` : `“${x.a}” adlı ${x.d} ödevini yapmadı.`)).join(' ') + (V.rol === 'hoca' ? imza() : '\n' + (V.kurum || KURUM));
const haberSatiri = (r, tarihli) => {
  const o = ogr(r.o), n = V.rol === 'hoca' && r.isler.some(x => x.c === 'S') ? ustuste(r.o) : 0;
  return `<li class="haber"><button class="yalin ad" data-is="ozDosya" data-id="${e(o.id)}">${e(o.ad)} <small>${e(sube(o))}</small></button><p>${tarihli ? e(gunAy(r.t)) + '. ' : ''}${e(haberYazi(r))}${n >= 3 ? ` <b class="im k">Üst üste ${n}. kez.</b>` : ''}</p>
  ${r.m ? `<div class="arac"><span class="im m">Veliye ulaştırıldı</span><button class="yalin" data-is="ozGeri" data-a="${e(r.a)}">Geri al</button></div>` : `<div class="arac"><span class="soru">Veliye ulaştırıldı mı?</span><button data-is="ozTamam" data-a="${e(r.a)}">Ulaştırıldı</button>${waDugme(o.tel, haberMesaji(r), 'Veliye yaz', 'wa', 'ozYaz', `data-a="${e(r.a)}"`)}</div>`}</li>`;
};
const siradakiVeli = l => { const b = l.filter(r => !r.m && telefon(ogr(r.o).tel)); return b.length > 1 ? waDugme(ogr(b[0].o).tel, haberMesaji(b[0]), `Sıradaki veli: ${e(ogr(b[0].o).ad)} <small style="color:inherit">(${b.length} kaldı)</small>`, 'wa genis', 'ozYaz', `data-a="${e(b[0].a)}"`) : ''; };
const ozetListe = () => {
  const g = ozetGunu(), l = ozetGrupla(ozetHam()), dun = l.filter(r => r.t === g), eski = l.filter(r => r.t < g && !r.m);
  if (!dun.length && !eski.length) return bos('Eksik yok', g ? 'Herkes derse geldi, ödevler tamam.' : 'Son günlerde kayıt yok.');
  return `${siradakiVeli([...dun, ...eski])}${dun.length ? `<ul>${dun.map(r => haberSatiri(r)).join('')}</ul>` : bos('', 'O gün eksik yok.')}${eski.length ? `<h3 class="ara">Önceki günlerden kalan</h3><ul>${eski.map(r => haberSatiri(r, 1)).join('')}</ul>` : ''}`;
};
const ozetCiz = () => { const p = sec('#pencere #ozetAlan'); if (p) p.innerHTML = ozetListe(); tazele(); };
const ozetIsle = async (a, geri) => {
  const r = ozetGrupla(ozetHam()).find(x => x.a === a); if (!r) return;
  const yaz = g => { r.isler.forEach(x => { if (V.rol === 'idare') { x.m = !g; return; } const k = (x.c === 'Y' ? V.dersler : V.odevler).find(y => y.id === x.id), kod = x.c + ':' + r.o; if (k) k.mesajlar = k.mesajlar.filter(m => m !== kod).concat(g ? [] : [kod]); }); ozetCiz(); };
  yaz(geri); if (!await islem('ozetIsaretle', { liste: r.isler.map(x => ({ id: x.id, ogrenci: r.o, cesit: x.c })), geriAl: !!geri })) yaz(!geri);
};
const ozetAc = () => ac(`<div><h2>${e(ozetAdi())}</h2><div id="ozetAlan">${ozetListe()}</div><button data-is="kapa">Kapat</button></div>`, () => { if (V) tazele(); });
/* Günde bir kez, uygulama o gün ilk açıldığında kendiliğinden gelir */
const ozetSor = () => {
  if (!V || V.rol === 'rehberlik' || !sec('#pencere').hidden || kirli() || S.sekme !== 'genel') return;
  const a = 'ozet_' + V.ben.id; if (S[a] === V.bugun || sakli(a) === V.bugun) return;
  if (!(V.rol === 'idare' ? V.ozet.satir.length + V.ozet.ustuste.length + V.ozet.girilmeyen.length : ozetGrupla(ozetHam()).filter(r => !r.m).length)) return;
  S[a] = V.bugun; sakli(a, V.bugun); if (V.rol === 'idare') git('ozet'); else ozetAc();
};

/* ================================================================== hoca: yoklama */
const dersSatiri = (d, tarihli) => {
  const k = d.kayit, acik = S.ders && S.ders.grupId === d.grupId && S.ders.tarih === d.tarih && S.ders.saat === d.saat;
  const im = k ? `<span class="im m">${say(k.durumlar, /^[GK]/)} / ${Object.keys(k.durumlar).length} geldi</span>` : d.tarih > V.bugun ? '<span class="im g">Günü gelmedi</span>' : '<span class="im k">Girilmedi</span>';
  return `<li><button class="satir" data-is="dersAc" data-g="${e(d.grupId)}" data-t="${d.tarih}" data-s="${d.saat}" aria-current="${!!acik}"><span class="saat">${tarihli ? e(gunAy(d.tarih)) : d.saat}</span><span><b>${e(d.grup)}</b><small>${e(k ? k.konu || 'Konu yazılmadı' : grupOgr(d).length + ' öğrenci')}</small></span>${im}</button></li>`;
};
EKRAN['hoca.yoklama'] = () => {
  const ust = baslik({ gunluk: 'Yoklama', program: 'Haftalık program', kayitlar: 'Girilen yoklamalar' }[S.alt]);
  if (!V.gruplar.length && !V.dersler.length) return ust + kart('', bos('Önce bir grup kur', 'Yoklama gruplar üzerinden girilir.', '<button class="ana" data-is="grupYeni">Grup kur</button>'));
  const cubuk = `<div class="cubuk">${sinifSekmeleri()}${bolum('alt', [['gunluk', 'Gün'], ['program', 'Hafta'], ['kayitlar', 'Geçmiş']], S.alt)}</div>`;
  if (S.alt === 'program') return ust + cubuk + kart('Derslerim', `<div class="hafta">${GUNU.map((g, i) => { const l = V.gruplar.filter(x => sinifUyar(x.ogrenciler)).flatMap(x => x.saatler.filter(s => s.g === i + 1).map(s => [s.s, x])).sort((a, b) => a[0].localeCompare(b[0])); return `<div><h3>${g}</h3><div>${l.map(x => `<button data-is="grupAc" data-id="${e(x[1].id)}" style="${RENK(grupSinifi(x[1]))}"><b>${x[0]}</b>${e(x[1].ad)}</button>`).join('') || '<small>Ders yok</small>'}</div></div>`; }).join('')}</div>`, '<button data-is="sekme" data-s="gruplar">Saatleri düzenle</button>');
  if (S.alt === 'kayitlar') {
    const l = V.dersler.filter(d => sinifUyar(Object.keys(d.durumlar)) && d.tarih >= ekle(V.bugun, -Number(S.kayitGun))).sort((a, b) => (b.tarih + b.saat).localeCompare(a.tarih + a.saat));
    return ust + cubuk + kart(l.length + ' ders', l.length ? `<ul class="satirlar">${l.map(k => dersSatiri({ grupId: k.grupId, grup: k.grup, saat: k.saat, tarih: k.tarih, kayit: k }, 1)).join('')}</ul>` : bos('', 'Bu dönemde yoklama yok.'), bolum('kayitGun', [['7', '7 gün'], ['30', '30 gün'], ['400', 'Tümü']], S.kayitGun));
  }
  const l = gunDersleri(S.gun);
  return ust + cubuk + ikili(`<div class="bas"><h3>${e(uzun(S.gun))}</h3>${S.gun !== V.bugun ? '<button class="yalin" data-is="bugun">Bugüne dön</button>' : ''}</div>
  <div class="gunsec"><button data-is="gunKay" data-n="-1" aria-label="Önceki gün">&larr;</button><input type="date" id="gunSec" data-is-c="gunSec" value="${S.gun}" aria-label="Tarih"><button data-is="gunKay" data-n="1" aria-label="Sonraki gün">&rarr;</button></div>
  ${l.length ? `<ul class="satirlar">${l.map(d => dersSatiri(d)).join('')}</ul>` : bos('Bu gün için ders yok', 'Programda olmayan bir ders yaptıysan “Ders ekle” ile aç.')}<button data-is="dersEkle" style="width:100%;margin-top:12px">Ders ekle</button>`,
  S.ders && dersAyrinti(), bos('Ders seç', 'Yoklama listesi burada açılır.'));
};
const dersAc = (g, t, s) => {
  const k = V.dersler.find(d => d.grupId === g && d.tarih === t && d.saat === s), gr = V.gruplar.find(x => x.id === g), d = {};
  if (gr && (!k || t === V.bugun)) gr.ogrenciler.forEach(o => { d[o] = '-'; });
  if (k) Object.assign(d, k.durumlar);
  kapat(); S.ders = { grupId: g, grup: k ? k.grup : gr ? gr.ad : 'Grup', tarih: t, saat: s, konu: k ? k.konu : '', durumlar: d, kayit: k || null, kirli: false };
};
/* Konu seçici: önce ünite, sonra konusu. Yazınca bütün listede arar. */
const konuSecici = (liste, son, yazi, is) => {
  const dg = (k, sinif) => `<button type="button" class="${sinif || ''}" data-is="${is}" data-k="${e(k)}" aria-pressed="${k === yazi}">${e(k)}</button>`, a = sade(yazi), tam = liste.find(k => k.konu === yazi);
  if (a && !tam && !S.unite) return [...new Set(liste.filter(k => sade(k.konu + ' ' + k.unite).includes(a)).map(k => k.konu))].slice(0, 12).map(k => dg(k)).join('');
  const u = S.unite || (tam && tam.unite !== tam.konu ? tam.unite : '');
  if (u) return `<p>${e(u)} <button type="button" class="yalin" style="min-height:30px;padding:0 6px" data-is="unite" data-u="">Üniteler</button></p>` + liste.filter(k => k.unite === u).map(k => dg(k.konu)).join('');
  const uniteler = [...new Set(liste.map(k => k.unite))];
  return son.filter(k => !uniteler.includes(k)).slice(0, 2).map(k => dg(k, 'son')).join('') + uniteler.map(x => { const k = liste.filter(y => y.unite === x); return k.length === 1 ? dg(k[0].konu) : `<button type="button" data-is="unite" data-u="${e(x)}">${e(x)} <small>${k.length}</small></button>`; }).join('');
};
const konuOnerileri = () => {
  const sn = new Set(Object.keys(S.ders.durumlar).map(o => ogr(o).sinif)), son = [...new Set(V.dersler.filter(d => d.grupId === S.ders.grupId && d.konu && d.konu !== S.ders.konu).sort((a, b) => b.tarih.localeCompare(a.tarih)).map(d => d.konu))];
  return konuSecici(V.konular.filter(k => sn.has(k.sinif)), son, S.ders.konu, 'konu');
};
/* Yoklama kaydolunca aynı dersin ödevi sorulur */
const dersOdevi = () => {
  const d = S.ders; if (!d.kayit || d.kirli || d.tarih < odevSiniri() || !V.gruplar.some(g => g.id === d.grupId)) return '';
  const o = V.odevler.filter(x => x.grupId === d.grupId && x.verilis === d.tarih);
  if (o.length) return `<div class="sonra"><b>Bu derste verilen ödev</b>${o.map(x => `<button data-is="odevAc" data-id="${e(x.id)}">${e(x.baslik)}</button>`).join('')}</div>`;
  if (d.kayit.odevYok) return '<div class="sonra"><div class="bas" style="margin:0"><b>Bu derste ödev verilmedi.</b><button class="yalin" data-is="odevYok" data-id="' + e(d.kayit.id) + '" data-g="1">Geri al</button></div></div>';
  return `<div class="sonra"><b>Bu derste ödev verdin mi?</b><div class="arac"><button class="ana" data-is="dersOdevVer">Ödevi gir</button><button data-is="odevYok" data-id="${e(d.kayit.id)}">Ödev yoktu</button></div></div>`;
};
/* Yoklamanın üstünde: geçen ders ne işlendi, ödevi kim yapmadı */
const gecenDers = d => {
  const k = V.dersler.filter(x => x.grupId === d.grupId && x.tarih + x.saat < d.tarih + d.saat).sort((a, b) => (a.tarih + a.saat).localeCompare(b.tarih + b.saat)).pop(); if (!k) return '';
  const l = V.odevler.filter(x => x.grupId === d.grupId && x.verilis < d.tarih && x.verilis >= ekle(d.tarih, -14)).sort((a, b) => a.verilis.localeCompare(b.verilis)), o = l.filter(x => x.verilis === k.tarih).pop() || l.pop(), y = o ? sirala(Object.keys(o.durumlar).filter(i => o.durumlar[i] === 'N')) : [];
  const sonuc = !o ? '' : !say(o.durumlar, /[^-]/) ? (o.teslim <= V.bugun ? 'Kontrol edilmedi.' : 'Son teslim ' + gunAy(o.teslim) + '.') : y.length ? y.length + ' kişi yapmadı: ' + y.slice(0, 3).map(i => ogr(i).ad.split(' ')[0]).join(', ') + (y.length > 3 ? ' ve diğerleri.' : '.') : 'Yapmayan yok.';
  return `<div class="gecen"><p>Geçen ders, ${e(gunAy(k.tarih))}: <b>${e(k.konu || 'konu yazılmadı')}</b></p>${o ? `<p>Ödev: ${e(o.baslik)}. ${e(sonuc)}</p><button class="yalin" data-is="odevAc" data-id="${e(o.id)}">${!say(o.durumlar, /[^-]/) && o.teslim <= V.bugun ? 'Ödevi kontrol et' : 'Ödevi aç'}</button>` : ''}</div>`;
};
const dersAyrinti = () => {
  const d = S.ders;
  return `<header>${geri}<h2>${e(d.grup)}</h2><p>${e(uzun(d.tarih))}, ${d.saat}</p></header>
  ${d.tarih > V.bugun ? bos('', 'Bu dersin günü gelmedi. Yoklama ders günü açılır.') : `${gecenDers(d)}<div><label for="konu"><span>İşlenen konu</span><input id="konu" maxlength="200" autocomplete="off" value="${e(d.konu)}"></label><div class="konular tek" id="konular">${konuOnerileri()}</div></div>
  <div><div class="arac"><button class="ana" data-is="hepsi" data-d="G">Hepsi geldi</button><button class="yalin" data-is="hepsi" data-d="-">Temizle</button></div>
  <ul class="satirlar" style="margin-top:12px">${sirala(Object.keys(d.durumlar)).map(id => { const o = ogr(id), x = d.durumlar[id]; return `<li class="ogr"><b>${e(o.ad)} <small>${e(sube(o))}</small></b><div class="isaret" role="group" aria-label="${e(o.ad)}">
  ${[['G', 'Geldi', 'r1'], ['K', 'Geç', 'r2'], ['Y', 'Gelmedi', 'r3']].map(b => `<button class="${b[2]}" data-is="durum" data-o="${e(id)}" data-d="${b[0]}" aria-pressed="${x[0] === b[0]}">${b[1]}</button>`).join('')}
  <button class="ayri r4" data-is="kitap" data-o="${e(id)}" aria-pressed="${/x$/.test(x)}" ${/^[GK]/.test(x) ? '' : 'disabled'}>Kitap yok</button></div></li>`; }).join('')}</ul></div>
  <div class="kaydet"><p id="ozet">${dersOzeti()}</p><button class="ana" data-is="dersKaydet" id="kaydetDugme" ${d.kirli ? '' : 'disabled'}>${d.kayit && !d.kirli ? 'Kaydedildi' : 'Kaydet'}</button></div>
  <div id="odevAlan">${dersOdevi()}</div><div id="veliAlan">${veliPaneli()}</div>
  ${d.kayit ? '<button class="yalin sil" data-is="dersSil" style="justify-self:start">Bu yoklamayı sil</button>' : ''}`}`;
};
const dersOzeti = () => { const d = S.ders.durumlar, b = say(d, /^-/); return `${say(d, /^[GK]/)} geldi, ${say(d, /^Y/)} gelmedi${b ? `, <b class="im k">${b} işaretsiz</b>` : ''}`; };

/* Kaydedilmemiş işaretler telefonda saklanır; sayfa kapansa da geri gelir. */
const taslakAnahtar = () => 'hocaTaslak_' + V.ben.id;
const taslakYaz = () => { if (!V || V.rol !== 'hoca') return; const d = S.ders, o = S.odev; sakli(taslakAnahtar(), d && d.kirli ? JSON.stringify({ t: 'ders', g: d.grupId, tarih: d.tarih, saat: d.saat, konu: d.konu, durumlar: d.durumlar, z: Date.now() }) : o && o.kirli ? JSON.stringify({ t: 'odev', id: o.kayit.id, durumlar: o.durumlar, z: Date.now() }) : null); };
const taslakSor = () => {
  let t = null; try { t = JSON.parse(sakli(taslakAnahtar())); } catch (h) { /* bozuk taslak yok sayılır */ }
  if (!t || Date.now() - t.z > 3 * 864e5) return;
  const k = t.t === 'odev' && V.odevler.find(o => o.id === t.id), g = t.t === 'ders' && V.gruplar.find(x => x.id === t.g); if (!k && !g) { sakli(taslakAnahtar(), null); return; }
  pencere('Kaydedilmemiş işaretlerin var', (k ? k.baslik + ' ödevi' : g.ad + ', ' + uzun(t.tarih) + ' ' + t.saat + ' yoklaması') + ' yarım kalmış. Kaldığın yerden devam etmek ister misin?', 'Devam et', 'Sil').then(evet => {
    if (!evet) { sakli(taslakAnahtar(), null); return; }
    if (k) { odevAc(k); S.sekme = 'odevler'; Object.keys(t.durumlar).forEach(i => { if (i in S.odev.durumlar) S.odev.durumlar[i] = t.durumlar[i]; }); S.odev.kirli = true; } else { dersAc(t.g, t.tarih, t.saat); S.sekme = 'yoklama'; S.alt = 'gunluk'; S.gun = t.tarih; S.ders.konu = t.konu; Object.keys(t.durumlar).forEach(i => { if (i in S.ders.durumlar) S.ders.durumlar[i] = t.durumlar[i]; }); S.ders.kirli = true; }
    yukari();
  });
};

/* ================================================================== veliye mesaj */
const imza = () => '\n' + [V.ben.ad, V.kurum].filter(Boolean).join(', ');
const yoklamaMesaji = (o, x) => {
  const d = S.ders, konu = d.konu ? ' İşlenen konu: ' + d.konu + '.' : '';
  return `Sayın Velimiz, ${o.ad} ${uzun(d.tarih)} günü saat ${d.saat} ${V.ben.ders} dersine ` + (x[0] === 'Y' ? 'katılmadı.' : (x[0] === 'K' ? 'geç katıldı.' : 'katıldı.') + konu + (/x$/.test(x) ? ' Ders kitabını getirmedi.' : '')) + imza();
};
const odevMesaji = (o, x, cesit) => {
  const d = S.odev.kayit;
  if (cesit === 'B') return `Sayın Velimiz, ${o.ad} için ${V.ben.ders} ödevi: ${d.baslik}.${d.aciklama ? ' ' + d.aciklama : ''}\nSon teslim: ${uzun(d.teslim)}.` + imza();
  return `Sayın Velimiz, ${o.ad} “${d.baslik}” adlı ${V.ben.ders} ödevini ` + { Y: 'yaptı.', K: 'kısmen yaptı.', N: 'yapmadı.', G: 'ders günü gelmediği için gösteremedi.' }[x] + imza();
};
const mesajListesi = () => {
  const y = !!S.ders, c = y ? 'Y' : S.mesaj, k = y ? S.ders.kayit : S.odev.kayit;
  return sirala(Object.keys(k.durumlar)).filter(o => c === 'B' || k.durumlar[o] !== '-').map(id => { const o = ogr(id), x = k.durumlar[id]; return { id, o, no: telefon(o.tel), acildi: k.mesajlar.includes(c + ':' + id), metin: y ? yoklamaMesaji(o, x) : odevMesaji(o, x, c) }; });
};
const mesajSirasi = (l, is, geriIs) => {
  const sira = l.find(m => m.no && !m.acildi), kalan = l.filter(m => m.no && !m.acildi).length;
  return `${sira ? waDugme(sira.o.tel, sira.metin, `Sıradaki: ${e(sira.o.ad)} <small style="color:inherit">(${kalan} kaldı)</small>`, 'wa', is, `data-o="${e(sira.id)}"`) : '<p class="im m">Numarası olan bütün veliler için WhatsApp açıldı.</p>'}
  <ul>${l.map(m => `<li><span>${e(m.o.ad)}<br><small>${e(m.no ? m.o.tel : m.o.tel ? 'Numara hatalı: ' + m.o.tel : 'Numara yok')}</small></span>${!m.no ? '' : m.acildi ? `<button class="yalin" data-is="${geriIs}" data-o="${e(m.id)}" aria-label="${e(m.o.ad)} için işareti kaldır">Açıldı, geri al</button>` : waDugme(m.o.tel, m.metin, 'Yaz', ' ', is, `data-o="${e(m.id)}"`)}</li>`).join('')}</ul>`;
};
const veliPaneli = () => {
  const h = S.ders || S.odev;
  if (!h.kayit || h.kirli) return h.kirli ? '<p class="bos">Veli mesajları kaydettikten sonra hazırlanır.</p>' : '';
  const l = mesajListesi();
  return `<div class="veli"><h3>Velilere yaz</h3>${S.odev && (S.odev.kayit.teslim >= V.bugun || S.mesaj === 'B') ? `<div class="arac"><button data-is="mesajTur" data-m="B" class="${S.mesaj === 'B' ? 'ana' : ''}" aria-pressed="${S.mesaj === 'B'}">Ödevi bildir</button><button data-is="mesajTur" data-m="S" class="${S.mesaj === 'S' ? 'ana' : ''}" aria-pressed="${S.mesaj === 'S'}">Sonucu bildir</button></div>` : ''}
  ${l.length ? `<p><small>WhatsApp mesaj yazılı halde açılır, gönder tuşuna sen basarsın.</small></p>${mesajSirasi(l, 'yaz', 'yazGeri')}` : '<p><small>Sonuç mesajı için önce öğrencileri işaretleyip kaydet.</small></p>'}</div>`;
};
const mesajYaz = async (id, acildi) => {
  const h = S.ders || S.odev; if (!h || !h.kayit) return;
  const kod = S.ders ? 'Y' : S.mesaj, kayit = h.kayit;
  kayit.mesajlar = kayit.mesajlar.filter(m => m !== kod + ':' + id).concat(acildi ? kod + ':' + id : []);
  sec('#veliAlan').innerHTML = veliPaneli();
  const s = await islem('mesajIsaretle', { id: kayit.id, ogrenci: id, cesit: kod, acildi }); if (s) kayit.mesajlar = s;
};

/* Haftalık özet: bir hafta, bir öğrenci, tek mesaj */
const haftalikMesaj = id => {
  const b = haftaBasi(), o = ogr(id), y = V.dersler.filter(d => d.tarih >= b).map(d => d.durumlar[id]).filter(x => x && x !== '-'), od = V.odevler.filter(d => d.teslim >= b && d.teslim <= ekle(b, 6) && /^[YKN]$/.test(d.durumlar[id] || '')), bb = V.birebirler.filter(x => x.ogrenci === id && x.durum === 'Yapıldı' && x.tarih >= b);
  const konu = [...new Set(V.dersler.filter(d => d.tarih >= b && /^[GK]/.test(d.durumlar[id] || '') && d.konu).map(d => d.konu))];
  if (!y.length && !od.length && !bb.length) return '';
  const l = [];
  if (y.length) l.push(`Yoklama: ${y.length} dersin ${y.filter(x => x !== 'Y').length} tanesine katıldı.`);
  if (konu.length) l.push('İşlenen konular: ' + konu.join(', ') + '.');
  od.forEach(d => l.push(`Ödev: “${d.baslik}” ${{ Y: 'yapıldı', K: 'kısmen yapıldı', N: 'yapılmadı' }[d.durumlar[id]]}.`));
  if (bb.length) l.push(`Birebir: ${bb.reduce((a, x) => a + x.sure, 0)} dakika${bb.some(x => x.konu) ? ' (' + [...new Set(bb.map(x => x.konu).filter(Boolean))].join(', ') + ')' : ''}.`);
  return `Sayın Velimiz, ${o.ad} için bu haftanın ${V.ben.ders} özeti:\n${l.join('\n')}` + imza();
};
EKRAN['hoca.haftalik'] = () => {
  const l = sirala(benimOgr()).filter(id => sinifUyar([id])).map(id => ({ id, o: ogr(id), no: telefon(ogr(id).tel), metin: haftalikMesaj(id), acildi: V.haftalik.includes(id) })).filter(m => m.metin);
  return `${baslik('Haftalık veli özeti', `${gunAy(haftaBasi())} ile ${gunAy(V.bugun)} arasındaki yoklama, ödev ve birebirler tek mesajda toplanır. Tek tek yazmak yerine hafta sonunda bunu gönderebilirsin.`)}${sinifSekmeleri()}
  <section class="kart"><div class="veli">${l.length ? mesajSirasi(l, 'hYaz', 'hYazGeri') : bos('Bu hafta kayıt yok', 'Yoklama, ödev ya da birebir girdikçe özet burada oluşur.')}</div></section>`;
};
const haftalikYaz = async (id, acildi) => { V.haftalik = V.haftalik.filter(x => x !== id).concat(acildi ? id : []); tazele(); await islem('haftalikIsaretle', { ogrenci: id, acildi }); };

/* ================================================================== hoca: ödev */
EKRAN['hoca.odevler'] = () => {
  const l = V.odevler.map(o => [o, odevDurumu(o)]).filter(x => sinifUyar(Object.keys(x[0].durumlar))), acik = x => /kontrol|suren/.test(x[1][0]);
  const goster = l.filter(x => S.suz === 'tumu' || (S.suz === 'onay' ? !acik(x) : acik(x))).sort((a, b) => S.suz === 'guncel' ? a[0].teslim.localeCompare(b[0].teslim) : b[0].teslim.localeCompare(a[0].teslim));
  const liste = `<div class="bas">${bolum('suz', [['guncel', 'Güncel'], ['onay', 'Biten'], ['tumu', 'Tümü']], S.suz)}<div class="arac"><button data-is="odevGecmis">Geçmiş ödev</button><button class="ana" data-is="odevYeni">Ödev ver</button></div></div>
  ${goster.length ? `<ul class="satirlar">${goster.map(([o, d]) => `<li><button class="satir dar" data-is="odevAc" data-id="${e(o.id)}" aria-current="${!!(S.odev && S.odev.kayit.id === o.id)}"><span><small><i class="renk" style="${RENK(ogr(Object.keys(o.durumlar)[0]).sinif)}"></i>${e(odevKimin(o))}</small><b>${e(o.baslik)}</b><small>${o.yapan} / ${o.toplam} yaptı${say(o.durumlar, /^-/) ? ', ' + say(o.durumlar, /^-/) + ' boş' : ''}</small></span><span class="im ${d[2]}">${e(d[1])}</span></button></li>`).join('')}</ul>` : bos('', S.suz === 'guncel' ? 'Güncel ödevin yok.' : 'Bu bölümde ödev yok.')}`;
  return baslik('Ödevler') + sinifSekmeleri() + ikili(liste, S.odevForm ? odevFormu() : S.odev && odevAyrinti(), bos('Ödev seç', 'Kim yaptı, kim yapmadı burada işaretlenir.'));
};
const odevAc = o => { kapat(); S.odev = { kayit: o, durumlar: { ...o.durumlar }, kirli: false }; S.mesaj = o.teslim < V.bugun || say(o.durumlar, /[^-]/) ? 'S' : 'B'; };
const ODEV_ISARET = [['Y', 'Yaptı', 'r1'], ['K', 'Kısmen', 'r2'], ['N', 'Yapmadı', 'r3'], ['G', 'Gelmedi', 'r4']];
const odevAyrinti = () => {
  const o = S.odev.kayit, d = S.odev.durumlar, durum = odevDurumu(o);
  return `<header>${geri}<h2>${e(o.baslik)}</h2><p>${e(odevKimin(o))}. ${e(kisa(o.verilis))} verildi, son teslim ${e(kisa(o.teslim))}.${o.sonradan ? ' Sonradan girildi.' : ''}</p>${o.aciklama ? `<p>${e(o.aciklama)}</p>` : ''}<p><span class="im ${durum[2]}">${e(durum[1])}</span></p></header>
  <div class="arac"><button data-is="odevDuzenle">Düzenle</button><button data-is="odevKopya">Aynısını yeniden ver</button><button class="yalin sil" data-is="odevSil">Sil</button></div>
  <div><div class="arac"><button class="ana" data-is="bosYapti">Boşları “Yaptı” yap</button><button class="yalin" data-is="odevTemizle">Temizle</button></div>
  <ul class="satirlar" style="margin-top:12px">${sirala(Object.keys(d)).map(id => { const x = ogr(id); return `<li class="ogr"><b>${e(x.ad)} <small>${e(sube(x))}</small></b><div class="isaret" role="group" aria-label="${e(x.ad)}">${ODEV_ISARET.map(b => `<button class="${b[2]}" data-is="odevDurum" data-o="${e(id)}" data-d="${b[0]}" aria-pressed="${d[id] === b[0]}">${b[1]}</button>`).join('')}</div></li>`; }).join('')}</ul></div>
  <div class="kaydet"><p id="ozet">${odevOzeti()}</p><button class="ana" data-is="odevIsle" id="kaydetDugme" ${S.odev.kirli ? '' : 'disabled'}>${S.odev.kirli || !say(o.durumlar, /[^-]/) ? 'Kaydet' : 'Kaydedildi'}</button></div><div id="veliAlan">${veliPaneli()}</div>`;
};
const odevOzeti = () => { const d = S.odev.durumlar, b = say(d, /^-/); return b ? `${say(d, /^Y/)} yaptı, <b class="im k">${b} işaretsiz</b>` : `${say(d, /^Y/)} yaptı, ${say(d, /^N/)} yapmadı`; };
const odevGrubu = f => [...new Set([...(f.hedef.length === 1 ? hedefOgr(f.hedef[0]) : []), ...f.ilk])];
/* Teslim günü geçmişse kimin yaptığı aynı ekranda işaretlenir */
const sonucluMu = f => !f.id && f.hedef.length === 1 && f.teslim < V.bugun;
const odevYeniForm = x => ({ hedef: [], konu: '', soru: '', kitap: '', kitapYeni: false, s1: '', s2: '', aciklama: '', verilis: V.bugun, teslim: ekle(V.bugun, 7), ogr: [], ilk: [], durumlar: {}, acik: false, kirli: false, ...x });
/* Hedef değişince öğrenci listesi ve önerilen tarihler yenilenir */
const hedefKur = f => {
  const tek = f.hedef.length === 1 ? f.hedef[0] : ''; f.ogr = tek && tek !== BB ? hedefOgr(tek).slice() : tek === BB && bbOgr().length === 1 ? bbOgr() : []; f.acik = tek === BB; f.durumlar = {};
  if (f.gecmis && tek && !f.tarihElle) { const v = tek === BB ? ekle(V.bugun, -7) : oncekiDers(tek, V.bugun); f.verilis = v && v >= odevSiniri() ? v : ekle(V.bugun, -7); const t = tek === BB ? '' : sonrakiDers(tek, f.verilis); f.teslim = t && t < V.bugun ? t : ekle(V.bugun, -1); if (f.teslim < f.verilis) f.teslim = f.verilis; } else if (!f.gecmis && tek && tek !== BB && !f.tarihElle) f.teslim = sonrakiDers(tek, f.verilis) || ekle(f.verilis, 7);
};
const cip = (is, l, secili) => `<div class="cip">${l.filter((x, i) => x[0] && l.findIndex(z => z[0] === x[0]) === i).map(x => `<button type="button" data-is="${is}" data-t="${x[0]}" aria-pressed="${x[0] === secili}">${e(x[1])}</button>`).join('')}</div>`;
/* Kayıttan forma: konu, soru sayısı, kitap ve sayfa ayrı alanlardır, ödevin adı bunlardan oluşur */
const odevAlani = o => { const s = String(o.sayfa || '').split('-'); return { konu: o.konu || (o.kitap ? '' : o.baslik), soru: o.soru || '', kitap: o.kitap || '', s1: s[0] || '', s2: s[1] || '' }; };
const odevSayfa = f => (f.kitap.trim() && f.s1 ? f.s1 + (f.s2 && f.s2 !== f.s1 ? '-' + f.s2 : '') : '');
const odevAdi = f => { const k = f.kitap.trim(), s = odevSayfa(f); return [f.konu.trim(), k && k + (s ? ' s. ' + s : ''), f.soru === ISLENEN ? 'işlediğimiz yere kadar' : f.soru && f.soru + ' soru'].filter(Boolean).join(', '); };
const SORU = ['10', '20', '30', '40', '50', '60'];
const ofKitaplar = f => { const g = V.gruplar.filter(x => !f.hedef.length || f.hedef[0] === BB || f.hedef.includes(x.id)); return [...new Set([...(f.kitap && !f.kitapYeni ? [f.kitap] : []), ...g.flatMap(x => x.kitaplar || [])])].slice(0, 12); };
const ofSiniflar = f => { const l = f.hedef.length ? [...f.hedef.flatMap(hedefOgr), ...f.ilk] : []; return l.length ? ['5', '6', '7', '8'].filter(s => l.some(o => ogr(o).sinif === s)) : siniflar(); };
/* Dokununca açılan konu listesi: önce grubun son işledikleri, sonra ünite ünite bütün konular. Yazınca süzülür. */
const ofKonuListe = () => {
  const f = S.odevForm, a = sade(S.ofAra), sn = ofSiniflar(f), dg = k => `<button type="button" data-is="ofKonuSec" data-k="${e(k)}" aria-pressed="${k === f.konu}">${e(k)}</button>`;
  const son = a ? [] : [...new Set(V.dersler.filter(d => d.konu && f.hedef.includes(d.grupId)).sort((x, y) => (y.tarih + y.saat).localeCompare(x.tarih + x.saat)).map(d => d.konu))].slice(0, 3);
  return (son.length ? '<p>Son işlenenler</p>' + son.map(dg).join('') : '') + sn.map(s => {
    const l = V.konular.filter(k => k.sinif === s && (!a || sade(k.konu + ' ' + k.unite).includes(a))); if (!l.length) return '';
    return (sn.length > 1 ? `<p><b>${s}. sınıf</b></p>` : son.length && l[0].unite === l[0].konu ? '<p>Bütün konular</p>' : '') + [...new Set(l.map(k => k.ders || ''))].map(ders => { const dl = l.filter(k => (k.ders || '') === ders); return (ders ? `<p><b>${e(ders)}</b></p>` : '') + [...new Set(dl.map(k => k.unite))].map(u => { const k = dl.filter(x => x.unite === u); return (k.length === 1 && k[0].konu === u ? '' : `<p>${e(u)}</p>`) + k.map(x => dg(x.konu)).join(''); }).join(''); }).join('');
  }).join('') || '<p>Listede yok, yazdığın gibi kaydedilir.</p>';
};
const ofKonuAcik = acik => { const l = sec('#ofKonular'); S.ofAcik = acik; if (!l) return; if (acik) { l.innerHTML = ofKonuListe(); l.scrollTop = 0; } l.hidden = !acik; sec('#ofKonu').setAttribute('aria-expanded', acik); if (acik && innerWidth < 900) sec('#ofKonuKap').scrollIntoView({ block: 'start' }); };
const ofOnizle = () => { const a = odevAdi(S.odevForm), p = sec('#ofAdi'); if (p) p.innerHTML = a ? 'Ödev şöyle görünecek: <b>' + e(a) + '</b>' : ''; };
const odevFormu = () => {
  const f = S.odevForm, tek = f.hedef.length === 1 ? f.hedef[0] : '', liste = odevGrubu(f), sonuclu = sonucluMu(f), grup = tek && tek !== BB, gecen = grup ? oncekiDers(tek, V.bugun) : '', gelecek = grup ? sonrakiDers(tek, f.verilis) : '', dun = ekle(V.bugun, -1);
  const kitaplar = ofKitaplar(f), coklu = f.hedef.length > 1 ? f.hedef.reduce((a, h) => a + hedefOgr(h).length, 0) : 0;
  return `<header>${geri}<h2>${f.id ? 'Ödevi düzenle' : f.gecmis ? 'Geçmiş ödev gir' : 'Ödev ver'}</h2><p>${f.id ? e(odevKimin(V.odevler.find(o => o.id === f.id))) : f.gecmis ? 'Girmeyi unuttuğun ödev, en fazla 2 hafta geriye.' : 'Birden fazla grup seçebilirsin.'}</p></header><form class="form" id="odevForm">
  ${f.id ? '' : `<div><span class="et">Kime</span><div class="hedef">${V.gruplar.map(g => `<button type="button" data-is="ofHedef" data-h="${e(g.id)}" aria-pressed="${f.hedef.includes(g.id)}" style="${RENK(grupSinifi(g))}">${e(g.ad)}</button>`).join('')}${bbOgr().length ? `<button type="button" data-is="ofHedef" data-h="${BB}" aria-pressed="${tek === BB}">Birebir öğrencilerim</button>` : ''}</div>${coklu ? `<p style="margin-top:8px"><small>${f.hedef.length} grupta toplam ${coklu} öğrenci. Her grup için ayrı ödev açılır.</small></p>` : ''}</div>`}
  <div class="acilirKap" id="ofKonuKap"><label for="ofKonu"><span>Konu</span></label><div class="secyaz"><input id="ofKonu" maxlength="160" autocomplete="off" role="combobox" aria-expanded="${S.ofAcik}" aria-controls="ofKonular" value="${e(f.konu)}" placeholder="Listeden seç ya da yaz"><button type="button" data-is="ofKonuAc" aria-label="Konu listesi">${IKON.asagi}</button></div><div class="acilir" id="ofKonular" ${S.ofAcik ? '' : 'hidden'}>${S.ofAcik ? ofKonuListe() : ''}</div></div>
  <div><label for="ofSoru"><span>Soru sayısı</span></label><div class="cip">${SORU.map(n => `<button type="button" data-is="ofSoru" data-n="${n}" aria-pressed="${f.soru === n}">${n}</button>`).join('')}<input id="ofSoru" type="text" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="Yaz" value="${f.soru === ISLENEN || SORU.includes(f.soru) ? '' : e(f.soru)}"><button type="button" data-is="ofSoru" data-n="${ISLENEN}" aria-pressed="${f.soru === ISLENEN}">${ISLENEN}</button></div></div>
  <div><span class="et">Kitap ve sayfa (isteğe bağlı)</span><div class="cip" style="margin-top:0">${kitaplar.map(k => `<button type="button" data-is="ofKitap" data-k="${e(k)}" aria-pressed="${!f.kitapYeni && f.kitap === k}">${e(k)}</button>`).join('')}<button type="button" data-is="ofKitapYeni" aria-pressed="${f.kitapYeni}">${kitaplar.length ? 'Başka kitap' : 'Kitap yaz'}</button></div>
  ${f.kitapYeni ? `<input id="ofKitapAd" maxlength="60" autocomplete="off" style="margin-top:9px" value="${e(f.kitap)}" placeholder="Kitabın adı" aria-label="Kitabın adı">` : ''}${f.kitapYeni || f.kitap ? `<div class="sayfa"><label for="ofS1">Sayfa</label><input id="ofS1" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${e(f.s1)}" aria-label="İlk sayfa"><span>ile</span><input id="ofS2" type="text" inputmode="numeric" maxlength="4" autocomplete="off" value="${e(f.s2)}" aria-label="Son sayfa"><span>arası</span></div>` : ''}</div>
  <p id="ofAdi">${odevAdi(f) ? 'Ödev şöyle görünecek: <b>' + e(odevAdi(f)) + '</b>' : ''}</p>
  <div><label for="ofVerilis"><span>Ne zaman verildi</span><input type="date" id="ofVerilis" data-is-c="ofTarih" min="${f.id && f.verilis < odevSiniri() ? f.verilis : odevSiniri()}" max="${V.bugun}" value="${f.verilis}"></label>${cip('ofVer', [[V.bugun, 'Bugün'], [gecen >= odevSiniri() ? gecen : '', 'Geçen ders, ' + (gecen ? gunAy(gecen) : '')], [dun, 'Dün'], [ekle(V.bugun, -7), '1 hafta önce']], f.verilis)}</div>
  <div><label for="ofTeslim"><span>Son teslim</span><input type="date" id="ofTeslim" data-is-c="ofTarih" min="${f.verilis}" value="${f.teslim}"></label>${cip('ofTes', [[gelecek, 'Sonraki ders, ' + (gelecek ? gunAy(gelecek) : '')], ...(f.verilis < V.bugun ? [[dun >= f.verilis ? dun : '', 'Dün'], [V.bugun, 'Bugün']] : []), [ekle(V.bugun, 1), 'Yarın'], [ekle(f.verilis, 7), '1 hafta sonra']], f.teslim)}</div>
  <label for="ofAciklama"><span>Açıklama (isteğe bağlı)</span><textarea id="ofAciklama" maxlength="500">${e(f.aciklama)}</textarea></label>
  ${liste.length ? `<div><div class="bas" style="margin-bottom:6px"><h3 id="ofSayi">${f.ogr.length} öğrenci</h3><div class="arac">${f.acik ? `<button type="button" class="yalin" data-is="ofHepsi">${f.ogr.length === liste.length ? 'Hiçbiri' : 'Hepsi'}</button>` : ''}<button type="button" class="yalin" data-is="ofListe">${f.acik ? 'Listeyi kapat' : 'Öğrencileri seç'}</button></div></div>${f.acik ? `<div class="sec">${sirala(liste).map(id => `<label><input type="checkbox" data-is-c="ofOgr" value="${e(id)}" ${f.ogr.includes(id) ? 'checked' : ''}><span>${e(ogr(id).ad)} <small>${e(sube(ogr(id)))}</small></span></label>`).join('')}</div>` : ''}</div>` : ''}
  ${sonuclu && f.ogr.length ? `<div><div class="bas" style="margin-bottom:2px"><h3>Kim yaptı?</h3><button type="button" data-is="ofYapti">Hepsi yaptı</button></div><p><small>Teslim günü geçtiği için sonucu da şimdi işaretleyebilirsin. Boş bırakırsan ödev kontrol bekleyenlere düşer.</small></p><ul class="satirlar">${sirala(f.ogr).map(id => `<li class="ogr"><b>${e(ogr(id).ad)} <small>${e(sube(ogr(id)))}</small></b><div class="isaret" role="group" aria-label="${e(ogr(id).ad)}">${ODEV_ISARET.map(b => `<button type="button" class="${b[2]}" data-is="ofDurum" data-o="${e(id)}" data-d="${b[0]}" aria-pressed="${f.durumlar[id] === b[0]}">${b[1]}</button>`).join('')}</div></li>`).join('')}</ul></div>` : ''}
  <div class="kaydet"><button type="button" data-is="vazgec">Vazgeç</button><button class="ana">${f.id ? 'Değişikliği kaydet' : sonuclu ? 'Ödevi kaydet' : f.hedef.length > 1 ? f.hedef.length + ' gruba ver' : 'Ödevi ver'}</button></div></form>`;
};

/* ================================================================== hoca: birebir */
const DURUM = { 'Planlandı': 's', 'Yapıldı': 'm', 'Gelmedi': 'k' };
const bbMesaj = b => {
  const o = ogr(b.ogrenci), konu = b.konu ? ' Konu: ' + b.konu + '.' : '';
  return `Sayın Velimiz, ${o.ad} ` + { 'Planlandı': `için ${uzun(b.tarih)} günü saat ${b.saat} ${V.ben.ders} birebir çalışması planlandı (${b.sure} dakika).${konu}`, 'Yapıldı': `${uzun(b.tarih)} günü ${V.ben.ders} dersinden ${b.sure} dakika birebir çalışma yaptı.${konu}`, 'Gelmedi': `${uzun(b.tarih)} günü saat ${b.saat} için planlanan ${V.ben.ders} birebir çalışmasına gelmedi.` }[b.durum] + imza();
};
const bbKod = b => b.durum === 'Planlandı' ? 'P' : 'D';
const bbDonem = () => ({ hafta: haftaBasi(), otuz: ekle(V.bugun, -30), tumu: '2000-01-01' }[S.donem]);
/* Son 14 günde birebir almamış, eksiği görünen öğrenciler */
const oneriler = () => benimOgr().filter(id => sinifUyar([id]) && !V.birebirler.some(b => b.ogrenci === id && b.durum !== 'Gelmedi' && b.tarih >= ekle(V.bugun, -14))).map(id => {
  const kacan = V.dersler.filter(d => d.durumlar[id] && d.durumlar[id][0] === 'Y' && d.konu && d.tarih >= ekle(V.bugun, -21)).sort((a, b) => b.tarih.localeCompare(a.tarih))[0], l = nedenler(ozetle(id));
  if (kacan) l.push('“' + kacan.konu + '” dersini kaçırdı');
  return { id, l, konu: kacan ? kacan.konu : '' };
}).filter(x => x.l.length).sort((a, b) => b.l.length - a.l.length).slice(0, 5);
EKRAN['hoca.birebir'] = () => {
  const d = V.birebirler.filter(b => b.tarih >= bbDonem() && sinifUyar([b.ogrenci])), yap = d.filter(b => b.durum === 'Yapıldı'), on = oneriler(), pk = V.paketler.filter(p => p.aktif);
  return `${baslik('Birebir çalışmalar', '', '<button class="ana" data-is="bbYeni">Birebir ekle</button>')}${sinifSekmeleri()}
  ${ozetKart([['Yapılan', yap.length, 'birebir'], ['Öğrenci', new Set(yap.map(b => b.ogrenci)).size, 'en az bir birebir alan'], ['Toplam süre', yap.reduce((a, b) => a + b.sure, 0) + ' dk', 'yapılan birebirler'], ['Planlı / gelmedi', d.filter(b => b.durum === 'Planlandı').length + ' / ' + d.filter(b => b.durum === 'Gelmedi').length, 'yaklaşan, gelmeyen']])}
  <section class="kart"><div class="bas">${bolum('bbGor', [['kayit', 'Kayıtlar'], ['ozet', 'Öğrenci özeti']], S.bbGor)}${bolum('donem', [['hafta', 'Hafta'], ['otuz', '30 gün'], ['tumu', 'Tümü']], S.donem)}</div>${d.length > 6 ? arama('Öğrenci ya da konu ara') : ''}<div id="araListe" style="margin-top:12px">${ARA['hoca.birebir']()}</div></section>
  ${on.length ? kart('Birebir önerilenler', `<p><small>Son günlerdeki yoklama, ödev ve deneme kayıtlarına göre. 14 gündür birebir almayanlar listelenir.</small></p><ul class="satirlar">${on.map(x => `<li class="satir">${daire(ogr(x.id))}<span><b>${e(ogr(x.id).ad)}</b><small>${e(buyuk(x.l.join(', ')))}</small></span><button data-is="bbYeni" data-o="${e(x.id)}" data-k="${e(x.konu)}">Planla</button></li>`).join('')}</ul>`) : ''}
  ${pk.length ? kart('Özel ders paketlerim', paketListesi(pk)) : ''}`;
};
const paketListesi = (l, duzenle) => `<ul class="satirlar">${l.map(p => { const kalan = p.saat * 60 - p.dk, sa = dk => Math.floor(dk / 60) + ' saat' + (dk % 60 ? ' ' + dk % 60 + ' dk' : ''); return `<li class="satir">${daire(ogr(p.ogrenci))}<span><b>${e(ogr(p.ogrenci).ad)} <small>${e(sube(ogr(p.ogrenci)))}</small></b><small>${duzenle ? e(p.hoca + ', ' + p.ders) + '. ' : ''}${p.saat} saatlik paket, ${sa(p.dk)} yapıldı</small><div class="cu"><i style="width:${Math.min(100, 100 * p.dk / (p.saat * 60))}%"></i></div></span><span class="im ${kalan <= 300 ? 'k' : 'g'}">${kalan > 0 ? sa(kalan) + ' kaldı' : 'Paket bitti'}${duzenle ? `<br><button class="yalin" data-is="paketDuzenle" data-id="${e(p.id)}">Düzenle</button>` : ''}</span></li>`; }).join('')}</ul>`;
const ARA = {};
ARA['hoca.birebir'] = () => {
  const d = V.birebirler.filter(b => b.tarih >= bbDonem() && sinifUyar([b.ogrenci]) && aranan(ogr(b.ogrenci).ad + ' ' + b.konu));
  if (S.bbGor === 'ozet') {
    const l = [...new Set(d.map(b => b.ogrenci))].map(id => { const x = d.filter(b => b.ogrenci === id), y = x.filter(b => b.durum === 'Yapıldı'); return [id, y.length, y.reduce((a, b) => a + b.sure, 0), x.filter(b => b.durum === 'Gelmedi').length, [...new Set(y.map(b => b.konu).filter(Boolean))]]; }).sort((a, b) => b[1] - a[1] || ogr(a[0]).ad.localeCompare(ogr(b[0]).ad, 'tr'));
    return l.length ? `<ul class="satirlar">${l.map(x => `<li><button class="satir" data-is="dosya" data-id="${e(x[0])}">${daire(ogr(x[0]))}<span><b>${e(ogr(x[0]).ad)} <small>${e(sube(ogr(x[0])))}</small></b><small>${e(x[4].join(', ') || 'İşlenen konu yok')}</small></span><span class="im">${x[1]} birebir, ${x[2]} dk${x[3] ? `<br><span class="im k">${x[3]} kez gelmedi</span>` : ''}</span></button></li>`).join('')}</ul>` : bos('', 'Bu dönemde birebir yok.');
  }
  const p = b => b.durum === 'Planlandı', l = d.sort((a, b) => p(b) - p(a) || (p(a) ? (a.tarih + a.saat).localeCompare(b.tarih + b.saat) : (b.tarih + b.saat).localeCompare(a.tarih + a.saat)));
  return l.length ? `<ul class="satirlar">${l.map(b => {
    const o = ogr(b.ogrenci), acildi = b.mesajlar.includes(bbKod(b) + ':' + b.ogrenci), sonuc = p(b) && b.tarih <= V.bugun;
    return `<li class="bb"><span><b>${e(kisa(b.tarih))}</b><br><small>${b.saat}, ${b.sure} dk</small></span><span><b>${e(o.ad)} <small>${e(sube(o))}</small></b><br><small>${e(b.konu || 'Konu yazılmadı')}${b.not ? '. ' + e(b.not) : ''}</small> <span class="im ${DURUM[b.durum]}" style="display:block">${e(b.durum)}${b.paket ? ', paketten' : ''}</span></span>
    <span class="arac">${sonuc ? `<button class="ana" data-is="bbSonuc" data-id="${e(b.id)}" data-d="Yapıldı">Yapıldı</button><button data-is="bbSonuc" data-id="${e(b.id)}" data-d="Gelmedi">Gelmedi</button>` : ''}${acildi ? `<button class="yalin" data-is="bbYazGeri" data-id="${e(b.id)}">Açıldı, geri al</button>` : waDugme(o.tel, bbMesaj(b), 'Veliye yaz', sonuc ? ' ' : 'wa', 'bbYaz', `data-id="${e(b.id)}"`)}<button class="yalin" data-is="bbDuzenle" data-id="${e(b.id)}">Düzenle</button></span></li>`;
  }).join('')}</ul>` : bos('Bu dönemde birebir yok', 'Kaydettiğin birebirler burada listelenir.');
};
const ogrenciSecenekleri = () => {
  const ad = id => [id, ogr(id).ad + (sube(ogr(id)) ? ', ' + sube(ogr(id)) : '')], b = sirala(benimOgr());
  if (V.rol !== 'hoca') return b.map(ad);
  const d = sirala(V.ogrenciler.filter(o => o.secilir && !b.includes(o.id)).map(o => o.id));
  return [{ grup: 'Öğrencilerim', secenek: b.map(ad) }, ...(d.length ? [{ grup: 'Diğer öğrenciler', secenek: d.map(ad) }] : [])];
};
const bbForm = b => {
  form({ baslik: b.id ? 'Birebiri düzenle' : 'Birebir ekle', alanlar: [
    { id: 'ogrenci', etiket: 'Öğrenci', tur: 'sec', bos: 'Öğrenci seç', secenek: ogrenciSecenekleri(), deger: b.ogrenci },
    { id: 'durum', etiket: 'Durum', tur: 'bolum', secenek: Object.keys(DURUM).map(d => [d, d]), deger: b.durum },
    { id: 'tarih', etiket: 'Tarih', tur: 'date', deger: b.tarih }, { id: 'saat', etiket: 'Saat', tur: 'time', deger: b.saat },
    { id: 'sure', etiket: 'Süre (dakika)', tur: 'number', deger: b.sure }, { id: 'konu', etiket: 'Konu', deger: b.konu }, { id: 'not', etiket: 'Not (veliye gitmez)', deger: b.not, en: 300 },
    ...(V.paketler.some(p => p.aktif) ? [{ id: 'paket', etiket: 'Özel ders paketinden düş', tur: 'sec', bos: 'Hayır, normal birebir', secenek: V.paketler.filter(p => p.aktif || p.id === b.paket).map(p => [p.id, ogr(p.ogrenci).ad + ', ' + p.saat + ' saat']), deger: b.paket }] : []),
  ], kaydet: v => bbKaydet({ ...v, id: b.id }), sil: b.id && (() => bbSil(b.id)), biter: 'Birebir kaydedildi.' });
  const k = sec('#f_konu').parentNode; k.insertAdjacentHTML('afterend', '<div class="konular" id="bbKonular"></div>'); bbKonular();
  sec('#f_sure').parentNode.insertAdjacentHTML('afterend', '<div class="arac">' + [20, 40, 60, 80].map(n => `<button type="button" data-is="bbSure" data-n="${n}">${n} dk</button>`).join('') + '</div>');
};
const bbKonular = () => { const id = sec('#f_ogrenci').value, sn = id ? ogr(id).sinif : ''; sec('#bbKonular').innerHTML = sn ? konuSecici(V.konular.filter(k => k.sinif === sn), [], sec('#f_konu').value, 'bbKonu') : ''; };
const bbKaydet = async v => { const r = await islem('birebirKaydet', v); if (!r) return false; koy(V.birebirler, r.kayit); koy(V.ogrenciler, { ...ogr(r.ogrenci.id), ...r.ogrenci }); V.paketler = r.paketler; return true; };
const bbSil = async id => { if (!await islem('birebirSil', { id })) return false; const b = V.birebirler.find(x => x.id === id); V.birebirler = V.birebirler.filter(x => x !== b); const pk = b.durum === 'Yapıldı' && V.paketler.find(p => p.id === b.paket); if (pk) pk.dk -= b.sure; bildir2('Birebir silindi.', async () => { if (await islem('birebirSil', { id, geriAl: true })) { V.birebirler.push(b); if (pk) pk.dk += b.sure; tazele(); } }); return true; };
const bbMesajIsle = async (b, acildi) => { const kod = bbKod(b); b.mesajlar = acildi ? [kod + ':' + b.ogrenci] : []; tazele(); const s = await islem('mesajIsaretle', { id: b.id, ogrenci: b.ogrenci, cesit: kod, acildi }); if (s) b.mesajlar = s; };
const bildir2 = (m, g) => setTimeout(() => bildir(m, g), 30);

/* ================================================================== hoca: öğrencilerim */
EKRAN['hoca.ogrenciler'] = () => {
  const idler = benimOgr().filter(id => sinifUyar([id])), t = topla(idler.map(id => ozetle(id)));
  const ust = `${baslik('Öğrencilerim', 'Gruplarındaki ve birebir yaptığın öğrenciler. Ayrıntı için ada dokun.', '<button data-is="haftalikAc">Haftalık veli özeti</button>')}${sinifSekmeleri()}`;
  if (!idler.length) return ust + kart('', bos('Henüz öğrencin yok', 'Bir grup kurunca öğrencilerin burada listelenir.', '<button class="ana" data-is="grupYeni">Grup kur</button>'));
  return `${ust}${ozetKart([['Öğrenci', idler.length, siniflar().map(s => s + ': ' + idler.filter(o => ogr(o).sinif === s).length).filter(x => !/: 0$/.test(x)).join(', ')], ['Katılım, 30 gün', yuzde(t.g, t.y), t.y - t.g + ' devamsızlık'], ['Ödev, 30 gün', yuzde(t.d, t.o), t.o - t.d + ' eksik ya da kısmen'], ['Birebir, 30 gün', t.b, 'yapılan çalışma']])}
  <section class="kart"><div class="bas">${bolum('ogGor', [['liste', 'Öğrenciler'], ['konu', 'Konu takibi']], S.ogGor)}</div>${S.ogGor === 'liste' ? arama('Öğrenci ara') + `<div id="araListe" style="margin-top:12px">${ARA['hoca.ogrenciler']()}</div>` : konuTakibi()}</section>`;
};
const ogrenciSatiri = (o, x) => { const n = nedenler(x); return `<li><button class="ogrsat" data-is="dosya" data-id="${e(o.id)}">${daire(o)}<div><b style="font-weight:600">${e(o.ad)}</b> <small>${e(sube(o))}</small></div><span class="ol"><em>Katılım</em>${cubukla(x.g, x.y, .8)}</span><span class="ol"><em>Ödev</em>${cubukla(x.d, x.o, .6)}</span><span class="ol"><em>Son net</em>${x.net && x.net.length ? net(x.net[x.net.length - 1]) + ' net' : x.b + ' birebir'}</span><span class="im ${n.length ? 'k' : 'm'}">${n.length ? 'Takip' : 'Yolunda'}</span></button></li>`; };
ARA['hoca.ogrenciler'] = () => { const l = sirala(benimOgr()).filter(id => sinifUyar([id]) && aranan(ogr(id).ad)); return l.length ? `<ul class="satirlar">${l.map(id => ogrenciSatiri(ogr(id), ozetle(id))).join('')}</ul>` : bos('', 'Uyan öğrenci yok.'); };
const konuTakibi = () => {
  const l = S.sinif ? [S.sinif] : siniflar();
  return l.map(s => {
    const k = V.konular.filter(x => x.sinif === s), kayit = V.dersler.filter(d => d.konu && Object.keys(d.durumlar).some(o => ogr(o).sinif === s)), diger = [...new Set(kayit.map(d => d.konu))].filter(x => !k.some(y => y.konu === x)), hepsi = [...k, ...diger.map(x => ({ unite: 'Kendi yazdıkların', konu: x }))], oldu = x => kayit.some(d => d.konu === x.konu), n = hepsi.filter(oldu).length;
    return `<div style="margin-bottom:26px;${RENK(s)}"><div class="bas" style="margin-bottom:4px"><h3>${s}. sınıf</h3><span class="im g">${n} / ${hepsi.length} konu işlendi</span></div><div class="cu" style="margin:0 0 10px"><i style="width:${hepsi.length ? 100 * n / hepsi.length : 0}%"></i></div>${hepsi.length ? `<ul class="satirlar">${[...new Set(hepsi.map(x => x.unite))].map(u => { const ks = hepsi.filter(x => x.unite === u), tek = ks.length === 1 && ks[0].konu === u, yaz = x => { const d = kayit.filter(y => y.konu === x.konu).sort((a, b) => b.tarih.localeCompare(a.tarih)); return `<div class="satir dar" style="padding:7px 0"><span>${tek ? `<b>${e(x.konu)}</b>` : e(x.konu)}</span><span class="im ${d.length ? 'm' : 'g'}">${d.length ? d.length + ' ders, ' + e(gunAy(d[0].tarih)) : 'İşlenmedi'}</span></div>`; }; return `<li style="padding:6px 0">${tek ? '' : `<b style="display:block;padding:6px 0 2px">${e(u)}</b>`}${ks.map(yaz).join('')}</li>`; }).join('')}</ul>` : bos('', 'Bu sınıf için konu listesi yok. Yoklamaya yazdığın konular burada birikir.')}</div>`;
  }).join('');
};

/* ================================================================== hoca: denemeler */
EKRAN['hoca.denemeler'] = () => {
  const l = V.denemeler.filter(d => !S.sinif || d.sinif === S.sinif).sort((a, b) => b.tarih.localeCompare(a.tarih)), ders = V.ben.ders, sirali = l.slice().reverse().slice(-6);
  const d = l.find(x => x.id === S.deneme) || (innerWidth >= 900 ? l[0] : null);
  const liste = `<div class="bas"><h3>${l.length} deneme</h3><button data-is="yukleAc">Excel'den yükle</button></div>${l.length ? `<ul class="satirlar">${l.map(x => `<li><button class="satir dar" data-is="denemeSec" data-id="${e(x.id)}" aria-current="${!!d && d.id === x.id}"><span><small><i class="renk" style="${RENK(x.sinif)}"></i>${x.sinif}. sınıf, ${e(gunAy(x.tarih))}${x.brans ? ', branş' : ''}</small><b>${e(x.ad)}</b></span><span class="im">${net(x.ort[ders])}<br><small>${e(ders)} ort.</small></span></button></li>`).join('')}</ul>` : bos('Henüz deneme yok', 'İdare sonuçları yükleyince kendi dersinin netleri burada görünür. Kendi branş denemeni de yükleyebilirsin.')}`;
  let ay = '';
  if (d) {
    const onceki = l.filter(x => x.tarih < d.tarih && x.sinif === d.sinif && !!x.brans === !!d.brans)[0], s = d.sonuc.filter(x => x.x).sort((a, b) => b.x.n - a.x.n), soru = (d.dersler[0] || {}).soru;
    ay = `<header>${geri}<h2>${e(d.ad)}</h2><p>${d.sinif}. sınıf, ${e(uzun(d.tarih))}. ${e(ders)} ${soru} soru. Sınıf ortalaması ${net(d.ort[ders])} net${d.brans ? '' : ', toplam ' + net(d.ort.Toplam)}.</p></header>
    ${s.length ? `<div class="kaydir"><table><thead><tr><th>Öğrencim</th><th>D / Y</th><th>Net</th><th>Değişim</th>${d.brans ? '' : '<th>Toplam</th>'}</tr></thead><tbody>${s.map(x => { const o2 = onceki && (onceki.sonuc.find(y => y.o === x.o) || {}).x, f = o2 ? x.x.n - o2.n : null; return `<tr><td><button class="yalin" style="padding:0;text-align:left;min-height:32px" data-is="dosya" data-id="${e(x.o)}">${e(ogr(x.o).ad)}</button></td><td>${'d' in x.x ? x.x.d + ' / ' + x.x.y : '–'}</td><td><b>${net(x.x.n)}</b></td><td class="${f == null ? '' : f >= 0 ? 'im m' : 'im k'}">${f == null ? '–' : (f > 0 ? '+' : '') + net(f)}</td>${d.brans ? '' : `<td>${net(x.t)}</td>`}</tr>`; }).join('')}</tbody></table></div>` : bos('', 'Bu denemede öğrencilerinden sonuç yok.')}
    ${d.benim ? `<div class="arac"><button data-is="yukleAc" data-id="${e(d.id)}">Yeniden yükle</button><button class="yalin sil" data-is="denemeSil" data-id="${e(d.id)}">Sil</button></div>` : ''}`;
  }
  return `${baslik('Denemeler', ders + ' netleri ve toplam net, yalnızca kendi öğrencilerin.')}${sinifSekmeleri()}${sirali.length > 1 && (S.sinif || new Set(l.map(x => x.sinif)).size === 1) ? kart(ders + ' ortalaması', grafik(sirali.map(x => ({ e: gunAy(x.tarih), v: x.ort[ders] || 0 })))) : ''}${ikili(liste, ay, bos('Deneme seç', 'Öğrencilerinin netleri burada açılır.')).replace('class="iki acik"', `class="iki ${S.deneme || innerWidth >= 900 ? 'acik' : ''}"`)}`;
};

/* ================================================================== gruplar (hoca ve idare) */
const grupEkrani = () => {
  const idare = V.rol === 'idare', l = V.gruplar.slice().sort((a, b) => (a.hoca + a.ad).localeCompare(b.hoca + b.ad, 'tr'));
  const liste = `<div class="bas"><h3>${l.length} grup</h3><button class="ana" data-is="grupYeni">Yeni grup</button></div>
  ${l.length ? `<ul class="satirlar">${l.map(g => `<li><button class="satir dar" data-is="grupAc" data-id="${e(g.id)}" aria-current="${!!(S.grup && S.grup.id === g.id)}"><span><b>${e(g.ad)}</b><small>${idare ? e(g.hoca) + ', ' : ''}${g.saatler.length ? g.saatler.map(s => GUN[s.g - 1] + ' ' + s.s).join(', ') : 'Ders saati eklenmedi'}</small></span><span class="im g">${g.ogrenciler.length} öğrenci</span></button></li>`).join('')}</ul>` : bos('', 'Henüz grup yok.')}`;
  return baslik(idare ? 'Gruplar' : 'Gruplarım', 'Ders saati eklenen grup, yoklamaya kendiliğinden gelir.') + ikili(liste, S.grup && grupFormu(), bos('Grup seç', 'Öğrencileri ve ders saatlerini buradan düzenlersin.'));
};
EKRAN['hoca.gruplar'] = grupEkrani; EKRAN['idare.gruplar'] = grupEkrani;
/* Aynı hocanın aynı saatte iki grubu ya da öğrencinin çakışan dersi varsa uyarır. */
const cakisma = () => { const g = S.grup, h = V.rol === 'idare' ? g.hocaId : V.ben.id, l = []; V.gruplar.filter(x => x.id !== g.id && x.hocaId === h).forEach(x => x.saatler.forEach(s => { if (g.saatler.some(y => y.g === s.g && y.s === s.s)) l.push(GUNU[s.g - 1] + ' ' + s.s + ' saatinde “' + x.ad + '” da var.'); })); return l.length ? `<p class="im k">${e(l.join(' '))}</p>` : ''; };
const grupFormu = () => {
  const g = S.grup, idare = V.rol === 'idare', kayit = V.gruplar.find(x => x.id === g.id);
  return `<header>${geri}<h2>${g.id ? 'Grubu düzenle' : 'Yeni grup'}</h2></header><form class="form" id="grupForm">
  ${idare ? `<label for="gfHoca"><span>Hoca</span><select id="gfHoca" ${g.id ? 'disabled' : ''}><option value="">Hoca seç</option>${V.hocalar.map(h => `<option value="${e(h.id)}" ${h.id === g.hocaId ? 'selected' : ''}>${e(h.ad)}, ${e(h.ders)}</option>`).join('')}</select></label>` : ''}
  <label for="gfAd"><span>Grubun adı</span><input id="gfAd" maxlength="60" autocomplete="off" value="${e(g.ad)}" placeholder="8. sınıf Fen LGS"></label>
  <div><h3 style="margin-bottom:8px">Haftalık ders saatleri</h3>${g.saatler.map((s, i) => `<div class="saatsat"><select id="gfGun${i}" data-is-c="gfGun" data-i="${i}" aria-label="Gün">${GUNU.map((x, n) => `<option value="${n + 1}" ${s.g === n + 1 ? 'selected' : ''}>${x}</option>`).join('')}</select><input type="time" id="gfSaat${i}" data-is-c="gfSaat" data-i="${i}" value="${s.s}" aria-label="Saat"><button type="button" class="yalin sil" data-is="saatSil" data-i="${i}">Kaldır</button></div>`).join('')}${cakisma()}<button type="button" data-is="saatEkle">Saat ekle</button></div>
  <div><h3 id="gfSayi" style="margin-bottom:8px">${g.ogr.length} öğrenci seçili</h3><div class="yan" style="margin-bottom:8px"><input type="search" id="gfAra" aria-label="Öğrenci ara" placeholder="Öğrenci ara" value="${e(g.ara)}"><select id="gfSinif" data-is-c="gfSinif" aria-label="Sınıfa göre süz"><option value="">Bütün sınıflar</option>${[...new Set(V.ogrenciler.filter(o => o.secilir).map(sube))].sort().map(s => `<option ${s === g.sinif ? 'selected' : ''}>${e(s)}</option>`).join('')}</select></div><div id="gfHepsi">${gfDugme()}</div><div class="sec" id="gfListe">${grupOgrencileri()}</div></div>
  <div><h3 style="margin-bottom:4px">Kitaplar</h3><p style="margin-bottom:10px"><small>Bu gruba ödev verirken hazır gelir. Ödevde ilk kez yazdığın kitap da buraya eklenir.</small></p>${g.kitaplar.length ? `<ul class="satirlar">${g.kitaplar.map((k, i) => `<li class="satir dar" style="padding:4px 0"><span>${e(k)}</span><button type="button" class="yalin sil" data-is="gfKitapSil" data-i="${i}">Kaldır</button></li>`).join('')}</ul>` : ''}<div class="secyaz" style="margin-top:8px"><input id="gfKitap" maxlength="60" autocomplete="off" placeholder="Kitabın adı" aria-label="Kitabın adı"><button type="button" data-is="gfKitapEkle">Ekle</button></div></div>
  <div class="kaydet"><button type="button" data-is="vazgec">Vazgeç</button><button class="ana">Kaydet</button></div>
  ${g.id && (idare || !kayit.idareden) ? '<button type="button" class="yalin sil" data-is="grupSil" style="justify-self:start">Grubu sil</button>' : g.id ? '<p><small>Bu grubu idare açtı. Öğrenci ve saat değiştirebilirsin, grubu yalnızca idare silebilir.</small></p>' : ''}</form>`;
};
/* Süzülen şubeyi tek dokunuşla ekler ya da çıkarır */
const grupSuz = () => { const g = S.grup, a = sade(g.ara); return V.ogrenciler.filter(o => (o.secilir || g.ogr.includes(o.id)) && (!g.sinif || sube(o) === g.sinif) && sade(o.ad).includes(a)).sort((x, y) => g.ilk.includes(y.id) - g.ilk.includes(x.id) || x.ad.localeCompare(y.ad, 'tr')); };
const gfDugme = () => { const g = S.grup, l = grupSuz(); return !(g.sinif || g.ara) || !l.length ? '' : `<button type="button" data-is="gfHepsi" style="margin-bottom:8px">${l.every(x => g.ogr.includes(x.id)) ? 'Listedekileri çıkar' : 'Listedeki ' + l.length + ' öğrenciyi seç'}</button>`; };
const gfTazele = () => { sec('#gfListe').innerHTML = grupOgrencileri(); sec('#gfHepsi').innerHTML = gfDugme(); sec('#gfSayi').textContent = S.grup.ogr.length + ' öğrenci seçili'; };
const grupOgrencileri = () => {
  const g = S.grup, l = grupSuz();
  return l.map(o => `<label><input type="checkbox" data-is-c="gfOgr" value="${e(o.id)}" ${g.ogr.includes(o.id) ? 'checked' : ''}><span>${e(o.ad)} <small>${e(sube(o))}</small></span></label>`).join('') || bos('', 'Uyan öğrenci yok.');
};
const grupAc = g => { kapat(); S.grup = g ? { id: g.id, hocaId: g.hocaId, ad: g.ad, ogr: g.ogrenciler.slice(), ilk: g.ogrenciler, saatler: g.saatler.map(s => ({ ...s })), kitaplar: (g.kitaplar || []).slice() } : { hocaId: '', ad: '', ogr: [], ilk: [], saatler: [{ g: 1, s: '16:40' }], kitaplar: [] }; Object.assign(S.grup, { ara: '', sinif: '', kirli: false }); };

/* Form içindeki yazılanları bellekteki taslağa alır (ekran yeniden çizilmeden önce) */
const formOku = () => {
  const f = S.odevForm, g = S.grup, y = S.yukle;
  if (f && sec('#ofKonu')) Object.assign(f, { konu: sec('#ofKonu').value, aciklama: sec('#ofAciklama').value, verilis: sec('#ofVerilis').value || f.verilis, teslim: sec('#ofTeslim').value || f.teslim });
  if (g && sec('#gfAd')) { g.ad = sec('#gfAd').value; if (sec('#gfHoca')) g.hocaId = sec('#gfHoca').value; }
  if (y && sec('#yuAd')) yukleOku();
};

/* ================================================================== öğrenci sayfası (hoca, idare, rehberlik, veli) */
const dosyaAc = async id => { if (!await birak()) return; const d = await islem('ogrenciDosyasi', { id }); if (!d) return; const once = S.dosya ? S.once : S.sekme, den = S.deneme; kapat(); S.deneme = den; S.once = once; S.dosya = d; S.dosyaTur = 'hepsi'; S.dosyaSay = 25; ciz(); scrollTo(0, 0); };
const olaylar = d => [
  ...d.yoklama.map(x => ({ t: x.tarih + x.saat, tur: 'yoklama', tarih: x.tarih, b: { G: 'Derse geldi', K: 'Derse geç kaldı', Y: 'Derse gelmedi' }[x.d[0]] + (/x$/.test(x.d) ? ', kitabını getirmedi' : ''), m: [x.ders, x.saat, x.konu].filter(Boolean).join(', '), r: { G: 'm', K: 's', Y: 'k' }[x.d[0]] })),
  ...d.odev.map(x => ({ t: x.teslim, tur: 'odev', tarih: x.teslim, b: { Y: 'Ödevini yaptı', K: 'Ödevini kısmen yaptı', N: 'Ödevini yapmadı', G: 'Ödev günü gelmedi', '-': 'Ödev verildi' }[x.d], m: x.ders + ', ' + x.baslik + (x.d === '-' ? '. Son teslim ' + kisa(x.teslim) : '') + (x.d === '-' && x.aciklama ? '. ' + x.aciklama : ''), r: { Y: 'm', K: 's', N: 'k', G: 'g', '-': 'g' }[x.d] })),
  ...d.birebir.map(x => ({ t: x.tarih + x.saat, tur: 'birebir', tarih: x.tarih, b: { 'Planlandı': 'Birebir planlandı', 'Yapıldı': 'Birebir yaptı', 'Gelmedi': 'Birebire gelmedi' }[x.durum], m: [x.ders, x.saat, x.sure + ' dk', x.konu].filter(Boolean).join(', ') + (x.not ? '. Not: ' + x.not : ''), r: DURUM[x.durum] })),
  ...d.deneme.map(x => ({ t: x.tarih, tur: 'deneme', tarih: x.tarih, b: x.ad + ': ' + net(x.net) + ' net', m: Object.keys(x.s).map(k => k + ' ' + net(x.s[k].n)).join(', '), r: 'g' })),
  ...(d.gorusme || []).map(x => ({ t: x.tarih, tur: 'gorusme', tarih: x.tarih, b: x.tur + ' görüşme', m: x.yapan + (x.not ? ': ' + x.not : ''), r: 'g' })),
].sort((a, b) => b.t.localeCompare(a.t));
/* Son yapılan ödevden geriye doğru kaç ödev üst üste yapılmış */
const seri = d => { const l = d.odev.filter(x => /^[YKN]$/.test(x.d)).sort((a, b) => b.teslim.localeCompare(a.teslim)); const i = l.findIndex(x => x.d !== 'Y'); return i < 0 ? l.length : i; };
const dosyaGovde = (d, veli, bugun) => {
  const bas = ekle(bugun, -30), y = d.yoklama.filter(x => x.tarih >= bas), o = d.odev.filter(x => x.teslim >= bas && /^[YKN]$/.test(x.d)), b = d.birebir.filter(x => x.durum === 'Yapıldı' && x.tarih >= bas), dn = d.deneme.slice().sort((a, c) => a.tarih.localeCompare(c.tarih)), genel = dn.filter(x => !x.brans), son = genel[genel.length - 1] || dn[dn.length - 1];
  const hoca = V && V.rol === 'hoca', ders = hoca ? V.ben.ders : null, seriN = seri(d), l = olaylar(d).filter(x => S.dosyaTur === 'hepsi' || x.tur === S.dosyaTur), turler = [['hepsi', 'Hepsi'], ['yoklama', 'Yoklama'], ['odev', 'Ödev'], ['birebir', 'Birebir'], ['deneme', 'Deneme'], ...(d.gorusme && d.gorusme.length ? [['gorusme', 'Görüşme']] : [])];
  const cizgi = (hoca ? dn.filter(x => x.s[ders]) : genel).slice(-6).map(x => ({ e: gunAy(x.tarih), v: hoca ? x.s[ders].n : x.net, o: x.ort[hoca ? ders : 'Toplam'] }));
  const yakin = d.odev.filter(x => x.d === '-' && x.teslim >= bugun).sort((a, c) => a.teslim.localeCompare(c.teslim)), plan = d.birebir.filter(x => x.durum === 'Planlandı' && x.tarih >= bugun).sort((a, c) => a.tarih.localeCompare(c.tarih));
  return `${ozetKart([['Katılım, 30 gün', yuzde(y.filter(x => x.d[0] !== 'Y').length, y.length), y.length ? y.length + ' dersin ' + y.filter(x => x.d[0] !== 'Y').length + ' tanesine geldi' : 'Yoklama yok'], ['Ödev, 30 gün', yuzde(o.filter(x => x.d === 'Y').length, o.length), seriN >= 2 ? 'Son ' + seriN + ' ödevi üst üste yaptı' : o.length ? o.length + ' ödev kontrol edildi' : 'Kontrol edilen ödev yok'], ['Birebir, 30 gün', b.length, b.reduce((a, x) => a + x.sure, 0) + ' dakika'], ['Son deneme', son ? net(son.net) : '–', son ? 'net, ortalama ' + net(son.ort.Toplam) : 'Sonuç yok']])}
  ${yakin.length || plan.length ? kart('Yaklaşanlar', `<ul class="satirlar">${yakin.map(x => `<li class="satir dar"><span><b>${e(x.baslik)}</b><small>${e(x.ders)}${x.aciklama ? '. ' + e(x.aciklama) : ''}</small></span><span class="im s">${x.teslim === bugun ? 'Bugün' : e(kisa(x.teslim))}</span></li>`).join('')}${plan.map(x => `<li class="satir dar"><span><b>${e(x.ders)} birebir</b><small>${e([x.saat, x.sure + ' dk', x.konu].filter(Boolean).join(', '))}</small></span><span class="im g">${x.tarih === bugun ? 'Bugün' : e(kisa(x.tarih))}</span></li>`).join('')}</ul>`) : ''}
  ${cizgi.length ? kart(hoca ? ders + ' netleri' : 'Deneme netleri', grafik(cizgi) + (son && !hoca && Object.keys(son.s).length > 1 ? `<h3 style="margin:18px 0 6px">${e(son.ad)}</h3><div class="kaydir"><table><thead><tr><th>Ders</th><th>D / Y</th><th>Net</th><th>Ortalama</th></tr></thead><tbody>${son.dersler.filter(x => son.s[x.ad]).map(x => { const r = son.s[x.ad]; return `<tr><td>${e(x.ad)}</td><td>${'d' in r ? r.d + ' / ' + r.y : '–'}</td><td class="im ${r.n >= son.ort[x.ad] ? 'm' : 'k'}">${net(r.n)}</td><td>${net(son.ort[x.ad])}</td></tr>`; }).join('')}<tr><td><b>Toplam</b></td><td></td><td><b>${net(son.net)}</b></td><td>${net(son.ort.Toplam)}</td></tr></tbody></table></div>` : '')) : ''}
  <section class="kart"><div class="bas"><h3>Geçmiş</h3></div><div style="overflow-x:auto;margin-bottom:8px">${bolum('dosyaTur', turler, S.dosyaTur)}</div>${l.length ? `<ul class="zaman">${l.slice(0, S.dosyaSay).map(x => `<li><small>${e(gunAy(x.tarih))}</small><span><b class="im ${x.r}" style="font-size:16px">${e(x.b)}</b><br><small>${e(x.m)}</small></span></li>`).join('')}</ul>${l.length > S.dosyaSay ? '<button data-is="dahaFazla" style="width:100%;margin-top:10px">Daha fazla göster</button>' : ''}` : bos('', 'Kayıt yok.')}</section>`;
};
const dosyaEkrani = () => {
  const d = S.dosya, o = d.ogrenci;
  return `<section class="kahraman kisi"><div><button class="yalin" data-is="dosyaKapat">&larr; Geri dön</button><h1>${e(o.ad)}</h1><small>${e([sube(o), o.veli, o.tel].filter(Boolean).join(', '))}</small></div>
  <div class="arac">${waDugme(o.tel, 'Sayın Velimiz, ', 'Veliye yaz', ' ')}<button data-is="karneAc">Aylık karne</button><button data-is="gorusmeYeni" data-o="${e(o.id)}">Görüşme yaz</button>${V.rol === 'hoca' ? `<button data-is="bbYeni" data-o="${e(o.id)}">Birebir</button>${bbOgr().includes(o.id) ? `<button data-is="odevYeni" data-o="${e(o.id)}">Ödev ver</button>` : ''}` : ''}${V.rol === 'idare' ? `<button data-is="ogrenciDuzenle" data-id="${e(o.id)}">Düzenle</button>` : ''}</div></section>${dosyaGovde(d, false, V.bugun)}`;
};
const veliEkrani = () => {
  const d = S.veli, o = d.ogrenci;
  if (S.karne) return `${ornekSeridi()}<main class="veli1">${karneEkrani()}</main>`;
  return `${ornekSeridi()}<header class="veliBas" style="${RENK(o.sinif)}"><div><div class="marka">${marka(d.logo, d.kurum)}${d.telefon ? `<a class="dugme" href="tel:${e(d.telefon.replace(/[^\d+]/g, ''))}">Kurumu ara</a>` : ''}</div><h1>${e(o.ad)}</h1><p>${e(sube(o))} sınıfı</p></div></header>
  <main class="veli1" style="${RENK(o.sinif)}">${d.duyurular.map(x => `<div class="duyuru"><b>${e(x.baslik)}</b>${e(x.metin)}</div>`).join('')}<button class="ana" data-is="karneAc">${IKON.karne}Aylık karneyi aç</button>${dosyaGovde(d, true, d.bugun)}
  <p><small>Hocalar girdikçe bu sayfa güncellenir. Bağlantı size özeldir, başkasıyla paylaşırsanız o da görür. Yeni bağlantı için kurumu arayın.</small></p></main>`;
};

/* ================================================================== aylık karne */
const ayAdi = ay => bicim(ay + '-01', { month: 'long', year: 'numeric' });
const oncekiAy = ay => { const [y, m] = ay.split('-').map(Number); return m === 1 ? y - 1 + '-12' : y + '-' + String(m - 1).padStart(2, '0'); };
const karneVerisi = () => S.veli || S.dosya;
const karneAylari = d => [...new Set([...d.yoklama.map(x => x.tarih), ...d.odev.filter(x => x.d !== '-').map(x => x.teslim), ...d.birebir.filter(x => x.durum === 'Yapıldı').map(x => x.tarih), ...d.deneme.map(x => x.tarih)].map(t => t.slice(0, 7)))].sort().reverse().slice(0, 6);
const karneHesap = (d, ay) => {
  const y = d.yoklama.filter(x => x.tarih.slice(0, 7) === ay), o = d.odev.filter(x => x.teslim.slice(0, 7) === ay && /^[YKN]$/.test(x.d)), b = d.birebir.filter(x => x.durum === 'Yapıldı' && x.tarih.slice(0, 7) === ay), g = x => x.d[0] !== 'Y';
  const dn = d.deneme.filter(x => !x.brans && x.tarih.slice(0, 7) <= ay).sort((a, c) => a.tarih.localeCompare(c.tarih)), hoca = V && V.rol === 'hoca' && V.ben.ders;
  const cizgi = dn.map(x => ({ e: gunAy(x.tarih), v: hoca ? (x.s[hoca] || {}).n : x.net, o: x.ort[hoca || 'Toplam'] })).filter(x => x.v != null).slice(-5);
  return { y: y.length, g: y.filter(g).length, gec: y.filter(x => x.d[0] === 'K').length, kitap: y.filter(x => /x$/.test(x.d)).length, o: o.length, yap: o.filter(x => x.d === 'Y').length, kismen: o.filter(x => x.d === 'K').length, b: b.length, dk: b.reduce((a, x) => a + x.sure, 0), cizgi, buAy: dn.filter(x => x.tarih.slice(0, 7) === ay).length,
    dersler: [...new Set([...y, ...o].map(x => x.ders))].map(ad => { const a = y.filter(x => x.ders === ad), c = o.filter(x => x.ders === ad); return { ad, y: a.length, g: a.filter(g).length, o: c.length, yap: c.filter(x => x.d === 'Y').length, konular: [...new Set(a.filter(g).map(x => x.konu).filter(Boolean))] }; }) };
};
const degisim = (a, b, c, d) => { if (!b || !d) return ''; const f = Math.round(100 * a / b) - Math.round(100 * c / d); return f ? `${Math.abs(f)} puan ${f > 0 ? 'yükseldi' : 'düştü'}` : 'aynı kaldı'; };
const karneBaslik = () => (V && V.rol === 'hoca' ? V.ben.ders + ' karnesi' : 'Aylık karne');
const karneEkrani = () => {
  const d = karneVerisi(), o = d.ogrenci, aylar = karneAylari(d), ay = S.karne.ay, h = karneHesap(d, ay), p = karneHesap(d, oncekiAy(ay)), veli = !!S.veli;
  if (!aylar.length) return `<button class="yalin" data-is="karneKapat" style="justify-self:start">&larr; Geri dön</button>${kart('', bos('Karne için kayıt yok', 'Yoklama, ödev ya da deneme girilince karne kendiliğinden oluşur.'))}`;
  const konulu = h.dersler.filter(x => x.konular.length);
  return `<button class="yalin karneAyar" data-is="karneKapat" style="justify-self:start">&larr; Geri dön</button><div class="karneAyar form"><div class="bolum" role="group" aria-label="Ay" style="justify-self:start">${aylar.map(a => `<button data-is="karneAy" data-a="${a}" aria-pressed="${a === ay}">${e(bicim(a + '-01', { month: 'long' }))}</button>`).join('')}</div>
  ${veli ? '' : `<label for="karneYorum"><span>Veliye notun (isteğe bağlı, karnede görünür, kaydedilmez)</span><textarea id="karneYorum" maxlength="400">${e(S.karne.yorum)}</textarea></label>`}
  <div class="arac"><button class="ana" data-is="karnePaylas">Görsel olarak ${veli ? 'kaydet' : 'paylaş'}</button>${veli ? '' : waDugme(o.tel, karneMetni(d, ay), 'WhatsApp metni', 'wa', 'karneWa')}<button data-is="yazdir">Yazdır</button></div></div>
  <article class="karne" style="${RENK(o.sinif)}"><header><b>${e((veli ? d.kurum : V.kurum) || KURUM)}</b><h2>${e(o.ad)}</h2><p>${e(ayAdi(ay))}, ${e(sube(o))}. ${e(karneBaslik())}</p></header>
  <div class="uc"><p><b>${yuzde(h.g, h.y)}</b>Katılım<br><span>${h.y ? h.y + ' dersten ' + h.g : 'yoklama yok'}</span></p><p><b>${yuzde(h.yap, h.o)}</b>Ödev<br><span>${h.o ? h.o + ' ödevden ' + h.yap : 'kontrol yok'}</span></p><p><b>${h.dk}</b>dk birebir<br><span>${h.b} çalışma</span></p></div>
  ${degisim(h.g, h.y, p.g, p.y) || degisim(h.yap, h.o, p.yap, p.o) ? `<div><h3>Geçen aya göre</h3><p>${e([degisim(h.g, h.y, p.g, p.y) && 'Katılım ' + degisim(h.g, h.y, p.g, p.y), degisim(h.yap, h.o, p.yap, p.o) && 'ödev ' + degisim(h.yap, h.o, p.yap, p.o)].filter(Boolean).join(', ').replace(/^ö/, 'Ö'))}.</p></div>` : ''}
  ${h.dersler.length > 1 ? `<div><h3>Ders ders</h3><table><thead><tr><th>Ders</th><th>Katılım</th><th>Ödev</th></tr></thead><tbody>${h.dersler.map(x => `<tr><td>${e(x.ad)}</td><td>${x.y ? x.g + ' / ' + x.y : '–'}</td><td>${x.o ? x.yap + ' / ' + x.o : '–'}</td></tr>`).join('')}</tbody></table></div>` : ''}
  ${konulu.length ? `<div><h3>Bu ay işlenenler</h3>${konulu.map(x => `<p>${h.dersler.length > 1 ? `<b>${e(x.ad)}:</b> ` : ''}${e(x.konular.join(', '))}</p>`).join('')}</div>` : ''}
  ${h.gec || h.kitap || h.kismen ? `<div><h3>Dikkat edilecekler</h3><p>${e([h.gec && h.gec + ' derse geç kaldı', h.kitap && h.kitap + ' derste kitabını getirmedi', h.kismen && h.kismen + ' ödevi yarım yaptı'].filter(Boolean).join(', '))}.</p></div>` : ''}
  ${h.cizgi.length ? `<div><h3>Deneme netleri</h3>${grafik(h.cizgi)}</div>` : ''}
  <div id="karneNot" ${S.karne.yorum ? '' : 'hidden'}><h3>${e(V && V.rol === 'hoca' ? V.ben.ad : 'Not')}</h3><p>${e(S.karne.yorum)}</p></div></article>`;
};
const karneMetni = (d, ay) => {
  const h = karneHesap(d, ay), l = [`Sayın Velimiz, ${d.ogrenci.ad} için ${ayAdi(ay)} karnesi${V && V.rol === 'hoca' ? ' (' + V.ben.ders + ')' : ''}:`];
  if (h.y) l.push(`Katılım: ${h.y} dersten ${h.g} tanesine geldi (${yuzde(h.g, h.y)}).`);
  if (h.o) l.push(`Ödev: ${h.o} ödevden ${h.yap} tanesini yaptı (${yuzde(h.yap, h.o)}).`);
  if (h.b) l.push(`Birebir: ${h.b} çalışma, ${h.dk} dakika.`);
  if (h.buAy && h.cizgi.length) l.push(`Son deneme: ${net(h.cizgi[h.cizgi.length - 1].v)} net, sınıf ortalaması ${net(h.cizgi[h.cizgi.length - 1].o)}.`);
  if (S.karne && S.karne.yorum) l.push('Not: ' + S.karne.yorum);
  return l.join('\n') + (V && V.rol === 'hoca' ? imza() : '\n' + ((V || S.veli).kurum || KURUM));
};
/* Karneyi telefondan paylaşılacak tek bir görsele çizer */
const karneGorseli = async () => {
  const d = karneVerisi(), ay = S.karne.ay, h = karneHesap(d, ay), G = 1080, P = 68, t = document.createElement('canvas'), x = t.getContext('2d'), BAS = 'Gabarito, "Trebuchet MS", sans-serif', MET = 'Figtree, system-ui, sans-serif', renk = RENKLER[d.ogrenci.sinif] || RENKLER.g;
  try { if (document.fonts) await Promise.all(['800 90px Gabarito', '650 40px Gabarito', '400 34px Figtree', '650 34px Figtree'].map(f => document.fonts.load(f, 'Ağşıİ'))); } catch (k) { /* yazı tipi yoksa sistemdekiyle çizer */ }
  const ciz1 = gercek => {
    let Y = 0;
    const yaz = (m, X, f, boy, r, en) => { x.font = f; x.fillStyle = r; let s = ''; const l = []; String(m).split(/\s+/).forEach(k => { const y2 = s ? s + ' ' + k : k; if (x.measureText(y2).width > en && s) { l.push(s); s = k; } else s = y2; }); l.push(s); l.forEach(q => { Y += boy; if (gercek) x.fillText(q, X, Y); }); };
    const cizgi = () => { Y += 34; if (gercek) { x.fillStyle = '#d9dfe9'; x.fillRect(P, Y, G - 2 * P, 2); } Y += 22; }, bas = m => { yaz(m, P, '650 44px ' + BAS, 50, '#151d2e', G - 2 * P); Y += 10; };
    const ustRenk = () => { Y = 40; yaz((S.veli ? d.kurum : V.kurum) || KURUM, P, '650 38px ' + BAS, 46, '#fff', G - 2 * P); Y += 18; yaz(d.ogrenci.ad, P, '800 96px ' + BAS, 98, '#fff', G - 2 * P); Y += 10; yaz(`${ayAdi(ay)}, ${sube(d.ogrenci)}. ${karneBaslik()}`, P, '400 38px ' + MET, 48, '#fff', G - 2 * P); Y += 50; };
    const g0 = gercek; gercek = false; ustRenk(); gercek = g0; const ust = Y; if (gercek) { x.fillStyle = '#fff'; x.fillRect(0, 0, G, t.height); x.fillStyle = renk; x.fillRect(0, 0, G, ust); ustRenk(); }
    const uc = [[yuzde(h.g, h.y), 'Katılım', h.y ? h.y + ' dersten ' + h.g : 'yoklama yok'], [yuzde(h.yap, h.o), 'Ödev', h.o ? h.o + ' ödevden ' + h.yap : 'kontrol yok'], [String(h.dk), 'dk birebir', h.b + ' çalışma']], y0 = Y + 24; let son = Y;
    uc.forEach((k, i) => { Y = y0; const X = P + i * 325; yaz(k[0], X, '800 100px ' + BAS, 96, '#151d2e', 320); Y += 14; yaz(k[1], X, '650 38px ' + MET, 44, '#151d2e', 300); yaz(k[2], X, '400 34px ' + MET, 42, '#566076', 300); son = Math.max(son, Y); }); Y = son;
    if (h.dersler.length > 1) { cizgi(); bas('Ders ders'); h.dersler.forEach(k => { const z = Y; yaz(k.ad, P, '650 36px ' + MET, 52, '#151d2e', 420); Y = z; yaz(k.y ? 'Katılım ' + k.g + ' / ' + k.y : '', 510, '400 36px ' + MET, 52, '#151d2e', 290); Y = z; yaz(k.o ? 'Ödev ' + k.yap + ' / ' + k.o : '', 800, '400 36px ' + MET, 52, '#151d2e', 260); }); }
    const kn = h.dersler.filter(k => k.konular.length); if (kn.length) { cizgi(); bas('Bu ay işlenenler'); kn.forEach(k => yaz((h.dersler.length > 1 ? k.ad + ': ' : '') + k.konular.join(', '), P, '400 36px ' + MET, 48, '#151d2e', G - 2 * P)); }
    const dk = [h.gec && h.gec + ' derse geç kaldı', h.kitap && h.kitap + ' derste kitabını getirmedi', h.kismen && h.kismen + ' ödevi yarım yaptı'].filter(Boolean); if (dk.length) { cizgi(); bas('Dikkat edilecekler'); yaz(dk.join(', ') + '.', P, '400 36px ' + MET, 48, '#151d2e', G - 2 * P); }
    if (h.cizgi.length) {
      cizgi(); bas('Deneme netleri'); const A = Y + 60, B = Y + 280, en = Math.max(...h.cizgi.map(k => Math.max(k.v, k.o || 0))) * 1.1 + 1, dip = Math.min(0, ...h.cizgi.map(k => k.v)), xx = i => h.cizgi.length === 1 ? G / 2 : P + 60 + i * (G - 2 * P - 120) / (h.cizgi.length - 1), yy = v => B - (v - dip) / (en - dip) * (B - A);
      if (gercek) { const hat = (a, r, w, dl) => { x.beginPath(); h.cizgi.forEach((k, i) => (i ? x.lineTo(xx(i), yy(k[a] || 0)) : x.moveTo(xx(i), yy(k[a] || 0)))); x.strokeStyle = r; x.lineWidth = w; x.setLineDash(dl); x.stroke(); x.setLineDash([]); }; hat('o', '#8a94a8', 4, [10, 12]); hat('v', renk, 8, []); x.textAlign = 'center'; h.cizgi.forEach((k, i) => { x.beginPath(); x.arc(xx(i), yy(k.v), 11, 0, 7); x.fillStyle = renk; x.fill(); x.fillStyle = '#151d2e'; x.font = '650 36px ' + BAS; x.strokeStyle = '#fff'; x.lineWidth = 12; x.strokeText(net(k.v), xx(i), yy(k.v) - 24); x.fillText(net(k.v), xx(i), yy(k.v) - 24); x.fillStyle = '#566076'; x.font = '400 30px ' + MET; x.fillText(k.e, xx(i), B + 46); }); x.textAlign = 'left'; }
      Y = B + 54; yaz('Kesikli çizgi sınıf ortalaması.', P, '400 30px ' + MET, 42, '#566076', G - 2 * P);
    }
    if (S.karne.yorum) { cizgi(); bas(V && V.rol === 'hoca' ? V.ben.ad : 'Not'); yaz(S.karne.yorum, P, '400 38px ' + MET, 52, '#151d2e', G - 2 * P); }
    return Y + 60;
  };
  t.width = G; t.height = 10; t.height = Math.ceil(ciz1(false)); ciz1(true);
  return t;
};

/* ================================================================== görüşmeler (hoca, idare, rehberlik) */
const TURLER = ['Veliyle telefon', 'Veliyle yüz yüze', 'Öğrenciyle'];
const gorusmeEkrani = () => {
  const hafta = V.gorusmeler.filter(g => g.yapanNo === V.ben.id && g.tarih >= haftaBasi()).length;
  return `${baslik(V.rol === 'hoca' ? 'Veli görüşmeleri' : 'Görüşmeler', V.rol === 'hoca' ? 'Yazdığın görüşmeleri idare ve rehberlik de görür, diğer hocalar görmez.' : V.rol === 'rehberlik' ? 'Notların varsayılan olarak yalnızca rehberlikte kalır. Paylaştıklarını idare de görür.' : 'Hocaların görüşmeleri ve rehberliğin paylaştıkları.', '<button class="ana" data-is="gorusmeYeni">Görüşme yaz</button>')}
  <section class="kart"><div class="bas"><h3>Bu hafta ${hafta} görüşme yaptın</h3></div>${V.gorusmeler.length > 5 ? arama('Öğrenci ya da not ara') : ''}<div id="araListe">${gorusmeListesi()}</div></section>`;
};
const gorusmeListesi = () => { const l = V.gorusmeler.filter(g => aranan(g.ad + ' ' + g.not + ' ' + g.yapan)).sort((a, b) => b.tarih.localeCompare(a.tarih)); return l.length ? `<ul class="zaman">${l.map(g => `<li><small>${e(gunAy(g.tarih))}</small><div><div class="bas" style="margin:0"><b>${e(g.ad)}</b>${g.yapanNo === V.ben.id ? `<button class="yalin" style="min-height:32px;padding:0 6px" data-is="gorusmeDuzenle" data-id="${e(g.id)}">Düzenle</button>` : ''}</div><small>${e(g.tur)}${g.yapanNo === V.ben.id ? '' : ', ' + e(g.yapan)}${g.rol === 'Rehberlik' && !g.paylas ? ', yalnızca rehberlik' : ''}</small>${g.not ? `<p style="margin-top:4px">${e(g.not)}</p>` : ''}</div></li>`).join('')}</ul>` : bos('', S.ara ? 'Uyan görüşme yok.' : 'Henüz görüşme yazılmadı.'); };
['hoca', 'idare', 'rehberlik'].forEach(r => { EKRAN[r + '.gorusmeler'] = gorusmeEkrani; ARA[r + '.gorusmeler'] = gorusmeListesi; });
const gorusmeForm = g => form({ baslik: g.id ? 'Görüşmeyi düzenle' : 'Görüşme yaz', alanlar: [
  { id: 'ogrenci', etiket: 'Öğrenci', tur: 'sec', bos: 'Öğrenci seç', secenek: ogrenciSecenekleri(), deger: g.ogrenci }, { id: 'tur', etiket: 'Kiminle', tur: 'sec', secenek: TURLER.map(t => [t, t]), deger: g.tur }, { id: 'tarih', etiket: 'Tarih', tur: 'date', deger: g.tarih }, { id: 'not', etiket: 'Ne konuşuldu', tur: 'uzun', deger: g.not, en: 1500 },
  ...(V.rol === 'rehberlik' ? [{ id: 'paylas', etiket: 'İdare de görsün', tur: 'tik', deger: g.paylas }] : []) ],
  kaydet: async v => { const r = await islem('gorusmeKaydet', { ...v, id: g.id }); if (!r) return false; koy(V.gorusmeler, r); if (S.dosya && S.dosya.ogrenci.id === r.ogrenci) { S.dosya.gorusme = (S.dosya.gorusme || []).filter(x => x.id !== r.id).concat(r); } return true; },
  sil: g.id && (async () => { if (!await islem('gorusmeSil', { id: g.id })) return false; const x = V.gorusmeler.find(y => y.id === g.id); V.gorusmeler = V.gorusmeler.filter(y => y !== x); bildir2('Görüşme silindi.', async () => { if (await islem('gorusmeSil', { id: g.id, geriAl: true })) { V.gorusmeler.push(x); tazele(); } }); return true; }), biter: 'Görüşme kaydedildi.' });

/* ================================================================== idare: genel bakış */
const riskler = () => V.ogrenciler.filter(o => o.aktif !== false).map(o => ({ o, l: nedenler(V.ozetler[o.id]) })).filter(x => x.l.length).sort((a, b) => b.l.length - a.l.length || a.o.ad.localeCompare(b.o.ad, 'tr'));
EKRAN['idare.genel'] = () => {
  const l = V.bugunDersler, eksik = l.filter(d => !d.girildi), r = riskler(), akt = V.ogrenciler.filter(o => o.aktif).length, hocada = Object.entries(V.hocadaBekleyen).sort((a, b) => b[1] - a[1]), bb = Object.entries(V.birebirAy).sort((a, b) => b[1].n - a[1].n);
  const hoca = V.kullanicilar.filter(k => k.rol === 'Hoca' && k.aktif).length, grup = V.gruplar.length;
  /* İlk günlerde sıradaki kurulum adımını gösterir, üçü de bitince kendiliğinden kalkar */
  const adimlar = [['kullanicilar', 'Hocaları ekle', hoca, hoca + ' hoca eklendi', 'Adı, dersi ve telefonu yeter'], ['ogrenciler', 'Öğrencileri ekle', akt, akt + ' öğrenci eklendi', 'Tek tek ya da Excel’den yapıştırarak'], ['gruplar', 'Grupları kur', grup, grup + ' grup kuruldu', 'Hangi hoca, hangi öğrenciler, hangi saat']];
  const kurulum = hoca && akt && grup ? '' : kart('Kurulum', `<ul class="satirlar">${adimlar.map((x, i) => `<li><button class="satir" data-is="sekme" data-s="${x[0]}"><span class="adim ${x[2] ? 'oldu' : ''}">${i + 1}</span><span><b>${x[1]}</b><small>${x[2] ? x[3] : x[4]}</small></span><span class="im ${x[2] ? 'm' : 'g'}">${x[2] ? 'Tamam' : 'Başla'}</span></button></li>`).join('')}</ul><p style="margin-top:10px"><small>Bitince “Hocalar ve girişler” bölümünden herkese kendi giriş bağlantısını gönder.</small></p>`);
  if (!akt) return `${duyuruKutusu()}${baslik('Hoş geldin', 'Üç adımda hazır. Yarıda bırakırsan kaldığın yerden devam edersin.')}${kurulum}${kart('Önce denemek ister misin?', '<p>Uydurma öğrenci, hoca ve derslerle doldurup her şeyi gez. İşin bitince Kurum ayarlarından tek dokunuşla sil.</p><button data-is="ornekEkle" style="margin-top:12px">Örnek verilerle doldur</button>')}`;
  const gir = l.length - eksik.length;
  return `<section class="kahraman"><div>${l.length ? `<div class="sa">${gir} / ${l.length}</div><h1>${eksik.length ? 'yoklama girildi' : 'Bütün yoklamalar girildi'}</h1><small>${eksik.length ? 'Bekleyen: ' + e([...new Set(eksik.map(d => d.hoca))].slice(0, 3).join(', ')) + (new Set(eksik.map(d => d.hoca)).size > 3 ? ' ve diğerleri' : '') : 'Bugünkü derslerin hepsi tamam.'}</small>` : '<h1 style="font-size:36px;font-weight:800;margin:10px 0 6px">Bugün programda ders yok</h1><small>Ders saatlerini Gruplar bölümünden ekleyebilirsin.</small>'}</div><div>${V.odevler.length ? `<button class="ana" data-is="sekme" data-s="onay">${V.odevler.length} ödevi onayla</button>` : '<button class="ana" data-is="sekme" data-s="kapi">Kapı girişini aç</button>'}</div></section>${duyuruKutusu()}${kurulum}${ozetKutusu()}
  ${ozetKart([['Öğrenci', akt, siniflar().map(s => s + ': ' + V.ogrenciler.filter(o => o.aktif && o.sinif === s).length).join(', ')], ['Kuruma giriş', V.girisler.length + ' / ' + akt, 'bugün'], ['Birebir, bu ay', bb.reduce((a, h) => a + h[1].n, 0), bb.reduce((a, h) => a + h[1].dk, 0) + ' dakika'], ['Onay bekleyen ödev', V.odevler.length, 'hocanın kontrolü bitti']])}
  <div class="iki esit acik">${kart('Bugünün dersleri', l.length ? `<ul class="satirlar">${l.map(d => `<li class="satir"><span class="saat">${d.saat}</span><span><b>${e(d.grup)}</b><small>${e(d.hoca)}${d.gelmeyen ? '. Gelmeyen: ' + e(d.gelmeyen) : ''}</small></span><span class="im ${d.girildi ? 'm' : 'k'}">${d.girildi ? d.gelen + ' / ' + d.toplam + ' geldi' : 'Girilmedi'}</span></li>`).join('')}</ul>` : bos('', 'Bugün için ders yok.'))}
  ${kart('Takip gerektiren ' + r.length + ' öğrenci', r.length ? `<ul class="satirlar">${r.slice(0, 7).map(x => riskSatiri(x)).join('')}</ul>${r.length > 7 ? '<button data-is="takipAc" style="width:100%;margin-top:10px">Hepsini göster</button>' : ''}` : bos('', 'Son 30 günde öne çıkan bir eksik yok.'))}
  ${kart('Hocada kontrol bekleyen ödevler', hocada.length ? `<ul class="satirlar">${hocada.map(h => `<li class="satir dar"><span>${e(h[0])}</span><span class="im k">${h[1]} ödev</span></li>`).join('')}</ul>` : bos('', 'Bekleyen yok.'))}
  ${kart('Bu ay yapılan birebirler', bb.length ? `<ul class="satirlar">${bb.map(h => `<li class="satir dar"><span>${e(h[0])}</span><span class="im g">${h[1].n} birebir, ${h[1].dk} dk</span></li>`).join('')}</ul>` : bos('', 'Bu ay kayıt yok.'))}</div>`;
};
const riskSatiri = x => `<li><button class="satir" data-is="dosya" data-id="${e(x.o.id)}">${daire(x.o)}<span><b>${e(x.o.ad)} <small>${e(sube(x.o))}</small></b><small>${e(buyuk(x.l.join(', ')))}</small></span></button></li>`;

/* ================================================================== idare: günlük özet */
const ozetKutusu = () => {
  const z = V.ozet; if (!z.gun) return ''; const l = ozetGrupla(z.satir), b = l.filter(r => !r.m).length;
  return `<button class="ozetKutu" data-is="sekme" data-s="ozet">${IKON.ozet}<span><b>${e(ozetAdi())}</b><small>${l.length ? l.length + ' öğrencide eksik var, ' + (b ? b + ' velinin haberi yok' : 'bütün velilere ulaşıldı') : 'Eksik yok'}${z.ustuste.length ? '. ' + z.ustuste.length + ' öğrenci üst üste ödev yapmıyor' : ''}</small></span></button>`;
};
EKRAN['idare.ozet'] = () => {
  const z = V.ozet, hepsi = ozetGrupla(z.satir), bek = hepsi.filter(r => !r.m), l = S.ozetSuz === 'hepsi' ? hepsi : S.ozetSuz === 'tamam' ? hepsi.filter(r => r.m) : bek, kisi = c => new Set(z.satir.filter(x => x.c === c).map(x => x.o)).size, eski = Object.entries(z.eski).sort((a, b) => b[1] - a[1]);
  if (!z.gun) return baslik('Günlük özet') + kart('', bos('Henüz özet yok', 'Hocalar yoklama ve ödev girdikçe her günün özeti ertesi gün burada açılır.'));
  return `${baslik(ozetAdi(), z.gun === ekle(V.bugun, -1) ? uzun(z.gun) : 'Dün kayıt yok, en son ders günü gösteriliyor.')}
  ${ozetKart([['Derse gelmeyen', kisi('Y'), z.ders + ' dersin yoklaması girildi'], ['Ödevini yapmayan', kisi('S'), 'o gün kontrol edilen ödevler'], ['Velisine ulaşılan', hepsi.length - bek.length + ' / ' + hepsi.length, bek.length ? bek.length + ' veli bekliyor' : 'hepsi tamam'], ['Girilmeyen yoklama', z.girilmeyen.length, 'programda olan ders']])}
  ${z.ustuste.length ? kart('Üst üste ödev yapmayanlar', `<ul class="satirlar">${z.ustuste.map(x => `<li><button class="satir" data-is="dosya" data-id="${e(x.o)}">${daire(ogr(x.o))}<span><b>${e(ogr(x.o).ad)} <small>${e(sube(ogr(x.o)))}</small></b><small>${e(x.d)}, ${e(x.h)}</small></span><span class="im k">Son ${x.n} ödev</span></button></li>`).join('')}</ul>`) : ''}
  <section class="kart"><div class="bas"><h3>Veliye ulaştırıldı mı?</h3>${bolum('ozetSuz', [['bekleyen', 'Bekleyen' + sayac(bek.length)], ['tamam', 'Ulaşılan'], ['hepsi', 'Hepsi']], S.ozetSuz)}</div>
  ${l.length ? [...new Set(l.map(r => r.h))].sort((a, b) => a.localeCompare(b, 'tr')).map(h => { const hl = l.filter(r => r.h === h); return `<h3 class="ara">${e(h)} <small>${e(hl[0].d)}</small></h3><ul>${hl.slice(0, S.ozetHoca === h ? 999 : 6).map(r => haberSatiri(r)).join('')}</ul>${hl.length > 6 && S.ozetHoca !== h ? `<button data-is="ozHepsi" data-h="${e(h)}">${hl.length - 6} öğrenci daha</button>` : ''}`; }).join('') : bos('', S.ozetSuz === 'tamam' ? 'Henüz ulaşılan veli yok.' : hepsi.length ? 'Bekleyen veli kalmadı.' : 'O gün eksik yok.')}</section>
  <div class="iki esit acik">${z.girilmeyen.length ? kart('Girilmeyen yoklamalar', `<ul class="satirlar">${z.girilmeyen.map(x => `<li class="satir"><span class="saat">${x.s}</span><span><b>${e(x.g)}</b><small>${e(x.h)}</small></span></li>`).join('')}</ul>`) : ''}
  ${z.diger.length ? kart('Geç kalan, kitabı ya da ödevi eksik', `<ul class="satirlar">${z.diger.map(x => `<li class="satir dar"><span><b>${e(ogr(x.o).ad)} <small>${e(sube(ogr(x.o)))}</small></b><small>${e(buyuk(x.n))}. ${e(x.h)}, ${e(x.g)}</small></span></li>`).join('')}</ul>`) : ''}
  ${eski.length ? kart('Önceki günlerden kalan', `<p><small>Son 7 günde velisine haber verilmemiş kayıtlar. Hocanın kendi özetinde de duruyor.</small></p><ul class="satirlar">${eski.map(x => `<li class="satir dar"><span>${e(x[0])}</span><span class="im k">${x[1]} kayıt</span></li>`).join('')}</ul>`) : ''}</div>`;
};

/* ================================================================== idare: ödev onayı */
EKRAN['idare.onay'] = () => {
  const l = V.odevler.slice().sort((a, b) => (a.hoca + a.teslim).localeCompare(b.hoca + b.teslim, 'tr')), n = l.filter(o => S.secili[o.id]).length;
  return `${baslik('Ödev onayı', 'Hocanın bütün öğrencileri işaretlediği ödevler burada toplu onaylanır.')}<section class="kart"><div class="bas"><h3>${l.length} ödev bekliyor</h3>${l.length ? `<button data-is="onayHepsi">${n === l.length ? 'Seçimi kaldır' : 'Hepsini seç'}</button>` : ''}</div>
  ${l.length ? `${[...new Set(l.map(o => o.hoca))].map(h => { const hl = l.filter(o => o.hoca === h); return `<div class="bas" style="margin-top:16px"><h3>${e(h)} <small>${hl.length} ödev</small></h3><button class="yalin" data-is="onayHoca" data-h="${e(h)}">${hl.every(o => S.secili[o.id]) ? 'Seçimi kaldır' : 'Bu hocanınkileri seç'}</button></div><ul class="satirlar">${hl.map(o => `<li><label class="onay"><input type="checkbox" data-is-c="onaySec" value="${e(o.id)}" ${S.secili[o.id] ? 'checked' : ''}><div><b>${e(o.baslik)}</b><small>${e(o.ders)}, ${e(o.grup)}, teslim ${e(kisa(o.teslim))}</small>${o.sonradan ? ` <span class="im s">Sonradan girildi, ${e(gunAy(o.verilis))} tarihli</span>` : ''}<br>${o.yapan} / ${o.toplam} yaptı${o.kismen ? `<br><span class="im s">Kısmen: ${e(o.kismen)}</span>` : ''}${o.yapmayan ? `<br><span class="im k">Yapmadı: ${e(o.yapmayan)}</span>` : ''}</div></label></li>`).join('')}</ul>`; }).join('')}
  <div class="kaydet"><p id="onaySayi">${n} ödev seçili</p><button class="ana" data-is="onayla" ${n ? '' : 'disabled'}>Seçilenleri onayla</button></div>` : bos('Onay bekleyen ödev yok', 'Hoca bütün öğrencileri işaretleyince ödev buraya düşer.')}</section>`;
};

/* ================================================================== idare: öğrenciler ve veli bağlantıları */
EKRAN['idare.ogrenciler'] = () => `${baslik('Öğrenciler', '', '<button class="ana" data-is="ogrenciYeni">Öğrenci ekle</button><button data-is="ogrenciYukle">Excel\'den yapıştır</button><button data-is="veliLinkleri">Veli bağlantıları</button>')}${sinifSekmeleri()}<section class="kart"><div class="bas">${bolum('takip', [['hepsi', 'Hepsi'], ['takip', 'Takip gereken'], ['pasif', 'Pasif']], S.takip)}</div>${arama('Öğrenci ya da veli ara')}<div id="araListe" style="margin-top:12px">${ARA['idare.ogrenciler']()}</div></section>`;
ARA['idare.ogrenciler'] = () => {
  const l = V.ogrenciler.filter(o => (S.takip === 'pasif' ? !o.aktif : o.aktif) && (!S.sinif || o.sinif === S.sinif) && aranan(o.ad + ' ' + o.veli) && (S.takip !== 'takip' || nedenler(V.ozetler[o.id]).length)).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  return l.length ? `<p><small>${l.length} öğrenci</small></p><ul class="satirlar">${l.map(o => ogrenciSatiri(o, V.ozetler[o.id] || { g: 0, y: 0, d: 0, o: 0, b: 0 })).join('')}</ul>` : bos('', S.ara ? 'Uyan öğrenci yok.' : S.takip === 'takip' ? 'Takip gerektiren öğrenci yok.' : S.takip === 'pasif' ? 'Pasif öğrenci yok.' : 'Henüz öğrenci eklenmedi.');
};
/* Yeni öğrenci eklerken pencere açık kalır, sınıf ve şube hatırlanır: ad yaz, numara yaz, Kaydet, sıradaki */
const ogrenciForm = o => form({ baslik: o.id ? 'Öğrenciyi düzenle' : 'Öğrenci ekle', tamam: o.eklenen, dugme: o.id ? '' : 'Kaydet, sıradakine geç', vazgec: o.eklenen ? 'Bitir' : '', alanlar: [{ id: 'ad', etiket: 'Ad soyad', deger: o.ad, en: 80 }, { id: 'sinif', etiket: 'Sınıf', tur: 'bolum', secenek: ['5', '6', '7', '8'].map(s => [s, s]), deger: o.sinif || '8' }, { id: 'sube', etiket: 'Şube', deger: o.sube, en: 4, ipucu: 'A', not: 'Yalnızca özel derse gelen öğrenciyse ÖZEL yaz.' }, { id: 'veli', etiket: 'Veli adı', deger: o.veli }, { id: 'tel', etiket: 'Veli telefonu', tur: 'tel', deger: o.tel, ipucu: '05' }, ...(o.id ? [{ id: 'aktif', etiket: 'Aktif öğrenci', tur: 'tik', deger: o.aktif }] : [])],
  kaydet: async v => {
    const r = await islem('ogrenciKaydet', { ...v, id: o.id, tek: !o.id }); if (!r) return false;
    if (r.ogrenci) { koy(V.ogrenciler, r.ogrenci); S.sonSube = { sinif: v.sinif, sube: v.sube.toLocaleUpperCase('tr') }; tazele(); ogrenciForm({ ...S.sonSube, eklenen: r.ogrenci.ad + ' ' + sube(r.ogrenci) + ' eklendi. Toplam ' + V.ogrenciler.filter(x => x.aktif).length + ' öğrenci.' }); const a = sec('#f_ad'); if (a) a.focus(); return false; }
    V = r; if (S.dosya) Object.assign(S.dosya.ogrenci, ogr(o.id)); return true; }, biter: 'Öğrenci kaydedildi.' });
const veliMesaj = (o, a) => `Sayın Velimiz, ${o.ad} için yoklama, ödev, birebir ve deneme bilgilerini bu bağlantıdan görebilirsiniz:\n${baglanti('v', a)}\nBağlantı size özeldir, lütfen başkasıyla paylaşmayın.\n${V.kurum || KURUM}`;
EKRAN['idare.linkler'] = () => `<button class="yalin" data-is="sekme" data-s="ogrenciler" style="justify-self:start">&larr; Öğrenciler</button>${baslik('Veli bağlantıları', 'Her velinin kendine özel bağlantısı var, kod gerekmez. Yanlış kişiye giderse yenile, eskisi hemen kapanır.')}${apiNo() ? '' : adresUyari()}${sinifSekmeleri()}<section class="kart">${arama('Öğrenci ara')}<div id="araListe" style="margin-top:12px">${ARA['idare.linkler']()}</div></section>`;
ARA['idare.linkler'] = () => { const l = V.ogrenciler.filter(o => o.aktif && S.linkler[o.id] && (!S.sinif || o.sinif === S.sinif) && aranan(o.ad)).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); return l.length ? `<ul class="satirlar">${l.map(o => `<li class="satir dar alta"><span><b>${e(o.ad)} <small>${e(sube(o))}</small></b><small>${e(o.tel || 'Numara yok')}</small></span><span class="arac">${apiNo() ? waDugme(o.tel, veliMesaj(o, S.linkler[o.id]), 'Gönder') : ''}${window.ORNEK_RUN ? '' : `<a class="dugme" href="${e(baglanti('v', S.linkler[o.id]))}" target="_blank" rel="noopener">Aç</a>`}<button class="yalin" data-is="veliYenile" data-id="${e(o.id)}">Yenile</button></span></li>`).join('')}</ul>` : bos('', 'Öğrenci yok.'); };
const adresUyari = () => `<div class="duyuru"><b>Uygulama adresi yazılmamış</b>Bağlantı gönderebilmek için Kurum ayarlarına uygulamanın adresini yapıştır.<br><button data-is="sekme" data-s="ayarlar" style="margin-top:10px">Kurum ayarlarına git</button></div>`;
const ogrenciYukleForm = () => form({ genis: true, baslik: 'Öğrencileri Excel\'den yapıştır', metin: 'Excel\'de ad soyad, sınıf, şube, veli adı ve veli telefonu sütunlarını seçip kopyala, buraya yapıştır. Sütunların sırası önemli değil.', dugme: 'Devam et', alanlar: [{ id: 'metin', etiket: 'Kopyaladığın tablo', tur: 'uzun', en: 200000 }],
  kaydet: async v => {
    const l = ogrenciCoz(v.metin); if (!l.length) { bildir('Yapıştırılan tabloda öğrenci bulunamadı.'); return false; }
    if (!await pencere(l.length + ' öğrenci bulundu', l.slice(0, 6).map(o => `${o.ad}, ${o.sinif || '?'}-${o.sube || '?'}${o.tel ? ', ' + o.tel : ''}`).join('\n') + (l.length > 6 ? '\n...' : ''), 'Kaydet', 'Vazgeç')) return true;
    const r = await islem('ogrencileriYukle', { satirlar: l }); if (!r) return true; V = r.veri; S.takip = 'hepsi'; tazele();
    pencere(r.eklenen + ' öğrenci eklendi', [r.atlanan.length ? r.atlanan.length + ' öğrenci zaten kayıtlıydı: ' + r.atlanan.slice(0, 10).join(', ') : '', r.hatali.length ? r.hatali.length + ' satır eklenmedi:\n' + r.hatali.slice(0, 12).join('\n') : ''].filter(Boolean).join('\n\n'), 'Tamam'); return true;
  } });

/* ================================================================== idare: hocalar ve girişler */
const hocaMesaj = h => `Merhaba ${h.ad}, ${UYG} giriş bağlantın:\n${baglanti('h', h.anahtar)}\nDokununca kod yazmadan girersin. Açılınca menüden “Ana ekrana ekle” dersen telefonunda uygulama gibi durur. Bağlantı sana özel, kimseyle paylaşma.`;
EKRAN['idare.kullanicilar'] = () => `${baslik('Hocalar ve girişler', 'Hocaya giriş bağlantısını gönder, dokununca kod yazmadan girsin. Bağlantı başkasına giderse girişini yenile, eskisi kapanır.', '<button class="ana" data-is="kullaniciYeni">Hoca ekle</button>')}${apiNo() ? '' : adresUyari()}
  ${['Hoca', 'Rehberlik', 'İdare'].map(r => { const l = V.kullanicilar.filter(k => k.rol === r).sort((a, b) => b.aktif - a.aktif || a.ad.localeCompare(b.ad, 'tr')); return l.length ? kart(r === 'Hoca' ? 'Hocalar' : r, `<ul class="satirlar">${l.map(k => `<li class="bb"><span class="harf" ${k.aktif ? '' : 'style="opacity:.4"'}>${harf(k.ad)}</span><span><b>${e(k.ad)}</b>${k.aktif ? '' : ' <span class="im k">Girişi kapalı</span>'}${k.ders || k.siniflar ? '<br><small>' + e([k.ders, k.siniflar && k.siniflar + '. sınıf'].filter(Boolean).join(', ')) + '</small>' : ''}${k.aktif && k.kod ? `<br><small>Kod:</small> <span class="kod">${e(k.kod)}</span>` : ''}</span><span class="arac">${k.aktif && k.anahtar && apiNo() ? (k.tel ? waDugme(k.tel, hocaMesaj(k), 'Girişini gönder') : '') + `<button data-is="kopyala" data-metin="${e(hocaMesaj(k))}">Kopyala</button>` : ''}<button class="yalin" data-is="kullaniciDuzenle" data-id="${e(k.id)}">Düzenle</button></span></li>`).join('')}</ul>`) : ''; }).join('')}`;
const dersAdlari = () => [...new Set([...DERS_ADI.map(d => d[0]), 'Paragraf ve Soru Çözümü', ...V.kullanicilar.map(k => k.ders).filter(Boolean)])];
const kullaniciForm = k => {
  form({ baslik: k.id ? 'Girişi düzenle' : 'Hoca ekle', tamam: k.eklenen, dugme: k.id ? '' : 'Kaydet, sıradakine geç', vazgec: k.eklenen ? 'Bitir' : '', alanlar: [{ id: 'ad', etiket: 'Ad soyad', deger: k.ad, en: 60 }, { id: 'rol', etiket: 'Görevi', tur: 'bolum', secenek: ['Hoca', 'Rehberlik', 'İdare'].map(r => [r, r]), deger: k.rol }, { id: 'ders', etiket: 'Dersi (yalnızca hoca)', tur: 'sec', bos: 'Ders seç', secenek: dersAdlari().map(d => [d, d]), deger: k.ders }, { id: 'siniflar', etiket: 'Girdiği sınıflar (yalnızca hoca)', tur: 'coklu', secenek: ['5', '6', '7', '8'].map(s => [s, s]), deger: String(k.siniflar || '').split(/[,\s]+/) }, { id: 'tel', etiket: 'Telefonu (giriş bağlantısını göndermek için)', tur: 'tel', deger: k.tel, ipucu: '05' }, ...(k.id ? [{ id: 'aktif', etiket: 'Girişi açık', tur: 'tik', deger: k.aktif }, { id: 'yenile', etiket: 'Kodu ve bağlantıyı yenile, eskisi kapansın', tur: 'tik', deger: false }] : [])],
    kaydet: async v => { const r = await islem('kullaniciKaydet', { ...v, siniflar: v.siniflar.join(','), id: k.id }); if (!r) return false; V = r; if (!k.id) { tazele(); kullaniciForm({ rol: 'Hoca', aktif: true, siniflar: '5,6,7,8', eklenen: v.ad + ' eklendi. Bitirince listeden giriş bağlantısını gönderirsin.' }); const a = sec('#f_ad'); if (a) a.focus(); return false; } return true; }, biter: 'Giriş kaydedildi.' });
};

/* ================================================================== idare: kapı girişi */
EKRAN['idare.kapi'] = () => `${baslik('Kapı girişi', 'Gelen öğrenciye dokun, saati kaydedilir. İstersen veliye haber ver.')}${sinifSekmeleri()}<section class="kart"><div class="bas"><h3 id="kapiSayi">${V.girisler.length} öğrenci geldi</h3></div>${arama('Öğrenci ara')}<div id="araListe" style="margin-top:12px">${ARA['idare.kapi']()}</div></section>`;
ARA['idare.kapi'] = () => {
  const g = id => (V.girisler.find(x => x.ogrenci === id) || {}).saat, l = V.ogrenciler.filter(o => o.aktif && (!S.sinif || o.sinif === S.sinif) && aranan(o.ad)).sort((a, b) => !!g(a.id) - !!g(b.id) || a.ad.localeCompare(b.ad, 'tr'));
  return l.length ? `<ul class="satirlar">${l.map(o => { const s = g(o.id); return s ? `<li class="satir var alta">${daire(o)}<span><b>${e(o.ad)} <small>${e(sube(o))}</small></b><small>${s} girişi</small></span><span class="arac">${waDugme(o.tel, `Sayın Velimiz, ${o.ad} saat ${s} itibarıyla kurumumuza giriş yapmıştır.\n${V.kurum || KURUM}`, 'Veliye yaz')}<button class="yalin" data-is="kapiGeri" data-id="${e(o.id)}">Geri al</button></span></li>` : `<li class="kapi"><button data-is="kapiGel" data-id="${e(o.id)}">${daire(o)}<span><b style="font-weight:600">${e(o.ad)}</b> <small>${e(sube(o))}</small></span><span class="im m">Geldi</span></button></li>`; }).join('')}</ul>` : bos('', S.ara ? 'Uyan öğrenci yok.' : 'Henüz öğrenci eklenmedi.');
};

/* ================================================================== idare: özel ders, duyuru, ayar */
EKRAN['idare.paketler'] = () => { const a = V.paketler.filter(p => p.aktif), b = V.paketler.filter(p => !p.aktif); return `${baslik('Özel ders paketleri', 'Hoca birebiri “paketten düş” diye kaydedince kalan saat kendiliğinden azalır.', '<button class="ana" data-is="paketYeni">Paket ekle</button>')}${kart('Aktif paketler', a.length ? paketListesi(a, 1) : bos('', 'Aktif paket yok.'))}${b.length ? kart('Biten paketler', paketListesi(b, 1)) : ''}`; };
const paketForm = p => form({ baslik: p.id ? 'Paketi düzenle' : 'Paket ekle', alanlar: [{ id: 'ogrenci', etiket: 'Öğrenci', tur: 'sec', bos: 'Öğrenci seç', secenek: ogrenciSecenekleri(), deger: p.ogrenci }, { id: 'hoca', etiket: 'Hoca', tur: 'sec', bos: 'Hoca seç', secenek: V.hocalar.map(h => [h.id, h.ad + ', ' + h.ders]), deger: p.hocaId }, { id: 'saat', etiket: 'Toplam saat', tur: 'number', deger: p.saat }, { id: 'bas', etiket: 'Başlangıç', tur: 'date', deger: p.bas }, ...(p.id ? [{ id: 'aktif', etiket: 'Paket sürüyor', tur: 'tik', deger: p.aktif }] : [])],
  kaydet: async v => { const r = await islem('paketKaydet', { ...v, id: p.id }); if (!r) return false; V = r; return true; }, biter: 'Paket kaydedildi.' });
EKRAN['idare.duyurular'] = () => `${baslik('Duyurular', 'Hocaların ana sayfasında ve veli sayfalarında görünür, son günü geçince kendiliğinden kalkar.', '<button class="ana" data-is="duyuruYeni">Duyuru yaz</button>')}${kart('', V.duyurular.length ? `<ul class="satirlar">${V.duyurular.map(d => `<li class="satir dar"><span><b>${e(d.baslik)}</b><small>${e(d.metin)}</small><br><small>${e(d.hedef)}, ${e(gunAy(d.bitis))} gününe kadar</small></span><button class="yalin" data-is="duyuruDuzenle" data-id="${e(d.id)}">Düzenle</button></li>`).join('')}</ul>` : bos('Yayında duyuru yok', 'Deneme tarihi, tatil ya da toplantı duyurusu yazabilirsin.'))}`;
const duyuruForm = d => form({ baslik: d.id ? 'Duyuruyu düzenle' : 'Duyuru yaz', alanlar: [{ id: 'baslik', etiket: 'Başlık', deger: d.baslik, en: 100 }, { id: 'metin', etiket: 'Metin', tur: 'uzun', deger: d.metin }, { id: 'hedef', etiket: 'Kimler görsün', tur: 'bolum', secenek: ['Herkes', 'Hocalar', 'Veliler'].map(h => [h, h]), deger: d.hedef }, { id: 'bitis', etiket: 'Son gün', tur: 'date', deger: d.bitis }],
  kaydet: async v => { const r = await islem('duyuruKaydet', { ...v, id: d.id }); if (!r) return false; V = r; return true; }, sil: d.id && (async () => { const r = await islem('duyuruSil', { id: d.id }); if (!r) return false; V = r; bildir2('Duyuru kaldırıldı.'); return true; }), silAd: 'Kaldır', biter: 'Duyuru yayında.' });
EKRAN['idare.ayarlar'] = () => `${baslik('Kurum ayarları')}<form class="kart form" id="ayarForm" style="max-width:640px"><label for="ayAd"><span>Kurumun adı (menüde ve veli mesajlarında görünür)</span><input id="ayAd" maxlength="60" value="${e(V.kurum)}"></label><label for="ayTel"><span>Kurumun telefonu (veli sayfasındaki “Kurumu ara” düğmesi)</span><input id="ayTel" type="tel" maxlength="20" value="${e(V.kurumTel)}"></label>
  ${S.api || window.ORNEK_RUN ? '' : `<label for="ayAdres"><span>Uygulamanın adresi (/exec ile biten bağlantı)</span><input id="ayAdres" type="url" value="${e(V.adres)}" placeholder="/exec ile biten adres"></label>`}
  <div><label for="ayLogo"><span>Logo (PNG ya da JPG)</span><input id="ayLogo" type="file" accept="image/png,image/jpeg,image/webp" data-is-c="logoSec"></label><div id="logoOn" data-logo="${e(V.logo)}" style="margin-top:10px">${V.logo ? marka(V.logo) + '<button type="button" class="yalin sil" data-is="logoSil">Logoyu kaldır</button>' : ''}</div></div>
  <div class="arac"><button class="ana">Kaydet</button></div></form>${apiNo() ? `<div style="max-width:640px">${kart('Kodla giriş adresi', '<p>Bağlantısını kaybeden hoca bu adresten kendi koduyla girebilir.</p><button data-is="kopyala" data-metin="' + e(V.site + '#k=' + apiNo()) + '">Adresi kopyala</button>')}</div>` : ''}${!window.ORNEK_RUN && V.kullanicilar.some(k => k.id.indexOf('ORN') === 0) ? `<div style="max-width:640px">${kart('Örnek veriler', '<p>Tabloda uydurma öğrenciler ve hocalar var. Gerçek kayıtlara geçmeden önce sil. Senin eklediğin kayıtlara dokunulmaz.</p><button class="sil" data-is="ornekSil">Örnek verileri sil</button>')}</div>` : ''}`;
/* Logoyu tabloya sığacak boyuta küçültür */
const logoKucult = dosya => new Promise((ok, hata) => { const o = new FileReader(); o.onerror = hata; o.onload = () => { const i = new Image(); i.onerror = hata; i.onload = () => { for (let g = Math.min(360, i.width || 360); g > 40; g *= .8) { const c = document.createElement('canvas'); c.width = Math.round(g); c.height = Math.round(g * i.height / i.width); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); const u = c.toDataURL('image/png'); if (u.length < 43000) { ok(u); return; } } hata(); }; i.src = o.result; }; o.readAsDataURL(dosya); });

/* ================================================================== rehberlik */
EKRAN['rehberlik.genel'] = () => { const r = riskler(); return `${duyuruKutusu()}${baslik('Takip listesi', 'Bütün derslerden son 30 günün yoklama, ödev ve deneme kayıtlarına göre.')}${sinifSekmeleri()}<section class="kart"><div class="bas">${bolum('takip', [['takip', 'Takip gereken'], ['hepsi', 'Bütün öğrenciler']], S.takip === 'pasif' ? 'hepsi' : S.takip)}<span class="im g">${r.length} öğrenci takipte</span></div>${arama('Öğrenci ara')}<div id="araListe" style="margin-top:12px">${ARA['rehberlik.genel']()}</div></section>`; };
ARA['rehberlik.genel'] = () => {
  if (S.takip === 'takip') { const l = riskler().filter(x => (!S.sinif || x.o.sinif === S.sinif) && aranan(x.o.ad)); return l.length ? `<ul class="satirlar">${l.map(x => { const g = V.gorusmeler.filter(y => y.ogrenci === x.o.id).sort((a, b) => b.tarih.localeCompare(a.tarih))[0]; return `<li class="satir alta">${daire(x.o)}<span><b>${e(x.o.ad)} <small>${e(sube(x.o))}</small></b><small>${e(buyuk(x.l.join(', ')))}</small><small style="display:block">${g ? 'Son görüşme ' + e(gunAy(g.tarih)) : 'Henüz görüşülmedi'}</small></span><span class="arac"><button data-is="dosya" data-id="${e(x.o.id)}">Aç</button><button class="yalin" data-is="gorusmeYeni" data-o="${e(x.o.id)}">Görüşme yaz</button></span></li>`; }).join('')}</ul>` : bos('', 'Takip gerektiren öğrenci yok.'); }
  const l = V.ogrenciler.filter(o => (!S.sinif || o.sinif === S.sinif) && aranan(o.ad)).sort((a, b) => a.ad.localeCompare(b.ad, 'tr')); return l.length ? `<ul class="satirlar">${l.map(o => ogrenciSatiri(o, V.ozetler[o.id] || { g: 0, y: 0, d: 0, o: 0, b: 0 })).join('')}</ul>` : bos('', 'Uyan öğrenci yok.');
};

/* ================================================================== idare ve rehberlik: denemeler */
const denemeGenel = () => {
  const l = V.denemeler.filter(d => !S.sinif || d.sinif === S.sinif).sort((a, b) => b.tarih.localeCompare(a.tarih)), idare = V.rol === 'idare', d = S.deneme, g = l.filter(x => !x.brans), tek = new Set(g.map(x => x.sinif)).size === 1;
  const liste = `<div class="bas"><h3>${l.length} deneme</h3>${idare ? '<button class="ana" data-is="yukleAc">Excel\'den yükle</button>' : ''}</div>${l.length ? `<ul class="satirlar">${l.map(x => `<li><button class="satir dar" data-is="denemeDetay" data-id="${e(x.id)}" aria-current="${!!d && d.id === x.id}"><span><small><i class="renk" style="${RENK(x.sinif)}"></i>${x.sinif}. sınıf, ${e(gunAy(x.tarih))}${x.brans ? ', ' + e(x.brans) + ' branş' : ''}</small><b>${e(x.ad)}</b><small>${x.katilan} öğrenci</small></span><span class="im">${net(x.ort.Toplam)}<br><small>ort. net</small></span></button></li>`).join('')}</ul>` : bos('Henüz deneme yok', idare ? 'Excel\'deki sonuç tablosunu yapıştırarak ilk denemeyi yükle.' : '')}`;
  let ay = '';
  if (d) {
    const s = d.sonuc.slice().sort((a, b) => b.t - a.t);
    ay = `<header>${geri}<h2>${e(d.ad)}</h2><p>${d.sinif}. sınıf, ${e(uzun(d.tarih))}. ${d.katilan} öğrenci, ${d.goturme ? d.goturme + ' yanlış 1 doğruyu götürür' : 'yanlış doğruyu götürmez'}.</p></header>
    <div class="arac"><button data-is="excelKopya">Excel için kopyala</button>${idare ? `<button data-is="yukleAc" data-id="${e(d.id)}">Yeniden yükle</button><button class="yalin sil" data-is="denemeSil" data-id="${e(d.id)}">Sil</button>` : ''}</div>
    <div class="kaydir"><table><thead><tr><th>Öğrenci</th><th>Toplam</th>${d.dersler.map(x => `<th>${e(x.ad.split(' ')[0])}<small>/${x.soru}</small></th>`).join('')}</tr></thead><tbody><tr style="background:var(--alan)"><td><b>Ortalama</b></td><td><b>${net(d.ort.Toplam)}</b></td>${d.dersler.map(x => `<td>${net(d.ort[x.ad])}</td>`).join('')}</tr>${s.map((x, i) => `<tr><td><button class="yalin" style="padding:0;text-align:left;min-height:32px;display:inline" data-is="dosya" data-id="${e(x.o)}">${i + 1}. ${e(ogr(x.o).ad)}</button></td><td><b>${net(x.t)}</b></td>${d.dersler.map(y => { const r = x.s[y.ad]; return `<td>${r ? net(r.n) + ('d' in r ? `<small>${r.d}D ${r.y}Y</small>` : '') : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  return `${baslik('Denemeler')}${sinifSekmeleri()}${tek && g.length > 1 && !d ? kart('Sınıf ortalaması', grafik(g.slice(0, 6).reverse().map(x => ({ e: gunAy(x.tarih), v: x.ort.Toplam })))) : ''}${ikili(liste, ay, bos('Deneme seç', 'Sıralama ve ders ders netler burada açılır.'))}`;
};
EKRAN['idare.denemeler'] = denemeGenel; EKRAN['rehberlik.denemeler'] = denemeGenel;

/* ================================================================== deneme yükleme (idare bütün dersler, hoca kendi dersi) */
const LGS = [['Türkçe', 20], ['Matematik', 20], ['Fen Bilimleri', 20], ['İnkılap Tarihi', 10], ['Din Kültürü', 10], ['İngilizce', 10]], ARASINIF = [['Türkçe', 20], ['Matematik', 20], ['Fen Bilimleri', 20], ['Sosyal Bilgiler', 10], ['Din Kültürü', 10], ['İngilizce', 10]];
const yukleAc = d => { const h = V.rol === 'hoca'; kapat(); const sn = d ? d.sinif : S.sinif || '8'; S.yukle = { id: d && d.id, ad: d ? d.ad : '', tarih: d ? d.tarih : V.bugun, sinif: sn, goturme: d ? d.goturme : 3, dersler: d ? d.dersler.map(x => [x.ad, x.soru]) : h ? [[V.ben.ders, 20]] : (sn === '8' ? LGS : ARASINIF).map(x => x.slice()), metin: '', coz: null, elle: {}, kirli: false }; };
const yukleOku = () => { const y = S.yukle; y.ad = sec('#yuAd').value; y.tarih = sec('#yuTarih').value; y.goturme = Number(sec('#yuGoturme').value); y.dersler = y.dersler.map((d, i) => [sec('#yuD' + i).value.trim(), Number(sec('#yuS' + i).value)]); if (sec('#yuMetin')) y.metin = sec('#yuMetin').value; };
const yukleSatirlari = () => { const y = S.yukle, uygun = V.ogrenciler.filter(o => o.sinif === y.sinif && (V.rol === 'idare' || o.secilir || benimOgr().includes(o.id))); return denemeSatirlari(y.coz, uygun, y.elle); };
const yukleEkrani = () => {
  const y = S.yukle, hoca = V.rol === 'hoca', c = y.coz && !y.coz.hata ? y.coz : null;
  let on = '';
  if (y.coz && y.coz.hata) on = kart('', `<p class="hata">${e(y.coz.hata)}</p>`);
  if (c) {
    const l = yukleSatirlari(), yok = l.filter(x => !x.id && !x.atla), belirsiz = l.filter(x => x.id && !x.kesin), tamam = l.filter(x => x.id && Object.keys(x.sonuc).length), uygun = V.ogrenciler.filter(o => o.sinif === y.sinif && (!hoca || o.secilir || benimOgr().includes(o.id))).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const secenek = [['', 'Kullanma'], ['ad', 'Ad soyad'], ['soyad', 'Soyad'], ...y.dersler.flatMap(d => [[d[0] + '|d', d[0] + ' doğru'], [d[0] + '|y', d[0] + ' yanlış'], [d[0] + '|n', d[0] + ' net']])], adYok = !c.rol.includes('ad'), dersYok = !c.rol.some(r => r.includes('|'));
    const esle = x => `<div class="esle"><span>${e(x.ad)}</span><select data-is-c="yuEsle" data-i="${x.i}" aria-label="${e(x.ad)} için öğrenci"><option value="?" ${x.id ? '' : 'selected'}>Öğrenci seç</option><option value="">Bu satırı alma</option>${uygun.map(o => `<option value="${e(o.id)}" ${o.id === x.id ? 'selected' : ''}>${e(o.ad)}, ${e(sube(o))}</option>`).join('')}</select></div>`;
    on = `${kart('Sütunları kontrol et', `<p><small>Başlıklar kendiliğinden tanındı. Yanlış olanı üstündeki listeden değiştir.</small></p><div class="kaydir"><table class="sutun"><thead><tr>${c.rol.map((r, j) => `<th style="min-width:150px"><select data-is-c="yuRol" data-j="${j}" aria-label="${j + 1}. sütun" style="min-height:40px;padding:4px 8px;font-size:14px">${secenek.map(o => `<option value="${e(o[0])}" ${o[0] === r ? 'selected' : ''}>${e(o[1])}</option>`).join('')}</select><small>${e(c.ust.map(s => s[j]).filter(Boolean).join(' ').slice(0, 24))}</small></th>`).join('')}</tr></thead><tbody>${c.govde.slice(0, 4).map(s => `<tr>${s.map(h => `<td style="min-width:0">${e(h)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${adYok ? '<p class="hata">Ad soyad sütununu seç.</p>' : ''}${dersYok ? '<p class="hata">En az bir ders sütunu seç.</p>' : ''}`)}
    ${yok.length ? kart(yok.length + ' ad bulunamadı', `<p><small>Listeden öğrencisini seç ya da satırı alma.</small></p>${yok.map(esle).join('')}`) : ''}${belirsiz.length ? kart(belirsiz.length + ' ad benzerinden eşleşti', `<p><small>Doğru mu diye bak, yanlışsa değiştir.</small></p>${belirsiz.map(esle).join('')}`) : ''}
    ${l.some(x => x.sorun.length) ? kart('Okunamayan hücreler', `<p class="hata">${l.filter(x => x.sorun.length).slice(0, 8).map(x => e(x.ad + ': ' + x.sorun.join(', '))).join('<br>')}</p>`) : ''}
    <div class="kart kaydet" style="border-radius:12px;padding:12px 16px"><p>${tamam.length} öğrencinin sonucu hazır${yok.length ? `, <b class="im k">${yok.length} ad bekliyor</b>` : ''}</p><button class="ana" data-is="yukleKaydet" ${tamam.length && !yok.length && !adYok && !dersYok ? '' : 'disabled'}>Kaydet</button></div>`;
  }
  return `<button class="yalin" data-is="yukleKapat" style="justify-self:start">&larr; Denemeler</button>${baslik(y.id ? 'Denemeyi yeniden yükle' : hoca ? V.ben.ders + ' branş denemesi' : 'Deneme yükle', y.id ? 'Yeni tablo, bu denemenin eski sonuçlarının yerine geçer.' : 'Sonuçları Excel\'den kopyalayıp yapıştırman yeterli.')}
  <section class="kart form"><div class="yan"><label for="yuAd"><span>Denemenin adı</span><input id="yuAd" maxlength="80" autocomplete="off" value="${e(y.ad)}"></label><label for="yuTarih"><span>Tarih</span><input type="date" id="yuTarih" value="${y.tarih}" max="${V.bugun}"></label></div>
  <div class="arac"><div class="bolum" role="group" aria-label="Sınıf">${['5', '6', '7', '8'].map(s => `<button type="button" data-is="yuSinif" data-s="${s}" aria-pressed="${y.sinif === s}">${s}. sınıf</button>`).join('')}</div><label for="yuGoturme" style="min-width:210px"><select id="yuGoturme" aria-label="Yanlış kaç doğruyu götürür">${[[3, '3 yanlış 1 doğruyu götürür'], [4, '4 yanlış 1 doğruyu götürür'], [0, 'Yanlış doğruyu götürmez']].map(x => `<option value="${x[0]}" ${y.goturme === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label></div>
  <div><span style="font-size:14px;color:var(--soluk)">Dersler ve soru sayıları</span>${y.dersler.map((d, i) => `<div class="saatsat" style="margin-top:6px"><input id="yuD${i}" value="${e(d[0])}" ${hoca ? 'readonly' : ''} aria-label="Ders"><input id="yuS${i}" type="number" inputmode="numeric" min="1" max="100" value="${d[1]}" aria-label="Soru sayısı">${hoca ? '' : `<button type="button" class="yalin sil" data-is="yuDersSil" data-i="${i}">Kaldır</button>`}</div>`).join('')}${hoca ? '' : '<button type="button" data-is="yuDersEkle">Ders ekle</button>'}</div>
  <label for="yuMetin"><span>Excel'den kopyaladığın tablo (başlık satırıyla birlikte)</span><textarea id="yuMetin" style="min-height:130px;white-space:pre;overflow:auto;font-size:16px" placeholder="Ad Soyad    Türkçe D    Türkçe Y    Matematik D ...">${e(y.metin)}</textarea></label>
  <div class="arac"><button type="button" class="ana" data-is="yuCoz">Tabloyu oku</button><button type="button" data-is="kopyala" data-metin="${e(['Ad Soyad', ...y.dersler.flatMap(d => [d[0] + ' Doğru', d[0] + ' Yanlış'])].join('\t'))}">Örnek başlığı kopyala</button></div></section>${on}`;
};

/* ================================================================== düğmeler */
const kaydetDurumu = () => { const h = S.ders || S.odev; h.kirli = true; sec('#ozet').innerHTML = S.ders ? dersOzeti() : odevOzeti(); const b = sec('#kaydetDugme'); b.disabled = false; b.textContent = 'Kaydet'; sec('#veliAlan').innerHTML = veliPaneli(); if (sec('#odevAlan')) sec('#odevAlan').innerHTML = ''; taslakYaz(); };
const git = s => { sec('#bildirim').classList.remove('var'); kapat(); S.sekme = s; ciz(); scrollTo(0, 0); };
const kaydiYolla = async (s, b, ad, veri, sonra) => {
  s.kirli = false; b.disabled = true; b.textContent = 'Kaydediliyor';
  const k = await islem(ad, veri);
  if (!k) { s.kirli = true; const y = sec('#kaydetDugme'); if (y) { y.disabled = false; y.textContent = 'Kaydet'; } return; }
  sakli(taslakAnahtar(), null); sonra(k);
};
const yeniForm = async f => { if (await birak()) f(); };
const kopyala = async m => { try { await navigator.clipboard.writeText(m); bildir('Kopyalandı.'); } catch (h) { const t = document.createElement('textarea'); t.value = m; t.style.cssText = 'position:fixed;top:0;opacity:0'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } t.remove(); if (ok) bildir('Kopyalandı.'); else ac(`<div><h2>Elle kopyala</h2><textarea readonly style="min-height:180px">${e(m)}</textarea><div class="arac"><button data-is="kapa">Kapat</button></div></div>`); } };
const IS = {
  cevap: d => kapa(d.d), baskaKurum: () => { sakli('api', null); S.api = window.KURUM_API || ''; S.hata = ''; ciz(); }, kapa: () => kapa(''), tekrar: () => (S.veliAnahtar ? veliAc(S.veliAnahtar) : basla()),
  fBolum: (d, b) => { b.parentNode.dataset.deger = d.d; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
  fSil: async () => { const f = FORM; if (await f.sil()) { kapa(); tazele(); } },
  waAc: (d, b, o) => { if (d.ornek) { o.preventDefault(); ornekMesaj(d.metin); } },
  kopyala: d => kopyala(d.metin), yazdir: () => print(),

  sekme: async d => { if (!await birak()) return; S.sinif = ''; S.gunAlt = 'kisa'; if (d.s === 'yoklama') { S.alt = 'gunluk'; S.gun = V.bugun; } git(d.s); },
  sinif: async d => { if (!await birak()) return; const y = S.yukle; kapat(); S.yukle = y; S.sinif = d.s; tazele(); },
  bolum: async d => { if (d.a === 'dosyaTur') { S.dosyaTur = d.d; S.dosyaSay = 25; tazele(); return; } if (!await birak()) return; const ds = S.dosya, a = S.ara; kapat(); S.dosya = ds; S.ara = d.a === 'bbGor' || d.a === 'donem' || d.a === 'takip' ? a : ''; S[d.a] = d.d; tazele(); },
  menu: () => { const c = sec('.cerceve'); c.classList.toggle('menuAcik'); if (c.classList.contains('menuAcik')) sec('.menu nav button').focus(); },
  yenile: async () => { if (S.dosya) { const d = await islem('ogrenciDosyasi', { id: S.dosya.ogrenci.id }); if (d) { S.dosya = d; tazele(); bildir('Bilgiler yenilendi.'); } return; } if (!await birak()) return; const v = await islem('verileriGetir'); if (v) { V = v; kapat(); ciz(); bildir('Bilgiler yenilendi.'); } },
  cik: async () => { if (!await birak()) return; if (!window.ORNEK_GIRIS && !await pencere('Çıkış yapılsın mı?', 'Bu cihazdaki kayıtlı giriş silinir. Yeniden girmek için kodun ya da kişisel bağlantın gerekir.', 'Çıkış yap', 'Vazgeç')) return; const t = S.token; sakli('hocaAnahtar', null); window.GIRIS = null; if (location.hash && !window.ORNEK_RUN) history.replaceState(null, '', S.api ? '#k=' + S.api : location.pathname); S.token = null; V = null; kapat(); S.hata = ''; sec('#bildirim').classList.remove('var'); sor('cikisYap', t).catch(() => {}); if (window.ORNEK_GIRIS) ornekGir(S.ornek); else ciz(); },
  kisayol: async () => {
    if (window.ORNEK_RUN) { pencere('Ana ekrana ekle', 'Gerçek uygulamada bu düğme telefonunun ana ekranına bir simge koyar. Simgeye dokununca kod sormadan girersin.', 'Tamam'); return; }
    if (window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone) { pencere('Zaten ekli', 'Uygulamayı ana ekrandaki simgesinden açtın.', 'Tamam'); return; }
    let a = sakli('hocaAnahtar'); if (!a && V.rol !== 'idare') { const k = await islem('kisayolAl'); if (!k) return; a = k.anahtar; }
    if (!a) { pencere('Önce girişini açık bırak', 'Çıkış yapıp yeniden girerken “Bu cihazda açık kal” kutusunu işaretle. Sonra ana ekrana ekleyebilirsin.', 'Tamam'); return; }
    if (S.api) history.replaceState(null, '', '#h=' + S.api + '.' + a);
    if (S.kur) { const k = S.kur; S.kur = null; k.prompt(); return; }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && 'ontouchend' in document);
    ac(`<div><h2>Ana ekrana ekle</h2><p>${ios ? '1. Tarayıcının Paylaş düğmesine bas (kare ve yukarı ok).\n2. Listeyi kaydır, “Ana Ekrana Ekle”yi seç.\n3. Ekle’ye bas.' : '1. Tarayıcının menüsünü aç (üç nokta ya da üç çizgi).\n2. “Ana ekrana ekle” ya da “Uygulamayı yükle”yi seç.\n3. Ekle’ye bas.'}\n\nSimgeye dokununca kod sormadan girersin.</p><div class="arac"><button class="ana" data-is="kapa">Tamam</button></div></div>`);
  },
  eylemler: () => {
    const l = V.rol === 'hoca' ? [['dersEkle', 'yoklama', 'Programda olmayan ders', 'Yoklamasını hemen alırsın'], ['odevYeni', 'odev', 'Ödev ver', 'Gruba ya da birebir öğrencine'], ['odevGecmis', 'gecmis', 'Geçmiş ödev gir', 'Unuttuğun ödev ve sonuçları'], ['bbYeni', 'birebir', 'Birebir ekle', 'Yapılan ya da planlanan'], ['gorusmeYeni', 'gorusme', 'Veli görüşmesi yaz', ''], ['haftalikAc', 'duyuru', 'Haftalık veli özeti', 'Bütün velilere tek mesaj']]
      : [['ogrenciYeni', 'ogrenci', 'Öğrenci ekle', ''], ['kullaniciYeni', 'hoca', 'Hoca ekle', ''], ['yukleBas', 'deneme', 'Deneme yükle', 'Excel tablosundan'], ['duyuruYeni', 'duyuru', 'Duyuru yaz', 'Hocalar ve veliler görür'], ['paketYeni', 'paket', 'Özel ders paketi aç', '']];
    ac(`<div><h2>Ne eklemek istersin?</h2><div class="eylem">${l.map(x => `<button data-is="eylem" data-a="${x[0]}">${IKON[x[1]]}<span>${x[2]}${x[3] ? `<small>${x[3]}</small>` : ''}</span></button>`).join('')}</div><button data-is="kapa">Kapat</button></div>`);
  },
  eylem: d => { kapa(); IS[d.a]({}); }, yukleBas: async () => { if (await birak()) { S.sekme = 'denemeler'; IS.yukleAc({}); } },
  ogrenciBul: () => { ac(`<div><h2>Öğrenci bul</h2><input type="search" id="ogBul" placeholder="Adını yaz" aria-label="Öğrenci adı" autocomplete="off"><div id="ogBulListe">${bulunanlar('')}</div><button data-is="kapa">Kapat</button></div>`); sec('#ogBul').focus(); },
  bulAc: d => { kapa(); dosyaAc(d.id); },
  geri: async () => { if (await birak()) { kapat(); ciz(); } },
  vazgec: async () => { if (await birak()) { const id = S.odevForm && S.odevForm.id; kapat(); if (id) odevAc(V.odevler.find(o => o.id === id)); ciz(); } },
  dahaFazla: () => { S.dosyaSay += 25; tazele(); },
  dosya: d => dosyaAc(d.id), dosyaKapat: () => { const s = S.once || 'genel', den = S.deneme; kapat(); S.deneme = den; S.sekme = s; ciz(); scrollTo(0, 0); },

  /* yoklama */
  gunKay: async d => { if (await birak()) { kapat(); S.gun = ekle(S.gun, Number(d.n)); tazele(); } }, bugun: async () => { if (await birak()) { kapat(); S.gun = V.bugun; tazele(); } },
  dersAc: async d => { if (await birak()) { S.sekme = 'yoklama'; S.alt = 'gunluk'; S.gun = d.t; dersAc(d.g, d.t, d.s); yukari(); } },
  dersEkle: async () => {
    if (!V.gruplar.length) { bildir('Önce Gruplarım bölümünden bir grup kur.'); return; } if (!await birak()) return; const t = S.sekme === 'yoklama' ? S.gun : V.bugun;
    form({ baslik: 'Ders ekle', metin: 'Programda olmayan bir ders için.', dugme: 'Dersi aç', alanlar: [{ id: 'g', etiket: 'Grup', tur: 'sec', secenek: V.gruplar.map(g => [g.id, g.ad]) }, { id: 't', etiket: 'Tarih', tur: 'date', deger: t }, { id: 's', etiket: 'Saat', tur: 'time', deger: '16:40' }],
      kaydet: async v => { if (!v.t || !v.s) { bildir('Tarih ve saati seç.'); return false; } const g = V.gruplar.find(x => x.id === v.g); S.ekDersler.push({ grupId: g.id, grup: g.ad, tarih: v.t, saat: v.s }); S.sekme = 'yoklama'; S.alt = 'gunluk'; S.gun = v.t; dersAc(g.id, v.t, v.s); return true; } });
  },
  konu: d => { S.ders.konu = d.k; S.unite = ''; sec('#konu').value = d.k; sec('#konular').innerHTML = konuOnerileri(); kaydetDurumu(); },
  unite: d => { S.unite = d.u; if (sec('#bbKonular')) { if (!d.u) sec('#f_konu').value = ''; bbKonular(); return; } if (!d.u) { S.ders.konu = ''; sec('#konu').value = ''; kaydetDurumu(); } sec('#konular').innerHTML = konuOnerileri(); },
  odevYok: async d => { const r = await islem('odevYokIsaretle', { id: d.id, geriAl: !!d.g }); if (!r) return; const k = V.dersler.find(x => x.id === d.id); if (k) k.odevYok = !d.g; if (sec('#odevsizListe')) { odevsizCiz(); return; } if (S.ders && S.ders.kayit && S.ders.kayit.id === d.id) S.ders.kayit = k; tazele(); },
  dersOdevVer: async () => { const d = S.ders, t = sonrakiDers(d.grupId, d.tarih), konu = d.konu; kapat(); S.once = ''; S.sekme = 'odevler'; S.odevForm = odevYeniForm({ hedef: [d.grupId], konu, verilis: d.tarih, teslim: t || ekle(d.tarih, 7), ogr: hedefOgr(d.grupId).slice(), tarihElle: true, gecmis: d.tarih < V.bugun }); yukari(); },
  odevsizAc: () => { ac('<div><h2>Ödevi girilmemiş dersler</h2><p>Yoklamasını aldığın ama ödevini yazmadığın son 2 haftanın dersleri.</p><div id="odevsizListe"></div><button data-is="kapa">Kapat</button></div>'); odevsizCiz(); },
  odevsizGir: d => { const k = V.dersler.find(x => x.id === d.id); kapa(); dersAc(k.grupId, k.tarih, k.saat); IS.dersOdevVer(); },
  durum: (d, b) => {
    const x = S.ders.durumlar, es = x[d.o]; x[d.o] = es[0] === d.d ? '-' : d.d + (d.d !== 'Y' && /x$/.test(es) ? 'x' : '');
    b.parentNode.querySelectorAll('[data-d]').forEach(y => y.setAttribute('aria-pressed', x[d.o][0] === y.dataset.d));
    const k = b.parentNode.querySelector('[data-is=kitap]'); k.disabled = !/^[GK]/.test(x[d.o]); k.setAttribute('aria-pressed', /x$/.test(x[d.o])); kaydetDurumu();
  },
  kitap: (d, b) => { const x = S.ders.durumlar; x[d.o] = x[d.o][0] + (/x$/.test(x[d.o]) ? '' : 'x'); b.setAttribute('aria-pressed', /x$/.test(x[d.o])); kaydetDurumu(); },
  hepsi: d => { const x = S.ders.durumlar; Object.keys(x).forEach(o => { if (d.d === '-' || x[o] === '-') x[o] = d.d; }); S.ders.kirli = true; tazele(); taslakYaz(); },
  dersKaydet: (d, b) => { const s = S.ders; kaydiYolla(s, b, 'yoklamaKaydet', { grupId: s.grupId, tarih: s.tarih, saat: s.saat, konu: s.konu, durumlar: s.durumlar }, k => { koy(V.dersler, k); if (S.ders === s) dersAc(s.grupId, s.tarih, s.saat); tazele(); bildir('Yoklama kaydedildi.'); }); },
  dersSil: async () => { const k = S.ders.kayit; if (!await pencere('Yoklama silinsin mi?', S.ders.grup + ', ' + uzun(S.ders.tarih) + ' ' + S.ders.saat, 'Yoklamayı sil', 'Vazgeç')) return; if (await islem('yoklamaSil', { id: k.id })) { V.dersler = V.dersler.filter(x => x.id !== k.id); kapat(); sakli(taslakAnahtar(), null); ciz(); bildir('Yoklama silindi.'); } },
  mesajTur: d => { S.mesaj = d.m; sec('#veliAlan').innerHTML = veliPaneli(); },
  yaz: (d, b, o) => { if (d.ornek) { o.preventDefault(); ornekMesaj(d.metin); } setTimeout(() => mesajYaz(d.o, true), 60); }, yazGeri: d => mesajYaz(d.o, false),
  ozHepsi: d => { S.ozetHoca = d.h; tazele(); }, ozTamam: d => ozetIsle(d.a, false), ozGeri: d => ozetIsle(d.a, true), ozDosya: d => { kapa(); dosyaAc(d.id); },
  ozYaz: (d, b, o) => { const pn = !!b.closest('#pencere'); if (d.ornek) { o.preventDefault(); ornekMesaj(d.metin).then(() => { if (pn) ozetAc(); }); } setTimeout(() => ozetIsle(d.a, false), 60); },
  haftalikAc: async () => { if (await birak()) { S.sinif = ''; git('haftalik'); } }, hYaz: (d, b, o) => { if (d.ornek) { o.preventDefault(); ornekMesaj(d.metin); } setTimeout(() => haftalikYaz(d.o, true), 60); }, hYazGeri: d => haftalikYaz(d.o, false),

  /* ödev */
  odevAc: async d => { if (await birak()) { S.sekme = 'odevler'; odevAc(V.odevler.find(o => o.id === d.id)); yukari(); } },
  odevYeni: async d => {
    if (!V.gruplar.length && !bbOgr().length) { bildir('Önce Gruplarım bölümünden bir grup kur.'); return; } if (!await birak()) return; kapat(); S.sekme = 'odevler';
    const f = S.odevForm = odevYeniForm({ gecmis: !!(d && d.gecmis) }); if (d && d.o) { f.hedef = [BB]; hedefKur(f); f.ogr = [d.o]; } else if (V.gruplar.length === 1 && !bbOgr().length) { f.hedef = [V.gruplar[0].id]; hedefKur(f); } else if (f.gecmis) { f.verilis = ekle(V.bugun, -7); f.teslim = ekle(V.bugun, -1); } yukari();
  },
  odevGecmis: () => IS.odevYeni({ gecmis: 1 }),
  odevDuzenle: async () => { if (!await birak()) return; const o = S.odev.kayit, i = Object.keys(o.durumlar); kapat(); S.odevForm = odevYeniForm({ id: o.id, hedef: [o.grupId], ...odevAlani(o), aciklama: o.aciklama, verilis: o.verilis, teslim: o.teslim, ogr: i.slice(), ilk: i, tarihElle: true }); yukari(); },
  odevKopya: async () => { if (!await birak()) return; const o = S.odev.kayit, g = o.grupId === BB || V.gruplar.some(x => x.id === o.grupId); kapat(); const f = S.odevForm = odevYeniForm({ hedef: g ? [o.grupId] : [], ...odevAlani(o), aciklama: o.aciklama }); if (g) hedefKur(f); if (o.grupId === BB) f.ogr = Object.keys(o.durumlar).filter(x => bbOgr().includes(x)); f.kirli = true; yukari(); },
  odevSil: async () => { const o = S.odev.kayit; if (!await pencere('Ödev silinsin mi?', o.baslik + ', ' + o.grup, 'Ödevi sil', 'Vazgeç')) return; if (await islem('odevSil', { id: o.id })) { V.odevler = V.odevler.filter(x => x.id !== o.id); kapat(); sakli(taslakAnahtar(), null); ciz(); bildir('Ödev silindi.', async () => { if (await islem('odevSil', { id: o.id, geriAl: true })) { V.odevler.push(o); tazele(); } }); } },
  odevDurum: (d, b) => { const x = S.odev.durumlar; x[d.o] = x[d.o] === d.d ? '-' : d.d; b.parentNode.querySelectorAll('button').forEach(y => y.setAttribute('aria-pressed', x[d.o] === y.dataset.d)); kaydetDurumu(); },
  bosYapti: () => { const x = S.odev.durumlar; Object.keys(x).forEach(o => { if (x[o] === '-') x[o] = 'Y'; }); S.odev.kirli = true; tazele(); taslakYaz(); },
  odevTemizle: () => { const x = S.odev.durumlar; Object.keys(x).forEach(o => { x[o] = '-'; }); S.odev.kirli = true; tazele(); taslakYaz(); },
  odevIsle: (d, b) => { const s = S.odev; kaydiYolla(s, b, 'odevIsaretle', { id: s.kayit.id, durumlar: s.durumlar }, k => { koy(V.odevler, k); if (S.odev === s) odevAc(k); tazele(); bildir(k.onay === 'Bekliyor' ? 'Kaydedildi, idare onayına düştü.' : 'Kaydedildi.'); }); },
  ofHedef: d => {
    formOku(); const f = S.odevForm, var_ = f.hedef.includes(d.h);
    f.hedef = d.h === BB ? (var_ ? [] : [BB]) : var_ ? f.hedef.filter(x => x !== d.h) : [...f.hedef.filter(x => x !== BB), d.h]; hedefKur(f); f.kirli = true; yenidenCiz();
  },
  ofVer: d => { formOku(); const f = S.odevForm; f.verilis = d.t; f.tarihElle = true; if (f.teslim < d.t) f.teslim = ekle(d.t, 7); f.kirli = true; yenidenCiz(); }, ofTes: d => { formOku(); const f = S.odevForm; f.teslim = d.t; f.tarihElle = true; f.kirli = true; yenidenCiz(); },
  ofKonuAc: () => { S.ofAra = ''; ofKonuAcik(!S.ofAcik); }, ofKonuSec: d => { const f = S.odevForm; f.konu = d.k; f.kirli = true; S.ofAra = ''; sec('#ofKonu').value = d.k; ofKonuAcik(false); ofOnizle(); },
  ofSoru: d => { formOku(); const f = S.odevForm; f.soru = f.soru === d.n ? '' : d.n; f.kirli = true; yenidenCiz(); },
  ofKitap: d => { formOku(); const f = S.odevForm; if (!f.kitapYeni && f.kitap === d.k) { f.kitap = f.s1 = f.s2 = ''; } else { f.kitap = d.k; f.s1 = f.s2 = ''; } f.kitapYeni = false; f.kirli = true; yenidenCiz(); if (f.kitap && innerWidth >= 900) sec('#ofS1').focus(); },
  ofKitapYeni: () => { formOku(); const f = S.odevForm; f.kitapYeni = !f.kitapYeni; f.kitap = f.s1 = f.s2 = ''; f.kirli = true; yenidenCiz(); if (f.kitapYeni) sec('#ofKitapAd').focus(); },
  ofListe: () => { formOku(); S.odevForm.acik = !S.odevForm.acik; yenidenCiz(); },
  ofYapti: () => { formOku(); const f = S.odevForm; f.ogr.forEach(o => { if (!f.durumlar[o]) f.durumlar[o] = 'Y'; }); f.kirli = true; yenidenCiz(); },
  ofDurum: (d, b) => { const f = S.odevForm; f.durumlar[d.o] = f.durumlar[d.o] === d.d ? '' : d.d; f.kirli = true; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', f.durumlar[d.o] === x.dataset.d)); },
  ofHepsi: () => { formOku(); const f = S.odevForm, l = odevGrubu(f); f.ogr = f.ogr.length === l.length ? [] : l; f.kirli = true; yenidenCiz(); },

  /* aylık karne */
  karneAc: () => { const d = karneVerisi(); S.karne = { ay: karneAylari(d)[0] || (d.bugun || V.bugun).slice(0, 7), yorum: '' }; ciz(); scrollTo(0, 0); }, karneKapat: () => { S.karne = null; ciz(); scrollTo(0, 0); }, karneAy: d => { S.karne.ay = d.a; tazele(); },
  karneWa: (d, b, o) => { const m = karneMetni(S.dosya, S.karne.ay); b.href = WA + telefon(S.dosya.ogrenci.tel) + '?text=' + encodeURIComponent(m); if (d.ornek) { o.preventDefault(); ornekMesaj(m); } },
  karnePaylas: async (d, b) => {
    b.disabled = true; b.textContent = 'Hazırlanıyor';
    try {
      const t = await karneGorseli(), ad = (sade(karneVerisi().ogrenci.ad).replace(/\s+/g, '-') || 'ogrenci') + '-' + S.karne.ay + '.png', p = await new Promise((ok, h) => t.toBlob(x => (x ? ok(x) : h(new Error('görsel'))), 'image/png'));
      const dosya = window.File ? new File([p], ad, { type: 'image/png' }) : null;
      if (dosya && navigator.canShare && navigator.canShare({ files: [dosya] })) { try { await navigator.share({ files: [dosya] }); } catch (h) { if (h.name !== 'AbortError') karneGoster(t, ad); } } else karneGoster(t, ad);
    } catch (h) { bildir('Görsel hazırlanamadı. Yazdır düğmesini kullanabilirsin.'); }
    const x = sec('[data-is=karnePaylas]'); if (x) { x.disabled = false; x.textContent = S.veli ? 'Görsel olarak kaydet' : 'Görsel olarak paylaş'; }
  },

  /* birebir, görüşme */
  bbYeni: d => yeniForm(() => bbForm({ ogrenci: d.o || '', durum: d.k !== undefined ? 'Planlandı' : 'Yapıldı', tarih: d.k !== undefined ? ekle(V.bugun, 1) : V.bugun, saat: '15:50', sure: 40, konu: d.k || '', not: '', paket: '' })),
  bbDuzenle: d => bbForm(V.birebirler.find(b => b.id === d.id)), bbSure: d => { sec('#f_sure').value = d.n; }, bbKonu: d => { sec('#f_konu').value = d.k; S.unite = ''; bbKonular(); },
  bbSonuc: async d => { const b = V.birebirler.find(x => x.id === d.id); if (await bbKaydet({ ...b, durum: d.d })) { tazele(); bildir(d.d === 'Yapıldı' ? 'Birebir yapıldı olarak kaydedildi.' : 'Gelmedi olarak kaydedildi.'); } },
  bbYaz: (d, b, o) => { if (d.ornek) { o.preventDefault(); ornekMesaj(d.metin); } setTimeout(() => bbMesajIsle(V.birebirler.find(y => y.id === d.id), true), 60); }, bbYazGeri: d => bbMesajIsle(V.birebirler.find(b => b.id === d.id), false),
  gorusmeYeni: d => yeniForm(() => gorusmeForm({ ogrenci: d.o || '', tur: V.rol === 'rehberlik' ? 'Öğrenciyle' : 'Veliyle telefon', tarih: V.bugun, not: '', paylas: false })), gorusmeDuzenle: d => gorusmeForm(V.gorusmeler.find(g => g.id === d.id)),

  /* grup */
  gfKitapEkle: () => { formOku(); const g = S.grup, a = sec('#gfKitap').value.trim(); if (!a) { sec('#gfKitap').focus(); return; } if (!g.kitaplar.some(k => sade(k) === sade(a))) g.kitaplar.push(a); g.kirli = true; yenidenCiz(); sec('#gfKitap').focus(); }, gfKitapSil: d => { formOku(); S.grup.kitaplar.splice(Number(d.i), 1); S.grup.kirli = true; yenidenCiz(); },
  gfHepsi: () => { formOku(); const g = S.grup, l = grupSuz().map(o => o.id); g.ogr = l.every(x => g.ogr.includes(x)) ? g.ogr.filter(x => !l.includes(x)) : [...new Set([...g.ogr, ...l])]; g.kirli = true; gfTazele(); },
  grupYeni: async () => { if (await birak()) { S.sekme = 'gruplar'; grupAc(null); yukari(); } }, grupAc: async d => { if (await birak()) { S.sekme = 'gruplar'; grupAc(V.gruplar.find(g => g.id === d.id)); yukari(); } },
  saatEkle: () => { const s = S.grup.saatler; s.push({ g: s.length ? s[s.length - 1].g % 7 + 1 : 1, s: s.length ? s[s.length - 1].s : '16:40' }); S.grup.kirli = true; tazele(); }, saatSil: d => { S.grup.saatler.splice(Number(d.i), 1); S.grup.kirli = true; tazele(); },
  grupSil: async () => { const g = S.grup; if (!await pencere('Grup silinsin mi?', g.ad + ' silinir. Girilmiş yoklamalar ve ödevler kalır.', 'Grubu sil', 'Vazgeç')) return; const v = await islem('grupSil', { id: g.id }); if (v) { V = v; kapat(); ciz(); bildir('Grup silindi.'); } },

  /* idare */
  onayHepsi: () => { const h = V.odevler.every(o => S.secili[o.id]); S.secili = {}; if (!h) V.odevler.forEach(o => { S.secili[o.id] = true; }); tazele(); },
  onayHoca: d => { const l = V.odevler.filter(o => o.hoca === d.h), h = l.every(o => S.secili[o.id]); l.forEach(o => { S.secili[o.id] = !h; }); tazele(); },
  onayla: async () => { const idler = V.odevler.filter(o => S.secili[o.id]).map(o => o.id), n = await islem('odevleriOnayla', { idler }); if (n === null) return; const v = await islem('verileriGetir'); S.secili = {}; if (v) V = v; tazele(); bildir(n + ' ödev onaylandı.', async () => { if (await islem('odevleriOnayla', { idler, geriAl: true }) !== null) { const y = await islem('verileriGetir'); if (y) V = y; tazele(); } }); },
  takipAc: () => { S.takip = 'takip'; S.sinif = ''; git('ogrenciler'); }, ogrenciYeni: () => ogrenciForm({ sinif: S.sinif || (S.sonSube || {}).sinif, sube: !S.sinif || (S.sonSube || {}).sinif === S.sinif ? (S.sonSube || {}).sube : '' }), ogrenciDuzenle: d => ogrenciForm(V.ogrenciler.find(o => o.id === d.id)), ogrenciYukle: () => ogrenciYukleForm(),
  veliLinkleri: async () => { const l = await islem('veliBaglantilari', {}); if (l) { S.linkler = l; git('linkler'); } },
  veliYenile: async d => { if (!await pencere('Bağlantı yenilensin mi?', ogr(d.id).ad + ' için eski bağlantı hemen kapanır, veliye yenisini göndermen gerekir.', 'Yenile', 'Vazgeç')) return; const l = await islem('veliBaglantilari', { yenile: d.id }); if (l) { S.linkler = l; tazele(); bildir('Yeni bağlantı hazır.'); } },
  kullaniciYeni: () => kullaniciForm({ rol: 'Hoca', aktif: true, siniflar: '5,6,7,8' }), kullaniciDuzenle: d => kullaniciForm(V.kullanicilar.find(k => k.id === d.id)),
  kapiGel: async (d, b) => { b.disabled = true; const r = await islem('kapiGiris', { ogrenci: d.id }); if (r) { V.girisler = V.girisler.filter(x => x.ogrenci !== r.ogrenci).concat({ ogrenci: r.ogrenci, saat: r.saat }); S.ara = ''; tazele(); bildir(ogr(d.id).ad + ' ' + r.saat); } else b.disabled = false; },
  kapiGeri: async d => { if (await islem('kapiGiris', { ogrenci: d.id, geri: true })) { V.girisler = V.girisler.filter(x => x.ogrenci !== d.id); tazele(); } },
  paketYeni: () => paketForm({ saat: 30, bas: V.bugun }), paketDuzenle: d => paketForm(V.paketler.find(p => p.id === d.id)), duyuruYeni: () => duyuruForm({ hedef: 'Herkes', bitis: ekle(V.bugun, 7) }), duyuruDuzenle: d => duyuruForm(V.duyurular.find(x => x.id === d.id)),
  ornekEkle: async (d, b) => { b.disabled = true; b.textContent = 'Ekleniyor'; const v = await islem('ornekVeri', { ekle: true }); if (v) V = v; tazele(); if (v) bildir('Örnek veriler eklendi. Hocaların kodları “Hocalar ve girişler” bölümünde.'); },
  ornekSil: async () => { if (!await pencere('Örnek veriler silinsin mi?', 'Uydurma öğrenciler, hocalar ve onlara bağlı bütün kayıtlar silinir. Geri alınamaz.', 'Örnekleri sil', 'Vazgeç')) return; const v = await islem('ornekVeri', { ekle: false }); if (v) { V = v; S.linkler = null; tazele(); bildir('Örnek veriler silindi.'); } },
  logoSil: () => { sec('#logoOn').dataset.logo = ''; sec('#logoOn').innerHTML = ''; },

  /* deneme */
  denemeSec: d => { S.deneme = d.id; yukari(); }, denemeDetay: async d => { const r = await islem('denemeDetay', { id: d.id }); if (r) { S.deneme = r; yukari(); } },
  denemeSil: async d => { if (!await pencere('Deneme silinsin mi?', 'Sonuçları hocaların ve velilerin ekranından da kalkar.', 'Denemeyi sil', 'Vazgeç')) return; const v = await islem('denemeSil', { id: d.id }); if (v) { V = v; S.deneme = null; ciz(); bildir('Deneme silindi.', async () => { const y = await islem('denemeSil', { id: d.id, geriAl: true }); if (y) { V = y; tazele(); } }); } },
  excelKopya: () => { const d = S.deneme, s = d.sonuc.slice().sort((a, b) => b.t - a.t); kopyala([['Sıra', 'Ad Soyad', 'Şube', ...d.dersler.flatMap(x => [x.ad + ' D', x.ad + ' Y', x.ad + ' Net']), 'Toplam Net'], ...s.map((x, i) => [i + 1, ogr(x.o).ad, sube(ogr(x.o)), ...d.dersler.flatMap(y => { const r = x.s[y.ad] || {}; return [r.d == null ? '' : r.d, r.y == null ? '' : r.y, r.n == null ? '' : net(r.n)]; }), net(x.t)])].map(r => r.join('\t')).join('\n')); },
  yukleAc: d => { const x = d.id && (V.rol === 'hoca' ? V.denemeler.find(y => y.id === d.id) : S.deneme); yukleAc(x || null); ciz(); scrollTo(0, 0); }, yukleKapat: async () => { if (await birak()) { kapat(); ciz(); scrollTo(0, 0); } },
  yuSinif: d => { yukleOku(); const y = S.yukle; if (V.rol === 'idare' && y.dersler.map(x => x[0]).join() === (y.sinif === '8' ? LGS : ARASINIF).map(x => x[0]).join()) y.dersler = (d.s === '8' ? LGS : ARASINIF).map(x => x.slice()); y.sinif = d.s; y.elle = {}; y.coz = null; tazele(); },
  yuDersSil: d => { yukleOku(); S.yukle.dersler.splice(Number(d.i), 1); S.yukle.coz = null; tazele(); }, yuDersEkle: () => { yukleOku(); S.yukle.dersler.push(['', 10]); tazele(); },
  yuCoz: () => { yukleOku(); const y = S.yukle; if (!y.metin.trim()) { bildir('Önce tabloyu yapıştır.'); return; } y.kirli = true; y.elle = {}; y.coz = denemeCoz(y.metin, y.dersler.map(d => d[0]).filter(Boolean)); tazele(); },
  yukleKaydet: async (d, b) => {
    yukleOku(); const y = S.yukle; if (!y.ad.trim()) { bildir('Denemenin adını yaz.'); sec('#yuAd').focus(); return; } b.disabled = true;
    const v = await islem('denemeKaydet', { id: y.id, ad: y.ad, tarih: y.tarih, sinif: y.sinif, goturme: y.goturme, dersler: y.dersler.map(x => ({ ad: x[0], soru: x[1] })), sonuclar: yukleSatirlari().filter(x => x.id && Object.keys(x.sonuc).length).map(x => ({ o: x.id, s: x.sonuc })) });
    if (!v) { b.disabled = false; return; } V = v; kapat(); S.sinif = ''; ciz(); scrollTo(0, 0); bildir('Deneme kaydedildi.');
  },
};
/* Sunucu kitabı grubun listesine ekler; ekrandaki liste de aynı anda güncellenir */
const kitapEkle = (gruplar, kitap) => { const k = kitap.trim().replace(/\s+/g, ' '); if (k) V.gruplar.forEach(g => { if (gruplar.includes(g.id) && !(g.kitaplar || []).some(x => sade(x) === sade(k))) g.kitaplar = [k, ...(g.kitaplar || [])].slice(0, 12); }); };
const karneGoster = (t, ad) => ac(`<div><h2>Karne hazır</h2><img alt="Karne görseli" style="width:100%;border-radius:14px;border:1px solid var(--cizgi)" src="${t.toDataURL('image/png')}"><p>Telefonda görsele basılı tutup kaydedebilir ya da paylaşabilirsin.</p><div class="arac"><a class="dugme ana" download="${e(ad)}" href="${t.toDataURL('image/png')}">İndir</a><button data-is="kapa">Kapat</button></div></div>`);
const bulunanlar = a => { const l = V.ogrenciler.filter(o => o.aktif !== false && (V.rol !== 'hoca' || benimOgr().includes(o.id)) && sade(o.ad).includes(sade(a))).sort((x, z) => x.ad.localeCompare(z.ad, 'tr')).slice(0, 8); return l.length ? `<ul class="satirlar">${l.map(o => `<li><button class="satir" data-is="bulAc" data-id="${e(o.id)}">${daire(o)}<span><b>${e(o.ad)}</b><small>${e(sube(o))}</small></span></button></li>`).join('')}</ul>` : bos('', 'Uyan öğrenci yok.'); };
const odevsizCiz = () => { const l = odevsiz(); sec('#odevsizListe').innerHTML = l.length ? `<ul class="satirlar">${l.map(d => `<li class="satir dar alta" style="${RENK(ogr(Object.keys(d.durumlar)[0]).sinif)}"><span><b>${e(d.grup)}</b><small>${e(kisa(d.tarih))} ${d.saat}${d.konu ? ', ' + e(d.konu) : ''}</small></span><span class="arac"><button class="ana" data-is="odevsizGir" data-id="${e(d.id)}">Ödevi gir</button><button data-is="odevYok" data-id="${e(d.id)}">Ödev yoktu</button></span></li>`).join('')}</ul>` : bos('Hepsi tamam', 'Ödevi girilmemiş ders kalmadı.'); };
const ornekMesaj = m => pencere('Mesaj böyle açılır', m + '\n\nBu örnek bir numara olduğu için WhatsApp açılmadı.', 'Tamam');

const DEGIS = {
  ornek: a => ornekGir(a.value), gunSec: async a => { if (!a.value) return; if (await birak()) { kapat(); S.gun = a.value; } tazele(); },
  ofTarih: a => { formOku(); const f = S.odevForm; if (!a.value) { yenidenCiz(); return; } if (f.teslim < f.verilis) f.teslim = f.verilis; f.tarihElle = true; f.kirli = true; yenidenCiz(); },
  ofOgr: a => { formOku(); const f = S.odevForm; f.ogr = a.checked ? [...f.ogr, a.value] : f.ogr.filter(x => x !== a.value); f.kirli = true; if (sonucluMu(f)) { const y = sec('.sec').scrollTop; yenidenCiz(); sec('.sec').scrollTop = y; } else sec('#ofSayi').textContent = f.ogr.length + ' öğrenci'; },
  gfOgr: a => { const g = S.grup; g.ogr = a.checked ? [...g.ogr, a.value] : g.ogr.filter(x => x !== a.value); g.kirli = true; sec('#gfSayi').textContent = g.ogr.length + ' öğrenci seçili'; sec('#gfHepsi').innerHTML = gfDugme(); },
  gfSinif: a => { S.grup.sinif = a.value; gfTazele(); }, gfGun: a => { S.grup.saatler[a.dataset.i].g = Number(a.value); S.grup.kirli = true; }, gfSaat: a => { S.grup.saatler[a.dataset.i].s = a.value; S.grup.kirli = true; },
  onaySec: a => { S.secili[a.value] = a.checked; const n = V.odevler.filter(o => S.secili[o.id]).length; sec('#onaySayi').textContent = n + ' ödev seçili'; sec('[data-is=onayla]').disabled = !n; },
  yuRol: a => { yukleOku(); const r = S.yukle.coz.rol, j = Number(a.dataset.j); if (a.value) r.forEach((x, i) => { if (x === a.value) r[i] = ''; }); r[j] = a.value; tazele(); }, yuEsle: a => { yukleOku(); if (a.value === '?') delete S.yukle.elle[a.dataset.i]; else S.yukle.elle[a.dataset.i] = a.value; tazele(); },
  logoSec: async a => { const f = a.files[0]; if (!f) return; try { const u = await logoKucult(f); sec('#logoOn').dataset.logo = u; sec('#logoOn').innerHTML = marka(u) + '<button type="button" class="yalin sil" data-is="logoSil">Logoyu kaldır</button>'; } catch (h) { bildir('Görsel okunamadı. PNG ya da JPG dosyası seç.'); } },
};
/* Konu listesi: alana dokununca açılır, dışına dokununca kapanır */
document.addEventListener('focusin', o => { if (S.ofAcik && !o.target.closest('#ofKonuKap')) ofKonuAcik(false); });
/* Odaklanınca değil dokunuş bitince açılır: açılırken sayfa kaydığı için dokunuş yoksa başka yere düşer */
document.addEventListener('click', o => { if (o.target.id === 'ofKonu' && !S.ofAcik) { S.ofAra = ''; ofKonuAcik(true); } else if (S.ofAcik && !o.target.closest('#ofKonuKap')) ofKonuAcik(false); const b = o.target.closest('[data-is]'); if (b && !b.disabled && IS[b.dataset.is]) IS[b.dataset.is](b.dataset, b, o); });
document.addEventListener('change', o => { const t = o.target, a = t.dataset && t.dataset.isC; if (a) DEGIS[a](t); if (t.id === 'f_ogrenci' && sec('#bbKonular')) { S.unite = ''; bbKonular(); } if (/^yu(Ad|Tarih|Goturme|D\d|S\d)/.test(t.id)) yukleOku(); });
document.addEventListener('input', o => {
  const i = o.target.id;
  if (i === 'ogBul') sec('#ogBulListe').innerHTML = bulunanlar(o.target.value);
  if (i === 'karneYorum') { S.karne.yorum = o.target.value.trim(); const k = sec('#karneNot'); k.hidden = !S.karne.yorum; k.querySelector('p').textContent = S.karne.yorum; }
  if (i === 'f_konu' && sec('#bbKonular')) { S.unite = ''; bbKonular(); }
  if (i === 'konu') { S.unite = ''; S.ders.konu = o.target.value; sec('#konular').innerHTML = konuOnerileri(); kaydetDurumu(); }
  if (i === 'gfAra') { S.grup.ara = o.target.value; gfTazele(); }
  if (i === 'ara') { S.ara = o.target.value; sec('#araListe').innerHTML = ARA[V.rol + '.' + S.sekme](); }
  if (/^of(Konu|Soru|Kitap|S1|S2|Aciklama)/.test(i) && S.odevForm) {
    const f = S.odevForm, t = o.target; f.kirli = true;
    if (i === 'ofKonu') { f.konu = S.ofAra = t.value; ofKonuAcik(true); }
    if (/^of(Soru|S1|S2)$/.test(i)) { const r = t.value.replace(/\D/g, '').replace(/^0+/, ''); if (r !== t.value) t.value = r; if (i === 'ofSoru') { f.soru = r; document.querySelectorAll('[data-is=ofSoru]').forEach(b => b.setAttribute('aria-pressed', b.dataset.n === r)); } else f[i === 'ofS1' ? 's1' : 's2'] = r; }
    if (i === 'ofKitapAd') f.kitap = t.value;
    ofOnizle();
  }
  if (/^gf(Ad|Hoca)$/.test(i)) S.grup.kirli = true;
  if (/^yu/.test(i)) S.yukle.kirli = true;
});
document.addEventListener('keydown', o => { if (o.key === 'Enter' && o.target.id === 'ofKonu') { o.preventDefault(); ofKonuAcik(false); o.target.blur(); } if (o.key === 'ArrowDown' && o.target.id === 'ofKonu') { o.preventDefault(); if (!S.ofAcik) ofKonuAcik(true); const b = sec('#ofKonular button'); if (b) b.focus(); } if (o.key === 'Escape') { if (S.ofAcik) ofKonuAcik(false); else if (!sec('#pencere').hidden) kapa(''); else { const c = sec('.menuAcik'); if (c) c.classList.remove('menuAcik'); } } if (o.key === 'Tab' && !sec('#pencere').hidden) { const l = [...sec('#pencere').querySelectorAll('button:not(:disabled),a,input,select,textarea')]; if (!l.length) return; if (o.shiftKey && document.activeElement === l[0]) { l[l.length - 1].focus(); o.preventDefault(); } else if (!o.shiftKey && document.activeElement === l[l.length - 1]) { l[0].focus(); o.preventDefault(); } } });
document.addEventListener('submit', async o => {
  o.preventDefault(); const f = o.target, b = [...f.querySelectorAll('button')].find(x => x.type === 'submit'); if (b && b.disabled) return; if (b) b.disabled = true;
  try {
    if (f.id === 'kurum') { const a = adresNo(sec('#kurumAdres').value); if (!a) { S.hata = 'Adres /exec ile bitmeli.'; ciz(); return; } S.api = a; sakli('api', a); S.hata = ''; ciz(); return; }
    if (f.id === 'giris') { await gir(sec('#kod').value, sec('#hatirla').checked); return; }
    if (f.id === 'fp') { const F = FORM, v = formDegerleri(); if (await F.kaydet(v)) { if (FORM === F) kapa(); tazele(); if (F.biter) bildir(F.biter); } return; }
    if (f.id === 'ayarForm') { const v = await islem('kurumKaydet', { ad: sec('#ayAd').value, telefon: sec('#ayTel').value, adres: sec('#ayAdres') ? sec('#ayAdres').value : S.api ? 'https:\/\/script.google.com/macros/s/' + S.api + '/exec' : '', logo: sec('#logoOn').dataset.logo }); if (v) { V = v; tazele(); bildir('Ayarlar kaydedildi.'); } return; }
    formOku();
    if (f.id === 'odevForm') {
      const x = S.odevForm, ortak = { konu: x.konu, soru: x.soru, kitap: x.kitap, sayfa: odevSayfa(x), aciklama: x.aciklama, verilis: x.verilis, teslim: x.teslim };
      if (!x.hedef.length) { bildir('Ödevin kime verildiğini seç.'); return; } if (!x.konu.trim() && !x.kitap.trim()) { bildir('Konuyu listeden seç ya da yaz.'); ofKonuAcik(true); return; } if (x.s2 && Number(x.s2) < Number(x.s1)) { bildir('Son sayfa ilk sayfadan küçük olamaz.'); sec('#ofS2').focus(); return; } if (x.hedef.length === 1 && !x.ogr.length) { bildir('En az bir öğrenci seç.'); if (!x.acik) { x.acik = true; yenidenCiz(); } return; }
      if (x.hedef.length > 1) { const l = await islem('odevCokluKaydet', { ...ortak, gruplar: x.hedef }); if (l) { l.forEach(k => koy(V.odevler, k)); kitapEkle(x.hedef, x.kitap); kapat(); S.suz = 'guncel'; yukari(); bildir(l.length + ' gruba ödev verildi.'); } return; }
      const k = await islem('odevKaydet', { ...ortak, id: x.id, grupId: x.hedef[0], ogrenciler: x.ogr, durumlar: sonucluMu(x) ? x.durumlar : undefined });
      if (k) { koy(V.odevler, k); kitapEkle(x.hedef, x.kitap); S.suz = /kontrol|suren/.test(odevDurumu(k)[0]) ? 'guncel' : 'onay'; odevAc(k); yukari(); bildir(x.id ? 'Ödev güncellendi.' : k.onay === 'Bekliyor' ? 'Ödev ve sonuçları kaydedildi, idare onayına düştü.' : 'Ödev kaydedildi. Aşağıdan velilere bildirebilirsin.'); }
    }
    if (f.id === 'grupForm') { const x = S.grup, son = sec('#gfKitap').value.trim(), v = await islem('grupKaydet', { id: x.id, hocaId: x.hocaId, ad: x.ad, ogrenciler: x.ogr, saatler: x.saatler, kitaplar: son ? [...x.kitaplar, son] : x.kitaplar }); if (v) { V = v; kapat(); yukari(); bildir('Grup kaydedildi.'); } }
  } finally { if (b && b.isConnected) b.disabled = false; }
});
addEventListener('beforeunload', o => { if (V && kirli()) o.preventDefault(); });
/* Pencerenin boşluğuna dokununca kapanır; form doluysa kapanmaz. */
sec('#pencere').addEventListener('click', o => { if (o.target.id === 'pencere' && !sec('#fp')) kapa(''); });

/* Sıradaki derse kalan süre dakikada bir yenilenir */
setInterval(() => { const k = sec('#kalan'); if (k) k.textContent = fark(k.dataset.s) ? ', ' + fark(k.dataset.s) : ''; }, 30000);
addEventListener('beforeinstallprompt', o => { o.preventDefault(); S.kur = o; });
const agDurumu = () => { const v = sec('#agYok'); if (navigator.onLine === false) { if (!v) { const d = document.createElement('p'); d.id = 'agYok'; d.className = 'cevrimdisi'; d.setAttribute('role', 'status'); d.textContent = 'İnternet yok. Bağlantı gelince kaydedebilirsin, yazdıkların silinmez.'; document.body.insertBefore(d, document.body.firstChild); } } else if (v) v.remove(); };
addEventListener('online', agDurumu); addEventListener('offline', agDurumu);
/* Uygulama uzun süre arkada kaldıysa açılınca bilgileri sessizce yeniler */
let gidis = 0;
document.addEventListener('visibilitychange', async () => { if (document.hidden) { gidis = Date.now(); return; } if (!V || !S.token || window.ORNEK_RUN || !gidis || Date.now() - gidis < 10 * 60000 || kirli() || !sec('#pencere').hidden || S.dosya || S.yukle) return; try { const gun = V.bugun; V = await sor('verileriGetir', S.token); if (!kirli() && sec('#pencere').hidden) { if (S.ders) dersAc(S.ders.grupId, S.ders.tarih, S.ders.saat); else if (S.odev) { const o = V.odevler.find(x => x.id === S.odev.kayit.id); if (o) odevAc(o); else kapat(); } tazele(); if (V.bugun !== gun) ozetSor(); } } catch (h) { /* sonraki işlemde yeniden denenir */ } });

/* ------------------------------------------------------------------ giriş */
const girisEkrani = () => `<div class="kapak"><div><h1>${e(KURUM)}</h1><p>${UYG}</p></div><form id="giris">
  <label for="kod"><span>Giriş kodun</span><input id="kod" type="tel" inputmode="numeric" autocomplete="off" maxlength="12" required aria-describedby="girisHata"></label>
  <label class="tik"><input type="checkbox" id="hatirla" checked><span>Bu cihazda açık kal</span></label><button class="ana" style="min-height:58px;font-size:18px">Giriş yap</button>
  <p class="hata" id="girisHata" role="alert">${e(S.hata)}</p><p><small>${window.GIRIS && window.GIRIS.tur === 'ilk' ? 'İlk giriş için idare kodu, Google tablosundaki “Kullanıcılar” sekmesinde yazar.' : 'Kodunu bilmiyorsan idareden kişisel giriş bağlantını iste. Bağlantıya dokununca kod yazmadan girersin.'}</small></p></form></div>`;
/* Bağlantısız açılınca: hoca bağlantısına yönlendirilir, idare kurumun adresini bir kez yapıştırır */
const kurumEkrani = () => `<div class="kapak"><div><h1>${e(KURUM)}</h1><p>${UYG}</p></div><form id="kurum"><h2>Giriş bağlantına dokun</h2><p>İdarenin WhatsApp’tan gönderdiği kişisel bağlantı seni kod yazmadan içeri alır.</p>
  <label for="kurumAdres"><span>İdareysen Google’ın verdiği /exec adresini bir kez yapıştır</span><input id="kurumAdres" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="hata" role="alert">${e(S.hata)}</p><button class="ana">Devam et</button></form></div>`;
const girisSonrasi = r => {
  const ayni = V && V.ben.id === r.veri.ben.id;
  S.token = r.token; S.hata = ''; V = r.veri;
  if (r.anahtar) sakli('hocaAnahtar', r.anahtar);
  if (!ayni) { kapat(); Object.assign(S, { gun: V.bugun, ekDersler: [], suz: 'guncel', sinif: '', alt: 'gunluk', secili: {}, sekme: 'genel', takip: V.rol === 'rehberlik' ? 'takip' : 'hepsi', linkler: null }); }
  ciz(); if (!ayni) scrollTo(0, 0);
  if (V.rol === 'hoca' && !S.ders) taslakSor();
  if (!ayni) ozetSor();
};
const gir = async (kod, hatirla) => { try { girisSonrasi(await sor('girisYap', kod, !!hatirla)); } catch (h) { S.hata = hataMetni(h); ciz(); } };
const veliAc = async anahtar => { S.veliAnahtar = anahtar; try { S.veli = await sor('veliVerisi', anahtar); S.dosyaTur = 'hepsi'; S.dosyaSay = 25; S.karne = null; ciz(); } catch (h) { sec('#kok').innerHTML = `<div class="kapak"><div><h1>${e(KURUM)}</h1></div><div class="kart"><h2>Sayfa açılamadı</h2><p>${e(hataMetni(h))}</p><button class="ana" data-is="tekrar">Yeniden dene</button></div></div>`; } };
/* Adresteki kişisel bağlantı: #h= hoca, #v= veli, #k= yalnızca kurum (kodla giriş) */
const baglantiOku = () => {
  const m = /^#([hvk])=([\w-]{20,})(?:\.([0-9a-f]{64}))?$/.exec(location.hash || ''); if (!m || (m[1] !== 'k' && !m[3])) return null;
  return { tur: { h: 'hoca', v: 'veli', k: 'kurum' }[m[1]], api: m[2], anahtar: m[3] || '' };
};
const basla = async () => {
  if (window.ORNEK_GIRIS) { await ornekGir(window.ORNEK_GIRIS[0].kim); return; }
  let g = window.GIRIS; const agdanMi = !window.google && !window.ORNEK_RUN;
  if (agdanMi) {
    const l = baglantiOku(); if (l) { g = window.GIRIS = l; S.api = l.api; } else { S.api = sakli('api') || window.KURUM_API || ''; const v = sakli('veli'); if (v && !sakli('api')) { const p = v.split('.'); g = window.GIRIS = { tur: 'veli', api: p[0], anahtar: p[1] }; S.api = p[0]; } }
    if (!S.api) { ciz(); return; }
    if (g && g.tur === 'veli') sakli('veli', g.api + '.' + g.anahtar); else if (l) sakli('api', S.api);
  }
  if (g && g.tur === 'veli') { await veliAc(g.anahtar); return; }
  const a = g && g.tur === 'hoca' ? g.anahtar : sakli('hocaAnahtar');
  if (a) {
    try { girisSonrasi(await sor('anahtarlaGir', a)); sakli('hocaAnahtar', a); if (agdanMi && location.hash && sakli('hocaAnahtar') === a) history.replaceState(null, '', location.pathname); return; } catch (h) {
      const m = hataMetni(h); if (/geçerli/.test(m)) sakli('hocaAnahtar', null); S.hata = m;
      if (!/geçerli/.test(m)) { sec('#kok').innerHTML = `<div class="kapak"><div><h1>${e(KURUM)}</h1><p>${UYG}</p></div><div class="kart"><h2>Bağlanılamadı</h2><p>${e(m)}</p><button class="ana" data-is="tekrar">Yeniden dene</button></div></div>`; return; }
    }
  }
  ciz(); const k = sec('#kod'); if (k && innerWidth > 900) k.focus();
};
addEventListener('hashchange', () => { if (!window.ORNEK_RUN && !window.google && baglantiOku()) location.reload(); });
const ornekGir = async kim => { S.ornek = kim; S.veli = null; const x = await window.ORNEK_KOD(kim); if (kim === 'veli') { V = null; S.token = null; await veliAc(x); } else await gir(x); scrollTo(0, 0); };
/* Eski Safari ve eski Android tarayıcısı esnek kutudaki boşluğu bilmez: ölçüp yedeğini açar */
(() => { const k = document.createElement('div'); k.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden'; k.innerHTML = '<i></i><i></i>'; document.body.appendChild(k); if (k.scrollHeight !== 1) document.documentElement.classList.add('eski'); k.remove(); })();
basla(); window.ETS_ACILDI = 1;

})();
