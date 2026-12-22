// Motonom başarım çerçeveleri: dört animasyonlu profil çerçevesi.
//   Gece Devriyesi · Kıtalararası Gezgin · Kardeşlik Bağı · Apex Koleksiyoneri
//
// 1024 px Blender render'ları + canlı ışık katmanı. Tek dosya, ek paket istemez; yalnızca Flutter SDK (3.10+).
// Görseller assets/frames3d/ klasöründedir, pubspec.yaml'a eklenmesi gerekir (OKUBENI.md'ye bak).
//
// Kullanım:
//   AchievementFrame(
//     frame: AchievementFrameId.nightPatrol,
//     size: 140,
//     child: Image.network(user.photoUrl, fit: BoxFit.cover),
//   )
//
// size çerçevenin dış kutusudur; avatar bunun %71'i kadardır. Işıklar ve süsler kutunun her yanından %15 taşar,
// bu yüzden çerçeveyi saran widget'ta kırpma (ClipRect, Clip.hardEdge) olmamalı.

import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

// =====================================================================
// HERKESE AÇIK API
// =====================================================================

enum AchievementFrameId { nightPatrol, worldTour, brotherhood, apexCollector }

class AchievementFrameInfo {
  const AchievementFrameInfo(this.id, this.key, this.achievement, this.description);

  final AchievementFrameId id;

  /// Web uygulamasındaki kimlik; sunucuda bu değeri sakla ki iki uygulama aynı seçimi okusun.
  final String key;

  /// Çerçeveyi açan başarımın Başarım Odası'ndaki adı.
  final String achievement;
  final String description;
}

const List<AchievementFrameInfo> achievementFrames = [
  AchievementFrameInfo(AchievementFrameId.nightPatrol, 'night-patrol', 'Gece Devriyesi',
      'Far gözlü platin baykuş, gece mavisi emaye, pırlanta yıldızlar ve evre değiştiren inci ay'),
  AchievementFrameInfo(AchievementFrameId.worldTour, 'world-tour', 'Kıtalararası Gezgin',
      'Dönen altın kıtalı küre, eş yükselti çizgili emaye harita ve dünya turu atan altın motosiklet'),
  AchievementFrameInfo(AchievementFrameId.brotherhood, 'brotherhood', 'Kardeşlik Bağı',
      'Üç renk altın örgü ve ışıklar buluştukça atan kalp kesim yakut'),
  AchievementFrameInfo(AchievementFrameId.apexCollector, 'apex-collector', 'Apex Koleksiyoneri',
      'On dört farklı renk ve kesimde taş, inci uçlu taç ve kanarya elmaslı yıldız'),
];

/// Kayıtlı kimlikten ('night-patrol' gibi) çerçeveyi bulur; tanınmıyorsa null döner.
AchievementFrameId? achievementFrameFromKey(String? key) {
  for (final f in achievementFrames) {
    if (f.key == key) return f.id;
  }
  return null;
}

/// Kullanıcının kazandığı başarım adlarına göre çerçevenin açık olup olmadığını söyler.
bool isAchievementFrameUnlocked(AchievementFrameId id, Iterable<String> earned, {bool isAdmin = false}) {
  if (isAdmin) return true;
  return earned.contains(achievementFrames[id.index].achievement);
}

class AchievementFrame extends StatefulWidget {
  const AchievementFrame({super.key, required this.frame, this.size = 120, this.animate = true, this.child});

  final AchievementFrameId frame;

  /// Çerçevenin dış kutusu (mantıksal piksel).
  final double size;

  /// false verilirse çerçeve hareketsiz tek kare olarak çizilir (ör. uzun listeler).
  final bool animate;

  /// Avatar; daire olarak kırpılır.
  final Widget? child;

  /// Görsellerin klasörü. Farklı bir yere koyarsan uygulama açılırken değiştir.
  static String assetRoot = 'assets/frames3d/';

  /// Görselleri önceden yükler; çerçeve ilk açılışta beklemeden görünür.
  static Future<void> preload(AchievementFrameId frame, {double size = 120, double devicePixelRatio = 3}) async {
    final art = _ArtStore.acquire(frame, _useHalf(size, devicePixelRatio));
    await art.loading;
    _ArtStore.release(art);
  }

  @override
  State<AchievementFrame> createState() => _AchievementFrameState();
}

// =====================================================================
// WIDGET
// =====================================================================

// Tuval 560 fiziksel pikselden küçükse görseller yarı boyutta çözülür: aynı netlik, dörtte bir bellek
bool _useHalf(double size, double dpr) => size * 1.3 * dpr <= 560;

class _AchievementFrameState extends State<AchievementFrame> with SingleTickerProviderStateMixin {
  final ValueNotifier<int> _repaint = ValueNotifier<int>(0);
  final _Pen _pen = _Pen();
  late final Ticker _ticker;
  Duration _last = Duration.zero;
  double _dpr = 1;
  bool _reduced = false;
  bool _onLight = false;

