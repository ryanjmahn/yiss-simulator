// Main lobby and the two-storey link beside it. Seen in pictures: materials, ceiling, columns, glass, gallery. Guessed: the plan.
import * as THREE from 'three';
import { paint } from './material.js';
import { LOBBY as L } from './plan.js';
import { CREAM, DARK, DIM, FRAME, LAMP, STEEL, TERRACOTTA, WHITE, airUnit, block, closedDoor, downlight, glassDoors, glazing, lift, rect } from './parts.js';

const OAK = paint('#c09a78', 'perforated'), PANEL = paint('#c8a580', 'oak'), STONE = paint('#aeaaa1', 'stone'), PALE = paint('#dcd9d0'), BAND = paint('#dcdccf'), BLUE = paint('#2b45a8'), RAILWOOD = paint('#b98f5e'), BENCH = paint('#26272a'), SOFT = paint('#f1efea'), GRID = paint('#f1efea', 'grid');
export const lobbyLight = { lamps: [-1.4, 1.3, 2.4, 2.4], lampAt: [2.95, 0.1, -13], front: [20, 0, 2.9], day: 0.32 };
export const lobbyView = { eye: [2.2, 1.6, 13], eye2: [0.5, 4.4, 25.6], split: 20, ground: -0.02 };

const steps = (a, b, n) => Array.from({ length: n - 1 }, (_, i) => a + (b - a) * (i + 1) / n);

