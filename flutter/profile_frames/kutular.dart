// Render aracı üretir, elle değiştirme. Katmanların 1024 px'lik Blender karesindeki kutuları [x, y, genişlik, yükseklik].

/// Işık geçişi tablosu (4 sütun); [g] kare başına katsayı.
class SweepSheet {
  const SweepSheet(this.b, this.w, this.h, this.g);
  final List<double> b, g;
  final double w, h;
  int get n => g.length;
}

/// Dönen parçanın açı tablosu; [step] iki kare arası derece.
class SpinSheet {
  const SpinSheet(this.w, this.cols, this.frames, this.step);
  final double w, step;
  final int cols, frames;
}

class Part {
  const Part(this._boxes, {this.sweepOrNull, this.rotorOrNull, this.filmOrNull});
  final Map<String, List<double>> _boxes;
  final SweepSheet? sweepOrNull;
  final SpinSheet? rotorOrNull, filmOrNull;
  List<double> operator [](String k) => _boxes[k]!;
  bool has(String k) => _boxes.containsKey(k);
  SweepSheet get sweep => sweepOrNull!;
  SpinSheet get rotor => rotorOrNull!;
  SpinSheet get film => filmOrNull!;
}

// ignore: non_constant_identifier_names
Part UP(String k) => _parts[k]!;

