// Blender ile render edilmiş "3D Stüdyo" profil çerçeveleri.
// Ağır ışık/malzeme işini Blender (Cycles) yapar; çalışma anında yalnızca hazır katmanlar üst üste çizilir:
//   gölge (sabit) → dönen parça (12 açıdan render, aradaki dönüş canlı tamamlanır) → canlı efektler →
//   tema rengine boyanan parça ('color' karışımı) → boyanmayan üst katman (logo, cıvatalar)
// Koordinat sistemi premiumFrames.ts ile aynıdır: merkez (0,0), avatar yarıçapı 71, canvas ±130.
// Blender kareleri 1024 px'tir (Cycles) ve canvas'ın tamamını (260 birim) kaplar.
// Üç seri vardır: 3D Stüdyo (herkese açık), Limited (kişiye verilen, numaralı) ve Başarım (Başarım Odası'ndaki başarımla açılan).

import { FrameDef, Env, RGB, DEG, clamp, rgba, mix, bloom, star, mountScene } from './premiumFrames';

export type BlenderFrameId = 'carbon-ceramic' | 'gold-chain' | 'diamond-halo' | 'gold-wings' | 'titan-turbine'
    | 'night-patrol' | 'world-tour' | 'brotherhood' | 'apex-collector';

export const BLENDER_FRAME_IDS: BlenderFrameId[] = ['carbon-ceramic', 'gold-chain', 'diamond-halo', 'gold-wings', 'titan-turbine',
    'night-patrol', 'world-tour', 'brotherhood', 'apex-collector'];

// Sınırlı sayıda kişiye verilen "Limited" serisi (1024 px Blender render'ı, numaralı)
export const LIMITED_FRAME_IDS: BlenderFrameId[] = ['diamond-halo', 'gold-wings', 'titan-turbine'];

// Başarım Odası'ndaki başarımları temsil eden mücevher serisi
export const ACHIEVEMENT_FRAME_IDS: BlenderFrameId[] = ['night-patrol', 'world-tour', 'brotherhood', 'apex-collector'];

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
    'nb_ring': 'nb_ring.webp',
    'nb_owl': 'nb_owl.webp',
    'nb_lid': 'nb_lid.webp',
    'nb_moon': 'nb_moon.webp',
    'nb_shadow': 'nb_shadow.webp',
    'nb_sweep': 'nb_sweep.webp',
    'wt_ring': 'wt_ring.webp',
    'wt_mount': 'wt_mount.webp',
    'wt_ecl': 'wt_ecl.webp',
    'wt_needle': 'wt_needle.webp',
    'wt_shadow': 'wt_shadow.webp',
    'wt_sweep': 'wt_sweep.webp',
    'wt_globe': 'wt_globe.webp',
    'wt_land': 'wt_land.webp',
    'wt_bike': 'wt_bike.webp',
    'kb_ring': 'kb_ring.webp',
    'kb_top': 'kb_top.webp',
    'kb_heart': 'kb_heart.webp',
    'kb_shadow': 'kb_shadow.webp',
    'kb_rotor': 'kb_rotor.webp',
    'ak_ring0': 'ak_ring0.webp',
    'ak_ring1': 'ak_ring1.webp',
    'ak_ring2': 'ak_ring2.webp',
    'ak_ring3': 'ak_ring3.webp',
    'ak_ring4': 'ak_ring4.webp',
    'ak_star': 'ak_star.webp',
    'ak_rays': 'ak_rays.webp',
    'ak_shadow': 'ak_shadow.webp',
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

// Pikselleri okunan katmanlar (dönen küre); başka bir alan adından sunuluyorsa CORS izni gerekir
const PIXEL_ASSETS = new Set<AssetName>(['wt_globe', 'wt_land']);

const images = new Map<AssetName, HTMLImageElement | null>();

// Görseli bir kez yükler; hazır değilse null döner (çerçeve yüklenince kendiliğinden belirir)
const image = (name: AssetName): HTMLImageElement | null => {
    if (images.has(name)) return images.get(name)!;
    images.set(name, null);
    const img = new Image();
    img.decoding = 'async';
    if (PIXEL_ASSETS.has(name)) img.crossOrigin = 'anonymous';
    // önce arka planda çözülür; ilk çizimde kare kaçmaz
    const ready = () => { images.set(name, img); };
    img.onload = () => { if (img.decode) img.decode().then(ready, ready); else ready(); };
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

// =====================================================================
// BAŞARIM SERİSİ — Başarım Odası'ndaki dört başarımın mücevher çerçeveleri
// Gece Devriyesi · Kıtalararası Gezgin · Kardeşlik Bağı · Apex Koleksiyoneri
// 1024 px Blender (Cycles) render'ları; kutular build_ach.py'nin ürettiği ACH manifestinden gelir.
// =====================================================================

// @ach-manifest-start (build_ach.py üretir, elle düzenleme)
const ACH: any = {"size": 1024, "night": {"ring": [101.0, 101.0, 822.0, 822.0], "owl": [148.0, 18.0, 728.0, 323.0], "lid": [429.0, 99.0, 168.0, 66.0], "moon": [468.5, 816.5, 88.0, 88.0], "shadow": [0, 0, 1024, 1024], "sweep": {"b": [104, 20, 816, 904], "w": 408, "h": 452, "n": 8}, "stars": [[-85.5, -26.4, 9], [35.5, -81.5, 15], [-64.2, 55.9, 9], [-27.7, -79.4, 15], [-59.6, 67.2, 9], [88.3, 19.9, 12], [-53.0, 73.0, 12], [76.9, -32.2, 7], [-74.5, 53.9, 9], [-86.3, -33.8, 12], [8.9, -85.9, 6], [-46.1, 75.2, 9], [-74.4, -49.4, 6], [-22.7, 83.6, 7], [-83.1, 6.7, 12], [8.9, 87.1, 9], [-71.1, -61.5, 15], [85.4, -0.3, 6], [-92.6, -17.7, 9], [-78.4, -43.2, 7], [15.3, 84.7, 6], [24.8, 81.4, 12], [65.3, -58.7, 7], [92.9, -0.3, 12], [-31.1, -87.8, 7], [-52.9, 65.5, 7], [19.7, -83.7, 12], [-41.1, -76.0, 6], [-89.1, -9.1, 9], [35.5, 78.2, 7], [49.1, -75.7, 12], [30.9, -88.7, 9], [83.6, 12.1, 9], [-86.4, 33.8, 12]]}, "world": {"ring": [102.0, 102.0, 820.0, 820.0], "mount": [336.0, 4.0, 352.0, 242.0], "ecl": [438.0, 51.0, 148.0, 154.0], "needle": [505.0, 820.5, 14.0, 67.0], "shadow": [0, 0, 1024, 1024], "sweep": {"b": [104, 4, 816, 916], "w": 408, "h": 458, "n": 8}, "globe": [443.5, 60.5, 138.0, 137.5], "bike": {"w": 149, "cols": 6, "frames": 24}}, "bond": {"ring": [105.0, 105.0, 815.0, 814.0], "top": [101.0, 45.0, 822.0, 846.0], "heart": [453.0, 75.0, 117.5, 106.5], "shadow": [0, 0, 1024, 1024], "rotor": {"x": 133, "w": 758, "cols": 4, "frames": 12}}, "crown": {"ring": [47, 81, 930, 862], "states": 5, "star": {"b": [441, 57, 141, 141]}, "rays": {"b": [386, 2, 253, 253], "cols": 4, "frames": 12, "step": 3.75}, "shadow": [0, 0, 1024, 1024]}};
// @ach-manifest-end

// Kendi çözünürlüğünde saklanan katmanı Blender karesindeki kutusuna çizer (kutu 1024 uzayında)
const drawFit = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, b: number[]) => {
    const [ux, uy] = lu(b[0], b[1]);
    blit(ctx, img, 0, 0, img.naturalWidth, img.naturalHeight, ux, uy, b[2] * LPX, b[3] * LPX);
};

