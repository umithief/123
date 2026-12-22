// Çerçevelerin çizim yüzeyi: HTML canvas'ın 2B çizim dilinin Flutter karşılığı.
// Merkez (0,0), avatar yarıçapı 71, çizim alanı ±130 birimdir. Renkler 0xAARRGGBB tam sayısıdır.
// Eklemeli parıltılar (bloom) biriktirilip tek çağrıda çizilir: karede yüzlerce parıltı olsa da ekran kartına bir iş gider.

import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart' show BlendMode, FilterQuality, Offset, Rect, RRect, Radius, StrokeCap, StrokeJoin, TextAlign, TileMode;

typedef RGB = List<double>;

enum TextBase { middle, alphabetic, top, bottom }

double _hyp(double a, double b) => math.sqrt(a * a + b * b);

// --- GÖRSELLER ---

/// Çizilebilir görsel. [width] ve [height] kaynağın doğal boyutudur; [px] ondan küçük çözülmüş olabilir.
abstract class Img {
  double get width;
  double get height;
  ui.Image get px;
  ui.ColorFilter? get filter => null;
}

/// Bir kez çizilip saklanan katman.
class Layer extends Img {
  Layer(this.px);

  @override
  final ui.Image px;
  @override
  double get width => px.width.toDouble();
  @override
  double get height => px.height.toDouble();

  void dispose() => px.dispose();
}

/// Renk süzgeciyle çizilen görsel: boyanmış kopya bellekte tutulmaz.
class Tinted extends Img {
  Tinted(this.source, this.filter);

  final Img source;
  @override
  final ui.ColorFilter filter;
  @override
  ui.Image get px => source.px;
  @override
  double get width => source.width;
  @override
  double get height => source.height;
}

// --- RENK GEÇİŞLERİ ---

class Grad {
  Grad._(this._kind, this._x0, this._y0, this._r0, this._x1, this._y1, this._r1);

  final int _kind; // 0 doğrusal, 1 dairesel, 2 açısal
  final double _x0, _y0, _r0, _x1, _y1, _r1;
  final List<double> _at = [];
  final List<ui.Color> _col = [];
  ui.Shader? _made;

  void addColorStop(double at, int color) {
    var i = _at.length;
    while (i > 0 && _at[i - 1] > at) {
      i--;
    }
    _at.insert(i, at);
    _col.insert(i, ui.Color(color));
    _made = null;
  }

  ui.Shader get shader => _made ??= _make();

  ui.Shader _make() {
    final at = [..._at], col = [..._col];
    if (_kind == 1 && _r0 > 0 && _r1 > 0) {
      for (var i = 0; i < at.length; i++) {
        at[i] = (_r0 + (_r1 - _r0) * at[i]) / _r1;
      }
    }
    if (at.first > 0) {
      at.insert(0, 0);
      col.insert(0, col.first);
    }
    if (at.last < 1) {
      at.add(1);
      col.add(col.last);
    }
    switch (_kind) {
      case 0:
        return ui.Gradient.linear(Offset(_x0, _y0), Offset(_x1, _y1), col, at);
      case 1:
        final same = _x0 == _x1 && _y0 == _y1;
        return ui.Gradient.radial(Offset(_x1, _y1), math.max(_r1, 1e-4), col, at, TileMode.clamp, null, same ? null : Offset(_x0, _y0), 0);
      default:
        final c = math.cos(_r0), s = math.sin(_r0);
        final m = Float64List(16);
        m[0] = c;
        m[1] = s;
        m[4] = -s;
        m[5] = c;
        m[10] = 1;
        m[12] = _x0;
        m[13] = _y0;
        m[15] = 1;
        return ui.Gradient.sweep(Offset.zero, col, at, TileMode.clamp, 0, math.pi * 2, m);
    }
  }
}

// --- YOLLAR ---

/// Tek daire, yay, çizgi, halka ve dikdörtgen en hızlı çizim çağrısına gider; gerisi genel yola dönüşür.
class Path2D {
  int _k = 0; // 0 boş, 1 yalnızca başlangıç, 2 çizgi, 3 yay, 4 halka, 5 dikdörtgen, 9 genel
  double _a = 0, _b = 0, _c = 0, _d = 0, _e = 0;
  ui.Path? _p;

  void beginPath() => _k = 0;

  ui.Path get path {
    if (_k == 9) return _p!;
    final p = _p ??= ui.Path();
    p.reset();
    switch (_k) {
      case 1:
        p.moveTo(_a, _b);
      case 2:
        p.moveTo(_a, _b);
        p.lineTo(_c, _d);
      case 3:
        _addArc(p, _a, _b, _c, _d, _e);
      case 4:
        _addArc(p, 0, 0, _b, 0, math.pi * 2);
        _addArc(p, 0, 0, _a, 0, -math.pi * 2);
      case 5:
        p.addRect(Rect.fromLTWH(_a, _b, _c, _d));
    }
    _k = 9;
    return p;
  }

