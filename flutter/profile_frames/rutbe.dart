// Rütbe serisi: dövme demirden taçlı beyaz altına yedi kademe.
// Adlar React sürümüyle aynıdır (blender*.ts, premiumFrames.ts); iki sürüm yan yana karşılaştırılabilir.

// ignore_for_file: constant_identifier_names, non_constant_identifier_names

import 'dart:math' as math;

import 'package:flutter/painting.dart' show BlendMode, StrokeCap;

import 'cekirdek.dart';

final GOLD = <double>[255, 214, 130];
final WHITE = <double>[255, 255, 255];

(double, double) at(double deg, double r) => (r * math.cos(deg * DEG), -r * math.sin(deg * DEG));

class RankEmber {
  RankEmber({required this.x, required this.y, required this.vx, required this.vy, required this.life, required this.max, required this.size});
  double x;
  double y;
  double vx;
  double vy;
  double life;
  double max;
  double size;
}

class RankDust {
  RankDust({required this.a, required this.r, required this.w, required this.ph, required this.size});
  double a;
  double r;
  double w;
  double ph;
  double size;
}

class RankState {
  RankState({
    required this.glints,
    required this.next,
    required this.embers,
    required this.acc,
    required this.dust,
    required this.head,
    required this.vel,
    required this.want,
    required this.turn,
    required this.shock,
  });
  List<JewelGlint> glints;
  double next;
  List<RankEmber> embers;
  double acc;
  List<RankDust> dust;
  double head;
  double vel;
  double want;
  double turn;
  double shock;
}

// Taşların konumları: [Blender açısı, yarıçap, parlama boyu]
List<List<double>> ringOf(double n, double r, double size, [double a0 = 90, List<double> skip = const []]) =>
    List.generate(n.toInt(), (i) => <double>[a0 + (360 / n) * i, r, size]).where((g) => !(skip.contains(g[0].round() % 360))).toList();

final GEMS = <List<List<double>>>[
  [],
  ringOf(8, 81.3, 3.4, 22.5),
  ringOf(12, 87.4, 3.2, 90, <double>[270]),
  [
    [90, 91.6, 5.4],
    [0, 91.6, 5.4],
    [180, 91.6, 5.4],
    ...ringOf(24, 91.6, 2.6, 7.5),
  ],
  [
    ...ringOf(8, 92.8, 5.4, 0, <double>[270]),
    ...ringOf(12, 98.2, 3.4, 15),
  ],
  [
    ...ringOf(54, 75, 2.6),
    ...ringOf(8, 95.3, 5, 0, <double>[90, 270]),
    [90, 98.5, 9],
    [90, 98.5, 7],
    [90, 106, 4],
  ],
  [
    ...ringOf(56, 74.8, 2.6),
    ...ringOf(12, 86.5, 4.6, 0, <double>[270]),
    [90, 97.5, 10],
    [90, 97.5, 8],
    [-46, 96.6, 6.5],
    [226, 96.6, 6.5],
  ],
  [
    ...ringOf(48, 75.6, 3),
    ...ringOf(64, 96.1, 3, 0),
    ...ringOf(12, 86.2, 5, 0, <double>[90, 270]),
    [-48, 98.5, 7.5],
    [228, 98.5, 7.5],
    [90, 127, 6],
    [82, 122, 6],
    [98, 122, 6],
    [84, 100, 6],
    [96, 100, 6],
    [90, 95, 8],
  ],
];

final GLINT_GAP = <double>[0, 1.1, 0.8, 0.5, 0.3, 0.16, 0.13, 0.08];

final EMBERS = <double>[0, 0, 0, 0, 0, 3, 7, 16];

final OUTER = <double>[0, 90, 94, 98, 100, 101, 100, 102];

