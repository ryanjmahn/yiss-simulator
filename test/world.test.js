import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayout, FIELD, PLAZA } from '../src/world/layout.js';
import { createTerrain } from '../src/world/terrain.js';
import { createCollider } from '../src/world/collide.js';
import { inside, lineDist, orient } from '../src/world/geo.js';
import { headingTo, stepPlayer } from '../src/game/logic.js';

const data = JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url)));
const layout = createLayout(data), terrain = createTerrain(data, layout), { heightAt } = terrain;

test('ground is finite everywhere, including over the gap in the source data', () => {
  for (let x = -2500; x <= 2500; x += 37) for (let z = -2500; z <= 2500; z += 37) {
    const y = heightAt(x, z);
    assert.ok(Number.isFinite(y) && y > -45 && y < 240, `${x},${z}: ${y}`);
  }
});

test('field and plaza are level', () => {
  for (let u = 0; u <= layout.W; u += 3) for (let v = 0; v <= layout.L; v += 3) assert.equal(heightAt(...layout.uv(u, v)), FIELD);
  for (const p of layout.drive.slice(layout.drive.findIndex(q => q[1] < -8))) assert.equal(heightAt(...p), PLAZA);
});

test('no pit opens beside the ends of the field retaining walls', () => {
  for (let v = 88; v < 97; v += 0.5) assert.ok(heightAt(...layout.uv(-13, v)) > FIELD - 1.5, `south-west, v ${v}`);
  // The grass wedge east of the field runs from the field's level down to the top of its wall, without a step on the way
  for (let z = -138; z < -82; z += 4) for (let x = 61.6, last = null; x > layout.uv(73, (z + 138.7) / 0.947)[0] + 0.2; x -= 0.5) { const h = heightAt(x, z); assert.ok(h > 22.4 && h <= FIELD + 1e-6 && (last === null || Math.abs(h - last) < 1.2), `wedge at ${x}, ${z}: ${h}`); last = h; }
});

test('fine and coarse ground meet without a step', () => {
  for (let x = -138; x < 160; x += 3) for (const z of [-240, 220]) assert.ok(Math.abs(heightAt(x, z + 0.01) - heightAt(x, z - 0.01)) < 0.05, `${x},${z}`);
  for (let z = -238; z < 220; z += 3) for (const x of [-140, 160]) assert.ok(Math.abs(heightAt(x + 0.01, z) - heightAt(x - 0.01, z)) < 0.05, `${x},${z}`);
});

test('collide pushes a walker out of a building, off a wall, and back inside the map', () => {
  const c = createCollider([-1650, -1650, 850, 850]), ring = layout.solid.middle;
  c.solid(ring); c.wall([100, 0], [100, 10]);
  const p = { x: 5, z: -24 };
  assert.ok(inside(ring, p.x, p.z));
  c.collide(p, 0.4);
  assert.ok(!inside(ring, p.x, p.z) && lineDist(ring, p.x, p.z, true).d >= 0.4);
  const w = { x: 100.1, z: 5 }; c.collide(w, 0.4); assert.ok(Math.abs(w.x - 100) >= 0.5);
  const far = { x: 9999, z: -9999 }; c.collide(far, 0.4); assert.deepEqual(far, { x: 850, z: -1650 });
});

test('the bus route clears every building and stays drivable', () => {
  const r = layout.busRoute, rings = [...Object.values(layout.blocks), ...data.buildings.map(b => orient(b.p))];
  assert.ok(r.length > 100);
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length], run = Math.hypot(q[0] - p[0], q[1] - p[1]);
    assert.ok(run > 0.1 && run < 4, `gap ${run} at ${p}`);
    assert.ok(Math.abs(heightAt(...q) - heightAt(...p)) < Math.max(0.15 * run, 0.35), `steep at ${p}`);
    for (const b of rings) assert.ok(!inside(b, ...p) && lineDist(b, ...p, true).d > 1.6, `building at ${p}`);
  });
});

