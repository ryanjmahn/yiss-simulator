import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inside, lineDist } from '../src/world/geo.js';
import { createLayout } from '../src/world/layout.js';
import { createTerrain } from '../src/world/terrain.js';
import { forecourt, gradeStreet } from '../src/world/street.js';
import { mergeAround } from '../src/world/around.js';

const data = JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url)));
const layout = createLayout(data), terrain = createTerrain(data, layout);
gradeStreet({ terrain, layout });

test('traced roofs join the map once, clear of the school and the bus route', () => {
  const before = data.buildings.length; mergeAround(data);
  const n = data.buildings.length, traced = data.buildings.filter(b => b.kind === 'house' && b.roof); assert.ok(n > before && traced.length > 150);
  mergeAround(data); assert.equal(data.buildings.length, n);
  for (const { p } of traced) { for (const q of p) assert.ok(!inside(layout.campus, ...q), `${q} is on the campus`); for (const q of layout.busRoute) assert.ok(!inside(p, ...q) && lineDist(p, ...q, true).d > 1.4, `${q} is blocked`); }
});

test("Blue Square's forecourt is level with the pavement and has no holes in its heights", () => {
  const { ring, level } = forecourt(terrain);
  for (const q of ring) assert.ok(q.every(Number.isFinite) && Number.isFinite(level(q[1])));
  for (let z = -55; z < 30; z += 2) for (let x = 112; x < 132; x += 0.5) if (z < 14 || z > 26) { const a = terrain.heightAt(x, z), b = terrain.heightAt(x + 0.5, z); if (x > 119) assert.ok(Math.abs(a - b) < 0.2, `step at ${x}, ${z}: ${a} ${b}`); }
});
