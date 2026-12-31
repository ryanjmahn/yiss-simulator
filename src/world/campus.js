// The school: blocks, plaza, drive, gate, field and courts. Exteriors only.
import * as THREE from 'three';
import { inside, lineDist, offset, orient, resample, rng } from './geo.js';
import { buildGrounds, len, lerp, out, part } from './grounds.js';
import { DECK, FIELD, PLAZA, SOUTH } from './layout.js';
import { Builder, sign, surface, tint } from './mesh.js';
import { buildBus } from './bus.js';
import { buildBlossom, WALL_TOP } from './blossom.js';

const WHITE = '#e4eefa', TERRA = '#93503d', GREY = '#b3aa9a', SILVER = '#bccfe4', GOLD = '#c99f55', ROOF = '#c9c9c4', FRAME = '#dfe5e4', DARK = '#3b4448', SLATE = '#a3a8ab';
const TEAL = ['#3f8f8c', '#4c9d97', '#317875', '#68aea6', '#296663'];
const RED = '#c0452f', BAND = '#a8402f', TRAV = '#dccfb9', CEDAR = '#b06c3f', GILT = '#c8a45f', ASPHALT = '#54585c', KERB = '#cfd0cb', PAVER = '#b9b4a8';
surface('asphalt', ASPHALT, RED, BAND, '#5d6063'); surface('paver', PAVER, SLATE); surface('panel', WHITE, SILVER); surface('terracotta', TERRA); surface('splitface', GREY, '#77736c'); surface('travertine', TRAV); surface('timber', CEDAR); surface('cladding', '#cbc6bd', '#a49c90', '#8d8a84');
surface('turf', '#3f7d3a', '#4a8a42'); surface('rubber', '#b9563c', '#d0bb93', '#3f7f9c', '#4c7a70', '#2f5f8f', '#35648c'); surface('leafy', '#5a7a35', '#6b8a3c', '#7d9a45', '#3f5c2a', '#5d7d38', '#4b6a30', '#6b8c3e');
surface('stone', '#a8a397', '#d8c0b0', '#cfb5a5', '#c4bfb3', '#b5b0a4', '#8f8a80'); surface('timber', '#b79a72', '#a98a63', '#a87b4e', '#5c4a35'); surface('ground', '#7f8456');
const R = rng(7);
// Lifted, because a ceiling here gets only dim sky light, while the photos show it bright from the light off the paving.
const SOFFIT = tint('#dfc3a4', 4.6);
const HIGH = 0.4; // coping of the field walls above the turf
let paneSeed = 1;
const pickOne = a => a[Math.floor(R() * a.length)];

/** Teal curtain wall: slab bands, vision panes with rooms behind, and deep mullions. */
function curtain(B, G, a, b, y0, y1, floors, bay = 1.45, mull = FRAME, thin = 0.055) {
  const l = len(a, b), n = Math.max(1, Math.round(l / bay)), fh = (y1 - y0) / floors, w = l / n;
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * fh, sill = Math.min(0.62, fh * 0.2);
    for (let i = 0; i < n; i++) {
      const p = lerp(a, b, i / n), q = lerp(a, b, (i + 1) / n), u = [l - (i + 1) * w, l - i * w];
      G.pane(p, q, y, y + sill, 0.03, '#4f9a94');
      G.pane(p, q, y + sill, y + fh, 0.03, pickOne(TEAL), 1 + (paneSeed++ % 900), [...u, sill / fh, 1]);
    }
    B.beam(a, b, y - 0.07, y + 0.07, -0.05, 0.24, mull); B.beam(a, b, y + sill - 0.05, y + sill + 0.05, -0.05, 0.17, mull);
    if (fh > 3) B.beam(a, b, y + fh - 0.72, y + fh - 0.66, -0.05, 0.15, mull);
  }
  for (let i = 0; i <= n; i++) { const m = Math.max(thin, Math.min(l - thin, i * w)); B.beam(...part(a, b, m - thin, m + thin), y0, y1, -0.05, thin * 5, mull); }
}

/** One white-framed window: k fixed teal lights over small awning lights. */
function window_(B, G, p, q, y, h, k, fh, sill) {
  const g = len(p, q), low = h * 0.3;
  for (let j = 0; j < k; j++) { const a = lerp(p, q, j / k), b = lerp(p, q, (j + 1) / k); G.pane(a, b, y, y + h, 0.04, pickOne(TEAL), 1 + (paneSeed++ % 900), [g - ((j + 1) * g) / k, g - (j * g) / k, sill / fh, (sill + h) / fh]); }
  B.beam(p, q, y - 0.07, y, 0, 0.13, FRAME); B.beam(p, q, y + h, y + h + 0.07, 0, 0.13, FRAME); B.beam(p, q, y + low - 0.035, y + low + 0.035, 0, 0.1, FRAME);
  for (let j = 0; j <= k; j++) { const m = Math.max(0.035, Math.min(g - 0.035, (j * g) / k)); B.beam(...part(p, q, m - 0.035, m + 0.035), y, y + h, 0, j % k ? 0.09 : 0.13, FRAME); }
}
/** Side walls: a triple window, a pier, a single window, a pier. On terracotta storeys the piers stand proud. */
function windows(B, G, a, b, y0, y1, floors, pier = () => null) {
  const l = len(a, b), mod = 6.4, n = Math.floor((l - 0.8) / mod), m = (l - n * mod) / 2 + 0.45, fh = (y1 - y0) / floors, sill = 0.95, h = Math.min(2.15, fh - 1.45);
  for (let i = 0; i < n; i++) for (let f = 0; f < floors; f++) {
    const o = m + i * mod, y = y0 + f * fh + sill;
    window_(B, G, ...part(a, b, o, o + 3.5), y, h, 3, fh, sill); window_(B, G, ...part(a, b, o + 4.4, o + 5.5), y, h, 1, fh, sill);
    const col = pier(f); if (col) for (const [s, e] of [[3.62, 4.28], [5.62, 6.28]]) { B.beam(...part(a, b, o + s, o + e), y - 0.05, y + h + 0.05, 0, 0.14, col); B.beam(...part(a, b, o + s, o + e), y - 0.1, y - 0.05, 0, 0.12, DARK); }
  }
}
/** Ribbon of awning windows pushed open over recessed dark glazing. */
function ribbon(B, G, a, b, y) {
  const l = len(a, b), n = Math.round(l / 1.25);
  G.pane(a, b, y, y + 2.5, 0.03, '#2f5a58', 1 + (paneSeed++ % 900), [0, l, 0.25, 0.8]);
  for (const h of [0, 1.45, 2.4]) B.beam(a, b, y + h, y + h + 0.09, 0, 0.14, FRAME);
  for (let i = 0; i < n; i++) awning(B, G, part(a, b, (i * l) / n + 0.06, ((i + 1) * l) / n - 0.06), y + 1.56, y + 2.38, R() < 0.7 ? 0.36 : 0.05);
}
function awning(B, G, [p, q], y0, y1, open) {
  const A = out(p, q, p, open), C = out(p, q, q, open), a = out(p, q, p, 0.1), c = out(p, q, q, 0.1);
  G.quad([C[0], y0, C[1]], [A[0], y0, A[1]], [a[0], y1, a[1]], [c[0], y1, c[1]], '#7fb6c4', [[0, 0], [0, 0], [0, 0], [0, 0]]);
  B.beam(A, C, y0 - 0.04, y0 + 0.04, -0.03, 0.03, '#4b5759'); for (const [u, v] of [[A, a], [C, c]]) B.beam(u, v, [y0 - 0.03, y1 - 0.03], [y0 + 0.03, y1 + 0.03], -0.02, 0.02, '#4b5759');
}

function door(B, G, a, b, at, y, w = 3.2) {
  const [p, q] = part(a, b, at - w / 2, at + w / 2);
  B.beam(p, q, y, y + 2.2, 0, 0.12, DARK);
  for (let k = 0; k < 2; k++) {
    G.beam(...part(p, q, 0.15 + (k * w) / 2, w / 2 - 0.1 + (k * w) / 2), y + 0.08, y + 2.12, 0.1, 0.16, '#6fb9b4');
    B.beam(...part(p, q, w / 2 - 0.25 + k * 0.35, w / 2 - 0.18 + k * 0.35), y + 0.9, y + 1.5, 0.16, 0.24, '#e6e8e8');
  }
  B.beam(...part(a, b, at - w / 2 - 0.5, at + w / 2 + 0.5), y + 2.6, y + 2.76, 0, 1.9, WHITE);
}

/** Middle and high school fronts: teal sheets behind pale upright fins at odd places, some a storey tall, some half; small white openers at the sides. */
function finFront(B, G, a, b, y0, y1, floors) {
  const l = len(a, b), n = Math.max(4, Math.round(l / 1.3)), fh = (y1 - y0) / floors, w = l / n;
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * fh, sill = f ? 0.62 : 0.05;
    for (let i = 0; i < n; i++) {
      const s = part(a, b, i * w, (i + 1) * w); if (f) G.pane(...s, y, y + sill, 0.04, '#7fc0b8');
      G.pane(...s, y + sill, y + fh, 0.03, pickOne(TEAL), 1 + (paneSeed++ % 900), [l - (i + 1) * w, l - i * w, sill / fh, 1]); if (i) B.beam(...part(a, b, i * w - 0.02, i * w + 0.02), y, y + fh, 0, 0.05, '#7fa9a5');
    }
    B.beam(a, b, y + sill - 0.03, y + sill + 0.03, 0, 0.07, FRAME); if (f) B.beam(a, b, y - 0.03, y + 0.03, 0, 0.07, FRAME);
    [[1, 0, 1], [3, 0, 1], [n - 2, 0.1, 0.9], [n - 4, 0.5, 1], [Math.floor(n / 2), 0.45, 1], [Math.floor(n / 2) - 1, -0.08, 0.2]].forEach(([i, v0, v1], k) => { const m = ((i + (f * 2 + k) % 3) % (n - 1) + 1) * w; B.beam(...part(a, b, m - 0.08, m + 0.08), Math.max(y0, y + v0 * fh), Math.min(y1, y + v1 * fh), 0, 0.3, '#e9ece9'); });
    for (const m of [0.05, l - 0.75]) { const o = part(a, b, m, m + 0.7), v = y + 0.9 + (f % 2) * 0.7; for (const [h0, h1] of [[0, 0.09], [1, 1.09]]) B.beam(...o, v + h0, v + h1, 0, 0.14, WHITE); for (const e of [m, m + 0.61]) B.beam(...part(a, b, e, e + 0.09), v, v + 1.09, 0, 0.14, WHITE); }
  }
}

