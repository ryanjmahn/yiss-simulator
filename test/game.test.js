import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/game/logic.js';
import * as M from '../src/game/motion.js';

const flat = () => 0, open = () => {};
const still = { x: 0, y: 0, run: false, jump: false };
const newPlayer = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, heading: 0, grounded: true, speed: 0 });
const walk = (p, input, secs, h = flat, c = open, yaw = 0) => {
  for (let i = 0; i < secs * 60; i++) L.stepPlayer(p, { ...still, ...input }, yaw, 1 / 60, h, c);
  return p;
};
const rngOf = (...v) => () => v.length > 1 ? v.shift() : v[0];
const GOAL = { width: 6, height: 2.2 };

test('walking follows the camera heading; running is faster', () => {
  const p = walk(newPlayer(), { y: 1 }, 2);
  assert.ok(p.z < -5 && Math.abs(p.x) < 1e-6);
  const right = walk(newPlayer(), { x: 1 }, 1);
  assert.ok(right.x > 2 && Math.abs(L.angleDiff(right.heading, -Math.PI / 2)) < 0.05);
  const west = walk(newPlayer(), { y: 1 }, 1, flat, open, Math.PI / 2);
  assert.ok(west.x < -2);
  assert.ok(walk(newPlayer(), { y: 1, run: true }, 2).z < p.z * 1.7);
  const diagonal = walk(newPlayer(), { x: 1, y: 1 }, 2);
  assert.ok(diagonal.speed < L.WALK * 1.01);
});

test('jump leaves the ground and lands back on it', () => {
  const p = newPlayer();
  L.stepPlayer(p, { ...still, jump: true }, 0, 1 / 60, flat, open);
  assert.equal(p.grounded, false);
  let top = 0;
  for (let i = 0; i < 90; i++) { L.stepPlayer(p, still, 0, 1 / 60, flat, open); top = Math.max(top, p.y); }
  assert.ok(top > 0.9 && top < 1.5);
  assert.ok(p.grounded && p.y === 0);
});

test('gentle slopes are climbed slowly, cliffs block, downhill stays grounded', () => {
  const ramp = (x, z) => -z * 0.4, cliff = (x, z) => (z < -3 ? 6 : 0);
  const up = walk(newPlayer(), { y: 1 }, 2, ramp);
  assert.ok(up.z < -3 && up.z > walk(newPlayer(), { y: 1 }, 2).z && Math.abs(up.y - ramp(up.x, up.z)) < 1e-6);
  assert.ok(walk(newPlayer(), { y: 1, run: true, jump: true }, 4, cliff).z > -3.01);
  const p = newPlayer();
  for (let i = 0; i < 120; i++) { L.stepPlayer(p, { ...still, y: -1, run: true }, 0, 1 / 60, ramp, open); assert.ok(p.grounded); }
});

test('bus accelerates, turns left on positive steer, stops at walls and steep ground', () => {
  const bus = () => ({ x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0 });
  const go = (b, c, secs, h = flat, col = open) => { for (let i = 0; i < secs * 60; i++) L.stepBus(b, c, 1 / 60, h, col); return b; };
  const straight = go(bus(), { throttle: 1, steer: 0 }, 6);
  assert.ok(straight.speed > 12 && straight.speed <= L.BUS_MAX && straight.z < -40);
  const left = go(bus(), { throttle: 0.5, steer: 1 }, 1.5);
  assert.ok(left.heading > 0 && left.x < 0);
  assert.ok(go(bus(), { throttle: -1, steer: 0 }, 2).z > 0);
  assert.ok(go(bus(), { throttle: 1, steer: 0 }, 6, flat, p => { p.z = Math.max(p.z, -20); }).z > -20);
  assert.ok(go(bus(), { throttle: 1, steer: 0 }, 6, (x, z) => (z < -20 ? 10 : 0)).z > -21);
});

test('parked bus pushes the player out; safeSpot avoids buildings', () => {
  const p = { x: 1, z: 0 };
  L.pushOutOfBox(p, 0.35, { x: 0, z: 0, heading: 0 }, 1.25, 4);
  assert.ok(Math.abs(p.x - 1.6) < 1e-9 && p.z === 0);
  const block = q => { if (Math.abs(q.x) < 10 && Math.abs(q.z) < 10) q.x = 10; };
  const s = L.safeSpot(0, 0, flat, block);
  assert.ok(Math.abs(s.x) >= 10 || Math.abs(s.z) >= 10);
});