  static void _addArc(ui.Path p, double x, double y, double r, double a, double sweep) {
    final o = Rect.fromCircle(center: Offset(x, y), radius: r);
    if (sweep.abs() >= math.pi * 2 - 1e-9) {
      final h = sweep > 0 ? math.pi : -math.pi;
      p.arcTo(o, a, h, false);
      p.arcTo(o, a + h, h, false);
    } else {
      p.arcTo(o, a, sweep, false);
    }
  }

  void moveTo(double x, double y) {
    if (_k <= 1) {
      _k = 1;
      _a = x;
      _b = y;
    } else {
      path.moveTo(x, y);
    }
  }

  void lineTo(double x, double y) {
    if (_k == 1) {
      _k = 2;
      _c = x;
      _d = y;
    } else if (_k == 0) {
      moveTo(x, y);
    } else {
      path.lineTo(x, y);
    }
  }

  void arc(double x, double y, double r, double a0, double a1, [bool ccw = false]) {
    const t = math.pi * 2;
    double sw;
    if (!ccw) {
      sw = a1 - a0 >= t ? t : (a0 > a1 ? t - (a0 - a1) % t : a1 - a0);
    } else {
      sw = a0 - a1 >= t ? -t : (a0 < a1 ? -(t - (a1 - a0) % t) : a1 - a0);
    }
    if (r < 0) r = 0;
    if (_k == 0) {
      _k = 3;
      _a = x;
      _b = y;
      _c = r;
      _d = a0;
      _e = sw;
    } else {
      _addArc(path, x, y, r, a0, sw);
    }
  }

  void annulus(double r0, double r1) {
    _k = 4;
    _a = r0;
    _b = r1;
  }

  void rect(double x, double y, double w, double h) {
    if (_k == 0) {
      _k = 5;
      _a = x;
      _b = y;
      _c = w;
      _d = h;
    } else {
      path.addRect(Rect.fromLTWH(x, y, w, h));
    }
  }

  void roundRect(double x, double y, double w, double h, double r) => path.addRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), Radius.circular(r)));

  void ellipse(double x, double y, double rx, double ry, double rot, double a0, double a1) {
    final q = ui.Path(), o = Rect.fromLTRB(-rx, -ry, rx, ry);
    if ((a1 - a0).abs() >= math.pi * 2 - 1e-9) {
      q.addOval(o);
    } else {
      q.addArc(o, a0, a1 - a0);
    }
    final m = Float64List(16), c = math.cos(rot), s = math.sin(rot);
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
    m[10] = 1;
    m[12] = x;
    m[13] = y;
    m[15] = 1;
    path.addPath(q, Offset.zero, matrix4: m);
  }

  void quadraticCurveTo(double cx, double cy, double x, double y) => path.quadraticBezierTo(cx, cy, x, y);

  void bezierCurveTo(double ax, double ay, double bx, double by, double x, double y) => path.cubicTo(ax, ay, bx, by, x, y);

  void closePath() {
    if (_k == 0 || _k == 4 || _k == 5 || (_k == 3 && _e.abs() >= math.pi * 2 - 1e-9)) return;
    path.close();
  }

  void _fill(ui.Canvas c, ui.Paint p) {
    switch (_k) {
      case 0 || 1 || 2:
        return;
      case 3:
        if (_e.abs() >= math.pi * 2 - 1e-9) {
          c.drawCircle(Offset(_a, _b), _c, p);
        } else {
          c.drawArc(Rect.fromCircle(center: Offset(_a, _b), radius: _c), _d, _e, false, p);
        }
      case 4:
        p.style = ui.PaintingStyle.stroke;
        p.strokeWidth = _b - _a;
        c.drawCircle(Offset.zero, (_a + _b) / 2, p);
        p.style = ui.PaintingStyle.fill;
      case 5:
        c.drawRect(Rect.fromLTWH(_a, _b, _c, _d), p);
      default:
        c.drawPath(_p!, p);
    }
  }

  void _stroke(ui.Canvas c, ui.Paint p) {
    switch (_k) {
      case 0 || 1:
        return;
      case 2:
        c.drawLine(Offset(_a, _b), Offset(_c, _d), p);
      case 3:
        if (_e.abs() >= math.pi * 2 - 1e-9) {
          c.drawCircle(Offset(_a, _b), _c, p);
        } else {
          c.drawArc(Rect.fromCircle(center: Offset(_a, _b), radius: _c), _d, _e, false, p);
        }
      default:
        c.drawPath(path, p);
    }
  }

  // Kesik çizgi: yay ve doğru doğrudan, gerisi yol ölçümüyle bölünür
  ui.Path _dashed(List<double> dash, double offset) {
    final out = ui.Path();
    var sum = 0.0;
    for (final d in dash) {
      sum += d;
    }
    if (sum <= 0) return path;
    void walk(double len, void Function(double a, double b) add) {
      var i = 0, at = -(offset % sum);
      while (at < len) {
        final e = at + dash[i % dash.length];
        if (i.isEven && e > 0) add(math.max(0, at), math.min(len, e));
        at = e;
        i++;
      }
    }

    if (_k == 3 && _c > 0) {
      final o = Rect.fromCircle(center: Offset(_a, _b), radius: _c), s = _e.sign / _c;
      walk(_e.abs() * _c, (a, b) => out.addArc(o, _d + a * s, (b - a) * s));
    } else if (_k == 2) {
      final l = _hyp(_c - _a, _d - _b), ux = l > 0 ? (_c - _a) / l : 0.0, uy = l > 0 ? (_d - _b) / l : 0.0;
      walk(l, (a, b) {
        out.moveTo(_a + ux * a, _b + uy * a);
        out.lineTo(_a + ux * b, _b + uy * b);
      });
    } else {
      for (final m in path.computeMetrics()) {
        walk(m.length, (a, b) => out.addPath(m.extractPath(a, b), Offset.zero));
      }
    }
    return out;
  }
}