  // Ekrandaki sahne ve görselleri; yenisi yüklenene kadar eskisi kalır
  AchievementFrameId? _sceneOf;
  _Scene? _scene;
  _Art? _art;
  _Art? _pending;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_onTick);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _dpr = MediaQuery.maybeOf(context)?.devicePixelRatio ?? 1;
    _reduced = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    _onLight = Theme.of(context).brightness == Brightness.light;
    _sync();
  }

  @override
  void didUpdateWidget(AchievementFrame old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    final half = _useHalf(widget.size, _dpr);
    final key = _ArtStore.keyOf(widget.frame, half);
    final wanted = _pending ?? _art;
    if (wanted == null || wanted.key != key) {
      final next = _ArtStore.acquire(widget.frame, half);
      final skipped = _pending;
      _pending = next;
      if (skipped != null) _ArtStore.release(skipped);
      if (next.ready) {
        _adopt(next);
      } else {
        next.loading.then((_) {
          if (!mounted || _pending != next || !next.ready) return;
          setState(() => _adopt(next));
        });
      }
    }
    _drive();
  }

  void _adopt(_Art art) {
    final old = _art;
    _pending = null;
    _art = art;
    if (_scene == null || _sceneOf != art.frame) {
      _sceneOf = art.frame;
      _scene = _Scene.create(art.frame);
    }
    if (old != null) _ArtStore.release(old);
    _drive();
  }

  void _drive() {
    final scene = _scene;
    if (scene == null) return;
    if (widget.animate && !_reduced) {
      if (!_ticker.isActive) {
        _last = Duration.zero;
        _ticker.start();
      }
    } else {
      if (_ticker.isActive) _ticker.stop();
      // Hareketsiz görünümde sahneyi biraz ilerletip anlamlı bir an göster
      if (scene.t == 0) {
        for (var i = 0; i < 150; i++) {
          scene.advance(1 / 30);
        }
      }
    }
  }

  void _onTick(Duration elapsed) {
    final dt = (elapsed - _last).inMicroseconds / 1e6;
    _last = elapsed;
    _scene?.advance(dt < 0 ? 0 : (dt > 0.05 ? 0.05 : dt));
    _repaint.value++;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _repaint.dispose();
    final art = _art, pending = _pending;
    if (art != null) _ArtStore.release(art);
    if (pending != null) _ArtStore.release(pending);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size;
    final art = _art, scene = _scene;
    return SizedBox(
      width: s,
      height: s,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          if (widget.child != null)
            Positioned(
              left: 0.145 * s,
              top: 0.145 * s,
              width: 0.71 * s,
              height: 0.71 * s,
              child: ClipOval(child: widget.child),
            ),
          if (art != null && scene != null)
            Positioned(
              left: -0.15 * s,
              top: -0.15 * s,
              width: 1.3 * s,
              height: 1.3 * s,
              child: IgnorePointer(
                child: RepaintBoundary(
                  child: CustomPaint(
                    isComplex: true,
                    willChange: widget.animate && !_reduced,
                    painter: _FramePainter(scene: scene, art: art, pen: _pen, dpr: _dpr, onLight: _onLight, repaint: _repaint),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _FramePainter extends CustomPainter {
  _FramePainter({
    required this.scene,
    required this.art,
    required this.pen,
    required this.dpr,
    required this.onLight,
    required Listenable repaint,
  }) : super(repaint: repaint);

  final _Scene scene;
  final _Art art;
  final _Pen pen;
  final double dpr;
  final bool onLight;

  @override
  void paint(Canvas canvas, Size size) {
    if (art.disposed || size.isEmpty) return;
    final k = size.width / 260;
    // Toplamalı ışık açık zeminde beyaza doyar; açık temada çerçeve önce kendi yüzeyinde birleşir, ışıklar renkli kalır
    if (onLight) {
      canvas.saveLayer(Offset.zero & size, Paint());
    } else {
      canvas.save();
    }
    canvas.translate(size.width / 2, size.height / 2);
    canvas.scale(k, k);
    pen.begin(canvas, art, k * dpr);
    scene.draw(pen);
    pen.flush();
    canvas.restore();
  }

  @override
  bool shouldRepaint(_FramePainter old) => old.scene != scene || old.art != art || old.dpr != dpr || old.onLight != onLight;
}

// =====================================================================
// GÖRSELLER
// =====================================================================

const Map<AchievementFrameId, List<String>> _assetNames = {
  AchievementFrameId.nightPatrol: ['nb_shadow', 'nb_ring', 'nb_owl', 'nb_lid', 'nb_moon', 'nb_sweep', 'fx_beam'],
  AchievementFrameId.worldTour: [
    'wt_shadow', 'wt_ring', 'wt_mount', 'wt_ecl', 'wt_needle', 'wt_sweep', 'wt_bike', 'wt_globe', 'wt_land', 'fx_trail', 'fx_cone', //
  ],
  AchievementFrameId.brotherhood: ['kb_shadow', 'kb_ring', 'kb_rotor', 'kb_top', 'kb_heart'],
  AchievementFrameId.apexCollector: [
    'ak_shadow', 'ak_ring0', 'ak_ring1', 'ak_ring2', 'ak_ring3', 'ak_ring4', 'ak_star', 'ak_rays', //
  ],
};

class _Art {
  _Art(this.key, this.frame, this.half);

  final String key;
  final AchievementFrameId frame;
  final bool half;
  final Map<String, ui.Image> images = {};
  late final Future<void> loading;
  int users = 0;
  int bytes = 0;
  bool ready = false;
  bool disposed = false;
  ui.ImageShader? _land;

  ui.Image operator [](String name) => images[name]!;

  // Kürenin kara maskesi: köşe noktalarına doku olarak giydirilir
  ui.ImageShader get landShader => _land ??= ui.ImageShader(
        images['wt_land']!,
        TileMode.clamp,
        TileMode.clamp,
        Matrix4.identity().storage,
        filterQuality: FilterQuality.medium,
      );

  void dispose() {
    disposed = true;
    ready = false;
    _land?.dispose();
    _land = null;
    for (final img in images.values) {
      img.dispose();
    }
    images.clear();
  }
}

/// Aynı çerçeveyi kullanan bütün widget'lar görselleri paylaşır. Kullanılmayan setler, listede kaydırırken
/// yeniden çözülmesin diye toplam 48 MB'a kadar bellekte kalır; en eskisi önce bırakılır.
class _ArtStore {
  static final Map<String, _Art> _live = {};
  static final List<_Art> _idle = [];
  static const int _idleBytes = 48 << 20;

  static String keyOf(AchievementFrameId frame, bool half) => half ? '${frame.name}@half' : frame.name;

  static _Art acquire(AchievementFrameId frame, bool half) {
    final key = keyOf(frame, half);
    var art = _live[key];
    if (art == null) {
      art = _Art(key, frame, half);
      _live[key] = art;
      art.loading = _load(art);
    }
    art.users++;
    _idle.remove(art);
    return art;
  }

  static void release(_Art art) {
    art.users--;
    if (art.users > 0 || art.disposed) return;
    _idle.add(art);
    var bytes = _idle.fold<int>(0, (sum, a) => sum + a.bytes);
    while (bytes > _idleBytes) {
      final old = _idle.removeAt(0);
      bytes -= old.bytes;
      if (_live[old.key] == old) _live.remove(old.key);
      old.dispose();
    }
  }

  static Future<void> _load(_Art art) async {
    final names = ['fx_light', ..._assetNames[art.frame]!];
    try {
      await Future.wait(names.map((name) async {
        // Işık dokusu ve kara maskesi her zaman tam boyuttadır
        final image = await _decode(name, art.half && name != 'fx_light' && name != 'wt_land');
        if (art.disposed) {
          image.dispose();
        } else {
          art.images[name] = image;
          art.bytes += image.width * image.height * 4;
        }
      }));
      if (!art.disposed) art.ready = true;
    } catch (error, stack) {
      // Eksik görsel: avatar çerçevesiz görünür, sonraki açılışta yeniden denenir
      if (_live[art.key] == art) _live.remove(art.key);
      FlutterError.reportError(FlutterErrorDetails(
        exception: error,
        stack: stack,
        library: 'achievement_frames',
        context: ErrorDescription('${AchievementFrame.assetRoot} içindeki çerçeve görselleri yüklenirken (pubspec.yaml assets satırını denetle)'),
      ));
    }
  }

  static Future<ui.Image> _decode(String name, bool half) async {
    final buffer = await rootBundle.loadBuffer('${AchievementFrame.assetRoot}$name.webp');
    final codec = await ui.instantiateImageCodecWithSize(
      buffer,
      getTargetSize: (int w, int h) =>
          half ? ui.TargetImageSize(width: (w / 2).round(), height: (h / 2).round()) : ui.TargetImageSize(width: w, height: h),
    );
    final frame = await codec.getNextFrame();
    codec.dispose();
    return frame.image;
  }
}

// =====================================================================
// ÇİZİM YARDIMCILARI
// Birim uzayı: merkez 0,0 · tuval ±130 · avatar yarıçapı 71
// =====================================================================

const double _tau = math.pi * 2;
const double _deg = math.pi / 180;
const double _lpx = 260 / 1024; // Blender pikseli → çerçeve birimi
const Rect _full = Rect.fromLTWH(-130, -130, 260, 260);

// 1024 px Blender karesindeki kutuyu birim uzayına çevirir
Rect _px(double x, double y, double w, double h) => Rect.fromLTWH((x - 512) * _lpx, (y - 512) * _lpx, w * _lpx, h * _lpx);

double _clamp01(double v) => v < 0 ? 0 : (v > 1 ? 1 : v);
double _ease(double k) => k * k * (3 - 2 * k);
double _pow(double a, double b) => math.pow(a, b).toDouble();
double _bell(double v) => math.exp(-v * v);

// Açı derece, saat yönünün tersine; 90 = tepe
double _polarX(double deg, double r) => r * math.cos(deg * _deg);
double _polarY(double deg, double r) => -r * math.sin(deg * _deg);

// İki açı arasındaki en kısa fark (0..180)
double _apart(double a, double b) => ((a - b + 540) % 360 - 180).abs();

// Rengi beyaza doğru k kadar karıştırır
int _whiten(int rgb, double k) {
  final r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
  return ((r + (255 - r) * k).round() << 16) | ((g + (255 - g) * k).round() << 8) | (b + (255 - b) * k).round();
}

/// Görsel katmanları ve ışıkları çizer. Bütün parıltılar fx_light dokusundan tek drawRawAtlas çağrısında gider.
class _Pen {
  static const int _cap = 1024;
  final Float32List _xf = Float32List(_cap * 4);
  final Float32List _src = Float32List(_cap * 4);
  final Int32List _col = Int32List(_cap);
  int _n = 0;

  late Canvas canvas;
  late _Art art;
  double _pxPerUnit = 1;
  FilterQuality _quality = FilterQuality.low;

  final Paint _normal = Paint();
  final Paint _light = Paint()..blendMode = BlendMode.plus;
  final Paint _atlas = Paint()
    ..blendMode = BlendMode.plus
    ..filterQuality = FilterQuality.low;

  void begin(Canvas c, _Art a, double pxPerUnit) {
    canvas = c;
    art = a;
    _pxPerUnit = pxPerUnit;
    _n = 0;
    // Görsel yarıdan fazla küçülüyorsa mipmap'li örnekleme, değilse en net olan doğrusal örnekleme
    final shrink = pxPerUnit * 260 / (a.half ? 512 : 1024);
    _quality = shrink < 0.5 ? FilterQuality.medium : FilterQuality.low;
  }

  Paint _paint(double alpha, bool light) {
    final p = light ? _light : _normal;
    p.color = Color.fromRGBO(255, 255, 255, _clamp01(alpha));
    p.filterQuality = _quality;
    return p;
  }

  // Görselin tamamını kutuya çizer
  void fit(String name, Rect dst, {double alpha = 1, bool light = false}) {
    if (alpha <= 0.01) return;
    final img = art[name];
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble()), dst, _paint(alpha, light));
  }

  // Merkez etrafında döndürülmüş ışık dokusu (huzme, iz)
  void spin(String name, Rect dst, double angle, {double alpha = 1}) {
    if (alpha <= 0.01) return;
    final img = art[name];
    final p = _paint(alpha, true)..filterQuality = FilterQuality.medium;
    canvas.save();
    canvas.rotate(angle);
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, img.width.toDouble(), img.height.toDouble()), dst, p);
    canvas.restore();
  }

  // Kare tablosundan tek hücre; komşu hücre sızmasın diye yarım doku pikseli içeriden okunur
  void cell(String name, int cols, int rows, int i, Rect dst, {double alpha = 1, bool light = false}) {
    if (alpha <= 0.01) return;
    final img = art[name];
    final cw = img.width / cols, ch = img.height / rows;
    final ix = 0.5 * dst.width / cw, iy = 0.5 * dst.height / ch;
    canvas.drawImageRect(
      img,
      Rect.fromLTWH((i % cols) * cw + 0.5, (i ~/ cols) * ch + 0.5, cw - 1, ch - 1),
      Rect.fromLTRB(dst.left + ix, dst.top + iy, dst.right - ix, dst.bottom - iy),
      _paint(alpha, light),
    );
  }

  // Dönen katman: en yakın render açısı + kalan dönüş, sonraki açıyla harmanlanır (pırlanta pırıltısı akıcı değişir)
  void turn(String name, int cols, int rows, double step, double theta, Rect dst) {
    final frames = cols * rows;
    final m = theta % (frames * step);
    final k = math.min(frames - 1, (m / step).floor());
    final rest = m - k * step, f = rest / step;
    canvas.save();
    canvas.rotate(-rest * _deg);
    cell(name, cols, rows, k, dst);
    canvas.restore();
    if (f > 0.03) {
      canvas.save();
      canvas.rotate((step - rest) * _deg);
      cell(name, cols, rows, (k + 1) % frames, dst, alpha: f);
      canvas.restore();
    }
  }

  // Blender'da 8 konumda render edilmiş ışık geçişi: every saniyede bir, dur saniye sürer
  void lightPass(String name, Rect dst, double t, double every, double dur, double a) {
    final u = (t % every) / dur;
    if (u >= 1) return;
    final pos = u * 7, al = a * _pow(math.sin(u * math.pi).abs(), 0.6);
    final k = pos.floor(), f = pos - k;
    cell(name, 4, 2, k, dst, alpha: al * (1 - f), light: true);
    if (k < 7) cell(name, 4, 2, k + 1, dst, alpha: al * f, light: true);
  }

  void _push(double scos, double ssin, double x, double y, double l, double t, double n, int argb) {
    if (_n == _cap) flush();
    final h = n / 2, i = _n * 4;
    _xf[i] = scos;
    _xf[i + 1] = ssin;
    _xf[i + 2] = x - scos * h + ssin * h;
    _xf[i + 3] = y - ssin * h - scos * h;
    _src[i] = l;
    _src[i + 1] = t;
    _src[i + 2] = l + n;
    _src[i + 3] = t + n;
    _col[_n] = argb;
    _n++;
  }

  // Yumuşak ışık: renkli hale + beyaz çekirdek
  void glow(double x, double y, double r, int rgb, double a) {
    if (a <= 0.004 || r <= 0.05) return;
    final alpha = (_clamp01(a) * 255).round() << 24, s = r / 62;
    _push(s, 0, x, y, 0, 0, 128, alpha | rgb);
    _push(s * 0.35, 0, x, y, 128, 0, 128, alpha | 0xFFFFFF);
  }

  // Dört kollu pırlanta ışıltısı; dokuda ekrandaki boya en yakın hazır küçültme seçilir
  void glint(double x, double y, double s, double a, double rot, int rgb) {
    if (a <= 0.01 || s <= 0) return;
    glow(x, y, s * 0.8, rgb, 0.5 * a);
    final want = 5 * s * _pxPerUnit;
    final double l, t, n;
    if (want > 128) {
      l = 256;
      t = 0;
      n = 256;
    } else if (want > 64) {
      l = 0;
      t = 128;
      n = 128;
    } else if (want > 32) {
      l = 128;
      t = 128;
      n = 64;
    } else if (want > 16) {
      l = 192;
      t = 128;
      n = 32;
    } else {
      l = 224;
      t = 128;
      n = 16;
    }
    final k = 5 * s / n;
    _push(k * math.cos(rot), k * math.sin(rot), x, y, l, t, n, ((_clamp01(a) * 255).round() << 24) | _whiten(rgb, 0.6));
  }

  // Biriken ışıkları çizer. Üzerine normal katman gelecekse ondan önce çağrılmalı.
  void flush() {
    if (_n == 0) return;
    canvas.drawRawAtlas(
      art['fx_light'],
      Float32List.sublistView(_xf, 0, _n * 4),
      Float32List.sublistView(_src, 0, _n * 4),
      Int32List.sublistView(_col, 0, _n),
      BlendMode.modulate,
      null,
      _atlas,
    );
    _n = 0;
  }
}

class _Glint {
  _Glint(this.x, this.y, this.life, this.size, this.rot, this.rgb);
  final double x, y, life, size, rot;
  final int rgb;
  double age = 0;
}

class _Mote {
  _Mote(this.x, this.y, this.vx, this.vy, this.life, this.r, this.rgb, this.ph);
  double x, y, vx, vy;
  final double life, r, ph;
  final int rgb;
  double age = 0;
}

abstract class _Scene {
  final math.Random _rand = math.Random();
  final List<_Glint> glints = [];
  double t = 0;

  static _Scene create(AchievementFrameId id) {
    switch (id) {
      case AchievementFrameId.nightPatrol:
        return _NightPatrol();
      case AchievementFrameId.worldTour:
        return _WorldTour();
      case AchievementFrameId.brotherhood:
        return _Brotherhood();
      case AchievementFrameId.apexCollector:
        return _ApexCollector();
    }
  }

  double rnd() => _rand.nextDouble();

  void advance(double dt) {
    t += dt;
    for (final g in glints) {
      g.age += dt;
    }
    glints.removeWhere((g) => g.age >= g.life);
    step(dt);
    if (glints.length > 30) glints.removeRange(0, glints.length - 30);
  }

  void step(double dt);
  void draw(_Pen pen);

  void drawGlints(_Pen pen) {
    for (final g in glints) {
      final k = math.sin(g.age / g.life * math.pi);
      pen.glint(g.x, g.y, g.size * (0.6 + 0.4 * k), k, g.rot + g.age * 0.6, g.rgb);
    }
  }
}

// =====================================================================
// GECE DEVRİYESİ
// Platin ve gece mavisi emaye tüylü baykuş halkayı kanatlarıyla sarar. Far gözleri iki yanı tarar, ışık geçtiği
// yerde pırlanta yıldızları yakar; inci ay kadranda evre değiştirerek döner.
// =====================================================================

class _Meteor {
  _Meteor(this.a, this.dir, this.r, this.life);
  final double a, dir, r, life;
  double age = 0;
}

class _NightPatrol extends _Scene {
  static final Rect _shadow = _px(0, 0, 1024, 1024);
  static final Rect _ring = _px(101, 101, 822, 822);
  static final Rect _owl = _px(148, 18, 728, 323);
  static final Rect _lid = _px(429, 99, 168, 66);
  static final Rect _sweep = _px(104, 20, 816, 904);
  static const Rect _beam = Rect.fromLTWH(-34, -101, 68, 34);
  static const double _eyeX = 12.8, _eyeY = -96.5, _eyeR = 8.6;
  static const double _moonLap = 38; // ayın bir turu (s)
  static const double _moonR = 10.8;
  static const double _scanTime = 7.2; // iki yönlü tarama (s)

  // Pırlanta yıldızlar: x, y, boy
  static const List<double> _stars = [
    -85.5, -26.4, 9, 35.5, -81.5, 15, -64.2, 55.9, 9, -27.7, -79.4, 15, -59.6, 67.2, 9, 88.3, 19.9, 12, //
    -53.0, 73.0, 12, 76.9, -32.2, 7, -74.5, 53.9, 9, -86.3, -33.8, 12, 8.9, -85.9, 6, -46.1, 75.2, 9, //
    -74.4, -49.4, 6, -22.7, 83.6, 7, -83.1, 6.7, 12, 8.9, 87.1, 9, -71.1, -61.5, 15, 85.4, -0.3, 6, //
    -92.6, -17.7, 9, -78.4, -43.2, 7, 15.3, 84.7, 6, 24.8, 81.4, 12, 65.3, -58.7, 7, 92.9, -0.3, 12, //
    -31.1, -87.8, 7, -52.9, 65.5, 7, 19.7, -83.7, 12, -41.1, -76.0, 6, -89.1, -9.1, 9, 35.5, 78.2, 7, //
    49.1, -75.7, 12, 30.9, -88.7, 9, 83.6, 12.1, 9, -86.4, 33.8, 12, //
  ];
  static final int _starCount = _stars.length ~/ 3;

  static final Paint _halo = Paint()
    ..blendMode = BlendMode.plus
    ..shader = ui.Gradient.radial(
      Offset.zero,
      25,
      const [Color(0x9EFFEEC8), Color(0x9EFFEEC8), Color(0x38BED4FF), Color(0x0096B4FF)],
      const [0, 0.302, 0.547, 1],
    );
  static final Paint _phase = Paint()..color = const Color(0xB804081A);
  static final Paint _flare = Paint()
    ..blendMode = BlendMode.plus
    ..colorFilter = const ColorFilter.mode(Color(0xFFFFECCD), BlendMode.modulate);

  final List<double> _lit = List<double>.filled(_starCount, 0);
  final List<_Meteor> _meteors = [];
  final Paint _streak = Paint()
    ..blendMode = BlendMode.plus
    ..style = PaintingStyle.stroke;
  double _next = 0.3, _meteorIn = 2.4, _blink = 9, _blinkIn = 3.2;

  // Tarama açısı (0 = tepe, 180 = alt) ve far gücü
  double get _scan => 34 + 152 * _ease(_clamp01((t % _scanTime) / _scanTime / 0.72));
  double get _power {
    final u = (t % _scanTime) / _scanTime;
    return u < 0.72 ? _clamp01(u / 0.08) * _clamp01((0.72 - u) / 0.1) : 0;
  }

  @override
  void step(double dt) {
    // Tarama ışığının geçtiği yıldızlar parlar, sonra söner
    final scan = _scan, fade = math.exp(-dt / 0.55);
    for (var i = 0; i < _starCount; i++) {
      final a = math.atan2(_stars[i * 3 + 1], _stars[i * 3]) / _deg + 90;
      final hit = _bell(math.min(_apart(a, scan), _apart(a, -scan)) / 9);
      _lit[i] = math.max(hit, _lit[i] * fade);
    }
    _next -= dt;
    if (_next <= 0) {
      _next = 0.22 + rnd() * 0.4;
      double x, y;
      if (rnd() < 0.6) {
        final a = rnd() * 360;
        x = _polarX(a, 75.7);
        y = _polarY(a, 75.7);
      } else {
        x = (rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 22);
        y = -100 - rnd() * 18;
      }
      glints.add(_Glint(x, y, 0.5 + rnd() * 0.4, 3 + rnd() * 3, rnd(), 0xE1EEFF));
    }
    for (final m in _meteors) {
      m.age += dt;
    }
    _meteors.removeWhere((m) => m.age >= m.life);
    _meteorIn -= dt;
    if (_meteorIn <= 0) {
      _meteorIn = 3.8 + rnd() * 3.5;
      final dir = rnd() < 0.5 ? -1.0 : 1.0;
      _meteors.add(_Meteor(90 + dir * (52 + rnd() * 40), dir, 84 + rnd() * 9, 0.9 + rnd() * 0.3));
    }
    _blink += dt;
    _blinkIn -= dt;
    if (_blinkIn <= 0) {
      _blink = 0;
      _blinkIn = rnd() < 0.25 ? 0.34 : 3 + rnd() * 3.6;
    }
  }

  @override
  void draw(_Pen pen) {
    final canvas = pen.canvas;
    pen.fit('nb_shadow', _shadow);
    pen.fit('nb_ring', _ring);

    // Far huzmesi iki yana ayrılıp altta buluşur
    final scan = _scan * _deg, power = _power;
    pen.spin('fx_beam', _beam, scan, alpha: power);
    pen.spin('fx_beam', _beam, -scan, alpha: power);
    for (var i = 0; i < _starCount; i++) {
      final tw = 0.22 + 0.22 * math.sin(t * (1.1 + (i % 5) * 0.37) + i * 2.1);
      final k = _clamp01(tw + _lit[i] * 0.95);
      if (k > 0.05) pen.glint(_stars[i * 3], _stars[i * 3 + 1], _stars[i * 3 + 2] * (0.16 + 0.22 * k), k, 0, 0xCDE2FF);
    }
    // Kayan yıldız
    for (final m in _meteors) {
      final p = m.age / m.life, head = m.a + m.dir * 46 * p, al = math.sin(p * math.pi);
      final orbit = Rect.fromCircle(center: Offset.zero, radius: m.r);
      for (var j = 0; j < 12; j++) {
        final k = 1 - j / 12;
        _streak.color = Color.fromRGBO(214, 232, 255, _clamp01(0.85 * al * k * k));
        _streak.strokeWidth = 0.3 + 1.3 * k;
        canvas.drawArc(orbit, -(head - m.dir * j * 1.6) * _deg, m.dir * 1.6 * _deg, false, _streak);
      }
      pen.glow(_polarX(head, m.r), _polarY(head, m.r), 5, 0xC8E1FF, 0.85 * al);
    }
    pen.flush();

    _drawMoon(pen);

    pen.fit('nb_owl', _owl);
    pen.lightPass('nb_sweep', _sweep, t + 4.4, 7.6, 2.2, 0.5);

    // Gözler: halojen kor + göz kırpma + yatay mercek parlaması
    final bk = _blink < 0.26 ? math.sin(_blink / 0.26 * math.pi) : 0.0;
    final shine = (0.35 + 0.65 * power) * (1 - bk);
    for (var side = -1; side <= 1; side += 2) {
      pen.glow(side * _eyeX, _eyeY, 15 + 5 * power, 0xFFB046, 0.5 * shine);
      pen.glow(side * _eyeX, _eyeY, 4.6, 0xFFEBC3, 0.95 * shine);
    }
    pen.flush();
    if (bk > 0.02) {
      canvas.save();
      canvas.clipRect(Rect.fromLTRB(-30, _eyeY - _eyeR, 30, _eyeY - _eyeR + _eyeR * 2 * bk));
      pen.fit('nb_lid', _lid);
      canvas.restore();
    }
    if (shine > 0.4) {
      final len = 19 * (shine - 0.3);
      _flare.color = Color.fromRGBO(255, 255, 255, _clamp01(1.3 * (shine - 0.3)));
      for (var side = -1; side <= 1; side += 2) {
        canvas.drawImageRect(pen.art['fx_light'], const Rect.fromLTWH(129, 1, 126, 126),
            Rect.fromCenter(center: Offset(side * _eyeX, _eyeY), width: len * 2, height: 1.5), _flare);
      }
    }
    drawGlints(pen);
  }

  // Ay kadranın üzerinde saat yönünde ilerler; dolunay altta, tepeye doğru hilal
  void _drawMoon(_Pen pen) {
    final canvas = pen.canvas;
    final lap = (t / _moonLap) % 1, a = -90 - 360 * lap;
    canvas.save();
    canvas.translate(_polarX(a, 88.5), _polarY(a, 88.5));
    canvas.drawRect(const Rect.fromLTWH(-25, -25, 50, 50), _halo);
    pen.fit('nb_moon', Rect.fromCenter(center: Offset.zero, width: 88 * _lpx, height: 88 * _lpx));
    final ph = 0.5 - 0.5 * math.cos(lap * _tau);
    if (ph > 0.03) {
      final e = _moonR * math.cos(ph * math.pi * 0.64);
      const r = _moonR + 0.15;
      if (lap >= 0.5) canvas.scale(-1, 1);
      final path = Path()
        ..arcTo(const Rect.fromLTRB(-r, -r, r, r), -math.pi / 2, math.pi, true)
        ..arcTo(Rect.fromLTRB(-e.abs(), -r, e.abs(), r), math.pi / 2, e > 0 ? -math.pi : math.pi, false)
        ..close();
      canvas.drawPath(path, _phase);
    }
    canvas.restore();
  }
}

// =====================================================================
// KITALARARASI GEZGİN
// Altın eş yükselti çizgili petrol yeşili harita bandı, tepede gerçekten dönen altın kıtalı küre, altta kuzeyi
// arayan pusula. Altın motosiklet bezelin üzerinde dünya turu atar; geçtiği Paraiba durakları yanar.
// =====================================================================

class _WorldTour extends _Scene {
  static final Rect _shadow = _px(0, 0, 1024, 1024);
  static final Rect _ring = _px(102, 102, 820, 820);
  static final Rect _mount = _px(336, 4, 352, 242);
  static final Rect _ecl = _px(438, 51, 148, 154);
  static final Rect _needleBox = _px(505, 820.5, 14, 67);
  static final Rect _sweep = _px(104, 4, 816, 916);
  static final Rect _globe = _px(443.5, 60.5, 138, 137.5);
  static const Rect _trail = Rect.fromLTWH(-84, -109, 84, 48);
  static const Rect _cone = Rect.fromLTWH(10, -128, 32, 24);
  static const double _lapTime = 15; // motorun bir turu (s)
  static const double _bikeHalf = 149 / 2 * _lpx;
  static const double _globeR = 69 * _lpx;
  static const double _globeX = 0.5 * _lpx, _globeY = -382.75 * _lpx;
  static const List<double> _stops = [45, 0, -45, 225, 180, 135];

  static final Paint _air = Paint()
    ..blendMode = BlendMode.plus
    ..shader = ui.Gradient.radial(
      Offset.zero,
      19.26,
      const [Color(0x003CBEFF), Color(0x003CBEFF), Color(0x4D50CDFF), Color(0x003CAAFF)],
      const [0, 0.643, 0.886, 1],
    );

  final List<double> _lit = List<double>.filled(_stops.length, 0);
  final List<_Mote> _dust = [];
  double _a = 62, _needle = 40, _needleV = 0, _aim = 0, _aimIn = 1.5, _next = 0.3;

  @override
  void step(double dt) {
    // Motor: hafifçe hızlanıp yavaşlayan tur, saat yönünde
    _a = (_a - 360 / _lapTime * (1 + 0.35 * math.sin(t * 0.9)) * dt) % 360;
    final fade = math.exp(-dt / 2.6);
    for (var i = 0; i < _stops.length; i++) {
      if (_apart(_a, _stops[i]) < 4 && _lit[i] < 0.6) {
        glints.add(_Glint(_polarX(_stops[i], 86.1), _polarY(_stops[i], 86.1), 0.8, 8, 0.2, 0x78FFEB));
        _lit[i] = 1;
      }
      _lit[i] *= fade;
    }
    // Pusula iğnesi: sönümlü yay; ara sıra hedefi oynar, sonunda kuzeyde durur
    _aimIn -= dt;
    if (_aimIn <= 0) {
      _aimIn = 2.2 + rnd() * 2.6;
      _aim = rnd() < 0.45 ? 0 : (rnd() - 0.5) * 95;
    }
    _needleV += ((_aim - _needle) * 26 - _needleV * 2.6) * dt;
    _needle += _needleV * dt;
    // Egzoz ışıltısı
    for (final d in _dust) {
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
    _dust.removeWhere((d) => d.age >= d.life);
    if (_dust.length < 40 && rnd() < dt * 26) {
      final a = _a + 9, r = 106 + rnd() * 4;
      _dust.add(_Mote(_polarX(a, r), _polarY(a, r), _polarX(a, 5), _polarY(a, 5), 0.7 + rnd() * 0.6, 0.6 + rnd() * 0.9, 0xFFAC3E, 0));
    }
    _next -= dt;
    if (_next <= 0) {
      _next = 0.25 + rnd() * 0.45;
      final a = rnd() * 360;
      final onRing = rnd() < 0.7;
      final r = onRing ? 74.8 : 20.3, cy = onRing ? 0.0 : -97.2;
      glints.add(_Glint(_polarX(a, r), cy + _polarY(a, r), 0.5 + rnd() * 0.4, 3 + rnd() * 3, rnd(), 0xFFF6E2));
    }
  }

  @override
  void draw(_Pen pen) {
    final canvas = pen.canvas;
    pen.fit('wt_shadow', _shadow);
    pen.fit('wt_ring', _ring);
    canvas.save();
    canvas.translate(0, 86.8);
    canvas.rotate(_needle * _deg);
    canvas.translate(0, -86.8);
    pen.fit('wt_needle', _needleBox);
    canvas.restore();

    // Yanan duraklar
    for (var i = 0; i < _stops.length; i++) {
      final k = 0.12 + 0.08 * math.sin(t * 1.6 + i) + 0.8 * _lit[i];
      pen.glow(_polarX(_stops[i], 86.1), _polarY(_stops[i], 86.1), 6 + 6 * _lit[i], 0x1EF0D7, 0.6 * k);
    }
    // Motorun bezeldeki ışık izi ve egzoz tozu
    final turn = (90 - _a) % 360, rot = turn * _deg;
    pen.spin('fx_trail', _trail, rot);
    for (final d in _dust) {
      pen.glow(d.x, d.y, 0.5 + d.r * 1.1, d.rgb, 1 - d.age / d.life);
    }
    pen.flush();

    // Motor: 24 açıdan render, aradaki açı döndürülüp sonraki kareyle harmanlanır
    const step = 360 / 24;
    final k = (turn / step).floor() % 24, rest = turn - (turn / step).floor() * step, f = rest / step;
    _drawBike(pen, k, rest * _deg, 1);
    if (f > 0.03) _drawBike(pen, (k + 1) % 24, (rest - step) * _deg, f);
    pen.spin('fx_cone', _cone, rot);
    _lamp(pen, rot, 10, -116, 4.4, 0xFFF0CD, 0.9);
    _lamp(pen, rot, -11.5, -113.4, 3, 0xFF321E, 0.75);
    pen.flush();

    pen.fit('wt_mount', _mount);
    _drawGlobe(pen, 30 - t * 14);
    pen.fit('wt_ecl', _ecl);
    pen.lightPass('wt_sweep', _sweep, t + 5, 7, 2.3, 0.42);
    drawGlints(pen);
  }

  void _drawBike(_Pen pen, int i, double rot, double alpha) {
    final a = 90 - i * 15.0;
    pen.canvas.save();
    pen.canvas.rotate(rot);
    pen.cell('wt_bike', 6, 4, i, Rect.fromCircle(center: Offset(_polarX(a, 115.5), _polarY(a, 115.5)), radius: _bikeHalf), alpha: alpha);
    pen.canvas.restore();
  }

  // Motor tepedeyken x, y noktasında duran lamba; turla birlikte döner
  void _lamp(_Pen pen, double rot, double x, double y, double r, int rgb, double a) {
    final c = math.cos(rot), s = math.sin(rot);
    pen.glow(x * c - y * s, x * s + y * c, r, rgb, a);
  }

  // --- Dönen küre ---
  // Emaye deniz sabit bir render'dır. Kara maskesi, 23,4° eğik eksende dönen bir enlem-boylam ağına giydirilir ve
  // altın render ile doldurulur; kaydırılmış ikinci maske karaların gölgesini ve ışık alan kenarını verir.
  static const int _cols = 36, _rows = 18;
  static final Float32List _mesh = _buildMesh();
  static final List<int> _meshCol = [];
  static final List<int> _meshRow = [];
  final Float32List _uv = Float32List(_mesh.length);
  final Int32List _black = Int32List(_mesh.length ~/ 2)..fillRange(0, _mesh.length ~/ 2, 0xA9000000);

  static Float32List _buildMesh() {
    const tilt = 23.4 * _deg;
    final st = math.sin(tilt), ct = math.cos(tilt);
    final out = <double>[];
    for (var j = 0; j < _rows; j++) {
      for (var i = 0; i < _cols; i++) {
        final quad = <double>[];
        var front = false;
        for (var q = 0; q < 4; q++) {
          final lon = ((i + (q == 1 || q == 2 ? 1 : 0)) / _cols - 0.5) * _tau;
          final lat = (0.5 - (j + (q >= 2 ? 1 : 0)) / _rows) * math.pi;
          final px = math.cos(lat) * math.sin(lon), py = math.sin(lat), pz = math.cos(lat) * math.cos(lon);
          var x = px * ct + py * st, y = py * ct - px * st;
          if (pz > 0) {
            front = true;
          } else {
            // Arkada kalan köşeyi kürenin kenarına taşı
            final len = math.max(1e-6, math.sqrt(x * x + y * y));
            x /= len;
            y /= len;
          }
          quad.add(_globeX + x * _globeR);
          quad.add(_globeY - y * _globeR);
        }
        if (!front) continue;
        _meshCol.add(i);
        _meshRow.add(j);
        for (final q in const [0, 1, 2, 0, 2, 3]) {
          out.add(quad[q * 2]);
          out.add(quad[q * 2 + 1]);
        }
      }
    }
    return Float32List.fromList(out);
  }

  void _drawGlobe(_Pen pen, double lon) {
    final canvas = pen.canvas;
    // Maske dokusu 1,5 tur geniş (256 px önden başlar): hiçbir dilim dikişe denk gelmez
    const w = 1024 / _cols, h = 512 / _rows;
    final off = (lon + 180) / 360 * 1024;
    for (var n = 0; n < _meshCol.length; n++) {
      final u0 = 256 + ((_meshCol[n] / _cols - 0.5) * 1024 + off) % 1024, v0 = _meshRow[n] * h;
      final b = n * 12;
      _uv[b] = u0;
      _uv[b + 1] = v0;
      _uv[b + 2] = u0 + w;
      _uv[b + 3] = v0;
      _uv[b + 4] = u0 + w;
      _uv[b + 5] = v0 + h;
      _uv[b + 6] = u0;
      _uv[b + 7] = v0;
      _uv[b + 8] = u0 + w;
      _uv[b + 9] = v0 + h;
      _uv[b + 10] = u0;
      _uv[b + 11] = v0 + h;
    }
    final land = ui.Vertices.raw(ui.VertexMode.triangles, _mesh, textureCoordinates: _uv);
    final shade = ui.Vertices.raw(ui.VertexMode.triangles, _mesh, textureCoordinates: _uv, colors: _black);
    final mask = Paint()..shader = pen.art.landShader;
    final cut = Paint()
      ..shader = pen.art.landShader
      ..blendMode = BlendMode.dstOut;
    final gold = Paint()
      ..blendMode = BlendMode.srcIn
      ..filterQuality = FilterQuality.low;
    final img = pen.art['wt_globe'];
    final goldSrc = Rect.fromLTWH(img.width / 2 + 0.5, 0.5, img.width / 2 - 1, img.height - 1.0);
    final bounds = _globe.inflate(1);
    const sx = 0.035 * _globeR, sy = 0.045 * _globeR;

    pen.cell('wt_globe', 2, 1, 0, _globe);
    canvas.save();
    canvas.clipPath(Path()..addOval(Rect.fromCircle(center: const Offset(_globeX, _globeY), radius: _globeR - 0.25)));
    // karanın denize düşen gölgesi
    canvas.save();
    canvas.translate(sx, sy);
    canvas.drawVertices(shade, BlendMode.modulate, mask);
    canvas.restore();
    // altın kara
    canvas.saveLayer(bounds, Paint());
    canvas.drawVertices(land, BlendMode.modulate, mask);
    canvas.drawImageRect(img, goldSrc, _globe, gold);
    canvas.restore();
    // ışık alan kıyı kenarı
    canvas.saveLayer(
        bounds,
        Paint()
          ..blendMode = BlendMode.plus
          ..color = const Color(0xB4FFFFFF));
    canvas.drawVertices(land, BlendMode.modulate, mask);
    canvas.save();
    canvas.translate(sx, sy);
    canvas.drawVertices(land, BlendMode.modulate, cut);
    canvas.restore();
    canvas.drawImageRect(img, goldSrc, _globe, gold);
    canvas.restore();
    canvas.restore();
    land.dispose();
    shade.dispose();

    // atmosfer: kürenin kenarında ince mavi ışık
    canvas.save();
    canvas.translate(0, -97.2);
    canvas.drawRect(const Rect.fromLTWH(-20, -20, 40, 40), _air);
    canvas.restore();
  }
}

// =====================================================================
// KARDEŞLİK BAĞI
// Üç sürücü, tek yol: sarı, rose ve pırlantalı beyaz altın kordonlar birbirine örülür. Kordonlardan yükselen
// ışıklar kalp kesim yakutta buluşur; yakut her buluşmada iki vuruşla atar.
// =====================================================================

class _Brotherhood extends _Scene {
  static final Rect _shadow = _px(0, 0, 1024, 1024);
  static final Rect _ring = _px(105, 105, 815, 814);
  static final Rect _top = _px(101, 45, 822, 846);
  static final Rect _heart = _px(453, 75, 117.5, 106.5);
  static const Rect _rotor = Rect.fromLTWH(-379 * _lpx, -379 * _lpx, 758 * _lpx, 758 * _lpx);
  static const double _heartY = -97.6;
  static const int _braids = 14; // örgü periyodu
  static const double _beatTime = 1.9; // s
  static const List<double> _nodes = [30, 0, -30, 210, 180, 150];
  static const List<int> _colors = [0xFFC460, 0xFF9678, 0xE1EEFF];
  static final Path _outline = _buildOutline();

  static Path _buildOutline() {
    final p = Path();
    for (var i = 0; i <= 90; i++) {
      final q = i / 90 * _tau, s = math.sin(q);
      final x = 16 * s * s * s / 16.5;
      final y = -((13 * math.cos(q) - 5 * math.cos(2 * q) - 2 * math.cos(3 * q) - math.cos(4 * q)) / 16.5 + 0.08);
      if (i == 0) {
        p.moveTo(x, y);
      } else {
        p.lineTo(x, y);
      }
    }
    p.close();
    return p;
  }

  final List<_Mote> _motes = [];
  final Paint _pulse = Paint()
    ..blendMode = BlendMode.plus
    ..style = PaintingStyle.stroke;
  double _theta = 0, _next = 0.2;

  // Çift vuruş (lub-dub) zarfı
  double get _beat {
    final u = t % _beatTime;
    return _bell((u - 0.12) / 0.07) + 0.65 * _bell((u - 0.40) / 0.085);
  }

  @override
  void step(double dt) {
    _theta = (_theta + (4 + 9 * _beat) * dt) % 3600;
    for (final m in _motes) {
      m.age += dt;
      m.y += m.vy * dt;
      m.x += math.sin(m.ph + m.age * 2) * 3 * dt;
    }
    _motes.removeWhere((m) => m.age >= m.life);
    if (_motes.length < 34 && rnd() < dt * 9) {
      _motes.add(_Mote((rnd() - 0.5) * 44, -98 + (rnd() - 0.5) * 16, 0, -(5 + rnd() * 9), 1.2 + rnd(), 0.6 + rnd() * 0.9, 0xFF7878, rnd() * 6));
    }
    _next -= dt;
    if (_next <= 0) {
      _next = 0.16 + rnd() * 0.32;
      final pick = rnd(), a = rnd() * 360;
      double x, y;
      if (pick < 0.8) {
        final r = pick < 0.45 ? 74.2 : 80 + rnd() * 13;
        x = _polarX(a, r);
        y = _polarY(a, r);
      } else {
        x = (rnd() - 0.5) * 34;
        y = _heartY - 6 + (rnd() - 0.5) * 26;
      }
      glints.add(_Glint(x, y, 0.45 + rnd() * 0.4, 3 + rnd() * 3.4, rnd(), 0xFFF4EE));
    }
  }

  @override
  void draw(_Pen pen) {
    final canvas = pen.canvas;
    final beat = _beat;
    // Işık süpürmesi yalnızca mücevherin üstüne düşsün diye o sırada katmanlar ayrı bir yüzeyde birleşir
    final sweep = ((t + 3) % 6.4) / 1.7;
    if (sweep < 1) canvas.saveLayer(_full, Paint());
    pen.fit('kb_shadow', _shadow);
    pen.fit('kb_ring', _ring);
    pen.turn('kb_rotor', 4, 3, 360 / _braids / 12, _theta, _rotor);

    // Üç renkte ışık, kordonların kıvrımını izleyerek alttan kalbe yükselir ve vuruş anında varır
    final u = (t % (_beatTime * 2)) / (_beatTime * 2);
    for (var j = 0; j < 3; j++) {
      for (var side = -1; side <= 1; side += 2) {
        for (var q = 0; q < 11; q++) {
          final p = u - q * 0.0075;
          if (p < 0) break;
          final ang = -90 + side * 172 * _ease(p);
          final ph = _braids * (ang - _theta) * _deg + j * _tau / 3;
          final r = 86.2 + 6.6 * math.sin(ph);
          final k = (1 - q / 11) * _clamp01(u * 9) * (0.55 + 0.45 * math.sin(2 * ph));
          pen.glow(_polarX(ang, r), _polarY(ang, r), q == 0 ? 7 : 4.4 * (1 - q / 14), _colors[j], 0.62 * k);
        }
      }
    }
    pen.flush();
    pen.fit('kb_top', _top);
    if (sweep < 1) {
      final x = -190 + 380 * sweep;
      canvas.drawRect(
        _full,
        Paint()
          ..blendMode = BlendMode.srcATop
          ..shader = ui.Gradient.linear(
            Offset(x - 40, -130),
            Offset(x + 40, 130),
            const [Color(0x00FFECC8), Color(0x20FFECC8), Color(0x62FFECC8), Color(0x20FFECC8), Color(0x00FFECC8)],
            const [0, 0.42, 0.5, 0.58, 1],
          ),
      );
      canvas.restore();
    }

    // Yan yakutlar ışık geçerken yanar
    final front = 172 * _ease(u);
    for (final n in _nodes) {
      final k = 0.15 + 0.85 * _bell((_apart(n, -90) - front) / 11);
      pen.glow(_polarX(n, 99), _polarY(n, 99), 6.5 + 3 * k, 0xFF2846, 0.62 * k);
    }
    pen.flush();

    // Yakut kalp
    final sc = 1 + 0.055 * beat;
    canvas.save();
    canvas.translate(0, _heartY);
    canvas.scale(sc, sc);
    canvas.translate(0, -_heartY);
    pen.fit('kb_heart', _heart);
    pen.fit('kb_heart', _heart, alpha: 0.1 + 0.34 * beat, light: true);
    canvas.restore();
    pen.glow(0, _heartY, 32, 0xFF0E30, 0.1 + 0.2 * beat);

    // Vuruşla yayılan kalp halkaları
    for (final start in const [0.12, 0.40]) {
      final w = (t % _beatTime - start) / 0.95;
      if (w <= 0 || w >= 1) continue;
      final r = 21 + 13 * w;
      canvas.save();
      canvas.translate(0, _heartY);
      canvas.scale(r, r);
      _pulse.color = Color.fromRGBO(255, 70, 100, _clamp01(0.5 * _pow(1 - w, 1.6)));
      _pulse.strokeWidth = (1.6 - w) / r;
      canvas.drawPath(_outline, _pulse);
      canvas.restore();
    }
    for (final m in _motes) {
      pen.glow(m.x, m.y, m.r * 2.4, m.rgb, 0.45 * math.sin(m.age / m.life * math.pi));
    }
    drawGlints(pen);
  }
}

// =====================================================================
// APEX KOLEKSİYONERİ
// Mor emaye üzerinde, her biri farklı kesimde on dört renkli taş. Taşlar tek tek toplanır, ışıkları tepedeki
// kanarya elmasa uçar; koleksiyon tamamlanınca yıldız patlar ve altın kupa parlar.
// =====================================================================

class _ApexCollector extends _Scene {
  static final Rect _shadow = _px(0, 0, 1024, 1024);
  static final Rect _ring = _px(47, 81, 930, 862);
  static final Rect _star = _px(441, 57, 141, 141);
  static const Rect _rays = Rect.fromLTWH(-126.5 * _lpx, -126.5 * _lpx, 253 * _lpx, 253 * _lpx);
  static const double _starY = -97.5;
  static const List<int> _gems = [
    0xFF1E3C, 0xFF4A18, 0xFF8C14, 0xFFB01E, 0xFFD632, 0xAAF028, 0x1EE15A, //
    0x14F0C8, 0x32BEFF, 0x285AFF, 0x3C46FF, 0x7846FF, 0xBE3CFF, 0xFF32A0, //
  ];
  static const double _pickTime = 0.5; // taş başına (s)
  static final double _cycle = _gems.length * _pickTime + 3.2;

  static double _angle(int i) => 90 - 22.5 * (i < 7 ? i + 1 : i + 2);

  final List<double> _on = List<double>.filled(_gems.length, 0);
  final List<_Mote> _shards = [];
  double _spin = 0, _burst = 0, _next = 0.2;
  int _index = -1;

  @override
  void step(double dt) {
    final i = math.min(_gems.length, (t % _cycle / _pickTime).floor());
    _spin = (_spin + (7 + 60 * _burst) * dt) % 3600;
    for (final p in _shards) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.5 * dt;
      p.vy = p.vy * (1 - 1.5 * dt) + 22 * dt;
    }
    _shards.removeWhere((p) => p.age >= p.life);
    if (i != _index) {
      _index = i;
      if (i < _gems.length) {
        _on[i] = 1;
        glints.add(_Glint(_polarX(_angle(i), 86.8), _polarY(_angle(i), 86.8), 0.7, 9, 0.3, _whiten(_gems[i], 0.5)));
      } else {
        // Koleksiyon tamam: tepe yıldızından tüm renklerde ışık saçılır
        _burst = 1;
        for (var q = 0; q < 56; q++) {
          final a = rnd() * 360, sp = 24 + rnd() * 62;
          _shards.add(_Mote(_polarX(a, 12), _starY + _polarY(a, 12), _polarX(a, sp), _polarY(a, sp), 0.9 + rnd() * 0.9, 0.8 + rnd() * 1.1, _gems[q % 14], 0));
        }
      }
    }
    _burst *= math.exp(-dt / 0.75);
    // Toplanan taşlar koleksiyon tamamlanana kadar yanık kalır
    final hold = math.exp(-dt / 0.6), fade = math.exp(-dt / 0.9);
    for (var q = 0; q < _on.length; q++) {
      _on[q] = q <= i && i < _gems.length ? math.max(0.45, _on[q] * hold) : _on[q] * fade;
    }
    _next -= dt;
    if (_next <= 0) {
      _next = 0.14 + rnd() * 0.3;
      final pick = rnd();
      final a = pick < 0.4 || pick >= 0.75 ? rnd() * 360 : 90 - 22.5 * ((rnd() * 16).floor() + 0.5);
      final r = pick < 0.4 ? 74.1 : (pick < 0.75 ? 86.8 : 13.2), cy = pick < 0.75 ? 0.0 : _starY;
      glints.add(_Glint(_polarX(a, r), cy + _polarY(a, r), 0.45 + rnd() * 0.4, 3 + rnd() * 3.4, rnd(), 0xFFF8EB));
    }
  }

  @override
  void draw(_Pen pen) {
    final canvas = pen.canvas;
    // Vitrin ışığı ağır ağır gidip gelir: 5 ışık açısından render edilmiş hâller birbirine geçer
    final pos = 2 + 1.999 * math.sin(t * 0.75);
    final k = math.min(3, pos.floor()), f = pos - k;
    pen.fit('ak_shadow', _shadow);
    pen.fit('ak_ring$k', _ring);
    pen.fit('ak_ring${k + 1}', _ring, alpha: f);

    // Yıldızın arkasındaki ışık ve dönen ışınlar
    pen.glow(0, _starY, 32, 0xFFCE5A, 0.16 + 0.6 * _burst);
    pen.flush();
    canvas.save();
    canvas.translate(0, _starY);
    canvas.scale(1 + 0.07 * _burst, 1 + 0.07 * _burst);
    pen.turn('ak_rays', 4, 3, 3.75, _spin, _rays);
    canvas.restore();
    pen.cell('ak_star', 5, 1, k, _star);
    pen.cell('ak_star', 5, 1, k + 1, _star, alpha: f);

    for (var i = 0; i < _gems.length; i++) {
      final on = _clamp01(_on[i] + 0.7 * _burst);
      if (on > 0.02) pen.glow(_polarX(_angle(i), 86.8), _polarY(_angle(i), 86.8), 9.5 + 5 * on, _gems[i], 0.62 * on);
    }
    // Toplanan ışık, dış kenarın üzerinden kavis çizerek yıldıza uçar
    final u = t % _cycle;
    for (var i = 0; i < _gems.length; i++) {
      final p = (u - i * _pickTime - 0.08) / 0.85;
      if (p <= 0 || p >= 1.12) continue;
      final from = _angle(i), d = i < 7 ? 90 - from : -(from + 270);
      for (var q = 0; q < 20; q++) {
        final pp = p - q * 0.0105;
        if (pp <= 0 || pp >= 1) continue;
        final e = _ease(pp), a = from + d * e, r = 86.8 + 10.7 * e + 15 * math.sin(pp * math.pi);
        pen.glow(_polarX(a, r), _polarY(a, r), q == 0 ? 6.4 : 4.4 * (1 - q / 24), q == 0 ? _whiten(_gems[i], 0.35) : _gems[i], (q == 0 ? 0.95 : 0.5) * (1 - q / 20));
      }
      if (p > 0.92) pen.glow(0, _starY, 20, _gems[i], 0.5 * (1 - (p - 1.02).abs() / 0.1));
    }
    if (_burst > 0.02) {
      pen.glint(0, _starY, 20 * _burst, _burst, t * 0.4, 0xFFECAA);
      pen.glow(0, 88, 22, 0xFFCE64, 0.55 * _burst);
      pen.glint(7.5, 80.6, 7 * _burst, _burst, 0.3, 0xFFF0C8);
    }
    for (final p in _shards) {
      // tuval kenarında yumuşakça söner
      final edge = _clamp01((126 - math.max(p.x.abs(), p.y.abs())) / 14);
      pen.glow(p.x, p.y, p.r * 2.6, p.rgb, 0.85 * (1 - p.age / p.life) * edge);
    }
    drawGlints(pen);
  }
}
