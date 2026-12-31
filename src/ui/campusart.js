// The Campus level: an axonometric drawing of the school, built once in metres and painted at any scale.
import { BOUGHS, WINDOWS } from '../world/blossom.js';
import { COACH, COACHES, GOLD, HARD, LANES, PLAY, ROOFTOPS, slab, SURFACES } from './plan.js';
import { BASE, clamp, project, tint } from './util.js';

/** Seen from the east-north-east, so the glass fronts, the blossom wall and the field all face the reader. */
export const CAMPUS_CAMERA = { rot: (112 * Math.PI) / 180, tilt: (47 * Math.PI) / 180 };
const UNIT = { cx: 0, cz: 0, scale: 1, w: 0, h: 0, ...CAMPUS_CAMERA };
// The drawn sheet, in unscaled screen metres.
export const SHEET = { x0: -300, x1: 330, y0: -185, y1: 215 };

const WHITE = '#F3F2EC', TERRA = '#94493A', STONE = '#BDB6A8', MUSTARD = '#DDAA33', ROOF = '#DCD8CE';
const TEAL = '#5FA8A5', TEAL_DARK = '#3C7F80', TEAL_PALE = '#9CCBC6';
const ASPHALT = '#8E8F8F', RED = '#C9523D', KERB = '#E9E5DA', LINE = '#FBFAF5';
const AUTUMN = [['#B4512E', '#CB6A3C'], ['#C98A2E', '#DFA646'], ['#9C3F2C', '#B9553A'], ['#7D7F3A', '#959749'], ['#A8702F', '#C08A42'], ['#4F6B3C', '#64814A']];