// --- YAZI ---

class _Font {
  _Font(this.size, this.weight, this.italic, this.families);

  factory _Font.parse(String css) {
    final m = RegExp(r'^(italic\s+)?(\d00|bold|normal)?\s*([\d.]+)px\s+(.*)$').firstMatch(css)!;
    final w = m[2] == null || m[2] == 'normal' ? 400 : (m[2] == 'bold' ? 700 : int.parse(m[2]!));
    final f = m[4]!;
    return _Font(
      double.parse(m[3]!),
      ui.FontWeight.values[(w ~/ 100 - 1).clamp(0, 8)],
      m[1] != null,
      f.contains('mono') ? const ['SF Mono', 'Menlo', 'Roboto Mono', 'monospace'] : (f.contains('Georgia') ? const ['Georgia', 'Noto Serif', 'serif'] : null),
    );
  }

  final double size;
  final ui.FontWeight weight;
  final bool italic;
  final List<String>? families; // null: uygulamanın yazı tipi
}

/// Çerçevelerdeki yazıların ailesi (kasa numarası, vites, sayaçlar). null ise platformun varsayılanı kullanılır.
String? frameFontFamily;

class TextSize {
  const TextSize(this.width);
  final double width;
}

// Yazı 8 kat büyük dizilip küçültülerek çizilir: küçük puntolarda harf aralıkları yuvarlanmaz
const double _textScale = 8;
final Map<String, _Font> _fonts = {};
final Map<String, ui.Paragraph> _texts = {};

ui.Paragraph _paragraph(String text, String css, int color) {
  final key = '$css|$color|$text';
  final known = _texts[key];
  if (known != null) return known;
  if (_texts.length > 220) _texts.clear();
  final f = _fonts[css] ??= _Font.parse(css);
  final fam = f.families ?? (frameFontFamily == null ? null : [frameFontFamily!]);
  final b = ui.ParagraphBuilder(ui.ParagraphStyle(textAlign: TextAlign.left, textDirection: ui.TextDirection.ltr, maxLines: 1))
    ..pushStyle(
      ui.TextStyle(
        color: ui.Color(color),
        fontSize: f.size * _textScale,
        fontWeight: f.weight,
        fontStyle: f.italic ? ui.FontStyle.italic : ui.FontStyle.normal,
        fontFamily: fam?.first,
        fontFamilyFallback: fam != null && fam.length > 1 ? fam.sublist(1) : null,
      ),
    )
    ..addText(text);
  final p = b.build()..layout(const ui.ParagraphConstraints(width: double.infinity));
  return _texts[key] = p;
}

/// Uygulamanın yazı tipleri değişince (ör. sonradan yüklenen aile) çağrılır.
void clearFrameTexts() => _texts.clear();

// --- PARILTI DOKUSU ---

// Parıltı (merkezde beyaza yakın, .35'te renk, kenarda sıfır) iki gri lekenin toplamıdır: renk payı ve beyaz pay
const double _spot = 62;
ui.Image? _spotImage;

ui.Image get _spots {
  final known = _spotImage;
  if (known != null) return known;
  final rec = ui.PictureRecorder(), c = ui.Canvas(rec);
  const n = 24;
  for (var s = 0; s < 2; s++) {
    final at = <double>[], col = <ui.Color>[];
    for (var i = 0; i <= n; i++) {
      final u = i < 14 ? .35 * i / 14 : .35 + .65 * (i - 14) / (n - 14);
      final al = u < .35 ? 1 - .45 * u / .35 : .55 * (1 - u) / .65, w = u < .35 ? .7 * (1 - u / .35) : 0.0;
      at.add(u);
      col.add(ui.Color.fromARGB((255 * al * (s == 0 ? 1 - w : w)).round(), 255, 255, 255));
    }
    final o = Offset(64 + 128.0 * s, 64);
    c.drawCircle(o, _spot, ui.Paint()..shader = ui.Gradient.radial(o, _spot, col, at));
  }
  final p = rec.endRecording(), im = p.toImageSync(256, 128);
  p.dispose();
  return _spotImage = im;
}

