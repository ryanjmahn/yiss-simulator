// Quiet movement: traffic and adult passers-by on public Itaewon-ro, birds, drifting leaves. Nothing here collides.
import * as THREE from 'three';
import { offset, resample, rng, smooth } from './geo.js';
import { Builder, surface } from './mesh.js';

const R = rng(77), H = Math.PI / 2, pick = a => a[Math.floor(R() * a.length)];

/** Shortest chain of joined main roads between two points in the data. */
function chain(roads, from, to) {
  const key = p => p.join(), main = roads.filter(r => /^(primary|secondary)(_link)?$/.test(r.c) && !r.tunnel && !r.bridge), prev = new Map([[key(from), null]]), queue = [key(from)];
  while (queue.length && !prev.has(key(to))) {
    const at = queue.shift();
    for (const r of main) for (const p of [r.p, [...r.p].reverse()]) if (key(p[0]) === at && !prev.has(key(p.at(-1)))) { prev.set(key(p.at(-1)), [at, p]); queue.push(key(p.at(-1))); }
  }
  const out = []; let k = key(to);
  while (prev.get(k)) { const [a, p] = prev.get(k); out.unshift(...(out.length ? p.slice(0, -1) : p)); k = a; }
  return out;
}

export function carGeometry() {
  const b = new Builder(), W = [1, 1, 1], GL = '#1f2b31';
  // Side profile swept across the width: body, then a tapered cabin.
  const body = [[-2.15, 0.32], [2.15, 0.32], [2.2, 0.62], [2.05, 0.9], [1.0, 0.98], [-1.75, 0.98], [-2.2, 0.8]], cab = [[1.0, 0.96], [0.25, 1.44], [-1.05, 1.46], [-1.75, 0.98]];
  const sweep = (pr, w0, w1, col, top) => { pr.forEach((p, i) => { const q = pr[(i + 1) % pr.length], w = y => (y > 0.99 ? w1 : w0); b.quad([-w(p[1]), p[1], -p[0]], [w(p[1]), p[1], -p[0]], [w(q[1]), q[1], -q[0]], [-w(q[1]), q[1], -q[0]], i === 1 && top ? top : col); });
    for (const s of [-1, 1]) for (let i = 1; i < pr.length - 1; i++) { const T = p => [s * (p[1] > 0.99 ? w1 : w0), p[1], -p[0]]; s > 0 ? b.tri(T(pr[0]), T(pr[i + 1]), T(pr[i]), col) : b.tri(T(pr[0]), T(pr[i]), T(pr[i + 1]), col); } };
  sweep(body, 0.89, 0.89, W); sweep(cab, 0.8, 0.64, GL, W);
  for (const s of [-1, 1]) b.beam([s * 0.72, 0.62], [s * 0.72, 0.52], 1.0, 1.44, -0.06, 0.06, W);
  for (const x of [-0.82, 0.82]) for (const z of [-1.35, 1.35]) { const w = new Builder(); w.cyl(0, 0, -0.1, 0.1, 0.33, 0.33, 12, '#15181a'); w.cyl(0, 0, 0.1, 0.11, 0.2, 0.19, 8, '#a9aeb1'); w.cyl(0, 0, -0.11, -0.1, 0.19, 0.2, 8, '#a9aeb1'); b.add(w.geometry().rotateZ((x < 0 ? 1 : -1) * H).translate(x, 0.33, z)); }
  for (const x of [-0.62, 0.62]) { b.box(x, 0.66, -2.17, 0.08, 0.14, 0.4, H, '#fff8dc'); b.box(x, 0.68, 2.16, 0.08, 0.14, 0.42, H, '#a3201d'); }
  b.box(0, 0.42, -2.2, 0.06, 0.18, 1.2, H, '#23292c');
  return b.geometry();
}
// Set before any geometry is built: these colours ignore the paint of the instance.
surface('fixed', '#1f2b31', '#a9aeb1', '#24323a', '#e9ecec', '#15181a', '#ffb84a', '#fff8dc', '#a3201d', '#23292c', '#c99f82', '#2b2421', '#4a3b30');
function coachGeometry() {
  const b = new Builder(), W = [1, 1, 1];
  b.box(0, 0.35, 0, 10.8, 1.0, 2.46, H, W); b.box(0, 1.35, 0, 10.7, 1.2, 2.4, H, '#24323a'); b.box(0, 2.55, 0, 10.8, 0.5, 2.46, H, W); b.box(0, 3.05, 0.4, 6, 0.18, 1.8, H, '#e9ecec');
  for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) b.box(s * 1.19, 1.35, -5 + i * 1.25, 0.08, 1.2, 0.05, H, W);
  for (const x of [-1.12, 1.12]) for (const z of [-3.3, 3.1]) { const w = new Builder(); w.cyl(0, 0, -0.14, 0.14, 0.48, 0.48, 12, '#15181a', '#15181a', true); b.add(w.geometry().rotateZ(-H).translate(x, 0.48, z)); }
  b.box(0, 2.62, -5.42, 0.05, 0.3, 1.5, H, '#ffb84a'); for (const x of [-0.9, 0.9]) { b.box(x, 0.7, -5.42, 0.05, 0.2, 0.4, H, '#fff8dc'); b.box(x, 0.8, 5.42, 0.05, 0.3, 0.25, H, '#a3201d'); }
  return b.geometry();
}
// Adults, 1.7 m, in long coats; no faces.
function coatGeometry() {
  const b = new Builder(), W = [1, 1, 1];
  b.cyl(0, 0, 0.62, 1.12, 0.21, 0.175, 8, W); b.cyl(0, 0, 1.12, 1.4, 0.175, 0.21, 8, W); b.cyl(0, 0, 1.4, 1.48, 0.21, 0.07, 8, W); b.cyl(0, 0, 1.46, 1.54, 0.055, 0.055, 6, '#c99f82');
  b.cyl(0, 0, 1.5, 1.6, 0.07, 0.1, 8, '#c99f82'); b.cyl(0, 0, 1.6, 1.7, 0.105, 0.1, 8, '#2b2421'); b.cyl(0, 0, 1.7, 1.75, 0.1, 0.04, 8, '#2b2421');
  for (const s of [-1, 1]) b.box(s * 0.235, 0.84, 0, 0.11, 0.56, 0.1, 0, W);
  b.box(0.3, 0.62, 0.02, 0.08, 0.26, 0.28, 0, '#4a3b30');
  return b.geometry();
}
function legGeometry() { const b = new Builder(); b.box(0, -0.72, 0, 0.13, 0.72, 0.15, 0, '#2d3238'); b.box(0, -0.74, -0.05, 0.12, 0.09, 0.27, 0, '#1b1c1e'); return b.geometry(); }

