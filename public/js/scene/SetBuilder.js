// SetBuilder.js — ferramentas para montar cenários com modelos KayKit
import * as THREE from 'three';
import { Assets } from './Assets.js';
import { ParticleField } from './Particles.js';
import { makeSky, makeLightShafts, makeGrass, makeWater, makeGlow, makeMoon } from './Atmosphere.js';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

export class SetBuilder {
  constructor(world, renderer, seed, def) {
    this.world = world; this.R = renderer; this.def = def;
    this.rand = rng(seed * 9973 + 17);
    this.staticGroup = new THREE.Group(); world.add(this.staticGroup);
    this.dynamic = new THREE.Group(); world.add(this.dynamic);
    this.updatables = [];
    this.anchors = { stage: { x: 0, z: 0 }, paths: {} };
    this.pending = [];
    this.lights = 0;
  }
  r(a = 0, b = 1) { return a + this.rand() * (b - a); }
  pick(arr) { return arr[Math.floor(this.rand() * arr.length)]; }

  /** Coloca um modelo. opts: x,y,z,ry,s (escala), sx/sy/sz, dynamic, shadow */
  place(path, o = {}) {
    const p = Assets.prop(path).then((m) => {
      m.position.set(o.x || 0, o.y || 0, o.z || 0);
      m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
      const s = o.s ?? 1; m.scale.set(o.sx ?? s, o.sy ?? s, o.sz ?? s);
      if (o.shadow === false) m.traverse((c) => { if (c.isMesh) c.castShadow = false; });
      if (o.tint) m.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.color = new THREE.Color(o.tint); } });
      if (o.emissive) m.traverse((c) => { if (c.isMesh) { c.material = c.material.clone(); c.material.emissive = new THREE.Color(o.emissive); c.material.emissiveIntensity = o.emissiveI ?? 1; } });
      (o.dynamic ? this.dynamic : this.staticGroup).add(m);
      if (o.onLoad) o.onLoad(m);
      return m;
    });
    this.pending.push(p);
    return p;
  }

  /** Grade hexagonal (pacote Medieval Hexagon). pick(q,r,x,z,dist) → caminho do modelo ou null */
  hexGrid({ radius = 6, scale = 4.5, pick, cx = 0, cz = 0, y = 0 }) {
    const size = 1.1547 * scale;
    const out = [];
    for (let q = -radius; q <= radius; q++) {
      for (let r = -radius; r <= radius; r++) {
        const s = -q - r; if (Math.abs(s) > radius) continue;
        const x = cx + size * Math.sqrt(3) * (q + r / 2), z = cz + size * 1.5 * r;
        const dist = Math.max(Math.abs(q), Math.abs(r), Math.abs(s));
        const m = pick(q, r, x, z, dist);
        if (!m) continue;
        const spec = typeof m === 'string' ? { path: m } : m;
        this.place(spec.path, { x, z, y: y + (spec.y || 0), s: scale, sy: spec.sy ? scale * spec.sy : scale, ry: spec.ry ?? (Math.floor(this.rand() * 6) * Math.PI / 3) });
        out.push({ x, z, dist });
      }
    }
    return out;
  }

  /** Espalha modelos numa área anelar evitando zonas livres. */
  scatter(paths, { n = 20, cx = 0, cz = 0, rMin = 8, rMax = 30, s = [1, 1.4], avoid = [], arc = null, y = 0, yJitter = 0, dynamic = false }) {
    let placed = 0, tries = 0;
    while (placed < n && tries < n * 20) {
      tries++;
      const a = arc ? this.r(arc[0], arc[1]) : this.r(0, Math.PI * 2);
      const d = this.r(rMin, rMax);
      const x = cx + Math.sin(a) * d, z = cz - Math.cos(a) * d;
      if (avoid.some((v) => (x - v.x) ** 2 + (z - v.z) ** 2 < v.r * v.r)) continue;
      if (!this.def.allowNearCam && z > 2 && Math.abs(x) < 16) continue; // não tapar a câmera
      const sc = Array.isArray(s) ? this.r(s[0], s[1]) : s;
      this.place(this.pick(paths), { x, z, y: (this.yAt ? this.yAt(x, z) - 0.1 : 0) + y + this.r(-yJitter, yJitter), s: sc, ry: this.r(0, Math.PI * 2), dynamic });
      placed++;
    }
  }

  sky(o) { const s = makeSky(o); this.world.add(s); this.updatables.push(s); return s; }
  moon(...a) { const m = makeMoon(...a); this.world.add(m); return m; }
  shafts(list, color, op) { const s = makeLightShafts(list, color, op); this.world.add(s); this.updatables.push(s); return s; }
  grass(o) {
    const q = this.R.Q.grass; if (!q) return null;
    const g = makeGrass({ ...o, count: Math.round((o.count || 4000) * q) });
    this.world.add(g); this.updatables.push(g); return g;
  }
  water(o) { const w = makeWater(o); this.world.add(w); this.updatables.push(w); return w; }
  particles(kind, o = {}) {
    const p = new ParticleField(kind, { ...o, scale: this.R.size ? this.R.size.h * this.R.size.pr / 1000 : 1 });
    this.world.add(p.points); this.updatables.push(p); return p;
  }
  /** Fonte de luz quente (tocha/lanterna/cristal) com halo; limita luzes reais por desempenho. */
  glow(x, y, z, { color = '#ffae4a', size = 2.2, light = true, intensity = 6, distance = 9, flicker = true } = {}) {
    const g = makeGlow(color, size, flicker); g.position.set(x, y, z);
    this.world.add(g); this.updatables.push(g);
    if (light && this.lights < 4) {
      this.lights++;
      const L = new THREE.PointLight(color, intensity, distance, 1.6); L.position.set(x, y, z);
      const base = intensity, ph = this.rand() * 9;
      this.world.add(L);
      if (flicker) this.updatables.push({ update: (t) => { L.intensity = base * (0.85 + 0.15 * Math.sin(t * 11 + ph) + 0.06 * Math.sin(t * 27 + ph)); } });
    }
    return g;
  }
  ground(color = '#3d5a2c', size = 400, y = -0.02) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(size, 48), new THREE.MeshLambertMaterial({ color }));
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; m.userData.noMerge = true;
    this.world.add(m); return m;
  }
  /** Trilha de terra suave (faixa com textura procedural) ligando pontos. */
  trail(points, { width = 2.2, color = '#8a6a44', y = 0.03 } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], y, p[1])));
    const N = 60, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, p = curve.getPoint(t), tan = curve.getTangent(t), n = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const w = width * (1 - 0.25 * t);
      pos.push(p.x + n.x * w / 2, y, p.z + n.z * w / 2, p.x - n.x * w / 2, y, p.z - n.z * w / 2);
      uv.push(0, t * 8, 1, t * 8);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: trailTexture(color), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true; m.userData.noMerge = true; m.renderOrder = 1;
    this.world.add(m);
    return m;
  }
  /** Terreno contínuo com relevo e cores por vértice. height(x,z) → y ; paint(x,z,y) → cor */
  terrain({ size = 220, seg = 160, height, paint, cx = 0, cz = -10 }) {
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
      const y = height(x, z);
      pos.setXYZ(i, x, y, z);
      c.set(paint(x, z, y)); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.receiveShadow = true; m.userData.noMerge = true;
    this.world.add(m);
    this.yAt = height;
    return height;
  }
  anchor(name, x, z) { this.anchors.paths[name] = { x, z }; }
  async done() { await Promise.all(this.pending); }
  finish() {}
}

const trailCache = new Map();
function trailTexture(color) {
  if (trailCache.has(color)) return trailCache.get(color);
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const base = new THREE.Color(color);
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
    const i = (y * 64 + x) * 4;
    const edge = Math.min(x, 63 - x) / 32;
    const n = Math.random() * 0.25 + Math.sin(y * 0.3 + x * 0.2) * 0.05;
    const k = 0.8 + n;
    img.data[i] = Math.min(255, base.r * 255 * k); img.data[i + 1] = Math.min(255, base.g * 255 * k); img.data[i + 2] = Math.min(255, base.b * 255 * k);
    img.data[i + 3] = Math.max(0, Math.min(255, (edge * 1.8 - 0.05 + Math.random() * 0.25) * 255));
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  trailCache.set(color, t); return t;
}

// ---- ruído e utilidades de terreno ----
function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function noise2(x, z) { return vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.12; }
export function distToPolyline(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    let t = L ? ((x - ax) * dx + (z - az) * dz) / L : 0; t = Math.max(0, Math.min(1, t));
    const ex = ax + dx * t - x, ez = az + dz * t - z;
    best = Math.min(best, Math.sqrt(ex * ex + ez * ez));
  }
  return best;
}
export function mixHex(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t))); }
