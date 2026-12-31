import { BLOCKS, buildLand, paintLand, PLACES } from './landart.js';
import { createLayout } from '../world/layout.js';
import { buildCampus, CAMPUS_CAMERA, paintCampus, SHEET } from './campusart.js';
import { calm, h } from './dom.js';
import { icon, plate } from './icons.js';
import { carry, clamp, easeInOut, formatDistance, matches, mixView, pin, placeLabels, project, scaleBar, unproject, walkingTime, zoomAt } from './util.js';

const PAPER = '#EFE9DA', INK = '#00224F';
const FONT = '"Barlow Condensed", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
const MARGIN = 1.6; // a picture reaches this far past the view, so most drags need no repaint
const PLAN = { rot: 0, tilt: 0 };
const UNIT = { cx: 0, cz: 0, scale: 1, w: 0, h: 0, ...CAMPUS_CAMERA };

function fit(canvas) {
  const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, hgt = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(hgt * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h: hgt, dpr };
}
function arrow(ctx, x, y, angle, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, -size); ctx.lineTo(size * 0.75, size * 0.8); ctx.lineTo(0, size * 0.4); ctx.lineTo(-size * 0.75, size * 0.8);
  ctx.closePath();
  ctx.fillStyle = '#BA0C2F'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.stroke(); ctx.fill();
  ctx.restore();
}
function north(ctx, x, y, angle, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `700 ${r * 0.95}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  // The letter stays upright; the pointer goes round it.
  ctx.fillText('N', 0, r * 0.06);
  ctx.rotate(angle);
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.moveTo(0, -r * 1.55); ctx.lineTo(r * 0.55, -r * 0.8); ctx.lineTo(-r * 0.55, -r * 0.8); ctx.fill();
  ctx.restore();
}
const halo = (ctx, text, x, y, color = INK, width = 4) => {
  ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgb(255 252 244 / .95)'; ctx.lineWidth = width; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
};

/** Both drawings. Building them takes a few hundred milliseconds, so the caller does it while nothing else is going on. */
export function createDrawings(data, heightAt) {
  let campus, land;
  const plan = createLayout(data);
  return { plan, get campus() { return (campus ??= buildCampus(data, heightAt, plan)); }, get land() { return (land ??= buildLand(data, plan)); } };
}

/** Round minimap: the same plan drawing, cached and repainted only after the player has walked well away from its centre. */
export function createMinimap(canvas, data, drawings) {
  const HALF = 230;
  let centre = null, cache = null, rot = null;
  const names = data.campus.map(({ id }) => {
    const p = drawings.plan.upper[id];
    let best = 0, angle = 0;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; angle = Math.atan2(b[1] - a[1], b[0] - a[0]); } });
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    return { text: BLOCKS[id][0], back: BLOCKS[id][1], ink: BLOCKS[id][2], angle, x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 };
  });
  const [p0, p1, p2] = data.pitch;
  names.push({ text: 'Field', back: '#5E9A4C', ink: '#fff', angle: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), x: (p0[0] + p2[0]) / 2 - 8, z: (p0[1] + p2[1]) / 2 + 28 });

  return (state, dt, { northUp, found, waypoint }) => {
    const { ctx, w, h: hgt, dpr } = fit(canvas);
    if (!w) return;
    const scale = w > 130 ? 1 : 0.72, px = HALF * 2 * scale;
    if (!cache || cache.width !== Math.round(px * dpr) || Math.hypot(state.x - centre.x, state.z - centre.z) > HALF - w / scale / 2 - 25) {
      cache ??= document.createElement('canvas');
      cache.width = cache.height = Math.round(px * dpr);
      centre = { x: state.x, z: state.z };
      const c = cache.getContext('2d');
      c.scale(dpr, dpr);
      paintLand(c, { cx: centre.x, cz: centre.z, scale, w: px, h: px }, drawings.land, { mini: true });
    }
    const want = northUp ? 0 : state.heading;
    // Ease toward the heading the short way round; a jump is shown at once under reduced motion.
    rot = rot == null || calm.matches ? want : rot + Math.atan2(Math.sin(want - rot), Math.cos(want - rot)) * (1 - Math.exp(-14 * dt));
    const R = w / 2, c = Math.cos(rot), s = Math.sin(rot);
    const at = (x, z) => { const dx = (x - state.x) * scale, dz = (z - state.z) * scale; return [R + dx * c - dz * s, R + dx * s + dz * c]; };
    ctx.clearRect(0, 0, w, hgt);
    ctx.save();
    ctx.translate(R, R);
    ctx.rotate(rot);
    ctx.drawImage(cache, (centre.x - state.x) * scale - px / 2, (centre.z - state.z) * scale - px / 2, px, px);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${w > 130 ? 12 : 10.5}px ${FONT}`;
    for (const n of names) {
      const [x, y] = at(n.x, n.z);
      if (Math.hypot(x - R, y - R) > R + 20) continue;
      // Names run along their block and flip rather than hang upside down.
      let a = n.angle + rot;
      if (Math.cos(a) < 0) a += Math.PI;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = n.back; ctx.strokeText(n.text, 0, 0.5);
      ctx.fillStyle = n.ink; ctx.fillText(n.text, 0, 0.5);
      ctx.restore();
    }
    for (const l of data.landmarks) {
      const [x, y] = at(l.x, l.z);
      if (!found.has(l.id) && l.id !== waypoint?.id && Math.hypot(x - R, y - R) < R - 4) { ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); }
    }
    if (waypoint) {
      const [x, y] = at(waypoint.x, waypoint.z), d = Math.hypot(x - R, y - R), out = d > R - 11, k = out ? (R - 11) / d : 1;
      const wx = R + (x - R) * k, wy = R + (y - R) * k;
      if (out) arrow(ctx, wx, wy, Math.atan2(x - R, R - y), 8);
      else plate(ctx, waypoint.id, wx, wy, 6, { hot: true });
    }
    north(ctx, R + (R - 16) * s, R - (R - 16) * c, rot, 8);
    arrow(ctx, R, R, rot - state.heading, 9);
  };
}

