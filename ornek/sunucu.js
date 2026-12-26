/**
 * Elit Takip Sistemi 2.0 - sunucu kodu (Google Apps Script)
 * @OnlyCurrentDoc
 *
 * Üstteki satır, Google izninin yalnızca bu tabloyla sınırlı kalmasını sağlar.
 *
 * Güvenlik kuralı: tarayıcıdan gelen "ben şu hocayım" bilgisine hiç güvenilmez.
 * Her istek oturum anahtarıyla gelir, hoca numarası sunucuda bulunur ve
 * kayıtlar bu numaraya göre süzülür. Sonu _ ile biten işlevler dışarıdan çağrılamaz.
 */

const SAAT_DILIMI = 'Europe/Istanbul';
const SURUM = '3';          /* kod yenilenince artırılır, eksik sekmeler kendiliğinden eklenir */
const OTURUM_SURESI = 21600; /* 6 saat (saniye) */
const YOKLAMA_GUN = 120;     /* hocaya gösterilen geçmiş yoklama */
const GECMIS_ODEV_GUN = 14;  /* hoca en fazla bu kadar geriye ödev girebilir */
const SITE = 'https:\/\/yunusemregogebakan0-spec.github.io/elit-takip-sistemi-2.0/'; /* uygulamanın açıldığı sayfa */
const ISLENEN = 'İşlediğimiz yere kadar'; /* soru sayısı yerine geçen seçenek */
const OZET_GUN = 7;          /* günlük özet, haber verilmemiş velileri bu kadar gün hatırlatır */
const ODEV_GUN = 180;        /* hocaya gösterilen geçmiş ödev ve birebir */

const SEKMELER = {
  'Ayarlar': ['Ayar', 'Değer'],
  'Kullanıcılar': ['Kullanıcı No', 'Ad Soyad', 'Rol', 'Ders', 'Sınıflar', 'Kod', 'Telefon', 'Aktif', 'Giriş Anahtarı'],
  'Öğrenciler': ['Öğrenci No', 'Ad Soyad', 'Sınıf', 'Şube', 'Veli Adı', 'Veli Telefonu', 'Aktif', 'Veli Anahtarı'],
  'Gruplar': ['Grup No', 'Hoca No', 'Hoca', 'Grup', 'Öğrenciler', 'Ders Saatleri', 'Oluşturan', 'Silindi',
    'Öğrenci Noları', 'Saat Kodları', 'Saat Başlangıcı', 'Kitaplar'],
  'Yoklamalar': ['Yoklama No', 'Hoca No', 'Hoca', 'Ders', 'Grup No', 'Grup', 'Tarih', 'Saat', 'Konu', 'Gelen', 'Toplam',
    'Gelmeyenler', 'Geç Kalanlar', 'Kitabını Getirmeyenler', 'Veliye Yazılan', 'Kayıt Zamanı', 'Silindi',
    'Durum Kodları', 'Mesaj Kodları', 'Ödev Yok'],
  'Ödevler': ['Ödev No', 'Hoca No', 'Hoca', 'Ders', 'Grup No', 'Grup', 'Ödev', 'Açıklama', 'Veriliş', 'Teslim', 'Yapan', 'Toplam',
    'Kısmen Yapanlar', 'Yapmayanlar', 'İdare Onayı', 'Onay Zamanı', 'Veliye Yazılan', 'Kayıt Zamanı', 'Silindi',
    'Durum Kodları', 'Mesaj Kodları', 'Sonradan Girildi', 'Konu', 'Soru', 'Kitap', 'Sayfa', 'Kontrol Günü'],
  'Birebirler': ['Birebir No', 'Hoca No', 'Hoca', 'Ders', 'Öğrenci No', 'Öğrenci', 'Tarih', 'Saat', 'Süre (dk)', 'Konu', 'Not', 'Durum',
    'Veliye Yazılan', 'Kayıt Zamanı', 'Silindi', 'Mesaj Kodları', 'Paket No'],
  'Paketler': ['Paket No', 'Öğrenci No', 'Öğrenci', 'Hoca No', 'Hoca', 'Ders', 'Toplam Saat', 'Başlangıç', 'Aktif', 'Silindi'],
  'Denemeler': ['Deneme No', 'Ad', 'Tarih', 'Sınıf', 'Dersler', 'Yanlış Götürme', 'Yükleyen No', 'Yükleyen', 'Branş', 'Katılan', 'Ortalamalar', 'Kayıt Zamanı', 'Silindi'],
  'Deneme Sonuçları': ['Deneme No', 'Öğrenci No', 'Öğrenci', 'Sonuçlar', 'Toplam Net'],
  'Görüşmeler': ['Görüşme No', 'Yapan No', 'Yapan', 'Rol', 'Öğrenci No', 'Öğrenci', 'Tarih', 'Tür', 'Not', 'İdareyle Paylaş', 'Kayıt Zamanı', 'Silindi'],
  'Duyurular': ['Duyuru No', 'Başlık', 'Metin', 'Hedef', 'Tarih', 'Bitiş', 'Silindi'],
  'Girişler': ['Giriş No', 'Tarih', 'Saat', 'Öğrenci No', 'Öğrenci'],
  'Haftalık Mesajlar': ['Mesaj No', 'Hafta', 'Hoca No', 'Hoca', 'Öğrenci No', 'Zaman'],
  'Konular': ['Ders', 'Sınıf', 'Ünite', 'Konu'],
};

/* ------------------------------------------------------------------ sayfa */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const ilk = hazirla_();
  const giris = anahtar_(p.veli) ? { tur: 'veli', anahtar: p.veli } : anahtar_(p.hoca) ? { tur: 'hoca', anahtar: p.hoca } : ilk ? { tur: 'ilk' } : null;
  return sayfaYap_(paket_('SAYFA').replace('window.GIRIS = null', 'window.GIRIS = ' + JSON.stringify(giris)), 'Elit Takip Sistemi 2.0');
}

function sayfaYap_(html, baslik) {
  return HtmlService.createHtmlOutput(html).setTitle(baslik)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .addMetaTag('apple-mobile-web-app-capable', 'yes').addMetaTag('mobile-web-app-capable', 'yes');
}

/** Ekranlar bu dosyanın sonunda sıkıştırılmış durur; ayrıca bir HTML dosyası eklemek gerekmez. */
/**
 * Uygulama sayfası (SITE) bu kapıdan konuşur. Google hesabı istemez, çerez kullanmaz;
 * bu yüzden birden fazla Google hesabı açık telefonlarda da çalışır.
 * Yalnızca aşağıdaki listede adı olan işlevler çağrılabilir.
 */
let ISTEK_ = '';
function doPost(e) {
  let c, arg = [], ad = '';
  try {
    const i = JSON.parse(e.postData.contents), acik = disaAcik_();
    ad = String(i.ad); arg = Array.isArray(i.arg) ? i.arg.slice(0, 3) : [];
    if (!Object.prototype.hasOwnProperty.call(acik, ad)) throw new Error('Bilinmeyen istek.');
    const f = acik[ad];
    if (ad === 'girisYap' || ad === 'anahtarlaGir') hazirla_();
    ISTEK_ = /^[0-9a-f]{24}$/.test(String(i.no)) ? i.no + String(arg[0]).slice(0, 16) : '';
    const sonuc = f.apply(null, arg);
    c = { tamam: true, sonuc: sonuc === undefined ? null : sonuc };
  } catch (h) {
    c = { tamam: false, hata: String((h && h.message) || h) };
    /* Büyük cevaplı kayıt zaten yapılmış: güncel veriyi gönder */
    if (c.hata === 'TEKRAR') c = ad === 'ogrencileriYukle' ? { tamam: false, hata: 'Öğrenciler kaydedildi. Bilgileri yenile.' } : { tamam: true, sonuc: verileriGetir(arg[0]) };
  } finally { ISTEK_ = ''; }
  return ContentService.createTextOutput(JSON.stringify(c)).setMimeType(ContentService.MimeType.JSON);
}
function disaAcik_() {
  return {
    girisYap: girisYap, anahtarlaGir: anahtarlaGir, cikisYap: cikisYap, kisayolAl: kisayolAl, verileriGetir: verileriGetir,
    yoklamaKaydet: yoklamaKaydet, yoklamaSil: yoklamaSil, odevKaydet: odevKaydet, odevCokluKaydet: odevCokluKaydet, odevIsaretle: odevIsaretle,
    odevSil: odevSil, odevYokIsaretle: odevYokIsaretle, odevleriOnayla: odevleriOnayla, birebirKaydet: birebirKaydet, birebirSil: birebirSil,
    mesajIsaretle: mesajIsaretle, haftalikIsaretle: haftalikIsaretle, grupKaydet: grupKaydet, grupSil: grupSil, ogrenciDosyasi: ogrenciDosyasi,
    veliVerisi: veliVerisi, veliBaglantilari: veliBaglantilari, denemeDetay: denemeDetay, denemeKaydet: denemeKaydet, denemeSil: denemeSil,
    gorusmeKaydet: gorusmeKaydet, gorusmeSil: gorusmeSil, duyuruKaydet: duyuruKaydet, duyuruSil: duyuruSil, ogrenciKaydet: ogrenciKaydet,
    ogrencileriYukle: ogrencileriYukle, kullaniciKaydet: kullaniciKaydet, kurumKaydet: kurumKaydet, kapiGiris: kapiGiris, paketKaydet: paketKaydet,
    ornekVeri: ornekVeri, ozetIsaretle: ozetIsaretle,
  };
}

/** İlk açılışta ve kod yenilendiğinde sekmeleri kendisi kurar. Henüz hoca eklenmemişse true döner. */
function hazirla_() {
  const onbellek = CacheService.getScriptCache();
  if (onbellek.get('surum') === SURUM) return false;
  try {
    return kilitli_(function () {
      const t = SpreadsheetApp.getActiveSpreadsheet();
      if (Object.keys(SEKMELER).some(function (ad) { return !t.getSheetByName(ad); }) || ayarlar_()['Sürüm'] !== SURUM) {
        kurulum_();
        kaydet_('Ayarlar', 'Ayar', { 'Ayar': 'Sürüm', 'Değer': SURUM });
      }
      const ilk = oku_('Kullanıcılar').every(function (k) { return rol_(k) === 'idare'; });
      if (!ilk) onbellek.put('surum', SURUM, OTURUM_SURESI);
      return ilk;
    });
  } catch (h) { return false; }
}
function paket_(ad) {
  const veri = PAKETLER_[ad];
  if (!veri) throw new Error('Sayfa bulunamadı.');
  return Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(veri.join('')), 'application/x-gzip')).getDataAsString('UTF-8');
}

/* ------------------------------------------------------------------ giriş */

function girisYap(kod, hatirla) {
  const aranan = String(kod || '').replace(/\D/g, '');
  if (hataliDeneme_() >= 30) throw new Error('Çok fazla yanlış deneme oldu. 10 dakika sonra yeniden dene ya da kişisel bağlantınla gir.');
  const uyan = aranan.length < 6 ? [] : oku_('Kullanıcılar').filter(function (k) { return evet_(k['Aktif']) && k['Kullanıcı No'] && k['Kod'] === aranan; });
  if (uyan.length !== 1) {
    hataliDeneme_(true);
    Utilities.sleep(900);
    throw new Error('Kod bulunamadı. Rakamları kontrol edip yeniden dene.');
  }
  const c = { token: oturumAc_(uyan[0]), veri: veri_(uyan[0]) };
  if (hatirla && anahtar_(uyan[0]['Giriş Anahtarı'])) c.anahtar = uyan[0]['Giriş Anahtarı'];
  return c;
}

function cikisYap(token) {
  if (/^[0-9a-f]{64}$/.test(String(token))) CacheService.getScriptCache().remove('oturum_' + token);
  return true;
}

function verileriGetir(token) {
  return veri_(kullanici_(token));
}

function kullanici_(token, rol) {
  token = String(token || '');
  const onbellek = CacheService.getScriptCache();
  const id = /^[0-9a-f]{64}$/.test(token) ? onbellek.get('oturum_' + token) : null;
  const k = id && oku_('Kullanıcılar').find(function (x) { return x['Kullanıcı No'] === id && evet_(x['Aktif']); });
  if (!k) throw new Error('OTURUM');
  if (rol && rol_(k) !== rol) throw new Error('Bu işlem için yetkiniz yok.');
  onbellek.put('oturum_' + token, id, OTURUM_SURESI);
  return k;
}

function rol_(k) {
  return /^[iıİI]dare$/i.test(k['Rol']) ? 'idare' : /^rehberl[iı]k$/i.test(k['Rol']) ? 'rehberlik' : 'hoca';
}

/* ------------------------------------------------------- okunan veriler */

function veri_(k) {
  const rol = rol_(k);
  const ayar = ayarlar_();
  const ortak = {
    rol: rol, bugun: bugun_(), kurum: ayar['Kurum Adı'] || '', logo: ayar['Logo'] || '',
    duyurular: duyurular_(rol === 'idare' ? '' : 'Hocalar'),
    ben: { id: k['Kullanıcı No'], ad: k['Ad Soyad'], ders: k['Ders'] },
  };
  const ogrenciler = oku_('Öğrenciler').filter(function (o) { return o['Öğrenci No']; });
  const gruplar = oku_('Gruplar').filter(function (g) { return !evet_(g['Silindi']); });
  if (rol === 'rehberlik') return rehberlikVerisi_(ortak, k, ogrenciler);
  return rol === 'idare' ? idareVerisi_(ortak, k, ogrenciler, gruplar, ayar) : hocaVerisi_(ortak, k, ogrenciler, gruplar);
}

function ayarlar_() {
  const a = {};
  oku_('Ayarlar').forEach(function (x) { a[x['Ayar']] = x['Değer']; });
  return a;
}

function adres_(ayar) {
  if (ayar['Uygulama Adresi']) return ayar['Uygulama Adresi'];
  try { const a = ScriptApp.getService().getUrl() || ''; return /\/exec$/.test(a) ? a : ''; } catch (h) { return ''; }
}

function hocaVerisi_(ortak, k, ogrenciler, gruplar) {
  const benim = function (x) { return x['Hoca No'] === k['Kullanıcı No'] && !evet_(x['Silindi']); };
  const gruplarim = gruplar.filter(benim).map(grupNesne_);
  const dersler = oku_('Yoklamalar').filter(benim)
    .filter(function (y) { return y['Tarih'] >= gunEkle_(ortak.bugun, -YOKLAMA_GUN); }).map(yoklamaNesne_);
  const odevler = oku_('Ödevler').filter(benim)
    .filter(function (o) { return o['Teslim'] >= gunEkle_(ortak.bugun, -ODEV_GUN); }).map(odevNesne_);

  const birebirler = oku_('Birebirler').filter(benim)
    .filter(function (b) { return b['Tarih'] >= gunEkle_(ortak.bugun, -ODEV_GUN); }).map(birebirNesne_);

  /* Telefon yalnızca hocanın kendi grubundaki ya da birebir yaptığı öğrenciler için gönderilir. */
  const grubumda = {};
  birebirler.forEach(function (b) { grubumda[b.ogrenci] = true; });
  gruplarim.forEach(function (g) { g.ogrenciler.forEach(function (id) { grubumda[id] = true; }); });
  const adiGereken = {};
  dersler.concat(odevler).forEach(function (x) { Object.keys(x.durumlar).forEach(function (id) { adiGereken[id] = true; }); });

  return Object.assign(ortak, {
    ogrenciler: ogrenciler.filter(function (o) {
      return grubumda[o['Öğrenci No']] || adiGereken[o['Öğrenci No']] || secebilir_(k, o);
    }).map(function (o) {
      const n = ogrenciNesne_(o);
      n.secilir = secebilir_(k, o);
      if (grubumda[n.id]) { n.veli = o['Veli Adı']; n.tel = o['Veli Telefonu']; }
      return n;
    }),
    gruplar: gruplarim, dersler: dersler, odevler: odevler, birebirler: birebirler, paketler: paketler_(k['Kullanıcı No']),
    denemeler: hocaDenemeleri_(k, grubumda), gorusmeler: gorusmeler_(k, 'hoca'),
    haftalik: oku_('Haftalık Mesajlar').filter(function (m) { return m['Hafta'] === haftaBasi_() && m['Hoca No'] === k['Kullanıcı No']; }).map(function (m) { return m['Öğrenci No']; }),
    /* Türkçe hocası paragraf, sosyal hocası inkılap konularını da görür */
    konular: oku_('Konular').filter(function (x) { return x['Ders'] === k['Ders'] || x['Ders'] === DERS_ESI[k['Ders']]; })
      .map(function (x) { return { sinif: x['Sınıf'], unite: x['Ünite'], konu: x['Konu'], ders: x['Ders'] === k['Ders'] ? '' : x['Ders'] }; }),
  });
}

