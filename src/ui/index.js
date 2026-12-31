import '@fontsource/barlow-condensed/latin-400.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './style.css';
import { createWall, wipe } from './armour.js';
import { calm, h, store } from './dom.js';
import { createDrawings, createFullMap, createMinimap } from './map.js';
import { attribution, panels } from './panels.js';
import { arrived, bearing, bearingTo, clamp, cleanOutfit, cleanSettings, formatDistance, formatTime, seoulTime, turn } from './util.js';

const coarse = matchMedia('(pointer: coarse)');
const OUTFIT = { skin: '#EBC09C', hair: '#17171B', top: '#002F6C', guardian: false };

export function createUI({ root, bus }) {
  let phase = 'boot'; // boot | title | play
  let data, content, game, drawMinimap, api;
  let stack = []; // open panels, innermost last
  let near = null, room = '', viewing = null, wasLocked = false, usesLock = false, pausedAt = 0;
  let clock = 0, waypoint = null, travelling = false;
  const found = new Set();
  let settings = cleanSettings(store.get('settings'), { quality: coarse.matches ? 'low' : 'high', sensitivity: 1, sound: true, northUp: false });
  let outfit = cleanOutfit(store.get('outfit'), OUTFIT);

  // ---- Band: one element that is the boot readout first and the title menu after ----
  const wallCanvas = h('canvas', { class: 'wall', 'aria-hidden': 'true' });
  const percent = h('span', { class: 'percent' }, '0%');
  const step = h('span', { class: 'step' }, 'Starting');
  const readout = h('div', { class: 'readout', role: 'progressbar', 'aria-label': 'Loading', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, percent, step);
  const time = h('span', {});
  const menu = h('nav', { class: 'title-menu', 'aria-label': 'Main menu' });
  const card = h('aside', { class: 'card', hidden: true, 'aria-label': 'Landmark in view' });
  const lower = h('div', { class: 'band-main' }, readout);
  const band = h('header', { class: 'band' },
    h('div', { class: 'band-head' }, h('h1', {}, h('b', {}, 'YISS'), ' SIMULATOR'),
      h('div', { class: 'band-side' }, h('span', { class: 'coords' }, '37.5405 N  127.0007 E'), h('span', {}, 'Seoul ', time))),
    lower, h('p', { class: 'unofficial' }, 'Unofficial student project'));
  const title = h('div', { class: 'title' }, card, band);

  // ---- HUD ----
  const compass = h('canvas', { class: 'compass', 'aria-hidden': 'true' });
  const minimap = h('canvas', { class: 'minimap', 'aria-hidden': 'true' });
  const place = h('p', { class: 'place' });
  const count = h('p', { class: 'count' });
  const way = h('p', { class: 'way', hidden: true });
  const prompt = h('p', { class: 'prompt', role: 'status', hidden: true });
  const relook = h('p', { class: 'relook', hidden: true }, 'Click the view to look around');
  const toasts = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
  const missionName = h('h2', {}), missionLabel = h('p', {}), missionTime = h('span', { class: 'time' }), missionScore = h('span', {});
  const mission = h('section', { class: 'mission-hud', hidden: true, 'aria-label': 'Current mission' }, missionName, missionLabel,
    h('div', { class: 'mission-data' }, missionTime, missionScore,
      h('button', { type: 'button', onclick: () => { game.cancelMission(); mission.hidden = true; } }, 'Give up')));
  const hint = h('div', { class: 'hint', hidden: true });
  const hudButton = (label, k, name) => h('button', { type: 'button', onclick: () => open(name) }, label, h('kbd', {}, k));
  const pad = createPad(() => game);
  const fade = h('div', { class: 'fade', 'aria-hidden': 'true' });
  const hud = h('div', { class: 'hud', hidden: true },
    h('div', { class: 'where' }, minimap, h('div', { class: 'where-text' }, place, way, count)),
    compass, mission,
    h('div', { class: 'hud-buttons' }, hudButton('Map', 'M', 'map'), hudButton('Journal', 'J', 'journal'), hudButton('Menu', 'Esc', 'pause')),
    h('div', { class: 'low' }, hint, relook, prompt), pad.el);

  const heading = h('h2', { id: 'panel-title', tabIndex: -1 });
  const backButton = h('button', { type: 'button', class: 'btn', onclick: () => back() }, 'Back');
  const slot = h('div', { class: 'panel-body' });
  const dialog = h('dialog', { class: 'panel', 'aria-labelledby': 'panel-title' },
    h('div', { class: 'panel-head' }, heading, backButton), slot);
  const osm = attribution();

  root.append(wallCanvas, title, fade, hud, toasts, osm, dialog);
  document.body.classList.toggle('touch', coarse.matches);
  const wall = createWall(wallCanvas);
  const tickClock = () => { time.textContent = seoulTime(); };
  tickClock();

  // ---- Panels ----
  function render(focusHeading = true) {
    const [name, arg] = stack.at(-1);
    const p = panels[name](api, arg);
    heading.textContent = p.title;
    backButton.textContent = stack.length > 1 ? 'Back' : name === 'pause' ? 'Resume' : 'Close';
    dialog.className = `panel is-${name}${p.wide ? ' wide' : ''}${p.sheet ? ' sheet' : ''}${p.flush ? ' flush' : ''}`;
    slot.replaceChildren(p.body);
    slot.scrollTop = 0;
    if (!dialog.open) {
      dialog.style.setProperty('--from', name === 'map' ? fromMinimap() : '');
      dialog.showModal();
    } else if (!calm.matches) slot.animate([{ opacity: 0.2, transform: 'translateY(8px)' }, {}], { duration: 160, easing: 'ease-out' });
    p.ready?.();
    if (focusHeading) (p.focus ?? heading).focus({ preventScroll: true });
  }
  /** The map grows out of the minimap and shrinks back into it. */
  function fromMinimap() {
    const m = minimap.getBoundingClientRect();
    if (!m.width) return '';
    return `translate(${m.x + m.width / 2 - innerWidth / 2}px, ${m.y + m.height / 2 - innerHeight / 2}px) scale(.16)`;
  }
  function open(name, arg) {
    if (phase === 'boot' || travelling) return;
    const fresh = !stack.length;
    // From the pause menu a panel nests; anything else replaces what is open.
    stack = stack[0]?.[0] === 'pause' && name !== 'pause' && name !== 'result' ? [stack[0], [name, arg]] : [[name, arg]];
    pad.release();
    hint.hidden = true;
    if (fresh && phase === 'play' && game.state.mode !== 'paused') game.pause();
    render();
  }
  function shut() {
    stack = [];
    if (dialog.open) dialog.close(); // its content stays for the closing motion
    setTimeout(nextToast, 250);
    // Without this, Space would press the button that opened the panel instead of jumping.
    if (phase === 'play') document.activeElement?.blur();
  }
  function close() {
    shut();
    if (phase === 'play') game.resume();
  }
  function back() {
    if (stack.length > 1) { stack.pop(); render(); } else close();
  }
  /** Close whatever is open and make sure the player is walking. */
  function enter() {
    const wasTitle = phase === 'title';
    shut();
    if (wasTitle) game.start();
    else if (game.state.mode === 'paused') game.resume();
  }

  // ---- Screens ----
  function setPhase(next) {
    if (phase === next) return;
    phase = next;
    title.hidden = next !== 'title';
    hud.hidden = next !== 'play';
    if (next === 'title') { mission.hidden = true; prompt.hidden = true; pad.release(); }
    if (next === 'play') showHint();
  }
  function showHint() {
    if (store.get('hint')) return;
    store.set('hint', true);
    const touch = document.body.classList.contains('touch');
    hint.replaceChildren(h('p', {}, touch ? 'Left stick to walk. Drag the view to look around.' : 'W A S D to walk, mouse to look, Shift to run. M opens the map.'),
      // The mouse is captured on desktop, so only touch can press this.
      ...(touch ? [h('button', { type: 'button', onclick: () => { hint.hidden = true; } }, 'Got it')] : []));
    hint.hidden = false;
    setTimeout(() => { hint.hidden = true; }, 12000);
  }
  const name = id => content.landmarks?.[id]?.name ?? data.landmarks.find(l => l.id === id)?.name ?? id;

  function showCard(id) {
    viewing = id;
    card.hidden = !id;
    if (!id) return;
    const c = content.landmarks?.[id] ?? {};
    card.replaceChildren(h('p', { class: 'kicker' }, c.kicker || 'Now in view'),
      h('h2', {}, name(id), c.nameKo && h('span', { class: 'ko', lang: 'ko' }, c.nameKo)), c.blurb ? h('p', { class: 'blurb' }, c.blurb) : '');
  }
  function showCount() { count.textContent = `${found.size} of ${data.landmarks.length} found`; }
  // One message at a time. News from the game (`now`) is about this instant, so it goes ahead of the queue.
  const queue = [];
  let current = null;
  function toast(text, now = false) {
    if (current?.text === text || queue.includes(text)) return;
    if (now) { queue.unshift(text); current?.end(); } else queue.push(text);
    nextToast();
  }
  function nextToast() {
    if (current || !queue.length || stack.length) return;
    const text = queue.shift(), el = h('p', {}, text);
    const end = () => {
      clearTimeout(timer);
      el.classList.add('gone');
      setTimeout(() => { el.remove(); current = null; nextToast(); }, 180);
    };
    const timer = setTimeout(end, queue.length ? 1700 : 3000);
    current = { text, end };
    toasts.append(el);
  }
  function setWaypoint(l) {
    waypoint = l && { id: l.id, x: l.x, z: l.z };
    way.hidden = !l;
  }

  // ---- Bus ----
  bus.on('boot:progress', ({ p, label }) => {
    wall.set(p);
    const pct = Math.round(p * 100);
    percent.textContent = `${pct}%`;
    readout.setAttribute('aria-valuenow', pct);
    if (label) step.textContent = label;
  });
  bus.on('boot:error', ({ message }) => {
    root.classList.add('failed');
    lower.replaceChildren(h('div', { class: 'failure', role: 'alert' },
      h('div', {}, h('h2', {}, 'The campus did not load'), h('p', {}, message || 'Unknown error'), h('p', {}, 'Check your connection, then try again.')),
      h('button', { type: 'button', class: 'btn red big', onclick: () => location.reload() }, 'Try again')));
    lower.querySelector('button').focus();
  });
  bus.on('boot:done', async () => {
    wall.set(1);
    await Promise.race([wall.full, new Promise(r => setTimeout(r, 1500))]);
    const item = (label, go, cls = '') => h('button', { type: 'button', class: cls, onclick: go }, label);
    menu.append(item('Play', enter, 'btn red big'), ...['Missions', 'Journal', 'Customize', 'Settings', 'Controls', 'Credits']
      .map(label => item(label, () => open(label.toLowerCase()))));
    lower.replaceChildren(menu);
    phase = game.state.mode === 'title' ? 'boot' : 'title';
    setPhase(game.state.mode === 'title' ? 'title' : 'play');
    root.classList.add('opened');
    setTimeout(() => { wall.stop(); wallCanvas.remove(); }, calm.matches ? 0 : 1100);
  });

  bus.on('mode', ({ mode }) => {
    if (phase === 'boot') return;
    if (mode === 'title') { shut(); setPhase('title'); menu.firstChild?.focus({ preventScroll: true }); }
    if (mode === 'play') { if (stack.length) shut(); setPhase('play'); }
    // Our own pause releases the mouse without a pointerlock event.
    if (mode === 'paused') wasLocked = false;
    if (mode === 'paused' && !stack.length) { pausedAt = performance.now(); open('pause'); }
  });
  bus.on('pointerlock', ({ locked }) => {
    usesLock ||= locked;
    const lost = wasLocked && !locked;
    wasLocked = locked;
    if (lost && phase === 'play' && !stack.length) { pausedAt = performance.now(); open('pause'); }
  });
  bus.on('flyover', ({ id }) => { if (content) showCard(id); else viewing = id; });
  bus.on('near', ({ id }) => {
    near = id;
    place.textContent = room || (id ? name(id) : '');
    if (id && !room && !calm.matches) place.animate([{ opacity: 0, transform: 'translateY(6px)' }, {}], { duration: 220, easing: 'ease-out' });
  });
  // Rooms name themselves, and keep that name while the landmark around them is near.
  bus.on('room', ({ name: text }) => { near = null; room = text; place.textContent = text; });
  bus.on('fade', ({ on }) => fade.classList.toggle('on', on));
  bus.on('discover', ({ id }) => {
    if (found.has(id)) return;
    found.add(id);
    store.set('found', [...found]);
    showCount();
    toast(`Found ${name(id)}. It is in your journal now.`);
  });
  bus.on('prompt', ({ text }) => {
    // The game words prompts for a keyboard.
    if (text) prompt.textContent = document.body.classList.contains('touch') ? text.replace(/^E to /, 'Tap Use to ').replace(/ · H .*$/, '')
      .replace('Aim with the mouse. Hold to charge', 'Drag to aim. Hold Use to charge') : text;
    prompt.hidden = !text;
  });
  bus.on('toast', ({ text }) => { if (phase === 'play') toast(text, true); });
  bus.on('vehicle', ({ type }) => pad.vehicle(type));
  bus.on('mission:start', ({ id }) => {
    missionName.textContent = content.missions?.[id]?.title ?? id;
    missionLabel.textContent = missionTime.textContent = missionScore.textContent = '';
    mission.hidden = false;
    hint.hidden = true;
  });
  bus.on('mission:tick', ({ timeLeft, label, score }) => {
    missionLabel.textContent = label ?? '';
    missionTime.textContent = timeLeft == null ? '' : formatTime(timeLeft);
    missionTime.classList.toggle('late', timeLeft != null && timeLeft <= 10);
    missionScore.textContent = score == null ? '' : `Score ${score}`;
  });
  bus.on('mission:end', detail => {
    mission.hidden = true;
    if (!detail.cancelled && phase === 'play') open('result', detail);
  });

  // ---- Keys ----
  addEventListener('keydown', e => {
    if (phase === 'boot' || travelling || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const top = stack.at(-1)?.[0];
    if (e.key === 'Escape') {
      e.preventDefault();
      // The Esc that released the mouse may also arrive here; it must not close the menu it opened.
      if (performance.now() - pausedAt < 300) return;
      if (stack.length) back(); else if (phase === 'play') open('pause');
      return;
    }
    const wanted = { KeyM: 'map', KeyJ: 'journal' }[e.code];
    if (!wanted || e.target.matches?.('input[type=search]')) return;
    e.preventDefault();
    if (top === wanted) back(); else open(wanted);
  }, true);
  // The game listens on window; keys pressed inside a panel are not for walking.
  dialog.addEventListener('keydown', e => e.stopPropagation());
  dialog.addEventListener('cancel', e => { e.preventDefault(); back(); });
  // Android can force a dialog shut without asking. The event is late, so the next panel may be open by now.
  dialog.addEventListener('close', () => { if (stack.length && !dialog.open) close(); });
  coarse.addEventListener('change', () => document.body.classList.toggle('touch', coarse.matches));
  addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

  return {
    ready(parts) {
      ({ data, content, game } = parts);
      const saved = store.get('found');
      if (Array.isArray(saved)) for (const l of data.landmarks) if (saved.includes(l.id)) found.add(l.id);
      const drawings = createDrawings(data, parts.world.heightAt);
      drawMinimap = createMinimap(minimap, data, drawings);
      api = {
        data, content, found, name, open, back, close,
        touch: () => document.body.classList.contains('touch'),
        get settings() { return settings; },
        get outfit() { return outfit; },
        saveSettings(next) {
          settings = cleanSettings(next, settings);
          store.set('settings', settings);
          emitSettings();
        },
        setOutfit(next) { outfit = next; store.set('outfit', next); game.setOutfit(next); },
        mission(id) {
          shut();
          game.startMission(id); // starts or resumes the game itself
        },
        quit() { shut(); game.quit(); },
      };
      const travel = async id => {
        if (travelling) return;
        travelling = true;
        try { await wipe(() => { enter(); game.teleport(id); }); } finally { travelling = false; }
      };
      api.map = createFullMap({ data, content, state: game.state, found, name, drawings, heightAt: parts.world.heightAt, travel, setWaypoint, getWaypoint: () => waypoint });
      // Draw the maps ahead of time, once the title is up and the browser has a moment.
      const idle = window.requestIdleCallback ?? (fn => setTimeout(fn, 200));
      bus.on('boot:done', () => setTimeout(() => idle(() => { drawings.land; idle(() => drawings.campus); }), 1600));
      const emitSettings = () => {
        const { quality, sensitivity, sound } = settings;
        bus.emit('settings', { quality, sensitivity, sound });
      };
      showCount();
      showCard(viewing);
      game.setOutfit(outfit);
      emitSettings();
    },
    update(dt) {
      if ((clock += dt) > 1) { clock = 0; tickClock(); }
      if (phase !== 'play') return;
      relook.hidden = !usesLock || wasLocked || stack.length > 0 || document.body.classList.contains('touch');
      if (waypoint && !stack.length) {
        const text = `${name(waypoint.id)} ${formatDistance(Math.hypot(waypoint.x - game.state.x, waypoint.z - game.state.z))}`;
        if (way.textContent !== text) way.textContent = text;
        if (arrived(waypoint, game.state, near)) { toast(`You have reached ${name(waypoint.id)}.`); setWaypoint(null); }
      }
      if (stack.length) return;
      drawCompass(compass, game.state, data.landmarks, found, waypoint);
      drawMinimap(game.state, dt, { northUp: settings.northUp, found, waypoint });
    },
  };
}

const POINTS = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };

function drawCompass(canvas, state, landmarks, found, waypoint) {
  const w = canvas.clientWidth, hgt = canvas.clientHeight, dpr = Math.min(devicePixelRatio, 2);
  if (!w) return;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr); }
  const ctx = canvas.getContext('2d'), facing = bearing(state.heading), px = w / 150;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, hgt);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) {
    const off = turn(facing, d);
    if (Math.abs(off) > 72) continue;
    const x = w / 2 + off * px;
    ctx.globalAlpha = 1 - (Math.abs(off) / 78) ** 3;
    ctx.fillStyle = '#fff';
    if (POINTS[d]) {
      ctx.font = `${d % 90 ? 500 : 700} ${d % 90 ? 15 : 20}px "Barlow Condensed", sans-serif`;
      ctx.fillText(POINTS[d], x, 15);
    } else ctx.fillRect(x - 0.75, 11, 1.5, 8);
  }
  // A small plate for each landmark close enough to walk to that has not been found.
  for (const l of landmarks) {
    if (found.has(l.id) || Math.hypot(l.x - state.x, l.z - state.z) > 450) continue;
    const off = turn(facing, bearingTo(state.x, state.z, l.x, l.z));
    if (Math.abs(off) > 72) continue;
    const x = w / 2 + off * px;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, hgt - 7, 3.5, Math.PI, 0);
    ctx.lineTo(x + 3.5, hgt - 3);
    ctx.lineTo(x - 3.5, hgt - 3);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (waypoint) {
    // Held at the end of the strip when it lies behind you.
    const x = w / 2 + clamp(turn(facing, bearingTo(state.x, state.z, waypoint.x, waypoint.z)), -72, 72) * px;
    ctx.beginPath();
    ctx.arc(x, hgt - 10, 6, Math.PI, 0);
    ctx.lineTo(x + 6, hgt - 3);
    ctx.lineTo(x - 6, hgt - 3);
    ctx.closePath();
    ctx.fillStyle = '#BA0C2F'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(w / 2 - 1.5, 0, 3, 6);
}

