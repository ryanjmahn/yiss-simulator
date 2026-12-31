import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCourts, YARD } from '../src/world/courts.js';
import { inside, lineDist } from '../src/world/geo.js';
import { createLayout } from '../src/world/layout.js';

test('courts stand on the plaza or the field, clear of the drive, the spawn and the pitch', () => {
  const ink = new Proxy({}, { get: () => () => ({ width: 1 }), set: () => true });
  globalThis.document ??= { createElement: () => ({ getContext: () => ink }) };
  const layout = createLayout(JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url)))), solids = [], meshes = [];
  const collider = { circle: (x, z, t) => solids.push([x, z, t]), wall: (a, b, t = 0.12) => solids.push([...a, t], [...b, t]), solid: p => p.forEach(q => solids.push([...q, 0])) };
  buildCourts({ scene: { add: (...m) => meshes.push(...m) }, layout, terrain: { heightAt: (x, z) => 25 + 0 * (x + z) }, collider, mats: {} });
  assert.ok(solids.length > 60 && meshes.length < 13, `${meshes.length} draw calls`);
  for (const m of meshes) assert.ok(m.geometry.attributes.position.array.every(Number.isFinite), 'finite vertices');
  for (const [x, z, t] of solids) {
    const at = `solid at ${x.toFixed(1)}, ${z.toFixed(1)}`, [u, v] = layout.toUV(x, z);
    assert.ok(inside(layout.campus, x, z) || inside(layout.field, x, z) || inside(YARD, x, z), `${at} is off the school grounds`);
    assert.ok(Math.hypot(x - 38.5, z - 60) > t + 4, `${at} is at the spawn`);
    assert.ok(lineDist(layout.drive, x, z).d > t + 4, `${at} is on the drive`);
    assert.ok(!(u > 1 && u < layout.W - 1 && v > 3 && v < layout.L - 3), `${at} is on the pitch`);
  }
});