function idareVerisi_(ortak, k, ogrenciler, gruplar, ayar) {
  const odevler = oku_('Ödevler').filter(function (o) { return !evet_(o['Silindi']); });
  const hocada = {};
  odevler.forEach(function (o) {
    if (!o['İdare Onayı'] && o['Teslim'] <= ortak.bugun) hocada[o['Hoca']] = (hocada[o['Hoca']] || 0) + 1;
  });
  const birebir = {};
  oku_('Birebirler').forEach(function (b) {
    if (evet_(b['Silindi']) || b['Durum'] !== 'Yapıldı' || b['Tarih'].slice(0, 7) !== ortak.bugun.slice(0, 7)) return;
    const h = birebir[b['Hoca']] = birebir[b['Hoca']] || { n: 0, dk: 0 };
    h.n++; h.dk += Number(b['Süre (dk)']) || 0;
  });
  return Object.assign(ortak, {
    birebirAy: birebir, adres: adres_(ayar), site: ayar['Site Adresi'] || SITE, kurumTel: ayar['Kurum Telefonu'] || '',
    hocalar: oku_('Kullanıcılar').filter(function (h) { return h['Kullanıcı No'] && evet_(h['Aktif']) && rol_(h) === 'hoca'; })
      .map(function (h) { return { id: h['Kullanıcı No'], ad: h['Ad Soyad'], ders: h['Ders'] }; }),
    kullanicilar: oku_('Kullanıcılar').filter(function (h) { return h['Kullanıcı No']; }).map(function (h) {
      return { id: h['Kullanıcı No'], ad: h['Ad Soyad'], rol: { idare: 'İdare', rehberlik: 'Rehberlik', hoca: 'Hoca' }[rol_(h)], ders: h['Ders'], siniflar: h['Sınıflar'], tel: h['Telefon'], aktif: evet_(h['Aktif']),
        kod: rol_(h) === 'idare' && h['Kullanıcı No'] !== k['Kullanıcı No'] ? '' : h['Kod'], anahtar: rol_(h) === 'idare' ? '' : h['Giriş Anahtarı'] };
    }),
    ogrenciler: ogrenciler.map(function (o) { return Object.assign(ogrenciNesne_(o), { secilir: evet_(o['Aktif']), aktif: evet_(o['Aktif']), veli: o['Veli Adı'], tel: o['Veli Telefonu'] }); }),
    ozet: gunOzeti_(ortak.bugun, gruplar, odevler), ozetler: ozetler_(), bugunDersler: bugunDersleri_(gruplar), paketler: paketler_(''), gorusmeler: gorusmeler_(k, 'idare'),
    denemeler: oku_('Denemeler').filter(function (d) { return !evet_(d['Silindi']); }).map(denemeNesne_),
    girisler: oku_('Girişler').filter(function (g) { return g['Tarih'] === ortak.bugun; }).map(function (g) { return { ogrenci: g['Öğrenci No'], saat: g['Saat'] }; }),
    gruplar: gruplar.map(grupNesne_),
    odevler: odevler.filter(function (o) { return o['İdare Onayı'] === 'Bekliyor'; }).map(odevNesne_),
    hocadaBekleyen: hocada,
  });
}

function ogrenciNesne_(o) {
  return { id: o['Öğrenci No'], ad: o['Ad Soyad'], sinif: o['Sınıf'], sube: o['Şube'] };
}

function grupNesne_(g) {
  return {
    id: g['Grup No'], hocaId: g['Hoca No'], hoca: g['Hoca'], ad: g['Grup'],
    ogrenciler: liste_(g['Öğrenci Noları']),
    saatler: liste_(g['Saat Kodları']).map(function (s) { return { g: Number(s.slice(0, 1)), s: s.slice(2) }; }),
    kitaplar: liste_(g['Kitaplar']), saatBas: g['Saat Başlangıcı'], idareden: g['Oluşturan'] === 'İdare',
  };
}

function yoklamaNesne_(y) {
  return {
    id: y['Yoklama No'], grupId: y['Grup No'], grup: y['Grup'], tarih: y['Tarih'], saat: y['Saat'], konu: y['Konu'],
    durumlar: coz_(y['Durum Kodları']), mesajlar: liste_(y['Mesaj Kodları']), odevYok: evet_(y['Ödev Yok']),
  };
}

function odevNesne_(o) {
  return {
    id: o['Ödev No'], hoca: o['Hoca'], ders: o['Ders'], grupId: o['Grup No'], grup: o['Grup'], baslik: o['Ödev'], aciklama: o['Açıklama'],
    verilis: o['Veriliş'], teslim: o['Teslim'], onay: o['İdare Onayı'], sonradan: evet_(o['Sonradan Girildi']),
    yapan: Number(o['Yapan']) || 0, toplam: Number(o['Toplam']) || 0, kismen: o['Kısmen Yapanlar'], yapmayan: o['Yapmayanlar'],
    durumlar: coz_(o['Durum Kodları']), mesajlar: liste_(o['Mesaj Kodları']),
    konu: o['Konu'], soru: o['Soru'], kitap: o['Kitap'], sayfa: o['Sayfa'], kontrol: kontrolGunu_(o),
  };
}

function birebirNesne_(b) {
  return {
    id: b['Birebir No'], ogrenci: b['Öğrenci No'], tarih: b['Tarih'], saat: b['Saat'], sure: Number(b['Süre (dk)']) || 0,
    konu: b['Konu'], not: b['Not'], durum: b['Durum'], paket: b['Paket No'], mesajlar: liste_(b['Mesaj Kodları']),
  };
}

/** Hoca kendi grubuna yalnızca izinli olduğu sınıflardan öğrenci ekleyebilir. */
function secebilir_(k, o) {
  return evet_(o['Aktif']) && k['Sınıflar'].split(/[,;\s]+/).indexOf(o['Sınıf']) > -1;
}

/* ---------------------------------------------------------------- yoklama */

function yoklamaKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    const tarih = tarih_(v.tarih), saat = saat_(v.saat);
    if (tarih > bugun_()) throw new Error('İleri tarihli derse yoklama girilemez.');
    const g = benimGrubum_(k, v.grupId);
    const id = g['Grup No'] + '_' + tarih + '_' + saat.replace(':', '');
    const eski = bul_('Yoklamalar', 'Yoklama No', id);
    const eskiDurum = eski && !evet_(eski['Silindi']) ? coz_(eski['Durum Kodları']) : {};
    const izinli = liste_(g['Öğrenci Noları']).concat(Object.keys(eskiDurum));
    const d = durumlar_(v.durumlar, izinli, /^(-|[GK]x?|Y)$/);
    const adlar = adlar_();
    const sec = function (r) {
      return Object.keys(d).filter(function (o) { return r.test(d[o]); }).map(function (o) { return adlar[o] || o; }).join(', ');
    };
    /* İşareti değişen öğrencinin "veliye yazıldı" bilgisi sıfırlanır. */
    const mesajlar = (eski ? liste_(eski['Mesaj Kodları']) : []).filter(function (m) {
      const o = m.slice(2); return d[o] && d[o] === eskiDurum[o];
    });
    const satir = {
      'Yoklama No': id, 'Hoca No': k['Kullanıcı No'], 'Hoca': k['Ad Soyad'], 'Ders': k['Ders'],
      'Grup No': g['Grup No'], 'Grup': g['Grup'], 'Tarih': tarih, 'Saat': saat, 'Konu': metinAl_(v.konu, 200),
      'Gelen': Object.keys(d).filter(function (o) { return /^[GK]/.test(d[o]); }).length, 'Toplam': Object.keys(d).length,
      'Gelmeyenler': sec(/^Y/), 'Geç Kalanlar': sec(/^K/), 'Kitabını Getirmeyenler': sec(/x$/),
      'Veliye Yazılan': mesajlar.length, 'Kayıt Zamanı': simdi_(), 'Silindi': '',
      'Durum Kodları': kodla_(d), 'Mesaj Kodları': mesajlar.join(';'),
    };
    kaydet_('Yoklamalar', 'Yoklama No', satir);
    return yoklamaNesne_(metneCevir_(satir));
  });
}

function yoklamaSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    benimKaydim_(k, 'Yoklamalar', 'Yoklama No', v.id);
    kaydet_('Yoklamalar', 'Yoklama No', { 'Yoklama No': v.id, 'Silindi': 'Evet', 'Kayıt Zamanı': simdi_() });
    return true;
  });
}

/* ------------------------------------------------------------------ ödev */

/** Birebir yapılan ya da planlanan öğrenciler */
function birebirOgrencileri_(k) {
  const l = {};
  oku_('Birebirler').forEach(function (b) { if (b['Hoca No'] === k['Kullanıcı No'] && !evet_(b['Silindi'])) l[b['Öğrenci No']] = true; });
  oku_('Paketler').forEach(function (p) { if (p['Hoca No'] === k['Kullanıcı No'] && !evet_(p['Silindi']) && evet_(p['Aktif'])) l[p['Öğrenci No']] = true; });
  return Object.keys(l);
}
function odevKaydet(token, v) {
  return kilitli_(function () { return odevYaz_(kullanici_(token, 'hoca'), v); });
}
/** Aynı ödevi birden fazla gruba verir. Her grup için ayrı kayıt açılır. */
function odevCokluKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca'), gruplar = Array.isArray(v.gruplar) ? v.gruplar : [];
    if (!gruplar.length || gruplar.length > 20) throw new Error('En az bir grup seçin.');
    const isler = gruplar.map(function (id) { return { id: id, uye: liste_(benimGrubum_(k, id)['Öğrenci Noları']) }; });
    if (isler.some(function (i) { return !i.uye.length; })) throw new Error('Seçtiğiniz gruplardan birinde öğrenci yok.');
    return isler.map(function (i) { return odevYaz_(k, Object.assign({}, v, { gruplar: null, id: '', durumlar: null, grupId: i.id, ogrenciler: i.uye })); });
  });
}
/** Ödevin adı konu, kitap ve soru sayısından oluşur: "Basınç, Fen kitabı s. 42-47, 40 soru" */
function odevAlanlari_(v) {
  if (v.konu === undefined && v.kitap === undefined) return { 'Ödev': metinAl_(v.baslik, 160), 'Konu': '', 'Soru': '', 'Kitap': '', 'Sayfa': '' };
  const konu = metinAl_(v.konu, 160), kitap = metinAl_(String(v.kitap || '').replace(/[;:]/g, ' '), 60), soru = metinAl_(v.soru, 30), sayfa = kitap ? metinAl_(v.sayfa, 12) : '';
  if (soru && soru !== ISLENEN && !/^[1-9]\d{0,2}$/.test(soru)) throw new Error('Soru sayısını 1 ile 999 arasında yazın.');
  const s = sayfa.split('-').map(Number);
  if (sayfa && (!/^\d{1,4}(-\d{1,4})?$/.test(sayfa) || !s[0] || (s.length > 1 && s[1] < s[0]))) throw new Error('Sayfa aralığını kontrol edin.');
  if (!konu && !kitap) throw new Error('Ödevin konusunu seçin ya da yazın.');
  return { 'Ödev': [konu, kitap && kitap + (sayfa ? ' s. ' + sayfa : ''), soru === ISLENEN ? 'işlediğimiz yere kadar' : soru && soru + ' soru'].filter(String).join(', '), 'Konu': konu, 'Soru': soru, 'Kitap': kitap, 'Sayfa': sayfa };
}
/** Ödevde ilk kez yazılan kitap grubun listesine eklenir, sonrakinde hazır gelir. */
function kitapHatirla_(g, kitap) {
  const l = liste_(g['Kitaplar']);
  if (!kitap || l.some(function (x) { return sadeAd_(x) === sadeAd_(kitap); })) return;
  kaydet_('Gruplar', 'Grup No', { 'Grup No': g['Grup No'], 'Kitaplar': [kitap].concat(l).slice(0, 12).join(';') });
}
function odevYaz_(k, v) {
  const eski = v.id ? benimKaydim_(k, 'Ödevler', 'Ödev No', v.id) : null;
  const grupNo = eski ? eski['Grup No'] : v.grupId, birebir = grupNo === 'BIREBIR';
  const g = birebir ? null : eski ? bul_('Gruplar', 'Grup No', grupNo) : benimGrubum_(k, grupNo);
  const alanlar = odevAlanlari_(v), bugun = bugun_();
  if (!alanlar['Ödev']) throw new Error('Ödevin adını yazın.');
  const verilis = v.verilis ? tarih_(v.verilis) : eski ? eski['Veriliş'] : bugun, teslim = tarih_(v.teslim);
  if (!eski || verilis !== eski['Veriliş']) {
    if (verilis > bugun) throw new Error('Veriliş tarihi ileri bir gün olamaz.');
    if (verilis < gunEkle_(bugun, -GECMIS_ODEV_GUN)) throw new Error('En fazla 2 hafta geriye ödev girilebilir.');
  }
  if (teslim < verilis) throw new Error('Teslim tarihi veriliş tarihinden önce olamaz.');
  const eskiDurum = eski ? coz_(eski['Durum Kodları']) : {};
  const izinli = (birebir ? birebirOgrencileri_(k) : liste_(g ? g['Öğrenci Noları'] : '')).concat(Object.keys(eskiDurum));
  const isaret = !eski && teslim <= bugun && v.durumlar && typeof v.durumlar === 'object' ? v.durumlar : {};
  const d = {};
  (Array.isArray(v.ogrenciler) ? v.ogrenciler : []).forEach(function (o) {
    if (izinli.indexOf(o) < 0) throw new Error(birebir ? 'Listede birebir yapmadığınız bir öğrenci var.' : 'Listede sizin grubunuzda olmayan bir öğrenci var.');
    d[o] = eskiDurum[o] || (/^[YKNG]$/.test(String(isaret[o])) ? isaret[o] : '-');
  });
  if (!Object.keys(d).length) throw new Error('En az bir öğrenci seçin.');
  const satir = Object.assign({
    'Ödev No': eski ? eski['Ödev No'] : 'OD-' + kisaNo_(), 'Hoca No': k['Kullanıcı No'], 'Hoca': k['Ad Soyad'], 'Ders': k['Ders'],
    'Grup No': grupNo, 'Grup': birebir ? 'Birebir' : g ? g['Grup'] : eski['Grup'], 'Açıklama': metinAl_(v.aciklama, 500),
    'Veriliş': verilis, 'Teslim': teslim, 'Silindi': '',
    'Sonradan Girildi': verilis < bugun && (!eski || verilis !== eski['Veriliş']) ? 'Evet' : eski ? eski['Sonradan Girildi'] : '',
  }, alanlar, odevSonucu_(d, eski));
  kaydet_('Ödevler', 'Ödev No', satir);
  if (g) kitapHatirla_(g, alanlar['Kitap']);
  return odevNesne_(metneCevir_(satir));
}
/** Yoklaması girilen derste ödev verilmediğini not eder, hatırlatma kalkar. */
function odevYokIsaretle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    benimKaydim_(k, 'Yoklamalar', 'Yoklama No', v.id);
    kaydet_('Yoklamalar', 'Yoklama No', { 'Yoklama No': v.id, 'Ödev Yok': v.geriAl ? '' : 'Evet' });
    return true;
  });
}

function odevIsaretle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    const eski = benimKaydim_(k, 'Ödevler', 'Ödev No', v.id);
    const eskiDurum = coz_(eski['Durum Kodları']);
    const d = Object.assign({}, eskiDurum, durumlar_(v.durumlar, Object.keys(eskiDurum), /^[-YKNG]$/));
    const satir = Object.assign({}, eski, odevSonucu_(d, eski));
    delete satir._satir;
    kaydet_('Ödevler', 'Ödev No', satir);
    return odevNesne_(metneCevir_(satir));
  });
}

/** Y yaptı, K kısmen, N yapmadı, G derse gelmedi, - işaretlenmedi. Hepsi işaretlenince idare onayına düşer. */
function odevSonucu_(d, eski) {
  const adlar = adlar_(), idler = Object.keys(d), eskiDurum = eski ? coz_(eski['Durum Kodları']) : {};
  const sec = function (x) { return idler.filter(function (o) { return d[o] === x; }).map(function (o) { return adlar[o] || o; }).join(', '); };
  const mesajlar = (eski ? liste_(eski['Mesaj Kodları']) : []).filter(function (m) {
    const o = m.slice(2); return d[o] && (m.charAt(0) === 'B' || d[o] === eskiDurum[o]);
  });
  const bitti = idler.every(function (o) { return d[o] !== '-'; });
  const degisti = !eski || kodla_(d) !== eski['Durum Kodları'];
  const isaretlendi = idler.some(function (o) { return d[o] !== '-' && d[o] !== eskiDurum[o]; }), bos = idler.every(function (o) { return d[o] === '-'; });
  return {
    'Yapan': idler.filter(function (o) { return d[o] === 'Y'; }).length, 'Toplam': idler.length,
    'Kısmen Yapanlar': sec('K'), 'Yapmayanlar': sec('N'),
    'İdare Onayı': !bitti ? '' : (degisti ? 'Bekliyor' : eski['İdare Onayı'] || 'Bekliyor'),
    'Onay Zamanı': bitti && !degisti ? eski['Onay Zamanı'] : '',
    'Veliye Yazılan': mesajlar.length, 'Kayıt Zamanı': simdi_(),
    'Durum Kodları': kodla_(d), 'Mesaj Kodları': mesajlar.join(';'),
    'Kontrol Günü': bos ? '' : isaretlendi ? bugun_() : eski['Kontrol Günü'],
  };
}

function odevSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    benimKaydim_(k, 'Ödevler', 'Ödev No', v.id, true);
    kaydet_('Ödevler', 'Ödev No', { 'Ödev No': v.id, 'Silindi': v.geriAl ? '' : 'Evet', 'Kayıt Zamanı': simdi_() });
    return true;
  });
}

/** İdare: bekleyen ödevleri toplu onaylar ya da onayı geri alır. */
function odevleriOnayla(token, v) {
  return kilitli_(function () {
    kullanici_(token, 'idare');
    const yeni = v.geriAl ? 'Bekliyor' : 'Onaylandı', onceki = v.geriAl ? 'Onaylandı' : 'Bekliyor';
    const secilen = {};
    (Array.isArray(v.idler) ? v.idler : []).forEach(function (id) { secilen[id] = true; });
    const degisen = [];
    oku_('Ödevler').forEach(function (o) {
      if (!secilen[o['Ödev No']] || evet_(o['Silindi']) || o['İdare Onayı'] !== onceki) return;
      degisen.push([o._satir, { 'İdare Onayı': yeni, 'Onay Zamanı': v.geriAl ? '' : simdi_() }]);
    });
    hucreleriYaz_('Ödevler', degisen);
    return degisen.length;
  });
}

/* --------------------------------------------------------------- birebir */

function birebirKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    const eski = v.id ? benimKaydim_(k, 'Birebirler', 'Birebir No', v.id) : null;
    const o = bul_('Öğrenciler', 'Öğrenci No', v.ogrenci);
    const benimMi = o && (secebilir_(k, o) || (eski && eski['Öğrenci No'] === v.ogrenci) || oku_('Gruplar').some(function (g) {
      return g['Hoca No'] === k['Kullanıcı No'] && !evet_(g['Silindi']) && liste_(g['Öğrenci Noları']).indexOf(v.ogrenci) > -1;
    }));
    if (!benimMi) throw new Error('Öğrenciyi seçin.');
    const tarih = tarih_(v.tarih), saat = saat_(v.saat), sure = Math.round(Number(v.sure));
    if (['Planlandı', 'Yapıldı', 'Gelmedi'].indexOf(v.durum) < 0) throw new Error('Durumu seçin.');
    if (v.durum !== 'Planlandı' && tarih > bugun_()) throw new Error('Günü gelmeyen birebir yalnızca planlanabilir.');
    if (!(sure >= 5 && sure <= 300)) throw new Error('Süreyi dakika olarak yazın (5 ile 300 arası).');
    if (v.paket) {
      const p = bul_('Paketler', 'Paket No', v.paket);
      if (!p || evet_(p['Silindi']) || p['Hoca No'] !== k['Kullanıcı No'] || p['Öğrenci No'] !== v.ogrenci) throw new Error('Özel ders paketi bulunamadı.');
    }
    /* Öğrenci, zaman ya da durum değişirse veliye yeniden yazılabilsin. */
    const ayni = eski && eski['Öğrenci No'] === v.ogrenci && eski['Tarih'] === tarih && eski['Saat'] === saat && eski['Durum'] === v.durum;
    const satir = {
      'Birebir No': eski ? eski['Birebir No'] : 'BB-' + kisaNo_(), 'Hoca No': k['Kullanıcı No'], 'Hoca': k['Ad Soyad'], 'Ders': k['Ders'],
      'Öğrenci No': v.ogrenci, 'Öğrenci': o['Ad Soyad'], 'Tarih': tarih, 'Saat': saat, 'Süre (dk)': sure, 'Konu': metinAl_(v.konu, 200),
      'Not': metinAl_(v.not, 300), 'Durum': v.durum, 'Veliye Yazılan': ayni ? eski['Veliye Yazılan'] : 0, 'Kayıt Zamanı': simdi_(),
      'Silindi': '', 'Mesaj Kodları': ayni ? eski['Mesaj Kodları'] : '', 'Paket No': v.paket || '',
    };
    kaydet_('Birebirler', 'Birebir No', satir);
    return { kayit: birebirNesne_(metneCevir_(satir)), paketler: paketler_(k['Kullanıcı No']), ogrenci: Object.assign(ogrenciNesne_(o), { veli: o['Veli Adı'], tel: o['Veli Telefonu'], secilir: secebilir_(k, o) }) };
  });
}

function birebirSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    benimKaydim_(k, 'Birebirler', 'Birebir No', v.id, true);
    kaydet_('Birebirler', 'Birebir No', { 'Birebir No': v.id, 'Silindi': v.geriAl ? '' : 'Evet', 'Kayıt Zamanı': simdi_() });
    return true;
  });
}

/* ------------------------------------------------------------ veli mesajı */

/** Y yoklama, B ödevi bildirme, S ödev sonucu, P birebir planı, D birebir sonucu. */
function mesajIsaretle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    const yerler = { Y: ['Yoklamalar', 'Yoklama No'], B: ['Ödevler', 'Ödev No'], S: ['Ödevler', 'Ödev No'], P: ['Birebirler', 'Birebir No'], D: ['Birebirler', 'Birebir No'] };
    if (!Object.prototype.hasOwnProperty.call(yerler, v.cesit)) throw new Error('Geçersiz mesaj türü.');
    const sekme = yerler[v.cesit][0], kayit = benimKaydim_(k, sekme, yerler[v.cesit][1], v.id);
    if (sekme === 'Birebirler' ? kayit['Öğrenci No'] !== v.ogrenci : !coz_(kayit['Durum Kodları'])[v.ogrenci]) throw new Error('Öğrenci bu kayıtta yok.');
    const kod = v.cesit + ':' + v.ogrenci;
    const mesajlar = liste_(kayit['Mesaj Kodları']).filter(function (m) { return m !== kod; });
    if (v.acildi) mesajlar.push(kod);
    hucreYaz_(sekme, kayit._satir, 'Mesaj Kodları', mesajlar.join(';'));
    hucreYaz_(sekme, kayit._satir, 'Veliye Yazılan', mesajlar.length);
    return mesajlar;
  });
}

/** Günlük özetteki "Ulaştırıldı": Y yoklama, S ödev sonucu. Hoca kendi kaydını, idare bütün kayıtları işaretler. */
function ozetIsaretle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), rol = rol_(k), liste = Array.isArray(v.liste) ? v.liste : [];
    if (rol === 'rehberlik') throw new Error('Bu işlem için yetkiniz yok.');
    if (!liste.length || liste.length > 30) throw new Error('İşaretlenecek kayıt yok.');
    const kayitlar = {}, degisen = { 'Yoklamalar': [], 'Ödevler': [] }, sonuc = {};
    liste.forEach(function (x) {
      if (x.cesit !== 'Y' && x.cesit !== 'S') throw new Error('Geçersiz mesaj türü.');
      const sekme = x.cesit === 'Y' ? 'Yoklamalar' : 'Ödevler', alan = x.cesit === 'Y' ? 'Yoklama No' : 'Ödev No', a = sekme + x.id;
      if (!kayitlar[a]) {
        const r = rol === 'idare' ? bul_(sekme, alan, x.id) : benimKaydim_(k, sekme, alan, x.id);
        if (!r || evet_(r['Silindi'])) throw new Error('Kayıt bulunamadı.');
        kayitlar[a] = { satir: r._satir, sekme: sekme, durum: coz_(r['Durum Kodları']), mesaj: liste_(r['Mesaj Kodları']), id: r[alan] };
      }
      const c = kayitlar[a], kod = x.cesit + ':' + x.ogrenci;
      if (!Object.prototype.hasOwnProperty.call(c.durum, x.ogrenci)) throw new Error('Öğrenci bu kayıtta yok.');
      c.mesaj = c.mesaj.filter(function (m) { return m !== kod; }).concat(v.geriAl ? [] : [kod]);
    });
    Object.keys(kayitlar).forEach(function (a) {
      const c = kayitlar[a]; sonuc[c.id] = c.mesaj;
      degisen[c.sekme].push([c.satir, { 'Mesaj Kodları': c.mesaj.join(';'), 'Veliye Yazılan': c.mesaj.length }]);
    });
    Object.keys(degisen).forEach(function (s) { hucreleriYaz_(s, degisen[s]); });
    return sonuc;
  });
}

/* ------------------------------------------------------------------ grup */

function kitapListesi_(l) {
  const c = [];
  l.forEach(function (x) { const m = metinAl_(String(x || '').replace(/[;:]/g, ' '), 60); if (m && !c.some(function (y) { return sadeAd_(y) === sadeAd_(m); })) c.push(m); });
  return c.slice(0, 12).join(';');
}

function grupKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), idare = rol_(k) === 'idare';
    if (rol_(k) === 'rehberlik') throw new Error('Bu işlem için yetkiniz yok.');
    const eski = v.id ? bul_('Gruplar', 'Grup No', v.id) : null;
    if (v.id && (!eski || evet_(eski['Silindi']) || (!idare && eski['Hoca No'] !== k['Kullanıcı No']))) throw new Error('Grup bulunamadı.');
    let hoca = k;
    if (idare) {
      const hocaNo = eski ? eski['Hoca No'] : v.hocaId;
      hoca = oku_('Kullanıcılar').find(function (h) { return h['Kullanıcı No'] === hocaNo && rol_(h) === 'hoca'; });
      if (!hoca) throw new Error('Grubun hocasını seçin.');
    }
    const ad = metinAl_(v.ad, 60);
    if (!ad) throw new Error('Gruba bir ad verin.');
    const onceki = eski ? liste_(eski['Öğrenci Noları']) : [];
    const kayitli = {};
    oku_('Öğrenciler').forEach(function (o) { kayitli[o['Öğrenci No']] = o; });
    const uyeler = [];
    (Array.isArray(v.ogrenciler) ? v.ogrenciler : []).forEach(function (id) {
      const o = kayitli[id];
      const olur = o && (onceki.indexOf(id) > -1 || (idare ? evet_(o['Aktif']) : secebilir_(k, o)));
      if (!olur) throw new Error('Seçilen öğrencilerden biri size açık değil.');
      if (uyeler.indexOf(id) < 0) uyeler.push(id);
    });
    if (!uyeler.length) throw new Error('En az bir öğrenci seçin.');
    const saatler = (Array.isArray(v.saatler) ? v.saatler : []).map(function (s) {
      if (!(Number(s.g) >= 1 && Number(s.g) <= 7)) throw new Error('Ders gününü seçin.');
      return Number(s.g) + '-' + saat_(s.s);
    }).filter(function (s, i, t) { return t.indexOf(s) === i; }).sort();
    const gunler = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const satir = {
      'Grup No': eski ? eski['Grup No'] : 'GR-' + kisaNo_(), 'Hoca No': hoca['Kullanıcı No'], 'Hoca': hoca['Ad Soyad'], 'Grup': ad,
      'Öğrenciler': uyeler.map(function (id) { return kayitli[id]['Ad Soyad']; }).join(', '),
      'Ders Saatleri': saatler.map(function (s) { return gunler[Number(s.charAt(0)) - 1] + ' ' + s.slice(2); }).join(', '),
      'Oluşturan': eski ? eski['Oluşturan'] : (idare ? 'İdare' : 'Hoca'), 'Silindi': '',
      'Öğrenci Noları': uyeler.join(';'), 'Saat Kodları': saatler.join(';'),
      'Saat Başlangıcı': eski && eski['Saat Kodları'] === saatler.join(';') ? eski['Saat Başlangıcı'] : bugun_(),
      'Kitaplar': Array.isArray(v.kitaplar) ? kitapListesi_(v.kitaplar) : eski ? eski['Kitaplar'] : '',
    };
    kaydet_('Gruplar', 'Grup No', satir);
    return veri_(k);
  });
}

function grupSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), idare = rol_(k) === 'idare';
    const g = bul_('Gruplar', 'Grup No', v.id);
    if (!g || evet_(g['Silindi']) || (!idare && g['Hoca No'] !== k['Kullanıcı No'])) throw new Error('Grup bulunamadı.');
    if (!idare && g['Oluşturan'] === 'İdare') throw new Error('Bu grubu idare açtı, yalnızca idare silebilir.');
    kaydet_('Gruplar', 'Grup No', { 'Grup No': v.id, 'Silindi': 'Evet' });
    return veri_(k);
  });
}

/* --------------------------------------------------------- yetki denetimi */

function benimGrubum_(k, id) {
  const g = bul_('Gruplar', 'Grup No', id);
  if (!g || evet_(g['Silindi']) || g['Hoca No'] !== k['Kullanıcı No']) throw new Error('Grup bulunamadı.');
  return g;
}

function benimKaydim_(k, sekme, alan, id, silinmisDahil) {
  const x = bul_(sekme, alan, id);
  if (!x || x['Hoca No'] !== k['Kullanıcı No'] || (!silinmisDahil && evet_(x['Silindi']))) throw new Error('Kayıt bulunamadı.');
  return x;
}

function durumlar_(gelen, izinli, kalip) {
  const d = {};
  Object.keys(gelen || {}).forEach(function (id) {
    if (izinli.indexOf(id) < 0) throw new Error('Listede sizin grubunuzda olmayan bir öğrenci var.');
    if (!kalip.test(gelen[id])) throw new Error('Geçersiz işaret.');
    d[id] = gelen[id];
  });
  if (!Object.keys(d).length) throw new Error('Öğrenci listesi boş.');
  return d;
}

/* ------------------------------------------------------- tablo yardımcıları */

function sayfa_(ad) {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ad);
  if (!s) throw new Error('Kurulum yapılmamış: "' + ad + '" sekmesi yok.');
  return s;
}

/** Aynı istek içinde sekmeler bir kez okunur; her yazmada bellek boşaltılır. */
const BELLEK_ = {};
function bellekTemizle_() { Object.keys(BELLEK_).forEach(function (a) { delete BELLEK_[a]; }); }

function oku_(ad) {
  if (BELLEK_[ad]) return BELLEK_[ad];
  const d = sayfa_(ad).getDataRange().getValues(), b = d[0].map(String), sonuc = [];
  for (let i = 1; i < d.length; i++) {
    if (d[i].every(function (h) { return h === ''; })) continue;
    const o = { _satir: i + 1 };
    b.forEach(function (k, j) { o[k] = metin_(d[i][j]); });
    sonuc.push(o);
  }
  BELLEK_[ad] = sonuc;
  return sonuc;
}

function bul_(sekme, alan, id) {
  id = String(id || '');
  return (id && oku_(sekme).find(function (x) { return x[alan] === id; })) || null;
}

function basliklar_(s) {
  return s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(String);
}

function kaydet_(sekme, alan, nesne) {
  const s = sayfa_(sekme), b = basliklar_(s), son = s.getLastRow();
  const idler = son > 1 ? s.getRange(2, b.indexOf(alan) + 1, son - 1, 1).getValues() : [];
  let satir = idler.findIndex(function (h) { return metin_(h[0]) === String(nesne[alan]); }) + 2;
  const yeni = satir < 2;
  if (yeni) satir = son + 1;
  if (satir > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), 500);
  const alanlar = s.getRange(satir, 1, 1, b.length);
  const eski = yeni ? b.map(function () { return ''; }) : alanlar.getValues()[0];
  alanlar.setNumberFormat('@').setValues([b.map(function (k, j) { return k in nesne ? guvenli_(nesne[k]) : guvenli_(metin_(eski[j])); })]);
  bellekTemizle_();
}

function hucreYaz_(sekme, satir, baslik, deger) {
  const s = sayfa_(sekme);
  s.getRange(satir, basliklar_(s).indexOf(baslik) + 1, 1, 1).setNumberFormat('@').setValues([[guvenli_(deger)]]);
  bellekTemizle_();
}

/** Formül olarak çalışabilecek metinleri zararsız hale getirir. */
/** Çok sayıda hücreyi sütun sütun tek seferde yazar. degisen: [[satır, { başlık: değer }], ...] */
function hucreleriYaz_(sekme, degisen) {
  if (!degisen.length) return;
  const s = sayfa_(sekme), b = basliklar_(s), son = s.getLastRow(), sutunlar = {};
  degisen.forEach(function (d) { Object.keys(d[1]).forEach(function (k) { (sutunlar[k] = sutunlar[k] || []).push([d[0], d[1][k]]); }); });
  Object.keys(sutunlar).forEach(function (k) {
    const alan = s.getRange(2, b.indexOf(k) + 1, son - 1, 1), deger = alan.getValues().map(function (x) { return [guvenli_(metin_(x[0]))]; });
    sutunlar[k].forEach(function (d) { deger[d[0] - 2] = [guvenli_(d[1])]; });
    alan.setNumberFormat('@').setValues(deger);
  });
  bellekTemizle_();
}
function guvenli_(v) {
  const m = String(v === null || v === undefined ? '' : v).slice(0, 45000);
  return /^[=+\-@]/.test(m) ? ' ' + m : m;
}

function metin_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return Utilities.formatDate(v, SAAT_DILIMI, 'yyyy-MM-dd');
  return String(v === null || v === undefined ? '' : v).trim();
}

function metneCevir_(o) {
  const n = {};
  Object.keys(o).forEach(function (k) { n[k] = metin_(o[k]); });
  return n;
}

function adlar_() {
  const a = {};
  oku_('Öğrenciler').forEach(function (o) { a[o['Öğrenci No']] = o['Ad Soyad']; });
  return a;
}

function liste_(m) { return String(m || '').split(';').filter(String); }

function kodla_(d) { return Object.keys(d).map(function (k) { return k + ':' + d[k]; }).join(';'); }

function coz_(m) {
  const d = {};
  liste_(m).forEach(function (p) { const i = p.lastIndexOf(':'); d[p.slice(0, i)] = p.slice(i + 1); });
  return d;
}

function evet_(v) { return String(v).toLocaleLowerCase('tr') === 'evet'; }

function metinAl_(v, n) { return String(v || '').replace(/\s+/g, ' ').trim().slice(0, n); }

function tarih_(v) {
  if (!/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(v))) throw new Error('Tarihi seçin.');
  return String(v);
}

function saat_(v) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v))) throw new Error('Saati seçin.');
  return String(v);
}

function bugun_() { return Utilities.formatDate(new Date(), SAAT_DILIMI, 'yyyy-MM-dd'); }
function simdi_() { return Utilities.formatDate(new Date(), SAAT_DILIMI, 'yyyy-MM-dd HH:mm'); }

function gunEkle_(t, n) {
  const p = t.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)).toISOString().slice(0, 10);
}

function kisaNo_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase(); }

/** Hocaya 6, idare ve rehberliğe 8 haneli, başka kullanıcıda olmayan kod. */
function yeniKod_(rol) {
  const hane = !rol || rol === 'Hoca' ? 6 : 8, var_ = {};
  oku_('Kullanıcılar').forEach(function (k) { var_[k['Kod']] = true; });
  for (;;) {
    const kod = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).slice(0, hane)
      .map(function (x) { return (x + 256) % 256 % 10; }).join('');
    if (!var_[kod] && !/^0/.test(kod)) return kod;
  }
}

