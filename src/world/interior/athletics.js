// Lobby of the Athletic Building, between the gym and the pool. Seen in pictures: colours, doors, gallery, trophy case. Guessed: sizes and spots.
import * as THREE from 'three';
import { sign } from '../mesh.js';
import { paint } from './material.js';
import { ATHLETICS as A } from './plan.js';
import { DARK, DIM, LAMP, STEEL, WHITE, block, closedDoor, glassDoors, glazing, rect } from './parts.js';

const FLOOR = paint('#bfc3c4', 'gloss'), WALL = paint('#f0f1f1'), BLUE = paint('#27468f'), RED = paint('#b3243c'), GRID = paint('#f3f3f1', 'grid'), WOOD = paint('#b98f5e'), LEAF = paint('#e3dcc6'), GOLD = paint('#c99a3c'), SILVER = paint('#c9ced2');
export const athleticsLight = { lamps: [-2, 5, 4, 2.4], lampAt: [7.5, 0.28, -16], front: [-1, 0, 1], day: 0.06 };
export const athleticsView = { eye: [-7, 2.6, 11.5], ground: -0.4 };

/** Upright sign on the wall z = c or x = c, facing dir. */
export function put(scene, words, w, h, axis, c, at, y, dir, opts) {
  const s = sign(words, { w, h, ...opts });
  s.position.set(axis === 'x' ? c : at, y, axis === 'x' ? at : c); s.rotation.y = axis === 'x' ? dir * Math.PI / 2 : dir > 0 ? 0 : Math.PI;
  scene.add(s); return s;
}

