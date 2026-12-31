import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inside } from '../src/ui/campusart.js';
import { COACHES, ROOFTOPS } from '../src/ui/plan.js';
import { createLayout } from '../src/world/layout.js';
import { arrived, bearing, bearingTo, carry, cleanOutfit, cleanSettings, formatDistance, formatTime, matches, mixView, placeLabels, project, safeUrl, scaleBar, seoulTime, turn, unproject, walkingTime, zoomAt } from '../src/ui/util.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const view = { cx: 20, cz: -30, scale: 2.5, w: 800, h: 600 };

test('map projection round trip, with north up', () => {
  const [sx, sy] = project(view, 62, 56);
  const [x, z] = unproject(view, sx, sy);
  near(x, 62);
  near(z, 56);
  assert.ok(project(view, 0, -100)[1] < project(view, 0, 100)[1], 'north is drawn above south');
});

test('zoom keeps the point under the cursor and respects limits', () => {
  const before = unproject(view, 130, 440);
  const after = unproject(zoomAt(view, 130, 440, 1.7), 130, 440);
  near(before[0], after[0]);
  near(before[1], after[1]);
  assert.equal(zoomAt(view, 0, 0, 1000).scale, 8);
  assert.equal(zoomAt(view, 0, 0, 0.0001).scale, 0.2);
});

test('time formatting', () => {
  assert.equal(formatTime(75), '1:15');
  assert.equal(formatTime(59.2), '1:00');
  assert.equal(formatTime(0.1), '0:01');
  assert.equal(formatTime(-3), '0:00');
  assert.equal(formatTime(undefined), '--:--');
  assert.equal(seoulTime(new Date('2026-01-01T15:05:00Z')), '00:05');
});

test('compass', () => {
  near(bearing(0), 0);
  near(bearing(Math.PI / 2), 270); // a left turn from north faces west
  near(bearing(-Math.PI * 2.5), 90);
  near(bearingTo(0, 0, 10, 0), 90);
  near(bearingTo(0, 0, 0, 10), 180);
  near(turn(350, 10), 20);
  near(turn(10, 350), -20);
});

test('only https links pass', () => {
  assert.equal(safeUrl('https://yisseoul.org/about'), 'https://yisseoul.org/about');
  for (const bad of ['http://a.com', 'javascript:alert(1)', 'data:text/html,x', '//a.com', '', null, undefined]) assert.equal(safeUrl(bad), null);
});

test('saved values are checked', () => {
  const base = { quality: 'high', sensitivity: 1, sound: true, northUp: false };
  assert.deepEqual(cleanSettings(null, base), base);
  assert.deepEqual(cleanSettings({ quality: 'ultra', sensitivity: 99, sound: 'no', northUp: true }, base), { quality: 'high', sensitivity: 3, sound: true, northUp: true });
  const outfit = { skin: '#111111', hair: '#222222', top: '#333333', guardian: false };
  assert.deepEqual(cleanOutfit({ skin: 'url(x)', top: '#BA0C2F', guardian: 1 }, outfit), { ...outfit, top: '#BA0C2F' });
});

const lean = { cx: 6, cz: -52, scale: 3.1, w: 900, h: 600, rot: 1.95, tilt: 0.82 };

test('leaning camera: round trip, height goes up, pinned zoom', () => {
  const [x, z] = unproject(lean, ...project(lean, 62, 56));
  near(x, 62);
  near(z, 56);
  assert.ok(project(lean, 0, 0, 40)[1] < project(lean, 0, 0, 15)[1]);
  assert.deepEqual(unproject(zoomAt(lean, 80, 500, 2), 80, 500).map(n => n.toFixed(6)), unproject(lean, 80, 500).map(n => n.toFixed(6)));
});

test('carry matches a repaint, and mixView starts and ends where it should', () => {
  const to = { ...lean, cx: -300, cz: 80, scale: 0.5, rot: 0, tilt: 0 };
  const [a, b, c, d, e, f] = carry(lean, to), [px, py] = project(lean, 40, -90), [qx, qy] = project(to, 40, -90);
  near(Math.round((a * px + c * py + e) * 1e6), Math.round(qx * 1e6));
  near(Math.round((b * px + d * py + f) * 1e6), Math.round(qy * 1e6));
  for (const [t, end] of [[0, lean], [1, to]]) for (const k of ['cx', 'cz', 'scale', 'rot', 'tilt']) near(mixView(lean, to, t)[k], end[k]);
});

test('labels and markers never collide at any zoom', async () => {
  const { landmarks } = JSON.parse(await readFile(new URL('../public/data/world.json', import.meta.url)));
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  for (const base of [lean, view]) for (let scale = 0.15; scale < 14; scale *= 1.15) {
    const card = [0, 480, 340, 600];
    const items = landmarks.map(l => { const [x, y] = project({ ...base, w: 900, h: 600, scale }, l.x, l.z); return { id: l.id, x, y, r: 13, w: l.name.length * 7, h: 20 }; });
    const out = placeLabels(items, 900, 600, {}, [card]);
    const boxes = [card, ...items.flatMap(i => { const r = out[i.id].icon === 'full' ? 13 : 5; return [out[i.id].icon && [i.x - r, i.y - r, i.x + r, i.y + r], out[i.id].label]; }).filter(Boolean)];
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(!hit(a, b), `overlap at scale ${scale}`)));
    assert.equal(out[items[0].id].icon === null && !hit([items[0].x - 5, items[0].y - 5, items[0].x + 5, items[0].y + 5], card), false, 'the most important place is always drawn');
  }
});

test('distance, walking time, scale bar, waypoint, search', () => {
  assert.equal(formatDistance(2), '5 m');
  assert.equal(formatDistance(243), '245 m');
  assert.equal(formatDistance(998), '1.0 km');
  assert.equal(walkingTime(10), 'under 1 min walk');
  assert.equal(walkingTime(300), 'about 5 min walk');
  assert.deepEqual(scaleBar(2.5, 110), { metres: 20, px: 50 });
  const way = { id: 'field', x: 5, z: -110 };
  assert.equal(arrived(way, { x: 40, z: -110 }, null), false);
  assert.equal(arrived(way, { x: 9, z: -110 }, null), true);
  assert.equal(arrived(way, { x: 40, z: -110 }, 'field'), true);
  assert.equal(arrived(null, { x: 5, z: -110 }, null), false);
  assert.equal(matches('tower', 'N Seoul Tower', '남산서울타워'), true);
  assert.equal(matches('남산', 'N Seoul Tower', '남산서울타워'), true);
  assert.equal(matches('gym', 'Cafeteria', null), false);
});

test('campus map: the plan has every connector, and rooftops and coaches fit it', async () => {
  const plan = createLayout(JSON.parse(await readFile(new URL('../public/data/world.json', import.meta.url))));
  assert.deepEqual(plan.links.map(l => l.id), ['A', 'B', 'B2', 'C', 'C2', 'D', 'E']);
  for (const [id, list] of Object.entries(ROOFTOPS)) for (const [kind, p] of list) for (const [x, z] of p) assert.ok(inside(plan.upper[id], x, z), `${kind} at ${x}, ${z} is off ${id}`);
  for (const [x, z] of COACHES) for (const id in plan.solid) assert.ok(!inside(plan.solid[id], x, z), `coach at ${x}, ${z} is in ${id}`);
});
