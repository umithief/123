// Klasik seri: takometre, lastik, angel-eye far, zincir, fren diski, egzoz ve damalı bayrak.
// Gövdeler Blender'da (Cycles, 1024 px) render edilir; ışık, dönüş ve kıvılcım canlı çizilir. Tema rengini alan parçalar
// nötr render edilir ve burada boyanır. Kutular render aracının ürettiği blenderBoxes.ts dosyasındadır.

import { FrameDef, DEG, TAU, clamp, rgba, mix, bloom } from './premiumFrames';
import {
    image, cachedLayer, drawLayer, unitBox, drawFit, lightPass, bigEnough, glint4, tintOver, spinner, drawSpin, drawTongue,
    JewelGlint, ageGlints, drawGlints, lightTint, softGlow, fadeWedge, reveal,
} from './blenderCore';
import { UP } from './blenderBoxes';

const FULL = [-130, -130, 260, 260];
const prep = (ctx: CanvasRenderingContext2D) => { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; };
// ekran açısı (derece, saat yönü artı, 0 = sağ)
const pt = (deg: number, r: number): [number, number] => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];
const wedge = (ctx: CanvasRenderingContext2D, from: number, to: number, r0 = 60, r1 = 131) => {
    ctx.beginPath(); ctx.arc(0, 0, r1, from * DEG, to * DEG); ctx.arc(0, 0, r0, to * DEG, from * DEG, true); ctx.closePath();
};
// ---------------- TAKOMETRE ----------------
// XP ilerlemesi ibrenin rölanti konumudur. Açılışta kadranı tarar; arada kesiciye kadar devirlenir, vites lambası yanar.

const TC_START = 135, TC_SWEEP = 270, TC_RED = 31 / 36;
interface TachState { v: number; vel: number; cut: number; hot: number }