test('a bus fits between the columns and under the storeys that overhang its route', () => {
  assert.ok(layout.columns.length > 6);
  for (const p of layout.busRoute) {
    for (const c of layout.columns) assert.ok(Math.hypot(c[0] - p[0], c[1] - p[1]) > 1.25 + 0.75, `column at ${p}`);
    for (const [id, y] of Object.entries(layout.soffit)) if (inside(layout.upper[id], ...p)) assert.ok(y - heightAt(...p) > 3.6, `${id} too low at ${p}`);
  }
  assert.ok(layout.busRoute.some(p => inside(layout.upper.cafeteria, ...p)), 'the road runs under the cafeteria front');
});

test('the grass steps, the winding staircase, the deck steps and the field stairs can be walked both ways', () => {
  const walk = (route, run) => {
    const p = { x: route[0][0], z: route[0][1], y: heightAt(...route[0]), vx: 0, vy: 0, vz: 0, heading: 0, grounded: true };
    for (const [x, z] of route.slice(1)) for (let i = 0; Math.hypot(p.x - x, p.z - z) > 0.4; i++) {
      assert.ok(i < 1800, `stuck at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} on the way to ${x}, ${z}`);
      stepPlayer(p, { x: 0, y: 1, run, jump: false }, headingTo(p.x, p.z, x, z), 1 / 60, heightAt, () => {});
      assert.ok(Math.abs(p.y - heightAt(p.x, p.z)) < 0.6, `off the ground at ${p.x}, ${p.z}`);
    }
    return p.y;
  };
  const { steps, path } = layout.lawn, mid = ({ a, b }) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], last = mid(steps[5]);
  const down = [[34, -8], ...steps.map(mid), [last[0] + 0.7, last[1] + 0.6]], fall = steps[0].top - (heightAt(steps[5].a[0] + 0.3, steps[5].a[1] + 0.5));
  assert.ok(fall > 2.2 && fall < 2.8, `the lawn falls ${fall}`);
  // Measured: level tops 0.36 to 0.46 m apart, flush with the lawn at the south-west end and proud of it at the walkway end
  steps.forEach(({ a, b, top }, i) => {
    if (i) assert.ok(steps[i - 1].top - top > 0.34 && steps[i - 1].top - top < 0.47, `rise at wall ${i + 1}`);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), e = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], below = m => top - heightAt(a[0] + e[0] * m + e[1] * 0.25, a[1] + e[1] * m - e[0] * 0.25);
    assert.equal(heightAt(...mid({ a, b })), top);
    assert.ok(below(0.4) > 0.3 && below(0.4) < 0.6 && below(l - 0.1) < 0.12 + (i ? 0 : 0.5), `face at wall ${i + 1}: ${below(0.4)}, ${below(l - 0.1)}`);
  });
  // The winding staircase: 24 to 28 even, parallel steps, each one felt underfoot, landing level with the walkway
  const { treads, stair } = layout.lawn, centre = r => [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2], flight = treads.map(centre), levels = flight.map(q => heightAt(...q));
  assert.ok(stair.risers >= 24 && stair.risers <= 28 && treads.length === stair.risers + 1);
  levels.slice(1).forEach((h, k) => assert.ok(Math.abs(levels[k] - h - stair.fall / stair.risers) < 1e-9, `riser ${k + 1}`));
  assert.ok(levels[0] === PLAZA && Math.abs(levels.at(-1) - heightAt(37.7, 15.5)) < 0.01, `landing ${levels.at(-1)}, walkway ${heightAt(37.7, 15.5)}`);
  // From the walkway up to the school's front doors, clear of the columns
  const { entry } = layout, foot = entry.edge - entry.steps.n * entry.steps.tread, doors = entry.at(entry.front - 0.5, entry.doors);
  assert.equal(heightAt(...doors), entry.floor);
  for (let k = 0; k < entry.steps.n; k++) assert.ok(Math.abs(heightAt(...entry.at(foot + (k + 0.5) * entry.steps.tread, entry.doors)) - PLAZA - ((k + 1) * (entry.floor - PLAZA)) / entry.steps.n) < 1e-9, `entrance step ${k + 1}`);
  const winding = [doors, entry.at(foot - 1, entry.doors), [26.6, 10], ...flight, [37.7, 15.5]];
  for (let i = 1; i < winding.length; i++) for (const c of layout.columns) assert.ok(lineDist([winding[i - 1], winding[i]], c[0], c[1]).d > 1.1, `column in the way at ${c}`);
  const field = [[36, -29], [30.6, -35], [27.5, -36.2], layout.uv(68, 95), layout.uv(68, 66)];
  for (const route of [down, winding, path, field]) for (const run of [false, true]) { walk(route, run); walk([...route].reverse(), run); }
  assert.ok(Math.abs(heightAt(...field.at(-1)) - FIELD) < 0.01);
});

