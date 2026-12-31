// Terrain mesh, neighbourhood buildings, roads, bridges, station entrance and N Seoul Tower.
import * as THREE from 'three';
import { area, inside, lineDist, offset, orient, resample, rng } from './geo.js';
import { buildAround, buildGround, GARDENS, inJunction, mergeAround, OPEN, painted } from './around.js';
import { GROVES, PALETTE } from './roofs.js';
import { addNeighbours, buildNeighbours, isNeighbour } from './neighbours.js';
import { Builder, sign, surface, tint } from './mesh.js';

const WIDTH = { primary: 11, secondary: 19, tertiary: 9, primary_link: 5.5, secondary_link: 6, unclassified: 6, residential: 5.5, service: 4, pedestrian: 5, footway: 2.4, cycleway: 2.4, path: 1.7, steps: 2.2 };
/** Sowol-ro measures about 13 m for its four lanes on the satellite picture; Itaewon-ro is the wide one. */
const widthOf = r => (r.name === 'Sowol-ro' ? (r.lanes || 4) * 3.25 : r.name === 'Hannam-daero' ? 19 : r.c === 'cycleway' && r.p[0][0] < 0 ? 4.5 : WIDTH[r.c]);
const COLOR = { primary: '#4d5256', secondary: '#50555a', tertiary: '#565b5f', primary_link: '#4f5458', secondary_link: '#4f5458', unclassified: '#63676a', residential: '#6d7072', service: '#74777a', pedestrian: '#b3ada2', footway: '#aca79c', cycleway: '#94604f', path: '#a38d68', steps: '#a5a198' };

surface('asphalt', ...['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'unclassified', 'residential', 'service', 'cycleway'].map(k => COLOR[k]), '#96483f', '#5d6063'); surface('paver', '#cfc9bd', '#b0a99c', '#a8a194', COLOR.footway, COLOR.pedestrian, COLOR.steps); surface('ground', COLOR.path);

/** 5 m raster of what covers the ground: 1 wood, 2 water, 4 built, 8 road. */
export function createMask(data) {
  mergeAround(data);
  const S = 5, N = 524, o = -1710, m = new Uint8Array(N * N);
  const fill = (p, bit) => {
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - o) / S)); j <= Math.min(N - 1, (Math.max(...zs) - o) / S); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - o) / S)); i <= Math.min(N - 1, (Math.max(...xs) - o) / S); i++) if (inside(p, o + (i + 0.5) * S, o + (j + 0.5) * S)) m[j * N + i] |= bit;
  };
  data.woods.forEach(w => fill(w.p, 1)); GROVES.forEach(([, share, ring]) => share >= 0.9 && fill(ring, 1)); fill(GARDENS, 1); data.water.forEach(w => fill(w.p, 2));
  const dot = (x, z, r, bit) => { for (let j = Math.floor((z - r - o) / S); j <= (z + r - o) / S; j++) for (let i = Math.floor((x - r - o) / S); i <= (x + r - o) / S; i++) if (i >= 0 && j >= 0 && i < N && j < N) m[j * N + i] |= bit; };
  data.buildings.forEach(b => { fill(b.p, 4); resample([...b.p, b.p[0]], 4).forEach(q => dot(...q, 1.5, 4)); });
  data.roads.forEach(r => { if (!r.tunnel) resample(r.p, 4).forEach(q => dot(...q, widthOf(r) / 2 + 0.6, 8)); });
  OPEN.forEach(p => fill(p, 8));
  return (x, z) => { const i = Math.floor((x - o) / S), j = Math.floor((z - o) / S); return i < 0 || j < 0 || i >= N || j >= N ? 0 : m[j * N + i]; };
}

