// Blender ile render edilmiş "3D Stüdyo" profil çerçeveleri.
// Ağır ışık/malzeme işini Blender (Cycles) yapar; çalışma anında yalnızca hazır katmanlar üst üste çizilir:
//   gölge (sabit) → dönen parça (12 açıdan render, aradaki dönüş canlı tamamlanır) → canlı efektler →
//   tema rengine boyanan parça ('color' karışımı) → boyanmayan üst katman (logo, cıvatalar)
// Koordinat sistemi premiumFrames.ts ile aynıdır: merkez (0,0), avatar yarıçapı 71, canvas ±130.
// Blender kareleri 1024 px'tir (Cycles) ve canvas'ın tamamını (260 birim) kaplar.

import { FrameDef, Env, RGB, DEG, clamp, rgba, mix, bloom, star, mountScene } from './premiumFrames';

export type BlenderFrameId = 'carbon-ceramic' | 'gold-chain' | 'diamond-halo' | 'gold-wings' | 'titan-turbine';

export const BLENDER_FRAME_IDS: BlenderFrameId[] = ['carbon-ceramic', 'gold-chain', 'diamond-halo', 'gold-wings', 'titan-turbine'];

// Sınırlı sayıda kişiye verilen "Limited" serisi (1024 px Blender render'ı, numaralı)
export const LIMITED_FRAME_IDS: BlenderFrameId[] = ['diamond-halo', 'gold-wings', 'titan-turbine'];

// --- VARLIKLAR ---