export function buildAthletics(B, G, low, scene) {
  const { x0: W, z1: S, ceiling: H, gallery: { z: gz, under: U, floor: F } } = A;
  B.flat(rect(W, 0, 0.1, S), 0, FLOOR); B.flat(rect(W, 0, 0, S), H, GRID, true); B.flat(rect(W, 0, 0, gz), U, GRID, true);
  block(B, W, 0, 0, H, -0.2, 0, WALL); block(B, W - 0.2, W, 0, H, 0, S, WALL);
  // Blue below, with a red and a white stripe on top, wherever the wall is free.
  const band = (axis, c, a, b, dir) => { for (const [y0, y1, d, col] of [[0, 1.25, 0.02, BLUE], [1.29, 1.37, 0.025, RED], [1.41, 1.49, 0.025, paint('#ffffff')]]) { const lo = Math.min(c, c + dir * d), hi = Math.max(c, c + dir * d); axis === 'x' ? block(B, lo, hi, y0, y1, a, b, col) : block(B, a, b, y0, y1, lo, hi, col); } };
  for (const [a, b] of [[W, -13.1], [-10.9, -6.1], [-3.9, 0]]) band('z', 0, a, b, 1);
  for (const x of [A.gym, -12]) closedDoor(B, 'z', 0, x, 1, { leaf: LEAF });
  put(scene, ['MAIN GYM'], 1.8, 0.34, 'z', 0.03, A.gym, 2.5, 1, { bg: '#b3243c' });
  closedDoor(B, 'x', W, A.pool, 1, { leaf: LEAF }); put(scene, ['AQUATICS CENTER'], 2, 0.34, 'x', W + 0.03, A.pool, 2.5, 1, { bg: '#27468f' });
  for (const x of [-8.5, -14.3]) { block(B, x - 0.8, x + 0.8, 1.6, 2.5, 0, 0.04, paint('#b98a55')); for (let i = 0; i < 5; i++) block(B, x - 0.7 + i * 0.29, x - 0.48 + i * 0.29, 1.75 + (i % 2) * 0.1, 2.3, 0.04, 0.05, i % 2 ? WHITE : paint('#cfdbe8')); }

  // Second-floor gallery along the gym side, with plain record boards on its face.
  block(B, W, 0, U, F, gz - 0.25, gz, WALL); B.flat(rect(W, 0, 0, gz), F, paint('#c9c9c4'));
  for (let x = W + 0.06; x < 0; x += 0.2) block(B, x - 0.02, x + 0.02, F, F + 1, gz - 0.16, gz - 0.13, WHITE);
  block(B, W, 0, F + 1, F + 1.07, gz - 0.19, gz - 0.1, WOOD); block(B, W, 0, F + 0.08, F + 0.12, gz - 0.16, gz - 0.13, WHITE);
  for (const [x] of A.columns) { block(B, x - 0.3, x + 0.3, 0, U, 2.7, 3.3, WALL); block(B, x - 0.31, x + 0.31, 0, 0.16, 2.69, 3.31, BLUE); }
  for (const [i, x] of [-13, -10.2, -5.8, -3].entries()) {
    block(B, x - 1.2, x + 1.2, U + 0.06, F - 0.06, gz, gz + 0.03, BLUE); block(B, x - 1.1, x + 1.1, U + 0.14, F - 0.24, gz + 0.03, gz + 0.035, WHITE);
    for (let r = 0; r < 4; r++) block(B, x - 1.05, x + 1.05, U + 0.18 + r * 0.12, U + 0.23 + r * 0.12, gz + 0.035, gz + 0.04, (r + i) % 2 ? RED : BLUE);
  }

  // East end: ticket counter, draught-free glass doors, the big blue panel with glass above it.
  block(B, 0, 0.2, 0, H, 0, 3.6, WALL); band('x', 0, 0, 3.6, -1); block(B, -0.35, 0, 0, 1.05, 0.5, 3.4, BLUE); block(B, -0.42, 0, 1.05, 1.1, 0.45, 3.45, SILVER);
  glazing(B, null, 'x', -0.05, 0.6, 3.3, 1.1, 2.3, [1.15, 1.7, 2.25, 2.8], [], { col: STEEL }); block(B, -0.03, 0, 1.1, 2.3, 0.6, 3.3, DIM);
  glazing(B, G, 'x', 0.05, 3.6, S, 0, U, [4.6, A.exit, 8.6], [2.23], { col: STEEL }); glassDoors(B, 0.05, 4.65, A.exit - 0.04, 2.2); glassDoors(B, 0.05, A.exit + 0.04, 8.55, 2.2);
  block(B, -0.25, 0, U, 5, 3.6, S, BLUE); glazing(B, G, 'x', 0.05, 3.6, S, 5, H, [4.9, 6.2, 7.5, 8.8], [], { col: STEEL });
  put(scene, ['Home of the Guardians'], 5.6, 1, 'x', -0.27, 6.8, 4, -1);

  // Window side: two tiers of tall white frames with the striped blue band between them.
  glazing(B, G, 'z', S + 0.05, W, 0, 0, 3, [1, 2, 3, 4, 5, 6, 7].map(i => W + i * 2), [0.9], { w: 0.1, deep: 0.25, col: WHITE });
  block(B, W, 0, 3, 4.6, S, S + 0.2, BLUE); for (const [y, col] of [[4.1, RED], [4.3, paint('#ffffff')]]) block(B, W, 0, y, y + 0.1, S - 0.02, S, col);
  glazing(B, G, 'z', S + 0.05, W, 0, 4.6, H, [1, 2, 3, 4, 5, 6, 7].map(i => W + i * 2), [], { w: 0.1, deep: 0.25, col: WHITE });
  for (const [x, z, l] of A.benches) { block(low, x - l / 2, x + l / 2, 0.4, 0.46, z - 0.2, z + 0.2, SILVER); for (const s of [-1, 1]) block(low, x + s * (l / 2 - 0.3) - 0.03, x + s * (l / 2 - 0.3) + 0.03, 0, 0.4, z - 0.17, z + 0.17, DARK); }

  // West end: trophy case across the open part of the wall, the mural above it. Balls and waves of our own, no real people.
  const c0 = gz + 0.3, c1 = S - 0.3;
  block(B, W, W + 0.45, 0, 0.35, c0, c1, SILVER); block(B, W, W + 0.45, 2.35, 2.5, c0, c1, SILVER); block(B, W, W + 0.03, 0.35, 2.35, c0, c1, paint('#6d8791'));
  for (let i = 0; i <= 5; i++) { const z = c0 + (c1 - c0) * i / 5; block(B, W, W + 0.45, 0.35, 2.35, z - 0.03, z + 0.03, SILVER); }
  for (const y of [0.98, 1.62]) block(B, W + 0.03, W + 0.4, y, y + 0.02, c0, c1, paint('#b9d0cf'));
  for (const [r, y] of [0.35, 1, 1.64].entries()) for (let i = 0; i < 24; i++) {
    const z = c0 + 0.2 + i * (c1 - c0 - 0.4) / 23, h = 0.2 + ((i * 7 + r * 5) % 5) * 0.06, col = (i * 3 + r) % 4 ? GOLD : SILVER;
    block(B, W + 0.14, W + 0.26, y, y + 0.05, z - 0.06, z + 0.06, DARK); B.cyl(W + 0.2, z, y + 0.05, y + h * 0.6, 0.02, 0.025, 6, col); B.cyl(W + 0.2, z, y + h * 0.6, y + h, 0.03, 0.07, 8, col);
  }
  G.quad([W + 0.45, 0.35, c1], [W + 0.45, 0.35, c0], [W + 0.45, 2.35, c0], [W + 0.45, 2.35, c1], WHITE);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(S - gz, H - 2.5), new THREE.MeshLambertMaterial({ map: mural() }));
  art.position.set(W + 0.03, (H + 2.5) / 2, (S + gz) / 2); art.rotation.y = Math.PI / 2; scene.add(art);

  for (const x of [-14, -10, -6, -2]) { for (const z of [5, 7.4]) block(B, x - 0.6, x + 0.6, H - 0.012, H, z - 0.3, z + 0.3, LAMP); block(B, x - 0.6, x + 0.6, U - 0.012, U, 1.3, 1.9, LAMP); }
}