function kilitli_(is) {
  const kilit = LockService.getScriptLock();
  if (!kilit.tryLock(20000)) throw new Error('Sistem meşgul. Birkaç saniye sonra yeniden deneyin.');
  try {
    bellekTemizle_();
    /* Bağlantı kopup aynı istek yeniden gelirse ikinci kez kaydetmez, ilk cevabı verir */
    const onbellek = CacheService.getScriptCache(), no = ISTEK_ ? 'istek_' + ISTEK_ : '', onceki = no ? onbellek.get(no) : null;
    if (onceki) { if (onceki === 'BUYUK') throw new Error('TEKRAR'); return JSON.parse(onceki); }
    const sonuc = is();
    SpreadsheetApp.flush();
    if (no) { const m = JSON.stringify(sonuc === undefined ? null : sonuc); onbellek.put(no, m.length < 40000 ? m : 'BUYUK', 900); }
    return sonuc;
  } finally { kilit.releaseLock(); }
}

/* ------------------------------------------------- idare menüsü (E-Tablo)
 * Bu işlevlerin ilk satırındaki getUi() yalnızca tablo açıkken çalışır;
 * web sayfasından çağrılırsa hata verir, yani dışarıdan kullanılamaz.
 */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Elit Takip Sistemi 2.0')
    .addItem('1. Kurulumu yap', 'menuKurulum')
    .addItem('2. Kayıtları denetle ve eksikleri tamamla', 'menuDenetle')
    .addSeparator()
    .addItem('Örnek verileri ekle', 'menuOrnekEkle')
    .addItem('Örnek verileri sil', 'menuOrnekSil')
    .addToUi();
}

function menuKurulum() {
  const ui = SpreadsheetApp.getUi();
  kurulum_();
  ui.alert('Kurulum tamam', 'İdare kodun: ' + oku_('Kullanıcılar').find(function (k) { return rol_(k) === 'idare'; })['Kod'] + '\n\nHocaları ve öğrencileri uygulamanın içinden ekleyebilirsin.', ui.ButtonSet.OK);
}

function menuDenetle() {
  const ui = SpreadsheetApp.getUi();
  const n = denetle_();
  ui.alert('Denetim bitti', n ? n + ' sorun bulundu. Ayrıntılar "Denetim" sekmesinde.' : 'Sorun bulunmadı.', ui.ButtonSet.OK);
}

function menuOrnekEkle() {
  const ui = SpreadsheetApp.getUi();
  kurulum_();
  ornekEkle_();
  ui.alert('Örnek veriler eklendi', 'İdare kodun: ' + oku_('Kullanıcılar').find(function (k) { return rol_(k) === 'idare'; })['Kod'] + '\n\nÖğrenciler uydurmadır. Diğer kodlar "Kullanıcılar" sekmesinde.', ui.ButtonSet.OK);
}

