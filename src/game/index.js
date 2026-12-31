import * as THREE from 'three';
import { createAudio } from './audio.js';
import { calm, createCamera, createFlyover } from './camera.js';
import { createCharacter } from './character.js';
import { createBursts } from './effects.js';
import { createInput } from './input.js';
import { createRun } from './missions.js';
import { DOOR, createVehicle } from './vehicle.js';
import { REACH as DOOR_REACH } from '../world/interior/plan.js';
import { BUS_MAX, angleDiff, clamp, damp, headingTo, pushOutOfBox, safeSpot, stepPlayer } from './logic.js';

const STORE = 'yiss:found';
const REACH = { field: 32, courts: 22, auditorium: 30, 'blue-square': 95, 'n-seoul-tower': 95 }; // must cover the arrival points in VIEWS
const PLAZA = [38.5, 60];
// Hand-picked arrivals where the nearest clear spot has a poor view: trees, blank walls.
const VIEWS = {
  'main-gate': { from: [69, 60], at: [47, 56] },
  elementary: { from: [40, 81], at: [-4, 70] },
  'high-school': { from: [19, 33], at: [-34, 13] },
  cafeteria: { from: [20, 10], at: [-4, -3] },
  'middle-school': { from: [31, -17], at: [-20, -32] },
  athletic: { from: [26.5, -43.6], at: [21.7, -45.3] },
  auditorium: { from: [50, -10], at: [60, -42] },
  'bus-loop': { from: [26, 50], at: [27, 42] },
  hangangjin: { from: [87.4, 41.6], at: [90, 24] },
  'blue-square': { from: [117, 22], at: [175, 0] },
  'n-seoul-tower': { from: [-1010, -1187], at: [-1100, -1187], pitch: 0.4 },
};
// Doors look at their building rather than at the landmark point on the ground.
const BUILDING = { elementary: 'elementary-south', 'high-school': 'high', cafeteria: 'cafeteria', 'middle-school': 'middle', auditorium: 'athletic-auditorium' };

const LEFT = ['KeyA'], RIGHT = ['KeyD'], UP = ['KeyW'], DOWN = ['KeyS'], SHIFT = ['ShiftLeft', 'ShiftRight'], SPACE = ['Space'];
const ALEFT = ['ArrowLeft'], ARIGHT = ['ArrowRight'], AUP = ['ArrowUp'], ADOWN = ['ArrowDown'];
const LEFTS = [...LEFT, ...ALEFT], RIGHTS = [...RIGHT, ...ARIGHT], UPS = [...UP, ...AUP], DOWNS = [...DOWN, ...ADOWN];
const DOOR_VIEW = 0.65; // camera yaw off the bus's heading that shows its door
const FADE = 260; // ms, as long as the fade in style.css
const TURN = Math.atan2(-0.9533, -0.302) + Math.PI / 2; // rooms are drawn square; this turns them back to the building's line
const STEP_UP = 0.36; // the bus floor, as far as the feet are concerned

