// Sky dome with drifting clouds, haze, sun and a shadow box that follows the view.
import * as THREE from 'three';

const HAZE = '#c4d8e6', SUN = new THREE.Vector3(0.54, 0.66, 0.56).normalize();

export { SUN };

export function createSky(scene, renderer) {
  scene.fog = new THREE.FogExp2(HAZE, 0.00042);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { t: { value: 0 }, sun: { value: SUN }, haze: { value: new THREE.Color(HAZE) } },
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform float t; uniform vec3 sun, haze;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*n(p); p = p*2.03 + 7.1; a *= .5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(v.y, 0.);
        vec3 c = mix(haze, vec3(.10,.36,.74), pow(smoothstep(0., .62, y), .62));
        float s = max(dot(v, sun), 0.); c += vec3(1.,.86,.62) * (pow(s, 900.) * 1.6 + pow(s, 12.) * .1);
        vec2 q = v.xz / (y + .16);
        float puffs = smoothstep(.54, .78, fbm(q * 1.15 + vec2(t*.004, 0.))), wisps = smoothstep(.5, .95, fbm(vec2(q.x*.7 + q.y*.9, q.y*2.2 - q.x*1.5) + 9.)) * .45;
        float shade = fbm(q * 1.15 + sun.xz * .12);
        c = mix(c, mix(vec3(1.), vec3(.74,.81,.89), smoothstep(.55,.85,shade)), clamp(max(puffs * .92, wisps), 0., 1.) * smoothstep(.03, .2, y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  dome.frustumCulled = false; dome.renderOrder = -1;
  scene.add(dome);

  scene.add(new THREE.HemisphereLight('#b7d0f2', '#94866c', 1.62));
  const sun = new THREE.DirectionalLight('#ffe3ba', 3.15);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.35;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 900;
  scene.add(sun, sun.target);

  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), up = new THREE.Vector3().crossVectors(SUN, right), at = new THREE.Vector3(), dir = new THREE.Vector3(), last = new THREE.Vector3(Infinity);
  let half = 0;
  return {
    update(dt, camera, groundY) {
      mat.uniforms.t.value += dt;
      camera.getWorldDirection(dir);
      const high = camera.position.y - groundY, want = high > 45 ? 260 : high > 14 ? 150 : 85;
      if (want !== half) { half = want; Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half }); sun.shadow.camera.updateProjectionMatrix(); last.x = Infinity; }
      // Centre ahead of the camera, snapped to shadow texels so that edges do not crawl.
      const flat = Math.hypot(dir.x, dir.z) || 1, reach = half * 0.7, texel = (half * 2) / sun.shadow.mapSize.x;
      at.set(camera.position.x + (dir.x / flat) * reach, groundY, camera.position.z + (dir.z / flat) * reach);
      const r = Math.round(at.dot(right) / texel) * texel, u = Math.round(at.dot(up) / texel) * texel, f = at.dot(SUN);
      at.set(0, 0, 0).addScaledVector(right, r).addScaledVector(up, u).addScaledVector(SUN, f);
      if (!renderer.shadowMap.autoUpdate) { if (at.distanceTo(last) < 25) return; renderer.shadowMap.needsUpdate = true; }
      last.copy(at); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(SUN, 450);
      sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    },
  };
}
