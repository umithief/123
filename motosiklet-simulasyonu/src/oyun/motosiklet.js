// Motosiklet ve sürücü çizimi. Birim metredir; dingil mesafesi, teker yarıçapı ve sele yüksekliği
// modelin yayımlanmış ölçülerinden gelir, yani iki motosiklet sahnede gerçek ölçekleriyle durur.
// Gövde biçimi modele değil gövde tipine (naked, sport, adventure, scooter, touring) aittir:
// genel siluetlerdir, belirli bir modelin çizimi değildir.
import { lastikYaricapi } from '../sim/arac.js';

const KOYU = '#1b1e22';
const METAL = '#8b9299';
const GRAFIT = '#33383e';

export const RENK = Object.freeze({
  a: { ana: '#d9480f', koyu: '#8f2f0a', acik: '#ff8a4c' },
  b: { ana: '#0f766e', koyu: '#0a4f4a', acik: '#3fb5a9' },
});

/** Çokgeni yumuşak köşelerle yola ekler. p: [x, y] dizisi */
function yumusak(c, p, r = 0.03) {
  const n = p.length;
  c.beginPath();
  c.moveTo((p[0][0] + p[n - 1][0]) / 2, (p[0][1] + p[n - 1][1]) / 2);
  for (let i = 0; i < n; i++) {
    const s = p[(i + 1) % n];
    c.arcTo(p[i][0], p[i][1], (p[i][0] + s[0]) / 2, (p[i][1] + s[1]) / 2, r);
    c.lineTo((p[i][0] + s[0]) / 2, (p[i][1] + s[1]) / 2);
  }
  c.closePath();
}
function dolgu(c, renk, p, r) { c.fillStyle = renk; yumusak(c, p, r); c.fill(); }
function cizgi(c, renk, kalinlik, p) {
  c.strokeStyle = renk; c.lineWidth = kalinlik; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]);
  c.stroke();
}
function daire(c, renk, x, y, r) { c.fillStyle = renk; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); }

export function geometri(arac) {
  const L = arac.dingil;
  const rA = lastikYaricapi(arac.arka);
  const rO = lastikYaricapi(arac.on);
  const h = arac.sele;
  const scooter = arac.tip === 'scooter' || arac.tip === 'maxi-scooter';
  const kafaY = h + (arac.tip === 'adventure' ? 0.2 : scooter ? 0.12 : 0.13);
  const egim = scooter ? 0.48 : arac.tip === 'sport' ? 0.43 : 0.46; // çatal açısının tanjantı
  const kafaX = L - egim * (kafaY - rO) + 0.02;
  const gidon = scooter ? [kafaX - 0.12, h + 0.27]
    : arac.tip === 'sport' ? [kafaX - 0.1, h + 0.08]
      : arac.tip === 'adventure' ? [kafaX - 0.1, h + 0.36] : [kafaX - 0.1, h + 0.23];
  return { L, rA, rO, h, scooter, kafa: [kafaX, kafaY], gidon, pivot: [0.38 * L, Math.max(rA + 0.06, 0.38)], tip: arac.tip };
}

// ------------------------------------------------------------------ gövde (yaylı kütle)

function motorBlogu(c, g, sil) {
  const { L } = g;
  const x0 = 0.37 * L; const x1 = 0.7 * L; const y0 = 0.2;
  // egzoz manifoldu
  cizgi(c, '#6d6259', 0.04, [[x1 + 0.03, 0.52], [x1 + 0.1, 0.38], [x1 + 0.03, 0.24], [x0 + 0.1, 0.19]]);
  // karter
  dolgu(c, GRAFIT, [[x0, 0.3], [x0 + 0.05, y0 + 0.02], [x1 - 0.06, y0], [x1 + 0.02, 0.3], [x1 - 0.04, 0.44], [x0 + 0.04, 0.46]], 0.05);
  daire(c, '#454b52', x0 + 0.16, 0.33, 0.085);
  daire(c, '#5a6169', x0 + 0.16, 0.33, 0.055);
  daire(c, '#454b52', x1 - 0.12, 0.31, 0.07);
  // silindir bloğu (öne eğik)
  c.save(); c.translate(x1 - 0.16, 0.42); c.rotate(-0.28);
  dolgu(c, '#4a5057', [[-0.1, 0], [0.12, 0], [0.12, 0.2], [-0.1, 0.2]], 0.02);
  c.fillStyle = '#3a3f45';
  for (let i = 0; i < 4; i++) c.fillRect(-0.09, 0.025 + i * 0.045, 0.2, 0.016);
  dolgu(c, '#5b626a', [[-0.11, 0.18], [0.13, 0.18], [0.12, 0.27], [-0.1, 0.27]], 0.02);
  c.restore();
  // radyatör
  if (sil !== 0) dolgu(c, '#24282d', [[x1 + 0.05, 0.42], [x1 + 0.1, 0.42], [x1 + 0.15, 0.68], [x1 + 0.1, 0.69]], 0.012);
}

