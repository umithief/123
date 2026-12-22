// Limited serisi: Elmas Hale ve Titanyum Türbin (Altın Kanatlar studyo.dart içindedir).
// Kutular 1024 px'lik Blender karesindeki yerlerdir; adlar React sürümüyle aynıdır (blenderFrames.ts).

// ignore_for_file: library_private_types_in_public_api

import 'dart:math' as math;

import 'package:flutter/painting.dart' show BlendMode, StrokeCap, TextAlign;

import 'cekirdek.dart';

/// Dönen parçanın açı tablosu: 4 sütun, 12 kare; her hücre [w] piksel, ardışık kareler [step] derece arayla.
class _Turn {
  const _Turn(this.w, this.step);
  final double w, step;

  static const int cols = 4, frames = 12;

  double get half => w / 2 * LPX;

  void _cell(Ctx ctx, Img img, int k, double rest, double alpha) {
    ctx
      ..save()
      ..globalAlpha *= alpha
      ..rotate(-rest * DEG)
      ..drawImage(img, (k % cols) * w, (k ~/ cols) * w, w, w, -half, -half, half * 2, half * 2)
      ..restore();
  }

  /// En yakın render açısı + kalan dönüş; [cross] açıkken sonraki açıyla harmanlanır (taş pırıltısı akıcı değişir).
  void draw(Ctx ctx, Img img, double theta, {bool cross = false, double alpha = 1}) {
    final m = theta % (frames * step), k = math.min(frames - 1, m ~/ step), rest = m - k * step, f = rest / step;
    _cell(ctx, img, k, rest, alpha);
    if (cross && f > .03) _cell(ctx, img, (k + 1) % frames, rest - step, alpha * f);
  }
}

// Numara: level verildiyse "Nº 07", verilmediyse "LIMITED"
String _edition(Env env) {
  final v = double.tryParse(env.data['level'] ?? '');
  return v == null || !v.isFinite ? 'LIMITED' : 'Nº ${math.max(1, v.round()).toString().padLeft(2, '0')}';
}

// Diyagonal ışık süpürmesi: yalnızca daha önce çizilmiş parçaların üstüne düşer
void _sheen(Ctx ctx, double p) {
  if (p <= 0 || p >= 1) return;
  final x = -190 + 380 * p, g = ctx.createLinearGradient(x - 40, -130, x + 40, 130);
  g
    ..addColorStop(0, rgba(WHITE, 0))
    ..addColorStop(.42, rgba(WHITE, .18))
    ..addColorStop(.5, rgba(WHITE, .55))
    ..addColorStop(.58, rgba(WHITE, .18))
    ..addColorStop(1, rgba(WHITE, 0));
  ctx
    ..save()
    ..blend = BlendMode.srcATop
    ..fillStyle = g
    ..fillRect(-130, -130, 260, 260)
    ..restore();
}

// ---------------- ELMAS HALE ----------------
// 24 pırlantalı platin eternity bandı yavaşça döner; tepede halo çerçeveli, tema renginde soliter taş.
// Taşlarda yıldız ışıltıları ve renkli ateş kıvılcımları, belli aralıklarla tüm mücevherde ışık süpürmesi.

const _Turn _dhBand = _Turn(728, 1.25);
const List<double> _dhStatic = [121, 53, 782, 872], _dhSol = [460, 85, 104, 102], _dhShadow = [101, 39, 848, 939];
const double _dhSweep = 7.5;
const List<RGB> _fire = [
  [255, 70, 60],
  [255, 170, 40],
  [250, 240, 90],
  [80, 255, 140],
  [70, 170, 255],
  [170, 90, 255],
];

enum _Stone { band, solitaire, halo }

class _Glint {
  _Glint(this.stone, this.i, this.life, this.size, this.rot);
  final _Stone stone;
  final int i;
  final double life, size, rot;
  double age = 0;

  (double, double) at(double theta) {
    if (stone == _Stone.solitaire) return (0, -95.5);
    final band = stone == _Stone.band, a = (band ? i * 15 + theta : i * 22.5) * DEG, r = band ? 80.5 : 15.8;
    return (r * math.cos(a), (band ? 0 : -95.5) - r * math.sin(a));
  }
}

class _Fleck {
  _Fleck(this.x, this.y, this.vx, this.vy, this.life, this.color);
  double x, y, vx, vy, age = 0;
  final double life;
  final RGB color;
}

class HaloState {
  double theta = 0, next = .2;
  final List<_Glint> glints = [];
  final List<_Fleck> flecks = [];
}

