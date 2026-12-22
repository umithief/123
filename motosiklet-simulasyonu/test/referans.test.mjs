// Fizik modelini bağımsız ölçümlerle ve üreticinin yayımladığı son hızlarla karşılaştırır.
// Ölçümler yalnızca burada kullanılır; sayfada ve veri dosyasında yer almaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { modelleriOku } from '../veri/oku.mjs';
import { idealKosu } from '../src/sim/dinamik.js';
import { aracHazirla } from '../src/hesap.js';
import { YONTEM } from '../src/icerik.js';

const { olcumler } = JSON.parse(fs.readFileSync(new URL('./referans-olcumler.json', import.meta.url), 'utf8'));
const MODELLER = modelleriOku();
const kosular = new Map();
const kosu = (id) => {
  if (!kosular.has(id)) kosular.set(id, idealKosu(aracHazirla(MODELLER.find((m) => m.id === id))));
  return kosular.get(id);
};
const modelDegeri = (o) => {
  const s = kosu(o.id);
  return o.tur === 'hiz' ? s.hiz[o.hedef] : o.tur === 'mesafe' ? s.mesafe[o.hedef] : s.sonHiz;
};

for (const o of olcumler) {
  test(`${o.id} ${o.tur}${o.hedef ? ' ' + o.hedef : ''}: ölçüm ${o.deger}`, () => {
    const v = modelDegeri(o);
    if (o.tur === 'sonHizAlt') assert.ok(v >= o.deger, `model ${v}`);
    else assert.ok(Math.abs(v - o.deger) / o.deger <= o.tolerans, `model ${v?.toFixed(2)}, tolerans %${o.tolerans * 100}`);
  });
}

test('sayfadaki doğruluk cümlesi doğru: altı model, 0-100 farkı en çok yüzde 10', () => {
  const yuz = olcumler.filter((o) => o.tur === 'hiz' && o.hedef === 100);
  assert.equal(new Set(yuz.map((o) => o.id)).size, 6);
  const enBuyuk = Math.max(...yuz.map((o) => Math.abs(modelDegeri(o) - o.deger) / o.deger));
  assert.ok(enBuyuk <= 0.1, `en büyük fark %${(enBuyuk * 100).toFixed(1)}`);
  assert.match(YONTEM.kapanis, /altı modelin .* en büyük fark yüzde 10 oldu/);
});
