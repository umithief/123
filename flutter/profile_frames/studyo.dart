// 3D Stüdyo (karbon seramik, altın zincir) ve Limited serisinin altın kanatları.
// Adlar React sürümüyle aynıdır (blender*.ts, premiumFrames.ts); iki sürüm yan yana karşılaştırılabilir.

// ignore_for_file: constant_identifier_names, non_constant_identifier_names

import 'dart:math' as math;

import 'package:flutter/painting.dart' show BlendMode, StrokeCap;

import 'cekirdek.dart';

// ekran açısı (derece, saat yönü artı, 0 = sağ)
(double, double) pt(double deg, double r) => (r * math.cos(deg * DEG), r * math.sin(deg * DEG));

// ---------------- KARBON SERAMİK ----------------
// Kırpık lifli karbon seramik disk, altın taşıyıcı ve tema renginde altı pistonlu kaliper. Frende sürtünme izi korlaşır,
// kaliper çıkışından kıvılcım saçılır, sonra yavaşça soğur.
class Spark {
  Spark({required this.x, required this.y, required this.vx, required this.vy, required this.age, required this.life});
  double x;
  double y;
  double vx;
  double vy;
  double age;
  double life;
}

class CeramicState {
  CeramicState({required this.th, required this.om, required this.heat, required this.sq, required this.sparks, required this.spawn});
  double th;
  double om;
  double heat;
  double sq;
  List<Spark> sparks;
  double spawn;
}

final CC_CYCLE = 7.5;
final CC_CAL = 40.0;
final CC_EXIT = 64.0;