export function buildCampus(ctx) {
  const { scene, layout, terrain, collider, mats, greens } = ctx;
  const green = (kind, tone, x, y, z, h, w, col) => greens.push({ kind, tone, x, y, z, h, w, col });
  const { heightAt } = terrain, { upper: blocks, solid, soffit, roof, uv, lift, E } = layout;
  const B = new Builder(), G = new Builder(), F = new Builder();
  const place = (m, a, b, at, y, o = 0.1) => { // a sign flat on wall a->b
    const l = len(a, b), q = out(a, b, lerp(a, b, at / l), o);
    m.position.set(q[0], y, q[1]); m.rotation.y = Math.atan2(b[1] - a[1], -(b[0] - a[0])); scene.add(m);
  };
  const edges = r => r.map((a, i) => { const b = r[(i + 1) % r.length], l = len(a, b); return { a, b, l, e: (((b[1] - a[1]) * E[0]) - (b[0] - a[0]) * E[1]) / l }; });
  const front = r => edges(r).filter(q => q.e > 0.9).sort((p, q) => q.l * (1 + (q.a[0] + q.b[0]) / 200) - p.l * (1 + (p.a[0] + p.b[0]) / 200))[0];

  // Blocks. Each side wall changes material at one storey line: [below, above, storeys below].
  const skin = { 'elementary-south': TERRA, 'elementary-north': WHITE, high: TERRA, cafeteria: WHITE, middle: TERRA, 'athletic-auditorium': SILVER };
  const bands = { 'elementary-north': [TERRA, WHITE, 1], high: [WHITE, TERRA, 0], middle: [WHITE, TERRA, 1] };
  for (const [id, ring] of Object.entries(blocks)) {
    const top = roof[id], up = soffit[id] ?? PLAZA, col = skin[id], floors = Math.round((top - up) / 3.9), fh = (top - up) / floors, [low, high, at] = bands[id] ?? [col, col, 0], split = up + at * fh;
    if (at) B.prism(ring, up, split, low, { top: null, bottom: lift[id] && '#a98a63' });
    B.prism(ring, split, top, high, { top: ROOF, bottom: !at && lift[id] && (id === 'cafeteria' ? SOFFIT : '#a98a63') });
    const wallAt = f => (f < at ? low : high), f = front(ring);
    if (lift[id]) {
      const base = solid[id];
      B.prism(base, PLAZA, up, id === 'high' ? WHITE : id === 'cafeteria' ? '#5b6063' : TERRA, { top: null });
      edges(base).filter(q => q.l > 8).forEach(q => {
        if (q.e > 0.9 && id === 'cafeteria') entrance(q); else if (q.e > 0.9) { curtain(B, G, ...part(q.a, q.b, 0.5, q.l - 0.5), PLAZA + 0.1, up - 0.5, 1); door(B, G, q.a, q.b, q.l / 2, PLAZA); }
        else if (!blossomEdge(id, q)) windows(B, G, q.a, q.b, PLAZA, up, 1);
      });
      // Timber soffit with dark slats, and square white-panelled columns under the lifted front.
      const d = lift[id];
      if (id === 'cafeteria') for (let t = 1.6; t < 21; t += 2.95) B.beam(layout.entry.at(0.4, t), layout.entry.at(d, t), up - 0.03, up, -0.13, 0.13, '#3a332d');
      else for (let s = 1.2; s < d - 0.5; s += 1.6) B.beam(out(f.a, f.b, f.a, -s), out(f.a, f.b, f.b, -s), up - 0.12, up, 0, 0.14, '#5c4a35');
      for (const c of layout.columns.filter(c => c[2] === id)) {
        B.box(c[0], PLAZA, c[1], 1.05, up - PLAZA, 1.05, 0.307, id === 'elementary-south' ? TERRA : WHITE); B.box(c[0], PLAZA, c[1], 1.12, 0.12, 1.12, 0.307, '#8d8a84'); collider.circle(c[0], c[1], 0.6);
      }
    }
    if (id !== 'athletic-auditorium') {
      const sill = lift[id] ? up + 0.7 : PLAZA + 0.95, n = Math.max(2, Math.round((top - 0.5 - sill) / 4)), g = part(f.a, f.b, 0.7, f.l - 0.7);
      if (id !== 'cafeteria') finFront(B, G, ...g, sill, top - 0.5, id === 'middle' ? 3 : 2); else curtain(B, G, ...g, sill, top - 0.5, n, 1.45, id === 'cafeteria' ? '#b9cfcb' : FRAME, id === 'cafeteria' ? 0.028 : 0.055);
      // The cafeteria front has a strip of opening lights at each floor.
      if (id === 'cafeteria') for (let k = 0; k < n; k++) { const w = f.l - 1.4, c = Math.round(w / 1.45), y = sill + (k * (top - 0.5 - sill)) / n + 0.68; for (let i = 0; i < c; i++) awning(B, G, part(...g, (i * w) / c + 0.08, ((i + 1) * w) / c - 0.08), y, y + 0.62, 0.12); B.beam(...g, y + 0.66, y + 0.72, 0, 0.2, FRAME); }
      // Deep picture frame round the glass.
      B.beam(...part(f.a, f.b, -0.05, 0.75), up, top + 0.55, -0.2, 1.1, col);
      B.beam(...part(f.a, f.b, f.l - 0.75, f.l + 0.05), up, top + 0.55, -0.2, 1.1, col);
      B.beam(...part(f.a, f.b, -0.05, f.l + 0.05), top - 0.5, top + 0.57, -0.2, 1.12, col);
      B.beam(...part(f.a, f.b, -0.05, f.l + 0.05), up - 0.02, sill, -0.2, 1.12, col); if (!lift[id]) collider.solid(orient([f.a, f.b, out(f.a, f.b, f.b, 1.12), out(f.a, f.b, f.a, 1.12)])); // the frame stands on the ground
    }
    edges(ring).forEach(q => {
      if (q.a === f.a || blossomEdge(id, q)) return;
      const plainEnd = id === 'middle' && (q.a[1] + q.b[1]) / 2 < f.a[1] && (q.a[1] + q.b[1]) / 2 < f.b[1] && [q.a, q.b].some(p => p === f.a || p === f.b); // terracotta to the ground, no windows low down
      if (plainEnd) B.beam(q.a, q.b, PLAZA, split, 0, 0.06, TERRA);
      if (id === 'middle' && (q.a[1] + q.b[1]) / 2 < -28 && Math.min(q.a[0], q.b[0]) > -10) B.beam(q.a, q.b, PLAZA, top + 0.55, 0, 0.12, GREY); // stone return beside the ramp
      if (q.l < 7) return;
      if (id === 'athletic-auditorium') return;
      // The frame colour wraps the first bays of each long side; the rest is windows.
      const nearB = (q.b[0] - q.a[0]) * E[0] + (q.b[1] - q.a[1]) * E[1] > 0, touches = [q.a, q.b].some(p => p === f.a || p === f.b);
      const wrap = touches && id !== 'cafeteria' ? Math.min(2.4, q.l / 2) : 0;
      if (wrap) B.beam(...(nearB ? part(q.a, q.b, q.l - wrap, q.l) : part(q.a, q.b, 0, wrap)), up, top + 0.55, 0, 0.16, col);
      if (id === 'cafeteria') {
        if (q.e < -0.9) for (const y of [PLAZA + 0.7, up + 0.5, up + 4.4]) { B.beam(q.a, q.b, y - 1, y - 0.05, 0, 0.3, WHITE); ribbon(B, G, ...part(q.a, q.b, 0.6, q.l - 0.6), y); }
        else if (q.b[1] > 0) for (const [m, y] of [[8, 5.9], [11.5, 5.9], [15, 2], [18.5, 2], [22, 2]]) { const s = part(q.a, q.b, m, m + 2.2); G.pane(...s, up + y, up + y + 0.45, 0.04, '#2b4c4b'); B.beam(...s, up + y + 0.45, up + y + 0.52, 0, 0.12, FRAME); }
        else { // north side: slit windows high up, measured from the corner by the drive
          const m = (d0, d1) => (nearB ? part(q.a, q.b, q.l - d1, q.l - d0) : part(q.a, q.b, d0, d1)); for (const [d0, d1] of [[2.9, 7.7], [8.8, 13.6], [16.2, 20]]) { G.pane(...m(d0, d1), top - 2.4, top - 1.9, 0.04, '#2b4c4b'); B.beam(...m(d0, d1), top - 1.9, top - 1.83, 0, 0.12, FRAME); }
          windows(B, G, ...m(22, q.l), up, top, floors);
        }
        return;
      }
      if (Math.abs(q.e) < 0.5) windows(B, G, ...(nearB ? part(q.a, q.b, 0, q.l - wrap) : part(q.a, q.b, wrap, q.l)), plainEnd ? split : up, top, plainEnd ? floors - at : floors, k => (plainEnd || wallAt(k) === TERRA ? TERRA : null));
    });
    collider.solid(solid[id]);
  }
  /** The school's front door, up the winding staircase and across the road: dark-framed glass with a white pier each side of the double doors.
   *  Doors, pier, transom and head are measured; the glazing south of the doors and the rails are inferred. The doors stay shut. */
  function entrance(q) {
    const e = layout.entry, Y = e.floor, H = Y + 3.25, DOOR = Y + 2.2, { a, b } = q, south = a[1] > b[1], l = q.l, IRON = '#33393b', STONE = '#c9c6be';
    const m = (t0, t1) => (south ? part(a, b, l - t1, l - t0) : part(a, b, t0, t1)), [d0, d1] = [e.doors - 1.2, e.doors + 1.2];
    const bar = (t0, t1, y0, y1, o = 0.14, col = IRON) => B.beam(...m(t0, t1), y0, y1, 0, o, col);
    // Fixed glass, floor to head, with the transom carried through at door height
    const glass = (t0, t1) => { const n = Math.max(1, Math.round((t1 - t0) / 1.4)), w = (t1 - t0) / n; for (let i = 0; i < n; i++) for (const [y0, y1] of [[Y, DOOR], [DOOR, H]]) G.pane(...m(t0 + i * w, t0 + (i + 1) * w), y0, y1, 0.04, '#3f6f6c', 401 + i, [l - t0 - (i + 1) * w, l - t0 - i * w, (y0 - Y) / 4.2, (y1 - Y) / 4.2]); for (let i = 0; i <= n; i++) bar(t0 + i * w - 0.04, t0 + i * w + 0.04, Y, H); };
    const runs = [[0.3, d0 - 1.3], [d0 - 0.3, d0], [d1, 17], [18, l - 0.3]]; runs.forEach(r => glass(...r)); for (const t of [d0 - 1.3, 17]) B.beam(...m(t, t + 1), Y, H, 0, 0.45, WHITE);
    for (const r of runs) for (const [y0, y1] of [[Y, Y + 0.1], [DOOR - 0.05, DOOR + 0.07], [H - 0.1, H]]) bar(...r, y0, y1); bar(0, l, H, H + 0.3); bar(d0, d1, DOOR - 0.05, DOOR + 0.07); bar(d0, d1, H - 0.1, H);
    // Two closed leaves in pale metal frames, long upright handles, blank white notices on the panes above
    for (const k of [0, 1]) {
      const t = d0 + k * 1.2, F0 = '#d5d9d8'; G.pane(...m(t, t + 1.2), Y + 0.05, DOOR, 0.05, '#4f8582', 431, [l - t - 1.2, l - t, 0.03, 0.52]); G.pane(...m(t, t + 1.2), DOOR, H, 0.05, '#3f6f6c', 431, [l - t - 1.2, l - t, 0.52, 0.77]);
      bar(t + 0.02, t + 1.18, Y + 0.02, Y + 0.17, 0.13, F0); bar(t + 0.02, t + 1.18, DOOR - 0.15, DOOR - 0.05, 0.13, F0); for (const s of [0.02, 1.09]) bar(t + s, t + s + 0.09, Y + 0.02, DOOR - 0.05, 0.13, F0);
      const h = t + (k ? 0.17 : 0.99); B.beam(...m(h, h + 0.04), Y + 0.75, Y + 1.55, 0.19, 0.23, '#f2f4f4'); for (const y of [0.8, 1.46]) B.beam(...m(h, h + 0.04), Y + y, Y + y + 0.04, 0.12, 0.2, '#f2f4f4');
      bar(t + 0.35, t + 0.85, DOOR + 0.2, DOOR + 0.8, 0.07, '#f4f4f0');
    }
    for (const t of [d0, d1]) bar(t - 0.05, t + 0.05, Y, H); bar(d1 + 0.45, d1 + 0.9, Y + 1.2, Y + 1.8, 0.07, '#f4f4f0');
    const { steps: s, edge, t: [n0, s0] } = e, foot = edge - s.n * s.tread, slab = (d0, d1, t0, t1) => orient([e.at(d0, t0), e.at(d1, t0), e.at(d1, t1), e.at(d0, t1)]);
    F.flat(slab(e.front - 1.7, e.front - 0.35, d0 - 0.1, d1 + 0.1), Y + 0.05, '#3b4144'); B.beam(...m(d0, d1), Y - 0.02, Y + 0.03, 0, 0.35, '#b9bcba');
    // Terrace, steps the width of three bays, low wall with a blank plaque, hedge box, rails
    B.prism(slab(edge, e.front, n0, s0), PLAZA - 0.2, Y, '#b8bab6', { top: SLATE });
    for (let k = 0; k < s.n; k++) B.prism(slab(foot + k * s.tread, edge, ...s.t), PLAZA - 0.1, PLAZA + ((Y - PLAZA) * (k + 1)) / s.n, '#b9b2a6', { top: STONE });
    F.flat(slab(foot - 0.45, foot - 0.15, ...s.t), PLAZA + 0.06, '#e0a92e');
    B.beam(e.at(edge, n0), e.at(edge, 2), PLAZA, Y + 0.2, -0.15, 0.15, '#c3c6c4', '#d8dad7'); B.beam(e.at(edge - 0.16, -1.6), e.at(edge - 0.16, 0.6), PLAZA + 0.55, PLAZA + 1.05, -0.03, 0.03, '#54595a');
    const box = slab(edge + 0.5, edge + 3.4, n0 + 0.3, n0 + 1.6); B.prism(box, Y, Y + 0.85, '#5a7a35', { top: '#6b8a3c' }); collider.solid(box); for (let i = 0; i < 40; i++) { const p = e.at(edge + 0.6 + R() * 2.7, n0 + 0.4 + R() * 1.1); green('sprig', 'hedge', p[0], Y + 0.75 + R() * 0.1, p[1], 0.45, 0.55); }
    const rail = (y, ...p) => { const pts = resample(p, 1.5); pts.forEach((c, i) => { B.cyl(...c, y, y + 1.05, 0.03, 0.03, 6, IRON); if (i) for (const h of [0.15, 0.42, 0.7, 1]) B.beam(pts[i - 1], c, y + h, y + h + 0.045, -0.022, 0.022, IRON); }); collider.walls(p, false, 0.08); };
    rail(Y, e.at(e.front, n0 + 0.1), e.at(edge + 0.1, n0 + 0.1), e.at(edge + 0.1, s.t[0] - 0.1)); rail(Y, e.at(edge + 0.1, s.t[1] + 0.1), e.at(edge + 0.1, s0 - 0.1), e.at(e.front, s0 - 0.1));
    // Beside the stair head: the forecourt's own railing, and a band of paving across the road to the steps
    rail(PLAZA, [31.2, -1.6], [28.35, 8]); rail(PLAZA, [26.7, 13.5], [24.9, 18.1]);
    F.flat(slab(3.6, foot - 0.5, 11.6, 15.2), PLAZA + 0.05, '#a9adb0');
  }
  function blossomEdge(id, q) { return id === 'elementary-north' && q.l > 25 && q.l < 30 && q.b[0] > 12; }
  blossomWall();
  { // Closed tower between the two elementary blocks: grey stone with a glazed strip, terracotta box on top
    const p = orient([[16.4, 68.1], [24.6, 71], [23, 75.6], [14.9, 72.9]]), y = roof['elementary-south'], f = front(p);
    B.prism(p, PLAZA, y, GREY, { top: ROOF }); B.prism(p, y, y + 3, TERRA, { top: ROOF }); curtain(B, G, ...part(f.a, f.b, 1.2, f.l - 1.2), PLAZA + 0.3, y - 0.8, 3, 1.2); collider.solid(p);
    // Two thin dark courses, a blue line at the foot, and a ramp with dark red rails along the front (its slope is estimated)
    edges(p).forEach(q => { for (const h of [4.2, 7.9]) B.beam(q.a, q.b, PLAZA + h, PLAZA + h + 0.12, 0, 0.04, '#6b665e'); B.beam(q.a, q.b, PLAZA, PLAZA + 0.16, 0, 0.05, '#4d9fc4'); });
    const at = (t, o) => out(f.a, f.b, lerp(f.a, f.b, t), o), RAIL = '#6a3a34'; B.flat(orient([at(0.05, 0.3), at(0.95, 0.3), at(0.95, 1.7), at(0.05, 1.7)]), PLAZA + 0.07, '#b9b8b2');
    for (const o of [0.35, 1.7]) { const [a, b] = [at(0.05, o), at(0.95, o)]; for (const h of [0.35, 0.65, 0.95]) B.beam(a, b, PLAZA + h, PLAZA + h + 0.045, -0.022, 0.022, RAIL); for (const c of resample([a, b], 1.2)) B.cyl(...c, PLAZA, PLAZA + 1, 0.03, 0.03, 6, RAIL); collider.wall(a, b, 0.06); }
  }

  // The artwork on the bus-court side is in blossom.js; here is the glazed corner beside it.
  function blossomWall() {
    const { a: W0, b: E0, l } = edges(blocks['elementary-north']).find(q => blossomEdge('elementary-north', q)), top = WALL_TOP - 0.1;
    buildBlossom(ctx); const dir = [(E0[0] - W0[0]) / l, (E0[1] - W0[1]) / l], N = new THREE.Vector3(dir[1], 0, -dir[0]);

    // The glazed return where the wall stands forward, with its canopy, ramp and potted conifer
    const r0 = E0, r1 = edges(blocks['elementary-north']).find(q => q.a === E0).b, k = (u, v) => [r1[0] + dir[0] * u + N.x * v, r1[1] + dir[1] * u + N.z * v]; // u along the set-back wall, v towards the court
    B.beam(r0, r1, PLAZA, top + 0.1, -0.2, 0.02, WHITE); B.beam(r0, r1, top - 1.4, top + 0.1, 0, 0.3, WHITE); for (const m of [[0, 0.5], [3.4, 3.76]]) B.beam(...part(r0, r1, ...m), PLAZA, top, 0, 0.3, WHITE); curtain(B, G, ...part(r0, r1, 0.5, 3.4), PLAZA + 0.1, top - 1.4, 3, 1.4); door(B, G, r0, r1, 2, PLAZA + 0.05, 2);
    B.beam(E0, r1, 26, top + 0.1, -4.5, 0, WHITE);
    const slab = [k(0.1, 0.1), k(5.4, 0.1), k(5.4, 4.9), k(0.1, 4.9)]; B.prism(orient(slab), PLAZA + 3.35, PLAZA + 3.75, WHITE, { bottom: '#dfe2e1' });
    const post = k(4.8, 4.3); B.box(post[0], PLAZA, post[1], 0.85, 3.35, 0.85, 0.25, WHITE); collider.circle(...post, 0.55);
    // Level threshold: the paving slopes up to the door behind a dark handrail, without steps
    B.beam(k(5.2, 0.9), k(0.1, 0.9), PLAZA - 0.1, [PLAZA + 0.05, PLAZA + 0.3], -0.7, 0.7, '#a9a7a1'); for (const y of [0.55, 0.95]) B.beam(k(5.2, 1.6), k(0.3, 1.6), PLAZA + y, PLAZA + y + 0.05, -0.025, 0.025, '#4a2622');
    for (const u of [0.3, 2.7, 5.2]) { const q = k(u, 1.6); B.box(q[0], PLAZA, q[1], 0.05, 1, 0.05, 0, '#4a2622'); } collider.solid(orient([k(0, 0), k(5.2, 0), k(5.2, 1.65), k(0, 1.65)]));
    const pot = k(0.75, 4.6); B.cyl(...pot, PLAZA, PLAZA + 0.55, 0.3, 0.36, 4, '#3a2a28', '#2a2320'); green('pine', 'pot', pot[0], PLAZA + 0.42, pot[1], 1.35, 1.7); collider.circle(...pot, 0.4);
  }

  // Athletic building: silver panels, gold walls to the north and east, one great window over the forecourt.
  {
    const r = blocks['athletic-auditorium'], top = roof['athletic-auditorium'], es = edges(r), gold = es.filter(q => q.l > 20 && (q.a[1] + q.b[1]) / 2 < -45 && (q.a[0] + q.b[0]) / 2 > 45);
    for (const q of gold) {
      B.beam(q.a, q.b, PLAZA - 4, top + 0.6, 0, 0.3, GOLD, '#f0c04a');
      for (let s = 1.6; s < q.l; s += 1.6) B.beam(...part(q.a, q.b, s, s + 0.06), PLAZA - 4, top + 0.6, 0.29, 0.34, tint(GOLD, 0.72)); for (let y = PLAZA + 3; y < top; y += 3) B.beam(q.a, q.b, y, y + 0.06, 0.29, 0.34, tint(GOLD, 0.72));
    }
    B.prism(orient([[38.1, -47.8], [59.4, -40.6], [57.3, -34.6], [36.1, -41.8]]), top, top + 1.6, WHITE, { top: '#e4e6e3' });
    const south = es.filter(q => q.l > 20).sort((a, b) => b.a[1] + b.b[1] - a.a[1] - a.b[1])[0], west = south.a[0] < south.b[0], m = (d0, d1) => (west ? part(south.a, south.b, d0, d1) : part(south.a, south.b, south.l - d1, south.l - d0)); // metres from the west corner
    const W0 = 3.7, W1 = 23.6, y0 = 16.5, y1 = 23, n = 16, w = (W1 - W0) / n, rows = [0, 0.75, 1.5, 2.9, 4.2, 5.5, 6.5];
    for (let i = 0; i < n; i++) for (let k = 1; k < rows.length; k++) G.pane(...m(W0 + i * w, W0 + (i + 1) * w), y0 + rows[k - 1], y0 + rows[k], 0.03, k < 3 ? '#1f5247' : (i + k * 3) % 3 ? '#4fa892' : '#6cc0aa', 1 + (paneSeed++ % 900), [i * w, (i + 1) * w, rows[k - 1] / 6.5, rows[k] / 6.5]);
    rows.forEach((v, k) => B.beam(...m(W0, W1), y0 + v - 0.045, y0 + v + 0.045, 0, k % 6 ? 0.16 : 0.2, '#e3e9e7')); for (let i = 0; i <= n; i++) B.beam(...m(W0 + i * w - 0.03, W0 + i * w + 0.03), y0, y1, 0, 0.09, i % n ? '#4b7571' : '#e3e9e7');
    B.beam(...m(0, 12), 23.95, 24.2, 0, 0.45, '#8f9aa3', '#b9c2c8'); B.beam(...m(0, south.l), 23.6, 23.72, 0, 0.1, '#8f9aa3'); B.beam(...m(24.95, 25.05), PLAZA, top + 0.6, 0, 0.05, '#7d8488'); B.beam(...m(18.4, 19.1), PLAZA + 0.35, PLAZA + 1.15, 0, 0.07, '#8b9295');
    place(sign(['Yongsan International School of Seoul'], { w: 9.5, h: 0.8, color: '#3a3226' }), ...(q => [q.a, q.b])(gold.find(q => q.e > 0.9)), 6.5, top - 0.9, 0.36);
  }
  { const r = blocks.cafeteria, t = roof.cafeteria + 0.55, c = r.reduce((q, p) => [q[0] + p[0] / r.length, q[1] + p[1] / r.length], [0, 0]), k = resample([...r, r[0]].map(p => lerp(p, c, 0.05)), 2.4); for (let i = 0; i < k.length - 1; i++) { B.beam(k[i], k[i + 1], t + 0.75, t + 0.8, -0.025, 0.025, '#aeb4b7'); B.cyl(...k[i], t - 0.5, t + 0.8, 0.025, 0.025, 5, '#aeb4b7'); } }
  // Connectors, lower than the blocks and glazed on both sides, under a plain roof edge
  for (const l of layout.links) {
    if (l.id === 'E') continue; // the open walkway, below
    const edge = l.edge === 'terracotta' ? TERRA : WHITE;
    B.prism(l.p, l.y1 - 0.7, l.y1, edge, { top: ROOF }); B.prism(l.p, l.y0, l.y0 + 0.4, GREY, { top: null }); B.prism(l.p, l.y0 + 0.4, l.y1 - 0.7, '#6f9d99', { top: null });
    edges(l.p).filter(q => q.l > 4).forEach(q => curtain(B, G, q.a, q.b, l.y0 + 0.4, l.y1 - 0.7, l.y1 > 23 ? 3 : 2, 1.6));
    collider.solid(l.p);
  }
  walkway();
  { // Condenser tower on the field's south edge
    const { tower: p, towerTop: t } = layout.wing, c = p.reduce((s, q) => [s[0] + q[0] / 4, s[1] + q[1] / 4], [0, 0]); B.prism(p, PLAZA, t, WHITE, { top: ROOF }); collider.solid(p);
    for (let k = -2; k < 3; k++) for (const o of [-1.4, 1.4]) B.box(c[0] + k * 1.5 - o * 0.3, t, c[1] + k * 0.47 + o * 0.95, 1.1, 1.4, 1, 0.31, '#d9dcda');
  }

  // Platforms
  F.flat(layout.campus, PLAZA, ASPHALT, false, [layout.deck.ramp.p]);
  F.flat(layout.field, FIELD, '#a8503d');
  // Paved aprons round the blocks, just proud of the asphalt.
  F.flat(orient([[-56, 17], [-66, -3.5], [-54.6, -36], uv(-5.5, SOUTH), [9.4, -44.3], [5.6, -33.1], [11.9, -30.6], [13.2, -28.4], [21.4, -23], [24, -21.6], [20.6, -9.5], [16.5, -6.6], [15.5, 4.5], [17, 8], [15.2, 15.5], [9, 21], [7.8, 23.4], [4.2, 34.8], [15, 39], [17.5, 45.4], [27.4, 49.6], [30.8, 55.6], [28.6, 65.6], [31.4, 78.8], [28.2, 90], [-36, 69.6], [-44.6, 42.6]]), PLAZA + 0.03, PAVER);

  // Retaining walls: field over the plaza, and the hillside behind the blocks.
  const STONE = '#a8a397', wallTo = (a, b, y0, col = WHITE) => B.beam(uv(...a), uv(...b), y0, FIELD + HIGH, -0.5, 0.05, col, KERB);
  wallTo([-12.3, SOUTH], [57.2, SOUTH], PLAZA - 3.2); wallTo([65, SOUTH], [65, 69.5], PLAZA - 0.5);  wallTo([73, 69.5], [73, 62], PLAZA - 1, '#96928a');
  B.beam(uv(57.2, SOUTH), uv(65, SOUTH), 23.3, FIELD + HIGH, -0.5, 0.05, WHITE, KERB); collider.walls([uv(-12.3, SOUTH), uv(65, SOUTH), uv(65, 69.5)], false, 0.25);
  { // East of the field: grass falling from the fence to a curved wall of dark blocks with a pale capping
    const fine = resample(layout.sand, 2), last = layout.sand.length - 1, topAt = q => heightAt(...lerp(q, [50, -110], 0.004)), foot = q => Math.min(topAt(q) - 1, ...[0.5, 2, 3.5].map(d => terrain.terrainAt(q[0] + d, q[1])), terrain.terrainAt(q[0], q[1] + 2)) - 1;
    for (let k = 0; k < fine.length - 1; k++) { const [a, b] = [fine[k], fine[k + 1]], [ya, yb] = [topAt(a), topAt(b)]; B.beam(a, b, [foot(a), foot(b)], [ya + 0.1, yb + 0.1], -0.3, 0.3, '#77736c'); B.beam(a, b, [ya + 0.1, yb + 0.1], [ya + 0.32, yb + 0.32], -0.36, 0.36, '#c9c1ab'); }
    collider.walls(layout.sand, false, 0.35);
    // Rows between the wall and the fence line, so the grass bends as heightAt does
    const [f0, f1] = [layout.sand[0], layout.sand[last]], N = 40, M = 6, side = Array.from({ length: N + 1 }, (_, k) => { const z = f0[1] + ((-77.2 - f0[1]) * k) / N, on = Math.min(1, (z - f0[1]) / (f1[1] - f0[1])), w = lerp(f0, f1, on); return [z, w[0], z < -81 ? w[0] : 61 - (61 - w[0]) * Math.max(0, (-77.2 - z) / 3.8)]; });
    const east = z => { for (let k = 0; k < last; k++) { const [a, b] = [layout.sand[k], layout.sand[k + 1]]; if (b[1] >= z && a[1] <= z) return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1] || 1); } return 61; };
    for (let k = 0; k < N; k++) for (let m = 0; m < M; m++) { const P = (r, t) => { const x = r[2] - 0.5 + (east(r[0]) - r[2] + 0.5) * t, h = heightAt(x, r[0]); return [x, Math.min(h, FIELD) + 0.02, r[0]]; }, [r, q] = [side[k], side[k + 1]]; F.quad(P(q, m / M), P(q, (m + 1) / M), P(r, (m + 1) / M), P(r, m / M), '#829b43'); }
  }
  eastBank();
  /** Along Itaewon-ro below the athletic block, from the winter street pictures: a stained retaining wall under bare vines, a slope of
   *  dry grass, a steel guard rail, the hillside ramp, and a pale green iron fence on its far side. Wall height and slope are estimated. */
  function eastBank() {
    const line = offset(layout.itaewon, 13.7), west = line[5][0] < layout.itaewon[5][0] ? line : offset(layout.itaewon, -13.7), base = resample(west.filter(q => q[1] > -88 && q[1] < -28), 2), RAILX = 87, last = base.length - 1;
    const foot = q => heightAt(q[0] + 0.6, q[1]), rampY = z => heightAt(86.4, z) + 0.05, topAt = (q, i) => foot(q) + 0.25 + Math.min(2.6, Math.max(0, rampY(q[1]) - foot(q) - 0.5)) * Math.min(1, i / 4, (last - i) / 4), tops = base.map(topAt), DRY = '#a48c62', P = (i, t) => [base[i][0] + (RAILX - base[i][0]) * t, tops[i] + (rampY(base[i][1]) - tops[i]) * t, base[i][1]];
    for (let i = 0; i < last; i++) {
      const [a, b] = [base[i], base[i + 1]]; B.beam(a, b, [foot(a) - 0.8, foot(b) - 0.8], [tops[i] + 0.08, tops[i + 1] + 0.08], -0.18, 0.18, '#a0968a', '#b5ac9e');
      for (let k = 0; k < 3; k++) { const q = [P(i, k / 3), P(i, (k + 1) / 3), P(i + 1, (k + 1) / 3), P(i + 1, k / 3)]; B.quad(...q, DRY); B.quad(...q.reverse(), DRY); }
      for (let k = 0; k < 9; k++) { // bare vines, wandering up the face
        const rise = (tops[i] - foot(a)) * (0.5 + R() * 0.5); let t = R(), h = foot(a);
        for (let n = 0; n < 5 && rise > 0.6; n++) { const u = Math.min(1, Math.max(0, t + (R() - 0.5) * 0.22)), g = h + rise / 5, w = 0.05 - n * 0.007; if (Math.abs(u - t) > 0.004) for (const o of [0.19, -0.21]) { const [p, q, yp, yq] = u > t ? [t, u, h, g] : [u, t, g, h]; B.beam(lerp(a, b, p), lerp(a, b, q), [yp, yq], [yp + w + 0.04, yq + w + 0.04], o, o + 0.02, '#54463b'); } t = u; h = g; }
      }
      for (let k = 0; k < 6; k++) { const t = R(), [x, y, z] = P(i, t), h = 0.25 + R() * 0.4; green('bush', '', x, y - 0.08, z + R() * 2, h, h * 2.6, ['#a98f5e', '#b8a06b', '#8f7a4c', '#9a7f56'][k % 4]); }
      if (i % 2) { const [x, y, z] = P(i, 0.93); green('sprig', '', x, y + 0.3, z, 0.9, 1.3, '#d3a648'); green('sprig', '', x + 0.3, y + 0.2, z + 0.9, 0.8, 1.1, '#c4963f'); }
    }
    collider.walls(base, false, 0.25);
    const rail = resample([[RAILX, -112], [RAILX, -28]], 3); rail.forEach((q, i) => { const y = rampY(q[1]) - 0.1; B.cyl(...q, y - 0.3, y + 0.8, 0.06, 0.06, 6, '#9aa0a0'); if (i) { const p = rail[i - 1], v = rampY(p[1]) - 0.1; for (const [h, o] of [[0.42, 0.07], [0.52, 0.03], [0.62, 0.07]]) B.beam(p, q, [v + h, y + h], [v + h + 0.1, y + h + 0.1], -o, o, '#b4babb'); } }); collider.walls(rail, false, 0.12);
    const iron = resample([[78.6, -118], [78.6, -30]], 8), GREENIRON = '#8fb3a0'; iron.forEach((q, i) => {
      const y = heightAt(...q); B.box(q[0], y - 0.4, q[1], 0.55, 2.2, 0.55, 0, '#8d6f5f', '#b7aea2'); if (!i) return; const p = iron[i - 1], v = heightAt(...p);
      for (const h of [0.25, 1.2]) B.beam(p, q, [v + h, y + h], [v + h + 0.06, y + h + 0.06], -0.03, 0.03, GREENIRON); for (let k = 1; k < 32; k++) { const c = lerp(p, q, k / 32), g = v + ((y - v) * k) / 32; B.box(c[0], g + 0.1, c[1], 0.035, 1.4, 0.035, 0, GREENIRON); }
    }); collider.walls(iron, false, 0.15);
  }
  const { hill, outer, y: wy } = terrain.shelf;
  /** Clipped hedge on the hill side of the path: the collider runs along it. */
  const hedgerow = (p, q, h) => {
    B.beam(p, q, h.map((v, k) => Math.min(v, terrain.terrainAt(...[p, q][k])) - 0.8), h.map(v => v + 1.05), -0.32, 0.32, '#4f6b31', '#5f7d39'); collider.wall(p, q, 0.32);
    resample([p, q], 0.55).forEach((c, k, all) => { const v = h[0] + ((h[1] - h[0]) * k) / (all.length - 1); for (const o of [-0.28, 0.28]) green('sprig', 'hedge', c[0] + o, v + 0.75 + R() * 0.3, c[1] + o * 0.5, 0.5, 0.65); });
  };
  for (let i = 0; i < hill.length - 1; i++) {
    const [a, b, c, d] = [hill[i], hill[i + 1], outer[i + 1], outer[i]], y = [wy[i], wy[i + 1]];
    const T = (q, h) => [q[0], h, q[1]];
    const f = [T(a, PLAZA - 0.5), T(b, PLAZA - 0.5), T(b, y[1]), T(a, y[0])], t = [T(a, y[0]), T(b, y[1]), T(c, y[1]), T(d, y[0])];
    B.quad(...f, STONE); B.quad(...[...f].reverse(), STONE); B.quad(...t, '#7f8456'); B.quad(...[...t].reverse(), '#7f8456');
    { const p = [[a, d, 0.42, 0], [b, c, 0.42, 1], [b, c, 0.86, 1], [a, d, 0.86, 0]].map(([m, n, k, e]) => T(lerp(m, n, k), y[e] + 0.03)); B.quad(...p, '#8a5547'); B.quad(...p.reverse(), '#8a5547'); } // red-brown path
    hedgerow(d, c, y);
    B.beam(a, b, y, [y[0] + 0.2, y[1] + 0.2], -0.3, 0.3, KERB);
    B.beam(a, b, [y[0] + 1.2, y[1] + 1.2], [y[0] + 1.27, y[1] + 1.27], -0.03, 0.03, '#6d777b');
    B.box(a[0], y[0], a[1], 0.07, 1.3, 0.07, 0, '#6d777b');
  }
  collider.walls(hill, false, 0.2); collider.wall([39.3, -72.6], [66, -64], 0.2); collider.wall(uv(72.7, 69.8), [39.5, -71.8], 0.25); // the cut bank behind the athletic block
  for (const i of [0, hill.length - 1]) hedgerow(hill[i], outer[i], [wy[i], wy[i]]);

  // Football markings and goals; the turf, track and courts are in courts.js
  {
    const { W, L } = layout, q = (u0, v0, u1, v1, y, c) => F.flat([uv(u0, v0), uv(u1, v0), uv(u1, v1), uv(u0, v1)], y, c);
    const LW = 0.12, Y = FIELD + 0.04, WL = '#f4f6f2', u0 = 1, u1 = W - 1, v0 = 3, v1 = L - 3, cu = W / 2, cv = L / 2;
    const line = (a, b, c, d) => q(Math.min(a, c) - LW / 2, Math.min(b, d) - LW / 2, Math.max(a, c) + LW / 2, Math.max(b, d) + LW / 2, Y, WL);
    const arc = (cx, cy, r, t0, t1) => { for (let i = 0, n = Math.ceil((t1 - t0) * 9); i < n; i++) { const P = (t, k) => uv(cx + Math.cos(t) * (r + k), cy + Math.sin(t) * (r + k)), a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n; F.flat([P(a, -LW / 2), P(b, -LW / 2), P(b, LW / 2), P(a, LW / 2)], Y, WL); } };
    line(u0, v0, u1, v0); line(u0, v1, u1, v1); line(u0, v0, u0, v1); line(u1, v0, u1, v1); line(u0, cv, u1, cv);
    arc(cu, cv, 8.5, 0, Math.PI * 2); arc(cu, cv, 0.12, 0, Math.PI * 2);
    for (const [v, s] of [[v0, 1], [v1, -1]]) {
      for (const [w, d] of [[36, 14.2], [16.6, 5]]) { line(cu - w / 2, v, cu - w / 2, v + s * d); line(cu + w / 2, v, cu + w / 2, v + s * d); line(cu - w / 2, v + s * d, cu + w / 2, v + s * d); }
      arc(cu, v + s * 10, 0.12, 0, Math.PI * 2);
      const t = Math.acos(4.2 / 8.5); arc(cu, v + s * 10, 8.5, s > 0 ? Math.PI / 2 - t : -Math.PI / 2 - t, s > 0 ? Math.PI / 2 + t : -Math.PI / 2 + t);
      for (const u of [u0, u1]) arc(u, v, 1, (u === u0 ? (s > 0 ? 0 : -0.5) : (s > 0 ? 0.5 : 1)) * Math.PI, (u === u0 ? (s > 0 ? 0.5 : 0) : (s > 0 ? 1 : 1.5)) * Math.PI);
      // Goal: white frame, sloping net stays
      const P = (u, d) => uv(cu + u, v - s * d), hw = 3.66 + 0.06;
      for (const u of [-hw, hw]) {
        const p = P(u, 0), b = P(u, 2); B.cyl(p[0], p[1], FIELD, FIELD + 2.5, 0.06, 0.06, 8, '#ffffff');
        B.beam(p, b, [FIELD + 2.44, FIELD], [FIELD + 2.5, FIELD + 0.06], -0.03, 0.03, '#e8e8e8'); B.beam(p, b, FIELD, FIELD + 0.06, -0.03, 0.03, '#e8e8e8');
        collider.circle(p[0], p[1], 0.06); collider.wall(p, b, 0.05);
      }
      B.beam(P(-hw, 0), P(hw, 0), FIELD + 2.44, FIELD + 2.56, -0.06, 0.06, '#ffffff'); B.beam(P(-hw, 2), P(hw, 2), FIELD, FIELD + 0.06, -0.03, 0.03, '#e8e8e8');
      collider.wall(P(-hw, 2), P(hw, 2), 0.05); for (const [u, d] of [[-hw, 0.15], [hw, 0.15], [-hw, 1.85], [hw, 1.85]]) { const w = P(u * 1.03, d); B.box(w[0], FIELD, w[1], 0.3, 0.3, 0.09, 0.3, '#22272a'); }
      const net = '#e9eeee';
      for (let k = 0; k <= 24; k++) { const u = -hw + (2 * hw * k) / 24; B.beam(P(u, 0), P(u, 2), [FIELD + 2.44, FIELD], [FIELD + 2.455, FIELD + 0.015], -0.008, 0.008, net); }
      for (let k = 1; k < 9; k++) { const y = FIELD + 2.44 * (1 - k / 9), d = (2 * k) / 9; B.beam(P(-hw, d), P(hw, d), y, y + 0.015, -0.008, 0.008, net); for (const u of [-hw, hw]) B.beam(P(u, 0), P(u, d), y, y + 0.015, -0.008, 0.008, net); }
    }
  }

  // Field fence: dark red-brown I-columns 9 m tall every 4 m on concrete footings, thin black mesh and rails; one opening, at the head of the stairs
  const net = new Builder(), IRON = '#4a2521', WIRE = '#191b1c';
  const fence = (pts, y, h) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]], l = len(a, b), n = Math.max(1, Math.round(l / 4)), rows = Math.round(h / 2.2), rot = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let k = 0; k <= n; k++) {
        const q = lerp(a, b, k / n), g = [Math.cos(rot + Math.PI / 2) * 0.11, Math.sin(rot + Math.PI / 2) * 0.11];
        for (const s of [-1, 1]) B.box(q[0] + g[0] * s, y, q[1] + g[1] * s, 0.2, h, 0.03, rot, IRON);
        B.box(q[0], y, q[1], 0.03, h, 0.2, rot, IRON); B.box(q[0], y, q[1], 0.5, 0.22, 0.5, rot, '#c2c0b9');
        if (k < n) { const m = lerp(a, b, (k + 0.5) / n); B.box(m[0], y, m[1], 0.05, h, 0.05, rot, WIRE); }
      }
      for (let f = 0; f <= rows; f++) B.beam(a, b, y + 0.12 + ((h - 0.16) * f) / rows, y + 0.16 + ((h - 0.16) * f) / rows, -0.02, 0.02, WIRE);
      net.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], '#ffffff', [[0, 0], [l, 0], [l, h], [0, h]]);
      collider.wall(a, b, 0.1);
    }
  };
  const f = uv, top = FIELD + HIGH; // on the white wall the mesh stands on its coping
  fence([f(-12, 69), f(-12, -26.2), f(55.2, -26.2), f(55.2, -7.2), f(69.8, -7.2), f(72.7, -4), f(72.7, 69.8)], FIELD, 9);
  fence([f(-12, 69), f(-12, SOUTH - 0.25), f(64.75, SOUTH - 0.25), f(64.75, 69.5)], top, 6.8);
  fence([f(-12, -7.4), f(24, -7.4)], FIELD, 3); fence([f(30, -7.4), f(55.2, -7.4)], FIELD, 3);
  for (const [u, v] of [[-11.3, 14], [-11.3, 46], [-11.3, 78], [71.8, 10], [71.8, 52], [63.6, 92]]) {
    const p = uv(u, v), s = u < 0 ? 1 : -1; B.cyl(p[0], p[1], FIELD, FIELD + 15, 0.2, 0.11, 8, '#c9cdce'); collider.circle(p[0], p[1], 0.22);
    for (const y of [14, 15]) B.beam(uv(u, v - 1.7), uv(u, v + 1.7), FIELD + y, FIELD + y + 0.12, -0.06, 0.06, '#9ba2a4');
    for (const y of [14.1, 15.1]) for (const k of [-1.3, -0.45, 0.45, 1.3]) { const q = uv(u + s * 0.25, v + k); B.box(q[0], FIELD + y, q[1], 0.35, 0.5, 0.6, 0.3, '#e9ecec'); }
  }

  buildGrounds(ctx, B, G, F);
  turningIsland();
  { const p = offset(layout.rim, 1.5); const side = inside(layout.campus, ...p[4]) ? 1 : -1; F.strip(layout.rim, side < 0 ? -2.4 : 0, side < 0 ? 0 : 2.4, heightAt, 0.07, '#cdc7b8'); const k = offset(layout.rim, side * 2.4); for (let i = 0; i < k.length - 1; i++) B.beam(k[i], k[i + 1], PLAZA - 0.1, PLAZA + 0.12, -0.1, 0.1, '#bcbdba'); }
  forecourt();
  { // East side of the athletic block, from the aerial: a planted strip, a yellow loading box, asphalt as far as a kerb and rail, then grass
    const edge = [[69.4, -61.6], [69.3, -52], [65.7, -38], [62.6, -26.5], [60.6, -17]], c = layout.campus.slice(16, 21), Y = PLAZA + 0.05, YEL = '#e3a92c', box = [[63.4, -54.6], [66.9, -53.5], [62.4, -41.4], [59.2, -42.4]];
    F.flat([...edge, ...[...c].reverse()], Y, '#829b43'); for (let i = 0; i < edge.length - 1; i++) B.beam(edge[i], edge[i + 1], PLAZA - 0.2, PLAZA + 0.17, -0.1, 0.1, KERB);
    const rail = resample(edge, 2); rail.forEach((q, i) => { B.cyl(...q, PLAZA, PLAZA + 1.1, 0.03, 0.03, 6, '#8a9295'); if (i) for (const h of [0.55, 1.07]) B.beam(rail[i - 1], q, PLAZA + h, PLAZA + h + 0.045, -0.022, 0.022, '#8a9295'); }); collider.walls(edge, false, 0.12);
    box.forEach((a, i) => F.strip([a, box[(i + 1) % 4]], -0.07, 0.07, () => Y, 0.02, YEL));
    const bed = orient([[62.7, -60.5], [64.3, -60], [59.5, -44.4], [58, -44.9]]); B.prism(bed, PLAZA - 0.1, PLAZA + 0.16, KERB, { top: '#7f6f4c' }); collider.solid(bed); for (let i = 0; i < 70; i++) { const p = lerp(lerp(bed[0], bed[1], 0.2 + R() * 0.6), lerp(bed[3], bed[2], 0.2 + R() * 0.6), R()); green('bush', '', p[0], PLAZA + 0.1, p[1], 0.4 + R() * 0.4, 0.9, ['#8a7a4a', '#6f9140', '#a08a50'][i % 3]); }
    for (let i = 0; i < 160; i++) { const k = i % 4, p = lerp(lerp(edge[k], edge[k + 1], R()), lerp(c[k], c[k + 1], R()), 0.3 + R() * 0.7); green('bush', '', p[0], PLAZA, p[1], 0.5 + R() * 0.7, 1.4, ['#6f9140', '#86a84e', '#a08a50', '#5f8038'][i % 4]); }
  }

  // The walkway level: paved deck, steps to the forecourt, the ramp that dives under it, the covered walkway above, and the broad flight to the field.
  function walkway() {
    const { p, under, steps, ramp, stairs } = layout.deck, RAIL = '#5b6468', BRICK = '#c3b3a8', CONC = '#a3a7a8', low = PLAZA - ramp.depth, at2 = q => heightAt(...q);
    const rail = (a, b, ya, yb = ya) => { const n = Math.max(1, Math.round(len(a, b) / 1.6)); for (const h of [0.3, 0.55, 0.8, 1.05]) B.beam(a, b, [ya + h - 0.025, yb + h - 0.025], [ya + h + 0.025, yb + h + 0.025], -0.025, 0.025, RAIL); for (let i = 0; i <= n; i++) { const q = lerp(a, b, i / n), y = ya + ((yb - ya) * i) / n; B.cyl(...q, y, y + 1.1, 0.035, 0.035, 6, RAIL); } collider.wall(a, b, 0.06); };
    B.prism(orient(p), low, DECK - 0.02, CONC, { top: null }); F.flat(orient(p), DECK, BRICK); F.flat(orient(under), q => (q === under[0] || q === under[4] ? PLAZA + 0.05 : DECK), BRICK);
    const [ne, nw, sw, se] = ramp.p; F.flat(orient(ramp.p), q => (q === ne || q === se ? PLAZA : low), '#5f5a55');
    // Side walls of the ramp; at the far end it goes in under the deck beneath a height-limit sign
    B.beam(sw, se, low - 0.2, [DECK - 0.1, PLAZA + 0.55], -0.16, 0.16, CONC); collider.wall(sw, se, 0.2); B.beam(nw, ne, low - 0.2, [DECK, DECK], -0.02, 0.12, CONC); collider.wall(nw, ne, 0.1); rail(nw, ne, DECK);
    { const s = E, up = q => [q[0] - s[0] * 0.05, q[1] - s[1] * 0.05]; B.beam(up(nw), up(sw), low, PLAZA + 0.35, -0.06, 0.06, '#26282a'); B.beam(up(nw), up(sw), PLAZA + 0.35, DECK, -0.35, 0.3, CONC); collider.wall(up(nw), up(sw), 0.3); rail(up(nw), up(sw), DECK);
      const m = lerp(nw, sw, 0.55), r = Math.atan2(E[0], E[1]); for (const [rad, col, o] of [[0.36, '#c8322b', 0.42], [0.27, '#f5f5f2', 0.43]]) { const c = new THREE.Mesh(new THREE.CircleGeometry(rad, 24), new THREE.MeshLambertMaterial({ color: col })); c.position.set(m[0] + s[0] * o, PLAZA + 0.9, m[1] + s[1] * o); c.rotation.y = r; scene.add(c); } }
    B.beam(ne, [29.4, -32.93], PLAZA, PLAZA + 0.06, -0.3, 0.3, '#e0a92e');
    { const q = lerp(se, sw, 0.04); B.box(q[0], PLAZA, q[1] + 0.5, 0.34, 1.15, 0.34, 0.3, '#2c4a9c'); B.box(q[0], PLAZA + 1.15, q[1] + 0.5, 0.34, 0.25, 0.34, 0.3, '#c8322b'); }
    // Steps down to the forecourt, with a yellow line of tactile paving at the head
    { const [a, , , d] = steps.p, go = (q, m) => [q[0] + E[0] * m, q[1] + E[1] * m], h = (DECK - PLAZA) / steps.n, l = steps.n * steps.tread;
      for (let k = 0; k < steps.n; k++) B.prism(orient([go(a, k * steps.tread), go(a, (k + 1) * steps.tread), go(d, (k + 1) * steps.tread), go(d, k * steps.tread)]), PLAZA - 0.1, DECK - h * (k + 1) + 0.01, '#d3c9ba', { top: '#ddd4c6' });
      F.flat(orient([go(a, -0.75), go(a, -0.35), go(d, -0.35), go(d, -0.75)]), DECK + 0.015, '#d9cdbd'); const s = lerp(d, a, 0.02); rail(go(s, 0), go(s, l), DECK, PLAZA); rail(s, lerp(ne, s, 0.02), DECK);
      const land = [go(s, l), [31.6, -31.75], [34, -32.05]]; rail(land[0], land[1], PLAZA + 0.12); rail(land[1], land[2], PLAZA + 0.12); F.flat(orient([go(a, l), go(a, l + 0.25), go(d, l + 0.25), go(d, l)]), PLAZA + 0.14, '#e0a92e'); }
    // Grey pavement along the silver wall behind a curving kerb, from the steps to the corner of the building
    { const kerb = [[27.2, -33], [29.6, -31.9], [31.4, -31.3], [33, -31.35], [35.4, -32.1], [38.4, -32], [43, -30.2], [48, -28.4], [52.5, -27.4], [55, -28.2]], wall = [[54.5, -29.3], [31.1, -37.2], [29.5, -32.4]]; F.flat(orient([...kerb, ...wall]), PLAZA + 0.12, '#a9adae');
      const e = resample(kerb, 1.5); for (let i = 0; i < e.length - 1; i++) B.beam(e[i], e[i + 1], PLAZA - 0.05, PLAZA + 0.14, -0.22, 0.02, '#c4c8c8'); for (const [x, z] of [[33.4, -33.7], [40.4, -32.9], [46.6, -30.6]]) B.box(x, PLAZA + 0.115, z, 1.1, 0.02, 0.7, 0.307, '#4c5154'); }
    // Flight to the field: five runs with landings, between the field wall and the athletic building
    { const { u0, u1, v0, flights, flight, risers, tread } = stairs, h = (FIELD - DECK) / (flights * risers);
      for (let k = 0; k < flights; k++) for (let i = 0; i < risers; i++) { const v = v0 - k * flight - i * tread, y = DECK + h * (k * risers + i + 1), e = i === risers - 1 ? v0 - (k + 1) * flight : v - tread; B.prism(orient([uv(u0 - 0.3, v), uv(u1 + 0.8, v), uv(u1 + 0.8, e), uv(u0 - 0.3, e)]), y - h - 0.05, y, '#cfc6b8', { top: '#dcd4c7' }); }
      for (const u of [u0 + 0.05, (u0 + u1) / 2, u1 - 0.15]) for (let k = 0; k < flights; k++) { const v = v0 - k * flight, y = DECK + h * risers * k; rail(uv(u, v - 0.1), uv(u, v - risers * tread), y, y + h * risers); } }
    // Doors at deck level: the Athletic Building's under the walkway, the auditorium's straight across from them
    for (const { at, out: o } of layout.doors.slice(1)) {
      const l = len(at, o), n = [(o[0] - at[0]) / l, (o[1] - at[1]) / l], P = t => [at[0] - n[1] * t, at[1] + n[0] * t], H = DECK + 2.35, FR = '#a9b0b3', bar = (a, b, y0, y1, d = 0.2) => B.beam(P(a), P(b), y0, y1, -d, d, FR);
      G.pane(P(-1.8), P(1.8), DECK + 0.05, H, 0.1, '#3f6f6c', 440, [0, 3.6, 0, 0.55]);
      for (const t of [-1.8, -0.9, 0, 0.9, 1.8]) bar(t - 0.05, t + 0.05, DECK, H); bar(-1.85, 1.85, H - 0.12, H); bar(-1.85, 1.85, DECK, DECK + 0.12);
      for (const t of [-0.14, 0.1]) B.beam(P(t), P(t + 0.04), DECK + 0.8, DECK + 1.6, -0.27, 0.27, '#f2f4f4');
      F.flat(orient([[-1.7, 0.2], [1.7, 0.2], [1.7, 1.5], [-1.7, 1.5]].map(([t, d]) => [P(t)[0] + n[0] * d, P(t)[1] + n[1] * d])), DECK + 0.02, '#3b4144');
    }
    // Upper level: white floor band and roof on square posts, dark rails, along the ramp and then across the foot of the stairs
    const hall = layout.wing.p, floor = [19.1, 20.7], arm = [[9.4, -44.3], [12.5, -43.35], [8.9, -31.9], [5.6, -33.1]]; // roofed half; the rest of the deck is open to the sky
   
    const ceilOf = r => (r === hall ? [23.3, 24.2] : [23.1, 23.8]); // measured: silver edge over the stairs, white and lower along the ramp
    for (const r of [orient(arm), hall]) { B.prism(r, ...floor, WHITE, { top: PAVER, bottom: '#aebfca' }); B.prism(r, ...ceilOf(r), r === hall ? '#8f9aa3' : WHITE, { top: r === hall ? '#c9c2d2' : ROOF, bottom: '#efe9b4' }); }
    const posts = (a, b, n, ceil, low = n) => { const spot = (i, n) => lerp(a, b, (0.35 + ((len(a, b) - 0.7) * i) / n) / len(a, b)); for (let i = 0; i <= low; i++) { const q = spot(i, low), y = Math.min(at2(q), DECK); B.box(...[q[0], y - 0.1, q[1]], 0.6, floor[0] - y + 0.1, 0.6, 0.307, WHITE); collider.circle(...q, 0.33); } for (let i = 0; i <= n; i++) { const q = spot(i, n); B.box(q[0], floor[1], q[1], 0.42, ceil[0] - floor[1], 0.42, 0.307, ceil[0] === 23.3 ? '#8f9aa3' : '#dfe2e1'); } };
    const inn = (a, b, d) => [out(a, b, a, d), out(a, b, b, d)], o = orient(arm);
    for (const [a, b, n] of [[arm[1], arm[2], 4], [arm[0], arm[3], 4]]) { const s = inside(o, ...lerp(...inn(a, b, 0.35), 0.5)) ? 0.35 : -0.35, e = inn(a, b, s); posts(...e, n, [23.1], 2); for (const h of [0.25, 0.5, 0.75, 1]) B.beam(...e, floor[1] + h, floor[1] + h + 0.05, -0.02, 0.02, RAIL); }
    { const f = [lerp(uv(65, SOUTH), [28.5, -38.1], 0.04), lerp(uv(65, SOUTH), [28.5, -38.1], 0.97)], s = inside(hall, ...lerp(...inn(...f, 0.35), 0.5)) ? 0.35 : -0.35, e = inn(...f, s); posts(...e, 4, [23.3], 2); for (const h of [0.25, 0.5, 0.75, 1]) B.beam(...e, floor[1] + h, floor[1] + h + 0.05, -0.02, 0.02, RAIL); }
    { // Between the two arms the white corner of the field stands forward: floor band, solid wall above, and a deep dark opening on each level
      const a = uv(65, SOUTH), b = uv(57.2, SOUTH), o = out(a, b, a, 0.3), s = o[1] > a[1] ? 1 : -1, l = len(a, b), box = (m0, m1, y0, y1, d, col) => B.beam(...part(a, b, m0, m1), y0, y1, Math.min(0, s * (0.5 + d)), Math.max(0, s * (0.5 + d)), col);
      box(0, l, ...floor, 0.34, WHITE); box(0, l, 23.3, FIELD + HIGH, 0.34, WHITE);
      for (const [y0, y1, shade] of [[DECK, floor[0], '#565c5f'], [floor[1], 23.3, '#6d7375']]) {
        box(0, 0.75, y0, y1, 0.34, WHITE); box(l - 0.65, l, y0, y1, 0.34, WHITE);
        const deep = 5, room = [uv(57.2, SOUTH - deep), uv(65, SOUTH - deep), uv(64.6, SOUTH), uv(57.2, SOUTH)];
        B.beam(room[0], room[1], y0, y1, -0.1, 0.1, shade); B.beam(room[0], room[3], y0, y1, -0.1, 0.1, shade); B.beam(uv(64.5, SOUTH - deep), uv(64.5, SOUTH), y0, y1, -0.1, 0.1, shade);
        B.flat(orient(room), y0 + 0.03, '#8f8c88'); B.flat(orient(room), y1 - 0.02, '#4a4f52', true);
      }
      for (const h of [0.25, 0.5, 0.75, 1]) box(0.75, l - 0.65, floor[1] + h, floor[1] + h + 0.05, 0.3, RAIL); for (const m of [0.36, l - 0.34]) box(m - 0.12, m + 0.12, 17.6, 18.1, 0.37, '#2b2e30'); }
  }
  function ringOf(x, z, r, n, r2 = r, rot = 0) { return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r2; return [x + u * Math.cos(rot) - v * Math.sin(rot), z + u * Math.sin(rot) + v * Math.cos(rot)]; }); }
  /** Turning circle, from the aerial: a wedge of trees and low planting in a yellow-edged kerb, a hatched triangle north of it, an arrow. */
  function turningIsland() {
    const ring = orient([[34.9, 66], [36.8, 66.7], [38, 69.4], [38.6, 72.2], [37.6, 73.2], [35.8, 73], [34.9, 70.5]]), Y = PLAZA + 0.09, YEL = '#e3a92c', mid = [36.6, 70], soil = ring.map(p => lerp(p, mid, 0.09)), tip = [33.95, 60.4], [l, r] = [[34.9, 65.8], [36.8, 66.5]];
    B.prism(ring, PLAZA - 0.2, PLAZA + 0.16, YEL, { top: KERB }); F.flat(soil, PLAZA + 0.2, '#7f6f4c'); collider.solid(ring);
    for (let i = 0; i < 150; i++) { const p = [34 + R() * 5.2, 65.8 + R() * 7.8]; if (inside(soil, ...p) && soil.every((a, k) => lineDist([a, soil[(k + 1) % soil.length]], ...p).d > 0.35)) green('bush', '', p[0], PLAZA + 0.12, p[1], 0.45 + R() * 0.4, 1, ['#5f8038', '#6f9140', '#8a9a45'][i % 3]); }
    resample([...soil, soil[0]], 0.45).forEach(p => green('sprig', 'hedge', p[0], PLAZA + 0.55, p[1], 0.5, 0.6)); soil.forEach((a, k) => B.beam(a, soil[(k + 1) % soil.length], PLAZA + 0.1, PLAZA + 0.6, -0.5, -0.02, '#5a7a35', '#6b8a3c'));
    // Three tall pines, bare below, tied to a timber frame
    const pines = [[36, 67.8, 8.6], [37, 69.9, 9.4], [36.8, 72, 8.2]]; for (const [x, z, h] of pines) {
      const lean = (R() - 0.5) * 0.7, top = [x + lean, z + 0.2]; for (let k = 0; k < 6; k++) { const [a, b] = [k / 6, (k + 1) / 6], q = lerp([x, z], top, a), y0 = PLAZA + 0.2 + a * (h - 1.2); B.cyl(...q, y0, PLAZA + 0.3 + b * (h - 1.2), 0.17 - a * 0.08, 0.16 - b * 0.08, 7, '#7d4f3a'); }
      for (let k = 0; k < 11; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * 1.5; green('bush', '', top[0] + Math.cos(a) * d, PLAZA + h - 1.5 - d * 0.35 + R() * 0.7, top[1] + Math.sin(a) * d, 0.7 + R() * 0.3, 1.9 + R() * 0.6, ['#5d7d3c', '#6b8a42', '#4f7038'][k % 3]); }
      for (const [dx, dz] of [[0.9, 0.5], [-0.8, 0.6], [0, -1]]) { const n = 6; for (let k = 0; k < n; k++) { const t = k / n; B.cyl(x + dx * (1 - t), z + dz * (1 - t), PLAZA + 0.2 + 2.7 * t, PLAZA + 0.2 + 2.7 * (t + 1 / n) + 0.05, 0.045, 0.045, 5, '#9a7c58'); } }
    }
    for (const o of [-0.22, 0.22]) for (let k = 0; k < 2; k++) B.beam([pines[k][0], pines[k][1]], [pines[k + 1][0], pines[k + 1][1]], PLAZA + 2.75, PLAZA + 2.85, o - 0.05, o + 0.05, '#9a7c58');
    for (const [a, b] of [[tip, l], [tip, r]]) F.strip([a, b], -0.08, 0.08, () => Y, 0, YEL); for (let k = 1; k < 7; k++) F.strip([lerp(tip, l, k / 7), lerp(tip, r, Math.min(1, (k + 0.8) / 7))], -0.1, 0.1, () => Y, 0, YEL);
    { const [e, a, b] = [[37.6, 78], [35.9, 73.6], [37.5, 73.7]]; for (const q of [a, b]) F.strip([e, q], -0.08, 0.08, () => Y, 0, YEL); for (let k = 2; k < 6; k++) F.strip([lerp(e, a, k / 6), lerp(e, b, Math.min(1, (k + 0.7) / 6))], -0.1, 0.1, () => Y, 0, YEL); }
    F.strip([[41.6, 73.5], [41.5, 71]], -0.08, 0.08, () => Y, 0, '#f2f2ee'); F.flat([[42, 71.1], [41, 71.1], [41.4, 69.4]], Y, '#f2f2ee');
    F.strip([[31.2, 62.5], [31.5, 65.6]], -0.08, 0.08, () => Y, 0, '#f2f2ee'); F.flat([[31.05, 65.5], [32, 65.4], [31.7, 67.2]], Y, '#f2f2ee');
  }
  function island(x, z, a, b, rot, y) {
    // Kerb and clipped hedge follow the slope.
    const o = orient(ringOf(x, z, a, 20, b, rot)), T = (q, h) => [q[0], heightAt(...q) + h, q[1]];
    const tier = (da, h0, h1, col, top) => { const r = orient(ringOf(x, z, a - da, 20, b - da, rot)); r.forEach((p, i) => { const q = r[(i + 1) % r.length]; B.quad(T(q, h0), T(p, h0), T(p, h1), T(q, h1), col); B.tri([x, y + h1 + 0.08, z], T(q, h1), T(p, h1), top); }); };
    tier(0, -0.3, 0.2, KERB, KERB); tier(0.35, 0, 0.9, '#3f5c2a', '#5d7d38'); tier(0.9, 0.8, 1.1, '#4b6a30', '#6b8c3e');
    for (let t = 0; t < 130; t++) { const q = Math.sqrt(R()), an = R() * 6.283, u = Math.cos(an) * (a - 0.45) * q, v = Math.sin(an) * (b - 0.45) * q, p = [x + u * Math.cos(rot) - v * Math.sin(rot), z + u * Math.sin(rot) + v * Math.cos(rot)]; green('sprig', 'hedge', p[0], heightAt(...p) + (q > 0.86 ? 0.15 + R() * 0.45 : q > 0.7 ? 0.62 : 0.92), p[1], 0.5, 0.55); }
    collider.solid(o);
  }

  function forecourt() {
    // White bus bays in front of the blossom wall
    { const { a, b } = edges(blocks['elementary-north']).find(q => blossomEdge('elementary-north', q)); for (const o of [1.6, 5]) F.strip([out(a, b, a, o), out(a, b, b, o)], -0.06, 0.06, heightAt, 0.055, '#f2f2ee'); F.strip([out(a, b, a, 3.3), out(a, b, b, 3.3)], -0.05, 0.05, heightAt, 0.055, '#d9c88a'); for (let m = 3; m < 30; m += 9) for (const q of [m, m + 0.4]) F.strip([out(a, b, part(a, b, q, 0)[0], 1.6), out(a, b, part(a, b, q, 0)[0], 5)], -0.06, 0.06, heightAt, 0.055, '#f2f2ee'); }
    // Buses parked where the satellite and aerial pictures show them: between the cafeteria and the high school, clear of the bus route
    // Noses east, side by side, as in the aerial picture
    const spots = [[6.2, 15.2, -1.26], [5.4, 18.9, -1.26], [9.7, 27.3, -1.26], [8.3, 31.7, -1.26]], geos = [];
    for (const [x, z, rot] of spots) {
      const b = buildBus(); b.position.set(x, PLAZA, z); b.rotation.y = rot; b.updateMatrixWorld(true);
      b.children.forEach(m => geos.push(m.geometry.clone().applyMatrix4(m.matrixWorld)));
      const c = Math.cos(rot), s = Math.sin(rot), Q = (u, v) => [x + u * c + v * s, z - u * s + v * c];
      collider.solid(orient([Q(-1.3, -4.6), Q(1.3, -4.6), Q(1.3, 4.6), Q(-1.3, 4.6)]));
    }
    geos.forEach(g => B.add(g));
    // Benches along the fronts
    for (const [x, z, r] of [[31.2, 88, -0.2]]) {
      B.box(x, PLAZA + 0.38, z, 2.2, 0.08, 0.5, r, '#a87b4e'); for (const s of [-0.8, 0.8]) B.box(x + s * Math.cos(r), PLAZA, z + s * Math.sin(r), 0.1, 0.4, 0.45, r, DARK);
      collider.wall([x - Math.cos(r), z - Math.sin(r)], [x + Math.cos(r), z + Math.sin(r)], 0.28);
    }
    // Railing where the plaza overlooks the drive
    const edge = resample(layout.rim, 2), side = offset(edge, 0.4), use = inside(layout.campus, ...side[4]) ? side : offset(edge, -0.4);
    for (let i = 0; i < use.length - 1; i++) { for (const h of [0.12, 1.12]) B.beam(use[i], use[i + 1], PLAZA + h - 0.03, PLAZA + h + 0.03, -0.03, 0.03, '#4a5054'); B.box(...[use[i][0], PLAZA, use[i][1]], 0.08, 1.15, 0.08, 0, '#4a5054'); }
    for (const q of resample(use, 0.22)) B.box(q[0], PLAZA + 0.12, q[1], 0.03, 1, 0.03, 0, '#4a5054');
    collider.walls(use, false, 0.1);
  }

  scene.add(B.mesh(mats.solid), G.mesh(mats.glass, false), F.mesh(mats.solid, false), Object.assign(net.mesh(mats.net, false, false), { renderOrder: 2 }));
}