function menuOrnekSil() {
  const ui = SpreadsheetApp.getUi();
  if (ui.alert('Örnek veriler silinsin mi?', 'Yalnızca numarası ORN ile başlayan kayıtlar ve onlara bağlı gruplar, yoklamalar, ödevler silinir.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  ornekSil_();
}

function kurulum_() {
  const t = SpreadsheetApp.getActiveSpreadsheet();
  t.setSpreadsheetTimeZone(SAAT_DILIMI);
  Object.keys(SEKMELER).forEach(function (ad) {
    const mevcut = t.getSheetByName(ad);
    if (mevcut) {
      const bas = basliklar_(mevcut);
      SEKMELER[ad].forEach(function (b) {
        if (bas.indexOf(b) > -1) return;
        if (bas.length + 1 > mevcut.getMaxColumns()) mevcut.insertColumnsAfter(mevcut.getMaxColumns(), 1);
        mevcut.getRange(1, bas.length + 1, mevcut.getMaxRows(), 1).setNumberFormat('@');
        mevcut.getRange(1, bas.length + 1, 1, 1).setValues([[b]]).setFontWeight('bold').setBackground('#dce7fb');
        bas.push(b);
      });
      return;
    }
    const s = t.insertSheet(ad), b = SEKMELER[ad];
    /* Google yeni sekmeyi 26 sütunla açar */
    if (b.length > s.getMaxColumns()) s.insertColumnsAfter(s.getMaxColumns(), b.length - s.getMaxColumns());
    s.getRange(1, 1, s.getMaxRows(), b.length).setNumberFormat('@');
    s.getRange(1, 1, 1, b.length).setValues([b]).setFontWeight('bold').setBackground('#dce7fb');
    s.setFrozenRows(1);
  });
  if (!oku_('Ayarlar').length) kaydet_('Ayarlar', 'Ayar', { 'Ayar': 'Kurum Adı', 'Değer': 'Elit Eğitim' });
  if (!oku_('Kullanıcılar').some(function (k) { return rol_(k) === 'idare'; })) {
    kaydet_('Kullanıcılar', 'Kullanıcı No', { 'Kullanıcı No': 'KL-' + kisaNo_(), 'Ad Soyad': 'İdare', 'Rol': 'İdare', 'Kod': yeniKod_('İdare'), 'Aktif': 'Evet', 'Giriş Anahtarı': yeniAnahtar_() });
  }
  ['Sayfa1', 'Sheet1'].forEach(function (ad) { const s = t.getSheetByName(ad); if (s && !s.getLastRow() && t.getSheets().length > 1) t.deleteSheet(s); });
  if (!oku_('Konular').length) {
    const satirlar = [];
    Object.keys(KONULAR).forEach(function (ad) {
      const p = ad.split(' / '), k = KONULAR[ad];
      if (Array.isArray(k)) k.forEach(function (konu) { satirlar.push([p[0], p[1], konu, konu]); });
      else Object.keys(k).forEach(function (u) { (k[u].length ? k[u] : [u]).forEach(function (konu) { satirlar.push([p[0], p[1], u, konu]); }); });
    });
    const s = sayfa_('Konular');
    s.getRange(2, 1, satirlar.length, 4).setNumberFormat('@').setValues(satirlar);
  }
}

/** Eksik numara ve kodları doldurur, hatalı kayıtları "Denetim" sekmesine yazar. */
function denetle_() {
  const sorun = [], ekle = function (kim, ne) { sorun.push([kim, ne]); };
  const tamamla = function (sekme, alan, on, kodlu) {
    const eksik = [];
    oku_(sekme).forEach(function (x) {
      if (!x['Ad Soyad']) return;
      const d = {};
      if (!x[alan]) d[alan] = on + kisaNo_();
      if (!x['Aktif']) d['Aktif'] = 'Evet';
      if (Object.keys(d).length) eksik.push([x._satir, d]);
    });
    hucreleriYaz_(sekme, eksik);
    oku_(sekme).forEach(function (x) {
      if (!x['Ad Soyad']) return;
      if (kodlu && !x['Rol']) hucreYaz_(sekme, x._satir, 'Rol', 'Hoca');
      if (kodlu && !x['Kod']) hucreYaz_(sekme, x._satir, 'Kod', yeniKod_(rol_(x) === 'hoca' ? 'Hoca' : 'İdare'));
      if (kodlu && !x['Giriş Anahtarı']) hucreYaz_(sekme, x._satir, 'Giriş Anahtarı', yeniAnahtar_());
    });
  };
  tamamla('Kullanıcılar', 'Kullanıcı No', 'KL-', true);
  tamamla('Öğrenciler', 'Öğrenci No', 'OG-', false);

  const kodlar = {}, adlar = {}, nolar = {};
  oku_('Kullanıcılar').forEach(function (k) {
    if (kodlar[k['Kod']]) ekle(k['Ad Soyad'], 'Giriş kodu ' + kodlar[k['Kod']] + ' ile aynı');
    kodlar[k['Kod']] = k['Ad Soyad'];
    if (!/^\d+$/.test(k['Kod']) || k['Kod'].length < (rol_(k) === 'hoca' ? 6 : 8)) ekle(k['Ad Soyad'], 'Giriş kodu kısa ya da rakam dışında karakter içeriyor; hücreyi silip yeniden denetleyin');
    if (rol_(k) === 'hoca' && !k['Ders']) ekle(k['Ad Soyad'], 'Dersi yazılmamış');
    if (rol_(k) === 'hoca' && !k['Sınıflar']) ekle(k['Ad Soyad'], 'Sınıfları yazılmamış (örnek: 7, 8)');
  });
  oku_('Öğrenciler').forEach(function (o) {
    const ad = o['Ad Soyad'], sade = ad.toLocaleLowerCase('tr').replace(/\s+/g, ' ');
    if (!/^[5-8]$/.test(o['Sınıf'])) ekle(ad, 'Sınıf 5, 6, 7 ya da 8 olmalı: "' + o['Sınıf'] + '"');
    if (!/^([A-ZÇĞİÖŞÜ]{1,2}|ÖZEL)$/.test(o['Şube'])) ekle(ad, 'Şube hatalı: "' + o['Şube'] + '"');
    if (/\d/.test(ad)) ekle(ad, 'Ad alanında rakam var');
    if (/\d{4}/.test(o['Veli Adı'])) ekle(ad, 'Veli adı yerine telefon yazılmış');
    if (!/^(90|0)?5\d{9}$/.test(o['Veli Telefonu'].replace(/\D/g, ''))) ekle(ad, 'Veli cep telefonu eksik ya da hatalı');
    if (adlar[sade + o['Sınıf']]) ekle(ad, 'Aynı ad ve sınıfla iki kayıt var');
    if (nolar[o['Öğrenci No']]) ekle(ad, 'Öğrenci numarası ' + nolar[o['Öğrenci No']] + ' ile aynı');
    adlar[sade + o['Sınıf']] = true; nolar[o['Öğrenci No']] = ad;
  });
  const t = SpreadsheetApp.getActiveSpreadsheet(), s = t.getSheetByName('Denetim') || t.insertSheet('Denetim');
  s.clearContents();
  s.getRange(1, 1, sorun.length + 1, 2).setNumberFormat('@').setValues([['Kayıt', 'Sorun']].concat(sorun.map(function (x) { return x.map(guvenli_); })));
  return sorun.length;
}

/* Aynı hocanın girdiği ders çiftleri */
const DERS_ESI = { 'Türkçe': 'Paragraf ve Soru Çözümü', 'Paragraf ve Soru Çözümü': 'Türkçe', 'Sosyal Bilgiler': 'İnkılap Tarihi', 'İnkılap Tarihi': 'Sosyal Bilgiler' };
const KONULAR = {
  'Matematik / 5': {
    'Geometrik Şekiller': ['Temel çizimler', 'Açı ölçme', 'Çokgenler', 'Çember'],
    'Sayılar ve Nicelikler (1)': ['Çok basamaklı sayılar ve basamak değeri', 'Dört işlem problemleri'],
    'Geometrik Nicelikler': ['Dikdörtgenin çevresi', 'Dikdörtgenin alanı'],
    'Sayılar ve Nicelikler (2)': ['Kesirlerin gösterimleri', 'Kesirleri karşılaştırma'],
    'İstatistiksel Araştırma Süreci': ['Kategorik veri', 'Tablo ve grafik'],
    'İşlemlerle Cebirsel Düşünme': ['Eşitliğin korunumu ve işlem özellikleri', 'Örüntüler', 'Algoritma'],
    'Veriden Olasılığa': [],
  },
  'Matematik / 6': {
    'Sayılar ve Nicelikler (1)': ['Çarpanlar ve katlar', 'Bölünebilme kuralları', 'Asal sayılar ve asal çarpanlar', 'Ortak kat ve ortak bölen'],
    'Veriden Olasılığa': ['Deneysel olasılık'],
    'Sayılar ve Nicelikler (2)': ['Ondalık gösterimler', 'Kesir ile bölme ilişkisi', 'Kesir, ondalık ve yüzdeyle işlemler', 'Uzunluk ölçme birimleri'],
    'İstatistiksel Araştırma Süreci': ['Kategorik ve nicel veri'],
    'Geometrik Şekiller': ['Paralel doğrular ve açılar', 'Üçgen', 'Dörtgenler'],
    'İşlemlerle Cebirsel Düşünme ve Değişimler': ['Bilinmeyenler', 'Örüntüler', 'Cebirsel ifadeler'],
    'Geometrik Nicelikler': ['Uzunluk ve alan birimleri', 'Paralelkenar ve üçgenin alanı', 'Çember'],
  },
  'Matematik / 7': {
    'Sayılar ve Nicelikler (1)': ['Tam sayılar', 'Rasyonel sayılar', 'Karşılaştırma ve sıralama', 'Rasyonel sayılarla işlemler'],
    'Geometrik Nicelikler (1)': ['Cisimlerin görünümleri', 'Prizmanın hacmi', 'Prizmanın yüzey alanı'],
    'İstatistiksel Araştırma Süreci': ['Kategorik ve sürekli veri'],
    'Dönüşüm': ['Yansıma', 'Orta dikme ve açıortay inşası'],
    'Geometrik Şekiller': ['Üçgende kenarortay, açıortay, yükseklik'],
    'Sayılar ve Nicelikler (2)': ['Oran', 'Orantı'],
    'Veriden Olasılığa': ['Teorik olasılık'],
    'İşlemlerle Cebirsel Düşünme ve Değişimler': ['Cebirsel ifadeler', 'Denklem', 'Eşitsizlik'],
    'Geometrik Nicelikler (2)': ['Daire ve daire diliminin alanı', 'Eşkenar dörtgenin alanı', 'Yamuğun alanı'],
  },
  'Matematik / 8': {
    'Çarpanlar ve Katlar': ['Asal çarpanlar', 'EBOB ve EKOK'],
    'Üslü İfadeler': ['Tam sayıların kuvvetleri', 'Bilimsel gösterim'],
    'Kareköklü İfadeler': ['Tam kare sayılar', 'Kareköklü ifadelerle işlemler'],
    'Veri Analizi': [],
    'Basit Olayların Olma Olasılığı': [],
    'Cebirsel İfadeler ve Özdeşlikler': ['Cebirsel ifadelerde çarpma', 'Özdeşlikler', 'Çarpanlara ayırma'],
    'Doğrusal Denklemler': ['Birinci dereceden denklemler', 'Koordinat sistemi', 'Eğim'],
    'Eşitsizlikler': [],
    'Üçgenler': ['Kenarortay, açıortay, yükseklik', 'Üçgen eşitsizliği', 'Pisagor bağıntısı'],
    'Eşlik ve Benzerlik': [],
    'Dönüşüm Geometrisi': ['Öteleme', 'Yansıma'],
    'Geometrik Cisimler': ['Dik prizma', 'Silindir', 'Piramit', 'Koni'],
  },
  'Fen Bilimleri / 5': ['Gökyüzündeki Komşularımız ve Biz', 'Kuvveti Tanıyalım', 'Canlıların Yapısına Yolculuk', 'Işığın Dünyası', 'Maddenin Doğası', 'Yaşamımızdaki Elektrik', 'Sürdürülebilir Yaşam ve Geri Dönüşüm'],
  'Fen Bilimleri / 6': ['Güneş Sistemi ve Tutulmalar', 'Kuvvetin Etkisinde Hareket', 'Canlılarda Sistemler', 'Işığın Yansıması ve Renkler', 'Maddenin Ayırt Edici Özellikleri', 'Elektriğin İletimi ve Direnç', 'Sürdürülebilir Yaşam ve Etkileşim'],
  'Fen Bilimleri / 7': ['Uzay Çağı', 'Kuvvet ve Enerjiyi Keşfedelim', 'Vücudumuzdaki Sistemler', 'Işığın Kırılması ve Mercekler', 'Maddenin Doğasına Yolculuk', 'Elektriklenme', 'Sürdürülebilir Yaşam ve Enerji'],
  'Fen Bilimleri / 8': ['Mevsimler ve İklim', 'DNA ve Genetik Kod', 'Basınç', 'Madde ve Endüstri', 'Basit Makineler', 'Enerji Dönüşümleri ve Çevre Bilimi', 'Elektrik Yükleri ve Elektrik Enerjisi'],
  'Sosyal Bilgiler / 5': {
    'Birlikte Yaşamak': ['Gruplar ve roller', 'Kültürel özelliklere saygı', 'Yardımlaşma ve dayanışma'],
    'Evimiz Dünya': ['İlimizin göreceli konumu', 'Doğal ve beşerî çevredeki değişim', 'Afetlerin etkileri', 'Kara komşularımız'],
    'Ortak Mirasımız': ['Ortak miras ögeleri', 'Anadolu’nun ilk yerleşim yerleri', 'Mezopotamya ve Anadolu medeniyetleri'],
    'Yaşayan Demokrasimiz': ['Demokrasi ve cumhuriyet', 'Etkin vatandaş', 'Temel haklar ve sorumluluklar', 'Başvurulabilecek kurumlar'],
    'Hayatımızdaki Ekonomi': ['Kaynakların verimli kullanımı', 'Bütçe oluşturma', 'İlimizdeki ekonomik faaliyetler'],
    'Teknoloji ve Sosyal Bilimler': ['Teknolojik gelişmelerin toplum hayatına etkileri', 'Teknolojik ürünlerin bilinçli kullanımı'],
  },
  'Sosyal Bilgiler / 6': ['Birlikte Yaşamak', 'Evimiz Dünya', 'Ortak Mirasımız', 'Yaşayan Demokrasimiz', 'Hayatımızdaki Ekonomi', 'Teknoloji ve Sosyal Bilimler'],
  'Sosyal Bilgiler / 7': ['Birlikte Yaşamak', 'Evimiz Dünya', 'Ortak Mirasımız', 'Yaşayan Demokrasimiz', 'Hayatımızdaki Ekonomi', 'Teknoloji ve Sosyal Bilimler'],
  'İnkılap Tarihi / 8': ['Bir Kahraman Doğuyor', 'Millî Uyanış: Bağımsızlık Yolunda Atılan Adımlar', 'Millî Bir Destan: Ya İstiklal Ya Ölüm!', 'Atatürkçülük ve Çağdaşlaşan Türkiye', 'Demokratikleşme Çabaları', 'Atatürk Dönemi Türk Dış Politikası', 'Atatürk’ün Ölümü ve Sonrası'],
  'Din Kültürü / 5': {
    'Allah İnancı': ['Evrendeki mükemmel düzen', 'Allah’ın varlığı ve birliği', 'Allah’ın güzel isimleri', 'İhlas Suresi'],
    'Namaz': ['Allah’ın huzurunda olmak: namaz', 'Namazın kılınışı', 'Namazın insana kazandırdıkları', 'Tahiyyat Duası'],
    'Kur’an-ı Kerim': [],
    'Peygamber Kıssaları': [],
    'Mimarimizde Dinî Motifler': [],
  },
  'Din Kültürü / 6': {
    'Peygamber ve İlahi Kitap İnancı': [],
    'Ramazan ve Oruç': ['Oruç ve Kur’an ayı Ramazan', 'Oruç ibadeti', 'Orucun insana kazandırdıkları', 'İftar Duası'],
    'Ahlaki Davranışlar': [],
    'Peygamberliğinden Önce Hz. Muhammed': [],
    'Kültürümüzdeki Dinî Motifler': [],
  },
  'Din Kültürü / 7': ['Melek ve Ahiret İnancı', 'Hac, Umre ve Kurban', 'İslam Düşüncesinde Yorumlar', 'Peygamber Olarak Hz. Muhammed', 'Yaşayan Dünya Dinleri'],
  'Din Kültürü / 8': ['Kader İnancı', 'Zekât ve Sadaka', 'Din ve Hayat', 'Hz. Muhammed’in Örnekliği', 'Kur’an-ı Kerim ve Özellikleri'],
  'İngilizce / 5': ['School Life', 'Classroom Life', 'Personal Life', 'Family Life', 'Life in the Neighbourhood & City', 'Life in the World', 'Life in Nature', 'Life in the Universe & Future'],
  'İngilizce / 6': ['School Life', 'Classroom Life', 'Personal Life', 'Family Life', 'Life in the Neighbourhood & City', 'Life in the World & Culture', 'Life in Nature & Global Problems', 'Life in the Universe & Future'],
  'İngilizce / 7': {
    'Üniteler': ['Appearance and Personality', 'Sports', 'Biographies', 'Wild Animals', 'Television', 'Celebrations', 'Dreams', 'Public Buildings', 'Environment', 'Planets'],
    'Maarif Modeli temaları': ['School Life & Education', 'Classroom Life & Learning', 'Personal Life & Well-Being', 'Family Life & Home', 'Neighbourhood, City and Social Life', 'Life in the World & Culture', 'Life in Nature', 'Life in the Universe & Future'],
  },
  'İngilizce / 8': ['Friendship', 'Teen Life', 'In the Kitchen', 'On the Phone', 'The Internet', 'Adventures', 'Tourism', 'Chores', 'Science', 'Natural Forces'],
  'Türkçe / 5': {
    'Anlam': ['Gerçek, mecaz ve terim anlam', 'Eş, zıt ve eş sesli sözcükler', 'Deyimler ve atasözleri', 'İkileme ve pekiştirme', 'Cümlede anlam', 'Parçada anlam'],
    'Dil bilgisi': ['İsim ve fiil ayrımı', 'İsimler', 'Sıfatlar', 'Zamirler'],
    'Yazım ve noktalama': ['Yazım kuralları', 'Noktalama işaretleri'],
  },
  'Türkçe / 6': {
    'Anlam': ['Sözcükte anlam', 'Deyimler ve atasözleri', 'Cümlede anlam', 'Parçada anlam', 'Düşünceyi geliştirme yolları', 'Söz sanatları'],
    'Dil bilgisi': ['Kök ve ek', 'Yapım ekleri', 'Çekim ekleri', 'Ses olayları', 'Karşılaştırma, zıtlık, sebep, amaç ve şart yapıları'],
    'Yazım ve noktalama': ['de, ki ve mi’nin yazımı', 'Kısaltmaların yazımı', 'Noktalama işaretleri'],
  },
  'Türkçe / 7': {
    'Anlam': ['Sözcükte anlam', 'Cümlede anlam', 'Parçada anlam', 'Düşünceyi geliştirme yolları', 'Söz sanatları'],
    'Dil bilgisi': ['Fiillerde anlam: iş, oluş, durum', 'Kip ve kişi ekleri', 'İsim çekim ekleri', 'Ek fiil', 'Zarflar', 'İstek, zıtlık, olumsuzluk ve sınırlama yapıları'],
    'Yazım ve noktalama': ['İkileme ve pekiştirmelerin yazımı', 'Sayıların yazımı', 'Noktalama işaretleri'],
  },
  'Türkçe / 8': {
    'Anlam': ['Sözcükte anlam', 'Cümlede anlam', 'Paragrafta anlam ve yapı', 'Anlatım biçimleri ve düşünceyi geliştirme yolları', 'Söz sanatları', 'Metin türleri', 'Sözel mantık ve görsel okuma'],
    'Dil bilgisi': ['Fiilimsiler', 'Cümlenin ögeleri', 'Fiilde çatı', 'Cümle türleri', 'Anlatım bozuklukları'],
    'Yazım ve noktalama': ['Yazım kuralları', 'Noktalama işaretleri'],
  },
  'Paragraf ve Soru Çözümü / 5': ['Konu ve başlık', 'Ana düşünce', 'Yardımcı düşünceler', 'Paragrafın yapısı', 'Paragraf tamamlama', 'Akışı bozan cümle', 'Anlatım biçimleri', 'Düşünceyi geliştirme yolları', 'Görsel ve grafik yorumlama', 'Sözel mantık', 'Karma soru çözümü', 'Deneme çözümü'],
  'Paragraf ve Soru Çözümü / 6': ['Konu ve başlık', 'Ana düşünce', 'Yardımcı düşünceler', 'Paragrafın yapısı', 'Paragraf tamamlama', 'Akışı bozan cümle', 'Anlatım biçimleri', 'Düşünceyi geliştirme yolları', 'Görsel ve grafik yorumlama', 'Sözel mantık', 'Karma soru çözümü', 'Deneme çözümü'],
  'Paragraf ve Soru Çözümü / 7': ['Konu ve başlık', 'Ana düşünce', 'Yardımcı düşünceler', 'Paragrafın yapısı', 'Paragraf tamamlama', 'Akışı bozan cümle', 'Anlatım biçimleri', 'Düşünceyi geliştirme yolları', 'Görsel ve grafik yorumlama', 'Sözel mantık', 'Karma soru çözümü', 'Deneme çözümü'],
  'Paragraf ve Soru Çözümü / 8': ['Konu ve başlık', 'Ana düşünce', 'Yardımcı düşünceler', 'Paragrafın yapısı', 'Paragraf tamamlama', 'Akışı bozan cümle', 'Anlatım biçimleri', 'Düşünceyi geliştirme yolları', 'Görsel ve grafik yorumlama', 'Sözel mantık', 'Karma soru çözümü', 'Deneme çözümü'],
};

/* =================================================================== kişisel bağlantı ve kapı */

/** Kişisel bağlantı ya da hatırlanan cihaz: 64 haneli anahtarla giriş. */
function anahtarlaGir(anahtar) {
  const k = anahtar_(anahtar) && oku_('Kullanıcılar').find(function (x) { return x['Giriş Anahtarı'] === anahtar && evet_(x['Aktif']); });
  if (!k) { Utilities.sleep(600); throw new Error('Bu giriş bağlantısı artık geçerli değil. İdareden yenisini iste ya da kodunla gir.'); }
  return { token: oturumAc_(k), veri: veri_(k) };
}

/** Hoca ve rehberlik kendi kısayol bağlantısını alır; idare girişi bağlantıyla paylaşılmaz. */
function kisayolAl(token) {
  const k = kullanici_(token);
  if (rol_(k) === 'idare') throw new Error('Bu işlem için yetkiniz yok.');
  const ayar = ayarlar_();
  return { adres: adres_(ayar), site: ayar['Site Adresi'] || SITE, anahtar: k['Giriş Anahtarı'] };
}

function anahtar_(a) { return /^[0-9a-f]{64}$/.test(String(a)); }
function yeniAnahtar_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase(); }

function oturumAc_(k) {
  const token = yeniAnahtar_();
  CacheService.getScriptCache().put('oturum_' + token, k['Kullanıcı No'], OTURUM_SURESI);
  return token;
}

/** Yanlış kod denemeleri 10 dakikada 30'u geçerse kodla giriş kısa süre kapanır; bağlantıyla giriş sürer. */
function hataliDeneme_(ekle) {
  const c = CacheService.getScriptCache(), a = 'hatali_' + Math.floor(Date.now() / 600000), n = Number(c.get(a)) || 0;
  if (ekle) c.put(a, String(n + 1), 700);
  return n;
}

/* ============================================================================= öğrenci dosyası */

/** Tek öğrencinin bütün kayıtları. rol: hoca (yalnızca kendi kayıtları), idare, rehberlik, veli. */
function dosya_(ogrenciNo, rol, k) {
  const o = bul_('Öğrenciler', 'Öğrenci No', ogrenciNo);
  if (!o) throw new Error('Öğrenci bulunamadı.');
  const hoca = rol === 'hoca', bas = gunEkle_(bugun_(), -ODEV_GUN);
  const uygun = function (x) { return !evet_(x['Silindi']) && (!hoca || x['Hoca No'] === k['Kullanıcı No']); };
  const yoklama = [], odev = [];
  oku_('Yoklamalar').forEach(function (y) {
    if (!uygun(y) || y['Tarih'] < bas) return;
    const d = coz_(y['Durum Kodları'])[ogrenciNo];
    if (d && d !== '-') yoklama.push({ tarih: y['Tarih'], saat: y['Saat'], ders: y['Ders'], hoca: y['Hoca'], konu: y['Konu'], d: d });
  });
  oku_('Ödevler').forEach(function (x) {
    if (!uygun(x) || x['Teslim'] < bas) return;
    const d = coz_(x['Durum Kodları'])[ogrenciNo];
    if (d) odev.push({ baslik: x['Ödev'], aciklama: x['Açıklama'], ders: x['Ders'], hoca: x['Hoca'], verilis: x['Veriliş'], teslim: x['Teslim'], d: d });
  });
  const birebir = oku_('Birebirler').filter(function (b) { return uygun(b) && b['Öğrenci No'] === ogrenciNo && b['Tarih'] >= bas; }).map(function (b) {
    const n = { tarih: b['Tarih'], saat: b['Saat'], ders: b['Ders'], hoca: b['Hoca'], sure: Number(b['Süre (dk)']) || 0, konu: b['Konu'], durum: b['Durum'] };
    if (rol !== 'veli') n.not = b['Not'];
    return n;
  });
  const sonuc = {};
  oku_('Deneme Sonuçları').forEach(function (s) { if (s['Öğrenci No'] === ogrenciNo) sonuc[s['Deneme No']] = s; });
  const deneme = oku_('Denemeler').filter(function (d) { return !evet_(d['Silindi']) && sonuc[d['Deneme No']] && d['Tarih'] >= gunEkle_(bugun_(), -400) && (!hoca || denemeGorur_(k, d)); }).map(function (d) {
    const n = denemeNesne_(d), s = sonucCoz_(sonuc[n.id]['Sonuçlar']);
    n.net = sayi_(sonuc[n.id]['Toplam Net']);
    n.s = {};
    const ad = hoca ? dersim_(k, n.dersler) : '';
    Object.keys(s).forEach(function (ders) { if (!hoca) n.s[ders] = netle_(s[ders], n.goturme); else if (ders === ad) n.s[k['Ders']] = netle_(s[ders], n.goturme); });
    if (hoca) yalnizDersim_(n, k, ad);
    return n;
  });
  const c = { ogrenci: ogrenciNesne_(o), yoklama: yoklama, odev: odev, birebir: birebir, deneme: deneme };
  if (rol !== 'veli') {
    c.gorusme = oku_('Görüşmeler').filter(function (g) { return g['Öğrenci No'] === ogrenciNo && !evet_(g['Silindi']) && gorusmeGorur_(k, rol, g); }).map(gorusmeNesne_);
    c.ogrenci.veli = o['Veli Adı']; c.ogrenci.tel = o['Veli Telefonu'];
  }
  if (rol === 'idare' || rol === 'veli') {
    c.giris = oku_('Girişler').filter(function (g) { return g['Öğrenci No'] === ogrenciNo && g['Tarih'] >= gunEkle_(bugun_(), -14); }).map(function (g) { return { tarih: g['Tarih'], saat: g['Saat'] }; });
  }
  return c;
}

function ogrenciDosyasi(token, v) {
  const k = kullanici_(token), rol = rol_(k);
  if (rol === 'hoca' && !benimOgrencim_(k, v.id)) throw new Error('Bu öğrenci senin grubunda değil.');
  return dosya_(v.id, rol, k);
}

function benimOgrencim_(k, ogrenciNo) {
  const no = k['Kullanıcı No'];
  return oku_('Gruplar').some(function (g) { return g['Hoca No'] === no && !evet_(g['Silindi']) && liste_(g['Öğrenci Noları']).indexOf(ogrenciNo) > -1; })
    || oku_('Birebirler').some(function (b) { return b['Hoca No'] === no && !evet_(b['Silindi']) && b['Öğrenci No'] === ogrenciNo; });
}

/* ======================================================================================== veli */

/** Velinin kişisel bağlantısı. Yalnızca o öğrencinin bilgisi döner; görüşme ve birebir notları dönmez. */
function veliVerisi(anahtar) {
  const o = anahtar_(anahtar) && oku_('Öğrenciler').find(function (x) { return x['Veli Anahtarı'] === anahtar && evet_(x['Aktif']); });
  if (!o) { Utilities.sleep(600); throw new Error('Bu bağlantı artık geçerli değil. Kurumdan yeni bağlantı isteyin.'); }
  const d = dosya_(o['Öğrenci No'], 'veli', null);
  const a = ayarlar_();
  d.kurum = a['Kurum Adı'] || ''; d.logo = a['Logo'] || ''; d.telefon = a['Kurum Telefonu'] || ''; d.bugun = bugun_();
  d.duyurular = duyurular_('Veliler');
  return d;
}

/** İdare: bağlantısı olmayan öğrencilere anahtar üretir, hepsini döndürür. yenile verilirse o öğrencinin eski bağlantısı kapanır. */
function veliBaglantilari(token, v) {
  return kilitli_(function () {
    kullanici_(token, 'idare');
    const s = sayfa_('Öğrenciler'), sutun = basliklar_(s).indexOf('Veli Anahtarı') + 1, l = oku_('Öğrenciler'), c = {};
    let degisti = false;
    const son = s.getLastRow(), deger = son > 1 ? s.getRange(2, sutun, son - 1, 1).getValues() : [];
    l.forEach(function (o) {
      if (!o['Öğrenci No'] || !evet_(o['Aktif'])) return;
      let a = o['Veli Anahtarı'];
      if (!anahtar_(a) || (v && v.yenile === o['Öğrenci No'])) { a = yeniAnahtar_(); deger[o._satir - 2][0] = a; degisti = true; }
      c[o['Öğrenci No']] = a;
    });
    if (degisti) { s.getRange(2, sutun, deger.length, 1).setNumberFormat('@').setValues(deger.map(function (x) { return [String(x[0])]; })); bellekTemizle_(); }
    return c;
  });
}

/* ==================================================================================== denemeler */

function sayi_(m) { const n = Number(String(m).replace(',', '.')); return isFinite(n) ? n : 0; }
function yuvarla_(n) { return Math.round(n * 100) / 100; }

/** "Türkçe=15/5" doğru/yanlış, "Türkçe=n13.33" yalnızca net. */
function sonucCoz_(m) {
  const c = {};
  liste_(m).forEach(function (p) {
    const i = p.indexOf('='), ders = p.slice(0, i), v = p.slice(i + 1);
    c[ders] = v.charAt(0) === 'n' ? { n: sayi_(v.slice(1)) } : { d: sayi_(v.split('/')[0]), y: sayi_(v.split('/')[1]) };
  });
  return c;
}

function netle_(x, goturme) {
  if ('n' in x) return { n: x.n };
  return { d: x.d, y: x.y, n: yuvarla_(x.d - (goturme ? x.y / goturme : 0)) };
}

function dersleriCoz_(m) { return liste_(m).map(function (p) { const i = p.lastIndexOf(':'); return { ad: p.slice(0, i), soru: sayi_(p.slice(i + 1)) }; }); }

function denemeNesne_(d) {
  const ort = {};
  liste_(d['Ortalamalar']).forEach(function (p) { const i = p.indexOf('='); ort[p.slice(0, i)] = sayi_(p.slice(i + 1)); });
  return { id: d['Deneme No'], ad: d['Ad'], tarih: d['Tarih'], sinif: d['Sınıf'], dersler: dersleriCoz_(d['Dersler']), goturme: sayi_(d['Yanlış Götürme']),
    brans: d['Branş'], yukleyen: d['Yükleyen'], katilan: sayi_(d['Katılan']), ort: ort };
}

/** Hoca, bütün dersli denemeleri ve kendi yüklediği branş denemelerini görür. */
function denemeGorur_(k, d) {
  if (d['Branş']) return d['Yükleyen No'] === k['Kullanıcı No'];
  return !!dersim_(k, dersleriCoz_(d['Dersler']));
}

/** Hocanın dersinin denemedeki adı. Sosyal Bilgiler hocası 8. sınıfta İnkılap Tarihi sonuçlarını da görür. */
function dersim_(k, dersler) {
  const adlar = dersler.map(function (x) { return x.ad; });
  return [k['Ders'], DERS_ESI[k['Ders']]].filter(function (a) { return a && adlar.indexOf(a) > -1; })[0] || '';
}
function yalnizDersim_(n, k, ad) {
  n.dersler = n.dersler.filter(function (x) { return x.ad === ad; }).map(function (x) { return { ad: k['Ders'], soru: x.soru }; });
  const o = n.ort;
  n.ort = { Toplam: o.Toplam };
  if (ad && o[ad] !== undefined) n.ort[k['Ders']] = o[ad];
}
function hocaDenemeleri_(k, benimkiler) {
  const siniflar = {};
  oku_('Öğrenciler').forEach(function (o) { if (benimkiler[o['Öğrenci No']]) siniflar[o['Sınıf']] = true; });
  const sonuc = {};
  oku_('Deneme Sonuçları').forEach(function (s) { if (benimkiler[s['Öğrenci No']]) (sonuc[s['Deneme No']] = sonuc[s['Deneme No']] || []).push(s); });
  return oku_('Denemeler').filter(function (d) { return !evet_(d['Silindi']) && siniflar[d['Sınıf']] && denemeGorur_(k, d) && d['Tarih'] >= gunEkle_(bugun_(), -400); }).map(function (d) {
    const n = denemeNesne_(d);
    n.benim = d['Yükleyen No'] === k['Kullanıcı No'];
    const ad = dersim_(k, n.dersler);
    yalnizDersim_(n, k, ad);
    n.sonuc = (sonuc[n.id] || []).map(function (s) {
      const x = sonucCoz_(s['Sonuçlar'])[ad];
      return { o: s['Öğrenci No'], x: x ? netle_(x, n.goturme) : null, t: sayi_(s['Toplam Net']) };
    });
    return n;
  });
}

/** İdare ve rehberlik: bir denemenin bütün sonuçları. */
function denemeDetay(token, v) {
  const k = kullanici_(token);
  if (rol_(k) === 'hoca') throw new Error('Bu işlem için yetkiniz yok.');
  const d = bul_('Denemeler', 'Deneme No', v.id);
  if (!d || evet_(d['Silindi'])) throw new Error('Deneme bulunamadı.');
  const n = denemeNesne_(d);
  n.sonuc = oku_('Deneme Sonuçları').filter(function (s) { return s['Deneme No'] === n.id; }).map(function (s) {
    const x = sonucCoz_(s['Sonuçlar']);
    Object.keys(x).forEach(function (ders) { x[ders] = netle_(x[ders], n.goturme); });
    return { o: s['Öğrenci No'], s: x, t: sayi_(s['Toplam Net']) };
  });
  return n;
}

/** Denemeyi ve sonuçlarını birlikte kaydeder. Hoca yalnızca kendi dersinin branş denemesini yükleyebilir. */
function denemeKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), rol = rol_(k);
    if (rol === 'rehberlik') throw new Error('Bu işlem için yetkiniz yok.');
    const eski = v.id ? bul_('Denemeler', 'Deneme No', v.id) : null;
    if (v.id && (!eski || evet_(eski['Silindi']) || (rol === 'hoca' && eski['Yükleyen No'] !== k['Kullanıcı No']))) throw new Error('Deneme bulunamadı.');
    const ad = metinAl_(v.ad, 80), tarih = tarih_(v.tarih), sinif = String(v.sinif);
    if (!ad) throw new Error('Denemenin adını yazın.');
    if (tarih > bugun_()) throw new Error('Deneme tarihi ileri bir gün olamaz.');
    if (!/^[5-8]$/.test(sinif)) throw new Error('Sınıfı seçin.');
    const goturme = [0, 3, 4].indexOf(Number(v.goturme)) > -1 ? Number(v.goturme) : 3;
    const dersler = (Array.isArray(v.dersler) ? v.dersler : []).map(function (d) { return { ad: metinAl_(d.ad, 40).replace(/[=:;]/g, ' '), soru: Math.round(Number(d.soru)) }; });
    if (!dersler.length) throw new Error('En az bir ders olmalı.');
    dersler.forEach(function (d) { if (!d.ad || !(d.soru >= 1 && d.soru <= 100)) throw new Error('Ders ve soru sayılarını kontrol edin.'); });
    if (rol === 'hoca' && (dersler.length !== 1 || dersler[0].ad !== k['Ders'])) throw new Error('Yalnızca kendi dersinin sonuçlarını yükleyebilirsin.');
    const soru = {};
    dersler.forEach(function (d) { soru[d.ad] = d.soru; });
    const adlar = {};
    oku_('Öğrenciler').forEach(function (o) { if (rol === 'idare' || secebilir_(k, o) || benimOgrencim_(k, o['Öğrenci No'])) adlar[o['Öğrenci No']] = o['Ad Soyad']; });
    const no = eski ? eski['Deneme No'] : 'DN-' + kisaNo_(), gorulen = {}, toplam = {};
    const satirlar = (Array.isArray(v.sonuclar) ? v.sonuclar : []).map(function (s) {
      if (!adlar[s.o]) throw new Error('Sonuçlarda sana açık olmayan bir öğrenci var.');
      if (gorulen[s.o]) throw new Error(adlar[s.o] + ' iki kez yazılmış.');
      gorulen[s.o] = true;
      let net = 0;
      const kod = [];
      Object.keys(s.s || {}).forEach(function (ders) {
        const x = s.s[ders];
        if (!soru[ders]) throw new Error('Bilinmeyen ders: ' + metinAl_(ders, 40));
        let r;
        if (x && x.n !== undefined && x.n !== null) {
          const n = Number(x.n);
          if (!(n >= -soru[ders] && n <= soru[ders])) throw new Error(adlar[s.o] + ', ' + ders + ': net ' + soru[ders] + ' sorudan fazla olamaz.');
          r = { n: yuvarla_(n) }; kod.push(ders + '=n' + r.n);
        } else {
          const d = Number(x && x.d) || 0, y = Number(x && x.y) || 0;
          if (d < 0 || y < 0 || d % 1 || y % 1 || d + y > soru[ders]) throw new Error(adlar[s.o] + ', ' + ders + ': doğru ve yanlış toplamı ' + soru[ders] + ' soruyu geçemez.');
          r = netle_({ d: d, y: y }, goturme); kod.push(ders + '=' + d + '/' + y);
        }
        net += r.n;
        const t = toplam[ders] = toplam[ders] || { t: 0, n: 0 };
        t.t += r.n; t.n++;
      });
      if (!kod.length) throw new Error(adlar[s.o] + ' için sonuç yok.');
      const g = toplam.Toplam = toplam.Toplam || { t: 0, n: 0 };
      g.t += net; g.n++;
      return { 'Deneme No': no, 'Öğrenci No': s.o, 'Öğrenci': adlar[s.o], 'Sonuçlar': kod.join(';'), 'Toplam Net': yuvarla_(net) };
    });
    if (!satirlar.length) throw new Error('En az bir öğrencinin sonucu olmalı.');
    kaydet_('Denemeler', 'Deneme No', {
      'Deneme No': no, 'Ad': ad, 'Tarih': tarih, 'Sınıf': sinif, 'Dersler': dersler.map(function (d) { return d.ad + ':' + d.soru; }).join(';'),
      'Yanlış Götürme': goturme, 'Yükleyen No': eski ? eski['Yükleyen No'] : k['Kullanıcı No'], 'Yükleyen': eski ? eski['Yükleyen'] : k['Ad Soyad'],
      'Branş': eski ? eski['Branş'] : (rol === 'hoca' ? k['Ders'] : ''), 'Katılan': satirlar.length,
      'Ortalamalar': Object.keys(toplam).map(function (d) { return d + '=' + yuvarla_(toplam[d].t / toplam[d].n); }).join(';'), 'Kayıt Zamanı': simdi_(), 'Silindi': '',
    });
    const digerleri = oku_('Deneme Sonuçları').filter(function (s) { return s['Deneme No'] !== no; });
    if (eski) tabloYaz_('Deneme Sonuçları', digerleri.concat(satirlar)); else topluEkle_('Deneme Sonuçları', satirlar);
    return veri_(k);
  });
}

function denemeSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), rol = rol_(k), d = bul_('Denemeler', 'Deneme No', v.id);
    if (rol === 'rehberlik' || !d || (rol === 'hoca' && d['Yükleyen No'] !== k['Kullanıcı No'])) throw new Error('Deneme bulunamadı.');
    kaydet_('Denemeler', 'Deneme No', { 'Deneme No': v.id, 'Silindi': v.geriAl ? '' : 'Evet' });
    return veri_(k);
  });
}

/* =================================================================================== görüşmeler */

function gorusmeNesne_(g) {
  return { id: g['Görüşme No'], ogrenci: g['Öğrenci No'], ad: g['Öğrenci'], tarih: g['Tarih'], tur: g['Tür'], not: g['Not'], yapan: g['Yapan'], yapanNo: g['Yapan No'], rol: g['Rol'], paylas: evet_(g['İdareyle Paylaş']) };
}

/** Hoca yalnızca kendi görüşmesini, rehberlik hepsini görür. İdare, rehberliğin paylaşmadığı notları görmez. */
function gorusmeGorur_(k, rol, g) {
  if (g['Yapan No'] === k['Kullanıcı No']) return true;
  if (rol === 'rehberlik') return true;
  return rol === 'idare' && (g['Rol'] !== 'Rehberlik' || evet_(g['İdareyle Paylaş']));
}

function gorusmeler_(k, rol) {
  return oku_('Görüşmeler').filter(function (g) { return !evet_(g['Silindi']) && g['Tarih'] >= gunEkle_(bugun_(), -ODEV_GUN) && gorusmeGorur_(k, rol, g); }).map(gorusmeNesne_);
}

function gorusmeKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), rol = rol_(k);
    const eski = v.id ? bul_('Görüşmeler', 'Görüşme No', v.id) : null;
    if (v.id && (!eski || evet_(eski['Silindi']) || eski['Yapan No'] !== k['Kullanıcı No'])) throw new Error('Görüşme bulunamadı.');
    const o = bul_('Öğrenciler', 'Öğrenci No', v.ogrenci);
    if (!o || (rol === 'hoca' && !secebilir_(k, o) && !benimOgrencim_(k, v.ogrenci))) throw new Error('Öğrenciyi seçin.');
    if (['Veliyle telefon', 'Veliyle yüz yüze', 'Öğrenciyle'].indexOf(v.tur) < 0) throw new Error('Görüşme türünü seçin.');
    const tarih = tarih_(v.tarih);
    if (tarih > bugun_()) throw new Error('Görüşme tarihi ileri bir gün olamaz.');
    const satir = { 'Görüşme No': eski ? eski['Görüşme No'] : 'GS-' + kisaNo_(), 'Yapan No': k['Kullanıcı No'], 'Yapan': k['Ad Soyad'],
      'Rol': { hoca: 'Hoca', idare: 'İdare', rehberlik: 'Rehberlik' }[rol], 'Öğrenci No': v.ogrenci, 'Öğrenci': o['Ad Soyad'], 'Tarih': tarih, 'Tür': v.tur,
      'Not': metinAl_(v.not, 1500), 'İdareyle Paylaş': rol === 'rehberlik' && !v.paylas ? 'Hayır' : 'Evet', 'Kayıt Zamanı': simdi_(), 'Silindi': '' };
    kaydet_('Görüşmeler', 'Görüşme No', satir);
    return gorusmeNesne_(metneCevir_(satir));
  });
}

function gorusmeSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token), g = bul_('Görüşmeler', 'Görüşme No', v.id);
    if (!g || g['Yapan No'] !== k['Kullanıcı No']) throw new Error('Görüşme bulunamadı.');
    kaydet_('Görüşmeler', 'Görüşme No', { 'Görüşme No': v.id, 'Silindi': v.geriAl ? '' : 'Evet' });
    return true;
  });
}

/* ==================================================================================== duyurular */

function duyurular_(kime) {
  return oku_('Duyurular').filter(function (d) { return !evet_(d['Silindi']) && d['Bitiş'] >= bugun_() && (!kime || d['Hedef'] === 'Herkes' || d['Hedef'] === kime); })
    .map(function (d) { return { id: d['Duyuru No'], baslik: d['Başlık'], metin: d['Metin'], hedef: d['Hedef'], tarih: d['Tarih'], bitis: d['Bitiş'] }; });
}

function duyuruKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare'), baslik = metinAl_(v.baslik, 100);
    if (!baslik) throw new Error('Duyurunun başlığını yazın.');
    if (['Herkes', 'Hocalar', 'Veliler'].indexOf(v.hedef) < 0) throw new Error('Duyurunun kime gideceğini seçin.');
    const bitis = tarih_(v.bitis);
    if (bitis < bugun_()) throw new Error('Son gün geçmiş bir tarih olamaz.');
    const eski = v.id ? bul_('Duyurular', 'Duyuru No', v.id) : null;
    kaydet_('Duyurular', 'Duyuru No', { 'Duyuru No': eski ? v.id : 'DY-' + kisaNo_(), 'Başlık': baslik, 'Metin': metinAl_(v.metin, 1000), 'Hedef': v.hedef,
      'Tarih': eski ? eski['Tarih'] : bugun_(), 'Bitiş': bitis, 'Silindi': '' });
    return veri_(k);
  });
}

function duyuruSil(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare');
    if (!bul_('Duyurular', 'Duyuru No', v.id)) throw new Error('Duyuru bulunamadı.');
    kaydet_('Duyurular', 'Duyuru No', { 'Duyuru No': v.id, 'Silindi': 'Evet' });
    return veri_(k);
  });
}

/* =============================================================================== idare: kayıtlar */

function telefonDuzelt_(t) {
  const r = String(t || '').replace(/\D/g, '').replace(/^0?090/, '').replace(/^90(?=5\d{9}$)/, '').replace(/^0/, '');
  if (!r) return '';
  if (!/^5\d{9}$/.test(r)) throw new Error('Telefon 05 ile başlayan 11 haneli olmalı: ' + metinAl_(t, 30));
  return '0' + r.slice(0, 3) + ' ' + r.slice(3, 6) + ' ' + r.slice(6, 8) + ' ' + r.slice(8);
}

function sadeAd_(ad) { return String(ad).toLocaleLowerCase('tr').replace(/i̇/g, 'i').replace(/\s+/g, ' ').trim(); }

function ogrenciSatiri_(v) {
  const ad = metinAl_(v.ad, 80), sinif = String(v.sinif || '').trim(), sube = metinAl_(v.sube, 4).toLocaleUpperCase('tr');
  if (!/^[A-Za-zÇĞİÖŞÜçğıöşüâîûÂÎÛ.' -]{3,}$/.test(ad)) throw new Error('Ad soyadı kontrol edin: "' + ad + '"');
  if (!/^[5-8]$/.test(sinif)) throw new Error(ad + ': sınıf 5, 6, 7 ya da 8 olmalı.');
  if (!/^([A-ZÇĞİÖŞÜ]{1,2}|ÖZEL)$/.test(sube)) throw new Error(ad + ': şube bir ya da iki harf olmalı.');
  return { 'Ad Soyad': ad, 'Sınıf': sinif, 'Şube': sube, 'Veli Adı': metinAl_(v.veli, 80), 'Veli Telefonu': telefonDuzelt_(v.tel) };
}

function ogrenciKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare'), satir = ogrenciSatiri_(v);
    if (v.id && !bul_('Öğrenciler', 'Öğrenci No', v.id)) throw new Error('Öğrenci bulunamadı.');
    const ayni = oku_('Öğrenciler').find(function (o) { return o['Öğrenci No'] !== v.id && evet_(o['Aktif']) && o['Sınıf'] === satir['Sınıf'] && sadeAd_(o['Ad Soyad']) === sadeAd_(satir['Ad Soyad']); });
    if (ayni) throw new Error(satir['Ad Soyad'] + ' zaten kayıtlı (' + ayni['Sınıf'] + '-' + ayni['Şube'] + ').');
    satir['Öğrenci No'] = v.id || 'OG-' + kisaNo_();
    satir['Aktif'] = v.aktif === false ? 'Hayır' : 'Evet';
    kaydet_('Öğrenciler', 'Öğrenci No', satir);
    /* Tek tek eklerken bütün veri yerine yalnız yeni öğrenci döner, beklemeden sıradaki yazılır */
    if (v.tek && !v.id) return { ogrenci: Object.assign(ogrenciNesne_(satir), { secilir: true, aktif: true, veli: satir['Veli Adı'], tel: satir['Veli Telefonu'] }) };
    return veri_(k);
  });
}

/** Excel'den yapıştırılan listeyi ekler. Aynı ad ve sınıf varsa atlar, hatalı satırı kaydetmez, hepsini raporlar. */
function ogrencileriYukle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare'), var_ = {}, yeni = [], atlanan = [], hatali = [];
    oku_('Öğrenciler').forEach(function (o) { var_[o['Sınıf'] + sadeAd_(o['Ad Soyad'])] = true; });
    (Array.isArray(v.satirlar) ? v.satirlar : []).slice(0, 1000).forEach(function (x) {
      try {
        const s = ogrenciSatiri_(x), a = s['Sınıf'] + sadeAd_(s['Ad Soyad']);
        if (var_[a]) { atlanan.push(s['Ad Soyad']); return; }
        var_[a] = true; s['Öğrenci No'] = 'OG-' + kisaNo_(); s['Aktif'] = 'Evet'; s['Veli Anahtarı'] = yeniAnahtar_(); yeni.push(s);
      } catch (h) { hatali.push(h.message); }
    });
    if (yeni.length) topluEkle_('Öğrenciler', yeni);
    return { eklenen: yeni.length, atlanan: atlanan, hatali: hatali, veri: veri_(k) };
  });
}

function kullaniciKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare'), ad = metinAl_(v.ad, 60), rol = ['İdare', 'Rehberlik', 'Hoca'].indexOf(v.rol) > -1 ? v.rol : '';
    const eski = v.id ? bul_('Kullanıcılar', 'Kullanıcı No', v.id) : null;
    if (v.id && !eski) throw new Error('Kullanıcı bulunamadı.');
    if (!ad) throw new Error('Ad soyadı yazın.');
    if (!rol) throw new Error('Görevi seçin.');
    const siniflar = String(v.siniflar || '').split(/[,;\s]+/).filter(function (s) { return /^[5-8]$/.test(s); });
    if (rol === 'Hoca' && !metinAl_(v.ders, 40)) throw new Error('Hocanın dersini yazın.');
    if (rol === 'Hoca' && !siniflar.length) throw new Error('Hocanın girdiği sınıfları seçin.');
    if (v.id === k['Kullanıcı No'] && (rol !== 'İdare' || v.aktif === false)) throw new Error('Kendi idare yetkini kapatamazsın.');
    const satir = { 'Kullanıcı No': eski ? v.id : 'KL-' + kisaNo_(), 'Ad Soyad': ad, 'Rol': rol, 'Ders': rol === 'Hoca' ? metinAl_(v.ders, 40).replace(/[=:;]/g, ' ') : '', 'Sınıflar': rol === 'Hoca' ? siniflar.join(', ') : '',
      'Telefon': telefonDuzelt_(v.tel), 'Aktif': v.aktif === false ? 'Hayır' : 'Evet' };
    if (!eski || v.yenile || eski['Rol'] !== rol) { satir['Kod'] = yeniKod_(rol); satir['Giriş Anahtarı'] = yeniAnahtar_(); }
    kaydet_('Kullanıcılar', 'Kullanıcı No', satir);
    return veri_(k);
  });
}

/** İdare: örnek (uydurma) kayıtları uygulamanın içinden ekler ya da siler. */
function ornekVeri(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare');
    if (v && v.ekle) {
      if (oku_('Öğrenciler').some(function (o) { return o['Öğrenci No'].indexOf('ORN') !== 0; })) throw new Error('Gerçek öğrenci kaydı varken örnek eklenmez.');
      ornekEkle_();
    } else ornekSil_();
    return veri_(k);
  });
}
function kurumKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare');
    const adres = String(v.adres || '').trim(), logo = String(v.logo || '').trim();
    if (adres && !/^https:\/\/[^\s"'<>]+$/.test(adres)) throw new Error('Uygulama adresi https ile başlamalı.');
    if (logo && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(logo) || logo.length > 44000)) throw new Error('Logo çok büyük. Daha küçük bir görsel seçin.');
    [['Kurum Adı', metinAl_(v.ad, 60)], ['Kurum Telefonu', telefonHer_(v.telefon)], ['Uygulama Adresi', adres], ['Logo', logo]].forEach(function (a) { kaydet_('Ayarlar', 'Ayar', { 'Ayar': a[0], 'Değer': a[1] }); });
    return veri_(k);
  });
}

function telefonHer_(t) { return String(t || '').replace(/[^\d +()]/g, '').trim().slice(0, 20); }

/* ================================================================================= kapı girişi */

function kapiGiris(token, v) {
  return kilitli_(function () {
    kullanici_(token, 'idare');
    const o = bul_('Öğrenciler', 'Öğrenci No', v.ogrenci), b = bugun_(), no = b + '_' + v.ogrenci;
    if (!o || !evet_(o['Aktif'])) throw new Error('Öğrenci bulunamadı.');
    const eski = bul_('Girişler', 'Giriş No', no);
    if (v.geri) { if (eski) { sayfa_('Girişler').deleteRow(eski._satir); bellekTemizle_(); } return { ogrenci: v.ogrenci, saat: '' }; }
    const saat = eski ? eski['Saat'] : simdi_().slice(11);
    if (!eski) kaydet_('Girişler', 'Giriş No', { 'Giriş No': no, 'Tarih': b, 'Saat': saat, 'Öğrenci No': v.ogrenci, 'Öğrenci': o['Ad Soyad'] });
    return { ogrenci: v.ogrenci, saat: saat };
  });
}

/* ================================================================================== özel ders */

function paketNesne_(p, dk) {
  return { id: p['Paket No'], ogrenci: p['Öğrenci No'], hocaId: p['Hoca No'], hoca: p['Hoca'], ders: p['Ders'], saat: sayi_(p['Toplam Saat']), bas: p['Başlangıç'], aktif: evet_(p['Aktif']), dk: dk[p['Paket No']] || 0 };
}

function paketler_(hocaNo) {
  const dk = {};
  oku_('Birebirler').forEach(function (b) { if (b['Paket No'] && b['Durum'] === 'Yapıldı' && !evet_(b['Silindi'])) dk[b['Paket No']] = (dk[b['Paket No']] || 0) + sayi_(b['Süre (dk)']); });
  return oku_('Paketler').filter(function (p) { return p['Paket No'] && !evet_(p['Silindi']) && (!hocaNo || p['Hoca No'] === hocaNo); }).map(function (p) { return paketNesne_(p, dk); });
}

function paketKaydet(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'idare'), o = bul_('Öğrenciler', 'Öğrenci No', v.ogrenci), h = bul_('Kullanıcılar', 'Kullanıcı No', v.hoca), saat = Number(v.saat);
    if (!o) throw new Error('Öğrenciyi seçin.');
    if (!h || rol_(h) !== 'hoca') throw new Error('Hocayı seçin.');
    if (!(saat >= 1 && saat <= 500)) throw new Error('Paketin kaç saat olduğunu yazın.');
    if (v.id && !bul_('Paketler', 'Paket No', v.id)) throw new Error('Paket bulunamadı.');
    kaydet_('Paketler', 'Paket No', { 'Paket No': v.id || 'PK-' + kisaNo_(), 'Öğrenci No': v.ogrenci, 'Öğrenci': o['Ad Soyad'], 'Hoca No': v.hoca, 'Hoca': h['Ad Soyad'], 'Ders': h['Ders'],
      'Toplam Saat': saat, 'Başlangıç': tarih_(v.bas), 'Aktif': v.aktif === false ? 'Hayır' : 'Evet', 'Silindi': '' });
    return veri_(k);
  });
}

/* =============================================================================== haftalık özet */

function haftaBasi_() { const b = bugun_(), g = new Date(b + 'T12:00:00Z').getUTCDay() || 7; return gunEkle_(b, 1 - g); }

function haftalikIsaretle(token, v) {
  return kilitli_(function () {
    const k = kullanici_(token, 'hoca');
    if (!benimOgrencim_(k, v.ogrenci)) throw new Error('Bu öğrenci senin grubunda değil.');
    const h = haftaBasi_(), no = h + '_' + k['Kullanıcı No'] + '_' + v.ogrenci, eski = bul_('Haftalık Mesajlar', 'Mesaj No', no);
    if (v.acildi && !eski) kaydet_('Haftalık Mesajlar', 'Mesaj No', { 'Mesaj No': no, 'Hafta': h, 'Hoca No': k['Kullanıcı No'], 'Hoca': k['Ad Soyad'], 'Öğrenci No': v.ogrenci, 'Zaman': simdi_() });
    if (!v.acildi && eski) { sayfa_('Haftalık Mesajlar').deleteRow(eski._satir); bellekTemizle_(); }
    return true;
  });
}

/* ===================================================================== idare ve rehberlik verisi */

/** Her öğrenci için son 30 günün bütün derslerden özeti. */
function ozetler_() {
  const bas = gunEkle_(bugun_(), -30), c = {};
  const al = function (id) { return c[id] = c[id] || { g: 0, y: 0, d: 0, o: 0, b: 0 }; };
  oku_('Yoklamalar').forEach(function (y) {
    if (evet_(y['Silindi']) || y['Tarih'] < bas) return;
    const d = coz_(y['Durum Kodları']);
    Object.keys(d).forEach(function (id) { if (d[id] === '-') return; const x = al(id); x.y++; if (d[id] !== 'Y') x.g++; });
  });
  oku_('Ödevler').forEach(function (o) {
    if (evet_(o['Silindi']) || o['Teslim'] < bas) return;
    const d = coz_(o['Durum Kodları']);
    Object.keys(d).forEach(function (id) { if (!/^[YKN]$/.test(d[id])) return; const x = al(id); x.o++; if (d[id] === 'Y') x.d++; });
  });
  oku_('Birebirler').forEach(function (b) { if (!evet_(b['Silindi']) && b['Durum'] === 'Yapıldı' && b['Tarih'] >= bas) al(b['Öğrenci No']).b++; });
  const tarih = {};
  oku_('Denemeler').forEach(function (d) { if (!evet_(d['Silindi']) && !d['Branş']) tarih[d['Deneme No']] = d['Tarih']; });
  const net = {};
  oku_('Deneme Sonuçları').forEach(function (s) { if (tarih[s['Deneme No']]) (net[s['Öğrenci No']] = net[s['Öğrenci No']] || []).push([tarih[s['Deneme No']], sayi_(s['Toplam Net'])]); });
  Object.keys(net).forEach(function (id) { al(id).net = net[id].sort(function (a, b) { return a[0] < b[0] ? -1 : 1; }).slice(-6).map(function (x) { return x[1]; }); });
  return c;
}

/** Ödevin işaretlendiği gün. Eski kayıtlarda yoksa teslim günü sayılır. */
function kontrolGunu_(o) { return o['Kontrol Günü'] || (/:[YKNG](;|$)/.test(o['Durum Kodları']) ? o['Teslim'] : ''); }

/**
 * İdarenin günlük özeti. Kayıt olan son gün (dün, dün tatilse ondan önceki ders günü) ayrıntılı gelir;
 * daha eski günlerden yalnızca haberi verilmemiş veli sayısı gelir.
 */
function gunOzeti_(bugun, gruplar, odevler) {
  const bas = gunEkle_(bugun, -OZET_GUN), yok = oku_('Yoklamalar').filter(function (y) { return !evet_(y['Silindi']) && y['Tarih'] >= bas && y['Tarih'] < bugun; });
  const od = odevler.map(function (o) { return [kontrolGunu_(o), o]; }).filter(function (x) { return x[0] >= bas && x[0] < bugun; });
  const gun = yok.map(function (y) { return y['Tarih']; }).concat(od.map(function (x) { return x[0]; })).sort().pop() || '';
  const satir = [], diger = [], eski = {}, ustuste = [];
  const ekle = function (t, c, r, alan, o, d, ad) {
    const yazildi = liste_(r['Mesaj Kodları']).indexOf(c + ':' + o) > -1;
    if (t === gun) satir.push({ c: c, id: r[alan], o: o, t: t, s: c === 'Y' ? r['Saat'] : '', a: ad, h: r['Hoca'], d: r['Ders'], g: r['Grup'], m: yazildi });
    else if (!yazildi) eski[r['Hoca']] = (eski[r['Hoca']] || 0) + 1;
  };
  yok.forEach(function (y) {
    const d = coz_(y['Durum Kodları']);
    Object.keys(d).forEach(function (o) {
      if (d[o] === 'Y') ekle(y['Tarih'], 'Y', y, 'Yoklama No', o, d[o], y['Konu']);
      else if (y['Tarih'] === gun && (d[o].charAt(0) === 'K' || /x$/.test(d[o]))) diger.push({ o: o, n: (d[o].charAt(0) === 'K' ? ['geç kaldı'] : []).concat(/x$/.test(d[o]) ? ['kitabını getirmedi'] : []).join(', '), h: y['Hoca'], g: y['Grup'] });
    });
  });
  od.forEach(function (x) {
    const d = coz_(x[1]['Durum Kodları']);
    Object.keys(d).forEach(function (o) {
      if (d[o] === 'N') ekle(x[0], 'S', x[1], 'Ödev No', o, d[o], x[1]['Ödev']);
      else if (d[o] === 'K' && x[0] === gun) diger.push({ o: o, n: 'ödevini kısmen yaptı', h: x[1]['Hoca'], g: x[1]['Grup'] });
    });
  });
  /* Aynı dersin son ödevlerini arka arkaya yapmayanlar: öğrenci ders günü gelmediyse o ödev sayılmaz */
  const seri = {};
  odevler.filter(function (o) { return o['Teslim'] >= gunEkle_(bugun, -60); }).sort(function (a, b) { return a['Teslim'] < b['Teslim'] ? 1 : a['Teslim'] > b['Teslim'] ? -1 : 0; }).forEach(function (o) {
    const d = coz_(o['Durum Kodları']);
    Object.keys(d).forEach(function (id) {
      if (!/^[YKN]$/.test(d[id])) return;
      const x = seri[id + '|' + o['Hoca No']] = seri[id + '|' + o['Hoca No']] || { o: id, h: o['Hoca'], d: o['Ders'], n: 0, son: o['Teslim'], bitti: false };
      if (d[id] === 'N' && !x.bitti) x.n++; else x.bitti = true;
    });
  });
  Object.keys(seri).forEach(function (a) { const x = seri[a]; if (x.n >= 3 && x.son >= gunEkle_(bugun, -21)) ustuste.push({ o: x.o, h: x.h, d: x.d, n: x.n }); });
  /* O gün programda olup yoklaması girilmeyen dersler */
  const girilen = {}, g = gun ? String(new Date(gun + 'T12:00:00Z').getUTCDay() || 7) : '', girilmeyen = [];
  yok.forEach(function (y) { if (y['Tarih'] === gun) girilen[y['Grup No'] + y['Saat']] = true; });
  if (gun) gruplar.forEach(function (x) {
    if (x['Saat Başlangıcı'] > gun) return;
    liste_(x['Saat Kodları']).forEach(function (s) { if (s.charAt(0) === g && !girilen[x['Grup No'] + s.slice(2)]) girilmeyen.push({ h: x['Hoca'], g: x['Grup'], s: s.slice(2) }); });
  });
  return { gun: gun, satir: satir, diger: diger, eski: eski, ustuste: ustuste.sort(function (a, b) { return b.n - a.n; }), girilmeyen: girilmeyen.sort(function (a, b) { return a.s < b.s ? -1 : 1; }), ders: Object.keys(girilen).length };
}

/** Bugünkü dersler: haftalık programdan gelenler ve ayrıca açılanlar. */
function bugunDersleri_(gruplar) {
  const b = bugun_(), g = String(new Date(b + 'T12:00:00Z').getUTCDay() || 7), m = {};
  gruplar.forEach(function (x) {
    if (x['Saat Başlangıcı'] > b) return;
    liste_(x['Saat Kodları']).forEach(function (s) { if (s.charAt(0) === g) m[x['Grup No'] + s.slice(2)] = { hoca: x['Hoca'], grup: x['Grup'], saat: s.slice(2), girildi: false, toplam: liste_(x['Öğrenci Noları']).length }; });
  });
  oku_('Yoklamalar').forEach(function (y) {
    if (evet_(y['Silindi']) || y['Tarih'] !== b) return;
    m[y['Grup No'] + y['Saat']] = { hoca: y['Hoca'], grup: y['Grup'], saat: y['Saat'], girildi: true, gelen: sayi_(y['Gelen']), toplam: sayi_(y['Toplam']), gelmeyen: y['Gelmeyenler'] };
  });
  return Object.keys(m).map(function (a) { return m[a]; }).sort(function (a, c) { return a.saat < c.saat ? -1 : 1; });
}

function rehberlikVerisi_(ortak, k, ogrenciler) {
  return Object.assign(ortak, {
    ogrenciler: ogrenciler.filter(function (o) { return evet_(o['Aktif']); }).map(function (o) { return Object.assign(ogrenciNesne_(o), { veli: o['Veli Adı'], tel: o['Veli Telefonu'] }); }),
    ozetler: ozetler_(), gorusmeler: gorusmeler_(k, 'rehberlik'),
    denemeler: oku_('Denemeler').filter(function (d) { return !evet_(d['Silindi']); }).map(denemeNesne_),
  });
}

/* ================================================================================ toplu yazma */

function satirDizisi_(b, nesne) { return b.map(function (k) { return guvenli_(nesne[k]); }); }

function topluEkle_(sekme, nesneler) {
  if (!nesneler.length) return;
  const s = sayfa_(sekme), b = basliklar_(s), bas = s.getLastRow() + 1, gerek = bas + nesneler.length - 1;
  if (gerek > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), gerek - s.getMaxRows() + 200);
  s.getRange(bas, 1, nesneler.length, b.length).setNumberFormat('@').setValues(nesneler.map(function (n) { return satirDizisi_(b, n); }));
  bellekTemizle_();
}

/** Sekmenin bütün satırlarını yeniden yazar (yalnızca kilit altında). */
function tabloYaz_(sekme, nesneler) {
  const s = sayfa_(sekme), b = basliklar_(s), son = s.getLastRow(), n = Math.max(son - 1, nesneler.length);
  if (n + 1 > s.getMaxRows()) s.insertRowsAfter(s.getMaxRows(), n + 1 - s.getMaxRows() + 200);
  const bos = b.map(function () { return ''; }), v = [];
  for (let i = 0; i < n; i++) v.push(nesneler[i] ? satirDizisi_(b, nesneler[i]) : bos);
  if (n) s.getRange(2, 1, n, b.length).setNumberFormat('@').setValues(v);
  bellekTemizle_();
}

/* ----------------------------------------------------------- örnek veriler */