const tachometer: FrameDef<TachState> = {
    init: () => ({ v: 0, vel: 0, cut: 0, hot: 0 }),
    step: (s, { t, dt, level, data }) => {
        const p = clamp((data.level === undefined || data.level === '' ? 60 : level) / 100);
        const u = (t - 1.9) % 6.4;
        let target = p + 0.007 * Math.sin(t * 7.1) + 0.005 * Math.sin(t * 11.7);
        let k = 90, c = 15;
        if (t < 0.95) target = 1.01;
        else if (t > 1.9 && u > 3.0 && u < 4.9) {
            // kesici: ibre sınıra vurdukça ateşleme kesilir, ibre geri düşer
            s.cut -= dt;
            if (s.v > 0.965 && s.cut <= 0) s.cut = 0.085;
            target = s.cut > 0 ? 0.80 : 1.06; k = 150; c = 17;
        }
        const n = Math.max(1, Math.ceil(dt / 0.008));
        for (let i = 0; i < n; i++) { const h = dt / n; s.vel += ((target - s.v) * k - s.vel * c) * h; s.v += s.vel * h; }
        s.v = clamp(s.v, 0, 1.004);
        s.hot += ((s.v > 0.9 ? 1 : 0) - s.hot) * (1 - Math.exp(-(s.v > 0.9 ? 22 : 6) * dt));
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.tach;
        const ring = image('tc_ring'), shadow = image('tc_shadow'), on = image('tc_on'), needle = image('tc_needle'), shift = image('tc_shift'), sweep = image('tc_sweep');
        prep(ctx);
        if (!ring || !shadow) return;
        const text = bigEnough(ctx);
        drawLayer(ctx, cachedLayer(s, 'body', text ? 't' : '', ctx, g => {
            drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring);
            if (text) {
                g.font = '800 12.5px "Inter", "SF Pro Display", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
                g.shadowColor = 'rgba(52,255,130,.95)'; g.shadowBlur = 9 * Math.hypot(g.getTransform().a); g.fillStyle = '#5dffa0';
                g.fillText('N', 0, 86.4);
            }
        }), FULL);
        lightPass(ctx, sweep, A.sweep, t + 1.5, 7.4, 2.2, 0.55);
        if (on) {
            // yanan segmentler: tema renginde ışık ve bezele vuran yansıması; kırmızı bölge kendi renginde kalır
            const lit = cachedLayer(s, 'lit', accent.join(','), ctx, g => {
                g.save(); wedge(g, TC_START - 9, TC_START + TC_SWEEP * TC_RED); g.clip();
                drawFit(g, lightTint('tc_on', on, accent), A.on); g.restore();
                g.save(); wedge(g, TC_START + TC_SWEEP * TC_RED, TC_START + TC_SWEEP + 9); g.clip(); drawFit(g, lightTint('tc_on', on, [255, 58, 34]), A.on); g.restore();
                softGlow(g, 5, 0.42);
            });
            const seg = s.v * 36, full = Math.floor(seg + 1e-3), part = seg - full, a = (i: number) => TC_START + (TC_SWEEP * i) / 36;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const box = FULL;
            if (full > 0) { ctx.save(); wedge(ctx, a(0) - 9, a(full)); ctx.clip(); ctx.globalAlpha = 0.9; drawLayer(ctx, lit, box); ctx.restore(); }
            if (part > 0.03 && full < 36) { ctx.save(); wedge(ctx, a(full), a(full + 1)); ctx.clip(); ctx.globalAlpha = part; drawLayer(ctx, lit, box); ctx.restore(); }
            if (s.hot > 0.02) {
                ctx.save(); wedge(ctx, a(31), a(36) + 9); ctx.clip(); ctx.globalAlpha = 0.32 * s.hot * (0.7 + 0.3 * Math.sin(t * 40)); drawLayer(ctx, lit, box); ctx.restore();
            }
            if (shift && s.hot > 0.04) {
                const blink = Math.sin(t * 46) > -0.2 ? 1 : 0.25;
                ctx.globalAlpha = s.hot * blink; drawFit(ctx, shift, A.shift);
                bloom(ctx, 0, -100, 17, [255, 60, 30], 0.6 * s.hot * blink);
            }
            ctx.restore();
        }
        if (needle) {
            const rot = (TC_START + TC_SWEEP * s.v + 90) * DEG, box = unitBox(A.needle);
            const nd = cachedLayer(s, 'needle', '', ctx, g => drawFit(g, needle, A.needle));
            const sh = cachedLayer(s, 'needleSh', '', ctx, g => { const k = Math.hypot(g.getTransform().a); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 3.2 * k; g.shadowOffsetY = 4000; g.translate(0, -4000 / k); drawFit(g, needle, A.needle); });
            drawLayer(ctx, sh, [box[0] - 4, box[1] - 4, box[2] + 8, box[3] + 8], [0, 0], rot, 0.9, 1.7);
            const [tx, ty] = pt(TC_START + TC_SWEEP * s.v, 86);
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; bloom(ctx, tx, ty, 17, [255, 50, 24], 0.42 + 0.25 * s.hot); ctx.restore();
            drawLayer(ctx, nd, box, [0, 0], rot);
        }
    },
};

// ---------------- LASTİK ----------------
// Kabartma yazılı yarış lastiği: kalkışta zeminden lastik dumanı kalkar, hızlanınca yazılar iz bırakır.

interface Smoke { x: number; y: number; vx: number; vy: number; r: number; age: number; life: number }
interface TireState { th: number; om: number; smoke: Smoke[]; spawn: number }
const TR_CYCLE = 9;