interface SweepSheet { b: number[]; w: number; h: number; n: number }
// Blender'da n konumda render edilmiş ışık geçişi (4 sütunlu tablo, eklemeli); pos 0..n-1
const drawLightPass = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, S: SweepSheet, pos: number, a: number) => {
    if (a <= 0.01) return;
    const [ux, uy] = lu(S.b[0], S.b[1]);
    const k = Math.floor(pos), f = pos - k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [i, al] of [[k, a * (1 - f)], [k + 1, a * f]]) {
        if (al <= 0.01 || i < 0 || i >= S.n) continue;
        ctx.globalAlpha = al;
        blit(ctx, img, (i % 4) * S.w, Math.floor(i / 4) * S.h, S.w, S.h, ux, uy, S.b[2] * LPX, S.b[3] * LPX);
    }
    ctx.restore();
};
// every saniyede bir, dur saniye süren ışık geçişi; kenarlarda yumuşak
const lightPass = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, S: SweepSheet, t: number, every: number, dur: number, a: number) => {
    const u = (t % every) / dur;
    if (img && u < 1) drawLightPass(ctx, img, S, u * (S.n - 1), a * Math.sin(u * Math.PI) ** 0.6);
};

const ease = (k: number) => k * k * (3 - 2 * k);
const polar = (deg: number, r: number): [number, number] => [r * Math.cos(deg * DEG), -r * Math.sin(deg * DEG)];

interface JewelGlint { x: number; y: number; age: number; life: number; size: number; rot: number; c: RGB }
const ageGlints = (list: JewelGlint[], dt: number, max = 26) => {
    for (const g of list) g.age += dt;
    const out = list.filter(g => g.age < g.life);
    return out.length > max ? out.slice(out.length - max) : out;
};
const drawGlints = (ctx: CanvasRenderingContext2D, list: JewelGlint[]) => {
    for (const g of list) {
        const k = Math.sin((g.age / g.life) * Math.PI);
        glint4(ctx, g.x, g.y, g.size * (0.6 + 0.4 * k), k, g.rot + g.age * 0.6, g.c);
    }
};

// ---------------- GECE DEVRİYESİ ----------------
// Platin ve gece mavisi emaye tüylü baykuş halkayı kanatlarıyla sarar. Far gözleri sırayla iki yanı tarar,
// tarama ışığı geçtiği yerde pırlanta yıldızları yakar; inci ay kadranda evre değiştirerek döner.

const NB_EYES: [number, number][] = [[-12.8, -96.5], [12.8, -96.5]];
const NB_EYE_R = 8.6;
const NB_LAP = 38;      // ayın bir turu (s)
const NB_SCAN = 7.2;    // iki yönlü tarama (s)

interface Meteor { a: number; dir: number; r: number; age: number; life: number }
interface NightState { glints: JewelGlint[]; next: number; meteors: Meteor[]; meteorIn: number; blink: number; blinkIn: number; lit: number[] }

// Halkanın üzerine düşen far huzmesi: tepede çizilir, çizimde döndürülür
const paintBeam = (g: CanvasRenderingContext2D) => {
    g.save();
    g.beginPath(); g.arc(0, 0, 97, 0, Math.PI * 2); g.arc(0, 0, 80.5, 0, Math.PI * 2, true); g.clip('evenodd');
    for (let i = -14; i <= 14; i++) {
        const a = (-90 + i * 1.5) * DEG, k = Math.exp(-((i / 6) ** 2));
        const x = Math.cos(a) * 88.5, y = Math.sin(a) * 88.5;
        const gr = g.createRadialGradient(x, y, 0, x, y, 11);
        gr.addColorStop(0, `rgba(255,226,170,${0.13 * k})`);
        gr.addColorStop(1, 'rgba(255,200,120,0)');
        g.globalCompositeOperation = 'lighter';
        g.fillStyle = gr;
        g.fillRect(x - 11, y - 11, 22, 22);
    }
    g.restore();
};

