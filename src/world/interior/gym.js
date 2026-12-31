// Main gym, under the field. Seen in pictures: floor, markings, stand, walls, ceiling, hoops. Guessed: overall size.
import * as THREE from 'three';
import { paint } from './material.js';
import { GYM as M } from './plan.js';
import { CHROME, DARK, DIM, LAMP, STEEL, WHITE, block, closedDoor, glazing, pipe, rect } from './parts.js';
import { put } from './athletics.js';

const MAPLE = paint('#dcc394', 'maple'), BLUE = paint('#233288', 'gloss'), NAVY = paint('#1d2a5c', 'gloss'), RED = paint('#c0283a', 'gloss'), YELLOW = paint('#e0b23a', 'gloss'), PAD = paint('#ffffff', 'gloss');
const RIB = paint('#c6c6c1', 'ribbed'), FABRIC = paint('#93a1b5', 'fabric'), COLUMN = paint('#c9c2b4'), ROOF = paint('#23272e'), BEAM = paint('#3c587f'), DUCT = paint('#dfcfc1', 'duct'), SKIRT = paint('#b98f5e'), RSEAT = paint('#b8283a'), NSEAT = paint('#232c52'), RIM = paint('#e0562b'), BPAD = paint('#2f62c4');
export const gymLight = { lamps: [-2.9, 2.4, 5.64, 4.8], lampAt: [8.2, 0.24, -34], front: [-1, 0, 1], day: 0 };

