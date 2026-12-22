// ULTRA serisi ve başarı çerçeveleri: 18 sahne.
// Adlar React sürümüyle aynıdır (blender*.ts, premiumFrames.ts); iki sürüm yan yana karşılaştırılabilir.

// ignore_for_file: constant_identifier_names, non_constant_identifier_names

import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/painting.dart' show BlendMode, StrokeCap, StrokeJoin, TextAlign;

import 'cekirdek.dart';
import 'orgu.dart';

final RED = <double>[255, 59, 48];

// ============================================================================
// 1) APEX — gece virajında uzun pozlama: stop ve far ışıkları eğik yörüngelerde iz bırakır
// ============================================================================
class Comet {
  Comet({
    required this.a,
    required this.b,
    required this.rot,
    required this.prec,
    required this.th,
    required this.speed,
    this.color,
    required this.len,
    required this.w,
  });
  double a;
  double b;
  double rot;
  double prec;
  double th;
  double speed;
  RGB? color;
  double len;
  double w;
}

class ApexState {
  ApexState({required this.comets});
  List<Comet> comets;
}

final apex = FrameDef<ApexState>(
  init: (Env _) => ApexState(
    comets: <Comet>[
      Comet(a: 91.6, b: 80.4, rot: 20 * DEG, prec: 4 * DEG, th: 0, speed: 2.3, color: <double>[255, 40, 40], len: 2.6, w: 3.4),
      Comet(a: 91.6, b: 80.4, rot: 20 * DEG, prec: 4 * DEG, th: math.pi, speed: 2.3, color: <double>[255, 40, 40], len: 1.8, w: 2.6),
      Comet(a: 91, b: 80, rot: 140 * DEG, prec: -3 * DEG, th: 1, speed: -3.1, color: <double>[255, 240, 205], len: 3.1, w: 3.2),
      Comet(a: 90, b: 82, rot: 260 * DEG, prec: 5 * DEG, th: 4, speed: 1.7, color: null, len: 2.4, w: 3.6),
    ],
  ),
  step: (ApexState s, Env env) {
    final dt = env.dt;
    // Yakın tarafta (alt yarı) hızlanır: derinlik hissi
    for (final c in s.comets) {
      c.th += c.speed * (1 + 0.35 * math.sin(c.th)) * dt;
    }
  },
  draw: (ApexState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    if (!(drawBody(ctx, 'ap', accent, keep: 0.12))) return;
    ctx.save();
    annulus(ctx, 77.6, 94.2);
    ctx.clip();
    ctx.blend = BlendMode.plus;
    ctx.lineCap = StrokeCap.round;
    final N = 44;
    for (final c in s.comets) {
      final col = c.color ?? accent;
      final rot = c.rot + c.prec * t;
      final cr = math.cos(rot), sr = math.sin(rot);
      (double, double) pt(double th) {
        final x = c.a * math.cos(th), y = c.b * math.sin(th);
        return (x * cr - y * sr, x * sr + y * cr);
      }

      // Yörüngenin soluk hayaleti
      ctx.strokeStyle = rgba(col, 0.16);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, c.a, c.b, rot, 0, TAU);
      ctx.stroke();

      final dir = c.speed.sign;
      var (px, py) = pt(c.th);
      for (var i = 1; i <= N; i++) {
        final k = i / N;
        final th = c.th - dir * c.len * k;
        final (x, y) = pt(th);
        final depth = 0.65 + 0.35 * math.sin(th);
        final fade = (1 - k) * (1 - k);
        ctx.strokeStyle = rgba(col, fade * 0.16);
        ctx.lineWidth = c.w * 3.6 * depth * (1 - k * 0.6);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.strokeStyle = rgbaMix(col, WHITE, 0.35 * (1 - k), fade);
        ctx.lineWidth = c.w * depth * (1 - k * 0.75);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
        px = x;
        py = y;
      }
      final (hx, hy) = pt(c.th);
      bloom(ctx, hx, hy, 9 * (0.7 + 0.3 * math.sin(c.th)), col, 0.95);
    }
    ctx.restore();
    sweepBody(ctx, 'ap', t + 1.5, 6.2);
  },
);

// ============================================================================
// 2) REDLINE — 1'den 6'ya vites büyüten devir göstergesi: şok dalgası, tepe iğnesi, kesici kıvılcımı
// ============================================================================
class RedlineShock {
  RedlineShock({required this.age, required this.strong});
  double age;
  bool strong;
}

class RedlineSpark {
  RedlineSpark({required this.x, required this.y, required this.vx, required this.vy, required this.life});
  double x;
  double y;
  double vx;
  double vy;
  double life;
}

class RedlineState {
  RedlineState({
    required this.gear,
    required this.rpm,
    required this.phase,
    required this.timer,
    required this.peak,
    required this.flash,
    required this.shocks,
    required this.sparks,
  });
  double gear;
  double rpm;
  String phase;
  double timer;
  double peak;
  double flash;
  List<RedlineShock> shocks;
  List<RedlineSpark> sparks;
}

final UP_RATE = <double>[0.95, 0.72, 0.56, 0.46, 0.39, 0.33];

final redline = FrameDef<RedlineState>(
  init: (Env _) => RedlineState(gear: 0, rpm: 0.24, phase: 'idle', timer: 0.6, peak: 0, flash: 0, shocks: <RedlineShock>[], sparks: <RedlineSpark>[]),
  step: (RedlineState s, Env env) {
    final dt = env.dt;
    final t = env.t;
    final rnd = env.rnd;
    if (s.phase == 'idle') {
      s.rpm = lerp(s.rpm, 0.24 + 0.015 * math.sin(t * 9), 0.2);
      if ((s.timer -= dt) <= 0) {
        s.phase = 'up';
        s.gear = 1;
      }
    } else if (s.phase == 'up') {
      s.rpm += UP_RATE[(s.gear - 1).toInt()] * dt;
      if (s.rpm >= 0.97) {
        if (s.gear < 6) {
          s.gear++;
          s.rpm = 0.56 + 0.03 * s.gear;
          s.flash = 1;
          s.shocks.add(RedlineShock(age: 0, strong: true));
        } else {
          s.phase = 'limiter';
          s.timer = 1.5;
        }
      }
    } else if (s.phase == 'limiter') {
      s.rpm = 0.955 + 0.04 * math.sin(t * 38).abs();
      for (var i = 0; i < 2; i++) {
        final a = 45 * DEG + (rnd() - 0.5) * 0.3, v = 60 + rnd() * 80;
        s.sparks.add(RedlineSpark(x: 99 * math.cos(a), y: 99 * math.sin(a), vx: v * math.cos(a - 0.9), vy: v * math.sin(a - 0.9), life: 0.25 + rnd() * 0.3));
      }
      if ((s.timer -= dt) <= 0) s.phase = 'down';
    } else {
      s.rpm -= 0.55 * dt;
      if (s.rpm < 0.42 && s.gear > 1) {
        s.gear--;
        s.rpm = 0.63;
        s.shocks.add(RedlineShock(age: 0, strong: false));
      }
      if (s.gear == 1 && s.rpm < 0.3) {
        s.phase = 'idle';
        s.gear = 0;
        s.timer = 1.3;
      }
    }
    s.peak = max2(s.peak - 0.14 * dt, s.rpm);
    s.flash = max2(0, s.flash - dt * 3.2);
    for (final k in s.shocks) {
      k.age += dt;
    }
    s.shocks.removeWhere((k) => k.age >= 0.7);
    for (final p in s.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 160 * dt;
      p.life -= dt;
    }
    s.sparks.removeWhere((p) => p.life <= 0);
  },
  draw: (RedlineState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final limiter = s.phase == 'limiter';
    if (!(drawBody(ctx, 'rl', null))) return;
    final A0 = 135 * DEG, SW = 270 * DEG, on = image('rl_on'), split = A0 + SW * 0.833;
    sweepBody(ctx, 'rl', t + 1.2, 6.6);
    ctx.save();
    ctx.blend = BlendMode.plus;
    void slice(double a, double b) {
      ctx.beginPath();
      ctx.arc(0, 0, 131, a, b);
      ctx.arc(0, 0, 60, b, a, true);
      ctx.closePath();
      ctx.clip();
    }

    if (on != null) {
      // 54 ışık borusu: tema renginden kırmızıya; ibre yerine ışığın kendisi yükselir
      final bars = cachedLayer('bars', accent.join(','), ctx, (g) {
        for (final (a, b, c) in <(double, double, RGB)>[(A0 - 0.12, split, accent), (split, A0 + SW + 0.12, RED)]) {
          g.save();
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, 131, a, b);
          g.closePath();
          g.clip();
          drawFit(g, lightTint('rl_on', on, c), UP('rl')['on']);
          g.restore();
        }
        softGlow(g, 5, 0.5);
      });
      final full = (s.rpm * 54).floor(), part = s.rpm * 54 - full;
      double at(double i) => A0 + (SW * i) / 54;
      ctx.save();
      slice(A0 - 0.12, at(full.toDouble()));
      drawLayer(ctx, bars, FULL);
      if (s.flash > 0.02) {
        ctx.globalAlpha = s.flash * 0.7;
        drawLayer(ctx, bars, FULL);
      }
      ctx.restore();
      if (part > 0.05 && full < 54) {
        ctx.save();
        slice(at(full.toDouble()), at(full + 1.0));
        ctx.globalAlpha = part;
        drawLayer(ctx, bars, FULL);
        ctx.restore();
      }
    }
    if (limiter) {
      annulus(ctx, 73.5, 94.5);
      ctx.fillStyle = rgba(RED, 0.10 + 0.14 * math.sin(t * 38).abs());
      ctx.fill();
    }
    // Tepe çizgisi: ulaşılan en yüksek devirde asılı kalır, yavaşça düşer
    final pa = A0 + SW * clamp(s.peak), pc = math.cos(pa), ps = math.sin(pa);
    ctx.lineCap = StrokeCap.round;
    for (final [w, al] in <List<double>>[
      [4, 0.25],
      [1.3, 1],
    ]) {
      ctx.strokeStyle = rgbaOf(255, 255, 255, al);
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(75.5 * pc, 75.5 * ps);
      ctx.lineTo(93.5 * pc, 93.5 * ps);
      ctx.stroke();
    }
    ctx.restore();

    // Vites göstergesi
    final pop = 1 + s.flash * 0.3,
        gc = s.gear == 0
            ? <double>[52, 230, 120]
            : limiter
            ? RED
            : <double>[255, 255, 255];
    ctx.save();
    ctx.translate(0, 87.1);
    ctx.scale(pop, pop);
    ctx.font = 'italic 900 13.5px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    ctx.fillStyle = rgba(gc, 1);
    ctx.fillText(s.gear == 0 ? 'N' : str(s.gear), -0.5, 0.4);
    ctx.blend = BlendMode.plus;
    bloom(ctx, 0, 0, 12, gc, 0.22 + 0.4 * s.flash);
    ctx.restore();

    // Vites şok dalgaları ve kesici kıvılcımları (çerçevenin dışına taşar)
    for (final k in s.shocks) {
      final q = k.age / 0.7;
      ctx.strokeStyle = rgba(accent, (1 - q) * (k.strong ? 0.7 : 0.3));
      ctx.lineWidth = (k.strong ? 2.6 : 1.4) * (1 - q) + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 27 * (1 - (1 - q) * (1 - q)), 0, TAU);
      ctx.stroke();
    }
    ctx.lineWidth = 1.1;
    for (final p in s.sparks) {
      ctx.strokeStyle = rgba(<double>[255, 170, 40], clamp(p.life * 4));
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
      ctx.stroke();
    }
  },
);

// ============================================================================
// 3) RÜZGAR TÜNELİ — avatarın etrafından akan hava: silindir çevresinde potansiyel akış,
//    hıza göre renklenen akım çizgileri ve yüzeyde basınç haritası
// ============================================================================
final TRAIL = 44;

class Streak {
  Streak({required this.x, required this.y, required this.seed, required this.n, required this.head, required this.px, required this.py, required this.ps});
  double x;
  double y;
  double seed;
  double n;
  double head;
  Float32List px;
  Float32List py;
  Float32List ps;
}

final FLOW_R = 86.0;
final FLOW_U = 62.0;

final COOL = <double>[86, 124, 170];

(double, double) flow(double x, double y, double t, double seed) {
  final r2 = max2(x * x + y * y, FLOW_R * FLOW_R * 0.9);
  final k = (FLOW_R * FLOW_R) / (r2 * r2);
  var u = FLOW_U * (1 - k * (x * x - y * y));
  var v = -FLOW_U * 2 * k * x * y;
  if (x > 0) {
    // Arkadaki iz bölgesi: akış yavaşlar ve çalkalanır
    final wake = math.exp(-(y / 38) * (y / 38)) * min2(1, x / 60);
    u *= 1 - 0.4 * wake;
    v += wake * 20 * math.sin(t * 5 + x * 0.09 + seed * 9);
  }
  return (u, v);
}

RGB speedColor(double sp, RGB accent) => sp < 1 ? mix(COOL, accent, clamp((sp - 0.45) / 0.55)) : mix(accent, RED, clamp((sp - 1.25) / 0.6));

class WindTunnelState {
  WindTunnelState({required this.streaks});
  List<Streak> streaks;
}

final windTunnel = FrameDef<WindTunnelState>(
  init: (Env env) {
    final rnd = env.rnd;
    return WindTunnelState(
      streaks: List.generate(
        90,
        (_) => Streak(
          x: -128 + rnd() * 256,
          y: (rnd() - 0.5) * 236,
          seed: rnd(),
          n: 0,
          head: 0,
          px: Float32List(TRAIL),
          py: Float32List(TRAIL),
          ps: Float32List(TRAIL),
        ),
      ),
    );
  },
  step: (WindTunnelState s, Env env) {
    final dt = env.dt;
    final t = env.t;
    final rnd = env.rnd;
    for (final p in s.streaks) {
      final r = hypot(p.x, p.y);
      if (p.x > 130 || r > 134 || r < FLOW_R - 1) {
        p.x = -128;
        p.y = (rnd() - 0.5) * 236;
        p.n = 0;
      }
      final (u, v) = flow(p.x, p.y, t, p.seed);
      p.x += u * dt;
      p.y += v * dt;
      p.head = (p.head + 1) % TRAIL;
      p.px[p.head.toInt()] = p.x;
      p.py[p.head.toInt()] = p.y;
      p.ps[p.head.toInt()] = hypot(u, v) / FLOW_U;
      if (p.n < TRAIL) p.n++;
    }
  },
  draw: (WindTunnelState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    // Parçalar renk (10) ve saydamlık (12) basamaklarına toplanır: binlerce çizgi yerine en çok 120 çizim
    final lines = List<List<double>?>.filled(130, null);
    for (final p in s.streaks) {
      var last = -1.0; // aynı basamakta süren iz tek çizgi olarak sürer
      for (var j = 0; j < p.n - 1; j++) {
        final i0 = (p.head - j + TRAIL) % TRAIL, i1 = (p.head - j - 1 + TRAIL) % TRAIL, x = p.px[i0.toInt()], y = p.py[i0.toInt()];
        final al = ((1 - j / p.n) * clamp((128 - hypot(x, y)) / 30) * 12).round();
        final b = al > 0 ? (clamp(p.ps[i0.toInt()] / 2) * 9).round() * 13 + al : -1;
        if (b >= 0) (lines[b] ??= <double>[]).addAll([b == last ? 1 : 0, x, y, p.px[i1.toInt()], p.py[i1.toInt()]]);
        last = b.toDouble();
      }
    }
    ctx.lineCap = StrokeCap.butt;
    ctx.lineJoin = StrokeJoin.round;
    ctx.lineWidth = 1.5;
    for (final (i, q) in lines.indexed) {
      if (q == null) continue;
      ctx.strokeStyle = rgba(speedColor(((i / 13).floor() / 9) * 2, accent), ((i % 13) / 12) * 0.9);
      ctx.beginPath();
      for (var j = 0; j < q.length; j += 5) {
        if (q[j] == 0) ctx.moveTo(q[j + 1], q[j + 2]);
        ctx.lineTo(q[j + 3], q[j + 4]);
      }
      ctx.stroke();
    }
    // Yüzey basınç haritası: önde durma noktası sıcak, omuzlarda hızlanan akış soğuk; gövdeye boya gibi işlenir
    final ready = drawBody(
      ctx,
      'wd',
      null,
      key: accent.join(','),
      keep: 0.16,
      fill: (q) {
        final g = q.createConicGradient(0, 0, 0);
        for (var i = 0; i <= 72; i++) {
          g.addColorStop(i / 72, rgbaMix(speedColor(2 * math.sin((i / 72) * TAU).abs(), accent), WHITE, 0.08, 1));
        }
        return g;
      },
    );
    if (!ready) return;
    ctx.save();
    ctx.blend = BlendMode.plus;
    // sınır tabakası boyunca önden arkaya kayan basınç dalgaları
    for (var i = 0; i < 6; i++) {
      final u = (t * 0.42 + (i >> 1) / 3) % 1, a = math.pi * (1 - u) * (i % 2 != 0 ? 1 : -1), sn = math.sin(a).abs();
      bloom(ctx, 78.7 * math.cos(a), 78.7 * math.sin(a), 13, mix(speedColor(2 * sn, accent), WHITE, 0.25), 0.5 * math.sin(math.pi * u));
    }
    ctx.restore();
    sweepBody(ctx, 'wd', t + 1.5, 5.6);
    bloom(ctx, -FLOW_R - 15, 0, 11, RED, 0.5 + 0.15 * math.sin(t * 4));
  },
);

// ============================================================================
// 4) GECE YOLU — avatarı saran asfalt: far huzmesi şerit çizgilerini ve kedi gözlerini aydınlatır,
//    karşıdan gelen motorla selamlaşma anında parlar
// ============================================================================
double angAhead(double target, double src, double dir) => ((target - src) * dir) % TAU;

double beam(double d) => d < 2.2 ? math.exp(-d / 0.75) * clamp(d / 0.05) : 0;

class NightRoadState {
  NightRoadState({required this.bike, required this.onc});
  double bike;
  double onc;
}

final nightRoad = FrameDef<NightRoadState>(
  init: (Env _) => NightRoadState(bike: -1.2, onc: 2.2),
  step: (NightRoadState s, Env env) {
    final dt = env.dt;
    s.bike += 0.95 * dt;
    s.onc -= 0.62 * dt;
  },
  draw: (NightRoadState s, Env env) {
    final ctx = env.ctx;
    final accent = env.accent;
    final day = image('nr_lit'), mask = image('nr_mask');
    if (day == null || mask == null || !(drawBody(ctx, 'nr', accent, keep: 0.1))) return;
    double lit(double a) => clamp(beam(angAhead(a, s.bike, 1)) + 0.8 * beam(angAhead(a, s.onc, -1)));
    // Farların aydınlattığı bölge: yolun ışıklı render'ı huzme maskesinin altında açılır
    final road = cachedLayer('road', accent.join(','), ctx, (g) {
      drawFit(g, day, UP('nr')['lit']);
      drawFit(g, multiplied('nr_dash', mask, accent), UP('nr')['mask']);
      g.blend = BlendMode.plus;
      g.globalAlpha = 0.35;
      drawFit(g, day, UP('nr')['lit']);
    });
    // Huzme: fardan dar çıkar, ilerledikçe yolun enine açılıp söner (piksel piksel hesaplanan yumuşak maske)
    Img cone(double dir, double lane) => cachedLayer('cone${str(dir)}', '', ctx, (g) => coneMask(g, dir, lane));
    for (final [dir, lane, ang, a] in <List<double>>[
      [1, 91.2, s.bike, 1],
      [-1, 80.8, s.onc, 0.9],
    ]) {
      final box = <double>[130, 130, -130, -130];
      for (var i = 0; i <= 12; i++)
        for (final r in <double>[70, 108]) {
          final q = ang + dir * (0.07 + i * 0.13), x = r * math.cos(q), y = r * math.sin(q);
          box[0] = min2(box[0], x - 2);
          box[1] = min2(box[1], y - 2);
          box[2] = max2(box[2], x + 2);
          box[3] = max2(box[3], y + 2);
        }
      reveal(ctx, road, <(Img, double, double)>[(cone(dir, lane), ang, a)], box: box, slot: dir > 0 ? 0 : 1);
    }
    // Cam kedi gözleri
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var i = 0; i < 24; i++) {
      for (final (r, off) in [(97.7, 0.0), (74.8, 0.5)]) {
        final a = ((i + off) / 24) * TAU, I = lit(a);
        if (I > 0.06) bloom(ctx, r * math.cos(a), r * math.sin(a), 3 + 3 * I, <double>[255, 214, 140], I);
      }
    }
    ctx.restore();
    // Motorlar: stop lambası izi, gövde, far
    final pass = clamp(1 - math.atan2(math.sin(s.bike - s.onc), math.cos(s.bike - s.onc)).abs() / 0.22);
    void rider(double ang, double r, double dir, RGB head) {
      ctx.lineCap = StrokeCap.round;
      for (var i = 0; i < 14; i++) {
        final a0 = ang - dir * (0.085 + i * 0.03), a1 = a0 - dir * 0.034;
        ctx.strokeStyle = rgbaOf(255, 30, 30, (1 - i / 14) * 0.85);
        ctx.lineWidth = 2 * (1 - i / 18);
        ctx.beginPath();
        ctx.arc(0, 0, r, min2(a0, a1), max2(a0, a1));
        ctx.stroke();
      }
      drawBike(ctx, r * math.cos(ang), r * math.sin(ang), ang + dir * math.pi / 2, 15.5, dir > 0 ? accent : <double>[225, 230, 240], 'bike${str(dir)}');
      final hx = r * math.cos(ang + dir * 0.1), hy = r * math.sin(ang + dir * 0.1);
      ctx.blend = BlendMode.plus;
      bloom(ctx, hx, hy, 5.5 + pass * 9, head, 0.9);
      ctx.blend = BlendMode.srcOver;
    }

    ctx.save();
    rider(s.onc, 80.8, -1, <double>[214, 232, 255]);
    rider(s.bike, 91.2, 1, <double>[255, 240, 205]);
    ctx.restore();
  },
);

