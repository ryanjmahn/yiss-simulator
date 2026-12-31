// Auditorium. Seen in pictures: seats, walls, balcony, ceiling, stage. Guessed: sizes and seats per side row. The balcony is only to look at.
import * as THREE from 'three';
import { Builder } from '../mesh.js';
import { paint } from './material.js';
import { AUDITORIUM as A, rake } from './plan.js';
import { DARK, LAMP, STEEL, WHITE, block, closedDoor, downlight, pipe, rect } from './parts.js';

const SAND = paint('#cdb498', 'sandPanel'), DADO = paint('#9f8a84'), PALE = paint('#d9cfc2'), CARPET = paint('#7e787b', 'speckle'), TIMBER = paint('#a8693f', 'oak'), FRONT = paint('#c98f6a', 'oak'), STAGE = paint('#b98a55', 'maple'), CEIL = paint('#efe9e0'), SOFFIT = paint('#8a5a44'), ARCH = paint('#4a1f1a'), BLACK = paint('#100f12'), CRIMSON = paint('#8e1730'), SCREEN = paint('#dcd6cc'), EXIT = paint('#39d07c', 'lamp'), GLOW = paint('#ffe9c4', 'lamp');
export const auditoriumLight = { lamps: [-2.4, 10, 3.55, 2.6], lampAt: [7, 0.1, -19], front: [-1, 0, 1], day: 0 };

