// Motonom profil çerçeveleri: 47 animasyonlu çerçeve tek widget'ta.
//   Klasik (7) · ULTRA (12) · İmza (6) · 3D Stüdyo (2) · Limited (3) · Rütbe (7) · Özel (6) · Başarım (4)
//
// Kullanım:
//   ProfileFrame(
//     id: 'gold-chain',
//     size: 140,
//     accent: const Color(0xFFF2A619),
//     child: Image.network(user.photoUrl, fit: BoxFit.cover),
//   )
//
// Kimlikler React uygulamasındakilerle aynıdır; sunucudaki seçim iki uygulamada da aynı çerçeveyi açar.
// size çerçevenin dış kutusudur; avatar bunun %71'i kadardır. Işıklar kutunun her yanından %15 taşar,
// bu yüzden çerçeveyi saran widget'ta kırpma (ClipRect, Clip.hardEdge) olmamalı.
//
// Ek paket istemez; Flutter 3.10+. Görseller ve shader'lar pubspec.yaml'a eklenmelidir (OKUBENI.md).

import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'achievement_frames.dart';
import 'profile_frames/cekirdek.dart';
import 'profile_frames/golge.dart';
import 'profile_frames/klasik.dart';
import 'profile_frames/limited.dart';
import 'profile_frames/rutbe.dart';
import 'profile_frames/studyo.dart';
import 'profile_frames/ultra.dart';

export 'profile_frames/cekirdek.dart' show frameAssetRoot, loadFrameAsset;
export 'profile_frames/golge.dart' show frameShaderMaxPx, frameShaderRoot;
export 'profile_frames/tuval.dart' show frameFontFamily;

// =====================================================================
// KATALOG
// =====================================================================

enum FrameSeries {
  klasik('Klasik'),
  ultra('ULTRA'),
  imza('İMZA'),
  studyo('STÜDYO'),
  limited('LİMİTED'),
  rutbe('RÜTBE'),
  ozel('ÖZEL'),
  basarim('BAŞARIM');

  const FrameSeries(this.label);
  final String label;
}

class ProfileFrameInfo {
  const ProfileFrameInfo(this.id, this.name, this.series, this.description, {this.unlockHint, this.minApex});

  final String id;
  final String name;
  final FrameSeries series;
  final String description;

  /// Kilitliyken gösterilecek açıklama.
  final String? unlockHint;

  /// Rütbe çerçevesinin açıldığı Apex puanı.
  final int? minApex;
}

