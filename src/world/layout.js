// Campus plan: levels, platforms, roads and the bus route. Pure maths.
import { clip, offset, orient, resample, smooth } from './geo.js';

export const PLAZA = 15, FIELD = 28.3, DECK = 16.6, SOUTH = 105; // SOUTH: v of the field's south edge

export function createLayout(data) {
  // Traced from the 2024 aerial picture (reference/kr): sky_m x = (px-1306)/8, z = (py-785)/8; sky_n 1226, 1385; sky_s 1306, 305.
  // It was taken from straight above, so outlines are used as they lie.
  // Field frame: u runs east, v runs south from the turf's north-west corner.
  const [o, ne, sw] = [[-8.1, -161.7], [48.4, -142.9], [-38.7, -71.3]];
  const W = Math.hypot(ne[0] - o[0], ne[1] - o[1]), L = Math.hypot(sw[0] - o[0], sw[1] - o[1]);
  const U = [(ne[0] - o[0]) / W, (ne[1] - o[1]) / W], V = [(sw[0] - o[0]) / L, (sw[1] - o[1]) / L];
  const uv = (u, v) => [o[0] + U[0] * u + V[0] * v, o[1] + U[1] * u + V[1] * v];
  const skew = U[0] * V[1] - U[1] * V[0]; // the two sides are not quite square to each other
  const toUV = (x, z) => [((x - o[0]) * V[1] - (z - o[1]) * V[0]) / skew, ((z - o[1]) * U[0] - (x - o[0]) * U[1]) / skew];
  const ring = (...p) => p.map(q => uv(...q));

  const field = ring([-12.3, -26.5], [55.5, -26.5], [55.5, -7.5], [70, -7.5], [73, -4], [73, 69.5], [65, 69.5], [65, SOUTH], [-12.3, SOUTH]);
  // Where the plaza overlooks the drive, from the cafeteria's south-east corner to beyond the elementary circle.
  const rim = [[24.9, 18.1], [24.6, 22], [25, 27], [27, 33.3], [31.2, 41.3], [36.6, 50.3], [40.8, 58], [43.5, 63.5], [44.6, 70], [45.2, 80], [42.5, 88]];
  // The first `cut` edges are the hillside retaining wall, from the south-east round to the field.
  const campus = [[27.5, 92.6], [-37.6, 71], [-46, 41.5], [-51, 31], [-59, 19], [-63.3, 13], [-68.4, -0.7], [-68.6, -3.8], [-66, -8.2], [-55.8, -36.6], uv(-6, SOUTH),
    uv(65, SOUTH), uv(65, 69.5), uv(73.3, 69.5), [39.3, -72.6], [64.3, -64.7], [70, -62], [71, -50], [68, -38], [64, -24], [61, -12], [58.5, -3], [56.5, -2], [49.5, -5.5],
    [43, -5.8], [41.7, -7.2], [39.7, -8.4], [38, -9.7], [32.4, -2.4], [31.5, -1.9], [28.2, 8.6], [27.3, 11.7], ...rim, [34, 92.6]];
  const cut = 10;
  // Grass wedge between the field's east fence and a dark block wall. The wall's plan is from the aerial, its top [x, z, y] from the
  // photograph taken from the air: level with the field at the north end, some five metres lower at the south.
  const cap = [[62.4, -142.2, 28.3], [62.4, -132, 28.3], [62.4, -120, 27.3], [62.4, -110, 25.1], [62.4, -100, 23.2], [62.2, -90, 23], [62, -82, 22.7], [61, -77, 22.6], [55, -79, 23.4], [49, -81.3, 24.9], [45, -81.8, 26.4], [41.4, -80.1, 28.3]];
  const sand = cap.map(q => q.slice(0, 2));

  // The walkway level by the athletic block: a paved deck, the open passage under the covered walkway, steps down to the forecourt,
  // the vehicle ramp that dives under it all, and the broad flight up to the field.
  const deck = {
    p: [[15, -42.6], uv(65, SOUTH), uv(65, 97), uv(74.2, 97), [28.45, -38.15], [26.9, -33.24], [25.2, -33.4], [14.3, -37.2]],
    under: [[9.4, -44.3], [15, -42.6], [14.3, -37.2], [11.9, -30.6], [5.6, -33.1]],
    steps: { p: [[28.45, -38.15], [31.02, -37.33], [29.47, -32.42], [26.9, -33.24]], n: 10, tread: 0.27 },
    ramp: { p: [[25.2, -33.4], [14.3, -37.2], [12.2, -30.4], [23.8, -26.8]], depth: 2.6, run: 11.4 },
    stairs: { u0: 65.3, u1: 73.3, v0: 97, flights: 5, flight: 5.5, risers: 15, tread: 0.3 },
  };
  // The lawn between the cafeteria and the drive: six long stone steps on the diagonal, the straight pale walkway beside them, which
  // goes on down to the gate as the footpath, a stepped path up to the cafeteria, and the grey paved apron at the head of it all.
  // The winding staircase, from the aerials: its outline snakes, but every step is straight and parallel, so the sides are saw-toothed.
  // `down` points down the flight; each side is given as points running down it.
  const stair = { down: [0.9063, 0.4226], from: 29.75, risers: 26, tread: 0.365, fall: 3.05 };
  stair.at = (s, t) => [stair.down[0] * s + stair.down[1] * t, stair.down[1] * s - stair.down[0] * t];
  stair.of = (x, z) => [x * stair.down[0] + z * stair.down[1], x * stair.down[1] - z * stair.down[0]];
  const sides = [[[28.1, 9.4], [29, 11.4], [29.8, 12.3], [31, 11.4], [32.2, 11.1], [33.3, 11.6], [33.8, 13.2], [34.5, 13.7], [36.6, 13.3]], [[26.8, 12.7], [27.7, 14.7], [28.2, 15.9], [29.2, 15], [30.5, 14.6], [32, 15.1], [32.5, 16.4], [33.2, 17.1], [35.8, 17.9]]].map(p => p.map(q => stair.of(...q)));
  const edge = (p, s) => { let i = 0; while (i < p.length - 2 && p[i + 1][0] < s) i++; const [a, b] = [p[i], p[i + 1]]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0]))); };
  // treads[0] is the floor at the head, the last one the landing beside the walkway.
  const treads = Array.from({ length: stair.risers + 1 }, (_, k) => {
    const s1 = stair.from + k * stair.tread, s0 = k ? s1 - stair.tread : s1 - 0.9, [a, b] = sides.map(p => edge(p, (s0 + s1) / 2));
    return k < stair.risers ? [stair.at(s0, a), stair.at(s1, a), stair.at(s1, b), stair.at(s0, b)] : [stair.at(s0, a), [37, 13.3], [36.6, 17.8], stair.at(s0, b)];
  }), climb = [...treads.flatMap(r => [r[0], r[1]]), ...treads.flatMap(r => [r[3], r[2]]).reverse()];
  const lawn = {
    // Measured walls: NE end by the walkway, SW end, height of the level top above the plaza. Each stands clear of the lawn below it by nothing at SW and by `face` at NE.
    steps: [[[37.95, -9.8], [32.15, -2.4], 0.45], [[39.45, -8.3], [33.25, 0.45], 0.05], [[39.05, -4.35], [33.95, 2.95], -0.4], [[38.45, 0.1], [34.65, 5.35], -0.75], [[37.8, 4.05], [35.25, 7.85], -1.2], [[37.35, 7.95], [35.85, 10.05], -1.65]].map(([a, b, top]) => ({ a, b, top: PLAZA + top })),
    face: 0.45, cap: 0.19,
    path: resample(smooth([[40.8, -8.2], [40, -1], [38.9, 6], [38.1, 12], [37.5, 17], [36.6, 23], [36.6, 29], [37.1, 34], [38.7, 40], [41.5, 45.5], [45.5, 51], [50, 55.5], [56, 59.2], [64, 63], [72, 65.3], [80, 67], [89, 69.2]], 2), 1),
    climb, treads, stair,
    apron: [[37.95, -9.8], [32.15, -2.4], [31.4, -1.8], [26.2, -3.6], [26.5, -6], [27.6, -9.6], [29.4, -12.4], [31.8, -14.5], [34.8, -15.8], [38, -16.1], [41, -15.5], [40.8, -12], [40.8, -8.8], [39.7, -8.4]],
    area: [[37.79, -9.92], [39.7, -8.4], [41.9, -7.2], [41.2, -1], [40.1, 6], [39.2, 12], [38.6, 18.1], [38.2, 19.4], [24.79, 19.4], [24.9, 18.1], [27.3, 11.7], [28.2, 8.6], [31.5, -1.9], [31.99, -2.52]],
    west: [[32.15, -2.4], [31.5, -1.9], [28.2, 8.6], [27.3, 11.7], [24.9, 18.1], [24.79, 19.4]],
  };

  // The entrance under the cafeteria, solved from street pictures k and c: a paved terrace 1.05 m up, broad steps from the road,
  // and a glazed front 25 m behind the building's east face with its doors straight across from the head of the winding staircase.
  // d runs back from the east face, t runs south from its north corner.
  const entry = { floor: PLAZA + 1.05, edge: 15, front: 25, t: [-3, 20.6], steps: { t: [8.3, 17.3], n: 7, tread: 0.3 }, doors: 13.3 };
  entry.at = (d, t) => [31.4 - 0.9533 * d - 0.302 * t, -1.8 - 0.302 * d + 0.9533 * t];
  entry.of = (x, z) => [-0.9533 * (x - 31.4) - 0.302 * (z + 1.8), -0.302 * (x - 31.4) + 0.9533 * (z + 1.8)];

  // Ways in: the room each leads to, its middle on the wall, and where you stand just outside.
  // The athletic doors open east onto the deck (seen from inside); which wall the auditorium's doors are in is a guess.
  const doors = [
    { to: 'lobby', at: entry.at(entry.front, entry.doors), out: entry.at(entry.front - 1.3, entry.doors), text: 'E to go inside' },
    { to: 'athletics', at: uv(65.5, 101), out: uv(66.7, 101), text: 'E to enter the Athletic Building' },
    { to: 'auditorium', at: [29.8, -42.1], out: [28.47, -42.53], text: 'E to enter the auditorium' },
  ];

  // The upper stretch runs under the lifted front of the cafeteria.
  const drive = resample(smooth([[91, 61], [85, 60.2], [79.5, 59], [69.5, 55.4], [59.8, 50.2], [53.2, 45.4], [47.8, 38.4], [44.4, 29.5], [44.1, 22.5], [45.3, 16], [47.7, 9.3], [49.9, 3], [51.4, -2.5], [52, -8.5], [50, -14.5], [45.5, -18.7], [40, -20.3], [34, -19.6], [28.9, -16], [25.6, -11], [23.7, -6.5], [22, 0], [20.2, 6], [18.4, 12], [17.6, 17], [17.9, 22], [18.9, 27], [20.6, 33], [23.4, 39.5], [26.9, 45], [30.9, 50.5], [34.7, 55.5], [34.7, 60]], 3), 2);
  const island = { x: 36.5, z: 70.3, a: 4.6, b: 1.7, rot: 1.3 };
  const south = resample(smooth([[37.5, 81], [39.5, 91], [38.5, 107], [31.2, 146.4]], 2), 2);
  // Gold slatted screen under trumpet vine, holding up the planted bank outside the plaza railing.
  const screen = resample(smooth([[32.8, 27.5], [34.5, 33], [35.9, 38.5], [38, 44.5], [41.5, 50.5], [46.5, 56.5], [51.8, 62.5], [53.3, 65.5]], 2), 2);
  const itaewon = resample([[95.6, 160], [96.2, 136.2], [97.5, 58.7], [97.6, 53.5], [98.3, 13.3], [106.5, -66.8], [108.5, -91]], 3);

  // Closed loop, keeping right: up the drive, round the elementary turning circle, back down, U-turn on Itaewon-ro.
  // Lane offset by metres from the street: apart round the guardhouse, close together on the hill.
  const LANES = [[0, 3.9], [10, 4], [33, 5.2], [45, 4.6], [55, 3.7], [62, 2.8], [70, 1.9], [76, 1.7], [1e3, 1.7]], long = (drive.length - 1) * 2;
  const lane = t => { const m = t * long, i = LANES.findIndex(q => q[0] > m) || 1, [a, b] = [LANES[i - 1], LANES[i]]; return a[1] + ((b[1] - a[1]) * (m - a[0])) / (b[0] - a[0]); };
  const up = offset(drive, lane), down = offset(drive, t => -lane(t)).reverse();
  const circle = [[33.5, 64.5], [32.3, 71], [33.2, 77.5], [36.8, 80.4], [40.2, 78.5], [40.9, 71.5], [38.6, 66]];
  const main = side => offset(itaewon, side);
  const north = main(5.4).reverse(), southb = main(-5.4);
  const pick = (p, a, b) => p.filter(q => q[1] >= a && q[1] <= b);
  const nb = pick(north, -34, 44).sort((a, b) => b[1] - a[1]), sb = pick(southb, -34, 40).sort((a, b) => a[1] - b[1]);
  const mid = [(nb.at(-1)[0] + sb[0][0]) / 2, -40.5];
  const raw = [...up, ...circle, ...down, [97, 52.5], ...nb, mid, ...sb];
  const busRoute = smooth(resample(smooth(resample(raw, 3, true), 2, true), 3, true), 1, true);

  // The older satellite picture was taken from the east, so whatever stands h metres above the plaza appears LEAN * h too far
  // north-west in it; `seen` puts it back where it stands.
  const LEAN = [0.42, 0.18], seen = ([x, z], y) => [x + LEAN[0] * (y - PLAZA), z + LEAN[1] * (y - PLAZA)];
  const E = [0.9533, 0.302];
  const roof = { 'elementary-south': 26.4, 'elementary-north': 26, high: 27, cafeteria: 28.4, middle: 28.2, 'athletic-auditorium': 28.2 };
  const upper = {
    'athletic-auditorium': [[39.5, -71.8], [63.5, -63.9], [56.4, -41.7], [59.3, -40.6], [57.3, -34.7], [56.5, -34.9], [54.5, -29.3], [28.5, -38.1]],
    middle: [[-48.5, -44.6], [-40.8, -42.1], [-39.1, -47.6], [-23.5, -42.5], [-25.4, -37.2], [-10.1, -32.2], [-8.9, -37.1], [8.6, -31.5], [6.9, -25.6], [22.4, -21.5], [18.2, -11.2], [-52, -35]],
    cafeteria: [[-18, -17.9], [31.4, -1.8], [24.9, 18.1], [-24.2, 1.9]],
    high: [[-55.2, 1.6], [-40.1, 6.6], [-38.6, 1.9], [-22, 7.1], [-24, 13.5], [7.5, 22.8], [3.9, 34.4], [-59.6, 12.9]],
    'elementary-north': [[-41.2, 32.2], [-12.6, 41.5], [-11.2, 36.8], [16.4, 45.6], [14.9, 50.6], [30.1, 55.6], [27, 66.9], [-44.5, 43.1]],
    'elementary-south': [[-32.2, 57.5], [-23.1, 60.2], [-21.4, 55.9], [-5.5, 60.6], [-7.4, 66.4], [30.9, 78.8], [27.6, 89.1], [-35.8, 68.1]],
  };
  for (const id in upper) upper[id] = orient(upper[id]);
  // Fronts lifted on columns: the solid ground floor stops this many metres behind the east face.
  const lift = { 'elementary-south': 10.5, 'elementary-north': 13, cafeteria: entry.front, high: 9 }, soffit = { 'elementary-south': PLAZA + 3.7, 'elementary-north': PLAZA + 4, cafeteria: PLAZA + 4.6, high: PLAZA + 4 };
  const front = p => p.map((a, i) => [a, p[(i + 1) % p.length]]).sort((q, r) => (r[0][0] + r[1][0]) * E[0] + (r[0][1] + r[1][1]) * E[1] - (q[0][0] + q[1][0]) * E[0] - (q[0][1] + q[1][1]) * E[1])[0];
  const solid = Object.fromEntries(Object.entries(upper).map(([id, p]) => {
    const [a] = front(p), d = lift[id];
    return [id, d ? clip(p, [a[0] - E[0] * d, a[1] - E[1] * d], E) : p];
  }));
  // `blocks` are the outlines a vehicle meets; the road runs under the cafeteria's upper storeys.
  const blocks = { ...upper, cafeteria: solid.cafeteria };
  // Columns under the lifted fronts. At the cafeteria: one row by the lawn and a double row across the road, as solved from picture k.
  const columns = Object.entries(lift).flatMap(([id, depth]) => {
    if (id === 'cafeteria') return [1.2, 14.3, 16.6].flatMap(d => [2.6, 9.75, 16.9].map(t => [...entry.at(d, t), id]));
    const [a, b] = front(upper[id]), w = Math.hypot(b[0] - a[0], b[1] - a[1]), n = id === 'high' ? Math.max(2, Math.round(w / 6.6) + 1) : 2, out = [];
    for (let r = 1.2; r < depth - 2; r += 6.8) for (let k = 0; k < n; k++) { const t = (1.3 + ((w - 2.6) * k) / (n - 1)) / w; out.push([a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / w) * r, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / w) * r, id]); }
    return out;
  });
  // Connectors A to E, again as seen in the picture: outline, underside, roof level, roof edge. Nothing else joins the blocks.
  const links = [
    { id: 'A', p: [[-26.4, 50], [-24.5, 50.6], [-27.6, 58.7], [-29.4, 58]], y1: 25.2, edge: 'terracotta' },
    { id: 'B', p: [[-19.3, 26.4], [-14.9, 27.6], [-18.6, 39.3], [-22.9, 38]], y1: 25.2, edge: 'white' },
    { id: 'B2', p: [[-14.9, 27.8], [-9.9, 29.3], [-11.8, 35.9], [-16.8, 34.4]], y1: 22.6, edge: 'white' },
    { id: 'C', p: [[-12.1, 5.2], [-8, 6.6], [-11.2, 16.4], [-15.3, 15]], y1: 25.2, edge: 'white' },
    { id: 'C2', p: [[-7.9, 6.7], [-2.7, 8.4], [-4.6, 14.4], [-9.8, 12.7]], y1: 22.6, edge: 'white' },
  ].map(l => ({ ...l, p: l.p.map(q => seen(q, l.y1)) }));
  links.push({ id: 'D', p: [[-6, -19], [6.9, -14.8], [5.4, -10.4], [-7.6, -14.3]], y1: 23, edge: 'white' }, { id: 'E', p: deck.under, y1: 24.2, edge: 'white' });
  for (const l of links) { l.y0 = PLAZA; l.p = orient(l.p); }
  // For the map: the paved deck, and the roofed hall at the foot of the field stairs with the condenser tower on the field's edge.
  const walk = { id: 'E2', p: orient([[14.3, -37.2], [15, -42.6], [28.5, -38.1], [28.45, -38.15], [26.9, -33.24], [25.2, -33.4]]), y0: PLAZA, y1: DECK, edge: 'white' };
  const wing = { p: orient([uv(65, SOUTH), uv(65, 98), uv(73.5, 98), [28.5, -38.1]]), top: 25, tower: orient([[-10.5, -59.1], [-1.4, -55.9], [-3.3, -49.5], [-12.9, -52.4]]), towerTop: 33.6 };

  const goalAt = (v, dir) => { const [x, z] = uv(W / 2, v); return { x, z, heading: Math.atan2(-V[0] * dir, -V[1] * dir), width: 7.32, height: 2.44 }; };
  const goals = [goalAt(3, 1), goalAt(L - 3, -1)];

  return { entry, doors, sand, cap, screen, W, L, U, V, uv, toUV, seen, field, deck, lawn, rim, campus, cut, drive, island, south, itaewon, lane, busRoute, blocks, upper, solid, soffit, lift, columns, E, roof, links, walk, wing, goals };
}
