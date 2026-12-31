// Curtain-wall glazing: a reflection of the real surroundings over a faint, generic room (slab, ceiling strips, blinds).
import * as THREE from 'three';

export function glassMaterial(sun) {
  return new THREE.ShaderMaterial({
    vertexColors: true, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sky: { value: null }, sun: { value: sun } }]),
    vertexShader: `varying vec3 wp, wn; varying vec3 tintV; varying vec2 vU;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); wp = w.xyz; wn = mat3(modelMatrix) * normal; tintV = color; vU = uv; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 wp, wn; varying vec3 tintV; varying vec2 vU; uniform samplerCube sky; uniform vec3 sun;
      #include <common>
      #include <fog_pars_fragment>
      float h1(float n){ return fract(sin(n * 127.1) * 43758.5453); }
      void main(){
        vec3 n = normalize(wn), v = normalize(wp - cameraPosition); float c = max(-dot(v, n), 0.);
        float seed = floor(vU.x / 100.), u = vU.x - seed * 100., y = vU.y; vec3 room = vec3(.055, .085, .09);
        if (seed > .5) {
          // Box-room parallax behind the pane: storey 4.2 m, back wall 6 m in.
          const float H = 4.2, CEIL = 3.55, DEEP = 6.; float py = y * H;
          vec3 t = normalize(vec3(-n.z, 0., n.x)); vec3 d = vec3(dot(v, t), v.y, max(c, .02));
          float tz = DEEP / d.z, ty = d.y > 0. ? (CEIL - py) / d.y : -(py - .12) / min(d.y, -1e-4), s = min(tz, max(ty, 0.));
          vec3 q = vec3(u, py, 0.) + d * s; float dim = exp(-q.z * .17), aa = fwidth(q.x) + fwidth(q.z);
          if (py > CEIL || py < .12) room = vec3(.13, .16, .16);
          else if (ty < tz) {
            if (d.y > 0.) { float strip = (1. - smoothstep(.09, .13 + aa, abs(fract(q.z / 2.2 + .25) - .5) * 2.2)) * smoothstep(.0, .05, abs(fract(q.x / 1.9) - .5) - .06); room = vec3(.19, .2, .19) * dim + vec3(1., .95, .82) * strip * .75 * (1. - smoothstep(.5, 1.6, aa)); }
            else room = vec3(.13, .115, .095) * dim;
          } else room = mix(vec3(.14, .17, .165), vec3(.2, .19, .165), step(.5, h1(floor(q.x / 7.) + 3.))) * dim * 1.25;
          float r = h1(seed), drop = r < .42 ? 0. : r < .66 ? .28 : r < .86 ? .5 : .82, edge = CEIL - drop * CEIL;
          if (drop > 0. && py > edge && py < CEIL) { float f = fwidth(py), slat = .5 + .5 * cos(py * 50.) * (1. - smoothstep(.02, .06, f)); room = vec3(.5, .53, .5) * (.62 + .22 * slat) * (.55 + .5 * max(dot(n, sun), 0.)); }
        }
        vec3 r = reflect(v, n), env = textureCube(sky, r).rgb;
        float fr = .13 + .8 * pow(1. - c, 3.2);
        vec3 col = room * (tintV * 2.1 + .12) + env * (tintV.b > tintV.g * 1.7 ? vec3(.3, .58, 1.) : mix(vec3(.72, .95, .93), vec3(1.), fr)) * fr; // teal coating, or blue
        col += vec3(1., .9, .72) * pow(max(dot(r, sun), 0.), 900.) * 2.2;
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** Photographs the finished surroundings once so that panes reflect the actual trees and sky. */
export function bakeReflections(renderer, scene, material, [x, y, z], size = 512) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.CubeCamera(0.5, 3900, rt);
  cam.position.set(x, y, z); material.visible = false; cam.update(renderer, scene); material.visible = true;
  material.uniforms.sky.value = rt.texture;
}
