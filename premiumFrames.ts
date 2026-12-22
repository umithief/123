// Ultra premium profil çerçeveleri için canvas tabanlı hareket motoru.
// React'ten bağımsızdır: mountPremiumFrame(canvas, id) çağrılır, dönen fonksiyon temizler.
// Koordinat sistemi SVG çerçevelerle aynıdır: merkez (0,0), avatar yarıçapı 71, çerçeve bandı 72..100.
// Canvas, çerçeve kutusunun %130'unu kaplar; 100..130 arası parlama ve parçacık taşması içindir.

export type PremiumFrameId =
    | 'apex' | 'redline' | 'wind-tunnel' | 'night-road' | 'volt' | 'gold'
    | 'sparks' | 'hud' | 'pulse' | 'kustom' | 'podium' | 'telemetry'
    | 'convoy' | 'storyteller' | 'kilometre' | 'founder' | 'atlas' | 'sovereign';

export const PREMIUM_FRAME_IDS: PremiumFrameId[] = [
    'apex', 'redline', 'wind-tunnel', 'night-road', 'volt', 'gold',
    'sparks', 'hud', 'pulse', 'kustom', 'podium', 'telemetry',
    'convoy', 'storyteller', 'kilometre', 'founder', 'atlas', 'sovereign',
];

import {
    drawBody, sweepBody, reveal, drawBike, image, allReady, cachedLayer, drawLayer, drawFit, lightTint, multiplied, softGlow, glint4, tintOver, spinner, drawSpin, sprite,
} from './blenderCore';
import { UP } from './blenderBoxes';

const FULL = [-130, -130, 260, 260];

export type RGB = [number, number, number];

export interface Env {
    ctx: CanvasRenderingContext2D;
    t: number;
    dt: number;
    accent: RGB;
    rnd: () => number;
    level: number; // canvas'ın data-level niteliği; ilerleme gösteren çerçeveler kullanır (ör. katılan arkadaş sayısı)
    data: DOMStringMap; // canvas'ın data-* nitelikleri, canlı okunur (ör. rozet motifi, ilerleme, kutlama anahtarı)
}

export interface FrameDef<S> {
    init: (env: Env) => S;
    step: (s: S, env: Env) => void;
    draw: (s: S, env: Env) => void;
}