const ASSET_FILES = {
    'disc_rotor': 'disc_rotor.webp',
    'disc_caliper': 'disc_caliper.webp',
    'disc_caliper_top': 'disc_caliper_top.webp',
    'disc_shadow': 'disc_shadow.webp',
    'chain_rotor': 'chain_rotor.webp',
    'chain_shadow': 'chain_shadow.webp',
    'dh_band': 'dh_band.webp',
    'dh_static': 'dh_static.webp',
    'dh_sol': 'dh_sol.webp',
    'dh_shadow': 'dh_shadow.webp',
    'gw_wl': 'gw_wl.webp',
    'gw_wr': 'gw_wr.webp',
    'gw_center': 'gw_center.webp',
    'gw_enamel': 'gw_enamel.webp',
    'gw_sweep_wl': 'gw_sweep_wl.webp',
    'gw_sweep_wr': 'gw_sweep_wr.webp',
    'gw_sweep_center': 'gw_sweep_center.webp',
    'gw_shadow_wl': 'gw_shadow_wl.webp',
    'gw_shadow_wr': 'gw_shadow_wr.webp',
    'gw_shadow_center': 'gw_shadow_center.webp',
    'tt_rotor': 'tt_rotor.webp',
    'tt_blur': 'tt_blur.webp',
    'tt_static': 'tt_static.webp',
    'tt_top': 'tt_top.webp',
    'tt_shadow': 'tt_shadow.webp',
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
    const q = Math.max(0.05, Math.round(s * 100) / 100);
    if (q >= 0.995) return src;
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

// @studio-manifest-start (build_studio.py üretir, elle düzenleme)
const STUDIO: any = {"size": 1024, "disc": {"rotor": {"x": 124, "w": 776, "cols": 4, "frames": 12}, "step": 3, "caliper": [678, 622, 224, 247], "caliper_top": [728, 672, 130, 152], "shadow": [105, 111, 841, 838]}, "chain": {"rotor": {"x": 137, "w": 750, "cols": 4, "frames": 12}, "step": 1.5, "shadow": [116, 122, 816, 816]}};
// @studio-manifest-end
const STUDIO_N: number = STUDIO.size;
const PX = 260 / STUDIO_N; // Blender pikseli → çerçeve birimi
const toUnits = (x: number, y: number): [number, number] => [(x - STUDIO_N / 2) * PX, (y - STUDIO_N / 2) * PX];

// --- KARBON SERAMİK ---
// Karbon seramik yarış diski: hızlanır, kaliper sıkar, disk turuncuya kızarır ve kıvılcım saçar, sonra süzülür.

// build_studio.py çıktısındaki kırpma kutuları (STUDIO.size px uzayında)
const DISC = {
    rotor: { ...STUDIO.disc.rotor, y: STUDIO.disc.rotor.x, step: STUDIO.disc.step } as { x: number; y: number; w: number; cols: number; frames: number; step: number },
    caliper: STUDIO.disc.caliper as number[],
    caliperTop: STUDIO.disc.caliper_top as number[],
    shadow: STUDIO.disc.shadow as number[],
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
    rotor: { ...STUDIO.chain.rotor, y: STUDIO.chain.rotor.x, step: STUDIO.chain.step } as { x: number; y: number; w: number; cols: number; frames: number; step: number },
    shadow: STUDIO.chain.shadow as number[],
    tintR: 0.8125 * STUDIO_N / 2.6, // sprite pikselinde: dişli merkezinin dış yarıçapı (0.81 BU), bunun içi tema rengine boyanır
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

// =====================================================================
// LIMITED SERİSİ — sınırlı sayıda kişiye verilen, numaralı çerçeveler
// 1024 px Blender (Cycles) render'ları; kutular build_lux.py'nin ürettiği LUX manifestinden gelir (LUX.size px uzayı).
// =====================================================================

type Box = [number, number, number, number];
interface Sheet { x: number; w: number; cols: number; frames: number }

// @lux-manifest-start (build_lux.py üretir, elle düzenleme)
const LUX: any = {"size": 1024, "diamond": {"band": {"x": 148, "w": 728, "cols": 4, "frames": 12}, "step": 1.25, "static": [121, 53, 782, 872], "sol": [460, 85, 104, 102], "shadow": [101, 39, 848, 939]}, "wings": {"wl": [16, 66, 251, 623], "wr": [758, 65, 250, 624], "center": [187, 0, 650, 915], "enamel": [202, 64, 620, 841], "sweep": {"wl": [16, 66, 251, 623], "wr": [758, 65, 250, 624], "center": [187, 0, 650, 915]}, "shadow_wl": [1, 61, 308, 680], "shadow_wr": [741, 61, 283, 680], "shadow_center": [166, 0, 718, 967]}, "turbine": {"rotor": {"x": 119, "w": 786, "cols": 4, "frames": 12}, "step": 3.3333333333333335, "static": [42, 42, 940, 940], "top": [73, 61, 878, 900], "shadow": [21, 28, 1003, 996]}};
// @lux-manifest-end
const LUX_N: number = LUX.size;
const LPX = 260 / LUX_N;
const lu = (x: number, y: number): [number, number] => [(x - LUX_N / 2) * LPX, (y - LUX_N / 2) * LPX];

// --- 120 fps için katman önbelleği ---
// Sabit katmanlar canvas'ın gerçek piksel boyutunda bir kez birleştirilir; her karede yalnızca 1:1 bir kopya çizilir.
interface LayerCache { key: string; c: HTMLCanvasElement }
const layerCaches = new WeakMap<object, Map<string, LayerCache>>();
const cachedLayer = (owner: object, name: string, key: string, ctx: CanvasRenderingContext2D, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    let m = layerCaches.get(owner);
    if (!m) { m = new Map(); layerCaches.set(owner, m); }
    const t = ctx.getTransform();
    const full = `${key}|${ctx.canvas.width}x${ctx.canvas.height}|${t.a.toFixed(5)}|${t.e.toFixed(2)}`;
    let e = m.get(name);
    if (!e || e.key !== full) {
        const c = e ? e.c : document.createElement('canvas');
        c.width = ctx.canvas.width; c.height = ctx.canvas.height;
        const g = c.getContext('2d')!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        g.setTransform(t);
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        paint(g);
        e = { key: full, c };
        m.set(name, e);
    }
    return e.c;
};
// Önbellek katmanının yalnızca kutusunu (birim uzayında) 1:1 kopyalar; ang verilirse pivot etrafında döndürür
const drawLayer = (ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, box: number[], pivot?: [number, number], ang = 0) => {
    const t = ctx.getTransform();
    const k = Math.hypot(t.a, t.b);
    const pad = 3;
    const x0 = Math.max(0, Math.floor(t.e + box[0] * k) - pad), y0 = Math.max(0, Math.floor(t.f + box[1] * k) - pad);
    const x1 = Math.min(c.width, Math.ceil(t.e + (box[0] + box[2]) * k) + pad), y1 = Math.min(c.height, Math.ceil(t.f + (box[1] + box[3]) * k) + pad);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (pivot && ang) {
        const px = t.e + pivot[0] * k, py = t.f + pivot[1] * k;
        ctx.translate(px, py); ctx.rotate(ang); ctx.translate(-px, -py);
    }
    ctx.drawImage(c, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
};
// Piksel kutusunu birim kutusuna çevirir
const unitBox = (b: number[]): number[] => { const [x, y] = lu(b[0], b[1]); return [x, y, b[2] * LPX, b[3] * LPX]; };

// Kırpılmış katmanı Blender karesindeki yerine çizer
const drawBox = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, b: Box | number[]) => {
    const [ux, uy] = lu(b[0], b[1]);
    blit(ctx, img, 0, 0, b[2], b[3], ux, uy, b[2] * LPX, b[3] * LPX);
};

// Dönen katman: en yakın render açısı + kalan dönüş; cross açıkken bir sonraki açı ile harmanlanır (pırlanta pırıltısı akıcı değişir)
const drawTurn = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, S: Sheet, step: number, theta: number, cross: boolean, alpha = 1) => {
    const period = S.frames * step;
    const m = ((theta % period) + period) % period;
    const k = Math.min(S.frames - 1, Math.floor(m / step));
    const rest = m - k * step;
    const half = (S.w / 2) * LPX;
    const one = (kk: number, rr: number, a: number) => {
        ctx.save();
        ctx.globalAlpha *= a;
        ctx.rotate(-rr * DEG);
        blit(ctx, img, (kk % S.cols) * S.w, Math.floor(kk / S.cols) * S.w, S.w, S.w, -half, -half, half * 2, half * 2);
        ctx.restore();
    };
    one(k, rest, alpha);
    const f = rest / step;
    if (cross && f > 0.03) one((k + 1) % S.frames, rest - step, alpha * f);
};

const bigEnough = (ctx: CanvasRenderingContext2D) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) * 260 > 190; };

