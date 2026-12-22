#version 460 core
#include <flutter/runtime_effect.glsl>

// KARBON — 2/2 dimi dokuma: her lif demeti kendi eğriliğiyle ışığı ayrı yakalar; derin vernik, eloksal ve tırtıllı bilezikler
// Koordinatlar: merkez (0,0), avatar yarıçapı 71, çerçeve bandı 72..100, çizim alanı ±130; y yukarı.

precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_accent;

out vec4 fragColor;

#define PI 3.14159265
#define TAU 6.28318531

float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

float hash13(vec3 p3) { p3 = fract(p3 * .1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }

float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    vec3 u = f * f * (3. - 2. * f);
    return mix(
        mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), u.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x), u.y),
        mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x), u.y),
        u.z);
}

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

// Kenarları piksel boyutunda yumuşatılmış halka maskesi
float band(float r, float r0, float r1, float px) {
    return smoothstep(r0 - px, r0 + px, r) * (1. - smoothstep(r1 - px, r1 + px, r));
}

// İki açı arasındaki en kısa fark
float angDist(float a, float b) { return abs(mod(a - b + PI, TAU) - PI); }

// pow(x, 2.) eksi x'te tanımsızdır; bazı ekran kartlarında alevleri bozar
float sq(float x) { return x * x; }

float maxc(vec3 c) { return max(c.r, max(c.g, c.b)); }

float box(float x, float w, float s) { return smoothstep(-w - s, -w + s, x) * (1. - smoothstep(w - s, w + s, x)); }

// Mücevher çekimi stüdyosu: tepede geniş yumuşak kutu, yanlarda soğuk/sıcak şeritler, halkayı saran çember ışık,
// bir de tema renginde ağır ağır dolaşan spot. R: yansıma yönü (z izleyiciye bakar)
vec3 studio(vec3 R, float t) {
    float sw = .16 * sin(t * .5);
    vec2 q = rot(sw) * R.xy;
    vec3 c = mix(vec3(.022, .024, .032), vec3(.30, .325, .38), smoothstep(-1., .95, q.y));
    c += vec3(1., .985, .955) * 2.5 * box(q.y - .60, .19, .05) * box(q.x + .16, .60, .10);
    c += vec3(.74, .85, 1.) * 1.15 * box(q.x - .80, .075, .035) * box(q.y + .06, .46, .12);
    c += vec3(1., .82, .62) * .85 * box(q.x + .82, .065, .035) * box(q.y + .12, .42, .12);
    c += vec3(.92, .95, 1.) * .50 * box(q.y + .74, .05, .03) * box(q.x, .42, .12);
    c += vec3(1.) * .60 * box(length(R.xy) - .47, .022, .016) * step(0., R.z);
    float run = angDist(atan(R.y, R.x), t * .8), far = smoothstep(.30, .85, length(R.xy));
    c += mix(u_accent, vec3(1.), .25) * 1.7 * exp(-run * run * 9.) * far;
    return c;
}

// Yuvarlak kesitli cilalı metal halka; x: kesit merkezine uzaklık, w: yarı genişlik.
// Kesit boyunca 4 örnek alınır, ince halkalarda parlama tırtık yapmaz
vec3 tube(vec2 dir, float x, float w, vec3 tint, float t, float px) {
    vec3 c = vec3(0.);
    for (int i = 0; i < 4; i++) {
        float s = clamp((x + (float(i) - 1.5) * .32 * px) / w, -1., 1.) * .965;
        vec3 N = vec3(dir * s, sqrt(1. - s * s));
        c += studio(2. * N.z * N - vec3(0., 0., 1.), t) * mix(tint, vec3(1.), pow(1. - N.z, 4.));
    }
    return c * .25;
}

