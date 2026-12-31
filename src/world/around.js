// What stands around the campus: traced roofs and yards, Blue Square, the hotel, the footbridge over Hannam-daero, parked cars and trees.
// Read off an aerial picture; exteriors only, and private homes stay generic boxes.
import * as THREE from 'three';
import { area, clip, inside, lineDist, offset, orient, resample, rng } from './geo.js';
import { carGeometry } from './life.js';
import { forecourt } from './street.js';
import { Builder, sign, surface, tint } from './mesh.js';
import { GROVES, HATCH, ISLANDS, JUNCTION, PALETTE, PARKED, ROOFS, ROWS, TONES, YARDS, ZEBRAS } from './roofs.js';

const GROUND = { garden: '#6f7a43', court: '#a4503f', turf: '#4f7d52', sand: '#b5aa98', gravel: '#a39b8c', lot: '#6f7274', stone: '#8d9498', brick: '#9a6a52', pave: '#bdb8ac' };
const ROAD = '#4d5256', PAINT = '#dfe0da', GOLD = '#e3a92c', WHITE = '#e9eef0', NAVY = '#26344e', DECK = '#b5b0a5', CONCRETE = '#a9a498', RED = '#a2473f';
surface('ground', GROUND.garden); surface('turf', GROUND.turf); surface('rubber', GROUND.court); surface('asphalt', GROUND.lot, ROAD, RED); surface('stone', GROUND.stone); surface('paver', GROUND.brick, GROUND.pave, DECK);

// Road paint of the junction north of the station, traced from the aerial picture
const LANES = {
  red: [[[117.8, -184.1], [127.8, -184.1], [136.9, -167.6], [129.1, -162.3]], [[106.8, -181.9], [110.7, -181.9], [109.8, -165.6], [105.5, -165.8]]],
  dash: [[[132.1, -163.3], [138.9, -156.9], [151.8, -145.8]], [[140.7, -184.1], [140.5, -166.2], [138.2, -152.6]], [[143.9, -184.1], [153.2, -173.3], [164.6, -162.6]], [[154.3, -184.1], [160.3, -176.9], [168.9, -168.3]], [[140, -164.8], [157.5, -150.5]], [[114, -123.3], [111.9, -113.3], [109.6, -99.8], [103.8, -84.8]], [[123.2, -117.6], [119.3, -104.1], [112.8, -89.1], [111.8, -84.1]], [[131.8, -115.5], [120.3, -99.8], [114.5, -86.2], [113.9, -83.3]], [[130.8, -95.5], [123.8, -84.8]]],
  line: [[[128.9, -162.3], [137.1, -167.6]], [[107.6, -165.6], [110.1, -165.6]], [[185.3, -167.3], [176.8, -155.5]], [[173.5, -151.6], [170.3, -147.3]], [[123.3, -97.3], [118.7, -87.3]], [[122.5, -179.8], [131.8, -164.4]], [[125, -182.6], [134.6, -166.2]]],
  pink: [[[146.4, -184.1], [156, -173.3], [166, -164.1]], [[151, -184.1], [160.3, -174.1], [168.2, -166.9]], [[156.4, -184.1], [163.9, -175.5], [170, -170.1]]],
  green: [[[130, -155.5], [137.5, -159.8], [143.2, -161.2], [148.2, -161.3], [156, -160.1], [160.3, -158]], [[135.7, -153.3], [143.2, -156.2], [151, -156.8], [158.5, -155.1]]],
  yellow: [[[106.8, -116.2], [108.5, -131.2]], [[106.8, -116.2], [110.3, -129.8]], [[102.8, -119.8], [101.3, -98.3], [97.7, -84.8]]],
};
/** Hatched areas: [colour, outline]. */
const BARS = [['#dfe0da', [[128.5, -113.7], [135.7, -109.8], [123.3, -97.3]]], ['#e3a92c', [[112.1, -184.1], [117.8, -184.1], [128.9, -162.3], [126, -156.9], [120.3, -165.5]]], ['#e3a92c', [[117.1, -117.3], [118.3, -116.6], [109.8, -84.8], [107.2, -84.8]]], ['#e3a92c', [[163.9, -146.9], [166.8, -149.1], [171.4, -145.8], [168.2, -144.8]]]];
const KERBED = [[[111, -176.2], [113.5, -177.6], [116, -173.3], [125, -157.6], [120.3, -151.2], [110.3, -163.3]], [[131.8, -147.3], [134.6, -143.3], [133.5, -138.3], [127.8, -143.3]]];

