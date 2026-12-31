// The four buildings beside the school gate, from July 2026 street photos. Exteriors only. Their mapped outlines lean towards the
// road, as roofs do in the satellite picture, so street fronts are set back to where two photos place them.
import * as THREE from 'three';
import { inside, orient } from './geo.js';
import { Builder, sign, surface, tint } from './mesh.js';

// Not in the map data; read off the satellite picture.
const TAN = { h: 0, kind: 'yes', p: [[77, 112.5], [75.5, 148.5], [53, 146.5], [54.5, 113]] };
const SITES = [[128, 50], [130, 100], [76, 84], [65, 130]]; // station annex, salmon block, police box, tan building
export const isNeighbour = p => SITES.some(([x, z]) => inside(p, x, z));

const PALE = '#b9bfc3', DARK = '#5f6468', LIGHT = '#d3d5d3', SALMON = '#c98d79', BRICK = '#5e3d36', CONCRETE = '#cbc5b6', SAND = '#c79a63', RAIL = '#aeb4b6', IRON = '#33363a', GLASS = '#3f5960';
surface('cladding', PALE, DARK); surface('panel', LIGHT, SALMON); surface('travertine', SAND);

// Where the police box and the station annex stand in the aerial picture, allowing for the lean of their roofs.
const HUT = [[81, 79.2], [81.4, 90.3], [72.5, 90.6], [72.2, 79.5]], ANNEX = [[122.6, 40.6], [141.5, 41.5], [140.4, 66.3], [121.2, 65.4]];
export function addNeighbours(data) {
  if (data.buildings.includes(TAN)) return; data.buildings.push(TAN);
  for (const [x, z, p] of [[76, 84, HUT], [128, 50, ANNEX]]) data.buildings.find(b => inside(b.p, x, z)).p = p;
}

