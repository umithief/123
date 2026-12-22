// Sürüş simülasyonunun yöneticisi: fazlar, girdi, kare döngüsü, koşu kaydı.
// Yalnızca kullanıcı "Simülasyonu başlat" düğmesine bastığında dinamik import ile yüklenir.
//
//   hazirlik → sari → yaris → bitti        (erken basılırsa: sari → erken → hazirlik)
//
// Zaman: `saat` yeşil ışıktan beri geçen süredir. Her motosiklet kendi kalkışından itibaren
// sabit 1/240 s adımlarla ilerler (d.t = saat − tepki); sonuç kare hızından bağımsızdır.
import { yeniDurum, adim, gecis, tekerDevri, idealKosu, ADIM, SABIT_HIZ_SURESI } from '../sim/dinamik.js';
import { aracHazirla, YUZ_SINIRI, sayiBicim } from '../hesap.js';
import { modelAdi } from '../sayfa.js';
import { sahneKur } from './sahne.js';
import { gostergeCiz, gostergeYuksekligi } from './gosterge.js';
import { sesKur } from './ses.js';
import { raporCiz, sonucCumlesi } from './rapor.js';

const RAKIP_TEPKI = 0.2; //  s; B modelinin yeşil ışığa tepkisi (kullanıcı A'yı sürerken)
const SARI_ARALIK = 0.5; //  s; sarı ışıklar arası
const IZ_ARALIGI = 4; //     adım; koşu kaydı 1/60 s
const KOSU_SINIRI = 180; //  s
const KALITE = [2, 1.5, 1.2, 1]; // tuval çözünürlüğü (CSS pikseli başına); kare süresi yetmezse bir alta inilir
const KARE_HEDEFI = 0.0195; // s; ortalama bunu aşarsa çözünürlük düşer
const KARE_ORNEGI = 20;