/// Ekran kartı belleği boşaltılmış olabilir (uygulama arka plandan döndü): doku yeniden üretilir.
void dropSharedImages() {
  _spotImage?.dispose();
  _spotImage = null;
}

// --- TUVAL ---

class _St {
  double a = 1, b = 0, c = 0, d = 1, e = 0, f = 0;
  BlendMode blend = BlendMode.srcOver;
  double alpha = 1, lw = 1, shBlur = 0, shX = 0, shY = 0, dashOff = 0;
  Object fill = 0xff000000, stroke = 0xff000000;
  int sh = 0;
  StrokeCap cap = StrokeCap.butt;
  StrokeJoin join = StrokeJoin.miter;
  List<double> dash = const [];
  String font = '10px sans';
  TextAlign align = TextAlign.left;
  TextBase base = TextBase.alphabetic;
  bool clipped = false;

  void copy(_St o) {
    a = o.a;
    b = o.b;
    c = o.c;
    d = o.d;
    e = o.e;
    f = o.f;
    blend = o.blend;
    alpha = o.alpha;
    lw = o.lw;
    shBlur = o.shBlur;
    shX = o.shX;
    shY = o.shY;
    dashOff = o.dashOff;
    fill = o.fill;
    stroke = o.stroke;
    sh = o.sh;
    cap = o.cap;
    join = o.join;
    dash = o.dash;
    font = o.font;
    align = o.align;
    base = o.base;
    clipped = false;
  }
}

class Ctx {
  Ctx(this.width, this.height);

  /// Piksel boyutunda kendi kaydını tutan yüzey; [finish] görsele çevirir.
  Ctx.offscreen(int w, int h) : width = w.toDouble(), height = h.toDouble() {
    _record();
  }

  double width, height; // piksel
  late ui.Canvas _c;
  ui.PictureRecorder? _rec;
  final List<_St> _stack = [_St()];
  int _n = 0;
  _St _s = _St();
  final Path2D _path = Path2D();
  final ui.Paint _fp = ui.Paint(), _ip = ui.Paint(), _sp = ui.Paint()..style = ui.PaintingStyle.stroke;

  /// Hazır bir Canvas'a çizmeye başlar; [canvas] birimi piksel olmalıdır.
  void begin(ui.Canvas canvas, double w, double h) {
    _c = canvas;
    width = w;
    height = h;
    _n = 0;
    _bn = _mn = _mk = 0;
    _s = _stack[0]..copy(_St());
  }

  void _record() {
    _rec = ui.PictureRecorder();
    _c = ui.Canvas(_rec!, Rect.fromLTWH(0, 0, width, height));
    _n = 0;
    _s = _stack[0];
  }

  Layer finish() {
    flush();
    final p = _rec!.endRecording(), im = p.toImageSync(width.toInt(), height.toInt());
    p.dispose();
    return Layer(im);
  }

  /// O ana kadar çizilenin görüntüsü; çizim kaldığı yerden sürer.
  Layer snapshot() {
    assert(_n == 0, 'snapshot yalnızca en dış düzeyde alınabilir');
    final s = _s, a = s.a, b = s.b, c = s.c, d = s.d, e = s.e, f = s.f;
    final im = finish();
    _record();
    _c.drawImage(im.px, Offset.zero, ui.Paint());
    s
      ..a = 1
      ..b = 0
      ..c = 0
      ..d = 1
      ..e = 0
      ..f = 0;
    setTransform(a, b, c, d, e, f);
    return im;
  }

  int get depth => _n;

  // Dönüşüm
  Ctx getTransform() => this;
  double get a => _s.a;
  double get b => _s.b;
  double get c => _s.c;
  double get d => _s.d;
  double get e => _s.e;
  double get f => _s.f;

  /// Bir birimin piksel karşılığı.
  double get unit => _hyp(_s.a, _s.b);

  static final Float64List _m = Float64List(16)
    ..[10] = 1
    ..[15] = 1;

  void _concat(double a, double b, double c, double d, double e, double f) {
    final m = _m;
    m[0] = a;
    m[1] = b;
    m[4] = c;
    m[5] = d;
    m[12] = e;
    m[13] = f;
    _c.transform(m);
  }

  void _toPixels() {
    final s = _s, det = s.a * s.d - s.b * s.c;
    if (det.abs() < 1e-12) return;
    final k = 1 / det;
    _concat(s.d * k, -s.b * k, -s.c * k, s.a * k, (s.c * s.f - s.d * s.e) * k, (s.b * s.e - s.a * s.f) * k);
  }

  void setTransform(double a, double b, double c, double d, double e, double f) {
    _toPixels();
    _concat(a, b, c, d, e, f);
    _s
      ..a = a
      ..b = b
      ..c = c
      ..d = d
      ..e = e
      ..f = f;
  }

  void translate(double x, double y) {
    final s = _s;
    s.e += s.a * x + s.c * y;
    s.f += s.b * x + s.d * y;
    _c.translate(x, y);
  }

