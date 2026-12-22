// Yan görünüm sahnesi: bozkırda beton plakalı bir pist. Saf Canvas; tüm görseller kodla çizilir.
//
// Derinlik: her yatay katmanın bir z çarpanı vardır (ekran x = merkez + (dünya − kamera)·ölçek·z).
// Sabit katmanlar ve motosiklet gövdeleri ekran dışı tuvallere bir kez çizilir; kare başına yalnızca
// kopyalanır. Kare başına nesne üretilmez.
import { RENK, geometri, govdeCiz, tekerCiz, surucuCiz, salincakCiz, catalCiz, onCamurluk } from './motosiklet.js';
import { lastikYaricapi } from '../sim/arac.js';

const UFUK = 0.4;
const YOL_UST = 0.56;
const SERIT = { b: 0.71, a: 0.905 };
const zY = (y) => 0.66 + ((y - YOL_UST) / (1 - YOL_UST)) * 0.46;
const PLAKA = 7.5; // beton plaka boyu, m

const HAVA = {
  kuru: { gok: ['#86b2cc', '#c9dbe0', '#f4e6c8'], dag: '#8a9db0', kar: '#eef3f5', tepe: ['#a99a72', '#c4ab74'], ot: ['#c2a765', '#a98f52'], yol: ['#767a7b', '#5b5f61'], serit: 'rgba(246,244,236,.92)' },
  islak: { gok: ['#6f8593', '#98a8b0', '#c3cbcc'], dag: '#76858f', kar: '#c9d2d6', tepe: ['#7f7a63', '#938a68'], ot: ['#8c8258', '#766d49'], yol: ['#4c5154', '#33383b'], serit: 'rgba(228,232,230,.85)' },
};

const rast = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const sinirla = (v, a, b) => (v < a ? a : v > b ? b : v);
function tuvalYap(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  return [c, x];
}

