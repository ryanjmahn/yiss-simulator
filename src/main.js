import * as THREE from 'three';
import { createUI } from './ui/index.js';
import { createWorld } from './world/index.js';
import { createGame } from './game/index.js';

const bus = new EventTarget();
bus.emit = (type, detail) => bus.dispatchEvent(new CustomEvent(type, { detail }));
bus.on = (type, fn) => bus.addEventListener(type, e => fn(e.detail));

const get = async url => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
};

const ui = createUI({ root: document.getElementById('ui'), bus });
try {
  bus.emit('boot:progress', { p: 0.05, label: 'Unrolling the map' });
  const [data, content] = await Promise.all([get('/data/world.json'), get('/content/content.json')]);
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    world?.resize();
  };
  addEventListener('resize', resize);
  const quality = q => {
    renderer.setPixelRatio(q === 'low' ? 1 : Math.min(devicePixelRatio, 1.5)); // 2 dropped a 1440x900 Retina window below 50 fps
    renderer.shadowMap.autoUpdate = q !== 'low';
    world?.setQuality(q);
    resize();
  };
  let world;
  bus.on('settings', s => quality(s.quality));
  quality('high');

  world = await createWorld({ scene, data, renderer, progress: (p, label) => bus.emit('boot:progress', { p: 0.1 + p * 0.8, label }) });
  const game = createGame({ scene, camera, canvas, world, data, content, bus });
  ui.ready({ data, content, game, world });
  quality(renderer.shadowMap.autoUpdate ? 'high' : 'low');
  renderer.compile(scene, camera);
  if (import.meta.env.DEV) window.__sim = { scene, camera, renderer, world, game, bus };

  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    game.update(dt);
    world.update(dt, camera, game.state);
    ui.update(dt);
    world.render(scene, camera);
  });
  bus.emit('boot:progress', { p: 1, label: 'Ready' });
  bus.emit('boot:done');
} catch (err) {
  console.error(err);
  bus.emit('boot:error', { message: err.message });
}
