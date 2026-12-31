// Graded ground. heightAt interpolates exactly the triangles that the terrain mesh draws. Pure maths.
import { inside, lineDist, offset, resample } from './geo.js';
import { DECK, FIELD, PLAZA, SOUTH } from './layout.js';

const SLOPE = 0.6, WALL = 5, TRENCH = 3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createTerrain(data, layout) {
  const { x0, z0, step, n, h: raw } = data.height;
  const h = Float32Array.from(raw);
  // The source has a stripe of missing data near -450 m; bridge it from its neighbours.
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (h[j * n + i] < -100) {
    let a = i, b = i;
    while (a > 0 && raw[j * n + a] < -100) a--;
    while (b < n - 1 && raw[j * n + b] < -100) b++;
    h[j * n + i] = raw[j * n + a] + ((raw[j * n + b] - raw[j * n + a]) * (i - a)) / (b - a || 1);
  }

  // Both grids split each cell along the same diagonal as the mesh indices (i+1,j)-(i,j+1).
  const sample = (g, x, z) => {
    const fx = clamp((x - g.x0) / g.step, 0, g.nx - 1.0001), fz = clamp((z - g.z0) / g.step, 0, g.nz - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * g.nx + i;
    const b = g.h[k + 1], c = g.h[k + g.nx];
    return u + v <= 1 ? g.h[k] + (b - g.h[k]) * u + (c - g.h[k]) * v : g.h[k + g.nx + 1] + (c - g.h[k + g.nx + 1]) * (1 - u) + (b - g.h[k + g.nx + 1]) * (1 - v);
  };
  const coarse = { x0, z0, step, nx: n, nz: n, h };
  const natural = (x, z) => sample(coarse, x, z);

  // Road levels: natural ground averaged along the line, with fixed ends where they meet a platform.
  const profile = (pts, win) => {
    const y = pts.map(p => natural(...p));
    return y.map((_, i) => { let s = 0, c = 0; for (let k = -win; k <= win; k++) { const q = y[clamp(i + k, 0, y.length - 1)]; s += q; c++; } return s / c; });
  };
  const itaewon = { pts: layout.itaewon, half: 11, y: profile(layout.itaewon, 12) };
  const y0 = itaewon.y[lineDist(layout.itaewon, 97.5, 58).i];
  const top = layout.drive.findIndex(p => p[1] < -3);
  const drive = { pts: layout.drive, half: i => layout.lane(i / (layout.drive.length - 1)) + 1.7, y: layout.drive.map((_, i) => y0 + (PLAZA - y0) * Math.min(1, i / top) ** 1.25) };
  const southY = profile(layout.south, 8);
  const south = { pts: layout.south, half: () => 5, y: southY.map((v, i) => { const t = Math.min(1, i / 22); return PLAZA + (v - PLAZA) * t * t * (3 - 2 * t); }) };

  const fine = { x0: -140, z0: -240, step: 2, nx: 151, nz: 231 };
  fine.h = new Float32Array(fine.nx * fine.nz);
  const along = (c, x, z) => { const s = lineDist(c.pts, x, z); return { ...s, y: c.y[s.i] + ((c.y[s.i + 1] ?? c.y[s.i]) - c.y[s.i]) * s.t }; };
  const cutLine = layout.campus.slice(0, layout.cut + 1);
  const grade = (y, target, d, k = SLOPE) => clamp(y, target - d * k, target + d * k);

  // The walkway leaves the apron, falls with the grass steps, then keeps a little above the road all the way to the gate.
  const { lawn, deck } = layout, foot = PLAZA - lawn.stair.fall;
  const pathY = lawn.path.map(([x, z]) => {
    if (z < 17.8 && x < 45) return z < 8.3 ? PLAZA - 2.15 * clamp((z + 9.7) / 18, 0, 1) : Math.max(foot, PLAZA - 2.15 + ((foot - PLAZA + 2.15) * (z - 8.3)) / 5); // level where the staircase lands
    const s = along(drive, x, z), t = clamp(s.i / top, 0, 1);
    return s.y + 0.2 + (foot - 0.2 - along(drive, 37.4, 17.8).y) * clamp((t - 0.24) * 2.5, 0, 1);
  });
  const path = { pts: lawn.path, y: pathY };
  const bank = [...layout.rim.slice(0, 8), [53.3, 65.5], ...lawn.path.filter(p => p[1] > 17 && p[1] < 58).reverse()];
  const wall = lawn.steps.map(({ a, b, top }) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, l, top, e: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; });
  /** Metres past a wall's centre line (downhill) and along it from its north-east end. */
  const from = ({ a, e }, x, z) => [(x - a[0]) * e[1] - (z - a[1]) * e[0], (x - a[0]) * e[0] + (z - a[1]) * e[1]];

  /** Lawn, grass steps, walkway and stepped path; null elsewhere. */
  function lawnAt(x, z) {
    if (x < 24 || x > 43 || z < -10 || z > 19.4 || !inside(lawn.area, x, z)) return null;
    const p = along(path, x, z); if (p.d < 1.1) return p.y;
    const dw = lineDist(lawn.west, x, z).d, share = dw / (dw + p.d - 1.1);
    const tread = z > 8 && z < 18.4 ? lawn.treads.findIndex(r => inside(r, x, z)) : -1; if (tread >= 0) return PLAZA - (lawn.stair.fall * tread) / lawn.stair.risers;
    const smooth = PLAZA + (p.y - PLAZA) * share;
    let k = -1, low = PLAZA, into = 0, over = 0;
    for (const w of wall) {
      const [d, m] = from(w, x, z);
      if (Math.abs(d) <= lawn.cap && m >= 0 && m <= w.l) return w.top;
      if (d <= 0) { // the terrace runs from the foot of the wall above to flush with the top of this one
        if (k < 0) return PLAZA;
        const t = into / (into - d); low += (w.top - low) * t; over += (m - w.l - over) * t; into = -1; break;
      }
      k++; into = d; over = m - w.l; low = w.top - lawn.face * clamp(1 - m / w.l, 0, 1);
    }
    if (into > 0) low += (smooth - low) * Math.min(1, into / 2.5);
    low = Math.min(low, p.y + (p.d - 1.1) * 1.2); // grass shoulder down to the walkway
    // Past the south-west ends, and against the plaza, the terraces melt into the slope.
    const lawnY = low + (smooth - low) * Math.max(clamp(over / 2.4, 0, 1), 1 - clamp(dw, 0, 1));
    // Beside the staircase the grass follows the pitch of the flight.
    const S = lawn.stair, near = z > 8 ? 1 - lineDist(lawn.climb, x, z, true).d / 1.4 : 0; if (near <= 0) return lawnY;
    return lawnY + (Math.max(foot, PLAZA - S.fall * Math.max(0, (S.of(x, z)[0] - S.from + S.tread) / (S.risers * S.tread))) + 0.03 - lawnY) * near;
  }

  /** Deck, steps, vehicle ramp and the flight to the field; null elsewhere. */
  function deckAt(x, z) {
    if (x < 5 || x > 41 || z < -78 || z > -26) return null;
    const { stairs: s, steps, ramp } = deck, [u, v] = layout.toUV(x, z), E = layout.E;
    if (u >= s.u0 - 0.3 && u <= s.u1 + 0.8 && v < s.v0 && v > s.v0 - s.flights * s.flight - 0.5) { // half a metre into the field, so no gap opens at the join
      const w = s.v0 - v, k = Math.floor(w / s.flight), rise = (FIELD - DECK) / (s.flights * s.risers);
      return Math.min(FIELD, DECK + rise * (k * s.risers + Math.min(s.risers, Math.floor((w - k * s.flight) / s.tread) + 1)));
    }
    const from = q => (x - q[0]) * E[0] + (z - q[1]) * E[1];
    if (inside(ramp.p, x, z)) return PLAZA - ramp.depth * clamp(-from(ramp.p[0]) / ramp.run, 0, 1);
    if (inside(steps.p, x, z)) return DECK - ((DECK - PLAZA) / steps.n) * clamp(Math.floor(from(steps.p[0]) / steps.tread) + 1, 0, steps.n);
    if (inside(deck.p, x, z)) return DECK;
    if (inside(deck.under, x, z)) { const w = lineDist([deck.under[0], deck.under[4]], x, z).d, e = lineDist(deck.under.slice(1, 4), x, z).d; return PLAZA + ((DECK - PLAZA) * w) / (w + e); }
    return null;
  }

  /** Entrance terrace under the cafeteria and its steps; null elsewhere. */
  function entryAt(x, z) {
    const { entry: e } = layout, [d, t] = e.of(x, z), s = e.steps, foot = e.edge - s.n * s.tread;
    if (d < foot || d > e.front || t < e.t[0] || t > e.t[1]) return null;
    if (d >= e.edge) return e.floor;
    return t < s.t[0] || t > s.t[1] ? null : PLAZA + ((e.floor - PLAZA) * (Math.floor((d - foot) / s.tread + 1e-9) + 1)) / s.n;
  }

  /** Grass wedge east of the field, from the fence down to the top of its block wall; null elsewhere. */
  const fenceLine = [layout.uv(73, -4), layout.uv(73, 62)];
  function wedgeAt(x, z) {
    if (x < 40 || x > 63 || z < -143 || z > -76 || !inside(layout.sand, x, z)) return null;
    const w = lineDist(layout.sand, x, z), f = lineDist(fenceLine, x, z).d, low = layout.cap[w.i][2] + (layout.cap[w.i + 1][2] - layout.cap[w.i][2]) * w.t;
    return FIELD + ((low - FIELD) * f) / (f + w.d + 1e-6);
  }
  // The source grid smooths away the bank under the hillside ramp; the winter street pictures show the ramp about 2.4 m higher there.
  const rampLift = (x, z) => (x < 74 || x > 89.5 || z < -125 || z > -14 ? 0 : 2.4 * clamp(Math.min((x - 74) / 5, (89.5 - x) / 2.5, (lineDist(layout.itaewon, x, z).d - 13) / 1.5), 0, 1) * clamp(Math.min((z + 125) / 40, (-14 - z) / 28), 0, 1));
  // Planted bank between the plaza's edge and the top of the vine screen; the screen stands 4.1 m above the verge at its foot.
  const slope = [...layout.rim.slice(3, 8), ...[...layout.screen].reverse()], front = offset(layout.screen, -0.45);
  let screenTop = null, shelf = null;
  function slopeAt(x, z) {
    if (!screenTop || !inside(slope, x, z)) return null;
    const r = lineDist(layout.rim.slice(3, 8), x, z).d, s = lineDist(layout.screen, x, z), cap = screenTop[s.i] + (screenTop[s.i + 1] - screenTop[s.i]) * s.t;
    return PLAZA + ((cap - 0.25 - PLAZA) * r) / (r + s.d + 1e-6);
  }
  /** Grass verge that climbs about a metre from the walkway to the foot of the vine screen. */
  function verge(x, z, p = along(path, x, z)) {
    const s = lineDist(layout.screen, x, z).d; if (p.d >= 5 || s >= 3.6 || !inside(bank, x, z)) return null;
    const g = terrainAt(x, z); return g + (p.y + 0.75 * clamp(p.d - 1.32, 0, 1.23) - g) * clamp(Math.min((3.6 - s) / 1.2, (5 - p.d) / 1.5, lineDist([bank[8], bank[9]], x, z).d / 1.5), 0, 1); // melts into the ground at its ends
  }

  function ground(x, z) {
    const base = natural(x, z);
    let y = base;
    const it = along(itaewon, x, z);
    if (it.d < 40) y = grade(y, it.y, Math.max(0, it.d - itaewon.half), 0.35);
    const inField = inside(layout.field, x, z), inCampus = inside(layout.campus, x, z);
    const dc = lineDist(layout.campus, x, z, true).d, df = lineDist(layout.field, x, z, true).d;
    if (inField) {
      // Low only behind the retaining walls; at their two ends the bank stays up so that no dip opens beside them.
      const [u, v] = layout.toUV(x, z); if (u > 69.5 && v > -5) return Math.min(base, FIELD - 1);
      return ((inCampus || dc < 7) && u > -4 && !(u > 65.2 && v < 69.5) ? PLAZA : FIELD) - 0.05;
    }
    // Built surfaces are drawn on their own; the ground stays just under them.
    if (wedgeAt(x, z) !== null) return base;
    const lawnY = lawnAt(x, z); if (lawnY !== null) return lawnY - 0.45;
    if (inside(deck.ramp.p, x, z) || lineDist(deck.ramp.p, x, z, true).d < 1.8) return PLAZA - deck.ramp.depth - 0.6;
    if (inCampus) {
      // Behind the auditorium's north wall the bank keeps its height, so no trench opens outside the wall.
      const [u, v] = layout.toUV(x, z);
      return u > 72.9 && v < 74 ? base : PLAZA - 0.05;
    }
    const near = lineDist(cutLine, x, z).d <= dc + 0.01;
    if (near && dc < TRENCH && layout.toUV(x, z)[1] > SOUTH) return PLAZA - 0.05;
    y = near ? clamp(y, PLAZA - dc * SLOPE, PLAZA + WALL + dc * SLOPE) : grade(y, PLAZA, dc);
    { const [u, v] = layout.toUV(x, z); if (!(u > 72 && v > -5 && v < 80)) y = grade(y, FIELD, df); else y = base; }
    for (const c of [drive, south]) { const s = along(c, x, z); if (s.d < 40) y = grade(y, s.y, Math.max(0, s.d - c.half(s.i) - (c === drive ? 6 : 0))); }
    // West of the drive: planted bank behind the screen, grass strip, footpath, then hedges down to the kerb.
    const p = along(path, x, z), s = along(drive, x, z), sc = lineDist(layout.screen, x, z), half = drive.half(s.i);
    if (inside(bank, x, z)) {
      const rim = lineDist(layout.rim, x, z).d, held = !((sc.i === 0 && sc.t === 0) || (sc.i === layout.screen.length - 2 && sc.t === 1));
      y = !held ? PLAZA + ((p.y - PLAZA) * rim) / (rim + Math.max(0, p.d - 1.1) + 0.01) : p.y + 0.06 * Math.min(p.d, 5);
    } else if (p.d < 14 && s.i < top + 2) {
      const beyond = p.d > 1.2 && s.d > lineDist(layout.drive, p.px, p.pz).d;
      if (p.d < 1.4) y = p.y - 0.03;
      else if (!beyond && s.d > half) y = s.y + ((p.y - s.y) * (s.d - half)) / (s.d - half + p.d - 1.2);
      else if (beyond) y = grade(y, p.y, p.d - 1.2);
    }
    if (p.d < 4) y = Math.min(y, p.y - 0.03); // so that the coarse mesh never covers the paving
    y += rampLift(x, z);
    // Grading fades out at the edge of the fine grid so that it meets the coarse mesh exactly.
    const e = clamp(Math.min(x + 140, 160 - x, z + 240, 220 - z) / 16, 0, 1);
    return base + (y - base) * e;
  }
  for (let j = 0; j < fine.nz; j++) for (let i = 0; i < fine.nx; i++) fine.h[j * fine.nx + i] = ground(fine.x0 + i * 2, fine.z0 + j * 2);

  const inFine = (x, z) => x >= fine.x0 && x <= 160 && z >= fine.z0 && z <= 220;
  const terrainAt = (x, z) => sample(inFine(x, z) ? fine : coarse, x, z);
  function heightAt(x, z) {
    if (x > -72 && x < 92 && z > -200 && z < 95) {
      const built = deckAt(x, z) ?? lawnAt(x, z) ?? entryAt(x, z); if (built !== null) return built;
      if (inside(layout.field, x, z)) return FIELD;
      if (inside(layout.campus, x, z)) return PLAZA;
      if (shelf && inside(shelf.ring, x, z)) { const s = lineDist(shelf.hill, x, z); return shelf.y[s.i] + (shelf.y[s.i + 1] - shelf.y[s.i]) * s.t; }
      const w = wedgeAt(x, z); if (w !== null) return w;
      const p = along(path, x, z); if (p.d < 1.15) return p.y;
      const g = slopeAt(x, z) ?? verge(x, z, p); if (g !== null) return g;
    }
    return terrainAt(x, z);
  }
  // The path along the top of the hillside retaining wall: level across, following the hill along its length.
  const hill = resample(cutLine, 4), far = offset(hill, 5.2), outer = lineDist(layout.campus, ...far[5], true).d > 1 && !inside(layout.campus, ...far[5]) ? far : offset(hill, -5.2);
  shelf = { hill, outer, ring: [...hill, ...[...outer].reverse()], y: outer.map(q => Math.max(PLAZA + 0.4, terrainAt(...q) + 0.25)) };
  screenTop = front.map(q => heightAt(...q) + 4.1);
  return { lawnAt, path, verge, shelf, slope, screenTop, heightAt, terrainAt, natural, coarse, fine, inFine, corridors: { itaewon, drive, south } };
}