function susturucu(c, g, yuksek) {
  const { L } = g;
  const p = yuksek ? [[0.36 * L, 0.42], [0.2 * L, 0.6]] : [[0.37 * L, 0.2], [0.24 * L, 0.27]];
  cizgi(c, '#6d6259', 0.045, p);
  const [x, y] = p[1];
  c.save(); c.translate(x, y); c.rotate(yuksek ? -0.32 : -0.22);
  dolgu(c, '#565d64', [[0.05, -0.055], [0.05, 0.055], [-0.36, 0.065], [-0.38, -0.045]], 0.03);
  dolgu(c, '#7b838b', [[0.03, 0.015], [0.03, 0.048], [-0.33, 0.056], [-0.33, 0.02]], 0.01);
  dolgu(c, KOYU, [[-0.34, -0.05], [-0.34, 0.066], [-0.4, 0.06], [-0.4, -0.04]], 0.015);
  c.restore();
}

function sase(c, g, renk) {
  const { L, h, kafa, pivot } = g;
  cizgi(c, renk, 0.045, [kafa, [0.6 * L, h - 0.12], [pivot[0] + 0.02, pivot[1] + 0.12]]);
  cizgi(c, renk, 0.035, [[kafa[0] - 0.02, kafa[1] - 0.12], [0.66 * L, 0.58], [pivot[0] + 0.1, pivot[1] + 0.05]]);
  cizgi(c, KOYU, 0.03, [[0.42 * L, h - 0.09], [0.08 * L, h + 0.01]]);
  cizgi(c, KOYU, 0.026, [[pivot[0], pivot[1] + 0.12], [0.12 * L, h - 0.02]]);
}

function selePlaka(c, g) {
  const { L, h } = g;
  cizgi(c, KOYU, 0.024, [[-0.02 * L, h + 0.02], [-0.16 * L, h - 0.2]]);
  dolgu(c, '#dfe3e6', [[-0.2 * L, h - 0.17], [-0.15 * L, h - 0.17], [-0.17 * L, h - 0.29], [-0.22 * L, h - 0.29]], 0.008);
}

function depo(c, g, r, yuk = 0.17) {
  const { L, h } = g;
  const p = new Path2D();
  p.moveTo(0.42 * L, h - 0.03);
  p.bezierCurveTo(0.44 * L, h + yuk * 0.75, 0.5 * L, h + yuk, 0.6 * L, h + yuk);
  p.bezierCurveTo(0.7 * L, h + yuk, 0.755 * L, h + yuk * 0.8, 0.765 * L, h + 0.04);
  p.bezierCurveTo(0.76 * L, h - 0.07, 0.7 * L, h - 0.1, 0.62 * L, h - 0.1);
  p.bezierCurveTo(0.54 * L, h - 0.1, 0.47 * L, h - 0.08, 0.42 * L, h - 0.03);
  p.closePath();
  const gr = c.createLinearGradient(0, h + yuk, 0, h - 0.1);
  gr.addColorStop(0, r.acik); gr.addColorStop(0.35, r.ana); gr.addColorStop(1, r.koyu);
  c.fillStyle = gr; c.fill(p);
  // yan panel (radyatör kulağı)
  dolgu(c, r.koyu, [[0.6 * L, h - 0.03], [0.77 * L, h + 0.03], [0.8 * L, h - 0.17], [0.7 * L, h - 0.2]], 0.03);
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.012; c.beginPath();
  c.moveTo(0.48 * L, h + yuk * 0.66); c.quadraticCurveTo(0.58 * L, h + yuk * 0.97, 0.69 * L, h + yuk * 0.82); c.stroke();
}