function ornekEkle_() {
  if (oku_('Kullanıcılar').some(function (k) { return k['Kullanıcı No'].indexOf('ORN') === 0; })) return;
  const bugun = bugun_(), toplu = {};
  /* Önce bellekte toplanır, sonra her sekmeye tek seferde yazılır */
  const ekle = function (sekme, alan, nesne) {
    const l = toplu[sekme] || (toplu[sekme] = []), var_ = l.find(function (x) { return x[alan] === nesne[alan]; });
    if (var_) Object.assign(var_, nesne); else l.push(nesne);
  };
  const hocalar = [['ORN-H1', 'Fen hocası', 'Fen Bilimleri', '5, 6, 7, 8'], ['ORN-H2', 'Kerem Hoca', 'Matematik', '8']];
  hocalar.forEach(function (h) {
    ekle('Kullanıcılar', 'Kullanıcı No', { 'Kullanıcı No': h[0], 'Ad Soyad': h[1], 'Rol': 'Hoca', 'Ders': h[2], 'Sınıflar': h[3], 'Kod': yeniKod_('Hoca'), 'Aktif': 'Evet', 'Giriş Anahtarı': yeniAnahtar_() });
  });
  ekle('Kullanıcılar', 'Kullanıcı No', { 'Kullanıcı No': 'ORN-R1', 'Ad Soyad': 'Rehber öğretmen', 'Rol': 'Rehberlik', 'Kod': yeniKod_('Rehberlik'), 'Aktif': 'Evet', 'Giriş Anahtarı': yeniAnahtar_() });
  const adlar = ['Ada Yalçın', 'Bora Tekin', 'Ceren Uslu', 'Doğa Ersoy', 'Ege Kılıç', 'Gökçe Altun', 'Halil Soylu', 'Işıl Keskin', 'Kuzey Arın',
    'Lara Güven', 'Mina Koç', 'Nehir Aksoy', 'Onur Bulut', 'Poyraz Şen', 'Rüya Tunç', 'Selin Avcı', 'Toprak Erdem', 'Umay Çetin', 'Vera Işık', 'Yaman Doruk'];
  adlar.forEach(function (ad, i) {
    const no = ('0' + (i + 1)).slice(-2);
    ekle('Öğrenciler', 'Öğrenci No', { 'Öğrenci No': 'ORN-' + no, 'Ad Soyad': ad, 'Sınıf': i < 11 ? '8' : i < 15 ? '7' : i < 18 ? '6' : '5', 'Şube': i % 3 === 2 ? 'B' : 'A',
      'Veli Adı': ad.split(' ')[1] + ' ailesi', 'Veli Telefonu': i === 6 ? '' : '0500 000 00 ' + no, 'Aktif': 'Evet', 'Veli Anahtarı': yeniAnahtar_() });
  });
  const g = Number(new Date(bugun + 'T12:00:00Z').getUTCDay()) || 7, gun = function (n) { return (g - 1 + n + 7) % 7 + 1; };
  const grup = function (no, h, ad, uye, saat, kim, kitap) {
    ekle('Gruplar', 'Grup No', { 'Grup No': no, 'Hoca No': h[0], 'Hoca': h[1], 'Grup': ad,
      'Öğrenciler': uye.map(function (u) { return adlar[u - 1]; }).join(', '), 'Ders Saatleri': '', 'Oluşturan': kim, 'Silindi': '',
      'Öğrenci Noları': uye.map(function (u) { return 'ORN-' + ('0' + u).slice(-2); }).join(';'), 'Saat Kodları': saat.sort().join(';'),
      'Saat Başlangıcı': gunEkle_(bugun, -21), 'Kitaplar': kitap || '' });
  };
  grup('ORN-G1', hocalar[0], '8. sınıf Fen LGS', [1, 2, 3, 4, 5, 6], [gun(0) + '-16:40', gun(-2) + '-16:40', gun(3) + '-16:40'], 'İdare', 'Fen soru bankası;LGS deneme kitabı');
  grup('ORN-G2', hocalar[0], '7. sınıf Fen', [12, 13, 14, 15], [gun(0) + '-18:20', gun(-1) + '-17:30'], 'Hoca', 'Fen soru bankası');
  grup('ORN-G4', hocalar[0], '6. sınıf Fen', [16, 17, 18], [gun(-3) + '-15:00', gun(1) + '-11:00'], 'Hoca');
  grup('ORN-G5', hocalar[0], '5. sınıf Fen', [19, 20], [gun(2) + '-12:00'], 'Hoca');
  grup('ORN-G3', hocalar[1], '8. sınıf sayısal', [1, 2, 7, 8, 9, 10, 11], [gun(0) + '-15:00', gun(-3) + '-15:00'], 'İdare');
  const yoklama = function (h, g, ad, fark, saat, konu, kod, yazilan) {
    const t = gunEkle_(bugun, fark), d = coz_(kod);
    ekle('Yoklamalar', 'Yoklama No', { 'Yoklama No': g + '_' + t + '_' + saat.replace(':', ''), 'Hoca No': h[0], 'Hoca': h[1], 'Ders': h[2], 'Grup No': g, 'Grup': ad,
      'Tarih': t, 'Saat': saat, 'Konu': konu, 'Gelen': Object.keys(d).filter(function (o) { return d[o] !== 'Y'; }).length, 'Toplam': Object.keys(d).length,
      'Gelmeyenler': Object.keys(d).filter(function (o) { return d[o] === 'Y'; }).map(function (o) { return adlar[Number(o.slice(4)) - 1]; }).join(', '),
      'Kayıt Zamanı': t + ' 19:00', 'Durum Kodları': kod, 'Mesaj Kodları': yazilan || '', 'Veliye Yazılan': liste_(yazilan).length });
  };
  yoklama(hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', -2, '16:40', 'Basınç', 'ORN-01:G;ORN-02:G;ORN-03:Kx;ORN-04:G;ORN-05:Y;ORN-06:G');
  yoklama(hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', -4, '16:40', 'DNA ve Genetik Kod', 'ORN-01:G;ORN-02:Y;ORN-03:G;ORN-04:G;ORN-05:G;ORN-06:Gx', 'Y:ORN-02');
  yoklama(hocalar[0], 'ORN-G2', '7. sınıf Fen', -7, '18:20', 'Vücudumuzdaki Sistemler', 'ORN-12:G;ORN-13:G;ORN-14:K;ORN-15:G');
  yoklama(hocalar[0], 'ORN-G4', '6. sınıf Fen', -3, '15:00', 'Canlılarda Sistemler', 'ORN-16:G;ORN-17:Y;ORN-18:G', 'Y:ORN-17');
  yoklama(hocalar[0], 'ORN-G4', '6. sınıf Fen', -6, '11:00', 'Kuvvetin Etkisinde Hareket', 'ORN-16:G;ORN-17:G;ORN-18:G');
  yoklama(hocalar[0], 'ORN-G5', '5. sınıf Fen', -5, '12:00', 'Canlıların Yapısına Yolculuk', 'ORN-19:G;ORN-20:G');
  yoklama(hocalar[1], 'ORN-G3', '8. sınıf sayısal', -3, '15:00', 'Olasılık', 'ORN-01:G;ORN-02:G;ORN-07:G;ORN-08:Y;ORN-09:G;ORN-10:G;ORN-11:K', 'Y:ORN-08');
  yoklama(hocalar[1], 'ORN-G3', '8. sınıf sayısal', -1, '13:00', 'Cebirsel İfadeler', 'ORN-01:G;ORN-02:G;ORN-07:Y;ORN-08:K;ORN-09:Y;ORN-10:Gx;ORN-11:G', 'Y:ORN-09');
  const odev = function (no, h, g, ad, baslik, aciklama, v, t, kod, onay, ek) {
    const d = coz_(kod), sec = function (x) { return Object.keys(d).filter(function (o) { return d[o] === x; }).map(function (o) { return adlar[Number(o.slice(4)) - 1]; }); };
    ekle('Ödevler', 'Ödev No', Object.assign({ 'Ödev No': no, 'Hoca No': h[0], 'Hoca': h[1], 'Ders': h[2], 'Grup No': g, 'Grup': ad, 'Ödev': baslik, 'Açıklama': aciklama,
      'Veriliş': gunEkle_(bugun, v), 'Teslim': gunEkle_(bugun, t), 'Yapan': sec('Y').length, 'Toplam': Object.keys(d).length,
      'Kısmen Yapanlar': sec('K').join(', '), 'Yapmayanlar': sec('N').join(', '), 'İdare Onayı': onay, 'Kayıt Zamanı': gunEkle_(bugun, v) + ' 19:00', 'Durum Kodları': kod }, ek && odevAlanlari_(ek), ek && { 'Kontrol Günü': ek.kontrol ? gunEkle_(bugun, ek.kontrol) : '', 'Mesaj Kodları': ek.mesaj || '', 'Veliye Yazılan': liste_(ek.mesaj).length }));
  };
  odev('ORN-O1', hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', 'Haftalık tekrar, 110 soru', '1. ünite 10, 2. ünite 30, 3. ünite 30, 4. ünite 40 soru', -7, 0, 'ORN-01:-;ORN-02:-;ORN-03:-;ORN-04:-;ORN-05:-;ORN-06:-', '', { konu: 'Haftalık tekrar', soru: '110' });
  odev('ORN-O7', hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', '', '', -4, -2, 'ORN-01:Y;ORN-02:N;ORN-03:K;ORN-04:Y;ORN-05:N;ORN-06:Y', 'Onaylandı', { konu: 'DNA ve Genetik Kod', kitap: 'Fen soru bankası', sayfa: '42-47', soru: ISLENEN, kontrol: -1 });
  odev('ORN-O8', hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', '', '', -16, -11, 'ORN-01:Y;ORN-02:Y;ORN-03:Y;ORN-04:Y;ORN-05:N;ORN-06:Y', 'Onaylandı', { konu: 'Mevsimler ve İklim', soru: '40', kontrol: -11, mesaj: 'S:ORN-05' });
  odev('ORN-O2', hocalar[0], 'ORN-G2', '7. sınıf Fen', 'Vücudumuzdaki Sistemler, 40 soru', 'Test 6 ve 7', -2, 5, 'ORN-12:-;ORN-13:-;ORN-14:-;ORN-15:-', '', { konu: 'Vücudumuzdaki Sistemler', soru: '40' });
  odev('ORN-O3', hocalar[0], 'ORN-G1', '8. sınıf Fen LGS', 'Basınç tarama testi', '', -11, -4, 'ORN-01:Y;ORN-02:Y;ORN-03:K;ORN-04:Y;ORN-05:N;ORN-06:Y', 'Bekliyor', { konu: 'Basınç tarama testi', kontrol: -4, mesaj: 'S:ORN-05' });
  odev('ORN-O6', hocalar[0], 'ORN-G4', '6. sınıf Fen', 'Sistemler çalışma kâğıdı', '', -9, -2, 'ORN-16:Y;ORN-17:N;ORN-18:Y', 'Onaylandı');
  odev('ORN-O4', hocalar[1], 'ORN-G3', '8. sınıf sayısal', 'Olasılıktan 210 soru', '', -10, -3, 'ORN-01:Y;ORN-02:K;ORN-07:Y;ORN-08:N;ORN-09:Y;ORN-10:Y;ORN-11:Y', 'Bekliyor', { konu: 'Olasılık', soru: '210', kontrol: -3 });
  odev('ORN-O5', hocalar[1], 'ORN-G3', '8. sınıf sayısal', 'Cebirsel ifadeler tarama testi', 'Test 4 ve 5', -3, 4, 'ORN-01:-;ORN-02:-;ORN-07:-;ORN-08:-;ORN-09:-;ORN-10:-;ORN-11:-', '');
  const birebir = function (no, h, o, fark, saat, sure, konu, durum) {
    ekle('Birebirler', 'Birebir No', { 'Birebir No': no, 'Hoca No': h[0], 'Hoca': h[1], 'Ders': h[2], 'Öğrenci No': 'ORN-' + ('0' + o).slice(-2), 'Öğrenci': adlar[o - 1],
      'Tarih': gunEkle_(bugun, fark), 'Saat': saat, 'Süre (dk)': sure, 'Konu': konu, 'Durum': durum, 'Kayıt Zamanı': bugun + ' 09:00' });
  };
  birebir('ORN-B1', hocalar[0], 5, 0, '15:50', 40, 'Basınç', 'Planlandı');
  birebir('ORN-B2', hocalar[0], 13, 2, '14:10', 40, 'Vücudumuzdaki Sistemler', 'Planlandı');
  birebir('ORN-B3', hocalar[0], 2, -1, '17:30', 40, 'DNA ve Genetik Kod', 'Yapıldı');
  birebir('ORN-B4', hocalar[0], 5, -3, '16:40', 60, 'DNA ve Genetik Kod', 'Yapıldı');
  birebir('ORN-B5', hocalar[0], 17, -4, '15:00', 40, 'Canlılarda Sistemler', 'Gelmedi');
  birebir('ORN-B6', hocalar[0], 3, -9, '15:50', 40, 'Mevsimler ve İklim', 'Yapıldı');
  birebir('ORN-B7', hocalar[1], 8, -2, '15:50', 40, 'Olasılık', 'Yapıldı');
  ornekDevam_(hocalar, adlar, bugun, ekle);
  Object.keys(toplu).forEach(function (sekme) { topluEkle_(sekme, toplu[sekme]); });
}

function ornekDevam_(hocalar, adlar, bugun, ekle) {
  const no = function (i) { return 'ORN-' + ('0' + i).slice(-2); }, lgs = ['Türkçe:20', 'Matematik:20', 'Fen Bilimleri:20', 'İnkılap Tarihi:10', 'Din Kültürü:10', 'İngilizce:10'];
  const taban = [16, 12, 9, 17, 7, 13, 10, 11, 14, 8, 15], satirlar = [];
  [['ORN-D1', 'Ekim denemesi', -62, 0], ['ORN-D2', 'Kasım denemesi 1', -45, 1], ['ORN-D3', 'Kasım denemesi 2', -28, 1], ['ORN-D4', 'Aralık denemesi', -9, 3]].forEach(function (d, i) {
    const top = {};
    let kisi = 0;
    for (let o = 1; o <= 11; o++) {
      if ((o + i) % 9 === 0) continue;
      let net = 0;
      const kod = lgs.map(function (x, j) {
        const ad = x.split(':')[0], soru = Number(x.split(':')[1]), oran = (taban[o - 1] + d[3] + ((o * 7 + j * 5 + i * 3) % 5) - 2) / 20;
        const dogru = Math.max(0, Math.min(soru, Math.round(soru * oran))), yanlis = Math.min(soru - dogru, (o + j + i) % 6), n = yuvarla_(dogru - yanlis / 3);
        net += n; top[ad] = (top[ad] || 0) + n;
        return ad + '=' + dogru + '/' + yanlis;
      });
      top.Toplam = (top.Toplam || 0) + net; kisi++;
      satirlar.push({ 'Deneme No': d[0], 'Öğrenci No': no(o), 'Öğrenci': adlar[o - 1], 'Sonuçlar': kod.join(';'), 'Toplam Net': yuvarla_(net) });
    }
    ekle('Denemeler', 'Deneme No', { 'Deneme No': d[0], 'Ad': d[1], 'Tarih': gunEkle_(bugun, d[2]), 'Sınıf': '8', 'Dersler': lgs.join(';'), 'Yanlış Götürme': 3, 'Yükleyen No': 'ORN-I', 'Yükleyen': 'İdare',
      'Katılan': kisi, 'Ortalamalar': Object.keys(top).map(function (a) { return a + '=' + yuvarla_(top[a] / kisi); }).join(';'), 'Kayıt Zamanı': bugun + ' 09:00' });
  });
  topluEkle_('Deneme Sonuçları', satirlar);
  ekle('Paketler', 'Paket No', { 'Paket No': 'ORN-P1', 'Öğrenci No': no(5), 'Öğrenci': adlar[4], 'Hoca No': 'ORN-H1', 'Hoca': hocalar[0][1], 'Ders': 'Fen Bilimleri', 'Toplam Saat': 30, 'Başlangıç': gunEkle_(bugun, -40), 'Aktif': 'Evet' });
  ekle('Birebirler', 'Birebir No', { 'Birebir No': 'ORN-B4', 'Paket No': 'ORN-P1' });
  const gorusme = function (id, yapan, ad, rol, o, fark, tur, not, paylas) {
    ekle('Görüşmeler', 'Görüşme No', { 'Görüşme No': id, 'Yapan No': yapan, 'Yapan': ad, 'Rol': rol, 'Öğrenci No': no(o), 'Öğrenci': adlar[o - 1], 'Tarih': gunEkle_(bugun, fark), 'Tür': tur, 'Not': not, 'İdareyle Paylaş': paylas });
  };
  gorusme('ORN-S1', 'ORN-H1', hocalar[0][1], 'Hoca', 5, -3, 'Veliyle telefon', 'Ödev eksikleri konuşuldu. Akşam 20.00 ile 21.00 arası çalışma saati belirlendi.', 'Evet');
  gorusme('ORN-S2', 'ORN-R1', 'Rehber öğretmen', 'Rehberlik', 3, -6, 'Öğrenciyle', 'Haftalık çalışma planı birlikte hazırlandı.', 'Evet');
  gorusme('ORN-S3', 'ORN-R1', 'Rehber öğretmen', 'Rehberlik', 5, -1, 'Öğrenciyle', 'Hedef lise üzerine konuşuldu.', 'Hayır');
  [1, 2, 4, 6, 9, 12, 13, 16].forEach(function (o, i) {
    ekle('Girişler', 'Giriş No', { 'Giriş No': bugun + '_' + no(o), 'Tarih': bugun, 'Saat': '1' + (2 + i % 3) + ':' + ('0' + (i * 7 + 5)).slice(-2), 'Öğrenci No': no(o), 'Öğrenci': adlar[o - 1] });
  });
}

function ornekSil_() {
  Object.keys(SEKMELER).forEach(function (ad) {
    const nolar = SEKMELER[ad].filter(function (b) { return / No$/.test(b); });
    if (!nolar.length) return;
    const hepsi = oku_(ad), kalan = hepsi.filter(function (x) { return !nolar.some(function (b) { return x[b].indexOf('ORN') === 0 || x[b].indexOf('_ORN') > -1; }); });
    if (kalan.length < hepsi.length) tabloYaz_(ad, kalan);
  });
}