export function buildGym(B, G, low, scene) {
  const { x0: W, z1: S, ceiling: H, court: C, stand: T } = M, L = C.l / 2, D = C.w / 2;
  // --- Floor and markings: thin sheets, each a little above the last ---
  B.flat(rect(W, 0, 0, S), 0, MAPLE);
  let y = 0.003;
  const box = (x0, z0, x1, z1, col) => B.flat(rect(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)), y, col);
  const line = (x0, z0, x1, z1, col, w = 0.05) => box(x0 - w / 2, z0 - w / 2, x1 + w / 2, z1 + w / 2, col);
  const frame = (x0, z0, x1, z1, col, w = 0.05) => { line(x0, z0, x1, z0, col, w); line(x0, z1, x1, z1, col, w); line(x0, z0, x0, z1, col, w); line(x1, z0, x1, z1, col, w); };
  const arc = (x, z, r, a, b, col, w = 0.05) => { const n = Math.max(6, Math.round(Math.abs(b - a) * 10)), P = (i, q) => { const t = a + (b - a) * i / n; return [x + Math.cos(t) * q, z + Math.sin(t) * q]; }; for (let i = 0; i < n; i++) B.flat([P(i, r - w / 2), P(i, r + w / 2), P(i + 1, r + w / 2), P(i + 1, r - w / 2)], y, col); };
  const disc = (x, z, r, col) => B.flat(Array.from({ length: 48 }, (_, i) => [x + Math.cos(i / 48 * 6.2832) * r, z + Math.sin(i / 48 * 6.2832) * r]), y, col);
  const X = C.x, Z = C.z, [n0, n1] = [T.z + 0.15, S - 0.35];
  // Border: blue all round, wider at the ends, then the keys.
  box(X - L - 1.4, n0, X - L, n1, BLUE); box(X + L, n0, X + L + 1.4, n1, BLUE); box(X - L, n0, X + L, Z - D, BLUE); box(X - L, Z + D, X + L, Z + D + 1, BLUE);
  for (const s of [-1, 1]) box(X + s * L, Z - 2.45, X + s * (L - 5.8), Z + 2.45, BLUE);
  y = 0.006; // volleyball in red, cross courts in yellow
  frame(X - 9, Z - 4.5, X + 9, Z + 4.5, RED); for (const s of [-1, 1]) line(X + s * 3, Z - 4.5, X + s * 3, Z + 4.5, RED);
  for (const s of [-1, 1]) { frame(X + s * 7 - 4.6, Z - D + 0.4, X + s * 7 + 4.6, Z + D - 0.4, YELLOW); arc(X + s * 7, Z, 1.8, 0, 6.2832, YELLOW); }
  y = 0.009;
  frame(X - L, Z - D, X + L, Z + D, PAD, 0.06); line(X, Z - D, X, Z + D, NAVY);
  for (const s of [-1, 1]) {
    const e = X + s * L, m = s < 0 ? 0 : Math.PI, hoop = e - s * 1.575;
    line(Math.min(e - s * 5.8, e - s * 5.8), Z - 2.45, e - s * 5.8, Z + 2.45, PAD); for (const q of [-2.45, 2.45]) line(Math.min(e, e - s * 5.8), Z + q, Math.max(e, e - s * 5.8), Z + q, PAD);
    arc(e - s * 5.8, Z, 1.8, m - 1.5708, m + 1.5708, NAVY); const a = Math.acos(1.42 / 6.75); arc(hoop, Z, 6.75, m - a - 0.0, m + a, NAVY);
    for (const q of [-6.6, 6.6]) line(Math.min(e, hoop + Math.cos(m) * 1.42), Z + q, Math.max(e, hoop + Math.cos(m) * 1.42), Z + q, NAVY);
    arc(hoop, Z, 1.25, m - 1.5708, m + 1.5708, PAD);
  }
  // Centre circle with a plain letter; the school's emblem is left out.
  y = 0.012; disc(X, Z, 1.8, BLUE); y = 0.015; disc(X, Z, 1.68, MAPLE); arc(X, Z, 1.8, 0, 6.2832, RED, 0.06);
  y = 0.018; for (const [k, col] of [[0.09, NAVY], [0, RED]]) { const w = 0.22 + k; B.flat([[X - 0.95 - k, Z - 1.05 - k], [X - 0.95 + 0.5 + k, Z - 1.05 - k], [X, Z - 0.28 - k], [X + 0.45 - k, Z - 1.05 - k], [X + 0.95 + k, Z - 1.05 - k], [X + w, Z + 0.22], [X + w, Z + 1.05 + k], [X - w, Z + 1.05 + k], [X - w, Z + 0.22]], y, col); y += 0.003; }
  const words = (text, x, turn) => { const s = put(scene, [text], 9, 0.95, 'z', Z, x, 0.012, 1); s.rotation.set(-Math.PI / 2, 0, turn); };
  words('GUARDIANS', X - L - 0.7, Math.PI / 2); words('GUARDIANS', X + L + 0.7, -Math.PI / 2);

  // --- Walls ---
  const wall = (axis, c, a, b, out) => { const bar = (y0, y1, d, col) => { const lo = Math.min(c + out * 0.25, c - out * d), hi = Math.max(c + out * 0.25, c - out * d); axis === 'x' ? block(B, lo, hi, y0, y1, a, b, col) : block(B, a, b, y0, y1, lo, hi, col); }; bar(0, 0.12, 0.03, SKIRT); bar(0.12, 2.7, 0, RIB); bar(2.7, 2.78, 0.03, COLUMN); bar(2.78, H, 0, FABRIC); };
  wall('z', 0, W, 0, -1); wall('z', S, W, 0, 1); wall('x', W, 0, S, -1); wall('x', 0, 0, S, 1);
  for (const x of [-0.3, -8.5, -17, -25.5, W + 0.3]) for (const [a, b] of [[0, 0.3], [S - 0.12, S]]) block(B, x - 0.35, x + 0.35, 0, H, a, b, COLUMN);
  for (const z of [8, 16]) for (const [a, b] of [[W, W + 0.12], [-0.12, 0]]) block(B, a, b, 0, H, z - 0.35, z + 0.35, COLUMN);
  for (let x = W + 2.4; x < 0; x += 2.6) for (const v of [4.6, 6.7]) { pipe(B, 'z', 0, 0.04, v, x, 0.11, WHITE, 12); }
  for (let z = 2.2; z < S; z += 2.6) for (const v of [4.6, 6.7]) { pipe(B, 'x', W, W + 0.04, v, z, 0.11, WHITE, 12); pipe(B, 'x', -0.04, 0, v, z, 0.11, WHITE, 12); }
  // Lobby side: two pairs of doors, and wide windows from the second-floor gallery above.
  for (const x of [M.door, -12]) closedDoor(B, 'z', S, x, -1, { leaf: paint('#e3dcc6') });
  put(scene, ['LOBBY'], 1.2, 0.3, 'z', S - 0.04, M.door, 2.5, -1, { bg: '#233288' });
  block(B, -9.6, -7.4, 0, 0.76, S - 0.75, S - 0.1, DARK); put(scene, ['GUARDIAN ATHLETICS'], 2, 0.4, 'z', S - 0.77, -8.5, 0.42, -1);
  for (const [a, b] of [[-16.5, -9], [-25, -17.5], [-33, -26]]) { block(B, a, b, 4.1, 6.4, S - 0.05, S, DIM); glazing(B, null, 'z', S - 0.06, a, b, 4.1, 6.4, [1, 2, 3].map(i => a + (b - a) * i / 4), [5], { col: COLUMN }); block(B, a, b, 5, 5.06, S - 0.12, S - 0.09, DARK); }
  // Score table end: scoreboard and shot clocks. They are not running.
  for (const [c, d, z] of [[W, 1, 4.8], [0, -1, 19]]) {
    const b = (d0, d1, y0, y1, z0, z1, col) => block(B, Math.min(c + d * d0, c + d * d1), Math.max(c + d * d0, c + d * d1), y0, y1, z0, z1, col);
    b(0, 0.12, 3.4, 5, z - 1.1, z + 1.1, DARK); put(scene, ['00:00', '0   0'], 1.9, 1.3, 'x', c + d * 0.13, z, 4.2, d, { color: '#6df08a' });
    b(0, 0.35, 4.6, 5.3, 10.2, 10.6, DARK); b(0, 0.35, 4.6, 5.3, 17, 17.4, DARK); // speakers
  }

  // --- Stand: folding tiers with moulded seats, red, navy, navy, red ---
  const run = (T.x1 - T.x0) / 4;
  for (let i = 0; i < T.tiers; i++) {
    const z1 = T.z - i * T.tread, z0 = i === T.tiers - 1 ? 0 : z1 - T.tread, top = (i + 1) * T.rise;
    block(B, T.x0, T.x1, top - 0.08, top, z0, z1, paint('#c9b089')); block(B, T.x0, T.x1, 0, top - 0.08, z1 - 0.12, z1 - 0.1, DARK);
    block(B, T.x0, T.x0 + 0.06, 0, top, z0, z1, STEEL); block(B, T.x1 - 0.06, T.x1, 0, top, z0, z1, STEEL);
    for (let k = 0; k < 4; k++) { const a = T.x0 + k * run + 0.5, n = Math.floor((run - 1) / 0.5); for (let j = 0; j < n; j++) block(B, a + j * 0.5 + 0.03, a + j * 0.5 + 0.47, top, top + 0.07, z0 + 0.06 + (i === T.tiers - 1 ? 0.3 : 0), z0 + 0.42 + (i === T.tiers - 1 ? 0.3 : 0), k % 3 ? NSEAT : RSEAT); }
  }
  // Pennants in plain colours: the other schools' names are left off.
  for (const [i, hex] of ['#1f7a45', '#6aa9dc', '#e6a52c', '#f4f4f1', '#b3243c', '#e0b03a'].entries()) { const x = X - 6.5 + i * 2.6; put(scene, i === 3 ? ['YISS'] : [''], 0.95, 0.5, 'z', 0.07, x, 6.6, 1, { bg: hex, color: '#1d2a5c' }); block(B, x - 0.475, x + 0.475, 3.9, 6.36, 0.03, 0.06, paint(hex)); block(B, x - 0.52, x + 0.52, 6.84, 6.88, 0.03, 0.09, DARK); }

  // --- Ceiling: dark roof, blue beams across, quilted ducts, round lamps ---
  B.flat(rect(W, 0, 0, S), H, ROOF, true);
  for (let x = -1.7; x > W; x -= 2.82) { block(B, x - 0.12, x + 0.12, 8.75, 9.35, 0, S, BEAM); block(B, x - 0.2, x + 0.2, 8.7, 8.76, 0, S, BEAM); }
  for (const z of [4, 12, 20]) block(B, W, 0, 9, 9.3, z - 0.08, z + 0.08, BEAM);
  block(B, W + 1, -1, 8, 8.6, 11.3, 12.7, DUCT); for (const x of [-5.7, -11.4, -17, -22.6, -28.3]) { block(B, x - 0.45, x + 0.45, 8.1, 8.55, 1, S - 1, DUCT); for (const z of [3.6, 8.3, 15.6, 20.6]) B.cyl(x, z, 7.9, 8.1, 0.3, 0.2, 16, WHITE); }
  const [lx, lz, sx, sz] = gymLight.lamps;
  for (let x = lx; x > W; x -= sx) for (let z = lz; z < S; z += sz) { B.cyl(x, z, 8.2, 8.55, 0.26, 0.14, 16, STEEL); B.flat(Array.from({ length: 16 }, (_, i) => [x + Math.cos(i / 16 * 6.2832) * 0.23, z + Math.sin(i / 16 * 6.2832) * 0.23]), 8.195, LAMP, true); }

  // --- Hoops: the two main ones down, the four at the sides folded up ---
  for (const s of [-1, 1]) {
    const e = X + s * L, face = e - s * 1.2, back = face + s * 0.05, h = e - s * 1.575, f = (a, b, y0, y1, z0, z1, col) => block(B, Math.min(a, b), Math.max(a, b), y0, y1, z0, z1, col);
    f(face, back, 2.9, 2.96, Z - 0.9, Z + 0.9, WHITE); f(face, back, 3.89, 3.95, Z - 0.9, Z + 0.9, WHITE); for (const q of [-0.9, 0.84]) f(face, back, 2.9, 3.95, Z + q, Z + q + 0.06, WHITE);
    f(face - s * 0.04, back + s * 0.02, 2.82, 2.94, Z - 0.92, Z + 0.92, BPAD);
    G.quad([face, 2.9, Z - 0.9], [face, 2.9, Z + 0.9], [face, 3.95, Z + 0.9], [face, 3.95, Z - 0.9], WHITE);
    for (const v of [3.05, 3.5]) f(face - s * 0.005, face, v, v + 0.05, Z - 0.3, Z + 0.3, RIM); for (const q of [-0.3, 0.25]) f(face - s * 0.005, face, 3.05, 3.55, Z + q, Z + q + 0.05, RIM);
    for (let i = 0; i < 20; i++) {
      const P = (t, r) => [h + Math.cos(t * 0.31416) * r, Z + Math.sin(t * 0.31416) * r]; B.beam(P(i, 0.235), P(i + 1, 0.235), 3.03, 3.055, -0.012, 0.012, RIM);
      if (i % 2) for (const d of [-2, 2]) B.beam(P(i, 0.23), P(i + d, 0.13), [3.03, 2.6], [3.04, 2.61], -0.005, 0.005, WHITE);
    }
    f(h + s * 0.23, face, 3.02, 3.06, Z - 0.05, Z + 0.05, RIM);
    for (const q of [-0.55, 0.55]) { B.beam([back + s * 0.1, Z + q], [back + s * 2.2, Z + q], [3.1, 8.6], [3.18, 8.68], -0.035, 0.035, WHITE); f(back + s * 0.1, back + s * 0.18, 3, 8.6, Z + q - 0.035, Z + q + 0.035, WHITE); }
    for (let k = 0; k < 9; k++) { const v = 3.2 + k * 0.6, r = back + s * (0.1 + (v - 3.1) / 5.5 * 2.1); f(back + s * 0.14, r, v, v + 0.05, Z - 0.575, Z - 0.525, WHITE); f(back + s * 0.14, r, v, v + 0.05, Z + 0.525, Z + 0.575, WHITE); f(back + s * 0.1, back + s * 0.16, v, v + 0.05, Z - 0.55, Z + 0.55, WHITE); }
    for (const t of [-1, 1]) { const x = X + s * 7, z = Z + t * 6.4; block(B, x - 0.9, x + 0.9, 7.55, 7.6, z - 0.55, z + 0.55, WHITE); for (let k = -3; k <= 3; k++) block(B, x + k * 0.28 - 0.02, x + k * 0.28 + 0.02, 7.6, 7.75, z - 0.55, z + 0.55, WHITE); block(B, x - 0.9, x + 0.9, 7.5, 7.62, z + t * 0.6 - 0.05, z + t * 0.6 + 0.05, BPAD); for (const k of [-0.7, 0.7]) block(B, x + k - 0.03, x + k + 0.03, 7.6, 8.7, z - 0.03, z + 0.03, WHITE); }
  }
  // Team chairs by the lobby wall
  for (let i = 0; i < 9; i++) { const x = -15 - i * 0.62; block(low, x - 0.22, x + 0.22, 0.43, 0.46, S - 0.85, S - 0.43, DARK); block(low, x - 0.22, x + 0.22, 0.6, 0.88, S - 0.44, S - 0.41, DARK); for (const k of [-0.2, 0.2]) { block(low, x + k - 0.012, x + k + 0.012, 0, 0.88, S - 0.43, S - 0.41, CHROME); block(low, x + k - 0.012, x + k + 0.012, 0, 0.43, S - 0.84, S - 0.82, CHROME); } }
}