export function buildTerrain({ scene, terrain, layout, mask, mats }) {
  const { coarse, fine } = terrain, R = rng(3);
  const LEAF = ['#7c6f42', '#836b40', '#727044', '#7a633d'].map(c => new THREE.Color(c)), CITY = ['#7b7d7c', '#838483', '#747777'].map(c => new THREE.Color(c)), GRASS = ['#75823f', '#7b8542', '#6f7e3c'].map(c => new THREE.Color(c)), WATER = new THREE.Color('#4c7f92'), SAND = new THREE.Color('#b39a70');
  const make = (g, skip) => {
    const pos = new Float32Array(g.nx * g.nz * 3), col = new Float32Array(g.nx * g.nz * 3), idx = [], paved = [], town = new Uint8Array(g.nx * g.nz);
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const k = j * g.nx + i, x = g.x0 + i * g.step, z = g.z0 + j * g.step, m = mask(x, z);
      pos.set([x, g.h[k], z], k * 3);
      const near = g === fine && x < 88 && z < 190, c = (g === fine && inside(layout.sand, x, z) ? SAND : m & 2 ? WATER : m & 1 ? LEAF[Math.floor(R() * 4)] : near ? (x > 20 ? GRASS : LEAF)[Math.floor(R() * 3)] : CITY[Math.floor(R() * 3)]);
      col.set([c.r, c.g, c.b], k * 3); town[k] = !(m & 3) && !near;
      if (i < g.nx - 1 && j < g.nz - 1 && !skip(x, z)) idx.push(k, k + g.nx, k + 1, k + 1, k + g.nx, k + g.nx + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    // Squares that are town at all four corners are worn asphalt; the rest is earth, grass and litter.
    const wild = []; for (let i = 0; i < idx.length; i += 3) (town[idx[i]] && town[idx[i + 1]] && town[idx[i + 2]] ? paved : wild).push(idx[i], idx[i + 1], idx[i + 2]);
    const streets = geo.clone(); streets.setIndex(paved); streets.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2).fill(1), 2)); geo.setIndex(wild);
    for (const [q, mat] of [[geo, mats.ground], [streets, mats.solid]]) { const mesh = new THREE.Mesh(q, mat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); }
  };
  const plat = (x, z) => inside(layout.campus, x, z) || inside(layout.field, x, z), at = [0, 0.5, 1, 1.5, 2];
  make(fine, (x, z) => at.every(a => at.every(b => plat(x + a, z + b))) || terrain.hole?.(x, z));
  make(coarse, (x, z) => x >= -140 && x < 160 && z >= -240 && z < 220);
  // The land continues, level, beyond the surveyed square so that haze and not an edge meets the sky.
  const S = new Builder(), far = 3200, n = coarse.nx - 1, e0 = coarse.x0, e1 = e0 + n * 20, z1 = coarse.z0 + n * 20;
  const H = (i, j) => coarse.h[j * coarse.nx + i];
  for (let i = 0; i < n; i++) {
    const x = e0 + i * 20, X = x + 20;
    S.quad([x, H(i, 0), e0], [X, H(i + 1, 0), e0], [X, 20, e0 - far], [x, 20, e0 - far], '#8f9088'); S.quad([x, H(i, n), z1], [x, -20, z1 + far], [X, -20, z1 + far], [X, H(i + 1, n), z1], '#98988f');
    S.quad([e0, H(0, i), x], [e0 - far, 0, x], [e0 - far, 0, X], [e0, H(0, i + 1), X], '#8f9088'); S.quad([e1, H(n, i), x], [e1, H(n, i + 1), X], [e1 + far, -20, X], [e1 + far, -20, x], '#98988f');
  }
  for (const [x, z, i, j] of [[e0, e0, 0, 0], [e1, e0, n, 0], [e0, z1, 0, n], [e1, z1, n, n]]) {
    const X = x + (i ? far : -far), Z = z + (j ? far : -far), a = [x, H(i, j), z], b = [X, 0, z], c = [X, 0, Z], d = [x, 0, Z];
    if (!!i === !!j) S.quad(a, d, c, b, '#949489'); else S.quad(a, b, c, d, '#949489');
  }
  // Both windings, since the ring only ever shows from above.
  scene.add(S.mesh(mats.far, false, false));
}

const WALLS = ['#ece9e2', '#9c5540', '#8f9496', '#c9cccb', '#ddd3c0', '#cfc4b0', '#e6dfd1', '#ba8b6c', '#a86a50', '#d3d1c8', '#c4b59d', '#e0cdaf', '#b3a593', '#caa684'];
const ROOFS = [...PALETTE, '#8d9a8c', '#a7a59d', '#7f9b83', '#b4b1a8']; // the traced colours, for blocks beyond the traced streets

