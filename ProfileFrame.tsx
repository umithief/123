import React, { useEffect, useInsertionEffect, useRef } from 'react';
import { ProfileFrameId, User } from '../../types';
import { mountPremiumFrame, PremiumFrameId, PREMIUM_FRAME_IDS } from './premiumFrames';
import { mountShaderFrame, ShaderFrameId, SHADER_FRAME_IDS } from './shaderFrames';
import { mountBlenderFrame, BlenderFrameId, BLENDER_FRAME_IDS } from './blenderFrames';

// Profil fotoğrafı için animasyonlu motosiklet kimlikli dış çerçeveler.
// Hepsi tek bir canvas'a çizilir: avatar ortadaki 71 birimlik daireye oturur, canvas kutunun her yanından %15 taşar.

export interface ProfileFrameOption {
    id: ProfileFrameId;
    name: string;
    description: string;
    rank: User['rank']; // Çerçevenin kilidinin açıldığı rütbe
    badge?: 'ULTRA' | 'İMZA' | 'RÜTBE' | 'DAVET' | 'PAYLAŞIM' | 'YOL' | 'KURUCU' | 'ROTA' | 'ŞAMPİYON' | 'STÜDYO' | 'LİMİTED' | 'BAŞARIM'; // ULTRA: canvas, İMZA: WebGL shader, RÜTBE: rütbeyle, DAVET: davetle açılan çerçeve, STÜDYO: Blender render'ı katmanlı çerçeve, LİMİTED: yalnızca verilen kişilere açılan numaralı çerçeve, BAŞARIM: Başarım Odası'ndaki başarımla açılan çerçeve
    unlockHint?: string; // Kilitliyken seçicide gösterilen açıklama
    minApex?: number; // Rütbe çerçevesinin açıldığı Apex puanı
}

export const DEFAULT_PROFILE_FRAME: ProfileFrameId = 'tachometer';

// Rütbe kariyer yolu ile bire bir eşleşen çerçeveler: kademe yükseldikçe malzeme ve hareket zenginleşir
export const RANK_FRAMES: { id: ProfileFrameId; rank: string; minApex: number; description: string }[] = [
    { id: 'rank-rookie', rank: 'Çaylak Sürücü', minApex: 0, description: 'Dövme demir halka' },
    { id: 'rank-street', rank: 'Sokak Pilotu', minApex: 500, description: 'Bronz, çentikler ve ilk şerit' },
    { id: 'rank-explorer', rank: 'Asfalt Kâşifi', minApex: 2000, description: 'Gümüş, dönen pusula ve dört yön ucu' },
    { id: 'rank-commander', rank: 'Rota Komutanı', minApex: 5000, description: 'Altın, akan rota çizgisi ve sekiz yön ucu' },
    { id: 'rank-master', rank: 'Kademe Ustası', minApex: 12000, description: 'Platin, giyoş mine, yakut ve dolaşan enerji' },
    { id: 'rank-elite', rank: 'Elit Sürücü', minApex: 20000, description: 'Obsidyen, altın, elmas ve kanatlar' },
    { id: 'rank-legend', rank: 'Efsane Sürücü', minApex: 35000, description: 'Beyaz altın, taç, kanatlar, alev ve ışık huzmeleri' },
];

// Davet çerçevesi: davetiyle kayıt olan arkadaş sayısı bu eşiğe ulaşınca açılır
export const REFERRAL_FRAME = { id: 'convoy' as ProfileFrameId, invitesRequired: 10 };

export const isReferralFrameUnlocked = (invitedCount: number) => invitedCount >= REFERRAL_FRAME.invitesRequired;

// Paylaşım çerçevesi: kullanıcının paylaşım sayısı bu eşiğe ulaşınca açılır
export const SHARING_FRAME = { id: 'storyteller' as ProfileFrameId, postsRequired: 10 };

export const isSharingFrameUnlocked = (postCount: number) => postCount >= SHARING_FRAME.postsRequired;

// Yol çerçevesi: kullanıcının katettiği toplam yol bu eşiğe ulaşınca açılır
export const DISTANCE_FRAME = { id: 'kilometre' as ProfileFrameId, kmRequired: 1000 };

export const isDistanceFrameUnlocked = (totalKm: number) => totalKm >= DISTANCE_FRAME.kmRequired;