function sele(c, g, r, kuyruk = 0.12) {
  const { L, h } = g;
  dolgu(c, r.ana, [[0.36 * L, h - 0.05], [0.12 * L, h + 0.0], [-0.06 * L, h + kuyruk], [0.0, h + kuyruk + 0.02], [0.2 * L, h + 0.05]], 0.02);
  dolgu(c, r.koyu, [[0.38 * L, h - 0.09], [0.14 * L, h - 0.04], [-0.02 * L, h + kuyruk - 0.05], [0.1 * L, h + 0.02], [0.36 * L, h - 0.03]], 0.015);
  dolgu(c, '#17191c', [[0.46 * L, h - 0.01], [0.24 * L, h - 0.03], [0.16 * L, h + 0.06], [0.0, h + kuyruk + 0.0], [0.02 * L, h + kuyruk + 0.04], [0.19 * L, h + 0.11], [0.27 * L, h + 0.04], [0.45 * L, h + 0.04]], 0.025);
  dolgu(c, '#e5383b', [[-0.075 * L, h + kuyruk - 0.02], [-0.05 * L, h + kuyruk - 0.02], [-0.045 * L, h + kuyruk + 0.02], [-0.07 * L, h + kuyruk + 0.02]], 0.006);
}

function gidonCiz(c, g) {
  const [x, y] = g.gidon;
  cizgi(c, KOYU, 0.03, [[g.kafa[0] - 0.02, g.kafa[1] + 0.02], [x + 0.03, y - 0.03], [x - 0.06, y]]);
}

function far(c, x, y, r) {
  dolgu(c, r.koyu, [[x - 0.12, y - 0.05], [x + 0.02, y - 0.07], [x + 0.06, y + 0.01], [x + 0.0, y + 0.09], [x - 0.12, y + 0.08]], 0.03);
  dolgu(c, '#fff3d6', [[x + 0.015, y - 0.045], [x + 0.05, y - 0.02], [x + 0.045, y + 0.025], [x + 0.01, y + 0.045]], 0.012);
}

function naked(c, g, r, sil) {
  sase(c, g, GRAFIT); motorBlogu(c, g, sil); susturucu(c, g, false); selePlaka(c, g);
  sele(c, g, r); depo(c, g, r);
  gidonCiz(c, g);
  far(c, g.kafa[0] + 0.13, g.kafa[1] + 0.0, r);
  dolgu(c, KOYU, [[g.kafa[0] + 0.02, g.kafa[1] + 0.07], [g.kafa[0] + 0.12, g.kafa[1] + 0.09], [g.kafa[0] + 0.06, g.kafa[1] + 0.15]], 0.01);
}

