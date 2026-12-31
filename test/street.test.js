import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayout } from '../src/world/layout.js';
import { createTerrain } from '../src/world/terrain.js';
import { createCollider } from '../src/world/collide.js';
import { buildStreet, CONFLICTS, CYCLE, EXITS, gradeStreet, signals } from '../src/world/street.js';

const data = JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url)));
const layout = createLayout(data), terrain = createTerrain(data, layout), collider = createCollider([-1650, -1650, 850, 850]);
gradeStreet({ terrain, layout });
// Just enough of a canvas to build without a browser
const pen = new Proxy({}, { get: (o, k) => o[k] ?? (k === 'measureText' ? () => ({ width: 50 }) : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
const street = buildStreet({ scene: { add() {} }, terrain, collider, mats: {} });
for (const [, x, z, h] of street.trees) collider.circle(x, z, Math.max(0.2, h * 0.035)); // as nature.js plants them

test('conflicting signals never go together, and every one gets its turn', () => {
  const go = s => s !== 'red' && s !== 'stop', seen = new Set();
  for (let t = 0; t < CYCLE; t += 0.1) { const s = signals(t); for (const [a, b] of CONFLICTS) assert.ok(!(go(s[a]) && go(s[b])), `${a} and ${b} at ${t.toFixed(1)} s`); for (const k in s) if (go(s[k])) seen.add(k); }
  for (const k of CONFLICTS.flat()) assert.ok(seen.has(k), `${k} never goes`);
});

test('the bus clears every pole, tree, kerb rail and stair on its route', () => {
  for (const [x, z] of layout.busRoute) if (x > 80) { const p = { x, z }; collider.collide(p, 1.4); assert.ok(Math.hypot(p.x - x, p.z - z) < 1e-6, `${x.toFixed(1)}, ${z.toFixed(1)}`); }
  for (let z = -39; z < -15; z += 0.5) { const x = z < -28 ? 93.5 : 92.5, p = { x, z }; collider.collide(p, 1.25); assert.equal(p.x, x, `U-turn swing, z ${z}`); }
});

test('people keep to the pavements, clear of posts and stairs', () => {
  for (const w of street.walks) for (const [x, z] of w) { const p = { x, z }; collider.collide(p, 0.35); assert.ok(Math.hypot(p.x - x, p.z - z) < 1e-6, `${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('each exit is a walkable stair down to a closed foot', () => {
  const C = z => { const I = layout.itaewon, i = I.findIndex(p => p[1] <= z), [a, b] = [I[i - 1], I[i]]; return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]); };
  for (const e of EXITS) {
    const o = (e.o0 + e.o1) / 2, dir = -e.mouth, open = e.mouth > 0 ? e.z1 : e.z0, end = e.mouth > 0 ? e.z0 : e.z1, h = z => terrain.heightAt(C(z) + o, z);
    for (let z = open - dir; (end - z) * dir > 0.9; z += dir * 0.1) assert.ok(Math.abs(h(z + dir * 0.6) - h(z)) < 0.48, `exit ${e.n} too steep at ${z.toFixed(1)}`);
    assert.ok(h(open - dir) - h(end - dir) > 4, `exit ${e.n} goes down`);
    const p = { x: C(end), z: end - dir * 0.5 }; p.x += o; for (let i = 0; i < 40; i++) { p.z += dir * 0.05; collider.collide(p, 0.35); } assert.ok((end - p.z) * dir > 0, `exit ${e.n} is closed`);
  }
});