// Rota çerçevesi: kullanıcının tamamladığı rota sayısı bu eşiğe ulaşınca açılır
export const ROUTE_FRAME = { id: 'atlas' as ProfileFrameId, routesRequired: 10 };

export const isRouteFrameUnlocked = (completedRoutes: number) => completedRoutes >= ROUTE_FRAME.routesRequired;

// Şehir şampiyonu çerçevesi: Apexboard şehir sıralamasında üst üste bu kadar dönem 1. olunca açılır (seri bozulsa da açık kalır)
export const SOVEREIGN_FRAME = { id: 'sovereign' as ProfileFrameId, streakRequired: 3 };

export const isSovereignFrameUnlocked = (bestStreak: number) => bestStreak >= SOVEREIGN_FRAME.streakRequired;

// Kurucu çerçevesi: yalnızca ilk 10 kayıt (founderNo 1-10); yöneticiler de açamaz, numara kişiye özeldir
// Limited serisi: herkese açılmaz; yalnızca user.limitedFrames listesinde kendisine verilmiş (numaralı) kişilere açılır
export const LIMITED_FRAMES: ProfileFrameId[] = ['diamond-halo', 'gold-wings', 'titan-turbine'];

export const isLimitedFrame = (id: ProfileFrameId) => LIMITED_FRAMES.includes(id);

// Kullanıcının bu Limited çerçevedeki numarası (yoksa undefined)
export const limitedEditionFor = (id: ProfileFrameId, user: Pick<User, 'limitedFrames'>) =>
    user.limitedFrames?.find(f => f.id === id)?.edition;

// Başarım serisi: Başarım Odası'nda adı geçen başarım kazanılınca açılır
export const ACHIEVEMENT_FRAMES: { id: ProfileFrameId; achievement: string; description: string }[] = [
    { id: 'night-patrol', achievement: 'Gece Devriyesi', description: 'Far gözlü platin baykuş, gece mavisi emaye, pırlanta yıldızlar ve evre değiştiren inci ay' },
    { id: 'world-tour', achievement: 'Kıtalararası Gezgin', description: 'Dönen altın kıtalı küre, eş yükselti çizgili emaye harita ve dünya turu atan altın motosiklet' },
    { id: 'brotherhood', achievement: 'Kardeşlik Bağı', description: 'Üç renk altın örgü ve ışıklar buluştukça atan kalp kesim yakut' },
    { id: 'apex-collector', achievement: 'Apex Koleksiyoneri', description: 'On dört farklı renk ve kesimde taş, inci uçlu taç ve kanarya elmaslı yıldız' },
];

export const achievementForFrame = (id: ProfileFrameId) => ACHIEVEMENT_FRAMES.find(f => f.id === id)?.achievement;

export const isAchievementFrameUnlocked = (id: ProfileFrameId, achievements: string[] = []) => {
    const needed = achievementForFrame(id);
    return !!needed && achievements.includes(needed);
};

export const FOUNDER_FRAME = { id: 'founder' as ProfileFrameId, seats: 10 };

export const isFounderFrameUnlocked = (founderNo?: number) => !!founderNo && founderNo >= 1 && founderNo <= FOUNDER_FRAME.seats;

// Verilen Apex puanının hak ettiği en yüksek rütbe çerçevesi
export const rankFrameForApex = (apex: number): ProfileFrameId =>
    RANK_FRAMES.reduce((best, f) => (apex >= f.minApex ? f.id : best), RANK_FRAMES[0].id);

export const isRankFrameUnlocked = (id: ProfileFrameId, apex: number) => {
    const frame = RANK_FRAMES.find(f => f.id === id);
    return !frame || apex >= frame.minApex;
};