test('goals face midfield', () => {
  const mid = layout.uv(layout.W / 2, layout.L / 2);
  for (const g of layout.goals) {
    const d = Math.hypot(mid[0] - g.x, mid[1] - g.z);
    assert.ok((-Math.sin(g.heading) * (mid[0] - g.x) - Math.cos(g.heading) * (mid[1] - g.z)) / d > 0.999);
  }
});

test('beside the vine screen the feet are on the drawn grass', async () => {
  // Lettering needs a canvas; a blank one is enough here.
  globalThis.document ??= { createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {}, measureText: () => ({ width: 1 }) }) }) };
  const { buildGrounds } = await import('../src/world/grounds.js'), { Builder } = await import('../src/world/mesh.js'), { createCollider } = await import('../src/world/collide.js');
  const [B, G, F] = [0, 0, 0].map(() => new Builder()), collider = createCollider([-900, -900, 900, 900]), { terrainAt } = terrain;
  buildGrounds({ scene: { add() {} }, layout, terrain, collider, greens: [] }, B, G, F);
  const P = F.p, up = (x, z) => { let y = terrainAt(x, z); for (let i = 0; i < P.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = P.slice(i, i + 9); if (Math.min(ax, bx, cx) > x || Math.max(ax, bx, cx) < x || Math.min(az, bz, cz) > z || Math.max(az, bz, cz) < z) continue;
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (d > -1e-9) continue; const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d; if (u > -1e-6 && v > -1e-6 && u + v < 1 + 1e-6) y = Math.max(y, ay + u * (by - ay) + v * (cy - ay)); } return y; };
  let n = 0;
  for (let x = 25.25; x < 54; x += 1) for (let z = 27.25; z < 66; z += 1) {
    const q = { x, z }; collider.collide(q, 0.3); if (q.x !== x || q.z !== z || lineDist(layout.screen, x, z).d > 5 || lineDist(layout.drive, x, z).d < 5.5) continue;
    n++; assert.ok(Math.abs(up(x, z) - heightAt(x, z)) < 0.05, `at ${x}, ${z}: walks at ${heightAt(x, z).toFixed(2)}, grass at ${up(x, z).toFixed(2)}`);
  }
  assert.ok(n > 100, `${n} places sampled`);
});

test('the player fits under the elementary fronts and round to the triangular court', () => {
  const c = createCollider([-900, -900, 900, 900]); for (const r of Object.values(layout.solid)) c.solid(r); for (const [x, z] of layout.columns) c.circle(x, z, 0.6); c.walls(layout.campus.slice(0, layout.cut + 1), false, 0.2);
  for (const [x, z] of [[-61.4, 13], [27.5, 84.2], [22, 82.4], [26, 60.5]]) { const q = { x, z }; c.collide(q, 0.4); assert.ok(q.x === x && q.z === z, `${x}, ${z} pushed to ${q.x.toFixed(2)}, ${q.z.toFixed(2)}`); assert.equal(heightAt(x, z), PLAZA); }
});
