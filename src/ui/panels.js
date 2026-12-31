import { h, link } from './dom.js';
import { drawAvatar, HAIR, SKIN, TOPS } from './avatar.js';
import { safeUrl } from './util.js';

const OSM = 'https://www.openstreetmap.org/copyright';
export const attribution = () => h('p', { class: 'osm' }, '© ', link(OSM, 'OpenStreetMap contributors'));

const button = (label, onclick, cls = '') => h('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
// "YISS High School Profile" says more than "drive.google.com".
const cite = (ui, url) => link(url, ui.content.sources?.find(s => s.url === url)?.title?.replace(/ \(linked from .*\)$/, ''));
const source = (ui, url) => url && h('p', { class: 'source' }, 'Source: ', cite(ui, url));
const key = k => h('kbd', {}, k);

/** Each panel returns {title, body, wide?, sheet?, focus?}. `ui` is the small API made in index.js. */
export const panels = {
  pause: ui => {
    const row = (label, go, k) => h('button', { type: 'button', class: 'menu-row', onclick: go }, label, k && key(k));
    return {
      title: 'Paused',
      body: h('nav', { class: 'menu-list', 'aria-label': 'Pause menu' },
        h('button', { type: 'button', class: 'btn red big', onclick: ui.back }, 'Resume'),
        row('Map', () => ui.open('map'), 'M'), row('Missions', () => ui.open('missions')),
        row('Journal', () => ui.open('journal'), 'J'), row('Customize', () => ui.open('customize')),
        row('Settings', () => ui.open('settings')), row('Controls', () => ui.open('controls')),
        row('Credits', () => ui.open('credits')), row('Leave to title', ui.quit)),
    };
  },

  map: ui => {
    const { canvas, view, side, open } = ui.map;
    if (!view.querySelector('.osm')) view.append(attribution());
    return { title: 'Map', wide: true, flush: true, focus: canvas, ready: open, body: h('div', { class: 'map' }, view, side) };
  },

  journal: (ui, tab) => {
    const { content, data, found } = ui;
    const school = content.school ?? {};
    const facts = list => h('dl', { class: 'facts' }, (list ?? []).map(f => h('div', {},
      h('dt', {}, f.label), h('dd', {}, f.value, f.source && h('span', { class: 'source' }, cite(ui, f.source))))));
    const landmark = l => {
      const c = content.landmarks?.[l.id] ?? {};
      if (!found.has(l.id)) {
        return h('article', { class: 'entry locked' }, h('h3', {}, ui.name(l.id)), h('p', {}, 'Not visited yet. Walk there to read about it.'));
      }
      return h('article', { class: 'entry' },
        h('h3', {}, ui.name(l.id), c.nameKo && h('span', { class: 'ko', lang: 'ko' }, c.nameKo)),
        c.blurb && h('p', {}, c.blurb),
        c.facts?.length > 0 && h('ul', {}, c.facts.map(f => h('li', {}, f))), [...new Set([c.source, ...(c.factSources ?? [])])].map(url => source(ui, url)));
    };
    const story = e => h('article', { class: 'entry' }, h('h3', {}, e.title), h('p', {}, e.body),
      e.landmark && h('p', { class: 'source' }, `On campus: ${ui.name(e.landmark)}`), source(ui, e.source));
    const tabs = [['Landmarks', () => [
      h('p', { class: 'lede' }, `${found.size} of ${data.landmarks.length} landmarks found.`),
      ...[...data.landmarks].sort((a, b) => found.has(b.id) - found.has(a.id)).map(landmark)]]];
    for (const cat of ['Academics', 'Athletics', 'Clubs', 'Arts', 'Service', 'History']) {
      const list = (content.journal ?? []).filter(e => e.category === cat);
      if (list.length) tabs.push([cat, () => list.map(story)]);
    }
    if (school.name) {
      tabs.push(['School', () => [
        h('p', { class: 'lede' }, school.name, school.nameKo && h('span', { class: 'ko', lang: 'ko' }, school.nameKo)),
        school.tagline && h('p', {}, school.tagline), facts(school.facts)].filter(Boolean)]);
    }
    const page = h('div', { class: 'page', tabIndex: 0, role: 'region', 'aria-label': 'Journal page' });
    const nav = h('nav', { class: 'tabs', 'aria-label': 'Journal sections' });
    const show = name => {
      const [label, make] = tabs.find(([n]) => n === name) ?? tabs[0];
      page.replaceChildren(...make());
      page.scrollTop = 0;
      for (const b of nav.children) b.setAttribute('aria-current', b.textContent === label ? 'page' : 'false');
    };
    nav.append(...tabs.map(([n]) => h('button', { type: 'button', onclick: () => show(n) }, n)));
    show(tab);
    return { title: 'Journal', wide: true, flush: true, body: h('div', { class: 'journal' }, nav, page) };
  },

  missions: ui => ({
    title: 'Missions',
    body: h('div', { class: 'missions' }, Object.entries(ui.content.missions ?? {}).map(([id, m]) =>
      h('article', { class: 'mission' }, h('div', {}, h('h3', {}, m.title), h('p', {}, m.brief)),
        h('button', { type: 'button', class: 'btn red', 'aria-label': `Start ${m.title}`, onclick: () => ui.mission(id) }, 'Start')))),
  }),

  result: (ui, { id, won, score }) => {
    const m = ui.content.missions?.[id] ?? { title: id };
    return {
      title: m.title,
      body: h('div', { class: 'result' },
        h('p', { class: `verdict${won ? ' won' : ''}` }, won ? 'Mission complete' : 'Not this time'),
        h('p', {}, won ? m.win : m.lose),
        score != null && h('p', { class: 'score' }, h('span', {}, 'Score'), String(score)),
        h('div', { class: 'actions' }, button(won ? 'Play again' : 'Try again', () => ui.mission(id), 'red'),
          button('All missions', () => ui.open('missions')), button('Back to campus', ui.close))),
    };
  },

  customize: ui => {
    const outfit = { ...ui.outfit };
    const stage = h('div', { class: 'stage' }, drawAvatar(outfit));
    const apply = () => { stage.replaceChildren(drawAvatar(outfit)); ui.setOutfit({ ...outfit }); };
    const swatches = (field, label, options) => h('fieldset', {}, h('legend', {}, label),
      h('div', { class: 'swatches' }, options.map(([name, hex]) => {
        const chip = h('span', {});
        chip.style.background = hex;
        return h('label', { title: name }, h('input', {
          type: 'radio', name: field, 'aria-label': name, checked: outfit[field] === hex,
          onchange: () => { outfit[field] = hex; apply(); },
        }), chip);
      })));
    return {
      title: 'Customize', sheet: true,
      body: h('div', { class: 'customize' }, stage, h('div', { class: 'form' },
        swatches('skin', 'Skin', SKIN), swatches('hair', 'Hair', HAIR), swatches('top', 'Top', TOPS),
        h('label', { class: 'check' }, h('input', {
          type: 'checkbox', checked: outfit.guardian, onchange: e => { outfit.guardian = e.target.checked; apply(); },
        }), h('span', {}, 'Guardian costume', h('small', {}, 'Lamellar armor, inspired by Admiral Yi Sun-sin'))))),
    };
  },

  settings: ui => {
    const s = { ...ui.settings };
    const save = patch => ui.saveSettings(Object.assign(s, patch));
    const radios = (field, label, options) => h('fieldset', {}, h('legend', {}, label),
      h('div', { class: 'segments' }, options.map(([text, value]) => h('label', {}, h('input', {
        type: 'radio', name: field, checked: s[field] === value, onchange: () => save({ [field]: value }),
      }), h('span', {}, text)))));
    const out = h('output', {}, s.sensitivity.toFixed(1));
    return {
      title: 'Settings',
      body: h('div', { class: 'form' },
        radios('quality', 'Graphics quality', [['Low, faster', 'low'], ['High', 'high']]),
        h('label', { class: 'range' }, h('span', {}, 'Look sensitivity', out), h('input', {
          type: 'range', min: '0.2', max: '3', step: '0.1', value: String(s.sensitivity),
          oninput: e => { out.textContent = Number(e.target.value).toFixed(1); save({ sensitivity: Number(e.target.value) }); },
        })),
        radios('northUp', 'Minimap', [['Turns with you', false], ['North up', true]]),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.sound, onchange: e => save({ sound: e.target.checked }) }),
          h('span', {}, 'Sound'))),
    };
  },

  controls: ui => {
    const row = (keys, text) => h('div', {}, h('dt', {}, keys), h('dd', {}, text));
    return {
      title: 'Controls',
      body: h('dl', { class: 'controls' }, ui.touch() ? [
        row('Left stick', 'Walk, or steer the bus'), row('Drag the view', 'Look around'), row('Run', 'Tap to switch running on or off'),
        row('Jump', 'Jump'), row('Use', 'Doors, the lift and the bus, when a message offers it'),
      ] : [
        row(['W', 'A', 'S', 'D'].map(key), 'Walk, or steer the bus'), row('Mouse', 'Look around. Scroll to zoom. Arrow keys work too'),
        row(key('Shift'), 'Hold to run'), row(key('Space'), 'Jump, or brake the bus'), row(key('E'), 'Use doors, the lift and the bus'), row(key('H'), 'Bus horn'),
        row(key('M'), 'Map'), row(key('J'), 'Journal'), row(key('Esc'), 'Pause, and get the mouse back'),
      ]),
    };
  },

  credits: ({ content }) => ({
    title: 'Credits',
    body: h('div', { class: 'credits' },
      h('p', { class: 'lede' }, 'Unofficial student project. Not made, run or endorsed by Yongsan International School of Seoul.'),
      h('h3', {}, 'Map and terrain'),
      h('p', {}, '© ', link(OSM, 'OpenStreetMap contributors'), ', available under the ', link('https://opendatacommons.org/licenses/odbl/', 'Open Database License (ODbL)'), '.'),
      h('p', {}, 'Extra building outlines from ', link('https://docs.overturemaps.org/attribution/', 'Overture Maps Foundation'), ', source dataset ', link('https://doi.org/10.5281/zenodo.8174931', 'doi:10.5281/zenodo.8174931'), '.'),
      h('p', {}, 'Elevation data from ', link('https://registry.opendata.aws/terrain-tiles/', 'Mapzen Terrain Tiles on AWS'), '.'),
      h('h3', {}, 'Inspiration'),
      h('p', {}, 'Inspired by ', link('https://ramblin-ten.vercel.app/', 'GT Simulator'), ' by @anikethcheluva.'),
      content.sources?.length > 0 && [h('h3', {}, 'Sources'),
        h('ul', {}, content.sources.map(s => h('li', {}, safeUrl(s.url) ? link(s.url, s.title) : s.title)))]),
  }),
};
