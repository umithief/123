// Koşu raporu: sonuç cümlesi, hız–zaman grafiği (SVG, imleçle okunur) ve ayrıntı tablosu.
import { sayiBicim } from '../hesap.js';
import { esc } from '../sayfa.js';

// dataviz doğrulayıcısından geçen ikili (açık zemin): a rozetle aynı, b rozetin bir ton açığı
const RENK = { a: '#c2410c', b: '#00897b' };
const sn = (v, b = 2) => (Number.isFinite(v) ? `${sayiBicim(v, b)} s` : '—');

/** Kayıttan belirli hız/mesafe için ara değerli süre */
function sureBul(iz, sutun, hedef) {
  for (let i = 1; i < iz.length; i++) {
    if (iz[i][sutun] >= hedef) {
      const a = iz[i - 1]; const b = iz[i]; const k = b[sutun] === a[sutun] ? 1 : (hedef - a[sutun]) / (b[sutun] - a[sutun]);
      return a[0] + (b[0] - a[0]) * k;
    }
  }
  return NaN;
}

export function sonucCumlesi(yarisci, tur) {
  const [A, B] = yarisci; const hedef = tur === '100' ? '100 km/s’ye' : 'çizgiye';
  if (!B) return A.bitis ? `${A.ad} ${hedef} ${sayiBicim(A.bitis.t, 2)} saniyede ulaştı.` : `${A.ad} 100 km/s’ye ulaşamadı.`;
  if (!A.bitis && !B.bitis) return 'İki model de 100 km/s’ye ulaşamadı.';
  if (!A.bitis || !B.bitis) return `${(A.bitis ? A : B).ad} kazandı; ${(A.bitis ? B : A).ad} 100 km/s’ye ulaşamadı.`;
  const f = B.tepki + B.bitis.t - (A.tepki + A.bitis.t);
  if (Math.abs(f) < 0.005) return 'Berabere: iki motosiklet aynı anda vardı.';
  const k = f > 0 ? A : B;
  return `${k.ad} ${hedef} ${sayiBicim(Math.abs(f), 2)} s önce vardı.`;
}

function grafik(yarisci, genislik) {
  const seri = yarisci.map((y) => ({ slot: y.slot, ad: y.ad, renk: RENK[y.slot], iz: y.iz, vites: y.vitesler }));
  const W = Math.max(280, genislik); const H = W < 560 ? 230 : 280; const sol = 38; const sag = 14; const ust = 12; const alt = 34;
  const tMax = Math.max(...seri.map((s) => s.iz.at(-1)[0])) || 1; const vMax = Math.ceil((Math.max(...seri.flatMap((s) => s.iz.map((p) => p[1]))) + 8) / 20) * 20;
  const X = (t) => sol + ((W - sol - sag) * t) / tMax; const Y = (v) => H - alt - ((H - ust - alt) * v) / vMax;
  const adimT = tMax > 24 ? 10 : tMax > 12 ? 4 : tMax > 6 ? 2 : 1; const adimV = vMax > 160 ? 40 : 20;
  let s = `<svg class="msim-grafik__svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hız–zaman grafiği; değerler alttaki tabloda">`;
  for (let v = 0; v <= vMax; v += adimV) s += `<line x1="${sol}" x2="${W - sag}" y1="${Y(v)}" y2="${Y(v)}" class="msim-grafik__iz"/><text x="${sol - 7}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
  for (let t = 0; t <= tMax; t += adimT) s += `<text x="${X(t)}" y="${H - alt + 18}" text-anchor="middle">${t}</text>`;
  s += `<text x="${W - sag}" y="${H - 3}" text-anchor="end">kalkıştan sonra geçen süre (s)</text>`;
  for (const q of [...seri].reverse()) {
    const kes = Math.max(1, Math.floor(q.iz.length / 260));
    const yol = q.iz.filter((_, i) => i % kes === 0 || i === q.iz.length - 1).map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
    s += `<path d="${yol}" fill="none" stroke="${q.renk}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    for (const v of q.vites) s += `<circle cx="${X(v.t).toFixed(1)}" cy="${Y(v.v).toFixed(1)}" r="4.5" fill="${q.renk}" stroke="#fff" stroke-width="2"/>`;
  }
  s += `<line class="msim-grafik__imlec" y1="${ust}" y2="${H - alt}" x1="0" x2="0" visibility="hidden"/></svg>`;
  return { s, X, sol, sag, W, tMax, seri };
}

