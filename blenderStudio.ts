// 3D Stüdyo serisi (karbon seramik, altın zincir) ve Limited serisinin altın kanatları.
// Gövdeler Blender'da (Cycles, 1024 px) render edilir; dönüş, ısı, ışık ve kıvılcım canlı çizilir.
// Tema rengini alan parçalar (kaliper, dişli göbeği, mine) nötr render edilir ve burada boyanır.

import { FrameDef, DEG, TAU, clamp, rgba, mix, bloom } from './premiumFrames';
import {
    image, allReady, cachedLayer, drawLayer, unitBox, drawFit, lightPass, glint4, tintOver, spinner, drawSpin, drawBody, JewelGlint, ageGlints, drawGlints, reveal, ease,
} from './blenderCore';
import { UP } from './blenderBoxes';

const FULL = [-130, -130, 260, 260];
const prep = (ctx: CanvasRenderingContext2D) => { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; };
// ekran açısı (derece, saat yönü artı, 0 = sağ)
const pt = (deg: number, r: number): [number, number] => [r * Math.cos(deg * DEG), r * Math.sin(deg * DEG)];

// ---------------- KARBON SERAMİK ----------------
// Kırpık lifli karbon seramik disk, altın taşıyıcı ve tema renginde altı pistonlu kaliper. Frende sürtünme izi korlaşır,
// kaliper çıkışından kıvılcım saçılır, sonra yavaşça soğur.

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number }
interface CeramicState { th: number; om: number; heat: number; sq: number; sparks: Spark[]; spawn: number }
const CC_CYCLE = 7.5, CC_CAL = 40, CC_EXIT = 64; // ekranda saat yönünde döner: kaliperden 64°'de çıkar
export const carbonCeramic: FrameDef<CeramicState> = {
    init: () => ({ th: 0, om: 26, heat: 0, sq: 0, sparks: [], spawn: 0 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % CC_CYCLE, braking = u > 2.6 && u < 4.2;
        s.om += ((u < 2.6 ? 540 : 22) - s.om) * (1 - Math.exp(-(braking ? 1.9 : u < 2.6 ? 1.3 : 1) * dt));
        s.th = (s.th + s.om * dt) % 360000;
        s.sq += ((braking ? 1 : 0) - s.sq) * (1 - Math.exp(-(braking ? 16 : 7) * dt));
        s.heat = braking ? Math.min(1, s.heat + dt * (0.35 + s.om / 480)) : s.heat * Math.exp(-dt / 1.35);
        if (braking && s.om > 40) {
            s.spawn += dt * Math.min(150, s.om * 0.4);
            while (s.spawn >= 1) {
                s.spawn -= 1;
                const a = (CC_EXIT + (rnd() - 0.5) * 5) * DEG, r = 86 + rnd() * 13, v = 60 + rnd() * 120 + s.om * 0.16, o = 0.1 + rnd() * 0.45;
                s.sparks.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, vx: (-Math.sin(a) + Math.cos(a) * o) * v, vy: (Math.cos(a) + Math.sin(a) * o) * v, age: 0, life: 0.3 + rnd() * 0.5 });
            }
        }
        for (const p of s.sparks) { p.age += dt; p.vy += 260 * dt; p.vx *= 1 - dt; p.x += p.vx * dt; p.y += p.vy * dt; }
        s.sparks = s.sparks.filter(p => p.age < p.life);
        if (s.sparks.length > 130) s.sparks.splice(0, s.sparks.length - 130);
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.cc;
        const rot = image('cc_rotor'), shadow = image('cc_shadow'), cal = image('cc_cal'), cm = image('cc_cmask'), heat = image('cc_heat'), sweep = image('cc_sweep');
        prep(ctx);
        if (!rot || !shadow) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor), A.rotor, s.th, (s.om - 90) / 220);
        if (heat) {
            const h = cachedLayer(s, 'heat', '', ctx, g => {
                drawFit(g, heat, A.heat);
                g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(255,104,26)'; g.fillRect(-130, -130, 260, 260);
                g.globalCompositeOperation = 'destination-in'; drawFit(g, heat, A.heat);
            });
            // sıcaklık kaliperin çıkışında en yüksek, tur boyunca düşer: dönmeyen maske, dönen disk
            const zone = cachedLayer(s, 'zone', '', ctx, g => {
                const c = g.createConicGradient ? g.createConicGradient(CC_EXIT * DEG, 0, 0) : null;
                if (c) [1, 1, 0.92, 0.5, 0.14, 0, 0.35, 1].forEach((a, i) => c.addColorStop([0, 0.1, 0.24, 0.36, 0.5, 0.64, 0.93, 1][i], `rgba(255,255,255,${a})`));
                g.fillStyle = c ?? '#fff'; g.fillRect(-130, -130, 260, 260);
            });
            // kor tek katmandır: koyu zemin üstüne kor rengi (gri karbonun üstünde pembeye kaçmasın)
            const hot = cachedLayer(s, 'hot', '', ctx, g => {
                drawFit(g, heat, A.heat); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(58,12,0)'; g.fillRect(-130, -130, 260, 260);
                g.globalCompositeOperation = 'lighter'; g.drawImage(h, -130, -130, 260, 260);
            });
            // hızlı dönüşte ısı da diskle birlikte bulanır
            const hb = cachedLayer(s, 'heatB', '', ctx, g => {
                g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / 20;
                for (let i = 0; i < 20; i++) { g.rotate(1.5 * DEG); g.drawImage(hot, -130, -130, 260, 260); }
            });
            const f = clamp((s.om - 90) / 220, 0, 1), k = Math.min(1, 1.15 * s.heat ** 1.1);
            if (s.heat > 0.02) {
                ctx.save();
                if (f < 0.98) reveal(s, ctx, hot, [[zone, 0, k * (1 - f)]], { spin: s.th * DEG, scale: 0.5 });
                if (f > 0.02) reveal(s, ctx, hb, [[zone, 0, k * f]], { scale: 0.5, slot: 1 });
                ctx.globalCompositeOperation = 'lighter';
                for (let j = 0; j < 6; j++) { const [x, y] = pt(CC_EXIT + 6 + j * 13, 90.5); bloom(ctx, x, y, 15, [255, 104, 18], 0.32 * s.heat * (1 - j / 6)); }
                ctx.restore();
            }
        }
        if (cal && cm) {
            const b = unitBox(A.cal), d = s.sq, ox = -Math.cos(CC_CAL * DEG) * d, oy = -Math.sin(CC_CAL * DEG) * d;
            if (s.sq > 0.05) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const [x, y] = pt(CC_CAL, 97); bloom(ctx, x, y, 30, accent, 0.3 * s.sq); ctx.restore(); }
            const layer = cachedLayer(s, 'cal', accent.join(','), ctx, g => {
                const k = Math.hypot(g.getTransform().a);
                g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5 * k; g.shadowOffsetY = 1.8 * k; drawFit(g, cal, A.cal); g.restore();
                // açık tema renklerinde boya koyulaşır, beyaz yazı okunur kalır; ikinci kat alttaki griyi örter
                const lum = 0.3 * accent[0] + 0.59 * accent[1] + 0.11 * accent[2];
                for (let i = 0; i < 2; i++) tintOver(g, cal, A.cal, cm, A.cmask, mix(accent, [0, 0, 0], clamp((lum - 95) / 180, 0, 0.36)), 0.02, 0.1);
            });
            drawLayer(ctx, layer, [b[0] - 6, b[1] - 6, b[2] + 12, b[3] + 12], undefined, 0, ox, oy);
            lightPass(ctx, sweep, A.sweep, t + 1.2, 5.2, 1.7, 0.6);
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
        for (const p of s.sparks) {
            const k = 1 - p.age / p.life;
            ctx.strokeStyle = rgba(mix([255, 90, 20], [255, 240, 190], k), k); ctx.lineWidth = 0.5 + 0.9 * k;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028); ctx.stroke();
        }
        ctx.restore();
    },
};

