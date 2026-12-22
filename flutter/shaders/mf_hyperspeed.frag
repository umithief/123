#version 460 core
#include <flutter/runtime_effect.glsl>

// HİPER HIZ — avatarın kenarından dışarı fırlayan ışık çizgileri, renk ayrışması, dışa akan tünel halkaları
//    ve periyodik boost şok dalgası. u_params.x: biriken yol (boost'ta hızlanır), .y: boost şiddeti, .z: şok evresi
// Koordinatlar: merkez (0,0), avatar yarıçapı 71, çerçeve bandı 72..100, çizim alanı ±130; y yukarı.

precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_accent;
uniform vec4 u_params;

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

// Bir ışık izi katmanı: parlak uç, arkasında üstel sönen kuyruk; ölçek perspektifle büyür
vec2 streaks(float r, float a, float travel, float boost, float N, float seed, float wK, float px) {
    float x = (a / TAU + .5) * N, id = floor(x), fx = fract(x) - .5;
    float h1 = hash12(vec2(id, 1. + seed)), h2 = hash12(vec2(id, 2. + seed)), h3 = hash12(vec2(id, 3. + seed));
    float ph = fract(travel * (.22 + .42 * h1) + h2), z = ph * ph;
    float head = 73. + 56. * z, d = head - r;
    float L = (3. + 26. * ph) * (.55 + .9 * h3) * (1. + 1.7 * boost);
    float along = exp(-max(d, 0.) / L * 2.6) * (1. - smoothstep(-1.1 - 1.2 * ph, .5, -d));
    float w = max((.22 + .62 * ph) * wK * (1. - .55 * clamp(d / L, 0., 1.)), px * .55);
    float lx = (fx - (h1 - .5) * .5) * TAU * r / N;
    float core = exp(-lx * lx / (w * w)), life = smoothstep(0., .12, ph) * (1. - smoothstep(.86, 1., ph)) * step(.22, h3);
    float spark = exp(-(d * d * .25 + lx * lx) / (w * w * 1.9 + .3));
    return vec2(core * along * (.35 + 1.5 * ph), spark * ph) * life;
}

vec4 frame(vec2 p, float r, float a, float px) {
    float travel = u_params.x, boost = u_params.y, shock = u_params.z, t = u_time;
    vec2 dir = p / r;
    float base = band(r, 71.5, 100., px);
    float halo = smoothstep(126., 97., r) * step(99.5, r) * .86;
    float bA = max(base, halo);

    // Tünel: derin lacivert-mor, içinden akan bulutsu ve halka dalgaları
    float lr = log(r);
    float neb = noise3(vec3(dir * 2.6, lr * 7. - travel * 1.1)) * .65 + noise3(vec3(dir * 6.5, lr * 16. - travel * 2.2)) * .35;
    vec3 bg = mix(vec3(.010, .014, .045), vec3(.055, .022, .12), smoothstep(74., 104., r));
    bg += (vec3(.06, .13, .55) * smoothstep(.42, .85, neb) + u_accent * u_accent * .45 * smoothstep(.55, .95, neb)) * (.55 + .8 * boost);
    float rings = pow(.5 + .5 * sin(lr * 58. - travel * 9.), 14.) * smoothstep(73., 88., r) * (1. - smoothstep(106., 124., r));
    bg += (u_accent * .5 + vec3(.12, .2, .6)) * rings * (.16 + .34 * boost);
    vec4 P = vec4(bg * bA, bA);

    // Üç derinlik: ince uzak yıldızlar, ana izler, kalın yakın izler; uçlar beyaz-mavi, kuyruklar tema renginde
    vec2 s1 = streaks(r, a, travel * .75, boost, 210., 4., .55, px);
    vec2 s2 = streaks(r, a, travel, boost, 116., 0., 1., px);
    vec2 s3 = streaks(r, a, travel * 1.25, boost, 46., 9., 1.75, px);
    vec3 hot = vec3(.86, .93, 1.), tail = u_accent * u_accent * 1.25 + .03;
    vec3 E = mix(vec3(.45, .62, 1.), hot, .4) * s1.x * .8 + mix(tail, hot, clamp(s2.x * .62, 0., 1.)) * s2.x * (1.5 + 1.1 * boost)
           + mix(tail, hot, clamp(s3.x * .40, 0., .9)) * s3.x * (.95 + .8 * boost);
    E += hot * (s1.y * .6 + s2.y * 1.5 + s3.y * 1.1);
    // Boost'ta kenarlarda mor-kırmızı renk ayrışması
    E += vec3(.55, .05, .35) * streaks(r * (1. - .010 - .02 * boost), a, travel, boost, 116., 0., 1.4, px).x * (.25 + .5 * boost);

    if (shock >= 0. && shock < 1.) {
        float sr = 78. + 52. * (1. - (1. - shock) * (1. - shock)), k = (r - sr) / (1. + 3.4 * shock);
        E += mix(vec3(.8, .9, 1.), u_accent, .45) * (exp(-k * k) + .35 * exp(-max(sr - r, 0.) * .16) * step(r, sr)) * (1. - shock) * 1.3;
    }

    // Portal: cilalı titanyum çember ve içinden sızan ışık
    float g = max(r - 74.8, 0.);
    E += (mix(u_accent, vec3(1.), .25) * exp(-g * .42) + u_accent * .5 * exp(-g * .11)) * (.55 + 1.25 * boost) * step(74., r);
    E = 1. - exp(-E * 1.25);
    E *= 1. - smoothstep(117., 129.5, r);
    P.rgb = P.rgb * (1. - maxc(E)) + E;
    P.a = max(P.a, maxc(E));
    float rim = band(r, 71.5, 75., px);
    if (rim > 0.) {
        vec3 rc = tube(dir, r - 73.25, 1.75, vec3(.93, .95, 1.), t, px) + u_accent * smoothstep(73.6, 75., r) * (.5 + 1.2 * boost);
        P = mix(P, vec4(1. - exp(-rc * 1.4), 1.), rim);
    }
    return P;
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