export const inside = (p, x, z) => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [ax, az] = p[i], [bx, bz] = p[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
};
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const mid = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
/** Same winding for every ring, so the outward side of an edge is known. */
const wound = p => (p.reduce((s, [x, z], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * z; }, 0) < 0 ? [...p].reverse() : p);
/** Even steps along a line. */
function walk(line, step) {
  const out = [line[0]];
  let left = step;
  for (let i = 1; i < line.length; i++) {
    let a = line[i - 1], d = Math.hypot(line[i][0] - a[0], line[i][1] - a[1]);
    while (d >= left) { a = lerp(a, line[i], left / d); out.push(a); d -= left; left = step; }
    left -= d;
  }
  return out;
}
const beside = (line, d) => line.map((p, i) => {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [p[0] + ((a[1] - b[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d];
});
// Towards the reader, on the ground.
const VIEWER = [Math.sin(CAMPUS_CAMERA.rot), Math.cos(CAMPUS_CAMERA.rot)];

export function buildCampus(data, heightAt, plan) {
  const ops = [];
  const P = (x, z, y) => project(UNIT, x, z, y);
  const ground = (x, z) => clamp(heightAt(x, z), -45, 230);
  /** fine: smallest scale (px per metre) at which the detail is worth painting. */
  const op = (color, draw, { width = 0, fine = 0 } = {}) => {
    const last = ops.at(-1), same = last && last.color === color && last.width === width && last.fine === fine;
    const path = same ? last.path : new Path2D();
    draw(path);
    if (!same) ops.push({ path, color, width, fine });
  };
  const poly = (color, pts, o) => op(color, p => { pts.forEach((q, i) => (i ? p.lineTo(...q) : p.moveTo(...q))); if (!o?.width || o.close) p.closePath(); }, o);
  const flat = (color, ring, y, o) => poly(color, ring.map(([x, z]) => P(x, z, y ?? ground(x, z))), o);

  const onSheet = p => p.some(([x, z]) => { const [sx, sy] = P(x, z, BASE); return sx > SHEET.x0 - 40 && sx < SHEET.x1 + 40 && sy > SHEET.y0 - 60 && sy < SHEET.y1 + 60; });

  // ---- Ground: shaded cells ----
  const cell = 5, tones = new Map(), wood = data.woods.map(w => w.p).filter(p => onSheet(p));
  const yard = wound(plan.campus), { W, L, uv } = plan;
  const box = (u0, v0, u1, v1) => [uv(u0, v0), uv(u1, v0), uv(u1, v1), uv(u0, v1)];
  const terrace = wound(plan.field);
  const fieldY = ground(...uv(W / 2, L / 2));
  const drive = walk(plan.drive, 1.5);
  const N = 480, heights = new Map(), hAt = (i, j) => { const k = i * N + j; if (!heights.has(k)) heights.set(k, ground(i * cell - 420, j * cell - 420)); return heights.get(k); };
  for (let i = 0; i < 170; i++) for (let j = 0; j < 170; j++) {
    const x = i * cell - 420, z = j * cell - 420, [sx, sy] = P(x, z, BASE);
    if (sx < SHEET.x0 - 60 || sx > SHEET.x1 + 60 || sy < SHEET.y0 - 60 || sy > SHEET.y1 + 60) continue;
    const a = hAt(i, j), b = hAt(i + 1, j), c = hAt(i + 1, j + 1), d = hAt(i, j + 1);
    const gx = (b + c - a - d) / 2 / cell, gz = (c + d - a - b) / 2 / cell;
    const lit = (0.5 * gx - 0.62 * gz + 0.75) / Math.hypot(gx, gz, 1), tone = clamp(Math.round((lit - 0.75) * 40), -18, 10);
    if (!tones.has(tone)) tones.set(tone, [tint('#DDD6C2', tone * 0.013), []]);
    tones.get(tone)[1].push([P(x, z, a), P(x + cell, z, b), P(x + cell, z + cell, c), P(x, z + cell, d)]);
  }
  for (const [color, cells] of tones.values()) {
    for (const q of cells) poly(color, q);
    for (const q of cells) poly(color, q, { width: 0.7, close: true }); // closes the hairlines between cells
  }

  for (const p of wood) flat('rgb(168 143 82 / .5)', walk([...p, p[0]], 6));

  // ---- Roads ----
  const ribbon = (line, w0, w1, color, lift = 0.1) => {
    const l = beside(line, w0), r = beside(line, w1);
    flatBand(color, l, r, line.map(([x, z]) => ground(x, z) + lift));
  };
  const flatBand = (color, l, r, ys) => poly(color, [...l.map((q, i) => P(...q, ys[i])), ...r.map((q, i) => P(...q, ys[i])).reverse()]);
  const widths = { primary: 14, secondary: 16, primary_link: 6.5, secondary_link: 6, tertiary: 9, residential: 5.5, service: 4.5, unclassified: 6 };
  const near = data.roads.filter(r => !r.tunnel && onSheet(r.p)).filter(r => !(r.c === 'service' && r.p.some(([x, z]) => x > 0 && x < 100 && z > -170 && z < 100)));
  for (const pass of [0, 1]) for (const r of near) {
    const line = walk(r.p, 4);
    if (line.length < 2) continue;
    const w = r.name === 'Sowol-ro' ? (r.lanes || 4) * 3.25 : widths[r.c];
    if (!w) { if (pass) op('#F6F1E2', p => line.forEach(([x, z], i) => { const q = P(x, z, ground(x, z)); i ? p.lineTo(...q) : p.moveTo(...q); }), { width: 1.3 }); continue; }
    ribbon(line, -w / 2 - (pass ? 0 : 1), w / 2 + (pass ? 0 : 1), pass ? (w > 10 ? '#A3A3A1' : '#B4B2AC') : KERB);
  }
  for (const r of near) if (widths[r.c] > 9) for (const d of widths[r.c] > 15 ? [-3.6, 0, 3.6] : [0]) {
    const line = beside(walk(r.p, 3), d);
    line.forEach((q, i) => { if (i % 2 && line[i + 1]) poly(d ? LINE : '#E8B84A', [q, line[i + 1]].map(([x, z]) => P(x, z, ground(x, z) + 0.1)), { width: 0.3, fine: 1.4 }); });
  }

  // ---- Solids ----
  const facing = (a, b) => (b[1] - a[1]) * VIEWER[0] - (b[0] - a[0]) * VIEWER[1] > 0;
  /** Light comes from the south-east: fronts bright, north sides in soft shade. */
  const shade = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((b[1] - a[1]) * 0.8 - (b[0] - a[0]) * 0.6) / l > 0.35 ? 0.06 : -0.13; };
  const wallAt = (a, b, y0, y1) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    /** s runs along the wall in metres, t from foot to top. */
    return { l, h: y1 - y0, quad: (s0, s1, t0, t1) => [[s0, t0], [s1, t0], [s1, t1], [s0, t1]].map(([s, t]) => P(...lerp(a, b, s / l), y0 + t)) };
  };
  const walls = (ring, y0, y1, color, dress) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    if (!facing(a, b)) return;
    const w = wallAt(a, b, y0, y1), k = shade(a, b);
    poly(tint(color, k), w.quad(0, w.l, 0, w.h));
    dress?.(w, k, a, b);
  });
  const prism = (ring, y0, y1, color, top = color, dress) => { walls(ring, y0, y1, color, dress); flat(top, ring, y1); };
  const block = (x, z, y, len, wid, h, rot, color, top) => {
    const c = Math.cos(rot), s = Math.sin(rot);
    prism(wound([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * len * c) / 2 - (v * wid * s) / 2, z + (u * len * s) / 2 + (v * wid * c) / 2])), y, y + h, color, top);
  };
  const shadowOf = (ring, h) => { const d = [-h * 0.28, -h * 0.5]; for (const [i, a] of ring.entries()) { const b = ring[(i + 1) % ring.length]; flat('rgb(60 52 44 / .13)', [a, b, [b[0] + d[0], b[1] + d[1]], [a[0] + d[0], a[1] + d[1]]], BASE + 0.05); } };

  // Retaining walls: every visible edge of a terrace, down to the ground outside it.
  const skirt = (ring, y, color) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (!facing(a, b) || l < 0.5) return;
    const n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], steps = Math.ceil(l / 4);
    for (let s = 0; s < steps; s++) {
      const p = lerp(a, b, s / steps), q = lerp(a, b, (s + 1) / steps), low = r => Math.min(y, ground(r[0] + n[0] * 4, r[1] + n[1] * 4));
      if (y - low(p) < 0.4 && y - low(q) < 0.4) continue;
      poly(tint(color, shade(a, b)), [P(...p, y), P(...q, y), P(...q, low(q)), P(...p, low(p))]);
      poly('#6F665A', [P(...p, y), P(...p, low(p))], { width: 0.18, fine: 2.4 });
    }
    poly('#FAF6EA', [P(...a, y), P(...b, y)], { width: 0.6 });
  });

  // Field terrace: lanes, turf, markings, courts.
  skirt(terrace, fieldY, '#C9BB9B');
  flat('#C8644C', terrace, fieldY);
  for (const s of SURFACES) if (s.field) flat(s.color, s.p, fieldY);
  for (const l of LANES) flat('#F1DDCF', l, fieldY, { width: 0.16, fine: 1.6 });
  const m = (pts, close) => flat(LINE, pts.map(q => uv(...q)), fieldY, { width: 0.35, close });
  const arc = (cu, cv, r, from, to) => Array.from({ length: 33 }, (_, i) => { const a = from + ((to - from) * i) / 32; return [cu + r * Math.cos(a), cv + r * Math.sin(a)]; });
  const [u0, u1, v0, v1, cu] = [3.7, W - 3.7, 3, L - 3, W / 2];
  m([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], true); m([[u0, L / 2], [u1, L / 2]]); m(arc(cu, L / 2, 9, 0, 6.2832));
  for (const [v, d] of [[v0, 1], [v1, -1]]) {
    m([[cu - 18, v], [cu - 18, v + 15 * d], [cu + 18, v + 15 * d], [cu + 18, v]]); m([[cu - 8, v], [cu - 8, v + 5 * d], [cu + 8, v + 5 * d], [cu + 8, v]]);
    m(d > 0 ? arc(cu, v + 11, 8.5, 0.5, 2.64) : arc(cu, v - 11, 8.5, -2.64, -0.5));
    const g = [uv(cu - 3.7, v), uv(cu + 3.7, v)];
    poly('#FFFFFF', [P(...g[0], fieldY), P(...g[0], fieldY + 2.6), P(...g[1], fieldY + 2.6), P(...g[1], fieldY)], { width: 0.45 });
  }
  for (const p of HARD) { flat(LINE, p, fieldY, { width: 0.25, close: true, fine: 1.2 }); flat(LINE, [lerp(p[0], p[1], 0.5), lerp(p[3], p[2], 0.5)], fieldY, { width: 0.3, fine: 1.2 }); }
  /** Fence: red-brown columns with a dark mesh between. */
  const fence = ring => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 4.5));
    poly('rgb(70 56 48 / .13)', wallAt(a, b, fieldY, fieldY + 7).quad(0, l, 0, 7));
    for (let k = 0; k < n; k++) { const q = lerp(a, b, k / n); poly('#7B4A3C', [P(...q, fieldY), P(...q, fieldY + 7)], { width: 0.32 }); }
    poly('#7B4A3C', [P(...a, fieldY + 7), P(...b, fieldY + 7)], { width: 0.28 });
  });

  // Yard, drive, turning circle.
  skirt(yard, BASE, '#CFB987');
  flat('#CFCAC0', yard, BASE);
  for (const s of SURFACES) if (!s.field) flat(s.color, s.p, BASE);
  // The grass slope east of the cafeteria: the winding staircase, the straight walkway, then the broad stone steps.
  const { lawn } = plan;
  flat('#8FA45F', lawn.area);
  flat('#DAD6CC', lawn.apron, BASE);
  flat(KERB, lawn.path, undefined, { width: 2.6 });
  flat('#A8957C', lawn.climb, undefined, { width: 0.7, close: true }); flat('#F1E3D0', lawn.climb);
  lawn.treads.slice(1).forEach(t => flat('#B9A68C', [t[0], t[3]], undefined, { width: 0.16, fine: 2 }));
  for (const { a, b } of lawn.steps) { flat('#A79C8C', [a, b], undefined, { width: 1 }); flat('#FBFAF5', [a, b], undefined, { width: 0.5 }); }
  ribbon(drive, -5.2, 5.2, KERB, 0.15);
  ribbon(drive, -4.4, 4.4, ASPHALT, 0.2);
  const lower = drive.slice(0, Math.round(drive.length * 0.27)), upper = drive.slice(lower.length - 1);
  ribbon(lower, -4.4, 0, RED, 0.25);
  for (let i = 0; i < drive.length * 0.42; i += 5) ribbon(drive.slice(i, i + 3), i < lower.length ? 0 : -4.4, 4.4, RED, 0.25);
  flat('#F0C04E', upper.filter((_, i) => i % 2), undefined, { width: 0.3 });
  flat(LINE, lower, undefined, { width: 0.35 });
  const oval = (x, z, a, b, rot) => wound(Array.from({ length: 24 }, (_, i) => { const p = a * Math.cos(i * 0.2618), q = b * Math.sin(i * 0.2618), c = Math.cos(rot), s = Math.sin(rot); return [x + p * c - q * s, z + p * s + q * c]; }));
  const bed = (x, z, a, b, rot, y) => { flat(KERB, oval(x, z, a + 0.5, b + 0.5, rot), y); flat('#7F9650', oval(x, z, a, b, rot), y + 0.2); };
  const I = plan.island, gate = [55.8, 47.4]; // the guardhouse stands between the lanes
  flat(KERB, oval(I.x, I.z, I.a + 6.2, I.b + 6.2, I.rot), BASE); flat(ASPHALT, oval(I.x, I.z, I.a + 5.4, I.b + 5.4, I.rot), BASE); ribbon(drive.slice(-9), -4.4, 4.4, ASPHALT, 0.2);
  bed(I.x, I.z, I.a, I.b, I.rot, BASE);
  bed(...gate, 4.6, 1.5, 0.75, ground(...gate) + 0.2);
  // ---- Trees, in rows from far to near, each row in its colours ----
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const built = data.buildings.filter(b => onSheet(b.p)), campus = data.campus.map(b => ({ ...b, p: wound(plan.upper[b.id]) }));
  // Where trees may stand, one pixel a metre: green for woods, then red over everything that must stay clear.
  const M = 420, mask = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  mask.canvas.width = mask.canvas.height = M * 2;
  mask.translate(M, M);
  mask.lineJoin = 'round';
  const spread = (pts, color, width, close = true) => { mask.beginPath(); pts.forEach(q => mask.lineTo(...q)); if (close) { mask.closePath(); mask.fillStyle = color; mask.fill(); } if (width) { mask.strokeStyle = color; mask.lineWidth = width; mask.stroke(); } };
  for (const p of wood) spread(p, '#0f0', 0);
  const slope = [[56, -58], [90, -70], [92, 44], [74, 48], [58, 40], [50, 26], [48, 8], [58, -10]], bank = [[26, -2], [38, 2], [38, 20], [47, 44], [56, 56], [54, 86], [48, 60], [34, 30]];
  spread(slope, '#0f0', 0);
  spread(plan.campus.slice(1, plan.cut + 1), '#0f0', 44, false); spread([uv(-13, -26), uv(-13, L + 8)], '#0f0', 44, false); // the wood comes up to the school's west wall
  spread(yard, '#f00', 0);
  spread(bank, '#0f0', 0);
  for (const road of near) if (widths[road.c]) spread(road.p, '#f00', widths[road.c] + 6, false);
  for (const b of [...built, ...campus]) spread(b.p, '#f00', 7);
  for (const p of [...plan.links, plan.walk, plan.wing].map(l => l.p)) spread(p, '#f00', 6);
  spread(lawn.area, '#f00', 4);
  spread(lawn.path, '#f00', 6, false);
  spread(terrace, '#f00', 8);
  spread(drive, '#f00', 13, false);
  const open = mask.getImageData(0, 0, M * 2, M * 2).data;
  const trees = [];
  for (let x = -420; x < 420; x += 6.6) for (let z = -420; z < 420; z += 6.6) {
    const a = hash(x, z), b = hash(z, x + 9), tx = x + a * 5.4, tz = z + b * 5.4, [sx, sy] = P(tx, tz, BASE);
    if (sx < SHEET.x0 || sx > SHEET.x1 || sy < SHEET.y0 || sy > SHEET.y1) continue;
    if (a * b > 0.72 || open[(Math.floor(tz + M) * M * 2 + Math.floor(tx + M)) * 4 + 1] < 200) continue;
    const grove = inside(slope, tx, tz);
    const pine = grove ? b > 0.45 : b > 0.88;
    trees.push({ x: tx, z: tz, y: ground(tx, tz), r: 2.3 + hash(tx, 3) * 1.7, kind: pine ? 5 : Math.floor(hash(tz, 7) * 5), sy });
  }
  const plant = list => {
    const rows = new Map();
    for (const t of list) { const k = Math.floor(t.sy / 4); rows.has(k) ? rows.get(k).push(t) : rows.set(k, [t]); }
    for (const k of [...rows.keys()].sort((a, b) => a - b)) {
      const row = rows.get(k), dot = (color, dx, dy, s) => op(color, p => row.forEach(t => {
        if (AUTUMN[t.kind][0] !== color && AUTUMN[t.kind][1] !== color && s !== 0) return;
        const [x, y] = P(t.x, t.z, t.y + t.r * 1.5), r = t.r * (s || 1);
        const px = x + dx * t.r, py = y + (s ? dy * t.r : t.r * 1.0);
        p.moveTo(px + r, py); p.ellipse(px, py, r, s ? r : r * 0.55, 0, 0, 7);
      }));
      dot('rgb(60 48 38 / .2)', 0.35, 0, 0);
      for (const [dark, light] of AUTUMN) { dot(dark, 0, 0, 1); dot(light, -0.25, -0.28, 0.62); }
    }
  };
  // Trees west of the blocks or on the hill stand behind the school; the rest stand in front of it.
  const behind = t => t.sy < P(-20, 5, BASE)[1] + 6 || t.x < -30;
  plant(trees.filter(behind));

  // ---- Buildings ----
  const panes = (w, k, { floors = 3, from = 0.8, to = w.l - 0.8, every = 4, width = 2.8, foot = 1.2, color = TEAL }) => {
    const fh = w.h / floors, n = Math.floor((to - from) / every), pad = (to - from - n * every + every - width) / 2;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) poly(tint(color, k), w.quad(from + pad + i * every, from + pad + i * every + width, f * fh + foot, (f + 1) * fh - 0.9), { fine: 0.9 });
  };
  /** A glass front in a deep coloured frame. */
  const front = (w, k, color, foot = 0) => {
    poly(tint(color, k), w.quad(0, w.l, 0, w.h));
    if (foot) { poly('#4A4F50', w.quad(0.6, w.l - 0.6, 0, foot)); for (let s = 0.6; s < w.l; s += 4.4) poly(WHITE, w.quad(s, Math.min(w.l, s + 0.9), 0, foot)); }
    poly(TEAL, w.quad(1, w.l - 1, foot + 0.9, w.h - 1));
    const n = Math.max(2, Math.round((w.l - 2) / 2)), s = (w.l - 2) / n;
    for (let i = 0; i < n; i++) if (i % 3 === 1) poly(TEAL_PALE, w.quad(1 + i * s, 1 + (i + 1) * s, foot + 0.9, w.h - 1));
    for (let i = 1; i < n; i++) poly('#EAF1EE', w.quad(1 + i * s - 0.08, 1 + i * s + 0.08, foot + 0.9, w.h - 1), { fine: 1.6 });
    for (let t = foot + 4.2; t < w.h - 2; t += 3.6) poly('#EAF1EE', w.quad(1, w.l - 1, t, t + 0.35));
  };
  const top = (ring, y, color = ROOF) => {
    flat(color, ring, y); flat('#FBFAF5', ring, y, { width: 0.5, close: true });
  };
  const east = ([a, b]) => (b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) > 0.8;
  const school = (id, color, foot) => {
    const y = plan.roof[id], { p } = campus.find(c => c.id === id);
    shadowOf(p, y - BASE);
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], w = wallAt(a, b, BASE, y), k = shade(a, b);
      if (!facing(a, b)) return;
      if (east([a, b]) && w.l > 7) return front(w, k, color, foot);
      const upper = color === TERRA ? '#EDEBE4' : WHITE, blossom = id === 'elementary-north' && w.l > 27 && w.l < 33 && Math.max(a[0], b[0]) > 10;
      poly(tint(upper, k), w.quad(0, w.l, 0, w.h));
      if (blossom) {
        // The same boughs and windows as the 3D wall, which measures from its east corner.
        const s = v => (a[0] > b[0] ? v : w.l - v), t = v => 1.3 + (v * (w.h - 1.7)) / 10.6;
        poly('#EFEBE4', w.quad(0.6, w.l - 0.6, 1.3, w.h - 0.4));
        for (let y = 1.6; y < w.h - 0.6; y += 0.55) poly('#DEDAD2', w.quad(0.6, w.l - 0.6, y, y + 0.2), { fine: 2 });
        for (const [half, ...line] of BOUGHS) poly('#A29B96', line.map(([x, y]) => w.quad(s(x), s(x), t(y), t(y))[0]), { width: half * 2 });
        for (const [from, to, foot, high] of WINDOWS) poly('#4F7F7B', w.quad(...[s(from), s(to)].sort((x, y) => x - y), t(foot), t(foot + high)));
        poly('#FFFFFF', [...w.quad(0.2, w.l - 0.2, 0.2, w.h - 0.2)], { width: 0.45, close: true });
        return;
      }
      if (color === TERRA || id === 'elementary-north') poly(tint(TERRA, k), w.quad(0, w.l, 0, w.h * 0.6));
      if (w.l > 4) panes(w, k, {});
    });
    top(p, y);
    roofing(id, y);
  };
  function roofing(id, y) {
    for (const [kind, p] of ROOFTOPS[id]) {
      if (kind === 'bed') { flat('#8F9254', p, y + 0.3); flat('#FBFAF5', p, y + 0.3, { width: 0.5, close: true }); }
      else if (kind === 'units') walk(p, 1.7).forEach(([x, z]) => prism(wound(slab(x, z, 1.1, 1.3)), y, y + 1.5, '#C3C7C6', '#E3E5E3'));
      else prism(wound(p), y, y + 3.2, kind === 'white' ? '#EFEDE6' : TERRA, kind === 'white' ? '#FAF9F4' : '#C4B7AC');
    }
  }
  /** Glazed connector, lower than the blocks it joins. */
  const link = id => { const l = plan.links.find(q => q.id === id); prism(wound(l.p), l.y0, l.y1, TEAL, '#F0EEE7', (w, k) => {
    for (let t = 3; t < w.h - 1; t += 3) poly('#E3E7E3', w.quad(0, w.l, t, t + 0.35));
    poly(tint(l.edge === 'white' ? WHITE : TERRA, k), w.quad(0, w.l, w.h - 0.9, w.h));
  }); };
  /** Yellow coach: flat glass front, tall side windows, slanting white, red and blue stripe near the rear. */
  const coach = ([nx, nz]) => {
    const { len, wid } = COACH, x = nx - (COACH.U[0] * len) / 2, z = nz - (COACH.U[1] * len) / 2;
    prism(wound(slab(x, z, len, wid)), BASE + 0.4, BASE + 3.4, '#F0B92E', '#F9D45F', (w, k, a, b) => {
      if (w.l < 5) { poly('#35484E', w.quad(0.15, w.l - 0.15, 1.1, 2.75)); return; }
      const rear = a[0] < b[0] ? s => s : s => w.l - s, at = (s, t) => w.quad(rear(s), rear(s), t, t)[0];
      poly('#3D5358', w.quad(0.4, w.l - 0.4, 1.35, 2.6));
      [['#FFFFFF', 1.4], ['#BA0C2F', 1.95], ['#24509A', 2.5]].forEach(([c, s]) => poly(c, [at(s, 0.1), at(s + 0.55, 0.1), at(s + 1.75, 2.9), at(s + 1.2, 2.9)], { fine: 1.2 }));
      poly('#33383A', w.quad(0.6, w.l - 0.6, -0.4, 0));
    });
  };

  const play = pick => PLAY.filter(p => pick(p[1])).forEach(([x, z, w, h, c]) => block(x, z, z < -75 ? fieldY : BASE, w, w, h, 0.32, c));
  school('elementary-south', TERRA, 0); play(z => z > 0); link('A');
  school('elementary-north', WHITE, 3.6); link('B'); link('B2');
  COACHES.slice(5).reverse().forEach(coach);
  school('high', TERRA, 3.6); link('C'); link('C2');
  COACHES.slice(0, 5).reverse().forEach(coach);
  school('cafeteria', WHITE, 3.6);
  { // The way in: steps and glazed double doors, seen between the columns under the lifted front
    const { entry } = plan, y = entry.floor, Q = (t, h) => P(...entry.at(0, t), BASE + h), face = (color, t0, t1, h0, h1, o) => poly(color, [Q(t0, h0), Q(t1, h0), Q(t1, h1), Q(t0, h1)], o), up = y - BASE, [a, b] = entry.steps.t, d = entry.doors;
    face('#F1E3D0', a, b, 0, up); for (let k = 1; k < entry.steps.n; k++) poly('#B9A68C', [Q(a, (up * k) / entry.steps.n), Q(b, (up * k) / entry.steps.n)], { width: 0.12, fine: 2.4 });
    face('#FFFFFF', d - 1.7, d + 1.7, up, 3.5); face(TEAL_PALE, d - 1.3, d - 0.1, up, 3.2); face(TEAL_PALE, d + 0.1, d + 1.3, up, 3.2);
  }
  link('D');
  school('middle', TERRA, 0); play(z => z < 0);
  fence(terrace);
  // The paved deck by the athletic block, the broad flight up to the field, and the condenser tower on the field's edge.
  const { deck } = plan, S = deck.stairs, up = 27, n = 26;
  prism(wound(deck.p), BASE, 16.4, WHITE, '#DAD6CC');
  poly(tint(WHITE, -0.1), [uv(S.u0, S.v0), uv(S.u0, S.v0 - up)].map(q => P(...q, fieldY)).concat([P(...uv(S.u0, S.v0 - up), 16.4), P(...uv(S.u0, S.v0), 16.4)]));
  for (let k = 0; k < n; k++) flat(k % 5 ? '#E4DFD3' : '#F8F5EC', box(S.u0, S.v0 - (up * k) / n, S.u1, S.v0 - (up * (k + 1)) / n), 16.4 + ((fieldY - 16.4) * (k + 1)) / n);
  link('E');
  prism(wound(plan.wing.tower), fieldY, plan.wing.towerTop, WHITE, '#D8D9D6');
  // Athletics: stone hall with the mustard auditorium volume on its east side.
  const hall = campus.find(c => c.id === 'athletic-auditorium').p;
  shadowOf(hall, 12);
  walls(hall, BASE, 27, STONE, (w, k, a, b) => {
    for (let t = 1.2; t < w.h; t += 1.2) poly(tint('#A69E8F', k), w.quad(0, w.l, t, t + 0.12), { fine: 2 });
    if (w.l > 12 && !east([a, b])) panes(w, k, { floors: 2, foot: 2.4, every: 5, width: 2 });
  });
  top(hall, 27);
  const gold = wound(GOLD);
  prism(gold, BASE, 28.6, MUSTARD, '#EDBF55', w => { for (let s = 1.5; s < w.l; s += 1.5) poly('#C9962A', w.quad(s, s + 0.1, 0, w.h), { fine: 2 }); });
  roofing('athletic-auditorium', 27);

  // Gate: timber fins, travertine walls, guardhouse. Each stands on its own ground.
  const run = (d, i0, i1, h, color, gap) => {
    const line = beside(drive, d).slice(i0, i1);
    line.forEach((q, i) => { const n = line[i + 1]; if (!n) return; const e = gap ? lerp(q, n, 0.55) : n, y = ground(...q); poly(color, [P(...q, y - 0.5), P(...e, y - 0.5), P(...e, y + h), P(...q, y + h)]); });
  };
  run(-6.6, 1, 8, 4.6, '#B4763F', true); run(-6.6, 8, 11, 3, '#E7DCC4'); run(-6.6, 11, 17, 2.4, '#B4763F', true);
  block(...gate, ground(...gate), 3.6, 3, 2.8, 2.7, '#5F4634', '#7A5E48');

  // Neighbours: plain card so the school stays the subject. Far to near, among the trees.
  const things = [
    ...built.filter(b => !campus.some(c => inside(c.p, ...mid(b.p)))).map(b => ({ sy: P(...mid(b.p), BASE)[1], b })),
  ].sort((a, b) => a.sy - b.sy);
  const front2 = trees.filter(t => !behind(t));
  let done = -Infinity;
  for (const { sy, b } of [...things, { sy: Infinity }]) {
    plant(front2.filter(t => t.sy >= done && t.sy < sy));
    done = sy;
    if (!b) break;
    const ring = wound(b.p), y = Math.min(...ring.map(q => ground(...q))), named = b.name === 'Blue Square';
    prism(ring, y - 1, y + (b.h || 9), named ? '#7F9FB8' : '#E2DBCB', named ? '#CBD6DB' : '#F0EADC', (w, k) => { if (w.l > 6) panes(w, k, { floors: Math.max(1, Math.round((b.h || 9) / 3.4)), color: '#A9B4B4', every: 3.6, width: 2 }); });
  }
  return ops;
}

/** Paint the drawing for camera `v` (campus rot and tilt). */
export function paintCampus(ctx, v, ops) {
  const [ox, oy] = project(v, 0, 0, BASE);
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(v.scale, v.scale);
  ctx.beginPath();
  ctx.rect(SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0);
  ctx.clip();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const o of ops) {
    if (v.scale < o.fine) continue;
    if (o.width) {
      ctx.strokeStyle = o.color;
      ctx.lineWidth = Math.max(o.width, 0.6 / v.scale);
      ctx.stroke(o.path);
    } else {
      ctx.fillStyle = o.color;
      ctx.fill(o.path);
    }
  }
  ctx.restore();
}
