// Klasik seri: takometre, lastik, angel-eye far, zincir, fren diski, egzoz ve damalı bayrak.
// Işık, dönüş ve kıvılcım canlı çizilir; tema rengini alan parçalar nötr render edilip burada boyanır.
// Adlar React sürümüyle aynıdır (blender*.ts, premiumFrames.ts); iki sürüm yan yana karşılaştırılabilir.

// ignore_for_file: constant_identifier_names, non_constant_identifier_names

import 'dart:math' as math;

import 'package:flutter/painting.dart' show BlendMode, StrokeCap, TextAlign;

import 'cekirdek.dart';

// ekran açısı (derece, saat yönü artı, 0 = sağ)
(double, double) pt(double deg, double r) => (r * math.cos(deg * DEG), r * math.sin(deg * DEG));

void wedge(Ctx ctx, double from, double to, [double r0 = 60, double r1 = 131]) {
  ctx.beginPath();
  ctx.arc(0, 0, r1, from * DEG, to * DEG);
  ctx.arc(0, 0, r0, to * DEG, from * DEG, true);
  ctx.closePath();
}

// ---------------- TAKOMETRE ----------------
// XP ilerlemesi ibrenin rölanti konumudur. Açılışta kadranı tarar; arada kesiciye kadar devirlenir, vites lambası yanar.
final TC_START = 135.0;
final TC_SWEEP = 270.0;
final TC_RED = 31 / 36;

class TachState {
  TachState({required this.v, required this.vel, required this.cut, required this.hot});
  double v;
  double vel;
  double cut;
  double hot;
}

