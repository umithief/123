// Blender ile render edilmiş çerçevelerin ortak çalışma zamanı: görsel yükleme, 1:1 katman önbelleği, dönen parça,
// ışık geçişi ve parıltı yardımcıları. Tüm kareler 1024 px'tir ve canvas'ın tamamını (260 birim) kaplar.

import { RGB, rgba, mix, bloom, clamp, DEG } from './premiumFrames';
import { UP } from './blenderBoxes';

// --- VARLIKLAR ---

// Her katman frames3d/<ad>.webp dosyasındadır. Adresleri dışarıdan vermek için (ör. CDN ya da data URI) kaydet.
const assetOverrides: Record<string, string> = {};
export const registerBlenderAssets = (map: Record<string, string>) => { Object.assign(assetOverrides, map); };

// Vite bu kalıbı derlemede tanır ve klasördeki dosyaları paketler
const assetUrl = (name: string): string => assetOverrides[name] ?? new URL(`./frames3d/${name}.webp`, import.meta.url).href;

// Pikselleri okunan katmanlar (dönen küre); başka bir alan adından sunuluyorsa CORS izni gerekir
const PIXEL_ASSETS = new Set(['wt_globe', 'wt_land']);

const images = new Map<string, HTMLImageElement | null>();

// Görseli bir kez yükler; hazır değilse null döner (çerçeve yüklenince kendiliğinden belirir)
export const image = (name: string): HTMLImageElement | null => {
    const known = images.get(name);
    if (known !== undefined) return known;
    images.set(name, null);
    const img = new Image();
    img.decoding = 'async';
    if (PIXEL_ASSETS.has(name)) img.crossOrigin = 'anonymous';
    // önce arka planda çözülür; ilk çizimde kare kaçmaz. "Hareketi azalt" açıkken tek kare çizen çerçeveler bu olayla yenilenir
    const ready = () => { images.set(name, img); window.dispatchEvent(new Event('mvf-asset')); };
    img.onload = () => { if (img.decode) img.decode().then(ready, ready); else ready(); };
    img.src = assetUrl(name);
    return null;
};

// Hepsini aynı anda ister (sırayla değil); tümü hazırsa true
export const allReady = (...names: string[]): boolean => names.map(image).every(Boolean);

// --- KATMANLAR ---

export const LUX_N = 1024;
// Görseli canvas'ın gerçek piksel ölçeğine bir kez küçültür (yüksek kalite); her karede yalnızca ~1:1 döndürme kalır.
// Büyük sprite'ı her karede küçültmek yazılımsal çizimde çok pahalıdır.
const scaledCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, Map<number, HTMLCanvasElement>>();

