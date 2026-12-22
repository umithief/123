// Build çıktısının SEO, şema, şablon ve dosya kuralları.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SSS, BASLIK, KANONIK } from '../src/icerik.js';
import { VARSAYIM, YUZ_SINIRI } from '../src/hesap.js';
import { ADIM } from '../src/sim/dinamik.js';

const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(KOK, 'test/canli-anlik');
let OUT, html, rapor, sablon;

before(() => {
  OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'msim-build-'));
  execFileSync(process.execPath, [path.join(KOK, 'build.mjs'), '--site', SITE, '--out', OUT], { stdio: 'pipe' });
  html = fs.readFileSync(path.join(OUT, 'site/motosiklet-simulasyonu.html'), 'utf8');
  rapor = JSON.parse(fs.readFileSync(path.join(OUT, 'degisiklikler.json'), 'utf8'));
  sablon = fs.readFileSync(path.join(SITE, 'a2-uygun-mu.html'), 'utf8');
});

const metin = (h) => h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const bolum = (id) => {
  const m = html.match(new RegExp(`<section[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</section>`));
  assert.ok(m, `#${id} bölümü yok`);
  return m[1];
};
const meta = (ad) => (html.match(new RegExp(`<meta (?:name|property)="${ad}" content="([^"]*)"`)) || [])[1];

test('title, description, canonical, robots', () => {
  assert.equal((html.match(/<title>([^<]*)<\/title>/) || [])[1], BASLIK);
  assert.equal(BASLIK, 'Motosiklet Simülasyonu: Model Karşılaştır, 0-100 ve Menzil Hesapla');
  const d = meta('description');
  assert.ok(d.length >= 120 && d.length <= 160, `description ${d.length} karakter`);
  assert.match(html, new RegExp(`<link rel="canonical" href="${KANONIK}" />`));
  assert.ok(!/canonical" href="[^"]*[?#/]"/.test(html) && !KANONIK.endsWith('/'));
  assert.equal(meta('og:url'), KANONIK);
  assert.equal(meta('twitter:url'), KANONIK);
  assert.equal(meta('robots'), 'index, follow, max-image-preview:large');
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
});

test('şema: yalnızca WebApplication ve FAQPage; değerlendirme yok', () => {
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  assert.deepEqual(ld.map((o) => o['@type']).sort(), ['FAQPage', 'WebApplication']);
  assert.ok(!/aggregateRating|"Review"|ratingValue/i.test(html));
  const app = ld.find((o) => o['@type'] === 'WebApplication');
  assert.equal(app.url, KANONIK);
  assert.equal(app.offers.price, '0');
  assert.match(metin(html), /Araç ücretsizdir/);
  assert.match(metin(html), /2D sürüş simülasyonu/);
});

test('FAQPage görünen SSS ile birebir aynı', () => {
  const faq = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1])).find((o) => o['@type'] === 'FAQPage');
  const gorunen = [...bolum('sss').matchAll(/<details><summary>([\s\S]*?)<span>\+<\/span><\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map((m) => [metin(m[1]), metin(m[2])]);
  assert.equal(gorunen.length, SSS.length);
  assert.deepEqual(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text]), gorunen);
});

test('300-500 kelime açıklayıcı metin, yöntem bölümü ve tahmin uyarısı', () => {
  const kelime = ['neyi-gosterir', 'nasil-okunur', 'a2-uygunlugu', 'rota-planlama'].map((id) => metin(bolum(id)).split(' ').filter(Boolean).length).reduce((a, b) => a + b, 0);
  assert.ok(kelime >= 300 && kelime <= 500, `açıklayıcı metin ${kelime} kelime`);
  const yontem = metin(bolum('nasil-hesapliyoruz'));
  for (const k of ['min(T(n)·G·η ÷ r ; F_sınır)', 'düz viteste 0,90', 'CVT’de 0,80', '75 kg', 'CdA gövde tipine göre 0,37–0,58', 'Crr = 0,015', 'menzil (km) = depo (L) ÷ tüketim']) assert.ok(yontem.includes(k), `yöntemde "${k}" yok`);
  assert.ok((metin(html).match(/Sonuçlar tahminidir\./g) || []).length >= 2);
});

