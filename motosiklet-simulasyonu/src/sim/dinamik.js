// Simülasyon çekirdeği 2/2 – boylamasına dinamik (DOM yok).
//
//   (m + m_atalet) · dv/dt = F_teker − ½·ρ·CdA·(v + v_rüzgâr)·|v + v_rüzgâr| − Crr·m·g·cosθ − m·g·sinθ
//   F_teker = min( T(n)·G·η / r , F_şaha/tutuş )
//
// Aynı adim() fonksiyonu hem tablodaki tahmini 0-100 süresini hem canlı yarışı üretir.
import { torkEgrisi } from './arac.js';

export const ADIM = 1 / 240; // s
/** Hız bu kadar süre artmazsa motosiklet son hızındadır, s */
export const SABIT_HIZ_SURESI = 1;
const W2N = 30 / Math.PI;

export function yeniDurum() {
  return { t: 0, x: 0, v: 0, a: 0, n: 1300, vites: 1, gaz: 0, kesinti: 0, kesici: false, kayma: true, sinirda: false, F: 0 };
}

/** Belirli viteste teker hızından motor devri */
export const tekerDevri = (arac, v, vites) => (v / arac.r) * arac.vitesler[vites - 1] * W2N;

/** Tam gazda arka tekerdeki kuvvet (şaha/tutuş sınırı uygulanmadan) */
function manuelKuvvet(arac, v, vites) {
  const nt = tekerDevri(arac, v, vites);
  const n = vites === 1 ? Math.max(nt, arac.kalkisDevri) : Math.max(nt, arac.motor.rolanti);
  return (torkEgrisi(arac.motor, n) * arac.motor.olcek * arac.vitesler[vites - 1] * arac.verim) / arac.r;
}

/** Bir üst vitese geçmenin kazandırdığı ilk devir (ideal vites noktası), d/d */
export function idealVitesDevri(arac, vites) {
  if (!arac.vitesler || vites >= arac.vitesler.length) return arac.motor.kesici;
  const G = arac.vitesler[vites - 1];
  for (let n = arac.motor.nT; n < arac.motor.kesici * 0.985; n += 25) {
    const v = (n / W2N / G) * arac.r;
    // İkisi de kalkış sınırındaysa üst vitesin kazancı yoktur; sınırın altına inilene kadar beklenir.
    if (Math.min(manuelKuvvet(arac, v, vites), arac.Fmax) < Math.min(manuelKuvvet(arac, v, vites + 1), arac.Fmax)) return n;
  }
  return arac.motor.kesici * 0.985;
}

/**
 * Bir zaman adımı. girdi: { gaz: 0..1, yukselt: bool, otomatik: bool }
 * Durumu yerinde günceller; yeni nesne üretmez (kare başına çöp yok).
 */
export function adim(arac, d, girdi, dt = ADIM) {
  const mot = arac.motor;
  // Gaz kolu ~0,1 s'de açılır/kapanır
  const hedef = girdi.gaz ? girdi.gaz : 0;
  d.gaz += Math.max(-dt / 0.07, Math.min(dt / 0.09, hedef - d.gaz));
  let F = 0;
  let ek = arac.tekerKutlesi;

  if (arac.cvt) {
    // --- CVT: varyatör motoru tepe güce yakın bir devirde tutar, oran hızla değişir
    const c = arac.cvt;
    const w = d.v / arac.r;
    const nKisa = w * c.enKisa * W2N;
    const nUzun = w * c.enUzun * W2N;
    const istenen = mot.rolanti + (c.tutulan - mot.rolanti) * Math.max(0.25, d.gaz);
    let n; let G;
    if (nKisa < istenen) { G = c.enKisa; n = Math.max(nKisa, Math.min(istenen, c.kavrama + d.v * 60)); d.kayma = nKisa < c.kavrama; } // en kısa oran + santrifüj debriyaj
    else if (nUzun > istenen) { G = c.enUzun; n = nUzun; d.kayma = false; }
    else { n = istenen; G = n / W2N / Math.max(w, 1e-6); d.kayma = false; }
    n = d.gaz > 0.02 ? n : Math.max(mot.rolanti, Math.min(n, nKisa));
    d.kesici = n >= mot.kesici;
    const T = torkEgrisi(mot, Math.min(n, mot.kesici)) * mot.olcek * d.gaz;
    F = (T * G * arac.verim) / arac.r;
    if (!d.kayma) ek += (mot.atalet * G * G) / (arac.r * arac.r) * 0.3;
    d.n += (n - d.n) * Math.min(1, dt / 0.06);
  } else {
    const son = arac.vitesler.length;
    if (girdi.yukselt && d.vites < son && d.kesinti <= 0) { d.vites += 1; d.kesinti = arac.vitesSuresi; }
    if (girdi.otomatik && d.kesinti <= 0) {
      if (d.vites < son && d.gaz > 0.5 && d.n >= arac.vitesDevri[d.vites - 1]) { d.vites += 1; d.kesinti = arac.vitesSuresi; }
      else if (d.vites > 1 && d.gaz < 0.1 && tekerDevri(arac, d.v, d.vites) < mot.rolanti * 1.6) d.vites -= 1;
    }
    const G = arac.vitesler[d.vites - 1];
    const nt = tekerDevri(arac, d.v, d.vites);
    d.kayma = d.vites === 1 && nt < arac.kalkisDevri;
    const n = d.kayma && d.gaz > 0.02 ? Math.max(nt, mot.rolanti + (arac.kalkisDevri - mot.rolanti) * Math.min(1, d.gaz * 1.2)) : Math.max(nt, mot.rolanti);
    if (n >= mot.kesici) d.kesici = true; else if (n < mot.kesici * 0.985) d.kesici = false;
    if (d.kesinti > 0) d.kesinti -= dt;
    else if (d.gaz > 0.02) {
      if (!d.kesici) F = (torkEgrisi(mot, n) * mot.olcek * d.gaz * G * arac.verim) / arac.r;
    } else if (!d.kayma) F = -(0.08 * mot.Tm * (n / mot.nP + 0.4) * G) / arac.r; // motor freni
    if (!d.kayma) ek += (mot.atalet * G * G) / (arac.r * arac.r);
    d.n += (Math.min(n, mot.kesici) - d.n) * Math.min(1, dt / 0.03);
  }

  d.sinirda = F > arac.Fmax;
  if (d.sinirda) F = arac.Fmax;
  d.F = F;
  const vh = d.v + arac.ruzgar;
  let direnc = 0.5 * arac.yogunluk * arac.cdA * vh * Math.abs(vh) + arac.egimKuvveti;
  if (d.v > 0.05) direnc += arac.roll;
  let a = (F - direnc) / (arac.kutle + ek);
  if (d.v <= 0.05 && F <= Math.max(0, direnc) + arac.roll) a = 0; // dururken geri kaymaz (fren basılı)
  d.v = Math.max(0, d.v + a * dt);
  d.a = d.v > 0 ? a : 0;
  d.x += d.v * dt;
  d.t += dt;
  return d;
}

