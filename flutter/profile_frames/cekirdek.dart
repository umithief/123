// Çerçevelerin ortak çalışma zamanı: sahne, görsel deposu, piksel boyutunda saklanan katmanlar, dönen parça,
// ışık geçişi, tema boyası ve parıltı yardımcıları. Görseller 1024 px'lik Blender karelerinden kırpılmıştır.

// ignore_for_file: constant_identifier_names, non_constant_identifier_names

import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart' show BlendMode, Rect, StrokeCap;
import 'package:flutter/services.dart';

import 'kutular.dart';
import 'tuval.dart';

export 'kutular.dart';
export 'tuval.dart';

// --- SAYILAR VE RENKLER ---

const double TAU = math.pi * 2;
const double DEG = math.pi / 180;
const double LUX_N = 1024;
const double LPX = 260 / 1024; // Blender pikseli → çerçeve birimi
const RGB WHITE = [255, 255, 255];
const List<double> FULL = [-130, -130, 260, 260];

double clamp(double v, [double a = 0, double b = 1]) => v < a ? a : (v > b ? b : v);
double lerp(double a, double b, double k) => a + (b - a) * k;
double max2(double a, double b) => a > b ? a : b;
double min2(double a, double b) => a < b ? a : b;
double hypot(double a, [double b = 0]) => math.sqrt(a * a + b * b);
double pow2(double a, double b) => math.pow(a, b).toDouble();
double orElse(double a, double b) => a != 0 && !a.isNaN ? a : b;
double ease(double k) => k * k * (3 - 2 * k);

