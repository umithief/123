// Blender ile render edilmiş "3D Stüdyo" profil çerçeveleri.
// Ağır ışık/malzeme işini Blender (Cycles) yapar; çalışma anında yalnızca hazır katmanlar üst üste çizilir:
//   gölge (sabit) → dönen parça (12 açıdan render, aradaki dönüş canlı tamamlanır) → canlı efektler →
//   tema rengine boyanan parça ('color' karışımı) → boyanmayan üst katman (logo, cıvatalar)
// Koordinat sistemi premiumFrames.ts ile aynıdır: merkez (0,0), avatar yarıçapı 71, canvas ±130.
// Blender kareleri 512 px'tir ve canvas'ın tamamını (260 birim) kaplar.

import { FrameDef, Env, RGB, DEG, rgba, mix, bloom, star, mountScene } from './premiumFrames';

export type BlenderFrameId = 'carbon-ceramic' | 'gold-chain';

export const BLENDER_FRAME_IDS: BlenderFrameId[] = ['carbon-ceramic', 'gold-chain'];

// --- VARLIKLAR ---

const ASSET_FILES = {
    'disc_rotor': 'disc_rotor.webp',
    'disc_caliper': 'disc_caliper.webp',
    'disc_caliper_top': 'disc_caliper_top.webp',
    'disc_shadow': 'disc_shadow.webp',
    'chain_rotor': 'chain_rotor.webp',
    'chain_shadow': 'chain_shadow.webp',
} as const;

type AssetName = keyof typeof ASSET_FILES;

// Varlık adreslerini dışarıdan vermek için (ör. CDN ya da data URI). Verilmezse frames3d/ klasöründen yüklenir.
const assetOverrides: Partial<Record<AssetName, string>> = {};
export const registerBlenderAssets = (map: Partial<Record<AssetName, string>>) => { Object.assign(assetOverrides, map); };

const assetUrl = (name: AssetName): string => {
    const o = assetOverrides[name];
    if (o) return o;
    // Vite bu kalıbı derlemede tanır ve dosyayı paketler
    return new URL(`./frames3d/${ASSET_FILES[name]}`, import.meta.url).href;
};

const images = new Map<AssetName, HTMLImageElement | null>();

// Görseli bir kez yükler; hazır değilse null döner (çerçeve yüklenince kendiliğinden belirir)
const image = (name: AssetName): HTMLImageElement | null => {
    if (images.has(name)) return images.get(name)!;
    images.set(name, null);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => images.set(name, img);
    img.src = assetUrl(name);
    return null;
};

// Nötr gümüş katmanı tema rengine boyar: ton ve doygunluk temadan, parlaklık Blender render'ından gelir
const tintCache = new Map<string, HTMLCanvasElement>();
const tinted = (name: AssetName, img: HTMLImageElement, c: RGB): HTMLCanvasElement => {
    const key = `${name}|${c.map(v => v | 0).join(',')}`;
    let out = tintCache.get(key);
    if (out) return out;
    out = document.createElement('canvas');
    out.width = img.naturalWidth;
    out.height = img.naturalHeight;
    const g = out.getContext('2d')!;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'color';
    g.fillStyle = rgba(c, 1);
    g.fillRect(0, 0, out.width, out.height);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    if (tintCache.size > 24) tintCache.clear();
    tintCache.set(key, out);
    return out;
};

// Görseli canvas'ın gerçek piksel ölçeğine bir kez küçültür (yüksek kalite); her karede yalnızca ~1:1 döndürme kalır.
// Büyük sprite'ı her karede küçültmek yazılımsal çizimde çok pahalıdır.
const scaledCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, Map<number, HTMLCanvasElement>>();
const atScale = (src: HTMLImageElement | HTMLCanvasElement, s: number): HTMLImageElement | HTMLCanvasElement => {
    const q = Math.max(0.05, Math.round(s * 20) / 20);
    if (q >= 0.95) return src;
    let m = scaledCache.get(src);
    if (!m) { m = new Map(); scaledCache.set(src, m); }
    let c = m.get(q);
    if (!c) {
        const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
        const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
        c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * q));
        c.height = Math.max(1, Math.round(h * q));
        const g = c.getContext('2d')!;
        g.imageSmoothingQuality = 'high';
        g.drawImage(src, 0, 0, c.width, c.height);
        if (m.size > 3) m.clear();
        m.set(q, c);
    }
    return c;
};