export const atScale = (src: HTMLImageElement | HTMLCanvasElement, s: number): HTMLImageElement | HTMLCanvasElement => {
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
export const blit = (ctx: CanvasRenderingContext2D, src: HTMLImageElement | HTMLCanvasElement,
    sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => {
    const m = ctx.getTransform();
    const img = atScale(src, (Math.hypot(m.a, m.b) * dw) / sw);
    const full = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const r = (img instanceof HTMLImageElement ? img.naturalWidth : img.width) / full;
    ctx.drawImage(img, sx * r, sy * r, sw * r, sh * r, dx, dy, dw, dh);
};

export type Box = [number, number, number, number];

export interface Sheet { x: number; w: number; cols: number; frames: number }

export const LPX = 260 / LUX_N;

export const lu = (x: number, y: number): [number, number] => [(x - LUX_N / 2) * LPX, (y - LUX_N / 2) * LPX];

// Sabit katmanlar canvas'ın gerçek piksel boyutunda bir kez birleştirilir; her karede yalnızca 1:1 bir kopya çizilir.
interface LayerCache { key: string; c: HTMLCanvasElement }

const layerCaches = new WeakMap<object, Map<string, LayerCache>>();

export const cachedLayer = (owner: object, name: string, key: string, ctx: CanvasRenderingContext2D, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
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
export const drawLayer = (ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, box: number[], pivot?: [number, number], ang = 0, dx = 0, dy = 0) => {
    const t = ctx.getTransform();
    const k = Math.hypot(t.a, t.b);
    const pad = 3;
    const x0 = Math.max(0, Math.floor(t.e + box[0] * k) - pad), y0 = Math.max(0, Math.floor(t.f + box[1] * k) - pad);
    const x1 = Math.min(c.width, Math.ceil(t.e + (box[0] + box[2]) * k) + pad), y1 = Math.min(c.height, Math.ceil(t.f + (box[1] + box[3]) * k) + pad);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, dx * k, dy * k);
    if (pivot && ang) {
        const px = t.e + pivot[0] * k, py = t.f + pivot[1] * k;
        ctx.translate(px, py); ctx.rotate(ang); ctx.translate(-px, -py);
    }
    ctx.drawImage(c, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
};

// Piksel kutusunu birim kutusuna çevirir
export const unitBox = (b: number[]): number[] => { const [x, y] = lu(b[0], b[1]); return [x, y, b[2] * LPX, b[3] * LPX]; };

// Kırpılmış katmanı Blender karesindeki yerine çizer
export const drawBox = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, b: Box | number[]) => {
    const [ux, uy] = lu(b[0], b[1]);
    blit(ctx, img, 0, 0, b[2], b[3], ux, uy, b[2] * LPX, b[3] * LPX);
};

// Dönen katman: en yakın render açısı + kalan dönüş; cross açıkken bir sonraki açı ile harmanlanır (pırlanta pırıltısı akıcı değişir)
export const drawTurn = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, S: Sheet, step: number, theta: number, cross: boolean, alpha = 1) => {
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

export const bigEnough = (ctx: CanvasRenderingContext2D) => { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) * 260 > 190; };

// Dört kollu yıldız parıltısı (pırlanta ışıltısı)
export const glint4 = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number, a: number, rot: number, tint: RGB = [255, 255, 255]) => {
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
export const sheen = (g: CanvasRenderingContext2D, p: number, a: number, warm = false) => {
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

export const multiplied = (key: string, img: HTMLImageElement, c: RGB, clip?: (g: CanvasRenderingContext2D) => void, keep = 0.0, white = 0.1): HTMLCanvasElement => {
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
    g.fillStyle = rgba(mix(c, [255, 255, 255], white), 1);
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

// Kendi çözünürlüğünde saklanan katmanı Blender karesindeki kutusuna çizer (kutu 1024 uzayında)
export const drawFit = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | HTMLCanvasElement, b: number[]) => {
    const [ux, uy] = lu(b[0], b[1]);
    const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width, h = img instanceof HTMLImageElement ? img.naturalHeight : img.height;
    blit(ctx, img, 0, 0, w, h, ux, uy, b[2] * LPX, b[3] * LPX);
};

// g: kare başına katsayı; ışık tam tepedeyken düz yüzeylerin tümden yanıp beyaza kaçmasını önler
export interface SweepSheet { b: number[]; w: number; h: number; n: number; g?: number[] }

// Blender'da n konumda render edilmiş ışık geçişi (4 sütunlu tablo, eklemeli); pos 0..n-1
export const drawLightPass = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, S: SweepSheet, pos: number, a: number) => {
    if (a <= 0.01) return;
    const [ux, uy] = lu(S.b[0], S.b[1]);
    const k = Math.floor(pos), f = pos - k;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [i, al] of [[k, a * (1 - f)], [k + 1, a * f]]) {
        if (al <= 0.01 || i < 0 || i >= S.n) continue;
        ctx.globalAlpha = al * (S.g?.[i] ?? 1);
        blit(ctx, img, (i % 4) * S.w, Math.floor(i / 4) * S.h, S.w, S.h, ux, uy, S.b[2] * LPX, S.b[3] * LPX);
    }
    ctx.restore();
};

// every saniyede bir, dur saniye süren ışık geçişi; kenarlarda yumuşak
export const lightPass = (ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, S: SweepSheet, t: number, every: number, dur: number, a: number) => {
    const u = (t % every) / dur;
    if (img && u < 1) drawLightPass(ctx, img, S, u * (S.n - 1), a * Math.sin(u * Math.PI) ** 0.6);
};

