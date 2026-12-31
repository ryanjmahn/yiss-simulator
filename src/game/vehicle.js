import * as THREE from 'three';
import { buildBus } from '../world/bus.js';
import { AXLE, clamp, damp, headingTo, stepBus, stuckFor } from './logic.js';
import { pull, spring } from './motion.js';

export const DOOR = { x: 1.24, z: -3.7, w: 0.95, y: 0.6, h: 2 }; // on the right-hand side, in the bus's own frame

export function createVehicle({ scene, world, stop }) {
  const { heightAt, collide } = world, route = world.busRoute || [];
  const group = buildBus();
  scene.add(group);
  const wheels = group.children.filter(o => o.name === 'wheel'), shell = group.getObjectByName('body') || group;
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3()), halfW = size.x / 2, halfL = size.z / 2;
  for (const w of wheels) w.rotation.order = 'YXZ'; // steer, then roll
  group.rotation.order = 'YXZ';

  const flat = color => new THREE.MeshLambertMaterial({ color });
  const brakes = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([-0.98, 0.98].flatMap(x =>
    [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].map(([i, j]) => new THREE.Vector3(x + i * 0.13, 1.19 + j * 0.2, halfL + 0.012)))),
    new THREE.MeshBasicMaterial({ color: 0xff2a22, toneMapped: false }));
  brakes.visible = false;
  // Folding door: a dark opening with two leaves hinged on its edges.
  const doorway = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w, DOOR.h).rotateY(Math.PI / 2), flat(0x0d1216));
  doorway.position.set(DOOR.x + 0.016, DOOR.y + DOOR.h / 2, DOOR.z);
  const leaves = [-1, 1].map(s => {
    const hinge = new THREE.Group(), w = DOOR.w / 2;
    hinge.position.set(DOOR.x + 0.03, DOOR.y + DOOR.h / 2, DOOR.z + s * w);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.03, DOOR.h, w), flat(0x20262b)), pane = new THREE.Mesh(new THREE.BoxGeometry(0.036, DOOR.h - 0.2, w - 0.12), flat(0x4d6c77));
    frame.position.z = pane.position.z = -s * w / 2;
    frame.castShadow = true;
    hinge.add(frame, pane);
    return hinge;
  });
  shell.add(brakes, doorway, ...leaves);

  const drive = { x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0, wheel: 0, hit: false, vx: 0, vz: 0 };
  const heave = spring(), pitch = spring(), roll = spring(), door = spring(), slopeX = spring(), slopeZ = spring(), rise = spring(), stuck = { x: 0, z: 0, t: 0 };
  let before = 0, wasHeading = 0, wantDoor = 0, bump = 0;
  const probe = { x: 0, y: 0, z: 0 };

  const headingAt = i => { const a = route[i], b = route[(i + 1) % route.length]; return headingTo(a[0], a[1], b[0], b[1]); };
  const fits = i => {
    const h = headingAt(i);
    return [-1, 0, 1].every(k => {
      const x = route[i][0] - Math.sin(h) * k * (halfL - 1.2), z = route[i][1] - Math.cos(h) * k * (halfL - 1.2);
      Object.assign(probe, { x, z, y: heightAt(x, z) });
      collide(probe, 1.3);
      return Math.hypot(probe.x - x, probe.z - z) < 1e-3;
    });
  };
  // Space beside the door for someone to walk up to it.
  const doorClear = i => {
    const h = headingAt(i), s = Math.sin(h), c = Math.cos(h);
    return [-3.5, 0, 2].every(k => {
      const x = route[i][0] + (halfW + 1) * c + (DOOR.z + k * 0.6) * s, z = route[i][1] - (halfW + 1) * s + (DOOR.z + k * 0.6) * c;
      Object.assign(probe, { x, z, y: heightAt(x, z) });
      collide(probe, 0.6);
      return Math.hypot(probe.x - x, probe.z - z) < 1e-3;
    });
  };
  // Put the bus on the route point nearest (x, z) that has room for all of it.
  function put(x, z, door) {
    const gap = i => Math.hypot(route[i][0] - x, route[i][1] - z), order = route.map((_, i) => i).sort((a, b) => gap(a) - gap(b));
    const i = (door ? order.slice(0, 40).find(i => fits(i) && doorClear(i)) : undefined) ?? order.slice(0, 60).find(fits) ?? order[0] ?? -1;
    if (i < 0) Object.assign(drive, { x, z }); else Object.assign(drive, { x: route[i][0], z: route[i][1], heading: headingAt(i) });
    Object.assign(drive, { speed: 0, steer: 0, wheel: 0, vx: 0, vz: 0 });
    stuck.t = 0; before = 0; wasHeading = drive.heading;
    ground(0, true);
    return i;
  }
  function ground(dt, snap) {
    const fx = -Math.sin(drive.heading), fz = -Math.cos(drive.heading), W = halfW * 0.8;
    const at = (a, s) => heightAt(drive.x + fx * a - fz * s, drive.z + fz * a + fx * s);
    const f = at(AXLE, 0), b = at(-AXLE, 0), tilt = Math.atan2(f - b, 2 * AXLE), lean = Math.atan2(at(0, W) - at(0, -W), 2 * W), y = Math.max((f + b) / 2, at(0, 0) - 0.05);
    if (snap) { rise.x = y; slopeX.x = tilt; slopeZ.x = lean; rise.v = slopeX.v = slopeZ.v = 0; }
    else { pull(rise, y, 20, 1, dt); pull(slopeX, tilt, 14, 1, dt); pull(slopeZ, lean, 14, 1, dt); }
    drive.y = rise.x;
    group.position.set(drive.x, drive.y, drive.z);
    group.rotation.set(slopeX.x, drive.heading, slopeZ.x);
  }
  const api = {
    drive, halfW, halfL, brakes, stuck,
    park: (door = true) => put(stop.x, stop.z, door),
    recover: () => put(drive.x, drive.z),
    doors(open) { wantDoor = open ? 1 : 0; },
    // World position of a point in the bus's frame.
    place(out, x, z) {
      const s = Math.sin(drive.heading), c = Math.cos(drive.heading);
      out.x = drive.x + x * c + z * s; out.z = drive.z - x * s + z * c;
      return out;
    },
    step(controls, dt) {
      const ox = drive.x, oz = drive.z;
      stepBus(drive, controls, dt, heightAt, collide, halfL);
      if (dt > 0) { drive.vx = (drive.x - ox) / dt; drive.vz = (drive.z - oz) / dt; }
      stuckFor(stuck, drive, controls.throttle, dt);
    },
    // Weight moves: the nose dives, the back squats, the body leans out of the bend. Wheels stay on the road.
    update(dt) {
      if (!(dt > 0)) return;
      const v = drive.speed, accel = clamp((v - before) / dt, -16, 16), yaw = clamp((drive.heading - wasHeading) / dt, -2, 2);
      before = v; wasHeading = drive.heading;
      bump += Math.abs(v) * dt;
      if (bump > 5) { bump = 0; heave.v += (Math.random() - 0.4) * 0.03 * Math.abs(v); pitch.v += (Math.random() - 0.5) * 0.012 * Math.abs(v); }
      if (drive.hit) pitch.v += clamp(v, -3, 3) * 0.02;
      pull(heave, 0, 11, 0.35, dt); pull(pitch, accel * 0.0042, 8, 0.4, dt); pull(roll, clamp(-yaw * v * 0.011, -0.085, 0.085), 7, 0.45, dt); pull(door, wantDoor, 9, 1, dt);
      ground(dt);
      shell.position.y = clamp(heave.x, -0.07, 0.07);
      shell.rotation.set(clamp(pitch.x, -0.09, 0.09), 0, roll.x);
      for (const w of wheels) {
        const front = w.position.z < 0;
        // Each wheel covers its own arc: outer ones roll faster, front ones follow the steering.
        w.rotation.x -= (front ? v / Math.cos(drive.wheel) : v) * dt / 0.48 + (w.position.x > 0 ? yaw : -yaw) * w.position.x * Math.sign(w.position.x) * dt / 0.48;
        if (front) w.rotation.y = drive.wheel;
      }
      const open = clamp(door.x, 0, 1);
      doorway.visible = leaves[0].visible = leaves[1].visible = open > 0.01;
      leaves[0].rotation.y = open * 1.5; leaves[1].rotation.y = -open * 1.5;
    },
    // Jammed against something, or leaning on a bank it cannot climb.
    get lost() { return stuck.t > 2 || Math.abs(slopeZ.x) > 0.35; },
    calmDown(dt) { drive.speed *= 1 - damp(4.5, dt); drive.speed -= Math.sign(drive.speed) * Math.min(Math.abs(drive.speed), 3 * dt); },
  };
  api.park();
  return api;
}
