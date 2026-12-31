// Foliage built from leaf cards fixed at many angles, so crowns stay full from every side. Shared wind.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from './geo.js';
import { Builder } from './mesh.js';

const R = rng(5);
export const wind = { value: 0 };
/** Where the player stands; the two levels of detail dissolve into each other around FADE metres from it. */
export const eye = { value: new THREE.Vector3() };
export const FADE = [58, 88];

function leafTexture() {
  const N = 256, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = N;
  for (let i = 0; i < 210; i++) {
    const a = R() * 6.283, d = Math.pow(R(), 0.62) * 104, s = 9 + R() * 8, k = Math.round(178 + R() * 77);
    g.save(); g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); g.rotate(R() * 6.283); g.fillStyle = `rgb(${k},${k},${k})`;
    g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.85, s, 0); g.quadraticCurveTo(0, s * 0.85, -s, 0); g.fill(); g.restore();
  }
  const px = g.getImageData(0, 0, N, N).data;
  // Clear texels keep a leaf colour, so that filtering does not draw dark rims.
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 40) { px[i] = px[i + 1] = px[i + 2] = 215; }
  const t = new THREE.DataTexture(new Uint8Array(px), N, N); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

const TURN = `
  vec4 cc = vec4(transformed, 1.); float cs = 1.;
  #ifdef USE_INSTANCING
    cc = instanceMatrix * cc; cs = length(instanceMatrix[0].xyz);
  #endif
  float gust = sin(uT * 1.3 + cc.x * .11 + cc.z * .07) * .6 + sin(uT * 2.9 + cc.x * .7 + cc.y * .9) * .4;
  cc.xz += vec2(.8, .5) * gust * .045 * smoothstep(0., .5, transformed.y) * min(cs, 6.) * .28;
  // Each card keeps its own plane in the world: its outward normal thrown off by a per-card hash.
  vec3 hh = fract(sin(vec3(dot(position, vec3(127., 311., 74.)), dot(position, vec3(269., 183., 246.)), dot(position, vec3(113., 271., 124.)))) * 4375.85) - .5;
  vec3 cn = normalize(normal * .45 + hh * 2.), ct = normalize(cross(vec3(.02, 1., .03), cn)), cb = cross(cn, ct), co = ct * off.x + cb * off.y, root = vec3(0.);
  #ifdef USE_INSTANCING
    co = mat3(instanceMatrix) * co / max(cs, 1e-4); root = instanceMatrix[3].xyz;
  #endif
  cc.xyz += co * cs;
  vFade = smoothstep(${FADE[0].toFixed(1)}, ${FADE[1].toFixed(1)}, distance(root, uEye));
  vec4 mvPosition = modelViewMatrix * cc; gl_Position = projectionMatrix * mvPosition;
  #if LOD != 0
    if (LOD == 1 ? vFade >= 1. : vFade <= 0.) gl_Position = vec4(0., 0., 9., 1.);
  #endif`;
const DISSOLVE = `#if LOD != 0
  { float n = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))); if (LOD == 1 ? n < vFade : n >= vFade) discard; }
  #endif`;
// Alpha is re-sharpened by mip level: far crowns keep their mass and edges stay clean.
const CUT = `{ vec2 lx = dFdx(vMapUv * 256.), ly = dFdy(vMapUv * 256.); float lod = max(0., .5 * log2(max(dot(lx, lx), dot(ly, ly)))); diffuseColor.a = min(1., diffuseColor.a * (1. + lod * .3)); }`;

let map;
/** lod: 1 near version, 2 far version, 0 the only one. */
export function foliageMaterial(lod = 0) {
  map ??= leafTexture();
  const leaf = new THREE.MeshLambertMaterial({ vertexColors: true, map, alphaTest: 0.5, side: THREE.DoubleSide }), depth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  leaf.defines = { LOD: lod }; depth.defines = { LOD: lod };
  const turn = s => { s.uniforms.uT = wind; s.uniforms.uEye = eye; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', `${DISSOLVE}\n#include <map_fragment>`); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 off; uniform float uT; uniform vec3 uEye; varying float vFade;').replace('#include <project_vertex>', TURN); };
  leaf.onBeforeCompile = s => {
    turn(s);
    // Bark carries no card offset and keeps its own colour.
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nif (dot(off, off) == 0.) vColor.rgb = color.rgb;');
    s.vertexShader = s.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalize(transformedNormal) + vec3(0., 0., .3));');
    // Both faces of a card take the crown's light, not their own.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <map_fragment>', `#include <map_fragment>\n${CUT}`)
      // Light passing through the leaves, warm.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.15, .13, .08);');
  };
  depth.onBeforeCompile = s => { turn(s); };
  return { leaf, depth };
}

