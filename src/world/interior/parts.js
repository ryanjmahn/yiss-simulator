// Pieces that both rooms use. All sizes in metres.
import { paint } from './material.js';

export const FRAME = paint('#cfcec7'), STEEL = paint('#a9adae'), WHITE = paint('#f0eee9'), CREAM = paint('#e6dfcc'), DARK = paint('#2b2826'), LAMP = paint('#fff1dc', 'lamp'), DIM = paint('#39403f', 'darkGlass'), CHROME = paint('#b4b8bb');
const TERRACOTTA = paint('#a55c42', 'terracotta');
export { TERRACOTTA };

/** Box from two opposite corners. */
export const block = (B, x0, x1, y0, y1, z0, z1, col, top) => B.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, 0, col, top);
export const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const circle = (x, z, r, n = 20) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.2832) * r, z + Math.sin(i / n * 6.2832) * r]);
export function downlight(B, x, y, z, r = 0.09) { B.flat(circle(x, z, r + 0.025), y - 0.006, WHITE, true); B.flat(circle(x, z, r), y - 0.01, LAMP, true); }
/** Four-way ceiling air unit. */
export function airUnit(B, x, y, z) {
  block(B, x - 0.47, x + 0.47, y - 0.05, y, z - 0.47, z + 0.47, WHITE);
  for (const s of [-1, 1]) { block(B, x - 0.32, x + 0.32, y - 0.055, y - 0.04, z + s * 0.38 - 0.03, z + s * 0.38 + 0.03, DARK); block(B, x + s * 0.38 - 0.03, x + s * 0.38 + 0.03, y - 0.055, y - 0.04, z - 0.32, z + 0.32, DARK); }
  for (let i = -4; i <= 4; i++) block(B, x - 0.24, x + 0.24, y - 0.058, y - 0.045, z + i * 0.055 - 0.008, z + i * 0.055 + 0.008, STEEL);
}
/** Round pipe between two heights-and-sides, lying along x or z. */
export function pipe(B, along, from, to, y, side, r, col, n = 12) {
  const P = (t, w) => along === 'x' ? [t, y + Math.sin(w) * r, side + Math.cos(w) * r] : [side - Math.cos(w) * r, y + Math.sin(w) * r, t];
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, b = (i + 1) / n * 6.2832;
    B.quad(P(from, a), P(from, b), P(to, b), P(to, a), col);
    B.tri(P(to, 0), P(to, a), P(to, b), col); B.tri(P(from, 0), P(from, b), P(from, a), col);
  }
}
/**
 * Framed glazing on the plane x = c or z = c, from a to b. `posts` are positions of uprights, `rails` heights of cross rails.
 * w is the face width of the bars, deep their depth. G collects the glass, or leave it out for bars alone.
 */
export function glazing(B, G, axis, c, a, b, y0, y1, posts, rails, { w = 0.06, deep = 0.12, col = FRAME } = {}) {
  const bar = (s, e, l, h, d = deep) => axis === 'x' ? block(B, c - d / 2, c + d / 2, l, h, s, e, col) : block(B, s, e, l, h, c - d / 2, c + d / 2, col);
  for (const p of [a + w / 2, ...posts, b - w / 2]) bar(p - w / 2, p + w / 2, y0, y1);
  for (const y of [y0 + w / 2, ...rails, y1 - w / 2]) bar(a, b, y - w / 2, y + w / 2, deep * 0.85);
  const P = (t, y) => axis === 'x' ? [c, y, t] : [t, y, c];
  G?.quad(P(a, y0), P(b, y0), P(b, y1), P(a, y1), WHITE);
}
/** Pair of glazed doors with long steel pulls, in the plane x = c. */
export function glassDoors(B, c, z0, z1, h) {
  const m = (z0 + z1) / 2;
  for (const [a, b, p] of [[z0, m - 0.01, m - 0.12], [m + 0.01, z1, m + 0.12]]) {
    glazing(B, null, 'x', c, a, b, 0.01, h, [], [], { w: 0.05, deep: 0.05, col: STEEL });
    for (const s of [-1, 1]) { block(B, c + s * 0.075 - 0.014, c + s * 0.075 + 0.014, 0.75, 1.75, p - 0.014, p + 0.014, CHROME); for (const y of [0.85, 1.65]) block(B, Math.min(c, c + s * 0.075), Math.max(c, c + s * 0.075), y, y + 0.02, p - 0.01, p + 0.01, CHROME); }
  }
}
/** Closed double door standing just proud of the wall at x = c (facing +x) or z = c (facing dir). It leads nowhere. */
export function closedDoor(B, axis, c, at, dir, { w = 1.8, h = 2.15, leaf = paint('#b9b8b0') } = {}) {
  const put = (s, e, y0, y1, d, col) => { const lo = Math.min(c, c + dir * d), hi = Math.max(c, c + dir * d); axis === 'x' ? block(B, lo, hi, y0, y1, s, e, col) : block(B, s, e, y0, y1, lo, hi, col); };
  put(at - w / 2 - 0.08, at + w / 2 + 0.08, 0, h + 0.08, 0.05, FRAME); put(at - w / 2, at + w / 2, 0, h, 0.065, leaf); put(at - 0.006, at + 0.006, 0, h, 0.07, DARK);
  for (const s of [-1, 1]) { put(at + s * w / 4 - 0.12, at + s * w / 4 + 0.12, 1.1, 1.9, 0.075, DIM); put(at + s * 0.12 - 0.015, at + s * 0.12 + 0.015, 0.95, 1.25, 0.12, CHROME); }
}
/** Lift doors in a wall that faces north at z. */
export function lift(B, x, z) {
  block(B, x - 0.68, x + 0.68, 0, 2.28, z - 0.05, z, STEEL); block(B, x - 0.55, x + 0.55, 0, 2.12, z - 0.06, z, paint('#c3c7c8')); block(B, x - 0.005, x + 0.005, 0, 2.12, z - 0.064, z, DARK);
  block(B, x + 0.86, x + 0.98, 1, 1.28, z - 0.03, z, CHROME); block(B, x + 0.895, x + 0.945, 1.12, 1.17, z - 0.036, z, LAMP);
  block(B, x - 0.2, x + 0.2, 2.34, 2.46, z - 0.03, z, DARK); block(B, x - 0.03, x + 0.03, 2.37, 2.43, z - 0.036, z, paint('#ff7a3c', 'lamp'));
}
