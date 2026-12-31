import * as THREE from 'three';
import { calm } from './camera.js';
import { createCharacter } from './character.js';
import { NAVY, RED, WHITE, beacon, dispose, gate, glow, rise } from './effects.js';
import { pull, smooth, spring } from './motion.js';
import {
  BALL_R, CHARGE_TIME, SPOT, angleDiff, busClock, cancelRun, clamp, damp, decides, doorClock, foresee, forward, headingTo, keeperAt, keeperGuess, kick,
  loopCheckpoints, newPenalties, newRace, pathLength, recordShot, netDepth, shotResult, shuffle, stepBall, tickRace,
} from './logic.js';

const DOORS = ['elementary', 'high-school', 'cafeteria', 'middle-school', 'athletic', 'auditorium'];
const TITLES = { 'late-for-class': 'Late for Class', 'penalty-kicks': 'Penalty Kicks', 'bus-run': 'Bus Run' };
const LEFT = ['KeyA', 'ArrowLeft'], RIGHT = ['KeyD', 'ArrowRight'], DOWN = ['KeyS', 'ArrowDown'], UP = ['KeyW', 'ArrowUp'];

// Each run has {m, update(dt), label(), end()}; update() reads the live game through g.
function race(g, m, names) {
  const group = new THREE.Group(), make = m.id === 'bus-run' ? main => gate(3.7, main) : main => beacon(main ? 2.6 : 1.7, main), marks = [make(true), make(false)], passed = make(true);
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 4), new THREE.MeshBasicMaterial({ color: RED, depthTest: false, transparent: true, fog: false }));
  arrow.renderOrder = 10;
  passed.visible = false;
  group.add(...marks, passed, arrow);
  g.scene.add(group);
  let t = 0, born = 0, point = g.pos().heading;
  const gap = () => { const p = g.pos(), q = m.targets[Math.min(m.score, m.targets.length - 1)]; return Math.hypot(p.x - q.x, p.z - q.z); };
  return {
    m,
    label: () => `${Math.min(m.score + 1, m.targets.length)}/${m.targets.length} ${names[Math.min(m.score, names.length - 1)]} · ${Math.round(gap())} m`,
    update(dt) {
      t += dt;
      const before = m.score;
      const inPlace = m.id !== 'bus-run' || g.state.vehicle === 'bus';
      tickRace(m, dt, inPlace && g.pos(), g.state.mode);
      born += dt;
      if (m.score > before) {
        const q = m.targets[before];
        g.bursts.at(q.x, g.world.heightAt(q.x, q.z), q.z, m.id === 'bus-run' ? 5 : 2.6);
        born = 0;
        passed.position.copy(marks[0].position); passed.rotation.copy(marks[0].rotation); passed.pulse(t);
        if (!m.done) g.audio.chime();
      }
      // The one just reached sinks away rather than vanishing.
      passed.visible = m.score > 0 && born < 0.9 && !calm.matches;
      passed.scale.y = Math.max(0.01, 1 - smooth((born - 0.25) / 0.65));
      for (let i = 0; i < 2; i++) {
        const b = marks[i], q = m.targets[m.score + i];
        b.visible = !!q;
        if (!q) continue;
        b.position.set(q.x, g.world.heightAt(q.x, q.z), q.z);
        if (q.heading !== undefined) b.rotation.y = q.heading;
        // The new marker stands up out of the ground; the one after it follows.
        const k = Math.max(0.01, rise(born - i * 0.25, 0.6));
        b.scale.set(0.6 + 0.4 * k, k, 0.6 + 0.4 * k);
        b.pulse(t);
      }
      const q = m.targets[m.score], p = g.pos();
      arrow.visible = !!q;
      if (q) {
        const up = g.state.vehicle ? 4.4 : 2.5, h = headingTo(p.x, p.z, q.x, q.z);
        arrow.position.set(p.x, p.y + up + (calm.matches ? 0 : Math.sin(t * 4) * 0.05), p.z);
        point += angleDiff(point, h) * damp(9, dt);
        arrow.rotation.set(-Math.PI / 2, point, 0, 'YXZ');
        arrow.scale.setScalar(g.state.vehicle ? 2.2 : 1);
      }
    },
    end: () => dispose(group),
  };
}