function sport(c, g, r, sil) {
  const { L, h, kafa } = g;
  sase(c, g, METAL); motorBlogu(c, g, sil); susturucu(c, g, false); selePlaka(c, g);
  sele(c, g, r, 0.17); depo(c, g, r, 0.15); gidonCiz(c, g);
  // grenaj
  const p = new Path2D();
  p.moveTo(kafa[0] + 0.24, h + 0.05);
  p.bezierCurveTo(kafa[0] + 0.2, h + 0.17, kafa[0] + 0.05, h + 0.21, kafa[0] - 0.07, h + 0.16);
  p.lineTo(0.72 * L, h - 0.02);
  p.lineTo(0.6 * L, h - 0.16);
  p.lineTo(0.55 * L, 0.42);
  p.lineTo(0.4 * L, 0.26);
  p.quadraticCurveTo(0.52 * L, 0.16, 0.66 * L, 0.19);
  p.quadraticCurveTo(0.8 * L, 0.34, 0.8 * L, 0.52);
  p.quadraticCurveTo(kafa[0] + 0.1, h - 0.18, kafa[0] + 0.24, h + 0.05);
  p.closePath();
  const gr = c.createLinearGradient(0, h + 0.2, 0, 0.18);
  gr.addColorStop(0, r.acik); gr.addColorStop(0.3, r.ana); gr.addColorStop(1, r.koyu);
  c.fillStyle = gr; c.fill(p);
  dolgu(c, KOYU, [[0.62 * L, 0.5], [0.75 * L, 0.56], [0.72 * L, 0.38], [0.6 * L, 0.34]], 0.03);
  dolgu(c, 'rgba(255,255,255,.85)', [[0.665 * L, h - 0.12], [0.8 * L, h - 0.02], [0.79 * L, h - 0.06], [0.67 * L, h - 0.17]], 0.01);
  // ön cam
  c.fillStyle = 'rgba(30,38,46,.62)'; c.beginPath(); c.moveTo(kafa[0] + 0.13, h + 0.17);
  c.quadraticCurveTo(kafa[0] + 0.02, h + 0.33, kafa[0] - 0.1, h + 0.34); c.lineTo(kafa[0] - 0.05, h + 0.16); c.closePath(); c.fill();
  dolgu(c, '#fff3d6', [[kafa[0] + 0.12, h + 0.06], [kafa[0] + 0.22, h + 0.055], [kafa[0] + 0.17, h + 0.11], [kafa[0] + 0.1, h + 0.11]], 0.012);
}

function adventure(c, g, r, sil) {
  const { L, h, kafa } = g;
  sase(c, g, GRAFIT); motorBlogu(c, g, sil);
  cizgi(c, METAL, 0.022, [[0.78 * L, 0.68], [0.8 * L, 0.42], [0.66 * L, 0.24], [0.5 * L, 0.24]]);
  susturucu(c, g, true); selePlaka(c, g);
  sele(c, g, r, 0.07); depo(c, g, r, 0.2);
  cizgi(c, KOYU, 0.028, [[0.12 * L, h + 0.12], [-0.12 * L, h + 0.14]]); // bagaj taşıyıcı
  gidonCiz(c, g);
  dolgu(c, KOYU, [[g.gidon[0] - 0.02, g.gidon[1] - 0.05], [g.gidon[0] + 0.1, g.gidon[1] - 0.05], [g.gidon[0] + 0.08, g.gidon[1] + 0.05], [g.gidon[0], g.gidon[1] + 0.06]], 0.02);
  far(c, kafa[0] + 0.12, kafa[1] + 0.02, r);
  dolgu(c, r.ana, [[kafa[0] - 0.02, kafa[1] - 0.04], [kafa[0] + 0.4, kafa[1] - 0.12], [kafa[0] + 0.12, kafa[1] - 0.01]], 0.012); // gaga
  c.fillStyle = 'rgba(40,50,60,.42)'; c.beginPath(); c.moveTo(kafa[0] + 0.13, kafa[1] + 0.09);
  c.quadraticCurveTo(kafa[0] + 0.03, kafa[1] + 0.3, kafa[0] - 0.06, kafa[1] + 0.42); c.lineTo(kafa[0] - 0.1, kafa[1] + 0.4); c.lineTo(kafa[0] - 0.01, kafa[1] + 0.08); c.closePath(); c.fill();
}

function touring(c, g, r, sil) {
  const { L, h, kafa } = g;
  naked(c, g, r, sil);
  dolgu(c, r.koyu, [[0.2 * L, h - 0.06], [-0.18 * L, h + 0.0], [-0.2 * L, h - 0.26], [0.12 * L, h - 0.32]], 0.05);
  dolgu(c, r.ana, [[0.17 * L, h - 0.09], [-0.15 * L, h - 0.04], [-0.165 * L, h - 0.15], [0.14 * L, h - 0.2]], 0.03);
  dolgu(c, r.ana, [[0.72 * L, h - 0.1], [kafa[0] + 0.18, h + 0.05], [kafa[0] + 0.1, h + 0.2], [kafa[0] - 0.06, h + 0.18]], 0.05);
  c.fillStyle = 'rgba(40,50,60,.42)'; c.beginPath(); c.moveTo(kafa[0] + 0.12, h + 0.19);
  c.quadraticCurveTo(kafa[0] + 0.02, h + 0.4, kafa[0] - 0.09, h + 0.5); c.lineTo(kafa[0] - 0.05, h + 0.17); c.closePath(); c.fill();
}

