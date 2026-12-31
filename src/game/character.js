import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { HIP_X, HIP_Y, SHIN, THIGH, createGait, pull, resetGait, smooth, solveLeg, spring, stepGait } from './motion.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Smooth tapered tube through [radius, y] pairs, bottom to top.
const lathe = (pairs, n = 16) => new THREE.LatheGeometry(new THREE.SplineCurve(pairs.map(p => new THREE.Vector2(...p))).getPoints(pairs.length * 4), n);

// One shell over the skull, tucked inside the head wherever the face or neck shows, so the hairline is clean.
function hairGeometry() {
  const g = new THREE.SphereGeometry(1, 40, 28), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const front = clamp(-v.z * 1.6 + 0.35, 0, 1), sweep = 0.4 + 0.16 * Math.sin(v.x * 3.2 + 0.7);
    const line = front * (sweep + 0.75) - 0.75 + (Math.abs(v.x) > 0.8 ? 0.28 : 0);
    const cover = clamp((v.y - line) * 9 + 0.5, 0, 1);
    const locks = 0.022 * Math.sin(Math.atan2(v.x, -v.z) * 9 + v.y * 5) * cover;
    const lift = 0.1 * cover * clamp(v.y, 0, 1) + 0.05 * cover * clamp(-v.z * 2, 0, 1);
    v.multiplyScalar(0.86 + 0.23 * cover + locks + lift);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// One smooth surface from crown to chin.
function headGeometry() {
  const g = new THREE.SphereGeometry(1, 32, 24), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), low = clamp(-y, 0, 1);
    p.setXYZ(i, x * 0.124 * (1 - 0.2 * low * low), y * 0.143, z * 0.129 * (1 - 0.14 * low) - 0.02 * low);
  }
  g.computeVertexNormals();
  return g;
}

// A lacquered plate: flat top, rounded foot, bevelled edge.
function plateGeometry(w, h) {
  const s = new THREE.Shape(), r = w * 0.45;
  s.moveTo(-w / 2, h / 2); s.lineTo(w / 2, h / 2); s.lineTo(w / 2, -h / 2 + r);
  s.quadraticCurveTo(w / 2, -h / 2, 0, -h / 2); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2, -h / 2 + r);
  return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 3 });
}