export const ease = (k: number) => k * k * (3 - 2 * k);

export const polar = (deg: number, r: number): [number, number] => [r * Math.cos(deg * DEG), -r * Math.sin(deg * DEG)];

export interface JewelGlint { x: number; y: number; age: number; life: number; size: number; rot: number; c: RGB }

export const ageGlints = (list: JewelGlint[], dt: number, max = 26) => {
    for (const g of list) g.age += dt;
    const out = list.filter(g => g.age < g.life);
    return out.length > max ? out.slice(out.length - max) : out;
};

export const drawGlints = (ctx: CanvasRenderingContext2D, list: JewelGlint[]) => {
    for (const g of list) {
        const k = Math.sin((g.age / g.life) * Math.PI);
        glint4(ctx, g.x, g.y, g.size * (0.6 + 0.4 * k), k, g.rot + g.age * 0.6, g.c);
    }
};

// --- YENİLENEN SERİLERİN YARDIMCILARI ---

// Maskenin altındaki nötr parçayı tema rengine boyayıp aynı yere çizer (eloksal, emaye); keep parlamaları geri ekler
export const tintOver = (g: CanvasRenderingContext2D, img: HTMLImageElement, b: number[], mask: HTMLImageElement, mb: number[],
    c: RGB | ((q: CanvasRenderingContext2D) => CanvasGradient), keep = 0.2, deep = 0) => {
    const t = document.createElement('canvas');
    t.width = g.canvas.width; t.height = g.canvas.height;
    const q = t.getContext('2d')!;
    q.setTransform(g.getTransform());
    q.imageSmoothingQuality = 'high';
    drawFit(q, img, b);
    q.globalCompositeOperation = 'multiply';
    // deep: candy boya; gölgeler doygunlaşır, yalnızca en parlak yansımalar beyaza döner
    if (deep > 0) drawFit(q, img, b);
    q.fillStyle = typeof c === 'function' ? c(q) : rgba(mix(c, [255, 255, 255], 0.1), 1);
    q.fillRect(-130, -130, 260, 260);
    if (keep > 0) { q.globalCompositeOperation = 'lighter'; q.globalAlpha = keep; drawFit(q, img, b); q.globalAlpha = 1; }
    if (deep > 0) {
        const h = document.createElement('canvas');
        h.width = t.width; h.height = t.height;
        const w = h.getContext('2d')!;
        w.setTransform(g.getTransform());
        drawFit(w, img, b);
        w.globalCompositeOperation = 'multiply';
        for (let i = 0; i < 5; i++) drawFit(w, img, b);
        q.setTransform(1, 0, 0, 1, 0, 0);
        q.globalCompositeOperation = 'lighter'; q.globalAlpha = deep;
        q.drawImage(h, 0, 0);
        q.globalAlpha = 1;
        q.setTransform(g.getTransform());
    }
    q.globalCompositeOperation = 'destination-in';
    drawFit(q, mask, mb);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(t, 0, 0);
    g.restore();
};

