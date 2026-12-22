# Motonom Flutter paketi

| Dosya | İçerik |
| --- | --- |
| `profile_frames.dart` + `profile_frames/` + `shaders/` | **47 profil çerçevesinin tamamı** tek widget'ta: `ProfileFrame` |
| `assets/frames3d/` | Çerçeve görselleri (~20 MB WebP) |
| `achievement_frames.dart` | Başarım serisi (4 çerçeve). `ProfileFrame` bunu kendisi kullanır; yanında durmalı |
| `achievement_badge.dart` | Başarım rozetleri |
| `rank_emblem.dart` | Rütbe amblemleri |

Hiçbiri ek paket istemez, yalnızca Flutter SDK kullanır (Flutter 3.10 veya üstü; rozet ve amblem dosyaları 3.27).

---

# Profil çerçeveleri: `ProfileFrame`

Klasik 7 · ULTRA 12 · İmza 6 · 3D Stüdyo 2 · Limited 3 · Rütbe 7 · Özel 6 · Başarım 4

## Kurulum

1. Zip paketini açıp içindeki `lib`, `assets` ve `shaders` klasörlerini projenin köküne kopyala. Kod `lib/widgets/`,
   görseller `assets/frames3d/`, shader'lar `shaders/` altına yerleşir. `profile_frames.dart` ile `profile_frames/`
   klasörü ve `achievement_frames.dart` aynı yerde kalmalı.
2. `pubspec.yaml` dosyasına ekle, sonra `flutter pub get` çalıştır:

```yaml
flutter:
  assets:
    - assets/frames3d/
  shaders:
    - shaders/mf_liquid_chrome.frag
    - shaders/mf_iridium.frag
    - shaders/mf_carbon.frag
    - shaders/mf_nitro.frag
    - shaders/mf_burnout.frag
    - shaders/mf_hyperspeed.frag
```

3. Uygulamayı tamamen kapatıp yeniden başlat. Yeni görseller ve shader'lar hot reload ile gelmez.

## Kullanım

```dart
import 'widgets/profile_frames.dart';

ProfileFrame(
  id: user.profileFrame,              // web uygulamasıyla aynı kimlikler; 'none' ya da bilinmeyen → düz avatar
  size: 140,                          // çerçevenin dış kutusu; avatar bunun %71'i
  accent: temaRengi,                  // eloksal, mine ve ışıklar bu renge boyanır
  level: profileFrameLevel(           // ilerleme gösteren çerçeveler için
    user.profileFrame,
    xpProgress: user.xpYuzde,         // Takometre: seviyenin yüzde kaçı (0-100)
    invites: user.davetSayisi,        // Konvoy Lideri
    posts: user.paylasimSayisi,       // Yol Hikâyecisi
    totalKm: user.toplamKm,           // Bin Kilometre
    completedRoutes: user.rotaSayisi, // Rota Atlası
    cityStreak: user.sehirSerisi,     // Şehrin Hükümdarı
    founderNo: user.kurucuNo,         // Kurucu
    edition: user.limitedNo,          // Limited serisi (Elmas Hale'de "Nº 07" yazar)
  ),
  label: user.sehir,                  // yalnızca Şehrin Hükümdarı: şeritte yazar
  child: Image.network(user.photoUrl, fit: BoxFit.cover),
)
```

`user` alanlarının adları örnektir, kendi modelindekilerle değiştir. Elinde olmayan değerleri yazma; o çerçeve
tamamlanmış hâliyle çizilir.

Seçim ekranı (ad, seri, açıklama ve kilit metni hazır gelir):

```dart
for (final f in profileFrames)
  ListTile(
    leading: ProfileFrame(id: f.id, size: 64, animate: false, child: avatar),
    title: Text(f.name),
    subtitle: Text(acikMi(f) ? f.description : f.unlockHint ?? f.description),
    trailing: Text(f.series.label),
  )
```

Rütbe çerçevesi Apex puanından seçilir: `ProfileFrame(id: rankFrameForApex(user.apex), child: avatar)`.
Kimin hangi çerçeveyi kullanabileceğine uygulaman karar verir; `minApex` ve `unlockHint` alanları bunun için vardır.

## Kimlikler

| Seri | Kimlikler |
| --- | --- |
| Klasik | `tachometer` `tire` `led-halo` `chain` `brake-disc` `exhaust` `checkered` |
| ULTRA | `apex` `redline` `wind-tunnel` `night-road` `volt` `gold` `sparks` `hud` `pulse` `kustom` `podium` `telemetry` |
| İmza | `liquid-chrome` `iridium` `carbon` `nitro` `burnout` `hyperspeed` |
| 3D Stüdyo | `carbon-ceramic` `gold-chain` |
| Limited | `diamond-halo` `gold-wings` `titan-turbine` |
| Rütbe | `rank-rookie` `rank-street` `rank-explorer` `rank-commander` `rank-master` `rank-elite` `rank-legend` |
| Özel | `convoy` `storyteller` `kilometre` `atlas` `sovereign` `founder` |
| Başarım | `night-patrol` `world-tour` `brotherhood` `apex-collector` |