// Numara: data-level verildiyse "Nº 07", verilmediyse "LIMITED"
const editionText = (env: Env) => {
    const v = env.data.level;
    if (v === undefined || v === '' || !Number.isFinite(Number(v))) return 'LIMITED';
    return `Nº ${String(Math.max(1, Math.round(Number(v)))).padStart(2, '0')}`;
};

// Dört kollu yıldız parıltısı (pırlanta ışıltısı)
const glint4 = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, rot: number, tint: RGB = [255, 255, 255]) => {
    if (a <= 0.01) return;
    bloom(ctx, x, y, s * 0.8, tint, 0.5 * a);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = rgba(mix(tint, [255, 255, 255], 0.6), a);
    for (const [len, w, r] of [[s * 2.4, s * 0.09, 0], [s * 2.4, s * 0.09, Math.PI / 2], [s * 1.1, s * 0.07, Math.PI / 4], [s * 1.1, s * 0.07, -Math.PI / 4]]) {
        ctx.save();
        ctx.rotate(r);
        ctx.beginPath();
        ctx.moveTo(-len, 0); ctx.lineTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }
    ctx.restore();
};

// Diyagonal ışık süpürmesi: 'source-atop' ile yalnızca daha önce çizilmiş nesnenin üstüne düşer
const sheen = (g: CanvasRenderingContext2D, p: number, a: number, warm = false) => {
    if (p <= 0 || p >= 1 || a <= 0) return;
    const x = -190 + 380 * p;
    const gr = g.createLinearGradient(x - 40, -130, x + 40, 130);
    const c: RGB = warm ? [255, 236, 200] : [255, 255, 255];
    gr.addColorStop(0, rgba(c, 0));
    gr.addColorStop(0.42, rgba(c, 0.18 * a));
    gr.addColorStop(0.5, rgba(c, 0.55 * a));
    gr.addColorStop(0.58, rgba(c, 0.18 * a));
    gr.addColorStop(1, rgba(c, 0));
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = gr;
    g.fillRect(-130, -130, 260, 260);
    g.restore();
};