final FrameDef<HaloState> diamondHalo = FrameDef<HaloState>(
  init: (_) => HaloState(),
  step: (s, env) {
    final dt = env.dt, rnd = env.rnd;
    s
      ..theta = (s.theta + 5.5 * dt) % 3600
      ..next -= dt;
    while (s.next <= 0) {
      s.next += .09 + rnd() * .22;
      final r = rnd();
      final g = r < .2
          ? _Glint(_Stone.solitaire, 0, .8 + rnd() * .5, 9 + rnd() * 5, rnd() * .6)
          : r < .34
          ? _Glint(_Stone.halo, (rnd() * 16).floor(), .45 + rnd() * .3, 3 + rnd() * 2, rnd())
          : _Glint(_Stone.band, (rnd() * 24).floor(), .55 + rnd() * .45, 4.5 + rnd() * 4, rnd() * .8);
      s.glints.add(g);
      final (x, y) = g.at(s.theta);
      for (var k = g.stone == _Stone.solitaire ? 4 : 2; k > 0; k--) {
        final a = rnd() * TAU, sp = 6 + rnd() * 10, c = math.cos(a), n = math.sin(a);
        s.flecks.add(_Fleck(x + c * 2, y + n * 2, c * sp, n * sp, .3 + rnd() * .35, _fire[(rnd() * _fire.length).floor()]));
      }
    }
    for (final g in s.glints) {
      g.age += dt;
    }
    for (final f in s.flecks) {
      f
        ..age += dt
        ..x += f.vx * dt
        ..y += f.vy * dt
        ..vx *= 1 - 2 * dt
        ..vy *= 1 - 2 * dt;
    }
    s.glints.removeWhere((g) => g.age >= g.life);
    s.flecks.removeWhere((f) => f.age >= f.life);
  },
  draw: (s, env) {
    final ctx = env.ctx, accent = env.accent;
    final band = image('dh_band'), stat = image('dh_static'), sol = image('dh_sol'), shadow = image('dh_shadow');
    // Sıra: bant ve taç, ışık süpürmesi (yalnızca mücevherin üstüne), en alta gölge
    if (band != null) _dhBand.draw(ctx, band, s.theta, cross: true);
    if (stat != null && sol != null) {
      final crown = cachedLayer('crown', accent.join(','), ctx, (g) {
        drawFit(g, stat, _dhStatic);
        tintOver(g, stat, _dhStatic, sol, _dhSol, accent, .38);
      });
      drawLayer(ctx, crown, unitBox(_dhStatic));
    }
    _sheen(ctx, (env.t % _dhSweep) / 1.6);
    if (shadow != null) {
      ctx
        ..save()
        ..blend = BlendMode.dstOver;
      drawFit(ctx, shadow, _dhShadow);
      ctx.restore();
    }

    // Numara plakası
    if (stat != null && bigEnough(ctx)) {
      final g = ctx.createLinearGradient(-12, 93, 12, 100)
        ..addColorStop(0, 0xfff6f7f9)
        ..addColorStop(.5, 0xffa9aeb6)
        ..addColorStop(1, 0xffffffff);
      ctx
        ..save()
        ..font = '600 5.4px Georgia, "Times New Roman", serif'
        ..textAlign = TextAlign.center
        ..textBaseline = TextBase.middle
        ..fillStyle = g
        ..fillText(_edition(env), 0, 96.8)
        ..restore();
    }

    ctx
      ..save()
      ..blend = BlendMode.plus;
    for (final f in s.flecks) {
      bloom(ctx, f.x, f.y, 2.2, f.color, .55 * (1 - f.age / f.life));
    }
    final tint = mix(accent, WHITE, .55);
    for (final g in s.glints) {
      final k = math.sin(g.age / g.life * math.pi);
      final (x, y) = g.at(s.theta);
      glint4(ctx, x, y, g.size * (.6 + .4 * k), k, g.rot + g.age * .6, g.stone == _Stone.solitaire ? tint : WHITE);
    }
    ctx.restore();
  },
);

// ---------------- TİTANYUM TÜRBİN ----------------
// Isıl işlemli titanyum (bronz → mor → mavi) kompresör çarkı: rölantiden turbo dolumuna çıkar,
// emiş girdabı ve tema renginde basınç halkası parlar; tahliye valfi açılınca buhar püskürür.

const _Turn _ttRotor = _Turn(786, 10 / 3);
const List<double> _ttStatic = [42, 42, 940, 940], _ttTop = [73, 61, 878, 900], _ttShadow = [21, 28, 1003, 996];
const double _ttCycle = 9.5;

class _Puff {
  _Puff(this.x, this.y, this.vx, this.vy, this.life, this.r);
  double x, y, vx, vy, r, age = 0;
  final double life;
}

class TurbineState {
  double theta = 0, omega = 30, swirl = 0, flash = 0;
  int blown = -1;
  final List<_Puff> puffs = [];
}