const centre = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
/** Corners of a rectangle turned clockwise as seen from above. */
export const rect = (x, z, w, d, deg) => { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180); return orient([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * w * c - b * d * s) / 2, z + (a * w * s + b * d * c) / 2])); };
const slab = (a, b, w) => rect((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]), w, (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI);

// Outlines that are gardens, car parks or courtyards in the aerial picture, or stand where a traced roof now does.
const GONE = [[239, -196], [381, -113], [182, -329], [257, -188], [72, 162], [-73, 282], [-54, 270], [-39, 252], [-115, 278]];
/** Apartment blocks that the map draws as one filled outline: [ends of each slab, width], all `h` metres tall. */
const SLABS = [[[202, 141.5], [257.5, 113.2], 14.5], [[240.5, 78.5], [259.5, 107.5], 14.5]];

const merged = new WeakSet();
/** Puts the traced roofs into the map data, once, in place of any outline they overlap by a quarter. */
export function mergeAround(data) {
  if (merged.has(data)) return; merged.add(data);
  const roofs = ROOFS.map(([x, z, w, d, r, n, c]) => ({ p: rect(x, z, w, d, r), x, z, reach: Math.hypot(w, d) / 2, h: n * 3.1 + 0.6, kind: 'house', roof: PALETTE[c] }));
  const covered = p => {
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const near = roofs.filter(r => r.x + r.reach > x0 && r.x - r.reach < x1 && r.z + r.reach > z0 && r.z - r.reach < z1); if (!near.length) return false;
    let n = 0, hit = 0; for (let x = x0 + 0.75; x < x1; x += 1.5) for (let z = z0 + 0.75; z < z1; z += 1.5) if (inside(p, x, z)) { n++; if (near.some(r => inside(r.p, x, z))) hit++; }
    return hit > n * 0.25;
  };
  // The hillside road joins Itaewon-ro about 6 m further south than the map says, and Blue Square's plot lies with the campus model
  const joins = { '83.1,-11.3': [83.4, -6], '86.1,1.7': [85.2, 4.6], '87.3,5.4': [87.2, 9.8], '89.8,10.9': [90.4, 15.8], '98.3,13.3': [98.3, 19.4] };
  for (const r of data.roads) if (r.c === 'primary_link') r.p = r.p.map(q => joins[q] ?? q);
  const plot = data.buildings.find(b => b.p.length > 8 && inside(b.p, 180, -20)); if (plot) plot.p = plot.p.map(q => [q[0] - 3.9, q[1] + 4.05]);
  const by = (x, z) => data.buildings.find(b => { const c = centre(b.p); return Math.hypot(c[0] - x, c[1] - z) < 2; }), court = by(239.4, 196.4), whole = by(229.1, 108.7), gone = GONE.map(q => by(...q));
  data.buildings = data.buildings.filter(b => b !== whole && b !== court && !covered(b.p) && !gone.includes(b));
  for (const [x, z, c] of TONES) { const b = data.buildings.find(q => { const k = centre(q.p); return Math.abs(k[0] - x) < 0.1 && Math.abs(k[1] - z) < 0.1; }); if (b) b.roof = PALETTE[c]; }
  data.buildings.push(...roofs.map(({ p, h, kind, roof }) => ({ p, h, kind, roof })), ...SLABS.map(([a, b, w]) => ({ p: slab(a, b, w), h: 19, kind: 'apartments', roof: PALETTE[2] })));
  // Four wings round a courtyard
  if (court) { const p = orient(court.p), c = centre(p), at = q => [c[0] + (q[0] - c[0]) * 0.52, c[1] + (q[1] - c[1]) * 0.52]; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; data.buildings.push({ p: orient([a, b, at(b), at(a)]), h: 17, kind: 'apartments', roof: PALETTE[1] }); }); }
}
/** Ground the woods must leave open. */
export const OPEN = [JUNCTION, ...YARDS.filter(([k]) => k !== 'garden').map(y => y[1])];
const SLIP = [[81.4, -140], [83.3, -41.4], [83.4, -6]];
/** Wooded gardens below the hotel. */
export const GARDENS = [[-230, 83], [-135, 68], [-133, 200], [-150, 255], [-215, 293], [-315, 273], [-345, 213], [-285, 183], [-240, 133]];
export const inJunction = (x, z) => inside(JUNCTION, x, z);
const MARKED = [...HATCH, ...LANES.red, ...KERBED, ...BARS.map(b => b[1]), ...ISLANDS.map(i => i[1]), ...ZEBRAS.map(([x, z, l, w, r]) => rect(x, z, l + 3, w + 3, r))];
export const painted = (x, z) => MARKED.some(p => inside(p, x, z));