export const PROFILE_FRAMES: ProfileFrameOption[] = [
    { id: 'none', name: 'Çerçevesiz', description: 'Sade profil fotoğrafı', rank: 'Scooter Çırağı' },
    { id: 'tachometer', name: 'Takometre', description: 'Cam altında gerçek gösterge, XP ilerlemene göre devirlenen ibre', rank: 'Scooter Çırağı' },
    { id: 'tire', name: 'Lastik', description: 'Kabartma yazılı yarış lastiği ve cilalı jant', rank: 'Scooter Çırağı' },
    { id: 'led-halo', name: 'Gece Sürüşü', description: 'Krom reflektörlü angel-eye far ve ardışık sinyal', rank: 'Scooter Çırağı' },
    { id: 'chain', name: 'Zincir & Dişli', description: 'Eloksal dişli üzerinde dönen cilalı zincir', rank: 'Viraj Ustası' },
    { id: 'brake-disc', name: 'Fren Diski', description: 'Frenlemede akkorlaşan papatya disk', rank: 'Viraj Ustası' },
    { id: 'exhaust', name: 'Titanyum Egzoz', description: 'Yanık titanyum ve egzoz alevleri', rank: 'Yol Kaptanı' },
    { id: 'checkered', name: 'Damalı Bayrak', description: 'Yol kaptanlarına özel P1 çerçevesi', rank: 'Yol Kaptanı' },
    { id: 'apex', name: 'Apex', description: 'Gece virajında uzun pozlama ışık izleri', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'redline', name: 'Redline', description: 'Altı vitesi kesiciye kadar çeken devir göstergesi', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'wind-tunnel', name: 'Rüzgar Tüneli', description: 'Etrafından akan hava ve basınç haritası', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'night-road', name: 'Gece Yolu', description: 'Far huzmesiyle aydınlanan asfalt', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'volt', name: 'Volt', description: 'Şarj dolar, terminaller arasında ark atlar', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'gold', name: 'Altın Seri', description: 'Giyoş işlemeli altın, zümrüt kesim taşlar ve parıltı', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'sparks', name: 'Titanyum Kıvılcım', description: 'Diz kaydırağından saçılan kıvılcımlar ve kızgın iz', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'hud', name: 'Kask HUD', description: 'Pusula, yatış açısı ve hedef kilitli akıllı kask ekranı', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'pulse', name: 'Motor Nabzı', description: 'V2 motorun ateşlemesini çizen osiloskop', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'kustom', name: 'Kustom Boya', description: 'Candy boya, metal pul ve kendini çizen pinstripe', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'podium', name: 'Podyum', description: 'Altın defne çelengi, şampanya ve konfeti', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'telemetry', name: 'Tur Telemetrisi', description: 'Pist, yarış çizgisi, sektör renkleri ve tur süresi', rank: 'Scooter Çırağı', badge: 'ULTRA' },
    { id: 'liquid-chrome', name: 'Sıvı Krom', description: 'Damlaları kopup geri emilen akışkan krom', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'iridium', name: 'İridyum Vizör', description: 'Açıya göre renk değiştiren iridyum kask vizörü', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'carbon', name: 'Karbon', description: 'Işıkla yer değiştiren dimi dokuma karbon ve derin vernik', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'nitro', name: 'Nitro', description: 'Torna memelerden çıkan jetler, mach elmasları ve geri tepme', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'burnout', name: 'Burnout', description: 'Kızgın lastikten kopan girdap duman ve korlar', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'hyperspeed', name: 'Hiper Hız', description: 'Dışarı fırlayan ışık çizgileri ve boost şok dalgası', rank: 'Scooter Çırağı', badge: 'İMZA' },
    { id: 'carbon-ceramic', name: 'Karbon Seramik', description: 'Kırpık lifli karbon seramik disk, altın taşıyıcı ve altı pistonlu kaliper: frende korlaşır, kıvılcım saçar', rank: 'Scooter Çırağı', badge: 'STÜDYO' },
    { id: 'gold-chain', name: 'Altın Zincir', description: 'Pırlanta pimli altın zincir ve taş çevrili iki parçalı dişli; vites geçişlerinde ışık dolaşır', rank: 'Scooter Çırağı', badge: 'STÜDYO' },
    {
        id: 'diamond-halo', name: 'Elmas Hale', description: '24 pırlantalı platin eternity bandı ve tema renginde halo soliter', rank: 'Scooter Çırağı',
        badge: 'LİMİTED', unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
    },
    {
        id: 'gold-wings', name: 'Altın Kanatlar', description: 'Üç renk altın dört sıra tüy, pırlanta halka, mine arma ve şerit; kanatlar arada bir çırpar', rank: 'Scooter Çırağı',
        badge: 'LİMİTED', unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
    },
    {
        id: 'titan-turbine', name: 'Titanyum Türbin', description: 'Isıl işlemli titanyum kompresör çarkı, cilalı gövde ve eloksal flanş', rank: 'Scooter Çırağı',
        badge: 'LİMİTED', unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
    },
    ...ACHIEVEMENT_FRAMES.map(f => ({
        id: f.id, name: f.achievement, description: f.description, rank: 'Scooter Çırağı' as const, badge: 'BAŞARIM' as const,
        unlockHint: `Başarım Odası'nda “${f.achievement}” başarımını kazanınca açılır`,
    })),
    ...RANK_FRAMES.map(f => ({ id: f.id, name: f.rank, description: f.description, rank: 'Scooter Çırağı' as const, badge: 'RÜTBE' as const, minApex: f.minApex })),
    {
        id: 'convoy', name: 'Konvoy Lideri', description: 'Davet ettiğin 10 arkadaşınla konvoyun başındasın', rank: 'Scooter Çırağı',
        badge: 'DAVET', unlockHint: '10 arkadaşını davet edip kayıt yaptırınca açılır',
    },
    {
        id: 'storyteller', name: 'Yol Hikâyecisi', description: 'Her paylaşımın film şeridinde bir kare oldu', rank: 'Scooter Çırağı',
        badge: 'PAYLAŞIM', unlockHint: '10 paylaşım yapınca açılır',
    },
    {
        id: 'kilometre', name: 'Bin Kilometre', description: '1000 km yolu geride bıraktın', rank: 'Scooter Çırağı',
        badge: 'YOL', unlockHint: '1000 km yol katedince açılır',
    },
    {
        id: 'atlas', name: 'Rota Atlası', description: 'Tamamladığın 10 rota gök haritanda bir takımyıldız oldu', rank: 'Scooter Çırağı',
        badge: 'ROTA', unlockHint: '10 rota tamamlayınca açılır',
    },
    {
        id: 'sovereign', name: 'Şehrin Hükümdarı', description: 'Apexboard şehir sıralamasında üst üste 3 kez 1. oldun', rank: 'Scooter Çırağı',
        badge: 'ŞAMPİYON', unlockHint: 'Apexboard şehir sıralamasında üst üste 3 kez 1. olunca açılır',
    },
    {
        id: 'founder', name: 'Kurucu', description: 'Motonom\'a ilk kaydolan 10 kişiden birisin', rank: 'Scooter Çırağı',
        badge: 'KURUCU', unlockHint: 'Motonom\'a ilk kaydolan 10 kişiye özel',
    },
];

