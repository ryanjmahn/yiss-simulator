// Cafeteria on the top floor of the same block. Seen in pictures: floor, ceiling, tables, windows, counters. Guessed: counts and sizes.
import * as THREE from 'three';
import { Builder } from '../mesh.js';
import { paint } from './material.js';
import { CAFETERIA as C, LONG } from './plan.js';
import { CHROME, CREAM, DARK, FRAME, LAMP, STEEL, WHITE, airUnit, block, closedDoor, glazing, lift, pipe, rect } from './parts.js';

const FLOOR = paint('#cdc9c0', 'checker'), WALL = paint('#ebe8df'), SLAB = paint('#a9a7a1'), HUNG = paint('#f4f2ee'), DUCT = paint('#b4b5b2', 'duct'), PIPE = paint('#85898a'), RIBS = paint('#ceb491', 'ribbed'), STONE = paint('#eceae5', 'speckle'), GRID = paint('#f2f1ed', 'grid'), SHUTTER = paint('#b9bac0');
const TOP = paint('#d6cfc6', 'speckle'), EDGE = paint('#3d3f42'), RED = paint('#b8323a'), NAVY = paint('#343a4d');
export const cafeteriaLight = { lamps: [-3.05, 2.6, 2.9, 3.95], lampAt: [2.7, 0.085, -31], front: [20.7, 0.3, 3.3], day: 0.3 };
export const cafeteriaView = { eye: [2.5, 1.7, -2.5], ground: -9 };
const SERVERY = -31, LOW = 2.7;