final tachometer = FrameDef<TachState>(
  init: (Env _) => TachState(v: 0, vel: 0, cut: 0, hot: 0),
  step: (TachState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final level = env.level;
    final data = env.data;
    final p = clamp((data['level'] == null || data['level'] == '' ? 60.0 : level) / 100);
    final u = (t - 1.9) % 6.4;
    var target = p + 0.007 * math.sin(t * 7.1) + 0.005 * math.sin(t * 11.7);
    var k = 90.0, c = 15.0;
    if (t < 0.95) {
      target = 1.01;
    } else if (t > 1.9 && u > 3.0 && u < 4.9) {
      // kesici: ibre sınıra vurdukça ateşleme kesilir, ibre geri düşer
      s.cut -= dt;
      if (s.v > 0.965 && s.cut <= 0) s.cut = 0.085;
      target = s.cut > 0 ? 0.80 : 1.06;
      k = 150;
      c = 17;
    }
    final n = math.max(1, (dt / 0.008).ceil());
    for (var i = 0; i < n; i++) {
      final h = dt / n;
      s.vel += ((target - s.v) * k - s.vel * c) * h;
      s.v += s.vel * h;
    }
    s.v = clamp(s.v, 0, 1.004);
    s.hot += ((s.v > 0.9 ? 1 : 0) - s.hot) * (1 - math.exp(-(s.v > 0.9 ? 22 : 6) * dt));
  },
  draw: (TachState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('tach');
    final ring = image('tc_ring'),
        shadow = image('tc_shadow'),
        on = image('tc_on'),
        needle = image('tc_needle'),
        shift = image('tc_shift'),
        sweep = image('tc_sweep');
    if (ring == null || shadow == null) return;
    final text = bigEnough(ctx);
    drawLayer(
      ctx,
      cachedLayer('body', text ? 't' : '', ctx, (g) {
        drawFit(g, shadow, A['shadow']);
        drawFit(g, ring, A['ring']);
        if (text) {
          g.font = '800 12.5px "Inter", "SF Pro Display", system-ui, sans-serif';
          g.textAlign = TextAlign.center;
          g.textBaseline = TextBase.middle;
          g.shadowColor = 0xf234ff82;
          g.shadowBlur = 9 * hypot(g.getTransform().a);
          g.fillStyle = 0xff5dffa0;
          g.fillText('N', 0, 86.4);
        }
      }),
      FULL,
    );
    lightPass(ctx, sweep, A.sweep, t + 1.5, 7.4, 2.2, 0.55);
    if (on != null) {
      // yanan segmentler: tema renginde ışık ve bezele vuran yansıması; kırmızı bölge kendi renginde kalır
      final lit = cachedLayer('lit', accent.join(','), ctx, (g) {
        g.save();
        wedge(g, TC_START - 9, TC_START + TC_SWEEP * TC_RED);
        g.clip();
        drawFit(g, lightTint('tc_on', on, accent), A['on']);
        g.restore();
        g.save();
        wedge(g, TC_START + TC_SWEEP * TC_RED, TC_START + TC_SWEEP + 9);
        g.clip();
        drawFit(g, lightTint('tc_on', on, <double>[255, 58, 34]), A['on']);
        g.restore();
        softGlow(g, 5, 0.42);
      });
      final seg = s.v * 36, full = (seg + 1e-3).floor(), part = seg - full;
      double a(double i) => TC_START + (TC_SWEEP * i) / 36;
      ctx.save();
      ctx.blend = BlendMode.plus;
      final box = FULL;
      if (full > 0) {
        ctx.save();
        wedge(ctx, a(0) - 9, a(full.toDouble()));
        ctx.clip();
        ctx.globalAlpha = 0.9;
        drawLayer(ctx, lit, box);
        ctx.restore();
      }
      if (part > 0.03 && full < 36) {
        ctx.save();
        wedge(ctx, a(full.toDouble()), a(full + 1.0));
        ctx.clip();
        ctx.globalAlpha = part;
        drawLayer(ctx, lit, box);
        ctx.restore();
      }
      if (s.hot > 0.02) {
        ctx.save();
        wedge(ctx, a(31), a(36) + 9);
        ctx.clip();
        ctx.globalAlpha = 0.32 * s.hot * (0.7 + 0.3 * math.sin(t * 40));
        drawLayer(ctx, lit, box);
        ctx.restore();
      }
      if (shift != null && s.hot > 0.04) {
        final blink = math.sin(t * 46) > -0.2 ? 1.0 : 0.25;
        ctx.globalAlpha = s.hot * blink;
        drawFit(ctx, shift, A['shift']);
        bloom(ctx, 0, -100, 17, <double>[255, 60, 30], 0.6 * s.hot * blink);
      }
      ctx.restore();
    }
    if (needle != null) {
      final rot = (TC_START + TC_SWEEP * s.v + 90) * DEG, box = unitBox(A['needle']);
      final nd = cachedLayer('needle', '', ctx, (g) => drawFit(g, needle, A['needle']));
      final sh = cachedLayer('needleSh', '', ctx, (g) {
        final k = hypot(g.getTransform().a);
        g.shadowColor = 0xbf000000;
        g.shadowBlur = 3.2 * k;
        g.shadowOffsetY = 4000;
        g.translate(0, -4000 / k);
        drawFit(g, needle, A['needle']);
      });
      drawLayer(ctx, sh, <double>[box[0] - 4, box[1] - 4, box[2] + 8, box[3] + 8], (0.0, 0.0), rot, 0.9, 1.7);
      final (tx, ty) = pt(TC_START + TC_SWEEP * s.v, 86);
      ctx.save();
      ctx.blend = BlendMode.plus;
      bloom(ctx, tx, ty, 17, <double>[255, 50, 24], 0.42 + 0.25 * s.hot);
      ctx.restore();
      drawLayer(ctx, nd, box, (0.0, 0.0), rot);
    }
  },
);

// ---------------- LASTİK ----------------
// Kabartma yazılı yarış lastiği: kalkışta zeminden lastik dumanı kalkar, hızlanınca yazılar iz bırakır.
class Smoke {
  Smoke({required this.x, required this.y, required this.vx, required this.vy, required this.r, required this.age, required this.life});
  double x;
  double y;
  double vx;
  double vy;
  double r;
  double age;
  double life;
}

class TireState {
  TireState({required this.th, required this.om, required this.smoke, required this.spawn});
  double th;
  double om;
  List<Smoke> smoke;
  double spawn;
}

final TR_CYCLE = 9.0;

void paintPuff(Ctx g) {
  for (final [x, y, r, a] in <List<double>>[
    [0, 0, 100, 0.5],
    [-28, -16, 62, 0.4],
    [30, -8, 58, 0.36],
    [6, 26, 60, 0.34],
  ]) {
    final gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, rgbaOf(226, 228, 236, a));
    gr.addColorStop(0.5, rgbaOf(206, 210, 220, a * 0.42));
    gr.addColorStop(1, 0x00c8ccd6);
    g.fillStyle = gr;
    g.fillRect(-130, -130, 260, 260);
  }
}