RGB mix(RGB a, RGB b, double k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
int _byte(double v) => v <= 0 ? 0 : (v >= 255 ? 255 : v.toInt());
int rgbaOf(double r, double g, double b, double a) => (_byte(a * 255 + .5) << 24) | (_byte(r) << 16) | (_byte(g) << 8) | _byte(b);
int rgba(RGB c, double a) => rgbaOf(c[0], c[1], c[2], a);

/// `rgba(mix(a, b, k), al)` ile aynı; ara renk nesnesi oluşturmaz.
int rgbaMix(RGB a, RGB b, double k, double al) => rgbaOf(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, al);

/// CSS hsl(): h derece, s ve l yüzde.
int hslColor(double h, double s, double l, [double a = 1]) {
  final hh = (h % 360) / 30, ss = s / 100, ll = l / 100, k = ss * min2(ll, 1 - ll);
  double f(double n) {
    final q = (n + hh) % 12;
    return 255 * (ll - k * max2(-1, min2(min2(q - 3, 9 - q), 1)));
  }

  return rgbaOf(f(0) + .5, f(8) + .5, f(4) + .5, a);
}

/// Sayıyı yazıya çevirir; tam sayılarda ondalık yazılmaz.
String str(num v) => v == v.roundToDouble() ? v.round().toString() : v.toString();
String trUpper(String s) => s.replaceAll('i', 'İ').replaceAll('ı', 'I').toUpperCase();

/// 32 bit çarpma (tarayıcıda da aynı sonucu verir).
int imul(int a, int b) {
  a &= 0xffffffff;
  b &= 0xffffffff;
  return ((a & 0xffff) * b + ((((a >>> 16) * b) & 0xffff) << 16)) & 0xffffffff;
}

/// Tohumlu rastgele sayı üreteci: aynı çerçeve her açılışta aynı düzenle başlar.
double Function() mulberry32(int seed) {
  var s = seed & 0xffffffff;
  return () {
    s = (s + 0x6d2b79f5) & 0xffffffff;
    var x = imul(s ^ (s >>> 15), 1 | s);
    x = ((x + imul(x ^ (x >>> 7), 61 | x)) & 0xffffffff) ^ x;
    return ((x ^ (x >>> 14)) & 0xffffffff) / 4294967296;
  };
}

// --- SAHNE ---

/// Çizim ortamı: süre, tema rengi ve ilerleme verisi.
class Env {
  Env(this.rnd);

  Ctx ctx = Ctx(0, 0);
  double t = 0, dt = 0;
  RGB accent = const [242, 166, 25];
  double Function() rnd;

  /// İlerleme gösteren çerçeveler kullanır (ör. katılan arkadaş sayısı).
  double level = 10;

  /// `level`, `label`: verilmediyse anahtar yoktur.
  Map<String, String> data = const {};
}

/// Bir çerçevenin tanımı: başlangıç durumu, ilerletme ve çizim.
class FrameDef<S> {
  const FrameDef({required this.init, required this.step, required this.draw});

  final S Function(Env env) init;
  final void Function(S s, Env env) step;
  final void Function(S s, Env env) draw;

  (void Function(), void Function()) start(Env env) {
    final s = init(env);
    return (() => step(s, env), () => draw(s, env));
  }
}

class _Cached {
  Layer? layer;
  String key = '';
  double w = 0, a = 0, b = 0, e = 0, f = 0;
}

/// Ekrandaki tek bir çerçeve; [Scene] ile çizilir ya da ekran kartında hesaplanır (golge.dart).
abstract class FrameScene {
  Env get env;
  void advance(double dt);

  /// [px]: çizim alanının piksel genişliği.
  void paint(ui.Canvas canvas, double px);
  void request(Iterable<String> names, double px);

  /// Saklanan katmanları bırakır; sonraki karede yeniden çizilirler.
  void drop();
  void dispose();
}

/// Durumu, kullandığı görseller ve sakladığı katmanlarla çizilen çerçeve.
class Scene implements FrameScene {
  Scene(FrameDef<dynamic> def, int seed, this.onAsset) : env = Env(mulberry32(seed)) {
    final (step, draw) = def.start(env);
    _step = step;
    _draw = draw;
  }

  @override
  final Env env;

  /// Yeni bir görsel hazır olduğunda çağrılır.
  final VoidCallback onAsset;
  late final void Function() _step, _draw;
  final Map<String, _Use> _art = {};
  final Map<String, _Cached> _layers = {};
  final Map<String, Spin> _spins = {};
  double _need = 1;
  bool disposed = false;

  static Scene? _now;

  @override
  void advance(double dt) {
    env.dt = dt;
    env.t += dt;
    _now = this;
    _step();
    _now = null;
  }

  @override
  void paint(ui.Canvas canvas, double px) {
    if (disposed) return;
    final need = _scaleFor(px);
    if (need != _need) {
      _need = need;
      for (final u in _art.values) {
        u.want(need);
      }
    }
    final ctx = env.ctx, k = px / 260;
    ctx.begin(canvas, px, px);
    ctx.setTransform(k, 0, 0, k, px / 2, px / 2);
    _now = this;
    try {
      _draw();
    } finally {
      _now = null;
      while (ctx.depth > 0) {
        ctx.restore();
      }
      ctx.flush();
    }
  }

  /// İstenmiş görsellerin adları.
  Iterable<String> get artNames => _art.keys;
  bool get artReady => _art.values.every((u) => u.art != null);

  /// Görselleri şimdiden ister; ilk karede hepsi aynı anda yüklenmeye başlar.
  @override
  void request(Iterable<String> names, double px) {
    _need = _scaleFor(px);
    for (final n in names) {
      _get(n);
    }
  }

  Art? _get(String name) => (_art[name] ??= _Use(name, this)..want(_need)).art;

  @override
  void drop() {
    for (final c in _layers.values) {
      c.layer?.dispose();
    }
    _layers.clear();
    for (final s in _spins.values) {
      s.dispose();
    }
    _spins.clear();
  }

  @override
  void dispose() {
    if (disposed) return;
    disposed = true;
    drop();
    for (final u in _art.values) {
      u.release();
    }
    _art.clear();
  }
}

// --- GÖRSEL DEPOSU ---

/// Görsel dosyasını okuyan işlev. Çerçeveleri sunucudan indirmek için değiştirilebilir.
Future<ByteData> Function(String name) loadFrameAsset = (name) => rootBundle.load('$frameAssetRoot$name.webp');
String frameAssetRoot = 'assets/frames3d/';

class Art extends Img {
  Art(this.px, this.width, this.height);

  @override
  final ui.Image px;
  @override
  final double width, height;
}

// Görseller gereken en küçük boyda çözülür: aynı netlik, çok daha az bellek
const List<double> _scales = [.125, .1875, .25, .375, .5, .75, 1];
double _scaleFor(double px) {
  for (final s in _scales) {
    if (s >= px / LUX_N - .01) return s;
  }
  return 1;
}

class _Entry {
  _Entry(this.key);

  final String key;
  final Set<_Use> users = {};
  Art? art;
  int bytes = 0;
  Future<void> loading = Future<void>.value();
}

class _Store {
  static final Map<String, _Entry> _all = {};
  static final Map<String, _Entry> _idle = {}; // kullanımdan yeni kalkanlar; listede kaydırırken yeniden yüklenmesin
  static int _idleBytes = 0;

  static _Entry take(String name, double scale) {
    final key = '$name@$scale';
    final idle = _idle.remove(key);
    if (idle != null) {
      _idleBytes -= idle.bytes;
      return _all[key] = idle;
    }
    final known = _all[key];
    if (known != null) return known;
    final e = _all[key] = _Entry(key);
    unawaited(e.loading = _load(e, name, scale));
    return e;
  }

  static Future<void> warm(String name, double scale) async {
    final e = take(name, scale);
    await e.loading;
    give(e);
  }

  static Future<void> _load(_Entry e, String name, double scale) async {
    try {
      final data = await loadFrameAsset(name);
      final buf = await ui.ImmutableBuffer.fromUint8List(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes));
      final desc = await ui.ImageDescriptor.encoded(buf);
      final w = desc.width, h = desc.height;
      final codec = await desc.instantiateCodec(targetWidth: math.max(1, (w * scale).round()), targetHeight: math.max(1, (h * scale).round()));
      final image = (await codec.getNextFrame()).image;
      codec.dispose();
      desc.dispose();
      buf.dispose();
      if (_all[e.key] != e) {
        image.dispose();
        return;
      }
      e.art = Art(image, w.toDouble(), h.toDouble());
      e.bytes = image.width * image.height * 4;
      for (final u in [...e.users]) {
        u._arrived(e);
      }
    } catch (error, stack) {
      if (_all[e.key] == e) _all.remove(e.key);
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: error,
          stack: stack,
          library: 'profil çerçeveleri',
          context: ErrorDescription('$name görseli yüklenirken (assets/frames3d/ pubspec.yaml\'da mı?)'),
        ),
      );
    }
  }

  static void give(_Entry e) {
    if (e.users.isNotEmpty || _all[e.key] != e) return;
    _all.remove(e.key);
    if (e.art == null) return; // yüklenmesi bitmeden bırakıldı
    _idle[e.key] = e;
    _idleBytes += e.bytes;
    while (_idleBytes > 48 << 20 && _idle.isNotEmpty) {
      final old = _idle.remove(_idle.keys.first)!;
      _idleBytes -= old.bytes;
      old.art!.px.dispose();
    }
  }
}

