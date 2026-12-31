// Rooms you can walk into. Loaded on the first visit, so the campus pays nothing for them.
import * as THREE from 'three';
import { Builder } from '../mesh.js';
import { bakeReflections } from '../glass.js';
import { createPlan } from './plan.js';
import { roomMaterial, viewMaterial } from './material.js';
import { buildLobby, lobbyLight, lobbyView } from './lobby.js';
import { buildCafeteria, cafeteriaLight, cafeteriaView } from './cafeteria.js';
import { athleticsLight, athleticsView, buildAthletics } from './athletics.js';
import { buildGym, gymLight } from './gym.js';
import { buildPool, poolLight, poolView } from './pool.js';
import { auditoriumLight, buildAuditorium } from './auditorium.js';

// rise: height of the floor above the entrance floor, for the view out; the cafeteria's is a guess from the storeys outside.
// Rooms without a view have no windows. sky and sun are the strength of the room's light.
const ROOMS = {
  lobby: { build: buildLobby, light: lobbyLight, view: lobbyView, rise: 0 },
  cafeteria: { build: buildCafeteria, light: cafeteriaLight, view: cafeteriaView, rise: 8 },
  athletics: { build: buildAthletics, light: athleticsLight, view: athleticsView, rise: 0.55 },
  gym: { build: buildGym, light: gymLight, sky: 2.2 },
  pool: { build: buildPool, light: poolLight, view: poolView, rise: 0.55, sky: 2.75 },
  auditorium: { build: buildAuditorium, light: auditoriumLight, sky: 1.45, sun: 0.6 },
};

export function buildRoom(id, { renderer, outdoors, entry, detail }) {
  const plan = createPlan(id, entry.at), scene = new THREE.Scene(), { build, light, view, rise, sky = 2.35, sun: bright = 1 } = ROOMS[id];
  const mat = roomMaterial(light), B = new Builder(), G = new Builder(), low = new Builder();
  build(B, G, low, scene, mat);
  scene.add(B.mesh(mat, false));
  if (!low.empty) scene.add(low.mesh(mat));
  if (!G.empty) scene.add(G.mesh(new THREE.MeshBasicMaterial({ color: '#cfe4dc', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), false, false));

  if (view) {
    const ez = view.eye[2], far = viewMaterial(view.eye, view.eye2, view.split), wall = new THREE.CylinderGeometry(42, 42, 90, 40, 1, true).translate(0, 20, ez), ground = new THREE.CircleGeometry(42, 40).rotateX(-Math.PI / 2).translate(0, view.ground, ez);
    for (const g of [wall, ground]) scene.add(new THREE.Mesh(g, far));
    const photograph = (material, [x, y, z]) => { const [mx, mz] = plan.toMap(x, z); bakeReflections(renderer, outdoors, material, [mx, entry.floor + rise + y, mz], detail); };
    photograph(far, view.eye);
    // The two-storey part looks out from beyond the overhang, so it gets its own.
    if (view.eye2) photograph({ uniforms: { sky: far.uniforms.sky2 } }, view.eye2);
  }

  scene.add(new THREE.HemisphereLight('#fffaf2', '#eadfce', sky));
  const sun = new THREE.DirectionalLight('#fff4e2', bright), [cx, cz] = plan.middle, half = Math.max(-cx, cz) + 3;
  sun.position.set(cx + 5, 24, cz - 4); sun.target.position.set(cx, 0, cz);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 });
  scene.add(sun, sun.target);
  return { ...plan, scene };
}
