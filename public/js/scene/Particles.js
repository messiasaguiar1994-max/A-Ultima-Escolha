// Particles.js — partículas leves na GPU (vagalumes, poeira, brasas, chuva, neve, magia) e explosões de efeito
import * as THREE from 'three';

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.15)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

const VERT = /* glsl */`
  attribute float aSeed; attribute float aSize; attribute vec3 aColor;
  uniform float uTime; uniform float uScale; uniform vec3 uBox; uniform vec3 uCenter;
  uniform float uMode; uniform float uSpeed;
  varying vec3 vColor; varying float vAlpha;
  float hash(float n){ return fract(sin(n)*43758.5453); }
  void main(){
    vec3 p = position;
    float t = uTime*uSpeed + aSeed*100.0;
    if (uMode < 0.5) {            // flutuar (vagalumes / poeira / magia)
      p += vec3(sin(t*0.7+aSeed*6.0), sin(t*0.9+aSeed*3.0)*0.6, cos(t*0.6+aSeed*5.0)) * 0.9;
      vAlpha = 0.45 + 0.55*sin(t*2.3 + aSeed*20.0);
    } else if (uMode < 1.5) {     // subir (brasas / esporos / bolhas)
      float h = mod(p.y + t*1.2, uBox.y);
      p.y = h; p.x += sin(t+aSeed*9.0)*0.6;
      vAlpha = smoothstep(0.0, 0.2, h/uBox.y) * (1.0 - smoothstep(0.7, 1.0, h/uBox.y));
    } else {                      // cair (chuva / neve / cinzas / folhas)
      float h = uBox.y - mod(uBox.y - p.y + t*(uMode>2.5?9.0:1.4), uBox.y);
      p.y = h; p.x += sin(t*0.8+aSeed*7.0)*(uMode>2.5?0.05:0.8);
      vAlpha = 0.8;
    }
    p += uCenter - vec3(0.0, 0.0, 0.0);
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = aSize * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  uniform sampler2D uMap; uniform float uOpacity; uniform float uMode;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec2 uv = gl_PointCoord;
    if (uMode > 2.5) { uv.x = (uv.x-0.5)*6.0+0.5; }   // chuva: risco fino
    vec4 tex = texture2D(uMap, uv);
    float a = tex.a * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * (0.6 + tex.r*0.8), a);
  }`;

const PRESETS = {
  fireflies: { mode: 0, count: 70, colors: ['#ffe98a', '#c8ff7a', '#fff4b0'], size: [6, 12], speed: 0.6, blend: 'add' },
  dust: { mode: 0, count: 120, colors: ['#fff6e0', '#ffe2b0'], size: [2, 4], speed: 0.15, blend: 'add', opacity: 0.55 },
  magic: { mode: 0, count: 90, colors: ['#7ef9ff', '#b08cff', '#ffffff'], size: [4, 9], speed: 0.5, blend: 'add' },
  embers: { mode: 1, count: 80, colors: ['#ff9a3c', '#ffcf5a', '#ff5a1f'], size: [4, 8], speed: 0.6, blend: 'add' },
  spores: { mode: 1, count: 70, colors: ['#9dffcf', '#5ad1ff'], size: [3, 7], speed: 0.25, blend: 'add' },
  snow: { mode: 2, count: 260, colors: ['#ffffff', '#e8f2ff'], size: [3, 6], speed: 0.6, blend: 'normal' },
  ash: { mode: 2, count: 180, colors: ['#9b9590', '#d8cfc6', '#5b5550'], size: [2, 5], speed: 0.35, blend: 'normal', opacity: 0.8 },
  leaves: { mode: 2, count: 50, colors: ['#e0a43a', '#c9762a', '#9cbf3a'], size: [5, 9], speed: 0.3, blend: 'normal' },
  rain: { mode: 3, count: 400, colors: ['#8fa8d8', '#b8c8e8'], size: [5, 8], speed: 1.0, blend: 'add', opacity: 0.22 },
  stars: { mode: 0, count: 0 },
};

export class ParticleField {
  constructor(kind, { center = [0, 0, 0], box = [40, 14, 40], count, scale = 1 } = {}) {
    const P = PRESETS[kind] || PRESETS.dust;
    const n = count ?? P.count;
    const pos = new Float32Array(n * 3), seed = new Float32Array(n), size = new Float32Array(n), col = new Float32Array(n * 3);
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * box[0];
      pos[i * 3 + 1] = Math.random() * box[1];
      pos[i * 3 + 2] = (Math.random() - 0.5) * box[2];
      seed[i] = Math.random();
      size[i] = (P.size[0] + Math.random() * (P.size[1] - P.size[0])) * 0.9;
      c.set(P.colors[i % P.colors.length]);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: P.blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 }, uScale: { value: 60 * scale }, uBox: { value: new THREE.Vector3(...box) },
        uCenter: { value: new THREE.Vector3(...center) }, uMode: { value: P.mode }, uSpeed: { value: P.speed },
        uMap: { value: glowTexture() }, uOpacity: { value: P.opacity ?? 1 },
      },
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  update(t) { this.material.uniforms.uTime.value = t; }
  dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}

