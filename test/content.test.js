import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const c = load('../public/content/content.json');
const ids = load('../public/data/world.json').landmarks.map(l => l.id);
const CATEGORIES = ['Academics', 'Athletics', 'Clubs', 'Arts', 'Service', 'History'];

const text = (v, max, at) => {
  assert.ok(typeof v === 'string' && v.trim(), `${at} is empty`);
  assert.ok(v.length <= max, `${at} is ${v.length} characters, limit ${max}`);
};
const https = (v, at) => assert.ok(typeof v === 'string' && URL.canParse(v) && v.startsWith('https://'), `${at} needs an https source`);

test('school', () => {
  for (const k of ['name', 'nameKo', 'tagline']) text(c.school[k], 80, k);
  assert.ok(c.school.facts.length >= 8 && c.school.facts.length <= 10);
  for (const f of c.school.facts) { text(f.label, 40, f.label); text(f.value, 60, f.label); https(f.source, f.label); }
});

test('every world landmark has an entry, and no others', () => {
  assert.deepEqual(Object.keys(c.landmarks).sort(), [...ids].sort());
  for (const [id, l] of Object.entries(c.landmarks)) {
    text(l.name, 40, id); text(l.nameKo, 40, id); text(l.kicker, 40, id); text(l.blurb, 200, id); https(l.source, id);
    assert.match(l.nameKo, /[가-힣]/);
    assert.ok(l.facts.length >= 2 && l.facts.length <= 4, `${id} needs 2-4 facts`);
    for (const f of l.facts) text(f, 110, `${id} fact`);
    assert.equal(l.factSources.length, l.facts.length, `${id} factSources`);
    for (const s of l.factSources) https(s, id);
  }
});

test('journal', () => {
  assert.ok(c.journal.length >= 28 && c.journal.length <= 36);
  assert.equal(new Set(c.journal.map(e => e.id)).size, c.journal.length, 'duplicate journal id');
  assert.deepEqual([...new Set(c.journal.map(e => e.category))].sort(), [...CATEGORIES].sort());
  for (const e of c.journal) {
    text(e.id, 40, 'id'); text(e.title, 50, e.id); text(e.body, 320, e.id); https(e.source, e.id);
    assert.ok(ids.includes(e.landmark), `${e.id}: unknown landmark ${e.landmark}`);
  }
});

test('missions', () => {
  assert.deepEqual(Object.keys(c.missions).sort(), ['bus-run', 'late-for-class', 'penalty-kicks']);
  for (const [id, m] of Object.entries(c.missions)) {
    text(m.title, 40, id); text(m.brief, 200, id); text(m.win, 89, id); text(m.lose, 89, id);
  }
});

test('sources and notes', () => {
  for (const s of c.sources) { text(s.title, 120, s.url); https(s.url, s.title); }
  assert.equal(new Set(c.sources.map(s => s.url)).size, c.sources.length, 'duplicate source url');
  for (const n of c.notes) text(n, 600, 'note');
});