/** Vites noktalarını bir kez hesaplar (aracKur'dan sonra çağrılır). */
export function hazirla(arac) {
  if (arac && arac.vitesler) arac.vitesDevri = arac.vitesler.map((_, i) => idealVitesDevri(arac, i + 1));
  return arac;
}

/** Bir adım içinde hedefin geçildiği anı doğrusal ara değerle bulur (adım süresinden bağımsız zaman). */
export function gecis(d, t0, v0, x0, alan, hedef) {
  const bas = alan === 'v' ? v0 : x0;
  const son = alan === 'v' ? d.v : d.x;
  if (son < hedef || bas >= hedef) return null;
  const k = son === bas ? 1 : (hedef - bas) / (son - bas);
  return { t: t0 + (d.t - t0) * k, v: (v0 + (d.v - v0) * k) * 3.6 };
}

/**
 * İdeal koşu: tepki süresi yok, tam gaz, en iyi vites noktaları.
 * @returns hiz[km/s] ve mesafe[m] için süre (s), cizgi[m] için hız (km/s), sonHiz (km/s),
 *          iz: her `iz` adımda [t, km/s, m, vites], vitesler: geçiş anları
 */
export function idealKosu(arac, { hizlar = [60, 80, 100, 140, 150, 200], mesafeler = [100, 200, 400, 1000], sinir = 60, iz = 0 } = {}) {
  const d = yeniDurum();
  const g = { gaz: 1, yukselt: false, otomatik: true };
  d.gaz = 1;
  const s = { hiz: {}, mesafe: {}, cizgi: {}, iz: [], vitesler: [] };
  let sabit = 0; // hızın artmadığı ardışık süre; vites kesintisi (≤ 0,15 s) son hız sanılmasın
  for (let k = 0; d.t < sinir; k++) {
    if (iz && k % iz === 0) s.iz.push([d.t, d.v * 3.6, d.x, d.vites]);
    const t0 = d.t; const v0 = d.v; const x0 = d.x; const den = d.vites;
    adim(arac, d, g);
    if (d.vites > den) s.vitesler.push({ t: t0, v: v0 * 3.6, den });
    for (const h of hizlar) if (s.hiz[h] === undefined) { const c = gecis(d, t0, v0, x0, 'v', h / 3.6); if (c) s.hiz[h] = c.t; }
    for (const m of mesafeler) if (s.mesafe[m] === undefined) { const c = gecis(d, t0, v0, x0, 'x', m); if (c) { s.mesafe[m] = c.t; s.cizgi[m] = c.v; } }
    sabit = d.a < 0.004 ? sabit + ADIM : 0;
    if (sabit > SABIT_HIZ_SURESI && mesafeler.every((m) => s.mesafe[m] !== undefined)) break;
  }
  s.sonHiz = d.v * 3.6;
  return s;
}