  void rotate(double r) {
    final s = _s, k = math.cos(r), n = math.sin(r), a = s.a, b = s.b;
    s.a = a * k + s.c * n;
    s.b = b * k + s.d * n;
    s.c = s.c * k - a * n;
    s.d = s.d * k - b * n;
    _c.rotate(r);
  }

  void scale(double x, double y) {
    final s = _s;
    s.a *= x;
    s.b *= x;
    s.c *= y;
    s.d *= y;
    _c.scale(x, y);
  }

  void save() {
    _push();
    _c.save();
  }

  void _push() {
    if (++_n == _stack.length) _stack.add(_St());
    _s = _stack[_n]..copy(_s);
  }

  void restore() {
    if (_n == 0) return;
    if (_s.clipped) flush();
    _s = _stack[--_n];
    _c.restore();
  }

  /// Ara yüzey: [restore] çağrılınca [blend] ve [alpha] ile altındakine karışır. [bounds] çizim birimindedir.
  void saveLayer({BlendMode blend = BlendMode.srcOver, double alpha = 1, Rect? bounds}) {
    flush();
    _c.saveLayer(
      bounds,
      ui.Paint()
        ..blendMode = blend
        ..color = ui.Color.fromARGB((alpha * 255).round(), 0, 0, 0),
    );
    _push();
    _s
      ..blend = BlendMode.srcOver
      ..alpha = 1
      ..sh = 0
      ..clipped = true;
  }

  // Durum
  set blend(BlendMode v) => _s.blend = v;
  BlendMode get blend => _s.blend;
  set globalAlpha(double v) => _s.alpha = v;
  double get globalAlpha => _s.alpha;
  set fillStyle(Object v) => _s.fill = v;
  set strokeStyle(Object v) => _s.stroke = v;
  set lineWidth(double v) => _s.lw = v;
  set lineCap(StrokeCap v) => _s.cap = v;
  set lineJoin(StrokeJoin v) => _s.join = v;
  set lineDashOffset(double v) => _s.dashOff = v;
  void setLineDash(List<double> v) => _s.dash = v;
  set font(String v) => _s.font = v;
  set textAlign(TextAlign v) => _s.align = v;
  set textBaseline(TextBase v) => _s.base = v;
  set shadowColor(int v) => _s.sh = v;
  set shadowBlur(double v) => _s.shBlur = v;
  set shadowOffsetX(double v) => _s.shX = v;
  set shadowOffsetY(double v) => _s.shY = v;

  int _mul(int c) {
    final k = _s.alpha;
    return k >= 1 ? c : (((c >>> 24) * (k < 0 ? 0 : k)).round() << 24) | (c & 0xffffff);
  }

  ui.Paint _color(ui.Paint p, Object style) {
    p.blendMode = _s.blend;
    if (style is int) {
      p.shader = null;
      p.color = ui.Color(_mul(style));
    } else {
      p.shader = (style as Grad).shader;
      p.color = ui.Color(_mul(0xff000000));
    }
    return p;
  }

  // Toplamalı çizimler sırasızdır; ötekilerden önce biriken parıltılar ve çizgiler boşaltılır
  bool _ready(Object? style) {
    if (_s.blend != BlendMode.plus || (_mn > 0 && _mb != BlendMode.plus)) flush();
    if (_s.alpha <= 0) return false;
    if (style is int && style >>> 24 == 0) return _s.blend != BlendMode.srcOver && _s.blend != BlendMode.plus && _s.blend != BlendMode.srcATop;
    return true;
  }

  void _withShadow(void Function() draw) {
    final s = _s;
    if (s.sh >>> 24 != 0 && (s.shBlur > 0 || s.shX != 0 || s.shY != 0)) {
      _c.save();
      _toPixels();
      final sigma = s.shBlur / 2;
      _c.saveLayer(null, ui.Paint()..imageFilter = sigma > 0 ? ui.ImageFilter.blur(sigmaX: sigma, sigmaY: sigma, tileMode: TileMode.decal) : null);
      _c.saveLayer(null, ui.Paint()..colorFilter = ui.ColorFilter.mode(ui.Color(s.sh), BlendMode.srcIn));
      _c.translate(s.shX, s.shY);
      _concat(s.a, s.b, s.c, s.d, s.e, s.f);
      draw();
      _c.restore();
      _c.restore();
      _c.restore();
    }
    draw();
  }

  // Yol
  void beginPath() => _path.beginPath();
  void moveTo(double x, double y) => _path.moveTo(x, y);
  void lineTo(double x, double y) => _path.lineTo(x, y);
  void arc(double x, double y, double r, double a0, double a1, [bool ccw = false]) => _path.arc(x, y, r, a0, a1, ccw);
  void rect(double x, double y, double w, double h) => _path.rect(x, y, w, h);
  void roundRect(double x, double y, double w, double h, double r) => _path.roundRect(x, y, w, h, r);
  void ellipse(double x, double y, double rx, double ry, double rot, double a0, double a1) => _path.ellipse(x, y, rx, ry, rot, a0, a1);
  void bezierCurveTo(double ax, double ay, double bx, double by, double x, double y) => _path.bezierCurveTo(ax, ay, bx, by, x, y);
  void quadraticCurveTo(double cx, double cy, double x, double y) => _path.quadraticCurveTo(cx, cy, x, y);
  void closePath() => _path.closePath();