/** Raporu kap içine çizer. ideal: A için kusursuz koşu (yalnızca kullanıcı sürdüyse) */
export function raporCiz(kap, { yarisci, tur, surucu, ideal, rekor }) {
  const [A, B] = yarisci; const mesafe = tur === '100' ? null : Number(tur);
  const satirlar = [];
  const ekle = (ad, f, bicim = sn) => {
    const d = [f(A), B ? f(B) : NaN, surucu === 'ben' ? f(ideal) : NaN];
    if (d.some(Number.isFinite)) satirlar.push(`<tr><th scope="row">${ad}</th><td>${bicim(d[0])}</td>${B ? `<td>${bicim(d[1])}</td>` : ''}${surucu === 'ben' ? `<td>${bicim(d[2])}</td>` : ''}</tr>`);
  };
  if (surucu === 'ben') ekle('Tepki süresi', (y) => y.tepki);
  ekle('0-60 km/s', (y) => sureBul(y.iz, 1, 60));
  ekle('0-100 km/s', (y) => sureBul(y.iz, 1, 100));
  if (mesafe) { for (const m of [100, 200, 400, 1000]) if (m < mesafe) ekle(`${m} m`, (y) => sureBul(y.iz, 2, m)); ekle(`${mesafe} m`, (y) => y.bitis?.t ?? NaN); ekle('Çizgide hız', (y) => y.bitis?.v ?? NaN, (v) => (Number.isFinite(v) ? `${sayiBicim(v, 0)} km/s` : '—')); }

  let deger = '';
  if (surucu === 'ben' && A.bitis && ideal.bitis) {
    const kayip = A.bitis.t - ideal.bitis.t;
    const notlar = A.arac.vitesler && !A.otomatik ? A.vitesler.map((v) => {
      const f = v.n / v.ideal; const y = f < 0.94 ? 'erken' : f > 1.012 ? 'geç' : 'tam yerinde';
      return `<div>${v.den} → ${v.den + 1}. vites: ${sayiBicim(v.n, 0)} d/d, ${y}${y === 'tam yerinde' ? '' : ` (ideal ${sayiBicim(v.ideal, 0)})`}</div>`;
    }).join('') : '';
    deger = `<div class="msim-rapor__surus"><div>${kayip < 0.06 ? 'Kusursuz koşuya eşit sürdünüz.' : `Kalkıştan sonra kusursuz koşudan ${sayiBicim(kayip, 2)} s yavaş kaldınız.`} Işığa tepkiniz ${sayiBicim(A.tepki, 2)} s.${rekor ? ` ${rekor}` : ''}</div>${notlar}</div>`;
  }
  const bas = (y) => `<span class="msim-rozet msim-rozet--${y.slot}" aria-hidden="true">${y.slot.toUpperCase()}</span>${esc(y.ad)}`;
  kap.innerHTML = `<h3 class="msim-rapor__baslik" tabindex="-1">${esc(sonucCumlesi(yarisci, tur))}</h3>`
    + `<div class="msim-rapor__izgara"><figure class="msim-grafik"><figcaption>Hız (km/s); noktalar vites geçişleri</figcaption><div class="msim-grafik__aciklama">${yarisci.map((y) => `<span>${bas(y)}</span>`).join('')}</div><div class="msim-grafik__alan"></div></figure>`
    + `<div>${deger}<div class="blog-table-wrap" tabindex="0" role="group" aria-label="Ölçüm tablosu"><table class="blog-table msim-rapor__tablo"><thead><tr><th scope="col">Ölçüm</th><th scope="col">A</th>${B ? '<th scope="col">B</th>' : ''}${surucu === 'ben' ? '<th scope="col">A, kusursuz</th>' : ''}</tr></thead><tbody>${satirlar.join('')}</tbody></table></div></div></div>`;

  const alan = kap.querySelector('.msim-grafik__alan');
  const kur = () => {
    const g = grafik(yarisci, alan.clientWidth);
    alan.innerHTML = g.s + '<div class="msim-grafik__ipucu" hidden></div>';
    const im = alan.querySelector('.msim-grafik__imlec'); const ip = alan.querySelector('.msim-grafik__ipucu');
    const goster = (e) => {
      const r = alan.getBoundingClientRect(); const t = Math.max(0, Math.min(g.tMax, ((e.clientX - r.left - g.sol) / (g.W - g.sol - g.sag)) * g.tMax)); const x = g.X(t);
      im.setAttribute('x1', x); im.setAttribute('x2', x); im.setAttribute('visibility', 'visible');
      ip.hidden = false;
      ip.innerHTML = `<b>${sayiBicim(t, 1)} s</b>` + g.seri.map((s) => { const p = s.iz[Math.min(s.iz.length - 1, Math.round((t / s.iz.at(-1)[0]) * (s.iz.length - 1)))]; return t <= s.iz.at(-1)[0] + 0.05 ? `<span><i style="background:${s.renk}"></i>${s.slot.toUpperCase()} ${sayiBicim(p[1], 0)} km/s, ${sayiBicim(p[2], 0)} m</span>` : ''; }).join('');
      const iw = ip.offsetWidth; ip.style.transform = `translate(${x + 12 + iw > g.W ? x - iw - 12 : x + 12}px, 14px)`;
    };
    const gizle = () => { im.setAttribute('visibility', 'hidden'); ip.hidden = true; };
    alan.onpointermove = goster; alan.onpointerdown = goster; alan.onpointerleave = gizle;
  };
  kur();
  return { yenidenBoyutla: kur };
}