export function buildNeighbours({ scene, data, terrain, collider, mats }) {
  const B = new Builder(), G = new Builder(), y = terrain.heightAt, ground = terrain.terrainAt;
  const [, block, box, tan] = SITES.map(([x, z]) => orient(data.buildings.find(b => inside(b.p, x, z)).p)), annex = orient(ANNEX);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), low = r => Math.min(...r.map(p => ground(...p))) - 0.6;
  const text = (words, w, h, color, a, b, m, yy, out) => { const l = len(a, b), p = mix(a, b, m / l), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], s = sign(words, { w, h, color }); s.position.set(p[0] + n[0] * out, yy, p[1] + n[1] * out); s.rotation.y = Math.atan2(n[0], n[1]); scene.add(s); };
  /** Wall a->b seen from its outward side: at(m) is m metres along it. */
  const wall = (a, b) => { const l = len(a, b), at = m => mix(a, b, m / l); return { l, at, slab: (m0, m1, y0, y1, o0, o1, c, t) => B.beam(at(m0), at(m1), y0, y1, o0, o1, c, t), glass: (m0, m1, y0, y1, o = 0.2) => { B.beam(at(m0 - 0.08), at(m1 + 0.08), y0 - 0.08, y1 + 0.08, 0, o - 0.06, '#e4e5e1'); G.pane(at(m0), at(m1), y0, y1, o, GLASS, 1 + (Math.round(m0 * 7) % 9)); } }; };
  /** Window row: panes `w` wide at every `step`, inside m0..m1. */
  const row = (W, m0, m1, y0, y1, w, step) => { const n = Math.floor((m1 - m0) / step), pad = (m1 - m0 - n * step + step - w) / 2; for (let i = 0; i < n; i++) W.glass(m0 + pad + i * step, m0 + pad + i * step + w, y0, y1); };
  const rail = (ring, y0, h = 1) => ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], n = Math.ceil(len(a, b) / 1.6); for (const v of [h * 0.5, h]) B.beam(a, b, y0 + v - 0.03, y0 + v, -0.32, -0.28, RAIL); for (let k = 0; k < n; k++) { const p = mix(a, b, k / n); B.box(p[0], y0, p[1], 0.05, h, 0.05, 0, RAIL); } });
  const flags = (at, n, y0, tall) => { for (let i = 0; i < n; i++) { const [x, z] = at(i), c = ['#46537a', '#e9e9e4', '#a9adb5'][i]; B.cyl(x, z, y0, y0 + tall, 0.05, 0.03, 6, '#d9dcdc'); const f = [[x, y0 + tall - 0.75, z], [x + 0.2, y0 + tall - 1, z + 0.85], [x + 0.2, y0 + tall - 0.4, z + 0.85], [x, y0 + tall - 0.1, z]]; B.quad(...f, c); B.quad(f[3], f[2], f[1], f[0], c); } }; // plain cloth, no emblems

  // Station annex: two storeys, dark panels, a rounded entrance bay, then pale panels with ribbon windows
  {
    const [N, , , S] = ANNEX, W = wall(S, N), g = y(113.6, 49), top = g + 7.4, lo = low(annex);
    B.prism(annex, lo, top, PALE, { top: '#9a9d9b' }); collider.solid(annex);
    W.slab(0, W.l, top - 0.55, top + 0.35, 0, 0.18, LIGHT); rail(annex, top, 1.1);
    for (const [m0, m1] of [[9.6, 14.2], [18.9, W.l]]) { W.slab(m0, m1, lo, top - 0.55, 0, 0.12, DARK); for (let v = g + 0.5; v < top - 0.8; v += 0.55) W.slab(m0, m1, v, v + 0.05, 0.12, 0.14, tint(DARK, 0.7)); }
    row(W, 0.4, 9.2, g + 4.5, g + 6, 1.35, 1.5); row(W, 0.4, 9.2, g + 1, g + 2.6, 1.35, 1.5); W.slab(0, 9.6, g + 3.3, g + 3.6, 0, 0.16, '#a9adad');
    for (let i = 0; i < 4; i++) W.glass(10.2, 11.8, g + 2.2 + i * 1.05, g + 2.75 + i * 1.05, 0.2); row(W, 19.5, 23.6, g + 4.6, g + 5.9, 1.5, 2);
    // Entrance: pale piers, recessed glass and a half-round canopy standing above the roof line
    W.slab(14.2, 18.9, lo, top - 0.5, 0, 0.35, LIGHT); W.glass(15, 18.1, g + 0.1, g + 2.6, 0.4); W.glass(15, 18.1, g + 3.5, g + 6, 0.4);
    const c = W.at(16.5), R = 3.2, half = r => orient(Array.from({ length: 17 }, (_, i) => { const t = (i / 16) * Math.PI; return [c[0] - Math.sin(t) * r * 0.75, c[1] - Math.cos(t) * r]; }));
    B.prism(half(R), top - 0.9, top + 0.25, LIGHT, { bottom: '#b7b9b5' }); B.prism(half(R + 0.15), top + 0.25, top + 0.4, PALE); B.prism(half(1.9), g + 2.75, g + 2.95, PALE, { bottom: PALE });
    for (const m of [14.6, 18.5]) { const p = W.at(m), q = [p[0] - 1.3, p[1]]; B.cyl(...q, g - 0.2, top - 0.9, 0.2, 0.2, 12, LIGHT); collider.circle(...q, 0.22); }
    flags(i => [c[0] + 1.5, c[1] - 1.8 + i * 1.8], 3, top + 0.3, 3.4);
    annex.forEach((a, i) => { const s = wall(a, annex[(i + 1) % 4]); if (s.l < 20) row(s, 1, s.l - 1, g + 4.5, g + 6, 1.4, 2.4); });
  }

  // Salmon block: three slabs joined by a spine, with a banded drum on the north side
  {
    const g = y(113.6, 90), lo = low(block), x = z => 127 - (4.1 * (z - 78.5)) / 62.8, H = g + 11.8, ring = (x0, z0, x1, z1) => orient([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    for (const [z0, z1] of [[85, 96.5], [108, 120], [131.3, 143.2]]) {
      const r = ring(x((z0 + z1) / 2), z0, 143, z1); B.prism(r, lo, H, SALMON, { top: '#6f9a7c' }); collider.solid(r); r.forEach((a, i) => B.beam(a, r[(i + 1) % 4], H, H + 0.8, -0.3, 0.04, SALMON));
      r.forEach((a, i) => { const b = r[(i + 1) % 4], W = wall(a, b); if (W.l > 14) for (let f = 0; f < 4; f++) { W.slab(1.4, W.l - 1.4, g + 0.7 + f * 2.85, g + 2.5 + f * 2.85, 0, 0.05, '#cfcac0'); row(W, 1.4, W.l - 1.4, g + 1 + f * 2.85, g + 2.3 + f * 2.85, 1.7, 2.1); } // long sides: ribbons
        else if (a[0] < 130 && b[0] < 130) { W.slab(2.2, W.l - 2.2, g + 0.4, H - 0.9, 0, 0.08, '#c5c8c6'); for (let f = 0; f < 4; f++) row(W, 2.2, W.l - 2.2, g + 1 + f * 2.85, g + 2.4 + f * 2.85, 1.3, 2.5); } }); // street end: pale panel with a grid
    }
    for (const r of [ring(131, 96.5, 135, 131.3), ring(135, 96.5, 142, 104.5), ring(135, 120, 142, 127.5)]) { B.prism(r, lo, g + 8.8, tint(SALMON, 0.94), { top: '#6f9a7c' }); collider.solid(r); }
    const drum = orient(Array.from({ length: 41 }, (_, i) => { const t = (i / 40) * Math.PI; return [135 + Math.cos(t) * 9.5, 85.2 - Math.sin(t) * 6.7]; })), n = 9, h0 = lo, h1 = g + 7.8;
    for (let i = 0; i < n; i++) B.prism(drum, i ? h0 + ((h1 - h0) * i) / n : h0, h0 + ((h1 - h0) * (i + 1)) / n, i % 2 ? '#7d8185' : '#d8d8d3', { top: i === n - 1 ? '#a5a8a6' : null }); collider.solid(drum);
    for (const i of [6, 12, 20, 28, 34]) { const a = drum[i], b = drum[i + 1]; for (const v of [g + 1.6, g + 5.2]) B.beam(mix(a, b, 0.15), mix(a, b, 0.85), v, v + 1.2, 0, 0.05, '#2f3a40'); }
  }

  // Two-storey police box: dark brick under broad concrete bands, blue sign, steps up from the pavement
  {
    const g = y(83.8, 85) + 0.7, lo = low(box), front = HUT.slice(0, 2), hut = orient(HUT), grow = (r, d) => { const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]); return r.map(p => [p[0] + Math.sign(p[0] - c[0]) * d, p[1] + Math.sign(p[1] - c[1]) * d]); };
    B.prism(hut, lo, g + 6, BRICK); collider.solid(hut);
    B.prism(grow(hut, 1), g + 2.7, g + 3.8, CONCRETE, { bottom: tint(CONCRETE, 0.7) }); B.prism(grow(hut, 0.8), g + 5.6, g + 6.5, CONCRETE, { bottom: tint(CONCRETE, 0.7), top: '#a9a69c' });
    const E = wall(...front); row(E, 0.6, 3.6, g + 1, g + 2.3, 1.3, 1.5); row(E, 7.2, 10.6, g + 1, g + 2.3, 1.5, 1.7); E.glass(4.8, 6.2, g + 0.05, g + 2.3); row(E, 0.6, 10.6, g + 4.1, g + 5.4, 1.4, 1.7);
    E.slab(5, 10.2, g + 2.75, g + 3.75, 1, 1.12, '#2458a0'); text(['파출소  POLICE'], 4, 0.6, '#f3f5f6', ...front, 7.6, g + 3.25, 1.14);
    flags(i => [82, 81.8 + i * 1.3], 3, g + 3.6, 2.9);
    const d = E.at(5.5), foot = y(84.2, d[1]), n = Math.max(1, Math.round((g - foot) / 0.17)); for (let i = 0; i < n; i++) B.box(d[0] + 0.45 + (n - i) * 0.16, foot - 0.3, d[1], (n - i) * 0.32 + 0.9, 0.3 + (i + 1) * ((g - foot) / n), 2.4, 0, '#b9b4a8');
    for (const s of [-1.3, 1.3]) { const a = [d[0] + 0.2, d[1] + s], b = [d[0] + 1.1 + n * 0.32, d[1] + s]; B.beam(a, b, [g + 0.85, foot + 0.85], [g + 0.9, foot + 0.9], -0.025, 0.025, RAIL); for (const [p, v] of [[a, g], [b, foot]]) B.box(p[0], v - 0.2, p[1], 0.05, 1.1, 0.05, 0, RAIL); }
    collider.solid(orient([[d[0], d[1] - 1.3], [d[0] + 1 + n * 0.32, d[1] - 1.3], [d[0] + 1 + n * 0.32, d[1] + 1.3], [d[0], d[1] + 1.3]]));
  }

  // Tan stone-clad building, lifted on white columns towards the street
  {
    const g = y(80, 130), lo = low(tan), top = g + 10.4, e = [[77, 112.5], [75.5, 148.5]], back = orient([[73, 112.8], [71.5, 148.2], [53, 146.5], [54.5, 113]]);
    B.prism(back, lo, top - 0.2, '#8e8a80'); B.prism(tan, g + 3.2, top, SAND, { top: '#8f8456', bottom: '#d8d6cf' }); collider.solid(back);
    // Its roof is a planted terrace between white walls, with a skylight at the north end
    tan.forEach((a, i) => B.beam(a, tan[(i + 1) % 4], top, top + 0.9, -0.5, 0.02, LIGHT)); B.beam([68.5, 148], [69.5, 113], top, top + 0.7, -0.2, 0.2, LIGHT); B.box(68, top, 116, 14, 0.8, 5, 0.03, '#6f8f9c');
    const W = wall(...e), f = wall([73, 112.8], [71.5, 148.2]); row(f, 1, f.l - 1, g + 0.4, g + 2.8, 2.6, 3); for (let i = 0; i <= 7; i++) { const p = W.at(0.5 + (i * (W.l - 1)) / 7), q = [p[0] - 0.5, p[1]]; B.box(...[q[0], Math.min(ground(...q), g) - 0.4, q[1]], 0.6, g + 3.8 - Math.min(ground(...q), g), 0.6, 0, '#e4e4df'); collider.circle(...q, 0.35); }
    W.slab(5.5, 8.5, g + 4.6, g + 8.6, 0, 0.06, '#3d3a35'); for (let v = g + 4.7; v < g + 8.5; v += 0.35) W.slab(5.5, 8.5, v, v + 0.12, 0.06, 0.14, '#6b6255');
  }

  // Iron railing on a low brick wall along the east pavement, open at the block's own drive
  for (const [z0, z1] of [[84, 97.5], [104.5, 146]]) for (let z = z0; z < z1; z += 3) {
    const e = Math.min(z1, z + 3), X = q => 113.1 - (q - 84) * 0.012, a = [X(z), z], b = [X(e), e], h = [y(...a), y(...b)], up = v => h.map(k => k + v);
    B.beam(a, b, up(-0.7), up(0.55), -0.14, 0.14, '#8a5f50', '#b7b2a6'); for (const v of [0.75, 1.75]) B.beam(a, b, up(v), up(v + 0.05), -0.025, 0.025, IRON); B.box(...[a[0], h[0] - 0.3, a[1]], 0.3, 2.3, 0.3, 0, '#8a5f50', '#b7b2a6');
    for (let k = 1; k < 10; k++) { const p = mix(a, b, k / 10); B.box(p[0], h[0] + (h[1] - h[0]) * (k / 10) + 0.55, p[1], 0.03, 1.35, 0.03, 0, IRON); } collider.wall(a, b, 0.16);
  }
  scene.add(B.mesh(mats.solid), G.mesh(mats.glass, false));
}
