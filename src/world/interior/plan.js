// Floor plans of the rooms you can walk into. Pure data and maths: no three.js, no DOM.
// Each room has its own metres: x runs towards the plaza and ends at 0 on the glass front, z runs south, y is 0 on its floor.
// Sizes are guesses from pictures; reference/interior/shared-layout/SHEET.md says which.
import { createCollider } from '../collide.js';

const range = (n, at) => Array.from({ length: n }, (_, i) => at(i));
export const E_IN = 'E to go inside';

export const LOBBY = {
  name: 'Main lobby', x0: -13, z1: 31, ceiling: 2.95,
  atrium: { x0: -7, z0: 20, z1: 28.5, top: 7, gallery: -10 },
  draught: { x0: -2.6, z0: 10.6, z1: 15.4 }, core: { x0: -6.4, x1: -1.2, z0: 17.4, z1: 20 }, lift: -5.2,
  columns: [[-7.45, 4.5], [-7.45, 20.5], [-7.45, 28.1]], half: 0.45,
  // x, z, length, true when it runs north to south
  benches: [[-4.6, 0.75, 2.4], [-10.2, 0.75, 2.4], [-2.7, 16.75, 2], [-0.95, 23.2, 2.4, true], [-0.95, 26.2, 2.4, true], [-12.3, 15, 2.4, true]],
};
export const CAFETERIA = {
  name: 'Cafeteria', x0: -36, z1: 21, ceiling: 3.05, slab: 3.9,
  core: { x0: -31.4, x1: -26.2, z0: 17.7, z1: 21 }, lift: -30.2,
  columns: [6.3, 14.7].flatMap(z => [-5.5, -13, -20.5, -28].map(x => [x, z])), half: 0.4,
  round: [8.75, 12.35].flatMap(z => range(7, i => [-3.4 - 3.85 * i, z])),
  long: [...range(6, i => [-4.1 - 3.75 * i, 1.65]), ...range(6, i => [-4.1 - 3.75 * i, 4.25]), ...range(4, i => [-4.1 - 3.75 * i, 17])],
  counters: [[-32.4, 3, 6.4], [-32.4, 7.7, 11.1], [-32.4, 12.4, 15.8]],
};
export const LONG = { l: 3.65, w: 0.78 }, REACH = 2.1;

const plans = {
  lobby: {
    ...LOBBY,
    // The same doors lead back out. Nothing seen says which lift or stair serves the cafeteria: this lift is a guess.
    doors: [{ to: null, x: -2.6, z: 13, text: 'E to go outside' }, { to: 'cafeteria', x: LOBBY.lift, z: LOBBY.core.z0, text: 'E to take the lift to the cafeteria' }],
    arrive: { null: { x: -6, z: 13, heading: Math.PI / 2 }, cafeteria: { x: LOBBY.lift, z: LOBBY.core.z0 - 1.2, heading: 0 } },
    ceilingAt: (x, z) => { const a = LOBBY.atrium; return x > a.x0 && z > a.z0 && z < a.z1 ? a.top : LOBBY.ceiling; },
    blocks: [LOBBY.draught, LOBBY.core],
    low: LOBBY.benches.map(([x, z, l, ns]) => ns ? [x - 0.25, z - l / 2, x + 0.25, z + l / 2] : [x - l / 2, z - 0.25, x + l / 2, z + 0.25]),
    map: [25, 0.3],
  },
  cafeteria: {
    ...CAFETERIA,
    doors: [{ to: 'lobby', x: CAFETERIA.lift, z: CAFETERIA.core.z0, text: 'E to take the lift to the lobby' }],
    arrive: { lobby: { x: CAFETERIA.lift, z: CAFETERIA.core.z0 - 1.2, heading: -1.4 } },
    ceilingAt: () => CAFETERIA.ceiling,
    blocks: [CAFETERIA.core],
    low: [...CAFETERIA.long.map(([x, z]) => [x - LONG.l / 2, z - 0.68, x + LONG.l / 2, z + 0.68]), ...CAFETERIA.counters.map(([x, a, b]) => [x - 0.45, a, x + 0.45, b])],
    map: [0, 0],
  },
};

const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];

/** Everything the game needs to walk about in a room. `at` maps metres from the cafeteria's corner to the campus map. */
export function createPlan(id, at) {
  const p = plans[id], R = 0.02, body = createCollider([p.x0, 0, 0, p.z1]);
  const walls = [ring(p.x0, 0, 0, p.z1)], posts = p.columns.map(([x, z]) => ring(x - p.half, z - p.half, x + p.half, z + p.half));
  const solids = [...p.blocks.map(b => ring(b.x0, b.z0, b.x1 ?? 0, b.z1)), ...posts];
  walls.forEach(w => body.walls(w, true, R));
  [...solids, ...p.low.map(b => ring(...b))].forEach(r => body.solid(r));
  (p.round || []).forEach(([x, z]) => body.circle(x, z, 1.2));
  const within = ([[x0, z0], , [x1, z1]], x, z, r) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
  return {
    id, name: p.name, doors: p.doors, arrive: from => p.arrive[from],
    heightAt: () => 0,
    // The room's edge is also a hard limit, so no step can end beyond it.
    collide(pos, r) { body.collide(pos, r); pos.x = Math.max(p.x0 + r, Math.min(-r, pos.x)); pos.z = Math.max(r, Math.min(p.z1 - r, pos.z)); },
    // For the camera, which passes over tables but not through walls or ceilings.
    solid: (x, y, z) => x < p.x0 + 0.2 || x > -0.2 || z < 0.2 || z > p.z1 - 0.2 || y > p.ceilingAt(x, z) - 0.2 || solids.some(r => within(r, x, z, 0.2)),
    door: (x, z) => p.doors.find(d => Math.hypot(d.x - x, d.z - z) < REACH),
    toMap: (x, z) => at(p.map[0] - x, p.map[1] + z),
  };
}
