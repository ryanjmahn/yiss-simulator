// 'high' output: multisampled HDR scene, half-resolution ambient occlusion from depth, then grade and tone curve in one pass.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: true });

// Tone curve: linear up to 0.7, then the peak rolls off and only the brightest colours drift to white.
// Unlike ACES or Neutral it leaves the terracotta, autumn hues and shadows alone.
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure; float p = max(color.r, max(color.g, color.b)); if (p < .7) return color;
  float q = 1. - .09 / (p - .4); return mix(color * (q / p), vec3(q), 1. - 1. / (.2 * (p - q) + 1.)); }`);

export function createPost(renderer) {
  const size = new THREE.Vector2();
  let hdr, ao, tmp;
  const occl = pass({ tD: { value: null }, lens: { value: new THREE.Vector4() }, px: { value: new THREE.Vector2() }, scale: { value: 1 }, grid: { value: new THREE.Vector2() } }, `
    varying vec2 vUv; uniform sampler2D tD; uniform vec4 lens; uniform vec2 px; uniform float scale; uniform vec2 grid;
    vec3 P(vec2 u){ if (grid.x > 0.) u = (floor(u * grid) + .5) / grid; float z = lens.w / (texture2D(tD, u).r * 2. - 1. + lens.z); return vec3((u * 2. - 1.) * lens.xy * -z, z); }
    void main(){
      vec3 p = P(vUv); float z = -p.z;
      if (z > 260.) { gl_FragColor = vec4(1., z, 0., 1.); return; }
      vec3 r = P(vUv + vec2(px.x, 0.)) - p, l = p - P(vUv - vec2(px.x, 0.)), t = P(vUv + vec2(0., px.y)) - p, b = p - P(vUv - vec2(0., px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      const float R = 1.9; float rad = min(R * scale / z, 110.), o = 0.;
      float a = 6.2832 * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))));
      for (int i = 0; i < 9; i++) {
        float k = (float(i) + .6) / 9.; a += 2.39996;
        vec3 v = P(vUv + vec2(cos(a), sin(a)) * k * k * rad * px) - p; float d = dot(v, v);
        o += max(dot(v, n) - .012 - z * .0011, 0.) / (d + .06) * max(1. - d / (R * R), 0.) * (.5 + k);
      }
      float fade = smoothstep(260., 120., z);
      gl_FragColor = vec4(1. - clamp(o * .23, 0., .92) * fade, z, 0., 1.);
    }`);
  const blur = pass({ tA: { value: null }, dir: { value: new THREE.Vector2() } }, `
    varying vec2 vUv; uniform sampler2D tA; uniform vec2 dir;
    void main(){ vec2 c = texture2D(tA, vUv).rg; float s = c.r, w = 1.;
      for (int i = -3; i <= 3; i++) if (i != 0) { vec2 q = texture2D(tA, vUv + dir * float(i) * 1.3).rg; float k = exp(-float(i * i) * .12 - abs(q.g - c.g) * 9. / (1. + c.g * .12)); s += q.r * k; w += k; }
      gl_FragColor = vec4(s / w, c.g, 0., 1.); }`);
  const out = pass({ tC: { value: null }, tA: { value: null } }, `
    varying vec2 vUv; uniform sampler2D tC, tA;
    #include <common>
    void main(){
      vec3 c = min(texture2D(tC, vUv).rgb, vec3(24.)); float a = texture2D(tA, vUv).r;
      c *= mix(vec3(.2, .23, .33), vec3(1.), pow(a, 1.25));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb += (rand(gl_FragCoord.xy) - .5) / 255.;
    }`);
  const quad = new FullScreenQuad(), run = (m, target) => { quad.material = m; renderer.setRenderTarget(target); quad.render(renderer); };
  const free = () => { hdr?.depthTexture.dispose(); for (const t of [hdr, ao, tmp]) t?.dispose(); hdr = ao = tmp = null; };
  return {
    free,
    /** near: for rooms. Reads depth at exact pixel centres, or close walls seen at a slant shade themselves in streaks. */
    render(scene, camera, near = false) {
      renderer.getDrawingBufferSize(size);
      if (!hdr || hdr.width !== size.x || hdr.height !== size.y) {
        free();
        hdr = new THREE.WebGLRenderTarget(size.x, size.y, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type, samples: renderer.getPixelRatio() > 1.5 ? 2 : 4, depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType) });
        const w = Math.ceil(size.x / 2), h = Math.ceil(size.y / 2), o = { format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false };
        ao = new THREE.WebGLRenderTarget(w, h, o); tmp = new THREE.WebGLRenderTarget(w, h, o);
      }
      renderer.setRenderTarget(hdr); renderer.render(scene, camera);
      const px = occl.uniforms.px.value.set(1 / ao.width, 1 / ao.height);
      if (near) occl.uniforms.grid.value.copy(size); else occl.uniforms.grid.value.set(0, 0);
      occl.uniforms.tD.value = hdr.depthTexture; const e = camera.projectionMatrix.elements; occl.uniforms.lens.value.set(1 / e[0], 1 / e[5], e[10], -e[14]); occl.uniforms.scale.value = (ao.height / 2) * camera.projectionMatrix.elements[5];
      run(occl, ao);
      blur.uniforms.tA.value = ao.texture; blur.uniforms.dir.value.set(px.x, 0); run(blur, tmp);
      blur.uniforms.tA.value = tmp.texture; blur.uniforms.dir.value.set(0, px.y); run(blur, ao);
      out.uniforms.tC.value = hdr.texture; out.uniforms.tA.value = ao.texture; run(out, null);
    },
  };
}