const List<ProfileFrameInfo> profileFrames = [
  ProfileFrameInfo('tachometer', 'Takometre', FrameSeries.klasik, 'Cam altında gerçek gösterge, XP ilerlemene göre devirlenen ibre'),
  ProfileFrameInfo('tire', 'Lastik', FrameSeries.klasik, 'Kabartma yazılı yarış lastiği ve cilalı jant'),
  ProfileFrameInfo('led-halo', 'Gece Sürüşü', FrameSeries.klasik, 'Krom reflektörlü angel-eye far ve ardışık sinyal'),
  ProfileFrameInfo('chain', 'Zincir & Dişli', FrameSeries.klasik, 'Eloksal dişli üzerinde dönen cilalı zincir'),
  ProfileFrameInfo('brake-disc', 'Fren Diski', FrameSeries.klasik, 'Frenlemede akkorlaşan papatya disk'),
  ProfileFrameInfo('exhaust', 'Titanyum Egzoz', FrameSeries.klasik, 'Yanık titanyum ve egzoz alevleri'),
  ProfileFrameInfo('checkered', 'Damalı Bayrak', FrameSeries.klasik, 'Yol kaptanlarına özel P1 çerçevesi'),
  ProfileFrameInfo('apex', 'Apex', FrameSeries.ultra, 'Gece virajında uzun pozlama ışık izleri'),
  ProfileFrameInfo('redline', 'Redline', FrameSeries.ultra, 'Altı vitesi kesiciye kadar çeken devir göstergesi'),
  ProfileFrameInfo('wind-tunnel', 'Rüzgar Tüneli', FrameSeries.ultra, 'Etrafından akan hava ve basınç haritası'),
  ProfileFrameInfo('night-road', 'Gece Yolu', FrameSeries.ultra, 'Far huzmesiyle aydınlanan asfalt'),
  ProfileFrameInfo('volt', 'Volt', FrameSeries.ultra, 'Şarj dolar, terminaller arasında ark atlar'),
  ProfileFrameInfo('gold', 'Altın Seri', FrameSeries.ultra, 'Giyoş işlemeli altın, zümrüt kesim taşlar ve parıltı'),
  ProfileFrameInfo('sparks', 'Titanyum Kıvılcım', FrameSeries.ultra, 'Diz kaydırağından saçılan kıvılcımlar ve kızgın iz'),
  ProfileFrameInfo('hud', 'Kask HUD', FrameSeries.ultra, 'Pusula, yatış açısı ve hedef kilitli akıllı kask ekranı'),
  ProfileFrameInfo('pulse', 'Motor Nabzı', FrameSeries.ultra, 'V2 motorun ateşlemesini çizen osiloskop'),
  ProfileFrameInfo('kustom', 'Kustom Boya', FrameSeries.ultra, 'Candy boya, metal pul ve kendini çizen pinstripe'),
  ProfileFrameInfo('podium', 'Podyum', FrameSeries.ultra, 'Altın defne çelengi, şampanya ve konfeti'),
  ProfileFrameInfo('telemetry', 'Tur Telemetrisi', FrameSeries.ultra, 'Pist, yarış çizgisi, sektör renkleri ve tur süresi'),
  ProfileFrameInfo('liquid-chrome', 'Sıvı Krom', FrameSeries.imza, 'Damlaları kopup geri emilen akışkan krom'),
  ProfileFrameInfo('iridium', 'İridyum Vizör', FrameSeries.imza, 'Açıya göre renk değiştiren iridyum kask vizörü'),
  ProfileFrameInfo('carbon', 'Karbon', FrameSeries.imza, 'Işıkla yer değiştiren dimi dokuma karbon ve derin vernik'),
  ProfileFrameInfo('nitro', 'Nitro', FrameSeries.imza, 'Torna memelerden çıkan jetler, mach elmasları ve geri tepme'),
  ProfileFrameInfo('burnout', 'Burnout', FrameSeries.imza, 'Kızgın lastikten kopan girdap duman ve korlar'),
  ProfileFrameInfo('hyperspeed', 'Hiper Hız', FrameSeries.imza, 'Dışarı fırlayan ışık çizgileri ve boost şok dalgası'),
  ProfileFrameInfo(
    'carbon-ceramic',
    'Karbon Seramik',
    FrameSeries.studyo,
    'Kırpık lifli karbon seramik disk, altın taşıyıcı ve altı pistonlu kaliper: frende korlaşır, kıvılcım saçar',
  ),
  ProfileFrameInfo(
    'gold-chain',
    'Altın Zincir',
    FrameSeries.studyo,
    'Pırlanta pimli altın zincir ve taş çevrili iki parçalı dişli; vites geçişlerinde ışık dolaşır',
  ),
  ProfileFrameInfo(
    'diamond-halo',
    'Elmas Hale',
    FrameSeries.limited,
    '24 pırlantalı platin eternity bandı ve tema renginde halo soliter',
    unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
  ),
  ProfileFrameInfo(
    'gold-wings',
    'Altın Kanatlar',
    FrameSeries.limited,
    'Üç renk altın dört sıra tüy, pırlanta halka, mine arma ve şerit; kanatlar arada bir çırpar',
    unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
  ),
  ProfileFrameInfo(
    'titan-turbine',
    'Titanyum Türbin',
    FrameSeries.limited,
    'Isıl işlemli titanyum kompresör çarkı, cilalı gövde ve eloksal flanş',
    unlockHint: 'Yalnızca Motonom\'un seçtiği sınırlı sayıda kişiye verilir',
  ),
  ProfileFrameInfo('rank-rookie', 'Çaylak Sürücü', FrameSeries.rutbe, 'Dövme demir halka', minApex: 0),
  ProfileFrameInfo('rank-street', 'Sokak Pilotu', FrameSeries.rutbe, 'Bronz, çentikler ve ilk şerit', minApex: 500),
  ProfileFrameInfo('rank-explorer', 'Asfalt Kâşifi', FrameSeries.rutbe, 'Gümüş, dönen pusula ve dört yön ucu', minApex: 2000),
  ProfileFrameInfo('rank-commander', 'Rota Komutanı', FrameSeries.rutbe, 'Altın, akan rota çizgisi ve sekiz yön ucu', minApex: 5000),
  ProfileFrameInfo('rank-master', 'Kademe Ustası', FrameSeries.rutbe, 'Platin, giyoş mine, yakut ve dolaşan enerji', minApex: 12000),
  ProfileFrameInfo('rank-elite', 'Elit Sürücü', FrameSeries.rutbe, 'Obsidyen, altın, elmas ve kanatlar', minApex: 20000),
  ProfileFrameInfo('rank-legend', 'Efsane Sürücü', FrameSeries.rutbe, 'Beyaz altın, taç, kanatlar ve ışık huzmeleri', minApex: 35000),
  ProfileFrameInfo(
    'convoy',
    'Konvoy Lideri',
    FrameSeries.ozel,
    'Davet ettiğin 10 arkadaşınla konvoyun başındasın',
    unlockHint: '10 arkadaşını davet edip kayıt yaptırınca açılır',
  ),
  ProfileFrameInfo('storyteller', 'Yol Hikâyecisi', FrameSeries.ozel, 'Her paylaşımın film şeridinde bir kare oldu', unlockHint: '10 paylaşım yapınca açılır'),
  ProfileFrameInfo('kilometre', 'Bin Kilometre', FrameSeries.ozel, '1000 km yolu geride bıraktın', unlockHint: '1000 km yol katedince açılır'),
  ProfileFrameInfo(
    'atlas',
    'Rota Atlası',
    FrameSeries.ozel,
    'Tamamladığın 10 rota gök haritanda bir takımyıldız oldu',
    unlockHint: '10 rota tamamlayınca açılır',
  ),
  ProfileFrameInfo(
    'sovereign',
    'Şehrin Hükümdarı',
    FrameSeries.ozel,
    'Apexboard şehir sıralamasında üst üste 3 kez 1. oldun',
    unlockHint: 'Apexboard şehir sıralamasında üst üste 3 kez 1. olunca açılır',
  ),
  ProfileFrameInfo('founder', 'Kurucu', FrameSeries.ozel, 'Motonom\'a ilk kaydolan 10 kişiden birisin', unlockHint: 'Motonom\'a ilk kaydolan 10 kişiye özel'),
  ProfileFrameInfo(
    'night-patrol',
    'Gece Devriyesi',
    FrameSeries.basarim,
    'Far gözlü platin baykuş, gece mavisi emaye, pırlanta yıldızlar ve evre değiştiren inci ay',
    unlockHint: 'Başarım Odası\'nda “Gece Devriyesi” başarımını kazanınca açılır',
  ),
  ProfileFrameInfo(
    'world-tour',
    'Kıtalararası Gezgin',
    FrameSeries.basarim,
    'Dönen altın kıtalı küre, eş yükselti çizgili emaye harita ve dünya turu atan altın motosiklet',
    unlockHint: 'Başarım Odası\'nda “Kıtalararası Gezgin” başarımını kazanınca açılır',
  ),
  ProfileFrameInfo(
    'brotherhood',
    'Kardeşlik Bağı',
    FrameSeries.basarim,
    'Üç renk altın örgü ve ışıklar buluştukça atan kalp kesim yakut',
    unlockHint: 'Başarım Odası\'nda “Kardeşlik Bağı” başarımını kazanınca açılır',
  ),
  ProfileFrameInfo(
    'apex-collector',
    'Apex Koleksiyoneri',
    FrameSeries.basarim,
    'On dört farklı renk ve kesimde taş, inci uçlu taç ve kanarya elmaslı yıldız',
    unlockHint: 'Başarım Odası\'nda “Apex Koleksiyoneri” başarımını kazanınca açılır',
  ),
];

