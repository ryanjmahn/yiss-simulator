// Rooms you can walk into. Loaded on the first visit, so the campus pays nothing for them.
import * as THREE from 'three';
import { Builder } from '../mesh.js';
import { bakeReflections } from '../glass.js';
import { createPlan } from './plan.js';
import { roomMaterial, viewMaterial } from './material.js';
import { buildLobby, lobbyLight, lobbyView } from './lobby.js';
import { buildCafeteria, cafeteriaLight, cafeteriaView } from './cafeteria.js';

// Height of each room's floor above the entrance floor; the cafeteria's is a guess from the storeys outside.
const RISE = { lobby: 0, cafeteria: 8 };

export function buildRoom(id, { renderer, outdoors, entry, detail }) {
  const plan = createPlan(id, entry.at), scene = new THREE.Scene(), lobby = id === 'lobby', view = lobby ? lobbyView : cafeteriaView;
  const mat = roomMaterial(lobby ? lobbyLight : cafeteriaLight), B = new Builder(), G = new Builder(), low = new Builder();
  if (lobby) buildLobby(B, G, low, scene); else buildCafeteria(B, G, scene, mat);
  scene.add(B.mesh(mat, false));
  if (!low.empty) scene.add(low.mesh(mat));
  const glass = G.mesh(new THREE.MeshBasicMaterial({ color: '#cfe4dc', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }), false, false);
  scene.add(glass);

  const ez = view.eye[2], far = viewMaterial(view.eye, view.eye2, view.split), wall = new THREE.CylinderGeometry(42, 42, 90, 40, 1, true).translate(0, 20, ez), ground = new THREE.CircleGeometry(42, 40).rotateX(-Math.PI / 2).translate(0, view.ground, ez);
  for (const g of [wall, ground]) scene.add(new THREE.Mesh(g, far));
  const photograph = (material, [x, y, z]) => { const [mx, mz] = plan.toMap(x, z); bakeReflections(renderer, outdoors, material, [mx, entry.floor + RISE[id] + y, mz], detail); };
  photograph(far, view.eye);
  // The two-storey part looks out from beyond the overhang, so it gets its own.
  if (view.eye2) photograph({ uniforms: { sky: far.uniforms.sky2 } }, view.eye2);

  scene.add(new THREE.HemisphereLight('#fffaf2', '#eadfce', 2.35));
  const sun = new THREE.DirectionalLight('#fff4e2', 1), cx = lobby ? -6.5 : -18, cz = lobby ? 15.5 : 10.5, half = lobby ? 17 : 21;
  sun.position.set(cx + 5, 24, cz - 4); sun.target.position.set(cx, 0, cz);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 40 });
  scene.add(sun, sun.target);
  return { ...plan, scene };
}
