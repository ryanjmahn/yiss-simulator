import { calm } from './dom.js';
import { clamp } from './util.js';

const TONES = ['#002F6C', '#0A3A7A', '#022A60', '#063473'];

function plate(ctx, x, y, w, h) {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
}

/** The boot wall: laced plates that rise row by row, bottom to top, with real progress. */
export function createWall(canvas) {
  const ctx = canvas.getContext('2d');
  let target = 0, shown = 0, raf = 0, last = 0, resolveFull;
  const full = new Promise(r => { resolveFull = r; });

  function draw() {
    const dpr = Math.min(devicePixelRatio, 2), W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#00224F';
    ctx.fillRect(0, 0, W, H);

    const w = clamp(W / 17, 46, 84), pitch = w * 0.86, ph = w * 1.7;
    const cols = Math.ceil(W / w) + 1, rows = Math.ceil(H / pitch) + 1;
    const spread = cols * 0.7, front = shown * (cols * rows + spread);
    // Lower rows overlap the feet of the rows above, so paint from the top down.
    for (let r = rows - 1; r >= 0; r--) {
      const y = H - (r + 1) * pitch;
      for (let c = 0; c < cols; c++) {
        const x = c * w - (r % 2 ? w / 2 : 0);
        const t = clamp((front - (r * cols + c)) / spread, 0, 1);
        if (t === 0) {
          plate(ctx, x + 1, y, w - 2, ph);
          ctx.fillStyle = '#00224F';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.06)';
          ctx.lineWidth = 1;
          ctx.stroke();
          continue;
        }
        const drop = (1 - t) ** 3 * pitch;
        plate(ctx, x + 1, y + drop, w - 2, ph);
        ctx.fillStyle = TONES[(r * 7 + c * 5 + ((r * c) % 3)) % TONES.length];
        ctx.fill();
        ctx.strokeStyle = `rgba(255,255,255,${0.2 + 0.5 * (1 - t)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Lacing is pulled tight only once a plate has seated.
        if (t > 0.6) {
          const len = w * 0.24 * ((t - 0.6) / 0.4);
          ctx.fillStyle = '#BA0C2F';
          for (const dx of [0.36, 0.56]) ctx.fillRect(x + w * dx, y + w * 0.28, w * 0.08, len);
        }
      }
    }
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    shown = calm.matches ? target : Math.min(target, shown + Math.max((target - shown) * 5, 0.12) * dt);
    draw();
    if (shown >= 1) resolveFull();
    raf = requestAnimationFrame(frame);
  }
  draw();
  raf = requestAnimationFrame(frame);

  return {
    full,
    set(p) { target = clamp(Math.max(target, p), 0, 1); },
    stop() { cancelAnimationFrame(raf); },
  };
}

/**
 * Travel wipe: rows of plates rise to cover the view, `midway` runs unseen, then the rows sink away again.
 * It sits in the top layer, above any open panel. Reduced motion gets a plain fade.
 */
export async function wipe(midway) {
  const canvas = document.createElement('canvas');
  canvas.className = 'wipe';
  canvas.popover = 'manual';
  canvas.setAttribute('aria-hidden', 'true');
  document.getElementById('ui').append(canvas);
  canvas.showPopover?.();
  const W = innerWidth, H = innerHeight, dpr = Math.min(devicePixelRatio, 1.5), ctx = canvas.getContext('2d');
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const w = clamp(W / 13, 54, 108), pitch = w * 0.86, ph = w * 1.8, cols = Math.ceil(W / w) + 1, rows = Math.ceil(H / pitch) + 1;
  const run = (ms, paint) => new Promise(done => {
    let start;
    const step = now => { start ??= now; const t = clamp((now - start) / ms, 0, 1); paint(t); if (t < 1) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  /** up: 0 bare, 1 covered. Each row starts a little after the one below it. */
  const plates = up => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (let r = rows - 1; r >= 0; r--) {
      const t = clamp(up * 1.9 - (r / rows) * 0.9, 0, 1), y = H - (r + 1) * pitch + (1 - t) ** 2 * (H * 0.4 + ph);
      if (!t) continue;
      for (let c = 0; c < cols; c++) {
        const x = c * w - (r % 2 ? w / 2 : 0);
        plate(ctx, x, y, w, ph + H * 0.4);
        ctx.fillStyle = TONES[(r * 7 + c * 5 + ((r * c) % 3)) % TONES.length];
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#BA0C2F';
        for (const dx of [0.36, 0.56]) ctx.fillRect(x + w * dx, y + w * 0.28, w * 0.08, w * 0.24);
      }
    }
  };
  const fade = up => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.globalAlpha = up; ctx.fillStyle = '#00224F'; ctx.fillRect(0, 0, canvas.width, canvas.height); };
  const paint = calm.matches ? fade : plates;
  try {
    await run(calm.matches ? 120 : 300, t => paint(1 - (1 - t) ** 2));
    await midway();
    // Two frames, so the scene is drawn at the new place before it is seen.
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    await run(calm.matches ? 150 : 340, t => paint(1 - t * t));
  } finally {
    canvas.remove();
  }
}
