// The blossom wall on the bus-court side of elementary-north: some 13,000 small tiles in level courses. The picture lies only in how
// they hang: flat grey ones draw trunks and boughs, pale ones the field, and white ones, tipped out over the course below, the blossom.
import * as THREE from 'three';
import { rng } from './geo.js';
import { PLAZA } from './layout.js';
import { Builder, surface, tint } from './mesh.js';

const FOOT = PLAZA + 1.15, TW = 0.1, TH = 0.2, ROWS = 53, DARK = '#2b2f31';
// The wall faces north and only ever gets blue sky light here, so its whites are lifted and warmed to look as white as the photo's.
const LIFT = [3.3, 3, 2.55];
/** Top of the wall; the block behind it is a little lower. */
export const WALL_TOP = FOOT + ROWS * TH + 0.15;
surface('panel', '#fbfaf6');
const WHITE = tint('#fbfaf6', 1); WHITE.forEach((v, i) => { WHITE[i] = v * LIFT[i] * 0.7; });

/** Boughs by eye: half width in metres, then points [metres from the east corner, metres above the plinth]. Those past 20 m are invented. */
export const BOUGHS = [
  [0.34, [9.7, 0.5], [8.4, 2.5], [7.3, 4.3]], [0.16, [7.3, 4.3], [6.4, 5.3], [5.7, 6.4]], [0.1, [10, 1.2], [8.7, 3.4], [8.3, 4], [9, 6.4]],
  [0.21, [10.9, 0.9], [10.7, 3.4], [10.6, 5], [10.1, 6.9]], [0.14, [10.6, 3], [9.4, 4.6], [8.7, 5.3], [7.7, 5.4]], [0.1, [11, 2], [11.6, 4], [12.1, 5.4]], [0.1, [10.8, 4.1], [12.3, 4.2], [12.9, 3.9]],
  [0.2, [13.4, 0], [13.2, 3.9], [13.3, 5.4], [13, 7], [13.7, 8.5], [14.7, 10.6]], [0.18, [12.2, 2], [13.1, 4]], [0.16, [14.3, 0], [13.8, 1.3], [13.2, 3.4]], [0.17, [13.3, 4], [14.4, 5.3], [15.2, 6.3], [15.5, 7.3]], [0.1, [13.1, 4.9], [12.3, 5.6], [11.2, 5.6]], [0.1, [12.1, 5.9], [12.8, 7.1]],
  [0.24, [14.8, 0], [15.2, 3], [15.3, 5.2]], [0.24, [0, 8.2], [0.8, 7.5], [2.9, 6.1]], [0.17, [0.1, 10.6], [0.7, 8.4], [0.9, 7.3]], [0.11, [2.9, 6.1], [2.8, 8.2], [2.5, 10.2]], [0.11, [2.9, 6.1], [3.3, 4.4], [4.6, 2.6]],
  [0.26, [4, 10.6], [4.5, 9.2], [5.3, 8]], [0.12, [5.3, 8], [6.3, 7.2]], [0.32, [8.4, 10.6], [8, 9.2], [7.9, 7.3]], [0.28, [12.4, 10.6], [12.2, 9]], [0.13, [4.5, 5.4], [5.4, 4.4]], [0.09, [1, 4.6], [2.6, 4.3], [4, 4.5]], [0.09, [1.4, 5.9], [2.9, 6.1]],
  [0.13, [16.3, 2.3], [16.9, 3.8]], [0.14, [17.7, 2.3], [19.2, 3.9]], [0.16, [17.7, 9.4], [18.4, 10.6]], [0.1, [18.4, 6], [19.4, 7.3]], [0.1, [20.3, 9.3], [21.3, 10.6]],
  [0.2, [22.8, 0], [23, 4], [22.5, 7], [23.2, 10.6]], [0.15, [23, 4], [22.7, 6.6]], [0.17, [27.6, 0.8], [26.6, 5], [27.5, 9], [27.3, 10.6]], [0.12, [26.7, 4.6], [25.6, 7], [25.4, 9.6]],
];
/** Windows [from, to, foot, height] in the same metres. */
export const WINDOWS = [0.4, 4, 7.4].flatMap(h => [[15.6, 22.2, h, 1.6], [23.6, 25, h, 1.6]]);