const nightPatrol: FrameDef<NightState> = {
    init: () => ({ glints: [], next: 0.3, meteors: [], meteorIn: 2.4, blink: 9, blinkIn: 3.2, lit: [] }),
    step: (s, { t, dt, rnd }) => {
        const stars: number[][] = ACH.night?.stars ?? [];
        // tarama ışığının geçtiği yıldızlar parlar, sonra söner
        const scan = nightScan(t);
        for (let i = 0; i < stars.length; i++) {
            const a = Math.atan2(stars[i][1], stars[i][0]) / DEG + 90;
            const d = Math.abs(((a - scan + 540) % 360) - 180), e = Math.abs(((a + scan + 540) % 360) - 180);
            const hit = Math.exp(-((Math.min(d, e) / 9) ** 2));
            s.lit[i] = Math.max(hit, (s.lit[i] ?? 0) * Math.exp(-dt / 0.55));
        }
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.22 + rnd() * 0.4;
            const r = rnd();
            const [x, y] = r < 0.6 ? polar(rnd() * 360, 75.7) : [(rnd() < 0.5 ? -1 : 1) * (4 + rnd() * 22), -100 - rnd() * 18];
            s.glints.push({ x, y, age: 0, life: 0.5 + rnd() * 0.4, size: 3 + rnd() * 3, rot: rnd(), c: [225, 238, 255] });
        }
        s.glints = ageGlints(s.glints, dt);
        s.meteorIn -= dt;
        if (s.meteorIn <= 0) {
            s.meteorIn = 3.8 + rnd() * 3.5;
            const dir = rnd() < 0.5 ? -1 : 1;
            s.meteors.push({ a: 90 + dir * (52 + rnd() * 40), dir, r: 84 + rnd() * 9, age: 0, life: 0.9 + rnd() * 0.3 });
        }
        for (const m of s.meteors) m.age += dt;
        s.meteors = s.meteors.filter(m => m.age < m.life);
        s.blink += dt; s.blinkIn -= dt;
        if (s.blinkIn <= 0) { s.blink = 0; s.blinkIn = rnd() < 0.25 ? 0.34 : 3 + rnd() * 3.6; }
    },
    draw: (s, env) => {
        const { ctx, t } = env;
        const A = ACH.night;
        const ring = image('nb_ring'), owl = image('nb_owl'), lid = image('nb_lid'), moon = image('nb_moon'), shadow = image('nb_shadow'), sweep = image('nb_sweep');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        if (ring && shadow) drawLayer(ctx, cachedLayer(s, 'ring', '', ctx, g => { drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring); }), unitBox(A.shadow));

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // far huzmesi iki yana ayrılıp altta buluşur
        const scan = nightScan(t), power = nightPower(t);
        if (ring && power > 0.02) {
            const beam = cachedLayer(s, 'beam', '', ctx, paintBeam);
            ctx.globalAlpha = power;
            drawLayer(ctx, beam, [-34, -101, 68, 34], [0, 0], scan * DEG);
            drawLayer(ctx, beam, [-34, -101, 68, 34], [0, 0], -scan * DEG);
            ctx.globalAlpha = 1;
        }
        const stars: number[][] = A.stars;
        for (let i = 0; i < stars.length; i++) {
            const [x, y, r] = stars[i];
            const tw = 0.22 + 0.22 * Math.sin(t * (1.1 + (i % 5) * 0.37) + i * 2.1);
            const k = clamp(tw + (s.lit[i] ?? 0) * 0.95);
            if (k > 0.05) glint4(ctx, x, y, r * (0.16 + 0.22 * k), k, 0, [205, 226, 255]);
        }
        // kayan yıldız
        ctx.lineCap = 'butt';
        for (const m of s.meteors) {
            const p = m.age / m.life, head = m.a + m.dir * 46 * p, al = Math.sin(p * Math.PI);
            for (let j = 0; j < 12; j++) {
                const a0 = head - m.dir * j * 1.6, k = 1 - j / 12;
                ctx.strokeStyle = `rgba(214,232,255,${0.85 * al * k * k})`;
                ctx.lineWidth = 0.3 + 1.3 * k;
                ctx.beginPath(); ctx.arc(0, 0, m.r, -a0 * DEG, -(a0 - m.dir * 1.6) * DEG, m.dir < 0); ctx.stroke();
            }
            const [hx, hy] = polar(head, m.r);
            bloom(ctx, hx, hy, 5, [200, 225, 255], 0.85 * al);
        }
        ctx.restore();

        // ay: kadranın üzerinde saat yönünde ilerler, evresi konumuna göre değişir
        if (moon) {
            const lap = (t / NB_LAP) % 1, ma = -90 - 360 * lap;
            const [mx, my] = polar(ma, 88.5), R = 10.8;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const halo = ctx.createRadialGradient(mx, my, R * 0.7, mx, my, 25);
            halo.addColorStop(0, 'rgba(255,238,200,0.62)'); halo.addColorStop(0.35, 'rgba(190,212,255,0.22)'); halo.addColorStop(1, 'rgba(150,180,255,0)');
            ctx.fillStyle = halo; ctx.fillRect(mx - 25, my - 25, 50, 50);
            ctx.restore();
            const w = A.moon[2] * LPX, h = A.moon[3] * LPX;
            blit(ctx, moon, 0, 0, moon.naturalWidth, moon.naturalHeight, mx - w / 2, my - h / 2, w, h);
            // evre gölgesi: dolunay altta, tepeye doğru hilal
            const ph = 0.5 - 0.5 * Math.cos(lap * Math.PI * 2), side = lap < 0.5 ? 1 : -1;
            if (ph > 0.03) {
                const e = R * Math.cos(ph * Math.PI * 0.64);
                ctx.save();
                ctx.translate(mx, my); ctx.scale(side, 1);
                ctx.fillStyle = 'rgba(4,8,26,0.72)';
                ctx.beginPath();
                ctx.arc(0, 0, R + 0.15, -Math.PI / 2, Math.PI / 2);
                ctx.ellipse(0, 0, Math.abs(e), R + 0.15, 0, Math.PI / 2, -Math.PI / 2, e > 0);
                ctx.fill();
                ctx.restore();
            }
        }

        if (owl) {
            drawLayer(ctx, cachedLayer(s, 'owl', '', ctx, g => drawFit(g, owl, A.owl)), unitBox(A.owl));
            lightPass(ctx, sweep, A.sweep, t + 4.4, 7.6, 2.2, 0.5);
            // gözler: halojen kor + göz kırpma
            const bk = s.blink < 0.26 ? Math.sin((s.blink / 0.26) * Math.PI) : 0;
            const open = 1 - bk, glow = (0.35 + 0.65 * power) * open;
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            for (const [x, y] of NB_EYES) {
                bloom(ctx, x, y, 15 + 5 * power, [255, 176, 70], 0.5 * glow);
                bloom(ctx, x, y, 4.6, [255, 235, 195], 0.95 * glow);
            }
            ctx.restore();
            if (lid && bk > 0.02) {
                ctx.save();
                ctx.beginPath();
                for (const [x, y] of NB_EYES) ctx.rect(x - NB_EYE_R, y - NB_EYE_R, NB_EYE_R * 2, NB_EYE_R * 2 * bk);
                ctx.clip();
                drawFit(ctx, lid, A.lid);
                ctx.restore();
            }
            // yatay mercek parlaması
            if (glow > 0.4) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                for (const [x, y] of NB_EYES) {
                    const L = 17 * (glow - 0.3), gr = ctx.createLinearGradient(x - L, y, x + L, y);
                    gr.addColorStop(0, 'rgba(255,190,100,0)'); gr.addColorStop(0.5, `rgba(255,236,205,${0.75 * (glow - 0.3)})`); gr.addColorStop(1, 'rgba(255,190,100,0)');
                    ctx.fillStyle = gr;
                    ctx.fillRect(x - L, y - 0.45, L * 2, 0.9);
                }
                ctx.restore();
            }
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlints(ctx, s.glints);
        ctx.restore();
    },
};
// Tarama açısı (0 = tepe, 180 = alt) ve far gücü
const nightScan = (t: number) => { const u = (t % NB_SCAN) / NB_SCAN; return 34 + 152 * ease(clamp(u / 0.72)); };
const nightPower = (t: number) => { const u = (t % NB_SCAN) / NB_SCAN; return u < 0.72 ? Math.min(1, u / 0.08) * Math.min(1, (0.72 - u) / 0.1) : 0; };