/** Outline cut into 6 m squares so that it follows the ground. */
function drape(B, ring, y, lift, col) {
  const xs = ring.map(q => q[0]), zs = ring.map(q => q[1]), S = 6;
  for (let x = Math.floor(Math.min(...xs) / S) * S; x < Math.max(...xs); x += S) for (let z = Math.floor(Math.min(...zs) / S) * S; z < Math.max(...zs); z += S) {
    const c = clip(clip(clip(clip(ring, [x, z], [-1, 0]), [x + S, z], [1, 0]), [x, z], [0, -1]), [x, z + S], [0, 1]);
    if (c.length > 2 && Math.abs(area(c)) > 0.01) B.flat(c, q => y(...q) + lift, col);
  }
}

export function buildGround({ scene, terrain, mats, collider }) {
  const B = new Builder(), y = terrain.heightAt;
  /** An outline and slanting bars, `step` metres apart. */
  const hatch = (ring, n, col, step, w) => {
    ring.forEach((a, i) => drape(B, slab(a, ring[(i + 1) % ring.length], 0.2), y, 0.23, col));
    const s = ring.map(q => q[0] * n[0] + q[1] * n[1]);
    for (let v = Math.min(...s) + 1; v < Math.max(...s); v += step) { const c = clip(clip(ring, [n[0] * v, n[1] * v], [-n[0], -n[1]]), [n[0] * (v + w), n[1] * (v + w)], n); if (c.length > 2 && Math.abs(area(c)) > 0.05) drape(B, c, y, 0.23, col); }
  };
  // Blue Square's forecourt and the drive to its covered car park
  { const { ring, level } = forecourt(terrain), at = (x, z) => level(z); drape(B, ring, at, 0, DECK); drape(B, rect(122, 20.9, 8.6, 7, 2), at, 0.02, ROAD); }
  // The hillside slip road: white along the uphill edge, yellow beside the parked cars
  { const p = resample(SLIP, 3); for (let i = 1; i < p.length; i++) { if (terrain.paved?.(...p[i])) continue; for (const [o, col] of [[-0.4, GOLD], [2.35, PAINT]]) B.strip(p.slice(i - 1, i + 1), o - 0.06, o + 0.06, y, 0.17, col); } }
  for (const [k, ring] of YARDS) drape(B, ring, y, 0.03, GROUND[k]);
  drape(B, JUNCTION, y, 0.19, ROAD);
  for (const ring of LANES.red) drape(B, ring, y, 0.205, RED);
  for (const [k, w, col] of [['line', 0.3, PAINT], ['pink', 0.3, '#cf8a8c'], ['green', 0.45, '#8fb3a0'], ['yellow', 0.16, GOLD]]) for (const l of LANES[k]) for (let i = 1; i < l.length; i++) drape(B, slab(l[i - 1], l[i], w), y, 0.225, col);
  for (const l of LANES.dash) { const p = resample(l, 2.5); for (let i = 1; i < p.length; i += 3) drape(B, slab(p[i - 1], p[i], 0.17), y, 0.225, PAINT); }
  for (const [col, ring] of BARS) hatch(ring, [0.5, 0.866], col, 1.6, 0.35);
  for (const ring of KERBED) drape(B, ring, y, 0.32, GROUND.pave);
  for (const [k, ring] of ISLANDS) { drape(B, ring, y, 0.34, GROUND[k]); ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; B.beam(a, b, [y(...a) - 0.2, y(...b) - 0.2], [y(...a) + 0.36, y(...b) + 0.36], -0.12, 0.12, '#c4c2ba'); }); }
  // Chevron areas
  HATCH.forEach((ring, k) => hatch(ring, k === 1 ? [0.31, 0.95] : [0.6, 0.8], PAINT, 2.4, 0.6));
  for (const [x, z, l, w, deg] of ZEBRAS) { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), n = Math.floor(l / 1); for (let i = 0; i < n; i++) { const o = i - (n - 1) / 2; drape(B, rect(x + c * o, z + s * o, 0.5, w, deg), y, 0.24, PAINT); } }
  // Bays: a line each side of every parked row
  for (const [a, b, deg] of PARKED) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.5), t = (deg * Math.PI) / 180; for (let i = 0; i <= n + 1; i++) { const f = (i - 0.5) / n; drape(B, rect(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0.12, 4.8, deg), y, 0.1, PAINT); } }
  scene.add(B.mesh(mats.road, false));
}