FrameDef<RankState> rank(int tier) => FrameDef<RankState>(
  init: (Env env) {
    final rnd = env.rnd;
    return RankState(
      glints: <JewelGlint>[],
      next: 0.4,
      embers: <RankEmber>[],
      acc: 0,
      head: tier == 3 ? 24 : 0,
      vel: 0,
      want: 0,
      turn: 2.4,
      shock: -1.2,
      dust: tier < 6
          ? <RankDust>[]
          : List.generate(
              tier == 7 ? 30 : 18,
              (_) => RankDust(a: rnd() * TAU, r: 105 + rnd() * 18, w: (0.05 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.8),
            ),
    );
  },
  step: (RankState s, Env env) {
    final dt = env.dt;
    final rnd = env.rnd;
    s.next -= dt;
    if (s.next <= 0) {
      s.next = GLINT_GAP[tier] * (0.6 + rnd() * 0.8);
      final g = GEMS[tier][(rnd() * GEMS[tier].length).floor()];
      final (x, y) = at(g[0], g[1]);
      s.glints.add(
        JewelGlint(
          x: x,
          y: y,
          age: 0,
          life: 0.45 + rnd() * 0.45,
          size: g[2] * (0.75 + rnd() * 0.5),
          rot: rnd() * 0.6,
          c: tier == 2
              ? <double>[255, 214, 170]
              : tier == 4
              ? GOLD
              : <double>[235, 242, 255],
        ),
      );
    }
    s.glints = ageGlints(s.glints, dt);
    if (tier == 3) {
      // pusula kartı: sönümlü salınımla yeni yönü bulur
      s.turn -= dt;
      if (s.turn <= 0) {
        s.turn = 2.6 + rnd() * 2.2;
        s.want = (rnd() - 0.5) * 56;
      }
      final n = math.max(1, (dt / 0.008).ceil());
      for (var i = 0; i < n; i++) {
        s.vel += ((s.want - s.head) * 9 - s.vel * 1.7) * (dt / n);
        s.head += s.vel * (dt / n);
      }
    }
    s.acc += dt * EMBERS[tier];
    while (s.acc >= 1) {
      s.acc -= 1;
      final a = rnd() * TAU, r = OUTER[tier] + rnd() * 5, max = 1.1 + rnd() * 1.1;
      s.embers.add(
        RankEmber(x: r * math.cos(a), y: r * math.sin(a), vx: (rnd() - 0.5) * 14, vy: -10 - rnd() * 20, life: max, max: max, size: 0.6 + rnd() * 0.9),
      );
    }
    for (final p in s.embers) {
      p.x += (p.vx + 6 * math.sin(p.life * 5)) * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    s.embers.removeWhere((p) => p.life <= 0 || max2(p.x.abs(), p.y.abs()) >= 127);
    for (final d in s.dust) {
      d.a += d.w * dt;
    }
    s.shock += dt;
    if (s.shock > 5.2) s.shock = 0;
  },
  draw: (RankState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final k = 'r${tier.toString()}', A = UP(k);
    final ring = image('${k}_ring'), shadow = image('${k}_shadow'), sweep = image('${k}_sweep');
    final mask = tier == 4 || tier == 6 ? null : image('${k}_mask');
    if (ring == null || shadow == null || (A.has('mask') && mask == null)) return; // maskesiz gövde önbelleğe alınırsa tema rengi hiç gelmez
    final col = accent.join(',');

    // --- HALKANIN ARKASI ---
    if (tier == 7) {
      // zafer ışınları: taçtan yayılan ağır dönen altın huzmeler
      final rays = cachedLayer('rays', col, ctx, (g) {
        for (var i = 0; i < 20; i++) {
          final a = (i / 20) * TAU, w = (i % 2 != 0 ? 0.045 : 0.075), R = i % 2 != 0 ? 122 : 128;
          final q = g.createRadialGradient(0, 0, 90, 0, 0, R.toDouble());
          q.addColorStop(0, rgbaMix(accent, GOLD, 0.5, 0.75));
          q.addColorStop(0.45, rgbaMix(accent, GOLD, 0.4, 0.32));
          q.addColorStop(1, rgba(accent, 0));
          g.fillStyle = q;
          g.beginPath();
          g.moveTo(88 * math.cos(a - w * 0.7), 88 * math.sin(a - w * 0.7));
          g.lineTo(R * math.cos(a - w), R * math.sin(a - w));
          g.lineTo(R * math.cos(a + w), R * math.sin(a + w));
          g.lineTo(88 * math.cos(a + w * 0.7), 88 * math.sin(a + w * 0.7));
          g.fill();
        }
      });
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.2 * math.sin(t * 1.3);
      drawLayer(ctx, rays, FULL, (0.0, 0.0), t * 7 * DEG);
      ctx.restore();
    }
    if (tier >= 5) {
      final halo = cachedLayer('halo', col, ctx, (g) {
        final q = g.createRadialGradient(0, 0, 92, 0, 0, 122), c = tier == 5 ? mix(accent, WHITE, 0.3) : mix(accent, GOLD, 0.55);
        q.addColorStop(0, rgba(c, 0.55));
        q.addColorStop(0.5, rgba(c, 0.16));
        q.addColorStop(1, rgba(c, 0));
        g.fillStyle = q;
        ringPath(g, 90, 123);
        g.fill(null, true);
      });
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.25 * math.sin(t * 1.7);
      drawLayer(ctx, halo, FULL);
      ctx.restore();
    }
    if (tier >= 6) {
      // kanatlar: nefes alır, arada bir kez açılıp kapanır
      final u = ((t + 1.4) % 4.6) - 2.5,
          flap = u < 0
              ? 0.0
              : u < 0.5
              ? ease(u / 0.5)
              : u < 1.6
              ? 1 - ease((u - 0.5) / 1.1)
              : 0.0,
          a = (0.35 * math.sin(t * 1.5) + 3 * flap) * DEG;
      drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
      for (final (n, sd) in <(String, double)>[('wl', -1.0), ('wr', 1.0)]) {
        final im = image('${k}_$n');
        if (im == null) continue;
        final b = unitBox(A[n]), px = sd * (tier == 7 ? 65.9 : 67.1), py = tier == 7 ? 73.2 : 69.5;
        drawLayer(ctx, cachedLayer(n, '', ctx, (g) => drawFit(g, im, A[n])), b, (px, py), sd * a);
      }
    }

    // --- GÖVDE ---
    final body = cachedLayer('body', col, ctx, (g) {
      if (tier < 6) drawFit(g, shadow, A['shadow']);
      drawFit(g, ring, A['ring']);
      if (mask != null && tier != 3)
        tintOver(g, ring, A['ring'], mask, A['mask'], tier >= 5 ? mix(accent, <double>[0, 0, 0], 0.06) : accent, tier >= 5 ? 0.12 : 0.2);
    });
    drawLayer(ctx, body, FULL);

    ctx.save();
    if (tier == 1 || tier == 2) {
      // gömülü ışık hattı
      final r = tier == 1 ? 74.45 : 76.5, breathe = 0.5 + 0.5 * math.sin(t * 1.6);
      final glow = cachedLayer('glow', col, ctx, (g) {
        g.lineCap = StrokeCap.butt;
        for (final [w, al] in <List<double>>[
          [5.5, 0.16],
          [3, 0.3],
          [1.1, 0.95],
        ]) {
          g.strokeStyle = rgba(accent, al);
          g.lineWidth = w;
          g.beginPath();
          g.arc(0, 0, r, 0, TAU);
          g.stroke();
        }
      });
      ctx.blend = BlendMode.plus;
      ctx.globalAlpha = 0.3 + 0.35 * breathe;
      drawLayer(ctx, glow, FULL);
      ctx.globalAlpha = 1;
      final run = cachedLayer('run', col, ctx, (g) {
        comet(g, r, -90 * DEG, 1, accent, tier == 1 ? 1.2 : 1.9, 1.5);
      });
      drawLayer(ctx, run, FULL, (0.0, 0.0), t * (tier == 1 ? 58 : 84) * DEG);
      if (tier == 2) drawLayer(ctx, run, FULL, (0.0, 0.0), (t * 84 + 180) * DEG);
    } else if (tier == 3) {
      final rose = image('r3_rose');
      if (rose != null && mask != null) {
        final card = cachedLayer('rose', col, ctx, (g) {
          drawFit(g, rose, A['rose']);
          tintOver(g, rose, A['rose'], mask, A['mask'], mix(accent, <double>[0, 0, 0], 0.12), 0.05);
        });
        drawLayer(ctx, card, unitBox(A['rose']), (0.0, 0.0), s.head * DEG);
      }
      // sabit sefer çizgisi
      ctx.blend = BlendMode.plus;
      ctx.strokeStyle = rgba(accent, 0.9);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, -86.6);
      ctx.lineTo(0, -83.4);
      ctx.stroke();
      bloom(ctx, 0, -85, 7, accent, 0.5);
    } else if (tier == 4) {
      final dash = image('r4_dash');
      if (dash != null) {
        final road = cachedLayer('dash', col, ctx, (g) {
          drawFit(g, multiplied('r4_dash', dash, mix(accent, WHITE, 0.25)), A['dash']);
        });
        drawLayer(ctx, road, FULL, (0.0, 0.0), t * 9 * DEG);
        ctx.blend = BlendMode.plus;
        ctx.globalAlpha = 0.3 + 0.2 * math.sin(t * 2);
        drawLayer(ctx, road, FULL, (0.0, 0.0), t * 9 * DEG);
        ctx.globalAlpha = 1;
        // yoldaki motor: beyaz far, tema renginde iz
        final run = cachedLayer('run', col, ctx, (g) => comet(g, 84.4, -90 * DEG, 1, mix(accent, GOLD, 0.3), 0.95, 2.1));
        drawLayer(ctx, run, FULL, (0.0, 0.0), t * 72 * DEG);
        final (hx, hy) = (84.4 * math.cos((t * 72 - 87) * DEG), 84.4 * math.sin((t * 72 - 87) * DEG));
        bloom(ctx, hx, hy, 11, <double>[255, 246, 220], 0.8);
      }
    } else {
      // minede ya da obsidyende dolaşan iç ışık
      final (r0, r1) = tier == 5
          ? (79.4, 90.2)
          : tier == 6
          ? (78.6, 94.4)
          : (80.2, 92.2);
      final wave = cachedLayer('wave', col, ctx, (g) {
        final q = g.createRadialGradient(0, 0, r0, 0, 0, r1), c = tier == 6 ? GOLD : mix(accent, WHITE, 0.45), top = tier == 6 ? 0.34 : 0.6;
        q.addColorStop(0, rgba(c, 0));
        q.addColorStop(0.5, rgba(c, top));
        q.addColorStop(1, rgba(c, 0));
        g.fillStyle = q;
        ringPath(g, r0, r1);
        g.fill(null, true);
        fadeWedge(g, 52);
      });
      ctx.blend = BlendMode.plus;
      drawLayer(ctx, wave, FULL, (0.0, 0.0), t * 62 * DEG);
      drawLayer(ctx, wave, FULL, (0.0, 0.0), (t * 62 + 180) * DEG);
      if (tier >= 6) {
        final run = cachedLayer('run', col, ctx, (g) => comet(g, tier == 7 ? 93.1 : 95.3, -90 * DEG, 1, tier == 7 ? accent : GOLD, 1.3, 1.5));
        drawLayer(ctx, run, FULL, (0.0, 0.0), t * 98 * DEG);
      }
      if (tier == 5) {
        final q = 0.5 + 0.5 * math.sin(t * 2.3);
        bloom(ctx, 0, -98.5, 15, <double>[255, 30, 50], 0.12 + 0.22 * q);
      }
    }
    ctx.restore();
    lightPass(ctx, sweep, A.sweep, t + 1.4, tier >= 6 ? 4.6 : 5.4, 2.1, tier == 1 ? 0.8 : 0.6);

    // --- PARILTI, KOR, TOZ ---
    ctx.save();
    ctx.blend = BlendMode.plus;
    if (tier == 7 && s.shock > 0 && s.shock < 0.9) {
      final q = s.shock / 0.9;
      ctx.strokeStyle = rgba(GOLD, (1 - q) * 0.75);
      ctx.lineWidth = 2.8 * (1 - q) + 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, 101 + 25 * (1 - pow2(1 - q, 2)), 0, TAU);
      ctx.stroke();
    }
    drawGlints(ctx, s.glints);
    if (tier == 7) {
      final q = pow2(max2(0, math.sin(t * 1.1)), 24);
      if (q > 0.02) glint4(ctx, 0, -126, 10 * q, q, 0.2, WHITE);
    }
    for (final p in s.embers) {
      final q = clamp(p.life / p.max), edge = clamp((128 - max2(p.x.abs(), p.y.abs())) / 8);
      ctx.fillStyle = rgbaMix(accent, GOLD, q, min2(1, q * 1.6) * edge);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * q), 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    for (final d in s.dust) {
      final tw = 0.5 + 0.5 * math.sin(t * 2.4 + d.ph);
      ctx.fillStyle = rgba(GOLD, 0.2 + 0.7 * tw);
      ctx.beginPath();
      ctx.arc(d.r * math.cos(d.a), d.r * math.sin(d.a) + 2 * math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU);
      ctx.fill();
    }
  },
);