test('checkpoints go once round the loop and finish where they began', () => {
  const pts = [[0, 0], [100, 0], [100, 50], [0, 50]], c = L.loopCheckpoints(pts, 1, 6);
  assert.equal(c.length, 6);
  assert.deepEqual(c.at(-1).map(Math.round), [100, 0]);
  assert.deepEqual(c[0].map(Math.round), [100, 50]);
});

test('race is won by reaching targets in order, with a clock from the route', () => {
  const targets = [{ x: 10, z: 0 }, { x: 20, z: 0 }];
  const m = L.newRace('late-for-class', targets, 30, 3);
  L.tickRace(m, 1, { x: 20, z: 0 }, 'play');
  assert.equal(m.score, 0);
  L.tickRace(m, 1, { x: 10, z: 0 }, 'play');
  L.tickRace(m, 1, { x: 20, z: 0 }, 'play');
  assert.deepEqual([m.score, m.done, m.timeLeft], [2, 'won', 27]);
  L.tickRace(m, 99, null, 'play');
  assert.equal(m.done, 'won');
  assert.ok(L.doorClock(300) > L.doorClock(100) && 300 / L.RUN < L.doorClock(300));
  assert.ok(L.busClock(600) > 600 / L.BUS_MAX);
});

test('race is lost at zero, pausing costs nothing, cancelling ends it', () => {
  const far = [{ x: 999, z: 0 }], here = { x: 0, z: 0 };
  const m = L.newRace('bus-run', far, 5, 3);
  L.tickRace(m, 60, here, 'paused');
  assert.deepEqual([m.timeLeft, m.done], [5, null]);
  L.tickRace(m, 6, here, 'play');
  assert.deepEqual([m.timeLeft, m.done], [0, 'lost']);
  const c = L.cancelRun(L.newRace('bus-run', far, 5, 3));
  L.tickRace(c, 6, here, 'play');
  assert.deepEqual([c.timeLeft, c.done], [5, 'cancelled']);
});

test('penalties: five shots, three goals win', () => {
  const play = r => r.reduce(L.recordShot, L.newPenalties());
  assert.equal(play(['goal', 'goal', 'goal', 'miss']).done, null);
  assert.equal(play(['goal', 'save', 'goal', 'miss', 'goal']).done, 'won');
  assert.equal(play(['goal', 'save', 'goal', 'miss', 'save']).done, 'lost');
  const c = L.recordShot(L.cancelRun(play(['goal'])), 'goal');
  assert.deepEqual([c.done, c.score], ['cancelled', 1]);
});

test('shots arrive where aimed; corners beat the keeper, soft central ones do not', () => {
  const shoot = (aim, power, rng) => {
    const b = L.kick(aim, power), guess = L.keeperGuess(aim, GOAL, rng);
    let t = 0;
    while (b.d > 0) { L.stepBall(b, 1 / 240); t += 1 / 240; }
    return { b, r: L.shotResult(b, L.keeperAt(guess, t, GOAL), GOAL) };
  };
  const reads = rngOf(0.9, 0.5);
  const { b, r } = shoot({ u: 2.4, y: 1.2 }, 0.85, reads);
  assert.ok(Math.abs(b.u - 2.4) < 0.1 && Math.abs(b.y - 1.2) < 0.15);
  assert.equal(r, 'goal');
  assert.equal(shoot({ u: 0.3, y: 1 }, 0.3, reads).r, 'save');
  assert.equal(shoot({ u: 2, y: 1 }, 0.05, reads).r, 'save');
  assert.equal(shoot({ u: 4, y: 1 }, 0.7, reads).r, 'miss');
  assert.equal(shoot({ u: 2, y: 1.6 }, 1, reads).r, 'miss');
  assert.equal(shoot({ u: 1.2, y: 0.6 }, 0.6, rngOf(0.1)).r, 'goal');
  assert.ok(L.netDepth(0, GOAL) === 2 && L.netDepth(GOAL.height, GOAL) < 0.3);
});

