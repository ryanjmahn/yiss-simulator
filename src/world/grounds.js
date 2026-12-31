// The slope in front of the school, traced from street pictures: lawn with its long steps, walkway, planted bank, drive, guardhouse and gate.
import * as THREE from 'three';
import { clip, inside, lineDist, offset, orient, resample, rng } from './geo.js';
import { PLAZA } from './layout.js';
import { sign, surface, tint } from './mesh.js';

const RED = '#b5472f', BAND = '#9f3f2e', ASPHALT = '#54585c', GUTTER = '#a9a8a2', KERB = '#cfd0cb', PALE = '#d6c8b3', PAVER = '#b9b4a8', WL = '#f2f2ee', YEL = '#e3a92c', TRAV = '#dccfb9', FIN = '#a69b8d', DARK = '#3b4448', CAP = '#d6c79c', CREAM = '#f6e8d6', RUBBLE = '#a08c74', SLAB = '#8b95a3', LAWN = '#829b43', EARTH = '#7f6f4c', HEDGE = '#5a7a35', HEDGE2 = '#6b8a3c';
surface('asphalt', ASPHALT, RED, BAND); surface('paver', PAVER, SLAB); surface('stone', CAP, CREAM, '#dccab6', PALE, GUTTER, KERB, '#d3c1b2', '#8f8a80'); surface('travertine', TRAV); surface('splitface', RUBBLE); surface('timber', FIN, '#4a2f22'); surface('turf', LAWN); surface('ground', EARTH); surface('leafy', HEDGE, HEDGE2);
const R = rng(23);

export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const out = (a, b, q, d) => { const l = len(a, b); return [q[0] + ((b[1] - a[1]) / l) * d, q[1] - ((b[0] - a[0]) / l) * d]; };
export const part = (a, b, m0, m1) => { const l = len(a, b); return [lerp(a, b, m0 / l), lerp(a, b, m1 / l)]; };

