// SceneRenderer.js — núcleo 3D: renderizador, câmera vertical cinematográfica, luzes, pós-processamento e troca de cenários
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { ActorManager } from './Actors.js';
import { BurstSystem } from './Particles.js';
import { SetBuilder } from './SetBuilder.js';
import { SETS } from './Sets.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uTint: { value: new THREE.Color(1, 1, 1) }, uSat: { value: 1.1 }, uFlash: { value: new THREE.Vector4(0, 0, 0, 0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat; uniform vec3 uTint; uniform vec4 uFlash; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(vec3(l), c.rgb, uSat) * uTint;
      vec2 d = vUv-0.5; d.x *= 0.75;
      c.rgb *= 1.0 - uVig*smoothstep(0.25, 0.85, length(d)*1.4);
      c.rgb = mix(c.rgb, uFlash.rgb, uFlash.a);
      gl_FragColor = c;
    }`,
};

export const QUALITY = {
  leve: { scale: 0.55, shadows: false, bloom: false, grass: 0.35, maxPixel: 1 },
  medio: { scale: 0.8, shadows: true, shadowSize: 1024, bloom: true, grass: 0.7, maxPixel: 1 },
  alto: { scale: 1.0, shadows: true, shadowSize: 2048, bloom: true, grass: 1, maxPixel: 1.5 },
};

export class SceneRenderer {
  constructor(canvas, { quality = 'medio', viewOffset = 0.1 } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(64, 9 / 16, 0.1, 900);
    this.viewOffset = viewOffset;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;

    this.hemi = new THREE.HemisphereLight('#bfe3ff', '#3b2e22', 1.0);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.6);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 140;
    this.scene.add(this.hemi, this.sun, this.sun.target);

    this.actors = new ActorManager(this.scene);
    this.bursts = new BurstSystem(this.scene);
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.updatables = [];
    this.clock = new THREE.Clock();
    this.t = 0;
    this.cam = { pos: new THREE.Vector3(0, 4, 9), look: new THREE.Vector3(0, 1.5, -6), tPos: new THREE.Vector3(0, 4, 9), tLook: new THREE.Vector3(0, 1.5, -6), orbit: 0, orbitSpeed: 0.05, shake: 0, lerp: 1.6 };
    this.flash = { a: 0, color: new THREE.Color() };
    this.setId = null; this.set = null;
    this.setQuality(quality);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.fps = { frames: 0, last: performance.now(), value: 60 };
  }

  setQuality(q) {
    this.qualityName = QUALITY[q] ? q : 'medio';
    this.Q = QUALITY[this.qualityName];
    this.renderer.shadowMap.enabled = this.Q.shadows;
    this.sun.castShadow = this.Q.shadows;
    if (this.Q.shadows) { this.sun.shadow.mapSize.set(this.Q.shadowSize, this.Q.shadowSize); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    this.composer = null;
    this.resize();
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const w = Math.max(2, Math.round(r.width)), h = Math.max(2, Math.round(r.height));
    const pr = Math.min(window.devicePixelRatio || 1, this.Q.maxPixel) * this.Q.scale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Empurra o centro da câmera para cima: a parte de baixo da tela é ocupada pela interface
    this.camera.setViewOffset(w, h, 0, h * this.viewOffset, w, h);
    this.camera.updateProjectionMatrix();
    this.bursts.setScale(h * pr / 1000);
    for (const u of this.updatables) if (u.material?.uniforms?.uScale) u.material.uniforms.uScale.value = 60 * h * pr / 1000;
    this.size = { w, h, pr };
    this.buildComposer();
  }

  buildComposer() {
    if (!this.Q.bloom) { this.composer = null; this.gradePass = null; return; }
    const { w, h, pr } = this.size;
    const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 2 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w * pr * 0.5, h * pr * 0.5), 0.4, 0.32, 0.85);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);
    this.applyGrade();
  }

  applyGrade() {
    const g = this.set?.grade || {};
    if (this.gradePass) {
      this.gradePass.uniforms.uVig.value = g.vignette ?? 0.32;
      this.gradePass.uniforms.uSat.value = g.saturation ?? 1.12;
      this.gradePass.uniforms.uTint.value.set(g.tint || '#ffffff');
    }
    if (this.bloom) { this.bloom.strength = g.bloom ?? 0.45; this.bloom.threshold = g.bloomThreshold ?? 0.82; }
  }

  /** Monta um cenário. Mantém o protagonista se pedido. */
  async loadSet(setId, { seed = 1, keepActors = [] } = {}) {
    const def = SETS[setId] || SETS.forest_crossroads;
    const old = this.world;
    const world = new THREE.Group();
    const b = new SetBuilder(world, this, seed, def);
    await def.build(b);
    await b.done();
    b.finish();
    this.mergeStatic(b.staticGroup);
    this.scene.remove(old);
    old.traverse((o) => { if (o.isMesh && o.userData.merged) o.geometry.dispose(); });
    this.actors.clear(keepActors);
    this.world = world; this.scene.add(world);
    this.updatables = b.updatables;
    this.set = { id: setId, ...def, anchors: b.anchors, grade: def.grade, groundY: b.yAt || (() => 0) };
    this.actors.groundY = this.set.groundY;
    this.setId = setId;
    // Luz e atmosfera
    const L = def.light || {};
    this.hemi.color.set(L.sky || '#bfe3ff'); this.hemi.groundColor.set(L.ground || '#3b2e22'); this.hemi.intensity = L.hemi ?? 1.0;
    this.sun.color.set(L.sun || '#fff1d6'); this.sun.intensity = L.sunI ?? 2.6;
    const sd = new THREE.Vector3(...(L.sunDir || [0.5, 0.8, -0.4])).normalize();
    this.sun.position.copy(sd.multiplyScalar(60)); this.sun.target.position.set(0, 0, -6);
    this.scene.fog = def.fog ? new THREE.FogExp2(def.fog.color, def.fog.density) : null;
    this.renderer.toneMappingExposure = L.exposure ?? 1.05;
    this.scene.environmentIntensity = L.env ?? 0.35;
    this.applyGrade();
    this.resize();
    return this.set;
  }

  /** Junta geometrias estáticas por material para reduzir chamadas de desenho (desempenho em PCs sem placa de vídeo). */
  mergeStatic(group) {
    group.updateMatrixWorld(true);
    const buckets = new Map();
    const toRemove = [];
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noMerge) return;
      if (Array.isArray(o.material)) return;
      const key = o.material.uuid + (o.castShadow ? 's' : '') + (o.receiveShadow ? 'r' : '');
      let g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (g.index === null) g = BufferGeometryUtils.mergeVertices(g);
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!buckets.has(key)) buckets.set(key, { mat: o.material, geos: [], cast: o.castShadow, recv: o.receiveShadow });
      buckets.get(key).geos.push(g);
      toRemove.push(o);
    });
    const attrsKey = (g) => Object.keys(g.attributes).sort().join(',');
    for (const b of buckets.values()) {
      const byAttrs = new Map();
      for (const g of b.geos) { const k = attrsKey(g); if (!byAttrs.has(k)) byAttrs.set(k, []); byAttrs.get(k).push(g); }
      for (const list of byAttrs.values()) {
        const merged = BufferGeometryUtils.mergeGeometries(list, false);
        if (!merged) continue;
        const m = new THREE.Mesh(merged, b.mat);
        m.castShadow = b.cast; m.receiveShadow = b.recv; m.userData.merged = true;
        group.parent.add(m);
      }
    }
    for (const o of toRemove) o.removeFromParent();
  }

  // ---------- câmera ----------
  setShot(pos, look, { cut = false, orbitSpeed = 0.04, lerp = 1.6 } = {}) {
    this.cam.tPos.set(...pos); this.cam.tLook.set(...look);
    this.cam.orbitSpeed = orbitSpeed; this.cam.lerp = lerp;
    if (cut) { this.cam.pos.copy(this.cam.tPos); this.cam.look.copy(this.cam.tLook); this.cam.orbit = 0; }
  }
  shot(name, opts = {}) {
    const s = this.set?.shots?.[name] || this.set?.shots?.main;
    if (s) this.setShot(s.pos, s.look, opts);
  }
  shake(amount = 0.4) { this.cam.shake = Math.max(this.cam.shake, amount); }
  flashScreen(color = '#ffffff', a = 0.6) { this.flash.color.set(color); this.flash.a = a; }

  emit(kind, where, n) {
    const p = where?.isVector3 ? where : new THREE.Vector3(where?.x ?? 0, where?.y ?? 1.2, where?.z ?? 0);
    this.bursts.emit(kind, p, n);
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.t += dt;
    this.actors.update(dt);
    this.bursts.update(dt);
    for (const u of this.updatables) u.update?.(this.t, dt);
    // câmera: interpolação suave + leve órbita + respiração
    const c = this.cam, k = 1 - Math.exp(-dt * c.lerp);
    c.pos.lerp(c.tPos, k); c.look.lerp(c.tLook, k);
    c.orbit += dt * c.orbitSpeed;
    const off = new THREE.Vector3().subVectors(c.pos, c.look);
    const ang = Math.sin(c.orbit) * 0.18;
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
    const p = c.look.clone().add(off);
    p.y += Math.sin(this.t * 0.6) * 0.06;
    if (c.shake > 0) { p.x += (Math.random() - 0.5) * c.shake; p.y += (Math.random() - 0.5) * c.shake; c.shake = Math.max(0, c.shake - dt * 1.6); }
    this.camera.position.copy(p); this.camera.lookAt(c.look);
    // flash
    if (this.flash.a > 0) this.flash.a = Math.max(0, this.flash.a - dt * 1.8);
    if (this.gradePass) this.gradePass.uniforms.uFlash.value.set(this.flash.color.r, this.flash.color.g, this.flash.color.b, this.flash.a);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    // fps
    const f = this.fps; f.frames++;
    const now = performance.now();
    if (now - f.last > 1000) { f.value = f.frames * 1000 / (now - f.last); f.frames = 0; f.last = now; }
  }

  start() { const loop = () => { requestAnimationFrame(loop); this.frame(); }; loop(); }
}