export function buildBlossom({ scene, layout, mats }) {
  const ring = layout.upper['elementary-north'], i = ring.findIndex((a, k) => { const b = ring[(k + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 25 && l < 30 && Math.max(a[0], b[0]) > 12; });
  const W = ring[i], E = ring[(i + 1) % ring.length], L = Math.hypot(E[0] - W[0], E[1] - W[1]), at = s => [E[0] + ((W[0] - E[0]) * s) / L, E[1] + ((W[1] - E[1]) * s) / L];
  const B = new Builder(), G = new Builder(), R = rng(31), bar = (s0, s1, y0, y1, o0, o1, col) => B.beam(at(s1), at(s0), y0, y1, o0, o1, col);
  const top = FOOT + ROWS * TH, T0 = 0.18, cols = Math.floor((L - 2 * T0) / TW);

  // Backing sheet, plinth, frame and the deep white window surrounds
  const strips = [[0, 15.6], [22.2, 23.6], [25, L]]; for (const [a, b] of strips) bar(a, b, FOOT, top, 0, 0.42, '#5d5b5a');
  for (const [a, b] of [[15.6, 22.2], [23.6, 25]]) { let y = 0; for (const [, , h, t] of WINDOWS.filter(w => w[0] === a)) { bar(a, b, FOOT + y, FOOT + h, 0, 0.42, '#5d5b5a'); y = h + t; } bar(a, b, FOOT + y, top, 0, 0.42, '#5d5b5a'); }
  bar(0, L, PLAZA, FOOT, 0, 0.56, WHITE); bar(-0.02, L + 0.02, top, WALL_TOP, -0.3, 0.62, WHITE); bar(-0.02, T0, FOOT, top, -0.3, 0.62, WHITE); bar(L - T0, L + 0.02, FOOT, top, -0.3, 0.62, WHITE);
  for (const [a, b, h, t] of WINDOWS) {
    const y = FOOT + h, n = Math.round((b - a) / 1.1), w = (b - a) / n;
    for (let k = 0; k < n; k++) { G.pane(at(a + (k + 1) * w), at(a + k * w), y, y + t, 0.05, '#2c6663', 700 + k + Math.round(a + h * 7), [k * w, (k + 1) * w, 0.25, 0.75]); if (k) bar(a + k * w - 0.03, a + k * w + 0.03, y, y + t, 0.02, 0.13, DARK); }
    bar(a, b, y + 0.45, y + 0.51, 0.02, 0.12, DARK); for (const v of [y - 0.09, y + t]) bar(a - 0.09, b + 0.09, v, v + 0.09, 0, 0.62, WHITE); for (const v of [a - 0.09, b]) bar(v, v + 0.09, y, y + t, 0, 0.62, WHITE);
  }

  // Boughs as segments, each throwing off a few twigs
  const seg = [], turn = rng(7);
  for (const [w, ...p] of BOUGHS) for (let k = 1; k < p.length; k++) {
    const [a, b] = [p[k - 1], p[k]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push([...a, ...b, w]);
    for (let d = 0.5; d < l; d += 0.75) { const q = [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l], side = turn() < 0.5 ? -1 : 1, t = Math.atan2(b[0] - a[0], Math.abs(b[1] - a[1])) + side * (0.5 + turn() * 0.6), m = 0.6 + turn() * 1.3; if (q[1] > 1.2) seg.push([...q, q[0] + Math.sin(t) * m, q[1] + Math.cos(t) * m, 0.055]); }
  }
  const onBough = (s, h) => seg.some(([x0, y0, x1, y1, w]) => { const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((s - x0) * dx + (h - y0) * dy) / (dx * dx + dy * dy))); return Math.hypot(s - x0 - dx * t, h - y0 - dy * t) < w; });
  const clump = (s, h) => (Math.sin(s * 1.9 + h * 0.9) + Math.sin(s * 0.8 - h * 2.1 + 2) + Math.sin(s * 3.1 + h * 2.7 + 4) * 0.7) / 2.7;

  const list = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0, run = 0, kind = 1; c < cols; c++) {
    const s = T0 + (c + 0.5) * TW, h = r * TH + TH / 2, right = Math.min(1, s / 16);
    // Neighbours along a course hang alike, so blossom comes in short dashes. The lowest courses are all alike.
    if (run-- <= 0) { const k = clump(s, h), v = R(); run = Math.floor(R() * 5); kind = h < 1.2 ? 1 : v < 0.56 - right * 0.2 + k * 0.3 ? 2 : v > 0.97 - right * 0.16 + k * 0.1 ? 0 : 1; }
    if (WINDOWS.some(w => s > w[0] - 0.12 && s < w[1] + 0.12 && h > w[2] - 0.14 && h < w[2] + w[3] + 0.14)) continue;
    list.push([s, FOOT + (r + 1) * TH, onBough(s, h) && R() > 0.05 ? 0 : kind]);
  }
  // One tile: its face and the dark lower edge
  const T = new Builder(), w = TW * 0.46, h = -TH * 0.86; T.quad([-w, h, 0], [w, h, 0], [w, 0, 0], [-w, 0, 0], '#ffffff'); T.quad([-w, h, -0.05], [w, h, -0.05], [w, h, 0], [-w, h, 0], '#3a3837');
  const TONE = [['#b1abaa', 0.03], ['#e6e1de', 0.1], ['#f8f1e8', 0.42]].map(([c, lean]) => [new THREE.Color(c).multiply(new THREE.Color(...LIFT)), lean]);
  const m = new THREE.InstancedMesh(T.geometry(), mats.plain, list.length), M = new THREE.Matrix4(), C = new THREE.Color(), X = new THREE.Vector3((W[0] - E[0]) / L, 0, (W[1] - E[1]) / L), N = new THREE.Vector3(-X.z, 0, X.x), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const [cx, cz] = ring.reduce((q, p) => [q[0] + p[0] / ring.length, q[1] + p[1] / ring.length], [0, 0]); if ((E[0] - cx) * N.x + (E[1] - cz) * N.z < 0) N.negate(); X.crossVectors(new THREE.Vector3(0, 1, 0), N);
  list.forEach(([s, y, k], j) => {
    const [col, lean] = TONE[k], a = lean * (0.85 + R() * 0.3), p = at(s), cos = Math.cos(a), sin = Math.sin(a);
    Y.set(-N.x * sin, cos, -N.z * sin); Z.set(N.x * cos, sin, N.z * cos); m.setMatrixAt(j, M.makeBasis(X, Y, Z).setPosition(p[0] + N.x * 0.45, y, p[1] + N.z * 0.45));
    m.setColorAt(j, C.copy(col).multiplyScalar(0.94 + R() * 0.1));
  });
  m.receiveShadow = true; m.matrixAutoUpdate = false; m.computeBoundingSphere();
  scene.add(B.mesh(mats.solid), G.mesh(mats.glass, false), m);
}