type CanvasFrameId = PremiumFrameId | ShaderFrameId | BlenderFrameId;

const isShaderFrame = (frame: ProfileFrameId): frame is ShaderFrameId =>
    (SHADER_FRAME_IDS as ProfileFrameId[]).includes(frame);

const isBlenderFrame = (frame: ProfileFrameId): frame is BlenderFrameId =>
    (BLENDER_FRAME_IDS as ProfileFrameId[]).includes(frame);

const isCanvasFrame = (frame: ProfileFrameId): frame is CanvasFrameId =>
    isShaderFrame(frame) || isBlenderFrame(frame) || (PREMIUM_FRAME_IDS as ProfileFrameId[]).includes(frame);

const RANK_ORDER: User['rank'][] = ['Scooter Çırağı', 'Viraj Ustası', 'Yol Kaptanı'];

export const isProfileFrameUnlocked = (option: ProfileFrameOption, user: Pick<User, 'rank' | 'isAdmin' | 'invitedCount' | 'postCount' | 'totalKm' | 'founderNo' | 'completedRoutes' | 'apexboardStreak' | 'limitedFrames' | 'achievements'>) =>
    option.id === FOUNDER_FRAME.id ? isFounderFrameUnlocked(user.founderNo)
    : isLimitedFrame(option.id) ? limitedEditionFor(option.id, user) !== undefined
    : !!user.isAdmin || (achievementForFrame(option.id)
        ? isAchievementFrameUnlocked(option.id, user.achievements)
        : option.id === REFERRAL_FRAME.id
        ? isReferralFrameUnlocked(user.invitedCount ?? 0)
        : option.id === SHARING_FRAME.id
            ? isSharingFrameUnlocked(user.postCount ?? 0)
            : option.id === DISTANCE_FRAME.id
                ? isDistanceFrameUnlocked(user.totalKm ?? 0)
            : option.id === ROUTE_FRAME.id
                ? isRouteFrameUnlocked(user.completedRoutes ?? 0)
            : option.id === SOVEREIGN_FRAME.id
                ? isSovereignFrameUnlocked(user.apexboardStreak ?? 0)
            : Math.max(0, RANK_ORDER.indexOf(user.rank)) >= RANK_ORDER.indexOf(option.rank));