function scooter(c, g, r) {
  const { L, h, kafa, rA, rO } = g;
  const maxi = g.tip === 'maxi-scooter';
  // varyatör ünitesi ve egzoz
  dolgu(c, GRAFIT, [[-0.05, rA - 0.07], [0.42 * L, 0.22], [0.44 * L, 0.36], [0.1, rA + 0.12]], 0.04);
  daire(c, '#4d545b', 0.02, rA, 0.09); daire(c, '#4d545b', 0.36 * L, 0.29, 0.085);
  // arka gövde
  const p = new Path2D();
  p.moveTo(0.5 * L, 0.3);
  p.bezierCurveTo(0.42 * L, 0.42, 0.44 * L, h - 0.16, 0.4 * L, h - 0.08);
  p.lineTo(-0.1 * L, h + 0.02);
  p.quadraticCurveTo(-0.17 * L, h - 0.02, -0.12 * L, h - 0.1);
  p.bezierCurveTo(0.02 * L, h - 0.28, 0.16 * L, 0.42, 0.34 * L, 0.27);
  p.closePath();
  let gr = c.createLinearGradient(0, h, 0, 0.28);
  gr.addColorStop(0, r.acik); gr.addColorStop(0.3, r.ana); gr.addColorStop(1, r.koyu);
  c.fillStyle = gr; c.fill(p);
  // ayak basma yeri
  dolgu(c, '#24282d', [[0.36 * L, 0.27], [0.78 * L, 0.26], [0.8 * L, 0.33], [0.46 * L, maxi ? 0.42 : 0.33]], 0.03);
  if (maxi) dolgu(c, r.koyu, [[0.46 * L, 0.42], [0.72 * L, 0.34], [0.78 * L, 0.62], [0.6 * L, 0.6]], 0.05);
  // sele
  dolgu(c, '#17191c', [[0.45 * L, h - 0.07], [0.24 * L, h - 0.05], [-0.1 * L, h + 0.03], [-0.07 * L, h + 0.1], [0.12 * L, h + 0.09], [0.2 * L, h + 0.03], [0.42 * L, h + 0.01]], 0.03);
  dolgu(c, '#e5383b', [[-0.155 * L, h - 0.09], [-0.12 * L, h - 0.06], [-0.13 * L, h - 0.01], [-0.16 * L, h - 0.03]], 0.008);
  cizgi(c, KOYU, 0.022, [[-0.1 * L, h - 0.12], [-0.2 * L, h - 0.34]]);
  // ön göğüs
  const q = new Path2D();
  q.moveTo(0.74 * L, 0.27);
  q.quadraticCurveTo(0.76 * L, 0.6, kafa[0] - 0.09, h + 0.12);
  q.lineTo(kafa[0] + 0.02, h + 0.17);
  q.quadraticCurveTo(kafa[0] + 0.19, h + 0.06, kafa[0] + 0.17, h - 0.1);
  q.quadraticCurveTo(L - rO - 0.02, rO + 0.2, 0.82 * L, 0.29);
  q.closePath();
  gr = c.createLinearGradient(0.7 * L, 0, L, 0);
  gr.addColorStop(0, r.koyu); gr.addColorStop(1, r.ana);
  c.fillStyle = gr; c.fill(q);
  dolgu(c, '#fff3d6', [[kafa[0] + 0.08, h - 0.01], [kafa[0] + 0.17, h - 0.05], [kafa[0] + 0.16, h + 0.01], [kafa[0] + 0.1, h + 0.05]], 0.012);
  gidonCiz(c, g);
  c.fillStyle = 'rgba(40,50,60,.45)'; c.beginPath(); c.moveTo(kafa[0] + 0.06, h + 0.14);
  const cam = maxi ? 0.42 : 0.24;
  c.quadraticCurveTo(kafa[0] + 0.01, h + cam, kafa[0] - 0.1, h + cam + 0.08); c.lineTo(kafa[0] - 0.06, h + 0.14); c.closePath(); c.fill();
  // egzoz
  c.save(); c.translate(0.2 * L, 0.24); c.rotate(-0.16);
  dolgu(c, '#565d64', [[0.06, -0.05], [0.06, 0.05], [-0.34, 0.065], [-0.36, -0.045]], 0.03); c.restore();
}