/**
 * The full map. Two drawings share one camera: Campus, leaning, and Neighbourhood, flat. While anything moves, finished
 * pictures are carried along by a transform; they are repainted sharp once the camera rests.
 */
export function createFullMap({ data, content, state, found, name, drawings, heightAt, travel, getWaypoint, setWaypoint }) {
  const canvas = h('canvas', {
    class: 'map-canvas', tabIndex: 0, role: 'application',
    'aria-label': 'Campus map. Arrow keys pan, plus and minus zoom. Use the landmark list to choose a place.',
  });
  const spots = data.landmarks.map(l => ({ ...l, y: heightAt(l.x, l.z), ko: content.landmarks?.[l.id]?.nameKo }));
  const onSheet = l => { const [x, y] = project(UNIT, l.x, l.z); return x > SHEET.x0 && x < SHEET.x1 && y > SHEET.y0 && y < SHEET.y1; };
  const pictures = {};
  let v = null, level = 'campus', blend = 0, tween = null, spin = null; // blend: 0 campus, 1 neighbourhood
  let chosen = null, hot = null, sides = {}, frame = 0, moving = 0, blocked = [], hits = [];

  // ---- Camera ----
  const size = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const least = where => { const { w, h: hgt } = size(); return where === 'campus' ? Math.max(w / (SHEET.x1 - SHEET.x0), hgt / (SHEET.y1 - SHEET.y0)) : Math.max(w / 2560, Math.min(w / 1750, hgt / 1500)); };
  const most = { campus: 16, land: 3 };
  /** Neighbourhood limits; a view wider than the sheet is centred on it. */
  const within = (c, half) => (half > 1290 ? -400 : clamp(c, -1690 + half, 890 - half));
  /** Keep the paper's edge out of sight. */
  function hold(view, where = level) {
    const scale = clamp(view.scale, least(where), most[where]), hw = view.w / 2 / scale, hh = view.h / 2 / scale;
    if (where === 'land') return { ...view, scale, cx: within(view.cx, hw), cz: within(view.cz, hh) };
    const [x, y] = project(UNIT, view.cx, view.cz);
    const [cx, cz] = unproject(UNIT, clamp(x, SHEET.x0 + hw, SHEET.x1 - hw), clamp(y, SHEET.y0 + hh, SHEET.y1 - hh));
    return { ...view, scale, cx, cz };
  }
  function home(where) {
    const { w, h: hgt } = size();
    // The school and N Seoul Tower with their icons need 1500 m of height; a phone on its side keeps the school.
    if (where === 'land') return hold({ w, h: hgt, ...PLAN, cx: -560, cz: hgt / least('land') < 1500 ? -420 : -590, scale: least('land') }, where);
    // A narrow screen frames the buildings; a wide one takes in the field as well.
    return hold(w > hgt * 1.1
      ? { w, h: hgt, ...CAMPUS_CAMERA, cx: 6, cz: -52, scale: Math.min(w / 330, hgt / 190) }
      : { w, h: hgt, ...CAMPUS_CAMERA, cx: 8, cz: 12, scale: w / 200 }, where);
  }
  function go(to, where = level, ms = 420) {
    spin = null;
    to = hold(to, where);
    const from = blend, target = where === 'land' ? 1 : 0, changed = where !== level;
    level = where;
    if (changed) onLevel();
    if (calm.matches || !v) {
      v = to; blend = target; tween = null;
      if (v && calm.matches) canvas.animate([{ opacity: 0.35 }, { opacity: 1 }], 150);
    } else tween = { from: v, to, blend: [from, target], start: performance.now(), ms };
    wake();
  }
  const switchTo = where => { if (where !== level) go(home(where), where, 760); };
  function zoom(factor, x = v.w / 2, y = v.h / 2, ms = 0) {
    const base = tween?.to ?? v, next = base.scale * factor;
    if (factor < 1 && level === 'campus' && base.scale <= least('campus') * 1.01) return switchTo('land');
    if (factor > 1 && level === 'land' && next > most.land) {
      const [gx, gz] = unproject(v, x, y);
      if (onSheet({ x: gx, z: gz })) return go({ ...home('campus'), cx: gx, cz: gz }, 'campus', 760);
    }
    const to = zoomAt(base, x, y, factor, least(level), most[level]);
    if (ms) go(to, level, ms); else { tween = null; v = hold(to); wake(); }
  }
  function flyTo(l) {
    const where = onSheet(l) ? 'campus' : 'land', { w, h: hgt } = size(), base = home(where);
    const to = { ...base, scale: where === 'campus' ? Math.max(level === 'campus' ? v.scale : 0, base.scale * 1.35) : 0.9 };
    // Leave the lower part of the view to the card.
    const [dx, dy] = [w / 2, hgt * 0.4], lift = project({ ...to, cx: l.x, cz: l.z }, l.x, l.z, l.y)[1] - hgt / 2;
    go(pin(to, l.x, l.z, dx, dy - (where === 'campus' ? lift : 0)), where, where === level ? 420 : 760);
  }

  // ---- Pictures ----
  function picture(where, view) {
    const M = MARGIN, dpr = Math.min(devicePixelRatio, 2), p = (pictures[where] ??= { canvas: document.createElement('canvas') });
    const pv = { ...view, w: Math.round(view.w * M), h: Math.round(view.h * M) };
    p.canvas.width = pv.w * dpr;
    p.canvas.height = pv.h * dpr;
    p.view = pv;
    const ctx = p.canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, pv.w, pv.h);
    if (where === 'campus') paintCampus(ctx, pv, drawings.campus); else paintLand(ctx, pv, drawings.land);
    return p;
  }
  const same = (a, b) => a && ['cx', 'cz', 'scale', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < 1e-3);
  function covers(p, view) {
    if (!p) return false;
    const r = view.scale / p.view.scale;
    if (r > 2.5 || r < 0.6) return false;
    return [[0, 0], [view.w, 0], [view.w, view.h], [0, view.h]].every(([x, y]) => { const [a, b] = project(p.view, ...unproject(view, x, y)); return a >= -1 && b >= -1 && a <= p.view.w + 1 && b <= p.view.h + 1; });
  }
  function base(ctx, where, alpha) {
    let p = pictures[where];
    const goal = tween?.to ?? v, still = !tween && !spin && performance.now() - moving > 110;
    const wanted = { ...goal, w: Math.round(goal.w * MARGIN), h: Math.round(goal.h * MARGIN) };
    // During a level change paint each drawing once, for the end of the move it belongs to.
    if (tween && tween.blend[0] !== tween.blend[1]) { if (!p || (where === level && !same(p.view, wanted))) p = picture(where, where === level ? tween.to : home(where)); }
    else if (still ? !same(p?.view, wanted) : !covers(p, v)) p = picture(where, v);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.transform(...carry(p.view, v));
    ctx.imageSmoothingQuality = still ? 'high' : 'low';
    ctx.drawImage(p.canvas, 0, 0, p.view.w, p.view.h);
    ctx.restore();
  }

  // ---- Painting ----
  function overlay(ctx, w, hgt) {
    const at = l => project(v, l.x, l.z, l.y), way = getWaypoint();
    const boxes = [...blocked];
    let me = null;
    if (state.mode !== 'title') {
      const y = heightAt(state.x, state.z), a = project(v, state.x, state.z, y), b = project(v, state.x - Math.sin(state.heading) * 5, state.z - Math.cos(state.heading) * 5, y);
      me = [...a, Math.atan2(b[0] - a[0], a[1] - b[1])];
      boxes.push([a[0] - 11, a[1] - 11, a[0] + 11, a[1] + 11]);
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `600 17px ${FONT}`;
    const weight = l => (l.id === chosen ? 4 : 0) + (l.id === hot ? 2 : 0) + (l.id === way?.id ? 1 : 0);
    const items = spots.map(l => { const [x, y] = at(l); return { id: l.id, l, x, y: y - 10, r: l.id === chosen ? 17 : 13, w: ctx.measureText(name(l.id)).width + 6, h: 20 }; })
      .filter(i => i.x > -20 && i.y > -20 && i.x < w + 20 && i.y < hgt + 20).sort((a, b) => weight(b.l) - weight(a.l));
    sides = placeLabels(items, w, hgt, sides, boxes);
    for (const i of items) for (const b of [sides[i.id].icon && [i.x - i.r, i.y - i.r, i.x + i.r, i.y + i.r], sides[i.id].label]) if (b) boxes.push(b);
    if (blend > 0.6) places(ctx, w, hgt, boxes, (blend - 0.6) / 0.4);
    hits = [];
    for (const i of [...items].reverse()) {
      const p = sides[i.id];
      if (!p.icon) continue;
      hits.push([i.id, i.x, i.y]);
      if (i.id === way?.id) { ctx.beginPath(); ctx.arc(i.x, i.y, i.r + 6, 0, 7); ctx.strokeStyle = '#BA0C2F'; ctx.lineWidth = 3; ctx.stroke(); }
      plate(ctx, i.id, i.x, i.y, p.icon === 'dot' ? 5 : i.r, { found: found.has(i.id), hot: i.id === chosen || i.id === hot });
    }
    ctx.font = `600 17px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const i of items) if (sides[i.id].label) halo(ctx, name(i.id), sides[i.id].label[0] + 3, sides[i.id].label[1] + 11);
    if (me) arrow(ctx, ...me, 11);
    // Where north lies on the leaning sheet.
    const [ox, oy] = project(v, v.cx, v.cz), [nx, ny] = project(v, v.cx, v.cz - 100);
    north(ctx, w - 34, 36, Math.atan2(nx - ox, oy - ny), 16);
  }
  function places(ctx, w, hgt, boxes, alpha) {
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.textAlign = 'center';
    const free = b => b[0] > 4 && b[1] > 4 && b[2] < w - 4 && b[3] < hgt - 4 && !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    for (const p of PLACES) {
      const [x, y] = project(v, p.x, p.z);
      ctx.font = `600 ${p.size}px ${FONT}`;
      const tw = ctx.measureText(p.name).width / 2 + 4, box = [x - tw, y - p.size / 2 - 2, x + tw, y + p.size + 6];
      if (!free(box)) continue;
      boxes.push(box);
      halo(ctx, p.name, x, y, '#5A4A2E');
      ctx.font = `500 ${p.size * 0.72}px ${FONT}`;
      halo(ctx, p.ko, x, y + p.size * 0.86, '#5A4A2E');
    }
    ctx.font = `600 15px ${FONT}`;
    for (const s of drawings.land.streets) {
      const text = `${s.name}  ${s.ko}`, tw = ctx.measureText(text).width, [x, y] = project(v, s.x, s.z);
      if (s.len * v.scale < tw * 0.55) continue;
      let a = Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
      if (Math.cos(a) < 0) a += Math.PI;
      const bw = (Math.abs(Math.cos(a)) * tw + Math.abs(Math.sin(a)) * 18) / 2, bh = (Math.abs(Math.sin(a)) * tw + Math.abs(Math.cos(a)) * 18) / 2, box = [x - bw, y - bh, x + bw, y + bh];
      if (!free(box)) continue;
      boxes.push(box);
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); halo(ctx, text, 0, 1, '#4A4031'); ctx.restore();
    }
    ctx.restore();
  }
  function paint(now) {
    frame = 0;
    const { ctx, w, h: hgt } = fit(canvas);
    if (!w || !canvas.isConnected) return;
    if (!v) v = home(level);
    if (v.w !== w || v.h !== hgt) { v = hold({ ...v, w, h: hgt }); measure(); }
    if (tween) {
      const t = clamp((now - tween.start) / tween.ms, 0, 1), e = easeInOut(t);
      v = { ...mixView(tween.from, tween.to, e), w, h: hgt };
      blend = tween.blend[0] + (tween.blend[1] - tween.blend[0]) * e;
      if (t === 1) { v = { ...tween.to, w, h: hgt }; tween = null; moving = 0; }
    } else if (spin) {
      const dt = Math.min(now - spin.at, 40);
      spin = { x: spin.x * Math.exp(-dt * 0.0055), y: spin.y * Math.exp(-dt * 0.0055), at: now };
      drag(spin.x * dt, spin.y * dt);
      if (Math.hypot(spin.x, spin.y) < 0.02) spin = null;
    }
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, w, hgt);
    const alpha = 1 - clamp((blend - 0.3) / 0.45, 0, 1);
    if (alpha < 1) base(ctx, 'land', 1);
    if (alpha > 0) base(ctx, 'campus', alpha);
    overlay(ctx, w, hgt);
    const bar = scaleBar(v.scale);
    ruler.style.width = `${bar.px}px`;
    ruler.textContent = formatDistance(bar.metres);
    if (tween || spin || now - moving < 140) wake();
  }
  function wake() { if (!frame) frame = requestAnimationFrame(paint); }
  function drag(dx, dy) {
    const [x, z] = unproject(v, v.w / 2 - dx, v.h / 2 - dy);
    v = hold({ ...v, cx: x, cz: z });
    moving = performance.now();
  }

  // ---- Fingers, mouse, keys ----
  const pointers = new Map();
  let moved = 0, trail = [], lastTap = null;
  const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const nearest = ([x, y], reach) => hits.reduce((best, [id, a, b]) => { const d = Math.hypot(a - x, b - y); return d < best[1] ? [id, d] : best; }, [null, reach])[0];
  canvas.addEventListener('pointerdown', e => {
    if (!pointers.size) moved = 0;
    tween = blend === 0 || blend === 1 ? null : tween;
    spin = null;
    trail = [];
    pointers.set(e.pointerId, pos(e));
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    const p = pos(e), prev = pointers.get(e.pointerId);
    if (!prev) {
      const id = nearest(p, 18);
      canvas.style.cursor = id ? 'pointer' : '';
      if (id !== hot) { hot = id; wake(); }
      return;
    }
    if (tween) return void pointers.set(e.pointerId, p);
    const other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    moved += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    pointers.set(e.pointerId, p);
    if (other) {
      const d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      moved = 99;
      drag((p[0] - prev[0]) / 2, (p[1] - prev[1]) / 2);
      if (d0 > 0) zoom(d1 / d0, (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
    } else {
      drag(p[0] - prev[0], p[1] - prev[1]);
      trail = [...trail.filter(q => e.timeStamp - q[2] < 90), [...p, e.timeStamp]];
    }
    moving = performance.now();
    wake();
  });
  canvas.addEventListener('pointerup', e => {
    const p = pos(e);
    if (!pointers.delete(e.pointerId) || pointers.size) { trail = []; return; }
    if (moved > 6) {
      const [a, b] = [trail[0], trail.at(-1)], dt = b && b[2] - a[2];
      if (dt > 10 && e.timeStamp - b[2] < 60 && !calm.matches) { spin = { x: (b[0] - a[0]) / dt, y: (b[1] - a[1]) / dt, at: performance.now() }; wake(); }
      return;
    }
    if (lastTap && e.timeStamp - lastTap[2] < 320 && Math.hypot(p[0] - lastTap[0], p[1] - lastTap[1]) < 26) { lastTap = null; return zoom(2, ...p, 260); }
    lastTap = [...p, e.timeStamp];
    choose(nearest(p, e.pointerType === 'touch' ? 26 : 18));
  });
  canvas.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); trail = []; });
  canvas.addEventListener('wheel', e => { e.preventDefault(); if (!tween || tween.blend[0] === tween.blend[1]) { moving = performance.now(); zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), ...pos(e)); } }, { passive: false });
  canvas.addEventListener('keydown', e => {
    const step = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (step) {
      const from = tween && tween.blend[0] === tween.blend[1] ? tween.to : v, [x, z] = unproject(from, v.w / 2 - step[0] * 90, v.h / 2 - step[1] * 90);
      go({ ...from, cx: x, cz: z }, level, 200);
    } else if (e.key === '+' || e.key === '=') zoom(1.5, undefined, undefined, 200);
    else if (e.key === '-') zoom(1 / 1.5, undefined, undefined, 200);
    else return;
    e.preventDefault();
  });

  // ---- Controls around the drawing ----
  const button = (label, onclick, props = {}) => h('button', { type: 'button', class: 'btn', onclick, ...props }, label);
  const levels = { campus: button('Campus', () => switchTo('campus')), land: button('Neighbourhood', () => switchTo('land')) };
  function onLevel() { for (const [k, b] of Object.entries(levels)) b.setAttribute('aria-pressed', String(k === level)); }
  onLevel();
  const ruler = h('span', { class: 'ruler' });
  const swatch = (cls, text) => h('li', {}, h('i', { class: cls }), text);
  const legend = h('details', { class: 'legend', ontoggle: () => measure() }, h('summary', {}, 'Key'), h('ul', {},
    swatch('k-new', 'Not visited yet'), swatch('k-found', 'Visited'), swatch('k-way', 'Your waypoint'), swatch('k-me', 'You'),
    swatch('k-line', '10 m contour'), swatch('k-path', 'Footpath'), swatch('k-main', 'Main road'), swatch('k-wood', 'Woods')));
  const card = h('section', { class: 'place-card', hidden: true, ontransitionend: e => e.target === card && measure(), 'aria-label': 'Chosen place' });
  const tools = [h('div', { class: 'map-levels', role: 'group', 'aria-label': 'Map level' }, levels.campus, levels.land),
    h('div', { class: 'map-tools' }, button('+', () => zoom(1.5, undefined, undefined, 220), { 'aria-label': 'Zoom in' }), button('−', () => zoom(1 / 1.5, undefined, undefined, 220), { 'aria-label': 'Zoom out' })), legend, card];
  function measure() {
    // The panel may still be growing out of the minimap, so undo its scale.
    const o = canvas.getBoundingClientRect(), { w, h: hgt } = size(), k = w / o.width || 1;
    blocked = tools.map(t => t.getBoundingClientRect()).filter(r => r.width).map(r => [(r.left - o.left) * k - 4, (r.top - o.top) * k - 4, (r.right - o.left) * k + 4, (r.bottom - o.top) * k + 4]);
    blocked.push([w - 58, 8, w, 60], [w - 172, hgt - 64, w, hgt]); // north arrow; scale bar and credit
    wake();
  }
  const origin = () => (state.mode === 'title' ? spots.find(l => l.id === 'main-gate') : state);
  const away = l => Math.hypot(l.x - origin().x, l.z - origin().z);
  function choose(id, { fly = false, focus = false } = {}) {
    chosen = id;
    card.hidden = !id;
    if (id) {
      const l = spots.find(s => s.id === id), c = content.landmarks?.[id] ?? {}, set = getWaypoint()?.id === id, d = away(l);
      const travelButton = button('Travel', () => travel(id), { class: 'btn red' });
      card.replaceChildren(
        h('div', { class: 'place-head' }, icon(id), h('h3', {}, `${name(id)} `, c.nameKo && h('span', { class: 'ko', lang: 'ko' }, c.nameKo)),
          h('button', { type: 'button', class: 'x', 'aria-label': 'Close card', onclick: () => { choose(null); canvas.focus(); } }, '×')),
        h('p', { class: 'far' }, `${formatDistance(d)}${state.mode === 'title' ? ' from the main gate' : ''}, ${walkingTime(d)}`),
        c.blurb && h('p', { class: 'blurb' }, c.blurb),
        h('div', { class: 'actions' }, travelButton, button(set ? 'Clear waypoint' : 'Set waypoint', () => {
          setWaypoint(set ? null : l);
          choose(id, { focus: true });
        }, { 'data-way': '' })));
      if (focus) card.querySelector('[data-way]').focus(); else if (fly === 'keys') travelButton.focus();
      if (fly) flyTo(l);
    }
    for (const li of list.children) li.firstChild?.setAttribute('aria-current', String(li.dataset.id === id));
    requestAnimationFrame(measure);
    wake();
  }
  const list = h('ul', { class: 'travel' });
  const search = h('input', { type: 'search', placeholder: 'Search places', 'aria-label': 'Search places', autocomplete: 'off', oninput: () => fill() });
  function fill() {
    const shown = spots.filter(l => matches(search.value, name(l.id), l.ko));
    list.replaceChildren(...shown.map(l => h('li', { 'data-id': l.id }, h('button', {
      type: 'button', class: 'menu-row', 'aria-current': String(l.id === chosen), onclick: e => choose(l.id, { fly: e.detail ? true : 'keys' }),
      onmouseenter: () => { hot = l.id; wake(); }, onmouseleave: () => { hot = null; wake(); },
    }, icon(l.id), h('span', {}, name(l.id)), h('small', {}, found.has(l.id) ? 'visited' : formatDistance(away(l)))))));
    if (!shown.length) list.append(h('li', { class: 'none' }, 'No place by that name.'));
  }

  const view = h('div', { class: 'map-view' }, canvas, ...tools, h('div', { class: 'ruler-box', 'aria-hidden': 'true' }, ruler));
  new ResizeObserver(() => { wake(); if (canvas.clientWidth) requestAnimationFrame(measure); }).observe(canvas);
  document.fonts?.ready.then(wake);
  return {
    canvas, view, side: h('div', { class: 'map-side' }, search, list),
    /** Called each time the panel opens. */
    open() {
      level = state.mode === 'title' || onSheet(state) ? 'campus' : 'land';
      blend = level === 'land' ? 1 : 0;
      onLevel();
      v = tween = spin = null;
      search.value = '';
      choose(null);
      fill();
      wake();
    },
  };
}
