// Simülasyon çekirdeği 1/2 – araç modeli (DOM yok; Node'da test edilir).
//
// Üreticinin yayımladığı değerlerden (güç, tork, tepe devirleri, ağırlık, şanzıman tipi, dingil
// mesafesi, lastik ölçüsü) çalışan bir motosiklet modeli kurar. Yayımlanmayan her büyüklük
// aşağıdaki VARSAYIM tablosundan gelir ve `girdiler` listesinde "varsayım" diye işaretlenir.

export const BIRIM = Object.freeze({ PS_KW: 0.73549875 });
export const sayiMi = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** Motor gücü (kW). Üretici kW yayımladıysa o; yalnızca beygir (PS) varsa çevrilir ve `yaklasik` işaretlenir. */
export function gucKw(m) {
  if (sayiMi(m?.guc_kw)) return { kw: m.guc_kw, yaklasik: false };
  if (sayiMi(m?.guc_hp)) return { kw: m.guc_hp * BIRIM.PS_KW, yaklasik: true };
  return null;
}

/**
 * Yayımlanmayan büyüklükler için varsayımlar.
 * CdA değerleri, üreticisi son hız yayımlayan modellerle (BMW) ve dergi ölçümleriyle
 * kalibre edildi; karşılaştırma test/referans.test.mjs içindedir.
 */
export const VARSAYIM = Object.freeze({
  g: 9.81, //                     m/s²
  surucuKg: 75, //                sürücü + ekipman, kg
  yakitYogunlugu: 0.745, //       kg/L (yalnızca kuru ağırlığa yakıt eklenirken)
  yuvarlanma: 0.015, //           lastik yuvarlanma direnci katsayısı
  tutus: Object.freeze({ kuru: 1.1, islak: 0.6 }), // lastik–asfalt tutuş katsayısı
  surucuPayi: 0.96, //            sürücünün şaha kalkma / tutuş sınırına yaklaşma oranı
  verim: Object.freeze({ manuel: 0.9, dct: 0.89, cvt: 0.8 }), // krank → arka teker
  vitesSuresi: Object.freeze({ manuel: 0.15, dct: 0.08, cvt: 0 }), // vites geçişinde güç kesintisi, s
  gucTorkOrani: 0.89, //          tepe güç devrindeki tork / tepe tork (veri ortalaması; devir yayımlanmamışsa)
  torkDevriOrani: 0.75, //        tepe tork devri / tepe güç devri (veri ortalaması)
  varsayilanGucDevri: 9000, //    tork da yayımlanmamışsa tepe güç devri, d/d
  kesiciOrani: 1.1, //            devir kesici / tepe güç devri
  kalkisDevriOrani: 0.62, //      debriyaj kaydırılırken tutulan devir / tepe güç devri
  rolantiDevri: 1300, //          d/d
  motorAtaleti: 3e-5, //          kg·m² / cc (krank + volan)
  tekerAtaleti: 0.55, //          kg·m² (teker başına)
  dingil: 1.42, //                m
  sele: 0.81, //                  m
  arkaLastik: Object.freeze({ genislik: 160, oran: 60, jant: 17 }),
  onLastik: Object.freeze({ genislik: 120, oran: 70, jant: 17 }),
});

/** 8750 → "8.750", 67.5 → "67,5" */
const yazi = (x) => {
  const [tam, ondalik] = String(x).split('.');
  return tam.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (ondalik ? ',' + ondalik : '');
};

/** Gövde tipi: resmi kategori → sürükleme alanı (CdA, m²) ve çizim siluetleri. */
const GOVDE = Object.freeze({
  naked: { cdA: 0.42 }, sport: { cdA: 0.37 }, adventure: { cdA: 0.54 }, scooter: { cdA: 0.44 }, 'maxi-scooter': { cdA: 0.58 }, touring: { cdA: 0.5 },
});
export function govdeTipi(kategori, cc) {
  if (/scooter|urban_mobility/.test(kategori || '')) return cc > 200 ? 'maxi-scooter' : 'scooter';
  if (/supersport/.test(kategori || '')) return 'sport';
  if (/adventure/.test(kategori || '')) return 'adventure';
  if (/sport-touring|touring/.test(kategori || '')) return 'touring';
  return 'naked'; // naked, hyper-naked, roadster, sport-heritage, supermoto
}

/** Lastik ölçüsünden yarıçap (m): 180/55-17 → jant yarıçapı + yanak yüksekliği */
export function lastikYaricapi(l) {
  return (l.jant * 25.4) / 2000 + (l.genislik * l.oran) / 100000;
}

