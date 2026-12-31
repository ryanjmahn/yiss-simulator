// Aquatics centre: six lanes, 25 m. Seen in pictures: tiles, blocks, mural, balcony, window wall. Guessed: deck widths.
import * as THREE from 'three';
import { Builder } from '../mesh.js';
import { paint } from './material.js';
import { POOL as P } from './plan.js';
import { put } from './athletics.js';
import { CHROME, DARK, DIM, LAMP, STEEL, WHITE, block, closedDoor, glazing, pipe, rect } from './parts.js';

const DECK = paint('#cfc3b2', 'tile'), WALL = paint('#c2b79f', 'tile'), EDGE = paint('#e6dccb', 'tile'), BLUE = paint('#2a2a9c', 'gloss'), CEIL = paint('#e6e9ec', 'grid'), VENT = paint('#8d9295'), FASCIA = paint('#eef0f0'), TIER = paint('#9a9d9d'), SEAT = paint('#b3123a'), RAIL = paint('#24469a'), RED = paint('#bb2531'), NAVY = paint('#20357e'), ROPE = paint('#2450b0'), SHUT = paint('#e9ebe8'), GREY = paint('#8e9294');
export const poolLight = { lamps: [-4, 5, 4.4, 4.8], lampAt: [6.5, 0.2, -21], front: [-1, 0, 1], day: 0 };
export const poolView = { eye: [-10.5, 3, 35.5], ground: -0.4 };