export function buildLobby(B, G, low, scene) {
  const { x0: W, z1: S, ceiling: H, atrium: A, draught: D, core: C } = L;
  B.flat(rect(W, 0, 0.1, S), 0, STONE);
  B.flat(rect(W, 0, 0, S), H, OAK, true, [rect(A.x0, A.z0, 0, A.z1)]);

  // North wall: terracotta feature wall near the front, then cream.
  block(B, -6.9, 0, 0, H, -0.2, 0, TERRACOTTA); block(B, W, -6.9, 0, H, -0.2, 0, CREAM);
  // West wall: oak panelling, inside windows on a grid, a terracotta pier, cream with closed doors.
  block(B, W - 0.2, W, 0, H, 0, 7.4, PANEL); block(B, W - 0.2, W, 0, H, 7.4, 13, DIM);
  glazing(B, null, 'x', W + 0.03, 7.4, 13, 0, H, steps(7.4, 13, 5), [0.9, 2.25], { deep: 0.06 });
  block(B, W - 0.2, W + 0.12, 0, H, 13, 13.9, TERRACOTTA); block(B, W - 0.2, W, 0, H, 13.9, S, CREAM);
  for (const z of [19, 23.4, 27.4]) closedDoor(B, 'x', W, z, 1);
  block(B, W, 0, 0, H, S, S + 0.2, CREAM);
  closedDoor(B, 'z', S, -10.2, -1); closedDoor(B, 'z', S, -3.4, -1);

  // Glass front and the draught lobby. Its floor is a dark mat.
  glazing(B, G, 'x', 0.05, 0, D.z0, 0, H, steps(0, D.z0, 6), [2.3]);
  glazing(B, G, 'x', 0.05, D.z1, A.z0, 0, H, steps(D.z1, A.z0, 3), [2.3]);
  for (const x of [0.05, D.x0]) {
    glazing(B, G, 'x', x, D.z0, D.z1, 0, H, [D.z0 + 0.4, 13, D.z1 - 0.4], [2.23]);
    glassDoors(B, x, D.z0 + 0.45, 12.96, 2.2); glassDoors(B, x, 13.04, D.z1 - 0.45, 2.2);
    for (const z of [12, 14]) block(B, x - 0.36, x - 0.08, 2.32, 2.56, z - 0.85, z + 0.85, DARK); // warm-air curtains
  }
  for (const z of [D.z0, D.z1]) glazing(B, G, 'z', z, D.x0, 0, 0, H, [-1.3], [2.3]);
  B.flat(rect(D.x0 + 0.1, D.z0 + 0.1, -0.05, D.z1 - 0.1), 0.006, paint('#45443f'));

  // Lift core, columns, benches.
  block(B, C.x0, C.x1, 0, H, C.z0, C.z1, TERRACOTTA); lift(B, L.lift, C.z0);
  for (const [x, z] of L.columns) block(B, x - L.half, x + L.half, 0, H, z - L.half, z + L.half, TERRACOTTA);
  for (const [x, z, l, ns] of L.benches) {
    const [a, b] = ns ? [0.25, l / 2] : [l / 2, 0.25];
    block(low, x - a, x + a, 0.3, 0.45, z - b, z + b, BENCH); block(low, x - a + 0.06, x + a - 0.06, 0, 0.3, z - b + 0.06, z + b - 0.06, STEEL);
  }

  // Ceiling: downlights on one grid, air units, and slanting dark slots at the north-west end.
  const [lx, lz, sx, sz] = lobbyLight.lamps, near = (x, z, r, k) => x > r.x0 - k && x < (r.x1 ?? 0) + k && z > r.z0 - k && z < r.z1 + k;
  for (let x = lx; x > W + 0.4; x -= sx) for (let z = lz; z < S - 0.3; z += sz) if (![{ ...A }, C].some(r => near(x, z, r, 0.15)) && !L.columns.some(c => Math.hypot(c[0] - x, c[1] - z) < 0.75)) downlight(B, x, H, z);
  for (const [x, z] of [[-3.8, 4.9], [-10.1, 9.8], [-3.8, 9.1], [-10.1, 22.1], [-10.1, 26.9]]) airUnit(B, x, H, z);
  for (const [x, z] of [[-11.6, 3.7], [-10, 4.9], [-8.6, 6.4]]) { B.box(x, H - 0.012, z, 1.9, 0.02, 0.17, 0.7, DARK); for (const k of [-0.55, 0.55]) downlight(B, x + Math.cos(0.7) * k, H - 0.012, z + Math.sin(0.7) * k, 0.05); }

  // --- The two-storey part ---
  const T = A.top, F = 3.9, G2 = 6.6;
  glazing(B, G, 'x', 0.05, A.z0, S, 0, T, steps(A.z0, S, 11), [0.95, 2.5, 4.05, 5.6], { w: 0.09, deep: 0.3, col: PALE });
  block(B, A.x0, 0, H, T, A.z0 - 0.2, A.z0, CREAM); block(B, A.x0, 0, H - 0.02, H + 0.13, A.z0, A.z0 + 0.03, STEEL);
  B.flat(rect(A.x0, A.z0, 0, A.z1), T, SOFT, true);
  // Gallery on the west side and a bridge across the south end: cream band, blue upright bars, timber handrail.
  block(B, A.x0 - 0.15, A.x0, H, F + 0.1, A.z0, A.z1 + 0.15, BAND); block(B, A.x0, 0, H, F + 0.1, A.z1, A.z1 + 0.15, BAND);
  block(B, A.x0 - 0.15, A.x0 + 0.02, H - 0.03, H + 0.06, A.z0, A.z1, STEEL); block(B, A.x0, 0, H - 0.03, H + 0.06, A.z1 - 0.02, A.z1 + 0.15, STEEL);
  const rx = A.x0 - 0.08, rz = A.z1 + 0.08;
  for (const y of [F + 0.2, F + 0.98]) { block(B, rx - 0.02, rx + 0.02, y, y + 0.04, A.z0, rz, BLUE); block(B, rx, 0, y, y + 0.04, rz - 0.02, rz + 0.02, BLUE); }
  for (let z = A.z0 + 0.1; z < rz; z += 0.12) block(B, rx - 0.012, rx + 0.012, F + 0.1, F + 1, z - 0.012, z + 0.012, BLUE);
  for (let x = rx; x < 0; x += 0.12) block(B, x - 0.012, x + 0.012, F + 0.1, F + 1, rz - 0.012, rz + 0.012, BLUE);
  block(B, rx - 0.035, rx + 0.035, F + 1.04, F + 1.1, A.z0, rz, RAILWOOD); block(B, rx, 0, F + 1.04, F + 1.1, rz - 0.035, rz + 0.035, RAILWOOD);
  block(B, A.gallery - 0.2, A.gallery, F, T, A.z0, S, CREAM); block(B, A.gallery, A.x0, F, T, A.z0 - 0.2, A.z0, CREAM); block(B, A.gallery, 0, F, T, S, S + 0.2, CREAM);
  B.flat(rect(A.gallery, A.z0, A.x0, S), G2, GRID, true); B.flat(rect(A.x0, A.z1, 0, S), G2, GRID, true);
  block(B, A.x0 - 0.1, A.x0, G2 - 0.02, T, A.z0, A.z1 + 0.1, SOFT); block(B, A.x0, 0, G2 - 0.02, T, A.z1, A.z1 + 0.1, SOFT);
  for (const z of [22, 25, 28]) block(B, A.gallery + 1.2, A.gallery + 1.8, G2 - 0.02, G2 - 0.005, z - 0.3, z + 0.3, LAMP);
  // White ceiling with one dark square groove.
  const g = [A.x0 + 1.3, A.z0 + 1.4, -1.3, A.z1 - 1.4], w = 0.03, y = T - 0.012;
  for (const [a, b, c, d] of [[g[0], g[1], g[2], g[1] + w], [g[0], g[3] - w, g[2], g[3]], [g[0], g[1], g[0] + w, g[3]], [g[2] - w, g[1], g[2], g[3]]]) block(B, a, c, y, T, b, d, DARK);
  for (const x of [-4.6, -2.4]) for (const z of [22.4, 24.25, 26.1]) downlight(B, x, T, z, 0.1);

  // The mosaic hangs high on the cream wall over the way through from the lobby. Its real wall is not known.
  const art = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 2.7), new THREE.MeshLambertMaterial({ map: mosaic() }));
  art.position.set(-3.5, 5.1, A.z0 + 0.06); scene.add(art);
  block(B, -5.83, -1.17, 3.67, 6.53, A.z0, A.z0 + 0.05, DARK);
}

