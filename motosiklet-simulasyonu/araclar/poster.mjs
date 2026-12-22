// Simülasyon başlamadan görünen görseli (src/poster.webp) oyunun kendi çizim kodundan üretir.
//   node araclar/poster.mjs      (sahne.js ya da motosiklet.js değiştiğinde yeniden çalıştırın)
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((q, r) => {
  const yol = new URL(q.url, 'http://x').pathname;
  if (yol === '/') { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><canvas></canvas>'); return; }
  const p = path.join(KOK, yol);
  if (!p.startsWith(KOK) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'application/json' }); r.end(fs.readFileSync(p));
}).listen(0, '127.0.0.1');
await new Promise((c) => srv.on('listening', c));
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(`http://127.0.0.1:${srv.address().port}/`);
const url = await p.evaluate(async () => {
  const { sahneKur } = await import('/src/oyun/sahne.js');
  const { aracKur, KOSUL } = await import('/src/sim/arac.js');
  const { hazirla, yeniDurum } = await import('/src/sim/dinamik.js');
  const oku = async (f) => (await (await fetch(f)).json()).modeller;
  const M = await oku('/veri/motosiklet-modelleri.json'); const E = await oku('/veri/simulasyon-ek-veri.json');
  const yarisci = [['a', 'yamaha-mt-07'], ['b', 'honda-cb650r']].map(([slot, id]) => ({ slot, ad: '', arac: hazirla(aracKur(M.find((m) => m.id === id), E.find((m) => m.id === id))), d: yeniDurum() }));
  const c = document.querySelector('canvas'); c.width = 1120; c.height = 600;
  const s = sahneKur(c.getContext('2d'), { yarisci, mesafe: 400, kosul: { ...KOSUL }, azHareket: true });
  s.boyutla(1120, 600, 1);
  s.ciz({ canli: false, etiket: 0, isik: { hazir: true, sari: 0, yesil: false, kirmizi: false } }, 0);
  return c.toDataURL('image/webp', 0.78);
});
fs.writeFileSync(path.join(KOK, 'src/poster.webp'), Buffer.from(url.split(',')[1], 'base64'));
console.log('src/poster.webp', fs.statSync(path.join(KOK, 'src/poster.webp')).size, 'B');
await b.close(); srv.close();
