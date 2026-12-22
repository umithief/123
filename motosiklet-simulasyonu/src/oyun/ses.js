// Motor sesi: Web Audio ile üretilir (ses dosyası yok). Ateşleme frekansı gerçek devirden ve
// silindir sayısından hesaplanır: f = devir / 60 × silindir / 2 (dört zamanlı motor).
// Kullanıcı sesi açana kadar AudioContext oluşturulmaz.

function motorSesi(ac, cikis, silindir) {
  const re = new Float32Array(14); const im = new Float32Array(14);
  // Tek silindirde alt harmonikler, çok silindirde üst harmonikler baskındır
  for (let i = 1; i < 14; i++) im[i] = (i % 2 ? 1 : 0.72) / i ** (silindir === 1 ? 0.75 : silindir === 2 ? 0.9 : 1.15);
  const dalga = ac.createPeriodicWave(re, im);
  const ana = ac.createOscillator(); ana.setPeriodicWave(dalga);
  const alt = ac.createOscillator(); alt.type = 'triangle';
  const altG = ac.createGain(); altG.gain.value = silindir <= 2 ? 0.7 : 0.35;
  const g = ac.createGain(); g.gain.value = 0;
  const bozucu = ac.createWaveShaper();
  const egri = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; egri[i] = Math.tanh(2.2 * x); }
  bozucu.curve = egri;
  const filtre = ac.createBiquadFilter(); filtre.type = 'lowpass'; filtre.Q.value = 0.9;
  const yon = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
  ana.connect(bozucu); alt.connect(altG); altG.connect(bozucu); bozucu.connect(filtre); filtre.connect(g); g.connect(yon); yon.connect(cikis);
  ana.start(); alt.start();
  return {
    guncelle(devir, gaz, seviye, pan) {
      const t = ac.currentTime; const f = Math.max(12, (devir / 60) * (silindir / 2));
      ana.frequency.setTargetAtTime(f, t, 0.02); alt.frequency.setTargetAtTime(f / 2, t, 0.02);
      filtre.frequency.setTargetAtTime(260 + gaz * 2300 + f * 3, t, 0.05);
      g.gain.setTargetAtTime(seviye * (0.35 + 0.65 * gaz), t, 0.04);
      if (yon.pan) yon.pan.setTargetAtTime(pan, t, 0.1);
    },
    kapat() { ana.stop(); alt.stop(); },
  };
}

export function sesKur() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  let ac = null; let ustG; let ruzgarG; let sesler = []; let acik = false;
  function olustur() {
    ac = new AC();
    ustG = ac.createGain(); ustG.gain.value = 0; ustG.connect(ac.destination);
    const n = ac.sampleRate * 2; const tampon = ac.createBuffer(1, n, ac.sampleRate); const v = tampon.getChannelData(0);
    for (let i = 0; i < n; i++) v[i] = Math.random() * 2 - 1;
    const k = ac.createBufferSource(); k.buffer = tampon; k.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.5;
    ruzgarG = ac.createGain(); ruzgarG.gain.value = 0; k.connect(f); f.connect(ruzgarG); ruzgarG.connect(ustG); k.start();
  }
  return {
    get acik() { return acik; },
    ayarla(durum, yarisci) {
      acik = durum;
      if (durum && !ac) olustur();
      if (!ac) return;
      if (durum) { ac.resume(); this.yarisci(yarisci); }
      ustG.gain.setTargetAtTime(durum ? 0.2 : 0, ac.currentTime, 0.05);
    },
    yarisci(liste) { if (!ac) return; sesler.forEach((s) => s.kapat()); sesler = liste.map((y) => motorSesi(ac, ustG, y.arac.silindir)); },
    guncelle(liste, canli) {
      if (!acik || !ac) return;
      liste.forEach((y, i) => {
        const uzak = i ? Math.abs(y.d.x - liste[0].d.x) : 0;
        const pan = i ? Math.max(-0.8, Math.min(0.8, (y.d.x - liste[0].d.x) / 20)) : 0;
        sesler[i]?.guncelle(y.d.n, y.d.gaz, (canli || y.d.v > 1 ? 1 : 0.5) * (i ? 0.42 / (1 + uzak / 18) : 0.8), pan);
      });
      ruzgarG.gain.setTargetAtTime(Math.min(0.9, (liste[0].d.v / 55) ** 2), ac.currentTime, 0.1);
    },
    sustur() { if (ac) ustG.gain.setTargetAtTime(0, ac.currentTime, 0.05); },
    surdur() { if (ac && acik) ustG.gain.setTargetAtTime(0.2, ac.currentTime, 0.05); },
    kapat() { sesler.forEach((s) => s.kapat()); sesler = []; ac?.close(); ac = null; acik = false; },
  };
}