/** Cards on clumps [x,y,z,r] of a crown one unit high; colours are cool and dark within, warm and light on top. */
export function crown(clumps, n, size, { squash = 0.85, inner = 0.3 } = {}) {
  const pos = [], nor = [], col = [], uv = [], off = [], idx = [], ys = clumps.map(c => c[1]), lo = Math.min(...clumps.map(c => c[1] - c[3] * squash)), hi = Math.max(...clumps.map(c => c[1] + c[3] * squash)), cy = ys.reduce((a, b) => a + b) / ys.length;
  const total = clumps.reduce((s, c) => s + c[3] ** 2, 0);
  for (const [x, y, z, r] of clumps) {
    const m = Math.max(3, Math.round((n * r * r) / total));
    for (let i = 0; i < m; i++) {
      // Even spread over the clump; the first few sit inside and close the gaps.
      const core = i < m * inner, h = 1 - (2 * (i + 0.5)) / m, t = i * 2.39996 + R(), s = Math.sqrt(1 - h * h), k = r * (core ? 0.4 : 0.8);
      const hh = core ? (R() - 0.5) * 1.4 : h, p = [x + Math.cos(t) * s * k, y + hh * k * squash, z + Math.sin(t) * s * k], a = R() * 6.283, q = size * (0.85 + R() * 0.35);
      const nx = p[0] * 1.1 + Math.cos(t) * s * r, ny = (p[1] - cy) * 1.3 + hh * r + 0.1, nz = p[2] * 1.1 + Math.sin(t) * s * r, l = Math.hypot(nx, ny, nz) || 1;
      const up = Math.max(0, Math.min(1, (p[1] - lo) / (hi - lo))) * 0.65 + 0.35 * (hh * 0.5 + 0.5), v = core ? up * 0.45 : up, j = 0.93 + R() * 0.14;
      const rgb = [(0.5 + 0.56 * v) * j, (0.5 + 0.52 * v) * j, (0.6 + 0.3 * v) * j];
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const base = pos.length / 3; idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      for (const w of [0, 1, 2, 3]) { const [e, f] = P[w]; pos.push(...p); nor.push(nx / l, ny / l, nz / l); col.push(...rgb); uv.push((e + 1) / 2, (f + 1) / 2); off.push((e * Math.cos(a) - f * Math.sin(a)) * q, (e * Math.sin(a) + f * Math.cos(a)) * q); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', pos, 3], ['normal', nor, 3], ['color', col, 3], ['uv', uv, 2], ['off', off, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
  g.setIndex(idx);
  return g;
}

/** Trunk and limbs as tapered tubes; limbs are [from, to, r0, r1]. */
export function wood(limbs, col = '#6b5546', seg = 7) {
  const parts = limbs.map(([a, b, r0, r1]) => {
    const B = new Builder(), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
    B.cyl(0, 0, 0, l, r0, r1, seg, col);
    return B.geometry().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a);
  });
  const g = mergeGeometries(parts), n = g.attributes.position.count;
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2).fill(0.5), 2)); g.setAttribute('off', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(Array.from({ length: n }, (_, i) => i));
  return g;
}
/** A tree at two levels of detail: every card, or a third as many and larger, on a bare trunk. */
function tree(clumps, n, size, options, limbs, col, seg) {
  return { full: mergeGeometries([crown(clumps, n, size, options), wood(limbs, col, seg)]), lite: mergeGeometries([crown(clumps, n * 0.3, size * 1.62, { ...options, inner: 0.15 }), wood(limbs.slice(0, 4), col, 4)]) };
}

