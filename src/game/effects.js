import * as THREE from 'three';
import { calm } from './camera.js';
import { smooth, smoother } from './motion.js';

export const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide });
export const NAVY = 0x00224f, RED = 0xba0c2f, WHITE = 0xffffff;

// Light column that fades out with height.
function beam(radius, height, color) {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 28, 6, true).translate(0, height / 2, 0);
  const p = geo.attributes.position, c = new THREE.Color(color), rgba = [];
  for (let i = 0; i < p.count; i++) rgba.push(c.r, c.g, c.b, 0.55 * (1 - p.getY(i) / height) ** 1.6);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(rgba, 4));
  const m = glow(WHITE, 1); m.vertexColors = true;
  return new THREE.Mesh(geo, m);
}
function flatRing(r0, r1, color, opacity, start = 0, arc = Math.PI * 2) {
  return new THREE.Mesh(new THREE.RingGeometry(r0, r1, 48, 1, start, arc).rotateX(-Math.PI / 2), glow(color, opacity));
}
// Door marker: a target on the ground, a light column and a laced plate turning overhead.
export function beacon(radius, main) {
  const g = new THREE.Group(), spin = new THREE.Group(), plate = new THREE.Group();
  g.add(beam(radius * 0.34, main ? 34 : 14, main ? RED : WHITE));
  spin.add(flatRing(radius * 0.86, radius, NAVY, 0.9), flatRing(radius * 0.8, radius * 0.85, WHITE, 0.95));
  for (let i = 0; i < 12; i++) spin.add(flatRing(radius * 0.88, radius * 0.98, i % 2 ? WHITE : RED, 1, i * Math.PI / 6, Math.PI / 14));
  if (main) {
    const s = new THREE.Shape().moveTo(-0.42, 0.5).lineTo(0.42, 0.5).lineTo(0.42, -0.2).quadraticCurveTo(0.42, -0.65, 0, -0.65).quadraticCurveTo(-0.42, -0.65, -0.42, -0.2);
    [[1.16, WHITE, 0.08], [1, NAVY, 0.14], [0.5, RED, 0.2]].forEach(([k, color, depth]) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), new THREE.MeshBasicMaterial({ color, fog: false }));
      m.scale.set(k, k, 1); plate.add(m);
    });
    g.add(plate);
  }
  g.add(spin);
  g.pulse = t => { if (calm.matches) t = 0; spin.position.y = 0.35; spin.rotation.y = t * 0.5; plate.position.y = 4.1 + Math.sin(t * 2.2) * 0.18; plate.rotation.y = t * 1.3; };
  return g;
}
// Bus checkpoint: striped posts and a laced banner to drive under.
export function gate(half, main) {
  const g = new THREE.Group(), alpha = main ? 1 : 0.4;
  const paint = color => new THREE.MeshBasicMaterial({ color, transparent: !main, opacity: alpha, fog: false });
  const inks = [paint(NAVY), paint(WHITE), paint(RED)];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.7, 12), inks[i % 2 ? 1 : 0]); m.position.set(s * half, i * 0.7, 0); g.add(m); }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), inks[2]); cap.position.set(s * half, 5.45, 0); g.add(cap);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.24, 0.16), inks[2]); bar.position.y = 5.2; g.add(bar);
  const scale = new THREE.Shape().moveTo(-0.29, 0.35).lineTo(0.29, 0.35).lineTo(0.29, -0.1).absarc(0, -0.1, 0.29, 0, Math.PI, true);
  const geo = new THREE.ShapeGeometry(scale, 8);
  for (const m of inks) m.side = THREE.DoubleSide;
  const n = Math.round(half * 2 / 0.6);
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, inks[(i + r) % 2]); m.position.set((i + 0.5 - n / 2) * 0.6, 4.86 - r * 0.42, 0.03 - r * 0.03); g.add(m);
  }
  if (main) g.add(beam(half * 0.9, 9, RED));
  g.pulse = () => {};
  return g;
}
export const dispose = g => {
  g.removeFromParent();
  g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
};


// Grow with a little overshoot, 0..1 over `for` seconds.
export function rise(t, seconds = 0.55) {
  const k = Math.min(1, Math.max(0, t / seconds)) - 1;
  return calm.matches ? 1 : 1 + 2.7 * k * k * k + 1.7 * k * k;
}

// A short burst for finding a place or reaching a marker: a ring runs outwards while laced plates lift and fade.
export function createBursts(scene) {
  const PLATES = 12, shape = new THREE.Shape().moveTo(-0.09, 0.11).lineTo(0.09, 0.11).lineTo(0.09, -0.03).absarc(0, -0.03, 0.09, 0, Math.PI, true);
  const o = new THREE.Object3D(), inks = [NAVY, WHITE, RED].map(c => new THREE.Color(c));
  const pool = [0, 1, 2].map(() => {
    const group = new THREE.Group(), ring = flatRing(0.93, 1, RED, 1), inner = flatRing(0.84, 0.9, WHITE, 1);
    const plates = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape, 6), glow(WHITE, 1), PLATES);
    for (let i = 0; i < PLATES; i++) plates.setColorAt(i, inks[i % 3]);
    plates.frustumCulled = false; group.visible = false;
    group.add(ring, inner, plates); scene.add(group);
    return { group, ring, inner, plates, t: 9, size: 1 };
  });
  let next = 0;
  return {
    at(x, y, z, size = 2) {
      const b = pool[next++ % pool.length];
      b.group.position.set(x, y + 0.12, z); b.t = 0; b.size = size;
    },
    update(dt) {
      for (const b of pool) {
        if (b.t > 1.1) { b.group.visible = false; continue; }
        b.group.visible = true;
        const k = b.t / 1.1, out = calm.matches ? 1 : 1 - (1 - k) ** 3, fade = 1 - smooth((k - 0.35) / 0.65);
        b.ring.scale.setScalar(b.size * (0.2 + out)); b.inner.scale.setScalar(b.size * (0.15 + out * 0.8));
        b.ring.material.opacity = b.inner.material.opacity = b.plates.material.opacity = fade;
        for (let i = 0; i < PLATES; i++) {
          const a = i / PLATES * Math.PI * 2 + (calm.matches ? 0 : k * 1.5), r = b.size * (0.35 + out * 0.45);
          o.position.set(Math.sin(a) * r, 0.2 + out * (1.1 + (i % 3) * 0.35) * Math.sqrt(b.size), Math.cos(a) * r);
          o.rotation.set(0, a + k * 5, 0); o.scale.setScalar(Math.sqrt(b.size) * (0.6 + 0.6 * smoother(Math.min(1, k * 4))));
          o.updateMatrix(); b.plates.setMatrixAt(i, o.matrix);
        }
        b.plates.instanceMatrix.needsUpdate = true;
        b.t += dt;
      }
    },
  };
}
