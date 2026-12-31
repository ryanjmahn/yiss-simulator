import { svg } from './dom.js';

// One line drawing per landmark, on a 24 by 24 grid.
const DRAW = {
  'main-gate': 'M4 20V7M8 20V5M16 20V5M20 20V7M8 9H16M2.5 20H21.5',
  elementary: 'M5 19L6 14.5L15.5 5L19 8.5L9.5 18ZM13.5 7L17 10.5M6 14.5L9.5 18',
  'high-school': 'M2.5 9.5L12 5L21.5 9.5L12 14ZM6.5 11.5V16.5C9 19 15 19 17.5 16.5V11.5M21 10V16',
  cafeteria: 'M7 4V20M4.5 4V8.5C4.5 11 9.5 11 9.5 8.5V4M16.5 20V4C13.5 6 13 11 14 13H16.5',
  'middle-school': 'M12 7C9.5 5 6 5 3.5 6V18C6 17 9.5 17 12 19C14.5 17 18 17 20.5 18V6C18 5 14.5 5 12 7ZM12 7V19',
  athletic: 'M3 10V14M6 7.5V16.5M18 7.5V16.5M21 10V14M6 12H18',
  auditorium: 'M4 5H20M5 5V19C8.5 17.5 9.5 12 9.5 5M19 5V19C15.5 17.5 14.5 12 14.5 5M4 19H20',
  field: 'M3 6H21V18H3ZM12 6V18M12 9.5A2.5 2.5 0 1 0 12 14.5A2.5 2.5 0 1 0 12 9.5M3 9.5H6V14.5H3M21 9.5H18V14.5H21',
  courts: 'M9.5 3.5A5.5 6.5 0 1 0 9.6 3.5ZM12.5 15.5L15 20.5M6 6.5L13 13.5M13 6.5L6 13.5M19 15.5A1.5 1.5 0 1 0 19.1 15.5Z',
  'bus-loop': 'M4 6H20V17H4ZM4 11.5H20M12 6V11.5M7 17V19.5M17 17V19.5',
  hangangjin: 'M6 4H18V16H6ZM6 11H18M9 13.5V13.6M15 13.5V13.6M8.5 16L6 20.5M15.5 16L18 20.5',
  'blue-square': 'M9 17.5V6L19 4V15.5M9 9.5L19 7.5M6.5 15.5A2.5 2 0 1 0 6.6 15.5ZM16.5 13.5A2.5 2 0 1 0 16.6 13.5Z',
  'n-seoul-tower': 'M12 2V7M9.5 7H14.5L16 10.5H8ZM10.5 10.5L9.5 20.5M13.5 10.5L14.5 20.5M6.5 20.5H17.5',
};
const paths = {};
export const glyph = id => (paths[id] ??= new Path2D(DRAW[id] ?? 'M12 8A4 4 0 1 0 12.1 8Z'));
export const icon = id => svg('svg', { viewBox: '0 0 24 24', class: 'glyph', 'aria-hidden': 'true' }, svg('path', { d: DRAW[id] ?? '' }));

/** An armour plate holding a landmark's drawing, its foot on (x, y). Solid once visited, outlined before. */
export function plate(ctx, id, x, y, r, { found = false, hot = false } = {}) {
  ctx.beginPath();
  ctx.moveTo(x - r, y + r); ctx.lineTo(x - r, y); ctx.arc(x, y, r, Math.PI, 0); ctx.lineTo(x + r, y + r);
  ctx.closePath();
  ctx.fillStyle = hot ? '#BA0C2F' : found ? '#00224F' : '#fff';
  ctx.strokeStyle = found || hot ? '#fff' : '#00224F';
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  if (r < 8) return;
  const s = (r * 1.5) / 24;
  ctx.save();
  ctx.translate(x - 12 * s, y - 11 * s);
  ctx.scale(s, s);
  ctx.strokeStyle = found || hot ? '#fff' : '#00224F';
  ctx.lineWidth = 1.9;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.stroke(glyph(id));
  ctx.restore();
}