// --- HELPERS ---

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a)})`;
export const mix = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export const WHITE: RGB = [255, 255, 255];
const RED: RGB = [255, 59, 48];

export const mulberry32 = (seed: number) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};

const annulus = (ctx: CanvasRenderingContext2D, r0: number, r1: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, r1, 0, TAU);
    ctx.arc(0, 0, r0, 0, TAU, true);
};

export const bloom = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: RGB, a: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(mix(c, WHITE, 0.7), a));
    g.addColorStop(0.35, rgba(c, a * 0.55));
    g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
};

// ============================================================================
// 1) APEX — gece virajında uzun pozlama: stop ve far ışıkları eğik yörüngelerde iz bırakır
// ============================================================================

interface Comet { a: number; b: number; rot: number; prec: number; th: number; speed: number; color: RGB | 'accent'; len: number; w: number }

const apex: FrameDef<{ comets: Comet[] }> = {
    init: () => ({
        comets: [
            { a: 91.6, b: 80.4, rot: 20 * DEG, prec: 4 * DEG, th: 0, speed: 2.3, color: [255, 40, 40], len: 2.6, w: 3.4 },
            { a: 91.6, b: 80.4, rot: 20 * DEG, prec: 4 * DEG, th: Math.PI, speed: 2.3, color: [255, 40, 40], len: 1.8, w: 2.6 },
            { a: 91, b: 80, rot: 140 * DEG, prec: -3 * DEG, th: 1, speed: -3.1, color: [255, 240, 205], len: 3.1, w: 3.2 },
            { a: 90, b: 82, rot: 260 * DEG, prec: 5 * DEG, th: 4, speed: 1.7, color: 'accent', len: 2.4, w: 3.6 },
        ],
    }),
    step: (s, { dt }) => {
        // Yakın tarafta (alt yarı) hızlanır: derinlik hissi
        for (const c of s.comets) c.th += c.speed * (1 + 0.35 * Math.sin(c.th)) * dt;
    },
    draw: (s, { ctx, t, accent }) => {
        if (!drawBody(s, ctx, 'ap', accent, { keep: 0.12 })) return;
        ctx.save();
        annulus(ctx, 77.6, 94.2);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const N = 44;
        for (const c of s.comets) {
            const col = c.color === 'accent' ? accent : c.color;
            const rot = c.rot + c.prec * t;
            const cr = Math.cos(rot), sr = Math.sin(rot);
            const pt = (th: number): [number, number] => {
                const x = c.a * Math.cos(th), y = c.b * Math.sin(th);
                return [x * cr - y * sr, x * sr + y * cr];
            };
            // Yörüngenin soluk hayaleti
            ctx.strokeStyle = rgba(col, 0.16);
            ctx.lineWidth = 0.9;
            ctx.beginPath(); ctx.ellipse(0, 0, c.a, c.b, rot, 0, TAU); ctx.stroke();

            const dir = Math.sign(c.speed);
            let [px, py] = pt(c.th);
            for (let i = 1; i <= N; i++) {
                const k = i / N;
                const th = c.th - dir * c.len * k;
                const [x, y] = pt(th);
                const depth = 0.65 + 0.35 * Math.sin(th);
                const fade = (1 - k) * (1 - k);
                ctx.strokeStyle = rgba(col, fade * 0.16);
                ctx.lineWidth = c.w * 3.6 * depth * (1 - k * 0.6);
                ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
                ctx.strokeStyle = rgba(mix(col, WHITE, 0.35 * (1 - k)), fade);
                ctx.lineWidth = c.w * depth * (1 - k * 0.75);
                ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
                px = x; py = y;
            }
            const [hx, hy] = pt(c.th);
            bloom(ctx, hx, hy, 9 * (0.7 + 0.3 * Math.sin(c.th)), col, 0.95);
        }
        ctx.restore();
        sweepBody(ctx, 'ap', t + 1.5, 6.2);
    },
};

// ============================================================================
// 2) REDLINE — 1'den 6'ya vites büyüten devir göstergesi: şok dalgası, tepe iğnesi, kesici kıvılcımı
// ============================================================================

interface RedlineState {
    gear: number; rpm: number; phase: 'idle' | 'up' | 'limiter' | 'down'; timer: number; peak: number; flash: number;
    shocks: { age: number; strong: boolean }[];
    sparks: { x: number; y: number; vx: number; vy: number; life: number }[];
}

const UP_RATE = [0.95, 0.72, 0.56, 0.46, 0.39, 0.33];

const redline: FrameDef<RedlineState> = {
    init: () => ({ gear: 0, rpm: 0.24, phase: 'idle', timer: 0.6, peak: 0, flash: 0, shocks: [], sparks: [] }),
    step: (s, { dt, t, rnd }) => {
        if (s.phase === 'idle') {
            s.rpm = lerp(s.rpm, 0.24 + 0.015 * Math.sin(t * 9), 0.2);
            if ((s.timer -= dt) <= 0) { s.phase = 'up'; s.gear = 1; }
        } else if (s.phase === 'up') {
            s.rpm += UP_RATE[s.gear - 1] * dt;
            if (s.rpm >= 0.97) {
                if (s.gear < 6) {
                    s.gear++; s.rpm = 0.56 + 0.03 * s.gear; s.flash = 1;
                    s.shocks.push({ age: 0, strong: true });
                } else { s.phase = 'limiter'; s.timer = 1.5; }
            }
        } else if (s.phase === 'limiter') {
            s.rpm = 0.955 + 0.04 * Math.abs(Math.sin(t * 38));
            for (let i = 0; i < 2; i++) {
                const a = 45 * DEG + (rnd() - 0.5) * 0.3, v = 60 + rnd() * 80;
                s.sparks.push({ x: 99 * Math.cos(a), y: 99 * Math.sin(a), vx: v * Math.cos(a - 0.9), vy: v * Math.sin(a - 0.9), life: 0.25 + rnd() * 0.3 });
            }
            if ((s.timer -= dt) <= 0) s.phase = 'down';
        } else {
            s.rpm -= 0.55 * dt;
            if (s.rpm < 0.42 && s.gear > 1) { s.gear--; s.rpm = 0.63; s.shocks.push({ age: 0, strong: false }); }
            if (s.gear === 1 && s.rpm < 0.3) { s.phase = 'idle'; s.gear = 0; s.timer = 1.3; }
        }
        s.peak = Math.max(s.peak - 0.14 * dt, s.rpm);
        s.flash = Math.max(0, s.flash - dt * 3.2);
        for (const k of s.shocks) k.age += dt;
        s.shocks = s.shocks.filter(k => k.age < 0.7);
        for (const p of s.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; p.life -= dt; }
        s.sparks = s.sparks.filter(p => p.life > 0);
    },
    draw: (s, { ctx, t, accent }) => {
        const limiter = s.phase === 'limiter';
        if (!drawBody(s, ctx, 'rl', null)) return;
        const A0 = 135 * DEG, SW = 270 * DEG, on = image('rl_on'), split = A0 + SW * 0.833;
        sweepBody(ctx, 'rl', t + 1.2, 6.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const slice = (a: number, b: number) => { ctx.beginPath(); ctx.arc(0, 0, 131, a, b); ctx.arc(0, 0, 60, b, a, true); ctx.closePath(); ctx.clip(); };
        if (on) {
            // 54 ışık borusu: tema renginden kırmızıya; ibre yerine ışığın kendisi yükselir
            const bars = cachedLayer(s, 'bars', accent.join(','), ctx, g => {
                for (const [a, b, c] of [[A0 - 0.12, split, accent], [split, A0 + SW + 0.12, RED]] as [number, number, RGB][]) {
                    g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 131, a, b); g.closePath(); g.clip(); drawFit(g, lightTint('rl_on', on, c), UP.rl.on); g.restore();
                }
                softGlow(g, 5, 0.5);
            });
            const full = Math.floor(s.rpm * 54), part = s.rpm * 54 - full, at = (i: number) => A0 + (SW * i) / 54;
            ctx.save(); slice(A0 - 0.12, at(full)); drawLayer(ctx, bars, FULL);
            if (s.flash > 0.02) { ctx.globalAlpha = s.flash * 0.7; drawLayer(ctx, bars, FULL); }
            ctx.restore();
            if (part > 0.05 && full < 54) { ctx.save(); slice(at(full), at(full + 1)); ctx.globalAlpha = part; drawLayer(ctx, bars, FULL); ctx.restore(); }
        }
        if (limiter) { annulus(ctx, 73.5, 94.5); ctx.fillStyle = rgba(RED, 0.10 + 0.14 * Math.abs(Math.sin(t * 38))); ctx.fill(); }
        // Tepe çizgisi: ulaşılan en yüksek devirde asılı kalır, yavaşça düşer
        const pa = A0 + SW * clamp(s.peak), pc = Math.cos(pa), ps = Math.sin(pa);
        ctx.lineCap = 'round';
        for (const [w, al] of [[4, 0.25], [1.3, 1]]) { ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(75.5 * pc, 75.5 * ps); ctx.lineTo(93.5 * pc, 93.5 * ps); ctx.stroke(); }
        ctx.restore();

        // Vites göstergesi
        const pop = 1 + s.flash * 0.3, gc: RGB = s.gear === 0 ? [52, 230, 120] : limiter ? RED : [255, 255, 255];
        ctx.save();
        ctx.translate(0, 87.1); ctx.scale(pop, pop);
        ctx.font = 'italic 900 13.5px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = rgba(gc, 1);
        ctx.fillText(s.gear === 0 ? 'N' : String(s.gear), -0.5, 0.4);
        ctx.globalCompositeOperation = 'lighter'; bloom(ctx, 0, 0, 12, gc, 0.22 + 0.4 * s.flash);
        ctx.restore();

        // Vites şok dalgaları ve kesici kıvılcımları (çerçevenin dışına taşar)
        for (const k of s.shocks) {
            const q = k.age / 0.7;
            ctx.strokeStyle = rgba(accent, (1 - q) * (k.strong ? 0.7 : 0.3));
            ctx.lineWidth = (k.strong ? 2.6 : 1.4) * (1 - q) + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, 100 + 27 * (1 - (1 - q) * (1 - q)), 0, TAU); ctx.stroke();
        }
        ctx.lineWidth = 1.1;
        for (const p of s.sparks) {
            ctx.strokeStyle = rgba([255, 170, 40], clamp(p.life * 4));
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
        }
    },
};

// ============================================================================
// 3) RÜZGAR TÜNELİ — avatarın etrafından akan hava: silindir çevresinde potansiyel akış,
//    hıza göre renklenen akım çizgileri ve yüzeyde basınç haritası
// ============================================================================

const TRAIL = 44;
interface Streak { x: number; y: number; seed: number; n: number; head: number; px: Float32Array; py: Float32Array; ps: Float32Array }

const FLOW_R = 86, FLOW_U = 62;
const COOL: RGB = [86, 124, 170];

const flow = (x: number, y: number, t: number, seed: number): [number, number] => {
    const r2 = Math.max(x * x + y * y, FLOW_R * FLOW_R * 0.9);
    const k = (FLOW_R * FLOW_R) / (r2 * r2);
    let u = FLOW_U * (1 - k * (x * x - y * y));
    let v = -FLOW_U * 2 * k * x * y;
    if (x > 0) {
        // Arkadaki iz bölgesi: akış yavaşlar ve çalkalanır
        const wake = Math.exp(-(y / 38) * (y / 38)) * Math.min(1, x / 60);
        u *= 1 - 0.4 * wake;
        v += wake * 20 * Math.sin(t * 5 + x * 0.09 + seed * 9);
    }
    return [u, v];
};

const speedColor = (sp: number, accent: RGB): RGB => sp < 1 ? mix(COOL, accent, clamp((sp - 0.45) / 0.55)) : mix(accent, RED, clamp((sp - 1.25) / 0.6));

const windTunnel: FrameDef<{ streaks: Streak[] }> = {
    init: ({ rnd }) => ({
        streaks: Array.from({ length: 90 }, () => ({
            x: -128 + rnd() * 256, y: (rnd() - 0.5) * 236, seed: rnd(), n: 0, head: 0,
            px: new Float32Array(TRAIL), py: new Float32Array(TRAIL), ps: new Float32Array(TRAIL),
        })),
    }),
    step: (s, { dt, t, rnd }) => {
        for (const p of s.streaks) {
            const r = Math.hypot(p.x, p.y);
            if (p.x > 130 || r > 134 || r < FLOW_R - 1) { p.x = -128; p.y = (rnd() - 0.5) * 236; p.n = 0; }
            const [u, v] = flow(p.x, p.y, t, p.seed);
            p.x += u * dt; p.y += v * dt;
            p.head = (p.head + 1) % TRAIL;
            p.px[p.head] = p.x; p.py[p.head] = p.y; p.ps[p.head] = Math.hypot(u, v) / FLOW_U;
            if (p.n < TRAIL) p.n++;
        }
    },
    draw: (s, { ctx, t, accent }) => {
        // Parçalar renk (10) ve saydamlık (12) basamaklarına toplanır: binlerce çizgi yerine en çok 120 çizim
        const lines: (number[] | undefined)[] = [];
        for (const p of s.streaks) {
            let last = -1; // aynı basamakta süren iz tek çizgi olarak sürer
            for (let j = 0; j < p.n - 1; j++) {
                const i0 = (p.head - j + TRAIL) % TRAIL, i1 = (p.head - j - 1 + TRAIL) % TRAIL, x = p.px[i0], y = p.py[i0];
                const al = Math.round((1 - j / p.n) * clamp((128 - Math.hypot(x, y)) / 30) * 12);
                const b = al > 0 ? Math.round(clamp(p.ps[i0] / 2) * 9) * 13 + al : -1;
                if (b >= 0) (lines[b] ??= []).push(b === last ? 1 : 0, x, y, p.px[i1], p.py[i1]);
                last = b;
            }
        }
        ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = 1.5;
        lines.forEach((q, i) => {
            if (!q) return;
            ctx.strokeStyle = rgba(speedColor((Math.floor(i / 13) / 9) * 2, accent), ((i % 13) / 12) * 0.9);
            ctx.beginPath();
            for (let j = 0; j < q.length; j += 5) { if (!q[j]) ctx.moveTo(q[j + 1], q[j + 2]); ctx.lineTo(q[j + 3], q[j + 4]); }
            ctx.stroke();
        });
        // Yüzey basınç haritası: önde durma noktası sıcak, omuzlarda hızlanan akış soğuk; gövdeye boya gibi işlenir
        const ready = drawBody(s, ctx, 'wd', null, { key: accent.join(','), keep: 0.16, fill: q => {
            const g = q.createConicGradient(0, 0, 0);
            for (let i = 0; i <= 72; i++) g.addColorStop(i / 72, rgba(mix(speedColor(2 * Math.abs(Math.sin((i / 72) * TAU)), accent), WHITE, 0.08), 1));
            return g;
        } });
        if (!ready) return;
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        // sınır tabakası boyunca önden arkaya kayan basınç dalgaları
        for (let i = 0; i < 6; i++) {
            const u = (t * 0.42 + (i >> 1) / 3) % 1, a = Math.PI * (1 - u) * (i % 2 ? 1 : -1), sn = Math.abs(Math.sin(a));
            bloom(ctx, 78.7 * Math.cos(a), 78.7 * Math.sin(a), 13, mix(speedColor(2 * sn, accent), WHITE, 0.25), 0.5 * Math.sin(Math.PI * u));
        }
        ctx.restore();
        sweepBody(ctx, 'wd', t + 1.5, 5.6);
        bloom(ctx, -FLOW_R - 15, 0, 11, RED, 0.5 + 0.15 * Math.sin(t * 4));
    },
};

// ============================================================================
// 4) GECE YOLU — avatarı saran asfalt: far huzmesi şerit çizgilerini ve kedi gözlerini aydınlatır,
//    karşıdan gelen motorla selamlaşma anında parlar
// ============================================================================

const angAhead = (target: number, src: number, dir: number) => (((target - src) * dir) % TAU + TAU) % TAU;
const beam = (d: number) => d < 2.2 ? Math.exp(-d / 0.75) * clamp(d / 0.05) : 0;

const nightRoad: FrameDef<{ bike: number; onc: number }> = {
    init: () => ({ bike: -1.2, onc: 2.2 }),
    step: (s, { dt }) => { s.bike += 0.95 * dt; s.onc -= 0.62 * dt; },
    draw: (s, { ctx, accent }) => {
        const day = image('nr_lit'), mask = image('nr_mask');
        if (!day || !mask || !drawBody(s, ctx, 'nr', accent, { keep: 0.1 })) return;
        const lit = (a: number) => clamp(beam(angAhead(a, s.bike, 1)) + 0.8 * beam(angAhead(a, s.onc, -1)));
        // Farların aydınlattığı bölge: yolun ışıklı render'ı huzme maskesinin altında açılır
        const road = cachedLayer(s, 'road', accent.join(','), ctx, g => { drawFit(g, day, UP.nr.lit); drawFit(g, multiplied('nr_dash', mask, accent), UP.nr.mask); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35; drawFit(g, day, UP.nr.lit); });
        // Huzme: fardan dar çıkar, ilerledikçe yolun enine açılıp söner (piksel piksel hesaplanan yumuşak maske)
        const cone = (dir: number, lane: number) => cachedLayer(s, `cone${dir}`, '', ctx, g => {
            const n = 260, c = document.createElement('canvas'); c.width = c.height = n;
            const q = c.getContext('2d')!, px = q.createImageData(n, n);
            for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
                const X = x - 129.5, Y = y - 129.5, r = Math.hypot(X, Y);
                if (r < 66 || r > 108) continue;
                const d = ((Math.atan2(Y, X) * dir) % TAU + TAU) % TAU, u = clamp((d - 0.075) / 0.07), w = (r - lane) / (2.2 + d * 26);
                px.data[(y * n + x) * 4 + 3] = 255 * clamp(1.35 * u * u * (3 - 2 * u) * Math.exp(-d / 0.7) * clamp((1.62 - d) / 0.8) * Math.exp(-w * w));
            }
            q.putImageData(px, 0, 0);
            g.imageSmoothingQuality = 'high'; g.drawImage(c, -130, -130, 260, 260);
        });
        for (const [dir, lane, ang, a] of [[1, 91.2, s.bike, 1], [-1, 80.8, s.onc, 0.9]]) {
            const box = [130, 130, -130, -130];
            for (let i = 0; i <= 12; i++) for (const r of [70, 108]) {
                const q = ang + dir * (0.07 + i * 0.13), x = r * Math.cos(q), y = r * Math.sin(q);
                box[0] = Math.min(box[0], x - 2); box[1] = Math.min(box[1], y - 2); box[2] = Math.max(box[2], x + 2); box[3] = Math.max(box[3], y + 2);
            }
            reveal(s, ctx, road, [[cone(dir, lane), ang, a]], { box, slot: dir > 0 ? 0 : 1 });
        }
        // Cam kedi gözleri
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 24; i++) {
            for (const [r, off] of [[97.7, 0], [74.8, 0.5]] as const) {
                const a = ((i + off) / 24) * TAU, I = lit(a);
                if (I > 0.06) bloom(ctx, r * Math.cos(a), r * Math.sin(a), 3 + 3 * I, [255, 214, 140], I);
            }
        }
        ctx.restore();
        // Motorlar: stop lambası izi, gövde, far
        const pass = clamp(1 - Math.abs(Math.atan2(Math.sin(s.bike - s.onc), Math.cos(s.bike - s.onc))) / 0.22);
        const rider = (ang: number, r: number, dir: number, head: RGB) => {
            ctx.lineCap = 'round';
            for (let i = 0; i < 14; i++) {
                const a0 = ang - dir * (0.085 + i * 0.03), a1 = a0 - dir * 0.034;
                ctx.strokeStyle = `rgba(255,30,30,${(1 - i / 14) * 0.85})`;
                ctx.lineWidth = 2 * (1 - i / 18);
                ctx.beginPath(); ctx.arc(0, 0, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
            }
            drawBike(s, ctx, r * Math.cos(ang), r * Math.sin(ang), ang + dir * Math.PI / 2, 15.5, dir > 0 ? accent : [225, 230, 240], `bike${dir}`);
            const hx = r * Math.cos(ang + dir * 0.1), hy = r * Math.sin(ang + dir * 0.1);
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, hx, hy, 5.5 + pass * 9, head, 0.9);
            ctx.globalCompositeOperation = 'source-over';
        };
        ctx.save();
        rider(s.onc, 80.8, -1, [214, 232, 255]);
        rider(s.bike, 91.2, 1, [255, 240, 205]);
        ctx.restore();
    },
};

// ============================================================================
// 5) VOLT — şarj dolar, terminaller arasında ark atlar, dolunca tam boşalma ve korona
// ============================================================================

interface Arc { i: number; life: number; max: number }
const CYAN: RGB = [90, 225, 255];
const TERMINALS = 8;
const termAngle = (i: number) => ((i + 0.5) / TERMINALS) * TAU - Math.PI / 2;

const volt: FrameDef<{ charge: number; burst: number; arcs: Arc[]; shock: number }> = {
    init: () => ({ charge: 0.15, burst: 0, arcs: [], shock: 9 }),
    step: (s, { dt, rnd }) => {
        if (s.burst > 0) {
            s.burst -= dt;
            s.charge = Math.max(0, s.charge - dt * 1.3);
            if (s.arcs.length < 10) s.arcs.push({ i: (rnd() * TERMINALS) | 0, life: 0.16, max: 0.16 });
        } else {
            s.charge += dt / 3.4;
            if (rnd() < (0.4 + 5.5 * s.charge * s.charge) * dt) {
                const max = 0.18 + rnd() * 0.3;
                s.arcs.push({ i: (rnd() * TERMINALS) | 0, life: max, max });
            }
            if (s.charge >= 1) { s.charge = 1; s.burst = 0.95; s.shock = 0; }
        }
        s.shock += dt;
        for (const a of s.arcs) a.life -= dt;
        s.arcs = s.arcs.filter(a => a.life > 0);
    },
    draw: (s, { ctx, t, accent, rnd }) => {
        if (!drawBody(s, ctx, 'vo', null)) return;
        const bursting = s.burst > 0;
        sweepBody(ctx, 'vo', t + 1.8, 6.4);
        if (bursting) { annulus(ctx, 78.6, 92); ctx.fillStyle = rgba(CYAN, 0.2 * clamp(s.burst / 0.95) * (0.6 + 0.4 * rnd())); ctx.fill(); }

        // Şarj halkası: cam kanalın içinde dolan ışık
        const cc = bursting ? mix(accent, CYAN, 0.6) : accent, end = -Math.PI / 2 + TAU * s.charge;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
        for (const [w, al] of [[7, 0.14], [3.6, 0.32], [1.7, 1]]) { ctx.strokeStyle = rgba(w < 2 ? mix(cc, WHITE, 0.25) : cc, al); ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, 96.5, -Math.PI / 2, end); ctx.stroke(); }
        bloom(ctx, 96.5 * Math.cos(end), 96.5 * Math.sin(end), 8, cc, 0.9);
        ctx.restore();

        // Arklar: her karede yeniden üretilir, titreşir
        const hot = new Set<number>();
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const bolt = (pts: [number, number][], k: number) => {
            for (const [w, c, a] of [[5.5, CYAN, 0.2], [2.3, mix(CYAN, WHITE, 0.3), 0.6], [0.9, WHITE, 1]] as [number, RGB, number][]) {
                ctx.strokeStyle = rgba(c, a * k); ctx.lineWidth = w;
                ctx.beginPath(); pts.forEach(([x, y], j) => j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
            }
        };
        ctx.globalCompositeOperation = 'lighter';
        for (const arc of s.arcs) {
            const a0 = termAngle(arc.i), a1 = termAngle(arc.i + 1);
            hot.add(arc.i % TERMINALS); hot.add((arc.i + 1) % TERMINALS);
            const n = 13, pts: [number, number][] = [];
            for (let j = 0; j <= n; j++) {
                const q = j / n, env = Math.sin(Math.PI * q);
                const a = lerp(a0, a1, q) + (rnd() - 0.5) * 0.05 * env;
                const r = 85 + (rnd() - 0.5) * 15 * env;
                pts.push([r * Math.cos(a), r * Math.sin(a)]);
            }
            bolt(pts, clamp(arc.life / arc.max * 1.6));
        }
        ctx.globalCompositeOperation = 'source-over';

        // Tam boşalmada dışarı doğru korona dalları ve şok halkası
        if (bursting) {
            ctx.lineWidth = 1.1;
            for (let i = 0; i < TERMINALS; i++) {
                if (rnd() < 0.45) continue;
                let a = termAngle(i) + (rnd() - 0.5) * 0.3, r = 100;
                ctx.strokeStyle = rgba([0, 170, 240], 0.85 * clamp(s.burst / 0.5));
                ctx.beginPath(); ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
                for (let j = 0; j < 5; j++) { r += 3 + rnd() * 4; a += (rnd() - 0.5) * 0.12; ctx.lineTo(r * Math.cos(a), r * Math.sin(a)); }
                ctx.stroke();
            }
        }
        if (s.shock < 0.6) {
            const q = s.shock / 0.6;
            ctx.strokeStyle = rgba([0, 170, 240], (1 - q) * 0.7); ctx.lineWidth = 2.4 * (1 - q) + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, 100 + 26 * (1 - (1 - q) * (1 - q)), 0, TAU); ctx.stroke();
        }
        // Kutup başlarında ark parlaması
        ctx.globalCompositeOperation = 'lighter';
        for (const i of hot) { const a = termAngle(i); bloom(ctx, 85 * Math.cos(a), 85 * Math.sin(a), 9, CYAN, 0.75 + 0.2 * Math.sin(t * 60)); }
        ctx.globalCompositeOperation = 'source-over';
    },
};

// ============================================================================
// 6) ALTIN SERİ — işlenmiş altın: dönen yansımalar, birbirine geçen giyoş deseni,
//    elmas taşlar, yıldız parıltıları ve altın tozu
// ============================================================================

const GOLD_DUST: RGB = [196, 146, 30];

interface Glint { a: number; r: number; age: number; life: number; size: number }
interface Dust { a: number; r: number; w: number; ph: number; size: number }

export const star = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, alpha: number) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const r = i % 2 ? size * 0.16 : size * (i % 4 ? 0.6 : 1), a = (i / 8) * TAU;
        ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
};

const gold: FrameDef<{ glints: Glint[]; dust: Dust[]; next: number }> = {
    init: ({ rnd }) => ({
        glints: [], next: 0.2,
        dust: Array.from({ length: 30 }, () => ({ a: rnd() * TAU, r: 103 + rnd() * 20, w: (0.08 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.9 })),
    }),
    step: (s, { dt, rnd }) => {
        for (const d of s.dust) d.a += d.w * dt;
        for (const g of s.glints) g.age += dt;
        s.glints = s.glints.filter(g => g.age < g.life);
        if ((s.next -= dt) <= 0) {
            s.next = 0.22 + rnd() * 0.4;
            s.glints.push({ a: rnd() * TAU, r: rnd() < 0.5 ? 74.6 : 96 + rnd() * 4, age: 0, life: 0.55 + rnd() * 0.4, size: 4 + rnd() * 6 });
        }
    },
    draw: (s, { ctx, t }) => {
        if (!drawBody(s, ctx, 'go', null)) return;
        // Işık turu: döküm altının üzerinden geçerken dört zümrüt kesim elması sırayla yakar
        sweepBody(ctx, 'go', t + 1.4, 4.8, 2.8, 0.75);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU - Math.PI / 2, u = ((t * 0.62 + i * 0.25) % 1) / 0.32;
            if (u < 1) glint4(ctx, 87.2 * Math.cos(a) - 1.5, 87.2 * Math.sin(a) - 2, 7.5 * (0.6 + 0.4 * Math.sin(u * Math.PI)), Math.sin(u * Math.PI), 0.3 + u * 0.5, [226, 240, 255]);
        }
        ctx.restore();

        // Yıldız parıltıları ve çerçevenin dışında süzülen altın tozu
        for (const g of s.glints) {
            const q = Math.sin(Math.PI * (g.age / g.life));
            glint4(ctx, g.r * Math.cos(g.a), g.r * Math.sin(g.a), g.size * 0.62 * (0.6 + 0.4 * q), q, g.age * 0.8, [255, 236, 184]);
        }
        for (const d of s.dust) {
            const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + d.ph);
            ctx.fillStyle = rgba(GOLD_DUST, 0.25 + 0.7 * tw);
            ctx.beginPath(); ctx.arc(d.r * Math.cos(d.a), d.r * Math.sin(d.a) + 2 * Math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU); ctx.fill();
        }
    },
};

// Çerçeve ekranda yeterince büyükse küçük metinler (pusula harfleri, tur süresi) çizilir
const showText = (ctx: CanvasRenderingContext2D) => ctx.getTransform().a * 200 > 140;

// ============================================================================
// 7) TİTANYUM KIVILCIM — tema renginde diz kaydırağı asfaltı sıyırır: kıvılcımlar yerçekimiyle savrulur,
//    titanyum parçalar havada patlar, arkada beyazdan kızıla soğuyan bir iz kalır
// ============================================================================

interface Spark { x: number; y: number; vx: number; vy: number; life: number; max: number; w: number; burst: boolean }

// k = 1 en sıcak (beyaz), k = 0 soğumuş (koyu kızıl)
const heat = (k: number): RGB => k > 0.66 ? mix([255, 185, 70], [255, 250, 228], (k - 0.66) / 0.34)
    : k > 0.33 ? mix([225, 60, 18], [255, 185, 70], (k - 0.33) / 0.33)
    : mix([70, 12, 10], [225, 60, 18], k / 0.33);

const SPARK_R = 91.7;

const sparks: FrameDef<{ th: number; list: Spark[]; acc: number }> = {
    init: ({ rnd }) => ({
        th: -Math.PI / 2, list: [], acc: 0,
    }),
    step: (s, { dt, t, rnd }) => {
        s.th += (1.6 + 1.1 * Math.sin(t * 0.8) ** 2) * dt;
        s.acc += dt * 440 * (0.6 + 0.4 * Math.sin(t * 2.1) ** 2);
        const c = Math.cos(s.th), sn = Math.sin(s.th);
        while (s.acc >= 1) {
            s.acc -= 1;
            if (s.list.length > 700) continue;
            // Kıvılcımlar hareketin tersine ve dışa doğru fırlar
            const back = 80 + rnd() * 200, out = 10 + rnd() * 90, max = 0.35 + rnd() * 0.65;
            s.list.push({
                x: SPARK_R * c, y: SPARK_R * sn,
                vx: sn * back + c * out + (rnd() - 0.5) * 40,
                vy: -c * back + sn * out + (rnd() - 0.5) * 40,
                life: max, max, w: 0.7 + rnd() * 1.1, burst: rnd() < 0.1,
            });
        }
        const born: Spark[] = [];
        const drag = 1 - 1.5 * dt;
        for (const p of s.list) {
            p.vy += 250 * dt; p.vx *= drag; p.vy *= drag;
            p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
            if (p.burst && p.life < p.max * 0.5) {
                p.burst = false;
                for (let i = 0; i < 5; i++) {
                    const a = rnd() * TAU, v = 45 + rnd() * 95;
                    born.push({ x: p.x, y: p.y, vx: p.vx * 0.3 + v * Math.cos(a), vy: p.vy * 0.3 + v * Math.sin(a), life: 0.12 + rnd() * 0.25, max: 0.37, w: 0.45, burst: false });
                }
            }
        }
        s.list = s.list.filter(p => p.life > 0 && p.x * p.x + p.y * p.y < 132 * 132);
        for (const b of born) s.list.push(b);
    },
    draw: (s, { ctx, t, accent }) => {
        if (!drawBody(s, ctx, 'sp', accent, { keep: 0.12 })) return;
        sweepBody(ctx, 'sp', t + 2, 6.8, 2.1, 0.5);

        // Soğuyan kızgın iz: önce geniş ışıma, sonra iz
        ctx.lineCap = 'butt';
        const SEG = 64, span = 2.9;
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 20; i >= 0; i--) {
            const d0 = (i / 20) * 1.2, d1 = ((i + 1.15) / 20) * 1.2;
            const k = Math.exp(-d0 * 1.6);
            ctx.strokeStyle = rgba(heat(0.4 + 0.6 * k), 0.22 * k);
            ctx.lineWidth = 7 * k + 2;
            ctx.beginPath(); ctx.arc(0, 0, SPARK_R, s.th - d1, s.th - d0); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
        for (let i = SEG - 1; i >= 0; i--) {
            const d0 = (i / SEG) * span, d1 = ((i + 1.15) / SEG) * span;
            const k = Math.exp(-d0 * 0.9);
            ctx.strokeStyle = rgba(heat(k), 0.3 + 0.7 * k);
            ctx.lineWidth = 1.5 + 1.3 * k;
            ctx.beginPath(); ctx.arc(0, 0, SPARK_R, s.th - d1, s.th - d0); ctx.stroke();
        }

        // Kıvılcımlar: koyu turuncu kontur açık zeminde okunmayı sağlar, üstüne parlak çekirdek
        ctx.lineCap = 'round';
        for (const p of s.list) {
            const k = clamp(p.life / p.max);
            ctx.strokeStyle = rgba([150, 38, 0], 0.5 * k);
            ctx.lineWidth = p.w + 1.3;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
        }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of s.list) {
            const k = clamp(p.life / p.max);
            ctx.strokeStyle = rgba(heat(0.3 + 0.7 * k), 0.5 + 0.5 * k);
            ctx.lineWidth = p.w;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke();
        }
        const cx = SPARK_R * Math.cos(s.th), cy = SPARK_R * Math.sin(s.th);
        bloom(ctx, cx, cy, 16 + 3 * Math.sin(t * 50), [255, 200, 120], 1);
        ctx.globalCompositeOperation = 'source-over';

        // Diz kaydırağı: cilalı titanyum pabuç
        const puck = cachedLayer(s, 'puck', accent.join(','), ctx, g => {
            g.setTransform(ctx.canvas.width / 260, 0, 0, ctx.canvas.width / 260, ctx.canvas.width / 2, ctx.canvas.width / 2);
            const body = g.createLinearGradient(0, -4, 0, 4), rim = g.createLinearGradient(0, -4, 0, 4);
            rim.addColorStop(0, '#ffffff'); rim.addColorStop(0.5, '#8d9097'); rim.addColorStop(1, '#3a3c42');
            body.addColorStop(0, rgba(mix(accent, WHITE, 0.65), 1)); body.addColorStop(0.35, rgba(accent, 1)); body.addColorStop(1, rgba(mix(accent, [0, 0, 0], 0.55), 1));
            g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
            g.fillStyle = rim; g.beginPath(); g.roundRect(-6.2, -4, 12.4, 8, 3.6); g.fill();
            g.shadowColor = 'transparent';
            g.fillStyle = body; g.beginPath(); g.roundRect(-5.3, -3.1, 10.6, 6.2, 2.8); g.fill();
            g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.roundRect(-4, -2.4, 8, 1.3, 0.65); g.fill();
        });
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(s.th + Math.PI / 2);
        ctx.drawImage(puck, puck.width / 2 - puck.width * (9 / 260), puck.height / 2 - puck.height * (9 / 260), puck.width * (18 / 260), puck.height * (18 / 260), -9, -9, 18, 18);
        ctx.restore();
    },
};

// ============================================================================
// 8) KASK HUD — akıllı kask ekranı: dönen pusula, segmentli halkalar, radar taraması, yay üzerinde
//    kayıp yatan motor simgesiyle yatış açısı, hız barı, hedef kilitleme ve ara sıra dijital parazit
// ============================================================================

const hudLean = (t: number) => 54 * Math.sin(t * 0.8) * (0.7 + 0.3 * Math.sin(t * 0.27));
const hudSpeed = (t: number) => clamp(0.52 + 0.42 * Math.sin(t * 0.43 + 1.2));
const COMPASS = ['K', 'D', 'G', 'B'];
const leanAng = (deg: number) => Math.PI / 2 - deg * DEG * 0.95;

interface HudState { glitch: number; next: number; peakL: number; peakR: number }

const hudLayer = (s: HudState, { ctx, t }: Env, col: RGB, a: number) => {
    const text = showText(ctx);
    const hi = mix(col, WHITE, 0.55);
    const heading = t * 0.18 + 0.7 * Math.sin(t * 0.21);

    // Pusula: dönen çizgi halkası, yön harfleri ve sabit imleç
    ctx.save();
    ctx.rotate(-heading);
    ctx.strokeStyle = rgba(col, 0.75 * a); ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = 0; i < 72; i++) {
        const ang = (i / 72) * TAU, r0 = i % 6 === 0 ? 94.5 : 96.8;
        ctx.moveTo(r0 * Math.cos(ang), r0 * Math.sin(ang)); ctx.lineTo(99.2 * Math.cos(ang), 99.2 * Math.sin(ang));
    }
    ctx.stroke();
    ctx.restore();
    if (text) {
        ctx.font = '800 6px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        COMPASS.forEach((c, i) => {
            const ang = -Math.PI / 2 + (i * Math.PI) / 2 - heading;
            ctx.fillStyle = rgba(i === 0 ? RED : hi, a);
            ctx.fillText(c, 91 * Math.cos(ang), 91 * Math.sin(ang));
        });
    }
    ctx.fillStyle = rgba(hi, a);
    ctx.beginPath(); ctx.moveTo(0, -93.5); ctx.lineTo(-2.4, -100.6); ctx.lineTo(2.4, -100.6); ctx.closePath(); ctx.fill();

    // Segmentli dönen yaylar (alt bölge yatış göstergesine ayrılmış)
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 130, 150 * DEG, 390 * DEG); ctx.closePath(); ctx.clip();
    ctx.setLineDash([3, 1.6]); ctx.lineWidth = 2.2;
    for (const [len, sp, off, al] of [[1.5, 0.55, 0, 0.9], [0.8, -1.05, 2, 0.6], [2.2, 0.22, 4, 0.4]]) {
        const st = off + t * sp;
        ctx.strokeStyle = rgba(col, al * a);
        ctx.beginPath(); ctx.arc(0, 0, 86.5, st, st + len); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Radar taraması ve iç halka
    if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(-t * 1.6, 0, 0);
        g.addColorStop(0, rgba(col, 0.3 * a));
        g.addColorStop(0.14, rgba(col, 0));
        g.addColorStop(1, rgba(col, 0));
        annulus(ctx, 72, 93); ctx.fillStyle = g; ctx.fill();
    }
    ctx.strokeStyle = rgba(col, 0.35 * a); ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.arc(0, 0, 74.2, 0, TAU); ctx.stroke();

    // Yatış açısı: alt yay, 15 derecelik çentikler, tepe değer izleri ve yay üzerinde yatan motor simgesi
    const lean = hudLean(t);
    ctx.strokeStyle = rgba(col, 0.55 * a); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(0, 0, 78, leanAng(60), leanAng(-60)); ctx.stroke();
    ctx.beginPath();
    for (let d = -60; d <= 60; d += 15) {
        const g = leanAng(d), r0 = d % 30 === 0 ? 75.5 : 76.6;
        ctx.moveTo(r0 * Math.cos(g), r0 * Math.sin(g)); ctx.lineTo(78 * Math.cos(g), 78 * Math.sin(g));
    }
    ctx.stroke();
    ctx.strokeStyle = rgba(RED, 0.9 * a); ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of [-s.peakL, s.peakR]) {
        const g = leanAng(d);
        ctx.moveTo(76 * Math.cos(g), 76 * Math.sin(g)); ctx.lineTo(80.5 * Math.cos(g), 80.5 * Math.sin(g));
    }
    ctx.stroke();
    const g = leanAng(lean);
    ctx.save();
    ctx.translate(84.5 * Math.cos(g), 84.5 * Math.sin(g));
    ctx.rotate(g - Math.PI / 2 + lean * DEG);
    ctx.fillStyle = rgba(hi, a); ctx.strokeStyle = rgba(hi, a); ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.roundRect(-1.1, -0.4, 2.2, 4.8, 1.1); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -0.4); ctx.lineTo(0, -4.2); ctx.moveTo(-3, -2.3); ctx.lineTo(3, -2.3); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -5.7, 1.35, 0, TAU); ctx.fill();
    ctx.restore();
    if (text) {
        ctx.font = '700 5.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(hi, a);
        ctx.fillText(`${Math.abs(Math.round(lean))}°${lean > 2 ? ' S' : lean < -2 ? ' L' : ''}`, 0, 94.5);
    }

    // Hız barı (sağ yay) ve dijital hız (sol)
    const spd = hudSpeed(t);
    ctx.lineWidth = 3; ctx.lineCap = 'butt';
    for (let i = 0; i < 16; i++) {
        const a0 = -42 * DEG + (i / 16) * 70 * DEG;
        const on = i / 16 < spd;
        ctx.strokeStyle = on ? rgba(i > 12 ? RED : col, a) : rgba(col, 0.15 * a);
        ctx.beginPath(); ctx.arc(0, 0, 79, a0, a0 + (70 * DEG) / 16 * 0.7); ctx.stroke();
    }
    if (text) {
        ctx.font = '800 8px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(WHITE, 0.92 * a);
        ctx.fillText(String(Math.round(40 + spd * 260)), -81, -1.5);
        ctx.font = '700 3.6px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = rgba(hi, 0.8 * a);
        ctx.fillText('KM/SA', -81, 4.5);
    }

    // Hedef kilitleme: köşe parantezleri dışarıdan gelip avatara kilitlenir
    const lp = (t % 7) / 0.7;
    const R = lp < 1 ? lerp(104, 75.5, 1 - (1 - lp) ** 3) : 75.5 + 0.8 * Math.sin(t * 6);
    const flash = lp >= 1 && lp < 1.6 ? 1 - (lp - 1) / 0.6 : 0;
    ctx.strokeStyle = rgba(mix(col, WHITE, flash), a); ctx.lineWidth = 1.2 + flash;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
        const c = (45 + i * 90) * DEG;
        const p = [R * Math.cos(c), R * Math.sin(c)];
        const d1 = c + Math.PI / 2, d2 = c - Math.PI / 2;
        ctx.moveTo(p[0] + 5 * Math.cos(d1), p[1] + 5 * Math.sin(d1));
        ctx.lineTo(p[0], p[1]);
        ctx.lineTo(p[0] + 5 * Math.cos(d2), p[1] + 5 * Math.sin(d2));
    }
    ctx.stroke();
};

const hud: FrameDef<HudState> = {
    init: () => ({ glitch: 0, next: 3, peakL: 0, peakR: 0 }),
    step: (s, { dt, t, rnd }) => {
        if ((s.next -= dt) <= 0) { s.glitch = 0.2; s.next = 4 + rnd() * 4; }
        s.glitch = Math.max(0, s.glitch - dt);
        const lean = hudLean(t);
        s.peakL = Math.max(s.peakL - dt * 3, -lean);
        s.peakR = Math.max(s.peakR - dt * 3, lean);
    },
    draw: (s, env) => {
        const { ctx } = env;
        const gloss = image('hd_gloss');
        const ready = drawBody(s, ctx, 'hd', null, { over: g => {
            // projeksiyon camının ince tarama satırları
            g.save(); annulus(g, 73.4, 98); g.clip(); g.fillStyle = 'rgba(255,255,255,.028)';
            for (let y = -100; y < 100; y += 2.2) g.fillRect(-100, y, 200, 0.7);
            g.restore();
        } });
        if (!ready || !gloss) return;
        if (s.glitch > 0) {
            const j = 1 + env.rnd() * 2;
            ctx.globalCompositeOperation = 'lighter';
            ctx.save(); ctx.translate(-j, 0); hudLayer(s, env, [255, 40, 90], 0.55); ctx.restore();
            ctx.save(); ctx.translate(j, 0.6); hudLayer(s, env, [40, 220, 255], 0.55); ctx.restore();
            ctx.globalCompositeOperation = 'source-over';
        }
        hudLayer(s, env, env.accent, s.glitch > 0 ? 0.8 : 1);
        // Yazılar camın altında kalır: vizörün yansıması üstlerinden geçer
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= 0.42;
        drawLayer(ctx, cachedLayer(s, 'gloss', '', ctx, g => drawFit(g, gloss, UP.hd.gloss)), FULL);
        ctx.restore();
        sweepBody(ctx, 'hd', env.t + 1.6, 6.4, 2.2, 0.55);
    },
};

// ============================================================================
// 9) MOTOR NABZI — çerçeve dairesel bir osiloskop: 45° V2 motorun düzensiz ateşlemesi fosfor izi olarak
//    çizilir; gaz köklenince devir yükselir, dalga genliği ve tarama hızı artar
// ============================================================================

// Halka iki tam çevrimi (1440° krank) gösterir; ateşlemeler 0° ve 405°'de olduğu için aralıklar eşit değildir
const FIRING = [0, 405, 720, 1125];
const fhash = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };

const pulseRpm = (c: number) => {
    if (c < 3.2) return 1050 + 40 * Math.sin(c * 17);
    if (c < 3.45) return lerp(1050, 7400, ((c - 3.2) / 0.25) ** 0.6);
    return 1050 + 6350 * Math.exp(-(c - 3.45) * 3.2);
};

const engineWave = (deg: number, rk: number, sweep: number) => {
    let v = 0;
    for (let k = 0; k < FIRING.length; k++) {
        let x = deg - FIRING[k];
        if (x < 0) x += 1440;
        if (x > 420) continue;
        const amp = (0.8 + 0.35 * rk) * (0.82 + 0.36 * fhash(sweep * 7 + k));
        v += amp * Math.exp(-x / (70 + 40 * rk)) * Math.sin(x / (8.5 - 3 * rk));
        v += 0.12 * Math.exp(-(((x - 190) / 16) ** 2));
    }
    return v;
};

const PULSE_N = 300;

const pulse: FrameDef<{ beam: number; rpm: number; cyc: number; flash: number; px: Float32Array; py: Float32Array }> = {
    init: () => ({ beam: 0, rpm: 1050, cyc: 0, flash: 0, px: new Float32Array(PULSE_N + 1), py: new Float32Array(PULSE_N + 1) }),
    step: (s, { dt }) => {
        const prev = s.cyc;
        s.cyc = (s.cyc + dt) % 6;
        if (prev < 3.2 && s.cyc >= 3.2) s.flash = 1;
        s.rpm = pulseRpm(s.cyc);
        s.beam += (1.2 + s.rpm / 2600) * dt;
        s.flash = Math.max(0, s.flash - dt * 1.6);
    },
    draw: (s, { ctx, t, accent }) => {
        if (!drawBody(s, ctx, 'pu', accent, { keep: 0.05 })) return;
        const rk = clamp((s.rpm - 1050) / 6350);
        sweepBody(ctx, 'pu', t + 1.6, 6.2, 2.2, 0.55);

        // Izın her noktası, ışın oradan geçtiği andaki taramaya aittir; geride kaldıkça söner
        const span = TAU * 0.93;
        for (let i = 0; i <= PULSE_N; i++) {
            const total = s.beam - (i / PULSE_N) * span;
            const th = ((total % TAU) + TAU) % TAU;
            const v = engineWave((th / TAU) * 1440, rk, Math.floor(total / TAU));
            const r = 82.2 + 6 * clamp(v, -1.1, 1.1);
            s.px[i] = r * Math.cos(th - Math.PI / 2);
            s.py[i] = r * Math.sin(th - Math.PI / 2);
        }
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const CH = 30, core = mix(accent, WHITE, 0.45);
        for (let c = CH - 1; c >= 0; c--) {
            const i0 = Math.floor((c * PULSE_N) / CH), i1 = Math.floor(((c + 1) * PULSE_N) / CH);
            const fade = Math.exp(-(c / CH) * 2.6);
            for (const [w, al, colr] of [[4.6, 0.26, accent], [1.25, 1, core]] as [number, number, RGB][]) {
                ctx.strokeStyle = rgba(colr, al * fade); ctx.lineWidth = w;
                ctx.beginPath(); ctx.moveTo(s.px[i0], s.py[i0]);
                for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(s.px[i], s.py[i]);
                ctx.stroke();
            }
        }
        bloom(ctx, s.px[0], s.py[0], 7 + 4 * rk, accent, 1);
        ctx.globalCompositeOperation = 'source-over';
        if (s.flash > 0) {
            ctx.strokeStyle = rgba(accent, s.flash * 0.7); ctx.lineWidth = 1.5 + 3 * s.flash;
            ctx.beginPath(); ctx.arc(0, 0, 103 + 8 * (1 - s.flash), 0, TAU); ctx.stroke();
        }
    },
};

// ============================================================================
// 10) KUSTOM BOYA — tema renginden şeker (candy) boya; içindeki metal pullar dönen ışıkta parıldar,
//     görünmez bir fırça Von Dutch tarzı simetrik pinstripe süslemesini çizer, bekletir ve yeniden çizer
// ============================================================================

type Pt = [number, number];

// Motif yerel koordinatlarda: x halka boyunca yay uzunluğu, y yarıçaptan sapma
const KUSTOM_MOTIF: Pt[][] = (() => {
    const strokes: Pt[][] = [];
    const curve = (f: (u: number) => Pt, n: number) => strokes.push(Array.from({ length: n + 1 }, (_, i) => f(i / n)));
    curve(u => [-44 + 88 * u, 7.6 * Math.sin(Math.PI * u)], 40);
    curve(u => [-44 + 88 * u, -7.6 * Math.sin(Math.PI * u)], 40);
    curve(u => [-20 + 40 * u, 3.4 * Math.sin(Math.PI * u)], 22);
    curve(u => [-20 + 40 * u, -3.4 * Math.sin(Math.PI * u)], 22);
    for (const side of [1, -1]) {
        curve(u => {
            const a = u * 3.3 * Math.PI, rho = 5.2 * (1 - u * 0.85);
            return [side * (49 - rho * Math.cos(a)), rho * Math.sin(a)];
        }, 50);
    }
    curve(u => [1.6 * Math.sin(u * TAU), 1.6 * Math.cos(u * TAU)], 20);
    return strokes;
})();

const KUSTOM_LEN = KUSTOM_MOTIF.map(st => st.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - st[i - 1][0], p[1] - st[i - 1][1]) : 0, 0));
const KUSTOM_TOTAL = KUSTOM_LEN.reduce((a, b) => a + b, 0);
const PINSTRIPE: RGB = [255, 241, 193];

interface Flake { x: number; y: number; o: number; s: number }

const kustom: FrameDef<{ flakes: Flake[]; cyc: number }> = {
    init: ({ rnd }) => ({
        cyc: 0,
        flakes: Array.from({ length: 320 }, () => {
            const a = rnd() * TAU, r = 75.5 + rnd() * 20;
            return { x: r * Math.cos(a), y: r * Math.sin(a), o: rnd() * TAU, s: 0.6 + rnd() * 0.8 };
        }),
    }),
    step: (s, { dt }) => { s.cyc = (s.cyc + dt) % 7; },
    draw: (s, { ctx, t, accent }) => {
        if (!drawBody(s, ctx, 'ku', accent, { keep: 0.02, deep: 0.55 })) return;

        // Metal pullar: yönleri ışığa denk geldiğinde parlar
        const L = t * 0.8;
        ctx.globalCompositeOperation = 'lighter';
        for (const f of s.flakes) {
            const b = Math.max(0, Math.cos(2 * (f.o - L))) ** 30;
            if (b < 0.04) continue;
            const sz = f.s * (0.5 + 0.8 * b);
            ctx.fillStyle = rgba(mix(accent, WHITE, 0.6 + 0.4 * b), b);
            ctx.fillRect(f.x - sz / 2, f.y - sz / 2, sz, sz);
        }
        ctx.globalCompositeOperation = 'source-over';

        // Vernik parlaması: stüdyo ışığı cilanın üzerinde gezinir
        sweepBody(ctx, 'ku', t + 1.2, 4.6, 2.6, 0.7);

        // Altın varak: motifin rengi tek düz ton değil, metal gibi açık-koyu akar
        const leaf = ctx.createLinearGradient(-100, -100, 100, 100);
        for (let i = 0; i <= 12; i++) leaf.addColorStop(i / 12, ['#fff8dc', '#e6b84e', '#fff0b4', '#b98324'][i % 4]);
        // Pinstripe: 4 motif aynı anda, fırça ucu parlar
        const ease = (x: number) => x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
        const prog = s.cyc < 3.4 ? ease(s.cyc / 3.4) : 1;
        const alpha = s.cyc < 6.1 ? 1 : 1 - (s.cyc - 6.1) / 0.9;
        let budget = prog * KUSTOM_TOTAL;
        let tip: Pt | null = null;
        const toRing = (c: number, [x, y]: Pt): Pt => {
            const a = c + x / 86, r = 86 + y;
            return [r * Math.cos(a), r * Math.sin(a)];
        };
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        const centers = [-90, 0, 90, 180].map(d => d * DEG);
        for (let si = 0; si < KUSTOM_MOTIF.length && budget > 0; si++) {
            const st = KUSTOM_MOTIF[si];
            const take = Math.min(budget, KUSTOM_LEN[si]);
            budget -= take;
            for (const [w, dark] of [[2.3, true], [1.25, false]] as [number, boolean][]) {
                ctx.strokeStyle = dark ? 'rgba(20,8,0,.5)' : leaf; ctx.globalAlpha = alpha; ctx.lineWidth = w;
                ctx.beginPath();
                for (const c of centers) {
                    let used = 0;
                    let p = toRing(c, st[0]);
                    ctx.moveTo(p[0], p[1]);
                    for (let i = 1; i < st.length && used < take; i++) {
                        const seg = Math.hypot(st[i][0] - st[i - 1][0], st[i][1] - st[i - 1][1]);
                        const k = Math.min(1, (take - used) / seg);
                        p = toRing(c, [lerp(st[i - 1][0], st[i][0], k), lerp(st[i - 1][1], st[i][1], k)]);
                        ctx.lineTo(p[0], p[1]);
                        used += seg;
                    }
                    if (c === centers[0]) tip = p;
                }
                ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
        if (tip && prog < 1) {
            ctx.globalCompositeOperation = 'lighter';
            for (const c of centers) {
                const a = c - centers[0];
                const [x, y] = tip;
                bloom(ctx, x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), 5, PINSTRIPE, 0.9);
            }
            ctx.globalCompositeOperation = 'source-over';
        }
    },
};

// ============================================================================
// 11) PODYUM — altın defne çelengi yapraklarını açarak büyür; altında tema renginde kurdele ve "1" madalyonu,
//     her birkaç saniyede şampanya patlar ve konfeti yağar
// ============================================================================

interface Confetto { x: number; y: number; vx: number; vy: number; rot: number; vr: number; spin: number; vs: number; c: RGB; life: number }
interface Drop { x: number; y: number; vx: number; vy: number; life: number; r: number }

const CONFETTI_COLORS: RGB[] = [[214, 168, 58], [239, 68, 68], [190, 196, 208], [59, 130, 246]];

const podium: FrameDef<{ grow: number; burst: number; next: number; drops: Drop[]; confetti: Confetto[]; spray: number }> = {
    init: () => ({ grow: 0, burst: 0, next: 1.4, drops: [], confetti: [], spray: 0 }),
    step: (s, { dt, rnd, accent }) => {
        s.grow = Math.min(1, s.grow + dt / 1.8);
        if ((s.next -= dt) <= 0) {
            s.next = 5;
            s.spray = 0.4;
            for (let i = 0; i < 80; i++) {
                const a = (-170 + rnd() * 160) * DEG, r = 100 + rnd() * 18;
                s.confetti.push({
                    x: r * Math.cos(a), y: r * Math.sin(a), vx: Math.cos(a) * 30 + (rnd() - 0.5) * 40, vy: -40 - rnd() * 60,
                    rot: rnd() * TAU, vr: (rnd() - 0.5) * 8, spin: rnd() * TAU, vs: 6 + rnd() * 8,
                    c: rnd() < 0.3 ? accent : CONFETTI_COLORS[(rnd() * CONFETTI_COLORS.length) | 0], life: 2.6 + rnd(),
                });
            }
        }
        if (s.spray > 0) {
            s.spray -= dt;
            for (const src of [-125, -55]) {
                for (let i = 0; i < 4; i++) {
                    const a = src * DEG + (rnd() - 0.5) * 0.4, v = 80 + rnd() * 100;
                    s.drops.push({ x: 100 * Math.cos(src * DEG), y: 100 * Math.sin(src * DEG), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: 0.8 + rnd() * 0.6, r: 0.6 + rnd() * 1 });
                }
            }
        }
        for (const d of s.drops) { d.vy += 300 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; }
        s.drops = s.drops.filter(d => d.life > 0);
        for (const c of s.confetti) {
            c.vy += 90 * dt; c.vx *= 1 - 1.8 * dt; c.vy *= 1 - 1.8 * dt;
            c.x += (c.vx + 14 * Math.sin(c.spin)) * dt; c.y += c.vy * dt;
            c.rot += c.vr * dt; c.spin += c.vs * dt; c.life -= dt;
        }
        s.confetti = s.confetti.filter(c => c.life > 0 && c.y < 130);
    },
    draw: (s, { ctx, t, accent }) => {
        const laurel = image('po_laurel'), lsh = image('po_lsh');
        if (!laurel || !lsh) return;
        const wreath = cachedLayer(s, 'wreath', '', ctx, g => { drawFit(g, lsh, UP.po.lsh); drawFit(g, laurel, UP.po.laurel); });
        // Çelenk açılışta dipten uca doğru açılır, uçta altın bir ışık yürür
        const grow = s.grow * s.grow * (3 - 2 * s.grow);
        ctx.save();
        if (grow < 1) { const w = lerp(8, 172, grow) * DEG; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 190, Math.PI / 2 - w, Math.PI / 2 + w); ctx.closePath(); ctx.clip(); }
        drawLayer(ctx, wreath, FULL);
        ctx.restore();
        if (!drawBody(s, ctx, 'po', accent, { keep: 0.14 })) return;
        if (grow < 1) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            for (const side of [-1, 1]) { const a = Math.PI / 2 + side * lerp(8, 152, grow) * DEG; bloom(ctx, 93 * Math.cos(a), 93 * Math.sin(a), 18, [255, 226, 150], 0.9 * Math.sin(Math.PI * grow)); }
            ctx.restore();
        } else sweepBody(ctx, 'po', t, 4.4, 2.4, 0.8);

        // Parıltılar: yaprak uçlarında
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 5; i++) {
            const n = Math.floor(t * 0.6 + i * 0.37), ph = (t * 0.6 + i * 0.37) % 1, side = (n + i) % 2 ? 1 : -1;
            const a = (90 + side * (26 + 118 * fhash(n * 5 + i))) * DEG, r = 90 + 9 * fhash(n * 3 + i * 7);
            glint4(ctx, r * Math.cos(a), r * Math.sin(a), 5.2 * (0.6 + 0.4 * Math.sin(Math.PI * ph)), s.grow < 1 ? 0 : Math.sin(Math.PI * ph), ph * 0.7, [255, 240, 196]);
        }
        ctx.restore();

        // Şampanya damlaları ve konfeti
        for (const d of s.drops) {
            const a = clamp(d.life * 2);
            ctx.fillStyle = `rgba(250,236,170,${a})`; ctx.strokeStyle = `rgba(170,120,20,${0.6 * a})`; ctx.lineWidth = 0.4;
            ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill(); ctx.stroke();
        }
        if (s.spray > 0) {
            for (const src of [-125, -55]) bloom(ctx, 100 * Math.cos(src * DEG), 100 * Math.sin(src * DEG), 12, [250, 236, 170], s.spray * 1.6);
        }
        // Konfeti fotoğrafın arkasından geçer
        ctx.save();
        annulus(ctx, 72, 140); ctx.clip();
        for (const c of s.confetti) {
            ctx.save();
            ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.scale(1, Math.cos(c.spin));
            ctx.fillStyle = rgba(mix(c.c, [0, 0, 0], Math.sin(c.spin) > 0 ? 0 : 0.25), clamp(c.life));
            ctx.fillRect(-2.2, -1.2, 4.4, 2.4);
            ctx.restore();
        }
        ctx.restore();
    },
};

// ============================================================================
// 12) TUR TELEMETRİSİ — avatarın etrafında virajlı bir pist: hız verisine göre renklenen yarış çizgisi,
//     tema renginde sürücü ve hayalet tur, geçilen sektör mor/yeşil/sarı yanar, alt etikette tur süresi
// ============================================================================

const TRACK_N = 360;
const SECTOR_COLORS: RGB[] = [[168, 85, 247], [34, 197, 94], [234, 179, 8]];
const LAP_SECONDS = 7;

interface Track { x: Float32Array; y: Float32Array; nx: Float32Array; ny: Float32Array; spd: Float32Array; kerb: Uint8Array }

const TRACK: Track = (() => {
    const x = new Float32Array(TRACK_N), y = new Float32Array(TRACK_N), nx = new Float32Array(TRACK_N), ny = new Float32Array(TRACK_N);
    for (let i = 0; i < TRACK_N; i++) {
        const th = (i / TRACK_N) * TAU + Math.PI / 2;
        const r = 86 + 4.4 * Math.sin(3 * th + 0.5) + 2.6 * Math.sin(5 * th - 1.2) + 1.1 * Math.sin(9 * th + 2);
        x[i] = r * Math.cos(th); y[i] = r * Math.sin(th);
        nx[i] = Math.cos(th); ny[i] = Math.sin(th);
    }
    const curv = new Float32Array(TRACK_N);
    for (let i = 0; i < TRACK_N; i++) {
        const a = (i + TRACK_N - 1) % TRACK_N, b = (i + 1) % TRACK_N;
        const h1 = Math.atan2(y[i] - y[a], x[i] - x[a]), h2 = Math.atan2(y[b] - y[i], x[b] - x[i]);
        let d = h2 - h1;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        curv[i] = Math.abs(d) / Math.hypot(x[b] - x[i], y[b] - y[i]);
    }
    const raw = new Float32Array(TRACK_N), spd = new Float32Array(TRACK_N), kerb = new Uint8Array(TRACK_N);
    for (let i = 0; i < TRACK_N; i++) raw[i] = 1 - clamp(curv[i] * 9);
    let lo = 1, hi = 0;
    for (let i = 0; i < TRACK_N; i++) {
        let sum = 0;
        for (let j = -12; j <= 12; j++) sum += raw[(i + j + TRACK_N) % TRACK_N];
        spd[i] = sum / 25;
        lo = Math.min(lo, spd[i]); hi = Math.max(hi, spd[i]);
    }
    const sorted = Array.from(curv).sort((p, q) => p - q);
    const kerbAt = sorted[Math.floor(TRACK_N * 0.82)];
    for (let i = 0; i < TRACK_N; i++) {
        spd[i] = (spd[i] - lo) / (hi - lo || 1);
        kerb[i] = curv[i] >= kerbAt ? 1 : 0;
    }
    return { x, y, nx, ny, spd, kerb };
})();

const telemetryColor = (v: number): RGB => v < 0.5 ? mix([239, 68, 68], [250, 204, 21], v / 0.5) : mix([250, 204, 21], [34, 197, 94], (v - 0.5) / 0.5);

const trackPath = (ctx: CanvasRenderingContext2D, i0: number, i1: number) => {
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) {
        const k = i % TRACK_N;
        i === i0 ? ctx.moveTo(TRACK.x[k], TRACK.y[k]) : ctx.lineTo(TRACK.x[k], TRACK.y[k]);
    }
};

const fmtLap = (sec: number) => {
    const m = Math.floor(sec / 60), s = sec - m * 60;
    return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
};

const telemetry: FrameDef<{ q: number; lapT: number; sector: number; flash: number[]; colors: RGB[]; avg: number }> = {
    init: () => {
        let sum = 0;
        for (let i = 0; i < TRACK_N; i++) sum += 1 / (0.45 + 0.55 * TRACK.spd[i]);
        return { q: 0, lapT: 0, sector: 0, flash: [0, 0, 0], colors: [SECTOR_COLORS[1], SECTOR_COLORS[1], SECTOR_COLORS[1]], avg: sum / TRACK_N };
    },
    step: (s, { dt, rnd }) => {
        const i = ((Math.floor(s.q * TRACK_N) % TRACK_N) + TRACK_N) % TRACK_N;
        s.q += ((0.45 + 0.55 * TRACK.spd[i]) * dt) / (LAP_SECONDS * s.avg);
        s.lapT += dt;
        if (s.q >= 1) { s.q -= 1; s.lapT = 0; }
        const sector = Math.floor(s.q * 3);
        if (sector !== s.sector) {
            const r = rnd();
            s.colors[s.sector] = SECTOR_COLORS[r < 0.3 ? 0 : r < 0.75 ? 1 : 2];
            s.flash[s.sector] = 1;
            s.sector = sector;
        }
        for (let k = 0; k < 3; k++) s.flash[k] = Math.max(0, s.flash[k] - dt * 0.6);
    },
    draw: (s, { ctx, t, accent }) => {
        if (!drawBody(s, ctx, 'te', null)) return;
        sweepBody(ctx, 'te', t + 1.6, 6.6, 2.2, 0.5);
        ctx.lineJoin = 'round'; ctx.lineCap = 'butt';

        // Geçilen sektör kendi renginde yanar
        for (let k = 0; k < 3; k++) {
            if (s.flash[k] <= 0) continue;
            trackPath(ctx, (k * TRACK_N) / 3, ((k + 1) * TRACK_N) / 3);
            ctx.strokeStyle = rgba(s.colors[k], 0.5 * s.flash[k]); ctx.lineWidth = 7.8; ctx.stroke();
        }

        // Hız verisiyle renklenen yarış çizgisi
        ctx.lineWidth = 0.9;
        for (let i = 0; i < TRACK_N; i += 4) {
            trackPath(ctx, i, i + 4);
            ctx.strokeStyle = rgba(telemetryColor(TRACK.spd[(i + 2) % TRACK_N]), 0.9); ctx.stroke();
        }

        const at = (q: number): [number, number] => {
            const f = (((q % 1) + 1) % 1) * TRACK_N, i = Math.floor(f), k = f - i, j = (i + 1) % TRACK_N;
            return [lerp(TRACK.x[i], TRACK.x[j], k), lerp(TRACK.y[i], TRACK.y[j], k)];
        };

        // Hayalet tur
        const gap = 0.022 * Math.sin(t * 0.37);
        const heading = (q: number) => { const a = at(q - 0.004), b = at(q + 0.004); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
        const [gx, gy] = at(s.q + gap);
        ctx.save(); ctx.globalAlpha = 0.42; drawBike(s, ctx, gx, gy, heading(s.q + gap), 11, [235, 240, 250], 'ghost'); ctx.restore();

        // Sürücü ve izi
        ctx.lineCap = 'round';
        for (let j = 24; j > 0; j--) {
            const [x0, y0] = at(s.q - j * 0.0035), [x1, y1] = at(s.q - (j - 1) * 0.0035);
            ctx.strokeStyle = rgba(accent, (1 - j / 24) * 0.9); ctx.lineWidth = 3 * (1 - j / 30);
            ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        const [rx, ry] = at(s.q);
        ctx.globalCompositeOperation = 'lighter';
        bloom(ctx, rx, ry, 8, accent, 0.9);
        ctx.globalCompositeOperation = 'source-over';
        drawBike(s, ctx, rx, ry, heading(s.q), 11.5, accent);

        // Yayın etiketi: tur süresi ve hayalete göre fark
        if (showText(ctx)) {
            ctx.fillStyle = rgba(accent, 1);
            ctx.beginPath(); ctx.arc(-30.2, 112.8, 1.7, 0, TAU); ctx.fill();
            ctx.textBaseline = 'middle';
            ctx.font = '700 7px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
            ctx.fillText(fmtLap(s.lapT * (99.4 / LAP_SECONDS)), -26.5, 113.2);
            const delta = -gap * 18;
            ctx.font = '700 5px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.textAlign = 'right'; ctx.fillStyle = delta <= 0 ? '#a855f7' : '#facc15';
            ctx.fillText(`${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(3)}`, 32, 113.4);
        }
    },
};

const hairline = (ctx: CanvasRenderingContext2D, r: number, color: string, w = 0.6) => {
    ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
};

// Fasetli pusula ucu: bir yarısı aydınlık, diğeri gölgede
const spike = (ctx: CanvasRenderingContext2D, ang: number, r0: number, r1: number, half: number, light: string, dark: string) => {
    const tip = [r1 * Math.cos(ang), r1 * Math.sin(ang)], mid = [(r0 - 2) * Math.cos(ang), (r0 - 2) * Math.sin(ang)];
    for (const [side, fill] of [[-1, light], [1, dark]] as [number, string][]) {
        const b = ang + side * half;
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(r0 * Math.cos(b), r0 * Math.sin(b)); ctx.lineTo(mid[0], mid[1]); ctx.closePath(); ctx.fill();
    }
};

// ============================================================================
// KONVOY LİDERİ — 10 arkadaşını davet edip kayıt yaptıranlara özel.
// Siyah krom gövde ve şampanya altını pahlar; halkada her arkadaş için bir far yuvası yanar.
// Tema renginde lider (kullanıcı) önde, 10 sürücü zikzak düzende arkasından gelir.
// Birkaç saniyede bir bütün farlar sırayla selektör yapar ve dışa ışık dalgası yayılır.
// env.level (0-10): kaç arkadaşın katıldığı; 10'un altında çerçeve ilerleme önizlemesi olarak çizilir.
// ============================================================================

const HEADLIGHT: RGB = [255, 244, 214];
const TAILLIGHT: RGB = [255, 40, 40];
const CONVOY_SLOTS = 10;
const CONVOY_LANE = 82.5;
const SOCKET_R = 92;
const SALUTE_EVERY = 5.5;

// Yuvalar tepedeki armanın iki yanından başlar
const socketAngle = (k: number) => -Math.PI / 2 + ((k + 0.5) / CONVOY_SLOTS) * TAU;
const angGap = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const convoy: FrameDef<{ lead: number; salute: number; dust: Dust[] }> = {
    init: ({ rnd }) => ({
        lead: -Math.PI / 2, salute: 1.2,
        dust: Array.from({ length: 26 }, () => ({
            a: rnd() * TAU, r: 104 + rnd() * 20, w: (0.06 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.9,
        })),
    }),
    step: (s, { dt, t }) => {
        s.lead += (0.85 + 0.15 * Math.sin(t * 0.6)) * dt;
        s.salute = (s.salute + dt) % SALUTE_EVERY;
        for (const d of s.dust) d.a += d.w * dt;
    },
    draw: (s, { ctx, t, accent, level }) => {
        const lit = Math.max(0, Math.min(CONVOY_SLOTS, Math.round(level)));
        const full = lit === CONVOY_SLOTS;
        const warm = mix(accent, [255, 214, 140], 0.45);
        const beam = mix(HEADLIGHT, accent, 0.22);

        // Selektör: farlar sırayla 0.09 sn arayla yanar, ardından dışa dalga
        const saluteOf = (k: number) => {
            const d = s.salute - k * 0.09;
            return d > 0 && d < 0.35 ? Math.sin((Math.PI * d) / 0.35) : 0;
        };
        const wave = (s.salute - 1) / 0.9;

        // Yanan yuvalardan dışa vuran far huzmeleri
        for (let k = 0; k < lit; k++) {
            const a = socketAngle(k), hw = 0.07, f = saluteOf(k);
            const g = ctx.createRadialGradient(0, 0, 96, 0, 0, 124 + 4 * f);
            g.addColorStop(0, rgba(warm, 0.32 + 0.5 * f)); g.addColorStop(1, rgba(warm, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(96 * Math.cos(a - hw * 0.4), 96 * Math.sin(a - hw * 0.4));
            ctx.lineTo(124 * Math.cos(a - hw), 124 * Math.sin(a - hw));
            ctx.lineTo(124 * Math.cos(a + hw), 124 * Math.sin(a + hw));
            ctx.lineTo(96 * Math.cos(a + hw * 0.4), 96 * Math.sin(a + hw * 0.4));
            ctx.closePath(); ctx.fill();
        }
        if (full) {
            const g = ctx.createRadialGradient(0, 0, 96, 0, 0, 116);
            g.addColorStop(0, rgba(accent, 0.22 + 0.08 * Math.sin(t * 1.7))); g.addColorStop(1, rgba(accent, 0));
            annulus(ctx, 96, 116); ctx.fillStyle = g; ctx.fill();
        }

        // Gövde: siyah krom, şampanya altını kuşak ve asfalt konvoy şeridi; yanan farların camı ayrı katmandan açılır
        const lens = image('cv_on');
        if (!lens || !drawBody(s, ctx, 'cv', accent, { keep: 0.12 })) return;
        sweepBody(ctx, 'cv', t + 1.4, 5.8, 2.3, 0.6);
        ctx.setLineDash([2.2, 2.6]); ctx.lineDashOffset = -t * 6;
        hairline(ctx, CONVOY_LANE, rgba(accent, full ? 0.6 : 0.35), 0.45);
        ctx.setLineDash([]); ctx.lineDashOffset = 0;

        // Yanan komşu yuvalar arasında akan enerji
        ctx.lineCap = 'round';
        for (let k = 0; k < lit - 1 + (full ? 1 : 0); k++) {
            const a0 = socketAngle(k), a1 = socketAngle(k + 1);
            const ph = (t * 0.7 + k * 0.37) % 1, pa = lerp(a0 + 0.1, a1 - 0.1, ph);
            bloom(ctx, SOCKET_R * Math.cos(pa), SOCKET_R * Math.sin(pa), 5, mix(accent, WHITE, 0.4), Math.sin(Math.PI * ph));
        }

        // Konvoy: lider önde, katılan arkadaşlar zikzak düzende arkasında; her birinin stop izi
        const rider = (ang: number, r: number, c: RGB, len: number, trail: number, name: string) => {
            for (let i = 0; i < 10; i++) {
                const a0 = ang - 0.05 - i * trail / 10, a1 = a0 - trail / 10;
                ctx.strokeStyle = rgba(TAILLIGHT, (1 - i / 10) * 0.7); ctx.lineWidth = 1.2 * (1 - i / 14);
                ctx.beginPath(); ctx.arc(0, 0, r, a1, a0); ctx.stroke();
            }
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, r * Math.cos(ang + 0.085), r * Math.sin(ang + 0.085), len * 0.62, HEADLIGHT, 0.85);
            ctx.globalCompositeOperation = 'source-over';
            drawBike(s, ctx, r * Math.cos(ang), r * Math.sin(ang), ang + Math.PI / 2, len, c, name);
        };
        ctx.save();
        annulus(ctx, 78, 87); ctx.clip();
        ctx.lineCap = 'butt';
        for (let i = lit; i >= 1; i--) {
            const ang = s.lead - i * 0.235 + 0.02 * Math.sin(t * 2.2 + i);
            rider(ang, CONVOY_LANE + (i % 2 ? 1.9 : -1.9), [206, 212, 222], 9.5, 0.12, 'mate');
        }
        rider(s.lead, CONVOY_LANE, accent, 11.5, 0.24, 'lead');
        ctx.restore();

        // Yanan farlar: prizmalı cam render'ı, lider geçerken ve selektörde parlayan hüzme
        if (lit) {
            const lamps = cachedLayer(s, 'lamps', String(lit), ctx, g => {
                g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 131, -Math.PI / 2, -Math.PI / 2 + (lit / CONVOY_SLOTS) * TAU); g.closePath(); g.clip();
                drawFit(g, lens, UP.cv.on);
            });
            drawLayer(ctx, lamps, FULL);
        }
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < lit; k++) {
            const a = socketAngle(k), x = SOCKET_R * Math.cos(a), y = SOCKET_R * Math.sin(a);
            const pass = Math.exp(-((angGap(a, s.lead) / 0.16) ** 2)), f = saluteOf(k);
            bloom(ctx, x, y, 10 + 6 * pass + 10 * f, beam, 0.42 + 0.35 * pass + 0.5 * f);
            if (f > 0.4) glint4(ctx, x, y, 6 + 7 * f, f, 0.2 + t * 0.4, HEADLIGHT);
        }
        ctx.restore();

        // Selektör dalgası
        if (full && wave > 0 && wave < 1) {
            ctx.strokeStyle = rgba(warm, (1 - wave) * 0.85); ctx.lineWidth = 2.4 * (1 - wave) + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, 100 + 27 * (1 - (1 - wave) * (1 - wave)), 0, TAU); ctx.stroke();
        }

        // Arma: katılan arkadaş sayısı, kalkanın siyah minesinde şampanya altını rakam
        const gold = ctx.createLinearGradient(-8, -109, 8, -97);
        gold.addColorStop(0, '#fff7e4'); gold.addColorStop(0.5, '#e3c893'); gold.addColorStop(1, '#9a7a46');
        ctx.font = `italic 900 ${full ? 11 : 12}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(String(lit), -0.2, -102.6);
        ctx.fillStyle = full ? gold : 'rgba(217,192,143,.8)'; ctx.fillText(String(lit), -0.6, -103.1);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; bloom(ctx, 0, -94.5, 6 + Math.sin(t * 2), accent, full ? 0.75 : 0.4); ctx.restore();

        // Altın tozu (tam açıldığında)
        if (full) {
            for (const d of s.dust) {
                const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + d.ph);
                ctx.fillStyle = rgba(mix(accent, [214, 192, 143], 0.5), 0.25 + 0.7 * tw);
                ctx.beginPath(); ctx.arc(d.r * Math.cos(d.a), d.r * Math.sin(d.a) + 2 * Math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU); ctx.fill();
            }
        }

    },
};