ProfileFrameInfo? profileFrameInfo(String? id) {
  for (final f in profileFrames) {
    if (f.id == id) return f;
  }
  return null;
}

/// Verilen Apex puanının hak ettiği en yüksek rütbe çerçevesi.
String rankFrameForApex(num apex) {
  var best = 'rank-rookie';
  for (final f in profileFrames) {
    if (f.minApex != null && apex >= f.minApex!) best = f.id;
  }
  return best;
}

/// Kullanıcı verisinden çerçevenin [ProfileFrame.level] değerini seçer; React sürümüyle aynı kural.
/// null dönerse çerçeve tamamen açılmış çizilir.
double? profileFrameLevel(
  String id, {
  num xpProgress = 60,
  int? invites,
  int? posts,
  num? totalKm,
  int? founderNo,
  int? completedRoutes,
  int? cityStreak,
  int? edition,
}) => switch (id) {
  'tachometer' => xpProgress.toDouble(),
  'convoy' => invites?.toDouble(),
  'storyteller' => posts?.toDouble(),
  'kilometre' => totalKm == null ? null : (math.max(0, totalKm) / 100).floorToDouble(),
  'atlas' => completedRoutes?.toDouble(),
  'sovereign' => cityStreak?.toDouble(),
  'founder' => (founderNo ?? 1).toDouble(),
  'diamond-halo' || 'gold-wings' || 'titan-turbine' => edition?.toDouble(),
  _ => null,
};