// About 1.72 m tall, origin at the feet, facing -z.
// The gait plants feet in world space; this rig bends the legs to reach them and layers the upper body on top.
export function createCharacter(outfit = {}, heightAt = () => 0) {
  const mat = (color, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const m = {
    skin: mat('#e0ac86', 0.7), hair: mat('#22191a', 0.6), top: mat('#002f6c'), trim: mat('#002f6c'), legs: mat('#26313f'), shoe: mat('#f4f5f7', 0.6),
    sole: mat('#ba0c2f'), pack: mat('#ba0c2f'), white: mat('#f1f1ec', 0.5), navy: mat('#0b2f66', 0.45), red: mat('#ba0c2f', 0.7), steel: mat('#9fa8b3', 0.35, 0.6), dark: mat('#1b1d22', 0.5),
  };
  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(geo, material);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const ball = (r, n = 14) => new THREE.SphereGeometry(r, n, Math.round(n * 0.7));

  const root = new THREE.Group(), body = joint(root, 0, 0.9, 0);
  add(body, lathe([[0.02, -0.13], [0.12, -0.11], [0.165, -0.03], [0.165, 0.07]]), m.legs).scale.z = 0.76;
  const torso = joint(body, 0, 0.02, 0);

  // Hoodie: ribbed hem, soft chest, sloping shoulders.
  add(torso, lathe([[0.165, 0], [0.178, 0.02], [0.176, 0.05], [0.186, 0.09], [0.192, 0.22], [0.208, 0.36], [0.196, 0.45], [0.13, 0.515], [0.06, 0.535]], 22), m.top).scale.z = 0.74;
  add(torso, new THREE.TorusGeometry(0.171, 0.017, 8, 24), m.trim, 0, 0.02, 0).rotation.x = Math.PI / 2;
  torso.children.at(-1).scale.y = 0.76;
  const pocket = add(torso, new RoundedBoxGeometry(0.2, 0.11, 0.04, 3, 0.018), m.trim, 0, 0.13, -0.13); pocket.rotation.x = 0.06;
  add(torso, lathe([[0.052, 0], [0.05, 0.06], [0.056, 0.12]], 12), m.skin, 0, 0.49, 0);
  const hood = joint(torso, 0, 0.505, 0.02);
  const collar = add(hood, new THREE.TorusGeometry(0.088, 0.034, 10, 22), m.top); collar.rotation.x = Math.PI / 2 - 0.22; collar.scale.y = 0.95;
  const drape = add(hood, ball(0.11), m.top, 0, -0.03, 0.095); drape.scale.set(1.05, 0.75, 0.55); drape.rotation.x = -0.35;
  for (const s of [-1, 1]) add(hood, new THREE.CapsuleGeometry(0.0065, 0.1, 3, 6), m.white, s * 0.04, -0.085, -0.142).rotation.x = 0.2;

  const head = joint(torso, 0, 0.6, 0);
  add(head, headGeometry(), m.skin, 0, 0.115, 0);
  add(head, ball(0.017, 8), m.skin, 0, 0.09, -0.131).scale.set(0.9, 1, 1);
  for (const s of [-1, 1]) {
    add(head, ball(0.028, 10), m.skin, s * 0.124, 0.1, 0.008).scale.set(0.5, 1, 0.8);
    add(head, ball(0.0155, 10), m.dark, s * 0.048, 0.118, -0.118).scale.set(0.8, 1.25, 0.5);
    add(head, ball(0.0045, 6), m.white, s * 0.048 + 0.004, 0.126, -0.1265);
    add(head, new THREE.CapsuleGeometry(0.0055, 0.028, 3, 6), m.hair, s * 0.05, 0.155, -0.117).rotation.set(0, s * 0.35, Math.PI / 2 - s * 0.1);
  }
  const smile = add(head, new THREE.TorusGeometry(0.026, 0.0042, 5, 12, Math.PI * 0.8), m.dark, 0, 0.068, -0.1155); smile.rotation.set(0.2, 0, Math.PI * 1.1);
  const hair = add(head, hairGeometry(), m.hair, 0, 0.122, 0.006); hair.scale.setScalar(0.137);

  const pack = joint(torso, 0, 0.29, 0.195);
  add(pack, new RoundedBoxGeometry(0.27, 0.36, 0.14, 5, 0.06), m.pack);
  add(pack, new RoundedBoxGeometry(0.21, 0.15, 0.06, 4, 0.028), m.pack, 0, -0.07, 0.07);
  add(pack, new THREE.CapsuleGeometry(0.006, 0.14, 3, 6), m.white, 0, -0.005, 0.1).rotation.z = Math.PI / 2;
  add(pack, new THREE.TorusGeometry(0.03, 0.008, 6, 12, Math.PI), m.dark, 0, 0.175, -0.01);
  for (const s of [-1, 1]) {
    const strap = add(pack, new THREE.TorusGeometry(0.155, 0.017, 6, 22, Math.PI * 1.25), m.pack, s * 0.112, 0.03, -0.19);
    strap.rotation.y = Math.PI / 2; strap.scale.set(0.96, 1.2, 1);
  }

  const arms = [-1, 1].map(s => {
    const a = joint(torso, s * 0.198, 0.425, 0);
    add(a, ball(0.07), m.top);
    add(a, lathe([[0.05, -0.27], [0.057, -0.2], [0.066, -0.06], [0.068, 0]], 12), m.top);
    const fore = joint(a, 0, -0.26, 0);
    add(fore, ball(0.052, 10), m.top);
    add(fore, lathe([[0.043, -0.2], [0.05, -0.17], [0.053, -0.08], [0.05, 0]], 12), m.top);
    add(fore, new THREE.TorusGeometry(0.037, 0.01, 6, 14), m.trim, 0, -0.2, 0).rotation.x = Math.PI / 2;
    add(fore, ball(0.042, 12), m.skin, 0, -0.25, 0).scale.set(0.78, 1.2, 0.95);
    add(fore, new THREE.CapsuleGeometry(0.012, 0.03, 3, 6), m.skin, -s * 0.024, -0.24, -0.028).rotation.x = 0.4;
    return { a, fore };
  });
  const legs = [-1, 1].map(s => {
    const a = joint(body, s * HIP_X, HIP_Y, 0);
    a.rotation.order = 'ZXY'; // splay, then flex
    add(a, lathe([[0.066, -THIGH], [0.074, -0.3], [0.09, -0.1], [0.092, 0.02]], 14), m.legs);
    const shin = joint(a, 0, -THIGH, 0);
    add(shin, ball(0.067, 12), m.legs);
    add(shin, lathe([[0.058, -SHIN + 0.02], [0.062, -0.26], [0.069, -0.12], [0.066, 0]], 14), m.legs);
    const foot = joint(shin, 0, -SHIN, 0);
    add(foot, new RoundedBoxGeometry(0.1, 0.085, 0.24, 5, 0.04), m.shoe, 0, -0.035, -0.045);
    add(foot, new RoundedBoxGeometry(0.106, 0.03, 0.252, 3, 0.014), m.sole, 0, -0.075, -0.045);
    add(foot, ball(0.05, 10), m.shoe, 0, 0, 0.01).scale.set(0.95, 0.8, 1.05);
    return { a, shin, foot };
  });

  // Guardian: Joseon-style admiral's helmet and laced lamellar coat, original art.
  const armour = joint(torso, 0, 0, 0), helmet = joint(head, 0, 0, 0), extra = [armour, helmet];
  const scales = (parent, { rows, count, w, h, y, step, at, arc = Math.PI * 2, squash = 1, flare = -0.1 }) => {
    const o = new THREE.Object3D(), plate = plateGeometry(w, h), lace = new THREE.CapsuleGeometry(0.0045, h * 0.24, 2, 5);
    const n = rows * count, half = Math.ceil(rows / 2) * count;
    const sets = [[m.navy, half, plate], [m.white, n - half, plate], [m.red, n, lace]].map(([material, size, geo]) => {
      const im = new THREE.InstancedMesh(geo, material, size);
      im.castShadow = im.receiveShadow = true; im.frustumCulled = false; parent.add(im);
      return im;
    });
    for (let r = 0; r < rows; r++) for (let i = 0; i < count; i++) {
      const a = Math.PI + ((i + 0.5 + (r % 2) / 2) / count - 0.5) * arc, R = at(r);
      o.position.set(Math.sin(a) * R, y - r * step, Math.cos(a) * R * squash);
      o.rotation.set(flare, a, 0, 'YXZ');
      o.updateMatrix();
      sets[r % 2].setMatrixAt((r >> 1) * count + i, o.matrix);
      o.translateY(h * 0.28); o.translateZ(0.011); o.updateMatrix();
      sets[2].setMatrixAt(r * count + i, o.matrix);
    }
  };
  add(armour, lathe([[0.2, 0.02], [0.212, 0.2], [0.222, 0.36], [0.2, 0.46], [0.12, 0.52]], 22), m.navy).scale.z = 0.78;
  scales(armour, { rows: 6, count: 18, w: 0.076, h: 0.095, y: 0.42, step: 0.066, at: r => 0.232 - r * 0.0045, squash: 0.8 });
  scales(armour, { rows: 5, count: 18, w: 0.084, h: 0.098, y: 0.0, step: 0.066, at: r => 0.222 + r * 0.014, squash: 0.86, flare: -0.3 });
  const sash = add(armour, new THREE.TorusGeometry(0.216, 0.024, 8, 26), m.red, 0, 0.035, 0); sash.rotation.x = Math.PI / 2; sash.scale.y = 0.82;
  add(armour, new THREE.TorusGeometry(0.036, 0.011, 8, 16), m.steel, 0, 0.035, -0.205);
  add(armour, new THREE.TorusGeometry(0.1, 0.03, 8, 20), m.red, 0, 0.5, 0).rotation.x = Math.PI / 2;
  arms.forEach(({ a, fore }, i) => {
    const pad = joint(a, 0, 0, 0), cuff = joint(fore, 0, 0, 0);
    add(pad, new THREE.SphereGeometry(0.092, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.navy, 0, 0.012, 0);
    pad.rotation.y = i ? -Math.PI / 2 : Math.PI / 2;
    scales(pad, { rows: 4, count: 7, w: 0.06, h: 0.075, y: -0.005, step: 0.05, at: r => 0.09 + r * 0.005, arc: Math.PI * 1.35, flare: -0.18 });
    add(cuff, lathe([[0.058, -0.2], [0.063, -0.1], [0.06, -0.02]], 14), m.navy);
    for (const y of [-0.2, -0.03]) add(cuff, new THREE.TorusGeometry(0.059, 0.007, 6, 16), m.steel, 0, y, 0).rotation.x = Math.PI / 2;
    extra.push(pad, cuff);
  });
  add(helmet, lathe([[0.158, 0.15], [0.16, 0.19], [0.142, 0.26], [0.09, 0.315], [0.03, 0.34], [0.002, 0.345]], 24), m.navy);
  add(helmet, lathe([[0.15, 0.158], [0.18, 0.152], [0.212, 0.135], [0.206, 0.147], [0.158, 0.17]], 28), m.steel);
  for (let i = 0; i < 8; i++) {
    const rib = joint(helmet, 0, 0.19, 0); rib.rotation.y = i * Math.PI / 4;
    add(rib, new THREE.TorusGeometry(0.158, 0.0055, 5, 12, Math.PI / 2), m.steel);
  }
  const crest = add(helmet, plateGeometry(0.06, 0.1), m.steel, 0, 0.215, -0.162); crest.rotation.set(0.18, Math.PI, 0, 'YXZ');
  add(helmet, ball(0.012, 8), m.red, 0, 0.225, -0.172);
  add(helmet, new THREE.CylinderGeometry(0.006, 0.012, 0.16, 8), m.steel, 0, 0.41, 0);
  add(helmet, ball(0.018, 10), m.steel, 0, 0.355, 0);
  add(helmet, lathe([[0.002, 0.36], [0.05, 0.385], [0.058, 0.41], [0.03, 0.45], [0.002, 0.485]], 14), m.red);
  scales(helmet, { rows: 4, count: 9, w: 0.062, h: 0.066, y: 0.125, step: 0.042, at: r => 0.158 + r * 0.007, arc: Math.PI * 1.25, flare: -0.15 });
  helmet.children.slice(-3).forEach(o => { o.rotation.y = Math.PI; });

  const gait = createGait(), crouch = spring(), lean = spring(), bank = spring(), shift = spring(), lookY = spring(), lookX = spring();
  const hairX = spring(), hairZ = spring(), packX = spring(), packY = spring(), hoodX = spring();
  const legFk = [0, 1].map(() => ({ w: 0, hip: 0, knee: 0, splay: 0, foot: 0 })), bend = { splay: 0, hip: 0, knee: 0 };
  const arm = [0, 1].map(() => ({ x: 0, y: 0, z: 0, e: 0, f: 0 }));
  const want = new THREE.Quaternion(), hold = new THREE.Quaternion(), local = new THREE.Vector3(), euler = new THREE.Euler();
  const X = new THREE.Vector3(1, 0, 0);
  let time = Math.random() * 9, air = 0, vx = 0, vz = 0, hipV = 0, lastHip = 0.9, weight = 1, nextShift = 3, fidget = 9;
  let emote = null, emoteT = 0, emoteFor = 0;

  const blend = (i, w, x, z, e, f = 0) => {
    const o = arm[i], s = i ? 1 : -1;
    o.x += (x - o.x) * w; o.z += (s * z - o.z) * w; o.e += (e - o.e) * w; o.f += (-s * f - o.f) * w;
  };

  const api = {
    root, gait,
    setOutfit(o) {
      for (const k of ['skin', 'hair', 'top']) if (o[k]) m[k].color.set(o[k]);
      m.trim.color.copy(m.top.color).multiplyScalar(0.72);
      m.pack.color.set(m.top.color.getHexString() === 'ba0c2f' ? '#00224f' : '#ba0c2f');
      if (o.guardian !== undefined) {
        extra.forEach(x => { x.visible = o.guardian; });
        hair.visible = pack.visible = hood.visible = !o.guardian;
      }
    },
    reset(b) { resetGait(gait, b, heightAt); vx = b.vx; vz = b.vz; crouch.x = crouch.v = lean.x = lean.v = bank.x = bank.v = 0; air = 0; emote = null; },
    // Knees give on landing, in proportion to the fall.
    land(speed) { crouch.v += clamp(speed, 0, 16) * 0.6; },
    brace() { crouch.v += 2.6; },
    emote(name, seconds) { emote = name; emoteT = 0; emoteFor = seconds; },
    legFk,

    // b: {x, y, z, heading, vx, vz, vy, grounded, pivot?, look?: {x, y, z}}. Returns the foot that landed, or -1.
    animate(dt, b) {
      time += dt;
      const c = Math.cos(b.heading), s = Math.sin(b.heading), h = Math.max(dt, 1e-3);
      const speed = Math.hypot(b.vx, b.vz), run = smooth((speed - 2.7) / 1.7), sprint = smooth((speed - 4.6) / 2.4);
      // Acceleration in the body frame: forward and to the right.
      const dvx = clamp((b.vx - vx) / h, -30, 30), dvz = clamp((b.vz - vz) / h, -30, 30), fwd = -(dvx * s + dvz * c), right = dvx * c - dvz * s;
      vx = b.vx; vz = b.vz;
      air += ((b.grounded ? 0 : 1) - air) * (1 - Math.exp(-14 * dt));
      const rest = (1 - gait.move) * (1 - air);
      if (rest > 0.9 && !emote) {
        if ((nextShift -= dt) < 0) { weight = -weight; nextShift = 3.5 + Math.random() * 4; }
        if ((fidget -= dt) < 0) { fidget = 11 + Math.random() * 9; if (pack.visible) api.emote('strap', 1.9); }
      }
      pull(shift, rest > 0.6 ? weight * 0.032 : 0, 3.2, 1, dt);
      pull(crouch, b.pivot ? 0.09 : b.squat || 0, 13, 0.75, dt);
      pull(bank, clamp(gait.turn * speed * 0.02, -0.3, 0.3) * gait.move, 9, 1, dt);
      pull(lean, -(0.035 + run * 0.075 + sprint * 0.12) * gait.move - clamp(fwd * 0.011, -0.24, 0.16), 11, 0.85, dt);
      gait.crouch = clamp(crouch.x, -0.02, 0.4); gait.bank = bank.x; gait.shift = shift.x;
      stepGait(gait, b, dt, heightAt);

      root.position.set(b.x, gait.rootY.x, b.z);
      root.rotation.set(0, b.heading, 0);
      const hx = gait.hipX - b.x, hz = gait.hipZ - b.z;
      body.position.set(hx * c - hz * s, gait.y.x, hx * s + hz * c);
      body.rotation.set(0, gait.yaw, gait.roll);
      hold.copy(body.quaternion).invert();
      for (let i = 0; i < 2; i++) {
        const { a, shin, foot } = legs[i], f = gait.feet[i], k = legFk[i], dx = f.ax - b.x, dz = f.az - b.z;
        local.set(dx * c - dz * s, f.ay - gait.rootY.x, dx * s + dz * c).sub(body.position).applyQuaternion(hold);
        solveLeg(bend, local.x - (i ? HIP_X : -HIP_X), local.y - HIP_Y, local.z);
        a.rotation.set(bend.hip + (k.hip - bend.hip) * k.w, 0, bend.splay + (k.splay - bend.splay) * k.w);
        shin.rotation.x = -(bend.knee + (k.knee - bend.knee) * k.w);
        // Whatever the leg does, the sole keeps its own angle to the ground.
        want.copy(body.quaternion).multiply(a.quaternion).multiply(shin.quaternion).invert();
        foot.quaternion.setFromEuler(euler.set(f.pitch, f.yaw - b.heading, f.tilt, 'YZX')).premultiply(want);
        if (k.w > 0) foot.quaternion.slerp(want.setFromAxisAngle(X, k.foot), k.w);
      }

      // Spine: shoulders counter the hips, the chest leans with effort and folds on landing.
      const move = gait.move * (1 - air), sway = Math.cos(2 * Math.PI * (gait.phase - 0.03)) * gait.move * (1 - air), breath = Math.sin(time * 1.9), fold = gait.crouch;
      const twist = sway * (0.12 + run * 0.1 + sprint * 0.06);
      torso.rotation.set(lean.x - fold * 0.95 - air * 0.06, -gait.yaw + twist, -gait.roll * 0.85 + bank.x * 0.75 + shift.x * 0.9);
      torso.scale.set(1 + breath * 0.006 * rest, 1 + breath * 0.004 * rest, 1 + breath * 0.013 * rest);

      for (let i = 0; i < 2; i++) {
        const o = arm[i], d = i ? 1 : -1, w = d * sway, reach = Math.max(0, w);
        o.x = w * (0.42 + run * 0.2 + sprint * 0.22) - 0.03 * move + 0.04 - lean.x * 0.4 + run * 0.08 * move;
        o.z = d * (0.12 + run * 0.06 * move + breath * 0.012 * rest) - bank.x * 0.3;
        o.e = 0.2 + (0.06 + reach * 0.2 + run * 1.05 + sprint * 0.3) * move;
        o.f = -d * run * 0.28 * move; o.y = 0;
        blend(i, air * 0.85, 0.35 + (i ? 0.25 : -0.05), 0.75 - clamp(b.vy ?? 0, -5, 5) * 0.03, 0.55);
        blend(i, clamp(fold * 2.2, 0, 0.7), -0.25, 0.55, 0.5);
      }
      let nod = 0, bow = 0;
      if (emote) {
        emoteT += dt;
        const w = smooth(emoteT / 0.3) * smooth((emoteFor - emoteT) / 0.35), beat = Math.sin(emoteT * 11);
        if (emote === 'strap') { blend(1, w * rest, 0.62 + Math.sin(emoteT * 7) * 0.05, 0.05, 2.32, 0.42); pull(packY, 0, 1, 1, 0); packY.v += w * Math.sin(emoteT * 7) * 0.012; }
        if (emote === 'cheer') { blend(0, w, 2.75 + beat * 0.15, 0.42, 0.35 + beat * 0.25); blend(1, w, 2.75 + beat * 0.15, 0.42, 0.35 + beat * 0.25); bow = 0.13 * w; nod = 0.25 * w; }
        if (emote === 'sad') { blend(0, w, 2.05, 0.62, 2.2, 0.35); blend(1, w, 2.05, 0.62, 2.2, 0.35); bow = -0.2 * w; nod = -0.42 * w; }
        if (emote === 'fists') { blend(1, w, 1.5 + beat * 0.12, 0.25, 1.9); blend(0, w * 0.5, 0.3, 0.3, 1.2); bow = 0.06 * w; }
        if (emote === 'door') blend(1, w, 1.45, 0.15, 0.25);
        if (emoteT > emoteFor) emote = null;
      }
      torso.rotation.x += bow;
      for (let i = 0; i < 2; i++) { arms[i].a.rotation.set(arm[i].x, arm[i].y, arm[i].z); arms[i].fore.rotation.set(arm[i].e, 0, arm[i].f); }

      // Eyes ahead: undo the chest, then glance at whatever is interesting or simply around.
      let ty = (Math.sin(time * 0.43) * 0.3 + Math.sin(time * 0.17 + 2) * 0.25) * rest, tx = Math.sin(time * 0.31) * 0.05 * rest;
      if (b.look && !emote) {
        const lx = b.look.x - b.x, lz = b.look.z - b.z, side = Math.atan2(-(lx * c - lz * s), -(lx * s + lz * c));
        if (Math.abs(side) < 1.9) { ty = clamp(side, -0.95, 0.95) * (1 - sprint * 0.6); tx = clamp(Math.atan2(b.look.y - b.y - 1.5, Math.hypot(lx, lz)), -0.25, 0.4); }
      }
      pull(lookY, ty + clamp(gait.turn * 0.07, -0.35, 0.35) * gait.move, 5.5, 1, dt); pull(lookX, tx, 5, 1, dt);
      torso.rotation.y += lookY.x * 0.22;
      head.rotation.set(-torso.rotation.x * 0.8 + lookX.x + nod, lookY.x * 0.78 - twist, -torso.rotation.z * 0.7);

      // Loose things trail the body.
      const hip = gait.y.x, hv = clamp((hip - lastHip) / h, -4, 4), jolt = clamp((hv - hipV) / h, -40, 40);
      lastHip = hip; hipV = hv;
      pull(hairX, clamp(-fwd * 0.004 - speed * 0.006 - jolt * 0.0016 + (b.vy ?? 0) * -0.008, -0.16, 0.16), 17, 0.35, dt);
      pull(hairZ, clamp(right * 0.004 + bank.x * 0.12, -0.1, 0.1), 16, 0.35, dt);
      pull(packX, clamp(fwd * 0.006 + jolt * 0.002, -0.12, 0.12), 15, 0.4, dt);
      pull(packY, clamp(-jolt * 0.0009, -0.02, 0.02), 19, 0.35, dt);
      pull(hoodX, clamp(-fwd * 0.006 - jolt * 0.004, -0.22, 0.22), 14, 0.3, dt);
      hair.rotation.set(hairX.x, 0, hairZ.x); hair.scale.set(0.137, 0.137 * (1 - hairX.x * 0.12), 0.137);
      pack.rotation.set(packX.x, 0, hairZ.x * 0.5); pack.position.y = 0.29 + clamp(packY.x, -0.02, 0.02);
      drape.rotation.x = -0.35 + hoodX.x;
      return gait.contact;
    },

    // Overlays for the penalty kick, applied before animate() through legFk.
    // t: seconds from the strike, negative while the leg winds up. The left foot stays planted.
    kick(t) {
      const k = legFk[1], wind = smooth((t + 0.3) / 0.17), hit = smooth((t + 0.12) / 0.14), through = smooth(t / 0.2), done = smooth((t - 0.26) / 0.34);
      k.w = wind * (1 - done);
      k.hip = -0.75 * wind + 1.2 * hit + 0.8 * through; k.knee = 1.55 * wind * (1 - hit * 0.86) + 0.12 * through; k.foot = -0.45; k.splay = 0.14 - through * 0.3;
      return k.w;
    },
    // Applied over animate(): arms and chest while the leg above swings.
    kickArms(w, t) {
      const k = smooth((t + 0.12) / 0.2);
      arms[0].a.rotation.set(-0.3 + 1.2 * k * w, 0, -0.25 - 0.75 * w); arms[1].a.rotation.set(0.5 - 1.2 * k * w, 0, 0.25 + 0.45 * w);
      torso.rotation.x += (0.16 - 0.4 * k) * w; torso.rotation.y += (-0.4 + 0.75 * k) * w; torso.rotation.z += 0.16 * w;
    },
    // Goalkeeper over animate(): ready 0..1 is the set stance, reach 0..1 the dive, side -1 or 1 its direction in the body's own right.
    keeper(ready, reach, side) {
      for (let i = 0; i < 2; i++) {
        const { a, fore } = arms[i], d = i ? 1 : -1, w = Math.max(ready, reach), z = 0.5 + 0.12 * Math.sin(time * 5) * (1 - reach);
        const near = d === side ? 1 : 0.86;
        a.rotation.x += (0.75 * (1 - reach) + 0.15 - a.rotation.x) * w; a.rotation.z += (d * (z + reach * (2.35 * near - 0.2)) - a.rotation.z) * w;
        fore.rotation.x += ((1 - reach) * 0.75 + 0.06 - fore.rotation.x) * w;
      }
      torso.rotation.x += -0.3 * ready * (1 - reach); head.rotation.x += 0.25 * ready * (1 - reach);
      torso.rotation.z += -side * reach * 0.16;
    },
  };
  api.setOutfit({ guardian: false, ...outfit });
  return api;
}
