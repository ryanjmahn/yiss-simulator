import * as THREE from 'three';
import { createLayout } from './layout.js';
import { createTerrain } from './terrain.js';
import { createCollider } from './collide.js';
import { createSky, SUN } from './sky.js';
import { detailed, KIND, meshTexture, noiseTexture } from './surface.js';
import { bakeReflections, glassMaterial } from './glass.js';
import { createPost } from './post.js';
import { buildLife } from './life.js';
import { wind } from './foliage.js';
import { buildCampus } from './campus.js';
import { buildCity, buildLandmarks, buildRoads, buildTerrain, createMask } from './city.js';
import { buildCourts } from './courts.js';
import { buildStreet, gradeStreet } from './street.js';
import { buildNature } from './nature.js';

export async function createWorld({ scene, data, renderer, progress = () => {} }) {
  const step = (p, label) => { progress(p, label); return new Promise(r => setTimeout(r)); };
  await step(0, 'Surveying the hillside');
  const layout = createLayout(data), terrain = createTerrain(data, layout), mask = createMask(data);
  gradeStreet({ terrain, layout });
  const collider = createCollider([-1650, -1650, 850, 850]);
  const sky = createSky(scene, renderer);
  const noise = noiseTexture(), push = k => ({ polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k * 4 });
  const mats = {
    solid: detailed(noise), road: detailed(noise, push(-1)), ground: detailed(noise, push(1), KIND.ground),
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }), far: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    glass: glassMaterial(SUN),
net: new THREE.MeshBasicMaterial({ map: meshTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  };
  const ctx = { scene, data, layout, terrain, collider, mask, mats, greens: [] };
  buildTerrain(ctx);
  await step(0.2, 'Raising the campus'); buildCampus(ctx); buildCourts(ctx);
  await step(0.45, 'Filling in Hannam-dong'); buildCity(ctx);
  await step(0.65, 'Painting the roads'); buildRoads(ctx); const street = ctx.street = buildStreet(ctx); buildLandmarks(ctx);
  await step(0.8, 'Planting Namsan'); const detail = buildNature(ctx);
  const live = buildLife(ctx);
  await step(1, 'Letting the sun in');

  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1;
  const spot = new THREE.PerspectiveCamera(); spot.position.set(34, 24, 8); spot.lookAt(20, 20, 8);
  sky.update(0, spot, 15); detail(spot.position); bakeReflections(renderer, scene, mats.glass, spot.position.toArray());
  const post = createPost(renderer);
  let high = true, room = null, rooms = null;
  const built = {};

  return {
    door: layout.entry.at(layout.entry.front, layout.entry.doors), out: layout.entry.at(layout.entry.front - 1.3, layout.entry.doors),
    /** Builds a room on its first visit; the outdoors stays as it is. */
    async openRoom(id) {
      rooms ??= import('./interior/index.js').catch(err => { rooms = null; throw err; }); // try again next time
      const { buildRoom } = await rooms;
      return built[id] ??= buildRoom(id, { renderer, outdoors: scene, entry: layout.entry, detail: high ? 1024 : 512 });
    },
    /** Draws this room in place of the outdoors, or the outdoors again for null. */
    show(r) { room = r; renderer.shadowMap.needsUpdate = true; },
    heightAt: terrain.heightAt,
    collide: collider.collide,
    busRoute: layout.busRoute,
    goals: layout.goals,
    render(outdoors, camera) { const scene = room?.scene ?? outdoors; if (high) post.render(scene, camera, !!room); else renderer.render(scene, camera); },
    resize() { if (!high) post.free(); }, // targets follow the drawing buffer on the next frame
    setQuality(q) { high = q !== 'low'; },
    update(dt, camera, state) {
      if (room) { renderer.shadowMap.needsUpdate = true; return; } // only the player and the furniture cast shadows in here
      const ground = terrain.heightAt(camera.position.x, camera.position.z);
      wind.value += dt; sky.update(dt, camera, ground); street.update(dt); live(dt, camera, state, ground); detail(camera.position);
    },
  };
}