const GOVDELER = { naked, sport, adventure, touring, scooter, 'maxi-scooter': scooter };

/** Gövdeyi (metre, y yukarı) verilen bağlama çizer. */
export function govdeCiz(c, arac, g, renk) { (GOVDELER[arac.tip] || naked)(c, g, renk, arac.silindir); }

// ------------------------------------------------------------------ teker
export function tekerCiz(c, r, jantInc, tip, bulanik) {
  const jr = (jantInc * 25.4) / 2000;
  daire(c, '#16181a', 0, 0, r);
  c.strokeStyle = '#2b2f33'; c.lineWidth = 0.012; c.beginPath(); c.arc(0, 0, r - 0.018, 0, 6.2832); c.stroke();
  daire(c, '#3c4249', 0, 0, jr + 0.012);
  daire(c, bulanik ? '#5b626a' : '#23272b', 0, 0, jr - 0.012);
  if (bulanik) {
    c.strokeStyle = 'rgba(150,158,166,.55)'; c.lineWidth = 0.02;
    for (const k of [0.35, 0.6, 0.85]) { c.beginPath(); c.arc(0, 0, jr * k, 0, 6.2832); c.stroke(); }
  } else if (tip === 'adventure') {
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; cizgi(c, '#aab1b8', 0.006, [[Math.cos(a) * 0.045, Math.sin(a) * 0.045], [Math.cos(a + 0.35) * jr, Math.sin(a + 0.35) * jr]]); }
  } else {
    for (let i = 0; i < 5; i++) {
      const a = (i * 2 * Math.PI) / 5;
      cizgi(c, '#6d757d', 0.026, [[0, 0], [Math.cos(a) * jr * 0.55, Math.sin(a) * jr * 0.55]]);
      cizgi(c, '#6d757d', 0.016, [[Math.cos(a) * jr * 0.5, Math.sin(a) * jr * 0.5], [Math.cos(a - 0.22) * jr, Math.sin(a - 0.22) * jr]]);
      cizgi(c, '#6d757d', 0.016, [[Math.cos(a) * jr * 0.5, Math.sin(a) * jr * 0.5], [Math.cos(a + 0.22) * jr, Math.sin(a + 0.22) * jr]]);
    }
  }
  // fren diski
  c.strokeStyle = 'rgba(178,186,193,.9)'; c.lineWidth = 0.022; c.beginPath(); c.arc(0, 0, jr * 0.62, 0, 6.2832); c.stroke();
  daire(c, '#2b2f33', 0, 0, 0.034);
}

