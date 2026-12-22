// İstemci girişi. SSG HTML'ini aynı render fonksiyonlarıyla canlandırır.
// - Adreste ?a=/?b= yoksa SSG çıktısı olduğu gibi kalır (varsayılan durum zaten çizili).
// - Adreste parametre varsa araç bölümü aynı aracIcerik() ile yeniden çizilir (SSG ile birebir aynı işaretleme).
// - Sürüş simülasyonu (oyun/oyun.js) yalnızca "Simülasyonu başlat" tıklanınca dinamik import ile yüklenir.
import MODELLER from './veri-istemci.js';
import {
  durumOku, aracIcerik, sonucHtml, yakitSonucHtml, paylasHtml, modelSecenekleri, sayacMetni,
  paylasimSorgusu, paylasimUrl, modelBul, beklenenHtml, girdilerHtml, kosulOzeti, KOSUL_ALANLARI,
} from './sayfa.js';
import { YOL } from './icerik.js';

const d = document;
const arac = d.getElementById('msim-arac');

function sayiOku(el) {
  const v = Number(String(el?.value ?? '').trim().replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) && v > 0 && v < 100000 ? v : null;
}

if (arac) {
  const durum = durumOku(location.search, MODELLER);
  const q = new URLSearchParams(location.search);
  if (['a', 'b', 'km', 'rota'].some((k) => q.has(k))) arac.innerHTML = aracIcerik(MODELLER, durum);
  window.__msimHazir = true; // testler için (DOM'a iz bırakmaz)

  const $ = (id) => d.getElementById(id);
  const sonucBolgesi = () => $('msim-sonuc');

  function adresiGuncelle() {
    try { history.replaceState(null, '', YOL + paylasimSorgusu(durum) + location.hash); } catch (e) { /* yok say */ }
  }
  function sonuclariCiz() {
    sonucBolgesi().innerHTML = sonucHtml(MODELLER, durum);
    $('msim-yakit-sonuc').innerHTML = yakitSonucHtml(MODELLER, durum);
    $('msim-paylas').innerHTML = paylasHtml(durum);
    simModelCiz();
    oyun?.modelleriAyarla(modelBul(MODELLER, durum.a), modelBul(MODELLER, durum.b));
  }
  function listeyiCiz(slot) {
    const f = durum.filtre[slot];
    $(`msim-${slot}-model`).innerHTML = modelSecenekleri(MODELLER, slot, f, durum[slot]);
    $(`msim-${slot}-sayac`).textContent = sayacMetni(MODELLER, f, durum[slot]);
  }

  arac.addEventListener('input', (e) => {
    const id = e.target.id || '';
    const m = id.match(/^msim-(a|b)-ara$/);
    if (m) { durum.filtre[m[1]].ara = e.target.value; listeyiCiz(m[1]); return; }
    if (id === 'msim-km' || id === 'msim-fiyat') {
      durum.km = sayiOku($('msim-km'));
      durum.fiyat = sayiOku($('msim-fiyat'));
      $('msim-yakit-sonuc').innerHTML = yakitSonucHtml(MODELLER, durum);
      if (durum.rota) { $('msim-paylas').innerHTML = paylasHtml(durum); adresiGuncelle(); }
    }
  });

  arac.addEventListener('change', (e) => {
    const id = e.target.id || '';
    let m = id.match(/^msim-(a|b)-(marka|yil)$/);
    if (m) { durum.filtre[m[1]][m[2]] = e.target.value; listeyiCiz(m[1]); return; }
    m = id.match(/^msim-(a|b)-model$/);
    if (m) { durum[m[1]] = e.target.value || null; sonuclariCiz(); adresiGuncelle(); return; }
    if (id === 'msim-gd') { durum.gd = e.target.checked; $('msim-yakit-sonuc').innerHTML = yakitSonucHtml(MODELLER, durum); }
  });

  arac.addEventListener('submit', (e) => {
    e.preventDefault();
    for (const slot of ['a', 'b']) durum[slot] = $(`msim-${slot}-model`).value || null;
    sonuclariCiz();
    adresiGuncelle();
    sonucBolgesi().focus?.();
  });

  arac.addEventListener('click', async (e) => {
    if (e.target.closest('#msim-kopyala')) {
      const url = paylasimUrl(durum);
      const durumEl = $('msim-kopyala-durum');
      try {
        await navigator.clipboard.writeText(url);
        durumEl.textContent = 'Bağlantı kopyalandı.';
      } catch (err) {
        const girdi = $('msim-paylas-url');
        girdi.focus(); girdi.select();
        durumEl.textContent = 'Bağlantı seçildi; kopyalamak için Ctrl+C (iOS’ta Kopyala) kullanın.';
      }
    }
  });

  // ------------------------------------------------------------ sürüş simülasyonu: ayarlar (ana pakette)
  const ayarForm = $('msim-ayar');
  function simModelCiz() {
    $('msim-beklenen').innerHTML = beklenenHtml(MODELLER, durum);
    $('msim-girdiler').innerHTML = girdilerHtml(MODELLER, durum);
  }
  if (q.has('a') || q.has('b')) simModelCiz();

  function ayarOku() {
    const f = ayarForm.elements; const k = durum.ayar.kosul;
    durum.ayar = { tur: f.tur.value, surus: f.surus.value, oto: f.oto.checked, kosul: { ...k, zemin: f.zemin.value } };
    for (const [ad, , , , , yaz] of KOSUL_ALANLARI) {
      const v = Number(f[ad].value); const metin = yaz(v);
      durum.ayar.kosul[ad] = v; $(`msim-k-${ad}-deger`).textContent = metin; f[ad].setAttribute('aria-valuetext', metin);
    }
    f.oto.disabled = durum.ayar.surus === 'izle';
    $('msim-kosul-ozet').textContent = kosulOzeti(durum.ayar.kosul);
    $('msim-beklenen').innerHTML = beklenenHtml(MODELLER, durum);
  }
  ayarForm?.addEventListener('input', ayarOku);
  ayarForm?.addEventListener('change', () => { ayarOku(); oyun?.ayarla(durum.ayar); });
  ayarForm?.addEventListener('submit', (e) => e.preventDefault());

  // ------------------------------------------------------------ oyun: tembel yükleme
  let oyun = null;
  const baslat = $('msim-baslat');
  baslat?.addEventListener('click', async () => {
    const durumEl = $('msim-sahne-durum');
    const raporKap = $('msim-rapor');
    baslat.disabled = true;
    durumEl.textContent = 'Simülasyon yükleniyor…';
    // Raporun yeri tıklama anında ayrılır; koşu bitince sayfa kaymaz.
    raporKap.classList.add('msim-rapor--acik');
    raporKap.innerHTML = '<div class="msim-rapor__bos">Koşu raporu, yarış bitince burada görünür.</div>';
    try {
      const mod = await import('./oyun/oyun.js');
      oyun = mod.baslat($('msim-sahne'), { A: modelBul(MODELLER, durum.a), B: modelBul(MODELLER, durum.b), ayar: durum.ayar, raporKap });
      window.__msimOyun = oyun; // testler için
    } catch (err) {
      baslat.disabled = false;
      raporKap.classList.remove('msim-rapor--acik'); raporKap.innerHTML = '';
      durumEl.textContent = 'Simülasyon yüklenemedi. Bağlantınızı kontrol edip tekrar deneyin.';
    }
  });
}