/** ISA atmosferi: rakım (m) ve sıcaklık (°C) → hava yoğunluğu, kg/m³ */
export function havaYogunlugu(rakim = 0, sicaklik = 20) {
  return (101325 * (1 - 2.25577e-5 * rakim) ** 5.25588) / (287.05 * (sicaklik + 273.15));
}
const RHO_REF = havaYogunlugu(0, 20);

/**
 * Tam gaz tork eğrisi (Nm), devir n (d/d). Üreticinin iki noktasından geçer:
 *   (tepe tork devri, tepe tork) – eğim 0
 *   (tepe güç devri, tepe güç / ω) – eğim −T/n; böylece güç tam bu devirde en yüksektir
 * Arası Hermite kübiği; altı yumuşak düşüş, üstü kesiciye kadar hızlanan düşüş.
 */
export function torkEgrisi(e, n) {
  if (n >= e.kesici) return 0;
  if (n <= e.nT) {
    const x = (e.nT - n) / e.nT;
    return e.Tm * (1 - 0.55 * x * x);
  }
  if (n <= e.nP) {
    const h = e.nP - e.nT;
    const u = (n - e.nT) / h;
    const u2 = u * u;
    const u3 = u2 * u;
    return e.Tm * (2 * u3 - 3 * u2 + 1) + e.Tp * (3 * u2 - 2 * u3) + e.egimP * h * (u3 - u2);
  }
  const d = (n - e.nP) / e.nP;
  return e.Tp * (1 - d - 6 * d * d);
}

/** Vites oranları (toplam oran, motor devri / teker devri). Oranlar yayımlanmadığı için tipik bir dizidir. */
const ADIM_AGIRLIK = { 5: [1.3, 1.1, 0.9, 0.7], 6: [1.35, 1.22, 1.05, 0.81, 0.57] };
function vitesKutusu(sayi, sonOran, yayilim) {
  const a = ADIM_AGIRLIK[sayi] || Array.from({ length: sayi - 1 }, () => 1);
  const toplam = a.reduce((x, y) => x + y, 0);
  const oranlar = [sonOran];
  for (let i = a.length - 1; i >= 0; i--) oranlar.unshift(oranlar[0] * Math.exp((Math.log(yayilim) * a[i]) / toplam));
  return oranlar;
}

export const KOSUL = Object.freeze({ surucuKg: 75, zemin: 'kuru', ruzgar: 0, egim: 0, rakim: 0, sicaklik: 20 });

/**
 * @param m   ana veri kaydı (motosiklet-modelleri.json)
 * @param ek  ek sürüş verisi (simulasyon-ek-veri.json) – olmayabilir
 * @param kosul KOSUL alanları (ruzgar km/s: + karşıdan; egim %: + yokuş yukarı)
 * @returns {object|null} güç veya ağırlık yayımlanmamışsa null
 */