  /// Merkezi (0,0) olan halka yolu.
  void ring(double r0, double r1) => _path.annulus(r0, r1);

  void fill([Path2D? p, bool evenOdd = false]) {
    final q = p ?? _path;
    if (q._k < 3 || !_ready(_s.fill)) return;
    final paint = _color(_fp, _s.fill);
    if (evenOdd) q.path.fillType = ui.PathFillType.evenOdd;
    if (_s.sh == 0) {
      q._fill(_c, paint);
    } else {
      _withShadow(() => q._fill(_c, paint));
    }
    if (evenOdd) q.path.fillType = ui.PathFillType.nonZero;
  }

  void stroke([Path2D? p]) {
    final q = p ?? _path, s = _s;
    if (q._k < 2 || s.lw <= 0) return;
    final color = s.stroke;
    if (q._k == 2 && color is int && s.sh == 0 && s.dash.isEmpty && (s.blend == BlendMode.srcOver || s.blend == BlendMode.plus)) {
      line(q._a, q._b, q._c, q._d, s.lw, color, s.cap);
      return;
    }
    if (!_ready(s.stroke)) return;
    final paint = _color(_sp, s.stroke)
      ..strokeWidth = s.lw
      ..strokeCap = s.cap
      ..strokeJoin = s.join
      ..strokeMiterLimit = 10;
    final dashed = s.dash.isEmpty ? null : q._dashed(s.dash, s.dashOff);
    void draw() => dashed == null ? q._stroke(_c, paint) : _c.drawPath(dashed, paint);
    if (s.sh == 0) {
      draw();
    } else {
      _withShadow(draw);
    }
  }

  void clip([Path2D? p, bool evenOdd = false]) {
    flush();
    final q = p ?? _path;
    _s.clipped = true;
    if (q._k == 5) {
      _c.clipRect(Rect.fromLTWH(q._a, q._b, q._c, q._d));
      return;
    }
    final path = q.path;
    if (evenOdd) path.fillType = ui.PathFillType.evenOdd;
    _c.clipPath(path);
    if (evenOdd) path.fillType = ui.PathFillType.nonZero;
  }

  void fillRect(double x, double y, double w, double h) {
    if (!_ready(_s.fill)) return;
    final paint = _color(_fp, _s.fill), r = Rect.fromLTWH(x, y, w, h);
    if (_s.sh == 0) {
      _c.drawRect(r, paint);
    } else {
      _withShadow(() => _c.drawRect(r, paint));
    }
  }

  void drawVertices(ui.Vertices v) {
    flush();
    _c.drawVertices(v, BlendMode.dst, ui.Paint()..blendMode = _s.blend);
  }

  // Görsel: (x, y), (x, y, w, h) ya da (kaynak kutusu, hedef kutusu)
  void drawImage(Img im, double x, double y, [double? w, double? h, double? dx, double? dy, double? dw, double? dh]) {
    if (!_ready(null)) return;
    final p = im.px, r = p.width / im.width, q = p.height / im.height;
    Rect src, dst;
    if (dx != null) {
      src = Rect.fromLTWH(x * r, y * q, w! * r, h! * q);
      dst = Rect.fromLTWH(dx, dy!, dw!, dh!);
    } else {
      src = Rect.fromLTWH(0, 0, p.width.toDouble(), p.height.toDouble());
      dst = Rect.fromLTWH(x, y, w ?? im.width, h ?? im.height);
    }
    final paint = _ip
      ..blendMode = _s.blend
      ..colorFilter = im.filter
      ..color = ui.Color(_mul(0xff000000))
      ..filterQuality = dst.width * unit < src.width * .6 ? FilterQuality.medium : FilterQuality.low;
    if (_s.blend == BlendMode.dstIn) {
      // Tuvalde bu kip görselin dışını da siler; Flutter yalnızca içine uygular
      _c.saveLayer(null, ui.Paint()..blendMode = BlendMode.dstIn);
      _c.drawImageRect(p, src, dst, paint..blendMode = BlendMode.srcOver);
      _c.restore();
    } else if (_s.sh == 0) {
      _c.drawImageRect(p, src, dst, paint);
    } else {
      _withShadow(() => _c.drawImageRect(p, src, dst, paint));
    }
  }

  Grad createLinearGradient(double x0, double y0, double x1, double y1) => Grad._(0, x0, y0, 0, x1, y1, 0);
  Grad createRadialGradient(double x0, double y0, double r0, double x1, double y1, double r1) => Grad._(1, x0, y0, r0, x1, y1, r1);
  Grad createConicGradient(double start, double x, double y) => Grad._(2, x, y, start, 0, 0, 0);

