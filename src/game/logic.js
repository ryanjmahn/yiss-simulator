// Pure game maths: no three.js, no DOM. Headings: 0 faces -z, positive turns left.
export const WALK = 2.6, JOG = 4.6, RUN = 7, GRAVITY = 20, JUMP = 7;
const CLIMB = 0.8, PROBE = 0.6, COYOTE = 0.1, BUFFER = 0.12;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const forward = h => [-Math.sin(h), -Math.cos(h)];
export const headingTo = (x, z, tx, tz) => Math.atan2(x - tx, z - tz);
export const angleDiff = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// A step along (dx, dz) is refused when the ground ahead rises faster than a person can climb.
function climbable(p, here, dx, dz, heightAt) {
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return true;
  const reach = heightAt(p.x + dx / d * PROBE, p.z + dz / d * PROBE);
  return reach - Math.max(p.y, here) <= CLIMB || reach <= here;
}

// input: {x: right, y: forward, run, jump}; yaw is where the camera looks.
export function stepPlayer(p, input, yaw, dt, heightAt, collide) {
  const len = Math.hypot(input.x, input.y), k = len > 1 ? 1 / len : 1, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const wx = (fx * input.y - fz * input.x) * k, wz = (fz * input.y + fx * input.x) * k;
  const amount = Math.min(1, len), here = heightAt(p.x, p.z), v = Math.hypot(p.vx, p.vz);
  // Full jog at once, then build to a sprint over about 0.7 s.
  p.pace = input.run ? clamp(Math.max(p.pace || 0, Math.min(v, RUN), JOG) + 3.6 * dt, JOG, RUN) : WALK;
  if (amount < 0.01) p.pace = 0;
  let speed = p.pace;
  p.pivot = p.grounded && amount > 0.3 && v > 3 && (p.vx * wx + p.vz * wz) < -0.4 * v * amount;
  if (amount > 0.01) {
    const slope = (heightAt(p.x + wx / amount * PROBE, p.z + wz / amount * PROBE) - here) / PROBE;
    speed *= 1 - clamp(slope, 0, 0.8) * 0.5;
    p.heading += angleDiff(p.heading, Math.atan2(-wx, -wz)) * damp(p.grounded ? 13 : 5, dt);
  }
  // Constant acceleration: crisp from rest, no exponential tail to skate on. Less of it in the air.
  const ex = wx * speed - p.vx, ez = wz * speed - p.vz, e = Math.hypot(ex, ez);
  const most = (p.grounded ? (amount < 0.01 ? 30 : p.pivot ? 36 : 30) : amount < 0.01 ? 2 : 11) * dt, share = e > most ? most / e : 1;
  p.vx += ex * share; p.vz += ez * share;

  // Try the full step, then each axis alone, so steep ground is slid along rather than stuck to.
  const dx = p.vx * dt, dz = p.vz * dt, ox = p.x, oz = p.z;
  if (climbable(p, here, dx, dz, heightAt)) { p.x += dx; p.z += dz; }
  else if (climbable(p, here, dx, 0, heightAt)) { p.x += dx; p.vz = 0; }
  else if (climbable(p, here, 0, dz, heightAt)) { p.z += dz; p.vx = 0; }
  else p.vx = p.vz = 0;
  collide(p, 0.35);

  // A press just before landing or just after leaving an edge still jumps.
  p.landed = false;
  p.coyote = p.grounded ? COYOTE : Math.max(0, (p.coyote || 0) - dt);
  p.buffer = input.jump ? BUFFER : Math.max(0, (p.buffer || 0) - dt);
  if (p.buffer > 0 && p.coyote > 0) { p.vy = JUMP; p.grounded = false; p.coyote = p.buffer = 0; }
  const ground = heightAt(p.x, p.z);
  if (p.grounded && p.y - ground < 0.5) { p.y = ground; p.vy = 0; }
  else {
    p.vy -= GRAVITY * dt;
    p.y += p.vy * dt;
    p.landed = !p.grounded && p.y <= ground;
    p.grounded = p.y <= ground;
    if (p.landed) p.fall = -p.vy;
    if (p.grounded) { p.y = ground; p.vy = 0; }
  }
  p.speed = dt > 0 ? Math.hypot(p.x - ox, p.z - oz) / dt : 0;
  return p;
}