// Bir sahnenin tek bir görsele bağı; boyut değişince yenisi gelene kadar eskisi kullanılır
class _Use {
  _Use(this.name, this.scene);

  final String name;
  final Scene scene;
  _Entry? _cur, _next;

  Art? get art => _cur?.art;

  void want(double scale) {
    final key = '$name@$scale';
    if ((_next ?? _cur)?.key == key) return;
    final skipped = _next;
    _next = null;
    if (_cur?.key != key) {
      final e = _Store.take(name, scale)..users.add(this);
      _next = e;
      if (e.art != null) _swap();
    }
    if (skipped != null) _leave(skipped);
  }

  void _swap() {
    final old = _cur;
    _cur = _next;
    _next = null;
    if (old != null) _leave(old);
  }

  void _arrived(_Entry e) {
    if (_next != e) return;
    final resized = _cur != null;
    _swap();
    if (resized) scene.drop();
    scene.onAsset();
  }

  void _leave(_Entry e) {
    e.users.remove(this);
    _Store.give(e);
  }

  void release() {
    final a = _cur, b = _next;
    _cur = _next = null;
    if (a != null) _leave(a);
    if (b != null) _leave(b);
  }
}

/// Görselleri önceden çözer ve bir süre bellekte tutar.
Future<void> preloadFrameArt(Iterable<String> names, double px) => Future.wait([for (final n in names) _Store.warm(n, _scaleFor(px))]).then((_) {});

/// Görsel; henüz yüklenmediyse null döner (çerçeve yüklenince kendiliğinden belirir).
Art? image(String name) => Scene._now!._get(name);