/** Touch stick and buttons. Up on the stick is y = 1. */
function createPad(getGame) {
  const input = { x: 0, y: 0, jump: false, run: false, use: false };
  const send = () => getGame()?.setInput({ ...input });
  const knob = h('span', {});
  const stick = h('div', { class: 'stick', 'aria-hidden': 'true' }, knob);
  let finger = null;
  const move = e => {
    if (e.pointerId !== finger) return;
    const r = stick.getBoundingClientRect(), R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.7), y = (e.clientY - r.top - R) / (R * 0.7);
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
    // Small resting zone so a still thumb does not drift.
    input.x = len < 0.15 ? 0 : x;
    input.y = len < 0.15 ? 0 : -y;
    send();
  };
  const drop = () => { finger = null; knob.style.transform = ''; input.x = input.y = 0; send(); };
  stick.addEventListener('pointerdown', e => { finger = e.pointerId; stick.setPointerCapture(finger); move(e); });
  stick.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, e => { if (e.pointerId === finger) drop(); });

  const hold = (label, field) => {
    const b = h('button', { type: 'button' }, label);
    const set = v => e => { e.preventDefault(); input[field] = v; send(); };
    b.addEventListener('pointerdown', set(true));
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, set(false));
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  };
  const run = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
    input.run = !input.run;
    run.setAttribute('aria-pressed', String(input.run));
    send();
  } }, 'Run');
  const jump = hold('Jump', 'jump');
  return {
    el: h('div', { class: 'pad' }, stick, h('div', { class: 'pad-buttons' }, run, hold('Use', 'use'), jump)),
    vehicle(type) { jump.hidden = run.hidden = Boolean(type); },
    release() { input.jump = input.use = false; if (getGame()) drop(); },
  };
}
