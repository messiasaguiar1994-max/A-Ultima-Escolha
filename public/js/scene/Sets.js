// Sets.js — cenários do jogo. Cada cenário é montado com modelos KayKit (CC0) + terreno, luz e atmosfera.
// Âncoras: stage (onde o herói fica), paths.left/center/right (para onde ele anda conforme a opção vencedora).
import { noise2, distToPolyline, mixHex } from './SetBuilder.js';

const H = 'hex/', HW = 'halloween/', D = 'dungeon/', SP = 'space/', CT = 'city/', FU = 'furniture/', RS = 'restaurant/';
const TREES = [H + 'trees_A_large.gltf', H + 'trees_B_large.gltf', H + 'trees_A_medium.gltf', H + 'trees_B_medium.gltf'];
const SINGLE = [H + 'tree_single_A.gltf', H + 'tree_single_B.gltf'];
const ROCKS = [H + 'rock_single_A.gltf', H + 'rock_single_B.gltf', H + 'rock_single_C.gltf', H + 'rock_single_D.gltf', H + 'rock_single_E.gltf'];
const MOUNT = [H + 'mountain_A_grass_trees.gltf', H + 'mountain_B_grass_trees.gltf', H + 'mountain_C_grass_trees.gltf'];
const MOUNT_BARE = [H + 'mountain_A.gltf', H + 'mountain_B.gltf', H + 'mountain_C.gltf'];

// Três trilhas padrão saindo do palco
const P_LEFT = [[0, 1], [-1.2, -5], [-4.5, -11], [-10, -19]];
const P_CENTER = [[0, 1], [0, -8], [0.3, -18], [0, -30]];
const P_RIGHT = [[0, 1], [1.2, -5], [4.5, -11], [10, -19]];
const STD_SHOTS = {
  main: { pos: [1.0, 6.2, 15], look: [0, 0.4, -10] },
  hero: { pos: [1.8, 2.6, 5.2], look: [0, 1.0, -0.5] },
  wide: { pos: [0, 11, 22], look: [0, 0, -14] },
  left: { pos: [-1, 3, 3], look: [-12, 2, -16] },
  center: { pos: [1.5, 3, 2], look: [0, 3, -24] },
  right: { pos: [1, 3, 3], look: [12, 2, -16] },
  low: { pos: [-2.6, 1.0, 4.6], look: [0, 1.8, -2] },
};
function stdAnchors(b) { b.anchor('left', -4.6, -11.5); b.anchor('center', 0, -17); b.anchor('right', 4.6, -11.5); }

/** Terreno de bacia: plano no centro, morros nas bordas, trilhas pintadas. */
function bowl(b, { grassA = '#3c6a28', grassB = '#7da83e', dirt = '#6e5236', rim = 26, rimH = 10, paths = [P_LEFT, P_CENTER, P_RIGHT], hill = null, dark = '#24401b', tint = null }) {
  const height = (x, z) => {
    const d = Math.hypot(x, (z + 10) * 0.8);
    let y = d > rim ? Math.pow((d - rim) / 22, 2) * rimH : 0;
    y += (noise2(x * 0.07, z * 0.07) - 0.5) * 1.6 * Math.min(1, d / 14);
    if (hill) { const hd = Math.hypot(x - hill.x, z - hill.z); y += hill.h * Math.max(0, 1 - (hd / hill.r) ** 2); }
    const pd = Math.min(...paths.map((p) => distToPolyline(x, z, p)));
    if (pd < 3) y *= pd / 3;
    return y;
  };
  const paint = (x, z, y) => {
    const n = noise2(x * 0.15 + 3, z * 0.15);
    let c = mixHex(grassA, grassB, n * 1.2 - 0.1);
    c = c.lerp(mixHex(dark, dark, 0), Math.min(0.5, Math.max(0, (y - 2) / 14)));
    const pd = Math.min(...paths.map((p) => distToPolyline(x, z, p)));
    if (pd < 1.6) c.lerp(mixHex(dirt, '#a07a4c', noise2(x, z)), Math.min(1, (1.6 - pd) / 0.7));
    if (tint) c.lerp(mixHex(tint, tint, 0), 0.25);
    return c;
  };
  return b.terrain({ height, paint });
}