// Çarpma karışımıyla tema rengine boyanmış kopya (emaye / eloksal); mask verilirse yalnızca o bölge boyanır
const mulCache = new Map<string, HTMLCanvasElement>();
const multiplied = (key: string, img: HTMLImageElement, c: RGB, clip?: (g: CanvasRenderingContext2D) => void, keep = 0.0): HTMLCanvasElement => {
    const k = `${key}|${c.map(v => v | 0).join(',')}`;
    let out = mulCache.get(k);
    if (out) return out;
    out = document.createElement('canvas');
    out.width = img.naturalWidth; out.height = img.naturalHeight;
    const g = out.getContext('2d')!;
    g.drawImage(img, 0, 0);
    g.save();
    if (clip) clip(g);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgba(mix(c, [255, 255, 255], 0.1), 1);
    g.fillRect(0, 0, out.width, out.height);
    // parlamaların bir kısmını geri ekle ki boyalı yüzey metalik kalsın
    if (keep > 0) { g.globalAlpha = keep; g.globalCompositeOperation = 'lighter'; g.drawImage(img, 0, 0); }
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(img, 0, 0);
    if (mulCache.size > 24) mulCache.clear();
    mulCache.set(k, out);
    return out;
};

// ---------------- ELMAS HALE ----------------
// 24 pırlantalı platin eternity bandı yavaşça döner; tepede halo çerçeveli, tema renginde soliter taş.
// Taşlarda yıldız ışıltıları ve renkli ateş kıvılcımları, belli aralıklarla tüm mücevherde ışık süpürmesi.

const DH = {
    band: LUX.diamond.band as Sheet,
    step: LUX.diamond.step as number,
    static: LUX.diamond.static as Box,
    sol: LUX.diamond.sol as Box,
    shadow: LUX.diamond.shadow as Box,
};
const DH_R0 = 80.5;            // band taşlarının yarıçapı (birim)
const DH_SOL: [number, number] = [0, -95.5];
const DH_SWEEP = 7.5;

interface HaloGlint { kind: 0 | 1 | 2; i: number; age: number; life: number; size: number; rot: number }
interface Fleck { x: number; y: number; vx: number; vy: number; age: number; life: number; c: RGB }
interface HaloState { theta: number; glints: HaloGlint[]; flecks: Fleck[]; next: number }

const FIRE: RGB[] = [[255, 70, 60], [255, 170, 40], [250, 240, 90], [80, 255, 140], [70, 170, 255], [170, 90, 255]];

const haloPos = (s: HaloState, g: HaloGlint): [number, number] => {
    if (g.kind === 0) {
        const a = (g.i * 15 + s.theta) * DEG;
        return [DH_R0 * Math.cos(a), -DH_R0 * Math.sin(a)];
    }
    if (g.kind === 1) return DH_SOL;
    const a = (g.i * 22.5) * DEG;
    return [DH_SOL[0] + 15.8 * Math.cos(a), DH_SOL[1] - 15.8 * Math.sin(a)];
};

const solTint = new Map<string, HTMLCanvasElement>();
const solitaireOverlay = (stat: HTMLImageElement, mask: HTMLImageElement, c: RGB): HTMLCanvasElement => {
    const key = c.map(v => v | 0).join(',');
    let out = solTint.get(key);
    if (out) return out;
    const [sx, sy, w, h] = DH.sol;
    const base = document.createElement('canvas'); base.width = w; base.height = h;
    const b = base.getContext('2d')!;
    b.drawImage(stat, DH.static[0] - sx, DH.static[1] - sy);
    b.globalCompositeOperation = 'destination-in';
    b.drawImage(mask, 0, 0);
    out = document.createElement('canvas'); out.width = w; out.height = h;
    const g = out.getContext('2d')!;
    g.drawImage(base, 0, 0);
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = rgba(mix(c, [255, 255, 255], 0.12), 1);
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.38;
    g.drawImage(base, 0, 0);
    if (solTint.size > 8) solTint.clear();
    solTint.set(key, out);
    return out;
};

