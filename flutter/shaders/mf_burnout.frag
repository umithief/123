#version 460 core
#include <flutter/runtime_effect.glsl>

// BURNOUT — kızgın lastikten kopan, girdap gibi dönen ve dışarı taşan duman; içinde savrulan kor parçacıkları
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

float fbm3(vec3 p, int oct) {
    float s = 0., a = .5;
    for (int i = 0; i < 6; i++) {
        if (i >= oct) break;
        s += a * noise3(p);
        p = p * 2.03 + vec3(1.7, 9.2, 3.1);
        a *= .5;
    }
    return s;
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

float smoke(vec2 p, float r, float t) {
    vec2 dir = p / r;
    vec2 q = rot(t * 1.3 * 80. / r) * p;
    vec2 w = vec2(fbm3(vec3(q * .024, t * .14), 3), fbm3(vec3(q * .024 + 5.2, t * .14), 3));
    return fbm3(vec3(q * .03 + w * 2.4 - dir * t * .55, t * .22), 5);
}

vec4 frame(vec2 p, float r, float a, float px) {
    float t = u_time;
    vec2 dir = p / r;
    vec4 P = vec4(0.);

    if (r > 76. && r < 130.) {
        float d = smoke(p, r, t);
        float dl = smoke(p - normalize(vec2(-.55, .83)) * 5., r, t);
        float env = smoothstep(76., 86., r) * (1. - smoothstep(98., 127., r + (d - .5) * 34.));
        float dens = smoothstep(.32, .72, d) * env;
        float lit = clamp(.55 + (dl - d) * 4.5, 0., 1.);
        vec3 sc = mix(vec3(.16, .16, .19), vec3(.9, .9, .93), lit);
        float heat = smoothstep(96., 80., r);
        sc += u_accent * heat * (.35 + .4 * (1. - lit));
        float alpha = dens * .94;
        P = vec4(sc * alpha, alpha);
    }

    // Kor parçacıkları: logaritmik spiral boyunca dışarı savrulur
    float ember = 0.;
    for (int l = 0; l < 2; l++) {
        float fl = float(l);
        float NA = 36. + fl * 24.;
        vec2 sp = vec2((a / TAU + .5) * NA, log(max(r, 1.)) * (14. + fl * 8.) - t * (1.3 + fl * .6));
        sp.x += sp.y * .35;
        vec2 id = floor(sp);
        id.x = mod(id.x, NA);
        vec2 f = fract(sp) - .5;
        vec2 o = vec2(hash12(id + fl * 7.), hash12(id + 13. + fl * 7.)) - .5;
        float rnd = hash12(id * 1.7 + 3. + fl);
        float dist = length((f - o * .6) * vec2(1., .65));
        ember += step(.8, rnd) * smoothstep(.14, 0., dist) * (.6 + .4 * sin(t * 11. + rnd * 40.));
    }
    ember *= smoothstep(82., 92., r) * (1. - smoothstep(108., 128., r));
    vec3 E = vec3(1., .55, .15) * ember * 1.8;
    P.rgb = P.rgb * (1. - maxc(E)) + E;
    P.a = max(P.a, maxc(E));

    // Lastik: slick yanak, dönüşten bulanık desen, sürtünmeden akkorlaşan omuz; içte cilalı jant kenarı
    float tire = band(r, 71.5, 82.2, px);
    float s = clamp((r - 77.8) / 4.6, -1., 1.) * .97;
    vec3 Nt = vec3(dir * s, sqrt(1. - s * s));
    float blur = .5 + .5 * sin(a * 48. + t * 34.), run = .5 + .5 * sin(a * 3. - t * 9.);
    vec3 tc = vec3(.012, .012, .014) + studio(2. * Nt.z * Nt - vec3(0., 0., 1.), t) * (.055 + .05 * blur);
    float groove = box(r - 75.6, .22, .16) + box(r - 77.4, .22, .16);
    tc *= 1. - .8 * clamp(groove, 0., 1.);
    float hot = smoothstep(77.2, 81.6, r);
    tc += (mix(vec3(1., .16, .03), u_accent * u_accent, .25) * hot * hot * (.85 + .55 * run) + vec3(1., .75, .4) * pow(hot, 7.) * (.35 + .5 * run)) * (.75 + .25 * blur);
    tc = mix(tc, tube(dir, r - 72.75, 1.25, vec3(.95, .96, 1.), t, px), band(r, 71.5, 74., px));
    tc = 1. - exp(-tc * 1.4);
    P = mix(P, vec4(tc, 1.), tire);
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
