// Itaewon-ro at Hangangjin Station: road paint, pavements, the three station exits, signals and street furniture.
// Places are given as (o, z): o metres east of the road's centre line at that z. Measured from July 2026 street photos
// and the aerial picture, in the campus model's frame (the map data lies about 4 m east and 4 m north of it).
import * as THREE from 'three';
import { inside, lineDist, orient, resample } from './geo.js';
import { carGeometry } from './life.js';
import { Builder, surface, tint } from './mesh.js';

const Z0 = -86, Z1 = 156, ROAD = 0.13, WALK = 0.28, PAINT = 0.025;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const table = rows => z => { let i = 1; while (i < rows.length - 1 && rows[i][0] < z) i++; const [a, b] = [rows[i - 1], rows[i]]; return mix(a[1], b[1], clamp((z - a[0]) / (b[0] - a[0]), 0, 1)); };
// Kerbs. The road is 14.4 m wide at the crossing (about 13.5 m in the satellite picture) so that the bus route clears it.
const west = table([[-86, 9.6], [-50, 7.8], [0, 7.2], [60, 7.2], [78, 8], [156, 9]]), east = table([[-86, 9.6], [-50, 10.8], [9.5, 10.8], [25.5, 7.4], [33, 7.2], [110, 7.2], [156, 9]]);
const SLIP = [[83.3, -41.4], [83.4, -6], [85.2, 4.6], [87.2, 9.8], [90.4, 15.8], [98.3, 19.4]]; // the lane that joins from the hillside

// Exits: outer rectangle in (o, z), open at `mouth`; steps go down away from it to a closed shutter.
export const EXITS = [
  { n: 1, o0: -10.7, o1: -7.6, z0: 27.8, z1: 37.2, mouth: 1 },
  { n: 3, o0: 7.7, o1: 10.8, z0: 32.4, z1: 41.8, mouth: 1 },
  { n: 2, o0: 14.6, o1: 18, z0: -14.8, z1: -1.4, mouth: -1, lean: -0.1 },
];
/** How far an exit that stands askew has moved sideways at z. */
const skew = (e, z) => (e.lean ? e.lean * (z - (e.z0 + e.z1) / 2) : 0);
/** Paved forecourt of Blue Square, level with the pavement; it stands on a wall where the hill falls away to the east. */
export const DECK = [[110, -62], [136, -62], [136, -6], [188, -5], [223, -11], [224, -3], [227, -3], [227, 13], [214, 24], [211, 31], [110, 31]];
const WALL = 0.3, DROP = 4.2, FLAT = 1.7;

// ---- Signals: one 90 s cycle for both junctions -------------------------------------------------------------------
export const CYCLE = 90;
const lamp = (t, a, b) => (t >= a && t < b ? 'green' : t >= b && t < b + 3 ? 'amber' : 'red');
const man = (t, a, b, flash) => (t >= a && t < b ? (t >= b - flash ? 'flash' : 'walk') : 'stop');
/** Every light at time t. `gate` is the crossing over the school drive, `cross` the one over Itaewon-ro. */
export function signals(time) {
  const t = ((time % CYCLE) + CYCLE) % CYCLE;
  return {
    main: lamp(t, 0, 40), cross: man(t, 45, 70, 12), crossLeft: Math.ceil(70 - t), drive: lamp(t, 73, 83), gate: man(t, 2, 26, 12), gateLeft: Math.ceil(26 - t),
    north: lamp(t, 0, 46), south: lamp(t, 0, 62), left: lamp(t, 51, 62), side: lamp(t, 68, 82),
  };
}
/** Pairs whose paths meet, which must never both have right of way. */
export const CONFLICTS = [['main', 'cross'], ['main', 'drive'], ['drive', 'cross'], ['drive', 'gate'], ['left', 'north'], ['side', 'north'], ['side', 'south'], ['side', 'left']];
// Stop lines for through traffic: heading (1 south, -1 north), line, and the far end of the stretch to keep clear.
const LINES = [{ dir: 1, z: 40.4, end: 69, key: 'main' }, { dir: -1, z: 71.2, end: 42.4, key: 'main' }, { dir: 1, z: -4, end: 26, key: 'south' }, { dir: -1, z: 28.5, end: 2, key: 'north' }];
const CROSS = [44.1, 50];

// ---- Levels ---------------------------------------------------------------------------------------------------------
function plan(layout, ground) {
  const I = layout.itaewon, C = z => { let i = 1; while (i < I.length - 1 && I[i][1] > z) i++; const [a, b] = [I[i - 1], I[i]]; return mix(a[0], b[0], clamp((z - a[1]) / (b[1] - a[1]), 0, 1)); };
  const base = z => ground(C(z), z), at = (o, z) => [C(z) + o, z];
  const slip = (o, z) => lineDist(SLIP, C(z) + o, z).d, drive = (o, z) => lineDist(layout.drive.slice(0, 14), C(z) + o, z).d;
  const find = (near, far, blocked) => { for (let i = 0; i < 22; i++) { const m = (near + far) / 2; if (blocked(m)) far = m; else near = m; } return near; };
  const round = (d, r) => r - Math.sqrt(Math.max(0, r * r - (r - clamp(d, 0, r)) ** 2)); // how far a rounded corner draws back, d from the kerb
  const memo = f => { const c = new Map(); return o => { const k = Math.round(o * 20); let v = c.get(k); if (v === undefined) c.set(k, v = f(k / 20)); return v; }; };
  // Where the west pavement stops for the slip lane and the school drive, and the east one for the side road.
  const ends = {
    slipN: memo(o => find(-24, 17, z => slip(o, z) < 3) - round(-o - 7.2, 2) * 0.6), slipS: memo(o => find(30, 15, z => slip(o, z) < 3) + round(-o - 7.2, 3)),
    gateN: memo(o => Math.min(53.4, find(40, 60, z => o < -9 && drive(o, z) < 6.9)) - round(-o - 7.2, 2.6)), gateS: memo(o => Math.max(67.6, find(80, 62, z => o < -9 && drive(o, z) < 6.6)) + round(-o - 7.2, 2.5)),
    sideN: memo(o => 15.4 - round(o - 9.6, 2.4)), sideS: memo(o => 24.8 + round(o - 7.6, 4)),
  };
  // Flat pavement, then a short bank to the natural ground, then a hem lying on it.
  const court = table([[31, 19.5], [36, 27.5], [62, 27.5], [70, 15.5], [90, 15.5]]), bank = table([[-65, 1], [-62, 0], [30.8, 0], [33, 1]]); // the annex's forecourt is level with the pavement, and so is Blue Square's
  const edge = (s, z) => (s < 0 ? (z < 14 ? [11.8, 12.6, 15.2] : [13.4, 15, 17.8]) : [0, 3, 6].map(v => court(z) + v * bank(z)));
  const rise = z => ease(Math.min(z - Z0, Z1 - z) / 10), road = z => base(z) + ROAD * rise(z), kerb = z => base(z) + WALK * rise(z); // no step at the two ends
  const walk = (o, z) => { const [flat, done] = edge(o, z), a = Math.abs(o); return mix(kerb(z), ground(C(z) + o, z) + 0.03, ease((a - flat) / (done - flat || 1))); };
  const mouth = (o, z) => mix(road(z), ground(C(z) + o, z) + 0.03, ease((-o - 7.2) / 4.5));
  const side = (o, z) => mix(road(z), kerb(z), ease((o - 14) / 5));
  const onStair = (e, q, z, o = q - skew(e, z)) => o > e.o0 + WALL && o < e.o1 - WALL && z > e.z0 + (e.mouth > 0 ? WALL : 0) && z < e.z1 - (e.mouth > 0 ? 0 : WALL);
  const stair = (e, z) => { const run = e.z1 - e.z0 - WALL - FLAT, d = e.mouth > 0 ? e.z1 - z : z - e.z0; return base((e.z0 + e.z1) / 2) + WALK - DROP * clamp(d / run, 0, 1); };
  /** What is underfoot: [kind, height], or null outside this stretch. */
  function level(x, z) {
    if (!(z > Z0 && z < Z1 && x > 78 && x < 228)) return null;
    const o = x - C(z);
    if (o > 19.49 && z < 31.1 && inside(DECK, x, z)) return ['deck', kerb(Math.max(z, -62))];
    if (o >= -west(z) && o <= east(z)) return ['road', road(z)];
    const a = Math.abs(o); if (a > edge(o, z)[2]) return null;
    for (const e of EXITS) if (onStair(e, o, z)) return ['stair', stair(e, z)];
    if (o > 0) return z > ends.sideN(o) && z < ends.sideS(o) ? ['side', side(o, z)] : ['walk', walk(o, z)];
    if (z > ends.gateN(o) && z < ends.gateS(o)) return a < 12.7 ? ['mouth', mouth(o, z)] : null;
    if (z > ends.slipN(o) && z < ends.slipS(o)) return a < 11.5 ? ['mouth', mouth(o, z)] : null;
    return ['walk', walk(o, z)];
  }
  return { C, at, base, road, kerb, walk, mouth, side, stair, level, ends, edge };
}

const plans = new WeakMap();
/** Outline of the forecourt from the pavement's back edge, and its level at z. */
export function forecourt(terrain) {
  const { at, kerb } = plans.get(terrain), back = []; for (let z = 31; z > -62; z -= 3) back.push(at(19.5, z));
  return { ring: orient([...back, at(19.5, -62), ...DECK.slice(1, -1)]), level: z => kerb(Math.max(z, -62)) };
}
/** Puts the pavements and stairs into terrain.heightAt, and says where the terrain mesh must leave them room. */
export function gradeStreet({ terrain, layout }) {
  const ground = terrain.heightAt, S = plan(layout, ground);
  plans.set(terrain, S);
  terrain.heightAt = (x, z) => S.level(x, z)?.[1] ?? ground(x, z);
  terrain.paved = (x, z) => z > Z0 + 4 && z < Z1 - 4 && S.level(x, z) !== null; // other road ribbons stop here
  terrain.hole = (x, z) => x > 78 && x < 228 && z > Z0 && z < Z1 && [0, 1, 2].every(i => [0, 1, 2].every(j => S.level(x + i, z + j)));
}