// drawImage gibi; kaynak, hedefteki gerçek piksel boyutuna önceden küçültülmüş kopyadan okunur
const blit = (ctx: CanvasRenderingContext2D, src: HTMLImageElement | HTMLCanvasElement,
    sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => {
    const m = ctx.getTransform();
    const img = atScale(src, (Math.hypot(m.a, m.b) * dw) / sw);
    const full = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const r = (img instanceof HTMLImageElement ? img.naturalWidth : img.width) / full;
    ctx.drawImage(img, sx * r, sy * r, sw * r, sh * r, dx, dy, dw, dh);
};

const PX = 260 / 512; // Blender pikseli → çerçeve birimi
const toUnits = (x: number, y: number): [number, number] => [(x - 256) * PX, (y - 256) * PX];

// --- KARBON SERAMİK ---
// Karbon seramik yarış diski: hızlanır, kaliper sıkar, disk turuncuya kızarır ve kıvılcım saçar, sonra süzülür.

// build_disc.py çıktısındaki kırpma kutuları (512 px uzayında)
const DISC = {
    rotor: { x: 60, y: 60, w: 392, cols: 4, frames: 12, step: 3 },
    caliper: [338, 310, 114, 126],
    caliperTop: [363, 335, 67, 78],
    shadow: [53, 56, 419, 418],
};

const CAL_ANGLE = 40 * DEG; // kaliperin ekrandaki açısı (saat yönünde, sağdan)
const CAL_EXIT = 23 * DEG; // diskin kaliperden çıktığı kenar
const CYCLE = 7.5;
const SPIN = [0, 2.6];
const BRAKE = [2.6, 3.9];

interface Spark { x: number; y: number; vx: number; vy: number; life: number; age: number }

interface DiscState {
    theta: number; // derece, Blender yönünde (ekranda saat yönünün tersi)
    omega: number;
    heat: number;
    squeeze: number;
    sparks: Spark[];
    spawn: number;
}

// Kızgın metal rampası: koyu kırmızı → turuncu → sarı
const heatColor = (k: number): RGB =>
    k < 0.6 ? mix([140, 14, 2], [255, 82, 8], k / 0.6) : mix([255, 82, 8], [255, 190, 70], (k - 0.6) / 0.4);

// Isı bandı bir kez 512 px'lik bir katmana çizilir (tam ısıda); her karede yalnızca saydamlığı değişir
let heatCanvas: HTMLCanvasElement | null = null;
const heatLayer = (): HTMLCanvasElement => {
    if (heatCanvas) return heatCanvas;
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.setTransform(512 / 260, 0, 0, 512 / 260, 256, 256);
    g.beginPath();
    g.arc(0, 0, 97, 0, Math.PI * 2);
    g.arc(0, 0, 82.5, 0, Math.PI * 2, true);
    g.clip('evenodd');
    g.globalCompositeOperation = 'lighter';
    // Diskin sürtünme izinde (yarıçap ~89) kaliperden uzaklaştıkça soğuyan ince bir kor bandı
    for (let d = 0; d <= 120; d += 5) {
        const a = CAL_ANGLE - 15 * DEG - d * DEG;
        const k = Math.exp(-d / 38);
        if (k < 0.03) break;
        const x = Math.cos(a) * 89.5, y = Math.sin(a) * 89.5;
        const col = heatColor(k);
        const gr = g.createRadialGradient(x, y, 0, x, y, 9);
        gr.addColorStop(0, rgba(col, 0.32 * k));
        gr.addColorStop(0.55, rgba(col, 0.12 * k));
        gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr;
        g.fillRect(x - 9, y - 9, 18, 18);
    }
    heatCanvas = c;
    return c;
};

const carbonCeramic: FrameDef<DiscState> = {
    init: () => ({ theta: 0, omega: 14, heat: 0, squeeze: 0, sparks: [], spawn: 0 }),

    step: (s, { t, dt, rnd }) => {
        const u = t % CYCLE;
        const braking = u >= BRAKE[0] && u < BRAKE[1];
        const target = u >= SPIN[0] && u < SPIN[1] ? 150 : 14;
        const rate = braking ? 3.4 : u < SPIN[1] ? 1.5 : 2;
        s.omega += (target - s.omega) * (1 - Math.exp(-rate * dt));
        s.theta = (s.theta + s.omega * dt) % 3600;
        s.squeeze += ((braking ? 1 : 0) - s.squeeze) * (1 - Math.exp(-(braking ? 14 : 6) * dt));
        // Isı frenle hızla yükselir, sonra yavaşça soğur
        s.heat = braking ? Math.min(1, s.heat + dt * (0.4 + s.omega / 160) * 1.4) : s.heat * Math.exp(-dt / 1.8);

        // Kıvılcımlar: disk kaliperden çıktığı kenardan teğet doğrultuda fırlar
        if (braking && s.omega > 12) {
            s.spawn += dt * s.omega * 1.7;
            while (s.spawn >= 1) {
                s.spawn -= 1;
                const a = CAL_EXIT + (rnd() - 0.5) * 4 * DEG;
                const r = 90 + rnd() * 7;
                const sp = 70 + rnd() * 110 + s.omega * 0.9;
                // ekranda saat yönünün tersi: teğet (sin a, -cos a), biraz da dışa doğru
                const out = 0.15 + rnd() * 0.35;
                s.sparks.push({
                    x: Math.cos(a) * r, y: Math.sin(a) * r,
                    vx: (Math.sin(a) + Math.cos(a) * out) * sp,
                    vy: (-Math.cos(a) + Math.sin(a) * out) * sp,
                    life: 0.35 + rnd() * 0.5, age: 0,
                });
            }
        }
        for (const p of s.sparks) {
            p.age += dt;
            p.vy += 300 * dt;
            p.vx *= 1 - 0.9 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
        s.sparks = s.sparks.filter(p => p.age < p.life);
        if (s.sparks.length > 160) s.sparks.splice(0, s.sparks.length - 160);
    },

    draw: (s, env: Env) => {
        const { ctx, accent } = env;
        const rotor = image('disc_rotor');
        const caliper = image('disc_caliper');
        const top = image('disc_caliper_top');
        const shadow = image('disc_shadow');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';

        if (shadow) {
            const [x, y, w, h] = DISC.shadow;
            const [ux, uy] = toUnits(x, y);
            blit(ctx, shadow, 0, 0, w, h, ux, uy, w * PX, h * PX);
        }

        // Dönen disk: en yakın render açısı + kalan dönüş canlı uygulanır; hızlıyken birkaç alt kare harmanlanır
        if (rotor) {
            const R = DISC.rotor;
            const half = (R.w / 2) * PX;
            const blur = s.omega * (1 / 60);
            const n = s.omega > 40 ? 2 : 1;
            for (let i = 0; i < n; i++) {
                const th = s.theta - (n > 1 ? (blur * i) / (n - 1) : 0);
                const m = ((th % 36) + 36) % 36;
                const k = Math.min(R.frames - 1, Math.floor(m / R.step));
                const rest = m - k * R.step;
                ctx.save();
                ctx.globalAlpha = 1 / (i + 1);
                ctx.rotate(-rest * DEG);
                blit(ctx, rotor, (k % R.cols) * R.w, Math.floor(k / R.cols) * R.w, R.w, R.w, -half, -half, half * 2, half * 2);
                ctx.restore();
            }
        }

        // Fren ısısı: kaliperin arkasında kalan yay boyunca kızaran disk yüzeyi (önceden çizilmiş katman, parlaklığı ısıyla)
        if (s.heat > 0.02 && rotor) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = Math.min(1, s.heat);
            blit(ctx, heatLayer(), 0, 0, 512, 512, -130, -130, 260, 260);
            ctx.restore();
        }

        // Kaliper: frenlemede merkeze doğru hafifçe sıkışır
        const sq = s.squeeze * 0.9;
        const ox = -Math.cos(CAL_ANGLE) * sq, oy = -Math.sin(CAL_ANGLE) * sq;
        if (caliper) {
            const [x, y, w, h] = DISC.caliper;
            const [ux, uy] = toUnits(x, y);
            if (s.squeeze > 0.05) {
                // Tema renginde fren lambası parlaması
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const cx = Math.cos(CAL_ANGLE) * 96, cy = Math.sin(CAL_ANGLE) * 96;
                const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 30);
                g.addColorStop(0, rgba(accent, 0.35 * s.squeeze));
                g.addColorStop(1, rgba(accent, 0));
                ctx.fillStyle = g;
                ctx.fillRect(cx - 30, cy - 30, 60, 60);
                ctx.restore();
            }
            blit(ctx, tinted('disc_caliper', caliper, accent), 0, 0, w, h, ux + ox, uy + oy, w * PX, h * PX);
        }
        if (top) {
            const [x, y, w, h] = DISC.caliperTop;
            const [ux, uy] = toUnits(x, y);
            blit(ctx, top, 0, 0, w, h, ux + ox, uy + oy, w * PX, h * PX);
        }

        // Kıvılcımlar
        if (s.sparks.length) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            for (const p of s.sparks) {
                const k = 1 - p.age / p.life;
                const c = heatColor(0.3 + k * 0.7);
                ctx.strokeStyle = rgba(c, Math.min(1, k * 1.6));
                ctx.lineWidth = 0.7 + k * 1.1;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
                ctx.stroke();
                // beyaz-sıcak uç
                ctx.fillStyle = rgba([255, 236, 190], k * 0.9);
                ctx.beginPath();
                ctx.arc(p.x, p.y, 0.5 + k * 0.6, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    },
};

// --- ALTIN ZİNCİR ---
// Altın dış plakalı zincir, siyah krom iç plakalar ve iki parçalı dişli (merkezi tema renginde eloksal).
// Vites geçişleriyle hızlanır; her geçişte altın plakalarda bir parıltı dalgası dolaşır.

const CHAIN = {
    rotor: { x: 64, y: 64, w: 384, cols: 4, frames: 12, step: 1.5 },
    shadow: [56, 59, 412, 412],
    tintR: 160, // sprite pikselinde: dişli merkezinin dış yarıçapı (0.80 BU), bunun içi tema rengine boyanır
};

// Gear schedule: target speed (°/s) and shift moments
const GEARS = [{ at: 0, to: 46 }, { at: 1.7, to: 84 }, { at: 3.3, to: 124 }, { at: 5.0, to: 18 }];
const CHAIN_CYCLE = 8;

interface Glint { a: number; age: number; life: number; size: number }

interface ChainState {
    theta: number;
    omega: number;
    gear: number;
    wave: number; // time since the last shift (s)
    glints: Glint[];
    next: number;
}

// Tints the sprocket-center annulus of every cell in the sprite sheet with the theme color (once per color)
const sheetTint = new Map<string, HTMLCanvasElement>();
const tintedSheet = (img: HTMLImageElement, c: RGB): HTMLCanvasElement => {
    const key = c.map(v => v | 0).join(',');
    let out = sheetTint.get(key);
    if (out) return out;
    const R = CHAIN.rotor;
    out = document.createElement('canvas');
    out.width = img.naturalWidth;
    out.height = img.naturalHeight;
    const g = out.getContext('2d')!;
    g.drawImage(img, 0, 0);
    g.save();
    g.beginPath();
    for (let k = 0; k < R.frames; k++) {
        const cx = (k % R.cols) * R.w + R.w / 2, cy = Math.floor(k / R.cols) * R.w + R.w / 2;
        g.moveTo(cx + CHAIN.tintR, cy);
        g.arc(cx, cy, CHAIN.tintR, 0, Math.PI * 2);
    }
    g.clip();
    // Eloksal: çarpma karışımı renkli metalin doygunluğunu verir, gölge ve parlamalar Blender'dan gelir
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgba(mix(c, [255, 255, 255], 0.12), 1);
    g.fillRect(0, 0, out.width, out.height);
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    if (sheetTint.size > 8) sheetTint.clear();
    sheetTint.set(key, out);
    return out;
};

const goldChain: FrameDef<ChainState> = {
    init: () => ({ theta: 0, omega: 18, gear: -1, wave: 9, glints: [], next: 0.4 }),

    step: (s, { t, dt, rnd }) => {
        const u = t % CHAIN_CYCLE;
        let g = 0;
        for (let i = 0; i < GEARS.length; i++) if (u >= GEARS[i].at) g = i;
        if (g !== s.gear) {
            // Shift: the clutch momentarily drops speed, then a glint wave starts
            if (g > 0 && g < GEARS.length - 1) { s.omega *= 0.72; s.wave = 0; }
            s.gear = g;
        }
        const target = GEARS[g].to;
        s.omega += (target - s.omega) * (1 - Math.exp(-(g === GEARS.length - 1 ? 0.9 : 1.8) * dt));
        s.theta = (s.theta + s.omega * dt) % 3600;
        s.wave += dt;

        // Random sparkle stars on the gold plates
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.25 + rnd() * 0.6;
            s.glints.push({ a: rnd() * Math.PI * 2, age: 0, life: 0.5 + rnd() * 0.4, size: 5 + rnd() * 5 });
        }
        for (const p of s.glints) p.age += dt;
        s.glints = s.glints.filter(p => p.age < p.life);
    },

    draw: (s, env: Env) => {
        const { ctx, accent } = env;
        const rotor = image('chain_rotor');
        const shadow = image('chain_shadow');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';

        if (shadow) {
            const [x, y, w, h] = CHAIN.shadow;
            const [ux, uy] = toUnits(x, y);
            blit(ctx, shadow, 0, 0, w, h, ux, uy, w * PX, h * PX);
        }
        if (!rotor) return;

        const sheet = tintedSheet(rotor, accent);
        const R = CHAIN.rotor;
        const half = (R.w / 2) * PX;
        const period = R.frames * R.step;
        const blur = s.omega / 60;
        const n = s.omega > 45 ? 2 : 1;
        for (let i = 0; i < n; i++) {
            const th = s.theta - (n > 1 ? (blur * i) / (n - 1) : 0);
            const m = ((th % period) + period) % period;
            const k = Math.min(R.frames - 1, Math.floor(m / R.step));
            const rest = m - k * R.step;
            ctx.save();
            ctx.globalAlpha = 1 / (i + 1);
            ctx.rotate(-rest * DEG);
            blit(ctx, sheet, (k % R.cols) * R.w, Math.floor(k / R.cols) * R.w, R.w, R.w, -half, -half, half * 2, half * 2);
            ctx.restore();
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // Shift moment: theme-colored pulse ring around the sprocket
        if (s.wave < 0.9) {
            const k = 1 - s.wave / 0.9;
            ctx.strokeStyle = rgba(accent, 0.55 * k * k);
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 75 + s.wave * 6, 0, Math.PI * 2);
            ctx.stroke();
            // Glint wave: a gold light circling the chain in the direction of travel
            for (let j = 0; j < 2; j++) {
                const a = -Math.PI / 2 - (s.wave * 560 + j * 180) * DEG;
                bloom(ctx, Math.cos(a) * 88, Math.sin(a) * 88, 16, [255, 196, 90], 0.45 * k);
            }
        }
        // Random sparkle stars on the gold plates
        for (const p of s.glints) {
            const k = Math.sin((p.age / p.life) * Math.PI);
            const a = p.a - s.theta * DEG;
            const x = Math.cos(a) * 88.5, y = Math.sin(a) * 88.5;
            bloom(ctx, x, y, p.size * 1.3, [255, 210, 120], 0.3 * k);
            star(ctx, x, y, p.size * k, p.age * 1.5, 0.85 * k);
        }
        ctx.restore();
    },
};

const FRAMES: Record<BlenderFrameId, FrameDef<any>> = {
    'carbon-ceramic': carbonCeramic,
    'gold-chain': goldChain,
};

export const mountBlenderFrame = (canvas: HTMLCanvasElement, id: BlenderFrameId): (() => void) =>
    mountScene(canvas, FRAMES[id], id.length * 104729 + 7);