class SpinnerItem {
  SpinnerItem({required this.mask, required this.box, required this.c, this.keep});
  Img mask;
  List<double> box;
  RGB c;
  double? keep;
}

final tire = FrameDef<TireState>(
  init: (Env _) => TireState(th: 0, om: 60, smoke: <Smoke>[], spawn: 0),
  step: (TireState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % TR_CYCLE, burn = u > 3.2 && u < 4.7;
    final target = burn
        ? 760.0
        : u < 3.2
        ? 62.0
        : 150 * math.exp(-(u - 4.7) * 0.7) + 62;
    s.om += (target - s.om) * (1 - math.exp(-(burn ? 3.2 : 1.4) * dt));
    s.th = (s.th + s.om * dt) % 360000;
    if (burn) {
      s.spawn += dt * 30;
      while (s.spawn >= 1) {
        s.spawn -= 1;
        final a = 90 + (rnd() - 0.5) * 34;
        final (x, y) = pt(a, 99 + rnd() * 4);
        final back = rnd() < 0.82 ? -1 : 1;
        s.smoke.add(Smoke(x: x, y: y, vx: back * (26 + rnd() * 62), vy: -3 - rnd() * 18, r: 7 + rnd() * 6, age: 0, life: 0.9 + rnd() * 0.9));
      }
    }
    for (final p in s.smoke) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.5 * dt;
      p.r += 13 * dt;
    }
    s.smoke.removeWhere((p) => p.age >= p.life);
    if (s.smoke.length > 60) s.smoke.removeRange(0, s.smoke.length - 60);
  },
  draw: (TireState s, Env env) {
    final ctx = env.ctx;
    final accent = env.accent;
    final A = UP('tire');
    final rot = image('tr_rotor'), shadow = image('tr_shadow'), mask = image('tr_mask');
    if (rot == null || shadow == null || mask == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor, mask: mask, box: A['mask'], c: accent, keep: 0.05), A.rotor, s.th, (s.om - 130) / 260);
    // tema renginde hamur şeridi hızda parlar
    final hot = clamp((s.om - 180) / 420);
    if (hot > 0.02) {
      ctx.save();
      ctx.blend = BlendMode.plus;
      ctx.strokeStyle = rgba(accent, 0.5 * hot);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 88.3, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(accent, 0.14 * hot);
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    }
    final sp = cachedLayer('puff', '', ctx, paintPuff);
    ctx.save();
    for (final p in s.smoke) {
      final k = p.age / p.life, edge = clamp((130 - max2(p.x.abs(), p.y.abs()) - p.r * 0.55) / 16 + 0.4);
      ctx.globalAlpha = 0.34 * min2(1, k * 7) * pow2(1 - k, 1.3) * edge;
      ctx.drawImage(sp, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.restore();
  },
);

// ---------------- GECE SÜRÜŞÜ ----------------
// Angel-eye halkası tema renginde nefes alır; ardışık sinyal iki koldan akar, arada far iki kez selektör yapar.
final LH_N = 24.0;

