// Rütbe serisi: dövme demirden taçlı beyaz altına yedi kademe. Gövdeler Blender'da render edilir; tema rengi halka, yol
// çizgisi ve mineye canlı işlenir. Kanat, pusula kartı, yol çizgileri, parıltı, kor ve ışıklar canlıdır.

import { FrameDef, RGB, DEG, TAU, clamp, rgba, mix, bloom } from './premiumFrames';
import {
    image, cachedLayer, drawLayer, unitBox, drawFit, lightPass, glint4, tintOver, multiplied, ease,
    JewelGlint, ageGlints, drawGlints, fadeWedge, ringPath, comet,
} from './blenderCore';
import { UP } from './blenderBoxes';

const FULL = [-130, -130, 260, 260];
const GOLD: RGB = [255, 214, 130], WHITE: RGB = [255, 255, 255];
const at = (deg: number, r: number): [number, number] => [r * Math.cos(deg * DEG), -r * Math.sin(deg * DEG)]; // Blender açısı (sola artı)

interface RankState {
    glints: JewelGlint[]; next: number; embers: { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number }[]; acc: number;
    dust: { a: number; r: number; w: number; ph: number; size: number }[]; head: number; vel: number; want: number; turn: number; shock: number;
}

// Taşların konumları: [Blender açısı, yarıçap, parlama boyu]
const ringOf = (n: number, r: number, size: number, a0 = 90, skip: number[] = []): number[][] =>
    Array.from({ length: n }, (_, i) => [a0 + (360 / n) * i, r, size]).filter(g => !skip.includes(((Math.round(g[0]) % 360) + 360) % 360));
const GEMS: number[][][] = [[],
    ringOf(8, 81.3, 3.4, 22.5),
    ringOf(12, 87.4, 3.2, 90, [270]),
    [[90, 91.6, 5.4], [0, 91.6, 5.4], [180, 91.6, 5.4], ...ringOf(24, 91.6, 2.6, 7.5)],
    [...ringOf(8, 92.8, 5.4, 0, [270]), ...ringOf(12, 98.2, 3.4, 15)],
    [...ringOf(54, 75, 2.6), ...ringOf(8, 95.3, 5, 0, [90, 270]), [90, 98.5, 9], [90, 98.5, 7], [90, 106, 4]],
    [...ringOf(56, 74.8, 2.6), ...ringOf(12, 86.5, 4.6, 0, [270]), [90, 97.5, 10], [90, 97.5, 8], [-46, 96.6, 6.5], [226, 96.6, 6.5]],
    [...ringOf(48, 75.6, 3), ...ringOf(64, 96.1, 3, 0), ...ringOf(12, 86.2, 5, 0, [90, 270]), [-48, 98.5, 7.5], [228, 98.5, 7.5],
        [90, 127, 6], [82, 122, 6], [98, 122, 6], [84, 100, 6], [96, 100, 6], [90, 95, 8]],
];
const GLINT_GAP = [0, 1.1, 0.8, 0.5, 0.3, 0.16, 0.13, 0.08];
const EMBERS = [0, 0, 0, 0, 0, 3, 7, 16];
const OUTER = [0, 90, 94, 98, 100, 101, 100, 102];

