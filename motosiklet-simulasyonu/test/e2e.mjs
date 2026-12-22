// Headless Playwright uçtan uca testleri (masaüstü + mobil).
//   npm run build && npm run test:e2e
// Çıktılar: test/ciktilar/*.png ve test/ciktilar/e2e-rapor.json
// Ağ: 127.0.0.1 dışındaki tüm istekler engellenir; /api/early-access tarayıcıda mock'lanır,
// gerçek form gönderilmez.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sunucuBaslat } from './sunucu.mjs';
import { aracIcerik, durumOku, beklenenHtml, girdilerHtml } from '../src/sayfa.js';
import { BASLIK } from '../src/icerik.js';
import { modelleriOku } from '../veri/oku.mjs';
import { beklenen, sayiBicim } from '../src/hesap.js';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIKTI = path.join(KOK, 'test/ciktilar');
fs.mkdirSync(CIKTI, { recursive: true });
if (!fs.existsSync(path.join(KOK, 'dist/site/motosiklet-simulasyonu.html'))) throw new Error('Önce npm run build çalıştırın');
const MODELLER = modelleriOku();
const AXE = fs.readFileSync(path.join(KOK, 'node_modules/axe-core/axe.min.js'), 'utf8');

const rapor = { tarih: new Date().toISOString(), profiller: {} };
let hataSayisi = 0;

function dogrula(kosul, mesaj) { if (!kosul) throw new Error(mesaj); }

const sunucu = await sunucuBaslat();
const TABAN = `http://127.0.0.1:${sunucu.port}`;
const SAYFA = `${TABAN}/motosiklet-simulasyonu`;
const tarayici = await chromium.launch();

// Parça parça koşu: node test/e2e.mjs [masaustu|mobil] [sayfa|yaris|oyun] — parçalar birbirinden bağımsızdır,
// ayrı süreçlerde aynı anda koşabilir. Kare hızı ölçen "yaris" parçasını tek başına koşturun.
const SECILI = process.argv[2] || '';
const PARCA = process.argv[3] || '';
const parca = (x) => !PARCA || PARCA === x;
const PROFILLER = [
  ['masaustu', { viewport: { width: 1366, height: 900 }, deviceScaleFactor: 2 }],
  ['mobil', { ...devices['Pixel 7'] }],
].filter(([ad]) => !SECILI || ad === SECILI);

