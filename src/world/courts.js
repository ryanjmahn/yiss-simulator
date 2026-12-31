// Courts, playgrounds, field surfaces and rooftops, measured on the sharp aerial. Exteriors only.
import * as THREE from 'three';
import { clip, orient } from './geo.js';
import { FIELD, PLAZA } from './layout.js';
import { Builder, sign, surface } from './mesh.js';

/** Aerial position to metres: north up, 8 px per metre, checked against the scale bar, the touchlines and the block corners. */
export const A = ([u, v]) => [(u - 1306) / 8, (v - 785) / 8];
const S = 8; // aerial pixels per metre
const ROT = 0.32; // the blocks and the field all stand at this angle

const PAVE = '#b5b2ac', STRIPE = '#5b5551', SAND = '#c4a688', GREEN = '#3c6f5c', BLUE = '#676f7a', LAWN = '#4f7f42', WHITE = '#eef0ee', TERRA = '#7f4131', LINE = '#f1f3ef';
const OLIVE = '#5f654b', SLATE = '#4d5562', TURF = '#40624a', LANE = '#a8503d', MAT = '#5f97a0', HARD = '#5c7a69', NAVY = '#4d566f', BED = '#77723f', STEEL = '#c9cdcd', DARK = '#3b4448', ORANGE = '#d2452c', YELLOW = '#e5b02e';
surface('asphalt', '#54585c', '#5d6063'); surface('paver', PAVE); surface('rubber', SAND, GREEN, BLUE, OLIVE, SLATE, LANE, MAT, HARD, NAVY, '#a92a1f'); surface('turf', LAWN, TURF, '#5b8a45'); surface('ground', BED, '#6a5f45', '#8a7f6b'); surface('panel', WHITE); surface('terracotta', TERRA); surface('timber', '#7a5a3c');

// Read by the world and by the map (src/ui). Every position is in aerial pixels: pass it through A.
/** Painted or paved ground: level, lift, colour, outline. */
export const GROUND = [
  [PLAZA, 0.05, PAVE, [[868, 492], [1222, 608], [1198, 668], [1130, 775], [1240, 846], [1215, 930], [862, 815], [867, 770], [786, 743], [785, 722]]], // big court
  [PLAZA, 0.065, SAND, [[933, 551], [1172, 628], [1118, 806], [873, 732], [881, 702], [896, 704], [935, 586], [921, 581]]], // sand pitch
  [PLAZA, 0.07, GREEN, [[772, 744], [867, 770], [861, 798], [830, 893], [767, 778], [766, 764]]], // west half-court
  [PLAZA, 0.05, BLUE, [[940, 285], [1380, 429], [1350, 527], [1232, 487], [1122, 447], [992, 403], [968, 366], [918, 351]]], // north playground
  [PLAZA, 0.05, GREEN, [[918, 351], [968, 366], [992, 403], [980, 450], [918, 430], [892, 502], [869, 492]]], // north-west half-court
  [PLAZA, 0.05, PAVE, [[1118, 445], [1237, 486], [1226, 530], [1100, 489]]], // bay behind the middle school
  [PLAZA, 0.05, PAVE, [[832, 893], [1018, 953], [980, 1045], [952, 1135], [943, 1125], [905, 1040], [868, 962]]], // triangular garden
  [PLAZA, 0.08, LAWN, [[869, 932], [957, 960], [928, 1045]]], // triangular lawn
  [PLAZA, 0.05, SLATE, [[1016, 955], [1124, 992], [1098, 1086], [994, 1046]]], // dark court
  [PLAZA, 0.05, '#6a5f45', [[1126, 992], [1190, 1014], [1163, 1108], [1098, 1086]]], // planted garden
  [PLAZA, 0.07, '#5b8a45', [[1121, 1020], [1158, 1032], [1140, 1088], [1102, 1080]]], // its grass
  [PLAZA, 0.05, OLIVE, [[1180, 1190], [1449, 1284], [1424, 1374], [1255, 1318], [1264, 1268], [1170, 1236]]], // court between the elementary blocks
  [PLAZA, 0.075, '#54585c', [[1311, 866], [1428, 904], [1436, 913], [1384, 974], [1366, 967], [1289, 945]]], // bus court between the cafeteria and the high school
  [PLAZA, 0.075, '#54585c', [[1256, 1033], [1337, 1060], [1346, 1063], [1426, 1089], [1458, 1097], [1468, 1147], [1346, 1103], [1244, 1075]]], // and between the high school and elementary north
  [PLAZA, 0.075, PAVE, [[1244, 1075], [1346, 1103], [1468, 1147], [1442, 1150], [1437, 1149], [1221, 1081]]], // footway along the blossom wall
  [FIELD, 0.02, TURF, [[1233, -514], [1701, -361], [1457, 370], [990, 217]]], // pitch: one tone, no mowing bands
  [FIELD, 0.02, '#5b8a45', [[1156, -468], [1174, -462], [925, 186], [905, 186]]], // grass beside the track
  [FIELD, 0.02, '#a92a1f', [[1296, 339], [1333, 351], [1319, 400], [1285, 389]]], // throwing pad
  [FIELD, 0.02, TURF, [[1333, 351], [1474, 397], [1462, 449], [1319, 400]]], // practice corner
  [FIELD, 0.02, HARD, [[1196, -563], [1655, -424], [1700, -562], [1240, -705]]], // hard courts
  [FIELD, 0.03, MAT, [[1627, -73], [1685, -53], [1628, 118], [1569, 98]]], // play mat
  [FIELD, 0.02, LANE, [[1182, -531], [1232, -515], [978, 242], [930, 225]]], // five track lanes
  [FIELD, 0.03, MAT, [[1718, -340], [1772, -323], [1736, -202], [1677, -222]]], // badminton mat
];
/** Maintenance yard and its lane below the hard courts, in metres. The aerial has them some 2 m further south, where our fence stands. */
export const YARD = [[-9.5, -192.2], [30, -179], [46, -173.9], [52.5, -171.9], [56.2, -165.5], [58.5, -157], [62.5, -157.5], [60.5, -167], [55.5, -175.6], [47, -178.2], [31.5, -183.5], [31.5, -189], [22, -195], [20, -199], [4, -200], [-2, -197.5], [-8, -196]];
/** Grass beds on the roofs: block, metres along, metres across, centres. */
export const BEDS = [['middle', 2.4, 5.4, [[1054, 514], [1104, 531], [1152, 547], [1202, 564]]], ['elementary-south', 2.4, 5.3, [[1345, 1393], [1394, 1409], [1446, 1427], [1496, 1443]]], ['high', 9.8, 2.5, [[997, 883], [1083, 937]]], ['elementary-north', 9.8, 2.5, [[1032, 1097], [1118, 1151]]]];
export const TRIANGLE_BED = [[1424, 758], [1394, 862], [1337, 838]]; // on the cafeteria
export const PENTHOUSES = { middle: [[1283, 567], [1312, 577], [1293, 637], [1264, 626]], high: [[1160, 922], [1194, 933], [1172, 999], [1139, 987]], 'elementary-north': [[1198, 1139], [1229, 1151], [1211, 1210], [1177, 1197]], cafeteria: [[1238, 686], [1292, 706], [1273, 767], [1217, 749]] };
/** Condenser rows: block, then each row's two ends and unit size. */
export const UNITS = [
      ['middle', [[1342, 585], [1420, 609]], [[1340, 600], [1413, 623]], [[1345, 614], [1380, 627]], [[1392, 631], [1420, 640], 1.6]],
      ['cafeteria', [[1296, 712], [1284, 750]], [[1306, 716], [1294, 756]], [[1318, 720], [1305, 760]], [[1328, 720], [1315, 763]]],
      ['high', [[1232, 938], [1315, 967]], [[1228, 957], [1310, 985]], [[1187, 950], [1179, 996]]],
      ['elementary-north', [[1243, 1168], [1262, 1175]], [[1240, 1183], [1312, 1208]], [[1260, 1203], [1308, 1221]], [[1374, 1140], [1366, 1161]]],
      ['elementary-south', [[1168, 1292], [1230, 1316]], [[1144, 1306], [1238, 1336]], [[1160, 1280], [1151, 1300]]],
      ['athletic-auditorium', [[1618, 254], [1599, 328]], [[1639, 268], [1617, 338]], [[1660, 264], [1638, 346]], [[1579, 380], [1573, 400]]]];