bool allReady(List<String> names) {
  var ok = true;
  for (final n in names) {
    if (image(n) == null) ok = false;
  }
  return ok;
}

// --- KATMANLAR ---

(double, double) lu(double x, double y) => ((x - LUX_N / 2) * LPX, (y - LUX_N / 2) * LPX);

/// Piksel kutusunu birim kutusuna çevirir.
List<double> unitBox(List<double> b) => [(b[0] - LUX_N / 2) * LPX, (b[1] - LUX_N / 2) * LPX, b[2] * LPX, b[3] * LPX];

/// Sabit çizimi piksel boyutunda bir kez hazırlar; [key] ya da boyut değişene kadar aynı görsel kullanılır.
Layer cachedLayer(String name, String key, Ctx ctx, void Function(Ctx g) paint) {
  final c = Scene._now!._layers[name] ??= _Cached();
  final known = c.layer;
  if (known != null && c.key == key && c.w == ctx.width && c.a == ctx.a && c.b == ctx.b && c.e == ctx.e && c.f == ctx.f) return known;
  final g = Ctx.offscreen(ctx.width.toInt(), ctx.height.toInt())..setTransform(ctx.a, ctx.b, ctx.c, ctx.d, ctx.e, ctx.f);
  paint(g);
  final layer = g.finish();
  known?.dispose();
  c
    ..layer = layer
    ..key = key
    ..w = ctx.width
    ..a = ctx.a
    ..b = ctx.b
    ..e = ctx.e
    ..f = ctx.f;
  return layer;
}

/// Katmanın yalnızca [box] bölümünü yerine çizer; [ang] verilirse [pivot] çevresinde döndürür.
void drawLayer(Ctx ctx, Img c, List<double> box, [(double, double)? pivot, double ang = 0, double dx = 0, double dy = 0]) {
  final k = ctx.unit, e = ctx.e, f = ctx.f;
  const pad = 3.0;
  final x0 = max2(0, (e + box[0] * k).floorToDouble() - pad), y0 = max2(0, (f + box[1] * k).floorToDouble() - pad);
  final x1 = min2(c.width, (e + (box[0] + box[2]) * k).ceilToDouble() + pad), y1 = min2(c.height, (f + (box[1] + box[3]) * k).ceilToDouble() + pad);
  if (x1 <= x0 || y1 <= y0) return;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, dx * k, dy * k);
  if (pivot != null && ang != 0) {
    final px = e + pivot.$1 * k, py = f + pivot.$2 * k;
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.translate(-px, -py);
  }
  ctx.drawImage(c, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}

/// Kırpılmış görseli Blender karesindeki kutusuna çizer (kutu 1024 uzayında).
void drawFit(Ctx ctx, Img img, List<double> b) => ctx.drawImage(img, (b[0] - LUX_N / 2) * LPX, (b[1] - LUX_N / 2) * LPX, b[2] * LPX, b[3] * LPX);

bool bigEnough(Ctx ctx) => ctx.unit * 260 > 190;

void bloom(Ctx ctx, double x, double y, double r, RGB c, double a) => ctx.bloom(x, y, r, c, a);
void annulus(Ctx ctx, double r0, double r1) => ctx.ring(r0, r1);
void ringPath(Ctx ctx, double r0, double r1) => ctx.ring(r0, r1);