// =====================================================================
// WIDGET
// =====================================================================

class ProfileFrame extends StatefulWidget {
  const ProfileFrame({
    super.key,
    required this.id,
    this.size = 120,
    this.accent = const Color(0xFFF2A619),
    this.level,
    this.label,
    this.animate = true,
    this.child,
  });

  /// Çerçeve kimliği ([profileFrames]); tanınmayan kimlikte ya da 'none' verilince sade avatar çizilir.
  final String id;

  /// Çerçevenin dış kutusu (mantıksal piksel).
  final double size;

  /// Tema rengi; mine, eloksal ve ışıklar bu renge boyanır.
  final Color accent;

  /// İlerleme gösteren çerçevelerin değeri; [profileFrameLevel] kullanıcı verisinden hesaplar.
  final double? level;

  /// Şehrin Hükümdarı: şeritte yazacak şehir adı.
  final String? label;

  /// false verilirse çerçeve hareketsiz tek kare olarak çizilir (ör. uzun listeler).
  final bool animate;

  /// Avatar; daire olarak kırpılır.
  final Widget? child;

  /// Görselleri ve shader'ı önceden yükler; çerçeve ilk açılışta beklemeden görünür.
  static Future<void> preload(String id, {double size = 120, double devicePixelRatio = 3}) async {
    final old = achievementFrameFromKey(id);
    if (old != null) return AchievementFrame.preload(old, size: size, devicePixelRatio: devicePixelRatio);
    final kind = _kinds[id];
    if (kind == null) return;
    if (kind.shader != null) await ShaderScene.program(kind.shader!);
    await preloadFrameArt(kind.art, _pixels(size * 1.3, devicePixelRatio));
  }

  @override
  State<ProfileFrame> createState() => _ProfileFrameState();
}

// Çizim alanının piksel genişliği: ekranın gerçek yoğunluğu, en çok 1024
double _pixels(double width, double dpr) => math.min((width * dpr).roundToDouble(), LUX_N);