for (const [ad, ayar] of PROFILLER) {
  const sonuc = { kontroller: [], olcumler: {} };
  rapor.profiller[ad] = sonuc;
  const ctx = await tarayici.newContext({ ...ayar, locale: 'tr-TR' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: TABAN });
  const dis = [];
  const eaIstekleri = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => { dis.push(r.request().url()); r.abort(); });
  await ctx.route('**/api/early-access', async (r) => {
    eaIstekleri.push({ yontem: r.request().method(), govde: r.request().postData() });
    await r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await ctx.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  });

  const kontrol = async (baslik, fn) => {
    const t0 = Date.now();
    try { const veri = await fn(); sonuc.kontroller.push({ baslik, durum: 'geçti', sure_ms: Date.now() - t0, ...(veri ? { veri } : {}) }); console.log(`  ✓ [${ad}] ${baslik}`); }
    catch (e) { hataSayisi++; sonuc.kontroller.push({ baslik, durum: 'KALDI', hata: String(e.message || e) }); console.log(`  ✗ [${ad}] ${baslik}: ${e.message}`); }
  };
  const yeniSayfa = async (url) => {
    const p = await ctx.newPage();
    const istekler = [];
    const hatalar = [];
    p.on('request', (r) => istekler.push(r.url()));
    p.on('pageerror', (e) => hatalar.push(String(e)));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) hatalar.push(m.text()); });
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__msimHazir === true);
    return { p, istekler, hatalar };
  };

  console.log(`\n${ad}`);
  // ---------------------------------------------------------------- 1. açılış
  if (parca('sayfa')) {
  const { p, istekler, hatalar } = await yeniSayfa(SAYFA);
  await kontrol('Sayfa hatasız açılır; Faz 2 kodu yüklenmez', async () => {
    dogrula(hatalar.length === 0, 'konsol/sayfa hatası: ' + hatalar.join(' | '));
    dogrula(!istekler.some((u) => /msim-oyun-/.test(u)), 'Faz 2 parçası açılışta istendi');
    dogrula(await p.title() === BASLIK, 'title farklı');
    const js = istekler.filter((u) => u.endsWith('.js')).map((u) => u.replace(TABAN, ''));
    return { js_istekleri: js };
  });

  // ---------------------------------------------------------------- 2. SSG = istemci (parametresiz)
  await kontrol('SSG HTML ile istemci DOM\'u birebir aynı (varsayılan durum)', async () => {
    const ham = await (await p.request.get(SAYFA)).text();
    const r = await p.evaluate((h) => {
      const doc = new DOMParser().parseFromString(h, 'text/html');
      const a = doc.getElementById('motonom-ssg').innerHTML;
      const b = document.getElementById('motonom-ssg').innerHTML;
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      return { esit: a === b, uzunluk: a.length, fark: a === b ? null : [a.slice(i - 80, i + 80), b.slice(i - 80, i + 80)] };
    }, ham);
    dogrula(r.esit, 'fark: ' + JSON.stringify(r.fark));
    return { karakter: r.uzunluk };
  });

  // Ekran görüntüsü eşlik kontrolünden SONRA alınır (Playwright imleci gizlerken öğeye style="" bırakabiliyor).
  await p.screenshot({ path: path.join(CIKTI, `${ad}-ilk-ekran.png`) });

  // ---------------------------------------------------------------- 3. SSG = istemci (paylaşım parametreleriyle)
  await kontrol('Parametreli adreste istemci çıktısı Node SSG render\'ı ile birebir aynı', async () => {
    const sorgu = '?a=ktm-390-duke&b=honda-cb500-hornet&rota=istanbul-agva&km=95';
    const { p: p2 } = await yeniSayfa(SAYFA + sorgu);
    const beklenen = aracIcerik(MODELLER, durumOku(sorgu, MODELLER));
    const r = await p2.evaluate((h) => {
      const t = document.createElement('template');
      t.innerHTML = h;
      const a = t.innerHTML, b = document.getElementById('msim-arac').innerHTML;
      let i = 0; while (i < a.length && a[i] === b[i]) i++;
      return { esit: a === b, fark: a === b ? null : [a.slice(i - 60, i + 60), b.slice(i - 60, i + 60)] };
    }, beklenen);
    dogrula(r.esit, 'fark: ' + JSON.stringify(r.fark));
    const du = durumOku(sorgu, MODELLER);
    for (const [id, h] of [['msim-beklenen', beklenenHtml(MODELLER, du)], ['msim-girdiler', girdilerHtml(MODELLER, du)]]) {
      dogrula(await p2.evaluate(([i, x]) => { const t = document.createElement('template'); t.innerHTML = x; return t.innerHTML === document.getElementById(i).innerHTML; }, [id, h]), `#${id} farklı`);
    }
    const cls = await p2.evaluate(() => window.__cls);
    sonuc.olcumler.cls_parametreli = Number(cls.toFixed(4));
    dogrula(cls < 0.01, `parametreli açılışta CLS ${cls}`);
    await p2.close();
    return { cls };
  });

  // ---------------------------------------------------------------- 4. model seçimi
  await kontrol('Model arama, marka/yıl filtresi ve seçim', async () => {
    await p.fill('#msim-a-ara', '390');
    const secenek = await p.locator('#msim-a-model option').count();
    dogrula(secenek >= 4 && secenek <= 6, `390 araması ${secenek} seçenek`); // boş + 3 KTM 390 + seçili MT-07
    dogrula(new RegExp(`45 modelden ${secenek - 1} tanesi`).test(await p.textContent('#msim-a-sayac')), 'sayaç listedeki model sayısını yazmalı');
    await p.selectOption('#msim-a-model', 'ktm-390-adventure-x');
    dogrula((await p.textContent('.msim-kart--a .msim-kart__ad')).trim() === '390 Adventure X', 'A kartı güncellenmedi');
    dogrula(p.url().includes('a=ktm-390-adventure-x&b=honda-cb650r'), 'adres güncellenmedi: ' + p.url());
    await p.selectOption('#msim-b-marka', 'Honda');
    await p.selectOption('#msim-b-yil', 'yok');
    const bSec = await p.$$eval('#msim-b-model option', (o) => o.map((x) => x.value).filter(Boolean));
    dogrula(bSec.every((v) => v.startsWith('honda-')), 'marka filtresi');
    await p.selectOption('#msim-b-model', '');
    dogrula(/Model seçilmedi/.test(await p.textContent('.msim-kart--b')), 'B boş kart');
    dogrula(!p.url().includes('b='), 'B kaldırılınca adreste kalmamalı');
    return { a_390_secenek: secenek - 1 };
  });

  // ---------------------------------------------------------------- 5. karşılaştırma vurgusu
  await kontrol('İki model yan yana; daha iyi değer vurgulanır', async () => {
    await p.selectOption('#msim-b-marka', '');
    await p.selectOption('#msim-b-yil', '');
    await p.selectOption('#msim-a-model', 'yamaha-mt-07');
    await p.selectOption('#msim-b-model', 'honda-cb650r');
    const satir = async (b) => p.$$eval('.msim-tablo tbody tr', (trs, b) => {
      const tr = trs.find((t) => t.querySelector('th').textContent.trim() === b);
      return [...tr.querySelectorAll('td')].map((td) => td.classList.contains('msim-iyi'));
    }, b);
    dogrula(JSON.stringify(await satir('Ağırlık')) === '[true,false]', 'ağırlıkta A (183 kg) vurgulanmalı');
    dogrula(JSON.stringify(await satir('Güç')) === '[false,true]', 'güçte B (70 kW) vurgulanmalı');
    dogrula(JSON.stringify(await satir('Motor hacmi')) === '[false,false]', 'cc vurgulanmamalı');
    const sr = await p.locator('.msim-tablo .msim-iyi .msim-sr').count();
    dogrula(sr > 0, 'ekran okuyucu metni yok');
    await p.locator('#msim-sonuc').screenshot({ path: path.join(CIKTI, `${ad}-karsilastirma.png`) });
  });

  // ---------------------------------------------------------------- 6. paylaşım bağlantısı
  await kontrol('Paylaşım URL\'i aynı karşılaştırmayı açar; kopyalama çalışır', async () => {
    const url = await p.inputValue('#msim-paylas-url');
    dogrula(url === 'https://motonom.app/motosiklet-simulasyonu?a=yamaha-mt-07&b=honda-cb650r', 'paylaşım adresi: ' + url);
    const { p: p3, hatalar: h3 } = await yeniSayfa(url.replace('https://motonom.app', TABAN));
    dogrula(await p3.inputValue('#msim-a-model') === 'yamaha-mt-07' && await p3.inputValue('#msim-b-model') === 'honda-cb650r', 'seçim geri yüklenmedi');
    dogrula(h3.length === 0, h3.join('|'));
    await p3.close();
    await p.click('#msim-kopyala');
    await p.waitForFunction(() => document.getElementById('msim-kopyala-durum').textContent.length > 0);
    const pano = await p.evaluate(() => navigator.clipboard.readText().catch(() => null));
    dogrula(pano === url || pano === null, 'pano içeriği');
    return { url };
  });

  // ---------------------------------------------------------------- 7. yakıt maliyeti
  await kontrol('Rota yakıt maliyeti (km ve litre fiyatı kullanıcıdan)', async () => {
    await p.fill('#msim-km', '200');
    await p.fill('#msim-fiyat', '50');
    const t = await p.textContent('#msim-yakit-sonuc');
    dogrula(t.includes('8,2 L · 410 TL') && t.includes('9,8 L · 490 TL'), 'tek yön: ' + t);
    await p.check('#msim-gd');
    const t2 = await p.textContent('#msim-yakit-sonuc');
    dogrula(t2.includes('16,4 L · 820 TL') && t2.includes('400 km'), 'gidiş-dönüş: ' + t2);
    dogrula(!p.url().includes('fiyat'), 'fiyat adrese eklenmemeli');
  });

  // ---------------------------------------------------------------- 8. klavye
  if (ad === 'masaustu') {
    await kontrol('Klavye ile gezinme ve seçim, görünür odak', async () => {
      await p.focus('#msim-a-ara');
      const sira = [];
      for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); sira.push(await p.evaluate(() => document.activeElement.id || document.activeElement.textContent.trim())); }
      const beklenen = ['msim-a-marka', 'msim-a-yil', 'msim-a-model', 'msim-b-ara', 'msim-b-marka', 'msim-b-yil', 'msim-b-model', 'Karşılaştır'];
      dogrula(JSON.stringify(sira.slice(0, 8)) === JSON.stringify(beklenen), 'sekme sırası: ' + sira.join(','));
      await p.focus('#msim-b-model');
      const once = await p.inputValue('#msim-b-model');
      await p.keyboard.press('ArrowDown');
      const sonra = await p.inputValue('#msim-b-model');
      dogrula(once !== sonra && p.url().includes('b=' + sonra), 'ok tuşuyla seçim');
      const outline = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      dogrula(outline !== 'none', 'odak halkası görünmüyor');
      await p.selectOption('#msim-b-model', 'honda-cb650r');
      return { sekme_sirasi: sira };
    });
  }

  // ---------------------------------------------------------------- 9. erişilebilirlik (axe-core, WCAG 2.1 AA)
  await kontrol('Erişilebilirlik: axe-core WCAG 2.1 A/AA (araç, simülasyon, metin, SSS)', async () => {
    await p.addScriptTag({ content: AXE });
    const r = await p.evaluate(async () => {
      const sonuc = await window.axe.run({ include: [['.msim-hero'], ['#msim-arac'], ['#surus-simulasyonu'], ['#sss'], ['#nasil-hesapliyoruz']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
      return { ihlal: sonuc.violations.map((v) => ({ id: v.id, etki: v.impact, adet: v.nodes.length, ornek: v.nodes[0]?.target })), gecen: sonuc.passes.length };
    });
    sonuc.olcumler.axe = r;
    dogrula(r.ihlal.length === 0, 'axe ihlalleri: ' + JSON.stringify(r.ihlal));
    return r;
  });

  // ---------------------------------------------------------------- 11. erken erişim formu (mock)
  await kontrol('Erken erişim formu korunur; /api/early-access mock\'lanır', async () => {
    const cta = await p.getAttribute('.site-header .header-cta', 'href');
    dogrula(cta === '/#download', 'başlık CTA');
    if (ad === 'mobil') {
      // Sitenin betiği, kullanıcı bir alana yazarken yapışkan formu gizler; önceki adımlardan kalan odağı bırak.
      await p.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 1200); });
      await p.waitForSelector('#ea-sticky.is-visible', { timeout: 8000 });
      await p.fill('#ea-email-sticky', 'test@example.com');
      await p.click('#ea-sticky button[type=submit]');
      // Sitenin betiği başarıdan sonra kaydı işaretler ve yapışkan kutuyu (başarı mesajıyla) kaldırır.
      await p.waitForFunction(() => localStorage.getItem('motonom_ea_signed_up') === '1' && !document.getElementById('ea-sticky'));
      dogrula(eaIstekleri.length === 1 && eaIstekleri[0].yontem === 'POST' && JSON.parse(eaIstekleri[0].govde).email === 'test@example.com', 'mock istek: ' + JSON.stringify(eaIstekleri));
      return { mock_istek: eaIstekleri[0] };
    }
    dogrula(await p.evaluate(() => !!document.querySelector('script[src^="/assets/msim-ea-"]')), 'erken erişim betiği yok');
    return { not: 'Masaüstünde bu şablonda satır içi form yok; yapışkan form yalnızca ≤720 px’te görünür (sitenin mevcut davranışı).' };
  });

  // ---------------------------------------------------------------- 12. açılış CLS + tam sayfa görüntüsü
  await kontrol('Açılışta yerleşim kayması (CLS) ≈ 0', async () => {
    const { p: p4 } = await yeniSayfa(SAYFA);
    await p4.waitForTimeout(1200);
    const cls = await p4.evaluate(() => window.__cls);
    sonuc.olcumler.cls_acilis = Number(cls.toFixed(4));
    await p4.screenshot({ path: path.join(CIKTI, `${ad}-tam-sayfa.png`), fullPage: true });
    await p4.locator('#msim-arac').screenshot({ path: path.join(CIKTI, `${ad}-arac.png`) });
    const tasan = await p4.$$eval('.msim-kart', (k) => k.filter((e) => e.scrollHeight > e.clientHeight + 1).length);
    const yatay = await p4.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    await p4.close();
    dogrula(cls < 0.01, `CLS ${cls}`);
    dogrula(tasan === 0, `${tasan} kartta içerik taşıyor`);
    dogrula(!yatay, 'yatay kaydırma var');
    return { cls };
  });

  }

  // ---------------------------------------------------------------- 10. sürüş simülasyonu
  const faz = (pg, f, zaman = 20000) => pg.waitForFunction((x) => window.__msimOyun?.faz === x, f, { timeout: zaman });
  const kosu = (pg) => pg.evaluate(() => window.__msimOyun.kosu);
  const ayarla = async (pg, ad_, deger) => {
    const e = pg.locator(`#msim-ayar label:has(input[name=${ad_}][value="${deger}"])`);
    await e.evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' })); // üst menünün altında kalmasın
    await e.click();
    dogrula(await pg.isChecked(`#msim-ayar input[name=${ad_}][value="${deger}"]`), `${ad_}=${deger} seçilmedi`);
  };
  const oyunAc = async () => {
    const y = await yeniSayfa(SAYFA);
    await y.p.locator('.msim-sahne').evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await y.p.click('#msim-baslat'); await y.p.waitForFunction(() => window.__msimOyun);
    return y;
  };
  const gazBas = async (pg, v) => {
    if (ad === 'mobil') {
      const k = await pg.locator('.msim-oyun__gaz').boundingBox();
      await pg.dispatchEvent('.msim-oyun__gaz', v ? 'pointerdown' : 'pointerup', { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: k.x + 5, clientY: k.y + 5 });
    } else await pg.keyboard[v ? 'down' : 'up']('Space');
  };
  const MT07 = MODELLER.find((m) => m.id === 'yamaha-mt-07'); const CB650 = MODELLER.find((m) => m.id === 'honda-cb650r');

  if (parca('yaris')) {
  const { p, istekler } = await yeniSayfa(SAYFA);
  await kontrol('Simülasyon: başlatınca yüklenir, 400 m koşusu beklenen süreyi verir, kare hızı', async () => {
    dogrula(!istekler.some((u) => /msim-oyun-/.test(u)), 'tıklamadan önce yüklenmiş');
    let cdp = null;
    if (ad === 'mobil') { cdp = await ctx.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
    await p.locator('#msim-baslat').scrollIntoViewIfNeeded();
    await p.click('#msim-baslat');
    await p.waitForSelector('.msim-oyun canvas');
    dogrula(istekler.some((u) => /msim-oyun-/.test(u)), 'oyun parçası istenmedi');
    dogrula(await p.evaluate(() => document.activeElement?.classList.contains('msim-oyun__gaz')), 'odak gaz düğmesine geçmeli');
    await faz(p, 'yaris');
    await gazBas(p, true);
    const kare0 = await p.evaluate(() => [window.__msimOyun.kareSayisi, performance.now()]);
    await p.waitForTimeout(3000);
    const kare1 = await p.evaluate(() => [window.__msimOyun.kareSayisi, performance.now()]);
    const fps = ((kare1[0] - kare0[0]) * 1000) / (kare1[1] - kare0[1]);
    sonuc.olcumler.fps = Number(fps.toFixed(1));
    sonuc.olcumler.fps_kosulu = ad === 'mobil' ? 'Pixel 7 emülasyonu, CPU 4x yavaşlatılmış, yazılımsal çizim (GPU yok)' : 'masaüstü, yazılımsal çizim (GPU yok)';
    await p.locator('.msim-oyun').screenshot({ path: path.join(CIKTI, `${ad}-simulasyon-yaris.png`) });
    await faz(p, 'bitti', 40000);
    await gazBas(p, false);
    if (cdp) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const [a, b] = await kosu(p);
    const [ba, bb] = [beklenen(MT07, '400'), beklenen(CB650, '400')];
    dogrula(Math.abs(a.bitis.t - ba.t) < 0.02 && Math.abs(b.bitis.t - bb.t) < 0.02, `koşu ${a.bitis.t}/${b.bitis.t}, beklenen ${ba.t}/${bb.t}`);
    dogrula(Math.abs(a.bitis.v - ba.v) < 0.5, `çizgide hız ${a.bitis.v}, beklenen ${ba.v}`);
    dogrula((await p.textContent('#msim-beklenen')).includes(`${sayiBicim(ba.t, 1)} s`), 'sayfadaki beklenen süre farklı');
    dogrula(/önce vardı/.test(await p.textContent('.msim-oyun__metin')), 'sonuç cümlesi yok');
    await p.locator('.msim-oyun').screenshot({ path: path.join(CIKTI, `${ad}-simulasyon-sonuc.png`) });
    dogrula(fps >= 50, `kare hızı ${fps.toFixed(1)} fps`);
    return { fps: Number(fps.toFixed(1)), a_s: a.bitis.t, b_s: b.bitis.t };
  });

  await kontrol('Koşu raporu: tablo, grafik, imleç; axe ihlali yok; taşma yok', async () => {
    const basliklar = await p.$$eval('.msim-rapor__tablo tbody th', (t) => t.map((x) => x.textContent));
    dogrula(JSON.stringify(basliklar) === JSON.stringify(['Tepki süresi', '0-60 km/s', '0-100 km/s', '100 m', '200 m', '400 m', 'Çizgide hız']), 'satırlar: ' + basliklar);
    dogrula(await p.locator('.msim-grafik__svg path').count() === 2, 'grafikte iki seri olmalı');
    await p.locator('.msim-grafik__alan').scrollIntoViewIfNeeded();
    await p.dispatchEvent('.msim-grafik__alan', 'pointermove', await p.evaluate(() => { const r = document.querySelector('.msim-grafik__alan').getBoundingClientRect(); return { clientX: r.left + r.width / 2, clientY: r.top + 80 }; }));
    dogrula(/km\/s/.test(await p.textContent('.msim-grafik__ipucu')), 'imleç değeri yok');
    await p.locator('#msim-rapor').screenshot({ path: path.join(CIKTI, `${ad}-kosu-raporu.png`) });
    dogrula(!await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), 'yatay kaydırma var');
    await p.addScriptTag({ content: AXE });
    const r = await p.evaluate(async () => (await window.axe.run({ include: [['#surus-simulasyonu']] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })).violations.map((v) => ({ id: v.id, ornek: v.nodes[0]?.target })));
    dogrula(r.length === 0, 'axe: ' + JSON.stringify(r));
  });

  await p.close();
  }

  if (parca('oyun')) {
  const { p, hatalar } = await oyunAc();
  await kontrol('Erken çıkış, manuel vites, duraklatma ve yeniden başlatma', async () => {
    await p.uncheck('#msim-ayar input[name=oto]');
    await p.click('[data-is=yeniden]');
    await gazBas(p, true);
    await faz(p, 'erken');
    dogrula(/Erken çıkış/.test(await p.textContent('.msim-oyun__metin')), 'erken çıkış mesajı');
    await gazBas(p, false);
    await faz(p, 'hazirlik');
    await faz(p, 'yaris');
    await gazBas(p, true);
    await p.waitForFunction(() => window.__msimOyun.kosu[0].v > 60);
    dogrula((await kosu(p))[0].vites === 1, 'manuelde vites kendiliğinden yükselmemeli');
    if (ad === 'mobil') await p.dispatchEvent('.msim-oyun__vites', 'pointerdown', { pointerId: 2, pointerType: 'touch' }); else await p.keyboard.press('ArrowRight');
    await p.waitForFunction(() => window.__msimOyun.kosu[0].vites === 2, null, { timeout: 3000 });
    if (ad === 'mobil') await p.click('[data-is=durak]'); else await p.keyboard.press('p');
    await faz(p, 'durakli');
    const x1 = (await kosu(p))[0].x; await p.waitForTimeout(300); const x2 = (await kosu(p))[0].x;
    dogrula(x1 === x2, 'duraklatınca motosiklet ilerlememeli');
    await gazBas(p, false);
    await p.click('[data-is=ileri]');
    await faz(p, 'yaris');
    if (ad === 'masaustu') { await p.keyboard.press('r'); await faz(p, 'hazirlik'); }
    await p.check('#msim-ayar input[name=oto]');
  });

  await kontrol('Ayarlar: 0-100, ıslak zemin, izleme; koşullar sonucu ve metni değiştirir', async () => {
    await ayarla(p, 'surus', 'izle');
    await ayarla(p, 'tur', '100');
    await p.evaluate(() => { document.querySelector('.msim-kosullar').open = true; });
    await ayarla(p, 'zemin', 'islak');
    await p.evaluate(() => { const e = document.getElementById('msim-k-ruzgar'); e.value = 20; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    const b = beklenen(MT07, '100', { zemin: 'islak', ruzgar: 20 });
    const metin = await p.textContent('#msim-beklenen');
    dogrula(metin.includes(`${sayiBicim(b.t, 1)} s`), `beklenen ${b.t}: ${metin}`);
    dogrula(/Islak zemin, 75 kg sürücü, 20 km\/s karşıdan/.test(await p.textContent('#msim-kosul-ozet')), 'koşul özeti');
    dogrula(await p.locator('.msim-oyun__kontrol').isHidden(), 'izlerken sürüş düğmeleri gizlenmeli');
    dogrula(await p.isDisabled('#msim-ayar input[name=oto]'), 'izlerken otomatik vites seçeneği kapalı olmalı');
    await p.locator('.msim-sahne').evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }));
    if (await p.evaluate(() => window.__msimOyun.faz) === 'durakli') await p.click('[data-is=ileri]');
    await faz(p, 'bitti', 25000);
    const [a] = await kosu(p);
    dogrula(Math.abs(a.bitis.t - b.t) < 0.02, `koşu ${a.bitis.t}, beklenen ${b.t}`);
    return { islak_ruzgarli_0_100: Number(a.bitis.t.toFixed(2)) };
  });

  await kontrol('Eksik verili model, CVT model ve model değiştirme', async () => {
    await p.selectOption('#msim-b-model', '');
    await p.selectOption('#msim-a-model', 'bmw-f-900-gs');
    await faz(p, 'veri-yok');
    dogrula(/yayımlanmadığı için koşu hesaplanamıyor/.test(await p.textContent('.msim-oyun__metin')), 'eksik veri mesajı');
    await p.selectOption('#msim-a-model', 'honda-pcx125');
    await ayarla(p, 'surus', 'ben');
    dogrula(await p.isDisabled('.msim-oyun__vites') && /CVT/.test(await p.textContent('.msim-oyun__vites')), 'CVT’de vites düğmesi kapalı olmalı');
    dogrula((await kosu(p)).length === 1, 'tek model koşabilmeli');
    await p.selectOption('#msim-a-model', 'yamaha-mt-07'); await p.selectOption('#msim-b-model', 'honda-cb650r');
    dogrula((await kosu(p)).length === 2, 'iki model');
    dogrula(hatalar.length === 0, 'sayfa hatası: ' + hatalar.join(' | '));
  });

  if (ad === 'masaustu') {
    await kontrol('Ayar seçildikten sonra Boşluk gaz verir; onay kutusunda ve metin alanında vermez', async () => {
      await ayarla(p, 'tur', '100');
      await p.locator('.msim-sahne').evaluate((x) => x.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await faz(p, 'yaris');
      await p.keyboard.down('Space'); await p.waitForFunction(() => window.__msimOyun.kosu[0].v > 5, null, { timeout: 4000 }); await p.keyboard.up('Space');
      await p.focus('#msim-km'); const y0 = await p.evaluate(() => window.__msimOyun.kosu[0].tepki);
      await p.click('[data-is=yeniden]'); await p.focus('#msim-ayar input[name=oto]');
      await p.keyboard.press('r'); await p.keyboard.press('Space');
      dogrula(y0 !== null && !(await p.isChecked('#msim-ayar input[name=oto]')), 'onay kutusu Boşluk ile değişmeli');
      dogrula((await kosu(p))[0].tepki === null, 'onay kutusundayken gaz verilmemeli');
    });
  } else {
    await kontrol('Zayıf cihaz: kare süresi yetmezse çözünürlük düşer', async () => {
      const { p: p6 } = await oyunAc();
      const cdp = await ctx.newCDPSession(p6); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 14 });
      const c0 = await p6.evaluate(() => window.__msimOyun.cozunurluk);
      await p6.waitForFunction((x) => window.__msimOyun.cozunurluk < x, c0, { timeout: 15000 });
      const c1 = await p6.evaluate(() => window.__msimOyun.cozunurluk);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      await p6.close();
      return { once: c0, sonra: Number(c1.toFixed(2)) };
    });
  }

  await kontrol('Azaltılmış hareket tercihi: simülasyon çalışır; yükleme CLS ≈ 0', async () => {
    const { p: p5, hatalar: h5 } = await yeniSayfa(SAYFA);
    await p5.emulateMedia({ reducedMotion: 'reduce' });
    await p5.locator('#msim-baslat').scrollIntoViewIfNeeded(); await p5.waitForTimeout(700);
    const once = await p5.evaluate(() => window.__cls);
    await p5.click('#msim-baslat');
    await faz(p5, 'yaris');
    const fark = (await p5.evaluate(() => window.__cls)) - once;
    dogrula(h5.length === 0, h5.join(' | '));
    await p5.close();
    dogrula(fark < 0.01, `simülasyon açılırken CLS ${fark}`);
    return { cls: fark };
  });

  await p.close();
  }

  // ---------------------------------------------------------------- 13. ağ
  await kontrol('Dış ağ isteği yok (gerçek form gönderimi yok)', async () => {
    dogrula(dis.length === 0, 'dış istekler: ' + dis.join(', '));
  });
  await ctx.close();
}

