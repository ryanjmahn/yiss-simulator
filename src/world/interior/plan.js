// Floor plans of the rooms you can walk into. Pure data and maths: no three.js, no DOM.
// Each room has its own metres: x runs towards the plaza and ends at 0 on the glass front, z runs south, y is 0 on its floor.
// Sizes are guesses from pictures; reference/interior/shared-layout/SHEET.md says which.
import { createCollider } from '../collide.js';

const range = (n, at) => Array.from({ length: n }, (_, i) => at(i));

export const LOBBY = {
  name: 'Main Lobby', x0: -13, z1: 31, ceiling: 2.95,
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
// The Athletic Building lies under the field, behind the deck; the auditorium is the block beside it. x = 0 is the east wall in each.
export const ATHLETICS = {
  name: 'Athletic Building', x0: -16, z1: 10, ceiling: 7.5, gallery: { z: 3.2, under: 3, floor: 3.9 }, columns: [[-8.5, 3]], half: 0.3,
  gym: -5, pool: 1.5, exit: 6.6, benches: [[-11.5, 9.3, 3], [-6, 9.3, 3]],
};
export const GYM = {
  name: 'Main Gym', x0: -34, z1: 24, ceiling: 9.5, columns: [], half: 0, door: -5,
  court: { x: -17, z: 13.6, l: 28, w: 15 }, stand: { x0: -32, x1: -2, z: 4.5, tiers: 6, rise: 0.33, tread: 0.75 },
};
export const POOL = {
  name: 'Aquatics Center', x0: -21, z1: 34, ceiling: 6.5, columns: [], half: 0, door: 26,
  water: { x0: -18, x1: -5, z0: 5, z1: 30, y: -0.12 }, lanes: 6,
};
// Heights are from the floor at the back; the seats slope down to the stage.
export const AUDITORIUM = {
  name: 'Auditorium', x0: -19, z1: 28.4, ceiling: 7.7, columns: [], half: 0, door: -15,
  low: -1.3, stage: -0.4, lip: 9, back: 1, arch: { x0: -16.5, x1: -2.5, z: 7.6, top: 5.1 }, balcony: { z: 22, under: 2.75 },
  rows: 14, first: 12.6, pitch: 0.95, seat: 0.56, middle: 14, side: 7, aisle: 5.1, turn: 0.2, stairs: { w: 1.3, n: 4, tread: 0.3 },
};
/** Floor height in the auditorium: stage, its two little flights, and the slope under the seats. */
export function rake(x, z) {
  const A = AUDITORIUM, s = A.stairs, side = Math.min(-x, x - A.x0);
  if (z < A.lip) return A.stage;
  const k = Math.floor((z - A.lip) / s.tread);
  if (side < s.w && k < s.n) return A.stage + (A.low - A.stage) * (k + 1) / (s.n + 1);
  return A.low * (1 - Math.min(1, Math.max(0, (z - A.first + 1) / (A.rows * A.pitch))));
}
/** Floor height in the gym: the open stand is a broad flight of steps. */
export function tiers(x, z) { const s = GYM.stand; return x > s.x0 && x < s.x1 && z < s.z ? Math.min(s.tiers, Math.floor((s.z - z) / s.tread) + 1) * s.rise : 0; }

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
    map: [0, 0], place: 'cafeteria',
  },
  // Pictures show the gym doors facing the windows and the pool down a hallway to the west; the exact spots are guesses.
  athletics: {
    ...ATHLETICS,
    doors: [{ to: null, x: 0, z: ATHLETICS.exit, text: 'E to go outside' }, { to: 'gym', x: ATHLETICS.gym, z: 0, text: 'E to enter the main gym' }, { to: 'pool', x: ATHLETICS.x0, z: ATHLETICS.pool, text: 'E to enter the pool' }],
    arrive: { null: { x: -1.4, z: ATHLETICS.exit, heading: Math.PI / 2 }, gym: { x: ATHLETICS.gym, z: 1.3, heading: Math.PI }, pool: { x: ATHLETICS.x0 + 1.3, z: ATHLETICS.pool, heading: -Math.PI / 2 } },
    ceilingAt: (x, z) => z < ATHLETICS.gallery.z ? ATHLETICS.gallery.under : ATHLETICS.ceiling,
    blocks: [], low: ATHLETICS.benches.map(([x, z, l]) => [x - l / 2, z - 0.25, x + l / 2, z + 0.25]),
    map: [22.8, -44.6], place: 'athletic',
  },
  gym: {
    ...GYM,
    doors: [{ to: 'athletics', x: GYM.door, z: GYM.z1, text: 'E to go back to the lobby' }],
    arrive: { athletics: { x: GYM.door, z: GYM.z1 - 1.3, heading: 0.5 } },
    ceilingAt: () => 8.3, blocks: [], low: [], heightAt: tiers,
    map: [22.3, -68.6], place: 'athletic',
  },
  pool: {
    ...POOL,
    doors: [{ to: 'athletics', x: 0, z: POOL.door, text: 'E to go back to the lobby' }],
    arrive: { athletics: { x: -1.3, z: POOL.door, heading: 1.1 } },
    ceilingAt: () => POOL.ceiling, blocks: [],
    // The water is out of bounds, and so are the starting blocks and the bench by the mural.
    low: [[POOL.water.x0 - 0.3, 3.9, POOL.water.x1 + 0.3, POOL.water.z1 + 0.3], [POOL.x0, 7, POOL.x0 + 0.6, 27], [-17, 0, -3, 0.7]],
    map: [56.3, -69.1], place: 'athletic',
  },
  auditorium: {
    ...AUDITORIUM,
    doors: [{ to: null, x: AUDITORIUM.door, z: AUDITORIUM.z1, text: 'E to go outside' }],
    arrive: { null: { x: AUDITORIUM.door, z: AUDITORIUM.z1 - 1.3, heading: 0 } },
    ceilingAt: (x, z) => z > AUDITORIUM.balcony.z - 0.6 ? AUDITORIUM.balcony.under : z < AUDITORIUM.arch.z ? AUDITORIUM.arch.top + 1 : 6.7,
    blocks: [{ x0: AUDITORIUM.x0, x1: 0, z0: 0, z1: AUDITORIUM.back }, { x0: AUDITORIUM.x0, x1: AUDITORIUM.arch.x0, z0: 7.2, z1: 7.6 }, { x0: AUDITORIUM.arch.x1, x1: 0, z0: 7.2, z1: 7.6 }],
    low: (({ x0, first, rows, pitch, seat, middle, side, aisle }) => {
      const c = x0 / 2, m = middle * seat / 2 + 0.03, o = aisle + side * seat + 0.1, a = first - 0.35, b = first + (rows - 1) * pitch + 0.4;
      return [[c - m, a, c + m, b], [c - o, a - 0.8, c - aisle, b], [c + aisle, a - 0.8, c + o, b]];
    })(AUDITORIUM),
    heightAt: rake,
    map: [-8.6, -68], place: 'auditorium',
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
    id, name: p.name, place: p.place ?? null, middle: [p.x0 / 2, p.z1 / 2], doors: p.doors, arrive: from => p.arrive[from],
    heightAt: p.heightAt ?? (() => 0),
    // The room's edge is also a hard limit, so no step can end beyond it.
    collide(pos, r) { body.collide(pos, r); pos.x = Math.max(p.x0 + r, Math.min(-r, pos.x)); pos.z = Math.max(r, Math.min(p.z1 - r, pos.z)); },
    // For the camera, which passes over tables but not through walls or ceilings.
    solid: (x, y, z) => x < p.x0 + 0.2 || x > -0.2 || z < 0.2 || z > p.z1 - 0.2 || y > p.ceilingAt(x, z) - 0.2 || solids.some(r => within(r, x, z, 0.2)),
    door: (x, z) => p.doors.find(d => Math.hypot(d.x - x, d.z - z) < REACH),
    toMap: (x, z) => at(p.map[0] - x, p.map[1] + z),
  };
}