export function sahneKur(ctx, { yarisci, mesafe, kosul, azHareket }) {
  const hava = HAVA[kosul.zemin] || HAVA.kuru;
  const islak = kosul.zemin === 'islak';
  const egimAcisi = Math.atan(kosul.egim / 100);
  const bitisX = mesafe || null;
  let w = 1; let h = 1; let dpr = 1; let S0 = 80; let S = 80; let kam = 0; let kamFark = null; let yalniz = false;
  let arkaPlan; let agac; let agacW = 1400; let tribun; let leke; let doku; let dokuW = 512;
  const duman = Array.from({ length: 40 }, () => ({ o: 0, x: 0, y: 0, z: 1, r: 0, vx: 0 }));
  let dumanI = 0;

  for (const y of yarisci) { y.g = geometri(y.arac); y.renk = RENK[y.slot]; y.pitch = 0; y.kalkma = 0; y.aci = 0; y.cokme = 0; }

  // ---------------------------------------------------------------- ekran dışı katmanlar
  function arkaPlanCiz() {
    const W = w * 1.25;
    const [c, x] = tuvalYap(W, h * 0.6, dpr);
    const u = h * UFUK;
    let g = x.createLinearGradient(0, 0, 0, u);
    g.addColorStop(0, hava.gok[0]); g.addColorStop(0.62, hava.gok[1]); g.addColorStop(1, hava.gok[2]);
    x.fillStyle = g; x.fillRect(0, 0, W, u + 2);
    // ince bulut bantları
    x.fillStyle = 'rgba(255,255,255,.22)';
    for (let i = 0; i < 6; i++) { x.beginPath(); x.ellipse(W * rast(i + 3), u * (0.16 + 0.4 * rast(i + 40)), W * (0.08 + 0.1 * rast(i + 9)), u * 0.018, 0, 0, 6.283); x.fill(); }
    // karlı volkanik dağ
    const dx = W * 0.62; const dw = Math.min(W * 0.36, 460); const dh = u * 0.62;
    const yamac = (k) => { // k: 0 etek … 1 zirve
      x.lineTo(dx - dw * (1 - k) ** 1.35 - dw * 0.05, u - dh * k);
    };
    x.fillStyle = hava.dag; x.beginPath(); x.moveTo(dx - dw * 1.1, u);
    for (let k = 0; k <= 1.001; k += 0.08) yamac(k);
    x.lineTo(dx - dw * 0.012, u - dh * 0.965); x.lineTo(dx + dw * 0.04, u - dh * 0.985);
    for (let k = 0.97; k >= -0.001; k -= 0.08) x.lineTo(dx + dw * (1 - k) ** 1.25 + dw * 0.05, u - dh * k);
    x.lineTo(dx + dw * 1.15, u); x.closePath(); x.fill();
    x.fillStyle = hava.kar; x.beginPath(); x.moveTo(dx - dw * 0.05, u - dh);
    x.lineTo(dx - dw * 0.012, u - dh * 0.965); x.lineTo(dx + dw * 0.04, u - dh * 0.985);
    for (const [px, py] of [[0.13, 0.84], [0.2, 0.7], [0.15, 0.73], [0.13, 0.62], [0.07, 0.72], [0.03, 0.58], [-0.03, 0.71], [-0.08, 0.63], [-0.12, 0.74], [-0.2, 0.68], [-0.15, 0.83]]) x.lineTo(dx + dw * px, u - dh * py);
    x.closePath(); x.fill();
    // gölgeli yamaç
    x.fillStyle = 'rgba(40,60,85,.16)'; x.beginPath(); x.moveTo(dx + dw * 0.04, u - dh * 0.985);
    for (let k = 0.97; k >= -0.001; k -= 0.1) x.lineTo(dx + dw * (1 - k) ** 1.25 + dw * 0.05, u - dh * k);
    x.lineTo(dx + dw * 0.1, u); x.lineTo(dx + dw * 0.12, u - dh * 0.5); x.closePath(); x.fill();
    // bozkır tepeleri
    for (let s = 0; s < 2; s++) {
      x.fillStyle = hava.tepe[s]; x.beginPath(); x.moveTo(0, h * 0.6);
      const taban = u - u * (0.085 - s * 0.05);
      for (let px = 0; px <= W + 20; px += 20) x.lineTo(px, taban - Math.sin(px / (150 - s * 40) + s * 2) * u * 0.028 - Math.sin(px / 61 + s) * u * 0.01);
      x.lineTo(W, h * 0.6); x.closePath(); x.fill();
    }
    g = x.createLinearGradient(0, u * 0.7, 0, u); // ufukta pus
    g.addColorStop(0, 'rgba(255,248,232,0)'); g.addColorStop(1, islak ? 'rgba(200,208,210,.6)' : 'rgba(250,238,212,.5)');
    x.fillStyle = g; x.fillRect(0, u * 0.7, W, u * 0.3);
    arkaPlan = c; arkaPlan.W = c.width / dpr; arkaPlan.H = c.height / dpr;
  }

  function agacCiz() {
    agacW = Math.round(Math.max(1200, w * 1.2));
    const H = h * 0.24;
    const [c, x] = tuvalYap(agacW, H, dpr);
    for (let i = 0; i < 46; i++) {
      const px = agacW * ((i + rast(i) * 0.8) / 46);
      const kavak = rast(i + 70) > 0.35;
      const b = H * (kavak ? 0.5 + 0.42 * rast(i + 20) : 0.22 + 0.16 * rast(i + 21));
      const e = b * (kavak ? 0.12 : 0.62);
      x.fillStyle = islak ? `hsl(95 12% ${27 + rast(i + 5) * 9}%)` : `hsl(${72 + rast(i + 5) * 24} 26% ${33 + rast(i + 6) * 10}%)`;
      x.beginPath(); x.ellipse(px, H - b / 2, e, b / 2, 0, 0, 6.283); x.fill();
      x.fillStyle = 'rgba(255,240,200,.13)';
      x.beginPath(); x.ellipse(px - e * 0.3, H - b * 0.56, e * 0.45, b * 0.36, 0, 0, 6.283); x.fill();
    }
    agacW = c.width / dpr; agac = c; agac.H = c.height / dpr;
  }

  function tribunCiz() { // 24 m × 4 m tribün
    const [c, x] = tuvalYap(480, 96, 2);
    x.fillStyle = '#d5d9da'; x.fillRect(0, 14, 480, 82);
    x.fillStyle = '#5d6870'; x.fillRect(0, 0, 480, 9);
    for (let i = 0; i <= 8; i++) { x.fillRect(i * 59.5, 0, 4, 96); }
    const giysi = ['#b8472a', '#2f5d73', '#e9e4d6', '#3d3f42', '#c79a3a', '#6d7f5e', '#8c3b45', '#f4f1ea'];
    for (let s = 0; s < 6; s++) for (let i = 0; i < 74; i++) {
      if (rast(s * 100 + i) < 0.16) continue;
      const px = 4 + i * 6.4 + rast(i + s * 7) * 2; const py = 20 + s * 12.5;
      x.fillStyle = giysi[Math.floor(rast(i * 3 + s * 31) * giysi.length)]; x.fillRect(px, py + 4, 5, 8);
      x.fillStyle = ['#e0b48c', '#c98f63', '#8f5f3f'][Math.floor(rast(i * 5 + s) * 3)]; x.beginPath(); x.arc(px + 2.5, py + 2.6, 2.3, 0, 6.283); x.fill();
    }
    tribun = c;
  }

  function dumanDokusu() { // lastik dumanı (kuru) / su serpintisi (ıslak): yumuşak kenarlı tek leke
    const [c, x] = tuvalYap(64, 64, 1);
    const g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    const r = islak ? '214,224,228' : '238,236,230';
    g.addColorStop(0, `rgba(${r},.75)`); g.addColorStop(0.45, `rgba(${r},.32)`); g.addColorStop(1, `rgba(${r},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    leke = c;
  }

  function dokuCiz() {
    const H = h * (1 - YOL_UST);
    const [c, x] = tuvalYap(512, H, dpr);
    for (let i = 0; i < 1500; i++) {
      x.fillStyle = rast(i) > 0.5 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.12)';
      x.fillRect(rast(i + 900) * 512, rast(i + 1800) * H, 1 + rast(i + 33) * 2.4, 1);
    }
    dokuW = c.width / dpr; doku = c; doku.H = c.height / dpr;
  }

  function spriteCiz(y) {
    // Gövde (3 mip seviyesi) ve tekerler (net + bulanık)
    const { g } = y; const enBuyuk = S0 * zY(SERIT[y.slot]);
    y.mip = [1, 0.55, 0.3].map((k) => {
      const p = enBuyuk * k;
      const W = g.L + 1.3; const H = g.h + 0.95;
      const [c, x] = tuvalYap(W * p, H * p, dpr);
      x.scale(p, -p); x.translate(0.62, -H + 0.02);
      govdeCiz(x, y.arac, g, y.renk);
      return { c, p, W, H };
    });
    const teker = (r, jant, bulanik) => {
      const [c, x] = tuvalYap(2.1 * r * enBuyuk, 2.1 * r * enBuyuk, dpr);
      x.scale(enBuyuk, -enBuyuk); x.translate(1.05 * r, -1.05 * r); tekerCiz(x, r, jant, y.arac.tip, bulanik);
      return c;
    };
    const jO = y.arac.on.jant; const jA = y.arac.arka.jant;
    y.teker = { arka: [teker(lastikYaricapi(y.arac.arka), jA, false), teker(lastikYaricapi(y.arac.arka), jA, true)], on: [teker(lastikYaricapi(y.arac.on), jO, false), teker(lastikYaricapi(y.arac.on), jO, true)] };
  }

  function boyutla(W, H, D) {
    w = W; h = H; dpr = D;
    S0 = Math.min(112, 34 + w * 0.07, h * 0.27);
    S = Math.min(S, S0) || S0; S = S0;
    arkaPlanCiz(); agacCiz(); dokuCiz(); if (!tribun) { tribunCiz(); dumanDokusu(); }
    for (const y of yarisci) spriteCiz(y);
  }

  // ---------------------------------------------------------------- yardımcılar
  /** Aygıt pikseline yuvarlar: katman birebir kopyalanır, yeniden örneklenmez (zayıf cihazda belirgin hız). */
  const tam = (v) => Math.round(v * dpr) / dpr;
  const X = (m, z) => w * 0.42 + (m - kam) * S * z;

  function kameraGuncelle(dt) {
    const A = yarisci[0]; const B = yarisci[1];
    const xa = A.d.x; const xb = B ? B.d.x : xa;
    const fark = Math.abs(xa - xb);
    const gereken = (w * 0.74) / ((fark + 3.6) * 0.92);
    const enYakin = S0 * (1 - 0.22 * sinirla(A.d.v / 50, 0, 1));
    // Rakip kadraja sığmayacak kadar uzaklaşınca kamera yeniden A'ya yaklaşır; B okla gösterilir.
    yalniz = gereken < S0 * (yalniz ? 0.5 : 0.4);
    const hedefS = yalniz ? enYakin : Math.min(enYakin, gereken);
    S += (hedefS - S) * Math.min(1, dt * 2.2);
    // Kamera iki motosikletin ortasını izler; A hiçbir zaman kadraj dışına çıkmaz.
    const zA = zY(SERIT.a);
    let hedef = (yalniz ? xa : (xa + xb) / 2) - A.g.L * 0.5 + 0.25;
    const sol = xa - A.g.L - (0.42 * w - w * 0.1) / (S * zA) + 0.6; // A en solda
    const enAz = xa - (w * 0.86 - 0.42 * w) / (S * zA);
    hedef = sinirla(hedef, enAz, Math.max(enAz, sol + (0.42 * w - w * 0.1) * 2 / (S * zA)));
    const f = hedef - xa;
    if (kamFark === null) kamFark = f;
    kamFark += (f - kamFark) * Math.min(1, dt * 2.6);
    kam = xa + kamFark;
  }

  function dumanEkle(y) {
    const p = duman[dumanI = (dumanI + 1) % duman.length];
    p.o = 0.62; p.x = y.d.x - y.g.L - y.g.rO - 0.1; p.y = SERIT[y.slot]; p.z = zY(p.y); p.r = 0.22; p.vx = 0.3 + Math.random() * 0.9;
  }

  // ---------------------------------------------------------------- dünya katmanları
  function zemin(v) {
    const yu = h * YOL_UST;
    // ot şeridi
    let g = ctx.createLinearGradient(0, h * UFUK, 0, yu);
    g.addColorStop(0, hava.ot[0]); g.addColorStop(1, hava.ot[1]);
    ctx.fillStyle = g; ctx.fillRect(-w * 0.1, h * UFUK, w * 1.2, yu - h * UFUK + 1);
    // kavaklar
    const kay = (((kam * S * 0.2) % agacW) + agacW) % agacW;
    for (let px = -kay - agacW * 0.1; px < w * 1.1; px += agacW) ctx.drawImage(agac, tam(px), tam(h * UFUK - agac.H + h * 0.018), agacW, agac.H);
    // yol
    g = ctx.createLinearGradient(0, yu, 0, h);
    g.addColorStop(0, hava.yol[0]); g.addColorStop(1, hava.yol[1]);
    ctx.fillStyle = g; ctx.fillRect(-w * 0.1, yu, w * 1.2, h * 1.12 - yu);
    // doku: hızla yatay iz hâline gelir
    const ak = (((kam * S * 0.9) % dokuW) + dokuW) % dokuW;
    const dokuA = sinirla(1 - (v - 12) / 26, 0, 1);
    if (dokuA > 0.03) {
      ctx.globalAlpha = dokuA;
      for (let px = -ak - (egimAcisi ? dokuW : 0); px < w * 1.1; px += dokuW) ctx.drawImage(doku, tam(px), tam(yu), dokuW, doku.H);
      ctx.globalAlpha = 1;
    }
    // kalkış alanındaki lastik izleri
    ctx.fillStyle = 'rgba(18,18,18,.2)';
    for (const s of ['a', 'b']) {
      const z = zY(SERIT[s]); const x0 = X(-4, z); const x1 = X(62, z);
      if (x1 > 0 && x0 < w) ctx.fillRect(Math.max(-w * 0.1, x0), h * SERIT[s] - 2.5 * z, Math.min(w * 1.1, x1) - Math.max(-w * 0.1, x0), 5 * z);
    }
    // plaka derzleri
    const derz = sinirla(1 - (v - 22) / 30, 0, 1);
    if (derz > 0.02) {
      const z0 = zY(YOL_UST); const z1 = zY(1);
      ctx.strokeStyle = `rgba(20,22,24,${0.3 * derz})`; ctx.lineWidth = 1.6; ctx.beginPath();
      const ilk = Math.floor((kam - (0.55 * w) / (S * z0)) / PLAKA) * PLAKA;
      for (let m = ilk; X(m, z0) < w * 1.1; m += PLAKA) { ctx.moveTo(X(m, z0), yu); ctx.lineTo(X(m, z1), h); }
      ctx.stroke();
    }
    // kenar ve şerit çizgileri
    ctx.fillStyle = hava.serit;
    ctx.fillRect(-w * 0.1, yu + h * 0.012, w * 1.2, 2);
    ctx.fillRect(-w * 0.1, h * 0.975, w * 1.2, 3.5);
    const yo = 0.8; const zo = zY(yo);
    const uz = 3 + sinirla((v - 20) / 12, 0, 2.4);
    ctx.globalAlpha = sinirla(1 - (v - 40) / 60, 0.55, 1);
    for (let m = Math.floor((kam - (0.55 * w) / (S * zo)) / 6) * 6; X(m, zo) < w * 1.1; m += 6) ctx.fillRect(X(m, zo), h * yo - 1.6, uz * S * zo, 3.2);
    ctx.globalAlpha = 1;
    // hız izleri
    if (!azHareket && v > 16) {
      const a = sinirla((v - 16) / 45, 0, 1);
      for (let i = 0; i < 22; i++) {
        const yy = YOL_UST + 0.02 + rast(i) * 0.42; const z = zY(yy); const per = w * 1.6;
        const px = per - ((((kam * S * z) + rast(i + 50) * per) % per + per) % per) - w * 0.3;
        ctx.fillStyle = i % 3 ? `rgba(255,255,255,${0.1 * a})` : `rgba(0,0,0,${0.16 * a})`;
        ctx.fillRect(px, h * yy, (30 + v * 2.6) * z, 1.4);
      }
    }
  }

  function karsiKenar(v) {
    const y = 0.553; const z = 0.64; const yy = h * y;
    // tribünler
    const trib = [6, 32]; if (bitisX) trib.push(bitisX - 58, bitisX - 32, bitisX - 6);
    for (const m of trib) {
      const zt = 0.52; const px = X(m, zt); const W = 24 * S * zt; const H = 4.4 * S * zt;
      if (px + W < -w * 0.1 || px > w * 1.1) continue;
      ctx.drawImage(tribun, px, h * 0.5 - H + h * 0.012, W, H);
    }
    // bariyer
    ctx.fillStyle = islak ? '#a9b0b2' : '#dcdcd4'; ctx.fillRect(-w * 0.1, yy - 0.62 * S * z, w * 1.2, 0.62 * S * z);
    ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(-w * 0.1, yy - 0.14 * S * z, w * 1.2, 0.14 * S * z);
    ctx.fillStyle = '#b8472a';
    const bol = sinirla(1 - (v - 30) / 26, 0, 1);
    if (bol > 0) { ctx.globalAlpha = bol; for (let m = Math.floor((kam - (0.55 * w) / (S * z)) / 8) * 8; X(m, z) < w * 1.1; m += 8) ctx.fillRect(X(m, z), yy - 0.62 * S * z, 4 * S * z, 0.16 * S * z); ctx.globalAlpha = 1; }
    // mesafe tabelaları (50 m)
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let m = Math.max(50, Math.ceil((kam - w / (S * z)) / 50) * 50); X(m, z) < w * 1.1; m += 50) {
      if (m === bitisX) continue;
      const px = X(m, z); const b = 0.72 * S * z;
      if (px < -60) continue;
      ctx.fillStyle = '#3a4046'; ctx.fillRect(px - 1.5, yy - 1.5 * S * z, 3, 1.5 * S * z);
      ctx.fillStyle = '#fffdf6'; ctx.fillRect(px - b * 0.8, yy - 2.05 * S * z, b * 1.6, b);
      ctx.fillStyle = '#17191c'; ctx.font = `700 ${Math.max(8, b * 0.62)}px Helvena, system-ui, sans-serif`;
      ctx.fillText(String(m), px, yy - 2.05 * S * z + b * 0.54);
    }
    // rüzgâr tulumu
    for (const m of [11, 260, 520, 800]) {
      const px = X(m, z); if (px < -80 || px > w * 1.1) continue;
      const u = S * z; const ust = yy - 3.4 * u; const guc = Math.abs(kosul.ruzgar);
      ctx.fillStyle = '#eceae2'; ctx.fillRect(px - 1.5, ust, 3, 3.4 * u);
      ctx.save(); ctx.translate(px, ust + 0.1 * u); if (kosul.ruzgar > 0) ctx.scale(-1, 1);
      ctx.rotate(sinirla(1.35 - guc / 22, 0.05, 1.35) + (azHareket ? 0 : Math.sin(kam * 0.4 + performance.now() / 240) * 0.05));
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#d9480f'; const a = 0.2 - i * 0.022; ctx.beginPath(); ctx.moveTo(i * 0.3 * u, -a * u); ctx.lineTo((i + 1) * 0.3 * u, -(a - 0.022) * u); ctx.lineTo((i + 1) * 0.3 * u, (a - 0.022) * u); ctx.lineTo(i * 0.3 * u, a * u); ctx.fill(); }
      ctx.restore();
    }
  }

  function dikey(cizgiX, renk) { // yolun enine çizgi (start/bitiş)
    const z0 = zY(YOL_UST); const z1 = zY(1); const k = 0.36;
    ctx.fillStyle = renk; ctx.beginPath();
    ctx.moveTo(X(cizgiX, z0), h * YOL_UST); ctx.lineTo(X(cizgiX + k, z0), h * YOL_UST);
    ctx.lineTo(X(cizgiX + k, z1), h); ctx.lineTo(X(cizgiX, z1), h); ctx.closePath(); ctx.fill();
  }

  function damali() {
    const n = 12;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const y0 = YOL_UST + ((1 - YOL_UST) * i) / n; const y1 = YOL_UST + ((1 - YOL_UST) * (i + 1)) / n; const z0 = zY(y0); const z1 = zY(y1); const a = bitisX + j * 0.5;
      ctx.fillStyle = (i + j) % 2 ? '#17191c' : '#fffdf6'; ctx.beginPath();
      ctx.moveTo(X(a, z0), h * y0); ctx.lineTo(X(a + 0.5, z0), h * y0); ctx.lineTo(X(a + 0.5, z1), h * y1 + 1); ctx.lineTo(X(a, z1), h * y1 + 1); ctx.fill();
    }
  }

  function kapi(on) {
    if (!bitisX) return;
    const z = on ? zY(0.985) : 0.64; const y = on ? h * 0.985 : h * 0.553; const u = S * z;
    const px = X(bitisX, z); if (px < -w || px > w * 2) return;
    ctx.fillStyle = on ? '#2b3036' : '#3a4046'; ctx.fillRect(px - 0.14 * u, y - 4.7 * u, 0.28 * u, 4.7 * u);
    if (on) return;
    const zN = zY(0.985); const uN = S * zN; const xN = X(bitisX, zN); const yN = h * 0.985;
    ctx.fillStyle = '#d9480f'; ctx.beginPath();
    ctx.moveTo(px, y - 4.9 * u); ctx.lineTo(xN, yN - 4.9 * uN); ctx.lineTo(xN, yN - 3.95 * uN); ctx.lineTo(px, y - 3.95 * u); ctx.closePath(); ctx.fill();
  }

  function isikAgaci(isik) {
    const y = 0.8; const z = zY(y); const u = S * z; const px = X(3.1, z);
    if (px < -80 || px > w + 80) return;
    const yy = h * y;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(px, yy, 0.34 * u, 0.06 * u, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#e9e6dc'; ctx.fillRect(px - 0.17 * u, yy - 0.34 * u, 0.34 * u, 0.34 * u);
    ctx.fillStyle = '#22262b'; ctx.fillRect(px - 0.045 * u, yy - 2.15 * u, 0.09 * u, 1.85 * u);
    const kutu = (yy0, renk, yanik) => {
      const cy = yy - yy0 * u; const r = 0.095 * u;
      ctx.fillStyle = '#17191c'; ctx.fillRect(px - 0.27 * u, cy - 0.125 * u, 0.54 * u, 0.25 * u);
      for (const s of [-1, 1]) {
        ctx.fillStyle = yanik ? renk : '#3b4046'; ctx.beginPath(); ctx.arc(px + s * 0.135 * u, cy, r, 0, 6.283); ctx.fill();
        if (yanik) { ctx.globalAlpha = 0.28; ctx.beginPath(); ctx.arc(px + s * 0.135 * u, cy, r * 2.1, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; }
      }
    };
    kutu(2.1, '#ffffff', isik.hazir);
    kutu(1.8, '#ffb020', isik.sari >= 1); kutu(1.52, '#ffb020', isik.sari >= 2); kutu(1.24, '#ffb020', isik.sari >= 3);
    kutu(0.94, '#35d07f', isik.yesil); kutu(0.64, '#ff3b30', isik.kirmizi);
  }

  // ---------------------------------------------------------------- motosiklet
  function motosikletCiz(y, dt, canli) {
    const { g, d, arac } = y; const yer = SERIT[y.slot]; const z = zY(yer); const p = S * z;
    const px = X(d.x - g.L - g.rO, z); const py = h * yer;
    if (dt > 0) {
      const hedef = sinirla((d.a / 9.81) * 0.05, -0.055, 0.05);
      y.pitch += (hedef - y.pitch) * Math.min(1, dt * 9);
      const k = d.sinirda && arac.sinir === 'saha' && d.v < 32 ? 0.075 : 0;
      y.kalkma += (k - y.kalkma) * Math.min(1, dt * (k ? 3 : 5));
      y.aci -= (d.v * dt) / g.rA;
      const c = sinirla((d.v - 9) / 24, 0, 1) * (canli ? 1 : 0.2);
      y.cokme += (c - y.cokme) * Math.min(1, dt * 2.5);
      if (!azHareket && canli && d.sinirda && d.v < 13 && Math.random() < 0.6) dumanEkle(y);
    }
    if (px > w * 1.15 || px + (g.L + 1.4) * p < -w * 0.15) return;
    const titre = azHareket || d.v < 2 ? 0 : Math.sin(performance.now() / 23 + (y.slot === 'a' ? 0 : 2)) * 0.0022;
    // gölge / ıslak zeminde yansıma
    ctx.fillStyle = islak ? 'rgba(10,14,16,.35)' : 'rgba(16,16,18,.3)';
    ctx.beginPath(); ctx.ellipse(px + (g.L * 0.5 + 0.05) * p, py + 0.02 * p, (g.L * 0.5 + 0.5) * p, 0.075 * p, 0, 0, 6.283); ctx.fill();
    const mip = y.mip[p < y.mip[2].p * 1.25 ? 2 : p < y.mip[1].p * 1.2 ? 1 : 0];
    if (islak) { ctx.save(); ctx.globalAlpha = 0.16; ctx.translate(px, py + 0.02 * p); ctx.scale(1, -0.55); ctx.drawImage(mip.c, -0.62 * p, -mip.H * p + 0.02 * p, mip.W * p, mip.H * p); ctx.restore(); }
    ctx.save();
    ctx.translate(px, py); ctx.scale(p, -p);
    if (y.kalkma > 0.001) ctx.rotate(y.kalkma);
    // tekerler
    const bul = sinirla((d.v - 7) / 9, 0, 1);
    const teker = (cx, r, set) => {
      ctx.save(); ctx.translate(cx, r); ctx.rotate(y.aci * (g.rA / r));
      if (bul < 1) { ctx.globalAlpha = 1; ctx.drawImage(set[0], -1.05 * r, -1.05 * r, 2.1 * r, 2.1 * r); }
      if (bul > 0) { ctx.globalAlpha = bul; ctx.drawImage(set[1], -1.05 * r, -1.05 * r, 2.1 * r, 2.1 * r); }
      ctx.restore();
    };
    teker(0, g.rA, y.teker.arka); teker(g.L, g.rO, y.teker.on);
    salincakCiz(ctx, g);
    // yaylı kütle: arka aks etrafında yunuslama
    const a = y.pitch + titre; const co = Math.cos(a); const si = Math.sin(a);
    const kx = g.kafa[0] * co - (g.kafa[1] - g.rA) * si; const ky = g.rA + g.kafa[0] * si + (g.kafa[1] - g.rA) * co;
    catalCiz(ctx, g, [kx, ky], [g.L, g.rO]); onCamurluk(ctx, g, [g.L, g.rO], y.renk);
    ctx.translate(0, g.rA); ctx.rotate(a); ctx.translate(0, -g.rA);
    ctx.save(); ctx.scale(1, -1); ctx.drawImage(mip.c, -0.62, -mip.H + 0.02, mip.W, mip.H); ctx.restore();
    surucuCiz(ctx, g, y.renk, y.cokme, true);
    ctx.restore();
  }

  function etiket(y, saydam) {
    if (saydam <= 0.01) return;
    const z = zY(SERIT[y.slot]); const p = S * z; const px = X(y.d.x - y.g.L * 0.55, z); const py = h * SERIT[y.slot] - (y.g.h + 1.12) * p - 10;
    ctx.globalAlpha = saydam; ctx.font = '600 13px Helvena, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const t = y.ad; const tw = ctx.measureText(t).width + 20; const kx = sinirla(px, tw / 2 + 6, w - tw / 2 - 6); const ky = Math.max(16, py);
    ctx.fillStyle = y.renk.koyu; ctx.beginPath(); ctx.roundRect(kx - tw / 2, ky - 12, tw, 24, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(t, kx, ky + 0.5); ctx.globalAlpha = 1;
  }

  function rakipOku(y, A) {
    const z = zY(SERIT[y.slot]); const px = X(y.d.x - y.g.L * 0.5, z);
    if (px > -10 && px < w + 10) return;
    const sagda = px > w / 2; const m = Math.round(Math.abs(y.d.x - A.d.x));
    const t = `${m} m`; ctx.font = '700 14px Helvena, system-ui, sans-serif'; const tw = ctx.measureText(t).width + 34; const kx = sagda ? w - tw - 10 : 10; const ky = h * SERIT[y.slot] - 46;
    ctx.fillStyle = y.renk.koyu; ctx.beginPath(); ctx.roundRect(kx, ky, tw, 28, 5); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, kx + (sagda ? 10 : 24), ky + 15);
    const ox = sagda ? kx + tw - 12 : kx + 12; const s = sagda ? 1 : -1;
    ctx.beginPath(); ctx.moveTo(ox + 5 * s, ky + 14); ctx.lineTo(ox - 4 * s, ky + 8); ctx.lineTo(ox - 4 * s, ky + 20); ctx.fill();
  }

  function yagmur(v) {
    ctx.strokeStyle = 'rgba(225,234,238,.34)'; ctx.lineWidth = 1; ctx.beginPath();
    const t = azHareket ? 0 : performance.now() / 1000; const e = 5 + sinirla(v, 0, 60) * 0.55;
    for (let i = 0; i < 90; i++) { const px = (((rast(i) * w * 1.4 - t * (80 + v * 22)) % (w * 1.4)) + w * 1.4) % (w * 1.4) - w * 0.2; const py = ((rast(i + 200) * h + t * 620) % h); ctx.moveTo(px, py); ctx.lineTo(px + e, py - 13); }
    ctx.stroke();
  }

  // ---------------------------------------------------------------- kare
  function ciz(durum, dt) {
    const A = yarisci[0]; const v = A.d.v;
    kameraGuncelle(dt);
    ctx.textAlign = 'left';
    const kayma = sinirla(kam * 0.12, 0, w * 0.25);
    ctx.drawImage(arkaPlan, tam(-kayma), 0, arkaPlan.W, arkaPlan.H);
    ctx.save();
    if (egimAcisi) { ctx.translate(w * 0.42, h * 0.8); ctx.rotate(-egimAcisi); ctx.translate(-w * 0.42, -h * 0.8); }
    zemin(v); karsiKenar(v);
    dikey(0, hava.serit); if (bitisX) damali();
    kapi(false);
    if (yarisci[1]) motosikletCiz(yarisci[1], dt, durum.canli);
    isikAgaci(durum.isik);
    motosikletCiz(A, dt, durum.canli);
    for (const p of duman) {
      if (p.o <= 0.01) continue;
      const cap = p.r * S * 2; ctx.globalAlpha = p.o; ctx.drawImage(leke, X(p.x, p.z) - cap / 2, h * p.y - cap * 0.62, cap, cap * 0.72);
      p.r += dt * 0.7; p.o -= dt * 0.5; p.x -= p.vx * dt;
    }
    ctx.globalAlpha = 1;
    kapi(true);
    ctx.restore();
    if (islak) yagmur(v);
    for (const y of yarisci) etiket(y, durum.etiket);
    if (yarisci[1]) rakipOku(yarisci[1], A);
  }

  return { boyutla, ciz };
}
