// Pure motion maths: springs, two-bone IK and a gait whose feet are planted in the world. No three.js.
// Feet, not joint angles, drive the cycle: a planted foot keeps its world position until it lifts.
export const THIGH = 0.42, SHIN = 0.39, ANKLE = 0.09, HIP_X = 0.088, HIP_Y = -0.02;
const LEG = (THIGH + SHIN) * 0.998, HEEL = 0.075, BALL = 0.1;
const STAND = THIGH + SHIN + ANKLE - HIP_Y - 0.012;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const smoother = t => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const mix = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (k, dt) => 1 - Math.exp(-k * dt);

// Implicit spring: stable for any stiffness and step. zeta 1 is critically damped.
export const spring = (x = 0) => ({ x, v: 0 });
export function pull(s, target, omega, zeta, dt) {
  const w = omega * dt;
  s.v = (s.v + w * omega * (target - s.x)) / (1 + 2 * zeta * w + w * w);
  s.x += s.v * dt;
  return s.x;
}

// Leg hanging along -y from the hip, knee bending forward (-z). Writes {splay, hip, knee} for a target ankle.
export function solveLeg(out, x, y, z) {
  const reach = Math.hypot(x, y, z), d = clamp(reach || 1e-4, Math.abs(THIGH - SHIN) + 0.02, LEG);
  const flat = Math.hypot(x, y);
  out.splay = flat > 1e-6 ? Math.atan2(x, -y) : 0;
  const inner = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
  out.hip = Math.atan2(-z, flat) + inner;
  out.knee = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
  return out;
}

// Stance length, duty and cycle time for a speed: walk to 2.6 m/s, jog about 4.6, sprint 7.
export function pace(out, v) {
  const jog = smooth((v - 2.7) / 1.7), sprint = smooth((v - 4.6) / 2.4);
  out.duty = mix(mix(0.62 - 0.07 * smooth(v / 2.6), 0.37, jog), 0.27, sprint);
  out.stance = v < 2.6 ? 0.84 * Math.pow(Math.max(v, 0.15) / 2.6, 0.55) : mix(0.84, 0.88, jog);
  out.cycle = out.stance / (Math.max(v, 0.15) * out.duty);
  out.lift = mix(mix(0.07, 0.17, jog), 0.3, sprint);
  out.strike = mix(mix(0.34, 0.16, jog), 0.03, sprint);
  out.push = mix(mix(0.8, 0.9, jog), 1.0, sprint);
  out.drop = mix(mix(0.034 * smooth(v / 2.6), 0.06, jog), 0.085, sprint);
  out.bob = mix(mix(0.012 * smooth(v / 2.6), -0.026, jog), -0.032, sprint);
  out.width = mix(mix(0.1 - 0.025 * smooth(v / 2.6), 0.055, jog), 0.035, sprint);
  return out;
}

const newFoot = side => ({
  side, planted: true, timed: false, u: 0, dur: 0.26, tip: 0, tip0: 0,
  x: 0, y: 0, z: 0, yaw: 0, slope: 0, tilt: 0, // sole point under the ankle
  fx: 0, fy: 0, fz: 0, fyaw: 0, fslope: 0, ftilt: 0, // where it lifted from
  lx: 0, ly: 0, lz: 0, // body frame, used in the air
  ax: 0, ay: 0, az: 0, pitch: 0, // ankle and world pitch, the IK target
});
export function createGait() {
  return {
    feet: [newFoot(-1), newFoot(1)], phase: 0, moving: false, airborne: false, move: 0, speed: 0, turn: 0, lead: 0,
    p: pace({}, 0), y: spring(STAND), rootY: spring(0), crouch: 0, bank: 0, shift: 0,
    hipX: 0, hipZ: 0, hipY: STAND, yaw: 0, roll: 0, sway: 0, contact: -1, px: 0, pz: 0, ph: 0, ready: false, tempo: 0,
    free: [false, false], // legs posed by hand, e.g. the kicking leg
    pin: null, // {i, x, z, yaw}: where foot i must stand until released
  };
}