const paintPuff = (g: CanvasRenderingContext2D) => {
    for (const [x, y, r, a] of [[0, 0, 100, 0.5], [-28, -16, 62, 0.4], [30, -8, 58, 0.36], [6, 26, 60, 0.34]]) {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(226,228,236,${a})`); gr.addColorStop(0.5, `rgba(206,210,220,${a * 0.42})`); gr.addColorStop(1, 'rgba(200,204,214,0)');
        g.fillStyle = gr; g.fillRect(-130, -130, 260, 260);
    }
};
let puffSprite: HTMLCanvasElement | null = null;
const puff = () => {
    if (puffSprite) return puffSprite;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!; g.setTransform(128 / 260, 0, 0, 128 / 260, 64, 64); paintPuff(g);
    puffSprite = c; return c;
};

const tire: FrameDef<TireState> = {
    init: () => ({ th: 0, om: 60, smoke: [], spawn: 0 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % TR_CYCLE, burn = u > 3.2 && u < 4.7;
        const target = burn ? 760 : u < 3.2 ? 62 : 150 * Math.exp(-(u - 4.7) * 0.7) + 62;
        s.om += (target - s.om) * (1 - Math.exp(-(burn ? 3.2 : 1.4) * dt));
        s.th = (s.th + s.om * dt) % 360000;
        if (burn) {
            s.spawn += dt * 30;
            while (s.spawn >= 1) {
                s.spawn -= 1;
                const a = 90 + (rnd() - 0.5) * 34, [x, y] = pt(a, 99 + rnd() * 4), back = rnd() < 0.82 ? -1 : 1;
                s.smoke.push({ x, y, vx: back * (26 + rnd() * 62), vy: -3 - rnd() * 18, r: 7 + rnd() * 6, age: 0, life: 0.9 + rnd() * 0.9 });
            }
        }
        for (const p of s.smoke) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.5 * dt; p.r += 13 * dt; }
        s.smoke = s.smoke.filter(p => p.age < p.life);
        if (s.smoke.length > 60) s.smoke.splice(0, s.smoke.length - 60);
    },
    draw: (s, env) => {
        const { ctx, accent } = env, A = UP.tire;
        const rot = image('tr_rotor'), shadow = image('tr_shadow'), mask = image('tr_mask');
        prep(ctx);
        if (!rot || !shadow || !mask) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor, { mask, box: A.mask, c: accent, keep: 0.05 }), A.rotor, s.th, (s.om - 130) / 260);
        // tema renginde hamur şeridi hızda parlar
        const hot = clamp((s.om - 180) / 420);
        if (hot > 0.02) {
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(accent, 0.5 * hot); ctx.lineWidth = 1.4;
            ctx.beginPath(); ctx.arc(0, 0, 88.3, 0, TAU); ctx.stroke(); ctx.strokeStyle = rgba(accent, 0.14 * hot); ctx.lineWidth = 5; ctx.stroke(); ctx.restore();
        }
        const sp = puff();
        ctx.save();
        for (const p of s.smoke) {
            const k = p.age / p.life, edge = clamp((130 - Math.max(Math.abs(p.x), Math.abs(p.y)) - p.r * 0.55) / 16 + 0.4);
            ctx.globalAlpha = 0.34 * Math.min(1, k * 7) * (1 - k) ** 1.3 * edge;
            ctx.drawImage(sp, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
        }
        ctx.restore();
    },
};

// ---------------- GECE SÜRÜŞÜ ----------------
// Angel-eye halkası tema renginde nefes alır; ardışık sinyal iki koldan akar, arada far iki kez selektör yapar.

const LH_N = 24;
const ledHalo: FrameDef<object> = {
    init: () => ({}),
    step: () => {},
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.halo;
        const ring = image('lh_ring'), shadow = image('lh_shadow'), on = image('lh_on'), led = image('lh_led'), sweep = image('lh_sweep');
        prep(ctx);
        if (!ring || !shadow) return;
        drawLayer(ctx, cachedLayer(s, 'body', accent.join(','), ctx, g => {
            drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring);
            // ışık kılavuzunun akriliği tema renginde; yanınca rengi beyaza kaçmasın
            g.save(); g.globalCompositeOperation = 'multiply'; g.strokeStyle = rgba(mix(accent, [0, 0, 0], 0.66), 1); g.lineWidth = 4.9;
            g.beginPath(); g.arc(0, 0, 74.55, 0, TAU); g.stroke(); g.restore();
        }), FULL);
        lightPass(ctx, sweep, A.sweep, t + 2.2, 7.8, 2.2, 0.5);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        if (on) {
            const pow = Math.min(1, t / 0.9);
            const col = cachedLayer(s, 'on', accent.join(','), ctx, g => { drawFit(g, lightTint('lh_on', on, accent), A.on); softGlow(g, 7, 0.4); });
            ctx.globalAlpha = pow * (0.72 + 0.12 * Math.sin(t * 2.6)); drawLayer(ctx, col, FULL);
            // halka üzerinde dolaşan beyaz gündüz farı
            const run = cachedLayer(s, 'run', '', ctx, g => { drawFit(g, on, A.on); fadeWedge(g, 46); });
            ctx.globalAlpha = 0.8 * pow; drawLayer(ctx, run, FULL, [0, 0], t * 128 * DEG);
            const [hx, hy] = pt(t * 128 - 90, 74.5); bloom(ctx, hx, hy, 14, [255, 255, 255], 0.5 * pow);
            // selektör
            const u = t % 9.2, f = Math.max(Math.exp(-(((u - 6.1) / 0.075) ** 2)), Math.exp(-(((u - 6.42) / 0.1) ** 2)));
            const flash = cachedLayer(s, 'flash', '', ctx, g => { g.globalAlpha = 0.6; drawFit(g, lightTint('lh_on', on, [214, 232, 255]), A.on); g.globalAlpha = 1; softGlow(g, 9, 0.6); });
            if (f > 0.02) { ctx.globalAlpha = f; drawLayer(ctx, flash, FULL); }
        }
        if (led) {
            const one = cachedLayer(s, 'led', '', ctx, g => { drawFit(g, lightTint('lh_led', led, [255, 158, 40]), A.led); softGlow(g, 4, 0.9); softGlow(g, 9, 0.7); }), box = [-22, -112, 44, 46];
            const u = t % 1.5, hold = 0.78, fade = u < hold ? 1 : Math.exp(-(u - hold) / 0.13);
            for (let i = 0; i <= LH_N / 2; i++) {
                const k = clamp((u - i * 0.045) / 0.05) * fade;
                if (k < 0.02) continue;
                ctx.globalAlpha = k;
                drawLayer(ctx, one, box, [0, 0], (360 / LH_N) * i * DEG);
                if (i > 0 && i < LH_N / 2) drawLayer(ctx, one, box, [0, 0], -(360 / LH_N) * i * DEG);
            }
        }
        ctx.restore();
    },
};

// ---------------- ZİNCİR & DİŞLİ ----------------
// 36 baklalı çelik zincir ve tema renginde eloksal dişli birlikte döner; altın pimlerde ışık çakar.

interface ChainState { th: number; om: number; glints: { i: number; age: number; life: number; size: number }[]; next: number; wave: number }
const CS_CYCLE = 8.5;
const chain: FrameDef<ChainState> = {
    init: () => ({ th: 0, om: 24, glints: [], next: 0.4, wave: 9 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % CS_CYCLE, gear = u > 2.4 && u < 5.6 ? 1 + Math.floor((u - 2.4) / 0.8) : 0;
        const target = gear ? 70 + 55 * gear : 24, prev = (t - dt) % CS_CYCLE;
        // her vites geçişinde kısa bir hız kesilmesi ve pimlerde dolaşan ışık
        for (const g of [3.2, 4.0, 4.8]) if (prev < g && u >= g) { s.om *= 0.7; s.wave = 0; }
        s.om += (target - s.om) * (1 - Math.exp(-(gear ? 2.6 : 1) * dt));
        s.th = (s.th + s.om * dt) % 360000; s.wave += dt;
        s.next -= dt;
        if (s.next <= 0) { s.next = 0.16 + rnd() * 0.34; s.glints.push({ i: Math.floor(rnd() * 36), age: 0, life: 0.4 + rnd() * 0.4, size: 3.2 + rnd() * 3 }); }
        for (const g of s.glints) g.age += dt;
        s.glints = s.glints.filter(g => g.age < g.life);
    },
    draw: (s, env) => {
        const { ctx, accent } = env, A = UP.chain;
        const rot = image('cs_rotor'), shadow = image('cs_shadow'), mask = image('cs_mask');
        prep(ctx);
        if (!rot || !shadow || !mask) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor, { mask, box: A.mask, c: accent, keep: 0.2 }), A.rotor, s.th, (s.om - 120) / 170);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const g of s.glints) {
            const k = Math.sin((g.age / g.life) * Math.PI), [x, y] = pt(-95 + g.i * 10 + s.th, 93.8);
            glint4(ctx, x, y, g.size * (0.6 + 0.4 * k), k, 0.3 + g.age, [255, 224, 150]);
        }
        if (s.wave < 0.8) {
            const k = 1 - s.wave / 0.8;
            for (let j = 0; j < 3; j++) { const [x, y] = pt(-90 + j * 120 + s.wave * 420, 93.8); bloom(ctx, x, y, 17, [255, 214, 140], 0.55 * k); }
            ctx.strokeStyle = rgba(accent, 0.5 * k * k); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 73.5 + 4 * s.wave, 0, TAU); ctx.stroke();
        }
        ctx.restore();
    },
};

// ---------------- FREN DİSKİ ----------------
// Papatya disk hızlanır, kırmızı kaliper sıkar; yüzey deliklerin arasından kor gibi parlar, kıvılcım saçar ve soğur.

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number }
interface BrakeState { th: number; om: number; heat: number; sq: number; sparks: Spark[]; spawn: number }
const BD_CYCLE = 7, BD_CAL = -45, BD_EXIT = -20;
const brakeDisc: FrameDef<BrakeState> = {
    init: () => ({ th: 0, om: 30, heat: 0, sq: 0, sparks: [], spawn: 0 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % BD_CYCLE, braking = u > 2.6 && u < 4.1;
        const target = u < 2.6 ? 620 : 26;
        s.om += (target - s.om) * (1 - Math.exp(-(braking ? 2.1 : u < 2.6 ? 1.3 : 1) * dt));
        s.th = (s.th + s.om * dt) % 360000;
        s.sq += ((braking ? 1 : 0) - s.sq) * (1 - Math.exp(-(braking ? 16 : 7) * dt));
        s.heat = braking ? Math.min(1, s.heat + dt * (0.35 + s.om / 520)) : s.heat * Math.exp(-dt / 1.15);
        if (braking && s.om > 40) {
            s.spawn += dt * Math.min(150, s.om * 0.4);
            while (s.spawn >= 1) {
                s.spawn -= 1;
                const a = (BD_EXIT + (rnd() - 0.5) * 5) * DEG, r = 86 + rnd() * 13, v = 60 + rnd() * 120 + s.om * 0.16, o = 0.1 + rnd() * 0.45;
                s.sparks.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, vx: (-Math.sin(a) + Math.cos(a) * o) * v, vy: (Math.cos(a) + Math.sin(a) * o) * v, age: 0, life: 0.3 + rnd() * 0.5 });
            }
        }
        for (const p of s.sparks) { p.age += dt; p.vy += 260 * dt; p.vx *= 1 - dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        s.sparks = s.sparks.filter(p => p.age < p.life);
        if (s.sparks.length > 130) s.sparks.splice(0, s.sparks.length - 130);
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.brake;
        const rot = image('bd_rotor'), shadow = image('bd_shadow'), mask = image('bd_mask'), cal = image('bd_cal'), heat = image('bd_heat'), sweep = image('bd_sweep');
        prep(ctx);
        if (!rot || !shadow || !mask) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor, { mask, box: A.mask, c: accent, keep: 0.2 }), A.rotor, s.th, (s.om - 90) / 220);
        if (heat) {
            const h = cachedLayer(s, 'heat', '', ctx, g => {
                drawFit(g, heat, A.heat);
                g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,100,24)'; g.fillRect(-130, -130, 260, 260);
                g.globalCompositeOperation = 'destination-in'; drawFit(g, heat, A.heat);
            });
            // sıcaklık kaliperin çıkışında en yüksek, tur boyunca düşer: dönmeyen maske, dönen disk
            const zone = cachedLayer(s, 'zone', '', ctx, g => {
                const c = g.createConicGradient ? g.createConicGradient(BD_EXIT * DEG, 0, 0) : null;
                if (c) [1, 1, 0.92, 0.5, 0.12, 0, 0.35, 1].forEach((a, i) => c.addColorStop([0, 0.1, 0.24, 0.34, 0.46, 0.6, 0.93, 1][i], `rgba(255,255,255,${a})`));
                g.fillStyle = c ?? '#fff'; g.fillRect(-130, -130, 260, 260);
            });
            // kor halindeki çelik tek katmandır: koyu zemin üstüne kor rengi (parlak yüzeyde pembeye kaçmasın)
            const hot = cachedLayer(s, 'hot', '', ctx, g => {
                drawFit(g, heat, A.heat); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(72,14,0)'; g.fillRect(-130, -130, 260, 260);
                g.globalCompositeOperation = 'lighter'; g.drawImage(h, -130, -130, 260, 260);
            });
            // hızlı dönüşte ısı da diskle birlikte bulanır (12 dalgalı kenarın bir periyodu boyunca ortalama)
            const hotB = cachedLayer(s, 'hotB', '', ctx, g => {
                g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / 20;
                for (let i = 0; i < 20; i++) { g.rotate(1.5 * DEG); g.drawImage(hot, -130, -130, 260, 260); }
            });
            const f = clamp((s.om - 90) / 220, 0, 1), k = Math.min(1, 1.15 * s.heat ** 1.1);
            if (s.heat > 0.02) {
                ctx.save();
                if (f < 0.98) reveal(s, ctx, hot, [[zone, 0, k * (1 - f)]], { spin: s.th * DEG, scale: 0.5 });
                if (f > 0.02) reveal(s, ctx, hotB, [[zone, 0, k * f]], { scale: 0.5, slot: 1 });
                ctx.globalCompositeOperation = 'lighter';
                // kaliperden çıkan kenar daha sıcak
                for (let j = 0; j < 6; j++) { const [x, y] = pt(BD_EXIT + 6 + j * 13, 92.5); bloom(ctx, x, y, 15, [255, 110, 20], 0.34 * s.heat * (1 - j / 6)); }
                ctx.restore();
            }
        }
        if (cal) {
            const box = unitBox(A.cal), d = s.sq * 1.0, ox = -Math.cos(BD_CAL * DEG) * d, oy = -Math.sin(BD_CAL * DEG) * d;
            const layer = cachedLayer(s, 'cal', '', ctx, g => { const k = Math.hypot(g.getTransform().a); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 1.8 * k; drawFit(g, cal, A.cal); });
            drawLayer(ctx, layer, [box[0] - 6, box[1] - 6, box[2] + 12, box[3] + 12], undefined, 0, ox, oy);
            lightPass(ctx, sweep, A.sweep, t + 1.2, 5.2, 1.7, 0.6);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const p of s.sparks) {
            const k = 1 - p.age / p.life, c = mix([255, 90, 20], [255, 240, 190], k);
            ctx.strokeStyle = rgba(c, k); ctx.lineWidth = 0.5 + 0.9 * k;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028); ctx.stroke();
        }
        ctx.restore();
    },
};

// ---------------- TİTANYUM EGZOZ ----------------
// Pasta kesim, kaynak dikişli yanık titanyum. On iki uçta rölantide mavi alev; gazla sırayla patlar, sonra hep birden parlar.

interface Ember { x: number; y: number; vx: number; vy: number; age: number; life: number }
interface ExhaustState { pop: number[]; heat: number[]; embers: Ember[]; next: number; seq: number }
const EX_N = 12, EX_CYCLE = 6.4;
const exAng = (i: number) => -(97.5 + 30 * i);     // ekran açısı
const exhaust: FrameDef<ExhaustState> = {
    init: () => ({ pop: Array(EX_N).fill(0), heat: Array(EX_N).fill(0), embers: [], next: 0.6, seq: -1 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % EX_CYCLE;
        const fire = (i: number, k: number) => {
            s.pop[i] = Math.max(s.pop[i], k);
            const a = exAng(i) * DEG, n = k > 0.9 ? 5 : 2;
            for (let j = 0; j < n; j++) { const b = a + (rnd() - 0.5) * 0.7, v = 40 + rnd() * 70; s.embers.push({ x: Math.cos(a) * 99, y: Math.sin(a) * 99, vx: Math.cos(b) * v, vy: Math.sin(b) * v, age: 0, life: 0.35 + rnd() * 0.5 }); }
        };
        if (u < 3.6) { s.next -= dt; if (s.next <= 0) { s.next = 0.22 + rnd() * 0.5; fire(Math.floor(rnd() * EX_N), 0.45 + rnd() * 0.3); } s.seq = -1; }
        else if (u < 5.0) {
            const q = Math.floor((u - 3.6) / 0.058);
            if (q !== s.seq) { s.seq = q; if (q < 24) fire((q * 5) % EX_N, 0.7 + rnd() * 0.25); }
        } else if (s.seq !== 999) { s.seq = 999; for (let i = 0; i < EX_N; i++) fire(i, 1.15); }
        for (let i = 0; i < EX_N; i++) { s.pop[i] *= Math.exp(-dt / 0.24); s.heat[i] += (s.pop[i] - s.heat[i]) * (1 - Math.exp(-(s.pop[i] > s.heat[i] ? 9 : 1.6) * dt)); }
        for (const e of s.embers) { e.age += dt; e.x += e.vx * dt; e.y += e.vy * dt; e.vy += 60 * dt; e.vx *= 1 - 1.4 * dt; }
        s.embers = s.embers.filter(e => e.age < e.life);
    },
    draw: (s, env) => {
        const { ctx, t } = env, A = UP.exhaust;
        const ring = image('ex_ring'), shadow = image('ex_shadow'), sweep = image('ex_sweep'), fl = image('fx_flame'), jet = image('fx_jet');
        prep(ctx);
        if (!ring || !shadow) return;
        drawLayer(ctx, cachedLayer(s, 'body', '', ctx, g => { drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring); }), FULL);
        lightPass(ctx, sweep, A.sweep, t + 1.8, 5.8, 2.1, 0.6);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < EX_N; i++) {
            const deg = exAng(i), a = deg * DEG, c = Math.cos(a), q = Math.sin(a), room = 128 / Math.max(Math.abs(c), Math.abs(q)) - 96;
            const p = Math.min(1.2, s.pop[i]), h = s.heat[i], x = c * 96.4, y = q * 96.4;
            if (h > 0.03) { bloom(ctx, c * 88, q * 88, 17, [255, 92, 18], 0.4 * h); bloom(ctx, c * 80, q * 80, 13, [255, 60, 10], 0.22 * h); }
            const fr = t * 30 + i * 7;
            if (jet) drawTongue(ctx, jet, fr, x, y, a + Math.PI / 2, 13, Math.min(room, 15 + 3 * Math.sin(t * 9 + i * 2.1) + 8 * p), 0.95 * (1 - 0.5 * Math.min(1, p)));
            if (fl && p > 0.03) drawTongue(ctx, fl, fr * 1.3 + 5, x, y, a + Math.PI / 2, 15 + 11 * p, Math.min(room, 13 + 27 * p), Math.min(1, p * 1.7));
            bloom(ctx, x, y, 6 + 7 * p, p > 0.12 ? [255, 190, 110] : [110, 170, 255], 0.75);
        }
        for (const e of s.embers) { const k = 1 - e.age / e.life; bloom(ctx, e.x, e.y, 1.6 + 1.2 * k, [255, 150, 50], k * clamp((128 - Math.max(Math.abs(e.x), Math.abs(e.y))) / 8)); }
        ctx.restore();
    },
};

// ---------------- DAMALI BAYRAK ----------------
// Sedef ve siyah emaye karolar platin çerçevede ağır ağır döner; üzerinden finiş ışığı geçer. P1 rozeti tema rengindedir.

interface FlagState { th: number; glints: JewelGlint[]; next: number }
const checkered: FrameDef<FlagState> = {
    init: () => ({ th: 0, glints: [], next: 0.3 }),
    step: (s, { dt, rnd }) => {
        s.th = (s.th + 13 * dt) % 36000;
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.14 + rnd() * 0.3;
            const [x, y] = rnd() < 0.18 ? [(rnd() < 0.5 ? -1 : 1) * 13.4, -92.5] : pt(Math.floor(rnd() * 48) * 7.5, 100.4);
            s.glints.push({ x, y, age: 0, life: 0.45 + rnd() * 0.4, size: 2.6 + rnd() * 2.6, rot: rnd(), c: [235, 242, 255] });
        }
        s.glints = ageGlints(s.glints, dt);
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.flag;
        const rot = image('cf_rotor'), ring = image('cf_ring'), shadow = image('cf_shadow'), mask = image('cf_mask'), sweep = image('cf_sweep');
        prep(ctx);
        if (!rot || !ring || !shadow || !mask) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor), A.rotor, s.th);
        // karoların üzerinden geçen yumuşak ışık bandı
        const band = cachedLayer(s, 'band', '', ctx, g => { g.fillStyle = 'rgba(255,255,255,.34)'; wedge(g, 0, 360, 78.2, 95.8); g.fill('evenodd'); fadeWedge(g, 30); });
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.9; drawLayer(ctx, band, FULL, [0, 0], t * 74 * DEG); drawLayer(ctx, band, FULL, [0, 0], (t * 74 + 180) * DEG);
        ctx.restore();
        drawLayer(ctx, cachedLayer(s, 'ring', accent.join(','), ctx, g => { drawFit(g, ring, A.ring); tintOver(g, ring, A.ring, mask, A.mask, accent, 0.2); }), unitBox(A.ring));
        lightPass(ctx, sweep, A.sweep, t + 2.4, 6.2, 2.1, 0.6);
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; drawGlints(ctx, s.glints); ctx.restore();
    },
};

export type ClassicFrameId = 'tachometer' | 'tire' | 'led-halo' | 'chain' | 'brake-disc' | 'exhaust' | 'checkered';
export const CLASSIC_FRAMES: Record<ClassicFrameId, FrameDef<any>> = {
    'tachometer': tachometer,
    'tire': tire,
    'led-halo': ledHalo,
    'chain': chain,
    'brake-disc': brakeDisc,
    'exhaust': exhaust,
    'checkered': checkered,
};