// ============================================================================
// YOL HİKÂYECİSİ — 10 paylaşım yapanlara özel.
// Profil fotoğrafının çevresinde dönen 35 mm film şeridi: her paylaşım bir kareyi yol sahnesiyle doldurur.
// Tepede objektif rozeti; birkaç saniyede bir flaş patlar ve dolu karelerden beğeni kalpleri yükselir.
// env.level (0-10): paylaşım sayısı; 10'un altında boş kareler negatif film olarak kalır.
// ============================================================================

const STORY_CELLS = 10;
const STORY_FLASH_EVERY = 5.5;

// Kare sahneleri: gökyüzü üst, gökyüzü ufuk, dağ, yol rengi, güneş/ay
const STORY_SCENES: [string, string, string, string, string][] = [
    ['#ff7a59', '#ffd18a', '#5b2a4a', '#2b2230', '#fff1c4'], // gün batımı
    ['#3d8bfd', '#bfe3ff', '#4f6b5a', '#3a3d42', '#fffbe8'], // öğle
    ['#0b1640', '#3a3f8f', '#141a3a', '#16171c', '#e8ecff'], // gece
    ['#6b4aa8', '#ffb37a', '#3b2f5c', '#2a2633', '#ffe3a8'], // şafak
    ['#e0a04a', '#ffe2a6', '#a8642c', '#5a4632', '#fff6dc'], // çöl
];