// Ankle position from the sole: heel is the pivot while the toe is up, the ball while the heel is up.
export function ankleOf(f) {
  const off = f.tip > 0 ? -HEEL : BALL, a = f.tip + f.slope, c = Math.cos(a), s = Math.sin(a);
  const along = off * Math.cos(f.slope) - off * c - ANKLE * s, up = off * Math.sin(f.slope) - off * s + ANKLE * c;
  f.ax = f.x - Math.sin(f.yaw) * along; f.az = f.z - Math.cos(f.yaw) * along; f.ay = f.y + up; f.pitch = a;
}
function settle(f, heightAt) {
  const sx = -Math.sin(f.yaw), sz = -Math.cos(f.yaw);
  const toe = heightAt(f.x + sx * BALL, f.z + sz * BALL), heel = heightAt(f.x - sx * HEEL, f.z - sz * HEEL);
  f.slope = Math.atan2(toe - heel, BALL + HEEL);
  f.tilt = clamp(Math.atan2(heightAt(f.x - sz * 0.05, f.z + sx * 0.05) - heightAt(f.x + sz * 0.05, f.z - sx * 0.05), 0.1), -0.35, 0.35);
  if (Math.abs(f.slope) > 0.6) { f.slope = 0; f.y = Math.max(toe, heel); } // straddling a kerb: stand on the upper edge
  else f.y = (toe * HEEL + heel * BALL) / (HEEL + BALL);
}
function lift(f, timed, dur) {
  f.planted = false; f.timed = timed; f.u = 0; f.dur = dur; f.tip0 = f.tip;
  f.fx = f.x; f.fy = f.y; f.fz = f.z; f.fyaw = f.yaw; f.fslope = f.slope; f.ftilt = f.tilt;
}
const goal = { x: 0, z: 0, yaw: 0 };
function aim(g, b, f, ahead, front) {
  const h = b.heading + g.turn * ahead * 0.6, w = f.side * (g.moving ? g.p.width : 0.105), v = g.speed > 0.05 ? g.speed : 1;
  goal.x = b.x + b.vx * ahead + Math.cos(h) * w + (b.vx / v) * front;
  goal.z = b.z + b.vz * ahead - Math.sin(h) * w + (b.vz / v) * front;
  goal.yaw = h - f.side * (g.moving ? 0.06 : 0.17);
  if (!g.moving) { goal.x += Math.sin(h) * f.side * 0.03; goal.z += Math.cos(h) * f.side * 0.03; }
}
const frac = x => x - Math.floor(x);

export function plantFeet(g, b, heightAt) {
  for (const f of g.feet) {
    aim(g, b, f, 0, 0);
    f.x = goal.x; f.z = goal.z; f.yaw = goal.yaw; f.planted = true; f.tip = 0;
    settle(f, heightAt); ankleOf(f);
  }
}
export function resetGait(g, b, heightAt) {
  g.moving = g.airborne = false; g.move = g.speed = g.turn = g.crouch = g.bank = 0;
  g.rootY.x = b.y; g.rootY.v = 0; g.y.x = STAND; g.y.v = 0; g.px = b.x; g.pz = b.z; g.ph = b.heading; g.ready = true;
  plantFeet(g, b, heightAt);
}

// b: {x, y, z, heading, vx, vz, vy, grounded}. Updates feet and pelvis; g.contact is the foot that landed, or -1.
const mid = { x: 0, y: 0, z: 0, heading: 0, vx: 0, vz: 0, vy: 0, grounded: true };
export function stepGait(g, b, dt, heightAt) {
  if (!g.ready || Math.hypot(b.x - g.px, b.z - g.pz) > 3) resetGait(g, b, heightAt);
  const n = Math.max(1, Math.ceil(dt * 60 - 0.01)), ox = g.px, oz = g.pz, oh = g.ph, dh = wrap(b.heading - oh);
  let landed = -1;
  mid.vx = b.vx; mid.vz = b.vz; mid.vy = b.vy; mid.y = b.y; mid.grounded = b.grounded;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    mid.x = mix(ox, b.x, k); mid.z = mix(oz, b.z, k); mid.heading = oh + dh * k;
    substep(g, mid, dt / n, dt > 0 ? dh / dt : 0, heightAt);
    if (g.contact >= 0) landed = g.contact;
  }
  g.px = b.x; g.pz = b.z; g.ph = b.heading; g.contact = landed;
  pelvis(g, b, dt);
}

