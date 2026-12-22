#version 460 core
#include <flutter/runtime_effect.glsl>

// İRİDYUM VİZÖR — gerçek ince film girişimi (kalınlık ve bakış açısına göre dalga boyu), sim boyalı kabuk, metal bilezikler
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

// İnce film: yol farkı 2·n·d·cos; kırmızı/yeşil/mavi dalga boylarında girişim
vec3 film(float d, float cosT) {
    float c = sqrt(1. - (1. - cosT * cosT) / 2.1);
    vec3 ph = 4. * PI * 1.45 * d * c / vec3(640., 540., 452.);
    return .5 - .5 * cos(ph);
}

vec4 frame(vec2 p, float r, float a, float px) {
    float m = band(r, 71.5, 100., px);
    float shadow = .3 * exp(-sq((r - 100.5) / 3.6)) * step(99.5, r);
    if (m <= 0.) return vec4(0., 0., 0., shadow);
    float t = u_time;
    vec2 dir = p / r;

    // Vizör camı: kubbeli ayna, üstünde yağ gibi ağır akan kaplama
    float s = clamp((r - 82.4) / 9.0, -1., 1.);
    vec2 q = rot(t * .06) * p;
    float n1 = noise3(vec3(q * .021, t * .13)), n2 = noise3(vec3(q * .047 + n1 * 1.8, t * .19));
    float bend = s * (.62 + .30 * s * s);
    vec3 N = normalize(vec3(dir * bend + (vec2(n2, n1) - .5) * .05, sqrt(max(1. - bend * bend, .06))));
    vec3 R = 2. * N.z * N - vec3(0., 0., 1.);
    float d = 146. + 62. * smoothstep(.2, .8, n1) + 34. * n2 + 13. * sin(a * 2. + t * .35) - 10. * s;
    vec3 fc = film(d, N.z);
    fc = mix(fc, vec3(1.), .05);
    vec3 env = studio(R, t);
    vec3 col = env * (fc * 1.2 + .05) + fc * (.10 + .20 * fc) * (.55 + .45 * N.z);
    col += vec3(1.) * pow(env.g * .30, 3.) * .5;
    col *= smoothstep(1.02, .80, abs(s)) * .65 + .35;

    // Fitil: kauçuk conta, iki yanında ince ışık
    col = mix(col, vec3(.012) + vec3(.10) * pow(max(dot(dir, vec2(-.45, .85)), 0.), 3.), band(r, 91.2, 92.7, px));

    // Kabuk: tema renginde sim boya + vernik
    float s2 = (r - 96.0) / 3.3;
    vec3 Np = vec3(dir * clamp(s2, -1., 1.) * .8, 1.);
    vec2 fl = floor(p * 1.55);
    float fk = hash12(fl), tw = .5 + .5 * sin(t * 1.6 + fk * 40.);
    vec3 flake = vec3(1.) * step(.80, fk) * pow(max(dot(normalize(Np + vec3(hash12(fl + 3.) - .5, hash12(fl + 9.) - .5, 0.) * .9), normalize(vec3(-.3, .7, .75))), 0.), 14.) * (.5 + .9 * tw);
    vec3 paint = u_accent * u_accent * (.30 + .55 * smoothstep(-1., 1., dir.y * s2 + .4)) + mix(u_accent, vec3(1.), .5) * flake * .55 * (1. - smoothstep(.8, 1.6, px));
    paint += studio(normalize(vec3(2. * dir * clamp(s2, -1., 1.) * .62, .9)), t) * .20;
    col = mix(col, paint, band(r, 92.7, 99.2, px));
    // Metal bilezikler: iç kenar, conta kenarı, dış kenar
    vec3 steel = vec3(.93, .95, 1.);
    col = mix(col, tube(dir, r - 72.6, 1.1, steel, t, px), band(r, 71.5, 73.7, px));
    col = mix(col, tube(dir, r - 93.1, .55, steel, t, px), band(r, 92.55, 93.65, px));
    col = mix(col, tube(dir, r - 99.3, .75, steel, t, px), band(r, 98.55, 100.05, px));
    col = 1. - exp(-col * 1.5);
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