export const BUS_MAX = 17;
export const AXLE = 2.7; // half the wheelbase
const contact = { x: 0, y: 0, z: 0 }, SPIN = 6.7; // squared radius of gyration of a 9 m bus
// throttle and steer are -1..1; positive steer turns left. b.wheel is the true front wheel angle.
export function stepBus(b, { throttle, steer }, dt, heightAt, collide, half = 4) {
  const braking = throttle && Math.sign(throttle) !== Math.sign(b.speed) && Math.abs(b.speed) > 0.3, before = b.speed;
  b.speed += throttle * (braking ? 16 : 6.5) * dt;
  b.speed -= b.speed * (throttle ? 0.12 : 0.8) * dt;
  if (!throttle && Math.abs(b.speed) < 0.15) b.speed = 0;
  b.speed = clamp(b.speed, -6, BUS_MAX);
  b.steer += (steer - b.steer) * damp(6, dt);
  b.wheel = b.steer * (0.74 - 0.46 * Math.abs(b.speed) / BUS_MAX);
  // The back axle follows the wheels; the middle swings about it.
  const spin = b.speed * Math.tan(b.wheel) / (2 * AXLE), ox = b.x, oz = b.z, oh = b.heading;
  let fx = -Math.sin(b.heading), fz = -Math.cos(b.heading);
  const dir = Math.sign(b.speed) * half, vx = fx * b.speed + fz * spin * AXLE, vz = fz * b.speed - fx * spin * AXLE;
  b.hit = false;
  if ((heightAt(b.x + vx * dt + fx * dir, b.z + vz * dt + fz * dir) - heightAt(b.x, b.z)) / half > 0.75) { b.speed *= -0.25; b.hit = true; return b; }
  b.x += vx * dt; b.z += vz * dt; b.heading += spin * dt;

  // Push out of walls as a rigid body: contacts away from the middle turn the bus along the wall.
  let nx = 0, nz = 0, left = 0;
  for (let pass = 0; pass < 6; pass++) {
    left = 0;
    for (let i = -1.5; i <= 1.5; i++) {
      const o = i / 1.5 * (half - 1.25);
      fx = -Math.sin(b.heading); fz = -Math.cos(b.heading);
      contact.x = b.x + fx * o; contact.z = b.z + fz * o; contact.y = b.y || 0;
      const cx = contact.x, cz = contact.z;
      collide(contact, 1.25);
      const px = contact.x - cx, pz = contact.z - cz, d = Math.hypot(px, pz);
      if (d < 1e-4) continue;
      left = Math.max(left, d); nx += px; nz += pz;
      const lat = px * fz - pz * fx, lon = px * fx + pz * fz, share = 1 / (1 + o * o / SPIN);
      b.heading += clamp(lat * o / SPIN * share, -0.06, 0.06);
      b.x += fx * lon + fz * lat * share; b.z += fz * lon - fx * lat * share;
    }
    if (left < 0.01) break;
  }
  const n = Math.hypot(nx, nz);
  if (n > 0.002) {
    // Lose only the speed that points into the wall, plus a little scraping.
    fx = -Math.sin(b.heading); fz = -Math.cos(b.heading);
    const into = -(fx * nx + fz * nz) / n * Math.sign(b.speed);
    if (into > 0) b.speed *= 1 - clamp(into * into * 14 * dt + (into > 0.85 ? 0.35 : 0), 0, 1);
    b.speed *= Math.exp(-0.5 * dt);
    b.hit = into > 0.2;
    if (left > 0.12) { b.x = ox; b.z = oz; b.heading = oh; b.speed = Math.abs(before) > 1 ? -b.speed * 0.15 : 0; } // pinned from both sides
  }
  return b;
}
// Seconds of pushing the pedal without getting anywhere.
export function stuckFor(s, b, throttle, dt) {
  if (!throttle || Math.hypot(b.x - s.x, b.z - s.z) > 0.6) { s.x = b.x; s.z = b.z; s.t = 0; } else s.t += dt;
  return s.t;
}

// Pushes a circle out of an oriented box (the parked bus).
export function pushOutOfBox(p, r, box, halfW, halfL) {
  const fx = -Math.sin(box.heading), fz = -Math.cos(box.heading), dx = p.x - box.x, dz = p.z - box.z;
  const along = dx * fx + dz * fz, side = -dx * fz + dz * fx;
  const a = halfL + r - Math.abs(along), s = halfW + r - Math.abs(side);
  if (a <= 0 || s <= 0) return;
  const da = a < s ? a * Math.sign(along || 1) : 0, ds = a < s ? 0 : s * Math.sign(side || 1);
  p.x += da * fx - ds * fz;
  p.z += da * fz + ds * fx;
}

// Nearest open, fairly level spot to (x, z), searched in rings from r0, trying the side facing `towards` first.
export function safeSpot(x, z, heightAt, collide, r0 = 0, radius = 1, towards = [x, z]) {
  const side = Math.atan2(towards[1] - z, towards[0] - x), y0 = heightAt(x, z);
  for (let r = r0; r < 120; r += 1.5) {
    const n = Math.max(1, Math.round(r * 2));
    for (let i = 0; i < n; i++) {
      const a = side + (i % 2 ? 1 : -1) * Math.ceil(i / 2) / n * 2 * Math.PI;
      const c = { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }, cx = c.x, cz = c.z;
      c.y = heightAt(cx, cz);
      collide(c, radius);
      if (Math.hypot(c.x - cx, c.z - cz) > 1e-4) continue;
      if (r < r0 + 8 && Math.abs(c.y - y0) > 0.6) continue; // stay on the same terrace if there is room
      const level = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => Math.abs(heightAt(cx + i, cz + j) - c.y) < 0.6);
      if (level) return { x: cx, z: cz };
    }
  }
  return { x, z };
}

export function pathLength(pts) {
  let l = 0;
  for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return l;
}