export function buildPool(B, G, low, scene, mat) {
  const { x0: W, z1: S, ceiling: H, water: Q, lanes: N } = P, lane = (Q.x1 - Q.x0) / N, mid = (Q.x0 + Q.x1) / 2;
  B.flat(rect(W, 0, 0, S), 0, DECK, false, [rect(Q.x0, Q.z0, Q.x1, Q.z1)]); B.flat(rect(W, 0, 4, S), H, CEIL, true);
  // Cream rim down to the water, and the royal-blue strip outside it
  const ring = (k, w, y, col) => { const [a, b, c, d] = [Q.x0 - k, Q.z0 - k, Q.x1 + k, Q.z1 + k]; for (const r of [[a - w, b - w, c + w, b], [a - w, d, c + w, d + w], [a - w, b, a, d], [c, b, c + w, d]]) B.flat(rect(...r), y, col); };
  ring(0, 0.3, 0.004, EDGE); ring(0.3, 0.38, 0.004, BLUE);
  for (const r of [[Q.x0 - 0.1, Q.x0, Q.z0, Q.z1], [Q.x1, Q.x1 + 0.1, Q.z0, Q.z1], [Q.x0, Q.x1, Q.z0 - 0.1, Q.z0], [Q.x0, Q.x1, Q.z1, Q.z1 + 0.1]]) block(B, r[0], r[1], -0.5, 0, r[2], r[3], EDGE);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(Q.x1 - Q.x0, Q.z1 - Q.z0).rotateX(-Math.PI / 2).translate(mid, Q.y, (Q.z0 + Q.z1) / 2), waterMaterial(lane));
  surface.onBeforeRender = () => { surface.material.uniforms.time.value = performance.now() / 1000; }; scene.add(surface);

  // Lane ropes: blue near the ends, red and white between
  for (let i = 1; i < N; i++) { const x = Q.x0 + i * lane; for (let k = 0; k < 50; k++) { const z = Q.z0 + k * 0.5, end = Math.min(z - Q.z0, Q.z1 - 0.5 - z) < 5; pipe(B, 'z', z, z + 0.47, Q.y + 0.01, x, 0.065, end ? ROPE : k % 4 < 2 ? RED : WHITE, 7); } }
  // Starting blocks, 1 beside the mural
  for (let i = 0; i < N; i++) {
    const x = Q.x0 + (i + 0.5) * lane, z = Q.z0 - 0.35;
    B.beam([x, z - 0.35], [x, z], [0, 0], [0.62, 0.62], -0.09, 0.09, RED); block(low, x - 0.27, x + 0.27, 0.6, 0.72, z - 0.45, z + 0.3, RED); block(low, x - 0.25, x + 0.25, 0.72, 0.75, z - 0.43, z + 0.28, GREY); B.beam([x - 0.25, z - 0.4], [x + 0.25, z - 0.4], 0.75, 0.92, -0.05, 0.05, GREY);
    put(scene, [String(i + 1)], 0.3, 0.34, 'z', z - 0.36, x, 0.38, -1, { bg: '#bb2531' }); put(scene, [String(i + 1)], 0.24, 0.12, 'z', z + 0.305, x, 0.66, 1);
  }
  // Two strings of pennants on poles
  for (const z of [Q.z0 + 5, Q.z1 - 5]) {
    for (const x of [Q.x0 - 0.5, Q.x1 + 0.5]) B.cyl(x, z, 0, 2.1, 0.025, 0.025, 8, CHROME);
    const n = 44, w = Q.x1 - Q.x0 + 1, at = i => 2.05 - Math.sin(Math.PI * i / n) * 0.18; for (let i = 0; i < n; i++) { const x = Q.x0 - 0.5 + w * i / n, y = at(i), X = x + w / n; B.beam([x, z], [X, z], [y, at(i + 1)], [y + 0.015, at(i + 1) + 0.015], -0.006, 0.006, WHITE); const col = [RED, NAVY, WHITE][i % 3]; for (const f of [0, 1]) f ? B.tri([x + 0.02, y, z], [x + w / n / 2, y - 0.32, z], [X - 0.02, y, z], col) : B.tri([X - 0.02, y, z], [x + w / n / 2, y - 0.32, z], [x + 0.02, y, z], col); }
  }
  // Ladders at the corners, lifeguard chair
  for (const x of [Q.x0, Q.x1]) for (const z of [Q.z0 + 1, Q.z1 - 1.5]) for (const q of [0, 0.5]) { const s = x === Q.x0 ? -1 : 1; pipe(B, 'x', Math.min(x - s * 0.15, x + s * 0.5), Math.max(x - s * 0.15, x + s * 0.5), 0.85, z + q, 0.022, CHROME, 8); for (const d of [-0.15, 0.5]) B.cyl(x + s * d, z + q, d < 0 ? -0.4 : 0, 0.86, 0.022, 0.022, 8, CHROME); }
  { const x = -19.6, z = 17; for (const [a, b] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) block(low, x + a - 0.03, x + a + 0.03, 0, 1.6, z + b - 0.03, z + b + 0.03, WHITE); block(low, x - 0.38, x + 0.38, 1.55, 1.62, z - 0.38, z + 0.38, WHITE); block(low, x - 0.4, x - 0.34, 1.6, 2.3, z - 0.38, z + 0.38, WHITE); for (const y of [0.4, 0.8, 1.2]) block(low, x + 0.32, x + 0.38, y, y + 0.05, z - 0.35, z + 0.35, WHITE); }

  // West: the perforated mural, floor to ceiling, with slatted benches below and the scoreboard near the blocks
  block(B, W - 0.2, W, 0, H, 0, S, WALL);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(20, H - 0.1), new THREE.MeshLambertMaterial({ map: mural() })); art.position.set(W + 0.05, H / 2, 17); art.rotation.y = Math.PI / 2; scene.add(art); block(B, W, W + 0.04, 0, H, 7, 27, SHUT);
  for (let k = 0; k < 4; k++) block(low, W + 0.12 + k * 0.1, W + 0.19 + k * 0.1, 0.42, 0.45, 7.2, 26.8, WHITE); for (let z = 7.4; z < 27; z += 1.6) block(low, W + 0.14, W + 0.46, 0, 0.42, z - 0.02, z + 0.02, STEEL);
  block(B, W + 0.05, W + 0.15, 3.2, 5, 8.2, 10.8, DARK); put(scene, ['LANE  PLACE   TIME'], 2.3, 0.22, 'x', W + 0.16, 9.5, 4.82, 1); for (let i = 0; i < N; i++) put(scene, [`${i + 1}     –     --.--`], 2.2, 0.2, 'x', W + 0.16, 9.5, 4.52 - i * 0.24, 1, { color: '#ff5a45' });

  // North: blocks end. Record board with blank lines, speakers, boxes, red benches, reels
  block(B, W, 0, 0, H, -0.2, 0, WALL); block(B, mid - 0.9, mid + 0.9, 2.6, 4.7, 0, 0.05, NAVY); for (let i = 0; i < 9; i++) block(B, mid - 0.8, mid + 0.8, 2.7 + i * 0.18, 2.82 + i * 0.18, 0.05, 0.055, i % 2 ? paint('#cdd6e6') : WHITE); put(scene, ['POOL RECORDS'], 1.6, 0.28, 'z', 0.06, mid, 4.5, 1);
  for (const x of [-16, -7, -3]) block(B, x - 0.17, x + 0.17, 3.2, 3.75, 0, 0.3, DARK);
  for (let i = 0; i < 5; i++) { const x = -15.8 + i * 2.6; block(low, x - 0.6, x + 0.6, 0, 0.52, 0.08, 0.6, GREY); block(low, x - 0.62, x + 0.62, 0.52, 0.57, 0.06, 0.62, paint('#b5b9ba')); if (i < 4) { block(low, x + 0.7, x + 1.9, 0.42, 0.48, 0.15, 0.5, RED); for (const k of [0.8, 1.8]) block(low, x + k - 0.03, x + k + 0.03, 0, 0.42, 0.2, 0.45, RED); } }
  for (const [x, a, b] of [[-19.9, RED, WHITE], [-18.5, ROPE, paint('#e3b93a')]]) { for (let k = 0; k < 6; k++) pipe(low, 'x', x - 0.42 + k * 0.14, x - 0.29 + k * 0.14, 0.62, 0.75, 0.42, k % 2 ? a : b, 18); for (const s of [-0.48, 0.46]) pipe(low, 'x', x + s, x + s + 0.02, 0.62, 0.75, 0.58, STEEL, 24); }

  // East: rooms behind glass at deck level, the balcony with three tiers of seats above them
  const F = 3.1, back = 4;
  block(B, 0, 0.2, 0, F, 0, S, FASCIA); block(B, -0.5, 0, F - 0.35, F + 0.35, 0, S, FASCIA);
  for (const [a, b] of [[1.5, 7], [8.5, 14], [15.5, 21]]) { block(B, -0.02, 0, 0.1, 2.4, a, b, DIM); glazing(B, null, 'x', -0.03, a, b, 0.05, 2.45, [1, 2, 3].map(i => a + (b - a) * i / 4), [2], { col: WHITE }); }
  closedDoor(B, 'x', 0, P.door, -1, { leaf: FASCIA }); put(scene, ['LOBBY'], 1.1, 0.28, 'x', -0.04, P.door, 2.5, -1, { bg: '#24469a' });
  B.flat(rect(-0.5, 0, 0.9, S), F + 0.35, TIER); const seats = new Builder(); block(seats, -0.2, 0.2, 0, 0.09, -0.2, 0.2, SEAT); block(seats, 0.14, 0.22, 0.07, 0.36, -0.2, 0.2, SEAT);
  const spots = []; for (let i = 0; i < 3; i++) { const x = 0.9 + i * 0.85, y = F + 0.75 + i * 0.4; block(B, x, back, F, y, 0, S, TIER); for (let z = 0.6; z < S - 0.4; z += 0.5) if (Math.abs(z % 8.5 - 4.2) > 0.6) spots.push(new THREE.Matrix4().makeTranslation(x + 0.4, y, z)); }
  const rows = new THREE.InstancedMesh(seats.geometry(), mat, spots.length); spots.forEach((m, i) => rows.setMatrixAt(i, m)); rows.receiveShadow = true; scene.add(rows);
  for (const y of [0.5, 0.7, 0.9, 1.15]) block(B, -0.46, -0.41, F + y - 0.02, F + y + (y > 1 ? 0.04 : 0.015), 0, S, RAIL); for (let z = 0.1; z < S; z += 1.6) block(B, -0.47, -0.4, F + 0.35, F + 1.15, z - 0.03, z + 0.03, RAIL);
  block(B, back, back + 0.2, F, H, 0, S, WALL); block(B, 0, back, F, H, -0.2, 0, WALL); block(B, 0, back, F, H, S, S + 0.2, WALL);

  // South: three tall bays between white columns, a solid band, blinds in the upper windows
  const bays = [[-20, -14.6], [-13.2, -7.8], [-6.4, -1]], y0 = 0.95, y1 = 2.6, y2 = 3.9, y3 = 6;
  block(B, W, 0, 0, y0, S, S + 0.25, WALL); block(B, W, 0, y1, y2, S - 0.06, S + 0.25, FASCIA); block(B, W, 0, y3, H, S, S + 0.25, FASCIA);
  [W, ...bays.flat(), 0].forEach((x, i, all) => { if (!(i % 2)) for (const [a, b] of [[y0, y1], [y2, y3]]) block(B, x, all[i + 1], a, b, S, S + 0.25, FASCIA); });
  for (const x of [-13.9, -7.1]) block(B, x - 0.4, x + 0.4, 0, H, S - 0.35, S, FASCIA);
  bays.forEach(([a, b], k) => { glazing(B, G, 'z', S + 0.1, a, b, y0, y1, [1, 2, 3].map(i => a + (b - a) * i / 4), [], { col: WHITE }); glazing(B, G, 'z', S + 0.1, a, b, y2, y3, [1, 2].map(i => a + (b - a) * i / 3), [], { col: WHITE }); block(B, a, b, y3 - [0.7, 1.2, 0.5][k], y3, S + 0.03, S + 0.04, SHUT); });
  put(scene, ['YISS AQUATICS CENTER'], 4, 0.7, 'z', S - 0.08, mid, 3.25, -1, { bg: '#20357e' });

  // Ceiling: vents in lines, lamps by the mural, black spotlights on the balcony side
  for (let z = 3; z < S; z += 5.6) for (const x of [-5.5, -10.5, -15.5]) { block(B, x - 0.32, x + 0.32, H - 0.03, H, z - 0.32, z + 0.32, VENT); for (let k = -2; k <= 2; k++) block(B, x - 0.28, x + 0.28, H - 0.036, H, z + k * 0.12 - 0.02, z + k * 0.12 + 0.02, DARK); }
  const [lx, lz, sx, sz] = poolLight.lamps; for (let x = lx; x > W; x -= sx) for (let z = lz; z < S; z += sz) { B.cyl(x, z, H - 0.1, H, 0.24, 0.24, 20, WHITE); B.flat(Array.from({ length: 20 }, (_, i) => [x + Math.cos(i / 20 * 6.2832) * 0.2, z + Math.sin(i / 20 * 6.2832) * 0.2]), H - 0.105, LAMP, true); }
  for (let z = 2; z < S; z += 3) { B.box(-1.2, H - 0.45, z, 0.5, 0.24, 0.24, 0.2, DARK); block(B, -1.22, -1.18, H - 0.25, H, z - 0.02, z + 0.02, DARK); }
}