const diamondHalo: FrameDef<HaloState> = {
    init: () => ({ theta: 0, glints: [], flecks: [], next: 0.2 }),
    step: (s, { dt, rnd }) => {
        s.theta = (s.theta + 5.5 * dt) % 3600;
        s.next -= dt;
        while (s.next <= 0) {
            s.next += 0.09 + rnd() * 0.22;
            const r = rnd();
            const g: HaloGlint = r < 0.2
                ? { kind: 1, i: 0, age: 0, life: 0.8 + rnd() * 0.5, size: 9 + rnd() * 5, rot: rnd() * 0.6 }
                : r < 0.34
                    ? { kind: 2, i: Math.floor(rnd() * 16), age: 0, life: 0.45 + rnd() * 0.3, size: 3 + rnd() * 2, rot: rnd() }
                    : { kind: 0, i: Math.floor(rnd() * 24), age: 0, life: 0.55 + rnd() * 0.45, size: 4.5 + rnd() * 4, rot: rnd() * 0.8 };
            s.glints.push(g);
            const [x, y] = haloPos(s, g);
            const nf = g.kind === 1 ? 4 : 2;
            for (let k = 0; k < nf; k++) {
                const a = rnd() * Math.PI * 2, sp = 6 + rnd() * 10;
                s.flecks.push({ x: x + Math.cos(a) * 2, y: y + Math.sin(a) * 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
                    age: 0, life: 0.3 + rnd() * 0.35, c: FIRE[Math.floor(rnd() * FIRE.length)] });
            }
        }
        for (const g of s.glints) g.age += dt;
        s.glints = s.glints.filter(g => g.age < g.life);
        for (const f of s.flecks) { f.age += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - 2 * dt; f.vy *= 1 - 2 * dt; }
        s.flecks = s.flecks.filter(f => f.age < f.life);
        if (s.glints.length > 40) s.glints.splice(0, s.glints.length - 40);
        if (s.flecks.length > 120) s.flecks.splice(0, s.flecks.length - 120);
    },
    draw: (s, env) => {
        const { ctx, accent, t } = env;
        const band = image('dh_band'), stat = image('dh_static'), sol = image('dh_sol'), shadow = image('dh_shadow');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        // Sıra: band + taç → ışık süpürmesi (yalnızca mücevherin üstüne) → gölge altına ('destination-over').
        // Ekran dışı tampon gerekmez; her karede yalnızca birkaç 1:1 kopya çizilir.
        if (band) drawTurn(ctx, band, DH.band, DH.step, s.theta, true);
        if (stat && sol) {
            const crown = cachedLayer(s, 'crown', accent.join(','), ctx, cg => {
                drawBox(cg, stat, DH.static);
                drawBox(cg, solitaireOverlay(stat, sol, accent), DH.sol);
            });
            drawLayer(ctx, crown, unitBox(DH.static));
        } else if (stat) drawBox(ctx, stat, DH.static);
        const sp = (t % DH_SWEEP) / 1.6;
        if (sp > 0 && sp < 1) sheen(ctx, sp, 1);
        if (shadow) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-over';
            drawBox(ctx, shadow, DH.shadow);
            ctx.restore();
        }

        // numara plakası
        if (stat && bigEnough(ctx)) {
            ctx.save();
            ctx.font = '600 5.4px Georgia, "Times New Roman", serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const gr = ctx.createLinearGradient(-12, 93, 12, 100);
            gr.addColorStop(0, '#f6f7f9'); gr.addColorStop(0.5, '#a9aeb6'); gr.addColorStop(1, '#ffffff');
            ctx.fillStyle = gr;
            ctx.fillText(editionText(env), 0, 96.8);
            ctx.restore();
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const f of s.flecks) {
            const k = 1 - f.age / f.life;
            bloom(ctx, f.x, f.y, 2.2, f.c, 0.55 * k);
        }
        for (const gl of s.glints) {
            const k = Math.sin((gl.age / gl.life) * Math.PI);
            const [x, y] = haloPos(s, gl);
            glint4(ctx, x, y, gl.size * (0.6 + 0.4 * k), k, gl.rot + gl.age * 0.6, gl.kind === 1 ? mix(accent, [255, 255, 255], 0.55) : [255, 255, 255]);
        }
        ctx.restore();
    },
};

// ---------------- ALTIN KANATLAR ----------------
// Üç renk altın (sarı, rose, beyaz) tüylü kanatlı amblem: kanatlar yavaşça açılıp kapanır,
// Blender'da 8 konumda render edilmiş ışık kanatların üzerinden geçer, emaye tema renginde, altın tozu süzülür.

const GW = {
    wl: LUX.wings.wl as Box,
    wr: LUX.wings.wr as Box,
    center: LUX.wings.center as Box,
    enamel: LUX.wings.enamel as Box,
    sweepWl: LUX.wings.sweep.wl as Box,
    sweepWr: LUX.wings.sweep.wr as Box,
    sweepCenter: LUX.wings.sweep.center as Box,
    shadowWl: LUX.wings.shadow_wl as Box,
    shadowWr: LUX.wings.shadow_wr as Box,
    shadowCenter: LUX.wings.shadow_center as Box,
    sweeps: 8,
};
const GW_PIVOT = 74;     // kanat kökü (birim, merkezden yatay)
const GW_FLAP = 5.2;     // s
const GW_SWEEP = 6.5;    // s