export function aracKur(m, ek = {}, kosul = KOSUL) {
  const V = VARSAYIM;
  const k = { ...KOSUL, ...kosul };
  const guc = gucKw(m);
  if (!guc || !sayiMi(m?.agirlik_kg)) return null;
  const girdiler = [];
  const al = (ad, deger, varsayim, yaz = (x) => x) => {
    const uretici = deger !== null && deger !== undefined;
    const v = uretici ? deger : varsayim;
    girdiler.push({ ad, deger: yaz(v), uretici });
    return v;
  };

  // --- kütle
  let kutle = m.agirlik_kg + k.surucuKg;
  if (m.agirlik_tipi === 'kuru' && sayiMi(m.depo_l)) kutle += m.depo_l * V.yakitYogunlugu;
  const agirlikKuvveti = kutle * V.g;

  // --- motor
  const P = guc.kw * 1000;
  let nP = ek.guc_devri ?? null;
  let nT = ek.tork_devri ?? null;
  const nPv = sayiMi(m.tork_nm) ? (P / (V.gucTorkOrani * m.tork_nm)) * (30 / Math.PI) : V.varsayilanGucDevri;
  nP = al('Tepe güç devri', nP, Math.round(nPv / 50) * 50, (x) => `${yazi(x)} d/d`);
  const Tp = (P * 30) / (Math.PI * nP);
  const Tm = Math.max(al('Tepe tork', sayiMi(m.tork_nm) ? m.tork_nm : null, Math.round((Tp / V.gucTorkOrani) * 10) / 10, (x) => `${yazi(x)} Nm`), Tp * 1.005);
  nT = al('Tepe tork devri', nT, Math.round((nP * V.torkDevriOrani) / 50) * 50, (x) => `${yazi(x)} d/d`);
  nT = Math.min(nT, nP * 0.9); // iki tepe aynı devirde yayımlanmışsa (F 800 GS) eğri yine tanımlı kalsın
  // Hermite eğiminin taşmaması için Fritsch–Carlson sınırı
  const egimP = Math.max(-Tp / nP, (-3 * (Tm - Tp)) / (nP - nT));
  const yogunluk = havaYogunlugu(k.rakim, k.sicaklik);
  const motor = { P, nP, nT, Tm, Tp, egimP, kesici: nP * V.kesiciOrani, rolanti: V.rolantiDevri, olcek: yogunluk / RHO_REF, atalet: V.motorAtaleti * (m.cc || 500) };

  // --- şasi
  const dingil = al('Dingil mesafesi', ek.dingil_mm ?? null, V.dingil * 1000, (x) => `${yazi(x)} mm`) / 1000;
  const sele = (ek.sele_mm ?? V.sele * 1000) / 1000;
  const arka = al('Arka lastik', ek.arka_lastik ?? null, V.arkaLastik, (x) => `${x.genislik}/${x.oran}-${x.jant}`);
  const on = ek.on_lastik ?? V.onLastik;
  const r = lastikYaricapi(arka) * 0.98; // yük altında ezilme
  const tip = govdeTipi(ek.kategori, m.cc);
  const cdA = GOVDE[tip].cdA;
  girdiler.push({ ad: 'Hava direnci alanı (CdA)', deger: `${yazi(cdA)} m²`, uretici: false });

  // --- kalkış sınırı: şaha kalkma ve tutuş (sürücü + motosiklet ağırlık merkezi)
  const hAm = 0.8 * sele; //          ağırlık merkezi yüksekliği
  const arkaMesafe = 0.49 * dingil; // ağırlık merkezinin arka teker temasından uzaklığı
  const mu = V.tutus[k.zemin] ?? V.tutus.kuru;
  const teta = Math.atan(k.egim / 100);
  const aSaha = (V.g * arkaMesafe) / hAm;
  const payda = dingil - mu * hAm;
  const aTutus = payda > 0.05 ? (mu * V.g * (dingil - arkaMesafe)) / payda : Infinity;
  const Fmax = kutle * Math.min(aSaha, aTutus) * V.surucuPayi * Math.cos(teta);
  const sinir = aTutus < aSaha ? 'tutus' : 'saha';

  // --- şanzıman
  const sanziman = al('Şanzıman', ek.sanziman ?? null, 'manuel', (x) => ({ manuel: `${ek.vites || 6} vites, düz`, dct: `${ek.vites || 6} vites, çift kavrama (DCT)`, cvt: 'Otomatik, kademesiz (CVT)' })[x]);
  const verim = V.verim[sanziman];
  const roll = V.yuvarlanma * agirlikKuvveti;
  // Dişliler standart koşulda seçilir (koşul değişince motosikletin dişlisi değişmez).
  const kStd = m.agirlik_kg + V.surucuKg;
  const direncGucu = (v) => (0.5 * RHO_REF * cdA * v * v + V.yuvarlanma * kStd * V.g) * v;
  let lo = 5; let hi = 120;
  for (let i = 0; i < 50; i++) { const o = (lo + hi) / 2; if (direncGucu(o) > P * verim) hi = o; else lo = o; }
  const vDirenc = lo; // tekerdeki tepe gücün hava + yuvarlanma direncini karşıladığı hız
  const sonOran = (((nP * Math.PI) / 30) * r) / (vDirenc * 1.01);
  const gucAgirlik = guc.kw / kStd; // kW/kg, sürücü dahil
  const yayilim = Math.min(3.15, Math.max(2.45, 3.25 - 2.2 * gucAgirlik));
  const vitesler = sanziman === 'cvt' ? null : vitesKutusu(ek.vites || 6, sonOran, yayilim);
  if (vitesler) girdiler.push({ ad: 'Vites oranları', deger: 'tipik dizi', uretici: false });
  const cvt = sanziman === 'cvt' ? { tutulan: nP * 0.97, enUzun: sonOran * 0.97, enKisa: sonOran * 0.97 * 2.9, kavrama: nP * 0.5 } : null;

  return {
    id: m.id, tip, motor, kutle, r, dingil, sele, on, arka, cdA, verim, sanziman, vitesler, cvt, vDirenc,
    yogunluk, roll: roll * Math.cos(teta), egimKuvveti: agirlikKuvveti * Math.sin(teta), ruzgar: k.ruzgar / 3.6,
    Fmax, sinir, aSaha, silindir: ek.silindir ?? (m.cc > 900 ? 4 : m.cc > 420 ? 2 : 1),
    vitesSuresi: V.vitesSuresi[sanziman], tekerKutlesi: (2 * V.tekerAtaleti) / (r * r), yaklasik: guc.yaklasik,
    kalkisDevri: nP * V.kalkisDevriOrani, girdiler, kosul: k,
  };
}
