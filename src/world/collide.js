// Circle against walls, building outlines and posts, through a hashed grid. Pure maths.
import { inside, segDist } from './geo.js';

const CELL = 10;
const key = (i, j) => i * 4096 + j;

export function createCollider(bounds) {
  const cells = new Map();
  let stamp = 0;
  const put = (o, x0, z0, x1, z1) => {
    o.stamp = 0;
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = key(i + 2048, j + 2048), c = cells.get(k);
      if (c) c.push(o); else cells.set(k, [o]);
    }
  };
  const wall = (a, b, t = 0.12) => put({ a, b, t }, Math.min(a[0], b[0]) - t, Math.min(a[1], b[1]) - t, Math.max(a[0], b[0]) + t, Math.max(a[1], b[1]) + t);

  function resolve(o, pos, r) {
    if (o.poly) {
      const isIn = inside(o.poly, pos.x, pos.z);
      let best = null;
      for (let i = 0; i < o.poly.length; i++) {
        const s = segDist(pos.x, pos.z, o.poly[i], o.poly[(i + 1) % o.poly.length]);
        if (!best || s.d < best.d) { best = s; best.i = i; }
      }
      if (!isIn && best.d >= r) return false;
      let nx = (pos.x - best.px) / best.d, nz = (pos.z - best.pz) / best.d;
      if (isIn) { nx = -nx; nz = -nz; }
      if (best.d < 1e-6) { const a = o.poly[best.i], b = o.poly[(best.i + 1) % o.poly.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; nx = (b[1] - a[1]) / l; nz = -(b[0] - a[0]) / l; }
      pos.x = best.px + nx * (r + 1e-4); pos.z = best.pz + nz * (r + 1e-4);
      return true;
    }
    const s = o.a ? segDist(pos.x, pos.z, o.a, o.b) : { d: Math.hypot(pos.x - o.x, pos.z - o.z), px: o.x, pz: o.z };
    const R = r + o.t;
    if (s.d >= R) return false;
    const nx = s.d > 1e-6 ? (pos.x - s.px) / s.d : 1, nz = s.d > 1e-6 ? (pos.z - s.pz) / s.d : 0;
    pos.x = s.px + nx * (R + 1e-4); pos.z = s.pz + nz * (R + 1e-4);
    return true;
  }

  return {
    wall,
    walls: (pts, closed, t) => { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) wall(pts[i], pts[(i + 1) % pts.length], t); },
    circle: (x, z, t) => put({ x, z, t }, x - t, z - t, x + t, z + t),
    /** Solid ring; must be wound by geo.orient. */
    solid: poly => { const xs = poly.map(p => p[0]), zs = poly.map(p => p[1]); put({ poly }, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); },
    collide(pos, radius) {
      for (let pass = 0; pass < 6; pass++) {
        let hit = false;
        stamp++;
        const { x, z } = pos;
        for (let i = Math.floor((x - radius) / CELL); i <= Math.floor((x + radius) / CELL); i++) for (let j = Math.floor((z - radius) / CELL); j <= Math.floor((z + radius) / CELL); j++) {
          const c = cells.get(key(i + 2048, j + 2048));
          if (c) for (const o of c) if (o.stamp !== stamp) { o.stamp = stamp; hit = resolve(o, pos, radius) || hit; }
        }
        if (!hit) break;
      }
      pos.x = Math.max(bounds[0], Math.min(bounds[2], pos.x));
      pos.z = Math.max(bounds[1], Math.min(bounds[3], pos.z));
    },
  };
}