// ---------------- KITALARARASI GEZGİN ----------------
// Altın eş yükselti çizgili petrol yeşili harita bandı, tepede gerçekten dönen altın kıtalı küre, altta kuzeyi arayan
// pusula. Altın motosiklet derece ölçekli bezelin üzerinde dünya turu atar; geçtiği Paraiba durakları yanar.

const WT_GLOBE: [number, number] = [0, -97.2];
const WT_R = 17.2;
const WT_TILT = 23.4 * DEG;
const WT_LAP = 15;      // motorun bir turu (s)
const WT_STOPS = [45, 0, -45, 225, 180, 135];
const WT_W = 1024, WT_H = 512;

// Kara maskesi ve küre render'larının pikselleri bir kez okunur
let landMask: Uint8ClampedArray | null | undefined;
const readLand = (): Uint8ClampedArray | null => {
    if (landMask !== undefined) return landMask;
    const img = image('wt_land');
    if (!img) return null;
    try {
        const c = document.createElement('canvas'); c.width = WT_W; c.height = WT_H;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, WT_W, WT_H);
        const d = g.getImageData(0, 0, WT_W, WT_H).data;
        const m = new Uint8ClampedArray(WT_W * WT_H);
        for (let i = 0; i < m.length; i++) m[i] = d[i * 4];
        landMask = m;
    } catch { landMask = null; }
    return landMask;
};

interface GlobeBuf { D: number; c: HTMLCanvasElement; g: CanvasRenderingContext2D; out: ImageData; px32: Uint32Array; n: number; idx: Int32Array; row: Int32Array; col: Float32Array; shR: Int32Array; shC: Float32Array; sea: Uint8ClampedArray; land: Uint8ClampedArray }
const globeBufs = new WeakMap<object, GlobeBuf>();
// Kürenin her pikseli için enlem satırı ve boylam ofseti önceden hesaplanır; karede yalnızca maske okunur
const globeBuf = (owner: object, D: number): GlobeBuf | null => {
    const old = globeBufs.get(owner);
    if (old && old.D === D) return old;
    const img = image('wt_globe');
    if (!img || !readLand()) return null;
    const read = (sx: number): Uint8ClampedArray => {
        const w = img.naturalWidth / 2, c = document.createElement('canvas');
        c.width = c.height = D;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        // kademeli küçültme: ince guilloché deseninde hareli görüntü oluşmasın
        const s = atScale(img, D / w) as HTMLCanvasElement;
        const sw = (s instanceof HTMLImageElement ? s.naturalWidth : s.width) / 2, sh = s instanceof HTMLImageElement ? s.naturalHeight : s.height;
        g.imageSmoothingQuality = 'high';
        g.drawImage(s, sx * sw, 0, sw, sh, 0, 0, D, D);
        return g.getImageData(0, 0, D, D).data;
    };
    const sea = read(0), land = read(1), R = D / 2;
    const idx: number[] = [], row: number[] = [], col: number[] = [], shR: number[] = [], shC: number[] = [];
    const st = Math.sin(WT_TILT), ct = Math.cos(WT_TILT);
    const uv = (x: number, y: number): [number, number] => {
        const q = Math.min(1, x * x + y * y), z = Math.sqrt(1 - q);
        const Y = x * st + y * ct, X = x * ct - y * st;
        return [Math.min(WT_H - 1, Math.floor((0.5 - Math.asin(Math.max(-1, Math.min(1, Y))) / Math.PI) * WT_H)) * WT_W, (Math.atan2(X, z) / (Math.PI * 2)) * WT_W];
    };
    for (let j = 0; j < D; j++) for (let i = 0; i < D; i++) {
        const x = (i + 0.5 - R) / R, y = (R - j - 0.5) / R;
        if (x * x + y * y > 1.02 || !sea[(j * D + i) * 4 + 3]) continue;
        const [a, b] = uv(x, y), [c2, d2] = uv(x - 0.035, y + 0.045); // ışık sol üstten: gölge için kaydırılmış örnek
        idx.push(j * D + i); row.push(a); col.push(b); shR.push(c2); shC.push(d2);
    }
    const c = document.createElement('canvas'); c.width = c.height = D;
    const g = c.getContext('2d')!;
    const out = g.createImageData(D, D);
    const b: GlobeBuf = { D, c, g, out, px32: new Uint32Array(out.data.buffer), n: idx.length, idx: Int32Array.from(idx), row: Int32Array.from(row), col: Float32Array.from(col), shR: Int32Array.from(shR), shC: Float32Array.from(shC), sea, land };
    globeBufs.set(owner, b);
    return b;
};
const drawGlobe = (ctx: CanvasRenderingContext2D, owner: object, lon: number, box: number[]) => {
    const T = ctx.getTransform(), k = Math.hypot(T.a, T.b);
    const D = Math.max(8, Math.round(box[2] * LPX * k));
    const B = globeBuf(owner, D), M = landMask;
    if (!B || !M) return false;
    const { n, idx, row, col, shR, shC, sea, land, px32 } = B;
    const off = ((((lon + 180) / 360) % 1) + 1) * WT_W;
    for (let q = 0; q < n; q++) {
        const p = idx[q], p4 = p << 2;
        const m = M[row[q] + ((col[q] + off + WT_W) & 1023)];
        const m2 = M[shR[q] + ((shC[q] + off + WT_W) & 1023)];
        // kara: altın (gölgeye bakan kenarda parlak); deniz: emaye (karanın gölgesi düşer)
        const hi = m > m2 ? 1 + (m - m2) * 0.0028 : 1, lo = m2 > m ? 1 - (m2 - m) * 0.0026 : 1;
        const a = m / 255, b = 1 - a;
        let r = land[p4] * hi * a + sea[p4] * lo * b, g = land[p4 + 1] * hi * a + sea[p4 + 1] * lo * b, l = land[p4 + 2] * hi * a + sea[p4 + 2] * lo * b;
        if (r > 255) r = 255; if (g > 255) g = 255; if (l > 255) l = 255;
        px32[p] = (sea[p4 + 3] << 24) | (l << 16) | (g << 8) | r;
    }
    B.g.putImageData(B.out, 0, 0);
    const [ux, uy] = lu(box[0], box[1]);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(B.c, Math.round(T.e + ux * k), Math.round(T.f + uy * k));
    ctx.restore();
    return true;
};

