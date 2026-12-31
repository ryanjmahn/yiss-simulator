import { svg } from './dom.js';

export const SKIN = [['Porcelain', '#F6DCC8'], ['Light', '#EBC09C'], ['Tan', '#D29B6C'], ['Olive', '#B27C4E'], ['Brown', '#84522F'], ['Deep', '#53321F']];
export const HAIR = [['Black', '#17171B'], ['Dark brown', '#3A241A'], ['Chestnut', '#6E3F22'], ['Auburn', '#8E3B24'], ['Blond', '#D1A65A'], ['Silver', '#B9BDC4']];
export const TOPS = [['Navy', '#002F6C'], ['Red', '#BA0C2F'], ['White', '#F4F5F7'], ['Grey', '#63666A'], ['Black', '#1C1E22'], ['Sky', '#7FB2DE'], ['Forest', '#2E6B4C']];

/** Flat front-view figure for the Customize sheet. */
export function drawAvatar({ skin, hair, top, guardian }) {
  const r = (x, y, width, height, fill, rx = 0) => svg('rect', { x, y, width, height, fill, rx });
  const p = (d, fill, more) => svg('path', { d, fill, ...more });
  const figure = svg('svg', { viewBox: '0 0 160 250', class: 'avatar', role: 'img', 'aria-label': guardian ? 'Your character in the Guardian costume' : 'Your character' });
  figure.append(
    svg('ellipse', { cx: 80, cy: 238, rx: 46, ry: 6, fill: '#001a3d' }),
    r(57, 150, 20, 80, '#26313F'), r(83, 150, 20, 80, '#26313F'),
    r(52, 224, 26, 12, '#fff', 4), r(82, 224, 26, 12, '#fff', 4),
    r(31, 92, 17, 66, top, 8), r(112, 92, 17, 66, top, 8),
    r(32, 150, 15, 17, skin, 7), r(113, 150, 15, 17, skin, 7),
    r(70, 70, 20, 22, skin),
    p('M46 96q0-10 10-10h48q10 0 10 10v66H46z', top),
    r(57, 30, 46, 50, skin, 20),
    r(68, 54, 5, 7, '#1B1D22', 2.5), r(87, 54, 5, 7, '#1B1D22', 2.5),
    p('M73 68q7 5 14 0', 'none', { stroke: '#1B1D22', 'stroke-width': 2, 'stroke-linecap': 'round' }),
  );
  if (!guardian) {
    figure.append(p('M53 54V42q0-22 27-22t27 22v12h-5q-1-12-8-16-14 6-30 2-6 4-6 14z', hair));
    return figure;
  }
  // Laced plates, lower rows over upper, as on the boot wall.
  for (let row = 3; row >= 0; row--) {
    const y = 150 - row * 17;
    for (let c = 0; c < 5; c++) {
      const x = 45 + c * 14;
      figure.append(
        p(`M${x} ${y + 26}V${y + 7}a7 7 0 0 1 14 0V${y + 26}z`, row % 2 ? '#EEF1F5' : '#0A3A7A', { stroke: row % 2 ? '#00224F' : '#C9D6E8', 'stroke-width': 1.2 }),
        r(x + 4, y + 5, 2, 6, '#BA0C2F'), r(x + 8, y + 5, 2, 6, '#BA0C2F'));
    }
  }
  figure.append(
    r(44, 158, 72, 9, '#BA0C2F'),
    p('M26 112V98q2-14 24-14v28z', '#0A3A7A', { stroke: '#C9D6E8', 'stroke-width': 1.5 }),
    p('M134 112V98q-2-14-24-14v28z', '#0A3A7A', { stroke: '#C9D6E8', 'stroke-width': 1.5 }),
    p('M50 46q0-32 30-34 30 2 30 34z', '#0A3A7A', { stroke: '#C9D6E8', 'stroke-width': 1.5 }),
    p('M50 46v26q0 6 8 8V46zM110 46v26q0 6-8 8V46z', '#063473', { stroke: '#C9D6E8', 'stroke-width': 1.5 }),
    r(46, 42, 68, 7, '#C9D6E8', 2), r(78, 2, 4, 12, '#C9D6E8'),
    p('M80 0q14 2 10 18-10-4-20 0Q66 2 80 0z', '#BA0C2F'),
  );
  return figure;
}