/** Our own design: a city of small roofs under wooded hills, a hilltop mast and a river, laid in square tiles. */
function mosaic() {
  const NX = 60, NY = 36, S = 16, cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = NX * S; cv.height = NY * S; g.fillStyle = '#4a4c50'; g.fillRect(0, 0, cv.width, cv.height);
  const rnd = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
  const pick = (list, r) => list[Math.floor(r * list.length)], hill = (x, c, h, w) => h * Math.exp(-(((x - c) / w) ** 2));
  const back = x => 13 + hill(x, 9, 9, 9) + hill(x, 52, 11, 8) + hill(x, 30, 4, 12), front = x => 10 + hill(x, 32, 13, 11) + hill(x, 4, 4, 9);
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const y = NY - j, r = rnd(i, j), river = 6.5 + Math.sin(i * 0.16) * 1.6;
    let c = pick(['#7fb6dc', '#8fc3e4', '#6faad6', '#9fd0ea'], r);
    if (Math.hypot(i - 47, y - 31) < 2.6) c = pick(['#f3b63c', '#f7c95a'], r);
    if (y > 27 && y < 31 && Math.sin(i * 0.33 + y * 0.8) > 0.75) c = pick(['#eef3f5', '#dfe9ee'], r);
    if (y < back(i)) c = pick(['#6d9fa6', '#5e909c', '#7aaead'], r);
    if (y < front(i)) c = pick(['#3f7d46', '#4f8f4c', '#35703f', '#c9812f', '#d99a3a', '#b4532c'], r * (0.72 + 0.28 * rnd(i >> 2, j >> 2)));
    if (i === 32 && y >= 22 && y < 33) c = y > 27 && y < 30 ? '#c8452f' : '#e9edf0';
    if ((i === 31 || i === 33) && y > 26 && y < 29) c = '#e9edf0';
    if (y < 13 && y > river + 1.4) { const row = Math.floor(y / 2), h = (i + row * 2) % 5; c = y % 2 ? pick(['#b5432f', '#2f5f9e', '#d08a34', '#46515c', '#8d3a2c'], rnd(Math.floor((i + row * 2) / 5), row)) : h === 2 ? '#f0c86a' : '#e8ddc6'; }
    if (Math.abs(y - river) <= 1.4) c = pick(['#2d6db0', '#3b7fc2', '#245c98'], r);
    if (y < river - 1.4) c = pick(['#5b9a52', '#79ad55', '#e0b23f', '#c65a3a'], r * r);
    g.fillStyle = c; g.fillRect(i * S + 0.7, j * S + 0.7, S - 1.4, S - 1.4);
    g.fillStyle = `rgba(255,255,255,${0.05 + r * 0.1})`; g.fillRect(i * S + 1, j * S + 1, S - 2, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