// ---- Pictures: road lettering, sign faces and the parapet fretwork share one texture ---------------------------------
const TILE = { thirty: [0, 0, 256, 320], kids: [256, 0, 256, 320], zone: [512, 0, 256, 320], slow: [768, 0, 256, 320], bike: [0, 320, 256, 256], bus: [256, 320, 256, 256], fret: [512, 320, 256, 128], p1: [768, 320, 100, 316], p2: [868, 320, 100, 316], p3: [0, 640, 100, 316], cap: [512, 448, 128, 96], limit: [640, 448, 128, 128], uturn: [100, 640, 128, 128], zoneSign: [228, 640, 400, 64], bell: [228, 704, 128, 64], stop: [356, 704, 128, 256], way: [512, 576, 256, 48], park: [500, 720, 64, 64], caution: [640, 640, 128, 160] };
function atlas() {
  const N = 1024, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = cv.height = N;
  const font = (w, s) => { g.font = `${w} ${s}px "Barlow Condensed", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`; };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const text = (s, x, y, size, w, h = 1, weight = 700) => { font(weight, size); g.save(); g.translate(x, y); g.scale(Math.min(3, w / g.measureText(s).width), h); g.fillText(s, 0, 0); g.restore(); };
  const box = (k, c) => { const [x, y, w, h] = TILE[k]; if (c) { g.fillStyle = c; g.fillRect(x, y, w, h); } return [x, y, w, h]; };
  g.fillStyle = g.strokeStyle = '#f1f1ea';
  { const [x, y, w, h] = box('thirty'); g.lineWidth = 17; g.beginPath(); g.ellipse(x + w / 2, y + h / 2, w / 2 - 14, h / 2 - 14, 0, 0, 7); g.stroke(); text('30', x + w / 2, y + h / 2 + 6, 150, 150, 1.35); }
  for (const [k, a, b] of [['kids', '어린이', ''], ['zone', '보호', '구역'], ['slow', '천천히', '']]) { const [x, y, w, h] = box(k); if (b) { text(a, x + w / 2, y + h * 0.26, 130, 236, 1.1); text(b, x + w / 2, y + h * 0.76, 130, 236, 1.1); } else text(a, x + w / 2, y + h / 2 + 6, 130, 240, 2.1); }
  { const [x, y] = box('bike'), P = (...q) => { g.beginPath(); q.forEach(([a, b], i) => (i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b))); g.stroke(); }; g.lineWidth = 14; for (const a of [66, 190]) { g.beginPath(); g.arc(x + a, y + 160, 44, 0, 7); g.stroke(); } P([66, 160], [104, 90], [160, 90], [122, 160], [66, 160]); P([122, 160], [98, 70], [80, 70]); P([190, 160], [156, 62], [182, 56]); }
  { const [x, y, w, h] = box('bus'); text('버스', x + w / 2, y + h / 2, 150, 236, 1.5); }
  { const [x, y, w, h] = box('fret', '#d8d4c8'); g.strokeStyle = '#2b3036'; g.lineWidth = 4; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); // interlocking key pattern, set on the diagonal
    for (let i = -2; i < 10; i++) for (let j = -1; j < 6; j++) { const a = x + i * 32 + (j % 2) * 16, b = y + j * 26; g.beginPath(); g.moveTo(a, b + 26); g.lineTo(a + 24, b + 2); g.lineTo(a + 36, b + 14); g.moveTo(a + 12, b + 14); g.lineTo(a + 24, b + 26); g.lineTo(a + 44, b + 6); g.stroke(); } g.restore(); }
  for (const n of [1, 2, 3]) { const [x, y, w, h] = box(`p${n}`, '#17606f'); g.fillStyle = '#1f7585'; g.fillRect(x + 6, y + 6, w - 12, h - 12); g.fillStyle = '#f4f7f6'; text(String(n), x + w / 2, y + 40, 52, 26); ['한', '강', '진'].forEach((c, i) => text(c, x + w / 2, y + 92 + i * 46, 42, 40)); text('Hangangjin', x + w / 2, y + 232, 20, 78); g.beginPath(); g.fillStyle = '#e9b3a6'; g.arc(x + w / 2, y + 278, 20, 0, 7); g.fill(); g.fillStyle = '#17606f'; text('6', x + w / 2, y + 280, 28, 12); }
  { const [x, y] = box('cap', '#e6b545'); g.fillStyle = '#2c2a26'; g.fillRect(x + 38, y + 20, 52, 44); g.fillStyle = '#e6b545'; g.fillRect(x + 46, y + 28, 36, 16); g.fillRect(x + 46, y + 52, 8, 6); g.fillRect(x + 74, y + 52, 8, 6); g.strokeStyle = '#2c2a26'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 46, y + 66); g.lineTo(x + 34, y + 82); g.moveTo(x + 82, y + 66); g.lineTo(x + 94, y + 82); g.stroke(); }
  const disc = (k, inner) => { const [x, y] = box(k); g.fillStyle = '#f6f6f2'; g.beginPath(); g.arc(x + 64, y + 64, 61, 0, 7); g.fill(); g.strokeStyle = '#c8202c'; g.lineWidth = 14; g.beginPath(); g.arc(x + 64, y + 64, 54, 0, 7); g.stroke(); inner(x + 64, y + 64); };
  disc('limit', (x, y) => { g.fillStyle = '#1b1c1f'; text('30', x, y + 4, 76, 66); });
  disc('uturn', (x, y) => { g.strokeStyle = '#1b1c1f'; g.lineWidth = 11; g.beginPath(); g.moveTo(x + 18, y + 32); g.lineTo(x + 18, y - 6); g.arc(x, y - 6, 18, 0, Math.PI, true); g.lineTo(x - 18, y + 16); g.stroke(); g.strokeStyle = '#c8202c'; g.beginPath(); g.moveTo(x - 38, y - 38); g.lineTo(x + 38, y + 38); g.stroke(); });
  { const [x, y, w, h] = box('zoneSign', '#e2a21f'); g.fillStyle = '#26221a'; text('어린이 보호구역 · 여기부터 30', x + w / 2, y + h / 2 + 2, 42, w - 24); }
  { const [x, y] = box('bell', '#f0c022'); g.fillStyle = '#26221a'; for (const c of [36, 92]) { g.beginPath(); g.arc(x + c, y + 28, 13, Math.PI, 0); g.lineTo(x + c + 18, y + 46); g.lineTo(x + c - 18, y + 46); g.fill(); } }
  { const [x, y, w] = box('stop', '#8d969b'); g.fillStyle = '#3f9fd8'; g.fillRect(x, y, w, 62); g.fillStyle = '#fff'; text('BUS', x + w / 2, y + 34, 44, 84); g.fillStyle = '#3c464c'; g.fillRect(x, y + 62, w, 46); g.fillStyle = '#f2f4f4'; text('한강진역', x + w / 2, y + 87, 30, 108); g.fillRect(x + 10, y + 118, w - 20, 120); g.fillStyle = '#26303a'; text('블루스퀘어', x + w / 2, y + 140, 24, 92); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#3f8f4f' : '#2c5fb0'; g.fillRect(x + 22, y + 160 + i * 14, w - 44 - (i % 3) * 14, 7); } }
  { const [x, y, w, h] = box('way', '#3f474e'); g.fillStyle = '#eef1f1'; text('← 한강진역  Hangangjin Stn', x + w / 2, y + h / 2 + 2, 28, w - 20); }
  { const [x, y] = box('park', '#2a62b8'); g.fillStyle = '#fff'; text('P', x + 32, y + 35, 54, 34); }
  { const [x, y] = box('caution', '#ee8f1c'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x + 64, y + 34); g.lineTo(x + 114, y + 120); g.lineTo(x + 14, y + 120); g.closePath(); g.fill(); g.strokeStyle = '#c8202c'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#26221a'; text('!', x + 64, y + 88, 60, 12); text('천천히', x + 64, y + 142, 26, 90); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
const uvOf = k => { const [x, y, w, h] = TILE[k].map(v => v / 1024); return [[x, 1 - y - h], [x + w, 1 - y - h], [x + w, 1 - y], [x, 1 - y]]; }; // lower left, lower right, upper right, upper left

const ASPHALT = '#53585c', REDROAD = '#a2473f', GUTTER = '#b4b0a6', KERB = '#c9c6bc', PAVER = '#bcb8ae', CYCLE_RED = '#a5463b', BRICK = '#b4806a', TACTILE = '#dba63a', VERGE = '#66803f', WL = '#ecece5', YELLOW = '#e6ab22', AMBER = '#e58a1f', GREY = '#9ea6aa', RAIL = '#2e3236', STONE = '#d2c7ae', STEEL = '#b9bfc1', HOOD = '#1b1c1e', LAMP = '#4c463c', BUSH = '#6d8a3e';
surface('asphalt', ASPHALT, REDROAD); surface('paver', PAVER, BRICK); surface('stone', STONE); surface('rubber', CYCLE_RED); surface('ground', VERGE); surface('leafy', BUSH);

export function buildStreet({ scene, terrain, collider, mats }) {
  const S = plans.get(terrain); if (!S) throw new Error('call gradeStreet before buildStreet');
  const { C, at, base, road, kerb, walk, mouth, side, ends, edge } = S, F = new Builder(), B = new Builder(), G = new Builder(), T = new Builder();
  const fn = v => (typeof v === 'function' ? v : () => v), y = (o, z) => terrain.heightAt(...at(o, z));

  /** Heights are read at whole multiples of `step`, so that sheets side by side share their edges. */
  const knots = (a, b, step) => { const k = [a]; for (let z = (Math.floor(a / step) + 1) * step; z < b - 0.01; z += step) k.push(z); return b > a ? [...k, b] : k; };
  /** Draped sheet between offsets o0..o1 (may vary with z) and z a..b (may vary with o). */
  function sheet(o0, o1, a, b, col, yf, { lift = 0, dz = 2, n = 1, K = F } = {}) {
    [o0, o1, a, b] = [o0, o1, a, b].map(fn);
    const edgeAt = j => { const mid = z => mix(o0(z), o1(z), j / n); return { mid, za: a(mid(a(mid(0)))), zb: b(mid(b(mid(0)))) }; };
    for (let i = 0; i < n; i++) {
      const l = edgeAt(i), r = edgeAt(i + 1), zs = knots(Math.min(l.za, r.za), Math.max(l.zb, r.zb), dz); if (l.zb - l.za < 0.01 && r.zb - r.za < 0.01) continue;
      const P = (e, k) => { const z = clamp(zs[k], e.za, Math.max(e.za, e.zb)), o = e.mid(z); return [C(z) + o, yf(o, z) + lift, z]; };
      for (let k = 0; k < zs.length - 1; k++) K.quad(P(l, k), P(l, k + 1), P(r, k + 1), P(r, k), col);
    }
  }
  const roadY = (o, z) => road(z), W = z => -west(z), E = east;
  const paint = (o0, o1, a, b, c = WL, yf = roadY) => sheet(o0, o1, a, b, c, yf, { lift: PAINT, dz: 3 });
  /** Stripe between two points in (o, z), of half-width w metres. */
  const stripe = (p, q, w, c, yf = roadY, l = PAINT) => { if (q[1] < p[1]) [p, q] = [q, p]; const d = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = ((q[1] - p[1]) / d) * w, nz = (-(q[0] - p[0]) / d) * w, V = (o, z) => [C(z) + o, yf(o, z) + l, z]; F.quad(V(p[0] - nx, p[1] - nz), V(q[0] - nx, q[1] - nz), V(q[0] + nx, q[1] + nz), V(p[0] + nx, p[1] + nz), c); };

  // ---- Carriageway ----
  const cuts = [Z0, -4, 42.2, 69.6, 101, Z1];
  cuts.slice(1).forEach((b, i) => {
    const a = cuts[i];
    // North of the side road only the southbound half and the turning lane are red.
    if (i === 1) { sheet(W, 3.2, a, 8.6, REDROAD, roadY, { n: 2 }); sheet(3.2, E, a, 8.6, ASPHALT, roadY, { n: 2 }); sheet(W, E, 8.6, b, REDROAD, roadY, { n: 4 }); } else sheet(W, E, a, b, i === 3 ? REDROAD : ASPHALT, roadY, { n: 4 });
  });
  for (const [s, k] of [[-1, west], [1, east]]) { const g = z => s * k(z), h = z => s * (k(z) - 0.5); for (const [a, b] of s < 0 ? [[Z0, 8], [23, 49.4], [71, Z1]] : [[Z0, 11], [29, Z1]]) { sheet(s < 0 ? g : h, s < 0 ? h : g, a, b, GUTTER, roadY, { lift: 0.012 }); paint(z => s * (k(z) - 0.62) - 0.06, z => s * (k(z) - 0.62) + 0.06, a, b, s < 0 || a > 5 ? YELLOW : WL); } }
  // Mouths of the school drive, the slip lane and the side road
  sheet(-12.8, W, ends.gateN, ends.gateS, ASPHALT, mouth, { n: 8, dz: 1.5 });
  sheet(-11.6, W, ends.slipN, ends.slipS, ASPHALT, mouth, { n: 5, dz: 1.5 });
  sheet(E, 19.5, ends.sideN, ends.sideS, ASPHALT, side, { n: 9, dz: 1.5 });

  // Centre: double yellow, which opens into a hatched median between the side road and the crossing
  for (const q of [-0.17, 0.17]) for (const [a, b] of [[-37, -4], [70, Z1]]) paint(q - 0.07, q + 0.07, a, b, YELLOW);
  paint(2.85, 2.99, -4, 7.5, YELLOW); stripe([2.92, 7.5], [0.7, 18], 0.07, YELLOW);
  const medL = z => mix(0.7, mix(-0.05, -0.35, (z - 18) / 24), ease((z - 18) / 4)), medR = z => mix(0.7, mix(1.6, 0.3, (z - 18) / 24), ease((z - 18) / 3));
  sheet(medL, medR, 18.5, 42.2, '#73777a', roadY, { lift: 0.014 });
  for (const m of [medL, medR]) sheet(z => m(z) - 0.08, z => m(z) + 0.08, 18, 42.2, YELLOW, roadY, { lift: PAINT, dz: 1 });
  for (let z = 21; z < 41; z += 1.7) stripe([medR(z), z], [medL(z + 0.9), z + 0.9], 0.12, YELLOW);
  // North of the bus stops the centre is a hatched strip about 2.4 m wide, down to a point
  const isle = z => 1.2 * clamp((-36.5 - z) / 6, 0.12, 1); for (const q of [-1, 1]) sheet(z => q * isle(z) - 0.07, z => q * isle(z) + 0.07, Z0, -36.5, YELLOW, roadY, { lift: PAINT, dz: 2 });
  for (let z = Z0 + 1; z < -39; z += 1.5) stripe([isle(z), z], [-isle(z + 1), z + 1], 0.1, YELLOW);
  // Bus bays: a white box along each kerb
  for (const [s, k, a, b] of [[-1, west, -41, -26], [1, east, -38, -26]]) { const q = z => s * (k(z) - 3.1); paint(z => q(z) - 0.07, z => q(z) + 0.07, a, b); for (const z of [a, b]) paint(s < 0 ? W : q, s < 0 ? q : E, z - 0.07, z + 0.07); }
  // Lanes: solid near the stop lines, dashed elsewhere, short pairs across the box at the gate
  const dash = (o, a, b, on = 3, off = 5) => { const f = fn(o); for (let z = a; z < b; z += on + off) paint(q => f(q) - 0.07, q => f(q) + 0.07, z, Math.min(b, z + on)); };
  const lane = (o, a, b) => paint(o - 0.07, o + 0.07, a, b), half = z => -west(z) / 2;
  dash(half, Z0 + 2, 29); lane(-3.6, 31, 40.4); dash(half, 73, Z1); dash(-3.6, 51, 69, 1.1, 2.4); for (const q of [-0.3, 0.3]) dash(q, 50, 69, 1.1, 2);
  stripe([-0.2, -4], [-0.2, 7.3], 0.07, WL); // the southbound turning lane
  dash(z => east(z) / 2, 84, Z1); lane(3.7, 28.5, 42); lane(3.6, 71.5, 83); dash(z => east(z) * 0.37, Z0 + 2, 12); dash(z => east(z) * 0.69, Z0 + 2, 12);
  dash(3.7, 14, 28, 1.4, 1.8);
  // Stop lines
  paint(W, -0.45, 40.2, 40.65); paint(0.3, E, 71, 71.45); paint(W, -0.3, -4.3, -3.85); paint(0.1, 2.8, 7.4, 7.8); paint(1.1, E, 28.3, 28.75);
  // Crossing over Itaewon-ro, in two rows as painted
  for (const [a, b, s] of [[44.2, 46.6, 0], [47.2, 49.8, 0.45]]) for (let q = -6.6 + s; q < 6.5; q += 1.05) paint(q, q + 0.52, a, b);
  // Yellow crossing over the school drive; bars run along the drive. The campus paves its drive a little above the mouth, so these lie on top of both.
  const driveY = (o, z) => (o < W(z) ? mouth(o, z) : road(z));
  for (const [a, b, s] of [[-13.2, -10.9, 0.5], [-10.4, -7.9, 0]]) for (let z = 55 + s; z < 67; z += 1.15) sheet(a, b, z, z + 0.58, YELLOW, driveY, { lift: 0.095, dz: 1, n: 3 });
  // Slip lane and side road crossings
  for (let i = 0; i < 4; i++) { const p = [-11.2 + i * 0.95, 10.4 + i * 1.25]; stripe([p[0] + 0.9, p[1] - 0.7], [p[0] - 0.9, p[1] + 0.7], 0.3, WL, y, 0.04); }
  for (let z = 16.6; z < 24; z += 1.05) sheet(12.2, 14.8, z, z + 0.52, WL, side, { lift: PAINT });

  // Lettering and arrows. `dir` 1 is read by southbound drivers.
  const glyph = (k, o, z, w, l, dir) => { const V = (a, b) => { const oo = o - dir * a * w / 2, zz = z + dir * b * l / 2; return [C(zz) + oo, road(zz) + PAINT + 0.01, zz]; }; T.quad(V(-1, -1), V(1, -1), V(1, 1), V(-1, 1), '#ffffff', uvOf(k)); };
  for (const [k, o, z, w, l, d] of [['thirty', -1.9, 79, 2.6, 6, 1], ['thirty', -5.4, 76.5, 2.6, 6, 1], ['thirty', 2.2, 38.8, 2.4, 5.4, -1], ['thirty', 5.4, 38.8, 2.4, 5.4, -1], ['bike', -5.8, 82, 2.1, 3, 1],
    ['kids', -2, 86.5, 3, 4.6, 1], ['kids', -5.7, 86.5, 3, 4.6, 1], ['zone', -2, 93, 3, 5.6, 1], ['zone', -5.7, 93, 3, 5.6, 1], ['kids', 2, 90, 3, 4.6, -1], ['kids', 5.3, 90, 3, 4.6, -1], ['zone', 2, 84, 3, 5.6, -1], ['zone', 5.3, 84, 3, 5.6, -1], ['slow', 2, 97.6, 3, 5, -1], ['slow', 5.3, 97.6, 3, 5, -1],
    ['kids', -2, -19, 3, 4.6, 1], ['kids', -5.4, -19, 3, 4.6, 1], ['zone', -2, -12.4, 3, 5.4, 1], ['zone', -5.4, -12.4, 3, 5.4, 1], ['kids', 5.9, 3.4, 3, 4.6, -1], ['kids', 9, 3.4, 3, 4.6, -1], ['zone', 5.9, -3, 3, 5.4, -1], ['zone', 9, -3, 3, 5.4, -1],
    ['slow', 5.3, 24, 2.8, 4.4, -1], ['bus', -5.9, -33.5, 2.4, 6, 1], ['bus', 9.2, -32, 2.4, 6, -1],
    ['thirty', -2.9, -68, 2.2, 3.6, 1], ['thirty', -6.2, -68, 2.2, 3.6, 1], ['kids', -2.9, -63, 2.8, 4, 1], ['kids', -6.2, -63, 2.8, 4, 1], ['zone', -2.9, -57, 2.8, 5.4, 1], ['zone', -6.2, -57, 2.8, 5.4, 1], ['thirty', 5, -58.5, 2.2, 3.4, -1], ['thirty', 8.6, -58.5, 2.2, 3.4, -1], ['kids', 5, -63, 2.8, 4, -1], ['kids', 8.6, -63, 2.8, 4, -1], ['zone', 5, -68.6, 2.8, 5, -1], ['zone', 8.6, -68.6, 2.8, 5, -1]]) glyph(k, o, z, w, l, d);
  const arrow = (o, z, dir, turn = 0) => { // straight, or bending towards `turn` (1 is the driver's left)
    const poly = q => { const v = q.map(([r, f]) => { const zz = z + dir * f; return [C(zz) + o - dir * r, road(zz) + PAINT + 0.004, zz]; }); for (let i = 1; i < v.length - 1; i++) { F.tri(v[0], v[i], v[i + 1], WL); F.tri(v[0], v[i + 1], v[i], WL); } };
    if (!turn) { poly([[-0.09, 0], [0.09, 0], [0.09, 2.6], [-0.09, 2.6]]); poly([[-0.42, 2.5], [0.42, 2.5], [0, 4.6]]); } else { poly([[-0.09, 0], [0.09, 0], [0.09, 2.8], [-0.09, 3.1]]); poly([[-0.09, 3.1], [0.09, 2.6], [-turn * 0.8, 3.7], [-turn * 0.8, 4]]); poly([[-turn * 0.7, 3.1], [-turn * 0.7, 4.7], [-turn * 1.4, 4.1]]); }
  };
  for (const [o, z, d, t] of [[-1.9, 34, 1], [-5.4, 34, 1], [2.2, 34.4, -1], [5.4, 34.4, -1], [2, 79, -1], [5.4, 79, -1], [1.35, 1, 1, 1], [-1.9, 104, 1], [2, 106, -1], [-2.6, -31, 1], [3, -74, -1], [7, -76, -1], [3, -40, -1]]) arrow(o, z, d, t);
  const diamond = (o, z) => { const p = [[o, z - 2.4], [o + 0.75, z], [o, z + 2.4], [o - 0.75, z]]; p.forEach((a, i) => stripe(a, p[(i + 1) % 4], 0.09, WL)); };
  for (const z of [-23, 110]) { diamond(-2, z); diamond(-5.5, z); } for (const o of [3, 6.2, 9.4]) diamond(o, -49); for (const o of [2, 5.3]) diamond(o, 113);

  // ---- Pavements ----
  const block = (s, a, b, bands) => { // bands of [from, to, colour], measured outwards; the kerb comes first
    const k = s < 0 ? west : east, [A, Bz] = [a, b].map(fn), put = (i0, i1, col, n = 1) => { const I = fn(i0), O = fn(i1); sheet(...(s < 0 ? [z => -O(z), z => -I(z)] : [I, O]), a, b, col, walk, { n }); };
    put(z => k(z) - 0.02, z => k(z) + 0.33, KERB);
    const face = [], tip = f => { let z = f(s * k(0)); for (let i = 0; i < 6; i++) z = f(s * k(z)); return z; }, zs = knots(tip(A), tip(Bz), 2), m = zs.length - 1; for (const z of zs) face.push([...at(s * k(z), z)]); // the upright side of the kerb
    for (let i = 0; i < m; i++) { const [p, q] = [face[i], face[i + 1]], V = (r, h) => [r[0], h(r[1]), r[1]], v = [V(p, base), V(q, base), V(q, kerb), V(p, kerb)]; if (s > 0) F.quad(...v, tint(KERB, 0.86)); else F.quad(v[1], v[0], v[3], v[2], tint(KERB, 0.86)); }
    for (const [i0, i1, col, n] of bands) put(i0, i1, col, n);
    const e = z => edge(s, z); for (const j of [0, 1]) put(z => e(z)[j], z => e(z)[j + 1], VERGE, 3);
  };
  const flat = z => edge(1, z)[0], kw = z => west(z) + 0.33, ke = z => east(z) + 0.33, [e1, e3, e2] = EXITS;
  block(-1, Z0, ends.slipN, [[kw, 9.2, VERGE], [9.2, 10.4, PAVER], [10.4, 11.8, CYCLE_RED]]);
  block(-1, ends.slipS, e1.z0, [[kw, 11.4, PAVER, 10], [11.4, 13.4, CYCLE_RED, 4]]);
  block(-1, e1.z0, e1.z1, [[kw, -e1.o1, PAVER], [-e1.o0, 11.4, PAVER], [11.4, 13.4, CYCLE_RED, 2]]);
  block(-1, e1.z1, ends.gateN, [[kw, 11.4, PAVER, 10], [11.4, 13.4, CYCLE_RED, 2]]);
  block(-1, ends.gateS, 88, [[kw, 13.4, PAVER, 12]]);
  block(-1, 88, Z1, [[kw, z => west(z) + 1.7, VERGE], [z => west(z) + 1.7, 13.4, PAVER, 2]]);
  block(1, Z0, e2.z0, [[ke, 19.5, BRICK, 3]]);
  block(1, e2.z0, e2.z1, [[ke, z => e2.o0 + skew(e2, z), BRICK], [z => e2.o1 + skew(e2, z), 19.5, BRICK]]);
  block(1, e2.z1, ends.sideN, [[ke, 19.5, BRICK, 16]]);
  block(1, ends.sideS, e3.z0, [[ke, flat, PAVER, 16]]);
  block(1, e3.z0, e3.z1, [[ke, e3.o0, PAVER], [e3.o1, flat, PAVER, 2]]);
  block(1, e3.z1, 84, [[ke, flat, PAVER, 5]]);
  block(1, 84, Z1, [[ke, z => east(z) + 2, VERGE], [z => east(z) + 2, flat, PAVER, 2]]);
  // A bed 16 cm under everything, so that no sky shows through a seam between two sheets
  for (let x = 79; x < 134; x++) for (let z = Z0 + 1; z < Z1 - 1; z++) {
    const q = [[x, z], [x, z + 1], [x + 1, z + 1], [x + 1, z]], l = q.map(p => S.level(...p)); if (!terrain.hole(x, z) && !terrain.hole(x - 1, z) && !terrain.hole(x, z - 1) && !terrain.hole(x - 1, z - 1)) continue;
    if (l.some(v => !v || v[0] === 'stair') || l.every(v => v[0] === 'deck') || EXITS.some(e => z > e.z0 - 1 && z < e.z1 && x - C(z) > e.o0 - 2.5 && x - C(z) < e.o1 + 1.5)) continue;
    const o = x - C(z), h = Math.min(...l.map(v => v[1])) - 0.16; F.quad(...q.map(p => [p[0], h, p[1]]), l[0][0] !== 'walk' ? ASPHALT : Math.abs(o) > edge(o, z)[0] ? VERGE : o > 0 && z < 15 ? BRICK : PAVER);
  }
  // Upright kerbs round the corners, where pavement ends at a side road; `into` points towards the pavement
  for (const [s, end, into] of [[-1, ends.slipN, -1], [-1, ends.slipS, 1], [-1, ends.gateN, -1], [-1, ends.gateS, 1], [1, ends.sideN, -1], [1, ends.sideS, 1]]) {
    const k = s < 0 ? west : east; let z0 = end(s * 7.3); for (let i = 0; i < 8; i++) z0 = end(s * k(z0)); const a = k(z0), b = edge(s, z0)[0] + 0.6, P = (o, l, d = 0) => { const z = end(o) + into * d; return [C(z) + o, walk(o, z) + l, z]; };
    for (let i = 0; i < 24; i++) { const [p, q] = [mix(a, b, i / 24), mix(a, b, (i + 1) / 24)].map(v => s * v), f = [P(p, -0.4), P(q, -0.4), P(q, 0), P(p, 0)], t = [P(p, 0.012), P(q, 0.012), P(q, 0.012, 0.3), P(p, 0.012, 0.3)]; for (const [v, c] of [[f, tint(KERB, 0.86)], [t, KERB]]) { F.quad(...v, c); F.quad(v[3], v[2], v[1], v[0], c); } }
  }
  // Yellow tactile paving: an L at each end of both crossings, a strip at the bus stops
  for (const q of [[-8.3, -7.7, 43.2, 46.6], [-11.2, -8.3, 44.6, 45.2], [7.7, 8.3, 43.4, 49.8], [8.3, 13, 46.6, 47.2], [-12.4, -10.2, 49, 49.6], [-10.8, -9.2, 70.6, 71.2], [-8.6, -8.05, -48, -42], [11.7, 12.3, -38, -30]]) sheet(...q, TACTILE, walk, { lift: 0.012, dz: 1 });

  // ---- Station exits ----
  const tube = (K, a, b, r, col, seg = 6) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(0, 1, 0); if (Math.abs(d.y) > 0.95) u.set(1, 0, 0); u.cross(d).normalize(); const v = d.clone().cross(u), P = (c, i) => { const t = (i / seg) * 6.28319, k = Math.cos(t) * r, s = Math.sin(t) * r; return [c[0] + u.x * k + v.x * s, c[1] + u.y * k + v.y * s, c[2] + u.z * k + v.z * s]; }; for (let i = 0; i < seg; i++) { K.quad(P(a, i), P(a, i + 1), P(b, i + 1), P(b, i), col); if (i > 1) { K.tri(P(b, 0), P(b, i - 1), P(b, i), col); K.tri(P(a, 0), P(a, i), P(a, i - 1), col); } } };
  const post = (o, z, r) => collider.circle(...at(o, z), r);
  const upright = (k, p, q, y0, y1, out = 0) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [((q[1] - p[1]) / l) * out, (-(q[0] - p[0]) / l) * out], V = (r, h) => [r[0] + n[0], h, r[1] + n[1]]; T.quad(V(q, y0), V(p, y0), V(p, y1), V(q, y1), '#ffffff', uvOf(k)); }; // reads right from the outward side
  const straight = (a, b, y0, y1, w, col, top) => B.beam(a, b, y0, y1, -w / 2, w / 2, col, top);
  const both = (K, q, col) => { K.quad(...q, col); K.quad(q[3], q[2], q[1], q[0], col); };
  for (const e of EXITS) {
    const at = (o, z) => S.at(o + skew(e, z), z), wall = (a, b, ...q) => straight(at(...a), at(...b), ...q);
    const zm = (e.z0 + e.z1) / 2, top = base(zm) + WALK, low = top - DROP, open = e.mouth > 0 ? e.z1 : e.z0, end = e.mouth > 0 ? e.z0 : e.z1, i0 = e.o0 + WALL, i1 = e.o1 - WALL, dir = -e.mouth, n = 26, run = e.z1 - e.z0 - WALL - FLAT, P = (o, z, v) => [C(z) + o + skew(e, z), v, z];
    const tread = (za, zb, h, col) => { const [a, b] = [Math.min(za, zb), Math.max(za, zb)]; B.quad(P(i0, a, h), P(i0, b, h), P(i1, b, h), P(i1, a, h), col); };
    // Steps, each with a dark nosing, then the landing
    for (let i = 0; i < n; i++) { const za = open + dir * (run * i) / n, zb = open + dir * (run * (i + 1)) / n, h = top - (DROP * (i + 1)) / n, hi = h + DROP / n, r = [P(i0, za, h), P(i1, za, h), P(i1, za, hi), P(i0, za, hi)];
      tread(za, zb, h, '#9f9c94'); tread(za, za + dir * 0.06, h + 0.006, '#3c3f41'); if (dir > 0) B.quad(...r, '#85827b'); else B.quad(r[1], r[0], r[3], r[2], '#85827b'); }
    tread(open + dir * run, end, low, '#99968e');
    // Lining, and at the foot a closed shutter under a teal band
    for (const o of [e.o0 + WALL / 2, e.o1 - WALL / 2]) wall([o, e.z1], [o, e.z0], low - 0.2, top, WALL, '#c6c2b8');
    const ez = end - dir * (WALL / 2), sz = end - dir * (WALL + 0.04), sh = [at(i0 + 0.15, sz), at(i1 - 0.15, sz)]; wall([e.o1, ez], [e.o0, ez], low - 0.2, top, WALL, '#c6c2b8');
    B.beam(...sh, low, low + 2.3, -0.03, 0.03, '#8b9195'); for (let i = 1; i < 12; i++) B.beam(...sh, low + i * 0.19, low + i * 0.19 + 0.03, -0.045, 0.045, '#6d7377'); B.beam(...sh, low + 2.35, low + 2.75, -0.05, 0.05, '#1f7585');
    for (const o of [i0 + 0.09, i1 - 0.09, (i0 + i1) / 2]) tube(B, P(o, open, top + 0.9), P(o, open + dir * run, low + 0.9), 0.025, STEEL);
    const ring = [[e.o0 + 0.15, open], [e.o0 + 0.15, ez], [e.o1 - 0.15, ez], [e.o1 - 0.15, open]];
    collider.walls(ring.map(q => at(...q)), false, 0.15);
    if (e.n === 2) { // glazed wedge: tall over the entrance, falling to the far end, on a dark plinth
      const H = z => top + mix(3.1, 0.75, clamp((z - open) / (end - open), 0, 1)), m = 7, zs = Array.from({ length: m + 1 }, (_, i) => mix(open, end, i / m)), oa = e.o0 + 0.15, ob = e.o1 - 0.15, FRAME = '#7d878b';
      for (const o of [oa, ob]) { wall([o, e.z1], [o, e.z0], top, top + 0.45, 0.3, '#3b4043'); for (let i = 0; i < m; i++) both(G, [P(o, zs[i], top + 0.45), P(o, zs[i + 1], top + 0.45), P(o, zs[i + 1], H(zs[i + 1])), P(o, zs[i], H(zs[i]))], '#86aaa6'); for (const z of zs) tube(B, P(o, z, top), P(o, z, H(z)), 0.05, FRAME, 5); tube(B, P(o, open, H(open)), P(o, end, H(end)), 0.07, FRAME, 5); }
      for (const z of zs) tube(B, P(oa, z, H(z)), P(ob, z, H(z)), 0.05, FRAME, 5);
      for (let i = 0; i < m; i++) both(G, [P(oa, zs[i], H(zs[i])), P(oa, zs[i + 1], H(zs[i + 1])), P(ob, zs[i + 1], H(zs[i + 1])), P(ob, zs[i], H(zs[i]))], '#a9c4c0');
      continue;
    }
    // Low rock-faced stone, a dark fretwork panel between posts, a steel handrail above; square stone piers at the mouth
    for (let k = 0; k < 3; k++) {
      const a = ring[k], b = ring[k + 1], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.7)), q = t => at(mix(a[0], b[0], t), mix(a[1], b[1], t));
      wall(a, b, top - 0.1, top + 0.42, 0.34, STONE); wall(a, b, top + 0.42, top + 0.5, 0.42, tint(STONE, 0.94));
      for (const v of [0.54, 1.12]) wall(a, b, top + v, top + v + 0.06, 0.06, RAIL);
      for (let i = 0; i < m; i++) upright('fret', q(i / m), q((i + 1) / m), top + 0.58, top + 1.14);
      for (let i = 0; i <= m; i++) { const p = q(i / m), w = i % 2 ? 0.07 : 0.13; B.box(p[0], top + 0.5, p[1], w, 0.7, w, 0, RAIL); tube(B, [p[0], top + 1.2, p[1]], [p[0], top + 1.46, p[1]], 0.02, STEEL, 5); }
      tube(B, P(...a, top + 1.48), P(...b, top + 1.48), 0.035, STEEL);
    }
    for (const o of [e.o0 + 0.15, e.o1 - 0.15]) { const p = at(o, open + e.mouth * 0.2); B.box(p[0], top - 0.1, p[1], 0.44, 1.4, 0.5, 0, STONE, tint(STONE, 1.05)); collider.circle(...p, 0.24); }
  }
  // Exit pylons: orange foot, teal faces, yellow cap with a train
  for (const [n, o, z] of [[1, -8.5, 25.4], [3, 9.4, 29.4], [2, 12.3, -17]]) {
    const [x, zz] = at(o, z), g = walk(o, z), h = 0.31; B.cyl(x, zz, g, g + 1.4, 0.15, 0.15, 12, AMBER); B.cyl(x, zz, g, g + 0.3, 0.16, 0.16, 12, '#4a3a22'); B.box(x, g + 1.4, zz, h * 2, 2.4, h * 2, 0, '#17606f', '#d9d6cc');
    const c = [[-h, -h], [h, -h], [h, h], [-h, h]].map(q => [x + q[0], zz + q[1]]); c.forEach((a, i) => { const b = c[(i + 1) % 4]; upright(`p${n}`, a, b, g + 1.42, g + 3.32, 0.012); upright('cap', a, b, g + 3.34, g + 3.78, 0.012); }); collider.circle(x, zz, 0.32);
  }

  // ---- Signals and masts ----
  const lens = []; // one per lamp: where, which light drives it, and the state that lights it
  const hood = (x, h, z, nx, nz) => { const s = 7, R = 0.155, L = 0.2, P = (i, d) => { const t = (i / s) * Math.PI, c = Math.cos(t) * R; return [x + nz * c + nx * d, h + Math.sin(t) * R, z - nx * c + nz * d]; }; for (let i = 0; i < s; i++) both(B, [P(i, 0), P(i + 1, 0), P(i + 1, L), P(i, L)], HOOD); };
  /** Horizontal four-lens head: red, amber, left arrow, green from the driver's left. n is the way it faces, along z. */
  const head = (x, h, z, n, key, left, c = AMBER) => { B.box(x, h - 0.19, z, 1.42, 0.38, 0.2, 0, c); B.box(x, h - 0.25, z - n * 0.12, 1.54, 0.5, 0.03, 0, c); for (let i = 0; i < 4; i++) { const lx = x + n * (-0.525 + i * 0.35); hood(lx, h, z + n * 0.1, 0, n); lens.push({ x: lx, y: h, z: z + n * 0.115, ry: n > 0 ? 0 : Math.PI, key: i === 2 ? left : key, on: ['red', 'amber', 'green', 'green'][i], r: 0.135 }); } };
  /** The same with three lenses, facing along x. */
  const sideHead = (x, h, z, n, key, c = AMBER) => { B.box(x, h - 0.17, z, 0.2, 0.34, 1.05, 0, c); for (let i = 0; i < 3; i++) { const lz = z + n * (0.35 - i * 0.35); hood(x + n * 0.1, h, lz, n, 0); lens.push({ x: x + n * 0.115, y: h, z: lz, ry: (n * Math.PI) / 2, key, on: ['red', 'amber', 'green'][i], r: 0.13 }); } };
  /** Mast with an arm towards the offset `to`; an orange foot with hazard bands. */
  const mast = (o, z, to, h, col, r = 0.15, tall = h + 1.3) => { const [x, zz] = at(o, z), g = walk(o, z), X = C(z) + to; B.cyl(x, zz, g, g + 2.3, r * 1.15, r * 1.1, 12, AMBER); for (let i = 0; i < 2; i++) B.cyl(x, zz, g + 0.12 + i * 0.22, g + 0.22 + i * 0.22, r * 1.2, r * 1.2, 12, '#33302a'); B.cyl(x, zz, g + 2.3, g + tall, r * 1.1, r * 0.8, 12, col); tube(B, [x, g + h, zz], [X, g + h + 0.12, zz], r * 0.5, col); tube(B, [x, g + tall - 0.15, zz], [mix(x, X, 0.4), g + h + 0.08, zz], r * 0.22, col, 5); post(o, z, r * 1.2); return [x, g + h + 0.1, zz]; };
  const flag = (k, x, h, z, n, w, t) => { B.box(x, h - t / 2, z - n * 0.03, w, t, 0.03, 0, GREY); upright(k, [x + (n * w) / 2, z], [x - (n * w) / 2, z], h - t / 2, h + t / 2, 0.012); };
  // Southbound at the gate: beyond the drive, by the planter. Northbound: on the corner opposite.
  { const [, h, z] = mast(-8, 72.2, -0.4, 6, GREY); for (const o of [-4.9, -1.2]) head(C(z) + o, h - 0.05, z - 0.2, -1, 'main', 'none'); flag('uturn', C(z) - 6.4, h, z - 0.18, -1, 0.75, 0.75); }
  { const [x, h, z] = mast(8.6, 55.6, 1.4, 5.9, GREY); for (const o of [2, 5]) head(C(z) + o, h - 0.05, z + 0.2, 1, 'main', 'none'); flag('uturn', C(z) + 3.5, h, z + 0.18, 1, 0.7, 0.7);
    tube(B, [x, h - 0.6, z], [x, h - 0.5, z + 7.6], 0.06, GREY); for (const dz of [3.4, 6.8]) sideHead(x - 0.16, h - 0.62, z + dz, -1, 'drive'); } // a second arm along the kerb faces the school drive
  // Junction with the side road
  { const [, h, z] = mast(-8.2, 22.9, -0.6, 5.8, GREY); for (const o of [-5, -1.7]) head(C(z) + o, h - 0.05, z - 0.2, -1, 'south', 'left', HOOD); }
  { const [x, h, z] = mast(11.9, 2.4, 3.2, 5.6, GREY); for (const o of [4, 7.6]) head(C(z) + o, h - 0.05, z + 0.2, 1, 'north', 'none', HOOD); flag('caution', x - 0.5, h - 1.3, z + 0.2, 1, 0.75, 0.95); sideHead(x + 0.3, h - 2.4, z, 1, 'side', HOOD); }
  // Amber gantries with the school-zone board, the limit and a camera
  for (const [o, z, to, n] of [[-7.95, 40.2, 3.2, 1], [-8.9, 95.7, 0.6, -1]]) { const [, h, zz] = mast(o, z, to, 6.8, AMBER, 0.2, 9.2), X = C(z) + to; flag('zoneSign', X - 2.6, h, zz + n * 0.15, n, 2.9, 0.46); flag('limit', X - 0.75, h, zz + n * 0.16, n, 0.8, 0.8); B.box(X, h + 0.05, zz + n * 0.2, 0.25, 0.22, 0.5, 0, '#d8dad8'); }
  { const [x, z] = at(-7.95, 40.2); B.box(x, walk(-7.95, 40.2) + 2.2, z + 0.32, 0.42, 0.62, 0.3, 0, AMBER); } // its control box
  // Upright pedestrian signals: standing, walking, seconds left
  const men = { cross: [], gate: [] };
  const pedestrian = (o, z, list) => { const [x, zz] = at(o, z), g = walk(o, z); B.cyl(x, zz, g, g + 1.5, 0.065, 0.065, 8, AMBER); B.cyl(x, zz, g + 1.5, g + 3.5, 0.06, 0.05, 8, GREY); post(o, z, 0.08);
    for (const [key, nx, nz] of list) { const X = x + nx * 0.24, Z = zz + nz * 0.24; B.box(X, g + 2.15, Z, nx ? 0.26 : 0.36, 1.08, nx ? 0.36 : 0.26, 0, AMBER); for (let i = 0; i < 2; i++) { hood(X + nx * 0.13, g + 3.04 - i * 0.34, Z + nz * 0.13, nx, nz); lens.push({ x: X + nx * 0.145, y: g + 3.04 - i * 0.34, z: Z + nz * 0.145, ry: Math.atan2(nx, nz), key, on: i ? 'walk' : 'stop', r: 0.12 }); } men[key].push([X + nx * 0.14, g + 2.36, Z + nz * 0.14, nx, nz]); } };
  pedestrian(-7.9, 42.6, [['cross', 1, 0], ['gate', 0, 1]]); pedestrian(8.1, 43.2, [['cross', -1, 0]]); pedestrian(-9.3, 71.4, [['gate', 0, -1]]);
  { const [x, z] = at(-9.3, 71.4); flag('bell', x, walk(-9.3, 71.4) + 3.75, z - 0.08, -1, 0.7, 0.35); }

  // ---- Street furniture ----
  const railing = pts => { const p = resample(pts.map(q => at(...q)), 1.9), Y = q => terrain.heightAt(...q); p.forEach((q, i) => { B.box(q[0], Y(q), q[1], 0.1, 1.01, 0.1, 0, RAIL); const n = p[i + 1]; if (n) for (const v of [0.26, 0.57, 0.89]) B.beam(q, n, [Y(q) + v, Y(n) + v], [Y(q) + v + 0.07, Y(n) + v + 0.07], -0.025, 0.025, RAIL); }); collider.walls(p, false, 0.08); };
  const along = (s, a, b, off = 0.5) => Array.from({ length: Math.ceil((b - a) / 3) + 1 }, (_, i) => { const z = Math.min(b, a + i * 3); return [s * ((s < 0 ? west : east)(z) + off), z]; });
  railing(along(-1, 25.6, 27.4)); railing([-8.2, -9, -10, -11.2].map(o => [o, ends.slipS(o) + 0.5])); railing(along(-1, -5, 5)); railing(along(1, 30, 32.2)); railing(along(1, -19, 10)); railing(along(1, 52.6, 80));
  { const p = along(-1, 37.6, 39.4).map(q => at(...q)); for (const q of p) B.box(q[0], terrain.heightAt(...q), q[1], 0.12, 0.95, 0.12, 0, '#2a62a8'); for (let i = 0; i < p.length - 1; i++) for (const v of [0.35, 0.62, 0.88]) { const h = walk(-7.7, p[i][1]) + v; tube(B, [p[i][0], h, p[i][1]], [p[i + 1][0], h, p[i + 1][1]], 0.025, STEEL, 5); } collider.walls(p, false, 0.08); }
  for (const [o, z, c] of [[-8.6, 38.8, '#22a086'], [-8.6, 38, '#6d6157'], [8.5, 53, '#22a086'], [8.5, 53.8, '#45484a']]) { const [x, zz] = at(o, z), g = walk(o, z); B.cyl(x, zz, g, g + 0.8, 0.27, 0.27, 12, c, HOOD); for (let i = 0; i < 4; i++) B.cyl(x + Math.cos(i * 1.57) * 0.22, zz + Math.sin(i * 1.57) * 0.22, g + 0.8, g + 1.02, 0.03, 0.03, 5, c); B.cyl(x, zz, g + 1.02, g + 1.2, 0.33, 0.1, 12, c); post(o, z, 0.3); }
  { const [x, z] = at(-9.6, 39.4), g = walk(-9.6, 39.4); B.cyl(x, z, g, g + 2.5, 0.06, 0.06, 8, '#8d8a80'); for (const a of [[x + 0.75, z], [x, z + 0.75]]) { const b = [2 * x - a[0], 2 * z - a[1]]; B.beam(a, b, g + 2.19, g + 2.43, -0.03, 0.03, '#3f474e'); upright('way', a, b, g + 2.2, g + 2.42, 0.04); upright('way', b, a, g + 2.2, g + 2.42, 0.04); } post(-9.6, 39.4, 0.08); }
  // Street lamps: fluted base, collars, a swan neck over the road and a small lantern over the pavement
  { const K = new Builder(); for (const [a, b, r, q] of [[1.06, 1.1, 0.15, 0.23], [2.56, 2.6, 0.1, 0.17], [4.56, 4.6, 0.07, 0.13], [6.96, 7, 0.06, 0.13], [0, 0.35, 0.3, 0.26], [0.35, 1.1, 0.17, 0.15], [1.1, 1.3, 0.23, 0.17], [1.3, 2.6, 0.12, 0.1], [2.6, 2.75, 0.17, 0.12], [2.75, 8.3, 0.085, 0.06], [4.6, 4.85, 0.13, 0.1], [7, 7.25, 0.13, 0.1], [8.3, 8.6, 0.08, 0.01]]) K.cyl(0, 0, a, b, r, q, 10, LAMP);
    let q = [0, 7.6, 0]; for (let i = 1; i <= 7; i++) { const t = i / 7, p = [t * 1.9, 7.6 + Math.sin(t * 2.3) * 0.95, 0]; tube(K, q, p, 0.04, LAMP, 5); q = p; } K.box(q[0] + 0.25, q[1] - 0.12, 0, 0.75, 0.14, 0.26, 0, '#6a665c'); K.box(q[0] + 0.27, q[1] - 0.14, 0, 0.55, 0.03, 0.18, 0, '#f4ead0');
    tube(K, [0, 4.75, 0], [-0.6, 4.6, 0], 0.03, LAMP, 5); K.box(-0.62, 3.95, 0, 0.28, 0.5, 0.28, 0, '#c8b88a'); K.box(-0.62, 4.45, 0, 0.36, 0.08, 0.36, 0, LAMP); K.box(-0.62, 3.88, 0, 0.34, 0.07, 0.34, 0, LAMP);
    const spots = [[-8.4, 37.6], [-8.8, 85.6], [-8.3, 26.3], [-8.7, -8.5], [-9.2, -55], [-9.6, 104], [-9.7, 132], [8.4, 44.8], [8.4, 72], [11.7, 11.7], [11.9, -21.2], [11.8, -51], [8.6, 101], [9.2, 131]], m = new THREE.InstancedMesh(K.geometry(), mats.solid, spots.length), M = new THREE.Matrix4();
    spots.forEach(([o, z], i) => { const [x, zz] = at(o, z); M.makeRotationY(o < 0 ? 0 : Math.PI).setPosition(x, walk(o, z), zz); m.setMatrixAt(i, M); post(o, z, 0.25); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  // Low pale stone planters between round ends, bowed back a little, with black copings: at the gate's south corner and across the road
  for (const [s, o, za, zb, r] of [[-1, 10.7, 73.7, 82.4, 1.6], [1, 15.2, 73.4, 81.6, 1.2]]) {
    const g = Math.min(walk(s * (o - r), za), walk(s * (o - r), zb)), bow = t => Math.sin(t * Math.PI) * 0.4, GREEN = '#5f6b4e', COPING = '#2f3234';
    const ring = d => orient([...Array.from({ length: 9 }, (_, i) => at(s * (o - r * 0.72 - d + bow(i / 8)), mix(za, zb, i / 8))), at(s * (o + r * 0.72 + d), zb), at(s * (o + r * 0.72 + d), za)]);
    B.prism(ring(0), g - 0.6, g + 1.05, STONE, { top: GREEN }); B.prism(ring(0.08), g + 1, g + 1.12, COPING, { top: GREEN }); B.prism(ring(0.03), g - 0.02, g + 0.12, COPING, { top: null }); collider.solid(ring(0));
    for (const z of [za, zb]) { const [x, zz] = at(s * o, z); B.cyl(x, zz, g - 0.6, g + 1.3, r, r, 28, STONE); B.cyl(x, zz, g + 1.3, g + 1.44, r + 0.06, r + 0.06, 28, COPING, GREEN); B.cyl(x, zz, g - 0.02, g + 0.12, r + 0.03, r + 0.03, 28, COPING); collider.circle(x, zz, r + 0.03); } }
  { const [x, z] = at(-8.9, 87), g = walk(-8.9, 87); B.cyl(x, z, g, g + 0.6, 0.13, 0.12, 10, '#b3322c'); B.cyl(x, z, g + 0.6, g + 0.75, 0.15, 0.05, 10, '#b3322c'); B.box(x, g + 0.38, z, 0.42, 0.13, 0.13, 0, '#8f2723'); post(-8.9, 87, 0.18); } // hydrant
  // The west stop stands about 11 m north of its true place: the game's bus turns round there and swings over the kerb from z -40 to -14.
  // Bus stops: dark roof on slim posts, glass back, bench, blue totem
  for (const [s, o, z, l] of [[-1, 9.2, -45, 5], [1, 14.6, -34, 8]]) { const g = walk(s * o, z), X = q => at(s * q, z)[0]; B.box(X(o), g + 2.45, z, 1.7, 0.14, l, 0, '#34393c'); for (const dz of [-l / 2 + 0.2, 0, l / 2 - 0.2]) B.box(X(o + 0.6), g, z + dz, 0.09, 2.45, 0.09, 0, '#4a5054'); G.box(X(o + 0.62), g + 0.35, z, 0.05, 1.95, l - 0.5, 0, '#8fb3b1'); G.box(X(o + 0.1), g + 0.35, z + l / 2 - 0.2, 0.95, 1.95, 0.05, 0, '#8fb3b1'); B.box(X(o + 0.25), g + 0.42, z - 0.4, 0.4, 0.07, l * 0.6, 0, '#a37a4d'); for (const dz of [-1.2, 0.4]) B.box(X(o + 0.25), g, z + dz, 0.3, 0.42, 0.08, 0, '#4a5054');
    const [x, zz] = at(s * (o - 0.1), z - l / 2 - 0.7); B.box(x, g, zz, 0.5, 2.62, 0.16, 0, '#8d969b'); for (const n of [1, -1]) upright('stop', [x + n * 0.24, zz + n * 0.08], [x - n * 0.24, zz + n * 0.08], g + 0.62, g + 2.6, 0.012); collider.circle(x, zz, 0.28); collider.walls([at(s * (o + 0.6), z - l / 2), at(s * (o + 0.6), z + l / 2)], false, 0.1); }
  // Electrical cabinets on the northern verge
  for (const [z, c] of [[-52.6, '#2f62ad'], [-54.2, '#d6b23c']]) { const [x, zz] = at(-8.5, z), g = walk(-8.5, z); B.box(x, g, zz, 0.7, 0.25, 1.4, 0, '#2f62ad'); B.box(x, g + 0.25, zz, 0.7, 1.15, 1.4, 0, '#c3c8ca'); B.box(x, g + 1.4, zz, 0.8, 0.08, 1.5, 0, c); collider.circle(x, zz, 0.7); }

  // Exit 3's lift: a dark blue steel frame with glazed sides under a deep flat roof, doors shut, and a ramp with rails beside it
  { const [x, z] = at(17, 30.4), g = walk(17, 30.4), NAVY = '#23394a'; B.box(x, g - 0.3, z, 2.7, 0.65, 2.9, 0, '#8f8b82'); G.box(x, g + 0.35, z, 2.4, 2.6, 2.6, 0, '#5f8794'); for (const a of [-1.28, 1.28]) for (const b of [-1.38, 0, 1.38]) B.box(x + a, g + 0.3, z + b, 0.14, 2.75, 0.14, 0, NAVY); for (const v of [1.4, 2.5]) { B.box(x, g + v, z, 2.7, 0.1, 2.9, 0, NAVY); }
    B.box(x - 0.35, g + 3.05, z, 3.8, 0.55, 3.5, 0, NAVY, '#c9ccca'); B.box(x - 1.4, g + 0.3, z, 0.08, 2.15, 1.3, 0, STEEL); B.box(x - 1.45, g + 0.3, z, 0.03, 2.15, 0.03, 0, '#5d6467'); B.box(x - 1.44, g + 2.5, z, 0.06, 0.4, 2.7, 0, '#1f7585'); collider.solid(orient([[x - 1.4, z - 1.5], [x + 1.4, z - 1.5], [x + 1.4, z + 1.5], [x - 1.4, z + 1.5]]));
    for (const o of [12.6, 14.2]) for (const v of [0.55, 0.95]) tube(B, [at(o, 28.7)[0], g + v, 28.7], [at(o, 32)[0], g + v, 32], 0.025, STEEL, 5); }
  // Bicycle shelter by the corner: a clear curved roof on hoops, over a rack
  { const [x, z] = at(16.2, 26.9), g = walk(16.2, 26.9), R = 1.35, A = i => { const t = 0.15 + (i / 7) * 2.1; return [Math.cos(t) * R, 0.75 + Math.sin(t) * R]; }; for (let i = 0; i < 7; i++) { const [a, b] = [A(i), A(i + 1)]; both(G, [[x - 2.2, g + a[1], z + a[0]], [x + 2.2, g + a[1], z + a[0]], [x + 2.2, g + b[1], z + b[0]], [x - 2.2, g + b[1], z + b[0]]], '#9fb4b4'); for (const d of [-2.2, 0, 2.2]) tube(B, [x + d, g + a[1], z + a[0]], [x + d, g + b[1], z + b[0]], 0.04, RAIL, 5); }
    for (const d of [-2.2, 0, 2.2]) tube(B, [x + d, g, z + 1.33], [x + d, g + 0.95, z + 1.33], 0.04, RAIL, 5); for (let i = 0; i < 6; i++) { const X = x - 1.8 + i * 0.72; for (const q of [-0.35, 0.35]) tube(B, [X, g, z + q], [X, g + 0.75, z + q], 0.025, STEEL, 5); tube(B, [X, g + 0.75, z - 0.35], [X, g + 0.75, z + 0.35], 0.025, STEEL, 5); } collider.solid(orient([[x - 2.2, z - 0.5], [x + 2.2, z - 0.5], [x + 2.2, z + 1.4], [x - 2.2, z + 1.4]])); }
  // Kiosk: a small white box with a counter and a flat roof; and the parking sign by the kerb
  { const [x, z] = at(16.4, 44.6), g = walk(16.4, 44.6); B.box(x, g, z, 2.6, 2.4, 1.9, 0, '#dfe2df'); B.box(x - 0.15, g + 2.4, z, 3.3, 0.16, 2.3, 0, '#eef0ee'); B.box(x - 1.32, g + 0.95, z, 0.06, 1.1, 1.4, 0, '#3e4a50'); B.box(x - 1.45, g + 0.88, z, 0.35, 0.06, 1.5, 0, STEEL); collider.solid(orient([[x - 1.3, z - 0.95], [x + 1.3, z - 0.95], [x + 1.3, z + 0.95], [x - 1.3, z + 0.95]])); }
  { const [x, z] = at(8.5, 31.2), g = walk(8.5, 31.2); B.cyl(x, z, g, g + 2.9, 0.045, 0.045, 8, GREY); flag('park', x, g + 2.55, z - 0.06, -1, 0.7, 0.7); post(8.5, 31.2, 0.08); }
  // In front of exit 2: bicycle hoops, two bins and a blue barrier
  for (let i = 0; i < 6; i++) { const z = 1.4 + i * 0.75, g = walk(12.7, z), a = at(12.35, z), b = at(13.05, z); tube(B, [a[0], g, z], [a[0], g + 0.8, z], 0.028, RAIL, 5); tube(B, [b[0], g, z], [b[0], g + 0.8, z], 0.028, RAIL, 5); tube(B, [a[0], g + 0.8, z], [b[0], g + 0.8, z], 0.028, RAIL, 5); } collider.walls([at(12.7, 1.4), at(12.7, 5.2)], false, 0.3);
  for (const o of [15.4, 16.5]) { const [x, z] = at(o, 0.2), g = walk(o, 0.2); B.box(x, g, z, 0.85, 1.05, 0.7, 0, '#2b2d2c', '#1b1c1e'); B.box(x, g + 0.62, z + 0.36, 0.6, 0.12, 0.03, 0, '#c9a83a'); collider.circle(x, z, 0.5); }
  { const p = [at(12.2, 9.4), at(15.2, 9.4)], g = walk(13.7, 9.4); for (const q of [...p, at(13.7, 9.4)]) B.box(q[0], g, q[1], 0.12, 0.8, 0.12, 0, '#2f5f9c'); B.beam(...p, g + 0.48, g + 0.8, -0.05, 0.05, '#2f5f9c'); collider.walls(p, false, 0.08); }
  // Manholes: an iron lid in a darker patch; gully grates in the gutter
  for (const [o, z] of [[-3.4, 16], [-5.2, 20.7], [-3.3, 54.3], [-4.9, 60.5], [2.6, 56], [-3.6, 73], [3.8, 93], [0.5, 104], [-3.4, -16.1], [4, -25.2], [-5.6, 38]]) for (const [r, l, c] of [[0.62, 0.016, '#3b3f42'], [0.4, 0.03, '#5c5a55'], [0.31, 0.034, '#4a4845']]) for (let i = 0; i < 16; i++) { const P = a => { const q = z + Math.sin(a) * r; return [C(z) + o + Math.cos(a) * r, road(q) + l, q]; }; F.tri([C(z) + o, road(z) + l, z], P(((i + 1) / 16) * 6.2832), P((i / 16) * 6.2832), c); }
  for (const z of [-15, 35, 48, 76, 100, 128]) sheet(q => W(q) + 0.05, q => W(q) + 0.45, z, z + 0.9, '#3a3d3f', roadY, { lift: 0.03, dz: 1 });
  // Two cars in the forecourt of the station annex
  { const m = new THREE.InstancedMesh(carGeometry(), mats.solid, 2), M = new THREE.Matrix4(); [[15.6, 55, '#e4e6e5'], [15.4, 59.5, '#23282c']].forEach(([o, z, c], i) => { const [x, zz] = at(o, z); m.setMatrixAt(i, M.makeRotationY(1.55).setPosition(x, walk(o, z), zz)); m.setColorAt(i, new THREE.Color(c)); collider.solid(orient([[x - 2.2, z - 0.9], [x + 2.2, z - 0.9], [x + 2.2, z + 0.9], [x - 2.2, z + 0.9]])); }); m.castShadow = true; m.computeBoundingSphere(); scene.add(m); }

  // Trees, planted by nature.js. Planes carry a mottled bark sleeve; none stand where the bus swings round (z -44 to -14).
  const trees = [], tree = (kind, o, z, h, w, tone) => trees.push([kind, ...at(o, z), h, w, tone]);
  const planes = [[-9, -76.6], [-8.8, -65.9], [-8.8, -58.5], [-8.4, 0.4], [-8.6, 6.5], [-10, 91], [-10, 100], [-10.1, 111], [-10.2, 122], [-10.3, 134], [-10.4, 146], [12.5, -47.6], [12.4, -56.7], [12.2, -68.9]];
  for (const [o, z] of planes) { const [x, zz] = at(o, z), g = walk(o, z), h = 10.5 + ((z * 7) % 3 + 3) % 3 * 0.6, w = h * 0.95, bark = ['#cdc6b2', '#c1b8a2', '#afa58e', '#978c76'], rnd = (i, k) => { const q = Math.sin(i * 12.9 + k * 78.2 + z) * 43758.5; return q - Math.floor(q); }; tree('zelkova', o, z, h, w);
    for (let k = 0; k < 18; k++) for (let i = 0; i < 12; i++) { const P = (a, v) => { const t = ((a + rnd(a % 12, v) * 0.5) / 12) * 6.2832, r = w * mix(0.041, 0.031, v / 18); return [x + Math.cos(t) * r, g + ((v + (v % 18 ? rnd(v, a % 12) * 0.6 : 0)) / 18) * h * 0.36, zz + Math.sin(t) * r]; }; B.quad(P(i + 1, k), P(i, k), P(i, k + 1), P(i + 1, k + 1), k > 14 + rnd(i, 3) * 4 ? '#7b6a57' : bark[Math.floor(rnd(i, k) ** 1.6 * 4)]); } }
  for (const [o, z] of [[-9.7, 27.2], [9.3, 50], [9.3, 56.8], [9.3, 65], [9.3, 73], [9.3, 80.5], [12.4, -5.5], [12.4, -11]]) tree('ginkgo', o, z, 6.8, 6.4, 'gold');
  for (let z = 88; z < 154; z += 8) if (z < 97 || z > 105) tree('zelkova', 9.4, z, 7.6, 7.4);
  for (let z = 88; z < 146; z += 7) if (z < 96 || z > 106) tree('zelkova', 20.5, z, 8.5, 7.5);
  tree('zelkova', -14.6, 76.6, 8.5, 7.5); tree('ginkgo', -15.5, 92.5, 8, 6);
  // Clipped round bushes on the verges
  for (const [o, z] of [[-8.7, -61.5], [-8.7, -66], [-8.6, -4.3], [-9.8, 95], [-10, 105.5], [-10, 116], [-10.1, 128], [-10.2, 140], [8.6, 84.6], [8.7, 92], [8.8, 108], [8.8, 116], [8.9, 124], [9, 132], [9.1, 140]]) { const [x, zz] = at(o, z), g = walk(o, z); for (let k = 0; k < 7; k++) { const q = v => [0.72 * Math.sin(0.5 + (v / 7) * 2.64), 0.62 - 0.72 * Math.cos(0.5 + (v / 7) * 2.64)], [[r0, y0], [r1, y1]] = [q(k), q(k + 1)]; B.cyl(x, zz, g + Math.max(0, y0), g + y1, r0, r1, 14, BUSH); } collider.circle(x, zz, 0.7); }

  // ---- Into the scene ----
  const paper = new THREE.MeshLambertMaterial({ map: atlas(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  scene.add(F.mesh(mats.road, false), B.mesh(mats.solid), G.mesh(mats.glass, false), T.mesh(paper, false));
  const lenses = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), lens.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
  lens.forEach((l, i) => lenses.setMatrixAt(i, M.compose(new THREE.Vector3(l.x, l.y, l.z), Q.setFromAxisAngle(UP, l.ry), new THREE.Vector3(l.r, l.r, 1))));
  lenses.computeBoundingSphere(); scene.add(lenses);
  // Seconds left, redrawn once a second; one small picture for each crossing
  const counters = Object.entries(men).map(([key, list]) => { const cv = document.createElement('canvas'), g = cv.getContext('2d'), K = new Builder(); cv.width = 64; cv.height = 48; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    for (const [x, h, z, nx, nz] of list) K.quad([x - nz * 0.15, h - 0.12, z + nx * 0.15], [x + nz * 0.15, h - 0.12, z - nx * 0.15], [x + nz * 0.15, h + 0.12, z - nx * 0.15], [x - nz * 0.15, h + 0.12, z + nx * 0.15], '#ffffff', [[0, 0], [1, 0], [1, 1], [0, 1]]);
    scene.add(K.mesh(new THREE.MeshBasicMaterial({ map: t, toneMapped: false }), false, false));
    let shown = null;
    return { key, draw(n) { if (n === shown) return; shown = n; g.fillStyle = '#101214'; g.fillRect(0, 0, 64, 48); if (n > 0) { g.fillStyle = '#3df0a0'; g.font = '700 44px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 32, 26); } t.needsUpdate = true; } }; });

  const OFF = new THREE.Color('#15181a'), lit = { red: '#ff2b1f', amber: '#ffb01f', green: '#1ff0a0', stop: '#ff2b1f', walk: '#1ff0a0' }; for (const k in lit) lit[k] = new THREE.Color(lit[k]);
  let time = 0, now = signals(0), before = '';
  function show() {
    const blink = time % 1 < 0.5, state = Object.values(now).join() + blink;
    if (state === before) return; before = state;
    lens.forEach((l, i) => { const s = now[l.key] ?? 'none'; lenses.setColorAt(i, l.on === s || (l.on === 'walk' && s === 'flash' && blink) ? lit[l.on] : OFF); });
    lenses.instanceColor.needsUpdate = true;
    for (const c of counters) c.draw(now[c.key] === 'stop' ? 0 : now[`${c.key}Left`]);
  }
  show();

  const path = (o, a, b) => Array.from({ length: Math.round(b - a) + 1 }, (_, i) => at(fn(o)(a + i), a + i));
  return {
    trees, walks: [path(11.2, 44, 150), path(14.6, -84, -46), path(-11.6, -84, -41), path(-11.5, 27, 39), path(-12, 90, 150)],
    get time() { return time; }, set time(t) { time = t; now = signals(t); show(); }, get now() { return now; },
    update(dt) { time = (time + dt) % CYCLE; now = signals(time); show(); },
    /** Free road, in metres from the car's nose, before a line it must stop at; Infinity when it may go.
     *  room and pace describe the next vehicle ahead; you is the player when on foot. */
    hold(x, z, dir, v, half, room, pace, you) {
      let best = Infinity;
      for (const l of LINES) {
        const d = (l.z - z) * dir - half - 0.6;
        if (l.dir !== dir || d < -0.6 || d > 70 || Math.abs(x - C(z)) > 12) continue;
        const s = now[l.key], clear = d + Math.abs(l.end - l.z) + 2 * half + 3;
        const player = you && l.key === 'main' && you.z > CROSS[0] - 1 && you.z < CROSS[1] + 1 && Math.abs(you.x - C(you.z)) < 8.2;
        // Too close to stop comfortably on amber, or at all on red: carry on through.
        if ((s === 'amber' && (v * v) / 9 > d) || (s === 'red' && (v * v) / 16 > d + 0.5)) continue;
        if (s !== 'green' || player || (room < clear && pace < 3)) best = Math.min(best, Math.max(0, d));
      }
      return best;
    },
  };
}