  // Yazı
  TextSize measureText(String text) => TextSize(_paragraph(text, _s.font, 0xffffffff).maxIntrinsicWidth / _textScale);

  void fillText(String text, double x, double y) {
    final s = _s, style = s.fill;
    if (text.isEmpty || !_ready(style)) return;
    final p = _paragraph(text, s.font, style is int ? _mul(style) : 0xffffffff);
    final w = p.maxIntrinsicWidth;
    final ox = s.align == TextAlign.center ? w / 2 : (s.align == TextAlign.right ? w : 0.0);
    final oy = switch (s.base) {
      TextBase.middle => p.height / 2,
      TextBase.alphabetic => p.alphabeticBaseline,
      TextBase.top => 0.0,
      TextBase.bottom => p.height,
    };
    void draw() {
      _c.save();
      _c.translate(x, y);
      _c.scale(1 / _textScale, 1 / _textScale);
      final o = Offset(-ox, -oy);
      if (s.blend == BlendMode.srcOver && style is int) {
        _c.drawParagraph(p, o);
      } else {
        // Karışım kipi ya da renk geçişi yazıya ara yüzeyle uygulanır
        final r = Rect.fromLTWH(-ox - 4, -oy - 4, w + 8, p.height + 8);
        _c.saveLayer(r, ui.Paint()..blendMode = s.blend);
        _c.drawParagraph(p, o);
        if (style is Grad) {
          _c.scale(_textScale, _textScale);
          _c.translate(-x, -y);
          _c.drawRect(
            Rect.fromLTWH(x + r.left / _textScale, y + r.top / _textScale, r.width / _textScale, r.height / _textScale),
            ui.Paint()
              ..shader = style.shader
              ..color = ui.Color(_mul(0xff000000))
              ..blendMode = BlendMode.srcIn,
          );
        }
        _c.restore();
      }
      _c.restore();
    }

    if (s.sh == 0) {
      draw();
    } else {
      _withShadow(draw);
    }
  }

  // --- PARILTI ---
  static const int _cap = 512;
  Float32List? _bt, _br;
  Int32List? _bc;
  int _bn = 0;

  /// Yumuşak ışık lekesi: merkezde beyaza yakın, kenarda sıfır.
  void bloom(double x, double y, double r, RGB c, double a) {
    final s = _s;
    a = (a < 0 ? 0 : (a > 1 ? 1 : a)) * s.alpha;
    if (a <= .002 || r <= 0) return;
    if (s.blend != BlendMode.plus) {
      final al = a.clamp(0.0, 1.0);
      int at(double w, double k) =>
          ((al * k * 255).round() << 24) |
          ((c[0] + (255 - c[0]) * w).toInt() << 16) |
          ((c[1] + (255 - c[1]) * w).toInt() << 8) |
          (c[2] + (255 - c[2]) * w).toInt();
      flush();
      _fp
        ..blendMode = s.blend
        ..color = const ui.Color(0xff000000)
        ..shader = ui.Gradient.radial(Offset(x, y), r, [ui.Color(at(.7, 1)), ui.Color(at(0, .55)), ui.Color(at(0, 0))], const [0, .35, 1]);
      _c.drawCircle(Offset(x, y), r, _fp);
      return;
    }
    if (_bn + 2 > _cap || (_mn > 0 && _mb != BlendMode.plus)) flush();
    final t = _bt ??= Float32List(_cap * 4), q = _br ??= Float32List(_cap * 4), col = _bc ??= Int32List(_cap);
    final k = r / _spot, sc = s.a * k, sn = s.b * k;
    final px = s.a * x + s.c * y + s.e - 64 * sc + 64 * sn, py = s.b * x + s.d * y + s.f - 64 * sn - 64 * sc;
    final al = (a * 255).round() << 24;
    for (var i = 0; i < 2; i++) {
      final n = _bn++, o = n * 4;
      t[o] = sc;
      t[o + 1] = sn;
      t[o + 2] = px;
      t[o + 3] = py;
      q[o] = 128.0 * i;
      q[o + 1] = 0;
      q[o + 2] = 128.0 * i + 128;
      q[o + 3] = 128;
      col[n] = al | (i == 0 ? (c[0].toInt() << 16) | (c[1].toInt() << 8) | c[2].toInt() : 0xffffff);
    }
  }

  static final ui.Paint _atlas = ui.Paint()
    ..blendMode = BlendMode.plus
    ..filterQuality = FilterQuality.low;

  // --- TOPLU ÇİZGİLER ---
  // Yüzlerce kıvılcım ve kenar çizgisi tek çizim çağrısında gider; kenarları birer piksel yumuşatılmıştır
  Float32List _mp = Float32List(0);
  Int32List _mc = Int32List(0);
  Uint16List _mi = Uint16List(0);
  int _mn = 0, _mk = 0; // köşe, dizin
  BlendMode _mb = BlendMode.srcOver;