## Bilmen gerekenler

- **Uygulama boyutu ~20 MB artar.** Görselleri uygulamaya gömmek yerine sunucudan indirmek istersen `main()` içinde
  `loadFrameAsset` fonksiyonunu değiştir; ad verilir (`gc_rotor`), WebP baytları beklenir. İndirdiğini cihazda sakla:

```dart
loadFrameAsset = (name) async => ByteData.sublistView(await indirVeSakla('https://sunucun/frames3d/$name.webp'));
```

  Bu yalnızca `ProfileFrame` çerçevelerini etkiler; dört başarım çerçevesinin görselleri (`nb_ wt_ kb_ ak_ fx_`) uygulamada kalmalı.
- Süsler ve ışıklar kutunun her yanından %15 taşar. Çevrede boşluk bırak; çerçeveyi saran widget kırpmasın.
- Açık ve koyu temada ayrı ayar gerekmez.
- Uzun listelerde `animate: false` ver; çerçeve tek kare olarak durur. Cihazda "animasyonları azalt" açıksa bu kendiliğinden olur.
- İlk açılışta beklemesin istersen: `await ProfileFrame.preload('gold-chain', size: 140)`.
- Rakam ve yazılar cihazın kendi yazı tipiyle çizilir. Uygulamanın yazı tipini kullanmak için: `frameFontFamily = 'Inter';`
- Görselleri ya da shader'ları başka klasöre koyarsan: `frameAssetRoot = 'assets/baska/';`, `frameShaderRoot = 'baska/';`
  (başarım çerçeveleri için ayrıca `AchievementFrame.assetRoot`).
- İmza serisi ekran kartında hesaplanır ve en çok 640 pikselde çizilir. Eski bir telefonda ağır gelirse
  `frameShaderMaxPx = 480;` yap.

120 Hz: animasyon ekranın yenileme hızında akar. iPhone Pro için `ios/Runner/Info.plist` içinde
`CADisableMinimumFrameDurationOnPhone` değeri `true` olmalı (yeni Flutter projelerinde hazır gelir). Bazı Android
telefonlar uygulamaları 60 Hz'de tutar; gerekirse `flutter_displaymode` paketiyle yüksek hız istenir.

## Neler denendi

Flutter 3.50.4 ile derlendi; kod Dart 3.0 dil düzeyinde de hatasız çözümlendi. 47 çerçevenin tamamı Flutter'da çizdirilip
web sürümüyle karşılaştırıldı; açık ve koyu zemin, küçük boyut, farklı tema rengi, yarım ilerleme ve uzun çalışma denendi.
**Gerçek telefonda denenmedi.** Akıcılığı `flutter run --profile` ile ölç; debug modu her zaman daha yavaştır.

---

# Başarım çerçeveleri (Flutter)

Gece Devriyesi, Kıtalararası Gezgin, Kardeşlik Bağı ve Apex Koleksiyoneri. `ProfileFrame` kullanıyorsan bu dört çerçeve
onun içinde zaten var; bu bölüm yalnızca onları tek başına kullanmak içindir. Tek başına kullanırken `achievement_frames.dart`
ile adı `nb_`, `wt_`, `kb_`, `ak_` ve `fx_` ile başlayan görseller yeter.

## Kullanım

```dart
import 'widgets/achievement_frames.dart';

AchievementFrame(
  frame: AchievementFrameId.nightPatrol, // worldTour, brotherhood, apexCollector
  size: 140,                             // çerçevenin dış kutusu; avatar bunun %71'i
  child: Image.network(user.photoUrl, fit: BoxFit.cover),
)
```

Kayıtlı seçimi göstermek (web uygulamasıyla aynı kimlikler: `night-patrol`, `world-tour`, `brotherhood`, `apex-collector`):

```dart
final frame = achievementFrameFromKey(user.profileFrame);
if (frame != null) AchievementFrame(frame: frame, size: 140, child: avatar)
```

Kilit ve seçim listesi (başarım adları `achievementMotifs` haritasındakilerle aynı yazılır):

```dart
for (final f in achievementFrames)
  ListTile(
    leading: AchievementFrame(frame: f.id, size: 64, animate: false, child: avatar),
    title: Text(f.achievement),
    subtitle: Text(f.description),
    enabled: isAchievementFrameUnlocked(f.id, user.achievements, isAdmin: user.isAdmin),
  )
```