// ============================================================================
// 5) VOLT — şarj dolar, terminaller arasında ark atlar, dolunca tam boşalma ve korona
// ============================================================================
class Arc {
  Arc({required this.i, required this.life, required this.max});
  double i;
  double life;
  double max;
}

final CYAN = <double>[90, 225, 255];

final TERMINALS = 8;

double termAngle(double i) => ((i + 0.5) / TERMINALS) * TAU - math.pi / 2;

class VoltState {
  VoltState({required this.charge, required this.burst, required this.arcs, required this.shock});
  double charge;
  double burst;
  List<Arc> arcs;
  double shock;
}

final volt = FrameDef<VoltState>(
  init: (Env _) => VoltState(charge: 0.15, burst: 0, arcs: <Arc>[], shock: 9),
  step: (VoltState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    if (s.burst > 0) {
      s.burst -= dt;
      s.charge = max2(0, s.charge - dt * 1.3);
      if (s.arcs.length < 10) s.arcs.add(Arc(i: ((rnd() * TERMINALS).toInt()).toDouble(), life: 0.16, max: 0.16));
    } else {
      s.charge += dt / 3.4;
      if (rnd() < (0.4 + 5.5 * s.charge * s.charge) * dt) {
        final max = 0.18 + rnd() * 0.3;
        s.arcs.add(Arc(i: ((rnd() * TERMINALS).toInt()).toDouble(), life: max, max: max));
      }
      if (s.charge >= 1) {
        s.charge = 1;
        s.burst = 0.95;
        s.shock = 0;
      }
    }
    s.shock += dt;
    for (final a in s.arcs) {
      a.life -= dt;
    }
    s.arcs.removeWhere((a) => a.life <= 0);
  },
  draw: (VoltState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final rnd = env.rnd;
    if (!(drawBody(ctx, 'vo', null))) return;
    final bursting = s.burst > 0;
    sweepBody(ctx, 'vo', t + 1.8, 6.4);
    if (bursting) {
      annulus(ctx, 78.6, 92);
      ctx.fillStyle = rgba(CYAN, 0.2 * clamp(s.burst / 0.95) * (0.6 + 0.4 * rnd()));
      ctx.fill();
    }

    // Şarj halkası: cam kanalın içinde dolan ışık
    final cc = bursting ? mix(accent, CYAN, 0.6) : accent, end = -math.pi / 2 + TAU * s.charge;
    ctx.save();
    ctx.blend = BlendMode.plus;
    ctx.lineCap = StrokeCap.butt;
    for (final [w, al] in <List<double>>[
      [7, 0.14],
      [3.6, 0.32],
      [1.7, 1],
    ]) {
      ctx.strokeStyle = rgba(w < 2 ? mix(cc, WHITE, 0.25) : cc, al);
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, 96.5, -math.pi / 2, end);
      ctx.stroke();
    }
    bloom(ctx, 96.5 * math.cos(end), 96.5 * math.sin(end), 8, cc, 0.9);
    ctx.restore();

    // Arklar: her karede yeniden üretilir, titreşir
    final hot = <double>{};
    ctx.lineCap = StrokeCap.round;
    ctx.lineJoin = StrokeJoin.round;
    void bolt(List<(double, double)> pts, double k) {
      for (final (w, c, a) in <(double, RGB, double)>[(5.5, CYAN, 0.2), (2.3, mix(CYAN, WHITE, 0.3), 0.6), (0.9, WHITE, 1.0)]) {
        ctx.strokeStyle = rgba(c, a * k);
        ctx.lineWidth = w;
        ctx.beginPath();
        for (final (j, (x, y)) in pts.indexed) {
          j != 0 ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    }

    ctx.blend = BlendMode.plus;
    for (final arc in s.arcs) {
      final a0 = termAngle(arc.i), a1 = termAngle(arc.i + 1);
      hot.add(arc.i % TERMINALS);
      hot.add((arc.i + 1) % TERMINALS);
      final n = 13, pts = <(double, double)>[];
      for (var j = 0; j <= n; j++) {
        final q = j / n, env = math.sin(math.pi * q);
        final a = lerp(a0, a1, q) + (rnd() - 0.5) * 0.05 * env;
        final r = 85 + (rnd() - 0.5) * 15 * env;
        pts.add((r * math.cos(a), r * math.sin(a)));
      }
      bolt(pts, clamp(arc.life / arc.max * 1.6));
    }
    ctx.blend = BlendMode.srcOver;

    // Tam boşalmada dışarı doğru korona dalları ve şok halkası
    if (bursting) {
      ctx.lineWidth = 1.1;
      for (var i = 0; i < TERMINALS; i++) {
        if (rnd() < 0.45) continue;
        var a = termAngle(i.toDouble()) + (rnd() - 0.5) * 0.3, r = 100.0;
        ctx.strokeStyle = rgba(<double>[0, 170, 240], 0.85 * clamp(s.burst / 0.5));
        ctx.beginPath();
        ctx.moveTo(r * math.cos(a), r * math.sin(a));
        for (var j = 0; j < 5; j++) {
          r += 3 + rnd() * 4;
          a += (rnd() - 0.5) * 0.12;
          ctx.lineTo(r * math.cos(a), r * math.sin(a));
        }
        ctx.stroke();
      }
    }
    if (s.shock < 0.6) {
      final q = s.shock / 0.6;
      ctx.strokeStyle = rgba(<double>[0, 170, 240], (1 - q) * 0.7);
      ctx.lineWidth = 2.4 * (1 - q) + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 26 * (1 - (1 - q) * (1 - q)), 0, TAU);
      ctx.stroke();
    }
    // Kutup başlarında ark parlaması
    ctx.blend = BlendMode.plus;
    for (final i in hot) {
      final a = termAngle(i);
      bloom(ctx, 85 * math.cos(a), 85 * math.sin(a), 9, CYAN, 0.75 + 0.2 * math.sin(t * 60));
    }
    ctx.blend = BlendMode.srcOver;
  },
);

// ============================================================================
// 6) ALTIN SERİ — işlenmiş altın: dönen yansımalar, birbirine geçen giyoş deseni,
//    elmas taşlar, yıldız parıltıları ve altın tozu
// ============================================================================
final GOLD_DUST = <double>[196, 146, 30];

class Glint {
  Glint({required this.a, required this.r, required this.age, required this.life, required this.size});
  double a;
  double r;
  double age;
  double life;
  double size;
}

class Dust {
  Dust({required this.a, required this.r, required this.w, required this.ph, required this.size});
  double a;
  double r;
  double w;
  double ph;
  double size;
}

void star(Ctx ctx, double x, double y, double size, double rot, double alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = rgbaOf(255, 255, 255, alpha);
  ctx.beginPath();
  for (var i = 0; i < 8; i++) {
    final r = i % 2 != 0 ? size * 0.16 : size * (i % 4 != 0 ? 0.6 : 1.0), a = (i / 8) * TAU;
    ctx.lineTo(r * math.cos(a), r * math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

class GoldState {
  GoldState({required this.glints, required this.dust, required this.next});
  List<Glint> glints;
  List<Dust> dust;
  double next;
}

final gold = FrameDef<GoldState>(
  init: (Env env) {
    final rnd = env.rnd;
    return GoldState(
      glints: <Glint>[],
      next: 0.2,
      dust: List.generate(
        30,
        (_) => Dust(a: rnd() * TAU, r: 103 + rnd() * 20, w: (0.08 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.9),
      ),
    );
  },
  step: (GoldState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
    for (final g in s.glints) {
      g.age += dt;
    }
    s.glints.removeWhere((g) => g.age >= g.life);
    if ((s.next -= dt) <= 0) {
      s.next = 0.22 + rnd() * 0.4;
      s.glints.add(Glint(a: rnd() * TAU, r: rnd() < 0.5 ? 74.6 : 96 + rnd() * 4, age: 0, life: 0.55 + rnd() * 0.4, size: 4 + rnd() * 6));
    }
  },
  draw: (GoldState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    if (!(drawBody(ctx, 'go', null))) return;
    // Işık turu: döküm altının üzerinden geçerken dört zümrüt kesim elması sırayla yakar
    sweepBody(ctx, 'go', t + 1.4, 4.8, 2.8, 0.75);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var i = 0; i < 4; i++) {
      final a = (i / 4) * TAU - math.pi / 2, u = ((t * 0.62 + i * 0.25) % 1) / 0.32;
      if (u < 1)
        glint4(ctx, 87.2 * math.cos(a) - 1.5, 87.2 * math.sin(a) - 2, 7.5 * (0.6 + 0.4 * math.sin(u * math.pi)), math.sin(u * math.pi), 0.3 + u * 0.5, <double>[
          226,
          240,
          255,
        ]);
    }
    ctx.restore();

    // Yıldız parıltıları ve çerçevenin dışında süzülen altın tozu
    for (final g in s.glints) {
      final q = math.sin(math.pi * (g.age / g.life));
      glint4(ctx, g.r * math.cos(g.a), g.r * math.sin(g.a), g.size * 0.62 * (0.6 + 0.4 * q), q, g.age * 0.8, <double>[255, 236, 184]);
    }
    for (final d in s.dust) {
      final tw = 0.5 + 0.5 * math.sin(t * 2.4 + d.ph);
      ctx.fillStyle = rgba(GOLD_DUST, 0.25 + 0.7 * tw);
      ctx.beginPath();
      ctx.arc(d.r * math.cos(d.a), d.r * math.sin(d.a) + 2 * math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU);
      ctx.fill();
    }
  },
);

// Çerçeve ekranda yeterince büyükse küçük metinler (pusula harfleri, tur süresi) çizilir
bool showText(Ctx ctx) => ctx.getTransform().a * 200 > 140;

// ============================================================================
// 7) TİTANYUM KIVILCIM — tema renginde diz kaydırağı asfaltı sıyırır: kıvılcımlar yerçekimiyle savrulur,
//    titanyum parçalar havada patlar, arkada beyazdan kızıla soğuyan bir iz kalır
// ============================================================================
class Spark {
  Spark({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max, required this.w, required this.burst});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
  double w;
  bool burst;
}

// k = 1 en sıcak (beyaz), k = 0 soğumuş (koyu kızıl)
RGB heat(double k) => k > 0.66
    ? mix(<double>[255, 185, 70], <double>[255, 250, 228], (k - 0.66) / 0.34)
    : k > 0.33
    ? mix(<double>[225, 60, 18], <double>[255, 185, 70], (k - 0.33) / 0.33)
    : mix(<double>[70, 12, 10], <double>[225, 60, 18], k / 0.33);

final SPARK_R = 91.7;

class SparksState {
  SparksState({required this.th, required this.list, required this.acc});
  double th;
  List<Spark> list;
  double acc;
}

final sparks = FrameDef<SparksState>(
  init: (Env _) {
    return SparksState(th: -math.pi / 2, list: <Spark>[], acc: 0);
  },
  step: (SparksState s, Env env) {
    final dt = env.dt;
    final t = env.t;
    final rnd = env.rnd;
    s.th += (1.6 + 1.1 * pow2(math.sin(t * 0.8), 2)) * dt;
    s.acc += dt * 440 * (0.6 + 0.4 * pow2(math.sin(t * 2.1), 2));
    final c = math.cos(s.th), sn = math.sin(s.th);
    while (s.acc >= 1) {
      s.acc -= 1;
      if (s.list.length > 700) continue;
      // Kıvılcımlar hareketin tersine ve dışa doğru fırlar
      final back = 80 + rnd() * 200, out = 10 + rnd() * 90, max = 0.35 + rnd() * 0.65;
      s.list.add(
        Spark(
          x: SPARK_R * c,
          y: SPARK_R * sn,
          vx: sn * back + c * out + (rnd() - 0.5) * 40,
          vy: -c * back + sn * out + (rnd() - 0.5) * 40,
          life: max,
          max: max,
          w: 0.7 + rnd() * 1.1,
          burst: rnd() < 0.1,
        ),
      );
    }
    final born = <Spark>[];
    final drag = 1 - 1.5 * dt;
    for (final p in s.list) {
      p.vy += 250 * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.burst && p.life < p.max * 0.5) {
        p.burst = false;
        for (var i = 0; i < 5; i++) {
          final a = rnd() * TAU, v = 45 + rnd() * 95;
          born.add(
            Spark(
              x: p.x,
              y: p.y,
              vx: p.vx * 0.3 + v * math.cos(a),
              vy: p.vy * 0.3 + v * math.sin(a),
              life: 0.12 + rnd() * 0.25,
              max: 0.37,
              w: 0.45,
              burst: false,
            ),
          );
        }
      }
    }
    s.list.removeWhere((p) => p.life <= 0 || p.x * p.x + p.y * p.y >= 132 * 132);
    for (final b in born) {
      s.list.add(b);
    }
  },
  draw: (SparksState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    if (!(drawBody(ctx, 'sp', accent, keep: 0.12))) return;
    sweepBody(ctx, 'sp', t + 2, 6.8, 2.1, 0.5);

    // Soğuyan kızgın iz: önce geniş ışıma, sonra iz
    ctx.lineCap = StrokeCap.butt;
    final SEG = 64.0, span = 2.9;
    ctx.blend = BlendMode.plus;
    for (var i = 20; i >= 0; i--) {
      final d0 = (i / 20) * 1.2, d1 = ((i + 1.15) / 20) * 1.2;
      final k = math.exp(-d0 * 1.6);
      ctx.strokeStyle = rgba(heat(0.4 + 0.6 * k), 0.22 * k);
      ctx.lineWidth = 7 * k + 2;
      ctx.beginPath();
      ctx.arc(0, 0, SPARK_R, s.th - d1, s.th - d0);
      ctx.stroke();
    }
    ctx.blend = BlendMode.srcOver;
    for (var i = SEG - 1; i >= 0; i--) {
      final d0 = (i / SEG) * span, d1 = ((i + 1.15) / SEG) * span;
      final k = math.exp(-d0 * 0.9);
      ctx.strokeStyle = rgba(heat(k), 0.3 + 0.7 * k);
      ctx.lineWidth = 1.5 + 1.3 * k;
      ctx.beginPath();
      ctx.arc(0, 0, SPARK_R, s.th - d1, s.th - d0);
      ctx.stroke();
    }

    // Kıvılcımlar: koyu turuncu kontur açık zeminde okunmayı sağlar, üstüne parlak çekirdek
    ctx.lineCap = StrokeCap.round;
    for (final p in s.list) {
      final k = clamp(p.life / p.max);
      ctx.strokeStyle = rgba(<double>[150, 38, 0], 0.5 * k);
      ctx.lineWidth = p.w + 1.3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
    }
    ctx.blend = BlendMode.plus;
    for (final p in s.list) {
      final k = clamp(p.life / p.max);
      ctx.strokeStyle = rgba(heat(0.3 + 0.7 * k), 0.5 + 0.5 * k);
      ctx.lineWidth = p.w;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
      ctx.stroke();
    }
    final cx = SPARK_R * math.cos(s.th), cy = SPARK_R * math.sin(s.th);
    bloom(ctx, cx, cy, 16 + 3 * math.sin(t * 50), <double>[255, 200, 120], 1);
    ctx.blend = BlendMode.srcOver;

    // Diz kaydırağı: cilalı titanyum pabuç
    final puck = cachedLayer('puck', accent.join(','), ctx, (g) {
      g.setTransform(ctx.width / 260, 0, 0, ctx.width / 260, ctx.width / 2, ctx.width / 2);
      final body = g.createLinearGradient(0, -4, 0, 4), rim = g.createLinearGradient(0, -4, 0, 4);
      rim.addColorStop(0, 0xffffffff);
      rim.addColorStop(0.5, 0xff8d9097);
      rim.addColorStop(1, 0xff3a3c42);
      body.addColorStop(0, rgbaMix(accent, WHITE, 0.65, 1));
      body.addColorStop(0.35, rgba(accent, 1));
      body.addColorStop(1, rgbaMix(accent, <double>[0, 0, 0], 0.55, 1));
      g.shadowColor = 0x99000000;
      g.shadowBlur = 6;
      g.shadowOffsetY = 2;
      g.fillStyle = rim;
      g.beginPath();
      g.roundRect(-6.2, -4, 12.4, 8, 3.6);
      g.fill();
      g.shadowColor = 0;
      g.fillStyle = body;
      g.beginPath();
      g.roundRect(-5.3, -3.1, 10.6, 6.2, 2.8);
      g.fill();
      g.fillStyle = 0x8cffffff;
      g.beginPath();
      g.roundRect(-4, -2.4, 8, 1.3, 0.65);
      g.fill();
    });
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.th + math.pi / 2);
    ctx.drawImage(
      puck,
      puck.width / 2 - puck.width * (9 / 260),
      puck.height / 2 - puck.height * (9 / 260),
      puck.width * (18 / 260),
      puck.height * (18 / 260),
      -9,
      -9,
      18,
      18,
    );
    ctx.restore();
  },
);

// ============================================================================
// 8) KASK HUD — akıllı kask ekranı: dönen pusula, segmentli halkalar, radar taraması, yay üzerinde
//    kayıp yatan motor simgesiyle yatış açısı, hız barı, hedef kilitleme ve ara sıra dijital parazit
// ============================================================================
double hudLean(double t) => 54 * math.sin(t * 0.8) * (0.7 + 0.3 * math.sin(t * 0.27));

double hudSpeed(double t) => clamp(0.52 + 0.42 * math.sin(t * 0.43 + 1.2));

final COMPASS = <String>['K', 'D', 'G', 'B'];

double leanAng(double deg) => math.pi / 2 - deg * DEG * 0.95;

class HudState {
  HudState({required this.glitch, required this.next, required this.peakL, required this.peakR});
  double glitch;
  double next;
  double peakL;
  double peakR;
}

void hudLayer(HudState s, Env env, RGB col, double a) {
  final ctx = env.ctx;
  final t = env.t;
  final text = showText(ctx);
  final hi = mix(col, WHITE, 0.55);
  final heading = t * 0.18 + 0.7 * math.sin(t * 0.21);

  // Pusula: dönen çizgi halkası, yön harfleri ve sabit imleç
  ctx.save();
  ctx.rotate(-heading);
  ctx.strokeStyle = rgba(col, 0.75 * a);
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (var i = 0; i < 72; i++) {
    final ang = (i / 72) * TAU, r0 = i % 6 == 0 ? 94.5 : 96.8;
    ctx.moveTo(r0 * math.cos(ang), r0 * math.sin(ang));
    ctx.lineTo(99.2 * math.cos(ang), 99.2 * math.sin(ang));
  }
  ctx.stroke();
  ctx.restore();
  if (text) {
    ctx.font = '800 6px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    for (final (i, c) in COMPASS.indexed) {
      final ang = -math.pi / 2 + (i * math.pi) / 2 - heading;
      ctx.fillStyle = rgba(i == 0 ? RED : hi, a);
      ctx.fillText(c, 91 * math.cos(ang), 91 * math.sin(ang));
    }
  }
  ctx.fillStyle = rgba(hi, a);
  ctx.beginPath();
  ctx.moveTo(0, -93.5);
  ctx.lineTo(-2.4, -100.6);
  ctx.lineTo(2.4, -100.6);
  ctx.closePath();
  ctx.fill();

  // Segmentli dönen yaylar (alt bölge yatış göstergesine ayrılmış)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 130, 150 * DEG, 390 * DEG);
  ctx.closePath();
  ctx.clip();
  ctx.setLineDash(<double>[3, 1.6]);
  ctx.lineWidth = 2.2;
  for (final [len, sp, off, al] in <List<double>>[
    [1.5, 0.55, 0, 0.9],
    [0.8, -1.05, 2, 0.6],
    [2.2, 0.22, 4, 0.4],
  ]) {
    final st = off + t * sp;
    ctx.strokeStyle = rgba(col, al * a);
    ctx.beginPath();
    ctx.arc(0, 0, 86.5, st, st + len);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  // Radar taraması ve iç halka
  {
    final g = ctx.createConicGradient(-t * 1.6, 0, 0);
    g.addColorStop(0, rgba(col, 0.3 * a));
    g.addColorStop(0.14, rgba(col, 0));
    g.addColorStop(1, rgba(col, 0));
    annulus(ctx, 72, 93);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.strokeStyle = rgba(col, 0.35 * a);
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.arc(0, 0, 74.2, 0, TAU);
  ctx.stroke();

  // Yatış açısı: alt yay, 15 derecelik çentikler, tepe değer izleri ve yay üzerinde yatan motor simgesi
  final lean = hudLean(t);
  ctx.strokeStyle = rgba(col, 0.55 * a);
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, 78, leanAng(60), leanAng(-60));
  ctx.stroke();
  ctx.beginPath();
  for (var d = -60; d <= 60; d += 15) {
    final g = leanAng(d.toDouble()), r0 = d % 30 == 0 ? 75.5 : 76.6;
    ctx.moveTo(r0 * math.cos(g), r0 * math.sin(g));
    ctx.lineTo(78 * math.cos(g), 78 * math.sin(g));
  }
  ctx.stroke();
  ctx.strokeStyle = rgba(RED, 0.9 * a);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (final d in <double>[-s.peakL, s.peakR]) {
    final g = leanAng(d);
    ctx.moveTo(76 * math.cos(g), 76 * math.sin(g));
    ctx.lineTo(80.5 * math.cos(g), 80.5 * math.sin(g));
  }
  ctx.stroke();
  final g = leanAng(lean);
  ctx.save();
  ctx.translate(84.5 * math.cos(g), 84.5 * math.sin(g));
  ctx.rotate(g - math.pi / 2 + lean * DEG);
  ctx.fillStyle = rgba(hi, a);
  ctx.strokeStyle = rgba(hi, a);
  ctx.lineWidth = 0.9;
  ctx.lineCap = StrokeCap.round;
  ctx.beginPath();
  ctx.roundRect(-1.1, -0.4, 2.2, 4.8, 1.1);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -0.4);
  ctx.lineTo(0, -4.2);
  ctx.moveTo(-3, -2.3);
  ctx.lineTo(3, -2.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -5.7, 1.35, 0, TAU);
  ctx.fill();
  ctx.restore();
  if (text) {
    ctx.font = '700 5.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(hi, a);
    ctx.fillText(
      '${lean.round().abs().toString()}°${lean > 2
          ? ' S'
          : lean < -2
          ? ' L'
          : ''}',
      0,
      94.5,
    );
  }

  // Hız barı (sağ yay) ve dijital hız (sol)
  final spd = hudSpeed(t);
  ctx.lineWidth = 3;
  ctx.lineCap = StrokeCap.butt;
  for (var i = 0; i < 16; i++) {
    final a0 = -42 * DEG + (i / 16) * 70 * DEG;
    final on = i / 16 < spd;
    ctx.strokeStyle = on ? rgba(i > 12 ? RED : col, a) : rgba(col, 0.15 * a);
    ctx.beginPath();
    ctx.arc(0, 0, 79, a0, a0 + (70 * DEG) / 16 * 0.7);
    ctx.stroke();
  }
  if (text) {
    ctx.font = '800 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(WHITE, 0.92 * a);
    ctx.fillText((40 + spd * 260).round().toString(), -81, -1.5);
    ctx.font = '700 3.6px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = rgba(hi, 0.8 * a);
    ctx.fillText('KM/SA', -81, 4.5);
  }

  // Hedef kilitleme: köşe parantezleri dışarıdan gelip avatara kilitlenir
  final lp = (t % 7) / 0.7;
  final R = lp < 1 ? lerp(104, 75.5, 1 - pow2(1 - lp, 3)) : 75.5 + 0.8 * math.sin(t * 6);
  final flash = lp >= 1 && lp < 1.6 ? 1 - (lp - 1) / 0.6 : 0.0;
  ctx.strokeStyle = rgbaMix(col, WHITE, flash, a);
  ctx.lineWidth = 1.2 + flash;
  ctx.beginPath();
  for (var i = 0; i < 4; i++) {
    final c = (45 + i * 90) * DEG;
    final p = <double>[R * math.cos(c), R * math.sin(c)];
    final d1 = c + math.pi / 2, d2 = c - math.pi / 2;
    ctx.moveTo(p[0] + 5 * math.cos(d1), p[1] + 5 * math.sin(d1));
    ctx.lineTo(p[0], p[1]);
    ctx.lineTo(p[0] + 5 * math.cos(d2), p[1] + 5 * math.sin(d2));
  }
  ctx.stroke();
}