const rank = (tier: number): FrameDef<RankState> => ({
    init: ({ rnd }) => ({
        glints: [], next: 0.4, embers: [], acc: 0, head: tier === 3 ? 24 : 0, vel: 0, want: 0, turn: 2.4, shock: -1.2,
        dust: tier < 6 ? [] : Array.from({ length: tier === 7 ? 30 : 18 }, () => ({ a: rnd() * TAU, r: 105 + rnd() * 18, w: (0.05 + rnd() * 0.14) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU, size: 0.5 + rnd() * 0.8 })),
    }),
    step: (s, { t, dt, rnd }) => {
        s.next -= dt;
        if (s.next <= 0) {
            s.next = GLINT_GAP[tier] * (0.6 + rnd() * 0.8);
            const g = GEMS[tier][Math.floor(rnd() * GEMS[tier].length)], [x, y] = at(g[0], g[1]);
            s.glints.push({ x, y, age: 0, life: 0.45 + rnd() * 0.45, size: g[2] * (0.75 + rnd() * 0.5), rot: rnd() * 0.6, c: tier === 2 ? [255, 214, 170] : tier === 4 ? GOLD : [235, 242, 255] });
        }
        s.glints = ageGlints(s.glints, dt);
        if (tier === 3) {
            // pusula kartı: sönümlü salınımla yeni yönü bulur
            s.turn -= dt;
            if (s.turn <= 0) { s.turn = 2.6 + rnd() * 2.2; s.want = (rnd() - 0.5) * 56; }
            const n = Math.max(1, Math.ceil(dt / 0.008));
            for (let i = 0; i < n; i++) { s.vel += ((s.want - s.head) * 9 - s.vel * 1.7) * (dt / n); s.head += s.vel * (dt / n); }
        }
        s.acc += dt * EMBERS[tier];
        while (s.acc >= 1) {
            s.acc -= 1;
            const a = rnd() * TAU, r = OUTER[tier] + rnd() * 5, max = 1.1 + rnd() * 1.1;
            s.embers.push({ x: r * Math.cos(a), y: r * Math.sin(a), vx: (rnd() - 0.5) * 14, vy: -10 - rnd() * 20, life: max, max, size: 0.6 + rnd() * 0.9 });
        }
        for (const p of s.embers) { p.x += (p.vx + 6 * Math.sin(p.life * 5)) * dt; p.y += p.vy * dt; p.life -= dt; }
        s.embers = s.embers.filter(p => p.life > 0 && Math.max(Math.abs(p.x), Math.abs(p.y)) < 127);
        for (const d of s.dust) d.a += d.w * dt;
        s.shock += dt; if (s.shock > 5.2) s.shock = 0;
        void t;
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, k = `r${tier}`, A = UP[k];
        const ring = image(`${k}_ring`), shadow = image(`${k}_shadow`), sweep = image(`${k}_sweep`);
        const mask = tier === 4 || tier === 6 ? null : image(`${k}_mask`);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
        if (!ring || !shadow || (A.mask && !mask)) return; // maskesiz gövde önbelleğe alınırsa tema rengi hiç gelmez
        const col = accent.join(',');

        // --- HALKANIN ARKASI ---
        if (tier === 7) {
            // zafer ışınları: taçtan yayılan ağır dönen altın huzmeler
            const rays = cachedLayer(s, 'rays', col, ctx, g => {
                for (let i = 0; i < 20; i++) {
                    const a = (i / 20) * TAU, w = (i % 2 ? 0.045 : 0.075), R = i % 2 ? 122 : 128;
                    const q = g.createRadialGradient(0, 0, 90, 0, 0, R);
                    q.addColorStop(0, rgba(mix(accent, GOLD, 0.5), 0.75)); q.addColorStop(0.45, rgba(mix(accent, GOLD, 0.4), 0.32)); q.addColorStop(1, rgba(accent, 0));
                    g.fillStyle = q; g.beginPath(); g.moveTo(88 * Math.cos(a - w * 0.7), 88 * Math.sin(a - w * 0.7)); g.lineTo(R * Math.cos(a - w), R * Math.sin(a - w)); g.lineTo(R * Math.cos(a + w), R * Math.sin(a + w)); g.lineTo(88 * Math.cos(a + w * 0.7), 88 * Math.sin(a + w * 0.7)); g.fill();
                }
            });
            ctx.save(); ctx.globalAlpha = 0.55 + 0.2 * Math.sin(t * 1.3); drawLayer(ctx, rays, FULL, [0, 0], t * 7 * DEG); ctx.restore();
        }
        if (tier >= 5) {
            const halo = cachedLayer(s, 'halo', col, ctx, g => {
                const q = g.createRadialGradient(0, 0, 92, 0, 0, 122), c = tier === 5 ? mix(accent, WHITE, 0.3) : mix(accent, GOLD, 0.55);
                q.addColorStop(0, rgba(c, 0.55)); q.addColorStop(0.5, rgba(c, 0.16)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; ringPath(g, 90, 123); g.fill('evenodd');
            });
            ctx.save(); ctx.globalAlpha = 0.6 + 0.25 * Math.sin(t * 1.7); drawLayer(ctx, halo, FULL); ctx.restore();
        }
        if (tier >= 6) {
            // kanatlar: nefes alır, arada bir kez açılıp kapanır
            const u = ((t + 1.4) % 4.6) - 2.5, flap = u < 0 ? 0 : u < 0.5 ? ease(u / 0.5) : u < 1.6 ? 1 - ease((u - 0.5) / 1.1) : 0, a = (0.35 * Math.sin(t * 1.5) + 3 * flap) * DEG;
            drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
            for (const [n, sd] of [['wl', -1], ['wr', 1]] as [string, number][]) {
                const im = image(`${k}_${n}`); if (!im) continue;
                const b = unitBox(A[n]), px = sd * (tier === 7 ? 65.9 : 67.1), py = tier === 7 ? 73.2 : 69.5;
                drawLayer(ctx, cachedLayer(s, n, '', ctx, g => drawFit(g, im, A[n])), b, [px, py], sd * a);
            }
        }

        // --- GÖVDE ---
        const body = cachedLayer(s, 'body', col, ctx, g => {
            if (tier < 6) drawFit(g, shadow, A.shadow);
            drawFit(g, ring, A.ring);
            if (mask && tier !== 3) tintOver(g, ring, A.ring, mask, A.mask, tier >= 5 ? mix(accent, [0, 0, 0], 0.06) : accent, tier >= 5 ? 0.12 : 0.2);
        });
        drawLayer(ctx, body, FULL);

        ctx.save();
        if (tier === 1 || tier === 2) {
            // gömülü ışık hattı
            const r = tier === 1 ? 74.45 : 76.5, breathe = 0.5 + 0.5 * Math.sin(t * 1.6);
            const glow = cachedLayer(s, 'glow', col, ctx, g => {
                g.lineCap = 'butt';
                for (const [w, al] of [[5.5, 0.16], [3, 0.3], [1.1, 0.95]]) { g.strokeStyle = rgba(accent, al); g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
            });
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.3 + 0.35 * breathe; drawLayer(ctx, glow, FULL); ctx.globalAlpha = 1;
            const run = cachedLayer(s, 'run', col, ctx, g => { comet(g, r, -90 * DEG, 1, accent, tier === 1 ? 1.2 : 1.9, 1.5); });
            drawLayer(ctx, run, FULL, [0, 0], t * (tier === 1 ? 58 : 84) * DEG);
            if (tier === 2) drawLayer(ctx, run, FULL, [0, 0], (t * 84 + 180) * DEG);
        } else if (tier === 3) {
            const rose = image('r3_rose');
            if (rose && mask) {
                const card = cachedLayer(s, 'rose', col, ctx, g => { drawFit(g, rose, A.rose); tintOver(g, rose, A.rose, mask, A.mask, mix(accent, [0, 0, 0], 0.12), 0.05); });
                drawLayer(ctx, card, unitBox(A.rose), [0, 0], s.head * DEG);
            }
            // sabit sefer çizgisi
            ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(accent, 0.9); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(0, -86.6); ctx.lineTo(0, -83.4); ctx.stroke(); bloom(ctx, 0, -85, 7, accent, 0.5);
        } else if (tier === 4) {
            const dash = image('r4_dash');
            if (dash) {
                const road = cachedLayer(s, 'dash', col, ctx, g => { drawFit(g, multiplied('r4_dash', dash, mix(accent, WHITE, 0.25)), A.dash); });
                drawLayer(ctx, road, FULL, [0, 0], t * 9 * DEG);
                ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + 0.2 * Math.sin(t * 2); drawLayer(ctx, road, FULL, [0, 0], t * 9 * DEG); ctx.globalAlpha = 1;
                // yoldaki motor: beyaz far, tema renginde iz
                const run = cachedLayer(s, 'run', col, ctx, g => comet(g, 84.4, -90 * DEG, 1, mix(accent, GOLD, 0.3), 0.95, 2.1));
                drawLayer(ctx, run, FULL, [0, 0], t * 72 * DEG);
                const [hx, hy] = [84.4 * Math.cos((t * 72 - 87) * DEG), 84.4 * Math.sin((t * 72 - 87) * DEG)]; bloom(ctx, hx, hy, 11, [255, 246, 220], 0.8);
            }
        } else {
            // minede ya da obsidyende dolaşan iç ışık
            const [r0, r1] = tier === 5 ? [79.4, 90.2] : tier === 6 ? [78.6, 94.4] : [80.2, 92.2];
            const wave = cachedLayer(s, 'wave', col, ctx, g => {
                const q = g.createRadialGradient(0, 0, r0, 0, 0, r1), c = tier === 6 ? GOLD : mix(accent, WHITE, 0.45), top = tier === 6 ? 0.34 : 0.6;
                q.addColorStop(0, rgba(c, 0)); q.addColorStop(0.5, rgba(c, top)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; ringPath(g, r0, r1); g.fill('evenodd'); fadeWedge(g, 52);
            });
            ctx.globalCompositeOperation = 'lighter';
            drawLayer(ctx, wave, FULL, [0, 0], t * 62 * DEG); drawLayer(ctx, wave, FULL, [0, 0], (t * 62 + 180) * DEG);
            if (tier >= 6) {
                const run = cachedLayer(s, 'run', col, ctx, g => comet(g, tier === 7 ? 93.1 : 95.3, -90 * DEG, 1, tier === 7 ? accent : GOLD, 1.3, 1.5));
                drawLayer(ctx, run, FULL, [0, 0], t * 98 * DEG);
            }
            if (tier === 5) { const q = 0.5 + 0.5 * Math.sin(t * 2.3); bloom(ctx, 0, -98.5, 15, [255, 30, 50], 0.12 + 0.22 * q); }
        }
        ctx.restore();
        lightPass(ctx, sweep, A.sweep, t + 1.4, tier >= 6 ? 4.6 : 5.4, 2.1, tier === 1 ? 0.8 : 0.6);

        // --- PARILTI, KOR, TOZ ---
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (tier === 7 && s.shock > 0 && s.shock < 0.9) {
            const q = s.shock / 0.9;
            ctx.strokeStyle = rgba(GOLD, (1 - q) * 0.75); ctx.lineWidth = 2.8 * (1 - q) + 0.4; ctx.beginPath(); ctx.arc(0, 0, 101 + 25 * (1 - (1 - q) ** 2), 0, TAU); ctx.stroke();
        }
        drawGlints(ctx, s.glints);
        if (tier === 7) { const q = Math.max(0, Math.sin(t * 1.1)) ** 24; if (q > 0.02) glint4(ctx, 0, -126, 10 * q, q, 0.2, WHITE); }
        for (const p of s.embers) {
            const q = clamp(p.life / p.max), edge = clamp((128 - Math.max(Math.abs(p.x), Math.abs(p.y))) / 8);
            ctx.fillStyle = rgba(mix(accent, GOLD, q), Math.min(1, q * 1.6) * edge); ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * q), 0, TAU); ctx.fill();
        }
        ctx.restore();
        for (const d of s.dust) {
            const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + d.ph); ctx.fillStyle = rgba(GOLD, 0.2 + 0.7 * tw);
            ctx.beginPath(); ctx.arc(d.r * Math.cos(d.a), d.r * Math.sin(d.a) + 2 * Math.sin(t + d.ph), d.size * (0.7 + 0.5 * tw), 0, TAU); ctx.fill();
        }
    },
});

export const RANK_IDS = ['rank-rookie', 'rank-street', 'rank-explorer', 'rank-commander', 'rank-master', 'rank-elite', 'rank-legend'] as const;
export type RankFrameId = typeof RANK_IDS[number];
export const RANK_FRAMES = Object.fromEntries(RANK_IDS.map((id, i) => [id, rank(i + 1)])) as Record<RankFrameId, FrameDef<any>>;
