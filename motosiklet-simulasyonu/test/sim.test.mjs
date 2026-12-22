// Simülasyon çekirdeği: tork eğrisi, vites, kalkış sınırı, dinamik ve koşullar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelleriOku } from '../veri/oku.mjs';
import { aracKur, torkEgrisi, lastikYaricapi, havaYogunlugu, govdeTipi, VARSAYIM } from '../src/sim/arac.js';
import { ADIM, yeniDurum, adim, hazirla, gecis, idealKosu, tekerDevri } from '../src/sim/dinamik.js';
import { aracHazirla, beklenen, gucKw } from '../src/hesap.js';

const MODELLER = modelleriOku();
const M = (id) => MODELLER.find((m) => m.id === id);
const ARACLAR = MODELLER.map((m) => [m, aracHazirla(m)]).filter(([, a]) => a);
const yakin = (a, b, pay, ad) => assert.ok(Math.abs(a - b) <= pay, `${ad}: ${a} ≠ ${b} (±${pay})`);

test('tork eğrisi üreticinin tepe güç ve tepe torkundan geçer, hiçbir devirde aşmaz (tüm modeller)', () => {
  for (const [m, a] of ARACLAR) {
    const e = a.motor;
    const guc = (n) => (torkEgrisi(e, n) * n * Math.PI) / 30 / 1000;
    yakin(guc(e.nP), gucKw(m).kw, 1e-6, `${m.id} tepe güç`);
    if (m.tork_nm && e.Tm === m.tork_nm) yakin(torkEgrisi(e, e.nT), m.tork_nm, 1e-9, `${m.id} tepe tork`);
    for (let n = 1000; n < e.kesici; n += 50) {
      const T = torkEgrisi(e, n);
      assert.ok(T > 0 && T <= e.Tm * 1.001, `${m.id} ${n} d/d tork ${T}`);
      assert.ok(guc(n) <= gucKw(m).kw * 1.012, `${m.id} ${n} d/d güç ${guc(n)} > ${gucKw(m).kw}`);
    }
    assert.equal(torkEgrisi(e, e.kesici), 0);
  }
});

test('üreticinin yayımladığı girdiler kullanılır, yayımlanmayanlar "varsayım" diye işaretlenir', () => {
  for (const [m, a] of ARACLAR) {
    const g = Object.fromEntries(a.girdiler.map((x) => [x.ad, x]));
    assert.equal(g['Tepe güç devri'].uretici, m.ek.guc_devri !== null, m.id);
    assert.equal(g['Tepe tork devri'].uretici, m.ek.tork_devri !== null, m.id);
    assert.equal(g['Dingil mesafesi'].uretici, m.ek.dingil_mm !== null, m.id);
    assert.equal(g['Arka lastik'].uretici, m.ek.arka_lastik !== null, m.id);
    assert.equal(g['Şanzıman'].uretici, m.ek.sanziman !== null, m.id);
    assert.equal(g['Hava direnci alanı (CdA)'].uretici, false);
    if (m.ek.guc_devri) assert.equal(a.motor.nP, m.ek.guc_devri);
    if (m.ek.dingil_mm) yakin(a.dingil * 1000, m.ek.dingil_mm, 1e-9, m.id);
  }
});

test('vites kutusu: vites sayısı veriden, oranlar azalan; CVT’de vites yok', () => {
  for (const [m, a] of ARACLAR) {
    if (m.ek.sanziman === 'cvt') { assert.equal(a.vitesler, null, m.id); assert.ok(a.cvt.enKisa > a.cvt.enUzun); continue; }
    assert.equal(a.vitesler.length, m.ek.vites || 6, m.id);
    for (let i = 1; i < a.vitesler.length; i++) assert.ok(a.vitesler[i] < a.vitesler[i - 1], m.id);
    for (const n of a.vitesDevri.slice(0, -1)) assert.ok(n >= a.motor.nT && n <= a.motor.kesici, `${m.id} vites devri ${n}`);
  }
});

test('ideal vites noktaları gerçekten en iyisi: erken ya da geç vites süreyi uzatır', () => {
  for (const id of ['yamaha-mt-07', 'honda-cb650r', 'yamaha-r3']) {
    const ideal = idealKosu(aracHazirla(M(id)), { hizlar: [], mesafeler: [400] }).mesafe[400];
    for (const k of [0.8, 0.9, 1.05]) {
      const a = aracHazirla(M(id));
      a.vitesDevri = a.vitesDevri.map((n) => Math.min(n * k, a.motor.kesici * 0.999));
      const t = idealKosu(a, { hizlar: [], mesafeler: [400] }).mesafe[400];
      assert.ok(t >= ideal - 0.02, `${id} ×${k}: ${t} < ${ideal}`);
    }
  }
});

test('arka teker kuvveti kalkış sınırını (şaha kalkma / tutuş) hiçbir adımda aşmaz', () => {
  for (const id of ['yamaha-mt-09', 'honda-cb650r', 'honda-pcx125']) {
    for (const zemin of ['kuru', 'islak']) {
      const a = aracHazirla(M(id), { zemin });
      const d = yeniDurum(); d.gaz = 1;
      for (let i = 0; i < 5 / ADIM; i++) { adim(a, d, { gaz: 1, otomatik: true }); assert.ok(d.F <= a.Fmax + 1e-9 && d.a < VARSAYIM.g * 1.1); }
    }
  }
});