export const SHAPES = {
  zelkova: tree([[0, 0.76, 0, 0.2], [0.2, 0.66, 0.06, 0.17], [-0.19, 0.68, 0.1, 0.17], [-0.03, 0.64, -0.2, 0.17], [0.1, 0.6, 0.2, 0.15], [0.17, 0.58, -0.15, 0.14], [-0.2, 0.56, -0.1, 0.14]], 120, 0.105, {},
    [[[0, -0.08, 0], [0.01, 0.34, 0], 0.032, 0.024], [[0.01, 0.32, 0], [0.18, 0.62, 0.05], 0.02, 0.008], [[0.01, 0.32, 0], [-0.17, 0.64, 0.09], 0.02, 0.008], [[0.01, 0.33, 0], [0, 0.72, -0.05], 0.02, 0.008], [[0, 0.4, 0], [-0.02, 0.6, -0.18], 0.014, 0.006]]),
  maple: tree([[0, 0.72, 0.02, 0.21], [0.21, 0.55, 0, 0.18], [-0.19, 0.58, 0.12, 0.19], [0.02, 0.52, -0.2, 0.18], [0.06, 0.48, 0.22, 0.16], [-0.16, 0.44, -0.12, 0.13]], 110, 0.112, {},
    [[[0, -0.08, 0], [0.02, 0.26, 0.01], 0.034, 0.026], [[0.02, 0.24, 0.01], [0.17, 0.52, 0], 0.02, 0.008], [[0.02, 0.24, 0.01], [-0.16, 0.55, 0.1], 0.02, 0.008], [[0.02, 0.25, 0.01], [0.01, 0.66, -0.04], 0.022, 0.008]]),
  cherry: tree([[0.3, 0.66, 0.06, 0.18], [-0.28, 0.7, 0.12, 0.18], [0.02, 0.8, -0.02, 0.2], [-0.05, 0.68, -0.29, 0.17], [0.1, 0.66, 0.3, 0.17], [0.27, 0.6, -0.2, 0.13], [-0.32, 0.56, -0.12, 0.13]], 124, 0.108, { squash: 0.62 },
    [[[0, -0.08, 0], [0.01, 0.2, 0], 0.045, 0.036], [[0.01, 0.18, 0], [0.28, 0.6, 0.05], 0.026, 0.008], [[0.01, 0.18, 0], [-0.26, 0.64, 0.1], 0.026, 0.008], [[0.01, 0.18, 0], [-0.04, 0.62, -0.26], 0.024, 0.008], [[0.01, 0.18, 0], [0.09, 0.62, 0.26], 0.022, 0.008], [[0, 0.2, 0], [0.02, 0.74, 0], 0.02, 0.008]], '#54433b'),
  // The planted trees by the drive and the staircase: high open crowns of separate sprays, with stems and sky showing between them.
  stem: tree([[0.05, 0.97, 0.02, 0.145], [-0.13, 0.88, 0.07, 0.16], [0.2, 0.84, -0.06, 0.16], [0.03, 0.8, -0.19, 0.145], [-0.28, 0.72, -0.05, 0.145], [0.13, 0.7, 0.2, 0.16], [0.32, 0.65, 0.08, 0.145], [-0.14, 0.63, 0.24, 0.145], [-0.1, 0.6, -0.24, 0.145], [0.24, 0.55, -0.22, 0.123], [-0.34, 0.54, 0.13, 0.123]], 160, 0.058, { squash: 0.7, inner: 0 },
    [[[0.02, -0.08, 0], [0.06, 0.5, 0.01], 0.017, 0.011], [[-0.01, -0.08, 0.02], [-0.1, 0.46, 0.07], 0.016, 0.01], [[0.03, -0.08, -0.02], [0.17, 0.44, -0.07], 0.015, 0.009], [[0, -0.08, -0.02], [-0.04, 0.42, -0.14], 0.013, 0.008],
      [[0.06, 0.48, 0.01], [0.05, 0.95, 0.02], 0.011, 0.003], [[0.06, 0.48, 0.01], [0.13, 0.7, 0.18], 0.008, 0.003], [[-0.1, 0.44, 0.07], [-0.13, 0.86, 0.07], 0.009, 0.003], [[-0.1, 0.44, 0.07], [-0.33, 0.55, 0.12], 0.007, 0.003], [[-0.1, 0.45, 0.07], [-0.15, 0.62, 0.22], 0.007, 0.003], [[0.17, 0.42, -0.07], [0.2, 0.82, -0.06], 0.009, 0.003], [[0.17, 0.42, -0.07], [0.31, 0.64, 0.07], 0.007, 0.003], [[0.17, 0.43, -0.07], [0.23, 0.55, -0.2], 0.006, 0.003], [[-0.04, 0.4, -0.14], [0.02, 0.78, -0.18], 0.008, 0.003], [[-0.04, 0.4, -0.14], [-0.27, 0.71, -0.05], 0.007, 0.003], [[-0.04, 0.4, -0.14], [-0.1, 0.6, -0.23], 0.007, 0.003]], '#6d5f52', 5),
  arch: tree([[0.02, 0.94, 0.02, 0.163], [0.24, 0.88, 0.1, 0.163], [-0.2, 0.89, 0.14, 0.163], [-0.05, 0.86, -0.26, 0.163], [0.44, 0.76, -0.04, 0.15], [-0.43, 0.77, 0.03, 0.15], [0.12, 0.76, 0.4, 0.15], [0.22, 0.78, -0.33, 0.138], [-0.28, 0.72, 0.37, 0.138], [-0.31, 0.73, -0.31, 0.138], [0.4, 0.68, 0.27, 0.112]], 225, 0.068, { squash: 0.45, inner: 0 },
    [[[0, -0.08, 0], [0.02, 0.34, 0], 0.038, 0.029], [[0.02, 0.32, 0], [0.22, 0.6, 0.05], 0.02, 0.012], [[0.02, 0.32, 0], [-0.2, 0.6, 0.1], 0.02, 0.012], [[0.02, 0.33, 0], [-0.04, 0.62, -0.17], 0.018, 0.011],
      [[0.22, 0.59, 0.05], [0.43, 0.75, -0.04], 0.012, 0.004], [[0.22, 0.59, 0.05], [0.23, 0.86, 0.1], 0.01, 0.004], [[0.22, 0.59, 0.05], [0.13, 0.74, 0.38], 0.011, 0.004], [[0.22, 0.59, 0.05], [0.39, 0.67, 0.26], 0.009, 0.004], [[-0.2, 0.59, 0.1], [-0.42, 0.76, 0.03], 0.012, 0.004], [[-0.2, 0.59, 0.1], [-0.2, 0.87, 0.14], 0.01, 0.004], [[-0.2, 0.59, 0.1], [-0.28, 0.71, 0.35], 0.01, 0.004], [[-0.04, 0.61, -0.17], [-0.05, 0.84, -0.25], 0.01, 0.004], [[-0.04, 0.61, -0.17], [0.21, 0.77, -0.32], 0.01, 0.004], [[-0.04, 0.61, -0.17], [-0.3, 0.72, -0.3], 0.01, 0.004], [[0.02, 0.33, 0], [0.02, 0.9, 0.02], 0.016, 0.004]], '#54463d', 6),
  ginkgo: tree([[0, 0.3, 0, 0.15], [0.05, 0.42, 0.03, 0.17], [-0.05, 0.52, -0.02, 0.16], [0.03, 0.64, 0.03, 0.135], [-0.02, 0.77, 0, 0.1], [0, 0.89, 0, 0.065]], 92, 0.082, { squash: 1 },
    [[[0, -0.06, 0], [0, 0.85, 0], 0.024, 0.006], [[0, 0.24, 0], [0.12, 0.42, 0.05], 0.01, 0.004], [[0, 0.3, 0], [-0.12, 0.5, -0.05], 0.01, 0.004]], '#76675a'),
  pine: tree([[0, 0.24, 0, 0.23], [0.02, 0.4, 0, 0.2], [-0.01, 0.55, 0.01, 0.165], [0, 0.69, 0, 0.125], [0, 0.82, 0, 0.085], [0, 0.93, 0, 0.045]], 104, 0.074, { squash: 0.36 },
    [[[0, -0.06, 0], [0, 0.94, 0], 0.024, 0.004]], '#6e4a38'),
  bamboo: tree([[0.03, 0.42, 0, 0.1], [0.09, 0.56, 0.04, 0.12], [-0.08, 0.6, 0.02, 0.12], [0.02, 0.74, -0.05, 0.12], [0.06, 0.88, 0.03, 0.09], [-0.05, 0.9, 0, 0.07]], 62, 0.075, { squash: 1.15 },
    [[0, 0, 0.02], [0.08, 0.03, 0.06], [-0.07, 0.04, -0.07], [0.03, -0.08, 0.02], [-0.03, 0.09, 0.01]].map(([x, z, t]) => [[x, -0.05, z], [x + t, 0.92, z + t / 2], 0.0065, 0.003]), '#8a9a4c', 5),
  bush: { full: crown([[0, 0.42, 0, 0.42], [0.25, 0.32, 0.12, 0.3], [-0.22, 0.34, -0.12, 0.3]], 26, 0.2, { squash: 0.8 }) },
  sprig: { full: crown([[0, 0.5, 0, 0.42]], 7, 0.3) },
  far: { full: crown([[0, 0.6, 0, 0.34], [0.2, 0.42, 0.14, 0.27], [-0.2, 0.42, -0.12, 0.27]], 13, 0.27, { squash: 0.95 }), lite: crown([[0, 0.56, 0, 0.36], [0.1, 0.4, 0.05, 0.3]], 6, 0.4, { inner: 0 }) },
};