final carbonCeramic = FrameDef<CeramicState>(
  init: (Env _) => CeramicState(th: 0, om: 26, heat: 0, sq: 0, sparks: <Spark>[], spawn: 0),
  step: (CeramicState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % CC_CYCLE, braking = u > 2.6 && u < 4.2;
    s.om +=
        ((u < 2.6 ? 540 : 22) - s.om) *
        (1 -
            math.exp(
              -(braking
                      ? 1.9
                      : u < 2.6
                      ? 1.3
                      : 1.0) *
                  dt,
            ));
    s.th = (s.th + s.om * dt) % 360000;
    s.sq += ((braking ? 1 : 0) - s.sq) * (1 - math.exp(-(braking ? 16 : 7) * dt));
    s.heat = braking ? min2(1, s.heat + dt * (0.35 + s.om / 480)) : s.heat * math.exp(-dt / 1.35);
    if (braking && s.om > 40) {
      s.spawn += dt * min2(150, s.om * 0.4);
      while (s.spawn >= 1) {
        s.spawn -= 1;
        final a = (CC_EXIT + (rnd() - 0.5) * 5) * DEG, r = 86 + rnd() * 13, v = 60 + rnd() * 120 + s.om * 0.16, o = 0.1 + rnd() * 0.45;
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
  draw: (CeramicState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('cc');
    final rot = image('cc_rotor'),
        shadow = image('cc_shadow'),
        cal = image('cc_cal'),
        cm = image('cc_cmask'),
        heat = image('cc_heat'),
        sweep = image('cc_sweep');
    if (rot == null || shadow == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor), A.rotor, s.th, (s.om - 90) / 220);
    if (heat != null) {
      final h = cachedLayer('heat', '', ctx, (g) {
        drawFit(g, heat, A['heat']);
        g.blend = BlendMode.multiply;
        g.fillStyle = 0xffff681a;
        g.fillRect(-130, -130, 260, 260);
        g.blend = BlendMode.dstIn;
        drawFit(g, heat, A['heat']);
      });
      // sıcaklık kaliperin çıkışında en yüksek, tur boyunca düşer: dönmeyen maske, dönen disk
      final zone = cachedLayer('zone', '', ctx, (g) {
        final c = g.createConicGradient(CC_EXIT * DEG, 0, 0);
        for (final (i, a) in <double>[1, 1, 0.92, 0.5, 0.14, 0, 0.35, 1].indexed) {
          c.addColorStop((<double>[0, 0.1, 0.24, 0.36, 0.5, 0.64, 0.93, 1])[i], rgbaOf(255, 255, 255, a));
        }
        g.fillStyle = c;
        g.fillRect(-130, -130, 260, 260);
      });
      // kor tek katmandır: koyu zemin üstüne kor rengi (gri karbonun üstünde pembeye kaçmasın)
      final hot = cachedLayer('hot', '', ctx, (g) {
        drawFit(g, heat, A['heat']);
        g.blend = BlendMode.srcIn;
        g.fillStyle = 0xff3a0c00;
        g.fillRect(-130, -130, 260, 260);
        g.blend = BlendMode.plus;
        g.drawImage(h, -130, -130, 260, 260);
      });
      // hızlı dönüşte ısı da diskle birlikte bulanır
      final hb = cachedLayer('heatB', '', ctx, (g) {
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
        if (f > 0.02) reveal(ctx, hb, <(Img, double, double)>[(zone, 0.0, k * f)], scale: 0.5, slot: 1);
        ctx.blend = BlendMode.plus;
        for (var j = 0; j < 6; j++) {
          final (x, y) = pt(CC_EXIT + 6 + j * 13, 90.5);
          bloom(ctx, x, y, 15, <double>[255, 104, 18], 0.32 * s.heat * (1 - j / 6));
        }
        ctx.restore();
      }
    }
    if (cal != null && cm != null) {
      final b = unitBox(A['cal']), d = s.sq, ox = -math.cos(CC_CAL * DEG) * d, oy = -math.sin(CC_CAL * DEG) * d;
      if (s.sq > 0.05) {
        ctx.save();
        ctx.blend = BlendMode.plus;
        final (x, y) = pt(CC_CAL, 97);
        bloom(ctx, x, y, 30, accent, 0.3 * s.sq);
        ctx.restore();
      }
      final layer = cachedLayer('cal', accent.join(','), ctx, (g) {
        final k = hypot(g.getTransform().a);
        g.save();
        g.shadowColor = 0x99000000;
        g.shadowBlur = 5 * k;
        g.shadowOffsetY = 1.8 * k;
        drawFit(g, cal, A['cal']);
        g.restore();
        // açık tema renklerinde boya koyulaşır, beyaz yazı okunur kalır; ikinci kat alttaki griyi örter
        final lum = 0.3 * accent[0] + 0.59 * accent[1] + 0.11 * accent[2];
        for (var i = 0; i < 2; i++) {
          tintOver(g, cal, A['cal'], cm, A['cmask'], mix(accent, <double>[0, 0, 0], clamp((lum - 95) / 180, 0, 0.36)), 0.02, 0.1);
        }
      });
      drawLayer(ctx, layer, <double>[b[0] - 6, b[1] - 6, b[2] + 12, b[3] + 12], null, 0, ox, oy);
      lightPass(ctx, sweep, A.sweep, t + 1.2, 5.2, 1.7, 0.6);
    }
    ctx.save();
    ctx.blend = BlendMode.plus;
    ctx.lineCap = StrokeCap.round;
    for (final p in s.sparks) {
      final k = 1 - p.age / p.life;
      ctx.strokeStyle = rgbaMix(<double>[255, 90, 20], <double>[255, 240, 190], k, k);
      ctx.lineWidth = 0.5 + 0.9 * k;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
      ctx.stroke();
    }
    ctx.restore();
  },
);

// ---------------- ALTIN ZİNCİR ----------------
// Altın dış, siyah krom iç baklalar ve pırlanta pimler; iki parçalı dişlinin göbeği tema renginde eloksal, taşlarla çevrili.
// Vites geçişleriyle hızlanır; her geçişte pırlantalarda ışık dolaşır.
class ChainGlint {
  ChainGlint({required this.i, required this.age, required this.life, required this.size});
  double i;
  double age;
  double life;
  double size;
}

class ChainState {
  ChainState({required this.th, required this.om, required this.gear, required this.wave, required this.glints, required this.next});
  double th;
  double om;
  double gear;
  double wave;
  List<ChainGlint> glints;
  double next;
}

final GC_GEARS = <List<double>>[
  [0, 46],
  [1.7, 92],
  [3.3, 150],
  [5, 20],
];
final GC_CYCLE = 8.0;

final goldChain = FrameDef<ChainState>(
  init: (Env _) => ChainState(th: 0, om: 18, gear: -1, wave: 9, glints: <ChainGlint>[], next: 0.4),
  step: (ChainState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = t % GC_CYCLE;
    var g = 0;
    for (final (i, [at, ...]) in GC_GEARS.indexed) {
      if (u >= at) g = i;
    }
    if (g != s.gear) {
      if (g == 1 || g == 2) {
        s.om *= 0.72;
        s.wave = 0;
      }
      s.gear = g.toDouble();
    }
    s.om += (GC_GEARS[g][1] - s.om) * (1 - math.exp(-(g == 3 ? 0.9 : 1.8) * dt));
    s.th = (s.th + s.om * dt) % 360000;
    s.wave += dt;
    s.next -= dt;
    if (s.next <= 0) {
      s.next = 0.12 + rnd() * 0.3;
      s.glints.add(ChainGlint(i: (rnd() * 36).floorToDouble(), age: 0, life: 0.4 + rnd() * 0.4, size: 3.6 + rnd() * 4));
    }
    for (final p in s.glints) {
      p.age += dt;
    }
    s.glints.removeWhere((p) => p.age >= p.life);
  },
  draw: (ChainState s, Env env) {
    final ctx = env.ctx;
    final accent = env.accent;
    final A = UP('gc');
    final rot = image('gc_rotor'), shadow = image('gc_shadow'), mask = image('gc_mask');
    if (rot == null || shadow == null || mask == null) return;
    drawLayer(ctx, cachedLayer('sh', '', ctx, (g) => drawFit(g, shadow, A['shadow'])), FULL);
    drawSpin(ctx, spinner('rot', ctx, rot, A.rotor, mask: mask, box: A['mask'], c: accent, keep: 0.12), A.rotor, s.th, (s.om - 120) / 170);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (final g in s.glints) {
      final k = math.sin((g.age / g.life) * math.pi);
      final (x, y) = pt(-95 + g.i * 10 + s.th, 93.8);
      glint4(ctx, x, y, g.size * (0.6 + 0.4 * k), k, 0.3 + g.age, <double>[235, 240, 255]);
    }
    if (s.wave < 0.9) {
      final k = 1 - s.wave / 0.9;
      for (var j = 0; j < 3; j++) {
        final (x, y) = pt(-90 + j * 120 + s.wave * 420, 93.8);
        bloom(ctx, x, y, 17, <double>[255, 204, 110], 0.55 * k);
        glint4(ctx, x, y, 8 * k, k, s.wave, <double>[255, 240, 214]);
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

// ---------------- ALTIN KANATLAR ----------------
// Üç renk altın (sarı, rose, beyaz) dört sıra tüy, pırlanta halka ve omuzlar, tema renginde mine arma ve şerit.
// Kanatlar yavaşça nefes alır, arada bir çırpar; o anda altın tozu ve pırlanta ışığı saçılır.
// Yuvarlak pırlanta: tabla, yıldız ve kuşak fasetleri (küçük boyda render'ın düz beyaz kaldığı taşlar için)
void brilliant(Ctx g, double x, double y, double r) {
  int tone(int i) => hslColor(212.0 + (i * 37) % 30, 22, (<double>[96, 58, 84, 42, 92, 66, 78, 50])[i % 8]);
  (double, double) p(double i, double q) => (x + r * q * math.cos((i * math.pi) / 8), y + r * q * math.sin((i * math.pi) / 8));
  void tri((double, double) a, (double, double) b, (double, double) c, int f) {
    g.fillStyle = f;
    g.strokeStyle = f;
    g.lineWidth = 0.12;
    g.beginPath();
    g.moveTo(a.$1, a.$2);
    g.lineTo(b.$1, b.$2);
    g.lineTo(c.$1, c.$2);
    g.closePath();
    g.fill();
    g.stroke();
  }

  for (var i = 0; i < 16; i++) {
    tri(p(i.toDouble(), 1), p(i + 1.0, 1), p(i % 2 != 0 ? i + 1.0 : i.toDouble(), 0.74), tone(i * 3 + 1));
  }
  for (var i = 0; i < 16; i += 2) {
    tri(p(i.toDouble(), 0.76), p(i + 1.0, 1), p(i + 1.0, 0.55), tone(i + 2));
    tri(p(i + 1.0, 1), p(i + 2.0, 0.76), p(i + 1.0, 0.55), tone(i + 5));
    tri(p(i - 1.0, 0.55), p(i.toDouble(), 0.76), p(i + 1.0, 0.55), tone(i * 2 + 3));
  }
  for (var i = 1; i < 17; i += 2) {
    tri((x, y), p(i.toDouble(), 0.56), p(i + 2.0, 0.56), tone(i * 5 + 4));
  }
}

class Mote {
  Mote({required this.x, required this.y, required this.vx, required this.vy, required this.ph, required this.age, required this.life, required this.r});
  double x;
  double y;
  double vx;
  double vy;
  double ph;
  double age;
  double life;
  double r;
}

class WingState {
  WingState({required this.motes, required this.glints, required this.next, required this.gn});
  List<Mote> motes;
  List<JewelGlint> glints;
  double next;
  double gn;
}

final GW_FLAP = 5.4;
final GW_PIVOT = 78.0;

class DrawBodyItem {
  DrawBodyItem({this.keep, this.key, this.under, this.over, this.fill, this.img, this.deep});
  double? keep;
  String? key;
  void Function(Ctx)? under;
  void Function(Ctx)? over;
  Grad Function(Ctx)? fill;
  String? img;
  double? deep;
}

final goldWings = FrameDef<WingState>(
  init: (Env _) => WingState(motes: <Mote>[], glints: <JewelGlint>[], next: 0, gn: 0.3),
  step: (WingState s, Env env) {
    final t = env.t;
    final dt = env.dt;
    final rnd = env.rnd;
    final u = (t + 1) % GW_FLAP, beat = u > 2.6 && u < 3.3;
    s.next -= dt;
    while (s.next <= 0) {
      s.next += beat ? 0.02 : 0.14 + rnd() * 0.2;
      final sd = rnd() < 0.5 ? -1 : 1;
      s.motes.add(
        Mote(
          x: sd * (80 + rnd() * 42),
          y: -10 + rnd() * 50,
          vx: sd * (beat ? 6 + rnd() * 10 : 0.0),
          vy: -(6 + rnd() * 10) - (beat ? 8 : 0),
          ph: rnd() * 6,
          age: 0,
          life: 1.8 + rnd() * 1.8,
          r: 0.7 + rnd() * 1.4,
        ),
      );
    }
    for (final m in s.motes) {
      m.age += dt;
      m.y += m.vy * dt;
      m.x += (m.vx + math.sin(m.ph + m.age * 1.7) * 3) * dt;
      m.vx *= 1 - 1.4 * dt;
    }
    s.motes.removeWhere((m) => m.age >= m.life);
    if (s.motes.length > 60) s.motes.removeRange(0, s.motes.length - 60);
    s.glints = ageGlints(s.glints, dt);
    s.gn -= dt;
    if (s.gn <= 0) {
      s.gn = beat ? 0.06 : 0.22 + rnd() * 0.3;
      final (x, y) = pt(rnd() * 360, 74.5);
      s.glints.add(JewelGlint(x: x, y: y, size: 3.5 + rnd() * 4, c: <double>[236, 240, 255], age: 0, life: 0.45 + rnd() * 0.4, rot: rnd()));
    }
  },
  draw: (WingState s, Env env) {
    final ctx = env.ctx;
    final t = env.t;
    final accent = env.accent;
    final A = UP('gw');
    final wl = image('gw_wl'), wr = image('gw_wr'), sweep = image('gw_sweep');
    final u = (t + 1) % GW_FLAP,
        beat = u < 2.6
            ? 0.0
            : u < 2.95
            ? ease((u - 2.6) / 0.35)
            : u < 4
            ? 1 - ease((u - 2.95) / 1.05)
            : 0.0;
    final a = (0.5 * math.sin(t * 1.3) + 3.4 * beat) * DEG;
    if (!(allReady(['gw_ring', 'gw_shadow', 'gw_mask'])) || wl == null || wr == null) return;
    for (final (n, im, sd) in <(String, Img, double)>[('wl', wl, -1.0), ('wr', wr, 1.0)]) {
      final layer = cachedLayer(n, '', ctx, (g) {
        final k = g.getTransform().a;
        g.shadowColor = 0x8c000000;
        g.shadowBlur = 7 * k;
        g.shadowOffsetY = 2.4 * k;
        drawFit(g, im, A[n]);
      });
      final b = unitBox(A[n]);
      drawLayer(ctx, layer, <double>[b[0] - 8, b[1] - 8, b[2] + 16, b[3] + 18], (sd * GW_PIVOT, 12.0), sd * a);
    }
    // mine koyu tutulur: beyaz altın harfler her tema renginde okunur
    drawBody(
      ctx,
      'gw',
      mix(accent, <double>[0, 0, 0], 0.5),
      keep: 0.02,
      deep: 0.14,
      over: (g) {
        brilliant(g, -79.5, 29, 4.2);
        brilliant(g, 79.5, 29, 4.2);
      },
    );
    if (a.abs() < 1.2 * DEG) lightPass(ctx, sweep, A.sweep, t + 1, GW_FLAP, 2.4, 0.55);
    ctx.save();
    ctx.blend = BlendMode.plus;
    for (final m in s.motes) {
      final edge = clamp((127 - max2(m.x.abs(), m.y.abs())) / 10); // tuval kenarında yumuşakça söner
      bloom(ctx, m.x, m.y, m.r * 2.4, <double>[255, 200, 110], 0.4 * edge * math.sin((m.age / m.life) * math.pi));
    }
    if (beat > 0.02) {
      for (final sd in <double>[-1, 1]) {
        final x = sd * 79.5, y = 29.0;
        bloom(ctx, x, y, 14, <double>[255, 226, 170], 0.5 * beat);
        glint4(ctx, x, y, 13 * beat, beat, 0.2 + t * 0.3, <double>[240, 244, 255]);
      }
    }
    final st = ((t + 0.6) % 4.3) / 0.9;
    if (st < 1) glint4(ctx, 0, -121, 9 * math.sin(st * math.pi), math.sin(st * math.pi), st * 0.8, <double>[255, 226, 160]);
    drawGlints(ctx, s.glints);
    ctx.restore();
  },
);