interface TourState { a: number; v: number; needle: number; nv: number; aim: number; aimIn: number; stops: number[]; glints: JewelGlint[]; next: number; dust: Mote[] }

// Motor tepedeyken farın yeri; huzme ve ışık izi bu konumda bir kez boyanır, çizimde turla birlikte döndürülür
const WT_LAMP: [number, number] = [10, -116];
const paintTrail = (g: CanvasRenderingContext2D) => {
    const from = 95, span = 46, R = 105;
    if (!g.createConicGradient) return;
    g.globalCompositeOperation = 'lighter';
    // genişten dara üst üste: yumuşak kızıl hale, altın gövde, akkor çekirdek
    const passes: [number, number, RGB, RGB][] = [[3.4, 0.16, [255, 40, 10], [255, 120, 30]], [2.2, 0.26, [255, 50, 14], [255, 150, 50]], [1.2, 0.55, [255, 80, 20], [255, 190, 90]], [0.45, 1, [255, 120, 40], [255, 244, 214]]];
    for (const [w, al, tail, head] of passes) {
        const gr = g.createConicGradient(-(from + span) * DEG, 0, 0);
        for (let i = 0; i <= 14; i++) { const k = i / 14; gr.addColorStop((k * span) / 360, rgba(mix(tail, head, k), al * k ** 1.8)); }
        gr.addColorStop(span / 360 + 0.0005, rgba(head, 0));
        g.fillStyle = gr;
        g.beginPath();
        for (let i = 0; i <= 60; i++) { const k = i / 60, [x, y] = polar(from + span * k, R + w * (1 - 0.75 * k)); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
        for (let i = 60; i >= 0; i--) { const k = i / 60, [x, y] = polar(from + span * k, R - w * (1 - 0.75 * k)); g.lineTo(x, y); }
        g.closePath(); g.fill();
    }
};
const paintCone = (g: CanvasRenderingContext2D) => {
    const [x, y] = WT_LAMP;
    g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(x, y, 0, x, y, 30);
    for (let i = 0; i <= 10; i++) { const k = i / 10; gr.addColorStop(k, `rgba(255,242,210,${0.085 * (1 - k) ** 1.5})`); }
    g.fillStyle = gr;
    for (let i = 1; i <= 9; i++) { const w = 0.32 * (i / 9) ** 0.8; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 30, 0.16 - w, 0.16 + w); g.closePath(); g.fill(); }
};

const worldTour: FrameDef<TourState> = {
    init: () => ({ a: 62, v: 0, needle: 40, nv: 0, aim: 0, aimIn: 1.5, stops: WT_STOPS.map(() => 0), glints: [], next: 0.3, dust: [] }),
    step: (s, { t, dt, rnd }) => {
        // motor: hafifçe hızlanıp yavaşlayan tur, saat yönünde
        s.v = (360 / WT_LAP) * (1 + 0.35 * Math.sin(t * 0.9));
        s.a = (s.a - s.v * dt + 360) % 360;
        for (let i = 0; i < WT_STOPS.length; i++) {
            const d = Math.abs(((s.a - WT_STOPS[i] + 900) % 360) - 180);
            if (d < 4 && s.stops[i] < 0.6) {
                const [x, y] = polar(WT_STOPS[i], 86.1);
                s.glints.push({ x, y, age: 0, life: 0.8, size: 8, rot: 0.2, c: [120, 255, 235] });
                s.stops[i] = 1;
            }
            s.stops[i] *= Math.exp(-dt / 2.6);
        }
        // pusula iğnesi: sönümlü yay; ara sıra hedefi oynar, sonunda kuzeyde durur
        s.aimIn -= dt;
        if (s.aimIn <= 0) { s.aimIn = 2.2 + rnd() * 2.6; s.aim = rnd() < 0.45 ? 0 : (rnd() - 0.5) * 95; }
        s.nv += ((s.aim - s.needle) * 26 - s.nv * 2.6) * dt;
        s.needle += s.nv * dt;
        // egzoz ışıltısı
        if (s.dust.length < 40 && rnd() < dt * 26) {
            const [x, y] = polar(s.a + 9, 106 + rnd() * 4);
            s.dust.push({ x, y, vy: 0, ph: rnd() * 6, age: 0, life: 0.7 + rnd() * 0.6, r: 0.6 + rnd() * 0.9 });
        }
        for (const d of s.dust) { d.age += dt; const L = Math.hypot(d.x, d.y); d.x += (d.x / L) * 5 * dt; d.y += (d.y / L) * 5 * dt; }
        s.dust = s.dust.filter(d => d.age < d.life);
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.25 + rnd() * 0.45;
            const [x, y] = rnd() < 0.7 ? polar(rnd() * 360, 74.8) : [WT_GLOBE[0] + 20.3 * Math.cos(rnd() * 6.28), WT_GLOBE[1] + 20.3 * Math.sin(rnd() * 6.28)];
            s.glints.push({ x, y, age: 0, life: 0.5 + rnd() * 0.4, size: 3 + rnd() * 3, rot: rnd(), c: [255, 246, 226] });
        }
        s.glints = ageGlints(s.glints, dt);
    },
    draw: (s, env) => {
        const { ctx, t } = env;
        const A = ACH.world;
        const ring = image('wt_ring'), mount = image('wt_mount'), ecl = image('wt_ecl'), needle = image('wt_needle'), shadow = image('wt_shadow'), sweep = image('wt_sweep'), bike = image('wt_bike'), globe = image('wt_globe');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        if (ring && shadow) drawLayer(ctx, cachedLayer(s, 'ring', '', ctx, g => { drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring); }), unitBox(A.shadow));
        if (needle && ring) {
            ctx.save();
            ctx.translate(0, 86.8); ctx.rotate(s.needle * DEG); ctx.translate(0, -86.8);
            drawFit(ctx, needle, A.needle);
            ctx.restore();
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // yanan duraklar
        for (let i = 0; i < WT_STOPS.length; i++) {
            const [x, y] = polar(WT_STOPS[i], 86.1), k = 0.12 + 0.08 * Math.sin(t * 1.6 + i) + 0.8 * s.stops[i];
            bloom(ctx, x, y, 6 + 6 * s.stops[i], [30, 240, 215], 0.6 * k);
        }
        // motorun bezeldeki ışık izi: arkada kızıl-altın, önde far
        drawLayer(ctx, cachedLayer(s, 'trail', '', ctx, paintTrail), [-84, -109, 84, 48], [0, 0], (90 - s.a) * DEG);
        for (const d of s.dust) bloom(ctx, d.x, d.y, 0.5 + d.r * 1.1, [255, 172, 62], 1 - d.age / d.life);
        ctx.restore();

        if (bike) {
            const B = A.bike, step = 360 / B.frames, m = ((90 - s.a) % 360 + 360) % 360, k = Math.floor(m / step) % B.frames, rest = m - Math.floor(m / step) * step, f = rest / step;
            const half = (B.w / 2) * LPX;
            const one = (i: number, rot: number, al: number) => {
                const [cx, cy] = polar(90 - i * step, 115.5);
                ctx.save();
                ctx.globalAlpha = al;
                ctx.rotate(rot * DEG);
                blit(ctx, bike, (i % B.cols) * B.w, Math.floor(i / B.cols) * B.w, B.w, B.w, cx - half, cy - half, half * 2, half * 2);
                ctx.restore();
            };
            one(k, rest, 1);
            if (f > 0.03) one((k + 1) % B.frames, rest - step, f);
            // far huzmesi
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            drawLayer(ctx, cachedLayer(s, 'cone', '', ctx, paintCone), [WT_LAMP[0], WT_LAMP[1] - 12, 32, 24], [0, 0], (90 - s.a) * DEG);
            ctx.rotate((90 - s.a) * DEG);
            const [lx, ly] = WT_LAMP;
            bloom(ctx, lx, ly, 4.4, [255, 240, 205], 0.9);
            bloom(ctx, -11.5, -113.4, 3, [255, 50, 30], 0.75);
            ctx.restore();
        }

        if (mount) drawLayer(ctx, cachedLayer(s, 'mount', '', ctx, g => drawFit(g, mount, A.mount)), unitBox(A.mount));
        if (globe) {
            if (!drawGlobe(ctx, s, 30 - t * 14, A.globe)) {
                // piksel okunamıyorsa (CORS) sabit emaye küre
                const [ux, uy] = lu(A.globe[0], A.globe[1]);
                blit(ctx, globe, 0, 0, globe.naturalWidth / 2, globe.naturalHeight, ux, uy, A.globe[2] * LPX, A.globe[3] * LPX);
            }
            // atmosfer: kürenin kenarında ince mavi ışık
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const at = ctx.createRadialGradient(WT_GLOBE[0], WT_GLOBE[1], WT_R * 0.72, WT_GLOBE[0], WT_GLOBE[1], WT_R * 1.12);
            at.addColorStop(0, 'rgba(60,190,255,0)'); at.addColorStop(0.68, 'rgba(80,205,255,0.30)'); at.addColorStop(1, 'rgba(60,170,255,0)');
            ctx.fillStyle = at; ctx.fillRect(WT_GLOBE[0] - 20, WT_GLOBE[1] - 20, 40, 40);
            ctx.restore();
        }
        if (ecl) drawFit(ctx, ecl, A.ecl);
        lightPass(ctx, sweep, A.sweep, t + 5, 7, 2.3, 0.42);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawGlints(ctx, s.glints);
        ctx.restore();
    },
};