test('planted feet slip less than 2 cm per step at walk, jog and sprint', () => {
  const heel = (f, out) => {
    // Sole contact point rebuilt from the ankle, the way the rig places it.
    const off = f.tip > 0.001 ? -0.075 : 0.1, a = f.pitch, along = off * Math.cos(a) + M.ANKLE * Math.sin(a);
    out.x = f.ax - Math.sin(f.yaw) * along; out.z = f.az - Math.cos(f.yaw) * along; out.kind = off;
    return out;
  };
  for (const h of [flat, (x, z) => -z * 0.3]) for (const v of [L.WALK, L.JOG, L.RUN]) for (const fps of [30, 60, 144]) {
    const g = M.createGait(), b = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: -v, vy: 0, grounded: true }, from = [null, null];
    let slip = 0, steps = 0;
    for (let i = 0; i < fps * 3; i++) {
      b.z -= v / fps; b.y = h(b.x, b.z);
      M.stepGait(g, b, 1 / fps, h);
      if (i < fps) continue;
      if (g.contact >= 0) steps++;
      g.feet.forEach((f, k) => {
        if (!f.planted) { from[k] = null; return; }
        const p = heel(f, {});
        if (from[k]?.kind !== p.kind) from[k] = p; else slip = Math.max(slip, Math.hypot(p.x - from[k].x, p.z - from[k].z));
      });
    }
    assert.ok(slip < 0.02, `${v} m/s at ${fps} fps slips ${slip}`);
    assert.ok(steps >= 5 && steps <= 12, `${steps} steps in 2 s at ${v} m/s`);
  }
});

test('leg IK is finite everywhere and reaches what it can', () => {
  const o = {};
  for (let x = -1.5; x <= 1.5; x += 0.25) for (let y = -1.5; y <= 1.5; y += 0.25) for (let z = -1.5; z <= 1.5; z += 0.25) {
    M.solveLeg(o, x, y, z);
    assert.ok(Number.isFinite(o.splay + o.hip + o.knee), `${x} ${y} ${z}`);
  }
  M.solveLeg(o, 0, -0.7, -0.2);
  const y = -M.THIGH * Math.cos(o.hip) - M.SHIN * Math.cos(o.hip - o.knee), z = -M.THIGH * Math.sin(o.hip) - M.SHIN * Math.sin(o.hip - o.knee);
  assert.ok(Math.hypot(y + 0.7, z + 0.2) < 1e-6);
});

test('springs settle without blowing up at dt 0.05', () => {
  for (const omega of [2, 13, 34, 90]) for (const zeta of [0.35, 1]) {
    const s = M.spring(0);
    for (let i = 0; i < 400; i++) { M.pull(s, 1, omega, zeta, 0.05); assert.ok(Math.abs(s.x) < 2.5); }
    assert.ok(Math.abs(s.x - 1) < 1e-3);
  }
});

test('coyote time and jump buffering forgive small mistakes', () => {
  const edge = (x, z) => (z < -1 ? -5 : 0), p = newPlayer();
  while (p.grounded) L.stepPlayer(p, { ...still, y: 1 }, 0, 1 / 60, edge, open);
  L.stepPlayer(p, { ...still, y: 1, jump: true }, 0, 1 / 60, edge, open);
  assert.ok(p.vy > 5);
  const q = { ...newPlayer(), y: 0.25, vy: -4, grounded: false };
  L.stepPlayer(q, { ...still, jump: true }, 0, 1 / 60, flat, open);
  assert.ok(q.vy < 0);
  let jumped = false;
  for (let i = 0; i < 8; i++) { L.stepPlayer(q, still, 0, 1 / 60, flat, open); jumped ||= q.vy > 5; }
  assert.ok(jumped);
});

test('the bus slides along a wall; being stuck is timed', () => {
  const wall = (p, r) => { p.x = Math.max(p.x, -4 + r); };
  const b = { x: 0, y: 0, z: 0, heading: 0.35, speed: 8, steer: 0 };
  for (let i = 0; i < 240; i++) L.stepBus(b, { throttle: 1, steer: 0 }, 1 / 60, flat, wall, 4.5);
  assert.ok(b.z < -15 && b.x > -3 && Math.abs(b.heading) < 0.1);
  const s = { x: 0, z: 0, t: 0 };
  for (let i = 0; i < 130; i++) L.stuckFor(s, { x: 0, z: 0 }, 1, 1 / 60);
  assert.ok(s.t > 2);
  assert.equal(L.stuckFor(s, { x: 0, z: 0 }, 0, 1 / 60), 0);
});

test('only the kick that settles the match is decisive, and its result is foreseen', () => {
  assert.ok(L.decides({ shots: 2, score: 2 }, 'goal') && L.decides({ shots: 3, score: 1 }, 'save'));
  assert.ok(!L.decides({ shots: 1, score: 1 }, 'goal') && !L.decides({ shots: 4, score: 3 }, 'goal'));
  assert.equal(L.foresee(L.kick({ u: 2.4, y: 1.2 }, 0.85), { u: -2, y: 1 }, GOAL), 'goal');
  assert.equal(L.foresee(L.kick({ u: 5, y: 1 }, 0.85), { u: 0, y: 1 }, GOAL), 'miss');
});
