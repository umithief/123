// İki veri dosyasını birleştirir (Node: build ve testler).
// Ana dosyanın şeması değişmez; ek sürüş verisi her modele `ek` alanı olarak bağlanır.
import fs from 'node:fs';

const oku = (ad) => JSON.parse(fs.readFileSync(new URL(ad, import.meta.url), 'utf8')).modeller;

export function modelleriOku() {
  const ekler = new Map(oku('./simulasyon-ek-veri.json').map((e) => [e.id, e]));
  return oku('./motosiklet-modelleri.json').map((m) => {
    const e = ekler.get(m.id);
    if (!e) throw new Error(`${m.id}: ek sürüş verisi yok`);
    const { id, kaynak_url, erisim_tarihi, son_hiz_kms, ...ek } = e;
    return { ...m, ek };
  });
}