interface Heart { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; rot: number }

const heartPath = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 1);
    ctx.bezierCurveTo(-1.6, -0.1, -1.1, -1.6, 0, -0.75);
    ctx.bezierCurveTo(1.1, -1.6, 1.6, -0.1, 0, 1);
    ctx.closePath();
    ctx.restore();
};

const storyScene = (ctx: CanvasRenderingContext2D, k: number, t: number) => {
    const [skyTop, skyLow, hill, road, orb] = STORY_SCENES[k % STORY_SCENES.length];
    const sky = ctx.createLinearGradient(0, -8, 0, 2);
    sky.addColorStop(0, skyTop); sky.addColorStop(1, skyLow);
    ctx.fillStyle = sky; ctx.fillRect(-21, -8, 42, 16);
    const night = k % STORY_SCENES.length === 2;
    if (night) {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (let i = 0; i < 9; i++) ctx.fillRect(-19 + ((i * 37) % 38), -7 + ((i * 13) % 6), 0.5, 0.5);
    }
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(8 - (k % 3) * 7, -3.5 + (k % 2), night ? 1.6 : 2.4, 0, TAU); ctx.fill();
    ctx.fillStyle = hill;
    ctx.beginPath(); ctx.moveTo(-21, 1);
    for (let x = -21; x <= 21; x += 3) ctx.lineTo(x, -0.5 - 2.6 * Math.abs(Math.sin(x * 0.18 + k * 1.7)));
    ctx.lineTo(21, 8); ctx.lineTo(-21, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = road;
    ctx.beginPath(); ctx.moveTo(-1, 0.6); ctx.lineTo(1, 0.6); ctx.lineTo(9, 8); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
    // Akan şerit çizgileri: sahne canlı bir yol görüntüsü gibi akar
    ctx.fillStyle = 'rgba(255,240,190,.9)';
    for (let i = 0; i < 3; i++) {
        const q = (i / 3 + t * 0.6) % 1, y = 1 + 7 * q * q, w = 0.25 + 0.6 * q;
        ctx.fillRect(-w / 2, y, w, 0.5 + 1.6 * q);
    }
};

const storyteller: FrameDef<{ flash: number; hearts: Heart[]; fired: boolean }> = {
    init: () => ({ flash: 1.4, hearts: [], fired: false }),
    step: (s, { dt, rnd, level, t }) => {
        const prev = s.flash;
        s.flash = (s.flash + dt) % STORY_FLASH_EVERY;
        const lit = Math.max(0, Math.min(STORY_CELLS, Math.round(level)));
        if (s.flash < prev && lit > 0) {
            // Flaş: dolu karelerden kalpler yükselir
            const film = t * 0.12;
            for (let i = 0; i < 4 + lit; i++) {
                const k = Math.floor(rnd() * lit), a = film + ((k + 0.5) / STORY_CELLS) * TAU - Math.PI / 2;
                const r = 97 + rnd() * 3, max = 1.3 + rnd() * 0.8;
                s.hearts.push({ x: r * Math.cos(a), y: r * Math.sin(a), vx: Math.cos(a) * 18 + (rnd() - 0.5) * 12, vy: Math.sin(a) * 18 - 22 - rnd() * 14, life: max, max, size: 2.2 + rnd() * 1.8, rot: (rnd() - 0.5) * 0.6 });
            }
        }
        for (const h of s.hearts) {
            h.x += (h.vx + 6 * Math.sin(h.life * 4)) * dt; h.y += h.vy * dt;
            h.vx *= 1 - 1.2 * dt; h.vy = h.vy * (1 - 1.2 * dt) - 8 * dt;
            h.life -= dt;
        }
        s.hearts = s.hearts.filter(h => h.life > 0);
    },
    draw: (s, { ctx, t, accent, level }) => {
        const lit = Math.max(0, Math.min(STORY_CELLS, Math.round(level)));
        const full = lit === STORY_CELLS;
        const film = t * 0.12;
        const flashK = s.flash < 0.35 ? 1 - s.flash / 0.35 : 0;

        if (full) {
            const g = ctx.createRadialGradient(0, 0, 96, 0, 0, 114);
            g.addColorStop(0, rgba(accent, 0.22 + 0.06 * Math.sin(t * 1.6))); g.addColorStop(1, rgba(accent, 0));
            annulus(ctx, 96, 114); ctx.fillStyle = g; ctx.fill();
        }

        // Film şeridi: delikleri ve metal kare çerçeveleriyle render; ışığı sabit kalsın diye sekiz fazlı tablodan döner
        const strip = image('st_film'), gloss = image('st_gloss');
        if (!allReady('st_ring', 'st_shadow') || !strip || !gloss) return;
        drawSpin(ctx, spinner(s, 'film', ctx, strip, UP.st.film), UP.st.film, film / DEG);
        ctx.save();
        ctx.rotate(film);

        // Kareler: dolu kare yol sahnesi, boş kare turuncu negatif film
        for (let k = 0; k < STORY_CELLS; k++) {
            const a = ((k + 0.5) / STORY_CELLS) * TAU - Math.PI / 2;
            ctx.save();
            ctx.rotate(a); ctx.translate(85.7, 0); ctx.rotate(Math.PI / 2);
            ctx.save(); ctx.beginPath(); ctx.roundRect(-19.8, -7.05, 39.6, 14.1, 1.3); ctx.clip();
            if (k < lit) {
                storyScene(ctx, k, t + k * 0.13);
                const vg = ctx.createRadialGradient(0, 0, 6, 0, 0, 24);
                vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.45)');
                ctx.fillStyle = vg; ctx.fillRect(-21, -8, 42, 16);
                // baskının üstündeki cam parlaması
                const gl = ctx.createLinearGradient(-20, -8, 6, 9);
                gl.addColorStop(0, 'rgba(255,255,255,.34)'); gl.addColorStop(0.32, 'rgba(255,255,255,.05)'); gl.addColorStop(0.33, 'rgba(255,255,255,0)');
                ctx.fillStyle = gl; ctx.fillRect(-21, -8, 42, 16);
                if (flashK > 0) { ctx.fillStyle = `rgba(255,255,255,${0.75 * flashK})`; ctx.fillRect(-21, -8, 42, 16); }
            } else {
                ctx.fillStyle = 'rgba(255,190,120,.35)';
                ctx.font = '700 4px ui-monospace, SFMono-Regular, Menlo, monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(String(k + 1).padStart(2, '0'), 0, 0.4);
            }
            ctx.restore();
            if (k < lit) { ctx.strokeStyle = rgba(mix(accent, WHITE, 0.2), 0.95); ctx.lineWidth = 0.55; ctx.beginPath(); ctx.roundRect(-19.9, -7.15, 39.8, 14.3, 1.4); ctx.stroke(); }
            ctx.restore();
        }
        ctx.restore();

        // Netleme halkası, iç bilezik ve objektif gövdesi filmin üstüne gölgesiyle oturur
        drawBody(s, ctx, 'st', null);
        sweepBody(ctx, 'st', t + 1.8, 5.6, 2.2, 0.6);

        // Objektif: diyafram flaşta kısılır; kaplamalı cam tema renginde yansır, ortasında paylaşım sayısı
        ctx.save();
        ctx.translate(0, -101);
        const open = 5.9 - 3.6 * flashK;
        ctx.save();
        ctx.beginPath(); ctx.arc(0, 0, 8.35, 0, TAU); ctx.clip();
        ctx.fillStyle = '#07080b'; ctx.fillRect(-9, -9, 18, 18);
        const glass = ctx.createRadialGradient(-1.6, -1.8, 0.3, 0, 0, open + 0.6);
        glass.addColorStop(0, rgba(mix(accent, WHITE, 0.55), 1)); glass.addColorStop(0.45, rgba(accent, 0.95)); glass.addColorStop(1, rgba(mix(accent, [0, 0, 0], 0.82), 1));
        ctx.fillStyle = glass; ctx.beginPath(); ctx.arc(0, 0, open + 0.6, 0, TAU); ctx.fill();
        ctx.rotate(t * 0.3);
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * TAU, g = ctx.createLinearGradient(open * Math.cos(a), open * Math.sin(a), 9 * Math.cos(a + 0.9), 9 * Math.sin(a + 0.9));
            g.addColorStop(0, '#5b616b'); g.addColorStop(0.25, '#2c3037'); g.addColorStop(1, '#101216');
            ctx.fillStyle = g; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 0.18;
            ctx.beginPath();
            ctx.moveTo(open * Math.cos(a), open * Math.sin(a));
            ctx.lineTo(10 * Math.cos(a - 0.35), 10 * Math.sin(a - 0.35));
            ctx.lineTo(10 * Math.cos(a + 0.8), 10 * Math.sin(a + 0.8));
            ctx.lineTo(open * Math.cos(a + TAU / 8), open * Math.sin(a + TAU / 8));
            ctx.closePath(); ctx.fill(); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#fff';
        ctx.font = `900 ${full ? 6 : 6.6}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (flashK < 0.5) ctx.fillText(String(lit), 0, 0.4);
        ctx.restore();
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        drawLayer(ctx, cachedLayer(s, 'gloss', '', ctx, g => drawFit(g, gloss, UP.st.gloss)), [-12, -113, 24, 24]);
        if (flashK > 0) {
            bloom(ctx, 11.8, -112.2, 32 * flashK + 6, WHITE, flashK);
            glint4(ctx, 11.8, -112.2, 13 * flashK, flashK, 0.1, [235, 244, 255]);
        }
        ctx.restore();

        // Beğeni kalpleri
        for (const h of s.hearts) {
            const k = clamp(h.life / h.max), grow = clamp((h.max - h.life) / 0.25);
            heartPath(ctx, h.x, h.y, h.size * (0.6 + 0.4 * grow), h.rot);
            ctx.fillStyle = rgba(accent, Math.min(1, k * 1.5));
            ctx.fill();
            ctx.strokeStyle = `rgba(255,255,255,${0.7 * k})`; ctx.lineWidth = 0.3; ctx.stroke();
        }

    },
};

// ============================================================================
// BİN KİLOMETRE — 1000 km yol katedenlere özel.
// Gece mavisi mine ve altın pahlar; minede harita kontur çizgileri akar. Halkada kıvrılan altın rotada
// her 100 km'de bir kilometre taşı durur; tema renginde sürücü rotada ilerler, geçtiği taş parlar.
// Altta mekanik kilometre sayacı birkaç saniyede bir 0999'dan 1000'e döner: altın patlama ve şok dalgası.
// env.level (0-10): katedilen yol / 100 km; 10'un altında taşlar ve rota o kadarıyla yanar.
// ============================================================================

const KM_STONES = 10;
const KM_CYCLE = 7;
const KM_ROLL_AT = 3.2;
const ROUTE_R = 85;
const KM_GOLD: RGB = [255, 210, 110];

const routeR = (a: number) => ROUTE_R + 3.1 * Math.sin(5 * a + 0.6) + 1.4 * Math.sin(11 * a + 1.3);
// Rota tepeden başlar, saat yönünde ilerler; taşlar armanın iki yanından başlar
const routeAngle = (q: number) => -Math.PI / 2 + q * TAU;
const routePt = (q: number): [number, number] => { const a = routeAngle(q), r = routeR(a); return [r * Math.cos(a), r * Math.sin(a)]; };

interface KmSpark { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number }

const kilometre: FrameDef<{ cyc: number; ride: number; burst: KmSpark[]; dust: Dust[] }> = {
    init: ({ rnd }) => ({
        cyc: 0.4, ride: 0, burst: [],
        dust: Array.from({ length: 30 }, () => ({
            a: rnd() * TAU, r: 104 + rnd() * 22, w: (0.06 + rnd() * 0.18) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 1,
        })),
    }),
    step: (s, { dt, rnd, level }) => {
        const prev = s.cyc;
        s.cyc = (s.cyc + dt) % KM_CYCLE;
        const progress = clamp(level / KM_STONES);
        s.ride = (s.ride + dt * 0.11) % 1;
        if (progress < 1) s.ride = Math.min(s.ride, progress);
        if (progress >= 1 && prev < KM_ROLL_AT + 0.45 && s.cyc >= KM_ROLL_AT + 0.45) {
            for (let i = 0; i < 70; i++) {
                const a = (-0.5 + (rnd() - 0.5) * 1.6) * Math.PI, v = 40 + rnd() * 110, max = 0.8 + rnd() * 0.9;
                s.burst.push({ x: (rnd() - 0.5) * 16, y: 96, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 0.6 + rnd() * 1.2 });
            }
        }
        for (const p of s.burst) { p.vy += 90 * dt; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 1.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        s.burst = s.burst.filter(p => p.life > 0);
        for (const d of s.dust) d.a += d.w * dt;
    },
    draw: (s, { ctx, t, accent, level }) => {
        const lit = Math.max(0, Math.min(KM_STONES, Math.round(level)));
        const progress = lit / KM_STONES;
        const full = lit === KM_STONES;
        const sinceRoll = s.cyc - (KM_ROLL_AT + 0.45);
        const flash = full && sinceRoll >= 0 && sinceRoll < 0.9 ? 1 - sinceRoll / 0.9 : 0;

        // Dönen altın ışık huzmeleri ve hale (tam açıldığında)
        if (full) {
            const g = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
            g.addColorStop(0, rgba(KM_GOLD, 0.55 + 0.3 * flash)); g.addColorStop(1, rgba(KM_GOLD, 0));
            ctx.save();
            ctx.rotate(t * 0.08);
            ctx.fillStyle = g;
            for (let i = 0; i < 24; i++) {
                const a = (i / 24) * TAU, hw = i % 2 ? 0.03 : 0.055, R = i % 2 ? 116 : 128;
                ctx.beginPath();
                ctx.moveTo(95 * Math.cos(a - hw * 0.5), 95 * Math.sin(a - hw * 0.5));
                ctx.lineTo(R * Math.cos(a - hw), R * Math.sin(a - hw));
                ctx.lineTo(R * Math.cos(a + hw), R * Math.sin(a + hw));
                ctx.lineTo(95 * Math.cos(a + hw * 0.5), 95 * Math.sin(a + hw * 0.5));
                ctx.closePath(); ctx.fill();
            }
            ctx.restore();
            const h = ctx.createRadialGradient(0, 0, 94, 0, 0, 116);
            h.addColorStop(0, rgba(accent, 0.3 + 0.08 * Math.sin(t * 1.6))); h.addColorStop(1, rgba(accent, 0));
            annulus(ctx, 94, 116); ctx.fillStyle = h; ctx.fill();
        }

        // Gövde: mineli kadran; katedilen yol altınla dolar, geçilen kilometre taşları mineyle parlar
        const route = image('km_route'), stone = image('km_stone'), cap = image('km_mask');
        if (!route || !stone || !cap) return;
        const ready = drawBody(s, ctx, 'km', null, { key: `${lit}|${accent.join(',')}`, over: g => {
            const cut = (a: number, b: number) => { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 131, -Math.PI / 2 + a * TAU, -Math.PI / 2 + b * TAU); g.closePath(); g.clip(); };
            if (progress < 1) { g.save(); cut(progress, 1); drawFit(g, multiplied('km_off', stone, [66, 74, 104]), UP.km.stone); g.restore(); }
            if (progress > 0) { g.save(); cut(0, progress); drawFit(g, route, UP.km.route); drawFit(g, stone, UP.km.stone); tintOver(g, stone, UP.km.stone, cap, UP.km.mask, accent, 0.14); g.restore(); }
        } });
        if (!ready) return;
        sweepBody(ctx, 'km', t + 1.2, 5.4, 2.4, 0.65);

        // Altın yolun üzerinde akan şerit çizgileri
        if (progress > 0) {
            ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            ctx.beginPath();
            for (let i = 0, n = Math.max(2, Math.ceil(progress * 240)); i <= n; i++) { const [x, y] = routePt(lerp(0, progress, i / n)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
            ctx.setLineDash([2.6, 5.4]); ctx.lineDashOffset = -t * 14;
            ctx.strokeStyle = 'rgba(255,252,235,.85)'; ctx.lineWidth = 0.6; ctx.stroke();
            ctx.setLineDash([]); ctx.lineDashOffset = 0;
        }

        // Kilometre taşları: sürücü yaklaşırken ve sayaç dönünce ışıldar
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < lit; k++) {
            const q = (k + 0.5) / KM_STONES, [x, y] = routePt(q);
            const near = Math.exp(-((((s.ride - q + 1.5) % 1 - 0.5) / 0.035) ** 2)), a = 0.12 + 0.6 * near + 0.45 * flash;
            bloom(ctx, x, y, 7 + 6 * near + 6 * flash, KM_GOLD, a);
            if (near > 0.5) glint4(ctx, x, y, 5 * near, near, 0.3, [255, 238, 190]);
        }
        ctx.restore();

        // Sürücü: rotada ilerleyen tema renginde ışık ve altın kıvılcım izi
        if (progress > 0) {
            for (let j = 14; j > 0; j--) {
                const q = s.ride - j * 0.004;
                if (q < 0) continue;
                const [x, y] = routePt(q);
                ctx.fillStyle = rgba(mix(KM_GOLD, WHITE, 0.3), (1 - j / 14) * 0.8);
                ctx.beginPath(); ctx.arc(x, y, 1.6 * (1 - j / 18), 0, TAU); ctx.fill();
            }
            const [rx, ry] = routePt(s.ride);
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, rx, ry, 9, accent, 1);
            ctx.globalCompositeOperation = 'source-over';
            const [px, py] = routePt(s.ride - 0.004), [qx, qy] = routePt(s.ride + 0.004);
            drawBike(s, ctx, rx, ry, Math.atan2(qy - py, qx - px), 11, accent);
        }

        // Mekanik kilometre sayacı: tamburlar 0999'dan 1000'e kademeli döner
        const shown = full ? 1000 : lit * 100;
        const roll = full ? clamp((s.cyc - KM_ROLL_AT) / 0.45) : 1;
        const from = full ? 999 : shown, to = shown;
        ctx.save();
        ctx.translate(0, 96);
        ctx.font = '800 7.4px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const fd = String(from).padStart(4, '0'), td = String(to).padStart(4, '0');
        for (let i = 0; i < 4; i++) {
            const cx = -14.3 + i * 6.4;
            ctx.save();
            ctx.beginPath(); ctx.rect(cx - 2.9, -5, 5.8, 10); ctx.clip();
            const g = ctx.createLinearGradient(0, -5, 0, 5);
            g.addColorStop(0, '#000'); g.addColorStop(0.5, '#1b1f2a'); g.addColorStop(1, '#000');
            ctx.fillStyle = g; ctx.fillRect(cx - 2.9, -5, 5.8, 10);
            // Sağdaki tambur önce döner, soldakiler kademeli olarak takip eder
            const k = fd[i] === td[i] ? 1 : clamp(roll * 1.6 - (3 - i) * 0.2);
            const e = 1 - (1 - k) ** 3;
            ctx.fillStyle = i === 0 && full ? rgba(mix(accent, WHITE, 0.25), 1) : '#f4f1e8';
            if (e < 1) ctx.fillText(fd[i], cx, 0.4 - 10 * e);
            ctx.fillText(td[i], cx, 0.4 + 10 * (1 - e));
            ctx.restore();
        }
        ctx.font = '800 4.7px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillStyle = 'rgba(20,9,0,.85)'; ctx.fillText('KM', 14.55, 0.65);
        ctx.fillStyle = '#fff0bf'; ctx.fillText('KM', 14.4, 0.3);
        if (flash > 0) { ctx.globalCompositeOperation = 'lighter'; bloom(ctx, 0, 0, 22, KM_GOLD, flash); ctx.globalCompositeOperation = 'source-over'; }
        ctx.restore();

        // Madalyon: mine ortasında kabartma sayı
        if (full) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; bloom(ctx, 0, -101, 20, KM_GOLD, 0.16 + 0.1 * Math.sin(t * 2) + 0.4 * flash); ctx.restore(); }
        ctx.font = `italic 900 ${full ? 7 : 7.8}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillText(String(shown), 0.1, -101.2);
        const num = ctx.createLinearGradient(0, -105, 0, -98); num.addColorStop(0, '#fff3c8'); num.addColorStop(1, '#e3ac3e');
        ctx.fillStyle = full ? num : 'rgba(243,213,114,.75)'; ctx.fillText(String(shown), -0.2, -101.7);

        // Sayaç dönünce şok dalgası ve altın kıvılcımlar
        if (flash > 0) {
            const q = 1 - flash;
            ctx.strokeStyle = rgba(KM_GOLD, (1 - q) * 0.85); ctx.lineWidth = 2.6 * (1 - q) + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, 100 + 28 * (1 - (1 - q) * (1 - q)), 0, TAU); ctx.stroke();
        }
        for (const p of s.burst) {
            const k = clamp(p.life / p.max);
            ctx.fillStyle = rgba(mix(KM_GOLD, WHITE, 0.4 * k), k);
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
        }
        if (full) {
            for (const d of s.dust) {
                const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + d.ph);
                ctx.fillStyle = rgba(GOLD_DUST, 0.25 + 0.7 * tw);
                ctx.beginPath(); ctx.arc(d.r * Math.cos(d.a), d.r * Math.sin(d.a) + 2 * Math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU); ctx.fill();
            }
        }
    },
};

