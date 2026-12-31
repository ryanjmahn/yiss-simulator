// Where things grow: autumn forest, street trees, bamboo, ivy, hedges, grass and fallen leaves. All instanced.
import * as THREE from 'three';
import { inside, lineDist, offset, resample, rng } from './geo.js';
import { eye as viewer, FADE, foliageMaterial, SHAPES } from './foliage.js';
import { Builder } from './mesh.js';
import { YARD } from './courts.js';

const R = rng(42), pick = a => a[Math.floor(R() * a.length)];
const RED = ['#b04a30', '#bd5a36', '#983f2f', '#c4683f'], ORANGE = ['#cc7d36', '#c26f32', '#d6923f', '#b26a37'], GOLD = ['#dcae3a', '#d3b145', '#c79c37', '#e3c057'], GREEN = ['#7d9145', '#68803f', '#94a04c', '#5b763c'], PINE = ['#46663f', '#3d5c40', '#52704a', '#355239'], BAMBOO = ['#8fa64a', '#7e9a45', '#a0b255'];
const LITTER = ['#b5552f', '#c98a35', '#d8ae45', '#96452f', '#8c6a3e'];

export function buildNature({ scene, data, layout, terrain, collider, mask, mats, greens, street }) {
  const kinds = Object.fromEntries(Object.keys(SHAPES).map(k => [k, []])), far = new Map();
  const y = terrain.heightAt, route = layout.busRoute, homes = data.buildings.filter(b => Math.abs(b.p[0][0]) < 260 && Math.abs(b.p[0][1]) < 320).map(b => b.p);
  const bare = (x, z, m) => inside(YARD, x, z) || lineDist(YARD, x, z, true).d < m;
  const put = (kind, x, z, h, w, col) => { const turn = R() * 6.28; if (bare(x, z, 2)) return; kinds[kind].push([x, y(x, z), z, h, w, turn, col]); collider.circle(x, z, Math.max(0.2, h * 0.035)); };
  const autumn = () => { const r = R(); return pick(r < 0.2 ? RED : r < 0.44 ? ORANGE : r < 0.62 ? GOLD : GREEN); };

  // Near forest: every tree stands clear of platforms, roads and walls.
  const hillWall = layout.campus.slice(0, layout.cut + 1);
  // The bank below the gold screen and the strips behind the entrance fins stay low, so both can be seen from the street.
  const open = (x, z) => { return lineDist(layout.screen, x, z).d < 7; };
  const clear = (x, z, m) => {
    if (m > 0 && open(x, z)) return false;
    if (lineDist(hillWall, x, z).d < 6.5) return false;
    if (inside(layout.campus, x, z) || inside(layout.field, x, z) || inside(layout.sand, x, z)) return false;
    if (lineDist(layout.campus, x, z, true).d < 1.5 + m || lineDist(layout.field, x, z, true).d < 1.5 + m) return false;
    if (lineDist(layout.drive, x, z).d < 8 + m * 0.4 || lineDist(layout.lawn.path, x, z).d < 4.4 + m * 0.5 || inside(layout.lawn.area, x, z) || lineDist(layout.south, x, z).d < 4 + m || lineDist(layout.itaewon, x, z).d < 13.6 + m || lineDist(route, x, z, true).d < 4 + m) return false;
    return !(mask(x, z) & 14) && !homes.some(p => inside(p, x, z) || lineDist(p, x, z, true).d < m + 1);
  };
  for (let gx = -140; gx < 150; gx += 5) for (let gz = -240; gz < 220; gz += 5) {
    const x = gx + R() * 4.6, z = gz + R() * 4.6, wooded = mask(x, z) & 1, slope = z < 150 && (x < 86 || z < -20);
    if (!(wooded || slope) || !clear(x, z, 1.6)) continue;
    const front = x > 30 && z > -20 && z < 60, r = R();
    if (!wooded && z > 100 && r < 0.4) continue;
    const h = front ? 5.5 + R() * 3.5 : 6.5 + R() * 5;
    if (r < (front ? 0.3 : 0.2)) put('pine', x, z, h * 1.2, h * 0.95, pick(PINE));
    else if (r < 0.34) put('ginkgo', x, z, h * 1.2, h * 1.15, pick(GOLD));
    else if (r < 0.48) put('cherry', x, z, h * 0.85, h * 1.05, pick(R() < 0.6 ? RED : ORANGE));
    else put(r < 0.74 ? 'zelkova' : 'maple', x, z, h, h * (1 + R() * 0.25), front && R() < 0.5 ? pick(RED) : autumn());
  }
  // The knoll between the drive and Itaewon-ro is thick with young pines and shrubs, so no lawn shows from above.
  for (let gx = 44; gx < 88; gx += 3.4) for (let gz = -60; gz < 54; gz += 3.4) {
    const x = gx + R() * 3, z = gz + R() * 3; if (!clear(x, z, 0.9)) continue;
    const h = 2.6 + R() * 2.8, r = R();
    if (r < 0.5) put('pine', x, z, h * 1.25, h, pick(PINE)); else if (r < 0.8) put(r < 0.65 ? 'maple' : 'cherry', x, z, h, h * 1.1, pick(R() < 0.45 ? RED : ORANGE));
  }
  // Tall trees along the forest side of the drive, leaning over the road, and thick shrubs on the bank south of the footpath
  offset(layout.drive, t => layout.lane(t) + 4.9).slice(12, 48).filter((_, i) => i % 3 === 0).forEach(([x, z], i) => put(i % 4 === 3 ? 'pine' : 'arch', x + R() * 0.6, z - R() * 0.6, 9 + R() * 2, 8.5 + R() * 1.5, i % 4 === 3 ? pick(PINE) : autumn()));
  for (let i = 0; i < 900; i++) { const x = 46 + R() * 42, z = 58 + R() * 34, p = lineDist(layout.lawn.path, x, z).d; if (p < 3.1 || (x > 82 && z > 69) || (z < 71 && x > 63 && x < 82 && p < 4) || z < 60 + (x - 46) * 0.2 || inside(layout.campus, x, z) || lineDist(layout.south, x, z).d < 4 || lineDist(layout.itaewon, x, z).d < 15) continue; const s = 0.8 + R() * 0.9; if (R() < 0.05) put('maple', x, z, 4 + R() * 3, 5, autumn()); else kinds.bush.push([x, y(x, z) - 0.05, z, s, s * 1.8, R() * 6.28, pick(R() < 0.12 ? RED : GREEN)]); }
  for (let i = 0; i < 1500; i++) { const x = -90 + R() * 178, z = -210 + R() * 340; if (clear(x, z, -0.6)) { const s = 0.7 + R() * 0.9; kinds.bush.push([x, y(x, z) - 0.05, z, s, s * 1.5, R() * 6.28, pick(R() < 0.3 ? RED : GREEN)]); } }
  // Dry brush on the bank between the school's east side and the street, as in the winter pictures
  for (let i = 0; i < 700; i++) { const [x, z] = layout.uv(74 + R() * 34, -20 + R() * 130); if (clear(x, z, -0.6)) { const s = 0.7 + R() * 0.8; kinds.bush.push([x, y(x, z) - 0.05, z, s, s * 1.8, R() * 6.28, R() < 0.55 ? pick(['#a08a5a', '#8f7a4c', '#b39a63']) : pick(GREEN)]); } }
  // Street trees along Itaewon-ro: the rows, with their own trunks, come from street.js
  for (const [kind, x, z, h, w, tone] of street?.trees ?? []) put(kind, x, z, h, w, pick(tone === 'gold' ? GOLD : [...GOLD, ...GREEN]));

  // Planting that belongs to built things: hedge tops, ivy, bamboo
  // Single trees set out by hand get open crowns, so that the building and the staircase show through them.
  const OPEN = { maple: 'stem', zelkova: 'stem', cherry: 'arch' };
  for (const g of greens) kinds[g.h > 8.5 && OPEN[g.kind] ? 'arch' : OPEN[g.kind] ?? g.kind].push([g.x, g.y, g.z, g.h, g.w ?? g.h, R() * 6.28, g.col ?? pick({ ivy: [...GREEN, '#a8623a'], bamboo: BAMBOO }[g.tone] ?? ['#7c9a45', '#6d8a3e', '#88a24c'])]);

  // Far forest: two clumps each, thinner and taller with distance, dense again round N Seoul Tower
  const tower = data.landmarks.find(l => l.id === 'n-seoul-tower');
  for (let gx = -1690; gx < 890; gx += 9.5) for (let gz = -1690; gz < 890; gz += 9.5) {
    if (gx > -140 && gx < 150 && gz > -240 && gz < 215) continue;
    const x = gx + R() * 9, z = gz + R() * 9, d = Math.hypot(x, z), m = mask(x, z), summit = Math.hypot(x - tower.x, z - tower.z) < 240;
    if (terrain.inFine(x, z) || !(m & 1) || m & 14 || R() > (summit ? 0.95 : Math.max(0.42, 1.25 - d / 1500))) continue;
    const h = (8 + R() * 5) * (summit ? 1 : 1 + d / 3500), item = [x, terrain.terrainAt(x, z) - 0.6, z, h, h * 1.05, R() * 6.28, R() < 0.24 ? pick(PINE) : R() < 0.35 ? pick(GREEN) : autumn()];
    if (summit) { kinds[R() < 0.25 ? 'pine' : R() < 0.5 ? 'maple' : 'zelkova'].push(item); continue; }
    const k = `${Math.floor(x / 650)},${Math.floor(z / 650)}`; (far.get(k) ?? far.set(k, []).get(k)).push(item);
  }

  thicken();
  /** Two dense woods the pictures show, planted last with their own dice so that every other tree stays where it was. */
  function thicken() {
    const r = rng(8), any = a => a[Math.floor(r() * a.length)], DARK = ['#3a5236', '#445a34', '#4d6238', '#364a34'], near = ['pine', 'zelkova', 'maple', 'cherry', 'ginkgo', 'arch', 'stem'];
    const roads = data.roads.filter(q => !q.tunnel && /link|footway/.test(q.c) && q.p.some(([x, z]) => x > 60 && x < 110 && z > -200 && z < 70)).map(q => q.p);
    const grow = (x, z, m, kind, h, w, col) => {
      if (inside(layout.campus, x, z) || inside(layout.field, x, z) || inside(layout.sand, x, z) || [layout.campus, layout.field, layout.sand].some(p => lineDist(p, x, z, true).d < 1.6) || bare(x, z, 2)) return;
      if (lineDist(layout.drive, x, z).d < 7.6 || lineDist(layout.itaewon, x, z).d < 14 || roads.some(p => lineDist(p, x, z).d < m) || homes.some(p => inside(p, x, z) || lineDist(p, x, z, true).d < 1.5)) return;
      if (near.some(k => kinds[k].some(t => Math.hypot(t[0] - x, t[2] - z) < 2.2))) return;
      kinds[kind].push([x, y(x, z) - 0.1, z, h, w, r() * 6.28, col]); collider.circle(x, z, 0.3);
    };
    // The hill east of the athletic block and the field, up to the iron fence beside the slip road
    for (let gx = 60; gx < 78; gx += 3.3) for (let gz = -158; gz < -6; gz += 3.6) {
      const x = Math.min(77.4, gx + r() * 2.8), z = gz + r() * 3, k = r(), h = 8 + r() * 4;
      if (k < 0.3) grow(x, z, 5.4, 'pine', h * 1.15, h * 0.85, any(PINE)); else grow(x, z, 5.4, k < 0.75 ? 'zelkova' : 'maple', h, h * 0.95, any(r() < 0.45 ? GREEN : r() < 0.5 ? ORANGE : r() < 0.6 ? GOLD : RED));
    }
    // The dark wood behind the sign wall: tall pines in front, and what already stood there turns mostly dark green
    const wood = (x, z) => x > 57 && x < 88 && z > 14 && z < 50 + (x - 76) * 0.23;
    for (const k of near) for (const t of kinds[k]) if (wood(t[0], t[2]) && (r() < 0.75 || t[2] > 34)) t[6] = any(DARK);
    for (let gx = 58; gx < 86; gx += 3.4) for (let gz = 16; gz < 49; gz += 3.4) {
      const x = gx + r() * 2.6, z = gz + r() * 2.6, h = 8 + r() * 3.5; if (!wood(x, z + 1.2)) continue;
      if (r() < 0.6) grow(x, z, 3, 'pine', h * 1.2, h, any(PINE)); else grow(x, z, 3, 'zelkova', h, h, any(DARK));
    }
    kinds.bush = kinds.bush.filter(t => !bare(t[0], t[2], 0.8));
  }

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), [only, nearer, further] = [0, 1, 2].map(foliageMaterial);
  const instance = (geo, list, mat, { cast = false, paint = true, receive = true } = {}) => {
    if (!list.length) return;
    const foliage = [only, nearer, further].find(f => f === mat);
    const m = new THREE.InstancedMesh(geo, foliage?.leaf ?? mat, list.length);
    list.forEach(([x, yy, z, h, w, r, c], i) => { m.setMatrixAt(i, M.compose(P.set(x, yy, z), Q.setFromAxisAngle(UP, r), S.set(w, h, w))); if (paint) m.setColorAt(i, C.set(c).multiplyScalar(0.9 + ((i * 7) % 10) * 0.022)); });
    if (foliage) m.customDepthMaterial = foliage.depth;
    m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; m.computeBoundingSphere(); scene.add(m);
    return m;
  };
  // Tiles let the camera and the shadow box skip what they cannot see.
  const tiled = (list, size, fn) => { const t = new Map(); for (const i of list) { const k = `${Math.floor(i[0] / size)},${Math.floor(i[2] / size)}`; (t.get(k) ?? t.set(k, []).get(k)).push(i); } t.forEach(fn); };
  const lod = []; // [near mesh, far mesh or null, centre, reach]
  for (const [k, list] of Object.entries(kinds)) if (k !== 'far') tiled(list, SHAPES[k].lite ? 200 : 130, l => {
    const { full, lite } = SHAPES[k], a = instance(full, l, lite ? nearer : only, { cast: k !== 'sprig' });
    lod.push([a, lite && instance(lite, l, further, { cast: true }), lite ? FADE[1] : 130]);
  });
  for (const list of far.values()) instance(Math.hypot(list[0][0], list[0][2]) < 800 ? SHAPES.far.full : SHAPES.far.lite, list, only, { receive: false });

  // Grass tufts near the paths, and fallen leaves under the trees
  const blade = new Builder();
  for (let i = 0; i < 5; i++) { const a = i * 2.4, c = Math.cos(a), s = Math.sin(a), o = 0.05 + (i % 3) * 0.05, h = 0.6 + (i % 4) * 0.13, A = [c * o - s * 0.05, 0, s * o + c * 0.05], B = [c * o + s * 0.05, 0, s * o - c * 0.05], T = [c * (o + 0.16), h, s * (o + 0.16)]; blade.tri(A, B, T, '#ffffff'); blade.tri(B, A, T, '#ffffff'); }
  const tuft = blade.geometry(); tuft.deleteAttribute('uv');
  { const n = tuft.attributes.normal, c = tuft.attributes.color, p = tuft.attributes.position; for (let i = 0; i < p.count; i++) { n.setXYZ(i, 0, 1, 0); const v = 0.72 + p.getY(i) * 0.5; c.setXYZ(i, v, v, v * 0.9); } }
  const tufts = [], litter = [];
  for (let i = 0; i < 90000 && tufts.length < 17000; i++) {
    const x = -20 + R() * 108, z = -30 + R() * 140; if (mask(x, z) & 14 || inside(layout.campus, x, z) || inside(layout.lawn.area, x, z) || lineDist(layout.lawn.path, x, z).d < 1.3) continue;
    const drive = lineDist(layout.drive, x, z).d, edge = Math.min(drive - 8, lineDist(layout.campus, x, z, true).d, lineDist(layout.south, x, z).d - 3.2);
    if (edge < 0.15 || lineDist(layout.itaewon, x, z).d < 13.3 || R() > Math.exp(-edge / 7) + 0.08) continue;
    const s = 0.16 + R() * 0.2; tufts.push([x, y(x, z) - 0.02, z, s, s * 1.5, R() * 6.28, pick(['#7f8d46', '#8a9449', '#72833f', '#94964e'])]);
  }
  tiled(tufts, 60, l => lod.push([instance(tuft, l, mats.plain), null, 60]));
  const flake = new Builder(); flake.quad([-0.5, 0, 0], [0, 0.12, 0.42], [0.5, 0, 0], [0, 0.12, -0.42], '#ffffff');
  const trees = ['zelkova', 'maple', 'cherry', 'ginkgo', 'stem', 'arch'].flatMap(k => kinds[k]).filter(t => t[0] > -30 && t[0] < 125 && t[2] > -95 && t[2] < 150);
  for (let i = 0; i < 60000 && litter.length < 15000; i++) {
    const t = pick(trees), a = R() * 6.283, d = Math.sqrt(R()) * t[4] * 0.85, x = t[0] + Math.cos(a) * d, z = t[2] + Math.sin(a) * d, it = lineDist(layout.itaewon, x, z).d;
    if (mask(x, z) & 4 || (it < 9.6 && R() < 0.93) || (it > 9.6 && lineDist(layout.drive, x, z).d < 6 && R() < 0.8)) continue;
    const s = 0.09 + R() * 0.08; litter.push([x, y(x, z) + 0.055, z, s, s, a, R() < 0.55 ? t[6] : pick(LITTER)]);
  }
  tiled(litter, 75, l => lod.push([instance(flake.geometry(), l, mats.plain), null, 75]));

  // Skip a tile's version only when all of it has dissolved.
  return eye => { viewer.value.copy(eye); for (const [near, lite, reach] of lod) { const s = near.boundingSphere, d = eye.distanceTo(s.center); near.visible = d - s.radius < reach; if (lite) lite.visible = d + s.radius > FADE[0]; } };
}
