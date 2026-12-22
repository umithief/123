# Motonom Flutter paketi

| Dosya | İçerik |
| --- | --- |
| `achievement_frames.dart` + `assets/frames3d/` | Başarım serisi: dört animasyonlu profil çerçevesi |
| `achievement_badge.dart` | Başarım rozetleri |
| `rank_emblem.dart` | Rütbe amblemleri |

Hiçbiri ek paket istemez, yalnızca Flutter SDK kullanır.

---

# Başarım çerçeveleri (Flutter)

Gece Devriyesi, Kıtalararası Gezgin, Kardeşlik Bağı ve Apex Koleksiyoneri. Flutter 3.10 veya üstü gerekir.

## Kurulum

1. Zip paketini açıp içindeki `lib` ve `assets` klasörlerini projenin köküne kopyala. Dosyalar `lib/widgets/` ve
   `assets/frames3d/` altına yerleşir (32 WebP, ~3,5 MB). Depodan alıyorsan aynı yerlere elle koy.
2. `pubspec.yaml` dosyasına ekle, sonra `flutter pub get` çalıştır:

```yaml
flutter:
  assets:
    - assets/frames3d/
```

Uygulama açıkken eklediysen tamamen kapatıp yeniden başlat; yeni görseller hot reload ile gelmez.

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

120 Hz: animasyon ekranın yenileme hızında akar. iPhone Pro için `ios/Runner/Info.plist` içinde
`CADisableMinimumFrameDurationOnPhone` değeri `true` olmalı (yeni Flutter projelerinde hazır gelir). Bazı Android
telefonlar uygulamaları 60 Hz'de tutar; gerekirse `flutter_displaymode` paketiyle yüksek hız istenir.
Akıcılığı `flutter run --profile` ile gerçek telefonda ölç; debug modu her zaman daha yavaştır.

Not: Çizim kodu, Flutter'ın da kullandığı Skia motorunda çalıştırılıp web sürümüyle karşılaştırıldı. Widget ise Flutter'da
derlenip denenmedi. Derleme hatası çıkarsa hata mesajını gönder, düzelteyim.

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

Not: Bu dosya Flutter'da derlenip denenmeden hazırlandı. Derleme hatası çıkarsa hata mesajını gönder, düzelteyim.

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

Not: Bu dosya da Flutter'da derlenip denenmeden hazırlandı. Derleme hatası çıkarsa hata mesajını gönder, düzelteyim.
