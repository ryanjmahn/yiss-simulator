import * as THREE from 'three';
import { BUS_MAX, JOG, RUN, angleDiff, clamp, damp } from './logic.js';
import { pull, smooth, smoother, spring } from './motion.js';

export const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

// Third-person camera. solid(x, y, z) says whether a wall fills that point.
export function createCamera({ camera, heightAt, solid }) {
  const view = { yaw: 0, pitch: -0.1, dist: 5, idle: 9, snap: true };
  const fx = spring(), fy = spring(), fz = spring(), side = spring(0.42), near = spring(5), fov = spring(60), dip = spring(), lead = spring();
  const target = new THREE.Vector3(), eye = new THREE.Vector3();
  const from = new THREE.Vector3(), fromQ = new THREE.Quaternion(), toQ = new THREE.Quaternion(), matrix = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
  const move = { t: 0, dur: 0, arc: 0, crane: false };
  const set = (s, x) => { s.x = x; s.v = 0; };

  function lens(to, dt, omega = 7) {
    if (calm.matches) to = Math.min(to, 60);
    if (view.snap || calm.matches) set(fov, to); else pull(fov, to, omega, 1, dt);
    if (Math.abs(camera.fov - fov.x) > 0.01) { camera.fov = fov.x; camera.updateProjectionMatrix(); }
  }
  return {
    view, lens,
    face(yaw, pitch = -0.08) { view.yaw = yaw; view.pitch = pitch; view.snap = true; },
    land(speed) { if (!calm.matches) dip.v -= clamp(speed - 3, 0, 14) * 0.22; },
    // Glide from wherever the camera is now to wherever the next frames want it.
    sweep(dur, arc = 0) {
      if (calm.matches) { move.dur = 0; return; }
      from.copy(camera.position); fromQ.copy(camera.quaternion);
      move.t = 0; move.dur = dur; move.arc = arc; move.crane = false;
    },
    // Arrive from above and behind.
    crane(dur) { move.t = 0; move.dur = calm.matches ? 0 : dur; move.arc = 0; move.crane = true; },
    stop() { move.dur = 0; },
    get moving() { return move.dur > 0; },
    settle(dt) {
      if (!move.dur) return;
      if (move.crane) {
        move.crane = false;
        from.set(camera.position.x + Math.sin(view.yaw) * 13, camera.position.y + 15, camera.position.z + Math.cos(view.yaw) * 13);
        fromQ.setFromRotationMatrix(matrix.lookAt(from, target, UP));
      }
      move.t += dt;
      const k = move.t / move.dur;
      if (k >= 1) { move.dur = 0; return; }
      // Height comes down last, so the path passes over roofs and settles in behind the player.
      const flat = smoother(Math.min(1, k * 1.12)), drop = smoother(k);
      toQ.copy(camera.quaternion); eye.copy(camera.position);
      camera.position.set(from.x + (eye.x - from.x) * flat, from.y + (eye.y - from.y) * (from.y > eye.y ? drop : flat) + Math.sin(Math.PI * flat) * move.arc, from.z + (eye.z - from.z) * flat);
      camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.5);
      camera.quaternion.slerpQuaternions(fromQ, toQ, flat);
    },
    // p: {x, y, z, vx, vz, speed, heading}
    follow(dt, look, turn, tilt, sensitivity, p, driving) {
      view.yaw -= look.dx * 0.0024 * sensitivity + turn * 2.2 * dt;
      view.pitch = clamp(view.pitch - look.dy * 0.002 * sensitivity + tilt * 1.3 * dt, -1.25, 0.55);
      view.dist = clamp(view.dist * Math.exp(look.wheel * 0.001), 2, 14);
      view.idle = look.dx || look.dy ? 0 : view.idle + dt;
      const fast = driving ? Math.abs(p.speed) / BUS_MAX : smooth((p.speed - JOG) / (RUN - JOG));
      if (driving && view.idle > 1.2 && p.speed > -0.5) {
        // Swing into the bend a little before the bus does.
        view.yaw += angleDiff(view.yaw, p.heading + (p.wheel || 0) * 0.35 * Math.min(1, fast * 4)) * damp(1.6 + 1.8 * fast, dt);
        view.pitch += (-0.17 - view.pitch) * damp(2, dt);
      }
      lens(60 + (driving ? 9 : 8) * fast, dt);

      // Over the right shoulder unless a wall is there; aim slightly ahead of where the player is going.
      const rx = Math.cos(view.yaw), rz = -Math.sin(view.yaw), up = driving ? 2.5 : 1.42;
      const room = driving || solid(p.x + rx * 0.75, p.y + up, p.z + rz * 0.75) ? 0 : 0.42, ahead = driving ? 0.26 : 0.2;
      const wx = p.x + p.vx * ahead, wy = p.y + up, wz = p.z + p.vz * ahead;
      if (view.snap) { set(fx, wx); set(fy, wy); set(fz, wz); set(side, room); set(dip, 0); set(lead, 0); }
      else {
        const omega = driving ? 13 - 4 * fast : 13;
        pull(fx, wx, omega, 1, dt); pull(fz, wz, omega, 1, dt); pull(fy, wy, driving ? 10 : 11, 1, dt); pull(side, room, 6, 1, dt); pull(dip, 0, 11, 0.7, dt);
      }
      target.set(fx.x + rx * side.x, fy.x + dip.x, fz.x + rz * side.x);

      const dist = driving ? view.dist + 7 + 2 * fast : view.dist, c = Math.cos(view.pitch);
      const bx = Math.sin(view.yaw) * c, by = -Math.sin(view.pitch), bz = Math.cos(view.yaw) * c;
      // Thin things such as railings and trunks may pass between; walls and ground pull the camera in.
      let clear = dist, hits = 0;
      for (let d = 0.35; d <= dist + 0.35; d += 0.35) {
        const e = Math.min(d, dist), x = target.x + bx * e, y = target.y + by * e, z = target.z + bz * e, ground = y < heightAt(x, z) + 0.25;
        hits = ground || solid(x, y, z) ? hits + 1 : 0;
        if (ground || hits === 4 || (hits && e === dist)) { clear = e - 0.35 * hits; break; }
      }
      clear = Math.max(0.5, clear);
      if (view.snap) set(near, clear); else pull(near, clear, clear < near.x ? 20 : 4, 1, dt);
      if (near.x > clear + 0.9) set(near, clear + 0.9); // never deep inside a wall
      camera.position.set(target.x + bx * near.x, target.y + by * near.x, target.z + bz * near.x);
      camera.position.y = Math.max(camera.position.y, heightAt(camera.position.x, camera.position.z) + 0.35);
      camera.lookAt(target);
      view.snap = false;
      return near.x;
    },
  };
}