final ledHalo = FrameDef<double>(
  init: (Env _) => 0,
  step: (_, __) {},
  draw: (double s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('halo');
    final ring = image('lh_ring'), shadow = image('lh_shadow'), on = image('lh_on'), led = image('lh_led'), sweep = image('lh_sweep');
    if (ring == null || shadow == null) return;
    drawLayer(
      ctx,
      cachedLayer('body', accent.join(','), ctx, (g) {
        drawFit(g, shadow, A['shadow']);
        drawFit(g, ring, A['ring']);
        // ışık kılavuzunun akriliği tema renginde; yanınca rengi beyaza kaçmasın
        g.save();
        g.blend = BlendMode.multiply;
        g.strokeStyle = rgbaMix(accent, <double>[0, 0, 0], 0.66, 1);
        g.lineWidth = 4.9;
        g.beginPath();
        g.arc(0, 0, 74.55, 0, TAU);
        g.stroke();
        g.restore();
      }),
      FULL,
    );
    lightPass(ctx, sweep, A.sweep, t + 2.2, 7.8, 2.2, 0.5);
    ctx.save();
    ctx.blend = BlendMode.plus;
    if (on != null) {
      final pow = min2(1, t / 0.9);
      final col = cachedLayer('on', accent.join(','), ctx, (g) {
        drawFit(g, lightTint('lh_on', on, accent), A['on']);
        softGlow(g, 7, 0.4);
      });
      ctx.globalAlpha = pow * (0.72 + 0.12 * math.sin(t * 2.6));
      drawLayer(ctx, col, FULL);
      // halka üzerinde dolaşan beyaz gündüz farı
      final run = cachedLayer('run', '', ctx, (g) {
        drawFit(g, on, A['on']);
        fadeWedge(g, 46);
      });
      ctx.globalAlpha = 0.8 * pow;
      drawLayer(ctx, run, FULL, (0.0, 0.0), t * 128 * DEG);
      final (hx, hy) = pt(t * 128 - 90, 74.5);
      bloom(ctx, hx, hy, 14, <double>[255, 255, 255], 0.5 * pow);
      // selektör
      final u = t % 9.2, f = max2(math.exp(-(pow2((u - 6.1) / 0.075, 2))), math.exp(-(pow2((u - 6.42) / 0.1, 2))));
      final flash = cachedLayer('flash', '', ctx, (g) {
        g.globalAlpha = 0.6;
        drawFit(g, lightTint('lh_on', on, <double>[214, 232, 255]), A['on']);
        g.globalAlpha = 1;
        softGlow(g, 9, 0.6);
      });
      if (f > 0.02) {
        ctx.globalAlpha = f;
        drawLayer(ctx, flash, FULL);
      }
    }
    if (led != null) {
      final one = cachedLayer('led', '', ctx, (g) {
            drawFit(g, lightTint('lh_led', led, <double>[255, 158, 40]), A['led']);
            softGlow(g, 4, 0.9);
            softGlow(g, 9, 0.7);
          }),
          box = <double>[-22, -112, 44, 46];
      final u = t % 1.5, hold = 0.78, fade = u < hold ? 1.0 : math.exp(-(u - hold) / 0.13);
      for (var i = 0; i <= LH_N / 2; i++) {
        final k = clamp((u - i * 0.045) / 0.05) * fade;
        if (k < 0.02) continue;
        ctx.globalAlpha = k;
        drawLayer(ctx, one, box, (0.0, 0.0), (360 / LH_N) * i * DEG);
        if (i > 0 && i < LH_N / 2) drawLayer(ctx, one, box, (0.0, 0.0), -(360 / LH_N) * i * DEG);
      }
    }
    ctx.restore();
  },
);

// ---------------- ZİNCİR & DİŞLİ ----------------
// 36 baklalı çelik zincir ve tema renginde eloksal dişli birlikte döner; altın pimlerde ışık çakar.
class ChainGlint {
  ChainGlint({required this.i, required this.age, required this.life, required this.size});
  double i;
  double age;
  double life;
  double size;
}

class ChainState {
  ChainState({required this.th, required this.om, required this.glints, required this.next, required this.wave});
  double th;
  double om;
  List<ChainGlint> glints;
  double next;
  double wave;
}

final CS_CYCLE = 8.5;