export function createGame({ scene, camera, canvas, world, data, content, bus }) {
  const state = { mode: 'title', vehicle: null, x: 0, z: 0, heading: 0, mission: null };
  const landmarks = new Map(data.landmarks.map(l => [l.id, l]));
  const settings = { sensitivity: 1, sound: true };
  const audio = createAudio();
  // The room the player is in, or null outdoors; and the walk through a door while it plays out.
  let room = null, passage = null, way = null; // way: the outside door last used
  const heightAt = (x, z) => (room ?? world).heightAt(x, z), collide = (p, r) => (room ?? world).collide(p, r);
  let found = new Set();
  try { found = new Set(JSON.parse(localStorage.getItem(STORE)) || []); } catch { /* storage blocked or corrupt */ }

  // Boarding or leaving the bus: {kind, t, path, leg} while it plays out.
  let trip = null, near = null, prompt = null, run = null, tickIn = 0, jumpIn = 0, stopping = false;
  const vehicle = createVehicle({ scene, world, stop: landmarks.get('bus-loop') || { x: 0, z: 0 } }), { drive, halfW, halfL } = vehicle;
  // What the feet stand on: the ground, or the bus's step while climbing aboard.
  const footing = (x, z) => {
    const y = heightAt(x, z);
    if (!trip) return y;
    const dx = x - drive.x, dz = z - drive.z, c = Math.cos(drive.heading), s = Math.sin(drive.heading), side = dx * c - dz * s, along = dx * s + dz * c;
    return side < halfW + 0.12 && side > -halfW && Math.abs(along) < halfL ? y + STEP_UP : y;
  };
  const character = createCharacter({}, footing);
  character.root.visible = false;
  scene.add(character.root);
  const player = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, speed: 0, look: null };
  const bursts = createBursts(scene);

  const probe = { x: 0, y: 0, z: 0 };
  const solid = (x, y, z) => {
    if (room) return room.solid(x, y, z);
    probe.x = x; probe.y = y; probe.z = z;
    collide(probe, 0.2);
    if (!state.vehicle && y < drive.y + 3.2) pushOutOfBox(probe, 0.2, drive, halfW, halfL);
    return Math.hypot(probe.x - x, probe.z - z) > 1e-3;
  };
  const eye = createCamera({ camera, heightAt, solid }), { view } = eye;

  const input = createInput({
    canvas,
    active: () => state.mode === 'play',
    onGesture: audio.unlock,
    // Our own releases happen while paused, so only a player's Esc reaches the UI as locked:false.
    onLock: locked => { if (locked || state.mode === 'play') bus.emit('pointerlock', { locked }); },
  });
  bus.on('settings', s => {
    if (s.sensitivity > 0) settings.sensitivity = s.sensitivity;
    if (s.sound !== undefined) audio.set(settings.sound = s.sound);
  });

  const setMode = mode => { if (state.mode !== mode) bus.emit('mode', { mode: state.mode = mode }); };
  const setPrompt = text => { if (prompt !== text) bus.emit('prompt', { text: prompt = text }); };
  const setNear = id => {
    if (near === id) return;
    bus.emit('near', { id: near = id });
    if (!id || found.has(id)) return;
    found.add(id);
    try { localStorage.setItem(STORE, JSON.stringify([...found])); } catch { /* keep it for this visit */ }
    audio.chime();
    const p = pos();
    if (!room) bursts.at(p.x, heightAt(p.x, p.z), p.z, state.vehicle ? 5 : 2.2);
    bus.emit('discover', { id });
  };
  const setVehicle = type => {
    if (state.vehicle === type) return;
    state.vehicle = type;
    character.root.visible = !type && state.mode !== 'title';
    if (!type) { drive.speed = drive.steer = drive.wheel = drive.vx = drive.vz = 0; vehicle.brakes.visible = false; audio.engine(null); }
    view.idle = 9;
    bus.emit('vehicle', { type });
  };

  const pos = () => state.vehicle ? drive : player;
  function place(x, z, heading) {
    endTrip(); setVehicle(null);
    Object.assign(player, { x, z, y: heightAt(x, z), vx: 0, vy: 0, vz: 0, heading, grounded: true, speed: 0, pace: 0, pivot: false });
    jumpIn = 0;
    character.reset(player);
    eye.stop(); eye.face(heading);
  }
  function toSpawn() {
    const s = safeSpot(...PLAZA, heightAt, collide, 0, 1.5);
    place(s.x, s.z, headingTo(s.x, s.z, 10, 20));
  }

  // --- Boarding and leaving --------------------------------------------------------------------
  function endTrip() { trip = null; stopping = false; vehicle.doors(false); }
  const point = (x, z) => vehicle.place({ x: 0, z: 0 }, x, z);
  function board() {
    const c = Math.cos(drive.heading), s = Math.sin(drive.heading), dx = player.x - drive.x, dz = player.z - drive.z, side = dx * c - dz * s, along = dx * s + dz * c;
    const out = halfW + 0.65, front = -halfL - 0.7, rear = halfL + 0.7, first = along - DOOR.z < 2 * halfL * 0.6 ? front : rear;
    const door = [point(out + 0.1, DOOR.z), point(0.35, DOOR.z)];
    const round = end => [...(Math.abs(along) < halfL ? [point(-out, end)] : []), point(out, end), ...door];
    // Straight to the door, or round whichever end is nearer and not walled off.
    const path = (side < halfW * 0.9 ? [round(first), round(first === front ? rear : front)] : [door]).find(open);
    if (!path) return aboardNow();
    trip = { kind: 'in', t: 0, path, leg: 0 };
    vehicle.doors(true);
  }
  function aboardNow() { eye.sweep(0.9, 0.5); setVehicle('bus'); view.yaw = drive.heading; view.snap = true; }
  // Can a person walk this path as far as the door?
  function open(path) {
    let x = player.x, z = player.z;
    for (const to of path.slice(0, -1)) {
      const n = Math.ceil(Math.hypot(to.x - x, to.z - z) / 0.3) || 1;
      for (let i = 1; i <= n; i++) {
        const px = x + (to.x - x) * i / n, pz = z + (to.z - z) * i / n;
        probe.x = px; probe.z = pz; probe.y = heightAt(px, pz);
        collide(probe, 0.3);
        if (Math.hypot(probe.x - px, probe.z - pz) > 0.05) return false;
      }
      x = to.x; z = to.z;
    }
    return true;
  }
  function alight() {
    stopping = false;
    const to = point(halfW + 1.25, DOOR.z);
    probe.x = to.x; probe.z = to.z; probe.y = heightAt(to.x, to.z);
    collide(probe, 0.4);
    const blocked = Math.hypot(probe.x - to.x, probe.z - to.z) > 1e-3;
    const spot = blocked ? safeSpot(drive.x, drive.z, heightAt, collide, halfL + 1, 0.5) : point(0.45, DOOR.z);
    setVehicle(null);
    eye.sweep(0.9, 0.4);
    const heading = blocked ? drive.heading : drive.heading - Math.PI / 2;
    Object.assign(player, { x: spot.x, z: spot.z, y: heightAt(spot.x, spot.z), vx: 0, vy: 0, vz: 0, heading, grounded: true, speed: 0, pace: 0 });
    if (!blocked) { trip = { kind: 'out', t: 0, path: [to], leg: 0 }; vehicle.doors(true); }
    character.reset(player);
    view.yaw = drive.heading + DOOR_VIEW; view.snap = true;
  }
  function travel(dt) {
    trip.t += dt;
    const last = trip.leg === trip.path.length - 1, climbing = trip.kind === 'out' || last, goal = trip.path[trip.leg];
    const dx = goal.x - player.x, dz = goal.z - player.z, gap = Math.hypot(dx, dz);
    // Wait for the door before climbing down.
    const pace = trip.kind === 'out' && trip.t < 0.28 ? 0 : climbing ? 1.7 : 4.2, v = Math.hypot(player.vx, player.vz), speed = v + clamp(pace - v, -22 * dt, 22 * dt), step = Math.min(gap, speed * dt), ox = player.x, oz = player.z;
    if (gap > 1e-4) {
      player.x += dx / gap * step; player.z += dz / gap * step;
      if (!climbing) collide(player, 0.3);
      player.heading += angleDiff(player.heading, Math.atan2(-dx, -dz)) * damp(12, dt);
    }
    if (dt > 0) { player.vx = (player.x - ox) / dt; player.vz = (player.z - oz) / dt; }
    player.speed = Math.hypot(player.vx, player.vz);
    player.y = footing(player.x, player.z); player.grounded = true;
    if (character.animate(dt, player) >= 0) audio.step(!climbing);
    if (gap - step < (climbing ? 0.05 : 0.3)) trip.leg++;
    if (trip.leg < trip.path.length && trip.t < 5) return;
    const { kind } = trip;
    endTrip();
    if (kind === 'in') aboardNow();
  }

  function endMission() {
    const { m } = run, won = m.done === 'won', fixed = run.fixed;
    run.end();
    run = null;
    state.mission = null;
    if (fixed) { place(player.x, player.z, player.heading); eye.sweep(0.9); }
    else if (won && !state.vehicle) character.emote('cheer', 1.6);
    if (m.done !== 'cancelled') audio.bell();
    setPrompt(null);
    bus.emit('mission:end', { id: m.id, won, score: m.score, cancelled: m.done === 'cancelled' });
  }
  const cancelMission = () => { if (run) { run.cancel(); endMission(); } };
  function reportMission() {
    Object.assign(state.mission, { label: run.label(), timeLeft: run.m.timeLeft, score: run.m.score });
    bus.emit('mission:tick', { ...state.mission });
  }

  // --- Doors and rooms ------------------------------------------------------------------------
  const setRoom = to => {
    room = to;
    world.show(to);
    (to?.scene ?? scene).add(character.root);
    near = null; // so the place name is announced afresh
    bus.emit('room', { name: to?.name ?? '' });
  };
  const stepOut = () => place(...way.out, headingTo(...way.at, ...way.out));
  /** Back outdoors at once, for a journey that starts somewhere else. */
  function leaveRoom() {
    if (passage) { passage = null; bus.emit('fade', { on: false }); }
    if (room) { setRoom(null); stepOut(); }
  }
  /** Fade out, step into room `to` (null is outdoors), fade in. */
  async function pass(to) {
    const mine = passage = {}, from = room?.id ?? null;
    bus.emit('fade', { on: true });
    audio.step(false);
    try {
      await new Promise(r => setTimeout(r, calm.matches ? 0 : FADE));
      const next = to && await world.openRoom(to);
      if (passage !== mine) return;
      setRoom(next);
      if (next) { const a = next.arrive(from); place(a.x, a.z, a.heading); } else stepOut();
    } catch (err) {
      console.error(err);
      if (passage === mine) bus.emit('toast', { text: 'That door would not open. Check your connection and try again.' });
    }
    // Two frames in the dark hide the first draw of a new room.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (passage === mine) { passage = null; input.clear(); bus.emit('fade', { on: false }); } }));
  }

  const flyover = createFlyover({ camera, heightAt, tour: data.landmarks, onArrive: id => bus.emit('flyover', { id }) });

  function follow(dt, look) {
    const driving = !!state.vehicle, turn = driving ? 0 : input.axis(ALEFT, ARIGHT), tilt = driving ? 0 : input.axis(ADOWN, AUP);
    const gap = eye.follow(dt, look, turn, tilt, settings.sensitivity, driving ? drive : trip ? beside(dt) : player, driving);
    character.root.visible = !driving && !passage && (gap > 0.9 || eye.moving) && !(trip && Math.hypot(player.x - drive.x, player.z - drive.z) < 3.5 && aboard());
  }
  // While boarding, the camera keeps to the player's side of the bus and never follows them in.
  const guest = { x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, heading: 0 };
  function beside(dt) {
    const s = Math.sin(drive.heading), c = Math.cos(drive.heading), dx = player.x - drive.x, dz = player.z - drive.z, side = dx * c - dz * s, along = dx * s + dz * c;
    const atDoor = trip.kind === 'out' || trip.leg >= trip.path.length - 2;
    guest.y = player.y; guest.vx = guest.vz = 0; guest.speed = player.speed; guest.heading = player.heading;
    if (atDoor && Math.abs(along) < halfL) vehicle.place(guest, Math.max(side, halfW + 0.75), along); else { guest.x = player.x; guest.z = player.z; }
    if (view.idle > 0.4) view.yaw += angleDiff(view.yaw, atDoor ? drive.heading + DOOR_VIEW : Math.atan2(dx, dz)) * damp(4, dt);
    return guest;
  }
  // Inside the bodywork, where the player would poke through the panels.
  function aboard() {
    const dx = player.x - drive.x, dz = player.z - drive.z;
    return dx * Math.cos(drive.heading) - dz * Math.sin(drive.heading) < halfW - 0.75;
  }

  const wish = { x: 0, y: 0, run: false, jump: false }, controls = { throttle: 0, steer: 0 }, gaze = { x: 0, y: 0, z: 0 };
  function walk(dt) {
    const t = input.touch, ox = player.x, oz = player.z;
    wish.x = input.axis(LEFT, RIGHT) + t.x; wish.y = input.axis(DOWN, UP) + t.y;
    wish.run = t.run || input.down(SHIFT);
    // Knees load for a moment before the feet leave the ground.
    wish.jump = false;
    if (input.hit('Space')) { if (player.grounded && !jumpIn) { jumpIn = 0.055; character.brace(); } else wish.jump = true; }
    if (jumpIn > 0 && (jumpIn -= dt) <= 0) { jumpIn = 0; wish.jump = true; }
    stepPlayer(player, wish, view.yaw, dt, heightAt, collide);
    if (!room && Math.abs(player.y - drive.y) < 3) pushOutOfBox(player, 0.35, drive, halfW, halfL);
    if (player.landed) { character.land(player.fall); eye.land(player.fall); }
    // Glance at the nearest place not found yet.
    let best = 60, seen = null;
    if (!room) for (const l of landmarks.values()) {
      if (found.has(l.id)) continue;
      const d = Math.hypot(l.x - player.x, l.z - player.z);
      if (d < best) { best = d; seen = l; }
    }
    if (seen) { gaze.x = seen.x; gaze.z = seen.z; gaze.y = heightAt(seen.x, seen.z) + 4; }
    player.look = seen ? gaze : null;
    // The legs need the speed the body really made, walls included; the controller keeps its own.
    const vx = player.vx, vz = player.vz;
    if (dt > 0) { player.vx = (player.x - ox) / dt; player.vz = (player.z - oz) / dt; }
    const step = character.animate(dt, player);
    player.vx = vx; player.vz = vz;
    if (step >= 0 || player.landed) audio.step(player.speed > 4);
  }
  function steerBus(dt) {
    const t = input.touch, braking = input.down(SPACE) || stopping;
    controls.throttle = stopping ? 0 : clamp(input.axis(DOWNS, UPS) + t.y, -1, 1);
    controls.steer = clamp(input.axis(RIGHTS, LEFTS) - t.x, -1, 1);
    if (braking) vehicle.calmDown(dt);
    vehicle.step(controls, dt);
    player.x = drive.x; player.z = drive.z;
    audio.engine(Math.abs(drive.speed) / BUS_MAX);
    vehicle.brakes.visible = braking || controls.throttle * drive.speed < -0.1;
    if (stopping && Math.abs(drive.speed) < 0.25) alight();
  }
  function interact() {
    if (room) {
      const door = room.door(player.x, player.z);
      if (door && player.grounded && input.hit('KeyE')) { pass(door.to); return null; }
      return door?.text ?? null;
    }
    if (state.vehicle) {
      const stuck = vehicle.lost;
      if (stuck && input.hit('KeyR')) { eye.sweep(0.8, 2); vehicle.recover(); view.yaw = drive.heading; view.snap = true; }
      else if (input.hit('KeyE')) stopping = true;
      return stuck ? 'R to put the bus back on the road' : 'E to leave the bus · H for the horn';
    }
    if (run?.m.id === 'late-for-class') return null;
    const c = Math.cos(drive.heading), s = Math.sin(drive.heading), dx = player.x - drive.x, dz = player.z - drive.z;
    const a = Math.max(0, Math.abs(dx * s + dz * c) - halfL), b = Math.max(0, Math.abs(dx * c - dz * s) - halfW);
    const door = !run && world.doors.find(d => Math.hypot(player.x - d.at[0], player.z - d.at[1]) < DOOR_REACH);
    if (door) {
      if (player.grounded && input.hit('KeyE')) { way = door; pass(door.to); return null; }
      return door.text;
    }
    if (Math.hypot(a, b) > 2.5) return null;
    if (player.grounded && input.hit('KeyE')) { board(); return null; }
    return 'E to drive the school bus';
  }

  const g = {
    scene, world, bus, audio, state, landmarks, character, content, pos, toSpawn, bursts,
    toBusStop() { endTrip(); const i = vehicle.park(false); setVehicle('bus'); eye.face(drive.heading); return Math.max(0, i); },
  };
  toSpawn();

  const api = {
    state,
    start() {
      cancelMission(); leaveRoom();
      input.clear();
      const opening = state.mode === 'title';
      vehicle.park();
      toSpawn();
      if (opening) eye.sweep(2.1, 3);
      setMode('play');
      document.activeElement?.blur?.(); // or Space would press the button that started the game
      input.lock();
    },
    pause() {
      if (state.mode !== 'play') return;
      setMode('paused');
      input.clear(); input.unlock(); audio.engine(null);
    },
    resume() {
      if (state.mode !== 'paused') return;
      input.clear();
      setMode('play');
      document.activeElement?.blur?.();
      input.lock();
    },
    quit() {
      cancelMission(); leaveRoom();
      endTrip(); setVehicle(null); eye.stop();
      setMode('title');
      setNear(null); setPrompt(null);
      input.clear(); input.unlock();
      character.root.visible = false;
      flyover.restart();
      bus.emit('flyover', { id: flyover.id() });
    },
    teleport(id) {
      const l = landmarks.get(id);
      if (!l) return;
      cancelMission(); leaveRoom();
      if (state.mode === 'title') api.start();
      const p = data.campus.find(b => b.id === BUILDING[id])?.p, mean = k => p.reduce((s, q) => s + q[k], 0) / p.length;
      const seen = VIEWS[id];
      const [cx, cz] = seen ? seen.at : p ? [mean(0), mean(1)] : [l.x, l.z];
      const s = seen ? safeSpot(...seen.from, heightAt, collide)
        : safeSpot(l.x, l.z, heightAt, collide, 5, 1, cx === l.x ? PLAZA : [2 * l.x - cx, 2 * l.z - cz]);
      place(s.x, s.z, headingTo(s.x, s.z, cx, cz));
      if (seen?.pitch) view.pitch = seen.pitch;
      eye.crane(1.5);
      state.x = s.x; state.z = s.z; state.heading = player.heading;
    },
    startMission(id) {
      if (room || passage) { api.resume(); return bus.emit('toast', { text: 'Go outside first. Missions start outdoors.' }); }
      cancelMission();
      if (state.mode === 'title') api.start(); else api.resume();
      endTrip();
      if (id === 'penalty-kicks') { setVehicle(null); player.y = heightAt(player.x, player.z); }
      run = createRun(id, g);
      if (!run) return bus.emit('toast', { text: 'That mission is not available' });
      input.clear();
      view.snap = true;
      if (!run.fixed) eye.crane(1.3); else eye.stop();
      state.mission = { id, label: '', timeLeft: null, score: 0 };
      bus.emit('mission:start', { id });
      reportMission();
      audio.bell();
    },
    cancelMission,
    setInput: input.setTouch,
    setOutfit: character.setOutfit,
    update(dt) {
      if (state.mode === 'title') { view.snap = true; eye.lens(60, dt); return flyover.update(dt); }
      if (state.mode !== 'play') return;
      const look = input.look(), fixed = run?.fixed;
      let hint = null;
      if (!fixed) {
        if (trip) { if (trip.kind === 'in' && trip.leg < trip.path.length - 1 && input.hit('KeyE')) endTrip(); else travel(dt); }
        else {
          if (passage) character.animate(dt, player); else if (state.vehicle) steerBus(dt); else walk(dt);
          hint = trip || passage ? null : interact();
        }
      }
      if (run) {
        const score = run.m.score;
        hint = run.update(dt, input, look, settings.sensitivity) || hint;
        tickIn -= dt;
        if (tickIn <= 0 || run.m.score !== score || run.m.done) { tickIn = 0.1; reportMission(); }
      }
      if (input.hit('KeyH') && state.vehicle) audio.horn();
      vehicle.update(dt);
      bursts.update(dt);
      if (fixed) { eye.lens(run.fov(), dt); run.camera(camera, dt, view.snap); view.snap = false; character.root.visible = true; }
      else follow(dt, look);
      eye.settle(dt);

      const p = pos();
      state.x = p.x; state.z = p.z; state.heading = p.heading;
      if (room) { [state.x, state.z] = room.toMap(p.x, p.z); state.heading += TURN; }
      let best = room?.place ?? null, gap = Infinity;
      if (!room) for (const l of landmarks.values()) {
        const d = Math.hypot(l.x - p.x, l.z - p.z);
        if (d < (REACH[l.id] || 13) && d < gap) { best = l.id; gap = d; }
      }
      setNear(best);
      setPrompt(hint);
      if (run && (run.finished ? run.finished() : run.m.done)) endMission();
      input.endFrame();
    },
  };
  // The UI subscribes in ready(), after this returns.
  queueMicrotask(() => state.mode === 'title' && bus.emit('flyover', { id: flyover.id() }));
  return api;
}