interface Mote { x: number; y: number; vy: number; ph: number; age: number; life: number; r: number }
interface WingState { motes: Mote[]; next: number }

const drawSweep = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, b: Box, pos: number, a: number) => {
    if (a <= 0.01) return;
    const hw = Math.ceil(b[2] / 2), hh = Math.ceil(b[3] / 2);
    const [ux, uy] = lu(b[0], b[1]);
    const k = Math.max(0, Math.min(GW.sweeps - 1, Math.floor(pos)));
    const f = pos - k;
    const one = (i: number, al: number) => {
        if (al <= 0.01 || i < 0 || i >= GW.sweeps) return;
        ctx.globalAlpha = al;
        blit(ctx, img, (i % 4) * hw, Math.floor(i / 4) * hh, hw, hh, ux, uy, b[2] * LPX, b[3] * LPX);
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    one(k, a * (1 - f));
    one(k + 1, a * f);
    ctx.restore();
};

const goldWings: FrameDef<WingState> = {
    init: () => ({ motes: [], next: 0 }),
    step: (s, { dt, rnd }) => {
        s.next -= dt;
        while (s.next <= 0) {
            s.next += 0.12 + rnd() * 0.2;
            const side = rnd() < 0.5 ? -1 : 1;
            s.motes.push({ x: side * (80 + rnd() * 45), y: 20 + rnd() * 40, vy: -(6 + rnd() * 10), ph: rnd() * 6, age: 0, life: 2.2 + rnd() * 1.8, r: 0.8 + rnd() * 1.6 });
        }
        for (const m of s.motes) { m.age += dt; m.y += m.vy * dt; m.x += Math.sin(m.ph + m.age * 1.7) * 3 * dt; }
        s.motes = s.motes.filter(m => m.age < m.life);
        if (s.motes.length > 60) s.motes.splice(0, s.motes.length - 60);
    },
    draw: (s, env) => {
        const { ctx, accent, t } = env;
        const wl = image('gw_wl'), wr = image('gw_wr'), cen = image('gw_center'), ena = image('gw_enamel');
        const swl = image('gw_sweep_wl'), swr = image('gw_sweep_wr'), swc = image('gw_sweep_center');
        const shl = image('gw_shadow_wl'), shr = image('gw_shadow_wr'), shc = image('gw_shadow_center');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';

        // kanat çırpışı: yavaş açılıp kapanma + ince titreşim
        const u = (t % GW_FLAP) / GW_FLAP;
        const flap = (0.5 - 0.5 * Math.cos(u * Math.PI * 2)) * 5 + Math.sin(t * 9) * 0.18;
        // ışık süpürmesi: soldan sağa, sonra kısa bir mola
        const su = (t % GW_SWEEP) / 2.2;
        const swPos = su < 1 ? su * (GW.sweeps - 1) : -1;
        const swA = su < 1 ? 0.3 * Math.sin(Math.min(1, su) * Math.PI) ** 0.6 : 0;

        const wing = (img: HTMLImageElement | null, sw: HTMLImageElement | null, sh: HTMLImageElement | null, b: Box, swb: Box, sb: Box, side: number, name: string) => {
            if (!img || !sh) return;
            const layer = cachedLayer(s, name, '', ctx, g => { drawBox(g, sh, sb); drawBox(g, img, b); });
            const ub = unitBox(sb), wb = unitBox(b);
            const x0 = Math.min(ub[0], wb[0]), y0 = Math.min(ub[1], wb[1]);
            drawLayer(ctx, layer, [x0, y0, Math.max(ub[0] + ub[2], wb[0] + wb[2]) - x0, Math.max(ub[1] + ub[3], wb[1] + wb[3]) - y0], [side * GW_PIVOT, 0], -side * flap * DEG);
            if (sw && swPos >= 0) {
                ctx.save();
                ctx.translate(side * GW_PIVOT, 0);
                ctx.rotate(-side * flap * DEG);
                ctx.translate(-side * GW_PIVOT, 0);
                drawSweep(ctx, sw, swb, swPos, swA);
                ctx.restore();
            }
        };
        wing(wl, swl, shl, GW.wl, GW.sweepWl, GW.shadowWl, -1, 'wl');
        wing(wr, swr, shr, GW.wr, GW.sweepWr, GW.shadowWr, 1, 'wr');
        if (cen && ena && shc) {
            const center = cachedLayer(s, 'center', accent.join(','), ctx, g => {
                drawBox(g, shc, GW.shadowCenter);
                drawBox(g, multiplied('gw_enamel', ena, accent, undefined, 0.12), GW.enamel);
                drawBox(g, cen, GW.center);
            });
            drawLayer(ctx, center, unitBox(GW.shadowCenter));
            if (swc && swPos >= 0) drawSweep(ctx, swc, GW.sweepCenter, swPos, swA * 0.7);
        }

        // altın tozu ve yıldızın parıltısı
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of s.motes) {
            const k = Math.sin((m.age / m.life) * Math.PI);
            bloom(ctx, m.x, m.y, m.r * 2.4, [255, 200, 110], 0.35 * k);
        }
        const st = (t % 4.3) / 0.9;
        if (st < 1) glint4(ctx, 0, -124, 9 * Math.sin(st * Math.PI), Math.sin(st * Math.PI), st * 0.8, [255, 226, 160]);
        ctx.restore();
    },
};