// ---------------- ALTIN ZİNCİR ----------------
// Altın dış, siyah krom iç baklalar ve pırlanta pimler; iki parçalı dişlinin göbeği tema renginde eloksal, taşlarla çevrili.
// Vites geçişleriyle hızlanır; her geçişte pırlantalarda ışık dolaşır.

interface ChainState { th: number; om: number; gear: number; wave: number; glints: { i: number; age: number; life: number; size: number }[]; next: number }
const GC_GEARS = [[0, 46], [1.7, 92], [3.3, 150], [5, 20]], GC_CYCLE = 8;
export const goldChain: FrameDef<ChainState> = {
    init: () => ({ th: 0, om: 18, gear: -1, wave: 9, glints: [], next: 0.4 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % GC_CYCLE;
        let g = 0;
        GC_GEARS.forEach(([at], i) => { if (u >= at) g = i; });
        if (g !== s.gear) { if (g === 1 || g === 2) { s.om *= 0.72; s.wave = 0; } s.gear = g; }
        s.om += (GC_GEARS[g][1] - s.om) * (1 - Math.exp(-(g === 3 ? 0.9 : 1.8) * dt));
        s.th = (s.th + s.om * dt) % 360000; s.wave += dt; s.next -= dt;
        if (s.next <= 0) { s.next = 0.12 + rnd() * 0.3; s.glints.push({ i: Math.floor(rnd() * 36), age: 0, life: 0.4 + rnd() * 0.4, size: 3.6 + rnd() * 4 }); }
        for (const p of s.glints) p.age += dt;
        s.glints = s.glints.filter(p => p.age < p.life);
    },
    draw: (s, env) => {
        const { ctx, accent } = env, A = UP.gc;
        const rot = image('gc_rotor'), shadow = image('gc_shadow'), mask = image('gc_mask');
        prep(ctx);
        if (!rot || !shadow || !mask) return;
        drawLayer(ctx, cachedLayer(s, 'sh', '', ctx, g => drawFit(g, shadow, A.shadow)), FULL);
        drawSpin(ctx, spinner(s, 'rot', ctx, rot, A.rotor, { mask, box: A.mask, c: accent, keep: 0.12 }), A.rotor, s.th, (s.om - 120) / 170);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const g of s.glints) {
            const k = Math.sin((g.age / g.life) * Math.PI), [x, y] = pt(-95 + g.i * 10 + s.th, 93.8);
            glint4(ctx, x, y, g.size * (0.6 + 0.4 * k), k, 0.3 + g.age, [235, 240, 255]);
        }
        if (s.wave < 0.9) {
            const k = 1 - s.wave / 0.9;
            for (let j = 0; j < 3; j++) { const [x, y] = pt(-90 + j * 120 + s.wave * 420, 93.8); bloom(ctx, x, y, 17, [255, 204, 110], 0.55 * k); glint4(ctx, x, y, 8 * k, k, s.wave, [255, 240, 214]); }
            ctx.strokeStyle = rgba(accent, 0.5 * k * k); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, 73.5 + 4 * s.wave, 0, TAU); ctx.stroke();
        }
        ctx.restore();
    },
};

