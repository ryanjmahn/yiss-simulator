// The Neighbourhood level and the minimap: the same paper, ink and colours as the campus drawing, in plan.
import { GOLD, SURFACES } from './plan.js';
import { BASE, clamp, project } from './util.js';

const ROADS = {
  primary: [17, '#F2C56B', '#B98A3A'], secondary: [14, '#F8E3A6', '#BFA05C'], primary_link: [8, '#F2C56B', '#B98A3A'], secondary_link: [7, '#F8E3A6', '#BFA05C'],
  tertiary: [10, '#FFFFFF', '#B5AB97'], unclassified: [7, '#FFFFFF', '#B5AB97'], residential: [5.5, '#FFFFFF', '#BDB3A0'], service: [3.6, '#FFFFFF', '#CBC2B0'], pedestrian: [4, '#F6EDDD', '#CBC2B0'],
};
const ORDER = ['pedestrian', 'service', 'residential', 'unclassified', 'tertiary', 'secondary_link', 'primary_link', 'secondary', 'primary'];
// How each school block reads from above: short name and roof colour.
export const BLOCKS = {
  'elementary-south': ['Elementary', '#94493A', '#fff'], 'elementary-north': ['Elementary', '#F6F4EE', '#00224F'], high: ['High School', '#94493A', '#fff'],
  cafeteria: ['Cafeteria', '#F6F4EE', '#00224F'], middle: ['Middle School', '#94493A', '#fff'], 'athletic-auditorium': ['Auditorium', '#BDB6A8', '#00224F'],
};
export const PLACES = [
  { name: 'Namsan', ko: '남산', x: -900, z: -900, size: 24 }, { name: 'Hannam-dong', ko: '한남동', x: 420, z: 330, size: 21 },
  { name: 'Itaewon-dong', ko: '이태원동', x: -560, z: 470, size: 21 }, { name: 'Haebangchon', ko: '해방촌', x: -1130, z: 60, size: 17 },
];
const STREETS = [['Itaewon-ro', '이태원로'], ['Hannam-daero', '한남대로'], ['Sowol-ro', '소월로'], ['Noksapyeong-daero', '녹사평대로'], ['Dokseodang-ro', '독서당로'], ['Jangchungdan-ro', '장충단로']];

const trace = (path, pts, close) => { pts.forEach(([x, z], i) => (i ? path.lineTo(x, z) : path.moveTo(x, z))); if (close) path.closePath(); };
const area = list => { const p = new Path2D(); for (const f of list) trace(p, f.p, true); return p; };

