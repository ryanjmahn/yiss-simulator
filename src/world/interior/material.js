// One matte material for the rooms. Patterns are drawn in the room's own metres; the kind travels in uv.x.
import * as THREE from 'three';
import { tint } from '../mesh.js';

const KIND = { plain: 0, stone: 1, perforated: 2, terracotta: 3, oak: 4, checker: 5, ribbed: 6, lamp: 7, darkGlass: 8, grid: 9, speckle: 10, duct: 11, maple: 12, gloss: 13, tile: 14, sandPanel: 15, fabric: 16 };
/** A private copy of the colour, so the campus keeps its own surfaces for the same hex value. */
export const paint = (hex, kind = 'plain', k = 1) => { const c = tint(hex, k); c.kind = KIND[kind]; return c; };

const GLSL = /* glsl */`
varying vec3 vP, vNr; varying float vK; uniform vec4 lamps; uniform vec3 lampAt, front; uniform float day;
float h2(vec2 p){ p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
// Line of half-width w every s metres, faded out before it can shimmer.
float line(float x, float s, float w, float f){ float d = abs(fract(x / s + .5) - .5) * s; return (1. - smoothstep(w, w + f, d)) * clamp(w * 2.5 / (w + f), 0., 1.) * (1. - smoothstep(.25, .6, f / s)); }
vec3 shine = vec3(0.);
void room(inout vec3 c){
  vec3 n = normalize(vNr), v = normalize(vP - cameraPosition); bool flatish = abs(n.y) > .6; float k = floor(vK + .5);
  vec2 q = flatish ? vP.xz : vec2(abs(n.x) > abs(n.z) ? vP.z : vP.x, vP.y), fw = fwidth(q); float f = max(fw.x, fw.y), gloss = 0.;
  if (k == 1.) {
    vec2 s = vec2(.6, 1.2), t = floor(q / s); float id = h2(t + 5.), j = max(line(q.x, s.x, .002, f), line(q.y, s.y, .002, f));
    float vein = n2(vec2(q.x * 5. + id * 40. + n2(q * 1.7) * 3., q.y * .8)) * .6 + n2(vec2(q.x * 19. + id * 9., q.y * 2.)) * .4;
    c *= (.9 + .12 * id + (vein - .5) * .22) * (1. - .3 * j);
    vec2 g = vec2(2.4, 3.6), o = q + vec2(0., mod(floor(q.x / g.x), 2.) * 1.8), m = abs(fract(o / g) - .5) * g; // dark inlays, in line with the walk
    c = mix(c, vec3(.13, .125, .11), (1. - smoothstep(.075, .075 + f, m.x)) * (1. - smoothstep(.75, .75 + f, m.y))); gloss = .5;
  } else if (k == 2.) {
    vec2 s = vec2(1.8, .6), t = floor(q / s), e = min(fract(q / s), 1. - fract(q / s)) * s; float grain = n2(vec2(q.x * 2., q.y * 60.) + h2(t) * 30.);
    c *= .93 + .1 * h2(t) + (grain - .5) * .12;
    vec2 h = (fract(q / .032) - .5) * .032; float in1 = step(.05, min(e.x, e.y));
    c *= 1. - in1 * mix(.62 * (1. - smoothstep(.0055, .0055 + f, length(h))), .085, smoothstep(.006, .016, f));
    c *= 1. - .8 * max(line(q.x, s.x, .004, f), line(q.y, s.y, .004, f));
  } else if (k == 3.) {
    vec2 s = vec2(.9, .155); vec2 t = floor(q / s); float j = max(line(q.x, s.x, .0025, f), line(q.y, s.y, .006, f));
    c *= (.92 + .15 * h2(t + 3.) + (n2(q * 40.) - .5) * .06) * (1. - .72 * j);
  } else if (k == 4.) {
    float t = floor(q.x / 1.2); c *= (.94 + .08 * h2(vec2(t, 2.)) + (n2(vec2(q.x * 70. + t * 7., q.y * 1.3)) - .5) * .16) * (1. - .55 * line(q.x, 1.2, .003, f));
  } else if (k == 5.) {
    vec2 r = mat2(.7071, -.7071, .7071, .7071) * q / .45, t = floor(r), e = min(fract(r), 1. - fract(r)); float a = mod(t.x + t.y, 2.), w = f / .45;
    float edge = min(e.x, e.y); a = mix(.5, a, smoothstep(0., w, edge) * .5 + .5); a = mix(a, .5, smoothstep(.4, 1., w));
    c *= mix(1., .77, a) * (.975 + .05 * h2(t) + (n2(q * 55.) - .5) * .05); gloss = 1.;
  } else if (k == 6.) c *= mix(1., .55 + .5 * abs(sin(q.x / .04 * 3.1416)), 1. - smoothstep(.012, .03, f)) * mix(1., .87, smoothstep(.012, .03, f)) * (.95 + .1 * n2(vec2(q.x * 25., q.y * 2.)));
  else if (k == 8.) { shine = vec3(.55, .6, .58) * (.05 + .6 * pow(1. - abs(dot(v, n)), 4.)); }
  else if (k == 9.) c *= (1. - .3 * max(line(q.x, .6, .008, f), line(q.y, .6, .008, f))) * (.97 + .06 * n2(q * 60.));
  else if (k == 10.) c *= .95 + .1 * n2(q * 160.);
  else if (k == 11.) c *= .8 + .3 * (1. - line(vP.x + vP.y * .1, .13, .008, f)) + .25 * n.y;
  else if (k == 12.) { float t = floor(q.y / .07), u = q.x + h2(vec2(t, 1.)) * 2.; c *= (.93 + .1 * h2(vec2(t, floor(u / 1.6))) + (n2(vec2(q.x * 3., q.y * 60.)) - .5) * .08) * (1. - .25 * line(q.y, .07, .001, f)); gloss = .8; }
  else if (k == 13.) gloss = .8;
  else if (k == 14.) {
    // Small tiles; on the floor, broad grey waves run across them.
    if (flatish) { float s = q.y + sin(q.x * .45) * 1.1, b = .5 + .5 * sin(s * 2.1) * sin(s * .83 + 1.); c *= mix(1., .82, smoothstep(.62 - f, .62 + f, b)); gloss = .25; }
    c *= (.97 + .05 * h2(floor(q / .1))) * (1. - .22 * max(line(q.x, .1, .002, f), line(q.y, .1, .002, f)));
  } else if (k == 15. || k == 16.) {
    vec2 s = k == 15. ? vec2(1.25, .62) : vec2(1.3, 2.1), t = floor(q / s); float j = max(line(q.x, s.x, .004, f), line(q.y, s.y, .004, f));
    c *= .95 + .07 * h2(t + 9.) + (n2(q * (k == 15. ? 70. : 140.)) - .5) * .12; c = k == 15. ? c * (1. - .4 * j) : mix(c, vec3(.75), j * .6);
  }
  // Pools under the lamps, and daylight that fades in from the glass front.
  vec2 cell = (fract((vP.xz - lamps.xy) / lamps.zw + .5) - .5) * lamps.zw;
  if (n.y > .6) c *= .93 + .16 * exp(-dot(cell, cell) * 1.1);
  c *= 1. + day * exp(vP.x / 6.);
  if (gloss > 0. && n.y > .6) {
    // Polished floor: follow the mirrored sight line up to the lamps and out to the glass front.
    vec3 r = vec3(v.x, max(-v.y, .02), v.z); float t = (lampAt.x - vP.y) / r.y, soft = .03 + t * .022, R = lampAt.y; vec2 w = vP.xz + r.xz * t, l = (fract((w - lamps.xy) / lamps.zw + .5) - .5) * lamps.zw;
    float in2 = step(w.x, 0.) * step(lampAt.z, w.x) * step(0., w.y) * step(w.y, front.x);
    float fr = .05 + .75 * pow(1. - r.y, 4.); shine += vec3(1., .96, .88) * in2 * 5. * R * R / ((R + soft) * (R + soft)) * (1. - smoothstep(max(R - soft, 0.), R + soft, length(l))) * fr * gloss;
    float te = -vP.x / max(r.x, .001), y = te * r.y, z = vP.z + r.z * te, b = .1 + te * .02;
    shine += step(.001, r.x) * vec3(.72, .82, .86) * smoothstep(-b, b, z - front.y) * smoothstep(-b, b, front.x - z) * smoothstep(-b, b, front.z - y) * (.75 + .25 * smoothstep(.03, .09, abs(fract(z / 1.9) - .5))) * fr * gloss;
  }
}`;