// ---------------- ALTIN KANATLAR ----------------
// Üç renk altın (sarı, rose, beyaz) dört sıra tüy, pırlanta halka ve omuzlar, tema renginde mine arma ve şerit.
// Kanatlar yavaşça nefes alır, arada bir çırpar; o anda altın tozu ve pırlanta ışığı saçılır.

// Yuvarlak pırlanta: tabla, yıldız ve kuşak fasetleri (küçük boyda render'ın düz beyaz kaldığı taşlar için)
const brilliant = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => {
    const tone = (i: number) => `hsl(${212 + (i * 37) % 30} 22% ${[96, 58, 84, 42, 92, 66, 78, 50][i % 8]}%)`;
    const p = (i: number, q: number): [number, number] => [x + r * q * Math.cos((i * Math.PI) / 8), y + r * q * Math.sin((i * Math.PI) / 8)];
    const tri = (a: number[], b: number[], c: number[], f: string) => { g.fillStyle = f; g.strokeStyle = f; g.lineWidth = 0.12; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.closePath(); g.fill(); g.stroke(); };
    for (let i = 0; i < 16; i++) tri(p(i, 1), p(i + 1, 1), p(i % 2 ? i + 1 : i, 0.74), tone(i * 3 + 1));
    for (let i = 0; i < 16; i += 2) { tri(p(i, 0.76), p(i + 1, 1), p(i + 1, 0.55), tone(i + 2)); tri(p(i + 1, 1), p(i + 2, 0.76), p(i + 1, 0.55), tone(i + 5)); tri(p(i - 1, 0.55), p(i, 0.76), p(i + 1, 0.55), tone(i * 2 + 3)); }
    for (let i = 1; i < 17; i += 2) tri([x, y], p(i, 0.56), p(i + 2, 0.56), tone(i * 5 + 4));
};

