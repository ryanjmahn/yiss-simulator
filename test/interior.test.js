import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayout } from '../src/world/layout.js';
import { CAFETERIA, LOBBY, REACH, createPlan } from '../src/world/interior/plan.js';
import { stepPlayer } from '../src/game/logic.js';

const layout = createLayout(JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url))));
const rooms = Object.fromEntries(['lobby', 'cafeteria'].map(id => [id, createPlan(id, layout.entry.at)])), size = { lobby: LOBBY, cafeteria: CAFETERIA };
const person = at => ({ x: at.x, y: 0, z: at.z, vx: 0, vy: 0, vz: 0, heading: at.heading, grounded: true, speed: 0 });
const ways = [['lobby', null], ['lobby', 'cafeteria'], ['cafeteria', 'lobby']];

test('every door leads somewhere that leads back, and you arrive clear of the walls near it', () => {
  for (const [id, from] of ways) {
    const room = rooms[id], a = room.arrive(from), p = { ...a };
    room.collide(p, 0.35);
    assert.ok(Math.hypot(p.x - a.x, p.z - a.z) < 1e-6, `${id} from ${from}`);
    const back = room.doors.find(d => d.to === from);
    assert.ok(Math.hypot(back.x - a.x, back.z - a.z) < 3.5);
    assert.match(back.text, /^E to /);
  }
  for (const id in rooms) for (const d of rooms[id].doors) if (d.to) assert.ok(rooms[d.to].arrive(id));
  assert.equal(rooms.lobby.door(-10, 25), undefined);
});

test('doors do not overlap, so one press never means two things', () => {
  const [a, b] = rooms.lobby.doors;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > REACH);
});

test('running and jumping anywhere never leaves a room, sticks in a wall or gives NaN', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [id, from] of ways) {
    const room = rooms[id], { x0, z1 } = size[id], seen = new Set(), p = person(room.arrive(from));
    let yaw = 0;
    for (let i = 0; i < 60000; i++) {
      if (i % 45 === 0) yaw = rnd() * 6.283;
      stepPlayer(p, { x: 0, y: 1, run: true, jump: i % 97 === 0 }, yaw, i % 200 ? 1 / 60 : 0.05, room.heightAt, room.collide);
      assert.ok([p.x, p.y, p.z, p.heading].every(Number.isFinite));
      assert.ok(p.x >= x0 + 0.34 && p.x <= -0.34 && p.z >= 0.34 && p.z <= z1 - 0.34 && p.y >= 0, `${id} ${p.x},${p.z}`);
      seen.add(`${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`);
    }
    assert.ok(seen.size > 12, `${id}: only ${seen.size} areas reached`);
  }
});

test('the map marker stays at the cafeteria block', () => {
  for (const [id, from] of ways) {
    const a = rooms[id].arrive(from), [x, z] = rooms[id].toMap(a.x, a.z), [d, t] = layout.entry.of(x, z);
    assert.ok(d > 0 && d < 52 && t > 0 && t < 21, `${id}: ${d},${t}`);
  }
});