test('iç linkler: ehliyet rehberleri, kaç cc, 125 cc, markalar, rotalar', () => {
  for (const href of ['/rehber/motosiklet-ehliyeti-siniflari', '/rehber/a2-ehliyet', '/rehber/a1-ehliyet', '/rehber/kac-cc-motor-hangi-ehliyet', '/125-cc-motosikletler', '/motosiklet-markalari', '/motosiklet-rotalari', '/rotalar', '/rehber/yeni-baslayanlar-icin-kolay-motosiklet-rotalari', '/a2-uygun-mu', '/yakit-hesaplama']) {
    assert.ok(html.includes(`href="${href}"`), `${href} linki yok`);
  }
  const ana = html.slice(html.indexOf('<main'), html.indexOf('</main>')); // menüdeki /web/ sitenin şablonundan gelir
  assert.ok(!/href="\/[^"#?]+\/"/.test(ana), 'sonu eğik çizgili iç link var');
});

test('şablon korunur: başlık, alt bilgi, menü ve erken erişim betiği aynen', () => {
  const al = (h, a, b) => h.slice(h.indexOf(a), h.indexOf(b, h.indexOf(a)) + b.length);
  assert.equal(al(html, '<header class="site-header"', '</header>'), al(sablon, '<header class="site-header"', '</header>'));
  assert.equal(al(html, '<footer class="site-footer"', '</footer>'), al(sablon, '<footer class="site-footer"', '</footer>'));
  assert.equal(al(html, '<script id="mz-menu">', '</script>'), al(sablon, '<script id="mz-menu">', '</script>'));
  assert.match(html, /<script src="\/assets\/msim-ea-[A-Z0-9]{8}\.js" defer><\/script>/);
  assert.equal((html.match(/<form [^>]*data-ea-form/g) || []).length, 1);
  assert.ok(!html.includes('mz-toc-df'), 'yüzen içindekiler betiği araç sayfasında olmamalı');
  assert.ok(html.includes('href="/#download">Erken erişime katılın</a>'));
  for (const id of ['motonom-critical', 'mz-crit', 'embed-css', 'mz-design-20261023', 'blog-css']) {
    assert.equal(al(html, `<style id="${id}">`, '</style>'), al(sablon, `<style id="${id}">`, '</style>'), `${id} değişmiş`);
  }
  assert.ok(!html.includes('a2-hesap-'), 'şablon sayfanın betiği kalmış');
});

test('görsel kredisi yok, görseller sabit boyutlu, pazar yeri iddiası yok', () => {
  const govde = html.slice(html.indexOf('<body'));
  assert.ok(!/photo-credit"|blog-credit"|Fotoğraf:|Görsel:/i.test(govde.replace(/\.photo-credit/g, '')));
  for (const img of govde.match(/<img [^>]*>/g) || []) assert.match(img, /width="\d+"[^>]*height="\d+"/, img);
  assert.ok(!/Google Play'?(de|den) (indir|yayında)|Play Store|pazar ?yeri/i.test(metin(govde)));
});

test('hash\'li yeni dosyalar; Faz 2 yalnızca dinamik import ile', () => {
  const assets = fs.readdirSync(path.join(OUT, 'site/assets'));
  for (const f of assets) {
    assert.match(f, /^msim-([a-z]+-)?[A-Z0-9]{8}\.(js|css|webp|png)$/);
    assert.ok(!fs.existsSync(path.join(SITE, 'assets', f)));
  }
  const giris = rapor.js.giris;
  assert.ok(html.includes(`<script type="module" src="${giris}"></script>`));
  assert.equal(rapor.js.tembel.length, 1);
  const tembel = rapor.js.tembel[0];
  assert.ok(!html.includes(tembel), 'Faz 2 parçası HTML\'de yüklenmemeli');
  const anaJs = fs.readFileSync(path.join(OUT, 'site', giris), 'utf8');
  assert.ok(anaJs.includes(`import("${tembel}")`), 'dinamik import yok');
  for (const f of assets.filter((x) => x.endsWith('.js'))) {
    const icerik = fs.readFileSync(path.join(OUT, 'site/assets', f), 'utf8');
    assert.ok(!/kaynak_url|erisim_tarihi|honda\.com\.tr|yamaha-motor\.eu|bmw-motorrad|suzuki\.com\.tr|ktm\.com/.test(icerik), `${f} kaynak bilgisi içeriyor`);
  }
});

test('yöntem metnindeki sayılar kodla aynı', () => {
  const y = metin(bolum('nasil-hesapliyoruz')); const v = (x) => String(x).replace('.', ',');
  assert.ok(y.includes(`saniyede ${Math.round(1 / ADIM)} adımla`));
  assert.ok(y.includes(`kuru zemin ${v(VARSAYIM.tutus.kuru)}; ıslak zemin ${v(VARSAYIM.tutus.islak)}`));
  assert.ok(y.includes(`yüzde ${Math.round(VARSAYIM.surucuPayi * 100)}’sını`));
  assert.ok(y.includes(`düz viteste ${v(VARSAYIM.vitesSuresi.manuel)} s, DCT’de ${v(VARSAYIM.vitesSuresi.dct)} s`));
  assert.ok(y.includes(`düz viteste ${v(VARSAYIM.verim.manuel.toFixed(2))}, DCT’de ${v(VARSAYIM.verim.dct)}, CVT’de ${v(VARSAYIM.verim.cvt.toFixed(2))}`));
  assert.ok(y.includes(`${YUZ_SINIRI} saniyede 100 km/s’ye ulaşılamıyorsa`));
});

test('başlangıç görseli: hash\'li webp, sabit boyutlu, tembel yüklenir', () => {
  const [img] = bolum('surus-simulasyonu').match(/<img [^>]*>/g);
  const yol = img.match(/src="([^"]+)"/)[1];
  assert.match(yol, /^\/assets\/msim-poster-[A-F0-9]{8}\.webp$/);
  assert.match(img, /width="1120" height="600" alt="" loading="lazy"/);
  const g = fs.readFileSync(path.join(OUT, 'site', yol));
  assert.equal(g.subarray(8, 12).toString('latin1'), 'WEBP');
  assert.ok(g.length < 60000, `${g.length} B`);
});

test('veri dosyası /veri/motosiklet-modelleri.json olarak yayımlanır', () => {
  const kaynak = fs.readFileSync(path.join(KOK, 'veri/motosiklet-modelleri.json'), 'utf8');
  assert.equal(fs.readFileSync(path.join(OUT, 'site/veri/motosiklet-modelleri.json'), 'utf8'), kaynak);
});

test('sitemap: tek girdi, eğik çizgisiz, lastmod gelecekte değil', () => {
  const sm = fs.readFileSync(path.join(OUT, 'site/sitemap-diger.xml'), 'utf8');
  const eski = fs.readFileSync(path.join(SITE, 'sitemap-diger.xml'), 'utf8');
  assert.equal((sm.match(/<loc>https:\/\/motonom\.app\/motosiklet-simulasyonu<\/loc>/g) || []).length, 1);
  assert.equal((sm.match(/<url>/g) || []).length, (eski.match(/<url>/g) || []).length + 1);
  const lm = sm.match(/<loc>https:\/\/motonom\.app\/motosiklet-simulasyonu<\/loc>\s*<lastmod>([^<]+)/)[1];
  assert.match(lm, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+03:00$/);
  assert.ok(new Date(lm) <= new Date(), `lastmod gelecekte: ${lm}`);
  const idx = fs.readFileSync(path.join(OUT, 'site/sitemap.xml'), 'utf8');
  for (const m of idx.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)) assert.ok(new Date(m[1]) <= new Date());
  assert.ok(sm.replace(/  <url>\n    <loc>https:\/\/motonom\.app\/motosiklet-simulasyonu<\/loc>[\s\S]*?<\/url>\n/, '') === eski, 'diğer girdiler değişmemeli');
});