/** Panels whose faint picture is made only of dots, as on the real wall; the four swimmers are our own shapes. */
function mural() {
  const NX = 400, NY = 128, K = 8, small = document.createElement('canvas'), s = small.getContext('2d', { willReadFrequently: true }); small.width = NX; small.height = NY;
  s.fillStyle = '#fff'; s.fillRect(0, 0, NX, NY); s.lineCap = 'round';
  const limb = (w, shade, ...p) => { s.lineWidth = w; s.strokeStyle = shade; s.beginPath(); for (let i = 0; i < p.length; i += 2) s.lineTo(p[i], p[i + 1]); s.stroke(); }, head = (x, y, r) => { s.fillStyle = '#555'; s.beginPath(); s.arc(x, y, r, 0, 7); s.fill(); };
  // Freestyle, backstroke, breaststroke, butterfly
  limb(15, '#999', 22, 78, 66, 70); limb(8, '#888', 66, 68, 78, 38, 98, 58); limb(7, '#aaa', 66, 74, 84, 96); limb(8, '#aaa', 22, 78, 2, 86); head(82, 68, 8);
  limb(15, '#999', 126, 60, 170, 56); limb(8, '#888', 166, 56, 182, 28, 194, 10); limb(8, '#aaa', 126, 60, 104, 70); head(184, 52, 8);
  limb(16, '#999', 220, 86, 262, 72); limb(8, '#888', 262, 74, 284, 92, 268, 104); limb(8, '#aaa', 222, 86, 206, 100, 198, 88); head(276, 62, 8);
  limb(17, '#999', 318, 88, 352, 62); limb(9, '#888', 350, 62, 330, 30, 312, 22); limb(9, '#888', 352, 62, 378, 34, 396, 30); limb(8, '#aaa', 318, 88, 302, 108); head(362, 52, 8);
  s.strokeStyle = '#bbb'; s.lineWidth = 2; for (let j = 0; j < 5; j++) { s.beginPath(); for (let x = 0; x <= NX; x += 4) s.lineTo(x, 84 + j * 9 + Math.sin(x * 0.06 + j) * 4); s.stroke(); }
  const px = s.getImageData(0, 0, NX, NY).data, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = NX * K; cv.height = NY * K; g.fillStyle = '#eceae6'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#3a3b3d';
  g.beginPath(); for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const d = 1 - px[(j * NX + i) * 4] / 255, r = d > 0.02 ? 0.8 + d * 2.6 : (i * 7 + j * 13) % 5 ? 0 : 0.7; if (r) { g.moveTo(i * K + 4 + r, j * K + 4); g.arc(i * K + 4, j * K + 4, r, 0, 7); } } g.fill();
  g.fillStyle = '#8b8c8c'; for (let x = 0; x <= NX; x += 25) g.fillRect(x * K - 1, 0, 2, cv.height); for (let y = 0; y <= NY; y += 25) g.fillRect(0, y * K - 1, cv.width, 2);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}