// n points evenly spaced around a closed loop, starting at pts[start]; the last is the start itself.
export function loopCheckpoints(pts, start, n) {
  const loop = [...pts.slice(start), ...pts.slice(0, start + 1)], step = pathLength(loop) / n, out = [];
  let need = step;
  for (let i = 1; i < loop.length; i++) {
    let [ax, az] = loop[i - 1];
    const [bx, bz] = loop[i];
    let d = Math.hypot(bx - ax, bz - az);
    while (d >= need - 1e-6 && d > 0) {
      ax += (bx - ax) * need / d; az += (bz - az) * need / d;
      out.push([ax, az]);
      d -= need; need = step;
    }
    need -= d;
  }
  return out.slice(0, n);
}

export function shuffle(a, rng = Math.random) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Clocks come from the route so any random order is fair. Doors allow for detours and slopes.
export const doorClock = len => Math.round(8 + len * 1.35 / (RUN * 0.85));
// 5.5 m/s: keyboard drivers average about 7 with corners, and need room for a mistake.
export const busClock = len => Math.round(12 + len / 5.5);

// done: null | 'won' | 'lost' | 'cancelled'
export const newRace = (id, targets, time, radius) => ({ id, targets, radius, timeLeft: time, score: 0, done: null });
export function tickRace(m, dt, pos, mode) {
  if (m.done || mode !== 'play') return m;
  m.timeLeft = Math.max(0, m.timeLeft - dt);
  const t = m.targets[m.score];
  if (pos && Math.hypot(pos.x - t.x, pos.z - t.z) < m.radius) m.score++;
  if (m.score === m.targets.length) m.done = 'won';
  else if (m.timeLeft === 0) m.done = 'lost';
  return m;
}
export const newPenalties = () => ({ id: 'penalty-kicks', shots: 0, score: 0, timeLeft: null, done: null });
export function recordShot(m, result) {
  if (m.done) return m;
  m.shots++;
  if (result === 'goal') m.score++;
  if (m.shots === 5) m.done = m.score >= 3 ? 'won' : 'lost';
  return m;
}
export function cancelRun(m) { m.done ??= 'cancelled'; return m; }

export const CHARGE_TIME = 1.1, BALL_R = 0.11, SPOT = 11;
// Shooter's frame: u right, y up, d distance to the goal line. Overcharged shots rise.
// Hit hard towards a corner, the ball starts wide and curls back in.
export function kick(aim, power, dist = SPOT) {
  const speed = 11 + 17 * power, t = dist / speed;
  const y = aim.y + Math.max(0, power - 0.88) * 14;
  const au = clamp(aim.u, -3, 3) * -1.8 * power;
  return { u: 0, y: BALL_R, d: dist, au, vu: aim.u / t - 0.5 * au * t, vy: (y - BALL_R + 4.9 * t * t) / t, vd: -speed };
}
export function stepBall(b, dt) {
  b.vy -= 9.8 * dt; b.vu += (b.au || 0) * dt;
  b.u += b.vu * dt; b.y += b.vy * dt; b.d += b.vd * dt;
  if (b.y < BALL_R) {
    b.y = BALL_R;
    b.vy = Math.abs(b.vy) > 0.6 ? Math.abs(b.vy) * 0.55 : 0;
    const f = Math.exp(-1.2 * dt); b.vu *= f; b.vd *= f; if (b.d < SPOT - 1) b.au = 0;
  }
  return b;
}
// Where the keeper dives: usually reads the shot, imperfectly, and sometimes guesses wrong.
export function keeperGuess(aim, goal, rng = Math.random) {
  if (rng() < 0.22) return { u: -Math.sign(aim.u || 1) * goal.width * 0.3, y: 0.6 };
  return { u: clamp(aim.u + (rng() - 0.5) * goal.width * 0.16, -goal.width / 2, goal.width / 2), y: clamp(aim.y, 0.3, goal.height) };
}
export const keeperAt = (guess, t, goal) => {
  const max = Math.max(0, t - 0.22) * goal.width * 0.62;
  return clamp(guess.u, -max, max);
};
// The net slopes from the bar down to the ground 2 m behind the line.
export const netDepth = (y, goal) => 2 * clamp(1 - y / goal.height, 0.08, 1);
export function shotResult(ball, keeperU, goal) {
  if (Math.abs(ball.u) > goal.width / 2 - BALL_R || ball.y > goal.height - BALL_R) return 'miss';
  const reach = goal.width * 0.14, high = goal.height * 0.95;
  return Math.abs(ball.u - keeperU) < reach && ball.y < high ? 'save' : 'goal';
}
// The result a shot is about to have, by flying a copy of it.
export function foresee(shot, guess, goal) {
  const b = { ...shot };
  let t = 0;
  while (b.d > 0 && t < 5) { stepBall(b, 1 / 240); t += 1 / 240; }
  return shotResult(b, keeperAt(guess, t, goal), goal);
}
// True for the one kick that settles the match: the third goal or the third failure.
export const decides = (m, result) => (result === 'goal' ? m.score === 2 : m.shots - m.score === 2);
