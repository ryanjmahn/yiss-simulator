// Yellow Korean coach with a slanting stripe: faces -z, about 9 m long, origin on the ground at its centre.
import * as THREE from 'three';
import { Builder } from './mesh.js';

const YELLOW = '#f4c012', DARK = '#1d2730', PANE = '#26363d';
let body, wheel;
const paint = new THREE.MeshLambertMaterial({ vertexColors: true });

function bodyGeometry() {
  const b = new Builder(), H = Math.PI / 2;
  // Boxes run along z: box(x, y, z, length, height, width, H).
  b.box(0, 0.32, 0, 8.8, 0.3, 2.34, H, '#30363b');
  b.box(0, 0.5, 0.02, 8.96, 1.15, 2.46, H, YELLOW);
  b.box(0, 1.65, 0.1, 8.72, 1.1, 2.4, H, PANE);
  b.box(0, 2.75, 0.1, 8.8, 0.36, 2.46, H, YELLOW);
  b.box(0, 3.11, 0.1, 8.4, 0.08, 2.2, H, '#f7d766');
  b.box(0, 3.19, 0.6, 3.4, 0.2, 1.7, H, '#ecebe4');
  // Flat front: tall raked windshield, black lower band, lamps, plate, mirrors on arms
  const f = (y0, z0, y1, z1, w, c) => b.quad([w, y0, z0], [-w, y0, z0], [-w, y1, z1], [w, y1, z1], c);
  f(1.2, -4.5, 2.86, -4.36, 1.16, '#1b282e'); f(1.65, -4.47, 2.9, -4.35, 1.23, YELLOW); f(1.24, -4.52, 2.8, -4.385, 1.1, '#22323a');
  b.box(0, 1.2, -4.52, 0.03, 1.5, 0.05, H, '#11181b');
  b.box(0, 2.82, -4.4, 0.08, 0.24, 1.5, H, '#141a1d');
  b.box(0, 0.42, -4.5, 0.1, 0.24, 2.44, H, DARK);
  b.box(0, 0.62, -4.53, 0.05, 0.14, 0.52, H, '#f3f3ee');
  // Rear: small window high up
  b.box(0, 1.85, 4.47, 0.08, 0.75, 1.9, H, '#1b282e'); b.box(0, 0.42, 4.5, 0.1, 0.24, 2.44, H, DARK);
  for (const s of [-1, 1]) {
    b.box(s * 0.92, 0.78, -4.5, 0.08, 0.24, 0.46, H, '#fffbe6'); b.box(s * 1.12, 0.8, 4.49, 0.06, 0.6, 0.16, H, '#c7201f');
    b.box(s * 1.36, 1.75, -4.62, 0.08, 0.56, 0.2, H, DARK); b.box(s * 1.28, 2.32, -4.5, 0.3, 0.06, 0.06, H, DARK);
    // Slim pillars between tall side windows, and the skirt line
    for (const z of [-3.1, -1.65, -0.2, 1.25, 2.7]) b.box(s * 1.19, 1.65, z, 0.07, 1.1, 0.05, H, '#11181b');
    b.box(s * 1.2, 1.65, 3.95, 1, 1.1, 0.07, H, YELLOW); b.box(s * 1.232, 0.62, 0, 8.4, 0.03, 0.02, H, '#8a6a08');
    for (const z of [-2.75, 2.65]) b.box(s * 1.2, 0.32, z, 1.25, 0.76, 0.08, H, DARK);
    // White, red and blue slashes leaning back near the rear
    [['#ffffff', 0, 0.3], ['#d0242b', 0.3, 0.26], ['#ffffff', 0.56, 0.1], ['#24489c', 0.66, 0.26]].forEach(([c, o, w]) => {
      const x = s * 1.245, z = 0.55 + o, y0 = 0.5, y1 = 1.65, lean = 0.85, q = [[x, y0, z], [x, y0, z + w], [x, y1, z + w + lean], [x, y1, z + lean]];
      s > 0 ? b.quad(q[1], q[0], q[3], q[2], c) : b.quad(...q, c);
    });
  }
  b.box(1.235, 0.5, -3.75, 0.85, 2.2, 0.03, H, '#22323a'); // front door on the kerb side
  return b.geometry();
}
function wheelGeometry() {
  const b = new Builder();
  b.cyl(0, 0, -0.15, 0.15, 0.48, 0.48, 14, '#17191b', '#17191b', true);
  b.cyl(0, 0, 0.15, 0.17, 0.26, 0.24, 10, '#c9ccce');
  b.cyl(0, 0, -0.17, -0.15, 0.24, 0.26, 10, '#c9ccce', '#c9ccce', true);
  // Lay the cylinder on its side so that rotation.x rolls it.
  return b.geometry().rotateZ(-Math.PI / 2);
}

export function buildBus() {
  body ??= bodyGeometry(); wheel ??= wheelGeometry();
  const g = new THREE.Group();
  const add = (geo, name) => { const m = new THREE.Mesh(geo, paint); m.name = name; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  g.name = 'bus';
  add(body, 'body');
  for (const x of [-1.08, 1.08]) for (const z of [-2.75, 2.65]) add(wheel, 'wheel').position.set(x, 0.48, z);
  return g;
}