export function buildLife({ scene, data, layout, terrain, mats, street }) {
  const y = terrain.heightAt, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const inst = (geo, n, mat, cast = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
  const place = (m, i, x, yy, z, yaw, pitch = 0, s = 1) => m.setMatrixAt(i, M.compose(P.set(x, yy, z), Q.setFromEuler(E.set(pitch, yaw, 0)), S.setScalar(s)));

  // Traffic keeps right, one inner lane each way; the middle lanes stay free for the player's bus.
  const spine = resample(smooth(chain(data.roads, [-11.2, 406.1], [125.5, -423.6]), 2), 2);
  const lanes = [1, -1].map(s => { const p = offset(spine, s * 1.65); if (s < 0) p.reverse(); return { p: p.map(q => [q[0], y(q[0], q[1]) + (terrain.paved?.(q[0], q[1]) ? 0.03 : street ? 0.1 : 0.19) + Math.max(0, Math.hypot(...q) - 250) * 0.0011, q[1]]), n: p.length, L: (p.length - 1) * 2 }; });
  const N = 24, COACH = 5, cars = inst(carGeometry(), N - COACH, mats.solid), coaches = inst(coachGeometry(), COACH, mats.solid), fleet = [];
  const paint = ['#eceeed', '#eceeed', '#23282c', '#8f979c', '#b9bfc2', '#d9812b', '#28405f', '#7c2f2b', '#5b6165'];
  for (let i = 0; i < N; i++) {
    const coach = i % 5 === 2 && Math.floor(i / 5) < COACH, lane = lanes[i % 2];
    fleet.push({ coach, lane, id: coach ? fleet.filter(f => f.coach).length : fleet.filter(f => !f.coach).length, s: (lane.L * (Math.floor(i / 2) + R() * 0.45)) / (N / 2), v: 0, top: coach ? 9 : 10.5 + R() * 3, half: coach ? 5.5 : 2.3 });
    (coach ? coaches : cars).setColorAt(fleet.at(-1).id, C.set(coach ? pick(['#2c5fb0', '#2c5fb0', '#3f8f4f']) : pick(paint)));
  }
  const at = (l, s) => { const f = Math.max(0, Math.min(l.n - 1.001, s / 2)), i = Math.floor(f), t = f - i, a = l.p[i], b = l.p[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
  for (const l of lanes) { const mine = fleet.filter(f => f.lane === l).sort((a, b) => a.s - b.s); mine.forEach((f, i) => { f.next = mine[(i + 1) % mine.length]; }); }

  // Passers-by walk the public pavements, clear of the station entrance, the trees and the school drive.
  const walks = street?.walks.map(w => w.map(p => [p[0], y(...p), p[1]])) ?? [[1, -84, 150], [-1, -84, 40], [-1, 72, 150]].map(([s, a, b]) => offset(resample(layout.itaewon.filter(p => p[1] >= a && p[1] <= b), 1), s * 10.55).map(p => [p[0], y(...p) + 0.14, p[1]]));
  const PEOPLE = 26, coats = inst(coatGeometry(), PEOPLE, mats.plain), legs = inst(legGeometry(), PEOPLE * 2, mats.plain);
  const people = Array.from({ length: PEOPLE }, (_, i) => { const w = walks[[0, 1, 0, 2, 4, 0, 3][i % 7] % walks.length]; coats.setColorAt(i, C.set(pick(['#3b4350', '#6d5a48', '#8c8478', '#4c5a4a', '#23272d', '#9a7f62', '#5d3f3c', '#70808c']))); return { w, s: R() * (w.length - 2), d: i % 2 ? 1 : -1, v: 1.1 + R() * 0.45, side: (R() - 0.5) * 0.5, size: 0.95 + R() * 0.1, t: R() * 9 }; });

  // Birds
  const wing = new Builder(); for (const s of [-1, 1]) { const a = [0, 0, -0.14], b = [0, 0, 0.16], c = [s * 0.55, 0.22, 0.12]; wing.tri(a, b, c, '#3a3f45'); wing.tri(b, a, c, '#3a3f45'); } wing.box(0, -0.04, 0, 0.5, 0.09, 0.1, H, '#2f3439');
  const BIRDS = 16, birds = inst(wing.geometry(), BIRDS, mats.plain, false);

  // Leaves drift in a box that wraps round the camera, entirely in the vertex shader.
  const leafGeo = new THREE.InstancedBufferGeometry(), F = 100, seed = new Float32Array(F * 4), lc = new Float32Array(F * 3);
  leafGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0, 0, 0.4, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0, 0, -0.4], 3));
  for (let i = 0; i < F; i++) { seed.set([R(), R(), R(), R()], i * 4); C.set(pick(['#c4683f', '#d6923f', '#dcae3a', '#a5482f'])).toArray(lc, i * 3); }
  leafGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); leafGeo.setAttribute('tone', new THREE.InstancedBufferAttribute(lc, 3)); leafGeo.instanceCount = F;
  const drift = new THREE.Mesh(leafGeo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() }, base: { value: 0 } },
    vertexShader: `attribute vec4 seed; attribute vec3 tone; varying vec3 c; uniform float t, base; uniform vec3 eye;
      void main(){ vec3 box = vec3(36., 11., 36.), p = seed.xyz * box + vec3(t * .9, -t * (.55 + seed.w * .5), t * .5) + vec3(sin(t * 1.3 + seed.w * 40.), 0., cos(t * 1.1 + seed.w * 30.)) * .5;
        p.xz = eye.xz + mod(p.xz - eye.xz + 18., 36.) - 18.; p.y = base + mod(p.y, 11.);
        float a = t * (1.5 + seed.w * 2.) + seed.x * 6.3, b = t * 1.7 + seed.y * 6.3; vec3 q = position * (.07 + seed.w * .05) * smoothstep(1., 4., distance(p, eye));
        q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz; q.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xz; c = tone * (.75 + .35 * abs(cos(a))); gl_Position = projectionMatrix * viewMatrix * vec4(p + q, 1.); }`,
    fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  drift.frustumCulled = false; scene.add(drift);

  let time = 0;
  return (dt, camera, state, ground) => {
    time += dt;
    const you = state?.mode === 'play' ? state : null, wide = state?.vehicle ? 3 : 1.9, long = state?.vehicle ? 11 : 6;
    for (const f of fleet) {
      const l = f.lane, a = at(l, f.s), b = at(l, f.s + 3), dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1;
      let gap = (f.next.s - f.s + l.L) % l.L - f.half - f.next.half;
      if (f.next === f) gap = 99;
      if (you) { // give way to the player, on foot or in the bus
        const px = you.x - a[0], pz = you.z - a[2], ahead = (px * dx + pz * dz) / d;
        if (ahead > 0 && ahead < 32 && Math.abs(px * dz - pz * dx) / d < wide) gap = Math.min(gap, ahead - f.half - long + 3);
      }
      const line = street?.hold(a[0], a[2], Math.sign(dz), f.v, f.half, (f.next.s - f.s + l.L) % l.L - f.half - f.next.half, f.next.v, you && !state.vehicle ? you : null) ?? Infinity; // signals, and never queue on a crossing
      gap = Math.min(gap, line + 2.5);
      const want = Math.max(0, Math.min(f.top, (gap - 2.5) * 0.8)); f.v += Math.max(-9 * dt, Math.min(2.2 * dt, want - f.v)); f.v = Math.max(0, f.v);
      f.s = (f.s + f.v * dt) % l.L;
      const end = Math.min(1, f.s / 14, (l.L - f.s) / 14); // grow in and out at the far ends, 400 m away
      place(f.coach ? coaches : cars, f.id, a[0], a[1], a[2], Math.atan2(-dx, -dz), Math.atan2(b[1] - a[1], d), Math.max(0.001, end));
    }
    people.forEach((p, i) => {
      const n = p.w.length - 1.01, k = Math.floor(p.s), q = p.w[k], r = p.w[k + 1], f = p.s - k, dx = (r[0] - q[0]) * p.d, dz = (r[2] - q[2]) * p.d, l = Math.hypot(dx, dz) || 1;
      const x = q[0] + (r[0] - q[0]) * f - (dz / l) * (0.3 + p.side), z = q[2] + (r[2] - q[2]) * f + (dx / l) * (0.3 + p.side), yy = q[1] + (r[1] - q[1]) * f;
      const px = you ? you.x - x : 99, pz = you ? you.z - z : 99, stop = Math.hypot(px, pz) < 1.5 && px * dx + pz * dz > 0;
      if (!stop) { p.s += p.d * p.v * dt; p.t += dt * p.v * 4.6; if (p.s < 0 || p.s > n) { p.d *= -1; p.s = Math.max(0, Math.min(n, p.s)); } }
      const yaw = Math.atan2(-dx, -dz), sw = stop ? 0 : Math.sin(p.t) * 0.5, side = [Math.cos(yaw) * 0.09, -Math.sin(yaw) * 0.09], bob = Math.abs(Math.cos(p.t)) * 0.025;
      place(coats, i, x, yy + bob, z, yaw, 0, p.size);
      for (const s of [-1, 1]) place(legs, i * 2 + (s > 0), x + side[0] * s, yy + 0.75 * p.size, z + side[1] * s, yaw, sw * s, p.size);
    });
    for (let i = 0; i < BIRDS; i++) {
      const g = i < 9 ? 0 : 1, a = time * (g ? 0.09 : -0.12) + g * 2 + (i % 9) * 0.05, r = (g ? 85 : 60) + (i % 3) * 3.5, flap = Math.sin(time * 9 + i * 1.7) * Math.max(0, Math.sin(time * 0.6 + i));
      P.set((g ? 20 : 45) + Math.cos(a) * r, 47 + g * 9 + Math.sin(time * 0.4 + i) * 1.5, (g ? -90 : 0) + Math.sin(a) * r);
      birds.setMatrixAt(i, M.compose(P, Q.setFromEuler(E.set(0, -a + (g ? Math.PI : 0), g ? 0.25 : -0.25)), S.set(1.3, 1.3 * (0.4 + flap * 1.6), 1.3)));
    }
    for (const m of [cars, coaches, coats, legs, birds]) m.instanceMatrix.needsUpdate = true;
    const u = drift.material.uniforms; u.t.value = time; u.eye.value.copy(camera.position); u.base.value = ground - 0.5; drift.visible = camera.position.y - ground < 25;
  };
}