// Dönen parça: render aracının ürettiği açı tablosu; istenirse maske altı tema rengine boyanır.
// Tablo canvas'ın gerçek piksel ölçeğinde bir kez hazırlanır ve çerçeveyle birlikte bellekten düşer.
export interface SpinSheet { w: number; cols: number; frames: number; step: number }
interface Spin { key: string; c: HTMLCanvasElement; cell: number; soft?: HTMLCanvasElement; done: number }
const spins = new WeakMap<object, Map<string, Spin>>();
export const spinner = (owner: object, name: string, ctx: CanvasRenderingContext2D, img: HTMLImageElement, S: SpinSheet,
    tint?: { mask: HTMLImageElement; box: number[]; c: RGB; keep?: number }): Spin => {
    let m = spins.get(owner);
    if (!m) { m = new Map(); spins.set(owner, m); }
    const t = ctx.getTransform(), q = Math.min(1, Math.hypot(t.a, t.b) * LPX), cell = Math.max(8, Math.round(S.w * q));
    const key = `${cell}|${tint ? tint.c.map(v => v | 0).join(',') : ''}`;
    const old = m.get(name);
    if (old && old.key === key) return old;
    const c = old ? old.c : document.createElement('canvas');
    c.width = cell * S.cols; c.height = cell * Math.ceil(S.frames / S.cols);
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = cell;
    const h = tmp.getContext('2d')!;
    h.imageSmoothingQuality = 'high';
    for (let k = 0; k < S.frames; k++) {
        const sx = (k % S.cols) * S.w, sy = Math.floor(k / S.cols) * S.w, dx = (k % S.cols) * cell, dy = Math.floor(k / S.cols) * cell;
        g.drawImage(img, sx, sy, S.w, S.w, dx, dy, cell, cell);
        if (!tint) continue;
        h.setTransform(1, 0, 0, 1, 0, 0);
        h.globalCompositeOperation = 'copy';
        h.drawImage(img, sx, sy, S.w, S.w, 0, 0, cell, cell);
        h.globalCompositeOperation = 'multiply';
        h.fillStyle = rgba(mix(tint.c, [255, 255, 255], 0.1), 1);
        h.fillRect(0, 0, cell, cell);
        h.globalCompositeOperation = 'lighter';
        h.globalAlpha = tint.keep ?? 0.2;
        h.drawImage(img, sx, sy, S.w, S.w, 0, 0, cell, cell);
        h.globalAlpha = 1;
        h.globalCompositeOperation = 'destination-in';
        const r = cell / S.w, [bx, by, bw, bh] = tint.box;
        h.setTransform(r, 0, 0, r, cell / 2, cell / 2);
        h.rotate(-k * S.step * DEG);
        h.drawImage(tint.mask, bx - LUX_N / 2, by - LUX_N / 2, bw, bh);
        g.drawImage(tmp, dx, dy);
    }
    const s: Spin = { key, c, cell, done: 0 };
    m.set(name, s);
    return s;
};
// theta derece, saat yönü artı. Ara açılar en yakın render + kalan dönüşle çizilir; blur (0-1) dönme bulanıklığına geçirir.
// Bulanık tablo açılışta parça parça hazırlanır, böylece hiçbir kare takılmaz.
export const drawSpin = (ctx: CanvasRenderingContext2D, sp: Spin, S: SpinSheet, theta: number, blur = 0) => {
    const period = S.frames * S.step, half = (S.w / 2) * LPX, r = S.w / 2;
    const at = (g: CanvasRenderingContext2D, src: HTMLCanvasElement, h: number, th: number, a: number, cross: boolean) => {
        const m = ((-th % period) + period) % period, k = Math.min(S.frames - 1, Math.floor(m / S.step)), rest = m - k * S.step, f = rest / S.step;
        const one = (q: number, rot: number, al: number) => {
            g.save();
            g.globalAlpha *= al;
            g.rotate(rot * DEG);
            g.drawImage(src, (q % S.cols) * sp.cell, Math.floor(q / S.cols) * sp.cell, sp.cell, sp.cell, -h, -h, h * 2, h * 2);
            g.restore();
        };
        one(k, -rest, a);
        if (cross && f > 0.03) one((k + 1) % S.frames, S.step - rest, a * f);
    };
    // toplam S.frames x 24 örnek; her karede 4 örnek hazırlanır (yaklaşık yarım saniyede biter)
    const n = 24;
    if (sp.done < S.frames * n) {
        if (!sp.soft) { sp.soft = document.createElement('canvas'); sp.soft.width = sp.c.width; sp.soft.height = sp.c.height; }
        const g = sp.soft.getContext('2d')!, b = period <= 30 ? period / 2 : 9;
        for (let q = 0; q < 4 && sp.done < S.frames * n; q++, sp.done++) {
            const k = Math.floor(sp.done / n), i = sp.done % n;
            g.setTransform(sp.cell / S.w, 0, 0, sp.cell / S.w, ((k % S.cols) + 0.5) * sp.cell, (Math.floor(k / S.cols) + 0.5) * sp.cell);
            g.globalAlpha = 1 / (i + 1);
            at(g, sp.c, r, -k * S.step + b * (2 * ((i * 7) % n) / n - 1 + 1 / n), 1, false);
        }
    }
    const a = sp.soft && sp.done >= S.frames * n ? clamp(blur) : 0;
    if (a < 0.98) at(ctx, sp.c, half, theta, 1, true);
    if (a > 0.02) at(ctx, sp.soft!, half, theta, a, true);
};

