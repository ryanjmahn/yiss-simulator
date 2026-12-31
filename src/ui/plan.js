// What the maps draw beyond the world's own plan (src/world/layout.js): parked coaches, and the measured courts and rooftops in the map's form.
import { A, BEDS, GROUND, PENTHOUSES, TRIANGLE_BED, UNITS } from '../world/courts.js';
import { FIELD } from '../world/layout.js';
import { tint } from './util.js';

const U = [0.9495, 0.3137], V = [-0.3137, 0.9495]; // along and across the blocks
/** Rectangle square to the blocks: centre, metres along, metres across. */
export const slab = (x, z, len, wid) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * len * U[0] + b * wid * V[0]) / 2, z + (a * len * U[1] + b * wid * V[1]) / 2]);

/** Rooftops in metres, from the world's own tables: per block a list of kind, outline. */
export const ROOFTOPS = Object.fromEntries(Object.keys(PENTHOUSES).concat('elementary-south', 'athletic-auditorium').map(id => [id, [
  ...BEDS.filter(b => b[0] === id).flatMap(([, len, wid, spots]) => spots.map(p => ['bed', slab(...A(p), len, wid)])),
  ...(id === 'cafeteria' ? [['bed', TRIANGLE_BED.map(A)]] : []),
  ...(PENTHOUSES[id] ? [[id === 'middle' || id === 'high' ? 'terra' : 'white', PENTHOUSES[id].map(A)]] : []),
  ...UNITS.filter(u => u[0] === id).flatMap(([, ...rows]) => rows.map(([a, b]) => ['units', [A(a), A(b)]])),
]]));
/** Ground surfaces in metres, lightened to the map's paper colours: on the field or the plaza, colour, outline. */
// The two playing courts are drawn line by line in the world, so their outlines are repeated here.
export const HARD = [[[1295, -651], [1475, -591], [1448, -508], [1268, -568]], [[1570, -586], [1664, -552], [1628, -437], [1522, -470]]].map(p => p.map(A));
export const SURFACES = GROUND.map(([level, , color, pts]) => ({ field: level === FIELD, color: tint(color, 0.22), p: pts.map(A) })).concat(HARD.map(p => ({ field: true, color: '#5F6A88', p })));
/** The six lines of the five-lane track, and the play structures: place, size, height, colour. */
export const LANES = Array.from({ length: 6 }, (_, k) => [A([1182 + 10 * k, -531 + 3.2 * k]), A([930 + 9.6 * k, 225 + 3.4 * k])]);
export const PLAY = [[[1018, 360], 1.8, 3, '#E5B02E'], [[1095, 386], 1.8, 3, '#E5B02E'], [[1204, 430], 3.2, 3.6, '#D9C39A'], [[1318, 1283], 2.4, 2.6, '#6E7377'], [[1628, 13], 1.8, 3.4, '#2F6FC4'], [[1613, 57], 1.6, 2.2, '#D2452C'], [[1590, 72], 1.6, 2.4, '#2D3F66']].map(([p, ...r]) => [...A(p), ...r]);
/** The mustard auditorium, the east side of the athletic block. */
export const GOLD = [[52.5, -67.5], [63.5, -63.9], [56.4, -41.7], [45.4, -45.3]];
/** Noses of the parked coaches; they all face east, side by side in the bus court. */
export const COACHES = Array.from({ length: 8 }, (_, i) => { const k = (i - 2) * 3.2; return [11.8 + V[0] * k, 24 + V[1] * k]; });
export const COACH = { len: 11.4, wid: 2.5, U };