/** Explosões de efeito (moedas, cura, dano, item, magia). Partículas com física simples na CPU. */
export class BurstSystem {
  constructor(scene) {
    this.scene = scene;
    this.max = 600;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 3);
    this.col = new Float32Array(this.max * 3);
    this.size = new Float32Array(this.max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: glowTexture() }, uScale: { value: 60 } },
      vertexShader: `attribute vec3 aColor; attribute float aSize; uniform float uScale; varying vec3 vC; varying float vS;
        void main(){ vC=aColor; vS=aSize; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*uScale/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; varying float vS; void main(){ vec4 t=texture2D(uMap,gl_PointCoord); if(t.a<0.02||vS<=0.0) discard; gl_FragColor=vec4(vC*1.4,t.a); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    scene.add(this.points);
    this.parts = [];
  }
  setScale(s) { this.mat.uniforms.uScale.value = 60 * s; }
  emit(kind, origin, n = 60) {
    const K = {
      coins: { cols: ['#ffd34d', '#ffb31a', '#fff1a8'], spd: 5, up: 7, grav: 9, life: 1.6, size: 9 },
      heal: { cols: ['#6bff9a', '#c7ffd8', '#3be3ff'], spd: 1.2, up: 3.5, grav: -1, life: 2.0, size: 7 },
      energy: { cols: ['#5ad1ff', '#b7f0ff', '#ffffff'], spd: 1.5, up: 3, grav: -1.5, life: 1.8, size: 7 },
      damage: { cols: ['#ff3b3b', '#ff8a5a', '#ffd0c0'], spd: 6, up: 3, grav: 8, life: 0.9, size: 8 },
      item: { cols: ['#ffe27a', '#ffffff', '#ffc34a'], spd: 2.5, up: 6, grav: 2, life: 2.2, size: 10 },
      magic: { cols: ['#b08cff', '#7ef9ff', '#ffffff'], spd: 3.5, up: 4, grav: 0, life: 1.8, size: 9 },
      smoke: { cols: ['#8a8077', '#5b5550', '#b9b0a6'], spd: 1.5, up: 2.5, grav: -0.5, life: 2.2, size: 22 },
      fire: { cols: ['#ff7a1a', '#ffcf5a', '#ff3b10'], spd: 2, up: 5, grav: -2, life: 1.2, size: 12 },
      victory: { cols: ['#ffd34d', '#ff5ab8', '#5ad1ff', '#7dff6b', '#ffffff'], spd: 7, up: 10, grav: 7, life: 2.6, size: 10 },
    }[kind] || { cols: ['#ffffff'], spd: 3, up: 3, grav: 3, life: 1.5, size: 8 };
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= this.max) this.parts.shift();
      const a = Math.random() * Math.PI * 2, r = Math.random() * K.spd;
      c.set(K.cols[i % K.cols.length]);
      this.parts.push({
        x: origin.x + (Math.random() - 0.5) * 0.6, y: origin.y + Math.random() * 0.5, z: origin.z + (Math.random() - 0.5) * 0.6,
        vx: Math.cos(a) * r, vy: K.up * (0.5 + Math.random()), vz: Math.sin(a) * r,
        g: K.grav, life: K.life * (0.6 + Math.random() * 0.6), age: 0, s: K.size * 0.12 * (0.6 + Math.random() * 0.8), r: c.r, gg: c.g, b: c.b,
      });
    }
  }
  update(dt) {
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i]; p.age += dt;
      if (p.age >= p.life) { P.splice(i, 1); continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= 0.985; p.vz *= 0.985;
      if (p.y < 0.05 && p.g > 0) { p.y = 0.05; p.vy *= -0.35; }
    }
    for (let i = 0; i < this.max; i++) {
      const p = P[i];
      if (p) {
        const k = 1 - p.age / p.life;
        this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
        this.col[i * 3] = p.r * k; this.col[i * 3 + 1] = p.gg * k; this.col[i * 3 + 2] = p.b * k;
        this.size[i] = p.s * (0.4 + k * 0.6);
      } else this.size[i] = 0;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aColor.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
    g.setDrawRange(0, Math.max(P.length, 1));
  }
}