final chain = FrameDef<ChainState>(
  init: (Env _) => ChainState(th: 0, om: 24, glints: <ChainGlint>[], next: 0.4, wave: 9),
  step: (ChainState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % CS_CYCLE, gear = u > 2.4 && u < 5.6 ? 1 + ((u - 2.4) / 0.8).floor() : 0;
    final target = gear != 0 ? 70 + 55 * gear : 24, prev = (t - dt) % CS_CYCLE;
    // her vites geçişinde kısa bir hız kesilmesi ve pimlerde dolaşan ışık
    for (final g in <double>[3.2, 4.0, 4.8]) {
      if (prev < g && u >= g) {
        s.om *= 0.7;
        s.wave = 0;
      }
    }
    s.om += (target - s.om) * (1 - math.exp(-(gear != 0 ? 2.6 : 1.0) * dt));
    s.th = (s.th + s.om * dt) % 360000;
    s.wave += dt;
    s.next -= dt;
    if (s.next <= 0) {
      s.next = 0.16 + rnd() * 0.34;
      s.glints.add(ChainGlint(i: (rnd() * 36).floorToDouble(), age: 0, life: 0.4 + rnd() * 0.4, size: 3.2 + rnd() * 3));
    }
    for (final g in s.glints) {
      g.age += dt;
    }
    s.glints.removeWhere((g) => g.age >= g.life);
  },
  draw: (ChainState s, Env env) {
    final ctx = env.ctx;
    final accent = env.accent;
    final A = UP('chain');
    final rot = image('cs_rotor'), shadow = image('cs_shadow'), mask = image('cs_mask');
    if (rot == null || shadow == null || mask == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor, mask: mask, box: A['mask'], c: accent, keep: 0.2), A.rotor, s.th, (s.om - 120) / 170);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (final g in s.glints) {
      final k = math.sin((g.age / g.life) * math.pi);
      final (x, y) = pt(-95 + g.i * 10 + s.th, 93.8);
      glint4(ctx, x, y, g.size * (0.6 + 0.4 * k), k, 0.3 + g.age, <double>[255, 224, 150]);
    }
    if (s.wave < 0.8) {
      final k = 1 - s.wave / 0.8;
      for (var j = 0; j < 3; j++) {
        final (x, y) = pt(-90 + j * 120 + s.wave * 420, 93.8);
        bloom(ctx, x, y, 17, <double>[255, 214, 140], 0.55 * k);
      }
      ctx.strokeStyle = rgba(accent, 0.5 * k * k);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 73.5 + 4 * s.wave, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  },
);

// ---------------- FREN DİSKİ ----------------
// Papatya disk hızlanır, kırmızı kaliper sıkar; yüzey deliklerin arasından kor gibi parlar, kıvılcım saçar ve soğur.
class Spark {
  Spark({required this.x, required this.y, required this.vx, required this.vy, required this.age, required this.life});
  double x;
  double y;
  double vx;
  double vy;
  double age;
  double life;
}

class BrakeState {
  BrakeState({required this.th, required this.om, required this.heat, required this.sq, required this.sparks, required this.spawn});
  double th;
  double om;
  double heat;
  double sq;
  List<Spark> sparks;
  double spawn;
}

final BD_CYCLE = 7.0;
final BD_CAL = -45.0;
final BD_EXIT = -20.0;

class RevealItem {
  RevealItem({this.spin, this.scale, this.box, this.slot});
  double? spin;
  double? scale;
  List<double>? box;
  double? slot;
}