/// Dört kollu yıldız parıltısı (pırlanta ışıltısı).
void glint4(Ctx ctx, double x, double y, double s, double a, double rot, [RGB tint = WHITE]) {
  if (a <= .01) return;
  ctx.bloom(x, y, s * .8, tint, .5 * a);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = rgbaMix(tint, WHITE, .6, a);
  ctx.beginPath();
  for (var i = 0; i < 4; i++) {
    final len = s * (i < 2 ? 2.4 : 1.1), w = s * (i < 2 ? .09 : .07), r = i * math.pi / 2 + (i < 2 ? 0 : math.pi / 4), c = math.cos(r), n = math.sin(r);
    ctx.moveTo(-len * c, -len * n);
    ctx.lineTo(w * n, -w * c);
    ctx.lineTo(len * c, len * n);
    ctx.lineTo(-w * n, w * c);
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

/// Görseli [c] ile çarpar (emaye, eloksal); [keep] parlamaların bir kısmını geri ekler.
Tinted multiplied(String key, Img img, RGB c, [Object? clip, double keep = 0, double white = .1]) {
  final m = mix(c, WHITE, white);
  if (keep <= 0) return Tinted(img, ui.ColorFilter.mode(ui.Color(rgba(m, 1)), BlendMode.modulate));
  return Tinted(img, ui.ColorFilter.matrix([m[0] / 255 + keep, 0, 0, 0, 0, 0, m[1] / 255 + keep, 0, 0, 0, 0, 0, m[2] / 255 + keep, 0, 0, 0, 0, 0, 1, 0]));
}

/// Işık katmanını (siyah zeminde render edilmiş, nötr) doygun bir ışık rengine boyar.
Tinted lightTint(String key, Img img, RGB c) {
  final m = max2(max2(c[0], c[1]), max2(c[2], 1));
  return multiplied(key, img, [for (final v in c) 255 * pow2(v / m, 1.45)], null, 0, 0);
}

/// Işık tam tepedeyken düz yüzeylerin beyaza kaçmasını önleyen, kare başına katsayılı ışık geçişi.
void drawLightPass(Ctx ctx, Img img, SweepSheet S, double pos, double a) {
  if (a <= .01) return;
  final b = S.b, k = pos.floor(), f = pos - k;
  ctx.save();
  ctx.blend = BlendMode.plus;
  final al0 = ctx.globalAlpha;
  for (var j = 0; j < 2; j++) {
    final i = k + j, al = a * (j == 0 ? 1 - f : f);
    if (al <= .01 || i < 0 || i >= S.n) continue;
    ctx.globalAlpha = al0 * al * S.g[i];
    ctx.drawImage(img, (i % 4) * S.w, (i ~/ 4) * S.h, S.w, S.h, (b[0] - LUX_N / 2) * LPX, (b[1] - LUX_N / 2) * LPX, b[2] * LPX, b[3] * LPX);
  }
  ctx.restore();
}

/// [every] saniyede bir, [dur] saniye süren ışık geçişi.
void lightPass(Ctx ctx, Img? img, SweepSheet S, double t, double every, double dur, double a) {
  final u = (t % every) / dur;
  if (img != null && u < 1) drawLightPass(ctx, img, S, u * (S.n - 1), a * pow2(math.sin(u * math.pi), .6));
}

class JewelGlint {
  JewelGlint({required this.x, required this.y, required this.age, required this.life, required this.size, required this.rot, required this.c});
  double x, y, age, life, size, rot;
  RGB c;
}

List<JewelGlint> ageGlints(List<JewelGlint> list, double dt, [int max = 26]) {
  for (final g in list) {
    g.age += dt;
  }
  list.removeWhere((g) => g.age >= g.life);
  if (list.length > max) list.removeRange(0, list.length - max);
  return list;
}

void drawGlints(Ctx ctx, List<JewelGlint> list) {
  for (final g in list) {
    final k = math.sin((g.age / g.life) * math.pi);
    glint4(ctx, g.x, g.y, g.size * (.6 + .4 * k), k, g.rot + g.age * .6, g.c);
  }
}

/// Maskenin altındaki nötr parçayı tema rengine boyar (eloksal, emaye). [c] renk ya da geçiş üreten işlevdir;
/// [deep] candy boya: gölgeler doygunlaşır, yalnızca en parlak yansımalar beyaza döner.
void tintOver(Ctx g, Img img, List<double> b, Img mask, List<double> mb, Object c, [double keep = .2, double deep = 0]) {
  g.saveLayer(blend: g.blend, alpha: g.globalAlpha);
  drawFit(g, img, b);
  g.blend = BlendMode.multiply;
  if (deep > 0) drawFit(g, img, b);
  g.fillStyle = c is RGB ? rgbaMix(c, WHITE, .1, 1) : (c as Grad Function(Ctx))(g);
  g.fillRect(-130, -130, 260, 260);
  if (keep > 0) {
    g.blend = BlendMode.plus;
    g.globalAlpha = keep;
    drawFit(g, img, b);
    g.globalAlpha = 1;
  }
  if (deep > 0) {
    g.saveLayer(blend: BlendMode.plus, alpha: deep);
    drawFit(g, img, b);
    g.blend = BlendMode.multiply;
    for (var i = 0; i < 5; i++) {
      drawFit(g, img, b);
    }
    g.restore();
  }
  g.saveLayer(blend: BlendMode.dstIn);
  drawFit(g, mask, mb);
  g.restore();
  g.restore();
}

// --- DÖNEN PARÇA ---

/// Açı tablosu: her hücre ayrı görseldir ve tema rengine bir kez boyanır; hareket bulanıklığı arka planda hazırlanır.
class Spin {
  Spin(this._img, this.S, this.cell, this._key, this._tint);

  final Img _img;
  final SpinSheet S;
  final int cell;
  final String _key;
  final ({Img mask, List<double> box, RGB c, double keep})? _tint;
  late final List<Layer?> _sharp = List.filled(S.frames, null), _soft = List.filled(S.frames, null);
  int _done = 0;

  Layer _cellAt(int k) => _sharp[k] ??= _bake(k);

  Layer _bake(int k) {
    final g = Ctx.offscreen(cell, cell), w = S.w, n = cell.toDouble(), sx = (k % S.cols) * w, sy = (k ~/ S.cols) * w, tint = _tint;
    g.drawImage(_img, sx, sy, w, w, 0, 0, n, n);
    if (tint != null) {
      g.saveLayer();
      g.drawImage(_img, sx, sy, w, w, 0, 0, n, n);
      g.blend = BlendMode.multiply;
      g.fillStyle = rgbaMix(tint.c, WHITE, .1, 1);
      g.fillRect(0, 0, n, n);
      g.blend = BlendMode.plus;
      g.globalAlpha = tint.keep;
      g.drawImage(_img, sx, sy, w, w, 0, 0, n, n);
      g.saveLayer(blend: BlendMode.dstIn);
      g.translate(n / 2, n / 2);
      g.scale(n / w, n / w);
      g.rotate(-k * S.step * DEG);
      g.drawImage(tint.mask, tint.box[0] - LUX_N / 2, tint.box[1] - LUX_N / 2, tint.box[2], tint.box[3]);
      g.restore();
      g.restore();
    }
    return g.finish();
  }

  void _turn(Ctx g, Layer Function(int) src, double h, double th, double a, bool cross) {
    final period = S.frames * S.step, m = (-th) % period, k = math.min(S.frames - 1, (m / S.step).floor()), rest = m - k * S.step, f = rest / S.step;
    void one(int q, double rot, double al) {
      g.save();
      g.globalAlpha = g.globalAlpha * al;
      g.rotate(rot * DEG);
      g.drawImage(src(q), -h, -h, h * 2, h * 2);
      g.restore();
    }

    one(k, -rest, a);
    if (cross && f > .03) one((k + 1) % S.frames, S.step - rest, a * f);
  }

  // Her karede bir hücre: 24 ara açının ortalaması
  void _work() {
    if (_done >= S.frames) return;
    final k = _done++, period = S.frames * S.step, b = period <= 30 ? period / 2 : 9.0, g = Ctx.offscreen(cell, cell);
    g.translate(cell / 2, cell / 2);
    const n = 24;
    for (var i = 0; i < n; i++) {
      g.globalAlpha = 1 / (i + 1);
      _turn(g, _cellAt, cell / 2, -k * S.step + b * (2 * ((i * 7) % n) / n - 1 + 1 / n), 1, false);
    }
    _soft[k] = g.finish();
  }

  void dispose() {
    for (final l in [..._sharp, ..._soft]) {
      l?.dispose();
    }
  }
}

Spin spinner(String name, Ctx ctx, Img img, SpinSheet S, {Img? mask, List<double>? box, RGB? c, double keep = .2}) {
  final q = min2(1, ctx.unit * LPX), cell = math.max(8, (S.w * q).round());
  final key = '$cell|${c == null ? '' : c.join(',')}';
  final all = Scene._now!._spins, old = all[name];
  if (old != null && old._key == key) return old;
  old?.dispose();
  return all[name] = Spin(img, S, cell, key, mask == null ? null : (mask: mask, box: box!, c: c!, keep: keep));
}

/// [theta] derece, saat yönü artı. Ara açılar en yakın render ile kalan dönüşten oluşur; [blur] (0-1) bulanık tabloya geçirir.
void drawSpin(Ctx ctx, Spin sp, SpinSheet S, double theta, [double blur = 0]) {
  sp._work();
  final half = (S.w / 2) * LPX, a = sp._done >= S.frames ? clamp(blur) : 0.0;
  if (a < .98) sp._turn(ctx, sp._cellAt, half, theta, 1, true);
  if (a > .02) sp._turn(ctx, (k) => sp._soft[k]!, half, theta, a, true);
}

/// Alev tablosundan (8×3) bir kare; taban noktası karenin alt ortasıdır.
void drawTongue(Ctx ctx, Img img, double frame, double x, double y, double ang, double w, double h, double a) {
  if (a <= .01 || h <= .5) return;
  final k = frame.floor() % 24, cw = img.width / 8, ch = img.height / 3;
  ctx.save();
  ctx.globalAlpha = min2(1, a);
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.drawImage(img, (k % 8) * cw + 1, (k ~/ 8) * ch + 2, cw - 2, ch - 3, -w / 2, -h, w, h); // pay: komşu kare sızmasın
  ctx.restore();
}

// --- IŞIK YARDIMCILARI ---

/// Katmandaki ışığın yumuşak halesini aynı katmana ekler (küçültüp kademeli büyüterek).
void softGlow(Ctx g, double spread, double alpha) {
  Layer shrink(Layer src, int w) {
    final c = Ctx.offscreen(w, w)..drawImage(src, 0, 0, w.toDouble(), w.toDouble());
    final out = c.finish();
    src.dispose();
    return out;
  }

  final W = g.width.toInt(), n = math.max(12, (W / max2(1, spread * g.unit)).round());
  var src = g.snapshot(), w = W;
  while (w / 2 > n) {
    w = (w / 2).round();
    src = shrink(src, w);
  }
  src = shrink(src, n);
  while (w < W / 2 && src.width < W / 3) {
    src = shrink(src, src.px.width * 2);
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.blend = BlendMode.plus;
  g.globalAlpha = alpha;
  g.drawImage(src, 0, 0, g.width, g.height);
  g.restore();
  src.dispose();
}

/// Yumuşak kenarlı açı dilimi: hazır katmanı yalnızca tepe çevresinde bırakır (sonra döndürülerek gezdirilir).
void fadeWedge(Ctx g, double half, [double sharpness = 2]) {
  final q = g.createConicGradient(90 * DEG, 0, 0), from = (180 - half) / 360, span = half / 180;
  q.addColorStop(0, 0);
  for (var i = 0; i <= 32; i++) {
    final u = (i / 16 - 1).abs();
    q.addColorStop(clamp(from + span * i / 32), rgbaOf(0, 0, 0, pow2(1 - pow2(u, sharpness), 1.5)));
  }
  q.addColorStop(1, 0);
  g.save();
  g.blend = BlendMode.dstIn;
  g.fillStyle = q;
  g.fillRect(-400, -400, 800, 800);
  g.restore();
}

/// Halka üzerinde kuyruklu ışık; katmana bir kez çizilip döndürülür. [len] radyan, [w] baş kalınlığı.
void comet(Ctx g, double r, double ang, double dir, RGB col, double len, double w) {
  const n = 60;
  g.lineCap = StrokeCap.butt;
  for (var i = n - 1; i >= 0; i--) {
    final k = 1 - i / n, a = ang - dir * (i / n) * len, b = ang - dir * ((i + 1.2) / n) * len;
    g.strokeStyle = rgbaMix(col, WHITE, .6 * k * k * k * k, k * k);
    g.lineWidth = w * (.25 + .75 * k);
    g.beginPath();
    g.arc(0, 0, r, min2(a, b), max2(a, b));
    g.stroke();
  }
  g.bloom(r * math.cos(ang), r * math.sin(ang), w * 5, col, .8);
  g.bloom(r * math.cos(ang), r * math.sin(ang), w * 1.6, WHITE, 1);
}

// --- GÖVDE ---

/// Standart gövde: gölge + render + (varsa) tema rengi. Görseller hazır değilse false döner.
bool drawBody(
  Ctx ctx,
  String k,
  RGB? tint, {
  double keep = .2,
  String key = '',
  void Function(Ctx g)? under,
  void Function(Ctx g)? over,
  Grad Function(Ctx q)? fill,
  String? img,
  double deep = 0,
}) {
  final A = UP(k), painted = tint != null || fill != null;
  final ring = image(img ?? '${k}_ring'), shadow = image('${k}_shadow'), mask = painted ? image('${k}_mask') : null;
  if (ring == null || shadow == null || (painted && mask == null)) return false;
  drawLayer(
    ctx,
    cachedLayer('body${img ?? ''}', '${tint == null ? '' : tint.join(',')}|$key', ctx, (g) {
      drawFit(g, shadow, A['shadow']);
      under?.call(g);
      final b = img == null ? A['ring'] : A[img.substring(k.length + 1)];
      drawFit(g, ring, b);
      if (mask != null) tintOver(g, ring, b, mask, A['mask'], fill ?? tint!, keep, deep);
      over?.call(g);
    }),
    FULL,
  );
  return true;
}

void sweepBody(Ctx ctx, String k, double t, double every, [double dur = 2.1, double a = .6]) {
  final s = UP(k).sweepOrNull;
  if (s != null) lightPass(ctx, image('${k}_sweep'), s, t, every, dur, a);
}

/// Hazır bir katmanı, döndürülen yumuşak maskelerin altında gösterir: far huzmesi, projektör.
/// [box] yalnızca aydınlanan dikdörtgendir (birim: x0, y0, x1, y1).
void reveal(Ctx ctx, Img layer, List<(Img, double, double)> masks, {double spin = 0, double scale = 1, List<double>? box, double slot = 0}) {
  final b = box ?? const [-130.0, -130.0, 130.0, 130.0];
  final r = Rect.fromLTRB(max2(-130, b[0]), max2(-130, b[1]), min2(130, b[2]), min2(130, b[3]));
  if (r.width <= 0 || r.height <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.left, r.top, r.width, r.height);
  ctx.clip();
  ctx.saveLayer(blend: ctx.blend, alpha: ctx.globalAlpha, bounds: r);
  ctx.save();
  ctx.rotate(spin);
  ctx.drawImage(layer, -130, -130, 260, 260);
  ctx.restore();
  ctx.saveLayer(blend: BlendMode.dstIn, bounds: r);
  for (final (mask, ang, a) in masks) {
    ctx.save();
    ctx.rotate(ang);
    ctx.globalAlpha = a;
    ctx.drawImage(mask, -130, -130, 260, 260);
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

/// Küçük, serbest hareket eden görsel (motor vb.): kendi piksel ölçeğinde bir kez hazırlanır.
Layer sprite(String name, String key, Ctx ctx, double w, double h, void Function(Ctx g) paint) {
  final c = Scene._now!._layers['s:$name'] ??= _Cached(), k = Scene._now!.env.ctx.width / 260 * 1.5;
  final known = c.layer;
  if (known != null && c.key == key && c.a == k) return known;
  final g = Ctx.offscreen(math.max(2, (w * k).ceil()), math.max(2, (h * k).ceil()));
  g.setTransform(k, 0, 0, k, g.width / 2, g.height / 2);
  paint(g);
  known?.dispose();
  c
    ..layer = g.finish()
    ..key = key
    ..a = k;
  return c.layer!;
}

/// Tepeden görünen motor ve sürücüsü; [ang] ilerleme yönü, [len] boyu (birim).
void drawBike(Ctx ctx, double x, double y, double ang, double len, RGB c, [String name = 'bike']) {
  final img = image('bk_ring'), mask = image('bk_mask'), A = UP('bk'), R = A['ring'], M = A['mask'];
  if (img == null || mask == null) return;
  final h = len * .62;
  final s = sprite(name, c.join(','), ctx, len, h, (g) {
    final k = len / R[2];
    void put(Img im, List<double> b) => g.drawImage(im, (b[0] - R[0] - R[2] / 2) * k, (b[1] - R[1] - R[3] / 2) * k, b[2] * k, b[3] * k);
    put(img, R);
    g.saveLayer();
    put(img, R);
    g.blend = BlendMode.multiply;
    g.fillStyle = rgbaMix(c, WHITE, .08, 1);
    g.fillRect(-len, -len, len * 2, len * 2);
    g.saveLayer(blend: BlendMode.dstIn);
    put(mask, M);
    g.restore();
    g.restore();
  });
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.drawImage(s, -len / 2, -h / 2, len, h);
  ctx.restore();
}
