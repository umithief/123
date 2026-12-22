// İmza serisi profil çerçeveleri: GPU'da (WebGL) piksel piksel hesaplanan ışık ve malzeme efektleri.
// Sayfadaki tüm çerçeveler tek bir paylaşılan WebGL bağlamıyla çizilir ve her biri kendi 2D canvas'ına
// kopyalanır; böylece tarayıcının WebGL bağlam sınırına takılmadan istenen kadar çerçeve kullanılabilir.
// Koordinatlar premiumFrames ile aynıdır: merkez (0,0), avatar yarıçapı 71, çerçeve bandı 72..100,
// canvas ±130 birimi kaplar (taşan parıltı ve parçacıklar için).

import { driveFrame, readAccent, RGB } from './premiumFrames';

export type ShaderFrameId = 'liquid-chrome' | 'iridium' | 'carbon' | 'nitro' | 'burnout' | 'hyperspeed';

export const SHADER_FRAME_IDS: ShaderFrameId[] = ['liquid-chrome', 'iridium', 'carbon', 'nitro', 'burnout', 'hyperspeed'];

// --- GLSL ---

const COMMON = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 u_res;
uniform float u_time;
uniform vec3 u_accent;
uniform vec4 u_params;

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

// frame() önceden çarpılmış (premultiplied) renk döndürür
vec4 frame(vec2 p, float r, float a, float px);