// ============================================================================
// KURUCU — Motonom'a ilk kaydolan 10 kişiye özel, sıra numaralı çerçeve.
// Pırlanta kesimli prizmatik kristal halka ve platin pahlar: dönen ışık 320 faseti tek tek yakar,
// parlayan fasetler gökkuşağı ışıltısı saçar. Arkada kutup ışığı perdeleri dalgalanır.
// Halkadaki 10 kristal koltuk 10 kurucuyu temsil eder; ışık birkaç saniyede bir 1'den başlayıp
// sırayla ilerler ve kullanıcının numarasında durur: yıldız patlaması, yatay ışık çizgisi, şok dalgası.
// env.level (1-10): kullanıcının kurucu sıra numarası.
// ============================================================================

const FOUNDER_SEATS = 10;
const FOUNDER_CYCLE = 6.5;
const FOUNDER_STEP = 0.17;
const SEAT_R = 97.2;
const AURORA: RGB[] = [[80, 220, 255], [170, 110, 255]];

const hsl = (h: number, s: number, l: number): RGB => {
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => {
        const k = (n + h * 12) % 12;
        return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    return [f(0), f(8), f(4)];
};

const seatAngle = (k: number) => -Math.PI / 2 + ((k + 0.5) / FOUNDER_SEATS) * TAU;

// Dört uzun, dört kısa kollu yıldız parlaması
const flare = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, rot: number, col: RGB, alpha: number) => {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    for (let i = 0; i < 8; i++) {
        const long = i % 2 === 0, len = long ? size : size * 0.5, w = len * (long ? 0.09 : 0.11);
        ctx.save();
        ctx.rotate((i * Math.PI) / 4);
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, rgba(mix(col, WHITE, 0.7), alpha)); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
        ctx.restore();
    }
    ctx.restore();
};

interface Glitter { a: number; r: number; w: number; ph: number; h: number; size: number }

