// Pure helpers: no DOM, no CSS, so node:test can import them.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Seconds to m:ss. Rounds up so a clock never reads 0:00 while time is left. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--';
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const seoulTime = (date = new Date()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).format(date);

/** Game heading (radians, 0 = north, positive turns left) to compass degrees, clockwise. */
export const bearing = heading => ((((-heading * 180) / Math.PI) % 360) + 360) % 360;

/** Compass degrees from one point to another; z is south. */
export const bearingTo = (x, z, tx, tz) => ((Math.atan2(tx - x, z - tz) * 180) / Math.PI + 360) % 360;

/** Shortest signed turn from a to b, in degrees: -180 to 180. */
export const turn = (a, b) => ((((b - a + 180) % 360) + 360) % 360) - 180;

/**
 * Map camera: {cx, cz, scale (px per metre), w, h, rot, tilt}. rot turns the ground clockwise on screen, tilt leans it
 * back from plan (0) toward the horizon. BASE is the campus plaza, the height that sits on the ground plane.
 */
export const BASE = 15;
export function project(v, x, z, y = BASE) {
  const dx = x - v.cx, dz = z - v.cz, r = v.rot ?? 0, t = v.tilt ?? 0, c = Math.cos(r), s = Math.sin(r);
  return [(dx * c - dz * s) * v.scale + v.w / 2, ((dx * s + dz * c) * Math.cos(t) - (y - BASE) * Math.sin(t)) * v.scale + v.h / 2];
}
/** The ground point (at BASE height) under a screen point. */
export function unproject(v, sx, sy) {
  const r = v.rot ?? 0, c = Math.cos(r), s = Math.sin(r);
  const a = (sx - v.w / 2) / v.scale, b = (sy - v.h / 2) / v.scale / Math.cos(v.tilt ?? 0);
  return [a * c + b * s + v.cx, -a * s + b * c + v.cz];
}
/** Move the camera so the ground point (x, z) sits at (sx, sy). */
export function pin(v, x, z, sx, sy) {
  const [gx, gz] = unproject(v, sx, sy);
  return { ...v, cx: v.cx + x - gx, cz: v.cz + z - gz };
}
/** Zoom while the ground under (sx, sy) stays put. */
export function zoomAt(v, sx, sy, factor, min = 0.2, max = 8) {
  const [x, z] = unproject(v, sx, sy);
  return pin({ ...v, scale: clamp(v.scale * factor, min, max) }, x, z, sx, sy);
}
/** Canvas transform that carries a picture drawn for camera `from` onto camera `to`, exact on the ground plane. */
export function carry(from, to) {
  const at = (sx, sy) => project(to, ...unproject(from, sx, sy));
  const o = at(0, 0), x = at(1000, 0), y = at(0, 1000);
  return [(x[0] - o[0]) / 1000, (x[1] - o[1]) / 1000, (y[0] - o[0]) / 1000, (y[1] - o[1]) / 1000, o[0], o[1]];
}
/** Camera between two others. Scale moves in even ratios, rotation takes the short way. */
export function mixView(a, b, t) {
  const m = (p, q) => p + (q - p) * t, ar = a.rot ?? 0;
  const turnBy = Math.atan2(Math.sin((b.rot ?? 0) - ar), Math.cos((b.rot ?? 0) - ar));
  const scale = a.scale * (b.scale / a.scale) ** t;
  // Pan in step with the zoom, or a long zoom out swings the target off screen.
  const k = Math.abs(b.scale - a.scale) < 1e-6 ? t : (1 / scale - 1 / a.scale) / (1 / b.scale - 1 / a.scale);
  return { ...b, scale, cx: a.cx + (b.cx - a.cx) * k, cz: a.cz + (b.cz - a.cz) * k, rot: ar + turnBy * t, tilt: m(a.tilt ?? 0, b.tilt ?? 0) };
}
export const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
/**
 * Map markers without collisions. items: [{id, x, y, r, w, h}] in order of importance, w and h being the label's size.
 * Returns {id: {icon: 'full' | 'dot' | null, label: [left, top, right, bottom] | null, side}}. `last` keeps labels from
 * hopping between sides while the map moves; `blocked` are boxes nothing may cover.
 */