/** lamps: first x, first z and the two spacings. lampAt: height, radius, west end. front: far z, near z and height of the glass. */
export function roomMaterial({ lamps, lampAt, front, day }) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { lamps: { value: new THREE.Vector4(...lamps) }, lampAt: { value: new THREE.Vector3(...lampAt) }, front: { value: new THREE.Vector3(...front) }, day: { value: day } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vNr; varying float vK;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pR = vec4(transformed, 1.); vec3 nR = objectNormal;
        #ifdef USE_INSTANCING
          pR = instanceMatrix * pR; nR = mat3(instanceMatrix) * nR;
        #endif
        vP = pR.xyz; vNr = nR; vK = uv.x;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nroom(diffuseColor.rgb);')
      .replace('#include <opaque_fragment>', 'outgoingLight += shine; if (vK > 6.5 && vK < 7.5) outgoingLight = vColor.rgb * 2.2;\n#include <opaque_fragment>');
  };
  return m;
}

/** What the windows show: the real outdoors, photographed once from just outside, laid over a ground plane and a far wall so it shifts as you walk. */
export function viewMaterial([x, y, z], [x2, y2, z2] = [x, y, z], split = 1e6) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { sky: { value: null }, sky2: { value: null }, eye: { value: new THREE.Vector3(x, y, z) }, eye2: { value: new THREE.Vector3(x2, y2, z2) }, split: { value: split } },
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // The photograph is in campus directions; the room is turned to line up with its building.
    fragmentShader: `varying vec3 p; uniform samplerCube sky, sky2; uniform vec3 eye, eye2; uniform float split;
      vec3 turn(vec3 d){ return vec3(.9533 * d.x - .302 * d.z, d.y, .302 * d.x + .9533 * d.z); }
      void main(){
        // South of the split on the glass front, the second photograph is used.
        vec3 c = cameraPosition; float at = mix(c.z, p.z, clamp(-c.x / max(p.x - c.x, .001), 0., 1.));
        gl_FragColor = vec4(at > split ? textureCube(sky2, turn(p - eye2)).rgb : textureCube(sky, turn(p - eye)).rgb, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