interface Mote { x: number; y: number; vx: number; vy: number; ph: number; age: number; life: number; r: number }
interface WingState { motes: Mote[]; glints: JewelGlint[]; next: number; gn: number }
const GW_FLAP = 5.4, GW_PIVOT = 78;
export const goldWings: FrameDef<WingState> = {
    init: () => ({ motes: [], glints: [], next: 0, gn: 0.3 }),
    step: (s, { t, dt, rnd }) => {
        const u = (t + 1) % GW_FLAP, beat = u > 2.6 && u < 3.3;
        s.next -= dt;
        while (s.next <= 0) {
            s.next += beat ? 0.02 : 0.14 + rnd() * 0.2;
            const sd = rnd() < 0.5 ? -1 : 1;
            s.motes.push({ x: sd * (80 + rnd() * 42), y: -10 + rnd() * 50, vx: sd * (beat ? 6 + rnd() * 10 : 0), vy: -(6 + rnd() * 10) - (beat ? 8 : 0), ph: rnd() * 6, age: 0, life: 1.8 + rnd() * 1.8, r: 0.7 + rnd() * 1.4 });
        }
        for (const m of s.motes) { m.age += dt; m.y += m.vy * dt; m.x += (m.vx + Math.sin(m.ph + m.age * 1.7) * 3) * dt; m.vx *= 1 - 1.4 * dt; }
        s.motes = s.motes.filter(m => m.age < m.life);
        if (s.motes.length > 60) s.motes.splice(0, s.motes.length - 60);
        s.glints = ageGlints(s.glints, dt); s.gn -= dt;
        if (s.gn <= 0) {
            s.gn = beat ? 0.06 : 0.22 + rnd() * 0.3;
            const [x, y] = pt(rnd() * 360, 74.5);
            s.glints.push({ x, y, size: 3.5 + rnd() * 4, c: [236, 240, 255], age: 0, life: 0.45 + rnd() * 0.4, rot: rnd() });
        }
    },
    draw: (s, env) => {
        const { ctx, t, accent } = env, A = UP.gw;
        const wl = image('gw_wl'), wr = image('gw_wr'), sweep = image('gw_sweep');
        const u = (t + 1) % GW_FLAP, beat = u < 2.6 ? 0 : u < 2.95 ? ease((u - 2.6) / 0.35) : u < 4 ? 1 - ease((u - 2.95) / 1.05) : 0;
        const a = (0.5 * Math.sin(t * 1.3) + 3.4 * beat) * DEG;
        prep(ctx);
        if (!allReady('gw_ring', 'gw_shadow', 'gw_mask') || !wl || !wr) return;
        for (const [n, im, sd] of [['wl', wl, -1], ['wr', wr, 1]] as [string, HTMLImageElement, number][]) {
            const layer = cachedLayer(s, n, '', ctx, g => { const k = g.getTransform().a; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 7 * k; g.shadowOffsetY = 2.4 * k; drawFit(g, im, A[n]); });
            const b = unitBox(A[n]);
            drawLayer(ctx, layer, [b[0] - 8, b[1] - 8, b[2] + 16, b[3] + 18], [sd * GW_PIVOT, 12], sd * a);
        }
        // mine koyu tutulur: beyaz altın harfler her tema renginde okunur
        drawBody(s, ctx, 'gw', mix(accent, [0, 0, 0], 0.5), { keep: 0.02, deep: 0.14, over: g => { brilliant(g, -79.5, 29, 4.2); brilliant(g, 79.5, 29, 4.2); } });
        if (Math.abs(a) < 1.2 * DEG) lightPass(ctx, sweep, A.sweep, t + 1, GW_FLAP, 2.4, 0.55);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of s.motes) {
            const edge = clamp((127 - Math.max(Math.abs(m.x), Math.abs(m.y))) / 10); // tuval kenarında yumuşakça söner
            bloom(ctx, m.x, m.y, m.r * 2.4, [255, 200, 110], 0.4 * edge * Math.sin((m.age / m.life) * Math.PI));
        }
        if (beat > 0.02) for (const sd of [-1, 1]) { const x = sd * 79.5, y = 29; bloom(ctx, x, y, 14, [255, 226, 170], 0.5 * beat); glint4(ctx, x, y, 13 * beat, beat, 0.2 + t * 0.3, [240, 244, 255]); }
        const st = ((t + 0.6) % 4.3) / 0.9;
        if (st < 1) glint4(ctx, 0, -121, 9 * Math.sin(st * Math.PI), Math.sin(st * Math.PI), st * 0.8, [255, 226, 160]);
        drawGlints(ctx, s.glints);
        ctx.restore();
    },
};