// ---------------- KARDEŞLİK BAĞI ----------------
// Üç sürücü, tek yol: sarı, rose ve pırlantalı beyaz altın kordonlar birbirine örülür. Kordonlardan yükselen ışıklar
// kalp kesim yakutta buluşur; yakut her buluşmada iki vuruşla atar.

const KB_N = 14;                // örgü periyodu
const KB_HEART: [number, number] = [0, -97.6];
const KB_BEAT = 1.9;            // s
const KB_NODES = [30, 0, -30, 210, 180, 150];
const KB_COL: RGB[] = [[255, 196, 96], [255, 150, 120], [225, 238, 255]];
// lub-dub zarfı
const beatAt = (t: number) => { const u = t % KB_BEAT; const p = (c: number, w: number) => Math.exp(-(((u - c) / w) ** 2)); return p(0.12, 0.07) + 0.65 * p(0.40, 0.085); };

interface BondState { theta: number; glints: JewelGlint[]; next: number; motes: Mote[] }

let heartPath: Path2D | null = null;
const heartOutline = (): Path2D => {
    if (heartPath) return heartPath;
    const p = new Path2D();
    for (let i = 0; i <= 90; i++) {
        const q = (i / 90) * Math.PI * 2;
        const x = (16 * Math.sin(q) ** 3) / 16.5, y = -((13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) / 16.5 + 0.08);
        if (i) p.lineTo(x, y); else p.moveTo(x, y);
    }
    p.closePath();
    heartPath = p;
    return p;
};