// Title flyover: orbits each landmark and glides to the next. Both ends keep moving, so nothing jerks.
export function createFlyover({ camera, heightAt, tour, onArrive }) {
  const HOLD = 9, floor = spring();
  const shot = () => ({ eye: new THREE.Vector3(), at: new THREE.Vector3() }), a = shot(), b = shot();
  let i = 0, last = -1, t = 0, angle = 0.8, fresh = true;
  function frame(out, l) {
    const tower = l.id === 'n-seoul-tower', far = !tower && Math.hypot(l.x, l.z) > 120, R = tower ? 260 : far ? 95 : 72, y = heightAt(l.x, l.z);
    out.eye.set(l.x + Math.sin(angle) * R, y + (tower ? 150 : far ? 48 : 40), l.z + Math.cos(angle) * R);
    out.at.set(l.x, y + (tower ? 90 : 5), l.z);
    return out;
  }
  return {
    id: () => tour[i].id,
    restart() { last = -1; t = 0; fresh = true; },
    update(dt) {
      t += dt;
      if (!calm.matches) angle += dt * 0.035;
      frame(b, tour[i]);
      let travel = 0;
      if (last >= 0 && !calm.matches) {
        frame(a, tour[last]);
        const gap = Math.hypot(a.eye.x - b.eye.x, a.eye.z - b.eye.z), s = smoother(t / (travel = clamp(gap / 90, 4, 13)));
        b.eye.lerpVectors(a.eye, b.eye, s); b.at.lerpVectors(a.at, b.at, s);
        b.eye.y += Math.sin(s * Math.PI) ** 2 * gap * 0.06;
      }
      const low = Math.max(0, heightAt(b.eye.x, b.eye.z) + 28 - b.eye.y);
      if (fresh) { floor.x = low; floor.v = 0; fresh = false; } else pull(floor, low, 2.5, 1, dt);
      b.eye.y += floor.x;
      camera.position.copy(b.eye); camera.lookAt(b.at);
      if (t > travel + HOLD) { last = i; i = (i + 1) % tour.length; t = 0; if (calm.matches) fresh = true; onArrive(tour[i].id); }
    },
  };
}
