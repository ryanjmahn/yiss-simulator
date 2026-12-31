// 2D polygon and polyline helpers. Points are [x,z]. Pure maths, no DOM or three.js.
export const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
/** Same winding for every ring, so that the outward normal of edge a->b is (dz,-dx). */
export const orient = p => (area(p) < 0 ? [...p].reverse() : p);

export function inside(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

export function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0;
  const px = a[0] + dx * t, pz = a[1] + dz * t;
  return { d: Math.hypot(x - px, z - pz), t, px, pz };
}

/** Distance to a polyline (or ring when closed), with the index and fraction of the nearest segment. */
export function lineDist(p, x, z, closed = false) {
  let best = { d: Infinity };
  for (let i = 0; i < p.length - (closed ? 0 : 1); i++) {
    const s = segDist(x, z, p[i], p[(i + 1) % p.length]);
    if (s.d < best.d) { best = s; best.i = i; }
  }
  return best;
}

/** Even spacing along a polyline. */
export function resample(p, step, closed = false) {
  const src = closed ? [...p, p[0]] : p, out = [src[0]];
  let need = step;
  for (let i = 1; i < src.length; i++) {
    let a = src[i - 1], l = Math.hypot(src[i][0] - a[0], src[i][1] - a[1]);
    while (l >= need) {
      const t = need / l;
      a = [a[0] + (src[i][0] - a[0]) * t, a[1] + (src[i][1] - a[1]) * t];
      out.push(a); l -= need; need = step;
    }
    need -= l;
  }
  const end = src[src.length - 1], last = out[out.length - 1];
  const gap = Math.hypot(end[0] - last[0], end[1] - last[1]);
  if (closed) { if (gap < step * 0.5) out.pop(); } else if (gap > 0.01) out.push(end);
  return out;
}

/** Chaikin corner cutting. */
export function smooth(p, n = 2, closed = false) {
  for (; n--;) {
    const q = closed ? [] : [p[0]];
    for (let i = 0; i < p.length - (closed ? 0 : 1); i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) q.push(p[p.length - 1]);
    p = q;
  }
  return p;
}

/** Shift a polyline sideways; positive is right of travel. `d` may be a function of the index fraction. */
export function offset(p, d) {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const w = typeof d === 'function' ? d(i / (p.length - 1)) : d;
    return [q[0] - ((b[1] - a[1]) / l) * w, q[1] + ((b[0] - a[0]) / l) * w];
  });
}

/** Part of a ring where (x-ox)*nx + (z-oz)*nz <= 0. */
export function clip(p, [ox, oz], [nx, nz]) {
  const side = q => (q[0] - ox) * nx + (q[1] - oz) * nz, out = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], sa = side(a), sb = side(b);
    if (sa <= 0) out.push(a);
    if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}

export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
