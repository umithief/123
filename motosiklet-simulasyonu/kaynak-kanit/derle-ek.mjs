// Kanıt dosyalarından simülasyonun ek sürüş verisini üretir: veri/simulasyon-ek-veri.json
//
//   node kaynak-kanit/derle-ek.mjs
//
// Ana veri dosyasının (motosiklet-modelleri.json) şeması sabittir; bu dosya ona dokunmaz.
// Alanlar yalnızca üreticinin / resmi TR distribütörünün sayfasındaki metinden okunur.
// Eşleşme yoksa alan null kalır; simülasyon o girdiyi "varsayım" diye işaretler.
import fs from 'node:fs';

const dir = new URL('./', import.meta.url);
const oku = (f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
const modeller = JSON.parse(fs.readFileSync(new URL('../veri/motosiklet-modelleri.json', dir), 'utf8')).modeller;

/** Devir: "8,600" "8.750" "10,750rpm'de" "11.000" → 8600, 8750, 10750, 11000 (nokta ve virgül binlik ayırıcıdır). */
function devir(s) {
  if (!s) return null;
  const n = Number(String(s).replace(/[.,\s]/g, ''));
  return n >= 3000 && n <= 16000 ? n : null;
}
/** Uzunluk (mm): "1.395" "1,325" "1410" → sayı */
function mm(s) {
  if (!s) return null;
  const n = Number(String(s).replace(/[.,\s]/g, ''));
  return n >= 500 && n <= 2000 ? n : null;
}
/** Lastik ölçüsü: "180/55ZR17", "80 / 100 18M/C", "130/70-13M/C", "90-100-10", "160 / 60R17M" */
function lastik(s) {
  const m = String(s || '').match(/(\d{2,3})\s*[/-]\s*(\d{2,3})\s*-?\s*Z?R?\s*-?\s*(\d{2})(?!\d)/);
  if (!m) return null;
  const [genislik, oran, jant] = m.slice(1).map(Number);
  if (genislik < 70 || genislik > 260 || oran < 40 || oran > 100 || jant < 10 || jant > 21) return null;
  return { genislik, oran, jant };
}
function silindir(s) {
  const t = String(s || '');
  if (/tek silindir|1 silindir|1-cylinder|tek silindirli/i.test(t)) return 1;
  if (/three-cylinder|3-silindir/i.test(t)) return 3;
  if (/(sıralı )?4 silindir/i.test(t)) return 4;
  if (/çift silindir|paralel 2 silindir|2[ -]silindir|2[ -]cylinder|paralel twin|2 silindirli/i.test(t)) return 2;
  return null;
}
const ilk = (t, re) => (t.match(re) || [])[1] || null;

const ek = {};
const yaz = (id, k) => {
  if (!modeller.some((m) => m.id === id)) return; // ana listede olmayan sayfalar atlanır
  ek[id] = k;
};

// ---------------------------------------------------------------- Honda (kategori: URL yolundan)
for (const f of ['honda-1.json', 'honda-2.json']) for (const p of oku(f).pages) {
  const t = p.snip;
  const yol = p.u.split('/');
  const tip = ilk(t, /Şanzıman Tipi(.{0,30}?)(?:Quick|Tüm)/) || '';
  yaz(yol.at(-2), {
    kategori: yol.at(-3),
    guc_devri: devir(ilk(t, /Maksimum Güç[^@]*@\s*([\d.,]+)/i)),
    tork_devri: devir(ilk(t, /Maksimum Tork[^@]*@\s*([\d.,]+)/i)),
    sanziman: /CVT/.test(tip) ? 'cvt' : /DCT/.test(tip) ? 'dct' : /MT/.test(tip) ? 'manuel' : null,
    vites: Number(ilk(t, /Vites Sayısı(\d) [İi]leri/)) || null,
    silindir: silindir(ilk(t, /Motor Tipi(.{0,90}?)Maksimum/)),
    dingil_mm: mm(ilk(t, /Dingil Mesafesi\s*([\d.,]+)\s*mm/)),
    sele_mm: mm(ilk(t, /Sele Yüksekliği\s*([\d.,]+)\s*mm/)),
    on_lastik: lastik(ilk(t, /Ön Lastik\s*([^\n]{0,24})/)),
    arka_lastik: lastik(ilk(t, /Arka Lastik\s*([^\n]{0,24})/)),
    son_hiz_kms: null,
  });
}

// ---------------------------------------------------------------- Yamaha
for (const f of ['yamaha-1.json', 'yamaha-2.json']) for (const p of oku(f).pages) {
  const s = p.spec;
  const yol = p.p.split('/').filter(Boolean);
  const guc = s['Maksimum güç'] || '';
  const tork = s['Maksimum tork'] || '';
  const d = (x) => devir(ilk(x, /([\d.,]{4,6})\s*(?:dev\/d|rpm)/));
  const sz = s['Şanzıman'] || '';
  yaz('yamaha-' + yol.at(-1).replace(/-2026$/, ''), {
    kategori: yol[0] === 'scooters' ? 'scooter' : yol[1],
    guc_devri: d(guc), tork_devri: d(tork),
    sanziman: /otomatik|V-Kayış/i.test(sz) ? 'cvt' : /vites/i.test(sz) ? 'manuel' : null,
    vites: Number(ilk(sz, /(\d) vites/)) || null,
    silindir: silindir(s['Motor tipi']),
    dingil_mm: mm(ilk(s['Tekerleklerarası mesafe'] || '', /([\d.,]+)\s*mm/)),
    sele_mm: mm(ilk(s['Sele yüksekliği'] || '', /([\d.,]+)\s*mm/)),
    on_lastik: lastik(s['Ön lastik']), arka_lastik: lastik(s['Arka lastik']),
    son_hiz_kms: null,
  });
}

// ---------------------------------------------------------------- KTM (devir, lastik ve son hız sayfada yok)
for (const p of oku('ktm-1.json').pages) {
  const s = p.spec;
  const ad = p.title.match(/20\d\d KTM (.+?) \| KTM/)[1];
  yaz('ktm-' + ad.toLowerCase().replace(/\s+/g, '-'), {
    kategori: p.u.split('/models/')[1].split('/')[0],
    guc_devri: null, tork_devri: null,
    sanziman: /speed/i.test(s.Transmission || '') ? 'manuel' : null,
    vites: Number(ilk(s.Transmission || '', /(\d)-speed/)) || null,
    silindir: silindir(s.Design),
    dingil_mm: mm(ilk(s.Wheelbase || '', /([\d.,]+)\s*mm/)),
    sele_mm: mm(ilk(s['Seat height'] || '', /([\d.,]+)(?:\/\d+)?\s*mm/)),
    on_lastik: null, arka_lastik: null, son_hiz_kms: null,
  });
}

// ---------------------------------------------------------------- BMW (son hız yayımlıyor; "üzerinde" → alt sınır)
for (const p of oku('bmw-1.json').pages) {
  const c = p.spec.split(' | ').map((x) => x.trim());
  const g = (re) => { const i = c.findIndex((x) => re.test(x)); return i < 0 ? '' : c[i + 1]; };
  const ad = p.title.split('|')[1].trim().replace(/^Yeni\s+/, '');
  const hiz = g(/^Azami hız$/);
  const sz = g(/^Şanzıman$/);
  const d = (x) => devir(ilk(x, /^([\d.,]{4,6})\s*dev/));
  yaz('bmw-' + ad.toLowerCase().replace(/\s+/g, '-'), {
    kategori: p.u.split('/models/')[1].split('/')[0],
    guc_devri: d(g(/^Nominal güç$/)), tork_devri: d(g(/^Maksimum tork$/)),
    sanziman: /CVT/.test(sz) ? 'cvt' : /6 dişli|altı ileri/.test(sz) ? 'manuel' : null,
    vites: /6 dişli|altı ileri/.test(sz) ? 6 : null,
    silindir: silindir(g(/^Tasarım$/)),
    dingil_mm: mm(ilk(g(/^Tekerlek arası mesafe/), /([\d.,]+)\s*mm/)),
    sele_mm: mm(ilk(g(/^Boş ağırlıkta sele/), /([\d.,]+)\s*mm/)),
    on_lastik: lastik(g(/^Ön lastik$/)), arka_lastik: lastik(g(/^Arka lastik$/)),
    son_hiz_kms: hiz ? { deger: Number(ilk(hiz, /(\d+)/)), alt_sinir: /üzerinde/.test(hiz.split('(')[0]) } : null,
  });
}

// ---------------------------------------------------------------- Suzuki (sayfada kategori yok → editör sınıflaması)
const SUZUKI_KATEGORI = { 'gsx-r125': 'supersport', 'gsx-s125': 'naked', 'address-125': 'scooter', 'gsx-8s': 'naked', 'gsx-8r': 'supersport', 'gsx-s1000': 'naked', 'v-strom-800': 'adventure' };
for (const p of oku('suzuki-1.json').pages) {
  const c = p.spec.split(' | ').map((x) => x.trim());
  const g = (re) => { const i = c.findIndex((x) => re.test(x)); return i < 0 ? '' : c[i + 1]; };
  const slug = p.u.split('/').pop().replace('.html', '');
  const sz = g(/^Şanzıman:?$/);
  yaz('suzuki-' + slug, {
    kategori: SUZUKI_KATEGORI[slug],
    guc_devri: devir(ilk(g(/^Maksimum Güç/), /\/\s*([\d.,]+)\s*min/)),
    tork_devri: devir(ilk(g(/^Maksimum Tork/), /\/\s*([\d.,]+)\s*min/)),
    sanziman: /CVT/.test(sz) ? 'cvt' : /6/.test(sz) ? 'manuel' : null,
    vites: Number(ilk(sz, /(\d) (?:vites|ileri)/)) || null,
    silindir: silindir(g(/^Motor [Tt]ipi/)),
    dingil_mm: mm(ilk(g(/^Dingil [Mm]esafesi/), /([\d.,]+)\s*mm/)),
    sele_mm: mm(ilk(g(/^(Sele|Oturma) [Yy]üksekliği/), /([\d.,]+)\s*mm/)),
    on_lastik: lastik(g(/^Ön lastik/i)), arka_lastik: lastik(g(/^Arka lastik/i)),
    son_hiz_kms: null,
  });
}

// ---------------------------------------------------------------- çıktı
const eksik = modeller.filter((m) => !ek[m.id]).map((m) => m.id);
if (eksik.length) throw new Error('ek veri üretilemeyen modeller: ' + eksik.join(', '));
const cikti = {
  surum: 1,
  aciklama: 'Sürüş simülasyonunun ek girdileri. Değerler üreticinin / resmi TR distribütörünün sayfasından okunmuştur; sayfada olmayan alan null’dır ve simülasyonda varsayımla doldurulur.',
  alan_notlari: {
    kategori: 'Resmi sitedeki ürün kategorisi (URL yolu). Suzuki sayfalarında kategori olmadığı için editör sınıflamasıdır.',
    son_hiz_kms: 'Üreticinin yayımladığı azami hız; alt_sinir: true ise "üzerinde" ifadesiyle verilmiştir. Yalnızca fizik modelini doğrulamak için kullanılır.',
  },
  modeller: modeller.map((m) => ({ id: m.id, ...ek[m.id], kaynak_url: m.kaynak_url, erisim_tarihi: m.erisim_tarihi })),
};
fs.writeFileSync(new URL('../veri/simulasyon-ek-veri.json', dir), JSON.stringify(cikti, null, 1) + '\n');
const say = {};
for (const m of cikti.modeller) for (const [a, v] of Object.entries(m)) if (v === null) (say[a] ||= []).push(m.id);
console.log(cikti.modeller.length, 'model → veri/simulasyon-ek-veri.json');
for (const [a, l] of Object.entries(say)) console.log(`  null ${a} (${l.length}): ${l.length > 12 ? '…' : l.join(', ')}`);