export function buildLand(data, plan) {
  const { x0, z0, step, n, h } = data.height;
  // Some samples are missing (far below sea level), so their row neighbours fill the gap, one column beyond it too.
  const bad = k => h[k] < -45, ok = (j, i) => i >= 0 && i < n && ![i - 1, i, i + 1].some(c => c >= 0 && c < n && bad(j * n + c));
  const filled = h.map((v, k) => {
    const j = Math.floor(k / n), i = k % n;
    if (ok(j, i)) return v;
    let a = i, b = i;
    while (a >= 0 && !ok(j, a)) a--;
    while (b < n && !ok(j, b)) b++;
    if (a < 0 || b >= n) return Math.max(v, -40);
    return h[j * n + a] + ((h[j * n + b] - h[j * n + a]) * (i - a)) / (b - a);
  });
  const at = (i, j) => filled[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
  // Finer grid by cubic interpolation, for smooth shading and contours.
  const F = 4, m = (n - 1) * F + 1, fine = new Float32Array(m * m);
  const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const rows = new Float32Array(n * m);
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const k = Math.floor(i / F), t = (i % F) / F; rows[j * m + i] = cubic(at(k - 1, j), at(k, j), at(k + 1, j), at(k + 2, j), t); }
  const r = (i, j) => rows[clamp(j, 0, n - 1) * m + i];
  for (let j = 0; j < m; j++) { const k = Math.floor(j / F), t = (j % F) / F; for (let i = 0; i < m; i++) fine[j * m + i] = cubic(r(i, k - 1), r(i, k), r(i, k + 1), r(i, k + 2), t); }

  const shade = document.createElement('canvas');
  shade.width = shade.height = m;
  const g = shade.getContext('2d'), img = g.createImageData(m, m), q = step / F;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const a = fine[j * m + Math.max(0, i - 1)], b = fine[j * m + Math.min(m - 1, i + 1)], c = fine[Math.max(0, j - 1) * m + i], d = fine[Math.min(m - 1, j + 1) * m + i];
    const gx = (b - a) / (2 * q), gz = (d - c) / (2 * q);
    // Light from the north-west, as on printed maps, so that hills do not read as holes.
    const lit = (1 + 1.5 * (gx * 0.7 + gz * 0.7)) / Math.hypot(1, gx * 1.5, gz * 1.5), k = (lit - 1) * 0.85;
    const t = clamp((fine[j * m + i] - 10) / 200, 0, 1), o = (j * m + i) * 4;
    for (const [e, lo, hi] of [[0, 240, 218], [1, 234, 206], [2, 219, 172]]) { const base = lo + (hi - lo) * t; img.data[o + e] = clamp(base + (k < 0 ? base * k * 0.75 : (255 - base) * k), 0, 255); }
    img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);

  // Contours by marching squares, every 10 m, heavier every 50 m.
  const thin = new Path2D(), bold = new Path2D(), G = 2, w = (m - 1) / G;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const v = [fine[j * G * m + i * G], fine[j * G * m + (i + 1) * G], fine[(j + 1) * G * m + (i + 1) * G], fine[(j + 1) * G * m + i * G]];
    const corner = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let level = Math.ceil(Math.min(...v) / 10) * 10; level <= Math.max(...v); level += 10) {
      const cut = [];
      for (let e = 0; e < 4; e++) {
        const a = v[e], b = v[(e + 1) % 4];
        if (a < level === b < level) continue;
        const t = (level - a) / (b - a), [ax, az] = corner[e], [bx, bz] = corner[(e + 1) % 4];
        cut.push([x0 + (i + ax + (bx - ax) * t) * q * G, z0 + (j + az + (bz - az) * t) * q * G]);
      }
      for (let e = 0; e + 1 < cut.length; e += 2) trace(level % 50 ? thin : bold, [cut[e], cut[e + 1]]);
    }
  }

  const roads = {}, paths = new Path2D();
  for (const road of data.roads) {
    if (road.tunnel) continue;
    if (ROADS[road.c]) trace((roads[road.c] ??= new Path2D()), road.p);
    else trace(paths, road.p);
  }
  // A street name sits on the longest straight run of that street, once near the school and again further out.
  const streets = STREETS.flatMap(([name, ko]) => {
    // The street comes in short pieces; join those that meet end to end.
    const left = data.roads.filter(s => s.name === name && !s.tunnel).map(s => s.p), lines = [], meet = (a, b) => a[0] === b[0] && a[1] === b[1];
    while (left.length) {
      let line = left.pop();
      for (let i = 0; i < left.length; i++) {
        const p = left[i], joined = meet(line.at(-1), p[0]) ? [...line, ...p.slice(1)] : meet(p.at(-1), line[0]) ? [...p, ...line.slice(1)] : null;
        if (joined) { line = joined; left.splice(i, 1); i = -1; }
      }
      lines.push({ p: line });
    }
    const runs = lines.flatMap(s => {
      const out = [];
      for (let i = 0; i < s.p.length - 1; i++) for (let j = i + 1; j < s.p.length; j++) {
        const [a, b] = [s.p[i], s.p[j]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (s.p.slice(i, j).every(p => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / len < 9)) out.push({ name, ko, a, b, len, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 });
      }
      return out;
    }).sort((a, b) => b.len - a.len);
    const picked = [];
    for (const c of runs) if (c.len > 40 && picked.length < 4 && picked.every(p => Math.hypot(p.x - c.x, p.z - c.z) > 450)) picked.push(c);
    return picked;
  });
  return {
    shade, extent: [x0, z0, (n - 1) * step], thin, bold, roads, paths, streets, data, plan,
    woods: area(data.woods), water: area(data.water), site: area([{ p: data.site }]), buildings: area(data.buildings),
  };
}