test('enerji korunumu: tekerin yaptığı iş = kinetik enerji + dirençler', () => {
  const a = aracHazirla(M('yamaha-mt-07')); a.tekerKutlesi = 0; a.motor.atalet = 0; // dönen kütle ayrı terim; burada kapatılır
  const d = yeniDurum(); d.gaz = 1; let is = 0;
  while (d.t < 12) {
    const v0 = d.v;
    adim(a, d, { gaz: 1, otomatik: true });
    const v = (v0 + d.v) / 2;
    is += (d.F - 0.5 * a.yogunluk * a.cdA * v0 * v0 - (v0 > 0.05 ? a.roll : 0)) * v * ADIM;
  }
  const ek = 0.5 * a.kutle * d.v * d.v;
  yakin(is / ek, 1, 0.002, 'iş / kinetik enerji');
});

test('adım süresi yakınsamış: 1/240 s ile 1/960 s arasında fark < %0,5', () => {
  for (const id of ['yamaha-mt-07', 'yamaha-mt-125', 'honda-pcx125']) {
    const kos = (dt) => {
      const a = aracHazirla(M(id)); const d = yeniDurum(); d.gaz = 1;
      for (;;) { const [t, v, x] = [d.t, d.v, d.x]; adim(a, d, { gaz: 1, otomatik: true }, dt); const c = gecis(d, t, v, x, 'x', 400); if (c) return c.t; }
    };
    const [k, i] = [kos(ADIM), kos(ADIM / 4)];
    yakin(k / i, 1, 0.005, id);
  }
});

test('koşullar fiziksel yönde etki eder', () => {
  for (const id of ['yamaha-mt-07', 'honda-cb500-hornet', 'yamaha-r3']) {
    const t = (k) => beklenen(M(id), '400', k).t;
    const std = t({});
    assert.ok(t({ zemin: 'islak' }) >= std, `${id} ıslak`);
    assert.ok(t({ ruzgar: 30 }) > std && t({ ruzgar: -30 }) < std, `${id} rüzgâr`);
    assert.ok(t({ egim: 6 }) > std && t({ egim: -6 }) < std, `${id} eğim`);
    assert.ok(t({ rakim: 2000 }) > std, `${id} rakım`);
    assert.ok(t({ surucuKg: 110 }) > std && t({ surucuKg: 55 }) < std, `${id} sürücü`);
  }
  assert.ok(beklenen(M('yamaha-mt-09'), '100', { zemin: 'islak' }).t > beklenen(M('yamaha-mt-09'), '100', {}).t * 1.2, 'güçlü motorda ıslak zemin belirgin yavaşlatır');
});

test('vites kesintisi son hız sanılmaz: yokuşta ve rüzgâra karşı ulaşılabilen 100 km/s bulunur', () => {
  const b = beklenen(M('bmw-f-450-gs'), '100', { zemin: 'islak', ruzgar: 30, egim: 3 });
  assert.ok(b.t > 8 && b.t < 16, `F 450 GS: ${b.t}`);
});

test('dururken geri kaymaz; gaz kapanınca yavaşlar; kesicide kuvvet kesilir', () => {
  const a = aracHazirla(M('honda-monkey'), { egim: 8 });
  const d = yeniDurum();
  for (let i = 0; i < 480; i++) adim(a, d, { gaz: 0 });
  assert.equal(d.x, 0); assert.equal(d.v, 0);

  const b = aracHazirla(M('yamaha-mt-07')); const e = yeniDurum(); e.gaz = 1;
  let kesildi = false;
  for (let i = 0; i < 6 / ADIM; i++) { adim(b, e, { gaz: 1, otomatik: false }); if (e.kesici && e.F === 0) kesildi = true; }
  assert.equal(e.vites, 1); assert.ok(kesildi, 'manuel sürüşte birinci viteste kesiciye girmeli');
  assert.ok(tekerDevri(b, e.v, 1) <= b.motor.kesici * 1.01);
  const v = e.v; for (let i = 0; i < 240; i++) adim(b, e, { gaz: 0 });
  assert.ok(e.v < v - 1);
});

test('yardımcılar: lastik yarıçapı, hava yoğunluğu, gövde tipi', () => {
  yakin(lastikYaricapi({ genislik: 180, oran: 55, jant: 17 }), 0.3149, 1e-4, '180/55-17');
  yakin(havaYogunlugu(0, 20), 1.204, 0.002, 'deniz seviyesi');
  yakin(havaYogunlugu(2000, 20) / havaYogunlugu(0, 20), 0.785, 0.005, '2000 m');
  assert.equal(govdeTipi('urban_mobility', 350), 'maxi-scooter');
  assert.equal(govdeTipi('scooter', 125), 'scooter');
  assert.equal(govdeTipi('naked', 689), 'naked');
});

test('güç ya da ağırlık yayımlanmamışsa araç kurulmaz', () => {
  assert.equal(aracKur(M('bmw-f-900-gs')), null);
  assert.equal(aracKur({ agirlik_kg: 180 }), null);
  assert.equal(hazirla(null), null);
  assert.equal(beklenen(M('bmw-f-900-gs'), '400'), null);
});