final brakeDisc = FrameDef<BrakeState>(
  init: (Env _) => BrakeState(th: 0, om: 30, heat: 0, sq: 0, sparks: <Spark>[], spawn: 0),
  step: (BrakeState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % BD_CYCLE, braking = u > 2.6 && u < 4.1;
    final target = u < 2.6 ? 620 : 26;
    s.om +=
        (target - s.om) *
        (1 -
            math.exp(
              -(braking
                      ? 2.1
                      : u < 2.6
                      ? 1.3
                      : 1.0) *
                  dt,
            ));
    s.th = (s.th + s.om * dt) % 360000;
    s.sq += ((braking ? 1 : 0) - s.sq) * (1 - math.exp(-(braking ? 16 : 7) * dt));
    s.heat = braking ? min2(1, s.heat + dt * (0.35 + s.om / 520)) : s.heat * math.exp(-dt / 1.15);
    if (braking && s.om > 40) {
      s.spawn += dt * min2(150, s.om * 0.4);
      while (s.spawn >= 1) {
        s.spawn -= 1;
        final a = (BD_EXIT + (rnd() - 0.5) * 5) * DEG, r = 86 + rnd() * 13, v = 60 + rnd() * 120 + s.om * 0.16, o = 0.1 + rnd() * 0.45;
        s.sparks.add(
          Spark(
            x: math.cos(a) * r,
            y: math.sin(a) * r,
            vx: (-math.sin(a) + math.cos(a) * o) * v,
            vy: (math.cos(a) + math.sin(a) * o) * v,
            age: 0,
            life: 0.3 + rnd() * 0.5,
          ),
        );
      }
    }
    for (final p in s.sparks) {
      p.age += dt;
      p.vy += 260 * dt;
      p.vx *= 1 - dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    s.sparks.removeWhere((p) => p.age >= p.life);
    if (s.sparks.length > 130) s.sparks.removeRange(0, s.sparks.length - 130);
  },
  draw: (BrakeState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('brake');
    final rot = image('bd_rotor'),
        shadow = image('bd_shadow'),
        mask = image('bd_mask'),
        cal = image('bd_cal'),
        heat = image('bd_heat'),
        sweep = image('bd_sweep');
    if (rot == null || shadow == null || mask == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor, mask: mask, box: A['mask'], c: accent, keep: 0.2), A.rotor, s.th, (s.om - 90) / 220);
    if (heat != null) {
      final h = cachedLayer('heat', '', ctx, (g) {
        drawFit(g, heat, A['heat']);
        g.blend = BlendMode.multiply;
        g.fillStyle = 0xffff6418;
        g.fillRect(-130, -130, 260, 260);
        g.blend = BlendMode.dstIn;
        drawFit(g, heat, A['heat']);
      });
      // sıcaklık kaliperin çıkışında en yüksek, tur boyunca düşer: dönmeyen maske, dönen disk
      final zone = cachedLayer('zone', '', ctx, (g) {
        final c = g.createConicGradient(BD_EXIT * DEG, 0, 0);
        for (final (i, a) in <double>[1, 1, 0.92, 0.5, 0.12, 0, 0.35, 1].indexed) {
          c.addColorStop((<double>[0, 0.1, 0.24, 0.34, 0.46, 0.6, 0.93, 1])[i], rgbaOf(255, 255, 255, a));
        }
        g.fillStyle = c;
        g.fillRect(-130, -130, 260, 260);
      });
      // kor halindeki çelik tek katmandır: koyu zemin üstüne kor rengi (parlak yüzeyde pembeye kaçmasın)
      final hot = cachedLayer('hot', '', ctx, (g) {
        drawFit(g, heat, A['heat']);
        g.blend = BlendMode.srcIn;
        g.fillStyle = 0xff480e00;
        g.fillRect(-130, -130, 260, 260);
        g.blend = BlendMode.plus;
        g.drawImage(h, -130, -130, 260, 260);
      });
      // hızlı dönüşte ısı da diskle birlikte bulanır (12 dalgalı kenarın bir periyodu boyunca ortalama)
      final hotB = cachedLayer('hotB', '', ctx, (g) {
        g.blend = BlendMode.plus;
        g.globalAlpha = 1 / 20;
        for (var i = 0; i < 20; i++) {
          g.rotate(1.5 * DEG);
          g.drawImage(hot, -130, -130, 260, 260);
        }
      });
      final f = clamp((s.om - 90) / 220, 0, 1), k = min2(1, 1.15 * pow2(s.heat, 1.1));
      if (s.heat > 0.02) {
        ctx.save();
        if (f < 0.98) reveal(ctx, hot, <(Img, double, double)>[(zone, 0.0, k * (1 - f))], spin: s.th * DEG, scale: 0.5);
        if (f > 0.02) reveal(ctx, hotB, <(Img, double, double)>[(zone, 0.0, k * f)], scale: 0.5, slot: 1);
        ctx.blend = BlendMode.plus;
        // kaliperden çıkan kenar daha sıcak
        for (var j = 0; j < 6; j++) {
          final (x, y) = pt(BD_EXIT + 6 + j * 13, 92.5);
          bloom(ctx, x, y, 15, <double>[255, 110, 20], 0.34 * s.heat * (1 - j / 6));
        }
        ctx.restore();
      }
    }
    if (cal != null) {
      final box = unitBox(A['cal']), d = s.sq * 1.0, ox = -math.cos(BD_CAL * DEG) * d, oy = -math.sin(BD_CAL * DEG) * d;
      final layer = cachedLayer('cal', '', ctx, (g) {
        final k = hypot(g.getTransform().a);
        g.shadowColor = 0x99000000;
        g.shadowBlur = 5 * k;
        g.shadowOffsetY = 1.8 * k;
        drawFit(g, cal, A['cal']);
      });
      drawLayer(ctx, layer, <double>[box[0] - 6, box[1] - 6, box[2] + 12, box[3] + 12], null, 0, ox, oy);
      lightPass(ctx, sweep, A.sweep, t + 1.2, 5.2, 1.7, 0.6);
    }
    ctx.save();
    ctx.blend = BlendMode.plus;
    ctx.lineCap = StrokeCap.round;
    for (final p in s.sparks) {
      final k = 1 - p.age / p.life, c = mix(<double>[255, 90, 20], <double>[255, 240, 190], k);
      ctx.strokeStyle = rgba(c, k);
      ctx.lineWidth = 0.5 + 0.9 * k;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      ctx.stroke();
    }
    ctx.restore();
  },
);