export function buildGrounds({ scene, layout, terrain, collider, greens }, B, G, F) {
  const { lawn, drive: D, rim, screen } = layout, y = terrain.heightAt, long = (D.length - 1) * 2;
  const green = (kind, x, yy, z, h, w, col) => greens.push({ kind, x, y: yy, z, h, w, col });
  const tree = (kind, x, z, h, w, col) => { green(kind, x, y(x, z), z, h, w, col); collider.circle(x, z, 0.28); };
  const bush = (x, z, h, w, yy = y(x, z), col) => green('bush', x, yy - 0.05, z, h, w, col);
  const drape = lift => q => y(...q) + lift;

  // Along the drive: s metres from the street, o metres to the right of someone walking up.
  const nrm = D.map((_, i) => { const a = D[Math.max(0, i - 1)], b = D[Math.min(D.length - 1, i + 1)], l = len(a, b); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const at = (s, o) => { const i = Math.min(D.length - 2, Math.max(0, Math.floor(s / 2))), t = s / 2 - i, p = lerp(D[i], D[i + 1], t), n = lerp(nrm[i], nrm[i + 1], t); return [p[0] + n[0] * o, p[1] + n[1] * o]; };
  const S = (x, z) => { const h = lineDist(D, x, z); return (h.i + h.t) * 2; }, w = s => layout.lane(Math.min(1, s / long)) + 1.35;
  const run = (s0, s1, o, step = 1) => { const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / step)); return Array.from({ length: n + 1 }, (_, i) => { const s = s0 + ((s1 - s0) * i) / n; return at(s, typeof o === 'function' ? o(s) : o); }); };
  /** Painted patch between two side offsets, laid on the slope. */
  const patch = (s0, s1, o0, o1, lift, col, step = 1, across = 4) => {
    const f = o => (typeof o === 'function' ? o : () => o), [a, b] = [f(o0), f(o1)], n = Math.max(1, Math.ceil((s1 - s0) / step));
    const P = (i, k) => { const s = s0 + ((s1 - s0) * i) / n, q = at(s, a(s) + ((b(s) - a(s)) * k) / across); return [q[0], y(...q) + lift, q[1]]; };
    for (let i = 0; i < n; i++) for (let k = 0; k < across; k++) F.quad(P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k), col);
  };
  const line = (pts, col, half = 0.06, lift = 0.125) => F.strip(resample(pts, 1), -half, half, y, lift, col);
  const top = S(51.9, -5), HOUSE = S(56.1, 49), hedge = (pts, h, half, col = HEDGE2) => {
    for (let i = 0; i < pts.length - 1; i++) { const [ya, yb] = [y(...pts[i]), y(...pts[i + 1])]; B.beam(pts[i], pts[i + 1], [ya - 0.3, yb - 0.3], [ya + h, yb + h], -half, half, HEDGE, HEDGE2); }
    collider.walls(pts, false, half);
    resample(pts, 0.5).forEach(q => { const yy = y(...q); for (const [d, g] of [[-half, h * 0.55], [half, h * 0.55], [0, h * 0.85]]) green('sprig', q[0] + d + R() * 0.12, yy + g + R() * 0.08, q[1] + d * 0.4, 0.4, 0.55, col); });
  };

  theLawn(); bank(); road(); gate(); forecourtPaint();

  // The staircase in the grass: long pale stones across the slope with a lawn terrace behind each, and the walkway beside them
  function theLawn() {
    const N = 0.25, xs = lawn.area.map(p => p[0]), zs = lawn.area.map(p => p[1]), h = (x, z) => (terrain.lawnAt(x, z) ?? y(x, z)) - 0.01;
    const lineAt = (x, z) => { const q = lineDist(lawn.path, x, z); return [q.px, q.pz]; };
    const side = (a, b, x, z) => { const l = len(a, b); return [((x - a[0]) * (b[1] - a[1]) - (z - a[1]) * (b[0] - a[0])) / l, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / l]; };
    // Under the winding path the turf dips just below the treads laid on it.
    const turf = ([x, z]) => (lineDist(lawn.path, x, z).d < 1.25 ? Math.min(h(x, z), y(...lineAt(x, z)) + 0.02) : inside(lawn.climb, x, z) ? Math.min(...[[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([a, b]) => h(x + a, z + b))) - 0.06 : h(x, z));
    for (let x = Math.min(...xs); x < Math.max(...xs); x += N) for (let z = Math.min(...zs); z < Math.max(...zs); z += N) {
      const c = [[x, z], [x + N, z], [x + N, z + N], [x, z + N]], n = c.filter(q => inside(lawn.area, ...q)).length; if (lineDist(lawn.path, x + N / 2, z + N / 2).d < 1) continue;
      const cut = n && lawn.steps.find(({ a, b }) => { const o = side(a, b, x + N / 2, z + N / 2); return o[1] > -0.2 && o[1] < len(a, b) + 0.2 && Math.abs(o[0]) < 0.45; });
      if (cut) { // split along the wall, so that each side keeps its own level right up to the stone
        const { a, b } = cut, l = len(a, b), way = [(a[1] - b[1]) / l, (b[0] - a[0]) / l];
        for (const s of [1, -1]) { let r = clip(c, a, way.map(v => v * s)); if (r.length < 3) continue; const past = q => { const o = side(a, b, ...q)[0] * s; return o < 0.21 ? out(a, b, q, s * (0.21 - o)) : q; }; F.flat(r, q => turf(past(q)), LAWN); }
        continue;
      }
      if (n === 4) { F.quad(...[3, 2, 1, 0].map(i => [c[i][0], turf(c[i]), c[i][1]]), LAWN); continue; }
      if (!n && lineDist(lawn.area, x + N / 2, z + N / 2, true).d > N) continue;
      let r = lawn.area; for (const [o, d] of [[c[0], [-1, 0]], [c[2], [1, 0]], [c[0], [0, -1]], [c[2], [0, 1]]]) r = clip(r, o, d); // edge cells are cut to the outline, so it runs smooth
      if (r.length > 2) F.flat(r, q => (inside(lawn.area, ...q) ? turf(q) : turf([q[0] + (x + N / 2 - q[0]) * 0.2, q[1] + (z + N / 2 - q[1]) * 0.2])), LAWN);
    }
    // The winding staircase: straight parallel steps of cream stone, low square lights at the grass edge, shrubs and pines on the south side
    lawn.treads.forEach((r, k) => {
      const t = y(...lerp(r[0], r[2], 0.5)) + 0.02, bed = Math.min(...r.map(q => y(...out(r[0], r[1], q, 0.3))), ...r.map(q => y(...out(r[0], r[1], q, -0.3))), t - 0.3); B.prism(orient(r), bed - 0.15, t, '#dccab6', { top: CREAM });
      if (k % 9 === 5) { const q = lerp(r[0], r[3], -0.09), h = y(...q); B.box(q[0], h - 0.1, q[1], 0.16, 0.45, 0.16, 1.13, '#8d877c', '#efe6cf'); collider.circle(...q, 0.12); }
      if (k > 1 && k < lawn.treads.length - 1) for (let i = 0; i < 4; i++) { const q = lerp(r[3], r[0], -(0.75 + R() * 2.8) / len(r[0], r[3])), h = 0.55 + R() * 0.45; if (!inside(lawn.climb, ...q) && lineDist(lawn.climb, ...q, true).d > 0.45 && !inside(layout.campus, ...q) && lineDist(lawn.path, ...q).d > 1.8) bush(q[0], q[1], h, h * 1.7, y(...q), R() < 0.25 ? '#8a9a45' : '#5f8038'); }
    });
    for (const [k, { a, b, top }] of lawn.steps.entries()) { // level cap on a split-stone face, bedded below the lowest turf along it
      const under = resample([a, b], 0.3).flatMap(q => [-1, 1].map(s => y(...out(a, b, q, s * 0.3))));
      B.beam(a, b, Math.min(...under, top - 0.4) - 0.2, top - 0.09, -0.15, 0.15, RUBBLE); B.beam(a, b, top - 0.09, top + 0.01, -lawn.cap, lawn.cap, CAP);
      if (!k) for (const q of resample(part(a, b, 0.5, len(a, b) - 0.3), 0.4)) green('sprig', ...(g => [g[0], PLAZA + 0.2, g[1]])(out(a, b, q, -0.3)), 0.42, 0.5, '#6b8a3c'); // clipped ivy on the apron side
    }
    const P = lawn.path; F.strip(P, -1.1, 1.1, y, 0.03, i => (i % 6 ? PALE : '#c3b8a5'), 2);
    for (const o of [-1.14, 1.14]) { const e = offset(P, o); for (let i = 0; i < e.length - 1; i++) { const [p, q] = [terrain.path.y[i], terrain.path.y[i + 1]]; B.beam(e[i], e[i + 1], [p - 0.5, q - 0.5], [p + 0.07, q + 0.07], -0.06, 0.06, '#a9a297'); } }
    F.flat(lawn.apron, PLAZA + 0.045, SLAB);
    // Planting bed inside the apron and bollards along its kerb
    const bed = [[28.1, -6.3], [28.9, -8.9], [30.5, -11.5], [32.2, -13], [33.5, -13], [32.6, -10.8], [30.8, -7.4], [29.2, -5.2]], arc = resample([[26.2, -3.6], [26.5, -6], [27.6, -9.6], [29.4, -12.4], [31.8, -14.5], [34.8, -15.8], [38, -16.1], [41, -15.5]], 1); for (let i = 0; i < arc.length - 1; i++) B.beam(arc[i], arc[i + 1], PLAZA - 0.1, PLAZA + 0.13, -0.16, 0.06, KERB); F.strip(offset(arc, -0.3), -0.2, 0.2, y, 0.08, GUTTER); F.flat(bed, PLAZA + 0.2, EARTH); bed.forEach((a, i) => { const b = bed[(i + 1) % bed.length]; B.beam(a, b, PLAZA, PLAZA + 0.22, -0.08, 0.08, SLAB); collider.wall(a, b, 0.1); });
    for (let i = 0; i < 90; i++) { const x = 27 + R() * 7, z = -14 + R() * 9.5; if (inside(bed, x, z)) bush(x, z, 0.8 + R() * 0.45, 1.5, PLAZA + 0.2); }
    for (const q of resample([[40.4, -15], [37.6, -15.5], [34.4, -14.8]], 2.1)) { B.cyl(...q, PLAZA, PLAZA + 0.85, 0.075, 0.075, 8, '#2c3134'); for (const h of [0.68, 0.76]) B.cyl(...q, PLAZA + h, PLAZA + h + 0.035, 0.08, 0.08, 8, YEL); collider.circle(...q, 0.09); }
    // Trees on the lawn and between walkway and drive
    for (const [k, x, z, h, wd, c] of [['maple', 43.4, -0.6, 4.6, 4.6, '#b04a30'], ['zelkova', 41.6, 7, 6.4, 6.2, '#d1a03c'], ['maple', 43.1, 3.4, 4.2, 3.8, '#c98a35'], ['maple', 43, 8.6, 3.2, 2.4, '#b9a13e'], ['maple', 33.2, 20.6, 3, 2.8, '#c4683f'], ['cherry', 39.8, 24.4, 4.6, 4.2, '#bd5a36'], ['pine', 30.6, 7.4, 1.6, 1.2, '#52704a']]) tree(k, x, z, h, wd, c);
  }

  // Planted bank below the plaza railing, held by a tall screen of gold stakes under trumpet vine
  function bank() {
    // Measured: about 4.1 m of screen above a grass verge, posts 5.5 m apart, fifteen gold stakes between two posts
    const front = offset(screen, -0.45), foot = q => y(...q), tops = terrain.screenTop, cap = (x, z) => { const q = lineDist(screen, x, z); return tops[q.i] + (tops[q.i + 1] - tops[q.i]) * q.t; }, ring = terrain.slope;
    { const N = 0.5, xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), on = c => q => [q[0] + (c[0] - q[0]) * 0.01, q[1] + (c[1] - q[1]) * 0.01]; // in small cells, so that the turf is where the feet are
      for (let x = Math.min(...xs); x < Math.max(...xs); x += N) for (let z = Math.min(...zs); z < Math.max(...zs); z += N) {
        let r = ring; for (const [o, d] of [[[x, z], [-1, 0]], [[x + N, z + N], [1, 0]], [[x, z], [0, -1]], [[x + N, z + N], [0, 1]]]) r = clip(r, o, d); if (r.length < 3) continue;
        const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]); F.flat(r, q => terrain.heightAt(...on(c)(q)), LAWN);
      }
      for (const e of [[ring[0], ring.at(-1)], [ring[4], ring[5]]]) { const p = resample(e, 0.5), mid = lerp(ring[2], ring.at(-8), 0.5), h = q => y(...lerp(q, mid, 0.03)); for (let i = 0; i < p.length - 1; i++) B.beam(p[i], p[i + 1], PLAZA - 5.5, [h(p[i]), h(p[i + 1])], -0.12, 0.12, HEDGE); collider.walls(p, false, 0.15); } // closed at both ends
    }
    { const N = 0.25, xs = screen.map(p => p[0]), zs = screen.map(p => p[1]), h = (x, z) => terrain.verge(x, z) ?? terrain.terrainAt(x, z); // the verge, drawn over the coarse ground
      for (let x = Math.min(...xs) - 4; x < Math.max(...xs) + 4; x += N) for (let z = Math.min(...zs) - 4; z < Math.max(...zs) + 4; z += N) {
        const m = [x + N / 2, z + N / 2]; if (terrain.verge(...m) === null || lineDist(lawn.path, ...m).d < 1.12) continue;
        F.quad(...[[x, z + N], [x + N, z + N], [x + N, z], [x, z]].map(q => [q[0], h(...q) + 0.015, q[1]]), LAWN);
      } }
    { // Clipped hedge letters on the bank, read from the drive: clear in the 2022 and 2023 aerials, faint in the 2025 one. Strokes on a 2 by 4 grid.
      const FONT = { Y: [[0, 4, 1, 2, 2, 4], [1, 2, 1, 0]], I: [[1, 4, 1, 0]], S: [[2, 4, 0, 4, 0, 2, 2, 2, 2, 0, 0, 0]], G: [[2, 4, 0, 4, 0, 0, 2, 0, 2, 2, 1, 2]], U: [[0, 4, 0, 0, 2, 0, 2, 4]], A: [[0, 0, 0, 3, 1, 4, 2, 3, 2, 0], [0, 2, 2, 2]], R: [[0, 0, 0, 4, 2, 4, 2, 2, 0, 2], [1, 2, 2, 0]], D: [[0, 0, 0, 4, 1, 4, 2, 3, 2, 1, 1, 0, 0, 0]], N: [[0, 0, 0, 4, 2, 0, 2, 4]] };
      const row = resample(rim.slice(3, 8), 0.1), up = lineDist(screen, ...out(row[0], row[1], row[0], 1)).d < lineDist(screen, ...row[0]).d ? 1 : -1, m0 = row.length - 32, spot = (m, v) => { const i = Math.max(1, Math.min(row.length - 2, Math.round(m0 - m * 10))); return out(row[i - 1], row[i + 1], row[i], up * (2.7 - v * 0.47)); };
      [...'YISS GUARDIANS'].forEach((c, n) => (FONT[c] ?? []).forEach(s => { for (let k = 0; k + 3 < s.length; k += 2) {
        const [a, b] = [spot(n * 1.62 + s[k] * 0.55, s[k + 1]), spot(n * 1.62 + s[k + 2] * 0.55, s[k + 3])]; B.beam(a, b, [y(...a) - 0.2, y(...b) - 0.2], [y(...a) + 0.5, y(...b) + 0.5], -0.16, 0.16, HEDGE, '#8fb052');
      } })); }
    const slats = resample(screen, 0.33), post = resample(screen, 5.5);
    for (let i = 0; i < screen.length - 1; i++) { const [a, b] = [front[i], front[i + 1]]; B.beam(screen[i], screen[i + 1], [foot(a) - 0.6, foot(b) - 0.6], [tops[i], tops[i + 1]], -0.1, 0.02, '#4b6a30'); }
    slats.forEach((p, i) => {
      const q = slats[i + 1]; if (!q) return; const g = foot(out(p, q, p, 0.4)), H = cap(...p) - g, m = out(p, q, p, 0.22), n = out(p, q, p, 0.16), rot = Math.atan2(q[1] - p[1], q[0] - p[0]);
      B.box(n[0], g - 0.1, n[1], 0.07, H * (i % 4 === 1 ? 0.42 + ((i * 7) % 5) * 0.045 : 0.2 + ((i * 7) % 5) * 0.03), 0.07, rot, '#c8a45f'); if (i % 3 === 0) B.box(n[0], g + H * (0.1 + ((i * 5) % 7) * 0.07), n[1], 0.3, 0.17, 0.14, rot, '#cfa94f');
      for (let k = 0; k < 15; k++) { const o = lerp(m, q, R() * 0.5); green('sprig', o[0], g + H * (0.2 + k * 0.053 + R() * 0.06), o[1], 0.34, 0.42, R() < 0.05 ? '#b8a24a' : ['#86ad4c', '#97bd59', '#73993f'][k % 3]); }
      if (R() < 0.55) { const o = out(p, q, p, 0.42); green('sprig', o[0], g + H * (0.62 + R() * 0.34), o[1], 0.26, 0.3, '#f0641e'); }
    });
    resample(screen, 0.45).forEach((p, i) => green('sprig', p[0] - 0.2 + R() * 0.3, cap(...p) - 0.12, p[1], 0.5 + R() * 0.3, 0.75, ['#86ad4c', '#97bd59', '#73993f'][i % 3]));
    for (const [x, z, h] of [[41.8, 57.2, 2.6], [43.6, 60, 3.2], [45.6, 61.8, 2.4], [29.2, 33.4, 2.8]]) green('pine', x, y(x, z), z, h, h * 0.75, '#52704a'); // the vine rolls over the top
    for (const p of post) B.box(p[0], foot(p) - 1, p[1], 0.2, cap(...p) + 0.7 - foot(p), 0.42, 0.6, '#66645a');
    collider.walls(screen, false, 0.3);
    // Clipped shrubs, stones and a few trees on the slope, thickest at the north end where the bank runs out
    for (let i = 0; i < 1100; i++) {
      const x = 24 + R() * 30, z = 18.3 + R() * 48, d = lineDist(rim, x, z), p = lineDist(lawn.path, x, z).d; if (inside(layout.campus, x, z) || d.d > 9 || (d.d < 3.4 && z > 33 && z < 60) || p < 1.7 || lineDist(screen, x, z).d < 0.5 || !(inside(ring, x, z) || (z < 29 && x < 36.5))) continue;
      const yy = y(x, z), h = 0.6 + R() * 0.6; bush(x, z, h, h * 1.7, yy, R() < 0.08 ? '#b8893a' : R() < 0.05 ? '#a8502f' : ['#6f9140', '#86a84e', '#5f8038'][i % 3]);
    }
    for (const [x, z] of [[33.8, 20.4], [31, 21.8], [34.6, 24.6]]) B.cyl(x, z, y(x, z) - 0.2, y(x, z) + 0.45, 0.55, 0.3, 6, '#8f8a80');
    tree('pine', 29.2, 24.2, 6.2, 4.4, '#46663f'); tree('cherry', 27.3, 21.3, 7, 7.4, '#c26f32'); tree('pine', 32.6, 22.6, 3, 2.4, '#52704a');
    for (const [x, z, k, c] of [[29.4, 34.2, 'maple', '#b9a13e'], [33.6, 42.2, 'maple', '#cc7d36'], [39.2, 51.4, 'maple', '#94a04c'], [44.8, 60.6, 'maple', '#c98a35']]) green(k, x, PLAZA - 0.6, z, 4, 3.4, c);
    // Three flagpoles between the cafeteria and the bank
    ['#ffffff', '#27417a', '#a3283a'].forEach((col, i) => { const [x, z] = [25.8 + i * 0.35, 20.4 + i * 1.5]; B.cyl(x, z, PLAZA - 1, PLAZA + 11, 0.08, 0.04, 8, '#e4e7e8'); B.beam([x, z], [x + 0.5, z + 0.2], [PLAZA + 9.2, PLAZA + 8.6], [PLAZA + 10.8, PLAZA + 9.9], -0.02, 0.02, col); });
  }

  function road() {
    patch(6, top, s => -w(s) - 0.5, s => -w(s), 0.04, GUTTER, 1, 1); patch(6, top, w, s => w(s) + 0.5, 0.04, GUTTER, 1, 1); patch(0, top + 6, s => -w(s), w, 0.04, ASPHALT, 0.5, 12); // runs on over the edge of the level forecourt
    // Yellow lines, from the aerial: they part above the hatching, pass each side of the guardhouse, and meet again on the hill
    const Y1 = [[44.6, 18.5], [43.4, 23.5], [43.25, 28.5], [44.05, 33.5], [45.95, 39.5], [48.65, 45.5], [51.95, 49.5], [56.95, 52.3], [61.45, 54.7], [65.45, 55.9], [72.45, 57.2], [79.45, 58.2], [85.45, 59.3]], Y2 = [[44.6, 18.5], [44.2, 24.5], [44.95, 31.5], [46.95, 35.8], [50.45, 39.5], [55.95, 44], [60.45, 47.3], [64.45, 50.3], [69.45, 52.7], [74.45, 55], [79.45, 57], [85.45, 59.3]];
    // Cars leave on vermilion and arrive on asphalt with red bands; on the hill the bands cross both lanes.
    const side = (s, L) => { let best = 0, bd = 9; for (let o = -7; o < 7; o += 0.2) { const d = lineDist(L, ...at(s, o)).d; if (d < bd) { bd = d; best = o; } } return best; };
    const o1 = s => side(s, Y1) - 0.1, o2 = s => side(s, Y2) + 0.1;
    patch(6, S(50, 47.5), s => -w(s) + 0.1, o1, 0.09, RED, 0.5, 10);
    for (let s = 12; s < top - 4; s += 4.6) { const low = s < S(47, 34); if (s > S(50, 47.5) || !low) patch(s, s + 0.95, low ? s => -w(s) + 0.1 : s => -w(s) + 0.1, low ? o1 : w, 0.095, BAND, 0.5, 10); if (low && s < S(50, 47.5) + 30) patch(s, s + 0.95, o2, s => w(s) - 0.1, 0.095, BAND, 0.5, 10); }
    line(Y1, YEL, 0.09); line(Y2, YEL, 0.09);
    const hatch = (a, b) => { for (let s = a; s < b; s += 1.35) { const [p, q] = [at(s, o1(s)), at(s + 1.7, o2(s + 1.7))]; if (len(p, q) > 0.7) F.strip([p, lerp(p, q, 0.5), q], -0.08, 0.08, y, 0.12, YEL); } };
    hatch(9, S(74.5, 56.5)); hatch(HOUSE + 4.5, S(44.2, 23)); for (let s = S(45.2, 16.5); s < top - 8; s += 6) line(run(s, s + 2.4, 0), YEL, 0.07);
    for (const k of [-1, 1]) {
      line(run(7, top, s => k * (w(s) - 0.12)), WL, 0.07); const e = run(6, top, s => k * (w(s) + 0.62));
      for (let i = 0; i < e.length - 1; i++) { const [a, b] = [y(...e[i]), y(...e[i + 1])]; B.beam(e[i], e[i + 1], [a - 0.4, b - 0.4], [a + 0.16, b + 0.16], -0.13, 0.13, '#bcbdba'); }
    }
    // Forest side: red scalloped edging, then a clipped hedge. Pavement side: low planting, a pinkish stone kerb, and a taller hedge.
    run(8, top, s => w(s) + 0.9, 0.42).forEach(q => { const h = y(...q); B.cyl(...q, h - 0.1, h + 0.24, 0.17, 0.14, 6, '#94503f'); });
    hedge(run(18, top - 1, s => w(s) + 1.65), 0.8, 0.5, '#5f7d39');
    const room = s => lineDist(lawn.path, ...at(s, -w(s))).d - 1.2;
    hedge(run(9, 46, s => -w(s) - Math.min(1.25, room(s) - 0.35)), 0.65, 0.32);
    hedge(run(46, top + 1, s => -w(s) - 1.1), 0.24, 0.38, '#a5ad4f'); { const e = run(46, top + 1, s => -w(s) - Math.min(1.85, room(s) * 0.55)); for (let i = 0; i < e.length - 1; i++) { const [a, b] = [y(...e[i]), y(...e[i + 1])]; B.beam(e[i], e[i + 1], [a - 0.5, b - 0.5], [a + 0.62, b + 0.62], -0.14, 0.14, '#d3c1b2', '#e2d3c6'); } collider.walls(e, false, 0.12); }
    hedge(run(46, top + 1, s => -w(s) - Math.min(2.7, room(s) - 0.4)), 1, 0.45);
    // Street lamps and the speed sign on the forest side
    for (const s of [30, HOUSE + 13, top - 16]) { const p = at(s, w(s) + 1.3), q = at(s, w(s) - 0.4), h = y(...p); B.box(p[0], h, p[1], 0.17, 7, 0.17, 0.4, '#4a4f55'); B.beam(p, q, h + 6.9, h + 7, -0.13, 0.13, '#4a4f55', '#4a4f55'); collider.circle(...p, 0.15); }
    { const s = S(52.3, 12), p = at(s, w(s) + 1.2), h = y(...p), q = at(s - 1, w(s) + 1.2), r = Math.atan2(q[0] - p[0], q[1] - p[1]); B.cyl(...p, h, h + 2.9, 0.045, 0.045, 7, '#4a4f55'); collider.circle(...p, 0.1);
      for (const [rad, col, o] of [[0.33, '#c8322b', 0.06], [0.25, '#f5f5f2', 0.07]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(rad, 24), new THREE.MeshLambertMaterial({ color: col })); m.position.set(p[0] + Math.sin(r) * o, h + 2.6, p[1] + Math.cos(r) * o); m.rotation.y = r; scene.add(m); }
      const t = sign(['15'], { w: 0.36, h: 0.36, color: '#1c1f22', weight: 700, px: 128 }); t.position.set(p[0] + Math.sin(r) * 0.08, h + 2.6, p[1] + Math.cos(r) * 0.08); t.rotation.y = r; scene.add(t); }
    // Raised yellow and white bands with a red approach
    { const s = S(48.2, 9.6); patch(s - 3, s - 1.6, s => -w(s) + 0.2, s => w(s) - 0.2, 0.1, BAND, 0.5, 10); patch(s + 1.6, s + 3, s => -w(s) + 0.2, s => w(s) - 0.2, 0.1, BAND, 0.5, 10); hump(at(s - 1.5, -w(s)), at(s - 1.5, w(s)), at(s + 1.5, w(s)), at(s + 1.5, -w(s))); }
    { const s = S(50, 47); hump(at(s - 0.9, -w(s)), at(s - 0.9, o1(s)), at(s + 0.9, o1(s)), at(s + 0.9, -w(s))); }
    // Down by the street: grating across both lanes, stop lines, lane dashes and arrows
    { const s = S(66.5, 53.8); patch(s - 0.22, s + 0.22, s => -w(s), o1, 0.12, '#6d7273'); patch(s - 0.22, s + 0.22, o2, w, 0.12, '#6d7273'); }
    patch(7, 7.4, s => -w(s) + 0.1, o1, 0.125, WL); { const s = S(55.4, 53); patch(s, s + 0.35, s => -w(s) + 0.1, o1, 0.125, WL); } { const s = S(53, 42.5); patch(s, s + 0.35, o2, s => w(s) - 0.1, 0.125, WL); }
    for (const s of [9, 13, 17]) patch(s, s + 2.2, s => (-w(s) + o1(s)) / 2 - 0.06, s => (-w(s) + o1(s)) / 2 + 0.06, 0.1, WL, 1, 1);
    for (const [k, turn] of [[0.2, 1], [0.8, -1]]) arrow(at(17, -w(17) + (o1(17) + w(17)) * k), at(12, -w(12) + (o1(12) + w(12)) * k), turn);
    const word = (t, x, z, up, wide = 2.3, tall = 3.4) => { const s = S(x, z), o = lineDist(D, x, z).d * (len([x, z], at(s, 3)) < len([x, z], at(s, -3)) ? 1 : -1); paint(t, at(s, o), at(s + (up ? 1 : -1), o), wide, tall); };
    word('SLOW', 41.6, 30.8, false, 3.6, 3.2); word('SLOW', 48.2, 32.2, true, 3.6, 3.2); word('SLOW', 50.5, -2.2, false, 3.8, 3.3);
    { paint('YISS', [54.2, -7], [54.3, -8], 3.3, 3.4); arrow([54.8, -10], [54.2, -14.2], -1); }
  }
  /** Letters stretched along the lane, as road paint is. */
  function paint(text, p, ahead, wide, tall) {
    const m = sign([text], { w: wide, h: tall, color: WL, weight: 600, px: 80 }), l = len(p, ahead), d = [(ahead[0] - p[0]) / l, (ahead[1] - p[1]) / l], g = q => y(...q), a = [p[0] + d[0] * tall / 2, p[1] + d[1] * tall / 2], b = [p[0] - d[0] * tall / 2, p[1] - d[1] * tall / 2];
    const up = new THREE.Vector3(a[0] - b[0], g(a) - g(b), a[1] - b[1]).normalize(), right = new THREE.Vector3(-d[1], 0, d[0]); m.geometry.scale(1, 1, 1);
    m.matrixAutoUpdate = false; m.matrix.makeBasis(right, up, new THREE.Vector3().crossVectors(right, up)).setPosition(p[0], Math.max(g(p), (g(a) + g(b)) / 2) + 0.11, p[1]); scene.add(m);
  }
  /** White lane arrow from a to b; turn -1 left, 1 right, 0 ahead. */
  function arrow(a, b, turn = 0) {
    const l = len(a, b), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], P = (f, r) => [a[0] + d[0] * f - d[1] * r, a[1] + d[1] * f + d[0] * r], shape = (...q) => F.flat(q.map(v => P(...v)), drape(0.115), WL);
    shape([0, -0.1], [0, 0.1], [l - 1.2, 0.1], [l - 1.2, -0.1]);
    if (turn) { shape([l - 1.4, -0.1 * turn], [l - 1.2, 0.1 * turn], [l - 0.5, 0.7 * turn], [l - 0.3, 0.55 * turn]); shape([l - 0.75, 0.95 * turn], [l + 0.05, 0.3 * turn], [l + 0.25, 1.2 * turn]); } else shape([l - 1.4, -0.42], [l - 1.4, 0.42], [l, 0]);
  }
  /** Low hump painted in slanting yellow and white; a-b and d-c are its long sides. */
  function hump(a, b, c, d) {
    const n = Math.round(len(a, b) / 0.62), skew = 0.9 / len(a, b), cl = t => Math.min(1, Math.max(0, t)), h = drape(0.11);
    for (let i = -2; i < n; i++) { const t = i / n, u = (i + 1) / n, q = [lerp(a, b, cl(t + skew)), lerp(a, b, cl(u + skew)), lerp(d, c, cl(u)), lerp(d, c, cl(t))]; if (len(q[0], q[1]) + len(q[2], q[3]) < 0.05) continue; F.quad(...q.map(p => [p[0], h(p), p[1]]), i % 2 ? WL : YEL); }
  }

  function gate() {
    // Guardhouse: dark timber, a pale roof rising toward the street, a wide window on that side, charcoal panels behind
    const roof = [[52.75, 49], [56.05, 44.7], [60.45, 48.3], [57.25, 52.3]], c = [56.6, 48.6], h0 = roof.reduce((t, p) => t + y(...p) / 4, 0), inset = k => roof.map(p => lerp(c, p, k)), body = orient(inset(0.72)), WOOD = '#4a2f22';
    const REAR = tint('#8f9496', 1.7), step = orient(inset(1)); step.forEach((a, i) => { const b = step[(i + 1) % 4]; B.beam(a, b, y(...a) - 0.3, [y(...a) + 0.16, y(...b) + 0.16], -0.16, 0, KERB); }); B.flat(step, q => y(...q) + 0.1, EARTH); B.prism(body, h0 - 0.8, h0 + 3.25, WOOD, { top: null });
    body.forEach((a, i) => { const b = body[(i + 1) % 4], l = len(a, b), east = (a[0] + b[0]) / 2 - c[0], dz = (a[1] + b[1]) / 2 - c[1];
      if (east + dz * 0.2 < -1) { B.beam(a, b, h0 - 0.8, h0 + 3.25, 0, 0.05, REAR); B.beam(...part(a, b, l * 0.12, l * 0.36), h0, h0 + 2.1, 0.05, 0.08, '#8b9092'); B.beam(...part(a, b, l * 0.05, l * 0.42), h0 + 2.35, h0 + 2.47, 0, 0.8, '#d9dcda');
        G.pane(...part(a, b, l * 0.52, l * 0.68), h0 + 1.5, h0 + 2.1, 0.07, '#4c9d97'); for (const v of [1.46, 2.1]) B.beam(...part(a, b, l * 0.51, l * 0.69), h0 + v, h0 + v + 0.05, 0, 0.11, '#e3e6e5'); { const q = out(a, b, lerp(a, b, 0.62), 0.32); B.box(q[0], h0 - 0.3, q[1], 0.95, 1.7, 0.42, Math.atan2(b[1] - a[1], b[0] - a[0]), '#d9dcda'); } return; }
      const [m0, m1] = east > 1 ? [0.125, 0.875] : [0.3, 0.72]; G.pane(...part(a, b, l * m0, l * m1), h0 + 1.25, h0 + 2.55, 0.06, '#4c9d97', 3 + i, [0, l * (m1 - m0), 0.3, 0.7]);
      for (const v of [1.2, 2.55]) B.beam(...part(a, b, l * m0 - 0.05, l * m1 + 0.05), h0 + v, h0 + v + 0.06, 0, 0.12, '#d4d8d8'); for (const m of [m0, (m0 + m1) / 2, m1]) B.beam(...part(a, b, l * m - 0.03, l * m + 0.03), h0 + 1.25, h0 + 2.55, 0, 0.11, '#d4d8d8');
      for (let m = 0.12; m < l; m += 0.24) B.beam(...part(a, b, m, Math.min(l, m + 0.05)), h0, h0 + (m > l * m0 && m < l * m1 ? 1.2 : 3.25), 0, 0.05, '#5e3d2c');
    });
    const slope = q => h0 + 3.12 + ((q[0] - c[0]) * 0.9 + (q[1] - c[1]) * 0.35 + 3.4) * 0.055, r = orient(roof), hi = 0.2;
    r.forEach((a, i) => { const b = r[(i + 1) % 4]; B.beam(a, b, [slope(a), slope(b)], [slope(a) + hi, slope(b) + hi], -0.12, 0, '#e2e3e1'); }); B.flat(r, q => slope(q) + hi - 0.02, '#d3d5d3'); B.flat(r, slope, '#cfd0ce', true); B.flat(inset(0.62), q => slope(q) + hi + 0.01, '#55605f');
    collider.solid(orient(inset(0.95))); { const ring = [...inset(0.88), inset(0.88)[0]]; hedge(resample(ring.slice(1, 4), 0.8).filter(q => len(q, [57.3, 51.6]) > 1.15), 0.75, 0.24); }
    // Hedge island with maples between the lanes, the shaped pine in its stone planter above the house
    bed([[61.45, 53], [63.25, 51.1], [67.45, 52.8], [71.95, 54.8], [72.75, 56], [70.95, 56.3], [65.45, 55.5], [61.95, 54.3]], 0.75); for (const [x, z, h, col] of [[63.4, 52.7, 5, '#b04a30'], [66, 53.7, 5.6, '#c4683f']]) green('maple', x, y(x, z), z, h, h * 0.95, col);
    { const [x, z] = [50, 42.6], h = y(x, z), q = Array.from({ length: 8 }, (_, i) => [x + Math.cos(i * 0.785 + 0.4) * 1.45, z + Math.sin(i * 0.785 + 0.4) * 1.45]); B.prism(orient(q), h - 0.5, h + 0.6, '#b3aa9a', { top: EARTH }); collider.circle(x, z, 1.5);
      B.beam([x, z], [x + 0.35, z + 0.2], [h + 0.5, h + 1.3], [h + 0.66, h + 1.44], -0.08, 0.08, '#5a4030'); // a low pine trained into flat pads
      for (const [dx, dz, up, w] of [[0.1, 0, 1.55, 2.2], [0.9, 0.5, 1.25, 1.7], [-0.9, 0.3, 1.15, 1.8], [0.3, -0.9, 1.2, 1.6], [-0.2, 1, 1.05, 1.6]]) green('bush', x + dx, h + up - 0.3, z + dz, 0.55, w, '#5f8a42'); }
    // Blue posts with raised barrier arms, stone bollards and cones in the hatching
    for (const [p, far, lean] of [[[57.35, 51.95], at(S(57.3, 51.6), -w(S(57.3, 51.6)) - 0.35), [-0.4, 0.5]], [[56.7, 45.7], at(S(57.6, 44.6), w(S(57.6, 44.6)) + 0.6), [0.4, -0.5]]]) {
      const h = y(...p), q = [p[0] + lean[0], p[1] + lean[1]]; for (const e of [p, far]) { B.box(e[0], y(...e) - 0.1, e[1], 0.34, 1.15, 0.34, 0.5, '#516ba9'); collider.circle(...e, 0.22); }
      for (let i = 0; i < 6; i++) B.beam(lerp(p, q, i / 6), lerp(p, q, (i + 1) / 6), [h + 0.95 + i * 0.62, h + 1.57 + i * 0.62], [h + 1.07 + i * 0.62, h + 1.69 + i * 0.62], -0.05, 0.05, i % 2 ? '#c8322b' : '#f3f1ea');
    }
    for (const [x, z] of [[74.6, 56.3], [76.7, 56.9], [78.9, 57.7]]) { const h = y(x, z); B.cyl(x, z, h - 0.1, h + 0.6, 0.2, 0.2, 12, '#8f8a80', '#cfc6b6'); for (const v of [0.4, 0.5]) B.cyl(x, z, h + v, h + v + 0.03, 0.206, 0.206, 12, '#b99a52'); collider.circle(x, z, 0.22); }
    cone(80.4, 58.2); cone(40.8, -27.4); cone(42.6, -27.7); cone(44.2, -28.2); cone(47.2, -26.6);

    // Weathered fins and stone-look slabs, in the places the aerial shows: two lengths south of the footpath, one north of the drive
    const FINWOOD = tint('#a08f7f', 1.35), low = pts => Math.min(...pts.map(p => y(...p))), fins = (a, b, ha, hb) => { const n = Math.round(len(a, b) / 0.3), H = t => ha + (hb - ha) * t; for (let i = 0; i < n; i++) B.beam(lerp(a, b, i / n), lerp(a, b, (i + 0.38) / n), low([a, b]) - 0.6, H((i + 0.5) / n), -0.02, 0.16, FINWOOD); B.beam(a, b, low([a, b]) - 0.6, [ha - 0.06, hb - 0.06], -0.14, -0.05, FINWOOD); for (let v = 0.35; v < 4; v += 0.55) { const t = Math.min(ha, hb) - v; if (t > low([a, b]) + 0.1) B.beam(a, b, t, t + 0.035, -0.05, 0.02, '#5d5044'); } collider.wall(a, b, 0.2); };
    const slab = (a, b, ha, hb) => { B.beam(a, b, low([a, b]) - 0.6, [ha, hb], -0.2, 0.2, '#b4b3af', '#c9c8c4'); for (let v = 0.13, k = 0; v < 4.5; v += 0.1 + ((k * 5) % 4) * 0.03, k++) if (Math.min(ha, hb) - v > low([a, b]) + 0.05) B.beam(a, b, [ha - v - 0.018, hb - v - 0.018], [ha - v, hb - v], -0.204, 0.204, ['#a3a29d', '#a9a7a1', '#c0bfbb'][k % 3]); // finely banded grey stone
      collider.wall(a, b, 0.2); };
    const text = (t, a, b, m, h, wd, ht) => { const s = sign(t, { w: wd, h: ht, color: '#5f5a53', weight: 600 }), l = len(a, b), q = out(a, b, lerp(a, b, m / l), 0.22); s.position.set(q[0], h, q[1]); s.rotation.y = Math.atan2(b[1] - a[1], -(b[0] - a[0])); scene.add(s); };
    { const a = [74, 67.7], b = [80.5, 68.8], h = y(...b) + 4.1; fins(a, b, h - 0.15, h); const c = [65.5, 65.3], d = [72.5, 67.4], e = lerp(c, d, 0.5), k = h - 0.5; slab(e, d, k, k); fins(c, e, k, k); text(['Yongsan', 'International', 'School of Seoul'], e, d, len(e, d) * 0.45, k - 0.95, 2.4, 1.1); }
    { const a = [84, 51.75], e = [80, 50.8], b = [76, 49.9], h = y(...a) + 3.1, k = h - 0.95; slab(a, e, h, k); fins(e, b, k, k - 0.75); text(['YISS'], a, e, 1.25, h - 0.95, 1.5, 0.62); text(['Yongsan International School of Seoul'], a, e, 2.05, h - 1.62, 3.4, 0.4); }
  }
  function cone(x, z) { const h = y(x, z); B.box(x, h + 0.03, z, 0.42, 0.05, 0.42, 0.3, '#2b2e30'); B.cyl(x, z, h + 0.08, h + 0.95, 0.17, 0.05, 10, '#eceeed'); B.cyl(x, z, h + 0.4, h + 0.62, 0.13, 0.1, 10, '#2c4a9c'); collider.circle(x, z, 0.18); }
  /** Kerbed bed filled with clipped shrubs. */
  function bed(pts, h) {
    const r = orient(pts); r.forEach((a, i) => { const b = r[(i + 1) % r.length], [ya, yb] = [y(...a), y(...b)]; B.beam(a, b, [ya - 0.3, yb - 0.3], [ya + 0.2, yb + 0.2], -0.18, 0.02, KERB); });
    const c = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]), t = r.map(p => lerp(c, p, 0.88)); t.forEach((a, i) => { const b = t[(i + 1) % t.length]; B.beam(a, b, y(...a), [y(...a) + h, y(...b) + h], -0.1, 0, HEDGE); }); B.flat(t, drape(h), HEDGE2);
    const xs = r.map(p => p[0]), zs = r.map(p => p[1]); for (let i = 0; i < 420; i++) { const x = Math.min(...xs) + R() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + R() * (Math.max(...zs) - Math.min(...zs)); if (inside(t, x, z)) green('sprig', x, y(x, z) + h - 0.12, z, 0.45, 0.55); }
    collider.solid(r);
  }

  // In front of the athletic building and under the cafeteria: everything here is level.
  function forecourtPaint() {
    const Y = PLAZA + 0.09, up = D.slice(Math.round(top / 2)), last = Math.max(...up.map((_, i) => i)) - 2;
    F.strip(up.slice(Math.round((S(30, -17) - top) / 2), last), -0.06, 0.06, y, 0.09, YEL); line([[41.7, -20.1], [39.8, -20.9], [37.9, -21.2]], YEL, 0.09); for (const o of [-1, 1]) { const L = offset(up, o * 3.05).slice(o < 0 ? 0 : 14, last), k = L.findIndex(p => len(p, [24.6, -14.7]) < 2.6), e = L.findLastIndex(p => len(p, [24.6, -14.7]) < 2.6); for (const q of k < 0 ? [L] : [L.slice(0, k), L.slice(e + 1)]) if (q.length > 1) F.strip(q, -0.06, 0.06, y, 0.09, WL); } // broken where STOP is painted
    const quad = (p, col) => F.flat(p, Y, col), bars = (a, b, n, wide, side) => { const l = len(a, b), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; for (const k of [0, 1]) for (let i = 0; i < n; i++) { const m = ((i + k * 0.5) * l) / n, q = (f, r) => [a[0] + d[0] * f - d[1] * r * side, a[1] + d[1] * f + d[0] * r * side]; quad([q(m, k * wide), q(m + (l / n) * 0.5, k * wide), q(m + (l / n) * 0.5, (k + 1) * wide), q(m, (k + 1) * wide)], WL); } };
    bars([38.2, -31.4], [38.2, -15.8], 14, 1.45, 1); bars([20.6, -6.6], [27, -4.6], 6, 1.7, -1); bars([25.3, 50.6], [31.3, 47.4], 6, 1.4, 1);
    hump([31.4, -30.6], [29.4, -25.2], [31.6, -24.6], [33.5, -30]); hump([22.3, -11.6], [28.4, -9.2], [29.2, -11.2], [23.2, -13.4]);
    arrow([30.2, -29.7], [25.6, -31.2]); arrow([24.6, -28.4], [29.2, -27]);
    paint('STOP', [24.6, -14.7], [24.3, -13.7], 3.9, 3.2); paint('STOP', [44.6, -22.1], [43.6, -21.8], 3.9, 3.2); F.strip([[41.7, -20], [43.4, -24.2]], -0.18, 0.18, y, 0.09, WL);
    // The planted corner where the drive turns into the forecourt
    const edge = run(S(50.6, -1.5), S(40.6, -20.2), s => -w(s) - 0.75, 2), corner = [...edge, [40.9, -15.4], [41.2, -9.4], [42.4, -7.4], [45, -5.6]], r = orient(corner);
    F.flat(r, PLAZA + 0.12, EARTH); r.forEach((a, i) => B.beam(a, r[(i + 1) % r.length], PLAZA - 0.3, PLAZA + 0.17, -0.1, 0.1, KERB)); collider.solid(r);
    hedge(edge.map(p => lerp(p, [44.5, -10.5], 0.13)), 0.6, 0.5); hedge(resample([[41.8, -15.4], [42, -9.6], [43.2, -7.8]], 0.8), 0.6, 0.35);
    for (let i = 0; i < 90; i++) { const x = 41 + R() * 11, z = -19 + R() * 17; if (inside(r, x, z) && r.every((a, k) => lineDist([a, r[(k + 1) % r.length]], x, z).d > 1)) bush(x, z, 0.6 + R() * 0.7, 1.4, PLAZA + 0.1, R() < 0.25 ? '#b8603a' : undefined); }
    for (const [k, x, z, h, wd, col] of [['zelkova', 45.4, -10.2, 9, 8.4, '#b9a13e'], ['zelkova', 47.2, -7.6, 8, 7.6, '#c79c37'], ['cherry', 43.4, -13.6, 5.2, 5, '#c4683f'], ['maple', 48.7, -11.6, 4.6, 4, '#94a04c']]) green(k, x, PLAZA, z, h, wd, col);
    for (const [x, z, h] of [[57.4, -32.8, 3.4], [58.2, -35.4, 3]]) { green('pine', x, y(x, z), z, h, h * 0.6, '#46663f'); bush(x - 0.4, z + 1.2, 0.8, 1.4); }
    // The old spreading tree in its kerbed gravel bed
    { const p = orient([[49, -20.6], [50.3, -22.8], [52.6, -22.9], [53.2, -21.6], [51.6, -19.8], [49.9, -19.7]]); F.flat(p, PLAZA + 0.16, '#4d4a45'); p.forEach((a, i) => B.beam(a, p[(i + 1) % p.length], PLAZA, PLAZA + 0.2, -0.16, 0, KERB)); collider.solid(p); for (const [x, z, h] of [[50.9, -21.5, 9.4], [51.6, -21, 8.6]]) green('zelkova', x, PLAZA, z, h, h * 1.25, '#a9983f'); }
    // Hedge bed with a pine and a crepe myrtle south of the vehicle ramp
    { const p = [[23.6, -25.7], [13.4, -28.9], [14.6, -25.2], [21.6, -22.6], [25.4, -22.4], [26.5, -24.2]], q = orient(p); F.flat(q, PLAZA + 0.14, EARTH); q.forEach((a, i) => B.beam(a, q[(i + 1) % q.length], PLAZA, PLAZA + 0.2, -0.16, 0, KERB)); collider.solid(q);
      for (let i = 0; i < 60; i++) { const x = 14 + R() * 12, z = -29 + R() * 7; if (inside(q, x, z)) bush(x, z, 1.1 + R() * 0.3, 1.8, PLAZA + 0.1); } green('pine', 24.3, PLAZA + 0.1, -23.9, 1.7, 3.2, '#52704a'); green('maple', 19.8, PLAZA, -25.8, 4.4, 4.4, '#bd5a36'); green('maple', 16.4, PLAZA, -26.9, 3.8, 3.8, '#cc7d36'); }
  }
}