export const SETS = {
  // ===================== MEDIEVAL / FANTASIA =====================
  forest_crossroads: {
    name: 'Encruzilhada da Floresta',
    light: { sky: '#bfe6ff', ground: '#1f3b3a', hemi: 1.0, sun: '#ffc68a', sunI: 3.4, sunDir: [-0.55, 0.42, -0.75], exposure: 1.1, env: 0.3 },
    fog: { color: '#a9c7b8', density: 0.0105 },
    grade: { tint: '#fff4e4', saturation: 1.2, vignette: 0.36, bloom: 0.5 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#3f7fb8', horizon: '#ffdcae', bottom: '#4d6e5c', sunDir: [-0.55, 0.32, -0.75], sunColor: '#ffcf8a', sunSize: 0.03 });
      const y = bowl(b, { hill: { x: 0, z: -48, r: 16, h: 6 } });
      stdAnchors(b);
      // Castelo no fim da trilha do meio
      b.place(H + 'building_castle_blue.gltf', { x: 0, z: -50, y: y(0, -50) - 0.2, s: 5.2, ry: 0 });
      b.place(H + 'building_tower_A_blue.gltf', { x: -7, z: -46, y: y(-7, -46) - 0.2, s: 5 });
      b.place(H + 'building_tower_B_blue.gltf', { x: 7, z: -46, y: y(7, -46) - 0.2, s: 5 });
      for (const [x, z] of [[-4, -44], [4, -44]]) b.place(H + 'flag_blue.gltf', { x, z, y: y(x, z), s: 5 });
      // Caverna nas montanhas da direita
      b.place(H + 'mountain_A.gltf', { x: 19, z: -24, y: y(19, -24) - 1, s: 11, ry: 0.4 });
      b.place(H + 'mountain_C.gltf', { x: 29, z: -16, y: y(29, -16) - 1, s: 10, ry: 1.2 });
      b.place(H + 'mountain_B_grass_trees.gltf', { x: 25, z: -34, y: y(25, -34) - 1, s: 10 });
      b.place(D + 'wall_arched.gltf.glb', { x: 14.2, z: -19.6, y: y(14, -19) - 0.1, s: 1.15, ry: -0.95 });
      b.place(D + 'rubble_large.gltf.glb', { x: 12, z: -17.5, y: y(12, -17.5), s: 0.8, ry: 0.3 });
      b.glow(12.6, 2.6, -17.2, { color: '#ff9a3c', size: 2.2, intensity: 5, distance: 8 });
      b.place(D + 'torch_mounted.gltf.glb', { x: 12.6, z: -17.6, y: 1.9, s: 1, ry: -0.95 });
      // Floresta misteriosa à esquerda (mais escura, com brilhos azuis)
      for (let i = 0; i < 22; i++) {
        const x = -14 - b.r(0, 22), z = -8 - b.r(0, 30);
        if (distToPolyline(x, z, P_LEFT) < 3) continue;
        b.place(b.pick(TREES), { x, z, y: y(x, z) - 0.1, s: b.r(5, 7.5), ry: b.r(0, 6) });
      }
      for (const [x, z] of [[-16, -20], [-20, -14], [-18, -27]]) b.glow(x, 1.2 + b.r(0, 1.5), z, { color: '#59d8ff', size: 1.6, light: false });
      b.particles('magic', { center: [-18, 0, -20], box: [16, 6, 16], count: 60 });
      // Bosque de enquadramento (primeiro plano e laterais)
      b.place(H + 'tree_single_B.gltf', { x: -6.5, z: 3.5, y: y(-6.5, 3.5), s: 6.5, ry: 1 });
      b.place(H + 'tree_single_A.gltf', { x: 7.5, z: 1.5, y: y(7.5, 1.5), s: 7, ry: 2 });
      b.place(H + 'trees_A_large.gltf', { x: -9, z: -3, y: y(-9, -3), s: 6.5 });
      b.place(H + 'trees_B_large.gltf', { x: 10.5, z: -4, y: y(10.5, -4), s: 6.5 });
      b.scatter([...TREES, ...SINGLE], { n: 46, cx: 0, cz: -10, rMin: 20, rMax: 46, s: [5, 8], avoid: [{ x: 0, z: -48, r: 12 }, { x: 20, z: -24, r: 11 }], y: 0 });
      b.scatter(MOUNT, { n: 9, cx: 0, cz: -10, rMin: 52, rMax: 70, s: [12, 18], arc: [-2.2, 2.2] });
      b.scatter(ROCKS, { n: 22, cx: 0, cz: -6, rMin: 3, rMax: 18, s: [2.5, 4.5], avoid: [{ x: 0, z: -6, r: 3 }, { x: -3.5, z: -9, r: 2.5 }, { x: 3.5, z: -9, r: 2.5 }, { x: 0, z: -14, r: 2 }] });
      b.scatter([H + 'waterplant_A.gltf', H + 'waterplant_B.gltf', H + 'waterplant_C.gltf'], { n: 30, cx: 0, cz: -4, rMin: 3, rMax: 15, s: [3, 5], avoid: [{ x: 0, z: -4, r: 2.2 }] });
      // Placa de direção na bifurcação
      b.place(HW + 'post.gltf', { x: -2.6, z: -5.5, s: 1.1, ry: 0.3 });
      b.place(HW + 'plaque.gltf', { x: -2.6, z: -5.4, y: 1.4, s: 0.7, ry: 0.3 });
      b.grass({ area: [56, 50], center: [0, -10], count: 9000, colorA: '#2f5a1e', colorB: '#a6cf55', height: 0.6, yAt: (x, z) => (Math.min(distToPolyline(x, z, P_LEFT), distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT)) < 1.3 ? null : y(x, z)) });
      // Raios de sol entre as árvores, poeira dourada, vagalumes e folhas
      b.shafts([{ x: -6, z: -14, ry: 0.5 }, { x: -2, z: -20, ry: 0.4, w: 4 }, { x: 4, z: -12, ry: 0.6 }, { x: -11, z: -6, ry: 0.5, w: 2 }, { x: 7, z: -24, ry: 0.5, w: 5, h: 28 }], '#ffd59a', 0.13);
      b.particles('dust', { center: [0, 0, -12], box: [24, 7, 18], count: 70 });
      b.particles('fireflies', { center: [0, 0, -10], box: [30, 4, 22], count: 40 });
      b.particles('leaves', { center: [0, 0, -4], box: [26, 12, 20], count: 40 });
    },
  },

  // ===================== FLORESTA À NOITE (terror / fantasia) =====================
  forest_night: {
    name: 'Floresta Noturna',
    light: { sky: '#8a9bff', ground: '#1a2430', hemi: 0.95, sun: '#b8c8ff', sunI: 2.0, sunDir: [-0.4, 0.6, -0.7], exposure: 1.35, env: 0.3 },
    fog: { color: '#232c52', density: 0.022 },
    grade: { tint: '#dfe6ff', saturation: 1.15, vignette: 0.5, bloom: 0.9, bloomThreshold: 0.6 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#070b1e', horizon: '#2c3566', bottom: '#0b0f1c', sunDir: [-0.35, 0.35, -0.9], sunColor: '#cfd8ff', sunSize: 0.0, stars: 600 });
      b.moon([-70, 85, -170], '#dfe8ff', 16);
      const y = bowl(b, { grassA: '#1b3324', grassB: '#3d5c39', dirt: '#4c3a2c', dark: '#0e1a14' });
      stdAnchors(b);
      const DEAD = [HW + 'tree_dead_large.gltf', HW + 'tree_dead_medium.gltf', HW + 'tree_dead_large_decorated.gltf'];
      for (let i = 0; i < 34; i++) {
        const a = b.r(0, Math.PI * 2), d = b.r(10, 40), x = Math.sin(a) * d, z = -10 - Math.cos(a) * d;
        if (Math.min(distToPolyline(x, z, P_LEFT), distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT)) < 3.5 || z > 6) continue;
        const dead = b.rand() < 0.5; b.place(dead ? b.pick(DEAD) : b.pick(TREES), { x, z, y: y(x, z) - 0.1, s: dead ? b.r(1.2, 1.8) : b.r(5, 7), ry: b.r(0, 6), tint: dead ? undefined : '#5f8f8a' });
      }
      b.place(HW + 'tree_dead_large_decorated.gltf', { x: -6, z: 2.5, s: 1.6, ry: 0.6 });
      b.place(HW + 'tree_dead_large.gltf', { x: 6.5, z: 0, s: 1.7, ry: 2.4 });
      b.scatter(ROCKS, { n: 16, cx: 0, cz: -6, rMin: 4, rMax: 16, s: [2.5, 4], avoid: [{ x: 0, z: -6, r: 3 }, { x: -3.5, z: -9, r: 2.5 }, { x: 3.5, z: -9, r: 2.5 }] });
      // cogumelos mágicos (abóboras-lanterna e lanternas como pontos de luz)
      for (const [x, z, c] of [[-4, -6, '#7af0ff'], [5, -7, '#b48cff'], [-8, -15, '#7af0ff'], [8, -16, '#ffb35a'], [0, -22, '#b48cff']]) {
        b.place(HW + 'lantern_standing.gltf', { x, z, y: y(x, z), s: 1.2 });
        b.glow(x, y(x, z) + 0.9, z, { color: c, size: 2.6, intensity: 4, distance: 9 });
      }
      b.place(HW + 'pumpkin_orange_jackolantern.gltf', { x: 3.2, z: -3.5, s: 0.8, ry: -0.6, emissive: '#ff7a1a', emissiveI: 0.25 });
      b.grass({ area: [56, 50], center: [0, -10], count: 7000, colorA: '#132a1c', colorB: '#4d7a55', height: 0.55, yAt: (x, z) => (Math.min(distToPolyline(x, z, P_LEFT), distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT)) < 1.3 ? null : y(x, z)) });
      b.particles('fireflies', { center: [0, 0, -10], box: [30, 5, 24], count: 80 });
      b.particles('spores', { center: [0, 0, -10], box: [26, 8, 24], count: 60 });
      b.shafts([{ x: -3, z: -18, ry: 0.4, w: 5, h: 30 }, { x: 6, z: -12, ry: 0.5, w: 3 }], '#9fb8ff', 0.09);
    },
  },

  // ===================== PORTÕES DO CASTELO =====================
  castle_gate: {
    name: 'Portões do Castelo',
    light: { sky: '#ffd7a8', ground: '#30402a', hemi: 0.9, sun: '#ffb36b', sunI: 3.0, sunDir: [0.6, 0.45, -0.6], exposure: 1.08 },
    fog: { color: '#c9b7a0', density: 0.012 },
    grade: { tint: '#fff0dc', saturation: 1.15, vignette: 0.36, bloom: 0.5 },
    shots: { ...STD_SHOTS, main: { pos: [1.2, 5.5, 15], look: [0, 2.5, -12] } },
    async build(b) {
      b.sky({ top: '#4f7fc2', horizon: '#ffc68a', bottom: '#59684a', sunDir: [0.6, 0.3, -0.75], sunColor: '#ffbf7a', sunSize: 0.03 });
      const y = bowl(b, { paths: [[[0, 2], [0, -20]]], grassA: '#4b6b2e', grassB: '#93b04f', dirt: '#8a7a60' });
      stdAnchors(b);
      // muralha com portão
      b.place(H + 'wall_straight_gate.gltf', { x: 0, z: -20, s: 7, ry: 0 });
      for (const x of [-14, -28, 14, 28]) b.place(H + 'wall_straight.gltf', { x, z: -20, s: 7 });
      for (const x of [-7.5, 7.5]) b.place(H + 'building_tower_B_blue.gltf', { x, z: -21, s: 6 });
      b.place(H + 'building_castle_blue.gltf', { x: 0, z: -42, y: 0, s: 8 });
      b.place(H + 'building_tower_A_blue.gltf', { x: -16, z: -36, s: 7 });
      b.place(H + 'building_tower_A_blue.gltf', { x: 17, z: -38, s: 7 });
      for (const x of [-4, 4]) b.place(H + 'flag_blue.gltf', { x, z: -19, y: 7.5, s: 6 });
      // fosso e ponte
      b.water({ size: [70, 5], pos: [0, 0.15, -16], deep: '#1b4a5c', shallow: '#3f8fa0' });
      b.place(H + 'building_bridge_A.gltf', { x: 0, z: -16, y: -0.2, s: 6, ry: Math.PI / 2 });
      for (const [x, z] of [[-3.2, -12], [3.2, -12]]) { b.place(D + 'torch_mounted.gltf.glb', { x, z, y: 0, s: 1.4 }); b.glow(x, 2.6, z, { color: '#ff9a3c', size: 2, intensity: 4 }); }
      b.place(D + 'banner_patternA_blue.gltf.glb', { x: -4.5, z: -19.3, y: 3, s: 1.6 });
      b.place(D + 'banner_patternA_blue.gltf.glb', { x: 4.5, z: -19.3, y: 3, s: 1.6 });
      b.scatter([...TREES, ...SINGLE], { n: 30, cx: 0, cz: -2, rMin: 12, rMax: 34, s: [5, 7.5], arc: [-3.1, 3.1], avoid: [{ x: 0, z: -20, r: 30 }] });
      b.place(H + 'trees_A_large.gltf', { x: -8, z: 1, s: 6.5 }); b.place(H + 'tree_single_B.gltf', { x: 7.5, z: 2, s: 7 });
      b.scatter(MOUNT, { n: 8, cx: 0, cz: -10, rMin: 55, rMax: 75, s: [14, 20], arc: [-2.2, 2.2] });
      b.scatter(ROCKS, { n: 14, cx: 0, cz: -5, rMin: 4, rMax: 12, s: [2.5, 4], avoid: [{ x: 0, z: -5, r: 3 }] });
      b.place(H + 'crate_A_big.gltf', { x: -5, z: -9, s: 5 }); b.place(H + 'barrel.gltf', { x: -6.2, z: -8, s: 5 }); b.place(H + 'weaponrack.gltf', { x: 5.5, z: -9.5, s: 5, ry: -0.4 });
      b.grass({ area: [50, 30], center: [0, -2], count: 6000, colorA: '#3a5a22', colorB: '#a9c35a', height: 0.5, yAt: (x, z) => (Math.abs(x) < 1.6 || z < -14 ? null : y(x, z)) });
      b.particles('dust', { center: [0, 0, -10], box: [24, 8, 20], count: 60 });
      b.particles('leaves', { center: [0, 0, -6], box: [26, 12, 20], count: 30 });
    },
  },

  // ===================== SALÃO DO TRONO =====================
  castle_hall: {
    name: 'Salão do Trono',
    light: { sky: '#ffcf9a', ground: '#2a1d18', hemi: 0.4, sun: '#ffd9a0', sunI: 1.6, sunDir: [0.3, 0.9, 0.6], exposure: 1.0, env: 0.25 },
    fog: { color: '#1a1210', density: 0.018 },
    grade: { tint: '#ffe9d0', saturation: 1.2, vignette: 0.5, bloom: 0.45, bloomThreshold: 0.88 },
    shots: { ...STD_SHOTS, main: { pos: [1, 5.2, 12.5], look: [0, 2.2, -10] }, wide: { pos: [0, 9, 16], look: [0, 1, -10] } },
    async build(b) {
      b.sky({ top: '#120c10', horizon: '#2a1a14', bottom: '#120c10' });
      room(b, { floor: D + 'floor_tile_large.gltf.glb', w: 22, d: 30, z0: 10, wall: D + 'wall.gltf.glb', windowWall: D + 'wall_archedwindow_gated.gltf.glb' });
      stdAnchors(b);
      // tapete vermelho e trono
      b.place(FU + 'rug_rectangle_stripes_A.gltf', { x: 0, z: -4, s: 1, sx: 1.4, sz: 6, ry: Math.PI / 2, tint: '#a3242b' });
      b.place(D + 'stairs_wide.gltf.glb', { x: 0, z: -17.5, s: 1, sy: 0.35 });
      b.place(FU + 'armchair_pillows.gltf', { x: 0, z: -18, y: 1.75, s: 1.6, tint: '#c9a24a' });
      for (const x of [-7, 7]) for (const z of [-2, -9, -15]) b.place(D + 'pillar_decorated.gltf.glb', { x, z, s: 1.3 });
      for (const [x, z, r] of [[-10.6, -6, Math.PI / 2], [10.6, -6, -Math.PI / 2], [-10.6, -13, Math.PI / 2], [10.6, -13, -Math.PI / 2]]) b.place(D + 'banner_patternB_red.gltf.glb', { x, z, y: 2.4, s: 1.8, ry: r });
      for (const x of [-4.5, 4.5]) b.place(D + 'banner_triple_red.gltf.glb', { x, z: -19.3, y: 2.6, s: 1.8 });
      for (const [x, z] of [[-6.2, -2], [6.2, -2], [-6.2, -15], [6.2, -15]]) { b.place(D + 'torch_mounted.gltf.glb', { x, z: z + 0.9, y: 0.2, s: 1.3 }); b.glow(x, 3.2, z + 1, { color: '#ffa04a', size: 2.2, intensity: 7, distance: 11 }); }
      b.place(D + 'table_long_decorated_A.gltf.glb', { x: -4.5, z: -9, s: 1, ry: 0 });
      b.place(D + 'chest_gold.glb', { x: 4.5, z: -10, s: 1, ry: -0.6 });
      b.place(D + 'barrel_small_stack.gltf.glb', { x: 8.5, z: -17, s: 1 }); b.place(D + 'candle_triple.gltf.glb', { x: -3.6, z: -9, y: 1.89, s: 1 });
      b.shafts([{ x: -6, z: -14, ry: 0.2, w: 3, h: 16, tilt: 0.4 }, { x: 0, z: -16, ry: 0, w: 4, h: 18, tilt: 0.3 }, { x: 6, z: -14, ry: -0.2, w: 3, h: 16, tilt: 0.4 }], '#ffe2b0', 0.14);
      b.particles('dust', { center: [0, 0, -10], box: [18, 9, 18], count: 60 });
      b.particles('embers', { center: [0, 0, -10], box: [18, 6, 16], count: 20 });
    },
  },

  // ===================== CAVERNA =====================
  cave: {
    name: 'Caverna',
    light: { sky: '#7fdcff', ground: '#1a1726', hemi: 0.7, sun: '#9fdcff', sunI: 1.3, sunDir: [0.2, 1, 0.3], exposure: 1.35, env: 0.3 },
    fog: { color: '#0b1220', density: 0.04 },
    grade: { tint: '#dff4ff', saturation: 1.2, vignette: 0.55, bloom: 1.0, bloomThreshold: 0.55 },
    shots: { ...STD_SHOTS, main: { pos: [1, 4.6, 12.5], look: [0, 1.8, -10] } },
    async build(b) { await caveBuild(b, { crystal: '#5fe3ff', crystal2: '#9b7bff', rock: '#6d6a78' }); },
  },
  cave_alien: {
    name: 'Caverna Alienígena',
    light: { sky: '#a0ffb8', ground: '#1c1030', hemi: 0.7, sun: '#d3a8ff', sunI: 1.3, sunDir: [0.2, 1, 0.3], exposure: 1.35, env: 0.3 },
    fog: { color: '#160b26', density: 0.04 },
    grade: { tint: '#f0e4ff', saturation: 1.3, vignette: 0.55, bloom: 1.1, bloomThreshold: 0.5 },
    shots: { ...STD_SHOTS, main: { pos: [1, 4.6, 12.5], look: [0, 1.8, -10] } },
    async build(b) { await caveBuild(b, { crystal: '#7dff9a', crystal2: '#ff5ad1', rock: '#5c4a78', alien: true }); },
  },

  // ===================== VILA =====================
  village: {
    name: 'Vila',
    light: { sky: '#cfe8ff', ground: '#3a3424', hemi: 1.0, sun: '#fff0d0', sunI: 3.0, sunDir: [0.5, 0.75, 0.3], exposure: 1.05 },
    fog: { color: '#cfe0e8', density: 0.009 },
    grade: { tint: '#fff8ec', saturation: 1.2, vignette: 0.3, bloom: 0.35 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#3c8ad8', horizon: '#dff0ff', bottom: '#6b8a5a', sunDir: [0.5, 0.6, 0.35] });
      const y = bowl(b, { grassA: '#4f7a2c', grassB: '#9cc451', dirt: '#9a8466', paths: [P_LEFT, P_CENTER, P_RIGHT, [[-20, -6], [20, -6]]] });
      stdAnchors(b);
      const HOUSES = ['building_home_A_red', 'building_home_B_yellow', 'building_home_A_green', 'building_home_B_blue'];
      const spots = [[-9, -3, 1.2], [9.5, -2, -1.4], [-14, -11, 0.8], [14, -12, -0.7], [-7, -20, 0.2], [8, -21, -0.3], [-20, -18, 1], [21, -20, -1]];
      spots.forEach(([x, z, r], i) => b.place(H + HOUSES[i % HOUSES.length] + '.gltf', { x, z, y: y(x, z) - 0.1, s: 6.5, ry: r }));
      b.place(H + 'building_tavern_red.gltf', { x: -2, z: -29, y: y(-2, -29), s: 6.5, ry: 0 });
      b.place(H + 'building_windmill_yellow.gltf', { x: 15, z: -31, y: y(15, -31), s: 7, ry: -0.5, onLoad: (m) => spinBlades(b, m) });
      b.place(H + 'building_church_blue.gltf', { x: -17, z: -32, y: y(-17, -32), s: 6.5, ry: 0.4 });
      b.place(H + 'building_well_blue.gltf', { x: 2.8, z: -7, y: 0, s: 4, ry: 0.3 });
      b.place(H + 'building_market_red.gltf', { x: -5.5, z: -12, y: y(-5.5, -12), s: 4.2, ry: 0.6 });
      for (const [x, z] of [[-3.5, -4], [4.8, -11], [-6.5, -7.5]]) b.place(b.pick([H + 'crate_A_big.gltf', H + 'barrel.gltf', H + 'sack.gltf']), { x, z, s: 4.5, ry: b.r(0, 6) });
      b.place(H + 'wheelbarrow.gltf', { x: 5.5, z: -4, s: 4.5, ry: -0.8 });
      for (let i = 0; i < 6; i++) b.place(H + 'fence_wood_straight.gltf', { x: -22 + i * 3.6, z: 2.5, s: 4.2, ry: 0 });
      b.scatter([...TREES, ...SINGLE], { n: 26, cx: 0, cz: -10, rMin: 26, rMax: 46, s: [5, 7.5] });
      b.scatter(MOUNT, { n: 8, cx: 0, cz: -10, rMin: 55, rMax: 75, s: [12, 18], arc: [-2.2, 2.2] });
      b.place(H + 'tree_single_A.gltf', { x: -11, z: 4, s: 7 });
      b.grass({ area: [56, 44], center: [0, -10], count: 6000, colorA: '#3f6a22', colorB: '#b6d65e', height: 0.45, yAt: (x, z) => (Math.min(distToPolyline(x, z, P_LEFT), distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT), Math.abs(z + 6)) < 1.5 ? null : y(x, z)) });
      for (const c of [[-30, 26, -60], [25, 30, -70], [0, 34, -90]]) b.place(H + 'cloud_big.gltf', { x: c[0], y: c[1], z: c[2], s: 6, dynamic: true, shadow: false, onLoad: (m) => drift(b, m) });
      b.particles('dust', { center: [0, 0, -8], box: [26, 8, 22], count: 50 });
    },
  },

  // ===================== ACAMPAMENTO À NOITE =====================
  camp_night: {
    name: 'Acampamento',
    light: { sky: '#5a6fc9', ground: '#140f0c', hemi: 0.45, sun: '#8ea6ff', sunI: 0.9, sunDir: [-0.5, 0.7, -0.5], exposure: 1.25, env: 0.2 },
    fog: { color: '#121a30', density: 0.028 },
    grade: { tint: '#ffe8d8', saturation: 1.15, vignette: 0.5, bloom: 0.9, bloomThreshold: 0.6 },
    shots: { ...STD_SHOTS, main: { pos: [2.5, 4.2, 11], look: [0, 1.2, -5] } },
    async build(b) {
      b.sky({ top: '#050817', horizon: '#232c55', bottom: '#080a12', stars: 700 });
      b.moon([60, 70, -160], '#fff4d8', 14);
      const y = bowl(b, { grassA: '#1e3220', grassB: '#3f5a33', dirt: '#4a3a2b', paths: [P_CENTER], dark: '#0b140e' });
      stdAnchors(b);
      // fogueira
      b.place(H + 'resource_lumber.gltf', { x: 0, z: -4.5, s: 2.4 });
      b.glow(0, 1.1, -4.5, { color: '#ff8a2a', size: 4.5, intensity: 14, distance: 16 });
      b.glow(0, 0.6, -4.5, { color: '#ffd36b', size: 2.2, light: false });
      b.particles('embers', { center: [0, 0.3, -4.5], box: [1.6, 6, 1.6], count: 50 });
      for (const [x, z, r] of [[-2.6, -4, 0.3], [2.6, -5, -0.4]]) b.place(D + 'trunk_medium_A.gltf.glb', { x, z, s: 0.9, ry: r });
      b.place(H + 'tent.gltf', { x: -6, z: -8, s: 9, ry: 0.6 });
      b.place(H + 'sack.gltf', { x: 4.5, z: -7, s: 4 }); b.place(HW + 'lantern_standing.gltf', { x: -3.5, z: -7.5, s: 1.2 });
      b.place(D + 'plate_food_A.gltf.glb', { x: 1.6, z: -2.8, s: 1 });
      for (let i = 0; i < 30; i++) {
        const a = b.r(0, Math.PI * 2), d = b.r(11, 36), x = Math.sin(a) * d, z = -6 - Math.cos(a) * d;
        if (z > 6) continue;
        b.place(b.pick(TREES), { x, z, y: y(x, z) - 0.1, s: b.r(5.5, 8), ry: b.r(0, 6), tint: '#7f9a88' });
      }
      b.grass({ area: [40, 36], center: [0, -6], count: 4500, colorA: '#13251a', colorB: '#4c6a45', height: 0.5, yAt: (x, z) => (Math.hypot(x, z + 4.5) < 3.5 ? null : y(x, z)) });
      b.particles('fireflies', { center: [0, 0, -8], box: [30, 4, 24], count: 60 });
    },
  },

  // ===================== CEMITÉRIO =====================
  graveyard: {
    name: 'Cemitério',
    light: { sky: '#7a7fd8', ground: '#140e18', hemi: 0.55, sun: '#a9b6ff', sunI: 1.5, sunDir: [-0.6, 0.55, -0.6], exposure: 1.2, env: 0.25 },
    fog: { color: '#2a2440', density: 0.03 },
    grade: { tint: '#e6e0ff', saturation: 1.1, vignette: 0.55, bloom: 0.9, bloomThreshold: 0.6 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#0a0716', horizon: '#3b2c5e', bottom: '#0d0a14', stars: 500 });
      b.moon([-60, 80, -170], '#e8eaff', 20);
      const y = bowl(b, { grassA: '#2a2a26', grassB: '#4a4a3a', dirt: '#3d3329', dark: '#141412' });
      stdAnchors(b);
      b.place(HW + 'crypt.gltf', { x: 0, z: -26, s: 1.4 });
      b.place(HW + 'arch_gate.gltf', { x: 0, z: -12.5, s: 1.3 });
      for (const x of [-4.6, -8.6, -12.6]) b.place(HW + 'fence.gltf', { x, z: -12.5, s: 1.0 });
      for (const x of [4.6, 8.6, 12.6]) b.place(HW + 'fence_broken.gltf', { x, z: -12.5, s: 1.0 });
      const GR = [HW + 'grave_A.gltf', HW + 'grave_B.gltf', HW + 'gravestone.gltf', HW + 'gravemarker_A.gltf', HW + 'gravemarker_B.gltf', HW + 'grave_A_destroyed.gltf'];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
        const x = -12 + c * 4.8 + b.r(-0.4, 0.4), z = -16 - r * 4;
        if (Math.abs(x) < 3) continue;
        b.place(b.pick(GR), { x, z, y: y(x, z), s: 1, ry: b.r(-0.2, 0.2) });
      }
      for (const [x, z] of [[-5, -6], [6, -4], [-8, -2]]) b.place(b.pick(GR), { x, z, y: y(x, z), s: 1, ry: b.r(-0.4, 0.4) });
      b.place(HW + 'tree_dead_large_decorated.gltf', { x: -7.5, z: 1, s: 1.7, ry: 0.8 });
      b.place(HW + 'tree_dead_large.gltf', { x: 8, z: -8, s: 1.8, ry: 2 });
      b.scatter([HW + 'tree_dead_large.gltf', HW + 'tree_dead_medium.gltf', HW + 'tree_pine_orange_large.gltf'], { n: 22, cx: 0, cz: -12, rMin: 20, rMax: 42, s: [1.3, 2] });
      for (const [x, z] of [[-3.2, -12.5], [3.2, -12.5]]) { b.place(HW + 'post_lantern.gltf', { x, z: z + 0.6, s: 1.1 }); b.glow(x, 3.2, z + 0.3, { color: '#ffb35a', size: 2, intensity: 5 }); }
      for (const [x, z] of [[-2.5, -3], [4, -9], [-9, -14]]) { b.place(HW + 'pumpkin_orange_jackolantern.gltf', { x, z, y: y(x, z), s: 0.8, ry: b.r(-1, 1), emissive: '#ff7a1a', emissiveI: 0.3 }); b.glow(x, y(x, z) + 0.6, z, { color: '#ff8a2a', size: 1.8, light: false }); }
      b.place(HW + 'shrine_candles.gltf', { x: 5, z: -2.5, s: 1.1, ry: -0.5 }); b.glow(5, 1.6, -2.5, { color: '#ffcf7a', size: 1.6, light: false });
      b.place(HW + 'bench_decorated.gltf', { x: -5.5, z: -4.5, s: 1, ry: 0.6 });
      b.grass({ area: [50, 40], center: [0, -10], count: 4500, colorA: '#1d1f18', colorB: '#4f5238', height: 0.5, yAt: (x, z) => (Math.min(distToPolyline(x, z, P_LEFT), distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT)) < 1.2 ? null : y(x, z)) });
      b.particles('dust', { center: [0, 0, -10], box: [26, 3, 24], count: 80 });
      b.particles('fireflies', { center: [0, 0, -14], box: [26, 4, 20], count: 30 });
    },
  },

  // ===================== MANSÃO =====================
  mansion: {
    name: 'Mansão',
    light: { sky: '#ffcf9a', ground: '#1a1210', hemi: 0.4, sun: '#b8c8ff', sunI: 1.3, sunDir: [-0.5, 0.8, 0.4], exposure: 1.05, env: 0.25 },
    fog: { color: '#1a1214', density: 0.03 },
    grade: { tint: '#ffe8d4', saturation: 1.1, vignette: 0.55, bloom: 0.45, bloomThreshold: 0.9 },
    shots: { ...STD_SHOTS, main: { pos: [1, 5, 12.5], look: [0, 2, -10] } },
    async build(b) {
      b.sky({ top: '#0d0a0c', horizon: '#1d1416', bottom: '#0d0a0c' });
      room(b, { floor: D + 'floor_wood_large_dark.gltf.glb', w: 22, d: 30, z0: 10, wall: D + 'wall.gltf.glb', windowWall: D + 'wall_window_closed.gltf.glb', tint: '#b49a8a' });
      stdAnchors(b);
      b.place(FU + 'rug_rectangle_A.gltf', { x: 0, z: -6, s: 2, tint: '#5a2a3a' });
      for (const [x, z, r] of [[-10.4, -4, Math.PI / 2], [-10.4, -12, Math.PI / 2], [10.4, -6, -Math.PI / 2], [10.4, -14, -Math.PI / 2]]) b.place(FU + 'shelf_B_large_decorated.gltf', { x, z, s: 2.4, sy: 3.6, ry: r });
      for (const [x, y, r] of [[-4, 3, 0], [0, 3.4, 0], [4, 3, 0]]) b.place(FU + b.pick(['pictureframe_large_A', 'pictureframe_large_B']) + '.gltf', { x, z: -19.3, y, s: 1.6, ry: r });
      b.place(FU + 'couch_pillows.gltf', { x: -4, z: -12, s: 1.1, ry: 0.4, tint: '#7a2a3a' });
      b.place(FU + 'armchair.gltf', { x: 4.6, z: -11, s: 1.1, ry: -0.6, tint: '#5a2a4a' });
      b.place(FU + 'table_low.gltf', { x: 0, z: -12, s: 1.2 });
      b.place(FU + 'cabinet_medium_decorated.gltf', { x: 6.5, z: -18.6, s: 1.2 });
      b.place(D + 'candle_triple.gltf.glb', { x: 0, z: -12, y: 0.6, s: 1 });
      for (const [x, z] of [[-6.8, -18.5], [7.2, -4], [-7, -3]]) { b.place(FU + 'lamp_standing.gltf', { x, z, s: 1.1 }); b.glow(x, 2.6, z, { color: '#ffcf8a', size: 2.4, intensity: 6, distance: 10 }); }
      b.glow(0, 1.1, -12, { color: '#ffb35a', size: 1.4, intensity: 3, distance: 6 });
      b.place(FU + 'book_set.gltf', { x: -2.5, z: -5, s: 1.2, ry: 0.5 });
      b.place(D + 'stairs_wood_decorated.gltf.glb', { x: -7.5, z: -17, s: 1, ry: Math.PI / 2 });
      b.shafts([{ x: -2, z: -17, ry: 0.1, w: 3, h: 14, tilt: 0.5 }, { x: 3, z: -17, ry: -0.1, w: 2.5, h: 14, tilt: 0.5 }], '#b8c8ff', 0.1);
      b.particles('dust', { center: [0, 0, -12], box: [16, 7, 14], count: 50 });
    },
  },

  // ===================== PRAIA / ILHA =====================
  beach: {
    name: 'Ilha',
    light: { sky: '#bfefff', ground: '#4a4030', hemi: 1.05, sun: '#fff0cf', sunI: 3.2, sunDir: [-0.4, 0.7, -0.6], exposure: 1.05 },
    fog: { color: '#bfe4ee', density: 0.008 },
    grade: { tint: '#fff8ea', saturation: 1.25, vignette: 0.3, bloom: 0.45 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#2f8ce0', horizon: '#e8fbff', bottom: '#2f8ce0', sunDir: [-0.4, 0.5, -0.75] });
      const height = (x, z) => {
        const shore = -0.6 + Math.max(0, -x - 6) * -0.06;
        let yv = 0.2 + (noise2(x * 0.08, z * 0.08) - 0.5) * 1.2;
        if (x < -6) yv = shore + (noise2(x * 0.1, z * 0.1) - 0.5) * 0.4;
        if (x > 12) yv += Math.pow((x - 12) / 10, 2) * 6;
        if (z < -28) yv += Math.pow((-z - 28) / 12, 2) * 8;
        const pd = Math.min(distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT));
        if (pd < 2.5) yv = Math.min(yv, 0.2 + (yv - 0.2) * pd / 2.5);
        return yv;
      };
      const paint = (x, z, yv) => {
        if (yv < -0.2) return mixHex('#c9b27a', '#a99460', noise2(x, z));
        const g = Math.min(1, Math.max(0, (x + 2) / 8 + noise2(x * 0.2, z * 0.2) * 0.6 - 0.2));
        return mixHex('#e8d39a', '#4f8f35', g).lerp(mixHex('#2f5a22', '#2f5a22', 0), Math.min(0.5, Math.max(0, yv - 2) / 8));
      };
      const y = b.terrain({ height, paint });
      b.anchor('left', -6, -12); b.anchor('center', 0, -17); b.anchor('right', 5, -11.5);
      b.water({ size: [300, 300], pos: [-160, -0.35, -40], deep: '#0e6f8f', shallow: '#3fd0d8', opacity: 0.9 });
      // destroços do naufrágio
      b.place(H + 'crate_long_A.gltf', { x: -5, z: -3, y: y(-5, -3), s: 5, ry: 0.7 });
      b.place(H + 'barrel.gltf', { x: -3.5, z: -6, y: y(-3.5, -6), s: 5, rz: 1.3 });
      b.place(H + 'crate_B_big.gltf', { x: -7.5, z: -9, y: y(-7.5, -9) - 0.3, s: 5, ry: 0.4, rx: 0.3 });
      b.place(RS + 'crate.gltf', { x: 3.5, z: -4.5, y: y(3.5, -4.5), s: 0.9, ry: 0.5 });
      b.place(H + 'tent.gltf', { x: 6, z: -10, y: y(6, -10), s: 8, ry: -0.6 });
      b.place(H + 'resource_lumber.gltf', { x: 2.6, z: -8, y: y(2.6, -8), s: 2 });
      // vegetação tropical (árvores + plantas)
      b.scatter([...TREES, ...SINGLE], { n: 30, cx: 14, cz: -14, rMin: 6, rMax: 30, s: [5, 8], arc: [0, 3.14], avoid: [{ x: 5, z: -11, r: 4 }] });
      b.scatter([H + 'waterplant_A.gltf', H + 'waterplant_B.gltf', H + 'waterplant_C.gltf'], { n: 30, cx: 6, cz: -8, rMin: 2, rMax: 16, s: [4, 6], avoid: [{ x: 0, z: -4, r: 2.5 }] });
      b.scatter(MOUNT, { n: 6, cx: 10, cz: -40, rMin: 20, rMax: 40, s: [14, 20], arc: [-1.5, 1.5] });
      b.scatter(ROCKS, { n: 16, cx: -6, cz: -8, rMin: 2, rMax: 16, s: [3, 6] });
      b.grass({ area: [30, 40], center: [12, -10], count: 4500, colorA: '#3d7a25', colorB: '#b5e05a', height: 0.6, yAt: (x, z) => { const v = y(x, z); return v < 0.1 || x < 1 || Math.min(distToPolyline(x, z, P_CENTER), distToPolyline(x, z, P_RIGHT)) < 1.5 ? null : v; } });
      for (const c of [[-40, 28, -70], [20, 32, -90], [-10, 30, -120]]) b.place(H + 'cloud_big.gltf', { x: c[0], y: c[1], z: c[2], s: 7, dynamic: true, shadow: false, onLoad: (m) => drift(b, m) });
      b.particles('dust', { center: [0, 0, -8], box: [24, 6, 20], count: 40 });
    },
  },

  // ===================== BASE ESPACIAL =====================
  space_base: {
    name: 'Base Espacial',
    light: { sky: '#d9c0ff', ground: '#5a3a3a', hemi: 1.0, sun: '#fff0dd', sunI: 2.8, sunDir: [0.6, 0.45, -0.6], exposure: 1.05, env: 0.4 },
    fog: { color: '#5a3a6a', density: 0.012 },
    grade: { tint: '#fff0ff', saturation: 1.25, vignette: 0.4, bloom: 0.8, bloomThreshold: 0.65 },
    shots: STD_SHOTS,
    async build(b) {
      b.sky({ top: '#140a2e', horizon: '#ff9f7a', bottom: '#3a1f2a', sunDir: [0.6, 0.25, -0.75], sunColor: '#ffd0a0', sunSize: 0.05, stars: 500 });
      b.moon([-90, 90, -170], '#ffb3e6', 26); b.moon([-40, 60, -190], '#9fe8ff', 10);
      const y = bowl(b, { grassA: '#c98a5c', grassB: '#efc08e', dirt: '#8a5a48', dark: '#a0604a', rimH: 14 });
      stdAnchors(b);
      b.place(SP + 'basemodule_A.gltf', { x: -9, z: -8, s: 4.5, ry: 0.5 });
      b.place(SP + 'basemodule_C.gltf', { x: 10, z: -9, s: 4.5, ry: -0.5 });
      b.place(SP + 'basemodule_garage.gltf', { x: -12, z: -20, s: 4.5, ry: 0.3 });
      b.place(SP + 'basemodule_E.gltf', { x: 12, z: -21, s: 4.5, ry: -0.3 });
      b.place(SP + 'structure_tall.gltf', { x: 0, z: -30, s: 6 });
      b.place(SP + 'landingpad_large.gltf', { x: 0, z: -18, s: 4 });
      b.place(SP + 'lander_A.gltf', { x: 0, z: -18, y: 2, s: 4.5, ry: 0.4 });
      b.place(SP + 'windturbine_tall.gltf', { x: -20, z: -30, s: 5, onLoad: (m) => spinBlades(b, m, 'y') });
      b.place(SP + 'windturbine_tall.gltf', { x: 22, z: -28, s: 5 });
      for (const [x, z] of [[-5, -4], [5.5, -5], [-6, -14], [6.5, -15]]) b.place(SP + b.pick(['cargo_A', 'cargo_B_stacked', 'containers_A', 'containers_C']) + '.gltf', { x, z, s: 3.6, ry: b.r(0, 6) });
      for (const [x, z] of [[-15, -2], [15, -2], [-18, -10], [18, -12]]) b.place(SP + 'solarpanel.gltf', { x, z, s: 5, ry: 0.6 });
      b.place(SP + 'spacetruck.gltf', { x: 4, z: -11, s: 5, ry: -0.8 });
      b.place(SP + 'drill_structure.gltf', { x: -2, z: -40, s: 6 });
      b.scatter([SP + 'rock_A.gltf', SP + 'rock_B.gltf', SP + 'rocks_A.gltf', SP + 'rocks_B.gltf'], { n: 30, cx: 0, cz: -10, rMin: 4, rMax: 38, s: [3, 6], avoid: [{ x: 0, z: -6, r: 3 }, { x: 0, z: -18, r: 6 }] });
      b.scatter([SP + 'terrain_tall.gltf', SP + 'terrain_low_curved.gltf'], { n: 14, cx: 0, cz: -10, rMin: 42, rMax: 70, s: [10, 18], arc: [-2.4, 2.4] });
      for (const [x, z, c] of [[-3.2, -2, '#5ad1ff'], [3.2, -2, '#5ad1ff'], [0, -14, '#ff5ab8']]) { b.place(SP + 'lights.gltf', { x, z, s: 3 }); b.glow(x, 1.2, z, { color: c, size: 1.6, intensity: 3, distance: 7 }); }
      b.particles('dust', { center: [0, 0, -10], box: [30, 6, 26], count: 70 });
      b.particles('magic', { center: [0, 0, -14], box: [30, 10, 26], count: 40 });
    },
  },

  // ===================== CIDADE À NOITE (mistério) =====================
  city_night: {
    name: 'Cidade à Noite',
    light: { sky: '#5a7bd0', ground: '#100c14', hemi: 0.55, sun: '#9fb6ff', sunI: 1.1, sunDir: [-0.4, 0.8, -0.3], exposure: 1.05, env: 0.3 },
    fog: { color: '#151a2e', density: 0.03 },
    grade: { tint: '#e6ecff', saturation: 1.15, vignette: 0.5, bloom: 0.55, bloomThreshold: 0.85 },
    shots: { ...STD_SHOTS, main: { pos: [1, 5, 14], look: [0, 2.6, -10] } },
    async build(b) {
      b.sky({ top: '#05070f', horizon: '#1e2448', bottom: '#05070f', stars: 200 });
      b.ground('#1a1a22', 300, -0.05);
      stdAnchors(b);
      for (let z = 6; z >= -42; z -= 14) b.place(CT + 'road_straight.gltf', { x: 0, z, s: 7, ry: Math.PI / 2 });
      b.place(CT + 'road_junction.gltf', { x: 0, z: -14, s: 7 });
      for (const x of [-14, 14]) b.place(CT + 'road_straight.gltf', { x, z: -14, s: 7 });
      const BL = ['building_A', 'building_B', 'building_C', 'building_D', 'building_E', 'building_F', 'building_G', 'building_H'];
      for (let i = 0; i < 5; i++) { b.place(CT + BL[i % 8] + '.gltf', { x: -14.5, z: 2 - i * 14 + (i > 1 ? 0 : 0), s: 7, ry: Math.PI / 2 }); b.place(CT + BL[(i + 3) % 8] + '.gltf', { x: 14.5, z: 2 - i * 14, s: 7, ry: -Math.PI / 2 }); }
      for (const [x, z] of [[-6.5, -2], [6.5, -6], [-6.5, -22], [6.5, -26]]) { b.place(CT + 'streetlight.gltf', { x, z, s: 7, ry: x < 0 ? Math.PI / 2 : -Math.PI / 2 }); b.glow(x + (x < 0 ? 1.3 : -1.3), 6.4, z, { color: '#ffd38a', size: 3, intensity: 9, distance: 14 }); }
      b.place(CT + 'car_police.gltf', { x: -3.2, z: -8, s: 5.5, ry: 0.15 });
      b.glow(-3.2, 2.2, -8, { color: '#4a7bff', size: 2, intensity: 4, distance: 8 });
      b.place(CT + 'car_sedan.gltf', { x: 3.6, z: -18, s: 5.5, ry: Math.PI });
      b.place(CT + 'car_taxi.gltf', { x: -3.4, z: -30, s: 5.5 });
      b.place(CT + 'dumpster.gltf', { x: 8, z: -2, s: 6, ry: -0.3 }); b.place(CT + 'trash_A.gltf', { x: 7, z: 0.5, s: 6 });
      b.place(CT + 'firehydrant.gltf', { x: -6.5, z: -5, s: 6 }); b.place(CT + 'bench.gltf', { x: 7, z: -11, s: 6, ry: -Math.PI / 2 });
      b.place(CT + 'trafficlight_A.gltf', { x: 6.5, z: -12.5, s: 7, ry: -Math.PI / 2 });
      b.particles('rain', { center: [0, 0, -12], box: [24, 14, 22], count: 350 });
    },
  },

  // ===================== RUÍNAS (pós-apocalíptico) =====================
  ruins: {
    name: 'Ruínas',
    light: { sky: '#ffb070', ground: '#2a1e14', hemi: 0.8, sun: '#ff9a50', sunI: 2.6, sunDir: [0.6, 0.3, -0.7], exposure: 1.05, env: 0.3 },
    fog: { color: '#8a6a50', density: 0.02 },
    grade: { tint: '#ffe6cc', saturation: 0.85, vignette: 0.5, bloom: 0.55 },
    shots: { ...STD_SHOTS, main: { pos: [1, 5, 14], look: [0, 2.6, -10] } },
    async build(b) {
      b.sky({ top: '#4a3a40', horizon: '#ff9a50', bottom: '#3a2a20', sunDir: [0.6, 0.2, -0.75], sunColor: '#ffb070', sunSize: 0.06 });
      b.ground('#5a4a3a', 300, -0.05);
      stdAnchors(b);
      for (let z = 6; z >= -42; z -= 14) b.place(CT + 'road_straight.gltf', { x: 0, z, s: 7, ry: Math.PI / 2, tint: '#9a8a7a' });
      const BL = ['building_A', 'building_C', 'building_E', 'building_G', 'building_H'];
      for (let i = 0; i < 5; i++) {
        b.place(CT + BL[i % 5] + '.gltf', { x: -15, z: 2 - i * 14, s: 7, ry: Math.PI / 2, rz: b.r(-0.05, 0.05), tint: '#8f8478' });
        b.place(CT + BL[(i + 2) % 5] + '.gltf', { x: 15, z: 2 - i * 14, s: 7, sy: b.r(0.5, 1), ry: -Math.PI / 2, rx: b.r(-0.04, 0.04), tint: '#8f8478' });
      }
      b.place(CT + 'car_sedan.gltf', { x: -3, z: -7, s: 5.5, ry: 0.9, rz: 0.15, tint: '#7a5a4a' });
      b.place(CT + 'car_hatchback.gltf', { x: 4, z: -15, s: 5.5, ry: -2.2, tint: '#6a6a5a' });
      b.place(CT + 'car_stationwagon.gltf', { x: -2.5, z: -26, s: 5.5, rz: Math.PI, y: 1.9, tint: '#5a5040' });
      b.place(CT + 'watertower.gltf', { x: 22, z: -36, s: 9, rz: 0.2 });
      for (const [x, z] of [[-6, -3], [6, -9], [-5.5, -18], [7, -22]]) b.place(D + b.pick(['rubble_large.gltf.glb', 'rubble_half.gltf.glb']), { x, z, s: b.r(1, 1.6), ry: b.r(0, 6), tint: '#8a8070' });
      b.place(CT + 'dumpster.gltf', { x: 7.5, z: -3, s: 6, rz: 0.4, tint: '#5a6a4a' });
      for (const [x, z] of [[-7, -12], [7.5, -28]]) { b.place(D + 'barrel_large.gltf.glb', { x, z, s: 0.9 }); b.glow(x, 2.2, z, { color: '#ff7a2a', size: 2.6, intensity: 6, distance: 10 }); b.particles('embers', { center: [x, 1.6, z], box: [1, 5, 1], count: 25 }); }
      b.scatter([HW + 'tree_dead_medium.gltf', HW + 'tree_dead_large.gltf'], { n: 8, cx: 0, cz: -12, rMin: 6, rMax: 26, s: [1, 1.5], avoid: [{ x: 0, z: -12, r: 5 }] });
      b.particles('ash', { center: [0, 0, -10], box: [30, 16, 30] });
      b.particles('dust', { center: [0, 0, -10], box: [24, 6, 20], count: 60 });
    },
  },

  // ===================== COZINHA (comédia) =====================
  kitchen: {
    name: 'Cozinha do Caos',
    light: { sky: '#fff1d8', ground: '#3a2a20', hemi: 0.75, sun: '#fff4e0', sunI: 1.8, sunDir: [0.3, 0.9, 0.5], exposure: 0.92, env: 0.35 },
    fog: { color: '#3a2a24', density: 0.012 },
    grade: { tint: '#fff6ea', saturation: 1.25, vignette: 0.38, bloom: 0.25, bloomThreshold: 0.95 },
    shots: { ...STD_SHOTS, main: { pos: [1, 5.5, 13], look: [0, 1.8, -9] } },
    async build(b) {
      b.sky({ top: '#2a1e18', horizon: '#3a2a20', bottom: '#2a1e18' });
      room(b, { floor: RS + 'floor_kitchen.gltf', w: 20, d: 28, z0: 10, wall: RS + 'wall.gltf', windowWall: RS + 'wall_window_open.gltf', ft: 4, fy: -0.5 });
      stdAnchors(b);
      for (let i = 0; i < 4; i++) b.place(RS + ['kitchencounter_straight_A_decorated', 'stove_multi_decorated', 'kitchencounter_sink_backsplash', 'kitchencounter_straight_B_backsplash'][i] + '.gltf', { x: -6 + i * 2.2 * 1.25, z: -17, s: 1.25 });
      b.place(RS + 'fridge_A_decorated.gltf', { x: 7, z: -17, s: 1.25 });
      b.place(RS + 'extractorhood.gltf', { x: -3.25, z: -17.6, y: 3.6, s: 1.25 });
      b.place(RS + 'kitchentable_A_large_decorated.gltf', { x: 0, z: -8, s: 1.2 });
      b.place(RS + 'table_round_A_decorated.gltf', { x: -7, z: -4, s: 1 }); b.place(RS + 'chair_A.gltf', { x: -5, z: -4.5, s: 1, ry: -1.2 });
      for (const [x, z, m] of [[5.5, -3, 'crate_tomatoes'], [7, -6, 'crate_carrots'], [-7.5, -11, 'crate_cheese'], [6.5, -11, 'crate_buns']]) b.place(RS + m + '.gltf', { x, z, s: 1, ry: b.r(0, 6) });
      b.place(RS + 'pot_A_stew.gltf', { x: -3.3, z: -17, y: 1.75, s: 1.25 });
      b.glow(-3.3, 2.4, -17, { color: '#ff9a3c', size: 2, intensity: 4, distance: 8 });
      b.particles('dust', { center: [-3.3, 2.2, -17], box: [1.5, 5, 1.5], count: 30 });
      for (let i = 0; i < 10; i++) b.place(RS + b.pick(['food_ingredient_tomato', 'food_ingredient_carrot', 'food_ingredient_cheese', 'food_ingredient_bun', 'food_burger', 'food_ingredient_onion']) + '.gltf', { x: b.r(-7, 7), z: b.r(-15, -1), s: 1.4, ry: b.r(0, 6) });
      b.place(RS + 'menu.gltf', { x: 0, z: -8, y: 1.5, s: 1 });
      for (const [x, z] of [[-6, -6], [6, -14]]) b.glow(x, 6, z, { color: '#fff1d0', size: 1.5, intensity: 5, distance: 14, flicker: false });
      b.particles('magic', { center: [0, 0, -12], box: [14, 6, 12], count: 20 });
    },
  },

  // ===================== MASMORRA =====================
  dungeon: {
    name: 'Masmorra',
    light: { sky: '#ffb070', ground: '#100c0c', hemi: 0.4, sun: '#8090b0', sunI: 1.0, sunDir: [0.2, 1, 0.5], exposure: 1.1, env: 0.2 },
    fog: { color: '#0e0a0c', density: 0.045 },
    grade: { tint: '#ffe8d0', saturation: 1.15, vignette: 0.6, bloom: 0.5, bloomThreshold: 0.88 },
    shots: { ...STD_SHOTS, main: { pos: [1, 4.6, 12], look: [0, 1.8, -10] } },
    async build(b) {
      b.sky({ top: '#080606', horizon: '#120c0a', bottom: '#080606' });
      room(b, { floor: D + 'floor_tile_small_weeds_A.gltf.glb', alt: [D + 'floor_tile_small_broken_A.gltf.glb', D + 'floor_tile_small.gltf.glb', D + 'floor_tile_small_decorated.gltf.glb'], ft: 2, w: 18, d: 30, z0: 10, wall: D + 'wall_cracked.gltf.glb', windowWall: D + 'wall_gated.gltf.glb' });
      stdAnchors(b);
      for (const x of [-5.5, 5.5]) for (const z of [-3, -10, -17]) b.place(D + 'pillar.gltf.glb', { x, z, s: 1.1 });
      for (const [x, z] of [[-5.5, -6.5], [5.5, -6.5], [-5.5, -13.5], [5.5, -13.5]]) { b.place(D + 'torch_lit.gltf.glb', { x, z, y: 0.4, s: 1.4 }); b.glow(x, 2.2, z, { color: '#ff8a2a', size: 2.4, intensity: 8, distance: 12 }); }
      b.place(D + 'floor_tile_big_grate.gltf.glb', { x: 0, z: -9, s: 1 });
      b.place(D + 'barrel_large_decorated.gltf.glb', { x: -7.5, z: -2, s: 0.9 }); b.place(D + 'barrel_small_stack.gltf.glb', { x: 7.5, z: -4, s: 1 });
      b.place(D + 'crates_stacked.gltf.glb', { x: 7.6, z: -15, s: 1, ry: 0.4 });
      b.place(D + 'keyring_hanging.gltf.glb', { x: -8.6, z: -12, y: 2.4, s: 1.2, ry: Math.PI / 2 });
      b.place(D + 'sword_shield_broken.gltf.glb', { x: -7.5, z: -15, s: 1, ry: 0.6 });
      b.place(HW + 'skull.gltf', { x: 2.5, z: -6, s: 1, ry: 0.4 }); b.place(HW + 'bone_A.gltf', { x: 3.3, z: -5.5, s: 1, ry: 1 }); b.place(HW + 'ribcage.gltf', { x: -3, z: -14, s: 1 });
      b.place(D + 'chest.glb', { x: 0, z: -17.5, s: 1 });
      b.place(D + 'candle_melted.gltf.glb', { x: -1.4, z: -17.5, s: 1 }); b.glow(-1.4, 0.8, -17.5, { color: '#ffcf7a', size: 1.2, light: false });
      b.particles('dust', { center: [0, 0, -12], box: [12, 7, 14], count: 45 });
      b.particles('spores', { center: [0, 0, -8], box: [14, 4, 20], count: 30 });
    },
  },
};