// ------------------------------------------------------------------ sürücü (her karede çizilir; duruş hıza göre değişir)
const ara = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** @param cokme 0 (dik) … 1 (depoya kapanmış) */
export function surucuCiz(c, g, renk, cokme, yakin) {
  const { L, h, gidon, scooter: sc } = g;
  const kalca = [0.27 * L - cokme * 0.03, h + 0.1];
  const dik = sc ? [0.3 * L, h + 0.58] : g.tip === 'adventure' ? [0.36 * L, h + 0.6] : [0.41 * L, h + 0.55];
  const kapali = sc ? [0.4 * L, h + 0.52] : [0.56 * L, h + (g.tip === 'sport' ? 0.36 : 0.42)];
  const omuz = ara(dik, kapali, g.tip === 'sport' ? 0.45 + cokme * 0.55 : cokme);
  const ayak = sc ? [0.64 * L, 0.36] : [0.35 * L, 0.36];
  const diz = sc ? [0.6 * L, h - 0.02] : [0.6 * L, h - 0.1];
  const govde = '#262b31'; const govde2 = '#343b43';
  if (!yakin) return;
  // bacak
  cizgi(c, govde, 0.15, [kalca, diz]);
  cizgi(c, govde, 0.115, [diz, ayak]);
  dolgu(c, '#121416', [[ayak[0] - 0.09, ayak[1] - 0.05], [ayak[0] + 0.15, ayak[1] - 0.06], [ayak[0] + 0.13, ayak[1] + 0.0], [ayak[0] + 0.02, ayak[1] + 0.08], [ayak[0] - 0.08, ayak[1] + 0.07]], 0.03);
  daire(c, govde2, diz[0], diz[1], 0.075);
  // gövde
  cizgi(c, govde2, 0.25, [[kalca[0] + 0.02, kalca[1] + 0.05], [omuz[0] - 0.02, omuz[1] - 0.05]]);
  cizgi(c, renk.ana, 0.05, [[kalca[0] - 0.06, kalca[1] + 0.12], [omuz[0] - 0.1, omuz[1] - 0.01]]);
  // kol
  const el = [gidon[0] - 0.03, gidon[1] + 0.01];
  const dirsek = [(omuz[0] + el[0]) / 2 + 0.01, Math.min(omuz[1], (omuz[1] + el[1]) / 2) - 0.1];
  cizgi(c, govde, 0.105, [omuz, dirsek]);
  cizgi(c, govde, 0.085, [dirsek, el]);
  daire(c, '#121416', el[0], el[1], 0.05);
  // kask
  const bas = [omuz[0] + 0.13 + cokme * 0.05, omuz[1] + 0.2 - cokme * 0.05];
  cizgi(c, govde, 0.1, [omuz, [bas[0] - 0.03, bas[1] - 0.06]]);
  c.save(); c.translate(bas[0], bas[1]); c.rotate(-0.12 - cokme * 0.15);
  const gr = c.createLinearGradient(0, 0.14, 0, -0.14);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#c9ced3');
  c.fillStyle = gr; c.beginPath(); c.ellipse(-0.01, 0.01, 0.155, 0.14, 0, 0, 6.2832); c.fill();
  dolgu(c, '#e4e8eb', [[0.02, -0.13], [0.16, -0.11], [0.165, -0.04], [0.04, -0.03]], 0.03);
  c.fillStyle = '#15181b'; c.beginPath(); c.moveTo(0.03, 0.075); c.quadraticCurveTo(0.13, 0.08, 0.152, 0.005); c.lineTo(0.145, -0.035); c.lineTo(0.03, -0.02); c.closePath(); c.fill();
  c.strokeStyle = renk.ana; c.lineWidth = 0.035; c.beginPath(); c.arc(-0.01, 0.01, 0.13, 1.9, 3.5); c.stroke();
  c.restore();
}

/** Salıncak ve ön çatal; kafa noktası gövdeyle birlikte döner. */
export function salincakCiz(c, g) {
  if (g.scooter) return;
  cizgi(c, '#4a5057', 0.06, [[0, g.rA], [g.pivot[0], g.pivot[1]]]);
  daire(c, '#2b2f33', 0, g.rA, 0.05);
}
export function catalCiz(c, g, kafa, aks) {
  cizgi(c, '#c9a227', 0.05, [[kafa[0], kafa[1]], [(kafa[0] + aks[0]) / 2, (kafa[1] + aks[1]) / 2]]);
  cizgi(c, '#7b838b', 0.036, [[(kafa[0] + aks[0]) / 2, (kafa[1] + aks[1]) / 2], aks]);
  cizgi(c, '#2b2f33', 0.055, [[aks[0] - 0.02, aks[1] + 0.07], aks]);
}
export function onCamurluk(c, g, aks, renk) {
  c.strokeStyle = renk.koyu; c.lineWidth = 0.04; c.lineCap = 'round';
  const yuk = g.tip === 'adventure' ? 0.035 : 0.03;
  c.beginPath(); c.arc(aks[0], aks[1], g.rO + yuk, 0.7, 2.35); c.stroke();
}