// ---------------- TİTANYUM EGZOZ ----------------
// Pasta kesim, kaynak dikişli yanık titanyum. On iki uçta rölantide mavi alev; gazla sırayla patlar, sonra hep birden parlar.
class Ember {
  Ember({required this.x, required this.y, required this.vx, required this.vy, required this.age, required this.life});
  double x;
  double y;
  double vx;
  double vy;
  double age;
  double life;
}

class ExhaustState {
  ExhaustState({required this.pop, required this.heat, required this.embers, required this.next, required this.seq});
  List<double> pop;
  List<double> heat;
  List<Ember> embers;
  double next;
  double seq;
}

final EX_N = 12;
final EX_CYCLE = 6.4;

double exAng(double i) => -(97.5 + 30 * i);

final exhaust = FrameDef<ExhaustState>(
  init: (Env _) => ExhaustState(
    pop: List<double>.filled(EX_N, 0, growable: true),
    heat: List<double>.filled(EX_N, 0, growable: true),
    embers: <Ember>[],
    next: 0.6,
    seq: -1,
  ),
  step: (ExhaustState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % EX_CYCLE;
    void fire(int i, double k) {
      s.pop[i] = max2(s.pop[i], k);
      final a = exAng(i.toDouble()) * DEG, n = k > 0.9 ? 5 : 2;
      for (var j = 0; j < n; j++) {
        final b = a + (rnd() - 0.5) * 0.7, v = 40 + rnd() * 70;
        s.embers.add(Ember(x: math.cos(a) * 99, y: math.sin(a) * 99, vx: math.cos(b) * v, vy: math.sin(b) * v, age: 0, life: 0.35 + rnd() * 0.5));
      }
    }

    if (u < 3.6) {
      s.next -= dt;
      if (s.next <= 0) {
        s.next = 0.22 + rnd() * 0.5;
        fire((rnd() * EX_N).floor(), 0.45 + rnd() * 0.3);
      }
      s.seq = -1;
    } else if (u < 5.0) {
      final q = ((u - 3.6) / 0.058).floor();
      if (q != s.seq) {
        s.seq = q.toDouble();
        if (q < 24) fire((q * 5) % EX_N, 0.7 + rnd() * 0.25);
      }
    } else if (s.seq != 999) {
      s.seq = 999;
      for (var i = 0; i < EX_N; i++) {
        fire(i, 1.15);
      }
    }
    for (var i = 0; i < EX_N; i++) {
      s.pop[i] *= math.exp(-dt / 0.24);
      s.heat[i] += (s.pop[i] - s.heat[i]) * (1 - math.exp(-(s.pop[i] > s.heat[i] ? 9.0 : 1.6) * dt));
    }
    for (final e in s.embers) {
      e.age += dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vy += 60 * dt;
      e.vx *= 1 - 1.4 * dt;
    }
    s.embers.removeWhere((e) => e.age >= e.life);
  },
  draw: (ExhaustState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final A = UP('exhaust');
    final ring = image('ex_ring'), shadow = image('ex_shadow'), sweep = image('ex_sweep'), fl = image('fx_flame'), jet = image('fx_jet');
    if (ring == null || shadow == null) return;
    drawLayer(
      ctx,
      cachedLayer('body', '', ctx, (g) {
        drawFit(g, shadow, A['shadow']);
        drawFit(g, ring, A['ring']);
      }),
      FULL,
    );
    lightPass(ctx, sweep, A.sweep, t + 1.8, 5.8, 2.1, 0.6);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (var i = 0; i < EX_N; i++) {
      final deg = exAng(i.toDouble()), a = deg * DEG, c = math.cos(a), q = math.sin(a), room = 128 / max2(c.abs(), q.abs()) - 96;
      final p = min2(1.2, s.pop[i]), h = s.heat[i], x = c * 96.4, y = q * 96.4;
      if (h > 0.03) {
        bloom(ctx, c * 88, q * 88, 17, <double>[255, 92, 18], 0.4 * h);
        bloom(ctx, c * 80, q * 80, 13, <double>[255, 60, 10], 0.22 * h);
      }
      final fr = t * 30 + i * 7;
      if (jet != null)
        drawTongue(ctx, jet, fr, x, y, a + math.pi / 2, 13, min2(room, 15 + 3 * math.sin(t * 9 + i * 2.1) + 8 * p), 0.95 * (1 - 0.5 * min2(1, p)));
      if (fl != null && p > 0.03) drawTongue(ctx, fl, fr * 1.3 + 5, x, y, a + math.pi / 2, 15 + 11 * p, min2(room, 13 + 27 * p), min2(1, p * 1.7));
      bloom(ctx, x, y, 6 + 7 * p, p > 0.12 ? <double>[255, 190, 110] : <double>[110, 170, 255], 0.75);
    }
    for (final e in s.embers) {
      final k = 1 - e.age / e.life;
      bloom(ctx, e.x, e.y, 1.6 + 1.2 * k, <double>[255, 150, 50], k * clamp((128 - max2(e.x.abs(), e.y.abs())) / 8));
    }
    ctx.restore();
  },
);

