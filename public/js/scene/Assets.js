// Assets.js — carregamento e cache dos modelos 3D (KayKit, licença CC0)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map();
const BASE = '/models/';

function load(path) {
  if (!cache.has(path)) {
    cache.set(path, new Promise((resolve) => {
      loader.load(BASE + path, (g) => {
        g.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (m.map) { m.map.anisotropy = 4; m.map.colorSpace = THREE.SRGBColorSpace; }
              if ('roughness' in m) { m.roughness = Math.max(0.55, m.roughness ?? 0.8); m.metalness = Math.min(m.metalness ?? 0, 0.2); }
            }
          }
        });
        resolve(g);
      }, undefined, (err) => { console.warn('[Assets] falha ao carregar', path, err); resolve(null); });
    }));
  }
  return cache.get(path);
}

export const Assets = {
  load,
  /** Modelo estático (clona compartilhando geometria e material). */
  async prop(path) {
    const g = await load(path);
    if (!g) return new THREE.Group();
    return g.scene.clone(true);
  },
  /** Personagem animado: clona o esqueleto e devolve as animações. */
  async character(name) {
    const g = await load('chars/' + name + '.glb');
    if (!g) return null;
    const root = SkeletonUtils.clone(g.scene);
    root.traverse((o) => {
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; }
    });
    return { root, clips: g.animations };
  },
  preload(paths) { return Promise.all(paths.map(load)); },
};

// Equipamento visível de cada personagem (os modelos KayKit trazem várias armas; escondemos as que não usamos)
export const LOADOUTS = {
  Knight: ['1H_Sword', 'Round_Shield', 'Knight_Helmet', 'Knight_Cape'],
  Mage: ['2H_Staff', 'Mage_Hat', 'Mage_Cape'],
  Barbarian: ['1H_Axe', 'Barbarian_Round_Shield', 'Barbarian_Hat', 'Barbarian_Cape'],
  Rogue: ['Knife', 'Knife_Offhand', 'Rogue_Cape'],
  Rogue_Hooded: ['1H_Crossbow', 'Knife_Offhand', 'Rogue_Cape'],
};
const ALL_GEAR = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword',
  'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug',
  'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable', 'Knight_Helmet', 'Knight_Cape', 'Mage_Hat', 'Mage_Cape',
  'Barbarian_Hat', 'Barbarian_Cape', 'Rogue_Cape'];

export function applyLoadout(root, name, custom) {
  const keep = new Set(custom || LOADOUTS[name] || []);
  if (!LOADOUTS[name] && !custom) return;
  root.traverse((o) => {
    if (o.isMesh && ALL_GEAR.includes(o.name)) o.visible = keep.has(o.name);
  });
}