final hud = FrameDef<HudState>(
  init: (Env _) => HudState(glitch: 0, next: 3, peakL: 0, peakR: 0),
  step: (HudState s, Env env) {
    final dt = env.dt;
    final t = env.t;
    final rnd = env.rnd;
    if ((s.next -= dt) <= 0) {
      s.glitch = 0.2;
      s.next = 4 + rnd() * 4;
    }
    s.glitch = max2(0, s.glitch - dt);
    final lean = hudLean(t);
    s.peakL = max2(s.peakL - dt * 3, -lean);
    s.peakR = max2(s.peakR - dt * 3, lean);
  },
  draw: (HudState s, Env env) {
    final ctx = env.ctx;
    final gloss = image('hd_gloss');
    final ready = drawBody(
      ctx,
      'hd',
      null,
      over: (g) {
        // projeksiyon camının ince tarama satırları
        g.save();
        annulus(g, 73.4, 98);
        g.clip();
        g.fillStyle = 0x07ffffff;
        for (var y = -100.0; y < 100; y += 2.2) {
          g.fillRect(-100, y, 200, 0.7);
        }
        g.restore();
      },
    );
    if (!ready || gloss == null) return;
    if (s.glitch > 0) {
      final j = 1 + env.rnd() * 2;
      ctx.blend = BlendMode.plus;
      ctx.save();
      ctx.translate(-j, 0);
      hudLayer(s, env, <double>[255, 40, 90], 0.55);
      ctx.restore();
      ctx.save();
      ctx.translate(j, 0.6);
      hudLayer(s, env, <double>[40, 220, 255], 0.55);
      ctx.restore();
      ctx.blend = BlendMode.srcOver;
    }
    hudLayer(s, env, env.accent, s.glitch > 0 ? 0.8 : 1);
    // Yazılar camın altında kalır: vizörün yansıması üstlerinden geçer
    ctx.save();
    ctx.blend = BlendMode.plus;
    ctx.globalAlpha *= 0.42;
    drawLayer(ctx, cachedLayer('gloss', '', ctx, (g) => drawFit(g, gloss, UP('hd')['gloss'])), FULL);
    ctx.restore();
    sweepBody(ctx, 'hd', env.t + 1.6, 6.4, 2.2, 0.55);
  },
);

// ============================================================================
// 9) MOTOR NABZI — çerçeve dairesel bir osiloskop: 45° V2 motorun düzensiz ateşlemesi fosfor izi olarak
//    çizilir; gaz köklenince devir yükselir, dalga genliği ve tarama hızı artar
// ============================================================================
// Halka iki tam çevrimi (1440° krank) gösterir; ateşlemeler 0° ve 405°'de olduğu için aralıklar eşit değildir
final FIRING = <double>[0, 405, 720, 1125];

double fhash(double n) {
  final x = math.sin(n * 12.9898) * 43758.5453;
  return x - x.floor();
}

double pulseRpm(double c) {
  if (c < 3.2) return 1050 + 40 * math.sin(c * 17);
  if (c < 3.45) return lerp(1050, 7400, pow2((c - 3.2) / 0.25, 0.6));
  return 1050 + 6350 * math.exp(-(c - 3.45) * 3.2);
}

double engineWave(double deg, double rk, double sweep) {
  var v = 0.0;
  for (var k = 0; k < FIRING.length; k++) {
    var x = deg - FIRING[k];
    if (x < 0) x += 1440;
    if (x > 420) continue;
    final amp = (0.8 + 0.35 * rk) * (0.82 + 0.36 * fhash(sweep * 7 + k));
    v += amp * math.exp(-x / (70 + 40 * rk)) * math.sin(x / (8.5 - 3 * rk));
    v += 0.12 * math.exp(-(pow2((x - 190) / 16, 2)));
  }
  return v;
}

final PULSE_N = 300;

class PulseState {
  PulseState({required this.beam, required this.rpm, required this.cyc, required this.flash, required this.px, required this.py});
  double beam;
  double rpm;
  double cyc;
  double flash;
  Float32List px;
  Float32List py;
}

final pulse = FrameDef<PulseState>(
  init: (Env _) => PulseState(beam: 0, rpm: 1050, cyc: 0, flash: 0, px: Float32List(PULSE_N + 1), py: Float32List(PULSE_N + 1)),
  step: (PulseState s, Env env) {
    final dt = env.dt;
    final prev = s.cyc;
    s.cyc = (s.cyc + dt) % 6;
    if (prev < 3.2 && s.cyc >= 3.2) s.flash = 1;
    s.rpm = pulseRpm(s.cyc);
    s.beam += (1.2 + s.rpm / 2600) * dt;
    s.flash = max2(0, s.flash - dt * 1.6);
  },
  draw: (PulseState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    if (!(drawBody(ctx, 'pu', accent, keep: 0.05))) return;
    final rk = clamp((s.rpm - 1050) / 6350);
    sweepBody(ctx, 'pu', t + 1.6, 6.2, 2.2, 0.55);

    // Izın her noktası, ışın oradan geçtiği andaki taramaya aittir; geride kaldıkça söner
    final span = TAU * 0.93;
    for (var i = 0; i <= PULSE_N; i++) {
      final total = s.beam - (i / PULSE_N) * span;
      final th = total % TAU;
      final v = engineWave((th / TAU) * 1440, rk, (total / TAU).floorToDouble());
      final r = 82.2 + 6 * clamp(v, -1.1, 1.1);
      s.px[i] = r * math.cos(th - math.pi / 2);
      s.py[i] = r * math.sin(th - math.pi / 2);
    }
    ctx.blend = BlendMode.plus;
    ctx.lineJoin = StrokeJoin.round;
    ctx.lineCap = StrokeCap.round;
    final CH = 30.0, core = mix(accent, WHITE, 0.45);
    for (var c = CH - 1; c >= 0; c--) {
      final i0 = ((c * PULSE_N) / CH).floor(), i1 = (((c + 1) * PULSE_N) / CH).floor();
      final fade = math.exp(-(c / CH) * 2.6);
      for (final (w, al, colr) in <(double, double, RGB)>[(4.6, 0.26, accent), (1.25, 1.0, core)]) {
        ctx.strokeStyle = rgba(colr, al * fade);
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(s.px[i0], s.py[i0]);
        for (var i = i0 + 1; i <= i1; i++) {
          ctx.lineTo(s.px[i], s.py[i]);
        }
        ctx.stroke();
      }
    }
    bloom(ctx, s.px[0], s.py[0], 7 + 4 * rk, accent, 1);
    ctx.blend = BlendMode.srcOver;
    if (s.flash > 0) {
      ctx.strokeStyle = rgba(accent, s.flash * 0.7);
      ctx.lineWidth = 1.5 + 3 * s.flash;
      ctx.beginPath();
      ctx.arc(0, 0, 103 + 8 * (1 - s.flash), 0, TAU);
      ctx.stroke();
    }
  },
);

// ============================================================================
// 10) KUSTOM BOYA — tema renginden şeker (candy) boya; içindeki metal pullar dönen ışıkta parıldar,
//     görünmez bir fırça Von Dutch tarzı simetrik pinstripe süslemesini çizer, bekletir ve yeniden çizer
// ============================================================================

// Motif yerel koordinatlarda: x halka boyunca yay uzunluğu, y yarıçaptan sapma
final KUSTOM_MOTIF = (() {
  final strokes = <List<(double, double)>>[];
  void curve((double, double) Function(double) f, double n) => strokes.add(List.generate((n + 1).toInt(), (i) => f(i / n)));
  curve((u) => (-44 + 88 * u, 7.6 * math.sin(math.pi * u)), 40);
  curve((u) => (-44 + 88 * u, -7.6 * math.sin(math.pi * u)), 40);
  curve((u) => (-20 + 40 * u, 3.4 * math.sin(math.pi * u)), 22);
  curve((u) => (-20 + 40 * u, -3.4 * math.sin(math.pi * u)), 22);
  for (final side in <double>[1, -1]) {
    curve((u) {
      final a = u * 3.3 * math.pi, rho = 5.2 * (1 - u * 0.85);
      return (side * (49 - rho * math.cos(a)), rho * math.sin(a));
    }, 50);
  }
  curve((u) => (1.6 * math.sin(u * TAU), 1.6 * math.cos(u * TAU)), 20);
  return strokes;
})();

final KUSTOM_LEN = KUSTOM_MOTIF.map((st) {
  var sum = 0.0;
  for (var i = 1; i < st.length; i++) {
    sum += hypot(st[i].$1 - st[i - 1].$1, st[i].$2 - st[i - 1].$2);
  }
  return sum;
}).toList();

final KUSTOM_TOTAL = KUSTOM_LEN.fold(0.0, (a, b) => a + b);

final PINSTRIPE = <double>[255, 241, 193];

class Flake {
  Flake({required this.x, required this.y, required this.o, required this.s});
  double x;
  double y;
  double o;
  double s;
}

class KustomState {
  KustomState({required this.flakes, required this.cyc});
  List<Flake> flakes;
  double cyc;
}