export function buildCafeteria(B, G, low, scene, mat) {
  const { x0: W, z1: S, slab: H, core: K } = C;
  B.flat(rect(W, 0, 0.1, S), 0, FLOOR); B.flat(rect(SERVERY, 0, 0, S), H, SLAB, true);

  // North wall with high strip windows in groups of five lights.
  const strips = [[-8.6, -3], [-16.4, -10.8], [-24.2, -18.6]], y0 = 2.15, y1 = 2.87;
  block(B, W, 0, 0, y0, -0.25, 0, WALL); block(B, W, 0, y1, H, -0.25, 0, WALL);
  [0, ...strips.flatMap(([a, b]) => [b, a]), W].forEach((x, i, all) => i % 2 || block(B, all[i + 1], x, y0, y1, -0.25, 0, WALL));
  for (const [a, b] of strips) glazing(B, G, 'z', -0.16, a, b, y0, y1, [1, 2, 3, 4].map(i => a + (b - a) * i / 5), []);
  block(B, W, 0, 0, H, S, S + 0.2, WALL); block(B, W - 0.2, W, 0, H, 0, S, WALL);
  closedDoor(B, 'z', S, -19, -1); closedDoor(B, 'z', S, -34, -1, { w: 1.6 });

  // East end: glass to the floor, with a waist-high band of small panes.
  const posts = Array.from({ length: 10 }, (_, i) => 0.3 + 20.4 * (i + 1) / 11);
  glazing(B, G, 'x', 0.05, 0.3, 20.7, 0, 3.3, posts, [0.78, 1.16], { w: 0.07, deep: 0.16, col: WHITE });
  for (let z = 0.3; z < 20.7; z += 20.4 / 44) block(B, 0.01, 0.09, 0.78, 1.16, z - 0.018, z + 0.018, WHITE);
  block(B, -0.05, 0.2, 3.3, H, 0, S, WALL); block(B, -0.05, 0.2, 0, H, 0, 0.3, WALL); block(B, -0.05, 0.2, 0, H, 20.7, S, WALL);

  for (const [x, z] of C.columns) block(B, x - C.half, x + C.half, 0, H, z - C.half, z + C.half, WHITE);
  block(B, K.x0, K.x1, 0, H, K.z0, K.z1, CREAM); lift(B, C.lift, K.z0);

  // Open ceiling: hung white panels, round ducts, grey pipes and white cylinder pendants.
  for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
    const x = -1.6 - 2.9 * i, z = 1.55 + 1.975 * j;
    if ((i * 3 + j * 5) % 11 === 4) { airUnit(B, x, 3.16, z); block(B, x - 0.4, x + 0.4, 3.16, 3.4, z - 0.4, z + 0.4, STEEL); continue; }
    block(B, x - 1.15, x + 1.15, 3.05, 3.09, z - 0.62, z + 0.62, HUNG);
  }
  for (const z of [5.5, 15.4]) pipe(B, 'x', SERVERY, -0.6, 3.52, z, 0.25, DUCT, 16);
  pipe(B, 'z', 5.5, 15.4, 3.52, -9.2, 0.2, DUCT, 16); pipe(B, 'z', 5.5, 15.4, 3.52, -23.7, 0.2, DUCT, 16);
  for (const z of [2.55, 9.9, 11.2, 18.4]) pipe(B, 'x', SERVERY, -0.3, 3.42, z, 0.035, PIPE, 8);
  for (const x of [-5.5, -13, -20.5, -28]) block(B, x - 0.14, x + 0.14, 3.68, H, 0, S, PIPE);
  const [lx, lz, sx, sz] = cafeteriaLight.lamps;
  for (let x = lx; x > SERVERY + 0.4; x -= sx) for (let z = lz; z < S; z += sz) {
    B.cyl(x, z, 2.7, 3, 0.1, 0.1, 14, WHITE); block(B, x - 0.006, x + 0.006, 3, H, z - 0.006, z + 0.006, DARK);
    B.flat(Array.from({ length: 14 }, (_, i) => [x + Math.cos(i / 14 * 6.2832) * 0.085, z + Math.sin(i / 14 * 6.2832) * 0.085]), 2.699, LAMP, true);
  }

  // Serving end: lower gridded ceiling, square light panels, closed pale shutters, free-standing ribbed counters.
  B.flat(rect(W, 0, SERVERY, S), LOW, GRID, true); block(B, SERVERY - 0.1, SERVERY, LOW, H, 0, S, WALL);
  for (const x of [-32.1, -34.5]) for (let z = 1.5; z < 17; z += 3) block(B, x - 0.3, x + 0.3, LOW - 0.012, LOW, z - 0.3, z + 0.3, LAMP);
  block(B, W, W + 0.35, 0, 1.05, 1.6, 16.4, STONE); block(B, W, W + 0.06, 1.05, 2.5, 1.6, 16.4, SHUTTER);
  glazing(B, null, 'x', W + 0.08, 1.6, 16.4, 1.05, 2.5, Array.from({ length: 8 }, (_, i) => 1.6 + 14.8 * (i + 1) / 9), [], { w: 0.09, deep: 0.06 });
  for (const [x, a, b] of C.counters) { block(B, x - 0.4, x + 0.4, 0.06, 0.92, a + 0.05, b - 0.05, RIBS); block(B, x - 0.35, x + 0.35, 0, 0.06, a + 0.1, b - 0.1, DARK); block(B, x - 0.45, x + 0.45, 0.92, 0.97, a, b, STONE); }

  // Clock on a column near the glass; it is not running.
  const [cx, cz] = C.columns[4]; pipe(B, 'x', cx - C.half - 0.04, cx - C.half, 2.35, cz, 0.17, DARK, 24); pipe(B, 'x', cx - C.half - 0.045, cx - C.half, 2.35, cz, 0.15, WHITE, 24);
  block(B, cx - C.half - 0.05, cx - C.half, 2.34, 2.46, cz - 0.006, cz + 0.006, DARK); block(B, cx - C.half - 0.05, cx - C.half, 2.344, 2.356, cz, cz + 0.08, DARK);

  const long = new Builder(), round = new Builder(), { l, w } = LONG;
  block(long, -l / 2, l / 2, 0.72, 0.755, -w / 2, w / 2, EDGE, TOP);
  for (const s of [-1, 1]) {
    for (const x of [-1.35, -0.45, 0.45, 1.35]) { long.cyl(x, s * 0.56, 0.43, 0.46, 0.13, 0.165, 16, RED, RED, true); long.cyl(x, s * 0.56, 0.2, 0.43, 0.025, 0.04, 8, EDGE); block(long, x - 0.018, x + 0.018, 0.18, 0.215, Math.min(0, s * 0.56), Math.max(0, s * 0.56), CHROME); }
    block(long, -1.4, 1.4, 0.09, 0.125, s * 0.2 - 0.018, s * 0.2 + 0.018, CHROME);
    for (const x of [-1.2, -0.12, 0.12, 1.2]) block(long, x - 0.018, x + 0.018, 0.05, 0.72, s * 0.2 - 0.018, s * 0.2 + 0.018, CHROME);
  }
  round.cyl(0, 0, 0.72, 0.755, 0.76, 0.76, 32, EDGE, TOP, true); block(round, -0.003, 0.003, 0.7, 0.757, -0.75, 0.75, EDGE);
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) / 8 * 6.2832, c = Math.cos(a), s = Math.sin(a);
    round.cyl(c, s, 0.43, 0.46, 0.13, 0.165, 16, NAVY, NAVY, true); round.cyl(c, s, 0.17, 0.43, 0.025, 0.04, 8, EDGE);
    round.box(c * 0.6, 0.15, s * 0.6, 0.8, 0.035, 0.035, a, CHROME); round.box(c * 0.3, 0.05, s * 0.3, 0.035, 0.67, 0.035, a, CHROME);
  }
  const at = new THREE.Matrix4();
  for (const [b, spots] of [[long, C.long], [round, C.round]]) {
    const m = new THREE.InstancedMesh(b.geometry(), mat, spots.length);
    spots.forEach(([x, z], i) => m.setMatrixAt(i, at.makeTranslation(x, 0, z)));
    m.castShadow = m.receiveShadow = true; scene.add(m);
  }
}