// Sprite tablosundan bir kareyi (merkez x,y; ang = yukarı yönün dönüşü) çizer; taban noktası karenin alt ortasıdır
export const drawTongue = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, frame: number, x: number, y: number, ang: number, w: number, h: number, a: number) => {
    if (a <= 0.01 || h <= 0.5) return;
    const k = ((Math.floor(frame) % 24) + 24) % 24, cw = img.naturalWidth / 8, ch = img.naturalHeight / 3;
    ctx.save();
    ctx.globalAlpha = Math.min(1, a);
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.drawImage(img, (k % 8) * cw + 1, Math.floor(k / 8) * ch + 2, cw - 2, ch - 3, -w / 2, -h, w, h); // pay: komşu kare sızmasın
    ctx.restore();
};

// Işık katmanını (siyah zeminde render edilmiş, nötr) doygun bir ışık rengine boyar
export const lightTint = (key: string, img: HTMLImageElement, c: RGB): HTMLCanvasElement => {
    const m = Math.max(c[0], c[1], c[2], 1);
    return multiplied(key, img, c.map(v => 255 * (v / m) ** 1.45) as RGB, undefined, 0, 0);
};

// Katmandaki ışığın yumuşak halesini aynı katmana ekler (küçültüp büyüterek bulanıklaştırır; filter her tarayıcıda yok)
export const softGlow = (g: CanvasRenderingContext2D, spread: number, alpha: number) => {
    const W = g.canvas.width, k = Math.hypot(g.getTransform().a, g.getTransform().b), n = Math.max(12, Math.round(W / Math.max(1, spread * k)));
    let src: HTMLCanvasElement = g.canvas, w = W;
    while (w / 2 > n) { w = Math.round(w / 2); src = shrink(src, w); }
    src = shrink(src, n);
    // kademeli büyütme: kare izi kalmasın
    while (w < W / 2 && src.width < W / 3) src = shrink(src, src.width * 2);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, W, W); g.restore();
};
const shrink = (src: HTMLCanvasElement, w: number) => {
    const c = document.createElement('canvas'); c.width = c.height = Math.max(1, w);
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height); return c;
};

// Yumuşak kenarlı açı dilimi: hazır bir katmanı yalnızca tepe çevresinde bırakır (döndürülerek gezdirilir)
export const fadeWedge = (g: CanvasRenderingContext2D, half: number, sharpness = 2) => {
    const m = document.createElement('canvas'); m.width = g.canvas.width; m.height = g.canvas.height;
    const q = m.getContext('2d')!; q.setTransform(g.getTransform());
    const n = 48;
    for (let i = 0; i < n; i++) {
        const a = -90 - half + (2 * half * i) / n, u = Math.abs((i + 0.5) / n * 2 - 1);
        q.fillStyle = `rgba(0,0,0,${(1 - u ** sharpness) ** 1.5})`;
        q.beginPath(); q.moveTo(0, 0); q.arc(0, 0, 190, a * DEG, (a + (2 * half) / n + 0.04) * DEG); q.closePath(); q.fill();
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0); g.restore();
};

export const ringPath = (g: CanvasRenderingContext2D, r0: number, r1: number) => { g.beginPath(); g.arc(0, 0, r1, 0, Math.PI * 2); g.arc(0, 0, r0, 0, Math.PI * 2, true); };