final kustom = FrameDef<KustomState>(
  init: (Env env) {
    final rnd = env.rnd;
    return KustomState(
      cyc: 0,
      flakes: List.generate(320, (_) {
        final a = rnd() * TAU, r = 75.5 + rnd() * 20;
        return Flake(x: r * math.cos(a), y: r * math.sin(a), o: rnd() * TAU, s: 0.6 + rnd() * 0.8);
      }),
    );
  },
  step: (KustomState s, Env env) {
    final dt = env.dt;
    s.cyc = (s.cyc + dt) % 7;
  },
  draw: (KustomState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    if (!(drawBody(ctx, 'ku', accent, keep: 0.02, deep: 0.55))) return;

    // Metal pullar: yönleri ışığa denk geldiğinde parlar
    final L = t * 0.8;
    ctx.blend = BlendMode.plus;
    for (final f in s.flakes) {
      final b = pow2(max2(0, math.cos(2 * (f.o - L))), 30);
      if (b < 0.04) continue;
      final sz = f.s * (0.5 + 0.8 * b);
      ctx.fillStyle = rgbaMix(accent, WHITE, 0.6 + 0.4 * b, b);
      ctx.fillRect(f.x - sz / 2, f.y - sz / 2, sz, sz);
    }
    ctx.blend = BlendMode.srcOver;

    // Vernik parlaması: stüdyo ışığı cilanın üzerinde gezinir
    sweepBody(ctx, 'ku', t + 1.2, 4.6, 2.6, 0.7);

    // Altın varak: motifin rengi tek düz ton değil, metal gibi açık-koyu akar
    final leaf = ctx.createLinearGradient(-100, -100, 100, 100);
    for (var i = 0; i <= 12; i++) {
      leaf.addColorStop(i / 12, (<int>[0xfffff8dc, 0xffe6b84e, 0xfffff0b4, 0xffb98324])[i % 4]);
    }
    // Pinstripe: 4 motif aynı anda, fırça ucu parlar
    double ease(double x) => x < 0.5 ? 2 * x * x : 1 - pow2(-2 * x + 2, 2) / 2;
    final prog = s.cyc < 3.4 ? ease(s.cyc / 3.4) : 1.0;
    final alpha = s.cyc < 6.1 ? 1.0 : 1 - (s.cyc - 6.1) / 0.9;
    var budget = prog * KUSTOM_TOTAL;
    (double, double)? tip;
    (double, double) toRing(double c, (double, double) p1) {
      final (x, y) = p1;
      final a = c + x / 86, r = 86 + y;
      return (r * math.cos(a), r * math.sin(a));
    }

    ctx.lineJoin = StrokeJoin.round;
    ctx.lineCap = StrokeCap.round;
    final centers = [
      for (final d in <double>[-90, 0, 90, 180]) d * DEG,
    ];
    for (var si = 0; si < KUSTOM_MOTIF.length && budget > 0; si++) {
      final st = KUSTOM_MOTIF[si];
      final take = min2(budget, KUSTOM_LEN[si]);
      budget -= take;
      for (final (w, dark) in <(double, bool)>[(2.3, true), (1.25, false)]) {
        ctx.strokeStyle = dark ? 0x80140800 : leaf;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = w;
        ctx.beginPath();
        for (final c in centers) {
          var used = 0.0;
          var p = toRing(c, st[0]);
          ctx.moveTo(p.$1, p.$2);
          for (var i = 1; i < st.length && used < take; i++) {
            final seg = hypot(st[i].$1 - st[i - 1].$1, st[i].$2 - st[i - 1].$2);
            final k = min2(1, (take - used) / seg);
            p = toRing(c, (lerp(st[i - 1].$1, st[i].$1, k), lerp(st[i - 1].$2, st[i].$2, k)));
            ctx.lineTo(p.$1, p.$2);
            used += seg;
          }
          if (c == centers[0]) tip = p;
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    if (tip != null && prog < 1) {
      ctx.blend = BlendMode.plus;
      for (final c in centers) {
        final a = c - centers[0];
        final (x, y) = tip;
        bloom(ctx, x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), 5, PINSTRIPE, 0.9);
      }
      ctx.blend = BlendMode.srcOver;
    }
  },
);

// ============================================================================
// 11) PODYUM — altın defne çelengi yapraklarını açarak büyür; altında tema renginde kurdele ve "1" madalyonu,
//     her birkaç saniyede şampanya patlar ve konfeti yağar
// ============================================================================
class Confetto {
  Confetto({
    required this.x,
    required this.y,
    required this.vx,
    required this.vy,
    required this.rot,
    required this.vr,
    required this.spin,
    required this.vs,
    required this.c,
    required this.life,
  });
  double x;
  double y;
  double vx;
  double vy;
  double rot;
  double vr;
  double spin;
  double vs;
  RGB c;
  double life;
}

class Drop {
  Drop({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.r});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double r;
}

final CONFETTI_COLORS = <RGB>[
  [214, 168, 58],
  [239, 68, 68],
  [190, 196, 208],
  [59, 130, 246],
];

class PodiumState {
  PodiumState({required this.grow, required this.burst, required this.next, required this.drops, required this.confetti, required this.spray});
  double grow;
  double burst;
  double next;
  List<Drop> drops;
  List<Confetto> confetti;
  double spray;
}

final podium = FrameDef<PodiumState>(
  init: (Env _) => PodiumState(grow: 0, burst: 0, next: 1.4, drops: <Drop>[], confetti: <Confetto>[], spray: 0),
  step: (PodiumState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final accent = env.accent;
    s.grow = min2(1, s.grow + dt / 1.8);
    if ((s.next -= dt) <= 0) {
      s.next = 5;
      s.spray = 0.4;
      for (var i = 0; i < 80; i++) {
        final a = (-170 + rnd() * 160) * DEG, r = 100 + rnd() * 18;
        s.confetti.add(
          Confetto(
            x: r * math.cos(a),
            y: r * math.sin(a),
            vx: math.cos(a) * 30 + (rnd() - 0.5) * 40,
            vy: -40 - rnd() * 60,
            rot: rnd() * TAU,
            vr: (rnd() - 0.5) * 8,
            spin: rnd() * TAU,
            vs: 6 + rnd() * 8,
            c: rnd() < 0.3 ? accent : CONFETTI_COLORS[(rnd() * CONFETTI_COLORS.length).toInt()],
            life: 2.6 + rnd(),
          ),
        );
      }
    }
    if (s.spray > 0) {
      s.spray -= dt;
      for (final src in <double>[-125, -55]) {
        for (var i = 0; i < 4; i++) {
          final a = src * DEG + (rnd() - 0.5) * 0.4, v = 80 + rnd() * 100;
          s.drops.add(
            Drop(
              x: 100 * math.cos(src * DEG),
              y: 100 * math.sin(src * DEG),
              vx: math.cos(a) * v,
              vy: math.sin(a) * v - 50,
              life: 0.8 + rnd() * 0.6,
              r: 0.6 + rnd() * 1,
            ),
          );
        }
      }
    }
    for (final d in s.drops) {
      d.vy += 300 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.life -= dt;
    }
    s.drops.removeWhere((d) => d.life <= 0);
    for (final c in s.confetti) {
      c.vy += 90 * dt;
      c.vx *= 1 - 1.8 * dt;
      c.vy *= 1 - 1.8 * dt;
      c.x += (c.vx + 14 * math.sin(c.spin)) * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      c.spin += c.vs * dt;
      c.life -= dt;
    }
    s.confetti.removeWhere((c) => c.life <= 0 || c.y >= 130);
  },
  draw: (PodiumState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final laurel = image('po_laurel'), lsh = image('po_lsh');
    if (laurel == null || lsh == null) return;
    final wreath = cachedLayer('wreath', '', ctx, (g) {
      drawFit(g, lsh, UP('po')['lsh']);
      drawFit(g, laurel, UP('po')['laurel']);
    });
    // Çelenk açılışta dipten uca doğru açılır, uçta altın bir ışık yürür
    final grow = s.grow * s.grow * (3 - 2 * s.grow);
    ctx.save();
    if (grow < 1) {
      final w = lerp(8, 172, grow) * DEG;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 190, math.pi / 2 - w, math.pi / 2 + w);
      ctx.closePath();
      ctx.clip();
    }
    drawLayer(ctx, wreath, FULL);
    ctx.restore();
    if (!(drawBody(ctx, 'po', accent, keep: 0.14))) return;
    if (grow < 1) {
      ctx.save();
      ctx.blend = BlendMode.plus;
      for (final side in <double>[-1, 1]) {
        final a = math.pi / 2 + side * lerp(8, 152, grow) * DEG;
        bloom(ctx, 93 * math.cos(a), 93 * math.sin(a), 18, <double>[255, 226, 150], 0.9 * math.sin(math.pi * grow));
      }
      ctx.restore();
    } else {
      sweepBody(ctx, 'po', t, 4.4, 2.4, 0.8);
    }

    // Parıltılar: yaprak uçlarında
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var i = 0; i < 5; i++) {
      final n = (t * 0.6 + i * 0.37).floor(), ph = (t * 0.6 + i * 0.37) % 1, side = (n + i) % 2 != 0 ? 1 : -1;
      final a = (90 + side * (26 + 118 * fhash((n * 5 + i).toDouble()))) * DEG, r = 90 + 9 * fhash((n * 3 + i * 7).toDouble());
      glint4(ctx, r * math.cos(a), r * math.sin(a), 5.2 * (0.6 + 0.4 * math.sin(math.pi * ph)), s.grow < 1 ? 0 : math.sin(math.pi * ph), ph * 0.7, <double>[
        255,
        240,
        196,
      ]);
    }
    ctx.restore();

    // Şampanya damlaları ve konfeti
    for (final d in s.drops) {
      final a = clamp(d.life * 2);
      ctx.fillStyle = rgbaOf(250, 236, 170, a);
      ctx.strokeStyle = rgbaOf(170, 120, 20, 0.6 * a);
      ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    if (s.spray > 0) {
      for (final src in <double>[-125, -55]) {
        bloom(ctx, 100 * math.cos(src * DEG), 100 * math.sin(src * DEG), 12, <double>[250, 236, 170], s.spray * 1.6);
      }
    }
    // Konfeti fotoğrafın arkasından geçer
    ctx.save();
    annulus(ctx, 72, 140);
    ctx.clip();
    for (final c in s.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.scale(1, math.cos(c.spin));
      ctx.fillStyle = rgbaMix(c.c, <double>[0, 0, 0], math.sin(c.spin) > 0 ? 0 : 0.25, clamp(c.life));
      ctx.fillRect(-2.2, -1.2, 4.4, 2.4);
      ctx.restore();
    }
    ctx.restore();
  },
);

// ============================================================================
// 12) TUR TELEMETRİSİ — avatarın etrafında virajlı bir pist: hız verisine göre renklenen yarış çizgisi,
//     tema renginde sürücü ve hayalet tur, geçilen sektör mor/yeşil/sarı yanar, alt etikette tur süresi
// ============================================================================
final TRACK_N = 360;

final SECTOR_COLORS = <RGB>[
  [168, 85, 247],
  [34, 197, 94],
  [234, 179, 8],
];

final LAP_SECONDS = 7.0;

class Track {
  Track({required this.x, required this.y, required this.nx, required this.ny, required this.spd, required this.kerb});
  Float32List x;
  Float32List y;
  Float32List nx;
  Float32List ny;
  Float32List spd;
  Uint8List kerb;
}

class TRACKItem {
  TRACKItem({required this.x, required this.y, required this.nx, required this.ny, required this.spd, required this.kerb});
  Float32List x;
  Float32List y;
  Float32List nx;
  Float32List ny;
  Float32List spd;
  Uint8List kerb;
}

final TRACK = (() {
  final x = Float32List(TRACK_N), y = Float32List(TRACK_N), nx = Float32List(TRACK_N), ny = Float32List(TRACK_N);
  for (var i = 0; i < TRACK_N; i++) {
    final th = (i / TRACK_N) * TAU + math.pi / 2;
    final r = 86 + 4.4 * math.sin(3 * th + 0.5) + 2.6 * math.sin(5 * th - 1.2) + 1.1 * math.sin(9 * th + 2);
    x[i] = r * math.cos(th);
    y[i] = r * math.sin(th);
    nx[i] = math.cos(th);
    ny[i] = math.sin(th);
  }
  final curv = Float32List(TRACK_N);
  for (var i = 0; i < TRACK_N; i++) {
    final a = (i + TRACK_N - 1) % TRACK_N, b = (i + 1) % TRACK_N;
    final h1 = math.atan2(y[i] - y[a], x[i] - x[a]), h2 = math.atan2(y[b] - y[i], x[b] - x[i]);
    var d = h2 - h1;
    d = math.atan2(math.sin(d), math.cos(d));
    curv[i] = d.abs() / hypot(x[b] - x[i], y[b] - y[i]);
  }
  final raw = Float32List(TRACK_N), spd = Float32List(TRACK_N), kerb = Uint8List(TRACK_N);
  for (var i = 0; i < TRACK_N; i++) {
    raw[i] = 1 - clamp(curv[i] * 9);
  }
  var lo = 1.0, hi = 0.0;
  for (var i = 0; i < TRACK_N; i++) {
    var sum = 0.0;
    for (var j = -12; j <= 12; j++) {
      sum += raw[(i + j + TRACK_N) % TRACK_N];
    }
    spd[i] = sum / 25;
    lo = min2(lo, spd[i]);
    hi = max2(hi, spd[i]);
  }
  final sorted = (curv.toList()..sort((p, q) => p.compareTo(q)));
  final kerbAt = sorted[(TRACK_N * 0.82).floor()];
  for (var i = 0; i < TRACK_N; i++) {
    spd[i] = (spd[i] - lo) / (orElse(hi - lo, 1));
    kerb[i] = curv[i] >= kerbAt ? 1 : 0;
  }
  return TRACKItem(x: x, y: y, nx: nx, ny: ny, spd: spd, kerb: kerb);
})();

RGB telemetryColor(double v) =>
    v < 0.5 ? mix(<double>[239, 68, 68], <double>[250, 204, 21], v / 0.5) : mix(<double>[250, 204, 21], <double>[34, 197, 94], (v - 0.5) / 0.5);

void trackPath(Ctx ctx, double i0, int i1) {
  ctx.beginPath();
  for (var i = i0; i <= i1; i++) {
    final k = i % TRACK_N;
    if (i == i0) {
      ctx.moveTo(TRACK.x[k.toInt()], TRACK.y[k.toInt()]);
    } else {
      ctx.lineTo(TRACK.x[k.toInt()], TRACK.y[k.toInt()]);
    }
  }
}

String fmtLap(double sec) {
  final m = (sec / 60).floor(), s = sec - m * 60;
  return '${m.toString()}:${s < 10 ? '0' : ''}${s.toStringAsFixed(3)}';
}

class TelemetryState {
  TelemetryState({required this.q, required this.lapT, required this.sector, required this.flash, required this.colors, required this.avg});
  double q;
  double lapT;
  double sector;
  List<double> flash;
  List<RGB> colors;
  double avg;
}

final telemetry = FrameDef<TelemetryState>(
  init: (Env _) {
    var sum = 0.0;
    for (var i = 0; i < TRACK_N; i++) {
      sum += 1 / (0.45 + 0.55 * TRACK.spd[i]);
    }
    return TelemetryState(
      q: 0,
      lapT: 0,
      sector: 0,
      flash: <double>[0, 0, 0],
      colors: <RGB>[SECTOR_COLORS[1], SECTOR_COLORS[1], SECTOR_COLORS[1]],
      avg: sum / TRACK_N,
    );
  },
  step: (TelemetryState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final i = (s.q * TRACK_N).floor() % TRACK_N;
    s.q += ((0.45 + 0.55 * TRACK.spd[i]) * dt) / (LAP_SECONDS * s.avg);
    s.lapT += dt;
    if (s.q >= 1) {
      s.q -= 1;
      s.lapT = 0;
    }
    final sector = (s.q * 3).floor();
    if (sector != s.sector) {
      final r = rnd();
      s.colors[s.sector.toInt()] =
          SECTOR_COLORS[r < 0.3
              ? 0
              : r < 0.75
              ? 1
              : 2];
      s.flash[s.sector.toInt()] = 1;
      s.sector = sector.toDouble();
    }
    for (var k = 0; k < 3; k++) {
      s.flash[k] = max2(0, s.flash[k] - dt * 0.6);
    }
  },
  draw: (TelemetryState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    if (!(drawBody(ctx, 'te', null))) return;
    sweepBody(ctx, 'te', t + 1.6, 6.6, 2.2, 0.5);
    ctx.lineJoin = StrokeJoin.round;
    ctx.lineCap = StrokeCap.butt;

    // Geçilen sektör kendi renginde yanar
    for (var k = 0; k < 3; k++) {
      if (s.flash[k] <= 0) continue;
      trackPath(ctx, (k * TRACK_N) / 3, (((k + 1) * TRACK_N) / 3).toInt());
      ctx.strokeStyle = rgba(s.colors[k], 0.5 * s.flash[k]);
      ctx.lineWidth = 7.8;
      ctx.stroke();
    }

    // Hız verisiyle renklenen yarış çizgisi
    ctx.lineWidth = 0.9;
    for (var i = 0; i < TRACK_N; i += 4) {
      trackPath(ctx, i.toDouble(), i + 4);
      ctx.strokeStyle = rgba(telemetryColor(TRACK.spd[(i + 2) % TRACK_N]), 0.9);
      ctx.stroke();
    }

    (double, double) at(double q) {
      final f = (q % 1) * TRACK_N, i = f.floor(), k = f - i, j = (i + 1) % TRACK_N;
      return (lerp(TRACK.x[i], TRACK.x[j], k), lerp(TRACK.y[i], TRACK.y[j], k));
    }

    // Hayalet tur
    final gap = 0.022 * math.sin(t * 0.37);
    double heading(double q) {
      final a = at(q - 0.004), b = at(q + 0.004);
      return math.atan2(b.$2 - a.$2, b.$1 - a.$1);
    }

    final (gx, gy) = at(s.q + gap);
    ctx.save();
    ctx.globalAlpha = 0.42;
    drawBike(ctx, gx, gy, heading(s.q + gap), 11, <double>[235, 240, 250], 'ghost');
    ctx.restore();

    // Sürücü ve izi
    ctx.lineCap = StrokeCap.round;
    for (var j = 24; j > 0; j--) {
      final (x0, y0) = at(s.q - j * 0.0035);
      final (x1, y1) = at(s.q - (j - 1) * 0.0035);
      ctx.strokeStyle = rgba(accent, (1 - j / 24) * 0.9);
      ctx.lineWidth = 3 * (1 - j / 30);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    final (rx, ry) = at(s.q);
    ctx.blend = BlendMode.plus;
    bloom(ctx, rx, ry, 8, accent, 0.9);
    ctx.blend = BlendMode.srcOver;
    drawBike(ctx, rx, ry, heading(s.q), 11.5, accent);

    // Yayın etiketi: tur süresi ve hayalete göre fark
    if (showText(ctx)) {
      ctx.fillStyle = rgba(accent, 1);
      ctx.beginPath();
      ctx.arc(-30.2, 112.8, 1.7, 0, TAU);
      ctx.fill();
      ctx.textBaseline = TextBase.middle;
      ctx.font = '700 7px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = TextAlign.left;
      ctx.fillStyle = 0xffffffff;
      ctx.fillText(fmtLap(s.lapT * (99.4 / LAP_SECONDS)), -26.5, 113.2);
      final delta = -gap * 18;
      ctx.font = '700 5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = TextAlign.right;
      ctx.fillStyle = delta <= 0 ? 0xffa855f7 : 0xfffacc15;
      ctx.fillText('${delta <= 0 ? '−' : '+'}${delta.abs().toStringAsFixed(3)}', 32, 113.4);
    }
  },
);

void hairline(Ctx ctx, double r, int color, [double w = 0.6]) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
}

// Fasetli pusula ucu: bir yarısı aydınlık, diğeri gölgede
void spike(Ctx ctx, double ang, double r0, double r1, double half, int light, int dark) {
  final tip = <double>[r1 * math.cos(ang), r1 * math.sin(ang)], mid = <double>[(r0 - 2) * math.cos(ang), (r0 - 2) * math.sin(ang)];
  for (final (side, fill) in <(double, int)>[(-1.0, light), (1.0, dark)]) {
    final b = ang + side * half;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(tip[0], tip[1]);
    ctx.lineTo(r0 * math.cos(b), r0 * math.sin(b));
    ctx.lineTo(mid[0], mid[1]);
    ctx.closePath();
    ctx.fill();
  }
}

// ============================================================================
// KONVOY LİDERİ — 10 arkadaşını davet edip kayıt yaptıranlara özel.
// Siyah krom gövde ve şampanya altını pahlar; halkada her arkadaş için bir far yuvası yanar.
// Tema renginde lider (kullanıcı) önde, 10 sürücü zikzak düzende arkasından gelir.
// Birkaç saniyede bir bütün farlar sırayla selektör yapar ve dışa ışık dalgası yayılır.
// env.level (0-10): kaç arkadaşın katıldığı; 10'un altında çerçeve ilerleme önizlemesi olarak çizilir.
// ============================================================================
final HEADLIGHT = <double>[255, 244, 214];

final TAILLIGHT = <double>[255, 40, 40];

final CONVOY_SLOTS = 10.0;

final CONVOY_LANE = 82.5;

final SOCKET_R = 92.0;

final SALUTE_EVERY = 5.5;

// Yuvalar tepedeki armanın iki yanından başlar
double socketAngle(double k) => -math.pi / 2 + ((k + 0.5) / CONVOY_SLOTS) * TAU;

double angGap(double a, double b) => math.atan2(math.sin(a - b), math.cos(a - b)).abs();

class ConvoyState {
  ConvoyState({required this.lead, required this.salute, required this.dust});
  double lead;
  double salute;
  List<Dust> dust;
}

final convoy = FrameDef<ConvoyState>(
  init: (Env env) {
    final rnd = env.rnd;
    return ConvoyState(
      lead: -math.pi / 2,
      salute: 1.2,
      dust: List.generate(
        26,
        (_) => Dust(a: rnd() * TAU, r: 104 + rnd() * 20, w: (0.06 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.9),
      ),
    );
  },
  step: (ConvoyState s, Env env) {
    final dt = env.dt;
    final t = env.t;
    s.lead += (0.85 + 0.15 * math.sin(t * 0.6)) * dt;
    s.salute = (s.salute + dt) % SALUTE_EVERY;
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
  },
  draw: (ConvoyState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final lit = max2(0, min2(CONVOY_SLOTS, level.roundToDouble()));
    final full = lit == CONVOY_SLOTS;
    final warm = mix(accent, <double>[255, 214, 140], 0.45);
    final beam = mix(HEADLIGHT, accent, 0.22);

    // Selektör: farlar sırayla 0.09 sn arayla yanar, ardından dışa dalga
    double saluteOf(double k) {
      final d = s.salute - k * 0.09;
      return d > 0 && d < 0.35 ? math.sin((math.pi * d) / 0.35) : 0.0;
    }

    final wave = (s.salute - 1) / 0.9;

    // Yanan yuvalardan dışa vuran far huzmeleri
    for (var k = 0; k < lit; k++) {
      final a = socketAngle(k.toDouble()), hw = 0.07, f = saluteOf(k.toDouble());
      final g = ctx.createRadialGradient(0, 0, 96, 0, 0, 124 + 4 * f);
      g.addColorStop(0, rgba(warm, 0.32 + 0.5 * f));
      g.addColorStop(1, rgba(warm, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(96 * math.cos(a - hw * 0.4), 96 * math.sin(a - hw * 0.4));
      ctx.lineTo(124 * math.cos(a - hw), 124 * math.sin(a - hw));
      ctx.lineTo(124 * math.cos(a + hw), 124 * math.sin(a + hw));
      ctx.lineTo(96 * math.cos(a + hw * 0.4), 96 * math.sin(a + hw * 0.4));
      ctx.closePath();
      ctx.fill();
    }
    if (full) {
      final g = ctx.createRadialGradient(0, 0, 96, 0, 0, 116);
      g.addColorStop(0, rgba(accent, 0.22 + 0.08 * math.sin(t * 1.7)));
      g.addColorStop(1, rgba(accent, 0));
      annulus(ctx, 96, 116);
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Gövde: siyah krom, şampanya altını kuşak ve asfalt konvoy şeridi; yanan farların camı ayrı katmandan açılır
    final lens = image('cv_on');
    if (lens == null || !(drawBody(ctx, 'cv', accent, keep: 0.12))) return;
    sweepBody(ctx, 'cv', t + 1.4, 5.8, 2.3, 0.6);
    ctx.setLineDash(<double>[2.2, 2.6]);
    ctx.lineDashOffset = -t * 6;
    hairline(ctx, CONVOY_LANE, rgba(accent, full ? 0.6 : 0.35), 0.45);
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;

    // Yanan komşu yuvalar arasında akan enerji
    ctx.lineCap = StrokeCap.round;
    for (var k = 0; k < lit - 1 + (full ? 1 : 0); k++) {
      final a0 = socketAngle(k.toDouble()), a1 = socketAngle(k + 1.0);
      final ph = (t * 0.7 + k * 0.37) % 1, pa = lerp(a0 + 0.1, a1 - 0.1, ph);
      bloom(ctx, SOCKET_R * math.cos(pa), SOCKET_R * math.sin(pa), 5, mix(accent, WHITE, 0.4), math.sin(math.pi * ph));
    }

    // Konvoy: lider önde, katılan arkadaşlar zikzak düzende arkasında; her birinin stop izi
    void rider(double ang, double r, RGB c, double len, double trail, String name) {
      for (var i = 0; i < 10; i++) {
        final a0 = ang - 0.05 - i * trail / 10, a1 = a0 - trail / 10;
        ctx.strokeStyle = rgba(TAILLIGHT, (1 - i / 10) * 0.7);
        ctx.lineWidth = 1.2 * (1 - i / 14);
        ctx.beginPath();
        ctx.arc(0, 0, r, a1, a0);
        ctx.stroke();
      }
      ctx.blend = BlendMode.plus;
      bloom(ctx, r * math.cos(ang + 0.085), r * math.sin(ang + 0.085), len * 0.62, HEADLIGHT, 0.85);
      ctx.blend = BlendMode.srcOver;
      drawBike(ctx, r * math.cos(ang), r * math.sin(ang), ang + math.pi / 2, len, c, name);
    }

    ctx.save();
    annulus(ctx, 78, 87);
    ctx.clip();
    ctx.lineCap = StrokeCap.butt;
    for (var i = lit; i >= 1; i--) {
      final ang = s.lead - i * 0.235 + 0.02 * math.sin(t * 2.2 + i);
      rider(ang, CONVOY_LANE + (i % 2 != 0 ? 1.9 : -1.9), <double>[206, 212, 222], 9.5, 0.12, 'mate');
    }
    rider(s.lead, CONVOY_LANE, accent, 11.5, 0.24, 'lead');
    ctx.restore();

    // Yanan farlar: prizmalı cam render'ı, lider geçerken ve selektörde parlayan hüzme
    if (lit != 0) {
      final lamps = cachedLayer('lamps', str(lit), ctx, (g) {
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, 131, -math.pi / 2, -math.pi / 2 + (lit / CONVOY_SLOTS) * TAU);
        g.closePath();
        g.clip();
        drawFit(g, lens, UP('cv')['on']);
      });
      drawLayer(ctx, lamps, FULL);
    }
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var k = 0; k < lit; k++) {
      final a = socketAngle(k.toDouble()), x = SOCKET_R * math.cos(a), y = SOCKET_R * math.sin(a);
      final pass = math.exp(-(pow2(angGap(a, s.lead) / 0.16, 2))), f = saluteOf(k.toDouble());
      bloom(ctx, x, y, 10 + 6 * pass + 10 * f, beam, 0.42 + 0.35 * pass + 0.5 * f);
      if (f > 0.4) glint4(ctx, x, y, 6 + 7 * f, f, 0.2 + t * 0.4, HEADLIGHT);
    }
    ctx.restore();

    // Selektör dalgası
    if (full && wave > 0 && wave < 1) {
      ctx.strokeStyle = rgba(warm, (1 - wave) * 0.85);
      ctx.lineWidth = 2.4 * (1 - wave) + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 27 * (1 - (1 - wave) * (1 - wave)), 0, TAU);
      ctx.stroke();
    }

    // Arma: katılan arkadaş sayısı, kalkanın siyah minesinde şampanya altını rakam
    final gold = ctx.createLinearGradient(-8, -109, 8, -97);
    gold.addColorStop(0, 0xfffff7e4);
    gold.addColorStop(0.5, 0xffe3c893);
    gold.addColorStop(1, 0xff9a7a46);
    ctx.font = 'italic 900 ${(full ? 11 : 12).toString()}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    ctx.fillStyle = 0x99000000;
    ctx.fillText(str(lit), -0.2, -102.6);
    ctx.fillStyle = full ? gold : 0xccd9c08f;
    ctx.fillText(str(lit), -0.6, -103.1);
    ctx.save();
    ctx.blend = BlendMode.plus;
    bloom(ctx, 0, -94.5, 6 + math.sin(t * 2), accent, full ? 0.75 : 0.4);
    ctx.restore();

    // Altın tozu (tam açıldığında)
    if (full) {
      for (final d in s.dust) {
        final tw = 0.5 + 0.5 * math.sin(t * 2.4 + d.ph);
        ctx.fillStyle = rgbaMix(accent, <double>[214, 192, 143], 0.5, 0.25 + 0.7 * tw);
        ctx.beginPath();
        ctx.arc(d.r * math.cos(d.a), d.r * math.sin(d.a) + 2 * math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU);
        ctx.fill();
      }
    }
  },
);

// ============================================================================
// YOL HİKÂYECİSİ — 10 paylaşım yapanlara özel.
// Profil fotoğrafının çevresinde dönen 35 mm film şeridi: her paylaşım bir kareyi yol sahnesiyle doldurur.
// Tepede objektif rozeti; birkaç saniyede bir flaş patlar ve dolu karelerden beğeni kalpleri yükselir.
// env.level (0-10): paylaşım sayısı; 10'un altında boş kareler negatif film olarak kalır.
// ============================================================================
final STORY_CELLS = 10;

final STORY_FLASH_EVERY = 5.5;

// Kare sahneleri: gökyüzü üst, gökyüzü ufuk, dağ, yol rengi, güneş/ay
final STORY_SCENES = <List<int>>[
  [0xffff7a59, 0xffffd18a, 0xff5b2a4a, 0xff2b2230, 0xfffff1c4],
  [0xff3d8bfd, 0xffbfe3ff, 0xff4f6b5a, 0xff3a3d42, 0xfffffbe8],
  [0xff0b1640, 0xff3a3f8f, 0xff141a3a, 0xff16171c, 0xffe8ecff],
  [0xff6b4aa8, 0xffffb37a, 0xff3b2f5c, 0xff2a2633, 0xffffe3a8],
  [0xffe0a04a, 0xffffe2a6, 0xffa8642c, 0xff5a4632, 0xfffff6dc],
];

class Heart {
  Heart({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max, required this.size, required this.rot});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
  double size;
  double rot;
}

void heartPath(Ctx ctx, double x, double y, double s, double rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 1);
  ctx.bezierCurveTo(-1.6, -0.1, -1.1, -1.6, 0, -0.75);
  ctx.bezierCurveTo(1.1, -1.6, 1.6, -0.1, 0, 1);
  ctx.closePath();
  ctx.restore();
}

void storyScene(Ctx ctx, int k, double t) {
  final [skyTop, skyLow, hill, road, orb] = STORY_SCENES[k % STORY_SCENES.length];
  final sky = ctx.createLinearGradient(0, -8, 0, 2);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyLow);
  ctx.fillStyle = sky;
  ctx.fillRect(-21, -8, 42, 16);
  final night = k % STORY_SCENES.length == 2;
  if (night) {
    ctx.fillStyle = 0xd9ffffff;
    for (var i = 0; i < 9; i++) {
      ctx.fillRect((-19 + ((i * 37) % 38)).toDouble(), (-7 + ((i * 13) % 6)).toDouble(), 0.5, 0.5);
    }
  }
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(8.0 - (k % 3) * 7, -3.5 + (k % 2), night ? 1.6 : 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = hill;
  ctx.beginPath();
  ctx.moveTo(-21, 1);
  for (var x = -21; x <= 21; x += 3) {
    ctx.lineTo(x.toDouble(), -0.5 - 2.6 * math.sin(x * 0.18 + k * 1.7).abs());
  }
  ctx.lineTo(21, 8);
  ctx.lineTo(-21, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = road;
  ctx.beginPath();
  ctx.moveTo(-1, 0.6);
  ctx.lineTo(1, 0.6);
  ctx.lineTo(9, 8);
  ctx.lineTo(-9, 8);
  ctx.closePath();
  ctx.fill();
  // Akan şerit çizgileri: sahne canlı bir yol görüntüsü gibi akar
  ctx.fillStyle = 0xe6fff0be;
  for (var i = 0; i < 3; i++) {
    final q = (i / 3 + t * 0.6) % 1, y = 1 + 7 * q * q, w = 0.25 + 0.6 * q;
    ctx.fillRect(-w / 2, y, w, 0.5 + 1.6 * q);
  }
}

class StorytellerState {
  StorytellerState({required this.flash, required this.hearts, required this.fired});
  double flash;
  List<Heart> hearts;
  bool fired;
}

final storyteller = FrameDef<StorytellerState>(
  init: (Env _) => StorytellerState(flash: 1.4, hearts: <Heart>[], fired: false),
  step: (StorytellerState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final level = env.level;
    final t = env.t;
    final prev = s.flash;
    s.flash = (s.flash + dt) % STORY_FLASH_EVERY;
    final lit = math.max(0, math.min(STORY_CELLS, level.round()));
    if (s.flash < prev && lit > 0) {
      // Flaş: dolu karelerden kalpler yükselir
      final film = t * 0.12;
      for (var i = 0; i < 4 + lit; i++) {
        final k = (rnd() * lit).floor(), a = film + ((k + 0.5) / STORY_CELLS) * TAU - math.pi / 2;
        final r = 97 + rnd() * 3, max = 1.3 + rnd() * 0.8;
        s.hearts.add(
          Heart(
            x: r * math.cos(a),
            y: r * math.sin(a),
            vx: math.cos(a) * 18 + (rnd() - 0.5) * 12,
            vy: math.sin(a) * 18 - 22 - rnd() * 14,
            life: max,
            max: max,
            size: 2.2 + rnd() * 1.8,
            rot: (rnd() - 0.5) * 0.6,
          ),
        );
      }
    }
    for (final h in s.hearts) {
      h.x += (h.vx + 6 * math.sin(h.life * 4)) * dt;
      h.y += h.vy * dt;
      h.vx *= 1 - 1.2 * dt;
      h.vy = h.vy * (1 - 1.2 * dt) - 8 * dt;
      h.life -= dt;
    }
    s.hearts.removeWhere((h) => h.life <= 0);
  },
  draw: (StorytellerState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final lit = math.max(0, math.min(STORY_CELLS, level.round()));
    final full = lit == STORY_CELLS;
    final film = t * 0.12;
    final flashK = s.flash < 0.35 ? 1 - s.flash / 0.35 : 0.0;

    if (full) {
      final g = ctx.createRadialGradient(0, 0, 96, 0, 0, 114);
      g.addColorStop(0, rgba(accent, 0.22 + 0.06 * math.sin(t * 1.6)));
      g.addColorStop(1, rgba(accent, 0));
      annulus(ctx, 96, 114);
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Film şeridi: delikleri ve metal kare çerçeveleriyle render; ışığı sabit kalsın diye sekiz fazlı tablodan döner
    final strip = image('st_film'), gloss = image('st_gloss');
    if (!(allReady(['st_ring', 'st_shadow'])) || strip == null || gloss == null) return;
    drawSpin(ctx, spinner('film', ctx, strip, UP('st').film), UP('st').film, film / DEG);
    ctx.save();
    ctx.rotate(film);

    // Kareler: dolu kare yol sahnesi, boş kare turuncu negatif film
    for (var k = 0; k < STORY_CELLS; k++) {
      final a = ((k + 0.5) / STORY_CELLS) * TAU - math.pi / 2;
      ctx.save();
      ctx.rotate(a);
      ctx.translate(85.7, 0);
      ctx.rotate(math.pi / 2);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-19.8, -7.05, 39.6, 14.1, 1.3);
      ctx.clip();
      if (k < lit) {
        storyScene(ctx, k, t + k * 0.13);
        final vg = ctx.createRadialGradient(0, 0, 6, 0, 0, 24);
        vg.addColorStop(0, 0x00000000);
        vg.addColorStop(1, 0x73000000);
        ctx.fillStyle = vg;
        ctx.fillRect(-21, -8, 42, 16);
        // baskının üstündeki cam parlaması
        final gl = ctx.createLinearGradient(-20, -8, 6, 9);
        gl.addColorStop(0, 0x57ffffff);
        gl.addColorStop(0.32, 0x0dffffff);
        gl.addColorStop(0.33, 0x00ffffff);
        ctx.fillStyle = gl;
        ctx.fillRect(-21, -8, 42, 16);
        if (flashK > 0) {
          ctx.fillStyle = rgbaOf(255, 255, 255, 0.75 * flashK);
          ctx.fillRect(-21, -8, 42, 16);
        }
      } else {
        ctx.fillStyle = 0x59ffbe78;
        ctx.font = '700 4px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = TextAlign.center;
        ctx.textBaseline = TextBase.middle;
        ctx.fillText((k + 1).toString().padLeft(2, '0'), 0, 0.4);
      }
      ctx.restore();
      if (k < lit) {
        ctx.strokeStyle = rgbaMix(accent, WHITE, 0.2, 0.95);
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.roundRect(-19.9, -7.15, 39.8, 14.3, 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();

    // Netleme halkası, iç bilezik ve objektif gövdesi filmin üstüne gölgesiyle oturur
    drawBody(ctx, 'st', null);
    sweepBody(ctx, 'st', t + 1.8, 5.6, 2.2, 0.6);

    // Objektif: diyafram flaşta kısılır; kaplamalı cam tema renginde yansır, ortasında paylaşım sayısı
    ctx.save();
    ctx.translate(0, -101);
    final open = 5.9 - 3.6 * flashK;
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 8.35, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 0xff07080b;
    ctx.fillRect(-9, -9, 18, 18);
    final glass = ctx.createRadialGradient(-1.6, -1.8, 0.3, 0, 0, open + 0.6);
    glass.addColorStop(0, rgbaMix(accent, WHITE, 0.55, 1));
    glass.addColorStop(0.45, rgba(accent, 0.95));
    glass.addColorStop(1, rgbaMix(accent, <double>[0, 0, 0], 0.82, 1));
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(0, 0, open + 0.6, 0, TAU);
    ctx.fill();
    ctx.rotate(t * 0.3);
    for (var i = 0; i < 8; i++) {
      final a = (i / 8) * TAU, g = ctx.createLinearGradient(open * math.cos(a), open * math.sin(a), 9 * math.cos(a + 0.9), 9 * math.sin(a + 0.9));
      g.addColorStop(0, 0xff5b616b);
      g.addColorStop(0.25, 0xff2c3037);
      g.addColorStop(1, 0xff101216);
      ctx.fillStyle = g;
      ctx.strokeStyle = 0xa6000000;
      ctx.lineWidth = 0.18;
      ctx.beginPath();
      ctx.moveTo(open * math.cos(a), open * math.sin(a));
      ctx.lineTo(10 * math.cos(a - 0.35), 10 * math.sin(a - 0.35));
      ctx.lineTo(10 * math.cos(a + 0.8), 10 * math.sin(a + 0.8));
      ctx.lineTo(open * math.cos(a + TAU / 8), open * math.sin(a + TAU / 8));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 0xffffffff;
    ctx.font = '900 ${str(full ? 6.0 : 6.6)}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    if (flashK < 0.5) ctx.fillText(lit.toString(), 0, 0.4);
    ctx.restore();
    ctx.save();
    ctx.blend = BlendMode.plus;
    drawLayer(ctx, cachedLayer('gloss', '', ctx, (g) => drawFit(g, gloss, UP('st')['gloss'])), <double>[-12, -113, 24, 24]);
    if (flashK > 0) {
      bloom(ctx, 11.8, -112.2, 32 * flashK + 6, WHITE, flashK);
      glint4(ctx, 11.8, -112.2, 13 * flashK, flashK, 0.1, <double>[235, 244, 255]);
    }
    ctx.restore();

    // Beğeni kalpleri
    for (final h in s.hearts) {
      final k = clamp(h.life / h.max), grow = clamp((h.max - h.life) / 0.25);
      heartPath(ctx, h.x, h.y, h.size * (0.6 + 0.4 * grow), h.rot);
      ctx.fillStyle = rgba(accent, min2(1, k * 1.5));
      ctx.fill();
      ctx.strokeStyle = rgbaOf(255, 255, 255, 0.7 * k);
      ctx.lineWidth = 0.3;
      ctx.stroke();
    }
  },
);

// ============================================================================
// BİN KİLOMETRE — 1000 km yol katedenlere özel.
// Gece mavisi mine ve altın pahlar; minede harita kontur çizgileri akar. Halkada kıvrılan altın rotada
// her 100 km'de bir kilometre taşı durur; tema renginde sürücü rotada ilerler, geçtiği taş parlar.
// Altta mekanik kilometre sayacı birkaç saniyede bir 0999'dan 1000'e döner: altın patlama ve şok dalgası.
// env.level (0-10): katedilen yol / 100 km; 10'un altında taşlar ve rota o kadarıyla yanar.
// ============================================================================
final KM_STONES = 10.0;

final KM_CYCLE = 7.0;

final KM_ROLL_AT = 3.2;

final ROUTE_R = 85.0;

final KM_GOLD = <double>[255, 210, 110];

double routeR(double a) => ROUTE_R + 3.1 * math.sin(5 * a + 0.6) + 1.4 * math.sin(11 * a + 1.3);

// Rota tepeden başlar, saat yönünde ilerler; taşlar armanın iki yanından başlar
double routeAngle(double q) => -math.pi / 2 + q * TAU;

(double, double) routePt(double q) {
  final a = routeAngle(q), r = routeR(a);
  return (r * math.cos(a), r * math.sin(a));
}

class KmSpark {
  KmSpark({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max, required this.size});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
  double size;
}

class KilometreState {
  KilometreState({required this.cyc, required this.ride, required this.burst, required this.dust});
  double cyc;
  double ride;
  List<KmSpark> burst;
  List<Dust> dust;
}

final kilometre = FrameDef<KilometreState>(
  init: (Env env) {
    final rnd = env.rnd;
    return KilometreState(
      cyc: 0.4,
      ride: 0,
      burst: <KmSpark>[],
      dust: List.generate(
        30,
        (_) => Dust(a: rnd() * TAU, r: 104 + rnd() * 22, w: (0.06 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 1),
      ),
    );
  },
  step: (KilometreState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final level = env.level;
    final prev = s.cyc;
    s.cyc = (s.cyc + dt) % KM_CYCLE;
    final progress = clamp(level / KM_STONES);
    s.ride = (s.ride + dt * 0.11) % 1;
    if (progress < 1) s.ride = min2(s.ride, progress);
    if (progress >= 1 && prev < KM_ROLL_AT + 0.45 && s.cyc >= KM_ROLL_AT + 0.45) {
      for (var i = 0; i < 70; i++) {
        final a = (-0.5 + (rnd() - 0.5) * 1.6) * math.pi, v = 40 + rnd() * 110, max = 0.8 + rnd() * 0.9;
        s.burst.add(KmSpark(x: (rnd() - 0.5) * 16, y: 96, vx: math.cos(a) * v, vy: math.sin(a) * v, life: max, max: max, size: 0.6 + rnd() * 1.2));
      }
    }
    for (final p in s.burst) {
      p.vy += 90 * dt;
      p.vx *= 1 - 1.4 * dt;
      p.vy *= 1 - 1.4 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    s.burst.removeWhere((p) => p.life <= 0);
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
  },
  draw: (KilometreState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final lit = max2(0, min2(KM_STONES, level.roundToDouble()));
    final progress = lit / KM_STONES;
    final full = lit == KM_STONES;
    final sinceRoll = s.cyc - (KM_ROLL_AT + 0.45);
    final flash = full && sinceRoll >= 0 && sinceRoll < 0.9 ? 1 - sinceRoll / 0.9 : 0.0;

    // Dönen altın ışık huzmeleri ve hale (tam açıldığında)
    if (full) {
      final g = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
      g.addColorStop(0, rgba(KM_GOLD, 0.55 + 0.3 * flash));
      g.addColorStop(1, rgba(KM_GOLD, 0));
      ctx.save();
      ctx.rotate(t * 0.08);
      ctx.fillStyle = g;
      for (var i = 0; i < 24; i++) {
        final a = (i / 24) * TAU, hw = i % 2 != 0 ? 0.03 : 0.055, R = i % 2 != 0 ? 116 : 128;
        ctx.beginPath();
        ctx.moveTo(95 * math.cos(a - hw * 0.5), 95 * math.sin(a - hw * 0.5));
        ctx.lineTo(R * math.cos(a - hw), R * math.sin(a - hw));
        ctx.lineTo(R * math.cos(a + hw), R * math.sin(a + hw));
        ctx.lineTo(95 * math.cos(a + hw * 0.5), 95 * math.sin(a + hw * 0.5));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      final h = ctx.createRadialGradient(0, 0, 94, 0, 0, 116);
      h.addColorStop(0, rgba(accent, 0.3 + 0.08 * math.sin(t * 1.6)));
      h.addColorStop(1, rgba(accent, 0));
      annulus(ctx, 94, 116);
      ctx.fillStyle = h;
      ctx.fill();
    }

    // Gövde: mineli kadran; katedilen yol altınla dolar, geçilen kilometre taşları mineyle parlar
    final route = image('km_route'), stone = image('km_stone'), cap = image('km_mask');
    if (route == null || stone == null || cap == null) return;
    final ready = drawBody(
      ctx,
      'km',
      null,
      key: '${str(lit)}|${accent.join(',')}',
      over: (g) {
        void cut(double a, double b) {
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, 131, -math.pi / 2 + a * TAU, -math.pi / 2 + b * TAU);
          g.closePath();
          g.clip();
        }

        if (progress < 1) {
          g.save();
          cut(progress, 1);
          drawFit(g, multiplied('km_off', stone, <double>[66, 74, 104]), UP('km')['stone']);
          g.restore();
        }
        if (progress > 0) {
          g.save();
          cut(0, progress);
          drawFit(g, route, UP('km')['route']);
          drawFit(g, stone, UP('km')['stone']);
          tintOver(g, stone, UP('km')['stone'], cap, UP('km')['mask'], accent, 0.14);
          g.restore();
        }
      },
    );
    if (!ready) return;
    sweepBody(ctx, 'km', t + 1.2, 5.4, 2.4, 0.65);

    // Altın yolun üzerinde akan şerit çizgileri
    if (progress > 0) {
      ctx.lineJoin = StrokeJoin.round;
      ctx.lineCap = StrokeCap.round;
      ctx.beginPath();
      for (var i = 0, n = math.max(2, (progress * 240).ceil()); i <= n; i++) {
        final (x, y) = routePt(lerp(0, progress, i / n));
        if (i != 0) {
          ctx.lineTo(x, y);
        } else {
          ctx.moveTo(x, y);
        }
      }
      ctx.setLineDash(<double>[2.6, 5.4]);
      ctx.lineDashOffset = -t * 14;
      ctx.strokeStyle = 0xd9fffceb;
      ctx.lineWidth = 0.6;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;
    }

    // Kilometre taşları: sürücü yaklaşırken ve sayaç dönünce ışıldar
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var k = 0; k < lit; k++) {
      final q = (k + 0.5) / KM_STONES;
      final (x, y) = routePt(q);
      final near = math.exp(-(pow2(((s.ride - q + 1.5) % 1 - 0.5) / 0.035, 2))), a = 0.12 + 0.6 * near + 0.45 * flash;
      bloom(ctx, x, y, 7 + 6 * near + 6 * flash, KM_GOLD, a);
      if (near > 0.5) glint4(ctx, x, y, 5 * near, near, 0.3, <double>[255, 238, 190]);
    }
    ctx.restore();

    // Sürücü: rotada ilerleyen tema renginde ışık ve altın kıvılcım izi
    if (progress > 0) {
      for (var j = 14; j > 0; j--) {
        final q = s.ride - j * 0.004;
        if (q < 0) continue;
        final (x, y) = routePt(q);
        ctx.fillStyle = rgbaMix(KM_GOLD, WHITE, 0.3, (1 - j / 14) * 0.8);
        ctx.beginPath();
        ctx.arc(x, y, 1.6 * (1 - j / 18), 0, TAU);
        ctx.fill();
      }
      final (rx, ry) = routePt(s.ride);
      ctx.blend = BlendMode.plus;
      bloom(ctx, rx, ry, 9, accent, 1);
      ctx.blend = BlendMode.srcOver;
      final (px, py) = routePt(s.ride - 0.004);
      final (qx, qy) = routePt(s.ride + 0.004);
      drawBike(ctx, rx, ry, math.atan2(qy - py, qx - px), 11, accent);
    }

    // Mekanik kilometre sayacı: tamburlar 0999'dan 1000'e kademeli döner
    final shown = full ? 1000.0 : lit * 100;
    final roll = full ? clamp((s.cyc - KM_ROLL_AT) / 0.45) : 1.0;
    final from = full ? 999.0 : shown, to = shown;
    ctx.save();
    ctx.translate(0, 96);
    ctx.font = '800 7.4px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    final fd = str(from).padLeft(4, '0'), td = str(to).padLeft(4, '0');
    for (var i = 0; i < 4; i++) {
      final cx = -14.3 + i * 6.4;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 2.9, -5, 5.8, 10);
      ctx.clip();
      final g = ctx.createLinearGradient(0, -5, 0, 5);
      g.addColorStop(0, 0xff000000);
      g.addColorStop(0.5, 0xff1b1f2a);
      g.addColorStop(1, 0xff000000);
      ctx.fillStyle = g;
      ctx.fillRect(cx - 2.9, -5, 5.8, 10);
      // Sağdaki tambur önce döner, soldakiler kademeli olarak takip eder
      final k = fd[i] == td[i] ? 1.0 : clamp(roll * 1.6 - (3 - i) * 0.2);
      final e = 1 - pow2(1 - k, 3);
      ctx.fillStyle = i == 0 && full ? rgbaMix(accent, WHITE, 0.25, 1) : 0xfff4f1e8;
      if (e < 1) ctx.fillText(fd[i], cx, 0.4 - 10 * e);
      ctx.fillText(td[i], cx, 0.4 + 10 * (1 - e));
      ctx.restore();
    }
    ctx.font = '800 4.7px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 0xd9140900;
    ctx.fillText('KM', 14.55, 0.65);
    ctx.fillStyle = 0xfffff0bf;
    ctx.fillText('KM', 14.4, 0.3);
    if (flash > 0) {
      ctx.blend = BlendMode.plus;
      bloom(ctx, 0, 0, 22, KM_GOLD, flash);
      ctx.blend = BlendMode.srcOver;
    }
    ctx.restore();

    // Madalyon: mine ortasında kabartma sayı
    if (full) {
      ctx.save();
      ctx.blend = BlendMode.plus;
      bloom(ctx, 0, -101, 20, KM_GOLD, 0.16 + 0.1 * math.sin(t * 2) + 0.4 * flash);
      ctx.restore();
    }
    ctx.font = 'italic 900 ${str(full ? 7.0 : 7.8)}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    ctx.fillStyle = 0x8c000000;
    ctx.fillText(str(shown), 0.1, -101.2);
    final num_ = ctx.createLinearGradient(0, -105, 0, -98);
    num_.addColorStop(0, 0xfffff3c8);
    num_.addColorStop(1, 0xffe3ac3e);
    ctx.fillStyle = full ? num_ : 0xbff3d572;
    ctx.fillText(str(shown), -0.2, -101.7);

    // Sayaç dönünce şok dalgası ve altın kıvılcımlar
    if (flash > 0) {
      final q = 1 - flash;
      ctx.strokeStyle = rgba(KM_GOLD, (1 - q) * 0.85);
      ctx.lineWidth = 2.6 * (1 - q) + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 28 * (1 - (1 - q) * (1 - q)), 0, TAU);
      ctx.stroke();
    }
    for (final p in s.burst) {
      final k = clamp(p.life / p.max);
      ctx.fillStyle = rgbaMix(KM_GOLD, WHITE, 0.4 * k, k);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU);
      ctx.fill();
    }
    if (full) {
      for (final d in s.dust) {
        final tw = 0.5 + 0.5 * math.sin(t * 2.4 + d.ph);
        ctx.fillStyle = rgba(GOLD_DUST, 0.25 + 0.7 * tw);
        ctx.beginPath();
        ctx.arc(d.r * math.cos(d.a), d.r * math.sin(d.a) + 2 * math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU);
        ctx.fill();
      }
    }
  },
);

// ============================================================================
// KURUCU — Motonom'a ilk kaydolan 10 kişiye özel, sıra numaralı çerçeve.
// Pırlanta kesimli prizmatik kristal halka ve platin pahlar: dönen ışık 320 faseti tek tek yakar,
// parlayan fasetler gökkuşağı ışıltısı saçar. Arkada kutup ışığı perdeleri dalgalanır.
// Halkadaki 10 kristal koltuk 10 kurucuyu temsil eder; ışık birkaç saniyede bir 1'den başlayıp
// sırayla ilerler ve kullanıcının numarasında durur: yıldız patlaması, yatay ışık çizgisi, şok dalgası.
// env.level (1-10): kullanıcının kurucu sıra numarası.
// ============================================================================
// Holografik gökkuşağı
final HOLO = <RGB>[
  [255, 80, 120],
  [255, 200, 80],
  [90, 240, 170],
  [80, 170, 255],
  [190, 110, 255],
  [255, 80, 120],
];

final FOUNDER_SEATS = 10;

final FOUNDER_CYCLE = 6.5;

final FOUNDER_STEP = 0.17;

final SEAT_R = 97.2;

final AURORA = <RGB>[
  [80, 220, 255],
  [170, 110, 255],
];

RGB hsl(double h, double s, double l) {
  final a = s * min2(l, 1 - l);
  double f(double n) {
    final k = (n + h * 12) % 12;
    return 255 * (l - a * max2(-1, min2(min2(k - 3, 9 - k), 1)));
  }

  return <double>[f(0), f(8), f(4)];
}

double seatAngle(double k) => -math.pi / 2 + ((k + 0.5) / FOUNDER_SEATS) * TAU;

// Dört uzun, dört kısa kollu yıldız parlaması
void flare(Ctx ctx, double x, double y, double size, double rot, RGB col, double alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  for (var i = 0; i < 8; i++) {
    final long = i % 2 == 0, len = long ? size : size * 0.5, w = len * (long ? 0.09 : 0.11);
    ctx.save();
    ctx.rotate((i * math.pi) / 4);
    final g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, rgbaMix(col, WHITE, 0.7, alpha));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, w);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

class Glitter {
  Glitter({required this.a, required this.r, required this.w, required this.ph, required this.h, required this.size});
  double a;
  double r;
  double w;
  double ph;
  double h;
  double size;
}

class FounderState {
  FounderState({required this.cyc, required this.glitter});
  double cyc;
  List<Glitter> glitter;
}

final founder = FrameDef<FounderState>(
  init: (Env env) {
    final rnd = env.rnd;
    return FounderState(
      cyc: 0,
      glitter: List.generate(
        44,
        (_) =>
            Glitter(a: rnd() * TAU, r: 101 + rnd() * 26, w: (0.05 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, h: rnd(), size: 0.6 + rnd() * 1.1),
      ),
    );
  },
  step: (FounderState s, Env env) {
    final dt = env.dt;
    s.cyc = (s.cyc + dt) % FOUNDER_CYCLE;
    for (final g in s.glitter) {
      g.a += g.w * dt;
    }
  },
  draw: (FounderState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final n = math.max(1, math.min(FOUNDER_SEATS, level.round()));
    final chase = (s.cyc - 0.4) / FOUNDER_STEP;
    final since = s.cyc - 0.4 - (n - 1) * FOUNDER_STEP;
    final burst = since >= 0 && since < 1.3 ? 1 - since / 1.3 : 0.0;

    // Kutup ışığı perdeleri: dalgalanan üç bant, çerçevenin dışına taşar
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (final (li, col) in <RGB>[accent, ...AURORA].indexed) {
      final g = ctx.createRadialGradient(0, 0, 94, 0, 0, 128);
      g.addColorStop(0, rgba(col, 0.55));
      g.addColorStop(0.45, rgba(col, 0.22));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      final M = 120;
      for (var i = 0; i <= M; i++) {
        final a = (i / M) * TAU;
        final w = 0.5 + 0.5 * math.sin(3 * a + t * (0.6 + li * 0.17) + li * 2.1) * math.sin(5 * a - t * 0.35 + li);
        final r = 104 + 22 * w * w + 3 * math.sin(9 * a + t * 1.3 + li);
        if (i != 0) {
          ctx.lineTo(r * math.cos(a), r * math.sin(a));
        } else {
          ctx.moveTo(r * math.cos(a), r * math.sin(a));
        }
      }
      for (var i = M; i >= 0; i--) {
        final a = (i / M) * TAU;
        ctx.lineTo(95 * math.cos(a), 95 * math.sin(a));
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Holografik kristal fasetler ve platin bezel; gezen ışık fasetleri tek tek yakar
    final solitaire = image('fo_own'), ownMask = image('fo_ownmask');
    if (solitaire == null || ownMask == null || !(drawBody(ctx, 'fo', null))) return;
    sweepBody(ctx, 'fo', t + 0.8, 3.6, 2.4, 0.85);
    {
      final pr = ctx.createConicGradient(-t * 0.35, 0, 0);
      for (final (i, c) in HOLO.indexed) {
        pr.addColorStop(i / 5, rgba(c, 0.2));
      }
      ctx.save();
      ctx.blend = BlendMode.overlay;
      annulus(ctx, 74.8, 94.8);
      ctx.fillStyle = pr;
      ctx.fill();
      ctx.restore();
    }

    // #01'e özel dönen prizmatik hale
    if (n == 1) {
      final pr = ctx.createConicGradient(t * 0.9, 0, 0);
      for (final (i, c) in HOLO.indexed) {
        pr.addColorStop(i / 5, rgba(c, 0.9));
      }
      annulus(ctx, 102.2, 103.8);
      ctx.fillStyle = pr;
      ctx.fill();
    }

    // Kurucu koltukları: ışık 1'den başlayıp sırayla ilerler, kullanıcının koltuğunda durur
    for (var k = 0; k < FOUNDER_SEATS; k++) {
      final a = seatAngle(k.toDouble()), x = SEAT_R * math.cos(a), y = SEAT_R * math.sin(a);
      final own = k == n - 1;
      final passed = k < n && chase >= k ? math.exp(-(chase - k) * 1.2) : 0.0;
      if (own) {
        ctx.blend = BlendMode.plus;
        bloom(ctx, x, y, 15 + 4 * math.sin(t * 3) + 18 * burst, accent, 0.9);
        ctx.blend = BlendMode.srcOver;
        final jewel = sprite('own', accent.join(','), ctx, 16, 16, (g) {
          drawFit(g, solitaire, UP('fo')['own']);
          tintOver(g, solitaire, UP('fo')['own'], ownMask, UP('fo')['ownmask'], accent, 0.28);
        });
        ctx.drawImage(jewel, x - 8, y - 8, 16, 16);
        ctx.blend = BlendMode.plus;
        bloom(ctx, x, y, 8, accent, 0.3 + 0.1 * math.sin(t * 3) + 0.4 * burst);
        ctx.blend = BlendMode.srcOver;
      } else {
        if (passed > 0.05) {
          ctx.blend = BlendMode.plus;
          glint4(ctx, x, y, 7 * passed + 2, passed, 0.4, <double>[200, 230, 255]);
          ctx.blend = BlendMode.srcOver;
        }
      }
    }

    // Kullanıcının koltuğunda: yıldız parlaması, yatay ışık çizgisi, şok dalgası
    final oa = seatAngle(n - 1.0), ox = SEAT_R * math.cos(oa), oy = SEAT_R * math.sin(oa);
    ctx.blend = BlendMode.plus;
    flare(ctx, ox, oy, 9 + 3 * math.sin(t * 2.4) + 20 * burst, t * 0.4, mix(accent, WHITE, 0.3), 0.8);
    if (burst > 0) {
      final g = ctx.createLinearGradient(ox - 70, oy, ox + 70, oy);
      g.addColorStop(0, rgba(accent, 0));
      g.addColorStop(0.5, rgbaMix(accent, WHITE, 0.6, burst));
      g.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = g;
      ctx.fillRect(ox - 70, oy - 0.7 * burst - 0.2, 140, 1.4 * burst + 0.4);
    }
    ctx.blend = BlendMode.srcOver;
    if (burst > 0) {
      final q = 1 - burst;
      ctx.strokeStyle = rgbaMix(accent, WHITE, 0.4, burst * 0.85);
      ctx.lineWidth = 2.6 * burst + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 100 + 28 * (1 - (1 - q) * (1 - q)), 0, TAU);
      ctx.stroke();
    }

    // Elmas biçimli kristal rozetin sıra numarası
    ctx.save();
    ctx.translate(0, -103);
    ctx.textAlign = TextAlign.center;
    ctx.textBaseline = TextBase.middle;
    ctx.font = 'italic 900 9.4px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillStyle = 0xffffffff;
    ctx.fillText(n.toString().padLeft(2, '0'), 0, 0.8);
    if (showText(ctx)) {
      ctx.font = '800 2.6px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = rgbaMix(accent, WHITE, 0.55, 1);
      ctx.fillText('KURUCU', 0, -5.6);
    }
    flare(ctx, 10, -8, 5 + 2 * math.sin(t * 3.1), t * 0.6, WHITE, 0.85);
    ctx.restore();

    // Gökkuşağı ışıltıları
    for (final g in s.glitter) {
      final tw = pow2(max2(0, math.sin(t * 2.2 + g.ph)), 3);
      if (tw < 0.05) continue;
      final x = g.r * math.cos(g.a), y = g.r * math.sin(g.a);
      final c = hsl((g.h + t * 0.05) % 1, 1, 0.7);
      star(ctx, x, y, g.size * 4 * tw, t * 0.5 + g.ph, tw * 0.9);
      ctx.fillStyle = rgba(c, tw);
      ctx.beginPath();
      ctx.arc(x, y, g.size * 0.8, 0, TAU);
      ctx.fill();
    }
  },
);

// ============================================================================
// ROTA ATLASI — 10 rota tamamlayanlara özel.
// Gül altını bir usturlap: gece moru gök minesinde bulutsular süzülür, yıldızlar kırpışır.
// Tamamlanan her rota halkadaki takımyıldızda bir yıldızdır; tema renginde bir kuyruklu yıldız rotaları
// sırayla dolaşıp her yıldızı tutuşturur, kadrandaki iki alidat ibresi onu izler. Çerçevenin çevresinde
// üç armiller halka üç boyutlu döner: arkadan geçerken halkanın ve profil fotoğrafının arkasında kalır.
// 10 rota tamamlanınca kuyruklu yıldız 10. rotadan 1.'ye dönüp takımyıldızı kapatır: yıldızlar birlikte
// parlar, tepedeki askı halkasında kutup yıldızı doğar, şok dalgası yayılır, dışarıda yıldızlar kayar.
// env.level (0-10): tamamlanan rota sayısı; 10'un altında o kadar yıldız yanar.
// ============================================================================
final ATLAS_ROUTES = 10;

final ATLAS_STEP = 0.55;

final ATLAS_HOLD = 2.6;

final ROSE = <double>[240, 186, 160];

final STARLIGHT = <double>[222, 230, 255];

final NEBULA = <RGB>[
  [132, 84, 255],
  [255, 84, 182],
  [64, 196, 255],
  [96, 70, 210],
];

// Takımyıldızın yıldızları: halkanın çevresinde hafif düzensiz, iç ve dış yörüngeler arasında zikzak çizer
final ATLAS_STARS = <double>[80, 90, 83, 92, 79, 88, 93, 81, 89, 84].indexed.map((e) {
  final (k, r) = e;
  final a = -math.pi / 2 + ((k + 0.5) / ATLAS_ROUTES) * TAU + (<double>[3, -4, 2, -3, 5, -2, 3, -5, 2, -3])[k] * DEG;
  return (r * math.cos(a), r * math.sin(a));
}).toList();

// u: 0 = 1. yıldız, 9 = 10. yıldız, 10 = takımyıldız kapanıp yeniden 1. yıldız
(double, double) atlasPt(double u) {
  final k = math.max(0, u.floor()), f = u - k;
  final a = ATLAS_STARS[k % ATLAS_ROUTES], b = ATLAS_STARS[(k + 1) % ATLAS_ROUTES];
  return (lerp(a.$1, b.$1, f), lerp(a.$2, b.$2, f));
}

// Halka üzerindeki gezegen: ön yarıdaysa halkayla birlikte önde çizilir
void armillaryBead(Ctx ctx, double R, double inc, double node, double th, bool front, RGB col, double size, double glow) {
  final z = math.sin(th) * math.sin(inc);
  if ((z >= 0) != front) return;
  final x0 = R * math.cos(th), y0 = R * math.sin(th) * math.cos(inc);
  final x = x0 * math.cos(node) - y0 * math.sin(node), y = x0 * math.sin(node) + y0 * math.cos(node);
  final k = 0.6 + 0.4 * (z / R + 1) / 2;
  ctx.blend = BlendMode.plus;
  bloom(ctx, x, y, glow * k, col, 0.9 * k);
  ctx.blend = BlendMode.srcOver;
  final g = ctx.createRadialGradient(x - size * 0.35, y - size * 0.35, 0, x, y, size);
  g.addColorStop(0, 0xffffffff);
  g.addColorStop(0.45, rgbaMix(col, WHITE, 0.35, 1));
  g.addColorStop(1, rgbaMix(col, <double>[0, 0, 0], 0.45, 1));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, size * k, 0, TAU);
  ctx.fill();
}

class Meteor {
  Meteor({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
}

class SkyStar {
  SkyStar({required this.a, required this.r, required this.ph, required this.size});
  double a;
  double r;
  double ph;
  double size;
}

class AtlasState {
  AtlasState({required this.cyc, required this.sky, required this.dust, required this.meteors, required this.nextMeteor, required this.sparks});
  double cyc;
  List<SkyStar> sky;
  List<Dust> dust;
  List<Meteor> meteors;
  double nextMeteor;
  List<KmSpark> sparks;
}

class Armilla {
  Armilla({required this.R, required this.w, required this.inc, required this.node, required this.alpha, required this.ticks});
  double R;
  double w;
  double inc;
  double node;
  double alpha;
  bool ticks;
}

final atlas = FrameDef<AtlasState>(
  init: (Env env) {
    final rnd = env.rnd;
    return AtlasState(
      cyc: 0,
      meteors: <Meteor>[],
      nextMeteor: 1.2,
      sparks: <KmSpark>[],
      sky: List.generate(90, (_) => SkyStar(a: rnd() * TAU, r: 75.5 + rnd() * 19, ph: rnd() * TAU, size: 0.25 + pow2(rnd(), 2) * 0.75)),
      dust: List.generate(
        36,
        (_) => Dust(a: rnd() * TAU, r: 103 + rnd() * 24, w: (0.04 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.45 + rnd() * 0.9),
      ),
    );
  },
  step: (AtlasState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final level = env.level;
    final lit = math.max(0, math.min(ATLAS_ROUTES, level.round()));
    final full = lit == ATLAS_ROUTES;
    final cycle = full ? ATLAS_ROUTES * ATLAS_STEP + ATLAS_HOLD : math.max(0, lit - 1) * ATLAS_STEP + 1.8;
    final prev = s.cyc;
    s.cyc = (s.cyc + dt) % cycle;
    // Takımyıldız kapandığı an kutup yıldızından kıvılcımlar saçılır
    final closeAt = ATLAS_ROUTES * ATLAS_STEP;
    if (full && prev < closeAt && s.cyc >= closeAt) {
      for (var i = 0; i < 46; i++) {
        final a = rnd() * TAU, v = 30 + rnd() * 75, max = 0.9 + rnd() * 0.9;
        s.sparks.add(KmSpark(x: 0, y: -121, vx: math.cos(a) * v, vy: math.sin(a) * v - 20, life: max, max: max, size: 0.5 + rnd() * 1.1));
      }
    }
    for (final p in s.sparks) {
      p.vy += 60 * dt;
      p.vx *= 1 - 1.6 * dt;
      p.vy *= 1 - 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    s.sparks.removeWhere((p) => p.life <= 0);
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
    if (full && (s.nextMeteor -= dt) <= 0) {
      s.nextMeteor = 1.1 + rnd() * 1.8;
      final a = rnd() * TAU, dir = a + math.pi / 2 * (rnd() < 0.5 ? 1 : -1) + (rnd() - 0.5) * 0.5, v = 150 + rnd() * 70, max = 0.5 + rnd() * 0.25;
      s.meteors.add(Meteor(x: 124 * math.cos(a), y: 124 * math.sin(a), vx: math.cos(dir) * v, vy: math.sin(dir) * v, life: max, max: max));
    }
    for (final m in s.meteors) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
    }
    s.meteors.removeWhere((m) => m.life <= 0);
  },
  draw: (AtlasState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final lit = math.max(0, math.min(ATLAS_ROUTES, level.round()));
    final full = lit == ATLAS_ROUTES;
    final travelEnd = full ? ATLAS_ROUTES : math.max(0, lit - 1);
    final u = lit != 0 ? min2(travelEnd.toDouble(), s.cyc / ATLAS_STEP) : -1.0;
    final since = full ? s.cyc - ATLAS_ROUTES * ATLAS_STEP : -1.0;
    final fin = since >= 0 ? math.exp(-since * 1.5) : 0.0;
    final glowC = mix(accent, NEBULA[0], 0.45);

    // Takımyıldız tamamken dışarıda mor-tema renginde hale
    if (full) {
      final h = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
      h.addColorStop(0, rgba(glowC, 0.34 + 0.08 * math.sin(t * 1.4) + 0.35 * fin));
      h.addColorStop(1, rgba(glowC, 0));
      annulus(ctx, 96, 128);
      ctx.fillStyle = h;
      ctx.fill();
      for (final d in s.dust) {
        final tw = 0.5 + 0.5 * math.sin(t * 2.2 + d.ph);
        final x = d.r * math.cos(d.a), y = d.r * math.sin(d.a);
        if (d.size > 1.1) {
          star(ctx, x, y, d.size * 3.4 * tw, d.ph, 0.35 + 0.6 * tw);
          continue;
        }
        final c = d.ph < 0.8
            ? accent
            : d.ph < 4.2
            ? STARLIGHT
            : ROSE;
        ctx.fillStyle = rgbaMix(c, WHITE, 0.4, 0.2 + 0.7 * tw);
        ctx.beginPath();
        ctx.arc(x, y, d.size * (0.6 + 0.4 * tw), 0, TAU);
        ctx.fill();
      }
    }

    // Armiller halkalar: biri hep var, ikisi 10 rota tamamlanınca eklenir
    final rings = <Armilla>[
      Armilla(R: 112, w: 5.6, inc: (74 + 4 * math.sin(t * 0.23)) * DEG, node: (-16 + 5 * math.sin(t * 0.17)) * DEG, alpha: full ? 1 : 0.75, ticks: true),
    ];
    if (full) {
      rings.add(Armilla(R: 107, w: 3.8, inc: t * 0.42, node: 64 * DEG, alpha: 0.95, ticks: false));
      rings.add(Armilla(R: 103.5, w: 2.8, inc: 60 * DEG, node: 148 * DEG + t * 0.06, alpha: 0.9, ticks: false));
    }
    void beads(bool front) {
      final A = rings[0];
      armillaryBead(ctx, A.R, A.inc, A.node, t * 0.5, front, accent, 2.2, 9);
      if (full) {
        final C = rings[2];
        armillaryBead(ctx, C.R, C.inc, C.node, -t * 0.8 + 2, front, STARLIGHT, 1.4, 5);
      }
    }

    ctx.save();
    annulus(ctx, 72, 140);
    ctx.clip();
    for (final r in rings) {
      armillary(ctx, t, r.R, r.w, r.inc, r.node, false, r.alpha * 0.85, r.ticks);
    }
    beads(false);
    ctx.restore();

    // Gövde: aventürin gök, gül altını derece kadranı; tamamlanan rotaların yıldızları pırlantayla dolar
    final stars = image('at_star'), dial = image('at_ring');
    if (stars == null ||
        dial == null ||
        !(drawBody(
          ctx,
          'at',
          null,
          key: lit.toString(),
          over: (g) {
            if (lit == 0) return;
            g.save();
            g.beginPath();
            g.moveTo(0, 0);
            g.arc(0, 0, 131, -math.pi / 2, -math.pi / 2 + (lit / ATLAS_ROUTES) * TAU);
            g.closePath();
            g.clip();
            drawFit(g, stars, UP('at')['star']);
            g.restore();
          },
        ))) {
      return;
    }
    sweepBody(ctx, 'at', t + 1.5, 6.2, 2.4, 0.6);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (final st in s.sky) {
      final tw = 0.5 + 0.5 * math.sin(t * 1.9 + st.ph * 3), a = st.a + t * 0.018;
      ctx.fillStyle = rgba(STARLIGHT, 0.15 + 0.7 * tw * tw);
      ctx.beginPath();
      ctx.arc(st.r * math.cos(a), st.r * math.sin(a), st.size * (0.7 + 0.3 * tw), 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Takımyıldız çizgileri: tamamlanan rotalar arasında gül altını, kalanlar kesik çizgi
    ctx.lineCap = StrokeCap.round;
    for (var k = 0; k < ATLAS_ROUTES; k++) {
      final closing = k == ATLAS_ROUTES - 1;
      final (ax, ay) = ATLAS_STARS[k];
      final (bx, by) = ATLAS_STARS[(k + 1) % ATLAS_ROUTES];
      final done = closing ? full : k + 1 < lit;
      if (!done) {
        if (closing) continue;
        ctx.setLineDash(<double>[1.1, 1.9]);
        ctx.strokeStyle = 0x3dc8beff;
        ctx.lineWidth = 0.55;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      // Kapanış çizgisi kuyruklu yıldızın arkasından çizilir
      final reach = closing ? clamp(u - (ATLAS_ROUTES - 1)) : 1.0;
      if (reach <= 0) continue;
      final ex = lerp(ax, bx, reach), ey = lerp(ay, by, reach);
      final fresh = u >= k + 1
          ? math.exp(-(u - k - 1) * 0.9)
          : u > k
          ? 1.0
          : 0.0;
      ctx.blend = BlendMode.plus;
      ctx.strokeStyle = rgba(glowC, 0.2 + 0.25 * fresh + 0.5 * fin);
      ctx.lineWidth = 2.6 + 2 * fin;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.blend = BlendMode.srcOver;
      ctx.strokeStyle = rgbaMix(ROSE, WHITE, 0.3 + 0.5 * fresh + 0.5 * fin, 0.85);
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    // Yıldızlar: tamamlanan her rota bir yıldız; kuyruklu yıldız geçerken tutuşur
    for (var k = 0; k < ATLAS_ROUTES; k++) {
      final (x, y) = ATLAS_STARS[k];
      if (k >= lit) continue;
      final ign = u >= k ? math.exp(-(u - k) * ATLAS_STEP * 2.4) : 0.0;
      final b = min2(1.4, ign + fin);
      final tw = 0.85 + 0.15 * math.sin(t * 3.1 + k * 1.7);
      final col = mix(accent, STARLIGHT, 0.55);
      ctx.blend = BlendMode.plus;
      bloom(ctx, x, y, (6 + 6 * b) * tw, col, 0.3 + 0.55 * b);
      glint4(ctx, x, y, (2.6 + 4.4 * b) * tw, min2(1, 0.45 + 0.6 * b), 0, STARLIGHT);
      ctx.blend = BlendMode.srcOver;
    }

    // Kuyruklu yıldız: rotaları sırayla dolaşır
    var cometAng = -math.pi / 2 + t * 0.2;
    if (lit > 0) {
      for (var j = 22; j > 0; j--) {
        final uu = u - j * 0.028;
        if (uu < 0) continue;
        final (x, y) = atlasPt(uu);
        ctx.fillStyle = rgbaMix(accent, WHITE, 0.35, (1 - j / 23) * 0.85);
        ctx.beginPath();
        ctx.arc(x, y, 1.5 * (1 - j / 26), 0, TAU);
        ctx.fill();
      }
      final (cx, cy) = atlasPt(max2(0, u));
      cometAng = math.atan2(cy, cx);
      ctx.blend = BlendMode.plus;
      bloom(ctx, cx, cy, 9, accent, 1);
      flare(ctx, cx, cy, 5.5, t * 2, mix(accent, WHITE, 0.4), 0.8);
      ctx.blend = BlendMode.srcOver;
      ctx.fillStyle = 0xffffffff;
      ctx.beginPath();
      ctx.arc(cx, cy, 1.4, 0, TAU);
      ctx.fill();
    }

    // Alidat: kadranda karşılıklı iki ibre kuyruklu yıldızı izler
    for (final off in <double>[0, math.pi]) {
      final a = cometAng + off;
      // Alidadın camı: halkanın üstünde yarı saydam bir cetvel
      final ca = math.cos(a), sa = math.sin(a), px = -sa * 1.8, py = ca * 1.8;
      ctx.fillStyle = 0x12ffe2d3;
      ctx.beginPath();
      ctx.moveTo(74 * ca + px, 74 * sa + py);
      ctx.lineTo(96 * ca + px, 96 * sa + py);
      ctx.lineTo(96 * ca - px, 96 * sa - py);
      ctx.lineTo(74 * ca - px, 74 * sa - py);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 0x38ffe2d3;
      ctx.lineWidth = 0.3;
      ctx.stroke();
      spike(ctx, a, 102.8, 92.8, 0.04, 0xffffe2d3, 0xff8a4a32);
      ctx.fillStyle = rgbaMix(accent, WHITE, 0.3, 1);
      ctx.beginPath();
      ctx.arc(100.2 * math.cos(a), 100.2 * math.sin(a), 0.9, 0, TAU);
      ctx.fill();
    }

    // Halkaların ön yarısı
    ctx.save();
    annulus(ctx, 72, 140);
    ctx.clip();
    for (final r in rings) {
      armillary(ctx, t, r.R, r.w, r.inc, r.node, true, r.alpha, r.ticks);
    }
    beads(true);
    ctx.restore();

    // Askı tacı halkaların önünde kalır
    drawLayer(
      ctx,
      cachedLayer('throne', '', ctx, (g) {
        g.beginPath();
        g.rect(-20.5, -127, 41, 31.2);
        g.clip();
        drawFit(g, dial, UP('at')['ring']);
      }),
      <double>[-20.5, -127, 41, 31.2],
    );

    // Takımyıldız kapanınca şok dalgası
    if (fin > 0.02) {
      final q = 1 - fin;
      final R = 100 + 28 * (1 - (1 - q) * (1 - q));
      ctx.blend = BlendMode.plus;
      ctx.strokeStyle = rgba(glowC, fin * 0.4);
      ctx.lineWidth = 7 * fin + 1;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgbaMix(glowC, WHITE, 0.6, fin);
      ctx.lineWidth = 1.8 * fin + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      // Her rota yıldızından dışarı bir ışık huzmesi fırlar
      final len = 46 * (1 - pow2(1 - q, 3));
      for (final (x, y) in ATLAS_STARS) {
        final r = hypot(x, y), ux = x / r, uy = y / r;
        final ex = x + ux * len, ey = y + uy * len;
        final g = ctx.createLinearGradient(x, y, ex, ey);
        g.addColorStop(0, rgbaMix(STARLIGHT, WHITE, 0.5, 0.9 * fin));
        g.addColorStop(1, rgba(glowC, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - uy * 2.6, y + ux * 2.6);
        ctx.lineTo(ex - uy * 0.4, ey + ux * 0.4);
        ctx.lineTo(ex + uy * 0.4, ey - ux * 0.4);
        ctx.lineTo(x + uy * 2.6, y - ux * 2.6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.blend = BlendMode.srcOver;
    }

    if (showText(ctx)) {
      ctx.textAlign = TextAlign.center;
      ctx.textBaseline = TextBase.middle;
      ctx.fillStyle = full ? rgbaMix(accent, WHITE, 0.55, 1) : 0xfff4dccd;
      ctx.font = '800 ${str(full ? 6.4 : 4.6)}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(full ? '10' : '${lit.toString()}/10', 0, -106);
      ctx.fillStyle = 0xf2ffd6c4;
      ctx.font = '800 2.1px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText('ROTA', 0, -101.8);
    }

    // Kutup yıldızı: askı halkasının içinde doğar
    if (full) {
      ctx.blend = BlendMode.plus;
      final p = 0.5 + 0.5 * math.sin(t * 2.1);
      bloom(ctx, 0, -121, 7 + 3 * p + 16 * fin, mix(accent, STARLIGHT, 0.5), 0.75 + 0.25 * fin);
      flare(ctx, 0, -121, 7 + 2 * p + 20 * fin, 0, STARLIGHT, 0.9);
      if (fin > 0.02) {
        final lg = ctx.createLinearGradient(-70, 0, 70, 0);
        lg.addColorStop(0, rgba(glowC, 0));
        lg.addColorStop(0.5, rgbaMix(glowC, WHITE, 0.6, 0.8 * fin));
        lg.addColorStop(1, rgba(glowC, 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(0, -121, 70 * (0.4 + 0.6 * fin), 1.2, 0, 0, TAU);
        ctx.fill();
      }
      ctx.blend = BlendMode.srcOver;
      ctx.fillStyle = 0xffffffff;
      ctx.beginPath();
      ctx.arc(0, -121, 1.2, 0, TAU);
      ctx.fill();
      for (final p in s.sparks) {
        final k = clamp(p.life / p.max);
        if (p.size > 1.2) {
          star(ctx, p.x, p.y, p.size * 2.8 * k, p.life * 3, k);
        } else {
          ctx.fillStyle = rgbaMix(p.size > 0.9 ? ROSE : STARLIGHT, WHITE, 0.4 * k, k);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU);
          ctx.fill();
        }
      }

      // Kayan yıldızlar: yalnızca halkanın dışında
      ctx.save();
      annulus(ctx, 101, 140);
      ctx.clip();
      ctx.blend = BlendMode.plus;
      ctx.lineCap = StrokeCap.round;
      for (final m in s.meteors) {
        final k = clamp(m.life / m.max), e = math.sin(math.pi * k);
        final tx = m.x - m.vx * 0.12, ty = m.y - m.vy * 0.12;
        final g = ctx.createLinearGradient(m.x, m.y, tx, ty);
        g.addColorStop(0, rgba(STARLIGHT, 0.95 * e));
        g.addColorStop(1, rgba(glowC, 0));
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
);

// ============================================================================
// ŞEHRİN HÜKÜMDARI — Apexboard şehir sıralamasında üst üste 3 kez 1. olanlara özel.
// Avatar bir "küçük gezegen": etrafında dönen gece şehri (iki katmanlı, paralakslı), çevre yolunda
// akan trafik. Her şampiyonluk bir projektör ve sur tacının bir kulesini yakar; üçüncüsünde
// projektörler tacın arkasında buluşur (taç giyme), şehir baştan sona aydınlanır, havai fişekler patlar.
// ============================================================================
final SOV_TITLES = 3.0;

final SOV_STRIKE = <double>[0.35, 1.05, 1.75];

final SOV_CROWN = 2.55;

final SOV_CYCLE = 9.5;

final SOV_FADE = 0.7;

final SOV_P = (0.0, -114.0);

// Projektörler: sol, sağ, orta = 1., 2., 3. şampiyonluk. [taban açısı, salınım genliği, hızı, fazı, boyu]
final SOV_BEAMS = <(double, double, double, double, double)>[
  (-155 * DEG, 26 * DEG, 0.55, 0.0, 66.0),
  (-25 * DEG, 26 * DEG, 0.47, 2.0, 66.0),
  (-90 * DEG, 11 * DEG, 0.8, 1.0, 52.0),
];

// Taç giyme selamı: [fırlatma anı, açı, patlama yarıçapı]
final SOV_SALVO = <List<double>>[
  [SOV_CROWN - 0.32, -148 * DEG, 113],
  [SOV_CROWN - 0.12, -32 * DEG, 113],
  [SOV_CROWN + 0.1, -104 * DEG, 117],
];

final CITY_R0 = 75.0;

final WARM = <double>[255, 206, 128];

final SOV_GOLD = <double>[255, 205, 96];

final BEAM_WHITE = <double>[255, 236, 196];

double easeOut3(double k) => 1 - pow2(1 - k, 3);

double easeInOut3(double k) => (k < 0.5 ? 4 * k * k * k : 1 - pow2(-2 * k + 2, 3) / 2);

double angLerp(double a, double b, double k) => a + math.atan2(math.sin(b - a), math.cos(b - a)) * k;

// --- Şehir: bir kez üretilir. Binalar zemine dik durur (küçük gezegen perspektifi) ---
class CityWin {
  CityWin({required this.x, required this.y, required this.v, required this.ph, required this.cool});
  double x;
  double y;
  double v;
  double ph;
  bool cool;
}

class CityLayer {
  CityLayer({required this.path, required this.wins, required this.reds, required this.clocks});
  Path2D path;
  List<CityWin> wins;
  List<(double, double)> reds;
  List<(double, double)> clocks;
}

// Sol yarısı verilen simetrik siluet
List<(double, double)> mirrorUV(List<(double, double)> half) => <(double, double)>[
  ...half,
  ...[for (final (u, v) in half.toList().reversed.toList()) (-u, v)],
];

CityLayer buildCityLayer(int seed, bool back) {
  final rnd = mulberry32(seed);
  final path = Path2D();
  final wins = <CityWin>[], reds = <(double, double)>[], clocks = <(double, double)>[];
  var a = 0.0;
  for (var n = 0; ; n++) {
    final kind = back
        ? 'box'
        : n == 5 || n == 31
        ? 'dome'
        : n == 14
        ? 'clock'
        : n == 23
        ? 'cone'
        : n % 9 == 2
        ? 'spire'
        : n % 7 == 4
        ? 'stepped'
        : 'box';
    final w = back
        ? 3 + rnd() * 4
        : kind == 'dome'
        ? 12.6
        : kind == 'clock'
        ? 3.8
        : kind == 'cone'
        ? 5.6
        : kind == 'spire'
        ? 3.2 + rnd() * 1.4
        : kind == 'stepped'
        ? 4.2 + rnd() * 1.2
        : 2.6 + rnd() * 3;
    final gap = back ? 0.1 + rnd() * 0.5 : 0.25 + rnd() * 0.8;
    if (a + (w + gap) / CITY_R0 > TAU - 0.01) break;
    final c = a + w / 2 / CITY_R0;
    a += (w + gap) / CITY_R0;
    final cc = math.cos(c), sc = math.sin(c);
    (double, double) P(double u, double v) => ((CITY_R0 + v) * cc - u * sc, (CITY_R0 + v) * sc + u * cc);
    void poly(List<(double, double)> pts, [double du = 0]) {
      for (final (i, (u, v)) in pts.indexed) {
        final (x, y) = P(u + du, v);
        if (i != 0) {
          path.lineTo(x, y);
        } else {
          path.moveTo(x, y);
        }
      }
      path.closePath();
    }

    void grid(double half, double v1, [double du = 0]) {
      final cols = math.max(1, ((2 * half - 0.8) / 1.2).floor());
      for (var j = 0; j < cols; j++) {
        final u = du + (j - (cols - 1) / 2) * 1.2;
        for (var v = 1.1; v < v1 - 0.9; v += 1.45) {
          final (x, y) = P(u, v);
          wins.add(CityWin(x: x, y: y, v: v, ph: rnd() * 40, cool: rnd() < 0.18));
        }
      }
    }

    final B = -1.6; // taban çevre yolunun altına gömülür
    if (back) {
      final h = 6 + rnd() * 9;
      poly(<(double, double)>[(-w / 2, B), (-w / 2, h), (w / 2, h), (w / 2, B)]);
      continue;
    }
    switch (kind) {
      case 'dome':
        // Cami: kubbe, alem ve şerefeli iki minare
        final body = <(double, double)>[(-4.5, B), (-4.5, 4.0), (-3.4, 4.0)];
        for (var i = 0; i <= 12; i++) {
          final th = math.pi - (i / 12) * math.pi;
          body.add((3.4 * math.cos(th), 4 + 3.8 * math.sin(th)));
        }
        body.addAll([(4.5, 4.0), (4.5, B)]);
        poly(body);
        poly(<(double, double)>[(-0.14, 7.6), (-0.14, 9.1), (0.14, 9.1), (0.14, 7.6)]);
        final minaret = mirrorUV(<(double, double)>[(-0.45, B), (-0.45, 9.6), (-0.75, 9.6), (-0.75, 10.3), (-0.42, 10.3), (-0.42, 12.0), (0.0, 14.3)]);
        poly(minaret, -5.75);
        poly(minaret, 5.75);
        for (final u in <double>[-3, -1.5, 0, 1.5, 3]) {
          final (x, y) = P(u, 1.7);
          wins.add(CityWin(x: x, y: y, v: 1.7, ph: rnd() * 40, cool: false));
        }
      case 'clock':
        poly(mirrorUV(<(double, double)>[(-1.6, B), (-1.6, 12.0), (-1.9, 12.0), (-1.9, 12.6), (0.0, 16.2)]));
        clocks.add(P(0, 10.2));
        grid(1.6, 8.6);
      case 'cone':
        // Yuvarlak taş kule ve külahı
        poly(mirrorUV(<(double, double)>[(-2.3, B), (-2.3, 9.0), (-2.8, 9.0), (-2.8, 9.7), (-2.2, 9.7), (0.0, 14.8)]));
        grid(2.3, 8.4);
      case 'spire':
        final h = 10 + rnd() * 2.5;
        poly(mirrorUV(<(double, double)>[(-w / 2, B), (-w / 2, h), (-w / 4, h + 2.2), (-0.18, h + 2.2), (-0.18, h + 5.5)]));
        reds.add(P(0, h + 5.7));
        grid(w / 2, h);
      case 'stepped':
        final h = 8 + rnd() * 2.5;
        poly(
          mirrorUV(<(double, double)>[
            (-w / 2, B),
            (-w / 2, h),
            (-w * 0.34, h),
            (-w * 0.34, h + 1.3),
            (-w * 0.18, h + 1.3),
            (-w * 0.18, h + 2.6),
            (-0.35, h + 2.6),
            (-0.35, h + 4.6),
            (0.0, h + 5.2),
          ]),
        );
        grid(w / 2, h + 0.5);
      default:
        final h = 3.5 + pow2(rnd(), 1.4) * 8.5;
        if (h > 8 && rnd() < 0.5) {
          final w2 = w * 0.6, h2 = 1.5 + rnd() * 2.5;
          poly(<(double, double)>[(-w / 2, B), (-w / 2, h), (-w2 / 2, h), (-w2 / 2, h + h2), (w2 / 2, h + h2), (w2 / 2, h), (w / 2, h), (w / 2, B)]);
        } else {
          poly(<(double, double)>[(-w / 2, B), (-w / 2, h), (w / 2, h), (w / 2, B)]);
        }
        grid(w / 2, h);
    }
  }
  return CityLayer(path: path, wins: wins, reds: reds, clocks: clocks);
}

// Path2D yalnızca tarayıcıda vardır: şehir ilk çizimde üretilir
class CITYItem {
  CITYItem({required this.front, required this.back});
  CityLayer front;
  CityLayer back;
}

CITYItem? CITY;

CITYItem city() => (CITY ??= CITYItem(front: buildCityLayer(4021, false), back: buildCityLayer(977, true)));

// Projektör huzmesi: kaynağında dar ve parlak, uzaklaştıkça genişleyip söner
void searchBeam(Ctx ctx, double ox, double oy, double ang, double len, RGB col, double a) {
  final ca = math.cos(ang), sa = math.sin(ang), ex = ox + ca * len, ey = oy + sa * len, nx = -sa, ny = ca;
  for (final (spread, k) in <(double, double)>[(0.1, 0.55), (0.035, 0.85)]) {
    final w1 = len * spread, w0 = 0.6;
    final g = ctx.createLinearGradient(ox, oy, ex, ey);
    g.addColorStop(0, rgbaMix(col, WHITE, 0.6, a * k));
    g.addColorStop(0.3, rgba(col, a * k * 0.55));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox + nx * w0, oy + ny * w0);
    ctx.lineTo(ex + nx * w1, ey + ny * w1);
    ctx.lineTo(ex - nx * w1, ey - ny * w1);
    ctx.lineTo(ox - nx * w0, oy - ny * w0);
    ctx.closePath();
    ctx.fill();
  }
}

// Sur tacı (corona muralis): Roma'da şehir surlarına ilk çıkana verilen taç. Üç kule = üç şampiyonluk.
class CrownTower {
  CrownTower({required this.wx, required this.wt, required this.wb, required this.ww});
  double wx;
  double wt;
  double wb;
  double ww;
}

final CROWN_TOWERS = <CrownTower>[
  CrownTower(wx: -15.75, wt: -114.2, wb: -108, ww: 2.9),
  CrownTower(wx: 15.75, wt: -114.2, wb: -108, ww: 2.9),
  CrownTower(wx: 0, wt: -117.5, wb: -109.5, ww: 3.7),
];

void archWindow(Ctx ctx, double cx, double top, double bottom, double w) {
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, bottom);
  ctx.lineTo(cx - w / 2, top + w / 2);
  ctx.arc(cx, top + w / 2, w / 2, math.pi, 0);
  ctx.lineTo(cx + w / 2, bottom);
  ctx.closePath();
}

// Orta kulenin bayrağı: tema renginde, dalgalanan çatal flama
void crownFlag(Ctx ctx, double t, RGB accent, double rush) {
  ctx.strokeStyle = 0xfff3d572;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, -124.1);
  ctx.lineTo(0, -129.3);
  ctx.stroke();
  ctx.fillStyle = 0xfffff1c2;
  ctx.beginPath();
  ctx.arc(0, -129.4, 0.55, 0, TAU);
  ctx.fill();
  final N = 8, L = 7.6, speed = 5 + 5 * rush;
  double wave(double i) => math.sin(t * speed - i * 0.8) * 0.6 * (i / N);
  ctx.beginPath();
  for (var i = 0; i <= N; i++) {
    ctx.lineTo(0.3 + (i / N) * L, -128.9 + wave(i.toDouble()));
  }
  ctx.lineTo(0.3 + L - 1.6, -127.5 + wave(N - 1.0));
  for (var i = N; i >= 0; i--) {
    ctx.lineTo(0.3 + (i / N) * L, -126.1 - (i / N) * 0.5 + wave(i.toDouble()));
  }
  ctx.closePath();
  final fg = ctx.createLinearGradient(0, -129, 0, -126);
  fg.addColorStop(0, rgbaMix(accent, WHITE, 0.3, 1));
  fg.addColorStop(1, rgbaMix(accent, <double>[0, 0, 0], 0.35, 1));
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = 0x99280a0a;
  ctx.lineWidth = 0.25;
  ctx.stroke();
}

// Alt şerit: şehrin adı (ya da ilerleme), yay boyunca harf harf
void cityRibbon(Ctx ctx, RGB accent, String text, bool drawText) {
  final R = 103.7, C = math.pi / 2;
  var size = 4.2;
  final track = 0.5;
  ctx.font = '800 ${str(size)}px system-ui, -apple-system, "Segoe UI", sans-serif';
  var widths = [
    for (final ch in <String>[...text.split('')]) ctx.measureText(ch).width,
  ];
  var total = widths.fold(0.0, (s, w) => s + w) + track * (widths.length - 1);
  final maxText = 2 * 0.36 * R;
  if (total > maxText) {
    size *= maxText / total;
    ctx.font = '800 ${str(size)}px system-ui, -apple-system, "Segoe UI", sans-serif';
    widths = [
      for (final ch in <String>[...text.split('')]) ctx.measureText(ch).width,
    ];
    total = maxText;
  }
  (double, double) P(double r, double a) => (r * math.cos(a), r * math.sin(a));
  if (!drawText) return;
  // Harfler: soldan sağa, tepeleri merkeze bakar; açık temada şeride kazınmış koyu, koyu temada altın
  final bright = 0.3 * accent[0] + 0.59 * accent[1] + 0.11 * accent[2] > 115;
  final textHalf = total / 2 / R;
  var a = C + textHalf;
  ctx.textAlign = TextAlign.center;
  ctx.textBaseline = TextBase.middle;
  for (final (i, ch) in <String>[...text.split('')].indexed) {
    final da = widths[i] / R;
    final am = a - da / 2;
    ctx.save();
    ctx.translate(R * math.cos(am), R * math.sin(am));
    ctx.rotate(am - math.pi / 2);
    ctx.fillStyle = bright ? 0xbffff6d6 : 0x8c000000;
    ctx.fillText(ch, bright ? 0 : 0.18, 0.34);
    ctx.fillStyle = bright ? 0xff2c1804 : 0xfffff1c4;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    a -= da + track / R;
  }
  for (final side in <double>[-1, 1]) {
    final (x, y) = P(R, C + side * (textHalf + 0.045));
    star(ctx, x, y, 2.2, 0, 1);
  }
}

class Rocket {
  Rocket({required this.a, required this.r1, required this.k, required this.dur, required this.c});
  double a;
  double r1;
  double k;
  double dur;
  RGB c;
}

class FwSpark {
  FwSpark({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max, required this.c, required this.ph});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
  RGB c;
  double ph;
}

class FwFlash {
  FwFlash({required this.x, required this.y, required this.life, required this.c});
  double x;
  double y;
  double life;
  RGB c;
}

class SovState {
  SovState({
    required this.cyc,
    required this.sky,
    required this.dust,
    required this.rockets,
    required this.sparks,
    required this.flashes,
    required this.nextAmb,
  });
  double cyc;
  List<SkyStar> sky;
  List<Dust> dust;
  List<Rocket> rockets;
  List<FwSpark> sparks;
  List<FwFlash> flashes;
  double nextAmb;
}

double sovLit(double level) => max2(0, min2(SOV_TITLES, level.roundToDouble()));

double sovCycle(int lit) => (lit == SOV_TITLES ? SOV_CYCLE : (lit != 0 ? SOV_STRIKE[lit - 1] : 0.0) + 4.2);

void launchRocket(SovState s, double a, double r1, double Function() rnd, RGB accent) {
  final c = rnd() < 0.45
      ? SOV_GOLD
      : rnd() < 0.6
      ? mix(accent, WHITE, 0.25)
      : BEAM_WHITE;
  s.rockets.add(Rocket(a: a, r1: r1, k: 0, dur: 0.42 + rnd() * 0.12, c: c));
}

class BeamsItem {
  BeamsItem({required this.ox, required this.oy, required this.ang, required this.len, required this.a});
  double ox;
  double oy;
  double ang;
  double len;
  double a;
}

final sovereign = FrameDef<SovState>(
  init: (Env env) {
    final rnd = env.rnd;
    return SovState(
      cyc: 0,
      rockets: <Rocket>[],
      sparks: <FwSpark>[],
      flashes: <FwFlash>[],
      nextAmb: 0.8,
      sky: List.generate(70, (_) => SkyStar(a: rnd() * TAU, r: 84 + rnd() * 11.5, ph: rnd() * TAU, size: 0.22 + pow2(rnd(), 2) * 0.6)),
      dust: List.generate(
        30,
        (_) => Dust(a: rnd() * TAU, r: 104 + rnd() * 22, w: (0.03 + rnd() * 0.1) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.45 + rnd() * 0.9),
      ),
    );
  },
  step: (SovState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    final level = env.level;
    final accent = env.accent;
    final lit = sovLit(level);
    final full = lit == SOV_TITLES;
    final cycle = sovCycle(lit.toInt());
    final prev = s.cyc;
    s.cyc = (s.cyc + dt) % cycle;
    bool hit(double x) => prev <= s.cyc ? prev < x && x <= s.cyc : x > prev || x <= s.cyc;
    if (full) {
      for (final [at, a, r] in SOV_SALVO) {
        if (hit(at)) launchRocket(s, a, r, rnd, accent);
      }
      // Taç giymeden sonra arada bir şehirden havai fişek yükselir (tacın ve şeridin önüne düşmeyecek açılardan)
      if (s.cyc > SOV_CROWN + 1.4 && s.cyc < SOV_CYCLE - 1.6 && (s.nextAmb -= dt) <= 0) {
        s.nextAmb = 1.1 + rnd() * 1.2;
        final ranges = <(double, double)>[(-172.0, -120.0), (-60.0, -8.0), (128.0, 172.0), (8.0, 52.0)];
        final (lo, hi) = ranges[(rnd() * ranges.length).floor()];
        launchRocket(s, (lo + rnd() * (hi - lo)) * DEG, 108 + rnd() * 10, rnd, accent);
      }
    }
    for (final r in s.rockets) {
      r.k += dt / r.dur;
      if (r.k < 1) continue;
      final x = r.r1 * math.cos(r.a), y = r.r1 * math.sin(r.a);
      s.flashes.add(FwFlash(x: x, y: y, life: 0.5, c: r.c));
      final n = 46;
      for (var i = 0; i < n; i++) {
        final a = (i / n) * TAU + rnd() * 0.16, v = 31 + rnd() * 10, max = 1.1 + rnd() * 0.6;
        s.sparks.add(FwSpark(x: x, y: y, vx: math.cos(a) * v, vy: math.sin(a) * v, life: max, max: max, c: rnd() < 0.22 ? BEAM_WHITE : r.c, ph: rnd() * TAU));
      }
      for (var i = 0; i < 10; i++) {
        final a = rnd() * TAU, v = 6 + rnd() * 10, max = 0.7 + rnd() * 0.5;
        s.sparks.add(FwSpark(x: x, y: y, vx: math.cos(a) * v, vy: math.sin(a) * v, life: max, max: max, c: SOV_GOLD, ph: rnd() * TAU));
      }
    }
    s.rockets.removeWhere((r) => r.k >= 1);
    for (final p in s.sparks) {
      p.vx *= 1 - 1.9 * dt;
      p.vy *= 1 - 1.9 * dt;
      p.vy += 16 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    s.sparks.removeWhere((p) => p.life <= 0);
    for (final f in s.flashes) {
      f.life -= dt;
    }
    s.flashes.removeWhere((f) => f.life <= 0);
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
  },
  draw: (SovState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final level = env.level;
    final data = env.data;
    final lit = sovLit(level);
    final full = lit == SOV_TITLES;
    final cycle = sovCycle(lit.toInt());
    final cyc = s.cyc;
    final o0 = city();
    final front = o0.front;
    final back = o0.back;
    final rot = t * 0.045;
    final since = full ? cyc - SOV_CROWN : -1.0;
    final glory = since >= 0 ? math.exp(-since * 0.9) : 0.0;
    final conv = full ? easeInOut3(clamp((cyc - SOV_CROWN + 0.3) / 0.6)) * (1 - easeInOut3(clamp((cyc - SOV_CROWN - 1.5) / 1.1))) : 0.0;
    final fadeOut = 1 - clamp((cyc - (cycle - SOV_FADE)) / SOV_FADE);
    final beamC = mix(BEAM_WHITE, accent, 0.18);

    // Projektör ve kule penceresi seviyeleri: her şampiyonluk kendi anında, kısa bir kıvılcım titremesiyle yanar
    final on = SOV_STRIKE.indexed.map((e) {
      final (k, at) = e;
      if (k >= lit) return 0.0;
      final d = cyc - at;
      if (d < 0) return 0.0;
      var v = clamp(d / 0.1);
      if (d < 0.32) v *= fhash(((d * 36).floor() + k * 17).toDouble()) > 0.3 ? 1.0 : 0.25;
      return v * fadeOut;
    }).toList();
    final towerGlow = SOV_STRIKE.indexed.map((e) {
      final (k, at) = e;
      if (k >= lit) return 0.0;
      final d = cyc - at;
      final flash = d >= 0 ? math.exp(-d * 3) : 0.0;
      return min2(1, 0.35 + 0.5 * (d >= 0 ? fadeOut : 0.0) + 0.4 * flash + 0.3 * glory);
    }).toList();

    // Dış hale ve altın toz: yalnızca üç şampiyonluk tamamken
    if (full) {
      final haloC = mix(SOV_GOLD, accent, 0.35);
      final h = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
      h.addColorStop(0, rgba(haloC, 0.3 + 0.07 * math.sin(t * 1.3) + 0.4 * glory));
      h.addColorStop(1, rgba(haloC, 0));
      annulus(ctx, 96, 128);
      ctx.fillStyle = h;
      ctx.fill();
      for (final d in s.dust) {
        final tw = 0.5 + 0.5 * math.sin(t * 2 + d.ph);
        final x = d.r * math.cos(d.a), y = d.r * math.sin(d.a);
        if (d.size > 1.15) {
          star(ctx, x, y, d.size * 3.2 * tw, d.ph, 0.3 + 0.6 * tw);
          continue;
        }
        ctx.fillStyle = rgbaMix(d.ph < 1 ? accent : SOV_GOLD, WHITE, 0.4, 0.2 + 0.7 * tw);
        ctx.beginPath();
        ctx.arc(x, y, d.size * (0.6 + 0.4 * tw), 0, TAU);
        ctx.fill();
      }
    }

    // Gökyüzü: ufukta şehir ışıklarının tema renkli pusu, yukarıda gece laciverti
    final lift = (full ? 1.0 : 0.45 + 0.15 * lit) + 0.6 * glory;
    final horizon = mix(<double>[26, 14, 30], mix(accent, <double>[255, 168, 70], 0.45), clamp(0.42 * lift));
    final sky = ctx.createRadialGradient(0, 0, 73, 0, 0, 96);
    sky.addColorStop(0, rgba(horizon, 1));
    sky.addColorStop(0.32, rgbaMix(<double>[22, 16, 44], horizon, 0.45, 1));
    sky.addColorStop(0.66, 0xff0b1030);
    sky.addColorStop(1, 0xff04050d);
    annulus(ctx, 73, 96.2);
    ctx.fillStyle = sky;
    ctx.fill();
    ctx.save();
    annulus(ctx, 73, 96.2);
    ctx.clip();
    ctx.blend = BlendMode.plus;
    for (final st in s.sky) {
      final tw = 0.5 + 0.5 * math.sin(t * 1.7 + st.ph * 3);
      final a = st.a + rot * 0.4;
      ctx.fillStyle = rgba(<double>[226, 232, 255], 0.2 + 0.6 * tw * tw);
      ctx.beginPath();
      ctx.arc(st.r * math.cos(a), st.r * math.sin(a), st.size * (0.8 + 0.3 * tw), 0, TAU);
      ctx.fill();
    }
    ctx.blend = BlendMode.srcOver;

    // Uzak siluet: daha yavaş döner, derinlik verir
    ctx.save();
    ctx.rotate(rot * 0.6);
    ctx.fillStyle = rgbaMix(<double>[30, 36, 72], horizon, 0.25, 0.9);
    ctx.fill(back.path);
    ctx.restore();

    // Projektörler: şehrin arkasından yükselir; taç giyerken tacın arkasında buluşur
    final beams = SOV_BEAMS.indexed.map((e) {
      final (k, (base, amp, w, ph, len)) = e;
      final ox = 80 * math.cos(base), oy = 80 * math.sin(base);
      final sweep = base + amp * math.sin(t * w + ph);
      final target = math.atan2(SOV_P.$2 - oy, SOV_P.$1 - ox);
      final dist = hypot(SOV_P.$1 - ox, SOV_P.$2 - oy) + 3;
      return BeamsItem(ox: ox, oy: oy, ang: angLerp(sweep, target, conv), len: lerp(len, dist, conv), a: on[k] * (0.85 + 0.15 * math.sin(t * 7 + k)));
    }).toList();
    void drawBeams() {
      ctx.blend = BlendMode.plus;
      for (final b in beams) {
        if (b.a > 0.01) searchBeam(ctx, b.ox, b.oy, b.ang, b.len, beamC, b.a * (0.75 + 0.35 * glory));
      }
      ctx.blend = BlendMode.srcOver;
    }

    drawBeams();

    // Ön siluet: altın kenarlı binalar, pencereler, uçak ikaz lambaları, saat kulesi
    ctx.save();
    ctx.rotate(rot);
    final bg = ctx.createRadialGradient(0, 0, 74, 0, 0, 93);
    bg.addColorStop(0, 0xff05060a);
    bg.addColorStop(1, 0xff171b2a);
    ctx.fillStyle = bg;
    ctx.fill(front.path);
    ctx.strokeStyle = rgbaMix(SOV_GOLD, WHITE, 0.2, 0.5 + 0.3 * glory);
    ctx.lineWidth = 0.28;
    ctx.lineJoin = StrokeJoin.miter;
    ctx.stroke(front.path);
    final ratio = full ? 0.62 : 0.28 + 0.1 * lit;
    // Taç giyince ışık dalgası zeminden yukarı tırmanır ve bütün şehir bir süre tamamen yanar
    final waveV = since >= 0 ? since * 26 : -10.0;
    final allOn = glory > 0.3;
    final warmP = Path2D(), coolP = Path2D(), hotP = Path2D();
    for (final (i, w) in front.wins.indexed) {
      final lightOn = fhash(i * 3.17 + (t * 0.03 + w.ph / 40).floor() * 7.31) < ratio || (allOn && w.v < waveV);
      if (!lightOn) continue;
      final hot = (w.v - waveV).abs() < 1.8;
      (hot
              ? hotP
              : w.cool
              ? coolP
              : warmP)
          .rect(w.x - 0.31, w.y - 0.31, 0.62, 0.62);
    }
    ctx.fillStyle = rgba(WARM, 0.92);
    ctx.fill(warmP);
    ctx.fillStyle = 0xd9cde2ff;
    ctx.fill(coolP);
    ctx.blend = BlendMode.plus;
    ctx.fillStyle = rgbaMix(WARM, WHITE, 0.7, 1);
    ctx.fill(hotP);
    for (final (x, y) in front.clocks) {
      bloom(ctx, x, y, 2.6, WARM, 0.6);
    }
    for (final (i, (x, y)) in front.reds.indexed) {
      final blink = ((t * 0.9 + i * 0.37) % 1) < 0.16;
      if (blink) bloom(ctx, x, y, 2.4, <double>[255, 40, 30], 0.95);
    }
    ctx.blend = BlendMode.srcOver;
    for (final (x, y) in front.clocks) {
      ctx.fillStyle = 0xfffff2d6;
      ctx.beginPath();
      ctx.arc(x, y, 0.95, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 0xff3a2a10;
      ctx.lineWidth = 0.18;
      ctx.stroke();
    }
    for (final (x, y) in front.reds) {
      ctx.fillStyle = 0xffff5a4a;
      ctx.beginPath();
      ctx.arc(x, y, 0.32, 0, TAU);
      ctx.fill();
    }

    // Çevre yolu: iki yönlü trafik ışık izleri
    annulus(ctx, 73, 75.2);
    ctx.fillStyle = 0xff08090d;
    ctx.fill();
    ctx.setLineDash(<double>[0.5, 1.1]);
    ctx.strokeStyle = 0x29ffffff;
    ctx.lineWidth = 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, 74.15, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = StrokeCap.round;
    ctx.blend = BlendMode.plus;
    for (var j = 0; j < 16; j++) {
      final dir = j % 2 != 0 ? 1 : -1, r = dir > 0 ? 73.65 : 74.65;
      final head = (j / 16) * TAU + fhash(j * 5.3) * 0.3 + dir * t * (0.2 + 0.06 * fhash(j.toDouble()));
      final col = dir > 0 ? <double>[255, 246, 226] : <double>[255, 52, 40];
      for (final [len, lw, a] in <List<double>>[
        [0.12, 0.9, 0.22],
        [0.07, 0.34, 0.95],
      ]) {
        ctx.strokeStyle = rgba(col, a);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(0, 0, r, min2(head, head - dir * len), max2(head, head - dir * len));
        ctx.stroke();
      }
    }
    ctx.blend = BlendMode.srcOver;
    ctx.restore();
    ctx.restore(); // gökyüzü kırpması
    // Altın iç bilezik, pırlanta sıralı dış kenar ve mine şerit: şehrin üstüne gölgesiyle oturur
    final crown = image('sv_crown'), cmask = image('sv_cmask');
    if (crown == null || cmask == null || !(drawBody(ctx, 'sv', accent, keep: 0.14))) return;
    sweepBody(ctx, 'sv', t + 1.4, 5.8, 2.4, 0.6 + 0.3 * glory);

    // Taç giyme: altın şok dalgası
    if (glory > 0.02) {
      final q = 1 - glory;
      final R = 100 + 28 * easeOut3(q);
      ctx.blend = BlendMode.plus;
      ctx.strokeStyle = rgba(SOV_GOLD, glory * 0.4);
      ctx.lineWidth = 7 * glory + 1;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgbaMix(SOV_GOLD, WHITE, 0.6, glory);
      ctx.lineWidth = 1.6 * glory + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.stroke();
      ctx.blend = BlendMode.srcOver;
    }

    // Projektörlerin halkanın dışındaki kısmı ve tacın arkasındaki buluşma parlaması
    ctx.save();
    annulus(ctx, 96.1, 140);
    ctx.clip();
    drawBeams();
    ctx.restore();
    if (conv > 0.02) {
      ctx.blend = BlendMode.plus;
      final p = conv * (0.9 + 0.1 * math.sin(t * 9));
      bloom(ctx, SOV_P.$1, SOV_P.$2, 12 + 24 * p, mix(beamC, SOV_GOLD, 0.4), 0.85 * p);
      flare(ctx, SOV_P.$1, SOV_P.$2, 16 + 26 * p, t * 0.35, BEAM_WHITE, p);
      ctx.blend = BlendMode.srcOver;
    }

    // Sur tacı: her şampiyonlukta hafif bir yaylanma, taç giyerken daha büyüğü
    var bump = 1.0;
    for (final (k, at) in SOV_STRIKE.indexed) {
      final d = cyc - at;
      if (k < lit && d >= 0 && d < 1.2) bump += 0.035 * math.sin(d * 19) * math.exp(-d * 6);
    }
    if (since >= 0 && since < 1.6) bump += 0.07 * math.sin(since * 16) * math.exp(-since * 4.5);
    final keep = cachedLayer('crown', accent.join(','), ctx, (g) {
      drawFit(g, crown, UP('sv')['crown']);
      tintOver(g, crown, UP('sv')['crown'], cmask, UP('sv')['cmask'], accent, 0.14);
    });
    final lampC = mix(WARM, accent, 0.35);
    ctx.save();
    ctx.translate(0, -100);
    ctx.scale(bump, bump);
    ctx.translate(0, 100);
    if ((bump - 1).abs() < 0.0005) {
      drawLayer(ctx, keep, FULL);
    } else {
      ctx.drawImage(keep, -130, -130, 260, 260);
    }
    // Kule pencereleri: her şampiyonluk bir pencereyi yakar
    for (final (k, tw) in CROWN_TOWERS.indexed) {
      final g = towerGlow[k];
      if (g <= 0) continue;
      final wg = ctx.createLinearGradient(0, tw.wt, 0, tw.wb);
      wg.addColorStop(0, rgbaMix(lampC, WHITE, 0.55 * g, 1));
      wg.addColorStop(1, rgbaMix(lampC, <double>[60, 26, 4], 1 - g, 1));
      archWindow(ctx, tw.wx, tw.wt, tw.wb, tw.ww);
      ctx.fillStyle = wg;
      ctx.fill();
      ctx.blend = BlendMode.plus;
      bloom(ctx, tw.wx, (tw.wt + tw.wb) / 2, 5 + 7 * g, lampC, 0.2 + 0.45 * g);
      ctx.blend = BlendMode.srcOver;
    }
    if (showText(ctx)) {
      final label = full ? '1' : '${str(lit)}/3';
      ctx.textAlign = TextAlign.center;
      ctx.textBaseline = TextBase.middle;
      ctx.font = '700 ${str(full ? 4.8 : 2.9)}px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 0x80000000;
      ctx.fillText(label, 0.2, -101.75);
      ctx.fillStyle = 0xfffff1c2;
      ctx.fillText(label, 0, -102);
    }
    if (full) crownFlag(ctx, t, accent, glory);
    // Kule yandığında pencereden yayılan altın halka
    ctx.blend = BlendMode.plus;
    for (final (k, tw) in CROWN_TOWERS.indexed) {
      final d = cyc - SOV_STRIKE[k];
      if (k >= lit || d < 0 || d > 0.7) continue;
      final q = d / 0.7;
      ctx.strokeStyle = rgbaMix(SOV_GOLD, WHITE, 0.5, 1 - q);
      ctx.lineWidth = 1.2 * (1 - q) + 0.2;
      ctx.beginPath();
      ctx.arc(tw.wx, (tw.wt + tw.wb) / 2, 2 + 13 * easeOut3(q), 0, TAU);
      ctx.stroke();
    }
    if (glory > 0.02) bloom(ctx, 0, -112, 10 + 14 * glory, mix(SOV_GOLD, WHITE, 0.3), 0.55 * glory);
    ctx.blend = BlendMode.srcOver;
    ctx.restore();

    // Şehrin adı (data-label) ya da ilerleme
    final raw = (data['label'] ?? '').trim();
    final cityName = raw.isNotEmpty ? trUpper(raw) : 'APEXBOARD';
    cityRibbon(ctx, accent, full ? cityName : '$cityName · ${str(lit)}/3', showText(ctx));

    // Havai fişekler
    if (s.rockets.isNotEmpty || s.sparks.isNotEmpty || s.flashes.isNotEmpty) {
      ctx.save();
      annulus(ctx, 73, 140);
      ctx.clip();
      ctx.blend = BlendMode.plus;
      ctx.lineCap = StrokeCap.round;
      for (final r in s.rockets) {
        final k = easeOut3(clamp(r.k)), rr = lerp(86, r.r1, k), rt = lerp(86, r.r1, easeOut3(clamp(r.k - 0.25)));
        final ca = math.cos(r.a), sa = math.sin(r.a);
        final g = ctx.createLinearGradient(rt * ca, rt * sa, rr * ca, rr * sa);
        g.addColorStop(0, rgba(r.c, 0));
        g.addColorStop(1, rgbaMix(r.c, WHITE, 0.6, 0.95));
        ctx.strokeStyle = g;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(rt * ca, rt * sa);
        ctx.lineTo(rr * ca, rr * sa);
        ctx.stroke();
        ctx.fillStyle = 0xffffffff;
        ctx.beginPath();
        ctx.arc(rr * ca, rr * sa, 0.55, 0, TAU);
        ctx.fill();
      }
      for (final f in s.flashes) {
        bloom(ctx, f.x, f.y, 8 + 16 * (1 - f.life / 0.5), f.c, f.life / 0.5);
      }
      for (final p in s.sparks) {
        final k = clamp(p.life / p.max);
        var a = k < 0.6 ? k / 0.6 : 1.0;
        if (k < 0.35) a *= math.sin(p.life * 46 + p.ph) > 0 ? 1.0 : 0.25; // sönerken çıtırdar
        ctx.strokeStyle = rgbaMix(p.c, WHITE, 0.35 * k, a);
        ctx.lineWidth = 0.35 + 0.75 * k;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.1, p.y - p.vy * 0.1);
        ctx.stroke();
      }
      ctx.restore();
    }
  },
);
