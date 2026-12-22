# motonom.app — Motosiklet simülasyonu (`/motosiklet-simulasyonu`)

Kullanıcı bir veya iki motosiklet seçer. Sayfa, üreticinin resmi teknik verisiyle şunları hesaplar ve karşılaştırır:
tahmini 0-100 km/s, güç/ağırlık, menzil, A2 uygunluğu ve rota yakıt maliyeti. 2D sürüş simülasyonunda
0-100 km/s, 400 m ya da 1000 m koşusu sürülür veya izlenir; kodu yalnızca kullanıcı başlattığında yüklenir.
Tablodaki 0-100 süresi ile simülasyon aynı fizik motorundan çıkar.

Bu klasör, canlı sitenin (Cloudflare Pages projesi `motonom-landing`) kaynağı olmadığı için **bağımsız bir modüldür**:
`build.mjs`, verilen site ağacındaki mevcut bir sayfayı (`a2-uygun-mu.html`) şablon olarak kullanır ve yeni/değişen
dosyaları ayrı bir klasöre (`dist/site`) yazar. Site ağacına dokunmaz.

## Komutlar

```bash
npm ci                         # esbuild, lighthouse, axe-core (Playwright/Chromium ortamda hazır olmalı)
npm run veri                   # kaynak-kanit/*.json → veri/motosiklet-modelleri.json
npm run veri:ek                # kaynak-kanit/*.json → veri/simulasyon-ek-veri.json (devir, şanzıman, lastik…)
npm run poster                 # src/poster.webp: başlangıç görseli, oyunun kendi çizim kodundan
npm run build                  # test/canli-anlik üzerinde derler (yerel önizleme ve testler)
node build.mjs --site /canli/site/agaci --out dist   # canlı ağaç üzerinde derleme (deploy için)
npm test                       # birim + build testleri (node:test)
npm run test:e2e               # Playwright masaüstü + mobil, ekran görüntüleri test/ciktilar/
node test/e2e.mjs mobil oyun   # tek parça: [masaustu|mobil] [sayfa|yaris|oyun]; parçalar paralel koşabilir
npm run lighthouse             # Lighthouse mobil + masaüstü (3 koşu, medyan); tek başına koşturun
node test/sunucu.mjs 4173      # http://127.0.0.1:4173/motosiklet-simulasyonu
```

## Klasörler

| Yol | İçerik |
|-----|--------|
| `src/hesap.js` | Saf hesaplar (0-100, güç/ağırlık, menzil, A2, yakıt). Node ve tarayıcıda aynı. |
| `src/sim/arac.js` | Araç modeli: resmi veri + `VARSAYIM` tablosu → tork eğrisi, vitesler, kalkış sınırı. DOM yok. |
| `src/sim/dinamik.js` | Boylamasına dinamik, 1/240 s adım; kusursuz koşu. Tablo ve canlı yarış aynı `adim()`'ı kullanır. |
| `src/oyun/` | Tembel parça: `oyun.js` (fazlar, girdi, kare döngüsü), `sahne.js`, `motosiklet.js`, `gosterge.js`, `ses.js`, `rapor.js`. |
| `src/sayfa.js` | Ortak render: SSG ve istemci aynı fonksiyonlarla çizer (SSG = istemci DOM, testle doğrulanır). |
| `src/icerik.js` | Sayfa metinleri, SSS, iç linkler. FAQPage ve WebApplication şeması buradan üretilir. |
| `src/ssg.js` | Yalnızca build'de: kahraman bölümü, makale gövdesi, JSON-LD. |
| `src/istemci.js` | İstemci girişi: seçim, filtre, URL senkronu, kopyalama, Faz 2'nin dinamik importu. |
| `src/stil.css` | Yalnızca `.msim-*` stilleri; ortak sınıflar şablonun kritik CSS'inden gelir. |
| `veri/motosiklet-modelleri.json` | 45 model, `/veri/motosiklet-modelleri.json` olarak yayımlanır. |
| `veri/simulasyon-ek-veri.json` | Aynı 45 model için tepe devirleri, şanzıman, dingil, sele, lastik. Yayımlanmaz; build kaynak alanlarını atıp pakete ekler. |
| `kaynak-kanit/` | Resmi sayfaların 2026-11-05 tarihli metin kanıtları, `derle.mjs` ve `derle-ek.mjs`. `ktm-depo.json`: KTM depo kapasiteleri, 2026-12-22. |
| `src/poster.webp`, `src/paylasim.png` | Başlangıç görseli ve paylaşım (og:image) görseli; build'de içerik özetiyle adlandırılır. |
| `src/erken-erisim.js` | Sitenin erken erişim betiği; tek farkı başarı mesajının 3 sn görünür kalması. |
| `deploy/yedek/` | Yayındaki bir önceki worker'ın birebir kopyası. |
| `test/referans-olcumler.json` | Bağımsız ölçümler ve resmi son hızlar; yalnızca fizik testinde kullanılır. |
| `test/canli-anlik/` | Canlı siteden alınan dosyalar (SHA-256 doğrulamalı) — yerel test tabanı. |
| `rapor/` | Test raporları ve seçilmiş ekran görüntüleri. |

## Veri kuralları

- Değerler yalnızca üreticinin veya resmi Türkiye distribütörünün sayfasından gelir (honda.com.tr,
  yamaha-motor.eu/tr/tr, ktm.com, bmw-motorrad.com.tr, suzuki.com.tr). Her kayıtta `kaynak_url` ve
  `erisim_tarihi` vardır; bu ikisi sayfada ve istemci JS paketinde **yoktur**.