// Halka üzerinde kuyruklu ışık; katmana bir kez çizilip döndürülür. len radyan, w baş kalınlığı
export const comet = (g: CanvasRenderingContext2D, r: number, ang: number, dir: number, col: RGB, len: number, w: number) => {
    const N = 60;
    g.lineCap = 'butt';
    for (let i = N - 1; i >= 0; i--) {
        const k = 1 - i / N, a = ang - dir * (i / N) * len, b = ang - dir * ((i + 1.2) / N) * len;
        g.strokeStyle = rgba(mix(col, [255, 255, 255], 0.6 * k ** 4), k * k); g.lineWidth = w * (0.25 + 0.75 * k);
        g.beginPath(); g.arc(0, 0, r, Math.min(a, b), Math.max(a, b)); g.stroke();
    }
    bloom(g, r * Math.cos(ang), r * Math.sin(ang), w * 5, col, 0.8); bloom(g, r * Math.cos(ang), r * Math.sin(ang), w * 1.6, [255, 255, 255], 1);
};

// render aracının ürettiği standart gövde: gölge + render + (varsa) tema rengi maskesi. Görseller hazır değilse false döner
export const drawBody = (owner: object, ctx: CanvasRenderingContext2D, k: string, tint: RGB | null, o: {
    keep?: number; key?: string; under?: (g: CanvasRenderingContext2D) => void; over?: (g: CanvasRenderingContext2D) => void;
    fill?: (q: CanvasRenderingContext2D) => CanvasGradient; img?: string; deep?: number;
} = {}): boolean => {
    const A = UP[k], ring = image(o.img ?? `${k}_ring`), shadow = image(`${k}_shadow`), mask = tint || o.fill ? image(`${k}_mask`) : null;
    if (!ring || !shadow || ((tint || o.fill) && !mask)) return false;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low';
    drawLayer(ctx, cachedLayer(owner, `body${o.img ?? ''}`, `${tint ? tint.join(',') : ''}|${o.key ?? ''}`, ctx, g => {
        drawFit(g, shadow, A.shadow);
        o.under?.(g);
        const b = o.img ? A[o.img.slice(k.length + 1)] : A.ring;
        drawFit(g, ring, b);
        if (mask) tintOver(g, ring, b, mask, A.mask, o.fill ?? tint!, o.keep ?? 0.2, o.deep);
        o.over?.(g);
    }), [-130, -130, 260, 260]);
    return true;
};
export const sweepBody = (ctx: CanvasRenderingContext2D, k: string, t: number, every: number, dur = 2.1, a = 0.6) => { if (UP[k].sweep) lightPass(ctx, image(`${k}_sweep`), UP[k].sweep, t, every, dur, a); };