const IKON = {
  durak: '<path d="M8 5v14M16 5v14"/>',
  devam: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>',
  yeniden: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5M4.5 3.8v4.4h4.4"/>',
  sesli: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  sessiz: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5"/>',
  tam: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
const ikon = (ad) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[ad]}</svg>`;

export function baslat(kap, { A, B, ayar, raporKap }) {
  const dokunmatik = window.matchMedia('(pointer: coarse)').matches;
  kap.innerHTML = '<div class="msim-oyun" tabindex="-1">'
    + '<canvas class="msim-oyun__tuval" role="img"></canvas>'
    + '<div class="msim-oyun__araclar">'
    + `<button type="button" data-is="durak" aria-label="Duraklat">${ikon('durak')}</button>`
    + `<button type="button" data-is="yeniden" aria-label="Yeniden başlat">${ikon('yeniden')}</button>`
    + `<button type="button" data-is="ses" aria-pressed="false" aria-label="Motor sesi">${ikon('sessiz')}</button>`
    + `<button type="button" data-is="tam" aria-label="Tam ekran">${ikon('tam')}</button></div>`
    + '<div class="msim-oyun__mesaj" hidden><div class="msim-oyun__metin" role="status"></div><button type="button" class="button button--primary" data-is="ileri" hidden></button></div>'
    + '<div class="msim-oyun__kontrol">'
    + '<button type="button" class="msim-oyun__vites"><b>Vites ↑</b><span></span></button>'
    + `<button type="button" class="msim-oyun__gaz" aria-pressed="false"><b>Gaz</b><span>${dokunmatik ? 'Basılı tutun' : 'Boşluk, basılı tutun'}</span></button>`
    + '</div></div>';
  const $ = (s) => kap.querySelector(s);
  const tuval = $('canvas'); const ctx = tuval.getContext('2d', { alpha: false });
  const mesajKutu = $('.msim-oyun__mesaj'); const metinEl = $('.msim-oyun__metin'); const ileriD = $('[data-is=ileri]');
  const gazD = $('.msim-oyun__gaz'); const vitesD = $('.msim-oyun__vites'); const kontrol = $('.msim-oyun__kontrol');
  const durakD = $('[data-is=durak]'); const sesD = $('[data-is=ses]'); const tamD = $('[data-is=tam]');
  const azHareket = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ses = sesKur(); if (!ses) sesD.hidden = true;
  if (!document.fullscreenEnabled) tamD.hidden = true;

  let yarisci = []; let sahne = null; let mesafe = null;
  let faz = 'hazirlik'; let fazT = 0; let bekleme = 1; let saat = 0; let bitisSayaci = 0;
  let gaz = false; let yukselt = false; let durakli = false; let gorunur = true; let yasiyor = true;
  let kalite = 0; let kaliteEski = 0; let kaliteOnceki = 0; let kaliteDur = false; let ornek = -4; let ornekT = 0;
  let w = 0; let h = 0; let gh = 0; let onceki = 0; let kare = 0; let kareIstegi = 0; let rapor = null;
  const isik = { hazir: false, sari: 0, yesil: false, kirmizi: false };
  const durum = { canli: false, isik, etiket: 1 };
  const rekorlar = new Map();
  const insan = () => ayar.surus === 'ben';

  // ------------------------------------------------------------ kurulum
  function mesaj(metin, dugme) {
    if (metinEl.textContent !== metin) metinEl.textContent = metin;
    mesajKutu.hidden = !metin; ileriD.hidden = !dugme; mesajKutu.classList.toggle('msim-oyun__mesaj--orta', Boolean(dugme));
    if (dugme) ileriD.textContent = dugme;
  }

  function kur() {
    mesafe = ayar.tur === '100' ? null : Number(ayar.tur);
    yarisci = [];
    for (const [slot, m] of [['a', A], ['b', B]]) {
      const arac = m && aracHazirla(m, ayar.kosul);
      if (!arac) continue;
      const surucu = insan() && !yarisci.length;
      yarisci.push({
        slot, m, ad: modelAdi(m), arac, d: yeniDurum(), insan: surucu,
        tepki: surucu ? null : insan() ? RAKIP_TEPKI : 0, otomatik: surucu ? ayar.oto : true,
        iz: [[0, 0, 0, 1]], vitesler: [], bitis: null, pes: false, sayac: 0, sabit: 0,
        girdi: { gaz: 0, yukselt: false, otomatik: surucu ? ayar.oto : true },
      });
    }
    kontrol.hidden = !insan();
    const a = yarisci[0]?.arac;
    vitesD.disabled = !a?.vitesler;
    vitesD.querySelector('b').textContent = a && !a.vitesler ? 'CVT' : 'Vites ↑';
    vitesD.querySelector('span').textContent = a && !a.vitesler ? 'vitessiz' : ayar.oto ? 'otomatik' : dokunmatik ? 'dokunun' : 'Sağ ok';
    if (!yarisci.length) { faz = 'veri-yok'; sahne = null; ctx.fillStyle = '#15181b'; ctx.fillRect(0, 0, w, h); mesaj('Seçili modellerin gücü ya da ağırlığı yayımlanmadığı için koşu hesaplanamıyor. Başka bir model seçin.'); return; }
    tuval.setAttribute('aria-label', `Pistte ${yarisci.map((y) => y.ad).join(' ve ')}`);
    sahne = sahneKur(ctx, { yarisci, mesafe, kosul: ayar.kosul, azHareket });
    if (ses?.acik) ses.yarisci(yarisci);
    boyutla(true);
    diz();
  }

  /** Motosikletleri start çizgisine dizer. */
  function diz() {
    for (const y of yarisci) {
      y.d = yeniDurum(); y.tepki = y.insan ? null : insan() ? RAKIP_TEPKI : 0;
      y.iz = [[0, 0, 0, 1]]; y.vitesler = []; y.bitis = null; y.pes = false; y.sayac = 0; y.sabit = 0;
    }
    faz = 'hazirlik'; fazT = 0; saat = 0; bitisSayaci = 0; bekleme = 0.9 + Math.random() * 0.9; yukselt = false; durum.canli = false; durum.etiket = 1;
    isik.hazir = false; isik.sari = 0; isik.yesil = false; isik.kirmizi = false;
    durakli = false; durakYaz();
    mesaj(insan() ? 'Yeşil ışıkta gaza basıp basılı tutun.' : 'Start ışıkları bekleniyor.');
    calis();
  }

  function boyutla(zorla) {
    const r = tuval.getBoundingClientRect(); const W = Math.round(r.width); const H = Math.round(r.height);
    if (!W || !H || (!zorla && W === w && H === h && tuval.width)) return;
    w = W; h = H; gh = gostergeYuksekligi(w, h);
    const dpr = Math.min(KALITE[kalite], window.devicePixelRatio || 1);
    if (tuval.width !== Math.round(w * dpr)) tuval.width = Math.round(w * dpr);
    if (tuval.height !== Math.round(h * dpr)) tuval.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (sahne) { sahne.boyutla(w, h - gh, dpr); cizKare(0); }
  }

  // ------------------------------------------------------------ fizik
  function ilerlet(y, d) {
    const t0 = d.t; const v0 = d.v; const x0 = d.x; const den = d.vites;
    const n0 = y.arac.vitesler ? tekerDevri(y.arac, v0, den) : 0;
    adim(y.arac, d, y.girdi);
    if (d.vites > den) { y.girdi.yukselt = false; if (y.insan) yukselt = false; }
    if (y.bitis || y.pes) return;
    if (d.vites > den) y.vitesler.push({ t: t0, v: v0 * 3.6, n: n0, ideal: y.arac.vitesDevri[den - 1], den });
    const c = mesafe ? gecis(d, t0, v0, x0, 'x', mesafe) : gecis(d, t0, v0, x0, 'v', 100 / 3.6);
    if (c) { y.bitis = c; y.iz.push([c.t, c.v, mesafe || x0, d.vites]); return; }
    if (++y.sayac % IZ_ARALIGI === 0) y.iz.push([d.t, d.v * 3.6, d.x, d.vites]);
    // 0-100 koşusunda hız artık artmıyorsa hedefe ulaşılamaz
    y.sabit = d.a < 0.004 && d.gaz > 0.98 && !d.kesici ? y.sabit + ADIM : 0;
    y.pes = d.t > KOSU_SINIRI || (!mesafe && (d.t > YUZ_SINIRI || y.sabit > SABIT_HIZ_SURESI));
  }
  const tamam = (y) => y.bitis || y.pes;

  function kalk(y, t) { y.tepki = t; y.d.gaz = 1; y.girdi.gaz = 1; }

  function yarisAdimi() {
    for (const y of yarisci) {
      if (y.tepki === null) continue;
      const bitti = tamam(y);
      y.girdi.gaz = bitti ? 0 : y.insan ? (gaz ? 1 : 0) : 1;
      if (y.insan) y.girdi.yukselt = yukselt && !bitti;
      if (y.d.t === 0) y.d.gaz = 1;
      const hedef = saat - y.tepki;
      while (y.d.t < hedef) ilerlet(y, y.d);
    }
    if (yarisci[0].insan && !yarisci[0].arac.vitesler) yukselt = false;
    if (yarisci.every(tamam)) { bitir(); return; }
    // A bitirdiyse, geride kalan B en çok 3 s izlenir; kalanı kopya durumla hemen hesaplanır.
    if (tamam(yarisci[0]) && (bitisSayaci += 1)) {
      const y = yarisci[1];
      if (saat - yarisci[0].tepki - (yarisci[0].bitis?.t ?? yarisci[0].d.t) > 3) {
        const kopya = { ...y.d }; y.girdi.gaz = 1;
        while (!tamam(y)) ilerlet(y, kopya);
        bitir();
      }
    }
  }

  function rekorMetni(y) {
    if (!y.insan || !y.bitis) return '';
    const k = `${y.m.id}|${ayar.tur}|${JSON.stringify(ayar.kosul)}`; const e = rekorlar.get(k);
    if (e === undefined || y.bitis.t < e) rekorlar.set(k, y.bitis.t);
    if (e === undefined) return '';
    return y.bitis.t < e ? `Önceki en iyi sürenizi ${sayiBicim(e - y.bitis.t, 2)} s geçtiniz.` : `Bu koşuldaki en iyi süreniz ${sayiBicim(e, 2)} s.`;
  }

  function bitir() {
    faz = 'bitti'; fazT = 0; durum.canli = false;
    mesaj(sonucCumlesi(yarisci, ayar.tur), 'Tekrar yarış');
    const a = yarisci[0]; let ideal = null;
    if (a.insan) {
      const s = idealKosu(a.arac, { hizlar: [100], mesafeler: mesafe ? [mesafe] : [], sinir: mesafe ? KOSU_SINIRI : YUZ_SINIRI, iz: IZ_ARALIGI });
      const t = mesafe ? s.mesafe[mesafe] : s.hiz[100];
      ideal = { tepki: NaN, bitis: t === undefined ? null : { t, v: mesafe ? s.cizgi[mesafe] : 100 }, iz: s.iz, vitesler: s.vitesler };
    }
    rapor = raporCiz(raporKap, { yarisci, tur: ayar.tur, surucu: ayar.surus, ideal, rekor: rekorMetni(a) });
  }

  // ------------------------------------------------------------ kare döngüsü
  function cizKare(dt) {
    if (!sahne || !w) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h - gh); ctx.clip();
    sahne.ciz(durum, dt);
    ctx.restore();
    const a = yarisci[0];
    const ipucu = a.insan && durum.canli && !a.otomatik && a.d.kesici && a.arac.vitesler && a.d.vites < a.arac.vitesler.length ? 'Devir kesicide: vites yükseltin' : '';
    gostergeCiz(ctx, 0, h - gh, w, gh, { A: a, B: yarisci[1], mesafe, durum, ipucu, azHareket });
  }

  /** Zayıf cihazda çözünürlüğü düşürerek akıcılığı korur. Düşürmek işe yaramazsa (ör. 30 Hz pil tasarrufu) geri alır. */
  function kaliteAyarla(dt) {
    if (kaliteDur || dt <= 0) return;
    if (++ornek <= 0) return; // değişiklikten sonraki ilk kareler sayılmaz
    ornekT += dt;
    if (ornek < KARE_ORNEGI) return;
    const ort = ornekT / ornek; ornek = -4; ornekT = 0;
    if (kaliteOnceki && ort > kaliteOnceki * 0.92) { kalite = kaliteEski; kaliteDur = true; boyutla(true); return; }
    if (ort <= KARE_HEDEFI) { kaliteOnceki = 0; return; }
    const dprE = window.devicePixelRatio || 1; let k = kalite + 1;
    while (k < KALITE.length && KALITE[k] >= dprE) k += 1;
    if (k >= KALITE.length) { kaliteDur = true; return; }
    kaliteOnceki = ort; kaliteEski = kalite; kalite = k; boyutla(true);
  }

  function dongu(zaman) {
    kareIstegi = 0;
    if (!yasiyor || durakli || !sahne) return;
    const dt = onceki ? Math.min(0.1, (zaman - onceki) / 1000) : 0;
    onceki = zaman; fazT += dt; kaliteAyarla(dt);
    const a = yarisci[0];
    if (faz === 'hazirlik') {
      isik.hazir = fazT > 0.45;
      if (fazT > bekleme) { faz = 'sari'; fazT = 0; isik.sari = 1; }
    } else if (faz === 'sari') {
      isik.sari = Math.min(3, 1 + Math.floor(fazT / SARI_ARALIK));
      if (a.insan && gaz) {
        faz = 'erken'; fazT = 0; isik.sari = 0; isik.kirmizi = true;
        mesaj('Erken çıkış. Gazı bırakın ve yeşil ışığı bekleyin; start yeniden kuruluyor.');
      } else if (fazT >= SARI_ARALIK * 3) {
        faz = 'yaris'; saat = 0; isik.sari = 0; isik.yesil = true; durum.canli = true;
        mesaj(a.insan ? 'Gaz!' : '');
      }
    } else if (faz === 'erken') {
      if (fazT > 1.9 && !gaz) diz();
    } else if (faz === 'yaris') {
      saat += dt;
      yarisAdimi();
      if (faz === 'yaris') { durum.etiket = Math.max(0, 1 - (saat - 1.6) / 0.8); if (saat > 1 && a.tepki !== null && !mesajKutu.hidden) mesaj(''); }
    } else if (faz === 'bitti') {
      for (const y of yarisci) { y.girdi.gaz = 0; y.girdi.yukselt = false; for (let t = dt; t > 0; t -= ADIM) adim(y.arac, y.d, y.girdi); }
    }
    // Start öncesi motor devri: gaz açılırsa yükselir
    if (faz === 'hazirlik' || faz === 'sari' || faz === 'erken') {
      for (const y of yarisci) {
        const hedef = y.insan && gaz ? y.arac.motor.nP * 0.8 : !y.insan && faz === 'sari' ? y.arac.kalkisDevri : 1300;
        y.d.n += (hedef - y.d.n) * Math.min(1, dt * 7); y.d.gaz = 0;
      }
    }
    ses?.guncelle(yarisci, durum.canli);
    cizKare(dt);
    kare++;
    // Bitişten sonra motosikletler yavaşlarken birkaç saniye daha çizilir, sonra döngü durur (pil).
    if (faz === 'bitti' && fazT > 4) { ses?.sustur(); return; }
    kareIstegi = requestAnimationFrame(dongu);
  }
  function calis() { if (!kareIstegi && yasiyor && !durakli && gorunur && sahne) { onceki = 0; ses?.surdur(); kareIstegi = requestAnimationFrame(dongu); } }

  function durakYaz() {
    durakD.innerHTML = ikon(durakli ? 'devam' : 'durak'); durakD.setAttribute('aria-label', durakli ? 'Devam et' : 'Duraklat');
  }
  function durakla(v) {
    if (v === durakli || faz === 'bitti' || faz === 'veri-yok') return;
    durakli = v; durakYaz();
    if (v) { cancelAnimationFrame(kareIstegi); kareIstegi = 0; gazBas(false); ses?.sustur(); mesaj('Duraklatıldı.', 'Devam et'); }
    else { mesaj(faz === 'yaris' ? '' : insan() ? 'Yeşil ışıkta gaza basıp basılı tutun.' : ''); calis(); }
  }

  // ------------------------------------------------------------ girdi
  function gazBas(v) {
    if (gaz === v) return;
    gaz = v; gazD.setAttribute('aria-pressed', String(v));
    const a = yarisci[0];
    if (v && faz === 'yaris' && a?.insan && a.tepki === null && !durakli) {
      kalk(a, saat + Math.max(0, Math.min(0.1, (performance.now() - onceki) / 1000)));
      mesaj('');
    }
  }
  const vitesBas = () => { if (faz === 'yaris' && yarisci[0]?.tepki !== null) yukselt = true; };
  const oyunEl = $('.msim-oyun');
  const odakla = () => (insan() && !kontrol.hidden ? gazD : oyunEl).focus({ preventScroll: true });
  tuval.addEventListener('pointerdown', (e) => { e.preventDefault(); odakla(); }); // sahneye dokununca klavye simülasyona geçer
  gazD.addEventListener('pointerdown', (e) => { e.preventDefault(); gazD.focus({ preventScroll: true }); try { gazD.setPointerCapture(e.pointerId); } catch (_) { /* yok say */ } gazBas(true); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) gazD.addEventListener(t, () => gazBas(false));
  for (const el of [gazD, vitesD]) el.addEventListener('contextmenu', (e) => e.preventDefault());
  vitesD.addEventListener('pointerdown', (e) => { e.preventDefault(); vitesBas(); });
  vitesD.addEventListener('click', (e) => { if (e.detail === 0) vitesBas(); }); // klavye/ekran okuyucu
  kap.addEventListener('click', (e) => {
    const is = e.target.closest('[data-is]')?.dataset.is;
    if (is === 'durak') durakla(!durakli);
    else if (is === 'yeniden') yeniden();
    else if (is === 'ileri') { if (durakli) { durakla(false); odakla(); } else yeniden(); } // düğme gizlenir; odak kaybolmasın
    else if (is === 'ses') {
      const v = !ses.acik; ses.ayarla(v, yarisci);
      sesD.setAttribute('aria-pressed', String(v)); sesD.innerHTML = ikon(v ? 'sesli' : 'sessiz');
    } else if (is === 'tam') { if (document.fullscreenElement) document.exitFullscreen(); else kap.requestFullscreen?.().catch(() => {}); }
  });
  function yeniden() { if (!sahne) return; diz(); odakla(); }

  function tus(e, basili) {
    const etkin = document.activeElement; const icinde = kap.contains(etkin);
    if (!basili) { if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'Enter') gazBas(false); return; }
    // Ayar seçildikten sonra odak formda kalır; radyo ve kaydırıcıda Boşluk'un işlevi yoktur, gaz sayılır.
    const formda = etkin?.form?.id === 'msim-ayar' && etkin.type !== 'checkbox' && e.code === 'Space';
    if (!gorunur || !(icinde || formda || etkin === document.body) || e.ctrlKey || e.metaKey || e.altKey) return;
    const baskaDugme = icinde && etkin.tagName === 'BUTTON' && etkin !== gazD;
    if ((e.code === 'Space' && !baskaDugme) || e.key === 'ArrowUp' || (e.key === 'Enter' && etkin === gazD)) {
      if (!insan() || (faz === 'bitti' && !e.repeat && !icinde)) return;
      e.preventDefault(); if (!e.repeat) gazBas(true);
    } else if (e.key === 'ArrowRight' || (icinde && (e.key === 'e' || e.key === 'E'))) {
      if (!insan()) return; e.preventDefault(); if (!e.repeat) vitesBas();
    } else if (!icinde) return; // tek harfli kısayollar yalnızca odak simülasyondayken
    else if (e.key === 'r' || e.key === 'R') yeniden();
    else if (e.key === 'p' || e.key === 'P') durakla(!durakli);
  }
  const kd = (e) => tus(e, true); const ku = (e) => tus(e, false);
  const sekme = () => { if (document.hidden) durakla(true); };
  const odak = () => gazBas(false);
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', odak);
  document.addEventListener('visibilitychange', sekme);
  const ro = new ResizeObserver(() => boyutla(false)); ro.observe(tuval);
  let raporGen = 0;
  const rro = new ResizeObserver(() => { const g = raporKap.clientWidth; if (g !== raporGen) { raporGen = g; rapor?.yenidenBoyutla(); } }); rro.observe(raporKap);
  // Sahne ekrandan çıkınca yarış durur; geri gelince kullanıcı "Devam et" der.
  const io = new IntersectionObserver(([k]) => {
    gorunur = k.intersectionRatio > 0.25;
    if (!gorunur && (faz === 'yaris' || faz === 'sari')) durakla(true); else if (gorunur) calis();
  }, { threshold: [0, 0.25, 0.5] });
  io.observe(kap);

  // Sahnenin tamamı (kontroller dahil) üst menü ile alttaki kayıt çubuğu arasında görünsün.
  kap.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  kur();
  odakla();

  return {
    modelleriAyarla(a, b) { A = a; B = b; kur(); },
    ayarla(yeni) { ayar = yeni; kur(); },
    kapat() {
      yasiyor = false; cancelAnimationFrame(kareIstegi); ro.disconnect(); rro.disconnect(); io.disconnect(); ses?.kapat();
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', odak); document.removeEventListener('visibilitychange', sekme);
    },
    get kareSayisi() { return kare; },
    get cozunurluk() { return tuval.width / w; },
    get faz() { return durakli ? 'durakli' : faz; },
    get kosu() { return yarisci.map((y) => ({ slot: y.slot, id: y.m.id, tepki: y.tepki, bitis: y.bitis, pes: y.pes, v: y.d.v * 3.6, x: y.d.x, vites: y.d.vites, vitesler: y.vitesler.length })); },
  };
}
