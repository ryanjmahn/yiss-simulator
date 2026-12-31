const typing = t => t?.closest?.('input, textarea, select, [contenteditable]');
const GAME_KEYS = /^(Key[WASDEFHR]|Arrow\w+|Space|Shift(Left|Right))$/;

// Keyboard, mouse, drag, wheel and pointer lock. active() says whether the game wants input.
export function createInput({ canvas, active, onGesture, onLock }) {
  const keys = new Set(), pressed = new Set();
  const touch = { x: 0, y: 0, jump: false, run: false, use: false };
  let dx = 0, dy = 0, hx = 0, hy = 0, wheel = 0, drag = null, button = false, locked = false;
  const clear = () => {
    keys.clear(); pressed.clear();
    Object.assign(touch, { x: 0, y: 0, jump: false, run: false, use: false });
    dx = dy = hx = hy = wheel = 0; drag = null; button = false;
  };
  canvas.style.touchAction = 'none';

  addEventListener('keydown', e => {
    onGesture();
    if (!active() || typing(e.target)) return;
    // Command swallows later keyups on macOS, so held keys would stick.
    if (e.metaKey || e.ctrlKey || e.altKey) return keys.clear();
    if (!GAME_KEYS.test(e.code)) return;
    e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => document.hidden && clear());

  const lock = () => {
    if (matchMedia('(pointer: coarse)').matches) return; // a captured pointer would take every tap away from the buttons
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* dragging still looks around */ }
  };
  canvas.addEventListener('pointerdown', e => {
    onGesture();
    if (!active()) return;
    drag ??= e.pointerId;
    if (e.pointerType === 'mouse') { button = true; if (!locked) lock(); }
  });
  let lastX = 0, lastY = 0;
  addEventListener('pointerdown', e => { onGesture(); lastX = e.clientX; lastY = e.clientY; }, true);
  addEventListener('pointermove', e => {
    if (!active()) return;
    if (locked) { dx += e.movementX; dy += e.movementY; }
    else if (drag === e.pointerId) { dx += e.clientX - lastX; dy += e.clientY - lastY; }
    else if (drag === null) { hx += e.clientX - lastX; hy += e.clientY - lastY; }
    if (drag === null || drag === e.pointerId) { lastX = e.clientX; lastY = e.clientY; }
  });
  const up = e => { if (e.pointerId === drag) drag = null; if (e.pointerType === 'mouse') button = false; };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { if (active()) { e.preventDefault(); wheel += e.deltaY; } }, { passive: false });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) clear();
    onLock(locked);
  });
  document.addEventListener('pointerlockerror', () => {});

  const down = codes => { for (const c of codes) if (keys.has(c)) return true; return false; };
  const axis = (neg, pos) => +down(pos) - +down(neg), seen = { dx: 0, dy: 0, hx: 0, hy: 0, wheel: 0 };
  return {
    clear, lock, down, axis,
    unlock() { if (locked) document.exitPointerLock(); },
    setTouch(v) {
      if (!active()) return;
      if (v.use && !touch.use) pressed.add('KeyE');
      if (v.jump && !touch.jump) pressed.add('Space');
      Object.assign(touch, v);
    },
    touch,
    charging: () => button || keys.has('Space') || touch.use || touch.jump,
    hit(code) { return pressed.delete(code); },
    // hx, hy: free mouse movement while unlocked, used only for aiming.
    look() { seen.dx = dx; seen.dy = dy; seen.hx = hx; seen.hy = hy; seen.wheel = wheel; dx = dy = hx = hy = wheel = 0; return seen; },
    endFrame: () => pressed.clear(),
  };
}