function mural() {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1360; cv.height = 1000;
  g.fillStyle = '#2348a5'; g.fillRect(0, 0, 1360, 1000); g.lineWidth = 5;
  for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,190,255,${0.08 + (i % 4) * 0.05})`; g.beginPath(); for (let x = 0; x <= 1360; x += 20) g.lineTo(x, i * 42 + Math.sin(x * 0.009 + i * 1.7) * 26); g.stroke(); }
  const ball = (x, y, r, col, lines) => { g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r + 12, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = col; g.fill(); g.clip(); g.strokeStyle = '#20242c'; g.lineWidth = r * 0.05; lines(r); g.restore(); };
  const arc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }, seg = (...p) => { g.beginPath(); g.lineTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.stroke(); };
  ball(330, 330, 170, '#d9772b', r => { seg(-r, 0, r, 0); seg(0, -r, 0, r); arc(-r * 1.25, 0, r); arc(r * 1.25, 0, r); });
  ball(760, 250, 130, '#f3f1ea', r => { for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * 2.0944); arc(r * 1.1, 0, r * 1.2); arc(r * 1.1, 0, r * 0.85); g.restore(); } });
  ball(1100, 370, 165, '#fbfbf8', r => { for (let i = 0; i < 6; i++) { const a = i * 1.2566, d = i < 5 ? r * 0.86 : 0; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(Math.cos(a) * d + Math.cos(k * 1.2566) * r * 0.3, Math.sin(a) * d + Math.sin(k * 1.2566) * r * 0.3); g.fillStyle = '#20242c'; g.fill(); if (d) seg(0, 0, Math.cos(a) * d, Math.sin(a) * d); } });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 210px "Barlow Condensed", sans-serif'; g.fillText('GUARDIAN', 680, 740); g.font = '700 150px "Barlow Condensed", sans-serif'; g.fillText('ATHLETICS', 680, 890);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