const brotherhood: FrameDef<BondState> = {
    init: () => ({ theta: 0, glints: [], next: 0.2, motes: [] }),
    step: (s, { t, dt, rnd }) => {
        s.theta = (s.theta + (4 + 9 * beatAt(t)) * dt) % 3600;
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.16 + rnd() * 0.32;
            const r = rnd();
            const [x, y] = r < 0.45 ? polar(rnd() * 360, 74.2) : r < 0.8 ? polar(rnd() * 360, 80 + rnd() * 13) : [KB_HEART[0] + (rnd() - 0.5) * 34, KB_HEART[1] - 6 + (rnd() - 0.5) * 26];
            s.glints.push({ x, y, age: 0, life: 0.45 + rnd() * 0.4, size: 3 + rnd() * 3.4, rot: rnd(), c: [255, 244, 238] });
        }
        s.glints = ageGlints(s.glints, dt);
        if (s.motes.length < 34 && rnd() < dt * 9) s.motes.push({ x: (rnd() - 0.5) * 44, y: -98 + (rnd() - 0.5) * 16, vy: -(5 + rnd() * 9), ph: rnd() * 6, age: 0, life: 1.2 + rnd(), r: 0.6 + rnd() * 0.9 });
        for (const m of s.motes) { m.age += dt; m.y += m.vy * dt; m.x += Math.sin(m.ph + m.age * 2) * 3 * dt; }
        s.motes = s.motes.filter(m => m.age < m.life);
    },
    draw: (s, env) => {
        const { ctx, t } = env;
        const A = ACH.bond;
        const ring = image('kb_ring'), top = image('kb_top'), heart = image('kb_heart'), shadow = image('kb_shadow'), rotor = image('kb_rotor');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        const b = beatAt(t);
        if (ring && shadow) drawLayer(ctx, cachedLayer(s, 'ring', '', ctx, g => { drawFit(g, shadow, A.shadow); drawFit(g, ring, A.ring); }), unitBox(A.shadow));
        if (rotor) drawTurn(ctx, rotor, A.rotor as Sheet, 360 / KB_N / A.rotor.frames, s.theta, true);

        // üç renkte ışık, kordonların kıvrımını izleyerek alttan kalbe yükselir ve vuruş anında varır
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const u = (t % (KB_BEAT * 2)) / (KB_BEAT * 2);
        for (let j = 0; j < 3; j++) for (const side of [-1, 1]) {
            for (let q = 0; q < 11; q++) {
                const p = u - q * 0.0075;
                if (p < 0) continue;
                const ang = -90 + side * 172 * ease(p);          // ekrandaki açı (saat yönünün tersi)
                const ph = KB_N * (ang - s.theta) * DEG + (j * Math.PI * 2) / 3;
                const [x, y] = polar(ang, 86.2 + 6.6 * Math.sin(ph));
                const k = (1 - q / 11) * Math.min(1, u * 9) * (0.55 + 0.45 * Math.sin(2 * ph));
                bloom(ctx, x, y, q === 0 ? 7 : 4.4 * (1 - q / 14), KB_COL[j], 0.62 * k);
            }
        }
        ctx.restore();

        if (top) drawLayer(ctx, cachedLayer(s, 'top', '', ctx, g => drawFit(g, top, A.top)), unitBox(A.top));
        const sp = ((t + 3) % 6.4) / 1.7;
        if (sp < 1) sheen(ctx, sp, 0.7, true);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // yan yakutlar ışık geçerken yanar
        const front = 172 * ease(u);
        for (const n of KB_NODES) {
            const d = Math.abs(((n + 90 + 540) % 360) - 180), k = 0.15 + 0.85 * Math.exp(-(((d - front) / 11) ** 2));
            const [x, y] = polar(n, 99);
            bloom(ctx, x, y, 6.5 + 3 * k, [255, 40, 70], 0.62 * k);
        }
        ctx.restore();

        if (heart) {
            const sc = 1 + 0.055 * b;
            const place = () => { ctx.translate(KB_HEART[0], KB_HEART[1]); ctx.scale(sc, sc); ctx.translate(-KB_HEART[0], -KB_HEART[1]); drawFit(ctx, heart, A.heart); };
            ctx.save(); place(); ctx.restore();
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = clamp(0.1 + 0.34 * b);
            place();
            ctx.restore();
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            bloom(ctx, KB_HEART[0], KB_HEART[1], 32, [255, 14, 48], 0.1 + 0.2 * b);
            // vuruşla yayılan kalp halkaları
            ctx.translate(KB_HEART[0], KB_HEART[1]);
            for (const d of [0.12, 0.40]) {
                const w = ((t % KB_BEAT) - d) / 0.95;
                if (w <= 0 || w >= 1) continue;
                const r = 21 + 13 * w;
                ctx.save();
                ctx.scale(r, r);
                ctx.strokeStyle = rgba([255, 70, 100], 0.5 * (1 - w) ** 1.6);
                ctx.lineWidth = (1.6 - w) / r;
                ctx.stroke(heartOutline());
                ctx.restore();
            }
            ctx.restore();
        }
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const m of s.motes) bloom(ctx, m.x, m.y, m.r * 2.4, [255, 120, 120], 0.45 * Math.sin((m.age / m.life) * Math.PI));
        drawGlints(ctx, s.glints);
        ctx.restore();
    },
};

// ---------------- APEX KOLEKSİYONERİ ----------------
// Mor emaye üzerinde, her biri farklı kesimde on dört renkli taş: gökkuşağı sırasıyla. Taşlar tek tek toplanır,
// ışıkları tepedeki kanarya elmasa uçar; koleksiyon tamamlanınca yıldız patlar ve altın kupa parlar.

const AK_STAR: [number, number] = [0, -97.5];
const AK_GEMS: { a: number; c: RGB }[] = ([
    [255, 30, 60], [255, 74, 24], [255, 140, 20], [255, 176, 30], [255, 214, 50], [170, 240, 40], [30, 225, 90],
    [20, 240, 200], [50, 190, 255], [40, 90, 255], [60, 70, 255], [120, 70, 255], [190, 60, 255], [255, 50, 160],
] as RGB[]).map((c, i) => ({ a: 90 - 22.5 * (i < 7 ? i + 1 : i + 2), c }));
const AK_STEP = 0.5, AK_CYCLE = AK_GEMS.length * AK_STEP + 3.2;

interface Shard { x: number; y: number; vx: number; vy: number; age: number; life: number; c: RGB; r: number }
interface CrownState { rays: number; on: number[]; glints: JewelGlint[]; next: number; shards: Shard[]; idx: number; burst: number; warm: number }