class _ProfileFrameState extends State<ProfileFrame> with SingleTickerProviderStateMixin, WidgetsBindingObserver {
  final ValueNotifier<int> _repaint = ValueNotifier<int>(0);
  late final Ticker _ticker;
  Duration _last = Duration.zero;
  double _dpr = 1;
  bool _reduced = false, _paused = false;
  FrameScene? _scene;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_onTick);
    WidgetsBinding.instance.addObserver(this);
    _open();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final media = MediaQuery.maybeOf(context);
    _dpr = media?.devicePixelRatio ?? 1;
    _reduced = media?.disableAnimations ?? false;
    _scene?.request(_kinds[widget.id]!.art, _pixels(widget.size * 1.3, _dpr));
    _drive();
  }

  @override
  void didUpdateWidget(ProfileFrame old) {
    super.didUpdateWidget(old);
    if (old.id != widget.id) {
      _scene?.dispose();
      _open();
      _scene?.request(_kinds[widget.id]!.art, _pixels(widget.size * 1.3, _dpr));
    } else {
      _feed();
    }
    _drive();
  }

  // Uygulama arka plandayken ekran kartı belleği boşaltılmış olabilir: saklanan katmanlar dönüşte yenilenir
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) _paused = true;
    if (state != AppLifecycleState.resumed || !_paused) return;
    _paused = false;
    dropSharedImages();
    _scene?.drop();
    _redraw();
  }

  void _open() {
    _scene = _kinds[widget.id]?.open(widget.id, _redraw);
    _feed();
  }

  void _feed() {
    final scene = _scene;
    if (scene != null) _feedScene(scene, widget.accent, widget.level, widget.label);
  }

  void _redraw() {
    if (mounted) _repaint.value++;
  }

  void _drive() {
    final scene = _scene;
    if (scene != null && widget.animate && !_reduced) {
      if (!_ticker.isActive) {
        _last = Duration.zero;
        unawaited(_ticker.start());
      }
      return;
    }
    if (_ticker.isActive) _ticker.stop();
    // Hareketsiz görünümde sahneyi biraz ilerletip anlamlı bir an göster
    if (scene != null && scene.env.t == 0) {
      for (var i = scene is ShaderScene ? 50 : 0; i < 150; i++) {
        scene.advance(1 / 30);
      }
    }
  }

  void _onTick(Duration elapsed) {
    final dt = (elapsed - _last).inMicroseconds / 1e6;
    _last = elapsed;
    _scene?.advance(clamp(dt, 0, .05));
    _repaint.value++;
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ticker.dispose();
    _scene?.dispose();
    _repaint.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.size, scene = _scene;
    if (scene == null) {
      final old = achievementFrameFromKey(widget.id);
      if (old != null) return AchievementFrame(frame: old, size: s, animate: widget.animate, child: widget.child);
      return SizedBox(
        width: s,
        height: s,
        child: ClipOval(child: widget.child),
      );
    }
    return SizedBox(
      width: s,
      height: s,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          if (widget.child != null)
            Positioned(
              left: 0.145 * s,
              top: 0.145 * s,
              width: 0.71 * s,
              height: 0.71 * s,
              child: ClipOval(child: widget.child),
            ),
          Positioned(
            left: -0.15 * s,
            top: -0.15 * s,
            width: 1.3 * s,
            height: 1.3 * s,
            child: IgnorePointer(
              child: RepaintBoundary(
                child: CustomPaint(
                  isComplex: true,
                  willChange: widget.animate && !_reduced,
                  painter: _FramePainter(scene, _dpr, _repaint, (widget.accent, widget.level, widget.label)),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

void _feedScene(FrameScene scene, Color accent, double? level, String? label) {
  final c = accent.value; // ignore: deprecated_member_use
  scene.env
    ..accent = [((c >> 16) & 255).toDouble(), ((c >> 8) & 255).toDouble(), (c & 255).toDouble()]
    ..level = level ?? 10
    ..data = {if (level != null) 'level': str(level), if (label != null) 'label': label};
}

class _FramePainter extends CustomPainter {
  _FramePainter(this.scene, this.dpr, Listenable repaint, this.look) : super(repaint: repaint);

  final FrameScene scene;
  final double dpr;
  final Object look;

  @override
  void paint(Canvas canvas, Size size) {
    final w = _pixels(size.width, dpr);
    if (w < 1) return;
    // Çerçeve önce kendi yüzeyinde birleşir: toplamalı ışıklar açık zeminde beyaza doymaz, renkli kalır
    final box = Offset.zero & size;
    canvas
      ..save()
      ..clipRect(box)
      ..saveLayer(box, Paint())
      ..scale(size.width / w);
    scene.paint(canvas, w);
    canvas
      ..restore()
      ..restore();
  }

  @override
  bool shouldRepaint(_FramePainter old) => old.scene != scene || old.dpr != dpr || old.look != look;
}

// =====================================================================
// SAHNELER
// =====================================================================

class _Kind {
  const _Kind(FrameDef<dynamic> Function() this.def, this.art) : shader = null;
  const _Kind.shader(String this.shader) : def = null, art = const [];

  final FrameDef<dynamic> Function()? def;
  final String? shader;

  /// Sahnenin kullandığı görseller; hepsi aynı anda yüklenmeye başlasın diye burada listelenir.
  final List<String> art;

  FrameScene open(String id, VoidCallback onAsset) =>
      shader != null ? ShaderScene(shader!, onAsset, travels: id == 'hyperspeed') : Scene(def!(), id.length * 7919 + 13, onAsset);
}

/// Testler için: çerçevenin sahnesini widget olmadan açar.
@visibleForTesting
FrameScene debugOpenFrame(String id, VoidCallback onAsset, {Color accent = const Color(0xFFF2A619), double? level, String? label}) {
  final scene = _kinds[id]!.open(id, onAsset);
  _feedScene(scene, accent, level, label);
  return scene;
}

final Map<String, _Kind> _kinds = {
  'tachometer': _Kind(() => tachometer, const ['tc_needle', 'tc_on', 'tc_ring', 'tc_shadow', 'tc_shift', 'tc_sweep']),
  'tire': _Kind(() => tire, const ['tr_mask', 'tr_rotor', 'tr_shadow']),
  'led-halo': _Kind(() => ledHalo, const ['lh_led', 'lh_on', 'lh_ring', 'lh_shadow', 'lh_sweep']),
  'chain': _Kind(() => chain, const ['cs_mask', 'cs_rotor', 'cs_shadow']),
  'brake-disc': _Kind(() => brakeDisc, const ['bd_cal', 'bd_heat', 'bd_mask', 'bd_rotor', 'bd_shadow', 'bd_sweep']),
  'exhaust': _Kind(() => exhaust, const ['ex_ring', 'ex_shadow', 'ex_sweep', 'fx_flame', 'fx_jet']),
  'checkered': _Kind(() => checkered, const ['cf_mask', 'cf_ring', 'cf_rotor', 'cf_shadow', 'cf_sweep']),
  'apex': _Kind(() => apex, const ['ap_mask', 'ap_ring', 'ap_shadow', 'ap_sweep']),
  'redline': _Kind(() => redline, const ['rl_on', 'rl_ring', 'rl_shadow', 'rl_sweep']),
  'wind-tunnel': _Kind(() => windTunnel, const ['wd_mask', 'wd_ring', 'wd_shadow', 'wd_sweep']),
  'night-road': _Kind(() => nightRoad, const ['bk_mask', 'bk_ring', 'nr_lit', 'nr_mask', 'nr_ring', 'nr_shadow']),
  'volt': _Kind(() => volt, const ['vo_ring', 'vo_shadow', 'vo_sweep']),
  'gold': _Kind(() => gold, const ['go_ring', 'go_shadow', 'go_sweep']),
  'sparks': _Kind(() => sparks, const ['sp_mask', 'sp_ring', 'sp_shadow', 'sp_sweep']),
  'hud': _Kind(() => hud, const ['hd_gloss', 'hd_ring', 'hd_shadow', 'hd_sweep']),
  'pulse': _Kind(() => pulse, const ['pu_mask', 'pu_ring', 'pu_shadow', 'pu_sweep']),
  'kustom': _Kind(() => kustom, const ['ku_mask', 'ku_ring', 'ku_shadow', 'ku_sweep']),
  'podium': _Kind(() => podium, const ['po_laurel', 'po_lsh', 'po_mask', 'po_ring', 'po_shadow', 'po_sweep']),
  'telemetry': _Kind(() => telemetry, const ['bk_mask', 'bk_ring', 'te_ring', 'te_shadow', 'te_sweep']),
  'carbon-ceramic': _Kind(() => carbonCeramic, const ['cc_cal', 'cc_cmask', 'cc_heat', 'cc_rotor', 'cc_shadow', 'cc_sweep']),
  'gold-chain': _Kind(() => goldChain, const ['gc_mask', 'gc_rotor', 'gc_shadow']),
  'gold-wings': _Kind(() => goldWings, const ['gw_mask', 'gw_ring', 'gw_shadow', 'gw_sweep', 'gw_wl', 'gw_wr']),
  'diamond-halo': _Kind(() => diamondHalo, const ['dh_band', 'dh_shadow', 'dh_sol', 'dh_static']),
  'titan-turbine': _Kind(() => turbine, const ['tt_blur', 'tt_rotor', 'tt_shadow', 'tt_static', 'tt_top']),
  'rank-rookie': _Kind(() => rank(1), const ['r1_mask', 'r1_ring', 'r1_shadow', 'r1_sweep']),
  'rank-street': _Kind(() => rank(2), const ['r2_mask', 'r2_ring', 'r2_shadow', 'r2_sweep']),
  'rank-explorer': _Kind(() => rank(3), const ['r3_mask', 'r3_ring', 'r3_rose', 'r3_shadow', 'r3_sweep']),
  'rank-commander': _Kind(() => rank(4), const ['r4_dash', 'r4_ring', 'r4_shadow', 'r4_sweep']),
  'rank-master': _Kind(() => rank(5), const ['r5_mask', 'r5_ring', 'r5_shadow', 'r5_sweep']),
  'rank-elite': _Kind(() => rank(6), const ['r6_ring', 'r6_shadow', 'r6_sweep', 'r6_wl', 'r6_wr']),
  'rank-legend': _Kind(() => rank(7), const ['r7_mask', 'r7_ring', 'r7_shadow', 'r7_sweep', 'r7_wl', 'r7_wr']),
  'convoy': _Kind(() => convoy, const ['bk_mask', 'bk_ring', 'cv_mask', 'cv_on', 'cv_ring', 'cv_shadow', 'cv_sweep']),
  'storyteller': _Kind(() => storyteller, const ['st_film', 'st_gloss', 'st_ring', 'st_shadow', 'st_sweep']),
  'kilometre': _Kind(() => kilometre, const ['bk_mask', 'bk_ring', 'km_mask', 'km_ring', 'km_route', 'km_shadow', 'km_stone', 'km_sweep']),
  'atlas': _Kind(() => atlas, const ['at_ring', 'at_shadow', 'at_star', 'at_sweep']),
  'sovereign': _Kind(() => sovereign, const ['sv_cmask', 'sv_crown', 'sv_mask', 'sv_ring', 'sv_shadow', 'sv_sweep']),
  'founder': _Kind(() => founder, const ['fo_own', 'fo_ownmask', 'fo_ring', 'fo_shadow', 'fo_sweep']),
  'liquid-chrome': const _Kind.shader('mf_liquid_chrome'),
  'iridium': const _Kind.shader('mf_iridium'),
  'carbon': const _Kind.shader('mf_carbon'),
  'nitro': const _Kind.shader('mf_nitro'),
  'burnout': const _Kind.shader('mf_burnout'),
  'hyperspeed': const _Kind.shader('mf_hyperspeed'),
};