// Hazır (sabit) bir katmanı, döndürülen yumuşak maskelerin altında gösterir: far huzmesi, projektör
const revealCanvas = new WeakMap<object, { full: HTMLCanvasElement; small: HTMLCanvasElement }[]>();
export const reveal = (owner: object, ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, masks: [HTMLCanvasElement, number, number][],
    o: { spin?: number; scale?: number; box?: number[]; slot?: number } = {}) => {
    let pool = revealCanvas.get(owner);
    if (!pool) revealCanvas.set(owner, pool = []);
    // Aynı karedeki her çağrının (slot) kendi tuvali vardır: çizilmiş tuvale yeniden yazmak tarayıcıya kopya çıkarttırır
    const q = pool[o.slot ?? 0] ??= { full: document.createElement('canvas'), small: document.createElement('canvas') };
    // Maskeler yumuşak geçişlidir: dönüşleri küçük bir tuvalde hesaplanır, sonra tek seferde büyütülür
    const { full, small } = q, sc = o.scale ?? 1, W = Math.round(layer.width * sc), H = Math.round(layer.height * sc), n = Math.max(96, Math.round(layer.width / 3));
    // Yalnızca aydınlanan dikdörtgen işlenir (kutu tuval biriminde: x0, y0, x1, y1)
    const k = W / 260, b = o.box ?? [-130, -130, 130, 130];
    const x = Math.max(0, Math.floor((b[0] + 130) * k)), y = Math.max(0, Math.floor((b[1] + 130) * k)), w = Math.min(W, Math.ceil((b[2] + 130) * k)) - x, h = Math.min(H, Math.ceil((b[3] + 130) * k)) - y;
    if (w <= 0 || h <= 0) return;
    if (full.width < w || full.height < h) { full.width = Math.max(full.width, Math.min(W, w + 24)); full.height = Math.max(full.height, Math.min(H, h + 24)); }
    if (small.width !== n) small.width = small.height = n;
    const m = small.getContext('2d')!, g = full.getContext('2d')!;
    m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1; m.clearRect(0, 0, n, n);
    for (const [mask, ang, a] of masks) { m.setTransform(n / 260, 0, 0, n / 260, n / 2, n / 2); m.rotate(ang); m.globalAlpha = a; m.drawImage(mask, -130, -130, 260, 260); }
    g.save();
    g.clearRect(0, 0, full.width, full.height);
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.imageSmoothingEnabled = true;
    g.drawImage(small, (x / W) * n, (y / H) * n, (w / W) * n, (h / H) * n, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in';
    if (o.spin) { g.translate(W / 2 - x, H / 2 - y); g.rotate(o.spin); g.drawImage(layer, -W / 2, -H / 2, W, H); }
    else if (sc === 1) g.drawImage(layer, x, y, w, h, 0, 0, w, h);
    else g.drawImage(layer, -x, -y, W, H);
    g.restore();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(full, 0, 0, w, h, x / sc, y / sc, w / sc, h / sc); ctx.restore();
};

// Küçük, serbest hareket eden görsel (motor vb.): kendi piksel ölçeğinde bir kez hazırlanır
const sprites = new WeakMap<object, Map<string, { key: string; c: HTMLCanvasElement }>>();
export const sprite = (owner: object, name: string, key: string, ctx: CanvasRenderingContext2D, w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement => {
    let m = sprites.get(owner);
    if (!m) { m = new Map(); sprites.set(owner, m); }
    const t = ctx.getTransform(), k = Math.hypot(t.a, t.b) * 1.5, full = `${key}|${k.toFixed(3)}`;
    let e = m.get(name);
    if (!e || e.key !== full) {
        const c = document.createElement('canvas'); c.width = Math.max(2, Math.ceil(w * k)); c.height = Math.max(2, Math.ceil(h * k));
        const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, c.width / 2, c.height / 2); paint(g);
        e = { key: full, c }; m.set(name, e);
    }
    return e.c;
};

// Tepeden görünen motor ve sürücüsü; ang ilerleme yönü, len boyu (birim)
export const drawBike = (owner: object, ctx: CanvasRenderingContext2D, x: number, y: number, ang: number, len: number, c: RGB, name = 'bike') => {
    const img = image('bk_ring'), mask = image('bk_mask'), A = UP.bk;
    if (!img || !mask) return;
    const h = len * 0.62, s = sprite(owner, name, c.join(','), ctx, len, h, g => {
        const k = len / (A.ring[2] * LPX), t = document.createElement('canvas'); t.width = g.canvas.width; t.height = g.canvas.height;
        const q = t.getContext('2d')!; q.imageSmoothingQuality = 'high'; q.setTransform(g.getTransform());
        const put = (u: CanvasRenderingContext2D, im: HTMLImageElement, b: number[]) => u.drawImage(im, (b[0] - A.ring[0] - A.ring[2] / 2) * LPX * k, (b[1] - A.ring[1] - A.ring[3] / 2) * LPX * k, b[2] * LPX * k, b[3] * LPX * k);
        put(g, img, A.ring); put(q, img, A.ring);
        q.globalCompositeOperation = 'multiply'; q.fillStyle = rgba(mix(c, [255, 255, 255], 0.08), 1); q.fillRect(-len, -len, len * 2, len * 2);
        q.globalCompositeOperation = 'destination-in'; put(q, mask, A.mask);
        g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(t, 0, 0);
    });
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.drawImage(s, -len / 2, -h / 2, len, h); ctx.restore();
};