- `derle.mjs` her değeri kanıt metnindeki bir eşleşmeden çıkarır; eşleşme yoksa alan `null` kalır ve
  arayüzde "—" görünür. Varyant ve ağırlık tipi kararları betikte açıkça yazılıdır.
- `guc_hp`: üreticinin yayımladığı beygir değeri (Honda "HP", Yamaha/KTM/Suzuki "PS", BMW "bg/hp"),
  metrik beygirdir ve çevrilmez. `guc_kw` yalnızca üretici yayımladıysa doludur. Hesapta kW yoksa
  PS → kW çevrilir ve sonuç "≈" ile işaretlenir.

## Fizik modeli (sayfada da anlatılır)

`(m + m_dönen)·ivme = min(T(n)·G·η ÷ r ; F_sınır) − ½·ρ·CdA·v² − Crr·m·g·cosθ − m·g·sinθ`

- **Resmi veriden:** güç, tork, bunların devirleri, ağırlık, şanzıman tipi, vites sayısı, dingil, sele, lastik ölçüsü.
- **Varsayım:** vites oranları, tork eğrisinin ara noktaları, CdA, aktarma verimi, tutuş katsayısı, ağırlık merkezi,
  vites süresi. Hepsi `src/sim/arac.js` içindeki `VARSAYIM` ve `GOVDE` tablolarındadır. Sayfadaki "Seçili modeller için
  kullanılan değerler" listesi her girdinin "üretici" mi "varsayım" mı olduğunu gösterir.
- **Doğrulama:** `test/referans.test.mjs` 22 ölçümle karşılaştırır. Altı modelin 0-100 değerinde en büyük fark %10'dur ve
  test bu sınırı aşarsa kırılır. Dergi değerleri arama sonucu özetlerinden okundu; bu yüzden diğer toleranslar geniştir (%7–20).
  Varsayımlar bu ölçümlere bakılarak ayarlandığı için karşılaştırma bağımsız bir doğruluk kanıtı değildir.
- 40 s içinde ya da hız artmayı bıraktığında 100 km/s'ye ulaşılamıyorsa "ulaşamıyor".

A2: Karayolları Trafik Yönetmeliği md. 75/1-c — güç ≤ 35 kW **ve** güç/ağırlık ≤ 0,2 kW/kg (sınır değer
uygundur: "geçmeyen"). kW beygirden çevrildiyse ve sınır %3'ten az aşılıyorsa "sınırda".

## Simülasyonun çalışması

- Fazlar: `hazirlik → sari → yaris → bitti`; ışıktan önce gaz verilirse `erken`. Sahne ekrandan çıkınca ya da sekme gizlenince durur.
- Sabit adımlı fizik kare hızından bağımsızdır; bitiş anı adım içinde ara değerle bulunur.
- Katmanlar ekran dışı tuvallere bir kez çizilir ve piksele hizalı kopyalanır. Kare süresi yetmezse tuval çözünürlüğü düşer
  (2 → 1,5 → 1,2 → 1). Düşürmek işe yaramazsa (ör. 30 Hz pil tasarrufu) geri alınır.
- `prefers-reduced-motion` açıkken titreşim, hız çizgileri ve duman çizilmez. Ses kapalı başlar.

## Deploy

Canlı Pages deploy'u başka bir çalışma ağacından yapılıyor ve o ağacın `_redirects`/`_headers`
dosyaları bu depodaki sürümden farklı (canlıda `/telemetri → /surus-modu` gibi ek kurallar var).
Bu yüzden sayfa, Pages'e yeni deploy yapılmadan, yalnızca belirli route'larda çalışan bir
Cloudflare Worker'ıyla yayına alınır (sitede `/api/*` için `motonom-visits` aynı yöntemi kullanır):

`/sitemap-diger.xml` route'u 2026-12-21'den beri `motonom-trend-2027` worker'ındadır; o da `motonom-yil-2027` gibi
simülasyon yolları için bu worker'ı çağırır. Bu yüzden sitemap yaması burada kalmalıdır.

| Route (motonom.app) | Worker davranışı |
|---|---|
| `/motosiklet-simulasyonu*` | Sayfa; `.html` ve sonda `/` → 308 eğik çizgisiz adres |
| `/assets/msim-*` | Hash'li JS/CSS ve başlangıç görseli (1 yıl önbellek) |
| `/veri/motosiklet-modelleri.json` | Veri dosyası |
| `/sitemap-diger.xml`, `/sitemap.xml`, `/llms.txt` | Canlı dosya Pages'ten alınır, yama anında eklenir |

Diğer tüm istekler dokunulmadan Pages'e gider. Sonraki Pages deploy'ları sayfayı kaldırmaz.
Kalıcı çözüm olarak `dist/site` içeriği ana site ağacına eklendiğinde Worker route'ları silinebilir.

```bash
node build.mjs --site test/canli-anlik     # şablon = canlı /a2-uygun-mu sayfası (2026-12-22, worker'lardan geçmiş hâli)
node deploy/worker-olustur.mjs             # deploy/worker.mjs
node --test test/worker.test.mjs
```

Worker, yayındaki son sürümün JS/CSS dosyalarını da taşır (`deploy/yedek/` içindeki en yeni kopyadan). Böylece yayın anında
sayfası açık olan ziyaretçide simülasyon yine yüklenir.

Yayından önce canlı durumu kontrol edin: site şablonu ya da worker değiştiyse `test/canli-anlik` ve `deploy/yedek` yenilenmeli.

Önceki sürüme dönmek: Cloudflare → Workers → `motonom-simulasyon` → Deployments → önceki sürüm → Rollback.
Sayfayı tamamen kaldırmak: motonom.app → Workers Routes'tan `motonom-simulasyon` route'larını silin.