export function buildCourts({ scene, layout, terrain, collider, mats, greens = [] }) {
  const B = new Builder(), F = new Builder(), P = PLAZA, D = FIELD;
  const flat = (y, col, ...pts) => F.flat(pts.map(A), y, col);
  /** Straight painted line, width in metres. */
  const line = (y, col, w, a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(-(b[1] - a[1]) / l) * w * S / 2, ((b[0] - a[0]) / l) * w * S / 2]; flat(y, col, [a[0] + n[0], a[1] + n[1]], [b[0] + n[0], b[1] + n[1]], [b[0] - n[0], b[1] - n[1]], [a[0] - n[0], a[1] - n[1]]); };
  const path = (y, col, w, ...pts) => { for (let i = 1; i < pts.length; i++) line(y, col, w, pts[i - 1], pts[i]); };
  const arc = (y, col, w, [u, v], r, a0, a1) => { const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * 5)); path(y, col, w, ...Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [u + r * Math.cos(a), v + r * Math.sin(a)]; })); };
  /** Thin bar between two points in space: aerial position plus height. */
  const rod = (a, ya, b, yb, col, t = 0.05) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.4) post(a, ya, yb, col, t); else B.beam(A(a), A(b), [ya - t, yb - t], [ya + t, yb + t], -t, t, col); };
  const post = (p, y0, y1, col, r = 0.05) => B.cyl(...A(p), Math.min(y0, y1), Math.max(y0, y1), r, r, 7, col);
  const box = (p, y, sx, sy, sz, col, top, rot = ROT) => { const [x, z] = A(p); B.box(x, y, z, sx, sy, sz, rot, col, top); };
  const solid = (p, r) => collider.circle(...A(p), r);
  const bush = (p, h, w, y = P) => { const [x, z] = A(p); greens.push({ kind: 'bush', tone: 'hedge', x, y, z, h, w }); };
  const along = (a, b, step, f) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / S / step)); for (let i = 0; i <= n; i++) f([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], i); };

  for (const [level, lift, col, pts] of GROUND) flat(level + lift, col, ...pts);
  bigCourt(); northPlayground(); triangle(); elementaryCourt(); fieldSurfaces(); eastPlay(); hardCourts(); busCourt(); yard(); roofs();
  scene.add(B.mesh(mats.solid), F.mesh(mats.solid, false));

  /** Portable hoop on a wheeled base; the ring hangs from `base` towards `ring`. */
  function hoop(base, ring, y) {
    const l = Math.hypot(ring[0] - base[0], ring[1] - base[1]), d = [(ring[0] - base[0]) / l, (ring[1] - base[1]) / l], at = (m, s = 0) => [base[0] + (d[0] * m - d[1] * s) * S, base[1] + (d[1] * m + d[0] * s) * S], r = Math.atan2(d[1], d[0]), L = l / S;
    box(at(0), y, 1.5, 0.45, 1, '#2d4a86', undefined, r); rod(at(0), y + 0.4, at(L - 1.1), y + 3.1, '#e9ecec', 0.08); rod(at(0.3), y + 0.4, at(L - 1), y + 2.7, '#e9ecec', 0.05);
    B.beam(A(at(L - 0.45, -0.9)), A(at(L - 0.45, 0.9)), y + 2.9, y + 3.95, -0.03, 0.03, '#f7f8f7'); B.cyl(...A(at(L)), y + 3.03, y + 3.07, 0.23, 0.23, 10, '#e2582b'); solid(base, 0.7);
  }
  /** Sloped slide with raised sides, from height h down to the ground. */
  function slide(a, b, y, h, col) { B.beam(A(a), A(b), [y + h - 0.1, y + 0.12], [y + h, y + 0.22], -0.32, 0.32, col); for (const s of [-0.32, 0.26]) B.beam(A(a), A(b), [y + h, y + 0.22], [y + h + 0.28, y + 0.45], s, s + 0.06, col); }
  /** Play tower: posts, deck and an optional pyramid roof. */
  function tower(p, y, w, deck, roof, col) {
    const q = (w / 2) * S; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) post([p[0] + i * q, p[1] + j * q], y, y + (roof ? deck + 1.7 : deck + 0.9), roof ? '#8a5a2e' : '#3f6fb0', 0.06);
    box(p, y + deck - 0.1, w, 0.1, w, '#8d9294'); if (roof) B.cyl(...A(p), y + deck + 1.6, y + deck + 2.5, w * 0.8, 0.03, 4, col); else for (const s of [-1, 1]) for (const h of [0.45, 0.85]) { box([p[0], p[1] + s * q], y + deck + h, w, 0.06, 0.06, col, undefined, 0); box([p[0] + s * q, p[1]], y + deck + h, 0.06, 0.06, w, col, undefined, 0); } solid(p, w * 0.75);
  }

  function bigCourt() {
    const s = (a, b) => line(P + 0.08, STRIPE, 0.42, a, b);
    s([884, 508], [805, 746]); s([909, 520], [893, 571]); s([853, 692], [833, 753]); s([937, 530], [921, 581]); s([880, 701], [858, 762]);
    for (const [a, b] of [[[966, 539], [960, 556]], [[993, 547], [986, 565]], [[1018, 557], [1013, 575]], [[1045, 565], [1039, 584]], [[1072, 575], [1066, 592]], [[1099, 583], [1093, 601]], [[1125, 592], [1118, 610]], [[1152, 602], [1145, 619]], [[1178, 611], [1167, 641]],
      [[896, 742], [878, 798]], [[923, 751], [904, 806]], [[949, 760], [931, 817]], [[976, 768], [960, 822]], [[1002, 777], [997, 795]], [[1030, 787], [1023, 804]], [[1056, 796], [1050, 813]], [[1082, 804], [1077, 821]], [[1112, 803], [1103, 830]], [[1140, 810], [1130, 840]], [[1166, 818], [1144, 887]], [[1190, 828], [1171, 895]], [[1216, 838], [1196, 905]]]) s(a, b);
    // Framed bed on the west side, and beside it a long light roof on posts over a bench. Its height comes from its shadow.
    const bed = [[880, 568], [912, 578], [873, 695], [842, 685]]; bed.forEach((a, i) => { const b = bed[(i + 1) % 4]; B.beam(A(a), A(b), P, P + 0.42, -0.2, 0.2, STRIPE); collider.wall(A(a), A(b), 0.2); }); flat(P + 0.36, '#c3c0b9', ...bed);
    { const a = [928, 583], b = [888, 702]; B.beam(A(a), A(b), P + 2.55, P + 2.7, -0.85, 0.85, STEEL); along([925, 590], [891, 696], 3.4, p => { post(p, P, P + 2.55, '#7d8486', 0.07); solid(p, 0.12); }); B.beam(A([922, 592]), A([889, 692]), P + 0.4, P + 0.48, -0.25, 0.25, '#7a5a3c'); }
    hoop([1073, 577], [1066, 602], P); hoop([945, 773], [954, 748], P);
    // Green half-court in the west corner
    const w = P + 0.09;
    path(w, LINE, 0.06, [805, 755], [797, 794], [829, 803], [840, 765]); arc(w, LINE, 0.06, [813, 798], 16, 0.25, 3.4); line(w, '#c9d0cb', 0.12, [767, 778], [830, 893]); hoop([827, 741], [821, 764], P);
    // Hedge along the top of the hillside wall
    for (const [a, b] of [[[930, 285], [860, 495]], [[860, 495], [784, 700]]]) along(a, b, 0.75, p => { bush(p, 1.5, 1.5); bush([p[0] - 6, p[1] - 2], 1.2, 1.4); });
    for (const p of [[772, 733], [784, 737], [778, 728]]) bush(p, 2, 2.2);
  }

  function northPlayground() {
    const w = P + 0.08;
    path(w, LINE, 0.06, [912, 371], [938, 379], [931, 404], [905, 397]); arc(w, LINE, 0.06, [934, 392], 13, -1.25, 1.9); line(w, '#c9d0cb', 0.1, [918, 351], [968, 366]); line(w, '#c9d0cb', 0.1, [968, 366], [990, 402]);
    // Paved bay in the back of the middle school, with a bench bed and a low square shelter
     for (const [a, b] of [[[1158, 459], [1147, 495]], [[1185, 468], [1173, 504]], [[1211, 477], [1200, 512]]]) line(w, STRIPE, 0.42, a, b);
    B.beam(A([1129, 453]), A([1117, 487]), P, P + 0.45, -0.7, 0.7, '#7a5a3c', '#8a7a4c'); collider.wall(A([1129, 453]), A([1117, 487]), 0.7);
    box([1206, 497], P + 2.4, 1.9, 0.16, 1.9, '#3f4142'); post([1206, 497], P, P + 2.4, DARK, 0.08); solid([1206, 497], 0.3);
    // Two small twin-roofed play towers with orange slides, then the large one under a tan umbrella roof
    for (const [a, b, slides] of [
      [[1020, 353], [1017, 367], [[[1026, 356], [1048, 360]], [[1012, 366], [996, 361]], [[1023, 369], [1035, 373]]]],
      [[1097, 379], [1093, 394], [[[1103, 382], [1117, 386]], [[1091, 378], [1077, 373]], [[1087, 392], [1064, 384]]]]]) {
      tower(a, P, 1.35, 1.2, true, YELLOW); tower(b, P, 1.35, 1.2, true, YELLOW); for (const [m, n] of slides) slide(m, n, P, 1.2, ORANGE);
    }
    const c = [1204, 430]; for (let k = 0; k < 8; k++) post([c[0] + 9 * Math.cos(k * 0.785), c[1] + 9 * Math.sin(k * 0.785)], P, P + 3.4, '#6b4630', 0.07);
    box(c, P + 1.6, 2, 0.12, 2, '#8d9294'); B.cyl(...A(c), P + 3.3, P + 4.2, 1.75, 0.05, 8, '#d9c39a'); solid(c, 1.4);
    const climb = [[1192, 424, 1.6], [1181, 419, 2.1], [1176, 408, 2.2], [1166, 402, 1.8], [1152, 413, 0.2]]; for (let i = 1; i < climb.length; i++) for (const s of [-3, 3]) rod([climb[i - 1][0] + s, climb[i - 1][1] - s], P + climb[i - 1][2], [climb[i][0] + s, climb[i][1] - s], P + climb[i][2], i % 2 ? '#8c4a33' : '#d9c39a', 0.07);
    for (const q of [[1181, 419, 2.1], [1166, 402, 1.8]]) { post(q, P, P + q[2], '#6b4630', 0.06); solid(q, 0.3); }
    slide([1206, 420], [1210, 398], P, 1.6, '#2f6b58'); slide([1199, 440], [1202, 456], P, 1.6, '#2f6b58'); slide([1216, 434], [1244, 446], P, 1.6, ORANGE);
    // Long dark ramp folding away to the east
    const ramp = [[1215, 424, 1.6], [1233, 419, 1.15], [1246, 429, 0.75], [1276, 414, 0.05]]; for (let i = 1; i < ramp.length; i++) { const [a, b] = [ramp[i - 1], ramp[i]]; B.beam(A(a), A(b), [P + a[2] - 0.1, P + b[2] - 0.1], [P + a[2], P + b[2]], -0.55, 0.55, '#54504a'); for (const s of [-0.55, 0.5]) B.beam(A(a), A(b), [P + a[2] + 0.75, P + b[2] + 0.75], [P + a[2] + 0.8, P + b[2] + 0.8], s, s + 0.05, '#6b6258'); }
    collider.wall(A([1215, 424]), A([1233, 419]), 0.6); collider.wall(A([1233, 419]), A([1246, 429]), 0.6);
  }

  function triangle() {
    const s = (a, b) => line(P + 0.08, STRIPE, 0.42, a, b);
    for (const [a, b] of [[[891, 914], [884, 933]], [[920, 922], [913, 943]], [[950, 932], [944, 954]], [[858, 948], [870, 940]], [[871, 975], [886, 967]], [[886, 1000], [898, 990]], [[900, 1024], [913, 1017]], [[908, 1047], [923, 1040]], [[921, 1068], [933, 1062]], [[934, 1097], [961, 1084]], [[956, 973], [975, 979]], [[948, 995], [968, 1001]], [[941, 1018], [956, 1023]], [[931, 1040], [946, 1046]]]) s(a, b);
    for (const [u, v, r] of [[849, 911, 7], [856, 930, 7], [868, 958, 8], [878, 978, 9], [893, 1010, 8], [906, 1035, 7], [921, 1060, 7], [929, 1077, 6], [946, 1110, 8], [898, 927, 9], [958, 946, 7], [966, 990, 7], [952, 1028, 6]]) { bush([u, v], r * 0.22, (r * 2) / S); solid([u, v], r / S * 0.6); }
    box([934, 939], P, 1, 0.45, 1, '#8b857c'); solid([934, 939], 0.6);
    // Dense hedge, and the pale stone bed behind it
    along([1008, 955], [985, 1000], 0.6, p => { bush(p, 1.9, 1.7); bush([p[0] - 7, p[1] + 3], 1.6, 1.6); }); along([979, 1005], [952, 1070], 0.6, p => bush(p, 1.6, 1.4)); collider.wall(A([1008, 955]), A([985, 1000]), 0.9); collider.wall(A([979, 1005]), A([952, 1070]), 0.6);
    B.prism(orient([[986, 989], [1009, 993], [990, 1041], [968, 1035]].map(A)), P, P + 0.8, '#c8bba6'); collider.solid(orient([[986, 989], [1009, 993], [990, 1041], [968, 1035]].map(A)));
    // Dark court between the high school and elementary north. The aerial shows it lower than the plaza; it is drawn level.
    // shortcut: no pit, because the plaza is one flat height; needs a hole in terrain.heightAt to sink it.
     line(P + 0.07, '#9a8f8a', 0.35, [1018, 956], [992, 1046]);
    B.beam(A([1124, 990]), A([1096, 1086]), P, P + 9, -0.25, 0.25, WHITE); collider.wall(A([1124, 990]), A([1096, 1086]), 0.3);
    // Small planted garden
      line(P + 0.09, '#b9ab93', 0.8, [1121, 1017], [1162, 1030]);
    for (const [u, v, r] of [[1133, 1007, 8], [1151, 1013, 8], [1113, 1070, 9], [1133, 1080, 9], [1166, 1050, 12]]) { bush([u, v], r * 0.24, (r * 2) / S); solid([u, v], 0.5); }
    box([1127, 1050], P, 1.7, 0.6, 1.5, '#a08a76'); solid([1127, 1050], 0.9);
  }

  function elementaryCourt() {
    box([1318, 1283], P + 1.7, 1.6, 0.14, 6, '#5f6468'); for (const p of [[1323, 1262], [1316, 1262], [1314, 1304], [1307, 1303]]) post(p, P, P + 2.7, '#6b4630', 0.08); box([1318, 1283], P + 2.6, 1.8, 0.14, 6.4, '#6e7377'); collider.wall(A([1322, 1264]), A([1311, 1304]), 0.8);
    for (const [a, b] of [[[1312, 1262], [1293, 1247]], [[1306, 1298], [1285, 1296]]]) slide(a, b, P, 1.6, '#8a5636'); slide([1326, 1288], [1353, 1303], P, 1.6, '#8c4a33'); B.cyl(...A([1353, 1303]), P, P + 0.5, 0.45, 0.45, 10, '#a3322a');
    // Low slate roof along the south side
    { const a = [1346, 1338], b = [1420, 1362]; B.beam(A(a), A(b), P + 2.6, P + 2.75, -1.2, 1.2, '#56606a'); along(a, b, 4.5, p => { post(p, P, P + 2.6, DARK, 0.07); solid(p, 0.12); }); }
    for (const p of [[1232, 1214], [1272, 1233], [1312, 1240]]) box(p, P, 1.9, 0.45, 0.6, '#4a3a30');
  }

  function fieldSurfaces() {
    const w = D + 0.05;
    const N = [[1182, -531], [1232, -515]], E = [[930, 225], [978, 242]], at = (q, t) => [q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t];
    for (let k = 0; k <= 5; k++) line(w, LINE, 0.09, at(N, k / 5), at(E, k / 5)); line(w, LINE, 0.09, ...N); line(w, LINE, 0.09, ...E); line(w, LINE, 0.07, [1056, -155], [1104, -138]);
    const text = (t, p, W, H, turn) => { const m = sign([t], { w: W / 1.45, h: H, color: LINE, weight: 700, px: 48 }), [x, z] = A(p); m.scale.x = 1.45; /* the painted letters are wider than the site's font */ m.rotation.set(-Math.PI / 2, 0, turn); m.position.set(x, D + 0.055, z); m.updateMatrix(); m.matrixAutoUpdate = false; scene.add(m); };
    // Read from the field's east side, running south along the west touchline
    const south = Math.atan2(-0.95, -0.31); text('YISS', [1201, -310], 6.6, 3.6, south); text('GUARDIANS', [1088, 32], 16.9, 3.6, south);
    for (let k = 0; k < 5; k++) { const p = at(E, (k + 0.5) / 5); text(`${k + 1}`, [p[0] + 3, p[1] - 9], 0.9, 1.3, -ROT); }
    // Red throwing pad and small practice corner beside the field's stair tower
      arc(w, '#c96a58', 0.8, [1307, 370], 3.5, 0, 6.2832); path(w, LINE, 0.06, [1355, 409], [1318, 372], [1400, 372]); arc(w, LINE, 0.06, [1318, 372], 58, 0, 0.62);
    smallGoal([1354, 403], [1377, 411], [0.31, -0.95]);
    for (const [a, b, d] of [[[1199, -371], [1191, -347], [-1, -0.3]], [[1137, -190], [1130, -168], [-1, -0.3]], [[1055, 58], [1047, 82], [-1, -0.3]], [[1044, 98], [1030, 144], [-1, -0.3]], [[1650, -220], [1641, -194], [-1, -0.3]]]) smallGoal(a, b, d);
    // Red and white benches along the west fence
    for (const [u, v, l] of [[1104, -367, 4.2], [1088, -320, 4.2], [1072, -273, 4.2], [1056, -222, 4.2], [1026, -135, 4.2], [1012, -90, 5], [998, -57, 4.2], [967, 42, 4.2], [928, 122, 4.2], [914, 158, 4.2]]) bench([u, v], l);
    for (const [u, v, l] of [[1700, -300, 1.8], [1682, -247, 3.6], [1529, 128, 1.8]]) bench([u, v], l);
  }
  function smallGoal(a, b, d) { // no colliders: these stand on the touchline
    const back = p => [p[0] + d[0] * 9, p[1] + d[1] * 9]; for (const p of [a, b]) { post(p, D, D + 1.8, '#f4f5f4', 0.05); rod(p, D + 1.8, back(p), D + 0.05, '#dfe3e2', 0.03); rod(p, D + 0.05, back(p), D + 0.05, '#dfe3e2', 0.03); } rod(a, D + 1.8, b, D + 1.8, '#f4f5f4', 0.05); rod(back(a), D + 0.05, back(b), D + 0.05, '#dfe3e2', 0.03);
  }
  function bench(p, l) { const d = [-0.31 * l * S / 2, 0.95 * l * S / 2], a = [p[0] - d[0], p[1] - d[1]], b = [p[0] + d[0], p[1] + d[1]]; B.beam(A(a), A(b), D + 0.4, D + 0.47, -0.22, 0.22, ORANGE); B.beam(A(a), A(b), D + 0.47, D + 0.5, -0.03, 0.03, '#f2f3f1'); along(a, b, 1.6, q => box(q, D, 0.4, 0.4, 0.08, '#f2f3f1')); collider.wall(A(a), A(b), 0.22); }

  function eastPlay() {
    const y = D + 0.03, w = D + 0.05;
    // Two badminton courts on a blue mat below a pale concrete platform
    const q = [[1718, -340], [1772, -323], [1736, -202], [1677, -222]], at = (s, t) => { const l = [q[0][0] + (q[3][0] - q[0][0]) * t, q[0][1] + (q[3][1] - q[0][1]) * t], r = [q[1][0] + (q[2][0] - q[1][0]) * t, q[1][1] + (q[2][1] - q[1][1]) * t]; return [l[0] + (r[0] - l[0]) * s, l[1] + (r[1] - l[1]) * s]; };
    for (const [t0, t1] of [[0.04, 0.48], [0.52, 0.96]]) { path(w, '#c4dcdd', 0.05, at(0.1, t0), at(0.9, t0), at(0.9, t1), at(0.1, t1), at(0.1, t0)); for (const k of [0.36, 0.64]) line(w, '#c4dcdd', 0.05, at(0.1, t0 + (t1 - t0) * k), at(0.9, t0 + (t1 - t0) * k)); line(w, '#c4dcdd', 0.05, at(0.5, t0), at(0.5, t1)); }
    const slab = orient([[1722, -375], [1767, -360], [1761, -333], [1713, -346]].map(A)); B.prism(slab, D, D + 0.35, '#c3bcb6'); collider.solid(slab);
    // Climbing dome of ropes over a blue pad
    const c = [1665, -106], ring = (r, k, o = 0) => [c[0] + r * S * Math.cos(k * 0.7854 + o), c[1] + r * S * Math.sin(k * 0.7854 + o)];
    flat(y, MAT, ...Array.from({ length: 8 }, (_, k) => ring(3.35, k, 0.39))); for (let k = 0; k < 8; k++) { const [a, b, m, n] = [ring(3, k), ring(3, k + 1), ring(2.1, k, 0.39), ring(2.1, k + 1, 0.39)], C = '#d7dedd'; rod(a, D + 0.05, m, D + 1.7, C, 0.04); rod(b, D + 0.05, m, D + 1.7, C, 0.04); rod(m, D + 1.7, n, D + 1.7, C, 0.04); rod(m, D + 1.7, c, D + 2.8, C, 0.04); rod(a, D + 0.08, b, D + 0.08, C, 0.04); } solid(c, 2.7);
    // Long play structure on its mat
    tower([1628, 13], D, 1.5, 1.7, true, '#2f6fc4'); tower([1621, 35], D, 1.4, 1.4, false, '#a9aeb0'); tower([1638, -16], D, 1.2, 1.4, false, '#2f6fc4'); tower([1613, 57], D, 1.3, 1.4, false, ORANGE); tower([1590, 72], D, 1.3, 1.5, false, '#2d3f66');
    for (const [a, b, h] of [[[1628, 13], [1638, -16], 1.5], [[1628, 13], [1621, 35], 1.5], [[1621, 35], [1613, 57], 1.4], [[1613, 57], [1590, 72], 1.4]]) { B.beam(A(a), A(b), D + h - 0.08, D + h, -0.35, 0.35, '#8d9294'); for (const s of [-0.35, 0.31]) B.beam(A(a), A(b), D + h + 0.75, D + h + 0.8, s, s + 0.04, '#d9dcda'); collider.wall(A(a), A(b), 0.4); }
    rod([1639, -18], D + 1.4, [1645, -40], D + 2, '#d9dcda', 0.12); post([1645, -40], D, D + 2, '#d9dcda', 0.08); solid([1645, -40], 0.2); slide([1642, -12], [1658, -4], D, 1.4, ORANGE); slide([1618, 60], [1634, 65], D, 1.4, ORANGE); slide([1588, 78], [1605, 96], D, 1.5, ORANGE);
    B.beam(A([1633, 16]), A([1656, 21]), D + 1.5, D + 1.6, -0.5, 0.5, '#5b6266'); post([1656, 21], D, D + 1.6, DARK, 0.08); solid([1656, 21], 0.2);
  }

  function hardCourts() {
    const y = D + 0.03, w = D + 0.05;
    // Tennis: 23.77 by 10.97 m
    { const o = [1295, -651], e = [0.9487, 0.3162], T = (x, z) => [o[0] + (e[0] * x - e[1] * z) * S, o[1] + (e[1] * x + e[0] * z) * S], L = 23.77, H = 10.97, l = (...p) => path(w, LINE, 0.06, ...p.map(k => T(...k)));
      flat(y, NAVY, T(0, 0), T(L, 0), T(L, H), T(0, H)); l([0, 0], [L, 0], [L, H], [0, H], [0, 0]); for (const z of [1.37, H - 1.37]) l([0, z], [L, z]); for (const x of [5.485, L - 5.485]) l([x, 1.37], [x, H - 1.37]); l([5.485, H / 2], [L - 5.485, H / 2]);
      const a = T(L / 2, -0.9), b = T(L / 2, H + 0.9); B.beam(A(a), A(b), D + 0.05, D + 0.95, -0.02, 0.02, '#26323a'); B.beam(A(a), A(b), D + 0.95, D + 1.02, -0.04, 0.04, '#ffffff'); for (const p of [a, b]) post(p, D, D + 1.07, DARK, 0.05); collider.wall(A(a), A(b)); }
    // Basketball: half court with the hoop at the east end
    { const o = [1522, -470], e = [0.9553, 0.2955], T = (x, z) => [o[0] + (e[0] * x + 0.314 * z) * S, o[1] + (e[1] * x - 0.95 * z) * S], L = 13.9, H = 15, l = (...p) => path(w, LINE, 0.06, ...p.map(k => T(...k))), curve = (x, z, r, a0, a1) => l(...Array.from({ length: 17 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 16; return [x + r * Math.cos(a), z + r * Math.sin(a)]; }));
      flat(y, NAVY, T(0, 0), T(L, 0), T(L, H), T(0, H)); l([0, 0], [L, 0], [L, H], [0, H], [0, 0]); l([L, 5.2], [L - 5.7, 5.2], [L - 5.7, 9.8], [L, 9.8]); curve(L - 5.7, 7.5, 1.8, Math.PI / 2, Math.PI * 1.5); curve(0, 7.5, 1.8, -Math.PI / 2, Math.PI / 2); curve(L - 1.575, 7.5, 1.3, 0.3, 5.98); curve(L - 1.575, 7.5, 6.6, Math.PI / 2 + 0.08, Math.PI * 1.5 - 0.08); l([L, 0.93], [L - 2.1, 0.93]); l([L, 14.07], [L - 2.1, 14.07]);
      hoop(T(L + 1.2, 7.5), T(L - 1.575, 7.5), D); }
  }

  /** Painted bays, read off the aerial. The yellow lettering is too blurred to read there, so its wording is a guess. */
  function busCourt() {
    const y = P + 0.095, m = q => [1306 + q[0] * S, 785 + q[1] * S], paint = (col, w, ...p) => path(y, col, w, ...p.map(m)), W = '#d9d8d2', Y = '#d9a03c';
    paint(W, 0.16, [0.8, 10.6], [-0.8, 15.2], [-1.8, 18.7]); paint(W, 0.16, [-0.8, 15.2], [11.2, 19.2], [9.2, 25.6], [7.4, 25]); paint(W, 0.16, [-1.8, 18.7], [10.1, 22.4]);
    paint(W, 0.16, [6.4, 27], [8.5, 27.5], [6.6, 33.7], [4.4, 33]); paint(W, 0.16, [5.5, 30], [7.5, 30.7]);
    paint(W, 0.16, [-6.2, 31.7], [5.9, 35.9], [4.9, 38.8], [-7.1, 36], [-7.6, 34.9], [-6.2, 31.7]); paint(W, 0.12, [-7.5, 34.9], [5.2, 38]);
    paint(W, 0.14, [-7.8, 36.3], [5, 39.8], [20.3, 45.4]);
    paint(Y, 0.16, [11.6, 28], [15.4, 29], [11.5, 41.3], [7.6, 40], [11.6, 28]);
    const t = sign(['통학버스 전용'], { w: 10.4, h: 1.9, color: Y, weight: 700, px: 48 }); t.rotation.set(-Math.PI / 2, 0, 1.262); t.position.set(11.5, y + 0.005, 34.6); t.updateMatrix(); t.matrixAutoUpdate = false; scene.add(t);
  }

  function yard() {
    const h = terrain.heightAt, xs = YARD.map(q => q[0]), zs = YARD.map(q => q[1]), N = 2; // 2 m cells, as in the terrain mesh
    for (let x = Math.floor(Math.min(...xs) / N) * N; x < Math.max(...xs); x += N) for (let z = Math.floor(Math.min(...zs) / N) * N; z < Math.max(...zs); z += N) {
      const c = [[[x, z], [-1, 0]], [[x + N, z], [1, 0]], [[x, z], [0, -1]], [[x, z + N], [0, 1]]].reduce((r, [o, d]) => (r.length > 2 ? clip(r, o, d) : r), orient(YARD)); if (c.length > 2) F.flat(c, q => h(...q) + 0.12, x < 32 ? '#8a7f6b' : '#5d6063');
    }
    // A long lean-to along the wall, stepped down the slope, and a small steel hut
    for (const [x, z, l, w, up, rot] of [[-5.3, -193, 5.2, 3.4, 2.5, 0.325], [-0.4, -191.4, 5.2, 3.4, 2.5, 0.325], [4.5, -189.8, 5.2, 3.4, 2.5, 0.325], [18, -193, 3, 7.6, 2.5, 0.2]]) {
      const c = Math.cos(rot), s = Math.sin(rot), p = orient([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + (i * l * c - j * w * s) / 2, z + (i * l * s + j * w * c) / 2])), g = p.map(q => h(...q)), top = Math.max(...g) + up;
      B.prism(p, Math.min(...g) - 0.4, top, '#8f989a', { top: '#c9cdcd' }); p.forEach((a, i) => B.beam(a, p[(i + 1) % 4], top - 0.08, top + 0.1, -0.2, 0.2, '#b9bebf')); collider.solid(p);
    }
  }

  function roofs() {
    const { upper, roof } = layout, ring = pts => orient(pts.map(A));
    const edge = { 'elementary-south': TERRA, high: TERRA, middle: TERRA, 'elementary-north': WHITE, cafeteria: WHITE, 'athletic-auditorium': WHITE };
    for (const [id, r] of Object.entries(upper)) r.forEach((a, i) => { const b = r[(i + 1) % r.length], y = roof[id], gold = id === 'athletic-auditorium' && (a[1] + b[1]) / 2 < -45; B.beam(a, b, y - 0.02, y + 0.6, -0.55, 0.06, gold ? '#dcb765' : edge[id]); });
    // Grass beds with a pale rim: centre, then metres along and across the block
    const bed = (y, pts) => { const p = ring(pts); p.forEach((a, i) => B.beam(a, p[(i + 1) % p.length], y, y + 0.35, 0, 0.3, WHITE)); F.flat(p, y + 0.28, BED); };
    const slab = ([u, v], l, w) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [u + (i * l * 0.9495 - j * w * 0.3137) * S / 2, v + (i * l * 0.3137 + j * w * 0.9495) * S / 2]);
    for (const [id, l, w, spots] of BEDS) for (const c of spots) bed(roof[id], slab(c, l, w));
    bed(roof.cafeteria, TRIANGLE_BED); B.beam(A([1449, 740]), A([1402, 892]), roof.cafeteria, roof.cafeteria + 0.9, -0.4, 0.4, WHITE);
    // Penthouses, the height taken from their shadows
    for (const [id, pts] of Object.entries(PENTHOUSES)) {
      const p = ring(pts), y = roof[id]; B.prism(p, y, y + 3.2, edge[id], { top: '#cfcdc6' }); p.forEach((a, i) => B.beam(a, p[(i + 1) % p.length], y + 3.2, y + 3.5, -0.3, 0.04, edge[id]));
    }
    B.prism(ring([[1205, 682], [1235, 690], [1222, 718], [1195, 708]]), roof.cafeteria, roof.cafeteria + 1.6, '#c4ced1');
    // Condensers, one row per line of the picture
    const units = (id, a, b, size = 1) => { const y = roof[id], r = Math.atan2(b[1] - a[1], b[0] - a[0]); B.beam(A(a), A(b), y, y + 0.14, -0.5, 0.5, '#9ba0a0'); along(a, b, 1.3 * size, p => { box(p, y + 0.14, 1.02 * size, 1.45, 0.8, '#d9dcda', '#c4c8c7', r); const [x, z] = A(p); B.cyl(x, z, y + 1.59, y + 1.65, 0.33, 0.33, 7, '#8d9496', '#4c5356'); }); };
    for (const [id, ...rows] of UNITS) for (const [a, b, size] of rows) units(id, a, b, size);
  }
}