// --- CANVAS ---

const FrameCanvas: React.FC<{ frame: CanvasFrameId; level?: number; label?: string }> = ({ frame, level, label }) => {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        if (!ref.current) return undefined;
        if (isShaderFrame(frame)) return mountShaderFrame(ref.current, frame);
        if (isBlenderFrame(frame)) return mountBlenderFrame(ref.current, frame);
        return mountPremiumFrame(ref.current, frame);
    }, [frame]);
    return <canvas ref={ref} className="mvf-canvas" data-level={level} data-label={label} aria-hidden="true" />;
};

// --- STYLES ---

const FRAME_STYLES = `
    .mvf-root { position: relative; flex-shrink: 0; }
    .mvf-avatar { position: absolute; border-radius: 9999px; overflow: hidden; background: #f4f4f5; transition: transform .3s ease; }
    .mvf-avatar > * { width: 100% !important; height: 100% !important; }
    .mvf-avatar svg, .mvf-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .mvf-root:hover .mvf-avatar { transform: scale(.96); }
    .mvf-plain { box-shadow: 0 0 0 4px #fff, 0 6px 16px rgba(0,0,0,.18); }
    .mvf-canvas { position: absolute; left: -15%; top: -15%; width: 130%; height: 130%; max-width: none; pointer-events: none; }
`;

let stylesInjected = false;

const useFrameStyles = () => {
    useInsertionEffect(() => {
        if (stylesInjected) return;
        const style = document.createElement('style');
        style.id = 'mv-profile-frame-styles';
        style.innerHTML = FRAME_STYLES;
        document.head.appendChild(style);
        stylesInjected = true;
    }, []);
};

// --- COMPONENT ---

interface ProfileFrameProps {
    frame?: ProfileFrameId;
    progress?: number; // 0-100, takometre ibresinin rölanti konumu
    invites?: number; // Konvoy Lideri: kaç far yuvası yanacak (0-10); verilmezse çerçeve tam açılmış çizilir
    posts?: number; // Yol Hikâyecisi: kaç film karesi dolacak (0-10); verilmezse çerçeve tam açılmış çizilir
    km?: number; // Bin Kilometre: katedilen yol; her 100 km bir kilometre taşını yakar, verilmezse çerçeve tam açılmış çizilir
    founderNo?: number; // Kurucu: kayıt sırası (1-10); verilmezse 1 gösterilir
    routes?: number; // Rota Atlası: tamamlanan rota sayısı (0-10); kaç yıldız yanacak, verilmezse çerçeve tam açılmış çizilir
    streak?: number; // Şehrin Hükümdarı: üst üste 1.lik sayısı (0-3); kaç projektör ve kule yanacak, verilmezse çerçeve tam açılmış çizilir
    city?: string; // Şehrin Hükümdarı: şeritte yazacak şehir adı; verilmezse APEXBOARD yazar
    edition?: number; // Limited serisi: plakada/üzerinde yazacak numara (Nº 07); verilmezse LIMITED yazar
    size?: number;
    className?: string;
    children: React.ReactNode;
}

export const ProfileFrame: React.FC<ProfileFrameProps> = ({
    frame = DEFAULT_PROFILE_FRAME,
    progress = 60,
    invites,
    posts,
    km,
    founderNo,
    routes,
    streak,
    city,
    edition,
    size,
    className = '',
    children
}) => {
    useFrameStyles();
    const framed = isCanvasFrame(frame);
    const style: React.CSSProperties = { width: size, height: size };

    return (
        <div className={`mvf-root ${className}`} style={style}>
            <div className={`mvf-avatar ${framed ? '' : 'mvf-plain'}`} style={{ inset: framed ? '14.5%' : 0 }}>
                {children}
            </div>
            {framed && <FrameCanvas frame={frame} level={frame === 'tachometer' ? progress : frame === 'founder' ? founderNo ?? 1 : isLimitedFrame(frame) ? edition : invites ?? posts ?? routes ?? streak ?? (km === undefined ? undefined : Math.floor(Math.max(0, km) / 100))} label={city} />}
        </div>
    );
};
