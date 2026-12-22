#version 460 core
#include <flutter/runtime_effect.glsl>

// SIVI KROM — akışkan krom bir tüp; kenarından damlalar kopup yeniden emilir, yüzeyindeki dalgalar stüdyoyu büker
// Koordinatlar: merkez (0,0), avatar yarıçapı 71, çerçeve bandı 72..100, çizim alanı ±130; y yukarı.

precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_accent;

out vec4 fragColor;

#define PI 3.14159265
#define TAU 6.28318531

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

float liquidH(vec2 p, float t) {
    vec2 q = rot(t * .12) * p;
    vec3 w = vec3(q * .020, t * .22);
    float a = noise3(w + 7.3);
    return noise3(w * 1.6 + vec3(a * 1.7, a, 0.)) + .38 * noise3(vec3(q * .068, t * .4) + a);
}

vec4 frame(vec2 p, float r, float a, float px) {
    if (r > 119.) return vec4(0.);
    float t = u_time;
    vec2 dir = p / r;
    // Yükseklik alanı: tüp ve damlalar yumuşak birleşimle tek yüzeye döner
    float K = 26.;
    float fr = 196. - (r - 85.75) * (r - 85.75);
    float w0 = exp(clamp(fr / K, -30., 30.)), W = w0;
    vec2 G = w0 * -2. * (r - 85.75) * dir;
    for (int i = 0; i < 7; i++) {
        float k = float(i), ph = t * (.42 + .07 * k) + k * 2.4;
        float da = k * .8976 + t * (.10 + .016 * k), out1 = .5 + .5 * sin(ph);
        float rad = 2.3 + 1.9 * fract(k * .618 + .3);
        vec2 c = (96.5 + (7.5 + rad) * out1) * vec2(cos(da), sin(da)), d = p - c;
        float wi = exp(clamp((rad * rad - dot(d, d)) / 7., -30., 30.));
        W += wi; G += wi * -2. * d;
    }
    float F = K * log(W);
    G /= W;
    float pxF = max(length(G) * px, .5);
    float m = smoothstep(-pxF, pxF, F);
    float shadow = .34 * exp(-sq((r - 100.5) / 4.)) * step(99., r);
    if (m <= 0.) return vec4(0., 0., 0., shadow);
    float h = sqrt(max(F, .4)), e = 1.1;
    float h0 = liquidH(p, t);
    vec2 g = vec2(liquidH(p + vec2(e, 0.), t) - h0, liquidH(p + vec2(0., e), t) - h0) / e;
    vec3 N = normalize(vec3(-G * .5 - g * h * 5.5, h));
    vec3 R = 2. * N.z * N - vec3(0., 0., 1.);
    // Krom: soğuk tonlu ayna; çok hafif renk ayrışması kenarları canlı tutar
    vec3 col = studio(R, t);
    col.r = studio(normalize(R + vec3(.012, .012, 0.)), t).r;
    col *= mix(vec3(.90, .935, 1.), vec3(1.05), pow(1. - N.z, 3.));
    col *= .62 + .38 * smoothstep(0., 7., h);
    col = 1. - exp(-col * 1.45);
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
