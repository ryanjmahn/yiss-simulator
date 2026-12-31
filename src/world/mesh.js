// Collects flat-shaded, vertex-coloured triangles so that each kind of thing is one draw call.
import * as THREE from 'three';
import { offset } from './geo.js';
import { KIND } from './surface.js';

const cache = new Map();
const rgb = c => {
  if (Array.isArray(c)) return c;
  let v = cache.get(c);
  if (!v) { const k = new THREE.Color(c); cache.set(c, v = [k.r, k.g, k.b]); }
  return v;
};
export const tint = (c, k) => { const s = rgb(c), v = s.map(x => x * k); v.kind = s.kind; return v; };
/** Says what a colour is made of, so every face painted with it gets that surface. */
export const surface = (kind, ...colors) => colors.forEach(c => { rgb(c).kind = KIND[kind]; });

export class Builder {
  p = []; n = []; c = []; uv = [];
  tri(a, b, c, col, t) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1, k = rgb(col), m = k.kind ?? 0;
    [a, b, c].forEach((q, i) => { this.p.push(q[0], q[1], q[2]); this.n.push(nx / l, ny / l, nz / l); this.c.push(k[0], k[1], k[2]); if (t) this.uv.push(t[i][0], t[i][1]); else this.uv.push(m, 0); });
  }
  quad(a, b, c, d, col, t) {
    this.tri(a, b, c, col, t && [t[0], t[1], t[2]]);
    this.tri(a, c, d, col, t && [t[0], t[2], t[3]]);
  }
  /** Box along a->b between heights y0,y1, from o0 to o1 metres outward (outward as in geo.orient). Heights may be [atA, atB]. */
  beam(a, b, y0, y1, o0, o1, col, topCol = col) {
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    if (l < 1e-4) return;
    const nx = dz / l, nz = -dx / l, [ya, yb] = [y0].flat(), [ta, tb] = [y1].flat();
    const P = (q, o, y) => [q[0] + nx * o, y, q[1] + nz * o];
    const A0 = P(a, o1, ya), A1 = P(a, o1, ta), B0 = P(b, o1, yb ?? ya), B1 = P(b, o1, tb ?? ta);
    const a0 = P(a, o0, ya), a1 = P(a, o0, ta), b0 = P(b, o0, yb ?? ya), b1 = P(b, o0, tb ?? ta);
    this.quad(B0, A0, A1, B1, col); this.quad(a0, b0, b1, a1, col);
    this.quad(A1, a1, b1, B1, topCol); this.quad(A0, B0, b0, a0, col);
    this.quad(A0, a0, a1, A1, col); this.quad(b0, B0, B1, b1, col);
  }
  /** One sheet of glass on a wall. u in metres along the wall, v in storeys; seed 1.. picks its blind, 0 is opaque. */
  pane(a, b, y0, y1, o, col, seed = 0, [u0, u1, v0, v1] = [0, 0, 0, 0]) {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = ((b[1] - a[1]) / l) * o, nz = (-(b[0] - a[0]) / l) * o, s = seed * 100;
    // The room runs along (-nz, nx), which is b towards a.
    this.quad([b[0] + nx, y0, b[1] + nz], [a[0] + nx, y0, a[1] + nz], [a[0] + nx, y1, a[1] + nz], [b[0] + nx, y1, b[1] + nz], col, [[s + u0, v0], [s + u1, v0], [s + u1, v1], [s + u0, v1]]);
  }
  add(g) { for (const [k, arr] of [['position', this.p], ['normal', this.n], ['color', this.c], ['uv', this.uv]]) for (const v of g.attributes[k].array) arr.push(v); }
  /** Box centred on x,z, standing on y; local x runs along `rot` (radians, x towards z). */
  box(x, y, z, sx, sy, sz, rot, col, topCol) {
    const c = Math.cos(rot) * sx / 2, s = Math.sin(rot) * sx / 2;
    this.beam([x - c, z - s], [x + c, z + s], y, y + sy, -sz / 2, sz / 2, col, topCol);
  }
  /** Filled outline; y may be a function of the corner, and holes are further outlines cut out of it. */
  flat(ring, y, col, down = false, holes = []) {
    const V = r => r.map(p => new THREE.Vector2(p[0], p[1])), all = [ring, ...holes].flat(), h = typeof y === 'function' ? y : () => y;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(V(ring), holes.map(V))) {
      const [A, B, C] = [a, b, c].map(i => [all[i][0], h(all[i]), all[i][1]]);
      const up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) > 0;
      if (up !== down) this.tri(A, B, C, col); else this.tri(A, C, B, col);
    }
  }
  /** Extruded ring. `scale` gives the walls repeating uv in metres/scale. */
  prism(ring, y0, y1, col, { top = col, bottom = false, scale } = {}) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const u = scale && Math.max(1, Math.round(l / scale[0])), v = scale && Math.max(1, Math.round((y1 - y0) / scale[1]));
      this.quad([b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], col, scale && [[0, 0], [u, 0], [u, v], [0, v]]);
    });
    if (top !== null) this.flat(ring, y1, top);
    if (bottom) this.flat(ring, y0, bottom, true);
  }
  cyl(x, z, y0, y1, r0, r1, seg, col, topCol = col, base = false) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * 2 * Math.PI, b = ((i + 1) / seg) * 2 * Math.PI;
      const P = (t, r, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
      this.quad(P(b, r0, y0), P(a, r0, y0), P(a, r1, y1), P(b, r1, y1), col);
      if (r1 > 0.01) this.tri([x, y1, z], P(b, r1, y1), P(a, r1, y1), topCol);
      if (base) this.tri([x, y0, z], P(a, r0, y0), P(b, r0, y0), col);
    }
  }
  /** Ribbon draped on the ground between two side offsets (right positive). */
  strip(pts, w0, w1, yAt, lift, col, parts = 1) {
    for (let k = 0; k < parts; k++) {
      const l = offset(pts, w0 + ((w1 - w0) * k) / parts), r = offset(pts, w0 + ((w1 - w0) * (k + 1)) / parts);
      const P = q => [q[0], yAt(q[0], q[1]) + lift, q[1]];
      for (let i = 0; i < pts.length - 1; i++) this.quad(P(l[i]), P(r[i]), P(r[i + 1]), P(l[i + 1]), typeof col === 'function' ? col(i) : col);
    }
  }
  get empty() { return !this.p.length; }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    return g;
  }
  mesh(mat, cast = true, receive = true) {
    const m = new THREE.Mesh(this.geometry(), mat);
    m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false;
    return m;
  }
}

/** Text on a transparent plane, for short signs. */
export function sign(lines, { w, h, color = '#fff', bg, px = 96, weight = 600 }) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = w * px; cv.height = h * px;
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => {
    let s = (cv.height / lines.length) * 0.72;
    g.font = `${weight} ${s}px "Barlow Condensed", "Apple SD Gothic Neo", sans-serif`;
    s *= Math.min(1, (cv.width * 0.94) / g.measureText(t).width);
    g.font = `${weight} ${s}px "Barlow Condensed", "Apple SD Gothic Neo", sans-serif`;
    g.fillText(t, cv.width / 2, (cv.height * (i + 0.53)) / lines.length);
  });
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, transparent: !bg, alphaTest: bg ? 0 : 0.35 }));
  m.receiveShadow = true;
  return m;
}