// ---------------- DAMALI BAYRAK ----------------
// Sedef ve siyah emaye karolar platin çerçevede ağır ağır döner; üzerinden finiş ışığı geçer. P1 rozeti tema rengindedir.
class FlagState {
  FlagState({required this.th, required this.glints, required this.next});
  double th;
  List<JewelGlint> glints;
  double next;
}

final checkered = FrameDef<FlagState>(
  init: (Env _) => FlagState(th: 0, glints: <JewelGlint>[], next: 0.3),
  step: (FlagState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    s.th = (s.th + 13 * dt) % 36000;
    s.next -= dt;
    if (s.next <= 0) {
      s.next = 0.14 + rnd() * 0.3;
      final (x, y) = rnd() < 0.18 ? ((rnd() < 0.5 ? -1 : 1) * 13.4, -92.5) : pt((rnd() * 48).floor() * 7.5, 100.4);
      s.glints.add(JewelGlint(x: x, y: y, age: 0, life: 0.45 + rnd() * 0.4, size: 2.6 + rnd() * 2.6, rot: rnd(), c: <double>[235, 242, 255]));
    }
    s.glints = ageGlints(s.glints, dt);
  },
  draw: (FlagState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('flag');
    final rot = image('cf_rotor'), ring = image('cf_ring'), shadow = image('cf_shadow'), mask = image('cf_mask'), sweep = image('cf_sweep');
    if (rot == null || ring == null || shadow == null || mask == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor), A.rotor, s.th);
    // karoların üzerinden geçen yumuşak ışık bandı
    final band = cachedLayer('band', '', ctx, (g) {
      g.fillStyle = 0x57ffffff;
      wedge(g, 0, 360, 78.2, 95.8);
      g.fill(null, true);
      fadeWedge(g, 30);
    });
    ctx.save();
    ctx.blend = BlendMode.plus;
    ctx.globalAlpha = 0.9;
    drawLayer(ctx, band, FULL, (0.0, 0.0), t * 74 * DEG);
    drawLayer(ctx, band, FULL, (0.0, 0.0), (t * 74 + 180) * DEG);
    ctx.restore();
    drawLayer(
      ctx,
      cachedLayer('ring', accent.join(','), ctx, (g) {
        drawFit(g, ring, A['ring']);
        tintOver(g, ring, A['ring'], mask, A['mask'], accent, 0.2);
      }),
      unitBox(A['ring']),
    );
    lightPass(ctx, sweep, A.sweep, t + 2.4, 6.2, 2.1, 0.6);
    ctx.save();
    ctx.blend = BlendMode.plus;
    drawGlints(ctx, s.glints);
    ctx.restore();
  },
);