// ---------------- TİTANYUM TÜRBİN ----------------
// Isıl işlemli titanyum (bronz → mor → mavi) kompresör çarkı: rölantiden turbo dolumuna çıkar,
// emiş girdabı ve tema renginde basınç halkası parlar; tahliye valfi açılınca buhar püskürür.

const TT = {
    rotor: LUX.turbine.rotor as Sheet,
    step: LUX.turbine.step as number,
    static: LUX.turbine.static as Box,
    top: LUX.turbine.top as Box,
    shadow: LUX.turbine.shadow as Box,
};
const TT_CYCLE = 9.5;

interface Puff { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number }
interface TurbState { theta: number; omega: number; swirl: number; puffs: Puff[]; blown: number; flash: number }

const turbine: FrameDef<TurbState> = {
    init: () => ({ theta: 0, omega: 30, swirl: 0, puffs: [], blown: -1, flash: 0 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % TT_CYCLE;
        const target = u < 1.8 ? 30 : u < 5.6 ? 1500 : 45;
        const rate = u < 1.8 ? 2 : u < 5.6 ? 0.75 : 1.5;
        s.omega += (target - s.omega) * (1 - Math.exp(-rate * dt));
        s.theta = (s.theta + s.omega * dt) % 36000;
        s.swirl += s.omega * 0.55 * dt;
        const cyc = Math.floor(t / TT_CYCLE);
        if (u >= 5.6 && s.blown !== cyc) {
            // tahliye valfi: buhar püskürmesi ve basınç flaşı
            s.blown = cyc; s.flash = 1;
            for (let i = 0; i < 26; i++) {
                const a = (-35 + (rnd() - 0.5) * 30) * DEG;
                const sp = 40 + rnd() * 70;
                s.puffs.push({ x: Math.cos(a) * 112, y: -Math.sin(a) * 112, vx: Math.cos(a) * sp + (rnd() - 0.5) * 20, vy: -Math.sin(a) * sp + (rnd() - 0.5) * 20,
                    age: 0, life: 0.8 + rnd() * 0.7, r: 3 + rnd() * 4 });
            }
        }
        s.flash = Math.max(0, s.flash - dt * 1.6);
        for (const p of s.puffs) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.8 * dt; p.vy *= 1 - 1.8 * dt; p.r += 9 * dt; }
        s.puffs = s.puffs.filter(p => p.age < p.life);
    },
    draw: (s, env) => {
        const { ctx, accent } = env;
        const rot = image('tt_rotor'), blur = image('tt_blur'), stat = image('tt_static'), top = image('tt_top'), shadow = image('tt_shadow');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        if (shadow) drawBox(ctx, shadow, TT.shadow);
        const boost = clamp((s.omega - 120) / 1000);
        // bulanık katmanın cihaz ölçeğindeki kopyasını baştan hazırla (ilk turbo anında takılma olmasın)
        if (blur) { const m = ctx.getTransform(); atScale(blur, Math.hypot(m.a, m.b) * LPX); }
        if (rot) {
            const n = s.omega > 600 ? 1 : s.omega > 160 ? 3 : s.omega > 70 ? 2 : 1;
            const spread = Math.min(TT.step * 1.5, s.omega / 60);
            for (let i = 0; i < n; i++) drawTurn(ctx, rot, TT.rotor, TT.step, s.theta - (n > 1 ? (spread * i) / (n - 1) : 0), n === 1, 1 / (i + 1));
        }
        const bk = clamp((s.omega - 260) / 650) * 0.88;
        if (blur && bk > 0.01) {
            ctx.save();
            ctx.globalAlpha = bk;
            const half = (TT.rotor.w / 2) * LPX;
            blit(ctx, blur, 0, 0, TT.rotor.w, TT.rotor.w, -half, -half, half * 2, half * 2);
            ctx.restore();
        }
        // emiş girdabı: merkeze doğru kıvrılan hava çizgileri
        if (boost > 0.05) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            for (let j = 0; j < 14; j++) {
                const a0 = (j * 360 / 14 - s.swirl * 0.35) * DEG;
                ctx.beginPath();
                for (let q = 0; q <= 12; q++) {
                    const f = q / 12, r = 96 - 22 * f, a = a0 + f * 0.9;
                    const x = r * Math.cos(a), y = r * Math.sin(a);
                    if (q === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                }
                ctx.strokeStyle = rgba([205, 228, 255], 0.16 * boost);
                ctx.lineWidth = 1.4;
                ctx.stroke();
            }
            ctx.restore();
        }
        // gövde: eloksal flanş tema renginde
        if (stat) {
            const clip = (g: CanvasRenderingContext2D) => {
                const cx = LUX_N / 2 - TT.static[0], cy = LUX_N / 2 - TT.static[1];
                g.beginPath();
                g.arc(cx, cy, 1.195 * LUX_N / 2.6, 0, Math.PI * 2);
                g.arc(cx, cy, 1.062 * LUX_N / 2.6, 0, Math.PI * 2, true);
                g.clip('evenodd');
            };
            const body = cachedLayer(s, 'body', accent.join(','), ctx, g => {
                drawBox(g, multiplied('tt_static', stat, accent, clip, 0.18), TT.static);
                if (top) drawBox(g, top, TT.top);
            });
            drawLayer(ctx, body, unitBox(TT.static));
        }
        // basınç halkası: dudak iç kenarında tema renginde parlama
        const glow = 0.55 * boost + 0.9 * s.flash;
        if (glow > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const gr = ctx.createRadialGradient(0, 0, 93, 0, 0, 104);
            gr.addColorStop(0, rgba(accent, 0));
            gr.addColorStop(0.45, rgba(mix(accent, [255, 255, 255], 0.3), 0.5 * glow));
            gr.addColorStop(1, rgba(accent, 0));
            ctx.fillStyle = gr;
            ctx.beginPath(); ctx.arc(0, 0, 104, 0, Math.PI * 2); ctx.arc(0, 0, 93, 0, Math.PI * 2, true); ctx.fill('evenodd');
            ctx.restore();
        }
        // tahliye buharı
        if (s.puffs.length) {
            ctx.save();
            for (const p of s.puffs) {
                const k = 1 - p.age / p.life;
                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
                g.addColorStop(0, `rgba(235,242,250,${0.32 * k})`);
                g.addColorStop(1, 'rgba(235,242,250,0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        if (s.flash > 0.01) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const r = 104 + (1 - s.flash) * 22;
            ctx.strokeStyle = rgba(mix(accent, [255, 255, 255], 0.4), 0.6 * s.flash);
            ctx.lineWidth = 1.6 + 3 * s.flash;
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
            ctx.restore();
        }
    },
};

const FRAMES: Record<BlenderFrameId, FrameDef<any>> = {
    'carbon-ceramic': carbonCeramic,
    'gold-chain': goldChain,
    'diamond-halo': diamondHalo,
    'gold-wings': goldWings,
    'titan-turbine': turbine,
};

export const mountBlenderFrame = (canvas: HTMLCanvasElement, id: BlenderFrameId): (() => void) =>
    mountScene(canvas, FRAMES[id], id.length * 104729 + 7);