const apexCollector: FrameDef<CrownState> = {
    init: () => ({ rays: 0, on: AK_GEMS.map(() => 0), glints: [], next: 0.2, shards: [], idx: -1, burst: 0, warm: 0 }),
    step: (s, { t, dt, rnd }) => {
        const u = t % AK_CYCLE, i = Math.min(AK_GEMS.length, Math.floor(u / AK_STEP));
        s.rays = (s.rays + (7 + 60 * s.burst) * dt) % 3600;
        if (i !== s.idx) {
            s.idx = i;
            if (i < AK_GEMS.length) {
                s.on[i] = 1;
                const [x, y] = polar(AK_GEMS[i].a, 86.8);
                s.glints.push({ x, y, age: 0, life: 0.7, size: 9, rot: 0.3, c: mix(AK_GEMS[i].c, [255, 255, 255], 0.5) });
            } else {
                // koleksiyon tamam: tepe yıldızından tüm renklerde ışık saçılır
                s.burst = 1;
                for (let q = 0; q < 56; q++) {
                    const a = rnd() * Math.PI * 2, sp = 24 + rnd() * 62;
                    s.shards.push({ x: AK_STAR[0] + Math.cos(a) * 12, y: AK_STAR[1] + Math.sin(a) * 12, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 0.9 + rnd() * 0.9, c: AK_GEMS[q % 14].c, r: 0.8 + rnd() * 1.1 });
                }
            }
        }
        s.burst *= Math.exp(-dt / 0.75);
        // toplanan taşlar koleksiyon tamamlanana kadar yanık kalır
        for (let q = 0; q < s.on.length; q++) s.on[q] = q <= i && i < AK_GEMS.length ? Math.max(0.45, s.on[q] * Math.exp(-dt / 0.6)) : s.on[q] * Math.exp(-dt / 0.9);
        for (const p of s.shards) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.5 * dt; p.vy = p.vy * (1 - 1.5 * dt) + 22 * dt; }
        s.shards = s.shards.filter(p => p.age < p.life);
        s.next -= dt;
        if (s.next <= 0) {
            s.next = 0.14 + rnd() * 0.3;
            const r = rnd();
            const [x, y] = r < 0.4 ? polar(rnd() * 360, 74.1) : r < 0.75 ? polar(90 - 22.5 * (Math.floor(rnd() * 16) + 0.5), 86.8) : [AK_STAR[0] + 13.2 * Math.cos(rnd() * 6.28), AK_STAR[1] + 13.2 * Math.sin(rnd() * 6.28)];
            s.glints.push({ x, y, age: 0, life: 0.45 + rnd() * 0.4, size: 3 + rnd() * 3.4, rot: rnd(), c: [255, 248, 235] });
        }
        s.glints = ageGlints(s.glints, dt, 30);
    },
    draw: (s, env) => {
        const { ctx, t } = env;
        const A = ACH.crown;
        const rings = [image('ak_ring0'), image('ak_ring1'), image('ak_ring2'), image('ak_ring3'), image('ak_ring4')];
        const star5 = image('ak_star'), rays = image('ak_rays'), shadow = image('ak_shadow');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'low';
        // vitrin ışığı ağır ağır gidip gelir: Blender'da 5 ışık açısından render edilmiş hâller birbirine geçer
        const pos = 2 + 1.999 * Math.sin(t * 0.75), k = Math.min(3, Math.floor(pos)), f = pos - k;
        const ready = rings.every(Boolean) && shadow;
        const state = (i: number, al: number) => {
            ctx.globalAlpha = al;
            drawLayer(ctx, cachedLayer(s, 'ring' + i, '', ctx, g => drawFit(g, rings[i]!, A.ring)), unitBox(A.ring));
            ctx.globalAlpha = 1;
        };
        if (ready) {
            drawLayer(ctx, cachedLayer(s, 'shadow', '', ctx, g => drawFit(g, shadow!, A.shadow)), unitBox(A.shadow));
            state(k, 1);
            if (f > 0.01) state(k + 1, f);
            // kalan ışık hâlleri kare başına bir tane hazırlanır; sonradan ilk kullanımda takılma olmaz
            if (s.warm < rings.length) { const i = s.warm++; cachedLayer(s, 'ring' + i, '', ctx, g => drawFit(g, rings[i]!, A.ring)); }
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // yıldızın arkasındaki ışık
        bloom(ctx, AK_STAR[0], AK_STAR[1], 32, [255, 206, 90], 0.16 + 0.6 * s.burst);
        ctx.restore();
        if (rays && ready) {
            const R = A.rays, half = (R.b[2] / 2) * LPX, period = R.frames * R.step, m = ((s.rays % period) + period) % period;
            const q = Math.min(R.frames - 1, Math.floor(m / R.step)), rest = m - q * R.step;
            const one = (i: number, rr: number, al: number) => {
                ctx.save();
                ctx.globalAlpha = al;
                ctx.translate(AK_STAR[0], AK_STAR[1]); ctx.rotate(-rr * DEG);
                const sc = 1 + 0.07 * s.burst; ctx.scale(sc, sc);
                blit(ctx, rays, (i % R.cols) * R.b[2], Math.floor(i / R.cols) * R.b[3], R.b[2], R.b[3], -half, -half, half * 2, half * 2);
                ctx.restore();
            };
            one(q, rest, 1);
            if (rest / R.step > 0.03) one((q + 1) % R.frames, rest - R.step, rest / R.step);
        }
        if (star5 && ready) {
            const [x, y, w, h] = A.star.b, [ux, uy] = lu(x, y);
            for (const [i, al] of [[k, 1], [k + 1, f]]) {
                if (al < 0.01) continue;
                ctx.globalAlpha = al;
                blit(ctx, star5, i * w, 0, w, h, ux, uy, w * LPX, h * LPX);
            }
            ctx.globalAlpha = 1;
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < AK_GEMS.length; i++) {
            const g = AK_GEMS[i], [x, y] = polar(g.a, 86.8), on = clamp(s.on[i] + 0.7 * s.burst);
            if (on > 0.02) bloom(ctx, x, y, 9.5 + 5 * on, g.c, 0.62 * on);
        }
        // toplanan ışık, dış kenarın üzerinden kavis çizerek yıldıza uçar
        const u = t % AK_CYCLE;
        for (let i = 0; i < AK_GEMS.length; i++) {
            const p = (u - i * AK_STEP - 0.08) / 0.85;
            if (p <= 0 || p >= 1.12) continue;
            const g = AK_GEMS[i], from = g.a, d = i < 7 ? 90 - from : -(from + 270);
            for (let q = 0; q < 20; q++) {
                const pp = p - q * 0.0105;
                if (pp <= 0 || pp >= 1) continue;
                const e = ease(pp), [x, y] = polar(from + d * e, 86.8 + (97.5 - 86.8) * e + 15 * Math.sin(pp * Math.PI));
                bloom(ctx, x, y, q ? 4.4 * (1 - q / 24) : 6.4, q ? g.c : mix(g.c, [255, 255, 255], 0.35), (q ? 0.5 : 0.95) * (1 - q / 20));
            }
            if (p > 0.92) bloom(ctx, AK_STAR[0], AK_STAR[1], 20, g.c, 0.5 * (1 - Math.abs(p - 1.02) / 0.1));
        }
        if (s.burst > 0.02) {
            glint4(ctx, AK_STAR[0], AK_STAR[1], 20 * s.burst, s.burst, t * 0.4, [255, 236, 170]);
            bloom(ctx, 0, 88, 22, [255, 206, 100], 0.55 * s.burst);
            glint4(ctx, 7.5, 80.6, 7 * s.burst, s.burst, 0.3, [255, 240, 200]);
        }
        for (const p of s.shards) bloom(ctx, p.x, p.y, p.r * 2.6, p.c, 0.85 * (1 - p.age / p.life) * clamp((126 - Math.max(Math.abs(p.x), Math.abs(p.y))) / 14)); // tuval kenarında yumuşakça söner
        drawGlints(ctx, s.glints);
        ctx.restore();
    },
};

const FRAMES: Record<BlenderFrameId, FrameDef<any>> = {
    'carbon-ceramic': carbonCeramic,
    'gold-chain': goldChain,
    'diamond-halo': diamondHalo,
    'gold-wings': goldWings,
    'titan-turbine': turbine,
    'night-patrol': nightPatrol,
    'world-tour': worldTour,
    'brotherhood': brotherhood,
    'apex-collector': apexCollector,
};

export const mountBlenderFrame = (canvas: HTMLCanvasElement, id: BlenderFrameId): (() => void) =>
    mountScene(canvas, FRAMES[id], id.length * 104729 + 7);