export function buildAround({ scene, data, terrain, collider, mats, mask, greens }) {
  const B = new Builder(), G = new Builder(), y = terrain.heightAt, R = rng(77), pick = a => a[Math.floor(R() * a.length)], low = r => Math.min(...r.map(q => terrain.terrainAt(...q))) - 1;
  const parapet = (ring, top, h, col, K = B) => ring.forEach((a, i) => K.beam(a, ring[(i + 1) % ring.length], top, top + h, -0.35, 0.04, col));
  const solar = (x, z, w, d, deg, top, K = B) => { const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), n = Math.max(1, Math.floor(d / 2.4)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 2.4; K.prism(rect(x - s * o, z + c * o, w, 2, deg), top + 0.45, top + 0.6, NAVY, { top: NAVY, bottom: NAVY }); } };
  // Greenery on a raised deck
  const bed = (x, z, w, d, deg, base, kinds, n) => { const r = rect(x, z, w, d, deg); B.prism(r, base, base + 0.5, '#8d8a80', { top: '#5f6b3c' }); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * w * 0.9, a = (deg * Math.PI) / 180, k = pick(kinds), h = k === 'bush' ? 1 : 4.5 + R() * 2; greens.push({ kind: k, x: x + Math.cos(a) * t, y: base + 0.45, z: z + Math.sin(a) * t, h, w: k === 'bush' ? 1.6 : h * 0.9 }); } };

  // ---- Blue Square: a glass hall on a paved deck, with low buildings to its south ----
  {
    // Drawn in the map's frame, then moved with the forecourt into the campus model's.
    const B = new Builder(), G = new Builder(), W = new Builder(), move = [-3.9, 4.05], solid = p => collider.solid(p.map(q => [q[0] + move[0], q[1] + move[1]])), under = p => low(p.map(q => [q[0] + move[0], q[1] + move[1]])), deck = forecourt(terrain), Y = deck.level(0), BLUE = ['#1d5f9e', '#195489', '#2369a8', '#164a7c', '#1b5a96'], PALE = '#c9c5ba', top = Y + 15.2;
    const hall = orient([[140, -69], [195, -67.5], [192.5, -8.5], [139, -10]]);
    // The forecourt's outer wall and parapet, wherever the ground falls away
    deck.ring.forEach((a, i) => { const q = deck.ring[(i + 1) % deck.ring.length], away = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; if (away[0] < 123 || (away[0] < 190 && away[1] < 0 && away[1] > -61)) return; const v = [deck.level(a[1]), deck.level(q[1])]; W.beam(a, q, [low([a]) - 1, low([q]) - 1], v, -0.4, 0, '#b3aea2'); W.beam(a, q, v, v.map(k => k + 1.05), -0.3, 0, '#c4c0b5'); collider.walls([a, q], false, 0.2); });
    B.prism(hall, under(hall), top, '#1a4a78', { top: PALE }); parapet(hall, top, 0.9, WHITE, B);
    hall.forEach((a, i) => {
      const b = hall[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.6), at = m => [a[0] + ((b[0] - a[0]) * m) / l, a[1] + ((b[1] - a[1]) * m) / l];
      for (const [y0, y1] of [[under(hall), Y + 5], [Y + 5.2, Y + 10], [Y + 10.2, top]]) { for (let k = 0; k < n; k++) G.pane(at((k * l) / n), at(((k + 1) * l) / n), y0, y1, 0.06, BLUE[Math.floor(R() * 5)]); B.beam(a, b, y1 - 0.05, y1 + 0.25, 0, 0.3, WHITE); }
      for (let k = 0; k <= n; k++) B.beam(at(Math.max(0, (k * l) / n - 0.03)), at(Math.min(l, (k * l) / n + 0.03)), under(hall), top, 0, 0.13, '#123a61');
    });
    // Stage house, plant and the glass pyramid on the roof
    const stage = rect(167.5, -34.5, 29, 20, 2); B.prism(stage, top, top + 3.2, PALE, { top: '#d3cec0' }); parapet(stage, top + 3.2, 0.7, WHITE, B);
    for (let i = 0; i < 9; i++) B.box(187 + (i % 2) * 2.6, top, -47 + i * 3.6, 2.2, 1.5, 2.6, 0.03, '#a7abab'); for (let i = 0; i < 6; i++) B.box(158 + i * 3.1, top, -58 + (i % 2) * 2, 2.4, 1.2, 2, 0.03, '#a7abab');
    B.box(147, top, -21, 4.5, 0.35, 14, 0, '#4a4d50'); B.cyl(190, -62, top, top + 2.4, 2.6, 0.05, 4, '#3f77b0');
    // Show banners towards the street: plain blocks of colour, no artwork copied
    ['#e8e3da', '#1c1d24', '#7c1f27', '#2a2233', '#c9a35a', '#e8e3da', '#22384f'].forEach((c, i) => { const q = m => [139 + m / 59, -10 - m], m = 6 + i * 4.6; for (const [o, y0, y1, k, d] of [[0.42, Y + 2.2, Y + 12.4, c, 0], [0.44, Y + 3.2, Y + 5.4, i % 2 ? '#d8b56a' : '#8f2a30', 0.7]]) B.beam(q(m + 3.8 - d), q(m + d), y0, y1, 0.1, o, k); });
    const name = sign(['BLUE SQUARE'], { w: 15, h: 1.9, color: '#f4f8fa' }); name.position.set(134.8, top - 1.6, -18.95); name.rotation.y = -Math.PI / 2 - 0.017; scene.add(name);
    // Covered stair along the south wall, climbing east in two flights
    for (const [x0, x1, y0, y1] of [[136, 149, Y, Y + 4.6], [149, 154, Y + 4.6, Y + 4.6], [154, 167, Y + 4.6, Y + 9.2], [167, 176, Y + 9.2, Y + 9.2]]) {
      const w = [[x1, -5.6], [x0, -5.6]], v = [y1, y0]; B.beam(...w, v.map(q => q - 0.35), v, -2, 2, '#c9cdce'); B.beam(...w, v.map(q => q + 3), v.map(q => q + 3.22), -2.4, 2.4, WHITE);
      for (const o of [-1.95, 1.85]) B.beam(...w, v.map(q => q + 0.15), v.map(q => q + 1.05), o, o + 0.1, '#2b67a6');
      for (const x of [x0 + 0.2, x1 - 0.2]) { const t = (x - x0) / (x1 - x0), h = y0 + (y1 - y0) * t; for (const z of [-7.4, -3.8]) B.box(x, Y, z, 0.22, h + 3 - Y, 0.22, 0, WHITE); }
    }
    // South side: glass-roofed station hall, a small white-framed box, the white portal, the solar-roofed block and its roof garden
    const hut = rect(138, 18, 20, 9, 2); B.prism(hut, Y - 0.2, Y + 0.6, WHITE); hut.forEach((a, i) => { const b = hut[(i + 1) % 4]; G.pane(a, b, Y + 0.6, Y + 3.4, 0.03, '#8fb3bd'); B.beam(a, b, Y + 3.4, Y + 3.7, -0.2, 0.15, WHITE); }); for (let i = 0; i < 8; i++) { const c = rect(129.3 + i * 2.48, 18 + (i - 3.5) * 0.087, 2.3, 8.8, 2); B.prism(c, Y + 3.7, Y + 3.8, '#4a78ab', { top: '#5585b8' }); }
    const box = rect(167.5, 10.7, 11.6, 10.2, 2); B.prism(box, Y, Y + 4.4, WHITE, { top: '#a8a49a' }); parapet(box, Y + 4.4, 0.6, WHITE, B); box.forEach((a, i) => { const b = box[(i + 1) % 4], at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; G.pane(at(0.08), at(0.92), Y + 0.5, Y + 3.7, 0.05, '#4f6f7c'); });
    const portal = rect(187.5, 19.5, 15.5, 18.5, 2); B.prism(portal, Y, Y + 6.2, '#c4c6c4', { top: '#d8d9d5' }); B.prism(rect(187.5, 20.5, 10, 9, 2), Y + 6.2, Y + 6.5, '#474a4d'); B.prism(rect(196, 1.5, 3.2, 20, 2), Y, Y + 7.6, WHITE); B.prism(rect(181, 5, 10, 12, 2), Y, Y + 0.5, '#8d8a80', { top: '#9a968b' });
    const south = rect(206.5, 9.5, 17, 34.5, 2); B.prism(south, Y, Y + 5.6, '#b9b7b0', { top: '#aaa79e' }); parapet(south, Y + 5.6, 0.8, '#c6c4bd', B); solar(206, -1, 13, 10, 2, Y + 5.6, B); solar(205.4, 20, 13, 7.5, 2, Y + 5.6, B); B.box(204, Y + 5.6, 11, 5, 1.6, 2.2, 0, '#a7abab');
    south.forEach((a, i) => { const b = south[(i + 1) % 4]; for (let k = 0; k < 6; k++) { const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; G.pane(at(k / 6 + 0.02), at(k / 6 + 0.147), Y + 1, Y + 4.4, 0.06, '#4f6f7c'); } });
    B.prism(orient([[216, -5], [228, -4], [229, 8], [216, 21]]), Y, Y + 0.35, '#8d8a80', { top: '#6d7a45' });
    bed(151.1, 7.65, 26, 2, 2, Y, ['bush'], 14); bed(154.1, 25.55, 16, 5, 2, Y, ['zelkova', 'maple', 'bush'], 6); bed(145.1, 13.55, 14, 4, 2, Y, ['maple', 'bush', 'cherry'], 5); bed(130.6, 2.05, 5, 2.4, 90, Y, ['bush'], 3); bed(172.1, 26.55, 8, 4, 2, Y, ['bush'], 5); bed(219.1, 17.05, 8, 2.5, 120, Y, ['bush'], 5);
    // First bay of the car-park cover, over the drive, with its barrier and a dark way in
    { const c = rect(125, 17.2, 6.2, 6.6, 2); c.forEach(q => B.box(q[0], Y, q[1], 0.18, 3.3, 0.18, 0, WHITE)); for (let i = 0; i < 3; i++) B.prism(rect(122.95 + i * 2.05, 17.2, 1.9, 6.6, 2), Y + 3.3, Y + 3.4, '#4a78ab', { top: '#5585b8' }); B.beam([127.9, 20.3], [127.9, 14.2], Y + 0.02, Y + 3.1, -0.1, 0.12, '#24282b'); B.beam([121.7, 20.6], [121.7, 14], Y + 3.42, Y + 4.05, -0.1, 0.1, '#3f86bd');
      B.box(120.6, Y, 13.9, 0.35, 1.1, 0.35, 0, '#d9a52c'); B.beam([120.6, 14], [120.6, 19.6], Y + 0.95, Y + 1.05, -0.04, 0.04, '#e9e6dc'); collider.walls([[116.9, 17.4], [116.9, 24.8]], false, 0.15); solid(c); }
    for (const r of [hall, hut, box, portal, south, rect(196, 1.5, 3.2, 20, 2)]) solid(r);
    for (const x of [136.2, 148.8, 154.2, 166.8, 175.8]) for (const z of [-7.4, -3.8]) collider.circle(x + move[0], z + move[1], 0.15); collider.walls([[136, -5.6], [176, -5.6]].map(q => [q[0] + move[0], q[1] + move[1]]), false, 1.9);
    for (const m of [B.mesh(mats.solid), G.mesh(mats.glass, false)]) { m.position.set(move[0], 0, move[1]); m.updateMatrix(); scene.add(m); } scene.add(W.mesh(mats.solid));
  }

  // ---- The hotel on the west hill: a long curved slab of bronze glass over a low dark podium ----
  {
    const block = data.buildings.find(b => b.kind === 'hotel' && inside(b.p, -300, 120));
    if (block) {
      const p = orient(block.p), base = low(p), g = low(p) + 1, line = resample([[-317, 172], [-310, 157], [-300.5, 143.5], [-289, 130.5], [-277, 119.5], [-260, 107], [-241, 97]], 4), ring = orient([...offset(line, -9), ...offset(line, 9).reverse()]), H = g + 18 * 3.1; // 18 floors above the garden: none of the photos from the gate shows it over the school
      const roof = Math.max(...p.map(q => terrain.terrainAt(...q))) + 4; B.prism(p, base, roof, '#6f665c', { top: '#3f4245' }); collider.solid(p); B.prism(ring, roof, H, '#8a7257', { top: '#9c978c' }); parapet(ring, H, 1.2, '#7a6850'); B.prism(orient([...offset(line.slice(6, 14), -4), ...offset(line.slice(6, 14), 4).reverse()]), H, H + 3.6, '#a39c8f');
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; for (let v = roof + 0.8; v < H - 2; v += 3.3) G.pane(a, b, v, v + 2.3, 0.06, pick(['#8d7452', '#7d6749', '#967c58'])); });
    }
  }

  // ---- Footbridge over Hannam-daero, with a stair at each end and the long ramp beside the viaduct ----
  {
    const A = [229.2, -142.2], E = [200.8, -99.8], foot = [161.7, -116.7], up = Math.max(y(...A), y(...E)) + 5.8, beam = (a, b, y0, y1, w) => { B.beam(a, b, [y0 - 0.55, y1 - 0.55], [y0, y1], -w / 2, w / 2, '#b9b6ad', '#a8a59b'); for (const o of [-w / 2, w / 2 - 0.1]) B.beam(a, b, [y0, y1], [y0 + 1.15, y1 + 1.15], o, o + 0.1, '#cfd3d2'); };
    beam(A, E, up, up, 3.6); for (const t of [0.02, 0.5, 0.98]) { const q = [A[0] + (E[0] - A[0]) * t, A[1] + (E[1] - A[1]) * t]; B.box(q[0], y(...q) - 1, q[1], 0.9, up - y(...q) + 0.5, 0.9, 0.98, '#b9b6ad'); collider.circle(...q, 0.7); }
    const half = [(E[0] + foot[0]) / 2, (E[1] + foot[1]) / 2]; beam(E, half, up, (up + y(...foot)) / 2 + 0.6, 2.6); beam(half, foot, (up + y(...foot)) / 2 + 0.6, y(...foot) + 0.3, 2.6); for (const t of [0.25, 0.5, 0.7]) { const q = [E[0] + (foot[0] - E[0]) * t, E[1] + (foot[1] - E[1]) * t]; B.box(q[0], y(...q) - 1, q[1], 0.7, (up - y(...q)) * (1 - t) + 1, 0.7, 0.4, '#b9b6ad'); }
    const s = [A[0] + 13.5, A[1] + 8.5]; beam(A, s, up, y(...s) + 0.2, 2.4); collider.wall(E, foot, 1.3); collider.wall(A, s, 1.2);
  }

  // Solar roofs, and planting beds on the gallery roofs
  const over = (x, z) => { const b = data.buildings.find(q => inside(q.p, x, z)); return b && (b.top ?? null); };
  for (const [x, z, w, d, deg] of [[-16, 212.4, 18, 11, 12], [-3, 295.6, 9, 5.5, 25], [265.5, -206, 8, 6, 18]]) { const t = over(x, z); if (t) solar(x, z, w, d, deg, t); }
  scene.add(B.mesh(mats.solid), G.mesh(mats.glass, false));

  // ---- Parked cars, and the school buses resting in their own yard ----
  const spots = PARKED.flatMap(([a, b, deg]) => { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5); return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / n, a[1] + ((b[1] - a[1]) * (i + 0.5)) / n, deg]); }).filter(() => R() < 0.74);
  for (let z = -98; z < -26; z += 6.4) if (R() < 0.8) spots.push([84.4 + (z + 98) * 0.012, z, 0]); // waiting along the slip road
  const cars = new THREE.InstancedMesh(carGeometry(), mats.solid, spots.length), M = new THREE.Matrix4(), C = new THREE.Color();
  spots.forEach(([x, z, deg], i) => { cars.setMatrixAt(i, M.makeRotationY(((-deg - (R() < 0.3 ? 180 : 0)) * Math.PI) / 180).setPosition(x, y(x, z) + 0.05, z)); cars.setColorAt(i, C.set(pick(['#eceeed', '#eceeed', '#e4e6e5', '#23282c', '#3a4044', '#8f979c', '#b9bfc2', '#28405f', '#7c2f2b']))); collider.circle(x, z, 1.2); });
  cars.castShadow = true; cars.computeBoundingSphere(); scene.add(cars);
  const bus = new Builder(); for (const [x, z, deg] of [[11.4, 160.6, -52], [15.7, 171.6, 92], [9.9, 177.9, 95]]) { const r = rect(x, z, 9.5, 2.4, deg), g = y(x, z); bus.prism(r, g + 0.4, g + 2.9, '#e2ad2b', { top: '#ead9a8' }); bus.prism(rect(x, z, 9.3, 2.46, deg), g + 1.6, g + 2.4, '#2a3338', { top: null }); for (const e of [-3, 3]) { const a = (deg * Math.PI) / 180; bus.box(x + Math.cos(a) * e, g, z + Math.sin(a) * e, 0.9, 0.8, 2.3, a, '#15181a'); } collider.solid(r); }
  scene.add(bus.mesh(mats.solid));

  // ---- Trees: rows between the roads, and groves where the aerial picture is green ----
  const RUST = ['#b04a30', '#c26f32', '#d6923f', '#dcae3a'], LEAF = ['#7d9145', '#68803f', '#94a04c', '#5b763c', '#8a8f45'], homes = data.buildings.filter(b => Math.abs(b.p[0][0]) < 620 && Math.abs(b.p[0][1]) < 520).map(b => ({ p: b.p, c: centre(b.p) }));
  const plant = (x, z, street) => {
    if (mask(x, z) & (street ? 6 : 14) || homes.some(({ p, c }) => Math.hypot(c[0] - x, c[1] - z) < 60 && (inside(p, x, z) || lineDist(p, x, z, true).d < 1.8))) return;
    const r = R(), kind = r < 0.16 && !street ? 'pine' : r < 0.6 ? 'zelkova' : r < 0.85 ? 'maple' : 'ginkgo', h = street ? 6 + R() * 1.8 : 6 + R() * 2.4;
    greens.push({ kind, x, y: terrain.terrainAt(x, z) - 0.05, z, h, w: h * (0.95 + R() * 0.25), col: kind === 'pine' ? pick(['#46663f', '#3d5c40', '#52704a']) : kind === 'ginkgo' ? '#d3b145' : R() < 0.42 ? pick(RUST) : pick(LEAF) }); collider.circle(x, z, 0.28);
  };
  for (const [a, b, s] of ROWS) for (const [x, z] of resample([a, b], s)) plant(x + R() - 0.5, z + R() - 0.5, true);
  for (const [s, share, ring] of GROVES) if (share < 0.9) { const xs = ring.map(q => q[0]), zs = ring.map(q => q[1]); for (let x = Math.min(...xs); x < Math.max(...xs); x += s) for (let z = Math.min(...zs); z < Math.max(...zs); z += s) { const X = x + R() * s * 0.8, Z = z + R() * s * 0.8; if (R() < share && inside(ring, X, Z) && !(mask(X, Z) & 1)) plant(X, Z); } }
}
