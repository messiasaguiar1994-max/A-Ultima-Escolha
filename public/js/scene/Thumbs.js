// Thumbs.js — gera ícones dos itens a partir dos próprios modelos 3D (nada de emoji)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Assets } from './Assets.js';

let R = null, scene, cam, env;
const cache = new Map();
let chain = Promise.resolve();
/** Renderiza uma miniatura por vez (evita mistura entre itens e retratos). */
function serial(fn) { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; }

function init() {
  const c = document.createElement('canvas'); c.width = c.height = 192;
  R = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
  R.setSize(192, 192, false); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.2;
  scene = new THREE.Scene();
  env = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.add(new THREE.HemisphereLight('#ffffff', '#443355', 1.6));
  const d = new THREE.DirectionalLight('#fff4dd', 2.5); d.position.set(2, 4, 3); scene.add(d);
  cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
}

/** item: { model, rot:[x,y,z], tint } → dataURL */
export async function itemIcon(item) {
  if (!item?.model) return '';
  const key = item.model + (item.tint || '') + (item.rot || '');
  if (cache.has(key)) return cache.get(key);
  const p = serial(async () => {
    if (!R) init();
    const m = await Assets.prop(item.model);
    if (item.tint) m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(item.tint); } });
    if (item.rot) m.rotation.set(...item.rot); else m.rotation.set(0.25, -0.6, 0);
    const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    m.position.sub(ctr);
    const r = Math.max(size.x, size.y, size.z) * 0.62;
    cam.position.set(0, r * 0.35, r * 3.6); cam.lookAt(0, 0, 0);
    scene.add(m);
    R.render(scene, cam);
    const url = R.domElement.toDataURL('image/png');
    scene.remove(m);
    return url;
  });
  cache.set(key, p);
  return p;
}

/** Retrato do protagonista/emblema do mundo. */
export async function charPortrait(model) {
  const key = 'char:' + model;
  if (cache.has(key)) return cache.get(key);
  const p = serial(async () => {
    if (!R) init();
    const c = await Assets.character(model);
    if (!c) return '';
    const { applyLoadout } = await import('./Assets.js');
    applyLoadout(c.root, model);
    const mixer = new THREE.AnimationMixer(c.root);
    const idle = c.clips.find((x) => x.name === 'Idle') || c.clips[0];
    if (idle) { mixer.clipAction(idle).play(); mixer.update(0.4); }
    c.root.rotation.y = 0.35;
    scene.add(c.root);
    cam.position.set(0, 2.05, 3.2); cam.lookAt(0, 1.75, 0);
    R.render(scene, cam);
    const url = R.domElement.toDataURL('image/png');
    scene.remove(c.root);
    return url;
  });
  cache.set(key, p);
  return p;
}