// ---------------------------------------------------------------- sunucu davranışı ve title genişliği
{
  const ctx = await tarayici.newContext();
  const p = await ctx.newPage();
  const r1 = await p.request.get(`${TABAN}/motosiklet-simulasyonu.html`, { maxRedirects: 0 });
  const r2 = await p.request.get(`${TABAN}/veri/motosiklet-modelleri.json`);
  const j = await r2.json();
  await p.setContent('<canvas></canvas>');
  const genislik = await p.evaluate((t) => { const c = document.createElement('canvas').getContext('2d'); c.font = '20px Arial'; return c.measureText(t).width; }, BASLIK);
  rapor.genel = { html_uzantili_adres: `${r1.status()} → ${r1.headers().location}`, veri_dosyasi: `${r2.status()} · ${j.modeller.length} model`, title_karakter: BASLIK.length, title_piksel_arial20: Math.round(genislik) };
  console.log('\ngenel', rapor.genel);
  if (r1.status() !== 308 || r1.headers().location !== '/motosiklet-simulasyonu') { hataSayisi++; console.log('  ✗ .html adresi eğik çizgisiz adrese yönlenmeli'); }
  await ctx.close();
}

await tarayici.close();
await sunucu.kapat();
rapor.hata_sayisi = hataSayisi;
fs.writeFileSync(path.join(CIKTI, `e2e-rapor${SECILI && '-' + SECILI}${PARCA && '-' + PARCA}.json`), JSON.stringify(rapor, null, 2) + '\n');
console.log(`\n${hataSayisi ? '✗' : '✓'} e2e: ${hataSayisi} hata · rapor: test/ciktilar/e2e-rapor${SECILI && '-' + SECILI}${PARCA && '-' + PARCA}.json`);
process.exit(hataSayisi ? 1 : 0);
