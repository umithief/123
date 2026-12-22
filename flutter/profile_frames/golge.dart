// İmza serisi: ekran kartında piksel piksel hesaplanan altı çerçeve (shaders/mf_*.frag).
//   Sıvı Krom · İridyum Vizör · Karbon · Nitro · Burnout · Hiper Hız

import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart' show Offset, Rect;

import 'cekirdek.dart';

String frameShaderRoot = 'shaders/';

/// Shader en çok bu genişlikte (fiziksel piksel) hesaplanır; orta seviye telefonda da 120 fps kalır.
/// Büyük çizimler buradan büyütülür, küçükler iki kata kadar ince hesaplanıp küçültülür: ince çizgiler noktalanmaz.
double frameShaderMaxPx = 640;

const double _HYPER_CYCLE = 5; // ignore: constant_identifier_names

class ShaderScene implements FrameScene {
  ShaderScene(this.file, this.onAsset, {this.travels = false}) {
    final p = _ready[file];
    if (p != null) {
      _shader = p.fragmentShader();
    } else {
      unawaited(_load());
    }
  }

  /// `mf_nitro` gibi, uzantısız dosya adı.
  final String file;
  final VoidCallback onAsset;

  /// Hiper Hız: yol biriktirir ve [_HYPER_CYCLE] saniyede bir boost atar.
  final bool travels;

  @override
  final Env env = Env(() => 0);
  final List<double> _params = [0, 0, -1, 0];
  ui.FragmentShader? _shader;
  bool _failed = false, _disposed = false;

  static final Map<String, ui.FragmentProgram> _ready = {};
  static Future<ui.FragmentProgram> program(String file) async => _ready[file] ??= await ui.FragmentProgram.fromAsset('$frameShaderRoot$file.frag');

  Future<void> _load() async {
    try {
      final p = await program(file);
      if (_disposed) return;
      _shader = p.fragmentShader();
    } catch (error, stack) {
      if (_disposed) return;
      _failed = true;
      FlutterError.reportError(
        FlutterErrorDetails(
          exception: error,
          stack: stack,
          library: 'profil çerçeveleri',
          context: ErrorDescription('$file.frag yüklenirken (pubspec.yaml\'daki shaders: listesinde mi?)'),
        ),
      );
    }
    onAsset();
  }

  @override
  void advance(double dt) {
    env.dt = dt;
    env.t += dt;
    if (!travels) return;
    final c = env.t % _HYPER_CYCLE;
    final boost = ease(clamp((c - 2.6) / .4)) * (1 - ease(clamp(c - 3.6)));
    _params[0] += dt * (1 + 3 * boost);
    _params[1] = boost;
    _params[2] = (c - 2.75) / .9;
  }

  void _fill(ui.Canvas canvas, double px) {
    final s = _shader!, a = env.accent;
    s
      ..setFloat(0, px)
      ..setFloat(1, px)
      ..setFloat(2, env.t)
      ..setFloat(3, a[0] / 255)
      ..setFloat(4, a[1] / 255)
      ..setFloat(5, a[2] / 255);
    if (travels) {
      for (var i = 0; i < 4; i++) {
        s.setFloat(6 + i, _params[i]);
      }
    }
    canvas.drawRect(Rect.fromLTWH(0, 0, px, px), ui.Paint()..shader = s);
  }

  @override
  void paint(ui.Canvas canvas, double px) {
    if (_disposed) return;
    if (_shader == null) {
      if (_failed) _plain(canvas, px);
      return;
    }
    final w = math.min(px * 2, frameShaderMaxPx).roundToDouble();
    if (w >= px && w < px * 1.25) return _fill(canvas, px);
    final rec = ui.PictureRecorder();
    _fill(ui.Canvas(rec), w);
    final pic = rec.endRecording(), img = pic.toImageSync(w.toInt(), w.toInt());
    pic.dispose();
    canvas.drawImageRect(img, Rect.fromLTWH(0, 0, w, w), Rect.fromLTWH(0, 0, px, px), ui.Paint()..filterQuality = ui.FilterQuality.medium);
    img.dispose();
  }

  // Shader desteklenmiyorsa: tema renginde sade bir halka
  void _plain(ui.Canvas canvas, double px) {
    final k = px / 260, a = env.accent;
    canvas.drawCircle(
      Offset(px / 2, px / 2),
      85.75 * k,
      ui.Paint()
        ..style = ui.PaintingStyle.stroke
        ..strokeWidth = 28.5 * k
        ..shader = ui.Gradient.linear(Offset(30 * k, 30 * k), Offset(230 * k, 230 * k), [ui.Color(rgba(a, 1)), const ui.Color(0xff111111)]),
    );
  }

  @override
  void request(Iterable<String> names, double px) {}

  @override
  void drop() {}

  @override
  void dispose() {
    if (_disposed) return;
    _disposed = true;
    _shader?.dispose();
    _shader = null;
  }
}