export function placeLabels(items, w, h, last = {}, blocked = []) {
  const taken = [...blocked], out = {};
  for (const i of items) {
    out[i.id] = { icon: null, label: null, side: null };
    for (const [icon, r] of [['full', i.r], ['dot', 5]]) {
      const box = [i.x - r, i.y - r, i.x + r, i.y + r];
      if (taken.some(t => overlap(box, t))) continue;
      taken.push(box);
      out[i.id].icon = icon;
      break;
    }
  }
  for (const i of items) {
    if (!out[i.id].icon) continue;
    const r = (out[i.id].icon === 'dot' ? 5 : i.r) + 2, before = last[i.id]?.side;
    const at = {
      right: [i.x + r, i.y - i.h / 2], left: [i.x - r - i.w, i.y - i.h / 2],
      below: [i.x - i.w / 2, i.y + r], above: [i.x - i.w / 2, i.y - r - i.h],
    };
    for (const side of [before, 'right', 'left', 'below', 'above']) {
      if (!side) continue;
      const [l, t] = at[side], box = [l, t, l + i.w, t + i.h];
      if (l < 2 || t < 2 || box[2] > w - 2 || box[3] > h - 2 || taken.some(o => overlap(box, o))) continue;
      taken.push(box);
      Object.assign(out[i.id], { label: box, side });
      break;
    }
  }
  return out;
}

export const formatDistance = m => (m < 995 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1)} km`);
/** Streets are never straight: about 1.3 times the direct distance, at 75 m a minute. */
export function walkingTime(metres) {
  const min = Math.round((metres * 1.3) / 75);
  return min < 1 ? 'under 1 min walk' : `about ${min} min walk`;
}
/** A waypoint is done when the game says you are at that landmark, or you stand on it. */
export const arrived = (way, at, near) => Boolean(way) && (near === way.id || Math.hypot(way.x - at.x, way.z - at.z) < 10);
/** Largest round length that fits in `room` pixels. */
export function scaleBar(scale, room = 110) {
  const max = room / scale, p = 10 ** Math.floor(Math.log10(max));
  const metres = [5, 2, 1].find(k => k * p <= max) * p;
  return { metres, px: metres * scale };
}
/** Case and accent blind search over English and Korean names. */
export const matches = (query, ...names) => {
  const fold = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return names.some(n => fold(n).includes(fold(query)));
};

/** The URL if it is a well-formed https link, otherwise null. */
export function safeUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Saved settings can be stale or hand-edited, so every field is checked. */
export function cleanSettings(raw, fallback) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    quality: ['low', 'high'].includes(s.quality) ? s.quality : fallback.quality,
    sensitivity: Number.isFinite(s.sensitivity) ? clamp(s.sensitivity, 0.2, 3) : fallback.sensitivity,
    sound: typeof s.sound === 'boolean' ? s.sound : fallback.sound,
    northUp: typeof s.northUp === 'boolean' ? s.northUp : fallback.northUp,
  };
}

export function cleanOutfit(raw, fallback) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const hex = k => (/^#[0-9a-f]{6}$/i.test(s[k]) ? s[k] : fallback[k]);
  return { skin: hex('skin'), hair: hex('hair'), top: hex('top'), guardian: s.guardian === true };
}
/** Lighten (k above 0) or darken a hex colour. */
export const tint = (hex, k) => {
  const n = parseInt(hex.slice(1), 16), to = k > 0 ? 255 : 20;
  return `rgb(${[16, 8, 0].map(b => Math.round(((n >> b) & 255) + (to - ((n >> b) & 255)) * Math.abs(k))).join()})`;
};
