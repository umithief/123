// A motosikletinin göstergesi (TFT panel) ve yarış şeridi. Canvas'ın alt bölümüne çizilir.
import { sayiBicim } from '../hesap.js';

const YAZI = 'Helvena, system-ui, sans-serif';
const RENK = { zemin: '#15181b', bos: '#2d3237', dolu: '#f4f1ea', yakin: '#ff8a4c', kirmizi: '#ff4d42', soluk: '#a9b0b6', a: '#ff7a3d', b: '#3fb5a9' };

/** Rakamları sabit genişlikte yazar; hız değişirken sayı titremez. Sağa hizalı. */
function rakam(c, metin, xSag, y, boy, genislik) {
  c.font = `650 ${boy}px ${YAZI}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  for (let i = metin.length - 1, x = xSag - genislik / 2; i >= 0; i--) {
    const k = metin[i]; const dar = k === ',' || k === '.' ? 0.5 : 1;
    if (dar !== 1) x += genislik * 0.25;
    c.fillText(k, x, y); x -= genislik * (dar === 1 ? 1 : 0.75);
  }
}

export function gostergeYuksekligi(w, h) { return Math.round(w < 640 ? Math.min(168, h * 0.4) : Math.max(134, Math.min(150, h * 0.25))); }

export function gostergeCiz(c, x0, y0, w, h, { A, B, mesafe, durum, ipucu, azHareket }) {
  const { arac, d } = A; const mot = arac.motor;
  const dar = w < 640; const pay = dar ? 14 : 24;
  c.fillStyle = RENK.zemin; c.fillRect(x0, y0, w, h);
  const xL = x0 + pay; const xR = x0 + w - pay;

  // --- vites
  const vg = dar ? 54 : 78;
  const vitesY = y0 + (dar ? 52 : 66);
  const idealDevir = arac.vitesDevri ? arac.vitesDevri[d.vites - 1] : Infinity;
  const vitesZamani = durum.canli && arac.vitesler && d.vites < arac.vitesler.length && d.n >= idealDevir * 0.985 && d.kesinti <= 0;
  const yan = vitesZamani && (azHareket || Math.floor(performance.now() / 90) % 2 === 0);
  c.textBaseline = 'alphabetic'; c.textAlign = 'left';
  if (arac.vitesler) {
    c.fillStyle = yan ? RENK.yakin : RENK.dolu; c.font = `650 ${dar ? 54 : 66}px ${YAZI}`;
    c.fillText(durum.canli || d.v > 0.5 ? String(d.vites) : 'N', xL, vitesY);
    c.fillStyle = RENK.soluk; c.font = `500 12px ${YAZI}`; c.fillText(arac.sanziman === 'dct' ? 'vites, DCT' : 'vites', xL, vitesY + 17);
  } else {
    c.fillStyle = RENK.dolu; c.font = `650 ${dar ? 26 : 32}px ${YAZI}`; c.fillText('CVT', xL, vitesY - 12);
    c.fillStyle = RENK.soluk; c.font = `500 12px ${YAZI}`; c.fillText('otomatik', xL, vitesY + 7);
  }

  // --- hız
  const hizGen = dar ? 31 : 39;
  c.fillStyle = RENK.dolu; rakam(c, String(Math.round(d.v * 3.6)), dar ? xR : xR - 46, vitesY, dar ? 54 : 66, hizGen);
  c.fillStyle = RENK.soluk; c.font = `500 ${dar ? 12 : 14}px ${YAZI}`; c.textAlign = dar ? 'right' : 'left';
  if (dar) c.fillText('km/s', xR, vitesY + 17); else c.fillText('km/s', xR - 38, vitesY);

  // --- devir çubuğu
  const tx0 = dar ? xL : xL + vg + 18; const tx1 = dar ? xR : xR - 46 - hizGen * 3 - 26;
  const tY = dar ? vitesY + 30 : y0 + 20; const tH = dar ? 26 : 36;
  const enCok = Math.ceil((mot.kesici * 1.02) / 1000) * 1000; const n = Math.floor((tx1 - tx0) / 9);
  const kir = mot.kesici * 0.985;
  for (let i = 0; i < n; i++) {
    const devir = ((i + 0.5) / n) * enCok; const yuk = tH * (0.42 + 0.58 * Math.min(1, devir / mot.nP) ** 2);
    c.fillStyle = devir <= d.n ? (devir >= kir ? RENK.kirmizi : devir >= idealDevir * 0.93 ? RENK.yakin : RENK.dolu) : devir >= kir ? '#5a2723' : RENK.bos;
    c.fillRect(tx0 + i * 9, tY + tH - yuk, 6.4, yuk);
  }
  c.font = `500 11px ${YAZI}`; c.textAlign = 'center'; c.fillStyle = RENK.soluk;
  for (let k = 0; k <= enCok / 1000; k += dar && enCok > 9000 ? 2 : 1) c.fillText(String(k), tx0 + ((k * 1000) / enCok) * n * 9, tY + tH + 14);
  if (Number.isFinite(idealDevir) && d.vites < (arac.vitesler?.length ?? 0)) { // ideal vites işareti
    const ix = tx0 + (idealDevir / enCok) * n * 9;
    c.fillStyle = RENK.yakin; c.beginPath(); c.moveTo(ix, tY - 2); c.lineTo(ix - 5, tY - 10); c.lineTo(ix + 5, tY - 10); c.fill();
  }

  // --- yarış şeridi
  const sY = y0 + h - (dar ? 24 : 24);
  const zamanG = dar ? 66 : 74;
  c.fillStyle = RENK.dolu; rakam(c, sayiBicim(Math.min(A.bitis?.t ?? d.t, 999.99), 2), xL + zamanG - 8, sY + 6, dar ? 17 : 19, dar ? 10.6 : 12);
  const s0 = xL + zamanG + 12; const s1 = xR - (dar ? 48 : 64); const uz = mesafe || Math.max(100, A.d.x, B ? B.d.x : 0) * 1.05;
  c.fillStyle = RENK.bos; c.fillRect(s0, sY - 2, s1 - s0, 4);
  const adim = uz > 600 ? 200 : 100;
  for (let m = adim; m < uz; m += adim) c.fillRect(s0 + ((s1 - s0) * m) / uz, sY - 6, 1.5, 12);
  if (mesafe) { c.fillStyle = RENK.dolu; c.fillRect(s1 - 2, sY - 9, 3, 18); }
  for (const y of B ? [B, A] : [A]) {
    const px = s0 + (s1 - s0) * Math.min(1, y.d.x / uz);
    c.fillStyle = RENK.zemin; c.beginPath(); c.arc(px, sY, 9, 0, 6.283); c.fill();
    c.fillStyle = RENK[y.slot]; c.beginPath(); c.arc(px, sY, 7, 0, 6.283); c.fill();
    c.fillStyle = '#15181b'; c.font = `700 10px ${YAZI}`; c.textAlign = 'center'; c.fillText(y.slot.toUpperCase(), px, sY + 3.6);
  }
  c.fillStyle = RENK.soluk; c.font = `500 12px ${YAZI}`; c.textAlign = 'right'; c.fillText(`${Math.round(mesafe ? Math.min(A.d.x, mesafe) : A.d.x)} m`, xR, sY + 4);

  // --- rakip bilgisi / ipucu satırı
  if (!dar) {
    const iY = tY + tH + 14 + 20; c.textAlign = 'left'; c.font = `500 13px ${YAZI}`;
    if (ipucu) { c.fillStyle = RENK.yakin; c.fillText(ipucu, tx0, iY); }
    else if (B) {
      const f = B.d.x - A.d.x;
      c.fillStyle = RENK.b; c.fillText('B', tx0, iY); c.fillStyle = RENK.soluk;
      c.fillText(`${Math.round(B.d.v * 3.6)} km/s${B.arac.vitesler ? `, ${B.d.vites}. vites` : ''}, ${Math.abs(f) < 0.5 ? 'yan yana' : `${sayiBicim(Math.abs(f), 1)} m ${f > 0 ? 'önde' : 'geride'}`}`, tx0 + 16, iY);
    }
  }
}
