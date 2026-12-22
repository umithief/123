#version 460 core
#include <flutter/runtime_effect.glsl>

// NİTRO — ısıyla morarmış titanyum halkada 24 torna işi meme; jetlerde duran şok düğümleri (mach elmasları),
//    gaz verildikçe uzayan alev ve geri tepme patlaması. Koyu duman halesi açık zeminde de ateşi okutur.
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

// Titanyumun ısı renkleri: saman sarısı, bronz, mor, lacivert, buz mavisi
vec3 temper(float x) {
    x = clamp(x, 0., 1.) * 4.;
    vec3 c = mix(vec3(.96, .84, .52), vec3(.88, .50, .22), smoothstep(0., 1., x));
    c = mix(c, vec3(.58, .20, .52), smoothstep(1., 2., x));
    c = mix(c, vec3(.16, .26, .78), smoothstep(2., 3., x));
    return mix(c, vec3(.52, .80, .96), smoothstep(3., 4., x));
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

vec3 fireRamp(float x) {
    vec3 c = mix(vec3(.42, .02, .01), mix(u_accent * u_accent, vec3(1., .30, .03), .5), smoothstep(.0, .5, x));
    c = mix(c, vec3(1., .66, .20), smoothstep(.42, .8, x));
    return mix(c, vec3(1., .95, .82), smoothstep(.75, 1.25, x));
}

vec4 frame(vec2 p, float r, float a, float px) {
    float t = u_time;
    float cyc = mod(t, 6.);
    float thr = .3 + .7 * smoothstep(.8, 2.1, cyc) * (1. - smoothstep(4.5, 5.1, cyc));
    float pop = exp(-sq((cyc - 5.25) * 8.));
    vec2 dir = p / r;

    float smokeN = fbm3(vec3(dir * 3., r * .05 - t * .5), 3);
    float back = band(r, 71.5, 91.5, px);
    float halo = smoothstep(127., 92., r + (smokeN - .5) * 16.) * step(90.5, r) * .80;
    float bA = max(back, halo);
    vec4 P = vec4(vec3(.03, .024, .032) * bA, bA);

    float NJ = 24.;
    float ja = (a / TAU + .5) * NJ;
    float jid = floor(ja);
    float jf = fract(ja) - .5;
    float q = r - 86.;
    float jr = hash12(vec2(jid, 3.1));
    float turb = fbm3(vec3(dir * 5., q * .07 - t * (1.6 + 2.4 * thr)), 4);
    float lat = jf * TAU * r / NJ + (turb - .5) * max(q, 0.) * .42;
    float len = (11. + 25. * thr) * (.8 + .4 * jr);
    float width = 3.2 + max(q, 0.) * .13;
    float body = exp(-sq(lat / width)) * smoothstep(-1., 1.5, q);
    float temp = body * exp(-max(q, 0.) / len) * (.6 + .8 * turb) * (.65 + .55 * thr);
    vec3 fire = fireRamp(temp * 1.15) * temp * 1.55;
    float haze = exp(-max(q, 0.) / (len * .8)) * smoothstep(-1., 3., q) * turb * (.3 + .3 * thr);
    fire += vec3(.9, .16, .03) * haze * .30;
    vec3 core = vec3(.22, .48, 1.) * exp(-sq(lat / (width * .6))) * smoothstep(-1., 1.5, q) * exp(-max(q, 0.) / (5. + 9. * thr)) * (.7 + .9 * thr);

    float spacing = 7. + 2.5 * thr;
    float k = q / spacing;
    float node = floor(k + .5);
    float kd = (k - node) * spacing;
    float dshape = abs(kd) * .85 + abs(jf * TAU * r / NJ) * 1.6;
    float diamonds = exp(-dshape * dshape * .45) * step(.5, k) * exp(-node * (1. - .6 * thr)) * (.4 + thr) * (.92 + .08 * sin(t * 47. + jid * 3.));

    vec3 E = fire + core + vec3(.75, .88, 1.) * diamonds * 3.2
           + vec3(1., .78, .45) * pop * smoothstep(-2., 2., q) * exp(-max(q, 0.) / 26.) * 1.6;
    E = 1. - exp(-E * 1.3);
    E *= 1. - smoothstep(118., 129., r);
    P.rgb = P.rgb * (1. - maxc(E)) + E;
    P.a = max(P.a, maxc(E));

    // Isı kalkanı: memelerin arkasındaki oluklu koyu çelik, ateşle içeriden aydınlanır
    float x = jf * TAU * r / NJ, plate = band(r, 78.8, 90.2, px);
    float rib = .5 + .5 * cos(x * 2.6);
    vec3 pl = vec3(.055, .058, .068) * (.35 + .65 * rib) * (.6 + .8 * smoothstep(-.4, 1., dir.y));
    pl += vec3(1., .34, .07) * exp(-x * x * .020) * smoothstep(82., 90.5, r) * (.10 + .42 * thr + .5 * pop);
    pl = mix(pl, tube(dir, r - 90., .7, vec3(.75, .70, .72), t, px), band(r, 89.3, 90.7, px));
    P = mix(P, vec4(1. - exp(-pl * 1.5), 1.), plate);

    // Meme: konik ağızlı torna parça; ağzı akkor
    float bh = r - 78.6, hw = 3.3 + bh * .20 + 1.1 * smoothstep(7.2, 8.6, bh);
    float bell = band(x, -hw, hw, px) * band(r, 78.6, 87.4, px);
    float bs = clamp(x / hw, -1., 1.) * .95;
    vec2 tg = vec2(-dir.y, dir.x);
    vec3 Nb = normalize(vec3(tg * bs + dir * .22, sqrt(1. - bs * bs)));
    vec3 heat = temper(1. - bh / 8.5);
    vec3 bc = studio(2. * Nb.z * Nb - vec3(0., 0., 1.), t) * mix(vec3(.90, .87, .85), heat, .75);
    bc *= .55 + .45 * smoothstep(.0, .25, abs(fract(bh * .5) - .5));
    bc += vec3(1., .42, .10) * smoothstep(5.5, 8.8, bh) * (.35 + 1.3 * thr + 1.5 * pop);
    bc = mix(bc, vec3(1., .86, .62) * (.8 + 1.6 * thr), band(r, 86.7, 87.4, px) * band(x, -hw + .7, hw - .7, px));
    P = mix(P, vec4(1. - exp(-bc * 1.4), 1.), bell);

    // Manifold: yanık titanyum boru, memeler arasında cıvatalar
    float nozzle = band(r, 71.5, 79.2, px);
    vec3 ti = temper((r - 71.5) / 9.5 + .07 * sin(a * 3. + t * .3) + .08);
    vec3 nz = tube(dir, r - 75.35, 3.85, mix(vec3(.92, .90, .88), ti, .82), t, px);
    nz += vec3(1., .35, .08) * smoothstep(76.5, 79.2, r) * (.12 + .5 * thr + pop);
    vec2 bp = vec2((fract(ja + .5) - .5) * TAU * r / NJ, r - 75.4);
    float bd = length(bp), bolt = 1. - smoothstep(1.55 - px, 1.55 + px, bd);
    vec3 Nh = vec3((tg * bp.x + dir * bp.y) * .52, 1.);
    vec3 bo = studio(normalize(2. * normalize(Nh).z * normalize(Nh) - vec3(0., 0., 1.)), t) * smoothstep(.45, .75, bd) + vec3(.03);
    nz *= 1. - .6 * (1. - smoothstep(1.5, 2.3, bd));
    nz = mix(nz, bo, bolt);
    nz = 1. - exp(-nz * 1.4);
    P = mix(P, vec4(nz, 1.), nozzle);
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