const founder: FrameDef<{ cyc: number; glitter: Glitter[] }> = {
    init: ({ rnd }) => ({
        cyc: 0,
        glitter: Array.from({ length: 44 }, () => ({
            a: rnd() * TAU, r: 101 + rnd() * 26, w: (0.05 + rnd() * 0.2) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, h: rnd(), size: 0.6 + rnd() * 1.1,
        })),
    }),
    step: (s, { dt }) => {
        s.cyc = (s.cyc + dt) % FOUNDER_CYCLE;
        for (const g of s.glitter) g.a += g.w * dt;
    },
    draw: (s, { ctx, t, accent, level }) => {
        const n = Math.max(1, Math.min(FOUNDER_SEATS, Math.round(level)));
        const chase = (s.cyc - 0.4) / FOUNDER_STEP;
        const since = s.cyc - 0.4 - (n - 1) * FOUNDER_STEP;
        const burst = since >= 0 && since < 1.3 ? 1 - since / 1.3 : 0;

        // Kutup ışığı perdeleri: dalgalanan üç bant, çerçevenin dışına taşar
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        [accent, ...AURORA].forEach((col, li) => {
            const g = ctx.createRadialGradient(0, 0, 94, 0, 0, 128);
            g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(0.45, rgba(col, 0.22)); g.addColorStop(1, rgba(col, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            const M = 120;
            for (let i = 0; i <= M; i++) {
                const a = (i / M) * TAU;
                const w = 0.5 + 0.5 * Math.sin(3 * a + t * (0.6 + li * 0.17) + li * 2.1) * Math.sin(5 * a - t * 0.35 + li);
                const r = 104 + 22 * w * w + 3 * Math.sin(9 * a + t * 1.3 + li);
                i ? ctx.lineTo(r * Math.cos(a), r * Math.sin(a)) : ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
            }
            for (let i = M; i >= 0; i--) {
                const a = (i / M) * TAU;
                ctx.lineTo(95 * Math.cos(a), 95 * Math.sin(a));
            }
            ctx.closePath(); ctx.fill();
        });
        ctx.restore();

        // Holografik kristal fasetler ve platin bezel; gezen ışık fasetleri tek tek yakar
        const solitaire = image('fo_own'), ownMask = image('fo_ownmask');
        if (!solitaire || !ownMask || !drawBody(s, ctx, 'fo', null)) return;
        sweepBody(ctx, 'fo', t + 0.8, 3.6, 2.4, 0.85);
        if (ctx.createConicGradient) {
            const pr = ctx.createConicGradient(-t * 0.35, 0, 0);
            ['255,80,120', '255,200,80', '90,240,170', '80,170,255', '190,110,255', '255,80,120'].forEach((c, i) => pr.addColorStop(i / 5, `rgba(${c},.2)`));
            ctx.save(); ctx.globalCompositeOperation = 'overlay'; annulus(ctx, 74.8, 94.8); ctx.fillStyle = pr; ctx.fill(); ctx.restore();
        }

        // #01'e özel dönen prizmatik hale
        if (n === 1 && ctx.createConicGradient) {
            const pr = ctx.createConicGradient(t * 0.9, 0, 0);
            ['255,80,120', '255,200,80', '90,240,170', '80,170,255', '190,110,255', '255,80,120'].forEach((c, i) => pr.addColorStop(i / 5, `rgba(${c},.9)`));
            annulus(ctx, 102.2, 103.8); ctx.fillStyle = pr; ctx.fill();
        }

        // Kurucu koltukları: ışık 1'den başlayıp sırayla ilerler, kullanıcının koltuğunda durur
        for (let k = 0; k < FOUNDER_SEATS; k++) {
            const a = seatAngle(k), x = SEAT_R * Math.cos(a), y = SEAT_R * Math.sin(a);
            const own = k === n - 1;
            const passed = k < n && chase >= k ? Math.exp(-(chase - k) * 1.2) : 0;
            if (own) {
                ctx.globalCompositeOperation = 'lighter';
                bloom(ctx, x, y, 15 + 4 * Math.sin(t * 3) + 18 * burst, accent, 0.9);
                ctx.globalCompositeOperation = 'source-over';
                const jewel = sprite(s, 'own', accent.join(','), ctx, 16, 16, g => { drawFit(g, solitaire, UP.fo.own); tintOver(g, solitaire, UP.fo.own, ownMask, UP.fo.ownmask, accent, 0.28); });
                ctx.drawImage(jewel, x - 8, y - 8, 16, 16);
                ctx.globalCompositeOperation = 'lighter'; bloom(ctx, x, y, 8, accent, 0.3 + 0.1 * Math.sin(t * 3) + 0.4 * burst); ctx.globalCompositeOperation = 'source-over';
            } else {
                if (passed > 0.05) { ctx.globalCompositeOperation = 'lighter'; glint4(ctx, x, y, 7 * passed + 2, passed, 0.4, [200, 230, 255]); ctx.globalCompositeOperation = 'source-over'; }
            }
        }

        // Kullanıcının koltuğunda: yıldız parlaması, yatay ışık çizgisi, şok dalgası
        const oa = seatAngle(n - 1), ox = SEAT_R * Math.cos(oa), oy = SEAT_R * Math.sin(oa);
        ctx.globalCompositeOperation = 'lighter';
        flare(ctx, ox, oy, 9 + 3 * Math.sin(t * 2.4) + 20 * burst, t * 0.4, mix(accent, WHITE, 0.3), 0.8);
        if (burst > 0) {
            const g = ctx.createLinearGradient(ox - 70, oy, ox + 70, oy);
            g.addColorStop(0, rgba(accent, 0)); g.addColorStop(0.5, rgba(mix(accent, WHITE, 0.6), burst)); g.addColorStop(1, rgba(accent, 0));
            ctx.fillStyle = g;
            ctx.fillRect(ox - 70, oy - 0.7 * burst - 0.2, 140, 1.4 * burst + 0.4);
        }
        ctx.globalCompositeOperation = 'source-over';
        if (burst > 0) {
            const q = 1 - burst;
            ctx.strokeStyle = rgba(mix(accent, WHITE, 0.4), burst * 0.85); ctx.lineWidth = 2.6 * burst + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, 100 + 28 * (1 - (1 - q) * (1 - q)), 0, TAU); ctx.stroke();
        }

        // Elmas biçimli kristal rozetin sıra numarası
        ctx.save();
        ctx.translate(0, -103);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'italic 900 9.4px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(String(n).padStart(2, '0'), 0, 0.8);
        if (showText(ctx)) {
            ctx.font = '800 2.6px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = rgba(mix(accent, WHITE, 0.55), 1);
            ctx.fillText('KURUCU', 0, -5.6);
        }
        flare(ctx, 10, -8, 5 + 2 * Math.sin(t * 3.1), t * 0.6, WHITE, 0.85);
        ctx.restore();

        // Gökkuşağı ışıltıları
        for (const g of s.glitter) {
            const tw = Math.max(0, Math.sin(t * 2.2 + g.ph)) ** 3;
            if (tw < 0.05) continue;
            const x = g.r * Math.cos(g.a), y = g.r * Math.sin(g.a);
            const c = hsl((g.h + t * 0.05) % 1, 1, 0.7);
            star(ctx, x, y, g.size * 4 * tw, t * 0.5 + g.ph, tw * 0.9);
            ctx.fillStyle = rgba(c, tw);
            ctx.beginPath(); ctx.arc(x, y, g.size * 0.8, 0, TAU); ctx.fill();
        }
    },
};

// ============================================================================
// ROTA ATLASI — 10 rota tamamlayanlara özel.
// Gül altını bir usturlap: gece moru gök minesinde bulutsular süzülür, yıldızlar kırpışır.
// Tamamlanan her rota halkadaki takımyıldızda bir yıldızdır; tema renginde bir kuyruklu yıldız rotaları
// sırayla dolaşıp her yıldızı tutuşturur, kadrandaki iki alidat ibresi onu izler. Çerçevenin çevresinde
// üç armiller halka üç boyutlu döner: arkadan geçerken halkanın ve profil fotoğrafının arkasında kalır.
// 10 rota tamamlanınca kuyruklu yıldız 10. rotadan 1.'ye dönüp takımyıldızı kapatır: yıldızlar birlikte
// parlar, tepedeki askı halkasında kutup yıldızı doğar, şok dalgası yayılır, dışarıda yıldızlar kayar.
// env.level (0-10): tamamlanan rota sayısı; 10'un altında o kadar yıldız yanar.
// ============================================================================

const ATLAS_ROUTES = 10;
const ATLAS_STEP = 0.55; // kuyruklu yıldızın bir rotadan ötekine geçiş süresi (sn)
const ATLAS_HOLD = 2.6; // takımyıldız kapandıktan sonraki final
const ROSE: RGB = [240, 186, 160];
const ROSE_DARK: RGB = [92, 44, 28];
const STARLIGHT: RGB = [222, 230, 255];
const NEBULA: RGB[] = [[132, 84, 255], [255, 84, 182], [64, 196, 255], [96, 70, 210]];

// Takımyıldızın yıldızları: halkanın çevresinde hafif düzensiz, iç ve dış yörüngeler arasında zikzak çizer
const ATLAS_STARS: [number, number][] = [80, 90, 83, 92, 79, 88, 93, 81, 89, 84].map((r, k) => {
    const a = -Math.PI / 2 + ((k + 0.5) / ATLAS_ROUTES) * TAU + [3, -4, 2, -3, 5, -2, 3, -5, 2, -3][k] * DEG;
    return [r * Math.cos(a), r * Math.sin(a)];
});

// u: 0 = 1. yıldız, 9 = 10. yıldız, 10 = takımyıldız kapanıp yeniden 1. yıldız
const atlasPt = (u: number): [number, number] => {
    const k = Math.max(0, Math.floor(u)), f = u - k;
    const a = ATLAS_STARS[k % ATLAS_ROUTES], b = ATLAS_STARS[(k + 1) % ATLAS_ROUTES];
    return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
};

// Armiller halka: ekseni eğik, yassı bir metal levha halkası. Yalnızca ön (front) ya da arka yarısını çizer;
// arka yarı gövdeden önce çizilip halkanın altında kalır, ön yarı en üstte.
const armillary = (
    ctx: CanvasRenderingContext2D, t: number, R: number, w: number, inc: number, node: number,
    front: boolean, alpha: number, ticks: boolean,
) => {
    const N = 120;
    const ci = Math.cos(inc), si = Math.sin(inc), cn = Math.cos(node), sn = Math.sin(node);
    const P = (r: number, th: number): [number, number] => {
        const x0 = r * Math.cos(th), y0 = r * Math.sin(th) * ci;
        return [x0 * cn - y0 * sn, x0 * sn + y0 * cn];
    };
    const face = Math.abs(ci);
    const glint = t * 0.9 + R;
    ctx.lineJoin = 'round';
    for (let i = 0; i < N; i++) {
        const th0 = (i / N) * TAU, th1 = ((i + 1.08) / N) * TAU, thm = ((i + 0.5) / N) * TAU;
        const zm = Math.sin(thm) * si;
        if ((zm >= 0) !== front) continue;
        const depth = (zm + 1) / 2;
        const d = ((thm - glint) % TAU + TAU * 1.5) % TAU - Math.PI;
        const gl = Math.exp(-((d / 0.32) ** 2));
        // Saydamlık yerine renk koyulaşır: üst üste binen dilimler çizgili görünmesin
        const base = mix(ROSE_DARK, ROSE, (0.12 + 0.5 * depth + 0.25 * face) * alpha);
        const col = mix(base, WHITE, 0.7 * gl * alpha);
        const a = 1;
        const [ox0, oy0] = P(R + w / 2, th0), [ox1, oy1] = P(R + w / 2, th1);
        const [ix1, iy1] = P(R - w / 2, th1), [ix0, iy0] = P(R - w / 2, th0);
        // Kenardan bakınca da görünsün diye ortadan ince bir çizgi
        const [cx0, cy0] = P(R, th0), [cx1, cy1] = P(R, th1);
        ctx.strokeStyle = rgba(col, a); ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.moveTo(cx0, cy0); ctx.lineTo(cx1, cy1); ctx.stroke();
        ctx.fillStyle = rgba(col, a);
        ctx.beginPath(); ctx.moveTo(ox0, oy0); ctx.lineTo(ox1, oy1); ctx.lineTo(ix1, iy1); ctx.lineTo(ix0, iy0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = rgba(mix(col, WHITE, 0.55), 0.9); ctx.lineWidth = 0.35;
        ctx.beginPath(); ctx.moveTo(ox0, oy0); ctx.lineTo(ox1, oy1); ctx.stroke();
        ctx.strokeStyle = 'rgba(40,16,8,.9)'; ctx.lineWidth = 0.45;
        ctx.beginPath(); ctx.moveTo(ix0, iy0); ctx.lineTo(ix1, iy1); ctx.stroke();
    }
    if (ticks && face > 0.15) {
        ctx.strokeStyle = `rgba(70,30,15,${0.45 * face})`; ctx.lineWidth = 0.3;
        ctx.beginPath();
        for (let i = 0; i < 36; i++) {
            const th = (i / 36) * TAU;
            if ((Math.sin(th) * si >= 0) !== front) continue;
            const inset = i % 3 === 0 ? 0.5 : 1.6;
            const [x0, y0] = P(R - w / 2 + inset, th), [x1, y1] = P(R + w / 2 - 0.5, th);
            ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
        }
        ctx.stroke();
    }
};

// Halka üzerindeki gezegen: ön yarıdaysa halkayla birlikte önde çizilir
const armillaryBead = (
    ctx: CanvasRenderingContext2D, R: number, inc: number, node: number, th: number, front: boolean,
    col: RGB, size: number, glow: number,
) => {
    const z = Math.sin(th) * Math.sin(inc);
    if ((z >= 0) !== front) return;
    const x0 = R * Math.cos(th), y0 = R * Math.sin(th) * Math.cos(inc);
    const x = x0 * Math.cos(node) - y0 * Math.sin(node), y = x0 * Math.sin(node) + y0 * Math.cos(node);
    const k = 0.6 + 0.4 * (z / R + 1) / 2;
    ctx.globalCompositeOperation = 'lighter';
    bloom(ctx, x, y, glow * k, col, 0.9 * k);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createRadialGradient(x - size * 0.35, y - size * 0.35, 0, x, y, size);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, rgba(mix(col, WHITE, 0.35), 1)); g.addColorStop(1, rgba(mix(col, [0, 0, 0], 0.45), 1));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, size * k, 0, TAU); ctx.fill();
};

interface Meteor { x: number; y: number; vx: number; vy: number; life: number; max: number }
interface SkyStar { a: number; r: number; ph: number; size: number }

const atlas: FrameDef<{ cyc: number; sky: SkyStar[]; dust: Dust[]; meteors: Meteor[]; nextMeteor: number; sparks: KmSpark[] }> = {
    init: ({ rnd }) => ({
        cyc: 0, meteors: [], nextMeteor: 1.2, sparks: [],
        sky: Array.from({ length: 90 }, () => ({ a: rnd() * TAU, r: 75.5 + rnd() * 19, ph: rnd() * TAU, size: 0.25 + rnd() ** 2 * 0.75 })),
        dust: Array.from({ length: 36 }, () => ({
            a: rnd() * TAU, r: 103 + rnd() * 24, w: (0.04 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.45 + rnd() * 0.9,
        })),
    }),
    step: (s, { dt, rnd, level }) => {
        const lit = Math.max(0, Math.min(ATLAS_ROUTES, Math.round(level)));
        const full = lit === ATLAS_ROUTES;
        const cycle = full ? ATLAS_ROUTES * ATLAS_STEP + ATLAS_HOLD : Math.max(0, lit - 1) * ATLAS_STEP + 1.8;
        const prev = s.cyc;
        s.cyc = (s.cyc + dt) % cycle;
        // Takımyıldız kapandığı an kutup yıldızından kıvılcımlar saçılır
        const closeAt = ATLAS_ROUTES * ATLAS_STEP;
        if (full && prev < closeAt && s.cyc >= closeAt) {
            for (let i = 0; i < 46; i++) {
                const a = rnd() * TAU, v = 30 + rnd() * 75, max = 0.9 + rnd() * 0.9;
                s.sparks.push({ x: 0, y: -121, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: max, max, size: 0.5 + rnd() * 1.1 });
            }
        }
        for (const p of s.sparks) { p.vy += 60 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
        s.sparks = s.sparks.filter(p => p.life > 0);
        for (const d of s.dust) d.a += d.w * dt;
        if (full && (s.nextMeteor -= dt) <= 0) {
            s.nextMeteor = 1.1 + rnd() * 1.8;
            const a = rnd() * TAU, dir = a + Math.PI / 2 * (rnd() < 0.5 ? 1 : -1) + (rnd() - 0.5) * 0.5, v = 150 + rnd() * 70, max = 0.5 + rnd() * 0.25;
            s.meteors.push({ x: 124 * Math.cos(a), y: 124 * Math.sin(a), vx: Math.cos(dir) * v, vy: Math.sin(dir) * v, life: max, max });
        }
        for (const m of s.meteors) { m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt; }
        s.meteors = s.meteors.filter(m => m.life > 0);
    },
    draw: (s, { ctx, t, accent, level }) => {
        const lit = Math.max(0, Math.min(ATLAS_ROUTES, Math.round(level)));
        const full = lit === ATLAS_ROUTES;
        const travelEnd = full ? ATLAS_ROUTES : Math.max(0, lit - 1);
        const u = lit ? Math.min(travelEnd, s.cyc / ATLAS_STEP) : -1;
        const since = full ? s.cyc - ATLAS_ROUTES * ATLAS_STEP : -1;
        const fin = since >= 0 ? Math.exp(-since * 1.5) : 0;
        const glowC = mix(accent, NEBULA[0], 0.45);

        // Takımyıldız tamamken dışarıda mor-tema renginde hale
        if (full) {
            const h = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
            h.addColorStop(0, rgba(glowC, 0.34 + 0.08 * Math.sin(t * 1.4) + 0.35 * fin)); h.addColorStop(1, rgba(glowC, 0));
            annulus(ctx, 96, 128); ctx.fillStyle = h; ctx.fill();
            for (const d of s.dust) {
                const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + d.ph);
                const x = d.r * Math.cos(d.a), y = d.r * Math.sin(d.a);
                if (d.size > 1.1) { star(ctx, x, y, d.size * 3.4 * tw, d.ph, 0.35 + 0.6 * tw); continue; }
                const c = d.ph < 0.8 ? accent : d.ph < 4.2 ? STARLIGHT : ROSE;
                ctx.fillStyle = rgba(mix(c, WHITE, 0.4), 0.2 + 0.7 * tw);
                ctx.beginPath(); ctx.arc(x, y, d.size * (0.6 + 0.4 * tw), 0, TAU); ctx.fill();
            }
        }

        // Armiller halkalar: biri hep var, ikisi 10 rota tamamlanınca eklenir
        const rings: { R: number; w: number; inc: number; node: number; alpha: number; ticks: boolean }[] = [
            { R: 112, w: 5.6, inc: (74 + 4 * Math.sin(t * 0.23)) * DEG, node: (-16 + 5 * Math.sin(t * 0.17)) * DEG, alpha: full ? 1 : 0.75, ticks: true },
        ];
        if (full) {
            rings.push({ R: 107, w: 3.8, inc: t * 0.42, node: 64 * DEG, alpha: 0.95, ticks: false });
            rings.push({ R: 103.5, w: 2.8, inc: 60 * DEG, node: 148 * DEG + t * 0.06, alpha: 0.9, ticks: false });
        }
        const beads = (front: boolean) => {
            const A = rings[0];
            armillaryBead(ctx, A.R, A.inc, A.node, t * 0.5, front, accent, 2.2, 9);
            if (full) {
                const C = rings[2];
                armillaryBead(ctx, C.R, C.inc, C.node, -t * 0.8 + 2, front, STARLIGHT, 1.4, 5);
            }
        };
        ctx.save();
        annulus(ctx, 72, 140); ctx.clip();
        for (const r of rings) armillary(ctx, t, r.R, r.w, r.inc, r.node, false, r.alpha * 0.85, r.ticks);
        beads(false);
        ctx.restore();

        // Gövde: aventürin gök, gül altını derece kadranı; tamamlanan rotaların yıldızları pırlantayla dolar
        const stars = image('at_star'), dial = image('at_ring');
        if (!stars || !dial || !drawBody(s, ctx, 'at', null, { key: String(lit), over: g => {
            if (!lit) return;
            g.save(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 131, -Math.PI / 2, -Math.PI / 2 + (lit / ATLAS_ROUTES) * TAU); g.closePath(); g.clip(); drawFit(g, stars, UP.at.star); g.restore();
        } })) return;
        sweepBody(ctx, 'at', t + 1.5, 6.2, 2.4, 0.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const st of s.sky) {
            const tw = 0.5 + 0.5 * Math.sin(t * 1.9 + st.ph * 3), a = st.a + t * 0.018;
            ctx.fillStyle = rgba(STARLIGHT, 0.15 + 0.7 * tw * tw);
            ctx.beginPath(); ctx.arc(st.r * Math.cos(a), st.r * Math.sin(a), st.size * (0.7 + 0.3 * tw), 0, TAU); ctx.fill();
        }
        ctx.restore();

        // Takımyıldız çizgileri: tamamlanan rotalar arasında gül altını, kalanlar kesik çizgi
        ctx.lineCap = 'round';
        for (let k = 0; k < ATLAS_ROUTES; k++) {
            const closing = k === ATLAS_ROUTES - 1;
            const [ax, ay] = ATLAS_STARS[k], [bx, by] = ATLAS_STARS[(k + 1) % ATLAS_ROUTES];
            const done = closing ? full : k + 1 < lit;
            if (!done) {
                if (closing) continue;
                ctx.setLineDash([1.1, 1.9]); ctx.strokeStyle = 'rgba(200,190,255,.24)'; ctx.lineWidth = 0.55;
                ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
                ctx.setLineDash([]);
                continue;
            }
            // Kapanış çizgisi kuyruklu yıldızın arkasından çizilir
            const reach = closing ? clamp(u - (ATLAS_ROUTES - 1)) : 1;
            if (reach <= 0) continue;
            const ex = lerp(ax, bx, reach), ey = lerp(ay, by, reach);
            const fresh = u >= k + 1 ? Math.exp(-(u - k - 1) * 0.9) : u > k ? 1 : 0;
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(glowC, 0.2 + 0.25 * fresh + 0.5 * fin); ctx.lineWidth = 2.6 + 2 * fin;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = rgba(mix(ROSE, WHITE, 0.3 + 0.5 * fresh + 0.5 * fin), 0.85); ctx.lineWidth = 0.75;
            ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
        }

        // Yıldızlar: tamamlanan her rota bir yıldız; kuyruklu yıldız geçerken tutuşur
        for (let k = 0; k < ATLAS_ROUTES; k++) {
            const [x, y] = ATLAS_STARS[k];
            if (k >= lit) continue;
            const ign = u >= k ? Math.exp(-(u - k) * ATLAS_STEP * 2.4) : 0;
            const b = Math.min(1.4, ign + fin);
            const tw = 0.85 + 0.15 * Math.sin(t * 3.1 + k * 1.7);
            const col = mix(accent, STARLIGHT, 0.55);
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, x, y, (6 + 6 * b) * tw, col, 0.3 + 0.55 * b);
            glint4(ctx, x, y, (2.6 + 4.4 * b) * tw, Math.min(1, 0.45 + 0.6 * b), 0, STARLIGHT);
            ctx.globalCompositeOperation = 'source-over';
        }

        // Kuyruklu yıldız: rotaları sırayla dolaşır
        let cometAng = -Math.PI / 2 + t * 0.2;
        if (lit > 0) {
            for (let j = 22; j > 0; j--) {
                const uu = u - j * 0.028;
                if (uu < 0) continue;
                const [x, y] = atlasPt(uu);
                ctx.fillStyle = rgba(mix(accent, WHITE, 0.35), (1 - j / 23) * 0.85);
                ctx.beginPath(); ctx.arc(x, y, 1.5 * (1 - j / 26), 0, TAU); ctx.fill();
            }
            const [cx, cy] = atlasPt(Math.max(0, u));
            cometAng = Math.atan2(cy, cx);
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, cx, cy, 9, accent, 1);
            flare(ctx, cx, cy, 5.5, t * 2, mix(accent, WHITE, 0.4), 0.8);
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 1.4, 0, TAU); ctx.fill();
        }

        // Alidat: kadranda karşılıklı iki ibre kuyruklu yıldızı izler
        for (const off of [0, Math.PI]) {
            const a = cometAng + off;
            // Alidadın camı: halkanın üstünde yarı saydam bir cetvel
            const ca = Math.cos(a), sa = Math.sin(a), px = -sa * 1.8, py = ca * 1.8;
            ctx.fillStyle = 'rgba(255,226,211,.07)';
            ctx.beginPath();
            ctx.moveTo(74 * ca + px, 74 * sa + py); ctx.lineTo(96 * ca + px, 96 * sa + py);
            ctx.lineTo(96 * ca - px, 96 * sa - py); ctx.lineTo(74 * ca - px, 74 * sa - py);
            ctx.closePath(); ctx.fill();
            ctx.strokeStyle = 'rgba(255,226,211,.22)'; ctx.lineWidth = 0.3; ctx.stroke();
            spike(ctx, a, 102.8, 92.8, 0.04, '#ffe2d3', '#8a4a32');
            ctx.fillStyle = rgba(mix(accent, WHITE, 0.3), 1);
            ctx.beginPath(); ctx.arc(100.2 * Math.cos(a), 100.2 * Math.sin(a), 0.9, 0, TAU); ctx.fill();
        }

        // Halkaların ön yarısı
        ctx.save();
        annulus(ctx, 72, 140); ctx.clip();
        for (const r of rings) armillary(ctx, t, r.R, r.w, r.inc, r.node, true, r.alpha, r.ticks);
        beads(true);
        ctx.restore();

        // Askı tacı halkaların önünde kalır
        drawLayer(ctx, cachedLayer(s, 'throne', '', ctx, g => { g.beginPath(); g.rect(-20.5, -127, 41, 31.2); g.clip(); drawFit(g, dial, UP.at.ring); }), [-20.5, -127, 41, 31.2]);

        // Takımyıldız kapanınca şok dalgası
        if (fin > 0.02) {
            const q = 1 - fin;
            const R = 100 + 28 * (1 - (1 - q) * (1 - q));
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(glowC, fin * 0.4); ctx.lineWidth = 7 * fin + 1;
            ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
            ctx.strokeStyle = rgba(mix(glowC, WHITE, 0.6), fin); ctx.lineWidth = 1.8 * fin + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
            // Her rota yıldızından dışarı bir ışık huzmesi fırlar
            const len = 46 * (1 - (1 - q) ** 3);
            for (const [x, y] of ATLAS_STARS) {
                const r = Math.hypot(x, y), ux = x / r, uy = y / r;
                const ex = x + ux * len, ey = y + uy * len;
                const g = ctx.createLinearGradient(x, y, ex, ey);
                g.addColorStop(0, rgba(mix(STARLIGHT, WHITE, 0.5), 0.9 * fin)); g.addColorStop(1, rgba(glowC, 0));
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.moveTo(x - uy * 2.6, y + ux * 2.6); ctx.lineTo(ex - uy * 0.4, ey + ux * 0.4);
                ctx.lineTo(ex + uy * 0.4, ey - ux * 0.4); ctx.lineTo(x + uy * 2.6, y - ux * 2.6);
                ctx.closePath(); ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
        }

        if (showText(ctx)) {
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillStyle = full ? rgba(mix(accent, WHITE, 0.55), 1) : '#f4dccd';
            ctx.font = `800 ${full ? 6.4 : 4.6}px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif`;
            ctx.fillText(full ? '10' : `${lit}/10`, 0, -106);
            ctx.fillStyle = 'rgba(255,214,196,.95)'; ctx.font = '800 2.1px "Inter", system-ui, -apple-system, "Segoe UI", sans-serif';
            ctx.fillText('ROTA', 0, -101.8);
        }

        // Kutup yıldızı: askı halkasının içinde doğar
        if (full) {
            ctx.globalCompositeOperation = 'lighter';
            const p = 0.5 + 0.5 * Math.sin(t * 2.1);
            bloom(ctx, 0, -121, 7 + 3 * p + 16 * fin, mix(accent, STARLIGHT, 0.5), 0.75 + 0.25 * fin);
            flare(ctx, 0, -121, 7 + 2 * p + 20 * fin, 0, STARLIGHT, 0.9);
            if (fin > 0.02) {
                const lg = ctx.createLinearGradient(-70, 0, 70, 0);
                lg.addColorStop(0, rgba(glowC, 0)); lg.addColorStop(0.5, rgba(mix(glowC, WHITE, 0.6), 0.8 * fin)); lg.addColorStop(1, rgba(glowC, 0));
                ctx.fillStyle = lg;
                ctx.beginPath(); ctx.ellipse(0, -121, 70 * (0.4 + 0.6 * fin), 1.2, 0, 0, TAU); ctx.fill();
            }
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -121, 1.2, 0, TAU); ctx.fill();
            for (const p of s.sparks) {
                const k = clamp(p.life / p.max);
                if (p.size > 1.2) star(ctx, p.x, p.y, p.size * 2.8 * k, p.life * 3, k);
                else {
                    ctx.fillStyle = rgba(mix(p.size > 0.9 ? ROSE : STARLIGHT, WHITE, 0.4 * k), k);
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU); ctx.fill();
                }
            }

            // Kayan yıldızlar: yalnızca halkanın dışında
            ctx.save();
            annulus(ctx, 101, 140); ctx.clip();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            for (const m of s.meteors) {
                const k = clamp(m.life / m.max), e = Math.sin(Math.PI * k);
                const tx = m.x - m.vx * 0.12, ty = m.y - m.vy * 0.12;
                const g = ctx.createLinearGradient(m.x, m.y, tx, ty);
                g.addColorStop(0, rgba(STARLIGHT, 0.95 * e)); g.addColorStop(1, rgba(glowC, 0));
                ctx.strokeStyle = g; ctx.lineWidth = 1.1;
                ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(tx, ty); ctx.stroke();
            }
            ctx.restore();
        }
    },
};

