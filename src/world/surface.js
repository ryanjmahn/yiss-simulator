// World-space surface detail for the shared matte material: grain, joints, turf, stone. No uv maps, so nothing tiles visibly.
import * as THREE from 'three';
import { rng } from './geo.js';

export const KIND = { plain: 0, asphalt: 1, paver: 2, turf: 3, panel: 4, terracotta: 5, rubber: 6, leafy: 7, stone: 8, timber: 9, ground: 10, cladding: 11, splitface: 12, travertine: 13, fixed: 100 };

/** Tileable noise: R grain, G and A soft fields, B leaf-like cells. */
export function noiseTexture() {
  const N = 256, R = rng(99), px = new Uint8Array(N * N * 4), grain = Float32Array.from({ length: N * N }, R);
  const field = () => {
    const f = new Float32Array(N * N);
    for (let o = 0, n = 4, amp = 0.5; o < 5; o++, n *= 2, amp /= 2) {
      const g = Float32Array.from({ length: n * n }, R);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (i / N) * n, y = (j / N) * n, a = Math.floor(x), b = Math.floor(y), s = t => t * t * (3 - 2 * t), u = s(x - a), v = s(y - b), at = (p, q) => g[(q % n) * n + (p % n)];
        f[j * N + i] += amp * ((at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v);
      }
    }
    return f;
  };
  const g = field(), a = field(), M = 18, cells = Array.from({ length: M * M }, () => [R(), R(), R()]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = (i / N) * M, y = (j / N) * M;
    let d1 = 9, d2 = 9, id = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const ci = Math.floor(x) + p, cj = Math.floor(y) + q, c = cells[((cj + M) % M) * M + ((ci + M) % M)], d = Math.hypot(ci + c[0] - x, (cj + c[1] - y) * 1.4);
      if (d < d1) { d2 = d1; d1 = d; id = c[2]; } else if (d < d2) d2 = d;
    }
    const soft = (grain[k] * 2 + grain[j * N + ((i + 1) % N)] + grain[((j + 1) % N) * N + i]) / 4;
    px.set([soft * 255, g[k] * 255, Math.min(1, (d2 - d1) * 1.6) * (0.45 + 0.55 * id) * 255, a[k] * 255], k * 4);
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Black wire mesh, 5 cm openings; the texture spans half a metre and thins to an even veil with distance. */
export function meshTexture() {
  const N = 128, px = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) px.set([18, 20, 21, (i * 10) % N < 13 || (j * 10) % N < 13 ? 215 : 0], (j * N + i) * 4);
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

const GLSL = /* glsl */`
varying vec3 vWP; varying vec3 vWN; varying float vKind; uniform sampler2D tN; vec3 bumpW;
float hash2(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
// Line of half-width w every s metres, filtered by the pixel footprint f and gone before it can alias.
float joint(float x, float s, float w, float f){ float d = abs(fract(x / s + .5) - .5) * s; return (1. - smoothstep(w, w + f, d)) * clamp(w * 2.5 / (w + f), 0., 1.) * (1. - smoothstep(.25, .6, f / s)); }
float bond(vec2 q, vec2 s, float w, float f, out float id){
  float row = floor(q.y / s.y); q.x += mod(row, 2.) * s.x * .5; id = hash2(vec2(floor(q.x / s.x), row) + 17.);
  id = mix(id, .5, smoothstep(.2, .7, f / s.y)); return max(joint(q.x, s.x, w, f), joint(q.y, s.y, w, f)); }
void surface(inout vec3 c){
  vec3 n = normalize(vWN); bool floorish = abs(n.y) > .6;
  vec2 q = floorish ? mat2(.9533, -.302, .302, .9533) * vWP.xz : vec2(dot(vWP.xz, normalize(vec2(-n.z, n.x) + 1e-5)), vWP.y);
  vec2 fw = fwidth(q); float f = max(fw.x, fw.y);
  vec4 a = texture2D(tN, q * .83), b = texture2D(tN, mat2(.8, .6, -.6, .8) * q * .117), d = texture2D(tN, mat2(.6, -.8, .8, .6) * q * .0193);
  float k = floor(vKind + .5), g = a.r - .5, id, j; bumpW = vec3(0.);
  vec3 grainN = vec3(a.r - .5, 0., a.g - .5);
  if (k == 1.) {
    c *= 1. + g * .42 + (b.g - .5) * .3 + (d.a - .5) * .34;
    vec2 cell = vec2(9.3, 5.7), m = fract(q / cell) * cell; float h = hash2(floor(q / cell));
    vec2 sz = cell * vec2(.25 + .4 * fract(h * 7.), .3 + .4 * fract(h * 13.)); vec2 e = min(m - .6, sz + .6 - m); float r = min(e.x, e.y);
    if (h > .8) { c *= mix(1., .84, smoothstep(0., .02 + f, r)); c *= 1. - .22 * (1. - smoothstep(.03, .05 + f, abs(r))); }
    bumpW = grainN * .35;
  } else if (k == 2.) {
    j = bond(q, vec2(.6, .3), .005, f, id); c *= (.92 + .16 * id + g * .14 + (b.a - .5) * .2) * (1. - .42 * j); bumpW = grainN * .15;
  } else if (k == 3.) {
    vec4 s = texture2D(tN, q * vec2(2.6, 1.1)); c *= .98 + (s.r - .5) * .7 + (b.g - .5) * .22 + (d.g - .5) * .2; c += vec3(.03, .035, 0.) * (s.b - .3); bumpW = vec3(s.r - .5, 0., s.b - .5) * .5;
  } else if (k == 4.) {
    j = max(joint(q.x, 1.5, .007, f), joint(q.y, .9, .007, f)); float t = hash2(floor(q / vec2(1.5, .9))); c *= (.975 + .05 * mix(t, .5, smoothstep(.2, .6, f)) + (b.g - .5) * .05) * (1. - .34 * j);
  } else if (k == 5.) {
    j = max(joint(q.x, 1.5, .009, f), joint(q.y, .95, .009, f)); float t = hash2(floor(q / vec2(1.5, .95))); c *= .94 + .12 * mix(t, .5, smoothstep(.2, .6, f)) + (b.g - .5) * .06; c = mix(c, vec3(.42, .36, .33), j * .6);
  } else if (k == 6.) {
    vec4 s = texture2D(tN, q * 2.7); c *= 1. + (s.r - .5) * .55 + (b.g - .5) * .16 + (d.a - .5) * .2; bumpW = grainN * .3;
  } else if (k == 7.) {
    vec4 s = texture2D(tN, q * .55 + .3), t = texture2D(tN, mat2(.7, .7, -.7, .7) * q * 1.1); float l = max(s.b, t.b * .9); c *= .42 + 1.25 * l + (b.g - .5) * .5; c = mix(c, c * vec3(1.25, 1.1, .6), smoothstep(.55, .8, b.a)); bumpW = (vec3(s.r, l, t.g) - .5) * 1.3;
  } else if (k == 8.) {
    j = bond(q, vec2(1.2, .6), .008, f, id); c *= (.9 + .18 * id + g * .22 + (b.g - .5) * .24) * (1. - .4 * j); c *= 1. - .22 * smoothstep(.5, .75, texture2D(tN, vec2(q.x * .21, q.y * .02)).g); bumpW = grainN * .3;
  } else if (k == 9.) {
    vec4 s = texture2D(tN, floorish ? q * vec2(.3, 3.) : q * vec2(3., .3)); c *= .9 + (s.g - .45) * .7 + g * .12;
  } else if (k == 10.) {
    vec4 s = texture2D(tN, q * 1.9); c *= .97 + (s.r - .5) * .55 + (texture2D(tN, q * vec2(3.1, 1.3)).r - .5) * .4 + (b.g - .5) * .5 + (d.a - .5) * .35;
    c = mix(c, c * vec3(1.35, 1.08, .72), smoothstep(.47, .72, b.a) * .75); c = mix(c, c * vec3(.8, 1.02, .78), smoothstep(.5, .7, d.g) * .8); bumpW = (vec3(s.r, a.g, a.r) - .5) * .5;
  } else if (k == 11.) {
    j = max(joint(q.x, 2.4, .009, f), joint(q.y, 1.2, .009, f)); float t = hash2(floor(q / vec2(2.4, 1.2))); c *= (.93 + .13 * mix(t, .5, smoothstep(.3, .8, f)) + g * .07) * (1. - .4 * j); c *= 1. - .12 * smoothstep(.45, .75, texture2D(tN, vec2(q.x * .3, q.y * .015)).a);
  } else if (k == 12.) {
    j = bond(q, vec2(.6, .3), .008, f, id); vec4 s = texture2D(tN, q * 1.9); c *= (.86 + .2 * id + (s.r - .5) * .75 + g * .4 + (b.g - .5) * .25) * (1. - .45 * j); bumpW = (vec3(s.r, a.g, a.r) - .5) * .7;
  } else if (k == 13.) {
    j = bond(q, vec2(1.8, .6), .004, f, id); float r = texture2D(tN, vec2(q.x * .02 + id, q.y * .9)).g, t = texture2D(tN, vec2(q.x * .05, q.y * 3.1)).r; c *= (.8 + .34 * r + (t - .5) * .22 + .06 * id) * (1. - .3 * j); c = mix(c, c * vec3(1.05, .93, .78), smoothstep(.45, .7, r));
  } else c *= 1. + (b.g - .5) * .1;
}`;

/** Adds the detail to a vertex-coloured Lambert material. The kind travels in uv.x, or is fixed for the whole mesh. */
export function detailed(noise, options = {}, kind = null) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
  m.customProgramCacheKey = () => `detail${kind}`;
  m.onBeforeCompile = s => {
    s.uniforms.tN = { value: noise };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying float vKind;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wpD = vec4(transformed, 1.); vec3 wnD = objectNormal;
        #ifdef USE_INSTANCING
          wpD = instanceMatrix * wpD; wnD = mat3(instanceMatrix) * wnD;
        #endif
        vWP = (modelMatrix * wpD).xyz; vWN = mat3(modelMatrix) * wnD; vKind = ${kind === null ? 'uv.x' : kind.toFixed(1)};`);
    // Glass, tyres and lamps keep their own colour on tinted instances.
    if (kind === null) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (uv.x > 99.) vColor.rgb = color.rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nsurface(diffuseColor.rgb);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(bumpW, 0.)).xyz);');
  };
  return m;
}
