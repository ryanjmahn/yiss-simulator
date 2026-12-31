import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLayout } from '../src/world/layout.js';
import { ATHLETICS, AUDITORIUM, CAFETERIA, GYM, LOBBY, POOL, REACH, createPlan } from '../src/world/interior/plan.js';
import { inside } from '../src/world/geo.js';
import { stepPlayer } from '../src/game/logic.js';

const layout = createLayout(JSON.parse(readFileSync(new URL('../public/data/world.json', import.meta.url))));
const rooms = {}, size = { lobby: LOBBY, cafeteria: CAFETERIA, athletics: ATHLETICS, gym: GYM, pool: POOL, auditorium: AUDITORIUM };
for (const id in size) rooms[id] = createPlan(id, layout.entry.at);
const person = (at, h) => ({ x: at.x, y: h(at.x, at.z), z: at.z, vx: 0, vy: 0, vz: 0, heading: at.heading, grounded: true, speed: 0 });
const ways = [['lobby', null], ['lobby', 'cafeteria'], ['cafeteria', 'lobby'], ['athletics', null], ['athletics', 'gym'], ['athletics', 'pool'], ['gym', 'athletics'], ['pool', 'athletics'], ['auditorium', null]];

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
  for (const id in rooms) for (const a of rooms[id].doors) for (const b of rooms[id].doors) assert.ok(a === b || Math.hypot(a.x - b.x, a.z - b.z) > REACH);
});

test('running and jumping anywhere never leaves a room, sticks in a wall or gives NaN', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const [id, from] of ways) {
    const room = rooms[id], { x0, z1 } = size[id], seen = new Set(), p = person(room.arrive(from), room.heightAt);
    let yaw = 0;
    for (let i = 0; i < 60000; i++) {
      if (i % 45 === 0) yaw = rnd() * 6.283;
      stepPlayer(p, { x: 0, y: 1, run: true, jump: i % 97 === 0 }, yaw, i % 200 ? 1 / 60 : 0.05, room.heightAt, room.collide);
      assert.ok([p.x, p.y, p.z, p.heading].every(Number.isFinite));
      assert.ok(p.x >= x0 + 0.34 && p.x <= -0.34 && p.z >= 0.34 && p.z <= z1 - 0.34 && p.y >= room.heightAt(p.x, p.z) - 0.5, `${id} ${p.x},${p.z}`);
      seen.add(`${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`);
    }
    assert.ok(seen.size > Math.min(12, -x0 * z1 / 36 - 1), `${id}: only ${seen.size} areas reached`);
  }
});

test('the map marker stays at the cafeteria block', () => {
  for (const [id, from] of ways.filter(([id]) => ['lobby', 'cafeteria'].includes(id))) {
    const a = rooms[id].arrive(from), [x, z] = rooms[id].toMap(a.x, a.z), [d, t] = layout.entry.of(x, z);
    assert.ok(d > 0 && d < 52 && t > 0 && t < 21, `${id}: ${d},${t}`);
  }
});

test('the gym and pool lie under the field, the auditorium inside its block', () => {
  for (const [id, ring] of [['athletics', layout.field], ['gym', layout.field], ['pool', layout.field], ['auditorium', layout.upper['athletic-auditorium']]]) {
    const { x0, z1 } = size[id];
    for (const [x, z] of [[-0.8, 0.8], [x0 + 0.8, 0.8], [x0 + 0.8, z1 - 0.8], [-0.8, z1 - 0.8]]) assert.ok(inside(ring, ...rooms[id].toMap(x, z)), `${id} ${x},${z}`);
  }
});

test('you can reach the stage by its steps and climb the gym stand, but not walk on the water', () => {
  const go = (id, x, z, yaw, secs) => { const r = rooms[id], p = person({ x, z, heading: 0 }, r.heightAt); for (let i = 0; i < secs * 60; i++) stepPlayer(p, { x: 0, y: 1, run: false, jump: false }, yaw, 1 / 60, r.heightAt, r.collide); return p; };
  const actor = go('auditorium', -0.65, 10.9, 0, 1.2);
  assert.ok(actor.z < AUDITORIUM.lip && actor.y === AUDITORIUM.stage, `${actor.z},${actor.y}`);
  assert.ok(go('gym', -17, 7, 0, 5).y > 1.9);
  assert.ok(go('pool', -1.3, 17, Math.PI / 2, 5).x > POOL.water.x1);
});

test('outside doors lead to rooms that lead out again, and you stand clear in front of each', () => {
  for (const d of layout.doors) {
    assert.ok(rooms[d.to].doors.some(q => q.to === null));
    const gap = Math.hypot(d.at[0] - d.out[0], d.at[1] - d.out[1]);
    assert.ok(gap > 1 && gap < REACH);
  }
});