function lateForClass(g) {
  const spots = shuffle(DOORS.map(id => g.landmarks.get(id)).filter(Boolean)).slice(0, 5);
  g.toSpawn();
  const p = g.pos(), targets = spots.map(l => ({ x: l.x, z: l.z }));
  const len = pathLength([[p.x, p.z], ...targets.map(q => [q.x, q.z])]);
  return race(g, newRace('late-for-class', targets, doorClock(len), 5), spots.map(l => l.name));
}

function busRun(g) {
  const route = g.world.busRoute;
  if (!(route?.length > 2)) return null;
  const start = g.toBusStop(), len = pathLength([...route, route[0]]);
  const n = clamp(Math.round(len / 70), 5, 12);
  const targets = loopCheckpoints(route, start, n).map(([x, z]) => {
    // Face the gate along the road.
    const i = route.reduce((b, p, k) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(route[b][0] - x, route[b][1] - z) ? k : b), 0);
    const a = route[(i + route.length - 1) % route.length], b = route[(i + 1) % route.length];
    return { x, z, heading: headingTo(...a, ...b) };
  });
  return race(g, newRace('bus-run', targets, busClock(len), 9), targets.map((_, i) => i === n - 1 ? 'Back to the bus loop' : 'Checkpoint'));
}

function penalties(g) {
  const goal = g.world.goals?.[0];
  if (!goal) return null;
  const m = newPenalties(), [fx, fz] = forward(goal.heading);
  const ground = g.world.heightAt(goal.x + fx * SPOT, goal.z + fz * SPOT), group = new THREE.Group();
  // Shooter's frame to world: u right, y up, d out from the goal line.
  const put = (v, u, y, d) => v.set(goal.x + fx * d + fz * u, ground + y, goal.z + fz * d - fx * u);
  const facing = goal.heading + Math.PI;

  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_R, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.5 }));
  ball.castShadow = true;
  const patches = new THREE.Mesh(new THREE.IcosahedronGeometry(BALL_R * 1.015, 0), new THREE.MeshStandardMaterial({ color: 0x00224f, flatShading: true }));
  ball.add(patches);
  const keeper = createCharacter({ skin: '#c98f6b', hair: '#1a1414', top: '#ba0c2f' }, g.world.heightAt);
  // Aim marker: a navy ring that fills white, then red once the shot will rise too high.
  const reticle = new THREE.Group(), top = c => { const x = glow(c, 1); x.depthTest = false; return x; };
  const FILL = 64, ringOf = (r0, r1, c) => new THREE.Mesh(new THREE.RingGeometry(r0, r1, FILL, 1, Math.PI / 2, -Math.PI * 2), top(c));
  const back = ringOf(0.27, 0.41, NAVY), fill = ringOf(0.295, 0.385, WHITE), edge = ringOf(0.41, 0.435, WHITE), dot = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), top(RED));
  const ticks = [0, 1, 2, 3].map(i => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.13).translate(0, 0.19, 0), top(WHITE)); m.rotation.z = i * Math.PI / 2; return m; });
  reticle.add(back, fill, edge, dot, ...ticks);
  reticle.children.forEach((o, i) => { o.renderOrder = 20 + i; });
  reticle.rotation.y = goal.heading;
  // A patch of netting that bulges where the ball lands, over the world's own still net.
  const N = 14, net = new THREE.LineSegments(new THREE.BufferGeometry(), glow(WHITE, 0.9));
  net.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * N * (N + 1) * 6), 3));
  net.visible = false; net.frustumCulled = false;
  const knot = new THREE.Vector3();
  function ripple(hit, time) {
    const p = net.geometry.attributes.position, wave = 0.55 * Math.exp(-2.6 * time) * Math.cos(time * 11);
    let k = 0;
    const point = (i, j) => {
      const u = clamp(hit.u + (i / N - 0.5) * 2.4, -goal.width / 2, goal.width / 2), y = clamp(hit.y + (j / N - 0.5) * 2.4, 0.02, goal.height);
      const push = wave * Math.exp(-((u - hit.u) ** 2 + (y - hit.y) ** 2) * 2.2);
      put(knot, u, y + push * 0.4, -netDepth(y, goal) - push);
      p.setXYZ(k++, knot.x, knot.y, knot.z);
    };
    for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) { point(i, j); point(i, j + 1); point(j, i); point(j + 1, i); }
    p.needsUpdate = true;
    net.material.opacity = clamp(1.6 - time, 0, 0.9);
  }
  group.add(ball, keeper.root, reticle, net);
  g.scene.add(group);

  const RUNUP = 0.95, AFTER = 2.5, HOME = { u: -1.7, d: SPOT + 3 }; // where the shooter waits
  const aim = { u: 0, y: 1 }, axle = new THREE.Vector3(), eye = new THREE.Vector3(), at = new THREE.Vector3(), spot = new THREE.Vector3();
  const zoom = spring(0), glide = spring(0);
  let netHit, netT, phase, t, power, shot, guess, result, charging, armed, start, slow = 1, tense = false, felt = 0;
  const me = { u: HOME.u, d: HOME.d, vu: 0, vd: 0, h: facing, y: 0, vy: 0 }, body = { x: 0, y: 0, z: 0, heading: facing, vx: 0, vz: 0, vy: 0, grounded: true };
  const him = { u: 0, v: 0, to: 0.35, wait: 1 }, his = { x: 0, y: ground, z: 0, heading: goal.heading, vx: 0, vz: 0, vy: 0, grounded: true, squat: 0.1, look: ball.position };
  const pin = { i: 0, x: 0, z: 0, yaw: facing };

  const reset = () => {
    phase = 'aim'; t = 0; power = 0; shot = null; guess = { u: 0, y: 1 }; result = null; charging = false; netHit = null; net.visible = false;
    armed = false; // wait for a fresh press, so a held button cannot fire the next shot
    tense = false; him.u = 0; him.v = 0;
  };
  reset();
  // Move the shooter to (u, d) this frame and give the gait a true velocity.
  function carry(u, d, dt, heading) {
    if (dt > 0) { me.vu = (u - me.u) / dt; me.vd = (d - me.d) / dt; }
    me.u = u; me.d = d;
    if (heading !== undefined) me.h += angleDiff(me.h, heading) * damp(12, dt);
  }
  const flight = dt => {
    // Short substeps keep the goal-line crossing exact at any frame rate.
    for (let left = dt; left > 0; left -= 1 / 240) {
      const step = Math.min(left, 1 / 240);
      stepBall(shot, step); t += step;
      if (shot.d > 0) continue;
      result = shotResult(shot, keeperAt(guess, t, goal), goal);
      recordShot(m, result);
      phase = 'after'; felt = t; t = 0; shot.au = 0;
      g.bus.emit('toast', { text: { goal: 'Goal!', save: 'Saved!', miss: 'Off target!' }[result] });
      if (result === 'save') { shot.vd = 5; shot.vu *= -0.3; shot.vy = 2; } else if (result === 'goal') g.audio.chime();
      return;
    }
  };
  function aiming(dt, input, look, sens) {
    const s = 0.006 * sens;
    aim.u += (look.dx + look.hx) * s + (input.axis(LEFT, RIGHT) + input.touch.x) * 2.5 * dt;
    aim.y -= (look.dy + look.hy) * s - (input.axis(DOWN, UP) + input.touch.y) * 1.8 * dt;
    aim.u = clamp(aim.u, -goal.width * 0.7, goal.width * 0.7);
    aim.y = clamp(aim.y, 0.15, goal.height * 1.4);
    const held = input.charging();
    if (!held) armed = true;
    if (held && armed) { charging = true; power = Math.min(1, power + dt / CHARGE_TIME); }
    else if (charging) { phase = 'runup'; t = 0; guess = keeperGuess(aim, goal); start = { u: me.u, d: me.d }; }
    // Jog back to the mark after a kick, then face the ball.
    const du = HOME.u - me.u, dd = HOME.d - me.d, gap = Math.hypot(du, dd), go = Math.min(gap, 3.2 * dt * smooth(gap / 0.5 + 0.12));
    if (gap > 0.03) carry(me.u + du / gap * go, me.d + dd / gap * go, dt, gap > 0.6 ? Math.atan2(-(fz * du + fx * dd), fx * du - fz * dd) : facing - 0.35);
    else { me.vu = me.vd = 0; me.h += angleDiff(me.h, facing - 0.35) * damp(8, dt); }
  }
  function shooter(dt) {
    const gait = g.character.gait;
    let strike = -9;
    if (phase === 'runup') {
      // Curved approach that gathers pace; the last step plants beside the ball.
      const q = clamp(t / RUNUP, 0, 1), s = q ** 1.7, bow = Math.sin(Math.PI * s) * -0.25;
      const u = start.u + (-0.27 - start.u) * s + bow, d = start.d + (SPOT + 0.24 - start.d) * s;
      carry(u, d, dt, facing - 0.45 * (1 - s));
      strike = t - RUNUP;
    } else if (phase === 'flight' || phase === 'after') {
      strike = phase === 'flight' ? t : felt + t;
      // Momentum carries through over the planted foot.
      if (strike < 0.75) carry(me.u, me.d - 3.4 * Math.exp(-strike * 6) * dt, dt, facing);
      else { me.vu = me.vd = 0; }
    }
    if (strike > -0.24 && strike < 0.34) {
      if (!gait.pin) { put(spot, -0.3, 0, SPOT + 0.03); pin.x = spot.x; pin.z = spot.z; gait.pin = pin; }
    } else gait.pin = null;
    const w = strike > -0.32 && strike < 0.62 ? g.character.kick(strike) : (g.character.legFk[1].w = 0);
    gait.free[1] = w > 0.3;

    if (phase === 'after') {
      if (t > 0.45 && t - dt <= 0.45) g.character.emote(result === 'goal' ? 'cheer' : 'sad', 1.7);
      if (result === 'goal' && me.y === 0 && t > 0.6 && t < 1.7) me.vy = 2.9; // hop for joy
    }
    const was = me.y;
    me.vy -= 16 * dt; me.y = Math.max(0, me.y + me.vy * dt);
    if (me.y === 0) { if (was > 0) g.character.land(3); me.vy = 0; }
    const p = g.pos();
    put(spot, me.u, 0, me.d);
    p.x = body.x = spot.x; p.z = body.z = spot.z; p.y = g.world.heightAt(p.x, p.z); p.heading = body.heading = me.h;
    body.y = p.y + me.y; body.grounded = me.y === 0; body.vy = me.vy;
    body.vx = fz * me.vu + fx * me.vd; body.vz = -fx * me.vu + fz * me.vd;
    body.look = phase === 'aim' ? keeper.root.position : ball.position;
    if (g.character.animate(dt, body) >= 0) g.audio.step(phase === 'runup');
    if (w > 0) g.character.kickArms(w, strike);
  }
  function goalkeeper(dt) {
    const dt2 = phase === 'flight' ? t : phase === 'after' ? felt + t : 0, side = Math.sign(guess.u) || 1;
    const dive = smooth((dt2 - 0.2) / 0.3), up = phase === 'after' ? smooth((t - 0.95) / 0.7) : 0, down = dive * (1 - up), old = him.u;
    if (phase === 'aim' || phase === 'runup') {
      // Shuffle along the line, then settle as the shooter comes.
      if ((him.wait -= dt) < 0) { him.wait = 0.7 + Math.random() * 0.9; him.to = (Math.random() - 0.5) * 1.1; }
      him.v += (clamp(((phase === 'runup' ? 0 : him.to) - him.u) * 5, -1.5, 1.5) - him.v) * damp(9, dt);
      him.u += him.v * dt;
      if (phase === 'runup' && t > RUNUP - 0.12 && t - dt <= RUNUP - 0.12) keeper.brace();
    } else him.u += (keeperAt(guess, dt2, goal) - him.u) * (dive < 1 ? damp(26, dt) : 1);
    if (dt > 0) { his.vx = fz * (him.u - old) / dt; his.vz = -fx * (him.u - old) / dt; }
    if (dive > 0) his.vx = his.vz = 0;
    put(spot, him.u - side * down * 0.75, 0, 0.35);
    his.x = spot.x; his.z = spot.z; his.squat = 0.1 * (1 - smooth(dt2 / 0.25)) + 0.2 * up * (1 - up) * 4 * 0.5;
    const legs = keeper.legFk, flying = down;
    legs[0].w = legs[1].w = flying; keeper.gait.free[0] = keeper.gait.free[1] = flying > 0.3;
    const near = side > 0 ? 0 : 1; // the leg on the dive side tucks; the other drives and trails straight
    legs[near].hip = 0.75; legs[near].knee = 1.15; legs[near].splay = near ? 0.2 : -0.2; legs[near].foot = -0.3;
    legs[1 - near].hip = -0.05; legs[1 - near].knee = 0.18; legs[1 - near].splay = near ? -0.28 : 0.28; legs[1 - near].foot = -0.8;
    if (phase === 'after' && t > 1.45 && t - dt <= 1.45 && result) keeper.emote(result === 'goal' ? 'sad' : 'fists', 1);
    keeper.animate(dt, his);
    keeper.keeper(phase === 'after' ? 1 - smooth((t - 1.2) / 0.4) : 1, down, -side);
    // Off the push foot, level in the air, down on the side, then up again.
    const air = phase === 'after' ? 1 - smooth(t / 0.4) : 1;
    keeper.root.rotation.z = side * down * 1.36;
    keeper.root.position.y += down * (0.17 + clamp(guess.y - 0.3, 0, 1.5) * 0.62 * air);
  }
  return {
    m, fixed: true,
    label: () => m.done ? 'Full time' : `Kick ${Math.min(m.shots + (phase === 'after' ? 0 : 1), 5)}/5`,
    finished: () => m.done && (m.done === 'cancelled' || t > AFTER),
    update(real, input, look, sens) {
      // Time stretches only while the kick that settles the match is on its way.
      const stretch = tense && !calm.matches && ((phase === 'flight' && shot.d < SPOT * 0.8) || (phase === 'after' && t < 0.12));
      slow += ((stretch ? 0.24 : 1) - slow) * damp(stretch ? 16 : 7, real);
      const dt = real * slow;
      if (phase === 'aim') aiming(dt, input, look, sens);
      else if (phase === 'runup') {
        t += dt;
        if (t >= RUNUP) {
          phase = 'flight'; t = 0; shot = kick(aim, power); g.audio.kick();
          tense = decides(m, foresee(shot, guess, goal));
        }
      } else if (phase === 'flight') flight(dt);
      else {
        t += dt;
        stepBall(shot, dt);
        if (result === 'goal' && !netHit && shot.d <= -netDepth(shot.y, goal) + BALL_R) {
          netHit = { u: shot.u, y: shot.y }; netT = 0; net.visible = true;
          shot.vd = 0.9; shot.vu *= 0.1; shot.vy = Math.min(shot.vy, 0) * 0.3; // drops out of the net
        }
        if (netHit) { netT += dt; ripple(netHit, netT); }
        if (t > AFTER && !m.done) reset();
      }

      put(ball.position, shot?.u ?? 0, shot?.y ?? BALL_R, shot?.d ?? SPOT);
      if (shot) {
        // Roll about the axis across the direction of travel, plus the side spin that bends the shot.
        const vx = fx * shot.vd + fz * shot.vu, vz = fz * shot.vd - fx * shot.vu, v = Math.hypot(vx, vz);
        if (v > 0.05) ball.rotateOnWorldAxis(axle.set(vz / v, clamp((shot.au || 0) * 0.3, -1.2, 1.2), -vx / v).normalize(), Math.min(v / BALL_R, 32) * dt);
      }
      goalkeeper(dt);
      shooter(dt);

      reticle.visible = phase === 'aim';
      put(reticle.position, aim.u, aim.y, 0.05);
      reticle.scale.setScalar(calm.matches ? 1 : 1 - 0.12 * power);
      fill.geometry.setDrawRange(0, Math.round(power * FILL) * 6);
      fill.material.color.set(power > 0.88 ? 0xff4058 : WHITE);
      return phase === 'aim' && m.shots === 0 ? 'Aim with the mouse. Hold to charge, release to shoot' : null;
    },
    fov: () => 48 - 9 * zoom.x,
    camera(cam, dt, snap) {
      const live = phase === 'flight' || (phase === 'after' && t < 0.9);
      pull(zoom, tense && live && !calm.matches ? 1 : 0, 6, 1, dt);
      pull(glide, calm.matches ? 0 : phase === 'runup' ? 0.6 : live ? 1 : 0, 3, 1, dt);
      const look = live && shot ? clamp(shot.u, -4, 4) * 0.35 : aim.u * 0.2;
      put(eye, 1, 2.1 - glide.x * 0.25, SPOT + 5.9 - glide.x * 0.9); put(spot, look, 0.5 + glide.x * 0.15, 0);
      if (snap) { cam.position.copy(eye); at.copy(spot); } else { cam.position.lerp(eye, damp(5, dt)); at.lerp(spot, damp(5, dt)); }
      cam.lookAt(at);
    },
    end() { g.character.gait.pin = null; g.character.gait.free[1] = false; g.character.legFk[1].w = 0; dispose(group); },
  };
}

const START = { 'late-for-class': lateForClass, 'penalty-kicks': penalties, 'bus-run': busRun };
export function createRun(id, g) {
  const run = START[id]?.(g);
  if (!run) return null;
  run.title = g.content?.missions?.[id]?.title || TITLES[id];
  run.cancel = () => cancelRun(run.m);
  return run;
}