export function buildAuditorium(B, G, low, scene, mat) {
  const { x0: W, z1: S, stage: Y, low: Y0, lip, arch: R, balcony: K } = A, mid = W / 2, top = 7.9;
  // Floor: the slope is drawn in strips so that it follows rake() exactly.
  const cuts = [lip, A.first - 1, A.first - 1 + A.rows * A.pitch, S]; for (let i = 0; i < 3; i++) B.flat(rect(W, cuts[i], 0, cuts[i + 1]), q => A.low * (1 - Math.min(1, Math.max(0, (q[1] - cuts[1]) / (cuts[2] - cuts[1])))), CARPET);
  B.flat(rect(W, 0, 0, lip), Y, STAGE); block(B, W, 0, Y0, Y, lip - 0.05, lip, FRONT, STAGE); block(B, W, 0, Y - 0.05, Y + 0.004, lip - 0.12, lip + 0.02, paint('#8a5a34'));
  const s = A.stairs; for (const [a, b] of [[W, W + s.w], [-s.w, 0]]) for (let k = 0; k < s.n; k++) block(B, a, b, Y0, Y + (Y0 - Y) * (k + 1) / (s.n + 1), lip + k * s.tread, lip + (k + 1) * s.tread, FRONT, STAGE);

  // --- Stage house: black drapes, a lit back screen, crimson curtains, dark red arch ---
  B.flat(rect(W, 0, 0, R.z), R.top + 1.2, BLACK, true); block(B, W, 0, Y, R.top + 1.2, -0.1, 0.05, BLACK); for (const [a, b] of [[W, W + 0.05], [-0.05, 0]]) block(B, a, b, Y, R.top + 1.2, 0, 7.2, BLACK);
  const cy0 = Y + 0.05, cy1 = R.top + 0.4, n = 36, stops = [[0, '#ff3fc4'], [0.22, '#b44dff'], [0.5, '#8f8cff'], [0.75, '#4a35f0'], [1, '#2513a8']].map(([t, c]) => [t, new THREE.Color(c)]);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, j = Math.max(1, stops.findIndex(q => q[0] >= t)), [a, b] = [stops[j - 1], stops[j]], c = a[1].clone().lerp(b[1], (t - a[0]) / (b[0] - a[0])); block(B, W + 3, -3, cy0 + (cy1 - cy0) * i / n, cy0 + (cy1 - cy0) * (i + 1) / n, 0.9, 0.95, paint(`#${c.getHexString()}`, 'lamp', 0.42)); }
  const drape = (x0, x1, z, y0, y1, col) => { for (let x = x0; x < x1 - 0.01; x += 0.16) B.cyl(x + 0.08, z, y0, y1, 0.1, 0.1, 7, col); };
  for (const [i, z] of [1.6, 3.4, 5.2].entries()) { const w = 2.9 - i * 0.25; drape(W + 0.2, W + 0.2 + w, z, Y, cy1 + 0.3, BLACK); drape(-0.2 - w, -0.2, z, Y, cy1 + 0.3, BLACK); block(B, W, 0, R.top - 0.1 + i * 0.05, R.top + 1.2, z - 0.06, z + 0.06, BLACK); }
  drape(R.x0 - 0.1, R.x0 + 1.4, 6.8, Y, R.top + 0.2, CRIMSON); drape(R.x1 - 1.4, R.x1 + 0.1, 6.8, Y, R.top + 0.2, CRIMSON);
  for (const [a, b] of [[W, R.x0], [R.x1, 0]]) block(B, a, b, Y, top + 0.4, 7.2, R.z, ARCH);
  block(B, R.x0, R.x1, R.top, R.top + 0.75, 7.15, R.z + 0.04, FRONT); block(B, R.x0, R.x1, R.top + 0.75, top + 0.4, 7.2, R.z, CEIL);
  for (const x of [W + 1.25, -1.25]) { block(B, x - 0.5, x + 0.5, Y, Y + 2.1, R.z, R.z + 0.04, paint('#5c5a5c')); block(B, x - 0.2, x + 0.2, Y + 2.25, Y + 2.42, R.z, R.z + 0.06, EXIT); }

  // --- Side walls: speckled panels over a plain dado that follows the slope, white angled reflectors, speakers, lamp frames ---
  for (const [x, d] of [[W, 1], [0, -1]]) {
    const at = (a, b) => [Math.min(x + d * a, x + d * b), Math.max(x + d * a, x + d * b)], f = z => rake(mid, z);
    block(B, ...at(-0.2, 0), Y0, top + 0.4, R.z, S, SAND);
    for (const [z0, z1] of [[lip, A.first - 1], [A.first - 1, cuts[2]], [cuts[2], S]]) { const p = d > 0 ? [[x, z1], [x, z0]] : [[x, z0], [x, z1]], h = p.map(q => f(q[1])); B.beam(...p, h, h.map(v => v + 1.2), -0.04, 0.04, DADO); B.beam(...p, h.map(v => v + 1.2), h.map(v => v + 1.27), -0.07, 0.07, PALE); }
    const wedge = (z, w, y0, y1) => { const ring = d > 0 ? [[x, z], [x + 0.06, z], [x + 0.5, z + w], [x, z + w]] : [[x, z], [x, z + w], [x - 0.5, z + w], [x - 0.06, z]]; const [a, b, c, e] = ring; for (const [p, q] of [[a, b], [b, c], [c, e]]) B.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], SCREEN), B.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], SCREEN); B.flat(ring, y0, SCREEN, true); B.flat(ring, y1, SCREEN); };
    for (let i = 0; i < 4; i++) wedge(12 + i * 0.95, 0.95, 2.1 + i * 0.12, 4.6 + i * 0.12); for (let i = 0; i < 3; i++) wedge(18 + i * 0.85, 0.85, 3.3 + i * 0.12, 5.4 + i * 0.12);
    for (const z of [11.2, 17, 21.4]) block(B, ...at(0.02, 0.32), 1.6, 2.2, z - 0.2, z + 0.2, DARK);
    for (const y of [3.4, 4.6]) { pipe(B, 'z', 8.4, 11, y, x + d * 0.6, 0.035, DARK, 8); for (const z of [8.7, 9.5, 10.3]) pipe(B, 'z', z, z + 0.4, y - 0.25, x + d * 0.6, 0.12, DARK, 10); } for (const z of [8.5, 10.9]) block(B, ...at(0.57, 0.63), 2.4, 4.7, z - 0.03, z + 0.03, DARK);
  }

  // --- Back wall, under and over the balcony ---
  block(B, W, 0, 0, top, S, S + 0.2, TIMBER);
  for (const x of [A.door, W - A.door]) { closedDoor(B, 'z', S, x, -1, { leaf: paint('#cfe6ee', 'plain') }); block(B, x - 0.2, x + 0.2, 2.35, 2.52, S - 0.06, S, EXIT); }
  block(B, mid - 1.9, mid + 1.9, 1.15, 2.45, S - 0.08, S, WHITE); for (const [a, b] of [[-1.8, -1.1], [-1, 1], [1.1, 1.8]]) block(B, mid + a, mid + b, 1.25, 2.35, S - 0.09, S, BLACK);
  block(B, mid - 3.6, mid - 2.7, 0, 2.05, S - 0.05, S, paint('#5c5a5c'));
  // Balcony: leaning timber front, glass rail on thin black posts, screen and projector at the middle
  const F = 3.7, zb = K.z; B.flat(rect(W, zb, 0, S), K.under, SOFFIT, true);
  B.quad([0, K.under, zb], [W, K.under, zb], [W, F, zb - 0.5], [0, F, zb - 0.5], FRONT); block(B, W, 0, F - 0.02, F + 0.04, zb - 0.52, zb - 0.3, PALE); B.flat(rect(W, zb - 0.4, 0, zb + 1.4), F - 0.05, CARPET);
  for (let x = W + 0.2; x < 0; x += 1.3) block(B, x - 0.015, x + 0.015, F, F + 0.8, zb - 0.38, zb - 0.35, DARK); block(B, W, 0, F + 0.78, F + 0.82, zb - 0.39, zb - 0.34, DARK); block(B, W, 0, F + 0.4, F + 0.42, zb - 0.38, zb - 0.35, DARK);
  block(B, mid - 0.75, mid + 0.75, 2.2, 3.05, zb - 0.62, zb - 0.54, BLACK); block(B, mid - 0.25, mid + 0.25, 1.9, 2.15, zb - 0.5, zb - 0.1, DARK);
  for (let i = 0; i < 3; i++) block(B, W, 0, K.under + 0.02, F - 0.05 + (i + 1) * 0.35, zb + 1.4 + i * 0.95, S, CARPET);
  for (const [a, b] of [[W, W + 3], [-3, 0]]) block(B, a, b, F + 1, top - 0.6, S - 0.06, S, BLACK);
  for (let x = W + 1.8; x < 0; x += 3.08) { downlight(B, x, K.under, zb + 1.6); downlight(B, x, K.under, zb + 4.6); }

  // --- Ceiling: white steps that bow towards the back, light slots between them, a bar of black spotlights ---
  const bow = (z, x) => Math.min(S, z + 1.3 * (1 - ((x - mid) / mid) ** 2)), xs = Array.from({ length: 21 }, (_, i) => W - W * i / 20), steps = [[R.z, 7.9], [11.4, 7.6], [15, 7.3], [18.6, 7.05], [22.4, 6.8]];
  steps.forEach(([z, y], i) => {
    const next = steps[i + 1], a = xs.map(x => [x, i ? bow(z, x) : z]), b = xs.map(x => [x, next ? bow(next[0], x) : S]);
    for (let k = 0; k < 20; k++) {
      B.flat([a[k], a[k + 1], b[k + 1], b[k]], y, CEIL, true);
      if (next) { const [p, q] = [b[k], b[k + 1]]; for (const [y0, y1, col] of [[next[1], y - 0.1, CEIL], [y - 0.1, y - 0.02, GLOW]]) { B.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], col); B.quad([q[0], y0, q[1]], [p[0], y0, p[1]], [p[0], y1, p[1]], [q[0], y1, q[1]], col); } }
    }
    for (let k = 1; k < 20; k += 3) downlight(B, xs[k], y, a[k][1] + 1.7, 0.1);
  });
  pipe(B, 'x', W + 2.5, -2.5, 6.9, 11.6, 0.04, DARK, 8); for (let i = 0; i < 15; i++) { const x = W + 3 + i * 0.93; pipe(B, 'z', 11.35, 11.8, 6.7, x, 0.11, DARK, 10); block(B, x - 0.015, x + 0.015, 6.7, 7.6, 11.58, 11.61, DARK); }

  // --- Seats: crimson, black shells, timber arms ---
  const T = new Builder(), RED = paint('#a81d3c'), SHELL = paint('#17151a'), ARM = paint('#8a3a22');
  block(T, -0.23, 0.23, 0.4, 0.5, -0.3, 0.12, SHELL, RED); block(T, -0.24, 0.24, 0.4, 0.5, -0.31, -0.29, RED); T.quad([-0.24, 0.5, 0.1], [0.24, 0.5, 0.1], [0.23, 0.98, 0.2], [-0.23, 0.98, 0.2], RED); T.quad([0.24, 0.5, 0.1], [-0.24, 0.5, 0.1], [-0.23, 0.98, 0.2], [0.23, 0.98, 0.2], RED);
  T.beam([-0.24, 0.245], [0.24, 0.245], 0.3, 0.97, -0.025, 0.025, SHELL); block(T, -0.23, 0.23, 0.97, 1, 0.19, 0.275, RED);
  for (const q of [-0.28, 0.26]) { block(T, q, q + 0.03, 0, 0.6, -0.1, 0.16, SHELL); block(T, q - 0.01, q + 0.04, 0.6, 0.64, -0.24, 0.16, ARM); }
  const spots = [], one = new THREE.Object3D(), seat = (x, y, z, r = 0) => { one.position.set(x, y, z); one.rotation.y = r; one.updateMatrix(); spots.push(one.matrix.clone()); };
  for (let r = 0; r < A.rows; r++) {
    const z = A.first + r * A.pitch, y = rake(mid, z);
    for (let i = 0; i < A.middle; i++) seat(mid + (i - (A.middle - 1) / 2) * A.seat, y, z);
    for (const d of [-1, 1]) for (let i = 0; i < A.side; i++) { const o = (i + 0.5) * A.seat; seat(mid + d * (A.aisle + o * Math.cos(A.turn)), y, z - o * Math.sin(A.turn), d * A.turn); }
  }
  for (let r = 0; r < 3; r++) for (const d of [-1, 1]) for (let i = 0; i < 12; i++) seat(mid + d * (0.95 + i * A.seat), F - 0.05 + (r + 1) * 0.35, zb + 1.9 + r * 0.95);
  const m = new THREE.InstancedMesh(T.geometry(), mat, spots.length); spots.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; scene.add(m);

  // Colour spilling from the back screen, and warm light on the front of the stage
  for (const [x, y, z, col, power, reach] of [[mid - 4, 2.6, 2.6, '#a23bff', 26, 11], [mid + 4, 2.6, 2.6, '#ff3fb0', 26, 11], [mid, 5.6, 10, '#ffd9a8', 24, 13]]) { const l = new THREE.PointLight(col, power, reach); l.position.set(x, y, z); scene.add(l); }
}