const LINE = '#FBFAF5';
/** The school in plan, shared by both flat maps. */
function school(ctx, { data, plan }, px) {
  const { W, L, uv } = plan, [o, e, d] = [uv(0, 0), uv(1, 0), uv(0, 1)];
  const fill = (color, p) => { const one = new Path2D(); trace(one, p, true); ctx.fillStyle = color; ctx.fill(one); };
  fill('#CFCAC0', plan.campus); fill('#C8644C', plan.field);
  for (const s of SURFACES) fill(s.color, s.p);
  fill('#A9BB7C', plan.lawn.area); fill('#DAD6CC', plan.lawn.apron);
  ctx.save();
  // Field frame: u east along the goal line, v south along the touchline.
  ctx.transform(e[0] - o[0], e[1] - o[1], d[0] - o[0], d[1] - o[1], ...o);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = Math.max(0.5, 1 / px);
  ctx.strokeRect(3.5, 3, W - 7, L - 6);
  ctx.beginPath();
  ctx.moveTo(3.5, L / 2); ctx.lineTo(W - 3.5, L / 2);
  ctx.moveTo(W / 2 + 9, L / 2); ctx.arc(W / 2, L / 2, 9, 0, 7);
  ctx.rect(W / 2 - 16, 3, 32, 14); ctx.rect(W / 2 - 16, L - 17, 32, 14);
  ctx.stroke();
  ctx.restore();
  // The drive and turning loop, then the white connectors under the blocks.
  const road = new Path2D();
  trace(road, plan.drive);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const [c, w] of [['#B5AB97', 9.6], ['#FFFFFF', 8]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(road); }
  const steps = new Path2D(), pale = new Path2D();
  for (const { a, b } of plan.lawn.steps) trace(steps, [a, b]);
  trace(pale, plan.lawn.path);
  const { stairs } = plan.deck; // up to the field
  for (let v = 0; v <= 27; v += 2.7) trace(steps, [uv(stairs.u0, stairs.v0 - v), uv(stairs.u1, stairs.v0 - v)]);
  fill('#DAD6CC', [uv(stairs.u0, stairs.v0), uv(stairs.u1, stairs.v0), uv(stairs.u1, stairs.v0 - 27), uv(stairs.u0, stairs.v0 - 27)]);
  fill('#F1E3D0', plan.lawn.climb); // the winding staircase
  ctx.strokeStyle = '#F4F0E4'; ctx.lineWidth = 2.6; ctx.stroke(pale); ctx.lineWidth = 0.8; ctx.stroke(steps);
  const joins = area([...plan.links, plan.walk, plan.wing]);
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#8A7F72'; ctx.lineWidth = Math.max(0.3, 0.7 / px); ctx.stroke(joins); ctx.fill(joins);
  const p = new Path2D();
  for (const c of data.campus) trace(p, plan.upper[c.id], true);
  ctx.save(); ctx.translate(-1.5, -2.5); ctx.fillStyle = 'rgb(50 42 36 / .32)'; ctx.fill(p); ctx.restore();
  for (const c of data.campus) {
    const one = new Path2D();
    trace(one, plan.upper[c.id], true);
    ctx.fillStyle = BLOCKS[c.id][1]; ctx.fill(one);
    if (c.id === 'athletic-auditorium') { const gold = new Path2D(); trace(gold, GOLD, true); ctx.fillStyle = '#DDAA33'; ctx.fill(gold); }
    ctx.strokeStyle = '#4A3E36'; ctx.lineWidth = Math.max(0.35, 0.8 / px); ctx.lineJoin = 'miter'; ctx.stroke(one);
  }
  // Ways in: a mark on the wall, pointing in. The front door's stands on the cafeteria's east face, above the terrace that leads to it.
  for (const { to, at, out } of plan.doors) {
    const [x, z] = to === 'lobby' ? plan.entry.at(-0.6, plan.entry.doors) : at, l = Math.hypot(at[0] - out[0], at[1] - out[1]), i = (at[0] - out[0]) / l, j = (at[1] - out[1]) / l;
    fill('#BA0C2F', [[x - j * 1.9, z + i * 1.9], [x + j * 1.9, z - i * 1.9], [x + i * 3.4, z + j * 3.4]]);
  }
}

export function paintLand(ctx, v, land, { mini = false } = {}) {
  const s = v.scale, [ox, oy] = project(v, 0, 0, BASE), [x0, z0, size] = land.extent;
  ctx.save();
  ctx.fillStyle = '#EFE9DA';
  ctx.fillRect(0, 0, v.w, v.h);
  ctx.transform(s, 0, 0, s, ox, oy);
  ctx.beginPath(); ctx.rect(x0, z0, size, size); ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(land.shade, x0, z0, size, size);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = mini ? '#CBD3A2' : '#D6DBB4'; ctx.fill(land.woods);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#9FC4D6'; ctx.fill(land.water);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (!mini) {
    ctx.strokeStyle = 'rgb(134 100 60 / .34)'; ctx.lineWidth = 0.7 / s; ctx.stroke(land.thin);
    ctx.strokeStyle = 'rgb(134 100 60 / .6)'; ctx.lineWidth = 1.2 / s; ctx.stroke(land.bold);
  }
  ctx.fillStyle = '#E3DAC6'; ctx.fill(land.site);
  if (s > 0.45) { ctx.strokeStyle = '#B08D5B'; ctx.lineWidth = Math.max(1.2, 1 / s); ctx.setLineDash([3, 3]); ctx.stroke(land.paths); ctx.setLineDash([]); }
  const kinds = ORDER.filter(k => land.roads[k] && !(k === 'service' && s < 0.35) && !(k === 'pedestrian' && s < 0.35));
  const width = k => Math.max(ROADS[k][0], ROADS[k][0] > 9 ? 3 / s : 1.1 / s);
  for (const k of kinds) { ctx.strokeStyle = ROADS[k][2]; ctx.lineWidth = width(k) + 1.6 / s; ctx.stroke(land.roads[k]); }
  for (const k of kinds) { ctx.strokeStyle = ROADS[k][1]; ctx.lineWidth = width(k); ctx.stroke(land.roads[k]); }
  ctx.fillStyle = mini ? '#D3C9B5' : '#CFC4AE'; ctx.fill(land.buildings);
  if (s > 0.5) { ctx.strokeStyle = '#A99C84'; ctx.lineWidth = 0.7 / s; ctx.stroke(land.buildings); }
  school(ctx, land, s);
  ctx.restore();
}