const Map<String, Part> _parts = {
  'tach': Part({
    'ring': [102, 99, 820, 823],
    'on': [122, 118, 780, 781],
    'shift': [502, 120, 22, 12],
    'needle': [497.5, 134, 29.5, 102],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([108, 100, 808, 816], 404, 408, [1, 1, 1, 0.73, 0.72, 1, 1, 1])),
  'halo': Part({
    'ring': [102, 102, 820, 820],
    'on': [118, 118, 789, 788],
    'led': [493, 141, 40, 40],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([112, 104, 800, 816], 400, 408, [1, 1, 0.75, 0.6, 0.6, 0.75, 1, 1])),
  'exhaust': Part({
    'ring': [124, 125, 776, 775],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([124, 124, 776, 776], 388, 388, [1, 0.98, 0.79, 0.6, 0.6, 0.79, 0.98, 1])),
  'tire': Part({
    'mask': [160, 160, 704, 704],
    'shadow': [0, 0, 1024, 1024],
  }, rotorOrNull: SpinSheet(800, 4, 8, 15)),
  'flag': Part(
    {
      'ring': [97, 97, 830, 830],
      'mask': [205, 117, 614, 702],
      'shadow': [0, 0, 1024, 1024],
    },
    rotorOrNull: SpinSheet(766, 4, 8, 2.25),
    sweepOrNull: SweepSheet([100, 100, 824, 824], 412, 412, [1, 1, 0.71, 0.6, 0.6, 0.72, 1, 1]),
  ),
  'chain': Part({
    'mask': [153, 153, 718, 718],
    'shadow': [0, 0, 1024, 1024],
  }, rotorOrNull: SpinSheet(784, 4, 8, 2.5)),
  'brake': Part(
    {
      'mask': [185, 185, 654, 654],
      'cal': [637, 128, 258, 258],
      'heat': [115, 115, 794, 794],
      'shadow': [0, 0, 1024, 1024],
    },
    rotorOrNull: SpinSheet(796, 4, 8, 3.75),
    sweepOrNull: SweepSheet([640, 132, 252, 252], 126, 126, [0.63, 0.51, 0.45, 0.31, 0.31, 0.45, 0.51, 0.64]),
  ),
  'r5': Part({
    'ring': [56, 32, 912, 896],
    'shadow': [0, 0, 1024, 1024],
    'mask': [152, 153, 720, 713],
  }, sweepOrNull: SweepSheet([56, 36, 912, 892], 456, 446, [1, 0.66, 0.52, 0.42, 0.42, 0.52, 0.65, 1])),
  'r6': Part({
    'ring': [118, 28, 788, 904],
    'shadow': [0, 0, 1024, 1024],
    'wl': [24, 149, 246, 665],
    'wr': [752, 149, 248, 660],
  }, sweepOrNull: SweepSheet([24, 32, 976, 900], 488, 450, [1, 0.71, 0.61, 0.54, 0.53, 0.62, 0.71, 0.95])),
  'r7': Part({
    'ring': [108, 7, 808, 932],
    'shadow': [0, 0, 1024, 1024],
    'mask': [145, 145, 734, 726],
    'wl': [13, 104, 299, 725],
    'wr': [710, 104, 301, 721],
  }, sweepOrNull: SweepSheet([12, 16, 1000, 920], 500, 460, [0.8, 0.56, 0.47, 0.44, 0.44, 0.48, 0.55, 0.77])),
  'r3': Part({
    'ring': [74, 74, 876, 839],
    'shadow': [0, 0, 1024, 1024],
    'mask': [502, 192, 20, 22],
    'rose': [169, 169, 686, 686],
  }, sweepOrNull: SweepSheet([76, 76, 872, 836], 436, 418, [1, 1, 0.52, 0.33, 0.33, 0.52, 1, 1])),
  'r4': Part({
    'ring': [64, 64, 896, 856],
    'shadow': [0, 0, 1024, 1024],
    'dash': [175, 175, 674, 670],
  }, sweepOrNull: SweepSheet([64, 68, 896, 852], 448, 426, [1, 0.68, 0.47, 0.4, 0.4, 0.48, 0.69, 1])),
  'r2': Part({
    'ring': [139, 139, 746, 758],
    'shadow': [0, 0, 1024, 1024],
    'mask': [206, 206, 612, 613],
  }, sweepOrNull: SweepSheet([144, 144, 736, 752], 368, 376, [1, 0.72, 0.62, 0.58, 0.58, 0.62, 0.71, 1])),
  'r1': Part({
    'ring': [155, 155, 714, 724],
    'shadow': [0, 0, 1024, 1024],
    'mask': [213, 213, 597, 598],
  }, sweepOrNull: SweepSheet([160, 156, 704, 720], 352, 360, [1, 1, 0.73, 0.6, 0.6, 0.74, 1, 1])),
  'rl': Part({
    'ring': [110, 110, 804, 804],
    'shadow': [0, 0, 1024, 1024],
    'on': [133, 133, 758, 651],
  }, sweepOrNull: SweepSheet([112, 112, 800, 800], 400, 400, [1, 1, 1, 0.63, 0.64, 1, 1, 1])),
  'te': Part({
    'ring': [109, 109, 806, 882],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([112, 112, 800, 876], 400, 438, [1, 1, 1, 0.57, 0.57, 1, 1, 1])),
  'vo': Part({
    'ring': [108, 108, 808, 808],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([108, 108, 808, 808], 404, 404, [1, 0.94, 0.97, 0.63, 0.62, 0.97, 0.94, 1])),
  'ap': Part({
    'ring': [106, 106, 812, 812],
    'shadow': [0, 0, 1024, 1024],
    'mask': [117, 117, 790, 790],
  }, sweepOrNull: SweepSheet([108, 108, 808, 808], 404, 404, [0.95, 0.68, 0.62, 0.53, 0.53, 0.62, 0.67, 0.94])),
  'nr': Part({
    'ring': [105, 105, 814, 814],
    'shadow': [0, 0, 1024, 1024],
    'mask': [164, 164, 696, 696],
    'lit': [105, 105, 814, 814],
  }, sweepOrNull: SweepSheet([108, 108, 808, 808], 404, 404, [1, 1, 0.94, 0.71, 0.71, 0.93, 1, 1])),
  'go': Part({
    'ring': [111, 111, 802, 802],
    'shadow': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([112, 112, 800, 800], 400, 400, [0.78, 0.64, 0.55, 0.44, 0.44, 0.55, 0.64, 0.78])),
  'hd': Part({
    'ring': [106, 106, 812, 812],
    'shadow': [0, 0, 1024, 1024],
    'gloss': [124, 124, 776, 776],
  }, sweepOrNull: SweepSheet([108, 108, 808, 808], 404, 404, [1, 1, 1, 0.76, 0.76, 1, 1, 1])),
  'pu': Part({
    'ring': [109, 109, 806, 806],
    'shadow': [0, 0, 1024, 1024],
    'mask': [170, 170, 684, 684],
  }, sweepOrNull: SweepSheet([112, 112, 800, 800], 400, 400, [1, 1, 1, 0.6, 0.59, 1, 1, 1])),
  'ku': Part({
    'ring': [108, 108, 807, 808],
    'shadow': [0, 0, 1024, 1024],
    'mask': [125, 125, 774, 774],
  }, sweepOrNull: SweepSheet([112, 108, 800, 804], 400, 402, [1, 0.64, 0.49, 0.4, 0.4, 0.48, 0.63, 1])),
  'po': Part({
    'ring': [202, 203, 619, 778],
    'shadow': [0, 0, 1024, 1024],
    'mask': [444, 889, 136, 92],
    'laurel': [104, 155, 810, 739],
    'lsh': [0, 0, 1024, 1024],
  }, sweepOrNull: SweepSheet([104, 156, 808, 824], 404, 412, [1, 0.74, 0.55, 0.5, 0.53, 0.6, 0.71, 0.99])),
  'sp': Part({
    'ring': [113, 113, 798, 798],
    'shadow': [0, 0, 1024, 1024],
    'mask': [195, 195, 634, 634],
  }, sweepOrNull: SweepSheet([116, 116, 792, 792], 396, 396, [1, 1, 0.93, 0.3, 0.3, 0.93, 1, 1])),
  'wd': Part({
    'ring': [105, 173, 827, 678],
    'shadow': [0, 0, 1024, 1024],
    'mask': [178, 178, 754, 668],
  }, sweepOrNull: SweepSheet([104, 176, 828, 672], 414, 336, [0.72, 0.54, 0.47, 0.42, 0.42, 0.47, 0.53, 0.71])),
  'bk': Part({
    'ring': [80, 274, 864, 476],
    'mask': [100, 426, 784, 172],
  }),
  'fo': Part({
    'ring': [108, 39, 808, 877],
    'shadow': [0, 0, 1024, 1024],
    'own': [485, 484, 56, 56],
    'ownmask': [492, 490, 42, 43],
  }, sweepOrNull: SweepSheet([108, 40, 804, 876], 402, 438, [1, 0.83, 0.66, 0.52, 0.49, 0.65, 0.84, 1])),
  'sv': Part({
    'ring': [107, 107, 810, 834],
    'shadow': [0, 0, 1024, 1024],
    'mask': [281, 847, 461, 93],
    'cmask': [462, 94, 100, 31],
    'crown': [424, 13, 176, 116],
  }, sweepOrNull: SweepSheet([108, 16, 808, 924], 404, 462, [0.49, 0.46, 0.44, 0.35, 0.36, 0.44, 0.45, 0.48])),
  'km': Part({
    'ring': [109, 56, 806, 872],
    'shadow': [0, 0, 1024, 1024],
    'mask': [171, 169, 706, 689],
    'route': [165, 176, 705, 689],
    'stone': [168, 166, 712, 695],
  }, sweepOrNull: SweepSheet([108, 56, 804, 872], 402, 436, [0.97, 0.73, 0.63, 0.42, 0.42, 0.63, 0.73, 0.97])),
  'at': Part({
    'ring': [100, 12, 824, 912],
    'shadow': [0, 0, 1024, 1024],
    'star': [167, 176, 699, 696],
  }, sweepOrNull: SweepSheet([104, 12, 816, 908], 408, 454, [1, 0.9, 0.73, 0.44, 0.44, 0.72, 0.9, 1])),
  'cv': Part({
    'ring': [105, 70, 814, 849],
    'shadow': [0, 0, 1024, 1024],
    'mask': [501, 129, 22, 22],
    'on': [127, 145, 769, 734],
  }, sweepOrNull: SweepSheet([108, 72, 808, 844], 404, 422, [1, 1, 0.86, 0.64, 0.64, 0.85, 1, 1])),
  'st': Part(
    {
      'ring': [102, 56, 820, 866],
      'shadow': [0, 0, 1024, 1024],
      'gloss': [478, 80, 69, 69],
    },
    sweepOrNull: SweepSheet([104, 56, 816, 864], 408, 432, [1, 1, 1, 1, 1, 1, 1, 1]),
    filmOrNull: SpinSheet(782, 3, 6, 6),
  ),
  'gw': Part({
    'ring': [154, 0, 716, 930],
    'wl': [6, 76, 270, 576],
    'wr': [745, 76, 273, 572],
    'shadow': [0, 0, 1024, 1024],
    'mask': [293, 57, 437, 866],
  }, sweepOrNull: SweepSheet([8, 4, 1008, 924], 504, 462, [0.73, 0.53, 0.44, 0.34, 0.35, 0.45, 0.53, 0.71])),
  'gc': Part({
    'mask': [176, 176, 672, 672],
    'shadow': [0, 0, 1024, 1024],
  }, rotorOrNull: SpinSheet(784, 4, 8, 2.5)),
  'cc': Part(
    {
      'shadow': [0, 0, 1024, 1024],
      'cal': [664, 609, 244, 270],
      'cmask': [665, 609, 243, 270],
      'heat': [115, 115, 794, 794],
    },
    rotorOrNull: SpinSheet(794, 4, 8, 3.75),
    sweepOrNull: SweepSheet([664, 612, 244, 268], 122, 134, [0.71, 0.53, 0.45, 0.3, 0.31, 0.45, 0.53, 0.71]),
  ),
};