function substep(g, b, dt, turn, heightAt) {
  g.contact = -1;
  const v = Math.hypot(b.vx, b.vz), was = g.moving;
  g.speed = v;
  g.turn += (clamp(turn, -9, 9) - g.turn) * damp(12, dt);
  g.moving = b.grounded && v > (was ? 0.12 : 0.25);
  // Cadence dies away more slowly than speed, so a stop is stepped out instead of hanging mid-stride.
  g.tempo = Math.max(v, g.tempo * (1 - damp(4, dt)));
  pace(g.p, g.tempo); const brisk = g.p.cycle;
  pace(g.p, v); g.p.cycle = Math.min(g.p.cycle, brisk);
  const { duty, cycle, stance } = g.p;

  if (!b.grounded) return air(g, b, dt);
  if (g.airborne) {
    g.airborne = false; g.lead = 1 - g.lead;
    for (const f of g.feet) { f.planted = true; f.tip = 0; settle(f, heightAt); }
    g.phase = g.lead ? 0.5 : 0; g.contact = g.lead;
    if (g.moving) lift(g.feet[1 - g.lead], false, 0);
  }
  if (g.moving && !was) {
    // Push off at once with whichever foot trails, or carry on with one already in the air.
    const back = f => (f.x - b.x) * b.vx + (f.z - b.z) * b.vz, [l, r] = g.feet;
    const i = !l.planted ? 0 : !r.planted ? 1 : back(l) < back(r) ? 0 : 1, f = g.feet[i];
    g.phase = frac(duty + (f.planted ? 0 : f.u * (1 - duty)) + (i ? 0.5 : 0));
    if (f.planted) lift(f, false, 0); else f.timed = false;
  }
  if (g.moving) g.phase = frac(g.phase + dt / cycle);

  for (let i = 0; i < 2; i++) {
    const f = g.feet[i], at = frac(g.phase + (i ? 0.5 : 0)), pinned = g.pin?.i === i;
    if (g.free[i]) {
      aim(g, b, f, 0, 0);
      f.x = goal.x; f.z = goal.z; f.yaw = goal.yaw; f.y = heightAt(f.x, f.z) + 0.1; f.tip = f.slope = f.tilt = 0;
      lift(f, true, 0.3); f.u = 0.5;
      continue;
    }
    if (pinned && f.planted && Math.hypot(f.x - g.pin.x, f.z - g.pin.z) > 0.02) lift(f, true, 0.16);
    if (pinned && f.planted) f.tip -= f.tip * damp(16, dt);
    else if (g.moving) {
      if (f.planted && at >= duty) lift(f, false, 0);
      else if (f.planted) {
        const s = at / duty, off = 0.52 - 0.2 * smooth((v - 3) / 3);
        f.tip = s < 0.16 ? g.p.strike * (1 - s / 0.16) : -g.p.push * smooth((s - off) / (1 - off)) ** 1.25;
      }
    } else if (f.planted) {
      f.tip -= f.tip * damp(16, dt);
      const o = g.feet[1 - i];
      aim(g, b, f, 0, 0);
      const e = Math.hypot(goal.x - f.x, goal.z - f.z), eo = o.planted ? miss(g, b, o) : 0;
      if (o.planted && e >= eo && (e > 0.09 || Math.abs(wrap(goal.yaw - f.yaw)) > 0.42)) lift(f, true, 0.24 + 0.1 * clamp(e, 0, 0.5));
    } else if (!f.timed) { f.timed = true; f.dur = 0.22; }
    if (!f.planted) {
      const late = !f.timed && at < duty;
      f.u = f.timed ? f.u + dt / f.dur : late ? 1 : (at - duty) / (1 - duty);
      const left = f.timed ? (1 - Math.min(1, f.u)) * f.dur : (1 - f.u) * (1 - duty) * cycle;
      aim(g, b, f, left, g.moving && !f.timed ? stance * 0.41 : 0);
      if (pinned) { goal.x = g.pin.x; goal.z = g.pin.z; goal.yaw = g.pin.yaw; }
      if (f.u >= 1) {
        f.x = goal.x; f.z = goal.z; f.yaw = goal.yaw; f.planted = true; f.timed = false;
        f.tip = g.moving ? g.p.strike : 0;
        settle(f, heightAt); g.contact = g.lead = i;
      } else {
        const e = smoother(0.06 + f.u * 0.94) * 0.8 + 0.2 * f.u, size = clamp(Math.hypot(goal.x - f.fx, goal.z - f.fz) * 2.2, 0.35, 1);
        f.x = mix(f.fx, goal.x, e); f.z = mix(f.fz, goal.z, e); f.yaw = f.fyaw + wrap(goal.yaw - f.fyaw) * smooth(f.u);
        const ground = heightAt(f.x, f.z), arc = Math.sin(Math.PI * Math.pow(f.u, 0.78));
        const high = f.timed ? 0.07 * size : g.p.lift;
        f.y = Math.max(mix(f.fy, heightAt(goal.x, goal.z), e), ground) + high * arc;
        f.slope = f.fslope * (1 - e); f.tilt = f.ftilt * (1 - e);
        const curl = f.timed ? 0.1 : 0.9 * smooth((v - 2.4) / 3);
        f.tip = mix(f.tip0, g.moving ? g.p.strike : 0, smooth(f.u * 1.05)) - curl * Math.sin(Math.PI * f.u) * (1 - f.u);
      }
    }
  }
}
function miss(g, b, f) {
  aim(g, b, f, 0, 0);
  const e = Math.hypot(goal.x - f.x, goal.z - f.z);
  aim(g, b, g.feet[f.side < 0 ? 1 : 0], 0, 0); // put the caller's goal back
  return e;
}
// Tuck on the way up, then reach for the ground.
function air(g, b, dt) {
  const c = Math.cos(b.heading), s = Math.sin(b.heading), k = damp(g.airborne ? 13 : 0, dt), reach = smooth((1.5 - b.vy) / 6), run = clamp(g.speed / 6, 0, 1);
  if (!g.airborne) {
    g.airborne = true;
    for (const f of g.feet) { const dx = f.x - b.x, dz = f.z - b.z; f.lx = dx * c - dz * s; f.lz = dx * s + dz * c; f.ly = f.y - b.y; f.planted = false; }
  }
  for (let i = 0; i < 2; i++) {
    const f = g.feet[i], front = i === 1 - g.lead;
    const tz = front ? mix(-0.2 - 0.14 * run, -0.14 - 0.1 * run, reach) : mix(0.16 + 0.2 * run, 0.05, reach);
    f.lx += (f.side * 0.1 - f.lx) * k; f.lz += (tz - f.lz) * k;
    f.ly += ((front ? mix(0.36, 0.03, reach) : mix(0.2, 0.05, reach)) - f.ly) * k;
    f.tip += ((front ? mix(-0.25, 0.12, reach) : mix(-0.95, -0.2, reach)) - f.tip) * k;
    f.slope -= f.slope * k; f.tilt -= f.tilt * k;
    f.x = b.x + f.lx * c + f.lz * s; f.z = b.z - f.lx * s + f.lz * c; f.y = b.y + f.ly; f.yaw = b.heading - f.side * 0.08;
  }
}

