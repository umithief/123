// Köşe ağıyla çizilen parçalar: Gece Yolu'nun far huzmesi ve Rota Atlası'nın armiller halkaları.

import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'cekirdek.dart';

/// Far huzmesi: fardan dar çıkar, ilerledikçe yolun enine açılıp söner. Kutupsal ağ üzerinde yumuşak saydamlık maskesi.
/// [dir] ilerleme yönü (1 saat yönü), [lane] motorun yörünge yarıçapı.
void coneMask(Ctx g, double dir, double lane) {
  const na = 96, nr = 42, r0 = 66.0, r1 = 108.0;
  final pos = Float32List((na + 1) * (nr + 1) * 2), col = Int32List((na + 1) * (nr + 1));
  final idx = Uint16List(na * nr * 6);
  var i = 0, j = 0;
  for (var a = 0; a <= na; a++) {
    final d = .07 + 1.56 * a / na, u = clamp((d - .075) / .07);
    final along = 1.35 * u * u * (3 - 2 * u) * math.exp(-d / .7) * clamp((1.62 - d) / .8);
    for (var b = 0; b <= nr; b++, i++) {
      final r = r0 + (r1 - r0) * b / nr, w = (r - lane) / (2.2 + d * 26);
      pos[i * 2] = r * math.cos(d * dir);
      pos[i * 2 + 1] = r * math.sin(d * dir);
      col[i] = (clamp(along * math.exp(-w * w)) * 255).round() << 24;
      if (a == na || b == nr) continue;
      final p = i, q = i + nr + 1;
      idx[j++] = p;
      idx[j++] = q;
      idx[j++] = p + 1;
      idx[j++] = p + 1;
      idx[j++] = q;
      idx[j++] = q + 1;
    }
  }
  g.drawVertices(ui.Vertices.raw(ui.VertexMode.triangles, pos, colors: col, indices: idx));
}

const RGB _rose = [240, 186, 160], _roseDark = [92, 44, 28];

/// Gül altını armiller halkanın öne ([front]) ya da arkaya düşen yarısı; bütün dilimler tek çizim çağrısında gider.
void armillary(Ctx ctx, double t, double R, double w, double inc, double node, bool front, double alpha, bool ticks) {
  const n = 120;
  final ci = math.cos(inc), si = math.sin(inc), cn = math.cos(node), sn = math.sin(node);
  (double, double) at(double r, double th) {
    final x = r * math.cos(th), y = r * math.sin(th) * ci;
    return (x * cn - y * sn, x * sn + y * cn);
  }

  final face = ci.abs(), glint = t * .9 + R;
  RGB tone(double th) {
    final d = ((th - glint) % TAU + TAU * 1.5) % TAU - math.pi, g = d / .32;
    return mix(mix(_roseDark, _rose, (.12 + .5 * (math.sin(th) * si + 1) / 2 + .25 * face) * alpha), WHITE, .7 * math.exp(-g * g) * alpha);
  }

  final half = [for (var i = 0; i < n; i++) (math.sin((i + .5) / n * TAU) * si >= 0) == front];
  final outer = [for (var i = 0; i <= n; i++) at(R + w / 2, i / n * TAU)], inner = [for (var i = 0; i <= n; i++) at(R - w / 2, i / n * TAU)];
  final tones = [for (var i = 0; i <= n; i++) tone(i / n * TAU)];
  // Kenardan bakınca da görünsün diye ortada ince bir çizgi
  for (var i = 0; i < n; i++) {
    if (!half[i]) continue;
    final a = at(R, i / n * TAU), b = at(R, (i + 1) / n * TAU);
    ctx.line(a.$1, a.$2, b.$1, b.$2, .9, rgba(tones[i], 1));
  }
  for (var i = 0; i < n; i++) {
    if (half[i]) ctx.quad(outer[i], inner[i], inner[i + 1], outer[i + 1], rgba(tones[i], 1), rgba(tones[i + 1], 1));
  }
  for (var i = 0; i < n; i++) {
    if (!half[i]) continue;
    ctx.line(outer[i].$1, outer[i].$2, outer[i + 1].$1, outer[i + 1].$2, .35, rgbaMix(tones[i], WHITE, .55, .9));
    ctx.line(inner[i].$1, inner[i].$2, inner[i + 1].$1, inner[i + 1].$2, .45, 0xe6281008);
  }
  if (!ticks || face <= .15) return;
  for (var i = 0; i < 36; i++) {
    final th = i / 36 * TAU;
    if ((math.sin(th) * si >= 0) != front) continue;
    final a = at(R - w / 2 + (i % 3 == 0 ? .5 : 1.6), th), b = at(R + w / 2 - .5, th);
    ctx.line(a.$1, a.$2, b.$1, b.$2, .3, rgbaOf(70, 30, 15, .45 * face));
  }
}