function facadeTexture() {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128;
  const r = (col, ...q) => { g.fillStyle = col; g.fillRect(...q); };
  r('#fff', 0, 0, 128, 128); r('#ece9e4', 0, 116, 128, 12); r('#cfcac2', 0, 114, 128, 2);
  r('#d9d5cd', 24, 28, 80, 62); r('#f4f2ee', 22, 88, 84, 6); r('#a9a49a', 22, 94, 84, 3);
  for (const x of [28, 66]) { const k = g.createLinearGradient(0, 32, 0, 88); k.addColorStop(0, '#41525c'); k.addColorStop(0.5, '#7f97a3'); k.addColorStop(1, '#53666f'); g.fillStyle = k; g.fillRect(x, 32, 34, 56); r('#e8e6df', x, 32, 34, x === 28 ? 20 : 9); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const blueSquare = data => data.buildings.find(b => b.p.length > 8 && inside(b.p, 180, -20));

export function buildCity(ctx) {
  const { scene, data, terrain, layout, collider, mats } = ctx;
  addNeighbours(data); buildNeighbours({ scene, data, terrain, collider, mats });
  const theatre = blueSquare(data);
  const y = terrain.heightAt, tiles = new Map(), R = rng(11), shops = new Builder(), panes = new Builder();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: facadeTexture() });
  for (const b of data.buildings) {
    const p = orient(b.p), a = Math.abs(area(p)), [x, z] = p[0], r = R();
    if (b === theatre || (b.kind === 'hotel' && inside(p, -300, 120))) continue; // both stand in around.js
    if (isNeighbour(p)) continue;
    if (b.kind === 'beacon' || a < 4 || Math.hypot(x + 1100, z + 1187) < 14) continue;
    const near = p.map(q => terrain.terrainAt(...q)), lo = Math.min(...near), hi = Math.max(...near);
    const h = Math.hypot(x + 1100, z + 1187) < 150 ? 9 : b.h || (b.kind === 'apartments' ? 24 + r * 22 : b.kind === 'hotel' ? 40 : b.kind === 'office' || b.kind === 'commercial' ? 13 + r * 14 : b.kind === 'hospital' ? 24 : /roof|shelter|guardhouse|service|ruins/.test(b.kind) ? 3.2 : a < 60 ? 4 + r * 3.5 : a < 220 ? 7 + r * 7 : a < 900 ? 11 + r * 11 : 15 + r * 9);
    const k = `${Math.floor(x / 700)},${Math.floor(z / 700)}`, B = tiles.get(k) ?? tiles.set(k, new Builder()).get(k);
    const wall = tint(WALLS[Math.floor(R() * WALLS.length)], (0.88 + R() * 0.16) * (h > 40 ? 0.86 : 1)), top = (b.kind === 'hotel' || b.h > 40 ? hi : (lo + hi) / 2) + h;
    const thin = /roof|shelter/.test(b.kind);
    // A tower tagged on a sprawling footprint is a podium with a slimmer slab above it.
    const slab = h > 40 && a > 4000 ? p.map(q => { const cx = p.reduce((s, k) => s + k[0], 0) / p.length, cz = p.reduce((s, k) => s + k[1], 0) / p.length; return [cx + (q[0] - cx) * 0.52, cz + (q[1] - cz) * 0.52]; }) : null;
    if (slab) { B.prism(slab, lo, top, '#9c8268', { top: '#a8977f', scale: [3.6, 3.4] }); B.prism(p, lo - 1, lo + 15, '#b79f82', { top: '#a59b88', scale: [3.6, 3.4] }); collider.solid(p); continue; }
    B.prism(p, thin ? top - 0.4 : lo - 1, top, wall, { top: b.roof ?? tint(ROOFS[Math.floor(R() * ROOFS.length)], 0.9 + R() * 0.2), bottom: thin && wall, scale: thin || h < 4 ? undefined : [3.4, 3.2] });
    if (thin) p.forEach(q => B.box(q[0], y(...q), q[1], 0.2, top - y(...q) - 0.3, 0.2, 0, wall));
    // Every third block of middle size carries a smaller top storey, set back
    if (!thin && !b.roof && a > 110 && a < 1500 && R() < 0.36) { const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length; if (inside(p, cx, cz)) B.prism(p.map(q => [cx + (q[0] - cx) * 0.68, cz + (q[1] - cz) * 0.68]), top - 0.2, top + 3, tint(wall, 0.92), { top: ROOFS[Math.floor(R() * ROOFS.length)], scale: [3.4, 3.2] }); }
    // Stair heads, tanks and parapets on roofs
    if (a > 70 && !thin && Math.hypot(x, z) < 900) {
      p.forEach((q, i) => B.beam(q, p[(i + 1) % p.length], top, top + 0.7, -0.25, 0.02, wall));
      const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length, rot = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]);
      if (inside(p, cx, cz)) { B.box(cx, top, cz, 3.4, 2.4, 3, rot, wall); if (a > 260) B.box(cx + 5 * Math.cos(rot), top, cz + 5 * Math.sin(rot), 2.4, 1.3, 1.4, rot, '#b9bfc0'); }
    }
    if (!thin) { collider.solid(p); b.top = top + 0.05; }
    // Shopfronts, sign bands and awnings where walls face Itaewon-ro
    if (!thin && h > 5) p.forEach((q, i) => {
      const e = p[(i + 1) % p.length], l = Math.hypot(e[0] - q[0], e[1] - q[1]), mx = (q[0] + e[0]) / 2, mz = (q[1] + e[1]) / 2, road = lineDist(layout.itaewon, mx, mz);
      if (l < 6 || road.d > 45 || ((road.px - mx) * (e[1] - q[1]) - (road.pz - mz) * (e[0] - q[0])) / l < road.d * 0.6) return;
      const n = Math.floor(l / 5.2), at = m => [q[0] + ((e[0] - q[0]) * m) / l, q[1] + ((e[1] - q[1]) * m) / l], pad = (l - n * 5.2) / 2;
      for (let k = 0; k < n; k++) {
        const m0 = pad + k * 5.2 + 0.25, a0 = at(m0), a1 = at(m0 + 4.7), g = Math.max(y(...a0), y(...a1)), tone = ['#7a3b34', '#2f4a57', '#3d5a45', '#b08a4a', '#4a4650', '#8f6a4c'][Math.floor(R() * 6)];
        shops.beam(a0, a1, g - 1.2, g + 3.7, 0.01, 0.12, '#3a3f42');
        for (let w = 0; w < 3; w++) panes.pane(at(m0 + 0.15 + w * 1.5), at(m0 + 1.55 + w * 1.5), g + 0.35, g + 2.75, 0.16, '#5a8f8e', 1, [4.7 - (w + 1) * 1.5, 4.7 - w * 1.5, 0.08, 0.66]);
        shops.beam(a0, a1, g + 2.95, g + 3.6, 0.1, 0.3, tone);
        if (R() < 0.5) { const o = k2 => { const d = Math.hypot(e[0] - q[0], e[1] - q[1]); return [((e[1] - q[1]) / d) * k2, (-(e[0] - q[0]) / d) * k2]; }, [ox, oz] = o(1.3), [ix, iz] = o(0.15), P = (b, x, z, yy) => [b[0] + x, yy, b[1] + z], f = [P(a1, ox, oz, g + 2.35), P(a0, ox, oz, g + 2.35), P(a0, ix, iz, g + 2.9), P(a1, ix, iz, g + 2.9)]; shops.quad(...f, tone); shops.quad(...[...f].reverse(), tint(tone, 0.6)); }
      }
    });
  }
  scene.add(shops.mesh(mats.solid), panes.mesh(mats.glass, false));
  buildAround(ctx);
  for (const B of tiles.values()) scene.add(B.mesh(mat));

  // Hazy city beyond the data: invented filler, one draw call
  const box = new Builder(); box.prism([[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 0, 1, '#ffffff', { top: '#c9cbc8' });
  const N = 2600, far = new THREE.InstancedMesh(box.geometry(), mats.solid, N), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
  for (let i = 0; i < N; i++) {
    let x, z; do { x = -2900 + R() * 5400; z = -2900 + R() * 5400; } while (x > -1690 && x < 890 && z > -1690 && z < 890);
    const h = 10 + R() ** 4 * 95 + R() * 12;
    M.compose(new THREE.Vector3(x, -22, z), Q.setFromAxisAngle(UP, R() * 3), new THREE.Vector3(18 + R() * 40, h + 32, 14 + R() * 26)); far.setMatrixAt(i, M); far.setColorAt(i, C.set(WALLS[Math.floor(R() * WALLS.length)]).multiplyScalar(0.9));
  }
  far.frustumCulled = false; scene.add(far);
}

export function buildRoads({ scene, data, terrain, layout, collider, mats }) {
  buildGround({ scene, terrain, mats, collider });
  const B = new Builder(), yAt = terrain.heightAt;
  const order = Object.keys(WIDTH).reverse();
  const lift = (x, z, c) => 0.05 + order.indexOf(c) * 0.006 + Math.max(0, Math.hypot(x, z) - 250) * 0.0011;
  const drop = p => inside(layout.campus, ...p) || inside(layout.field, ...p) || Math.min(...layout.drive.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 8 || Math.min(...layout.south.map(q => Math.hypot(q[0] - p[0], q[1] - p[1]))) < 4;
  for (const r of data.roads) {
    if (r.tunnel) continue;
    const w = widthOf(r), big = /primary|secondary|tertiary/.test(r.c), pts = resample(r.p, 4), len = pts.length * 4;
    if (r.bridge && big && len > 40) {
      const a = yAt(...pts[0]), b = yAt(...pts.at(-1)), n = pts.length - 1, up = Math.min(8, len / 25), Y = i => a + ((b - a) * i) / n + up * Math.min(1, 4 * Math.min(i, n - i) / n) + 0.15;
      const L = offset(pts, -w / 2), RR = offset(pts, w / 2);
      for (let i = 0; i < n; i++) {
        const [l0, l1, r0, r1] = [L[i], L[i + 1], RR[i], RR[i + 1]], y0 = Y(i), y1 = Y(i + 1);
        B.beam(l1, l0, [y1 - 1.3, y0 - 1.3], [y1, y0], -w, 0, '#a9aba8', '#99958b');
        for (const [p, q] of [[l1, l0], [r0, r1]]) B.beam(p, q, p === l1 ? [y1, y0] : [y0, y1], p === l1 ? [y1 + 0.95, y0 + 0.95] : [y0 + 0.95, y1 + 0.95], -0.12, 0.12, '#c3c5c1');
        if (i % 7 === 3) { const p = pts[i], g = yAt(...p); if (y0 - g > 3) { B.box(p[0], g - 1, p[1], 1.8, y0 - g - 0.2, 1.8, 0.4, '#b3b5b1'); collider.circle(p[0], p[1], 1.1); } }
      }
      continue;
    }
    // Keep stretches outside the campus; the school's own roads are built with it.
    const own = Math.abs(pts[0][0]) < 200 && (r.c === 'service' || r.c === 'footway');
    let run = [];
    const flush = () => { if (run.length > 1) B.strip(run, -w / 2, w / 2, (x, z) => yAt(x, z) + lift(x, z, r.c), 0, w === 4.5 ? '#cfc9bd' : COLOR[r.c], Math.ceil(w / 5)); run = []; };
    for (const p of pts) if ((own && (drop(p) || (p[0] > 52 && p[0] < 78 && p[1] < 60 && p[1] > -190))) || terrain.paved?.(...p)) flush(); else run.push(p);
    flush();
    if (/primary$|secondary$|tertiary/.test(r.c) && !/Itaewon-ro|Hannam-daero/.test(r.name)) for (let i = 1; i < pts.length - 2; i += 3) B.strip(pts.slice(i, i + 2), -0.09, 0.09, (x, z) => yAt(x, z) + lift(x, z, 'primary'), 0.05, '#e4c04a');
  }

  // Lane lines on the wide roads, broken where a crossing, an island or hatching takes over
  for (const r of data.roads) if (!r.tunnel && !r.bridge && (r.name === 'Hannam-daero' || r.name === 'Itaewon-ro')) {
    const pts = resample(r.p, 4), wide = r.name === 'Hannam-daero';
    for (const o of wide ? [-6.4, -3.2, 0, 3.2, 6.4] : [-6.2, -3.1, -0.15, 0.15, 3.1, 6.2]) for (let i = 1; i < pts.length - 2; i += wide || Math.abs(o) > 1 ? 3 : 1) { const [x, z] = offset(pts.slice(i, i + 2), o)[0]; if (!terrain.paved?.(x, z) && !painted(x, z) && (wide || z > 160)) B.strip(pts.slice(i, i + 2), o - 0.07, o + 0.07, yAt, (inJunction(x, z) ? 0.24 : 0.17) + Math.max(0, Math.hypot(x, z) - 250) * 0.0011, Math.abs(o) < 1 && !wide ? '#e4c04a' : '#dfe0da'); }
  }
  const y = yAt;
  // The road south from the campus
  B.strip(layout.south, -3, 3, y, 0.1, '#5d6063', 2); B.strip(layout.south, -0.07, 0.07, y, 0.14, '#e3a92c');
  scene.add(B.mesh(mats.road, false));
}

export function buildLandmarks({ scene, data, terrain, collider, mats }) {
  const at = id => data.landmarks.find(l => l.id === id);
  // N Seoul Tower, about 236 m from its base
  {
    const { x, z } = at('n-seoul-tower'), y = terrain.natural(x, z) - 1, T = new Builder(), W = '#eef0ef', g = '#9ba3a8', d = '#5f6a71';
    T.cyl(x, z, y - 6, y + 7, 21, 20, 20, '#d6d5cf', '#b9bab5'); T.cyl(x, z, y + 7, y + 12, 13, 12, 20, '#7f9aa3', '#d2d3cf');
    T.cyl(x, z, y + 12, y + 88, 5.4, 4.3, 18, W); for (let i = 0; i < 9; i++) T.cyl(x, z, y + 18 + i * 8, y + 18.4 + i * 8, 5.5, 5.4, 18, '#d3d7d8');
    for (const [a, b, r0, r1, c] of [[84, 89, 5, 9, g], [89, 92.5, 11.5, 12, d], [92.5, 94, 12.6, 12.6, W], [94, 97.5, 12, 12, d], [97.5, 99, 12.8, 12.8, W], [99, 102.5, 12, 11.8, d], [102.5, 104, 12.4, 12.2, W], [104, 107.5, 11, 10.6, d], [107.5, 109, 11, 10.4, W], [109, 114, 8.5, 7.6, g], [114, 115.5, 8.2, 7, W], [115.5, 122, 5.2, 4, W], [122, 124, 5.6, 5.6, g], [124, 134, 3, 2.6, W]]) T.cyl(x, z, y + a, y + b, r0, r1, 22, c, r0 > 6 ? '#c9cecf' : c), T.flat(orient(Array.from({ length: 22 }, (_, i) => [x + Math.cos((i / 22) * 6.2832) * r0, z + Math.sin((i / 22) * 6.2832) * r0])), y + a, d, true);
    for (let i = 0; i < 9; i++) T.cyl(x, z, y + 134 + i * 9.5, y + 143.5 + i * 9.5, 2 - i * 0.17, 1.85 - i * 0.17, 8, i % 2 ? W : '#c8322c');
    for (const k of [153, 172, 191]) T.cyl(x, z, y + k, y + k + 1.2, 3, 3, 10, g);
    T.cyl(x, z, y + 219.5, y + 236, 0.35, 0.12, 6, '#c8322c');
    // The slimmer transmission mast further along the ridge
    const mx = -1160, mz = -1255, my = terrain.natural(mx, mz); for (let i = 0; i < 10; i++) T.cyl(mx, mz, my + i * 11, my + 11 + i * 11, 2.6 - i * 0.2, 2.4 - i * 0.2, 6, i % 2 ? W : '#c8322c');
    collider.circle(x, z, 21); scene.add(T.mesh(mats.solid, false, false));
  }
}