/** Still-ish water: the tiled floor with its lane lines bent by small waves, under the reflected lamps and window wall. No basin is built. */
function waterMaterial(lane) {
  const { water: Q, z1 } = P, [lx, lz, sx, sz] = poolLight.lamps;
  return new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, lamps: { value: new THREE.Vector4(lx, lz, sx, sz) }, box: { value: new THREE.Vector4(Q.x0, Q.z0, Q.x1, Q.z1) }, up: { value: P.ceiling - Q.y }, lane: { value: lane }, wall: { value: z1 } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 p; uniform float time, up, lane, wall; uniform vec4 lamps, box;
      vec2 wave(vec2 q){ vec2 g = vec2(0.); float a = 1., k = 2.1; for (int i = 0; i < 5; i++) { float t = float(i) * 2.4 + .6; vec2 d = vec2(cos(t), sin(t)); g += d * cos(dot(q, d) * k + time * sqrt(k) * 1.3 + float(i) * 1.7) * a; a *= .72; k *= 1.75; } return g; }
      float bar(float x, float w, float f){ return 1. - smoothstep(w, w + f, abs(x)); }
      void main(){
        vec3 v = normalize(p - cameraPosition); float dist = length(p - cameraPosition), calm = 1. / (1. + dist * .05);
        vec2 g = wave(p.xz) * .035 * calm; vec3 n = normalize(vec3(-g.x, 1., -g.y));
        // Down to the floor, 1.6 m below
        vec3 r = refract(v, n, .752); vec2 q = p.xz + r.xz * 1.6 / max(-r.y, .3); float f = fwidth(p.x) + fwidth(p.z) + .015;
        vec2 e = min(q - box.xy, box.zw - q); float x = mod(q.x - box.x, lane) - lane * .5;
        float mark = max(bar(x, .125, f) * step(1.8, e.y), bar(x, .5, f) * bar(e.y - 1.9, .125, f)); // each line ends in a T
        float path = 1.6 / max(-r.y, .3); vec3 c = mix(vec3(.2, .62, .9), vec3(.05, .34, .7), 1. - exp(-path * .35));
        vec2 t = abs(fract(q / .25) - .5); c *= 1. - .1 * smoothstep(.46, .5, max(t.x, t.y)) * (1. - smoothstep(.02, .12, f));
        vec2 w = wave(q * 1.7 + 3.); c *= 1. + .16 * pow(max(0., 1. - abs(w.x + w.y) * .5), 3.); // light nets on the floor
        c = mix(c, vec3(.02, .05, .26), mark * .85); if (min(e.x, e.y) < 0.) c *= .82;
        // Up to the lamps, the ceiling and the window wall
        vec3 m = reflect(v, n); m.y = max(m.y, .02); float k = .03 + .97 * pow(1. - max(dot(-v, n), 0.), 5.);
        vec2 a = p.xz + m.xz * up / m.y, l = (fract((a - lamps.xy) / lamps.zw + .5) - .5) * lamps.zw; float inside = step(-21., a.x) * step(a.x, 0.) * step(0., a.y) * step(a.y, wall);
        float s = (wall - p.z) / max(m.z, .001), h = m.y * s, wx = p.x + m.x * s, win = step(.001, m.z) * (1. - step(up, h)) * (smoothstep(3.9, 4.1, h) + smoothstep(.9, 1.1, h) * (1. - smoothstep(2.5, 2.7, h))) * smoothstep(.6, .8, abs(mod(wx + .2, 6.8) - 3.4) < 3. ? 1. : 0.);
        c = mix(c, mix(vec3(.5, .54, .57), vec3(.62, .66, .7), inside) + win * vec3(.5, .62, .7), k);
        c += inside * (1. - smoothstep(.15, .5, length(l))) * vec3(1., .97, .9) * (.5 + k * 3.);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