## Bilmen gerekenler

- Süsler ve ışıklar kutunun her yanından %15 taşar. Çevrede boşluk bırak; çerçeveyi saran widget kırpmasın
  (`ListView` ya da `Card` kenarında kesiliyorsa `clipBehavior: Clip.none` ver ya da iç boşluğu artır).
- Renkler sabittir, uygulamanın tema rengini almaz. Açık ve koyu temada ayrı ayar gerekmez.
- Aynı çerçeveyi gösteren bütün avatarlar görselleri paylaşır. Küçük boyutlarda görseller yarı çözünürlükte açılır
  (çerçeve başına 3-8 MB bellek, büyük profil görünümünde 11-33 MB).
- İlk açılışta beklemesin istersen: `AchievementFrame.preload(AchievementFrameId.nightPatrol)`.
- Uzun listelerde `animate: false` ver; çerçeve tek kare olarak durur. Cihazda "animasyonları azalt" açıksa bu kendiliğinden olur.
- Görselleri başka klasöre koyarsan `main()` içinde `AchievementFrame.assetRoot = 'assets/baska/';` yaz.

---

# Motonom başarım rozetleri (Flutter)

`achievement_badge.dart` dosyasını projende örneğin `lib/widgets/achievement_badge.dart` olarak kaydet.
Dosya ek paket istemez; yalnızca Flutter SDK kullanır. Flutter 3.27 veya üstü gerekir (`Color.toARGB32`).

## Kullanım

```dart
import 'widgets/achievement_badge.dart';

// Kazanılmış ELİT rozet
AchievementBadge(
  tier: BadgeTier.elite,
  motif: achievementMotifs['Gece Devriyesi'] ?? BadgeMotif.pulse,
  size: 96,
  child: const Icon(Icons.nightlight_round),
)

// Kazanılmış MİTİK rozet
AchievementBadge(tier: BadgeTier.mythic, motif: BadgeMotif.speed, child: const Icon(Icons.speed))

// Kilitli rozet: ilerleme çevrede yeşil çizgi olarak görünür
AchievementBadge(tier: BadgeTier.locked, progress: 60, child: const Icon(Icons.lock_outline))

// Kazanma anı: celebrateKey değiştiğinde animasyon oynar
AchievementBadge(tier: BadgeTier.elite, celebrateKey: kazanilanZaman, child: ...)
```

Mevcut rozet görselini (altıgen resim/widget) bu widget ile değiştirmen yeterli. Ortadaki ikon,
uygulamada zaten kullandığın ikon olabilir; rozet onu ortalar ve seviyenin rengine boyar.

Seviyeler: `BadgeTier.elite`, `BadgeTier.mythic`, `BadgeTier.locked`
Motifler: `night`, `speed`, `route`, `social`, `trophy`, `explore`, `shield`, `pulse`
`achievementMotifs` haritası Başarım Odası'ndaki başarım adlarını motiflere eşler.

---

# Motonom rütbe amblemleri (Flutter)

`rank_emblem.dart` dosyasını örneğin `lib/widgets/rank_emblem.dart` olarak kaydet. Bu dosya da ek paket istemez.

## Kullanım

```dart
import 'widgets/rank_emblem.dart';

// Kullanıcının Apex puanına göre kademesi (13.656 APX → 5, Kademe Ustası)
RankEmblem(tier: rankEmblemTierForApex(user.apex), size: 180)

// Kariyer Yolu listesindeki her satır için küçük amblem
for (final r in rankEmblems)
  ListTile(
    leading: RankEmblem(tier: r.tier, size: 48),
    title: Text(r.name),
    trailing: Text('${r.minApex} APX'),
  )

// Tema rengini değiştirmek istersen (varsayılan uygulama mavisi 0xFF1F4BFF)
RankEmblem(tier: 7, size: 160, accent: const Color(0xFF1F4BFF))
```

Kademeler: 1 Çaylak Sürücü (0) · 2 Sokak Pilotu (500) · 3 Asfalt Kâşifi (2.000) · 4 Rota Komutanı (5.000)
· 5 Kademe Ustası (12.000) · 6 Elit Sürücü (20.000) · 7 Efsane Sürücü (35.000 APX).

Huzmeler, kanatlar ve alevler kutunun %15 dışına taşar; amblemin çevresinde biraz boşluk bırak.
Başarım Odası'ndaki büyük kadrandaki ikonun yerine `RankEmblem(tier: ..., size: 150)` koyabilirsin.
Cihazda "animasyonları azalt" açıksa amblem sabit, dolu bir karede durur.