const spread = (g, f) => {
  const w = f.side * HIP_X;
  return Math.hypot(f.ax - (g.hipX + Math.cos(g.yawW) * w), f.az - (g.hipZ - Math.sin(g.yawW) * w));
};
const ceiling = (g, f) => f.ay + Math.sqrt(Math.max(0.05, LEG * LEG * 0.996 - spread(g, f) ** 2)) - HIP_Y * Math.cos(g.roll) - f.side * HIP_X * Math.sin(g.roll);

function pelvis(g, b, dt) {
  const run = smooth((g.speed - 2.7) / 3.5), [l, r] = g.feet;
  g.move += ((g.moving ? 1 : 0) - g.move) * damp(g.moving ? 14 : 9, dt);
  // Cosine of the cycle: 1 as the left foot lands in front, -1 as the right does.
  g.sway = Math.cos(2 * Math.PI * g.phase) * g.move;
  const stand = Math.sin(2 * Math.PI * (g.phase + 0.02)) * g.move; // weight over the left foot, then the right
  pull(g.rootY, b.y, b.grounded ? 24 : 90, 1, dt);
  if (!b.grounded || Math.abs(g.rootY.x - b.y) > 0.6) { g.rootY.x = b.y; g.rootY.v = 0; }
  g.yaw = -g.sway * mix(0.13, 0.2, run);
  g.roll = -stand * mix(0.05, 0.075, run); // the free side drops
  const side = -stand * mix(0.026, 0.014, run) + g.shift * (1 - g.move) - g.bank * 0.32;
  const c = Math.cos(b.heading), s = Math.sin(b.heading), back = g.crouch * 0.35 + 0.012 * g.move;
  g.hipX = b.x + c * side + s * back; g.hipZ = b.z - s * side + c * back;
  g.yawW = b.heading + g.yaw;

  const beat = Math.cos(4 * Math.PI * (g.phase - g.p.duty / 2));
  const want = STAND - (g.p.drop - g.p.bob * beat) * g.move - g.crouch - Math.abs(g.bank) * 0.08 - Math.abs(g.shift) * 0.1;
  pull(g.y, want, 34, 1, dt);
  let top = Infinity;
  for (const f of g.feet) {
    ankleOf(f);
    if (!f.planted) continue;
    // A leg at full stretch rolls further onto the ball before it drags the hips down.
    for (let i = 0; i < 9 && f.tip <= 0 && f.tip > -1.2 && ceiling(g, f) < g.rootY.x + g.y.x - 0.02; i++) { f.tip -= 0.09; ankleOf(f); }
    // Left behind by a sudden change of direction: pick the foot up and step.
    if (b.grounded && ceiling(g, f) < g.rootY.x + want - 0.13 && g.pin?.i !== (f.side > 0 ? 1 : 0) && Math.abs(g.rootY.x - b.y) < 0.05) { lift(f, true, 0.17); continue; }
    top = Math.min(top, ceiling(g, f));
  }
  if (b.grounded && g.rootY.x + g.y.x > top) { g.y.x = top - g.rootY.x; g.y.v = Math.min(g.y.v, 0); }
  g.y.x = Math.max(g.y.x, 0.45);
  g.hipY = g.rootY.x + g.y.x;
}