// ============================================================================
// ŞEHRİN HÜKÜMDARI — Apexboard şehir sıralamasında üst üste 3 kez 1. olanlara özel.
// Avatar bir "küçük gezegen": etrafında dönen gece şehri (iki katmanlı, paralakslı), çevre yolunda
// akan trafik. Her şampiyonluk bir projektör ve sur tacının bir kulesini yakar; üçüncüsünde
// projektörler tacın arkasında buluşur (taç giyme), şehir baştan sona aydınlanır, havai fişekler patlar.
// ============================================================================

const SOV_TITLES = 3;
const SOV_STRIKE = [0.35, 1.05, 1.75]; // her şampiyonluğun yandığı an (sn)
const SOV_CROWN = 2.55; // taç giyme anı
const SOV_CYCLE = 9.5;
const SOV_FADE = 0.7; // döngü sonunda projektörler söner, hikâye baştan anlatılır
const SOV_P: [number, number] = [0, -114]; // projektörlerin buluştuğu nokta: tacın tam arkası
// Projektörler: sol, sağ, orta = 1., 2., 3. şampiyonluk. [taban açısı, salınım genliği, hızı, fazı, boyu]
const SOV_BEAMS: [number, number, number, number, number][] = [
    [-155 * DEG, 26 * DEG, 0.55, 0, 66],
    [-25 * DEG, 26 * DEG, 0.47, 2, 66],
    [-90 * DEG, 11 * DEG, 0.8, 1, 52],
];
// Taç giyme selamı: [fırlatma anı, açı, patlama yarıçapı]
const SOV_SALVO: [number, number, number][] = [
    [SOV_CROWN - 0.32, -148 * DEG, 113],
    [SOV_CROWN - 0.12, -32 * DEG, 113],
    [SOV_CROWN + 0.1, -104 * DEG, 117],
];
const CITY_R0 = 75; // şehrin zemini (çevre yolunun dış kenarı)
const WARM: RGB = [255, 206, 128];
const SOV_GOLD: RGB = [255, 205, 96];
const BEAM_WHITE: RGB = [255, 236, 196];

const easeOut3 = (k: number) => 1 - (1 - k) ** 3;
const easeInOut3 = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
const angLerp = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

// --- Şehir: bir kez üretilir. Binalar zemine dik durur (küçük gezegen perspektifi) ---

interface CityWin { x: number; y: number; v: number; ph: number; cool: boolean }
interface CityLayer { path: Path2D; wins: CityWin[]; reds: [number, number][]; clocks: [number, number][] }
type UV = [number, number];

// Sol yarısı verilen simetrik siluet
const mirrorUV = (half: UV[]): UV[] => [...half, ...half.slice().reverse().map(([u, v]) => [-u, v] as UV)];

const buildCityLayer = (seed: number, back: boolean): CityLayer => {
    const rnd = mulberry32(seed);
    const path = new Path2D();
    const wins: CityWin[] = [], reds: [number, number][] = [], clocks: [number, number][] = [];
    let a = 0;
    for (let n = 0; ; n++) {
        const kind = back ? 'box'
            : n === 5 || n === 31 ? 'dome' : n === 14 ? 'clock' : n === 23 ? 'cone'
                : n % 9 === 2 ? 'spire' : n % 7 === 4 ? 'stepped' : 'box';
        const w = back ? 3 + rnd() * 4
            : kind === 'dome' ? 12.6 : kind === 'clock' ? 3.8 : kind === 'cone' ? 5.6
                : kind === 'spire' ? 3.2 + rnd() * 1.4 : kind === 'stepped' ? 4.2 + rnd() * 1.2 : 2.6 + rnd() * 3;
        const gap = back ? 0.1 + rnd() * 0.5 : 0.25 + rnd() * 0.8;
        if (a + (w + gap) / CITY_R0 > TAU - 0.01) break;
        const c = a + w / 2 / CITY_R0;
        a += (w + gap) / CITY_R0;
        const cc = Math.cos(c), sc = Math.sin(c);
        const P = (u: number, v: number): [number, number] => [(CITY_R0 + v) * cc - u * sc, (CITY_R0 + v) * sc + u * cc];
        const poly = (pts: UV[], du = 0) => {
            pts.forEach(([u, v], i) => { const [x, y] = P(u + du, v); if (i) path.lineTo(x, y); else path.moveTo(x, y); });
            path.closePath();
        };
        const grid = (half: number, v1: number, du = 0) => {
            const cols = Math.max(1, Math.floor((2 * half - 0.8) / 1.2));
            for (let j = 0; j < cols; j++) {
                const u = du + (j - (cols - 1) / 2) * 1.2;
                for (let v = 1.1; v < v1 - 0.9; v += 1.45) {
                    const [x, y] = P(u, v);
                    wins.push({ x, y, v, ph: rnd() * 40, cool: rnd() < 0.18 });
                }
            }
        };
        const B = -1.6; // taban çevre yolunun altına gömülür
        if (back) {
            const h = 6 + rnd() * 9;
            poly([[-w / 2, B], [-w / 2, h], [w / 2, h], [w / 2, B]]);
            continue;
        }
        switch (kind) {
            case 'dome': {
                // Cami: kubbe, alem ve şerefeli iki minare
                const body: UV[] = [[-4.5, B], [-4.5, 4], [-3.4, 4]];
                for (let i = 0; i <= 12; i++) { const th = Math.PI - (i / 12) * Math.PI; body.push([3.4 * Math.cos(th), 4 + 3.8 * Math.sin(th)]); }
                body.push([4.5, 4], [4.5, B]);
                poly(body);
                poly([[-0.14, 7.6], [-0.14, 9.1], [0.14, 9.1], [0.14, 7.6]]);
                const minaret = mirrorUV([[-0.45, B], [-0.45, 9.6], [-0.75, 9.6], [-0.75, 10.3], [-0.42, 10.3], [-0.42, 12], [0, 14.3]]);
                poly(minaret, -5.75); poly(minaret, 5.75);
                for (const u of [-3, -1.5, 0, 1.5, 3]) { const [x, y] = P(u, 1.7); wins.push({ x, y, v: 1.7, ph: rnd() * 40, cool: false }); }
                break;
            }
            case 'clock': {
                poly(mirrorUV([[-1.6, B], [-1.6, 12], [-1.9, 12], [-1.9, 12.6], [0, 16.2]]));
                clocks.push(P(0, 10.2));
                grid(1.6, 8.6);
                break;
            }
            case 'cone': {
                // Yuvarlak taş kule ve külahı
                poly(mirrorUV([[-2.3, B], [-2.3, 9], [-2.8, 9], [-2.8, 9.7], [-2.2, 9.7], [0, 14.8]]));
                grid(2.3, 8.4);
                break;
            }
            case 'spire': {
                const h = 10 + rnd() * 2.5;
                poly(mirrorUV([[-w / 2, B], [-w / 2, h], [-w / 4, h + 2.2], [-0.18, h + 2.2], [-0.18, h + 5.5]]));
                reds.push(P(0, h + 5.7));
                grid(w / 2, h);
                break;
            }
            case 'stepped': {
                const h = 8 + rnd() * 2.5;
                poly(mirrorUV([[-w / 2, B], [-w / 2, h], [-w * 0.34, h], [-w * 0.34, h + 1.3], [-w * 0.18, h + 1.3],
                    [-w * 0.18, h + 2.6], [-0.35, h + 2.6], [-0.35, h + 4.6], [0, h + 5.2]]));
                grid(w / 2, h + 0.5);
                break;
            }
            default: {
                const h = 3.5 + rnd() ** 1.4 * 8.5;
                if (h > 8 && rnd() < 0.5) {
                    const w2 = w * 0.6, h2 = 1.5 + rnd() * 2.5;
                    poly([[-w / 2, B], [-w / 2, h], [-w2 / 2, h], [-w2 / 2, h + h2], [w2 / 2, h + h2], [w2 / 2, h], [w / 2, h], [w / 2, B]]);
                } else poly([[-w / 2, B], [-w / 2, h], [w / 2, h], [w / 2, B]]);
                grid(w / 2, h);
            }
        }
    }
    return { path, wins, reds, clocks };
};

// Path2D yalnızca tarayıcıda vardır: şehir ilk çizimde üretilir
let CITY: { front: CityLayer; back: CityLayer } | null = null;
const city = () => (CITY ??= { front: buildCityLayer(4021, false), back: buildCityLayer(977, true) });

// Projektör huzmesi: kaynağında dar ve parlak, uzaklaştıkça genişleyip söner
const searchBeam = (ctx: CanvasRenderingContext2D, ox: number, oy: number, ang: number, len: number, col: RGB, a: number) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), ex = ox + ca * len, ey = oy + sa * len, nx = -sa, ny = ca;
    for (const [spread, k] of [[0.1, 0.55], [0.035, 0.85]] as [number, number][]) {
        const w1 = len * spread, w0 = 0.6;
        const g = ctx.createLinearGradient(ox, oy, ex, ey);
        g.addColorStop(0, rgba(mix(col, WHITE, 0.6), a * k));
        g.addColorStop(0.3, rgba(col, a * k * 0.55));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(ox + nx * w0, oy + ny * w0); ctx.lineTo(ex + nx * w1, ey + ny * w1);
        ctx.lineTo(ex - nx * w1, ey - ny * w1); ctx.lineTo(ox - nx * w0, oy - ny * w0);
        ctx.closePath(); ctx.fill();
    }
};

// Sur tacı (corona muralis): Roma'da şehir surlarına ilk çıkana verilen taç. Üç kule = üç şampiyonluk.
const CROWN_TOWERS: { wx: number; wt: number; wb: number; ww: number }[] = [
    { wx: -15.75, wt: -114.2, wb: -108, ww: 2.9 },
    { wx: 15.75, wt: -114.2, wb: -108, ww: 2.9 },
    { wx: 0, wt: -117.5, wb: -109.5, ww: 3.7 },
];

const archWindow = (ctx: CanvasRenderingContext2D, cx: number, top: number, bottom: number, w: number) => {
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, bottom); ctx.lineTo(cx - w / 2, top + w / 2);
    ctx.arc(cx, top + w / 2, w / 2, Math.PI, 0);
    ctx.lineTo(cx + w / 2, bottom); ctx.closePath();
};

// Orta kulenin bayrağı: tema renginde, dalgalanan çatal flama
const crownFlag = (ctx: CanvasRenderingContext2D, t: number, accent: RGB, rush: number) => {
    ctx.strokeStyle = '#f3d572'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(0, -124.1); ctx.lineTo(0, -129.3); ctx.stroke();
    ctx.fillStyle = '#fff1c2'; ctx.beginPath(); ctx.arc(0, -129.4, 0.55, 0, TAU); ctx.fill();
    const N = 8, L = 7.6, speed = 5 + 5 * rush;
    const wave = (i: number) => Math.sin(t * speed - i * 0.8) * 0.6 * (i / N);
    ctx.beginPath();
    for (let i = 0; i <= N; i++) ctx.lineTo(0.3 + (i / N) * L, -128.9 + wave(i));
    ctx.lineTo(0.3 + L - 1.6, -127.5 + wave(N - 1));
    for (let i = N; i >= 0; i--) ctx.lineTo(0.3 + (i / N) * L, -126.1 - (i / N) * 0.5 + wave(i));
    ctx.closePath();
    const fg = ctx.createLinearGradient(0, -129, 0, -126);
    fg.addColorStop(0, rgba(mix(accent, WHITE, 0.3), 1)); fg.addColorStop(1, rgba(mix(accent, [0, 0, 0], 0.35), 1));
    ctx.fillStyle = fg; ctx.fill();
    ctx.strokeStyle = 'rgba(40,10,10,.6)'; ctx.lineWidth = 0.25; ctx.stroke();
};

