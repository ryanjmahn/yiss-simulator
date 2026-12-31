import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildBlossom, WALL_TOP } from '../src/world/blossom.js';
import { inside } from '../src/world/geo.js';
import { createLayout, PLAZA } from '../src/world/layout.js';

test('blossom wall: tiles hang on the court side, in all three tones, in few draw calls', () => {
  const layout = createLayout(JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url)))), added = [];
  buildBlossom({ scene: { add: (...m) => added.push(...m) }, layout, mats: {} });
  const tiles = added.find(m => m.isInstancedMesh), M = new THREE.Matrix4(), P = new THREE.Vector3(), lean = new Set();
  assert.ok(added.length <= 3 && tiles.count > 10000 && tiles.count < 16000, `${added.length} draw calls, ${tiles.count} tiles`);
  for (let i = 0; i < tiles.count; i++) {
    tiles.getMatrixAt(i, M); P.setFromMatrixPosition(M);
    assert.ok(P.y > PLAZA + 1 && P.y < WALL_TOP && !inside(layout.upper['elementary-north'], P.x, P.z), `tile ${i} at ${P.x}, ${P.y}, ${P.z}`);
    const up = M.elements[5]; lean.add(up > 0.9985 ? 'flat' : up > 0.98 ? 'field' : 'lifted');
  }
  assert.equal(lean.size, 3);
});