void main() {
    vec2 p = (gl_FragCoord.xy - .5 * u_res) / u_res.x * 260.;
    float px = 260. / u_res.x;
    float r = length(p);
    vec4 c = frame(p, r, atan(p.y, p.x), px);
    // Hiçbir efekt profil fotoğrafının üzerine çizilmez
    c *= smoothstep(71. - px, 71. + px, r);
    c = clamp(c, 0., 1.);
    c.a = max(c.a, maxc(c.rgb));
    gl_FragColor = c;
}
`;

// 1) SIVI KROM — akışkan krom bir tüp; kenarından damlalar kopup yeniden emilir, yüzeyindeki dalgalar stüdyoyu büker
const LIQUID_CHROME = `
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
`;

// 2) İRİDYUM VİZÖR — gerçek ince film girişimi (kalınlık ve bakış açısına göre dalga boyu), sim boyalı kabuk, metal bilezikler
const IRIDIUM = `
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
`;

// 3) KARBON — 2/2 dimi dokuma: her lif demeti kendi eğriliğiyle ışığı ayrı yakalar; derin vernik, eloksal ve tırtıllı bilezikler
const CARBON = `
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
`;

// 4) NİTRO — ısıyla morarmış titanyum halkada 24 torna işi meme; jetlerde duran şok düğümleri (mach elmasları),
//    gaz verildikçe uzayan alev ve geri tepme patlaması. Koyu duman halesi açık zeminde de ateşi okutur.
const NITRO = `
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
`;

// 5) BURNOUT — kızgın lastikten kopan, girdap gibi dönen ve dışarı taşan duman; içinde savrulan kor parçacıkları
const BURNOUT = `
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
`;

// 6) HİPER HIZ — avatarın kenarından dışarı fırlayan ışık çizgileri, renk ayrışması, dışa akan tünel halkaları
//    ve periyodik boost şok dalgası. u_params.x: biriken yol (boost'ta hızlanır), .y: boost şiddeti, .z: şok evresi
const HYPERSPEED = `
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
`;

// --- FRAME DEFINITIONS ---

interface ShaderState { t: number; accent: RGB; params: [number, number, number, number] }

interface ShaderDef {
    source: string;
    advance?: (s: ShaderState, dt: number) => void;
}

const HYPER_CYCLE = 5;

const DEFS: Record<ShaderFrameId, ShaderDef> = {
    'liquid-chrome': { source: LIQUID_CHROME },
    'iridium': { source: IRIDIUM },
    'carbon': { source: CARBON },
    'nitro': { source: NITRO },
    'burnout': { source: BURNOUT },
    'hyperspeed': {
        source: HYPERSPEED,
        advance: (s, dt) => {
            const c = s.t % HYPER_CYCLE;
            const ss = (e0: number, e1: number, x: number) => { const k = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
            const boost = ss(2.6, 3, c) * (1 - ss(3.6, 4.6, c));
            s.params[0] += dt * (1 + 3 * boost);
            s.params[1] = boost;
            s.params[2] = (c - 2.75) / 0.9;
        },
    },
};

// --- SHARED WEBGL RENDERER ---

interface ProgramInfo {
    program: WebGLProgram;
    res: WebGLUniformLocation | null;
    time: WebGLUniformLocation | null;
    accent: WebGLUniformLocation | null;
    params: WebGLUniformLocation | null;
}

interface Renderer {
    canvas: HTMLCanvasElement;
    gl: WebGLRenderingContext;
    programs: Partial<Record<ShaderFrameId, ProgramInfo | null>>;
    /** Çerçeve başına ölçülen GPU maliyeti: milyon piksel başına ms */
    cost: Partial<Record<ShaderFrameId, number>>;
}

const VERTEX = 'attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0., 1.); }';

let renderer: Renderer | null | undefined;

const getRenderer = (): Renderer | null => {
    if (renderer !== undefined) return renderer;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', {
        alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
        preserveDrawingBuffer: false, powerPreference: 'low-power',
    }) as WebGLRenderingContext | null;
    if (!gl) return (renderer = null);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.disable(gl.BLEND);
    // Bağlam kaybolursa bir sonraki karede yeniden kurulur
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); renderer = undefined; });
    return (renderer = { canvas, gl, programs: {}, cost: {} });
};

const compile = (gl: WebGLRenderingContext, type: number, source: string) => {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('[ProfileFrame] shader derlenemedi:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
    }
    return shader;
};

const getProgram = (r: Renderer, id: ShaderFrameId): ProgramInfo | null => {
    if (r.programs[id] !== undefined) return r.programs[id] ?? null;
    const { gl } = r;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl, gl.FRAGMENT_SHADER, COMMON + DEFS[id].source);
    const program = vs && fs ? gl.createProgram() : null;
    if (!program || !vs || !fs) return (r.programs[id] = null);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.warn('[ProfileFrame] shader bağlanamadı:', gl.getProgramInfoLog(program));
        return (r.programs[id] = null);
    }
    return (r.programs[id] = {
        program,
        res: gl.getUniformLocation(program, 'u_res'),
        time: gl.getUniformLocation(program, 'u_time'),
        accent: gl.getUniformLocation(program, 'u_accent'),
        params: gl.getUniformLocation(program, 'u_params'),
    });
};

// Çerçeveyi paylaşılan WebGL canvas'ının sol alt köşesine çizer
const renderShader = (r: Renderer, id: ShaderFrameId, size: number, s: ShaderState): boolean => {
    const info = getProgram(r, id);
    if (!info) return false;
    const { gl, canvas } = r;
    if (canvas.width < size || canvas.height < size) {
        canvas.width = Math.max(canvas.width, size);
        canvas.height = Math.max(canvas.height, size);
    }
    gl.viewport(0, 0, size, size);
    gl.useProgram(info.program);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(info.res, size, size);
    gl.uniform1f(info.time, s.t);
    gl.uniform3f(info.accent, s.accent[0] / 255, s.accent[1] / 255, s.accent[2] / 255);
    gl.uniform4f(info.params, s.params[0], s.params[1], s.params[2], s.params[3]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !gl.isContextLost();
};

// Çözünürlük: hızlı ekran kartında cihazın gerçek piksel yoğunluğu (en çok 1024), yavaşta 120 fps bütçesine sığan en büyük boy
const MAX_SIZE = 1024;
const GPU_BUDGET = 2.6;
const pickSize = (canvas: HTMLCanvasElement, cost: number | undefined) => {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth;
    const full = Math.min(MAX_SIZE, Math.round(w * Math.min(dpr, 3)));
    const safe = Math.min(560, Math.round(w * Math.min(dpr, 1.75)));
    if (cost === undefined) return safe;
    return Math.max(Math.min(safe, full), Math.min(full, Math.round(Math.sqrt(GPU_BUDGET / Math.max(cost, 0.01)) * 1000 / 16) * 16));
};

// Çizimi bitirmeye zorlayıp gerçek GPU süresini ölçer (yalnızca ilk birkaç karede; en iyi sonuç geçerlidir)
const probe = new Uint8Array(4);
const measure = (r: Renderer, id: ShaderFrameId, size: number, s: ShaderState) => {
    const { gl } = r;
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
    const t0 = performance.now();
    renderShader(r, id, size, s);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, probe);
    const ms = (performance.now() - t0) / (size * size / 1e6);
    r.cost[id] = Math.min(r.cost[id] ?? Infinity, ms);
};

// WebGL yoksa: tema renginde sade bir halka
const drawFallback = (ctx: CanvasRenderingContext2D, size: number, accent: RGB) => {
    const k = size / 260;
    ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
    const g = ctx.createLinearGradient(-100, -100, 100, 100);
    g.addColorStop(0, `rgb(${accent.join(',')})`);
    g.addColorStop(1, '#111');
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, Math.PI * 2);
    ctx.arc(0, 0, 71.5, 0, Math.PI * 2, true);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
};

export const mountShaderFrame = (canvas: HTMLCanvasElement, id: ShaderFrameId): (() => void) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const def = DEFS[id];
    const state: ShaderState = { t: 0, accent: readAccent(canvas, ctx), params: [0, 0, -1, 0] };
    let frames = 0, probes = 0;

    const draw = () => {
        const r = getRenderer();
        const size = pickSize(canvas, probes >= 4 ? r?.cost[id] : undefined);
        if (!size) return;
        if (canvas.width !== size || canvas.height !== size) { canvas.width = size; canvas.height = size; }
        ctx.clearRect(0, 0, size, size);
        if (r && probes < 4) { if (probes > 0) measure(r, id, size, state); probes++; }
        if (!r || !renderShader(r, id, size, state)) {
            drawFallback(ctx, size, state.accent);
            return;
        }
        ctx.drawImage(r.canvas, 0, r.canvas.height - size, size, size, 0, 0, size, size);
    };

    const advance = (dt: number) => {
        state.t += dt;
        def.advance?.(state, dt);
    };

    return driveFrame(canvas, {
        tick: dt => {
            if (frames++ % 45 === 0) state.accent = readAccent(canvas, ctx);
            advance(dt);
            draw();
        },
        still: () => {
            if (state.t === 0) for (let i = 0; i < 100; i++) advance(1 / 30);
            state.accent = readAccent(canvas, ctx);
            draw();
        },
    });
};