  bool _room(int v, int i) {
    if (_s.alpha <= 0) return false;
    if ((_mn > 0 && _mb != _s.blend) || _mn + v > 65000 || (_s.blend != BlendMode.plus && _bn > 0)) flush();
    _mb = _s.blend;
    if (_mn + v > _mc.length) {
      final n = math.min(65536, math.max(1024, (_mn + v) * 2));
      _mp = Float32List(n * 2)..setRange(0, _mn * 2, _mp);
      _mc = Int32List(n)..setRange(0, _mn, _mc);
    }
    if (_mk + i > _mi.length) _mi = Uint16List(math.max(3072, (_mk + i) * 2))..setRange(0, _mk, _mi);
    return true;
  }

  void _vertex(double x, double y, int c) {
    final n = _mn++;
    _mp[n * 2] = x;
    _mp[n * 2 + 1] = y;
    _mc[n] = c;
  }

  void _tri(int a, int b, int c) {
    _mi[_mk++] = a;
    _mi[_mk++] = b;
    _mi[_mk++] = c;
  }

  /// Düz çizgi; [w] kalınlığı ve uçlar çizim birimindedir.
  void line(double x0, double y0, double x1, double y1, double w, int color, [StrokeCap cap = StrokeCap.butt]) {
    if (color >>> 24 == 0) return;
    final s = _s, k = unit;
    final ax = s.a * x0 + s.c * y0 + s.e, ay = s.b * x0 + s.d * y0 + s.f, bx = s.a * x1 + s.c * y1 + s.e, by = s.b * x1 + s.d * y1 + s.f;
    final dx = bx - ax, dy = by - ay, len = math.sqrt(dx * dx + dy * dy), pw = w * k, hw = pw / 2;
    final ux = len < 1e-6 ? 1.0 : dx / len, uy = len < 1e-6 ? 0.0 : dy / len;
    final soft = cap == StrokeCap.round && pw > 1.6;
    if (len < 1e-6 && cap == StrokeCap.butt || !_room(16, 54)) return;
    final c = _mul(color), rgb = c & 0xffffff;
    final top = pw >= 1 ? c : (((c >>> 24) * 2 * pw / (1 + pw)).round() << 24) | rgb;
    final inn = math.max(0.0, hw - .5), out = hw + .5, o = _mn, rows = soft ? 4 : 2;
    final ext = cap == StrokeCap.butt ? 0.0 : hw;
    for (var i = 0; i < rows; i++) {
      final double at, m;
      final int col;
      if (!soft) {
        at = i == 0 ? -ext : len + ext;
        m = 1;
        col = top;
      } else {
        // Yuvarlak uç: daralarak söner
        final tip = i == 0 || i == 3;
        final e = tip ? hw + .5 : hw * .35;
        at = i < 2 ? -e : len + e;
        m = tip ? .4 : .94;
        col = tip ? rgb : top;
      }
      final px = ax + ux * at, py = ay + uy * at, nx = -uy * m, ny = ux * m;
      _vertex(px + nx * out, py + ny * out, rgb);
      _vertex(px + nx * inn, py + ny * inn, col);
      _vertex(px - nx * inn, py - ny * inn, col);
      _vertex(px - nx * out, py - ny * out, rgb);
      if (i == 0) continue;
      for (var j = 0; j < 3; j++) {
        final v = o + i * 4 + j;
        _tri(v - 4, v - 3, v);
        _tri(v, v - 3, v + 1);
      }
    }
  }

  /// İki kenarı (p0-p1 ve p2-p3) farklı renkte olabilen dolu dörtgen; kenarı yumuşatılmaz.
  void quad((double, double) p0, (double, double) p1, (double, double) p2, (double, double) p3, int c01, int c23) {
    if (!_room(4, 6)) return;
    final s = _s, o = _mn, a = _mul(c01), b = _mul(c23);
    void put((double, double) p, int c) => _vertex(s.a * p.$1 + s.c * p.$2 + s.e, s.b * p.$1 + s.d * p.$2 + s.f, c);
    put(p0, a);
    put(p1, a);
    put(p2, b);
    put(p3, b);
    _tri(o, o + 1, o + 2);
    _tri(o, o + 2, o + 3);
  }

  void flush() {
    if (_mn > 0) {
      final v = ui.Vertices.raw(
        ui.VertexMode.triangles,
        Float32List.sublistView(_mp, 0, _mn * 2),
        colors: Int32List.sublistView(_mc, 0, _mn),
        indices: Uint16List.sublistView(_mi, 0, _mk),
      );
      _mn = _mk = 0;
      _c.save();
      _toPixels();
      _c.drawVertices(v, BlendMode.dst, ui.Paint()..blendMode = _mb);
      _c.restore();
      v.dispose();
    }
    final n = _bn;
    if (n == 0) return;
    _bn = 0;
    _c.save();
    _toPixels();
    _c.drawRawAtlas(
      _spots,
      Float32List.sublistView(_bt!, 0, n * 4),
      Float32List.sublistView(_br!, 0, n * 4),
      Int32List.sublistView(_bc!, 0, n),
      BlendMode.modulate,
      null,
      _atlas,
    );
    _c.restore();
  }
}