final FrameDef<TurbineState> turbine = FrameDef<TurbineState>(
  init: (_) => TurbineState(),
  step: (s, env) {
    final dt = env.dt, rnd = env.rnd, u = env.t % _ttCycle, cycle = env.t ~/ _ttCycle;
    final target = u < 1.8 ? 30.0 : (u < 5.6 ? 1500.0 : 45.0), rate = u < 1.8 ? 2.0 : (u < 5.6 ? .75 : 1.5);
    s
      ..omega += (target - s.omega) * (1 - math.exp(-rate * dt))
      ..theta = (s.theta + s.omega * dt) % 36000
      ..swirl += s.omega * .55 * dt;
    if (u >= 5.6 && s.blown != cycle) {
      // Tahliye valfi: buhar püskürmesi ve basınç flaşı
      s
        ..blown = cycle
        ..flash = 1;
      for (var i = 0; i < 26; i++) {
        final a = (-35 + (rnd() - .5) * 30) * DEG, sp = 40 + rnd() * 70, c = math.cos(a), n = -math.sin(a);
        s.puffs.add(_Puff(c * 112, n * 112, c * sp + (rnd() - .5) * 20, n * sp + (rnd() - .5) * 20, .8 + rnd() * .7, 3 + rnd() * 4));
      }
    }
    s.flash = max2(0, s.flash - dt * 1.6);
    for (final p in s.puffs) {
      p
        ..age += dt
        ..x += p.vx * dt
        ..y += p.vy * dt
        ..vx *= 1 - 1.8 * dt
        ..vy *= 1 - 1.8 * dt
        ..r += 9 * dt;
    }
    s.puffs.removeWhere((p) => p.age >= p.life);
  },
  draw: (s, env) {
    final ctx = env.ctx, accent = env.accent;
    final rotor = image('tt_rotor'), blur = image('tt_blur'), stat = image('tt_static'), top = image('tt_top'), shadow = image('tt_shadow');
    if (shadow != null) drawFit(ctx, shadow, _ttShadow);
    final boost = clamp((s.omega - 120) / 1000);
    if (rotor != null) {
      // Orta hızda birkaç kopya hareket bulanıklığı verir; yüksek hızda bulanık render üste biner
      final n = s.omega > 600 ? 1 : (s.omega > 160 ? 3 : (s.omega > 70 ? 2 : 1)), spread = min2(_ttRotor.step * 1.5, s.omega / 60);
      for (var i = 0; i < n; i++) {
        _ttRotor.draw(ctx, rotor, s.theta - (n > 1 ? spread * i / (n - 1) : 0), cross: n == 1, alpha: 1 / (i + 1));
      }
    }
    final haze = clamp((s.omega - 260) / 650) * .88, half = _ttRotor.half;
    if (blur != null && haze > .01) {
      ctx
        ..save()
        ..globalAlpha = haze
        ..drawImage(blur, -half, -half, half * 2, half * 2)
        ..restore();
    }
    // Emiş girdabı: merkeze doğru kıvrılan hava çizgileri
    if (boost > .05) {
      ctx
        ..save()
        ..blend = BlendMode.plus
        ..lineCap = StrokeCap.round
        ..strokeStyle = rgbaOf(205, 228, 255, .16 * boost)
        ..lineWidth = 1.4;
      for (var j = 0; j < 14; j++) {
        final a0 = (j * 360 / 14 - s.swirl * .35) * DEG;
        ctx.beginPath();
        for (var q = 0; q <= 12; q++) {
          final f = q / 12, r = 96 - 22 * f, a = a0 + f * .9, x = r * math.cos(a), y = r * math.sin(a);
          q == 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    // Gövde: eloksal flanş tema renginde
    if (stat != null) {
      final body = cachedLayer('body', '${accent.join(',')}|${top != null}', ctx, (g) {
        drawFit(g, stat, _ttStatic);
        g.save();
        annulus(g, 106.2, 119.5);
        g.clip();
        drawFit(g, multiplied('tt_static', stat, accent, null, .18), _ttStatic);
        g.restore();
        if (top != null) drawFit(g, top, _ttTop);
      });
      drawLayer(ctx, body, unitBox(_ttStatic));
    }
    // Basınç halkası: dudak iç kenarında tema renginde parlama
    final glow = .55 * boost + .9 * s.flash;
    if (glow > .02) {
      final g = ctx.createRadialGradient(0, 0, 93, 0, 0, 104)
        ..addColorStop(0, rgba(accent, 0))
        ..addColorStop(.45, rgbaMix(accent, WHITE, .3, .5 * glow))
        ..addColorStop(1, rgba(accent, 0));
      ctx
        ..save()
        ..blend = BlendMode.plus
        ..fillStyle = g;
      annulus(ctx, 93, 104);
      ctx
        ..fill()
        ..restore();
    }
    // Tahliye buharı
    for (final p in s.puffs) {
      final g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r)
        ..addColorStop(0, rgbaOf(235, 242, 250, .32 * (1 - p.age / p.life)))
        ..addColorStop(1, rgbaOf(235, 242, 250, 0));
      ctx
        ..fillStyle = g
        ..beginPath()
        ..arc(p.x, p.y, p.r, 0, TAU)
        ..fill();
    }
    if (s.flash > .01) {
      ctx
        ..save()
        ..blend = BlendMode.plus
        ..strokeStyle = rgbaMix(accent, WHITE, .4, .6 * s.flash)
        ..lineWidth = 1.6 + 3 * s.flash
        ..beginPath()
        ..arc(0, 0, 104 + (1 - s.flash) * 22, 0, TAU)
        ..stroke()
        ..restore();
    }
  },
);