// ---------- auxiliares dos cenários ----------
/** Sala com piso e três paredes (frente aberta para a câmera). */
function room(b, { floor, alt, w = 20, d = 28, z0 = 10, wall, windowWall, ft = 4, tint, fy = 0 }) {
  const nx = Math.ceil(w / ft), nz = Math.ceil(d / ft);
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const x = -w / 2 + ft / 2 + i * ft, z = z0 - ft / 2 - k * ft;
    b.place(alt && b.rand() < 0.45 ? b.pick(alt) : floor, { x, z, y: fy, s: 1, tint });
  }
  const back = z0 - d;
  for (let i = 0; i < w / 4; i++) { const x = -w / 2 + 2 + i * 4; b.place(i % 2 === 1 && windowWall ? windowWall : wall, { x, z: back, s: 1, tint }); b.place(wall, { x, z: back, y: 4, s: 1, tint }); }
  for (let k = 0; k < d / 4; k++) {
    const z = back + 2 + k * 4;
    for (const side of [-1, 1]) { b.place(wall, { x: side * w / 2, z, s: 1, ry: Math.PI / 2, tint }); b.place(wall, { x: side * w / 2, z, y: 4, s: 1, ry: Math.PI / 2, tint }); }
  }
}

async function caveBuild(b, { crystal, crystal2, rock, alien }) {
  b.sky({ top: '#05060a', horizon: '#0a0c14', bottom: '#05060a' });
  const height = (x, z) => {
    let yv = (noise2(x * 0.15, z * 0.15) - 0.5) * 0.6;
    const side = Math.max(0, Math.abs(x) - 7);
    yv += side * side * 0.35;
    if (z < -22) yv += Math.pow((-z - 22) / 4, 2) * 2;
    return yv;
  };
  const y = b.terrain({ height, paint: (x, z, v) => mixHex(alien ? '#3a2a4a' : '#3a3640', alien ? '#5a3a6a' : '#5a5560', noise2(x * 0.3, z * 0.3)).lerp(mixHex(rock, rock, 0), Math.min(1, v / 8)) });
  stdAnchors(b);
  // paredes e teto de rocha
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1, z = 2 - Math.floor(i / 2) * 4.5;
    b.place(b.pick(MOUNT_BARE), { x: side * b.r(12, 14), z, y: -1.5, s: b.r(6, 8), ry: b.r(0, 6), tint: rock });
  }
  for (let i = 0; i < 6; i++) b.place(b.pick(MOUNT_BARE), { x: -12 + i * 5, z: -30, y: -1, s: b.r(7, 9), ry: b.r(0, 6), tint: rock });
  for (let i = 0; i < 6; i++) b.place(b.pick(MOUNT_BARE), { x: b.r(-9, 9), z: b.r(-26, -6), y: 14, s: b.r(6, 8), rx: Math.PI, ry: b.r(0, 6), tint: rock, shadow: false });
  b.scatter(ROCKS, { n: 26, cx: 0, cz: -10, rMin: 3, rMax: 14, s: [3, 6], avoid: [{ x: 0, z: -6, r: 3 }, { x: -3.5, z: -10, r: 2 }, { x: 3.5, z: -10, r: 2 }] });
  // lago subterrâneo
  b.water({ size: [12, 8], pos: [5, y(5, -17) + 0.25, -17], deep: alien ? '#3a0f5a' : '#0d3a5c', shallow: alien ? '#b04aff' : '#2fb8e0', opacity: 0.8 });
  // cristais = rochas brilhantes + luz
  const CR = [[-6, -8, crystal], [6.5, -10, crystal2], [-4, -18, crystal2], [3, -21, crystal], [-8, -3, crystal], [8, -2, crystal2]];
  for (const [x, z, c] of CR) {
    b.place(H + 'rock_single_E.gltf', { x, z, y: y(x, z), s: b.r(4, 6), ry: b.r(0, 6), emissive: c, emissiveI: 0.9, tint: c });
    b.glow(x, y(x, z) + 0.8, z, { color: c, size: 3.2, intensity: 6, distance: 10, flicker: false });
  }
  b.place(D + 'chest_gold.glb', { x: -1.5, z: -19, y: y(-1.5, -19), s: 1, ry: 0.4 });
  b.place(D + 'coin_stack_large.gltf.glb', { x: 0.2, z: -19.5, y: y(0.2, -19.5), s: 1 });
  if (!alien) { b.place(D + 'torch_mounted.gltf.glb', { x: -3, z: 0, y: y(-3, 0) + 0.2, s: 1.3, ry: 0.5 }); b.glow(-3, y(-3, 0) + 2.3, 0, { color: '#ff9a3c', size: 2, intensity: 5 }); }
  b.particles('spores', { center: [0, 0, -10], box: [18, 8, 24], count: 70 });
  b.particles('dust', { center: [0, 0, -10], box: [16, 6, 20], count: 50 });
}

function spinBlades(b, m, axis = 'z') {
  // gira a parte superior (pás) do moinho/turbina se existir um nó separado
  let blades = null;
  m.traverse((o) => { if (!blades && o !== m && /blade|wing|rotor|fan|propel/i.test(o.name)) blades = o; });
  if (blades) b.updatables.push({ update: (t, dt) => { blades.rotation[axis] += (dt || 0.016) * 0.8; } });
}
function drift(b, m) { const x0 = m.position.x, ph = b.rand() * 10; b.updatables.push({ update: (t) => { m.position.x = x0 + Math.sin(t * 0.03 + ph) * 12; } }); }