test('llms.txt: yalnızca tek satır eklenir', () => {
  const yeni = fs.readFileSync(path.join(OUT, 'site/llms.txt'), 'utf8').split('\n');
  const eski = fs.readFileSync(path.join(SITE, 'llms.txt'), 'utf8').split('\n');
  assert.equal(yeni.length, eski.length + 1);
  const ek = yeni.filter((s) => !eski.includes(s));
  assert.equal(ek.length, 1);
  assert.match(ek[0], /^- \[Motosiklet simülasyonu[^\]]*\]\(https:\/\/motonom\.app\/motosiklet-simulasyonu\): /);
  const i = yeni.indexOf(ek[0]);
  assert.ok(yeni.slice(0, i).reverse().find((s) => s.startsWith('## ')) === '## A2 ve model seçimi');
});

test('üzerine yazılan dosyaların yedeği alınır', () => {
  const yedekKok = path.join(OUT, 'yedek');
  const [zaman] = fs.readdirSync(yedekKok);
  for (const f of ['sitemap-diger.xml', 'sitemap.xml', 'llms.txt']) {
    assert.equal(fs.readFileSync(path.join(yedekKok, zaman, f), 'utf8'), fs.readFileSync(path.join(SITE, f), 'utf8'));
  }
  assert.deepEqual(rapor.dosyalar.filter((d) => d.durum === 'değişti').map((d) => d.dosya).sort(), ['llms.txt', 'sitemap-diger.xml', 'sitemap.xml']);
});