vec4 frame(vec2 p, float r, float a, float px) {
    float m = band(r, 71.5, 100., px);
    float shadow = .32 * exp(-sq((r - 100.5) / 3.8)) * step(99.5, r);
    if (m <= 0.) return vec4(0., 0., 0., shadow);
    float t = u_time;
    vec2 dir = p / r;

    // Dokuma: levhadan kesilmiş gibi düzlemsel; dimi çizgileri 45 derecede akar
    mat2 M = rot(.06);
    vec2 q = M * p / 2.55;
    vec2 cell = floor(q), f = fract(q);
    float k = mod(cell.x + cell.y, 4.), warp = 1. - step(1.5, k);
    float l = mix((k - 2. + f.x) * .5, (k + f.y) * .5, warp);
    float ac = mix(f.y, f.x, warp);
    vec2 T2 = mix(vec2(1., 0.), vec2(0., 1.), warp) * M, B2 = mix(vec2(0., 1.), vec2(1., 0.), warp) * M;
    float lod = smoothstep(.75, 1.7, px);
    float tl = (l - .5) * .62 * (1. - lod), tb = (ac - .5) * .70 * (1. - lod);
    vec3 N = normalize(vec3(T2 * tl + B2 * tb, 1.));
    vec3 T = normalize(vec3(T2, -tl));
    float id = hash12(mix(vec2(cell.x, 91.), vec2(37., cell.y), 1. - warp));
    float fib = noise3(vec3(ac * 17., l * 1.3, id * 50.)) * .6 + noise3(vec3(ac * 41., l * 2., id * 90.)) * .4;
    fib = mix(.55 + .9 * fib, 1., smoothstep(.22, .6, px));

    // Lif boyunca uzayan parlama (Kajiya-Kay): biri sabit ana ışık, biri dolaşan ışık
    float la = t * .55;
    vec3 col = vec3(.010, .011, .014);
    vec3 H1 = normalize(vec3(-.42, .62, .66) + vec3(0., 0., 1.)), H2 = normalize(vec3(cos(la), sin(la), .55) + vec3(0., 0., 1.));
    float d1 = dot(T, H1), d2 = dot(T, H2);
    float s1 = pow(max(1. - d1 * d1, 0.), 26.) * (.35 + .65 * max(dot(N, H1), 0.));
    float s2 = pow(max(1. - d2 * d2, 0.), 20.) * (.35 + .65 * max(dot(N, H2), 0.));
    col += (vec3(.27, .29, .335) * s1 + vec3(.50, .52, .58) * s2) * fib;
    // Her altıncı atkıda tema renginde metal tel
    float thread = (1. - warp) * (1. - step(.5, mod(cell.y, 8.)));
    col = mix(col, u_accent * u_accent * (.10 + 1.5 * s1 + 1.9 * s2) * fib, thread * .85 * (1. - .4 * lod));
    float gap = smoothstep(0., .13, ac) * smoothstep(1., .87, ac) * smoothstep(0., .07, l) * smoothstep(1., .93, l);
    col *= mix(mix(.10, 1., gap), .82, lod);

    // Vernik: kubbeli kalın cam; geniş yansıma ve kenarda kırılan ışık
    float s = clamp((r - 85.8) / 11.2, -1., 1.), bend = s * (.34 + .46 * s * s);
    vec3 Nc = vec3(dir * bend, sqrt(1. - bend * bend)), R = 2. * Nc.z * Nc - vec3(0., 0., 1.);
    float fr = .085 + .9 * pow(1. - Nc.z, 2.2);
    col *= 1. - .35 * abs(s) * abs(s);
    col += studio(R, t) * fr;

    // Bilezikler: içte tema renginde eloksal, dışta tırtıllı titanyum
    float rimI = band(r, 71.5, 74.4, px), rimO = band(r, 97.0, 100., px);
    col *= 1. - .75 * (box(r - 74.9, .5, .4) + box(r - 96.5, .5, .4));
    col = mix(col, tube(dir, r - 72.95, 1.45, u_accent * u_accent * 1.15 + .05, t, px), rimI);
    float kn = a / TAU * 150., kf = abs(fract(kn) - .5) * 2.;
    float cut = mix(smoothstep(.10, .42, kf), .8, smoothstep(.35, .95, px));
    vec3 ti = tube(normalize(dir + vec2(-dir.y, dir.x) * (fract(kn) - .5) * .55 * (1. - smoothstep(.35, .95, px))), r - 98.5, 1.5, vec3(.70, .72, .76), t, px);
    col = mix(col, ti * mix(.25, 1., cut), rimO);
    col = mix(col, tube(dir, r - 97.1, .45, vec3(.95), t, px), band(r, 96.65, 97.55, px));
    col = 1. - exp(-col * 1.55);
    return vec4(col * m, max(m, shadow));
}

void main() {
    vec2 p = (FlutterFragCoord().xy - .5 * u_res) / u_res.x * 260.;
    p.y = -p.y;
    float px = 260. / u_res.x;
    float r = max(length(p), .001);
    vec4 c = frame(p, r, atan(p.y, p.x), px);
    // Hiçbir efekt profil fotoğrafının üzerine çizilmez
    c *= smoothstep(71. - px, 71. + px, r);
    c = clamp(c, 0., 1.);
    c.a = max(c.a, maxc(c.rgb));
    fragColor = c;
}