// Alt şerit: şehrin adı (ya da ilerleme), yay boyunca harf harf
const cityRibbon = (ctx: CanvasRenderingContext2D, accent: RGB, text: string, drawText: boolean) => {
    const R = 103.7, C = Math.PI / 2;
    let size = 4.2;
    const track = 0.5;
    ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    let widths = [...text].map(ch => ctx.measureText(ch).width);
    let total = widths.reduce((s, w) => s + w, 0) + track * (widths.length - 1);
    const maxText = 2 * 0.36 * R;
    if (total > maxText) {
        size *= maxText / total;
        ctx.font = `800 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
        widths = [...text].map(ch => ctx.measureText(ch).width);
        total = maxText;
    }
    const P = (r: number, a: number): [number, number] => [r * Math.cos(a), r * Math.sin(a)];
    if (!drawText) return;
    // Harfler: soldan sağa, tepeleri merkeze bakar; açık temada şeride kazınmış koyu, koyu temada altın
    const bright = 0.3 * accent[0] + 0.59 * accent[1] + 0.11 * accent[2] > 115;
    const textHalf = total / 2 / R;
    let a = C + textHalf;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [...text].forEach((ch, i) => {
        const da = widths[i] / R;
        const am = a - da / 2;
        ctx.save();
        ctx.translate(R * Math.cos(am), R * Math.sin(am)); ctx.rotate(am - Math.PI / 2);
        ctx.fillStyle = bright ? 'rgba(255,246,214,.75)' : 'rgba(0,0,0,.55)'; ctx.fillText(ch, bright ? 0 : 0.18, 0.34);
        ctx.fillStyle = bright ? '#2c1804' : '#fff1c4'; ctx.fillText(ch, 0, 0);
        ctx.restore();
        a -= da + track / R;
    });
    for (const side of [-1, 1]) {
        const [x, y] = P(R, C + side * (textHalf + 0.045));
        star(ctx, x, y, 2.2, 0, 1);
    }
};

interface Rocket { a: number; r1: number; k: number; dur: number; c: RGB }
interface FwSpark { x: number; y: number; vx: number; vy: number; life: number; max: number; c: RGB; ph: number }
interface FwFlash { x: number; y: number; life: number; c: RGB }
interface SovState { cyc: number; sky: SkyStar[]; dust: Dust[]; rockets: Rocket[]; sparks: FwSpark[]; flashes: FwFlash[]; nextAmb: number }

const sovLit = (level: number) => Math.max(0, Math.min(SOV_TITLES, Math.round(level)));
const sovCycle = (lit: number) => (lit === SOV_TITLES ? SOV_CYCLE : (lit ? SOV_STRIKE[lit - 1] : 0) + 4.2);

const launchRocket = (s: SovState, a: number, r1: number, rnd: () => number, accent: RGB) => {
    const c = rnd() < 0.45 ? SOV_GOLD : rnd() < 0.6 ? mix(accent, WHITE, 0.25) : BEAM_WHITE;
    s.rockets.push({ a, r1, k: 0, dur: 0.42 + rnd() * 0.12, c });
};

const sovereign: FrameDef<SovState> = {
    init: ({ rnd }) => ({
        cyc: 0, rockets: [], sparks: [], flashes: [], nextAmb: 0.8,
        sky: Array.from({ length: 70 }, () => ({ a: rnd() * TAU, r: 84 + rnd() * 11.5, ph: rnd() * TAU, size: 0.22 + rnd() ** 2 * 0.6 })),
        dust: Array.from({ length: 30 }, () => ({
            a: rnd() * TAU, r: 104 + rnd() * 22, w: (0.03 + rnd() * 0.1) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.45 + rnd() * 0.9,
        })),
    }),
    step: (s, { dt, rnd, level, accent }) => {
        const lit = sovLit(level);
        const full = lit === SOV_TITLES;
        const cycle = sovCycle(lit);
        const prev = s.cyc;
        s.cyc = (s.cyc + dt) % cycle;
        const hit = (x: number) => (prev <= s.cyc ? prev < x && x <= s.cyc : x > prev || x <= s.cyc);
        if (full) {
            for (const [at, a, r] of SOV_SALVO) if (hit(at)) launchRocket(s, a, r, rnd, accent);
            // Taç giymeden sonra arada bir şehirden havai fişek yükselir (tacın ve şeridin önüne düşmeyecek açılardan)
            if (s.cyc > SOV_CROWN + 1.4 && s.cyc < SOV_CYCLE - 1.6 && (s.nextAmb -= dt) <= 0) {
                s.nextAmb = 1.1 + rnd() * 1.2;
                const ranges: [number, number][] = [[-172, -120], [-60, -8], [128, 172], [8, 52]];
                const [lo, hi] = ranges[Math.floor(rnd() * ranges.length)];
                launchRocket(s, (lo + rnd() * (hi - lo)) * DEG, 108 + rnd() * 10, rnd, accent);
            }
        }
        for (const r of s.rockets) {
            r.k += dt / r.dur;
            if (r.k < 1) continue;
            const x = r.r1 * Math.cos(r.a), y = r.r1 * Math.sin(r.a);
            s.flashes.push({ x, y, life: 0.5, c: r.c });
            const n = 46;
            for (let i = 0; i < n; i++) {
                const a = (i / n) * TAU + rnd() * 0.16, v = 31 + rnd() * 10, max = 1.1 + rnd() * 0.6;
                s.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, c: rnd() < 0.22 ? BEAM_WHITE : r.c, ph: rnd() * TAU });
            }
            for (let i = 0; i < 10; i++) {
                const a = rnd() * TAU, v = 6 + rnd() * 10, max = 0.7 + rnd() * 0.5;
                s.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, c: SOV_GOLD, ph: rnd() * TAU });
            }
        }
        s.rockets = s.rockets.filter(r => r.k < 1);
        for (const p of s.sparks) {
            p.vx *= 1 - 1.9 * dt; p.vy *= 1 - 1.9 * dt; p.vy += 16 * dt;
            p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        }
        s.sparks = s.sparks.filter(p => p.life > 0);
        for (const f of s.flashes) f.life -= dt;
        s.flashes = s.flashes.filter(f => f.life > 0);
        for (const d of s.dust) d.a += d.w * dt;
    },
    draw: (s, { ctx, t, accent, level, data }) => {
        const lit = sovLit(level);
        const full = lit === SOV_TITLES;
        const cycle = sovCycle(lit);
        const cyc = s.cyc;
        const { front, back } = city();
        const rot = t * 0.045;
        const since = full ? cyc - SOV_CROWN : -1;
        const glory = since >= 0 ? Math.exp(-since * 0.9) : 0;
        const conv = full
            ? easeInOut3(clamp((cyc - SOV_CROWN + 0.3) / 0.6)) * (1 - easeInOut3(clamp((cyc - SOV_CROWN - 1.5) / 1.1)))
            : 0;
        const fadeOut = 1 - clamp((cyc - (cycle - SOV_FADE)) / SOV_FADE);
        const beamC = mix(BEAM_WHITE, accent, 0.18);

        // Projektör ve kule penceresi seviyeleri: her şampiyonluk kendi anında, kısa bir kıvılcım titremesiyle yanar
        const on = SOV_STRIKE.map((at, k) => {
            if (k >= lit) return 0;
            const d = cyc - at;
            if (d < 0) return 0;
            let v = clamp(d / 0.1);
            if (d < 0.32) v *= fhash(Math.floor(d * 36) + k * 17) > 0.3 ? 1 : 0.25;
            return v * fadeOut;
        });
        const towerGlow = SOV_STRIKE.map((at, k) => {
            if (k >= lit) return 0;
            const d = cyc - at;
            const flash = d >= 0 ? Math.exp(-d * 3) : 0;
            return Math.min(1, 0.35 + 0.5 * (d >= 0 ? fadeOut : 0) + 0.4 * flash + 0.3 * glory);
        });

        // Dış hale ve altın toz: yalnızca üç şampiyonluk tamamken
        if (full) {
            const haloC = mix(SOV_GOLD, accent, 0.35);
            const h = ctx.createRadialGradient(0, 0, 96, 0, 0, 128);
            h.addColorStop(0, rgba(haloC, 0.3 + 0.07 * Math.sin(t * 1.3) + 0.4 * glory)); h.addColorStop(1, rgba(haloC, 0));
            annulus(ctx, 96, 128); ctx.fillStyle = h; ctx.fill();
            for (const d of s.dust) {
                const tw = 0.5 + 0.5 * Math.sin(t * 2 + d.ph);
                const x = d.r * Math.cos(d.a), y = d.r * Math.sin(d.a);
                if (d.size > 1.15) { star(ctx, x, y, d.size * 3.2 * tw, d.ph, 0.3 + 0.6 * tw); continue; }
                ctx.fillStyle = rgba(mix(d.ph < 1 ? accent : SOV_GOLD, WHITE, 0.4), 0.2 + 0.7 * tw);
                ctx.beginPath(); ctx.arc(x, y, d.size * (0.6 + 0.4 * tw), 0, TAU); ctx.fill();
            }
        }

        // Gökyüzü: ufukta şehir ışıklarının tema renkli pusu, yukarıda gece laciverti
        const lift = (full ? 1 : 0.45 + 0.15 * lit) + 0.6 * glory;
        const horizon = mix([26, 14, 30], mix(accent, [255, 168, 70], 0.45), clamp(0.42 * lift));
        const sky = ctx.createRadialGradient(0, 0, 73, 0, 0, 96);
        sky.addColorStop(0, rgba(horizon, 1));
        sky.addColorStop(0.32, rgba(mix([22, 16, 44], horizon, 0.45), 1));
        sky.addColorStop(0.66, '#0b1030');
        sky.addColorStop(1, '#04050d');
        annulus(ctx, 73, 96.2); ctx.fillStyle = sky; ctx.fill();
        ctx.save();
        annulus(ctx, 73, 96.2); ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        for (const st of s.sky) {
            const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + st.ph * 3);
            const a = st.a + rot * 0.4;
            ctx.fillStyle = rgba([226, 232, 255], 0.2 + 0.6 * tw * tw);
            ctx.beginPath(); ctx.arc(st.r * Math.cos(a), st.r * Math.sin(a), st.size * (0.8 + 0.3 * tw), 0, TAU); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';

        // Uzak siluet: daha yavaş döner, derinlik verir
        ctx.save();
        ctx.rotate(rot * 0.6);
        ctx.fillStyle = rgba(mix([30, 36, 72], horizon, 0.25), 0.9);
        ctx.fill(back.path);
        ctx.restore();

        // Projektörler: şehrin arkasından yükselir; taç giyerken tacın arkasında buluşur
        const beams = SOV_BEAMS.map(([base, amp, w, ph, len], k) => {
            const ox = 80 * Math.cos(base), oy = 80 * Math.sin(base);
            const sweep = base + amp * Math.sin(t * w + ph);
            const target = Math.atan2(SOV_P[1] - oy, SOV_P[0] - ox);
            const dist = Math.hypot(SOV_P[0] - ox, SOV_P[1] - oy) + 3;
            return { ox, oy, ang: angLerp(sweep, target, conv), len: lerp(len, dist, conv), a: on[k] * (0.85 + 0.15 * Math.sin(t * 7 + k)) };
        });
        const drawBeams = () => {
            ctx.globalCompositeOperation = 'lighter';
            for (const b of beams) if (b.a > 0.01) searchBeam(ctx, b.ox, b.oy, b.ang, b.len, beamC, b.a * (0.75 + 0.35 * glory));
            ctx.globalCompositeOperation = 'source-over';
        };
        drawBeams();

        // Ön siluet: altın kenarlı binalar, pencereler, uçak ikaz lambaları, saat kulesi
        ctx.save();
        ctx.rotate(rot);
        const bg = ctx.createRadialGradient(0, 0, 74, 0, 0, 93);
        bg.addColorStop(0, '#05060a'); bg.addColorStop(1, '#171b2a');
        ctx.fillStyle = bg; ctx.fill(front.path);
        ctx.strokeStyle = rgba(mix(SOV_GOLD, WHITE, 0.2), 0.5 + 0.3 * glory); ctx.lineWidth = 0.28; ctx.lineJoin = 'miter';
        ctx.stroke(front.path);
        const ratio = full ? 0.62 : 0.28 + 0.1 * lit;
        // Taç giyince ışık dalgası zeminden yukarı tırmanır ve bütün şehir bir süre tamamen yanar
        const waveV = since >= 0 ? since * 26 : -10;
        const allOn = glory > 0.3;
        const warmP = new Path2D(), coolP = new Path2D(), hotP = new Path2D();
        front.wins.forEach((w, i) => {
            const lightOn = fhash(i * 3.17 + Math.floor(t * 0.03 + w.ph / 40) * 7.31) < ratio || (allOn && w.v < waveV);
            if (!lightOn) return;
            const hot = Math.abs(w.v - waveV) < 1.8;
            (hot ? hotP : w.cool ? coolP : warmP).rect(w.x - 0.31, w.y - 0.31, 0.62, 0.62);
        });
        ctx.fillStyle = rgba(WARM, 0.92); ctx.fill(warmP);
        ctx.fillStyle = 'rgba(205,226,255,.85)'; ctx.fill(coolP);
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba(mix(WARM, WHITE, 0.7), 1); ctx.fill(hotP);
        for (const [x, y] of front.clocks) bloom(ctx, x, y, 2.6, WARM, 0.6);
        front.reds.forEach(([x, y], i) => {
            const blink = ((t * 0.9 + i * 0.37) % 1) < 0.16;
            if (blink) bloom(ctx, x, y, 2.4, [255, 40, 30], 0.95);
        });
        ctx.globalCompositeOperation = 'source-over';
        for (const [x, y] of front.clocks) {
            ctx.fillStyle = '#fff2d6'; ctx.beginPath(); ctx.arc(x, y, 0.95, 0, TAU); ctx.fill();
            ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 0.18; ctx.stroke();
        }
        for (const [x, y] of front.reds) { ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(x, y, 0.32, 0, TAU); ctx.fill(); }

        // Çevre yolu: iki yönlü trafik ışık izleri
        annulus(ctx, 73, 75.2); ctx.fillStyle = '#08090d'; ctx.fill();
        ctx.setLineDash([0.5, 1.1]); ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 0.12;
        ctx.beginPath(); ctx.arc(0, 0, 74.15, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 16; j++) {
            const dir = j % 2 ? 1 : -1, r = dir > 0 ? 73.65 : 74.65;
            const head = (j / 16) * TAU + fhash(j * 5.3) * 0.3 + dir * t * (0.2 + 0.06 * fhash(j));
            const col: RGB = dir > 0 ? [255, 246, 226] : [255, 52, 40];
            for (const [len, lw, a] of [[0.12, 0.9, 0.22], [0.07, 0.34, 0.95]] as [number, number, number][]) {
                ctx.strokeStyle = rgba(col, a); ctx.lineWidth = lw;
                ctx.beginPath(); ctx.arc(0, 0, r, Math.min(head, head - dir * len), Math.max(head, head - dir * len)); ctx.stroke();
            }
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();
        ctx.restore(); // gökyüzü kırpması

        // Altın iç bilezik, pırlanta sıralı dış kenar ve mine şerit: şehrin üstüne gölgesiyle oturur
        const crown = image('sv_crown'), cmask = image('sv_cmask');
        if (!crown || !cmask || !drawBody(s, ctx, 'sv', accent, { keep: 0.14 })) return;
        sweepBody(ctx, 'sv', t + 1.4, 5.8, 2.4, 0.6 + 0.3 * glory);

        // Taç giyme: altın şok dalgası
        if (glory > 0.02) {
            const q = 1 - glory;
            const R = 100 + 28 * easeOut3(q);
            ctx.globalCompositeOperation = 'lighter';
            ctx.strokeStyle = rgba(SOV_GOLD, glory * 0.4); ctx.lineWidth = 7 * glory + 1;
            ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
            ctx.strokeStyle = rgba(mix(SOV_GOLD, WHITE, 0.6), glory); ctx.lineWidth = 1.6 * glory + 0.4;
            ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
            ctx.globalCompositeOperation = 'source-over';
        }

        // Projektörlerin halkanın dışındaki kısmı ve tacın arkasındaki buluşma parlaması
        ctx.save();
        annulus(ctx, 96.1, 140); ctx.clip();
        drawBeams();
        ctx.restore();
        if (conv > 0.02) {
            ctx.globalCompositeOperation = 'lighter';
            const p = conv * (0.9 + 0.1 * Math.sin(t * 9));
            bloom(ctx, SOV_P[0], SOV_P[1], 12 + 24 * p, mix(beamC, SOV_GOLD, 0.4), 0.85 * p);
            flare(ctx, SOV_P[0], SOV_P[1], 16 + 26 * p, t * 0.35, BEAM_WHITE, p);
            ctx.globalCompositeOperation = 'source-over';
        }

        // Sur tacı: her şampiyonlukta hafif bir yaylanma, taç giyerken daha büyüğü
        let bump = 1;
        SOV_STRIKE.forEach((at, k) => {
            const d = cyc - at;
            if (k < lit && d >= 0 && d < 1.2) bump += 0.035 * Math.sin(d * 19) * Math.exp(-d * 6);
        });
        if (since >= 0 && since < 1.6) bump += 0.07 * Math.sin(since * 16) * Math.exp(-since * 4.5);
        const keep = cachedLayer(s, 'crown', accent.join(','), ctx, g => { drawFit(g, crown, UP.sv.crown); tintOver(g, crown, UP.sv.crown, cmask, UP.sv.cmask, accent, 0.14); });
        const lampC = mix(WARM, accent, 0.35);
        ctx.save();
        ctx.translate(0, -100); ctx.scale(bump, bump); ctx.translate(0, 100);
        if (Math.abs(bump - 1) < 0.0005) drawLayer(ctx, keep, FULL); else ctx.drawImage(keep, -130, -130, 260, 260);
        // Kule pencereleri: her şampiyonluk bir pencereyi yakar
        CROWN_TOWERS.forEach((tw, k) => {
            const g = towerGlow[k];
            if (g <= 0) return;
            const wg = ctx.createLinearGradient(0, tw.wt, 0, tw.wb);
            wg.addColorStop(0, rgba(mix(lampC, WHITE, 0.55 * g), 1)); wg.addColorStop(1, rgba(mix(lampC, [60, 26, 4], 1 - g), 1));
            archWindow(ctx, tw.wx, tw.wt, tw.wb, tw.ww); ctx.fillStyle = wg; ctx.fill();
            ctx.globalCompositeOperation = 'lighter'; bloom(ctx, tw.wx, (tw.wt + tw.wb) / 2, 5 + 7 * g, lampC, 0.2 + 0.45 * g); ctx.globalCompositeOperation = 'source-over';
        });
        if (showText(ctx)) {
            const label = full ? '1' : `${lit}/3`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.font = `700 ${full ? 4.8 : 2.9}px Georgia, "Times New Roman", serif`;
            ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(label, 0.2, -101.75);
            ctx.fillStyle = '#fff1c2'; ctx.fillText(label, 0, -102);
        }
        if (full) crownFlag(ctx, t, accent, glory);
        // Kule yandığında pencereden yayılan altın halka
        ctx.globalCompositeOperation = 'lighter';
        CROWN_TOWERS.forEach((tw, k) => {
            const d = cyc - SOV_STRIKE[k];
            if (k >= lit || d < 0 || d > 0.7) return;
            const q = d / 0.7;
            ctx.strokeStyle = rgba(mix(SOV_GOLD, WHITE, 0.5), 1 - q); ctx.lineWidth = 1.2 * (1 - q) + 0.2;
            ctx.beginPath(); ctx.arc(tw.wx, (tw.wt + tw.wb) / 2, 2 + 13 * easeOut3(q), 0, TAU); ctx.stroke();
        });
        if (glory > 0.02) bloom(ctx, 0, -112, 10 + 14 * glory, mix(SOV_GOLD, WHITE, 0.3), 0.55 * glory);
        ctx.globalCompositeOperation = 'source-over';
        ctx.restore();

        // Şehrin adı (data-label) ya da ilerleme
        const raw = (data.label || '').trim();
        const cityName = raw ? raw.toLocaleUpperCase('tr-TR') : 'APEXBOARD';
        cityRibbon(ctx, accent, full ? cityName : `${cityName} · ${lit}/3`, showText(ctx));

        // Havai fişekler
        if (s.rockets.length || s.sparks.length || s.flashes.length) {
            ctx.save();
            annulus(ctx, 73, 140); ctx.clip();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            for (const r of s.rockets) {
                const k = easeOut3(clamp(r.k)), rr = lerp(86, r.r1, k), rt = lerp(86, r.r1, easeOut3(clamp(r.k - 0.25)));
                const ca = Math.cos(r.a), sa = Math.sin(r.a);
                const g = ctx.createLinearGradient(rt * ca, rt * sa, rr * ca, rr * sa);
                g.addColorStop(0, rgba(r.c, 0)); g.addColorStop(1, rgba(mix(r.c, WHITE, 0.6), 0.95));
                ctx.strokeStyle = g; ctx.lineWidth = 0.7;
                ctx.beginPath(); ctx.moveTo(rt * ca, rt * sa); ctx.lineTo(rr * ca, rr * sa); ctx.stroke();
                ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(rr * ca, rr * sa, 0.55, 0, TAU); ctx.fill();
            }
            for (const f of s.flashes) bloom(ctx, f.x, f.y, 8 + 16 * (1 - f.life / 0.5), f.c, f.life / 0.5);
            for (const p of s.sparks) {
                const k = clamp(p.life / p.max);
                let a = k < 0.6 ? k / 0.6 : 1;
                if (k < 0.35) a *= Math.sin(p.life * 46 + p.ph) > 0 ? 1 : 0.25; // sönerken çıtırdar
                ctx.strokeStyle = rgba(mix(p.c, WHITE, 0.35 * k), a); ctx.lineWidth = 0.35 + 0.75 * k;
                ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.1, p.y - p.vy * 0.1); ctx.stroke();
            }
            ctx.restore();
        }
    },
};

const FRAMES: Record<PremiumFrameId, FrameDef<any>> = {
    'apex': apex,
    'redline': redline,
    'wind-tunnel': windTunnel,
    'night-road': nightRoad,
    'volt': volt,
    'gold': gold,
    'sparks': sparks,
    'hud': hud,
    'pulse': pulse,
    'kustom': kustom,
    'podium': podium,
    'telemetry': telemetry,
    'convoy': convoy,
    'storyteller': storyteller,
    'kilometre': kilometre,
    'founder': founder,
    'atlas': atlas,
    'sovereign': sovereign,
};

// --- RUNTIME: tek bir requestAnimationFrame döngüsü tüm çerçeveleri sürer ---

interface Instance { tick: (dt: number) => void; visible: boolean }

const instances = new Set<Instance>();
let rafId = 0;
let lastTime = 0;
let paused = false;

// Tüm premium çerçeveleri dondurur / devam ettirir (ör. pil tasarrufu modu)
export const setPremiumFramesPaused = (value: boolean) => { paused = value; };

const loop = (now: number) => {
    // rAF zaman damgası döngü başlangıcından önce olabilir: dt asla negatif olmamalı
    const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
    lastTime = now;
    if (!paused) instances.forEach(inst => { if (inst.visible) inst.tick(dt); });
    rafId = instances.size ? requestAnimationFrame(loop) : 0;
};

const parseColor = (ctx: CanvasRenderingContext2D, value: string, fallback: RGB): RGB => {
    ctx.fillStyle = '#000001';
    ctx.fillStyle = value;
    const v = String(ctx.fillStyle);
    if (v === '#000001') return fallback;
    if (v[0] === '#') return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
    const m = v.match(/[\d.]+/g);
    return m ? [+m[0], +m[1], +m[2]] : fallback;
};

// Tema rengini (--moto-accent) canvas'ın bulunduğu yerden okur
export const readAccent = (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): RGB =>
    parseColor(ctx, getComputedStyle(canvas).getPropertyValue('--moto-accent').trim(), [242, 166, 25]);

// Ortak sürücü: görünürlük, "hareketi azalt" ve duraklatma tüm canvas çerçeveleri için burada yönetilir.
// "Hareketi azalt" açıksa tick hiç çağrılmaz, still() tek bir sabit kare çizer.
export const driveFrame = (canvas: HTMLCanvasElement, hooks: { tick: (dt: number) => void; still: () => void }): (() => void) => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hooks.still();
        const ro = new ResizeObserver(() => hooks.still());
        ro.observe(canvas);
        // Blender katmanları sonradan yüklenir; her biri gelince sabit kare yenilenir
        window.addEventListener('mvf-asset', hooks.still);
        return () => { ro.disconnect(); window.removeEventListener('mvf-asset', hooks.still); };
    }
    // Ekranda olduğu bildirilene kadar çizilmez: uzun listelerde açılışta tüm çerçeveler aynı karede çizilip sayfayı kilitlemez
    const inst: Instance = { visible: false, tick: hooks.tick };
    const io = new IntersectionObserver(entries => { inst.visible = entries[entries.length - 1].isIntersecting; });
    io.observe(canvas);
    instances.add(inst);
    if (!rafId) { lastTime = performance.now(); rafId = requestAnimationFrame(loop); }
    return () => {
        io.disconnect();
        instances.delete(inst);
    };
};

export const mountPremiumFrame = (canvas: HTMLCanvasElement, id: PremiumFrameId): (() => void) =>
    mountScene(canvas, FRAMES[id], id.length * 7919 + 13);

// Herhangi bir sahneyi (çerçeve ya da rozet) canvas'a bağlar; dönen fonksiyon temizler
export const mountScene = <S,>(canvas: HTMLCanvasElement, def: FrameDef<S>, seed: number): (() => void) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const readLevel = () => { const v = Number(canvas.dataset.level); return Number.isFinite(v) && canvas.dataset.level !== '' ? v : 10; };
    const env: Env = { ctx, t: 0, dt: 0, accent: [242, 166, 25], rnd: mulberry32(seed), level: readLevel(), data: canvas.dataset };
    const state = def.init(env);
    let frames = 0;

    const render = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const size = canvas.clientWidth;
        const px = Math.round(size * dpr);
        if (!px) return;
        if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
        const k = px / 260;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, px, px);
        ctx.setTransform(k, 0, 0, k, px / 2, px / 2);
        ctx.globalCompositeOperation = 'source-over';
        def.draw(state, env);
    };

    const advance = (dt: number) => { env.dt = dt; env.t += dt; def.step(state, env); };

    env.accent = readAccent(canvas, ctx);
    return driveFrame(canvas, {
        tick: dt => {
            if (frames++ % 45 === 0) { env.accent = readAccent(canvas, ctx); env.level = readLevel(); }
            advance(dt);
            render();
        },
        still: () => {
            // Sahneyi biraz ilerletip anlamlı bir an göster
            if (env.t === 0) for (let i = 0; i < 150; i++) advance(1 / 30);
            env.accent = readAccent(canvas, ctx);
            env.level = readLevel();
            render();
        },
    });
};
