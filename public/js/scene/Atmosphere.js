// Atmosphere.js — céu em gradiente, estrelas, lua, raios de luz, grama com vento e água
import * as THREE from 'three';
import { glowTexture } from './Particles.js';

export function makeSky({ top = '#3a6fd8', horizon = '#ffd9a0', bottom = '#2b3a2a', sunDir = [0.3, 0.35, -1], sunColor = '#fff2c8', sunSize = 0.035, stars = 0 }) {
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(top) }, uHor: { value: new THREE.Color(horizon) }, uBot: { value: new THREE.Color(bottom) },
      uSun: { value: new THREE.Vector3(...sunDir).normalize() }, uSunCol: { value: new THREE.Color(sunColor) }, uSunSize: { value: sunSize },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop,uHor,uBot,uSun,uSunCol; uniform float uSunSize,uTime; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 col = h > 0.0 ? mix(uHor, uTop, pow(smoothstep(0.0, 0.55, h), 0.8)) : mix(uHor, uBot, smoothstep(0.0, 0.25, -h));
        float d = max(dot(normalize(vDir), uSun), 0.0);
        col += uSunCol * (smoothstep(1.0-uSunSize, 1.0-uSunSize*0.6, d) * 1.6 + pow(d, 24.0) * 0.55 + pow(d, 4.0)*0.18);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), mat);
  sky.renderOrder = -10;
  group.add(sky);
  if (stars > 0) {
    const n = stars, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2, v = Math.random() * 0.48 * Math.PI + 0.06;
      p[i * 3] = Math.cos(u) * Math.cos(v) * 380; p[i * 3 + 1] = Math.sin(v) * 380; p[i * 3 + 2] = Math.sin(u) * Math.cos(v) * 380;
      s[i] = 1 + Math.random() * 2.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uMap: { value: glowTexture() }, uTime: { value: 0 } },
      vertexShader: `attribute float aS; uniform float uTime; varying float vA; void main(){ vA = 0.55+0.45*sin(uTime*1.7+position.x); gl_PointSize = aS*2.2; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D uMap; varying float vA; void main(){ vec4 t=texture2D(uMap,gl_PointCoord); gl_FragColor=vec4(vec3(1.0,0.97,0.9), t.a*vA); }`,
    });
    const pts = new THREE.Points(g, sm); pts.renderOrder = -9;
    group.add(pts);
    group.userData.stars = sm;
  }
  group.userData.mat = mat;
  group.update = (t) => { mat.uniforms.uTime.value = t; if (group.userData.stars) group.userData.stars.uniforms.uTime.value = t; };
  return group;
}

export function makeMoon(pos = [-60, 70, -160], color = '#e9f0ff', size = 18) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  sp.position.set(...pos); sp.scale.set(size * 4, size * 4, 1);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(size * 0.42, 40), new THREE.MeshBasicMaterial({ color, fog: false }));
  disc.position.set(...pos); disc.lookAt(0, 0, 0);
  const g = new THREE.Group(); g.add(sp, disc); return g;
}

let shaftTex = null;
function shaftTexture() {
  if (shaftTex) return shaftTex;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const gx = g.createLinearGradient(0, 0, 64, 0);
  gx.addColorStop(0, 'rgba(255,255,255,0)'); gx.addColorStop(0.5, 'rgba(255,255,255,1)'); gx.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gx; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in';
  const gy = g.createLinearGradient(0, 0, 0, 256);
  gy.addColorStop(0, 'rgba(0,0,0,0.9)'); gy.addColorStop(0.7, 'rgba(0,0,0,0.35)'); gy.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gy; g.fillRect(0, 0, 64, 256);
  shaftTex = new THREE.CanvasTexture(c); return shaftTex;
}

/** Raios de luz volumétricos falsos (planos aditivos), baratos e muito eficazes visualmente. */
export function makeLightShafts(list, color = '#ffe6b0', opacity = 0.16) {
  const group = new THREE.Group();
  const mats = [];
  for (const s of list) {
    const m = new THREE.MeshBasicMaterial({ map: shaftTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    mats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w || 3, s.h || 22), m);
    mesh.position.set(s.x, (s.y ?? 0) + (s.h || 22) / 2 - 1, s.z);
    mesh.rotation.set(0, s.ry ?? 0, s.tilt ?? -0.35);
    mesh.userData.phase = Math.random() * 6;
    group.add(mesh);
  }
  group.update = (t) => group.children.forEach((m, i) => { m.material.opacity = opacity * (0.7 + 0.3 * Math.sin(t * 0.5 + m.userData.phase)); });
  return group;
}

/** Grama instanciada com vento (um único draw call). */
export function makeGrass({ area = [40, 40], center = [0, 0], count = 5000, colorA = '#3f7a2a', colorB = '#a8d45a', avoid = [], height = 0.55, yAt = () => 0 }) {
  const blade = new THREE.BufferGeometry();
  const w = 0.11, h = 1;
  const v = [];
  for (const rot of [0, Math.PI / 3, -Math.PI / 3]) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const quad = [[-w, 0], [w, 0], [0, h], [w, 0], [-w, 0], [0, h]];
    for (const [x, y] of quad) v.push(x * c, y, x * s);
  }
  blade.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute(v.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const mat = new THREE.MeshLambertMaterial({ side: THREE.FrontSide });
  const uniforms = { uTime: { value: 0 }, uA: { value: new THREE.Color(colorA) }, uB: { value: new THREE.Color(colorB) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'uniform float uTime;\nvarying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = vec3(position);
      vH = position.y;
      vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
      float sway = sin(uTime*1.6 + wp.x*0.35 + wp.z*0.25) * 0.18 + sin(uTime*3.1 + wp.x)*0.04;
      transformed.x += sway * position.y * position.y;
      transformed.z += sway * 0.5 * position.y * position.y;`);
    sh.fragmentShader = 'uniform vec3 uA; uniform vec3 uB;\nvarying float vH;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb = mix(uA, uB, vH);`);
  };
  const mesh = new THREE.InstancedMesh(blade, mat, count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  let k = 0;
  for (let i = 0; i < count * 3 && k < count; i++) {
    const x = center[0] + (Math.random() - 0.5) * area[0], z = center[1] + (Math.random() - 0.5) * area[1];
    if (avoid.some((a) => (x - a.x) ** 2 + (z - a.z) ** 2 < a.r * a.r)) continue;
    const y = yAt(x, z); if (y === null) continue;
    p.set(x, y, z); e.set(0, Math.random() * Math.PI, 0); q.setFromEuler(e);
    const s = height * (0.5 + Math.random() * 0.9); sc.set(s, s, s);
    m4.compose(p, q, sc); mesh.setMatrixAt(k++, m4);
  }
  mesh.count = k;
  mesh.receiveShadow = true;
  mesh.update = (t) => { uniforms.uTime.value = t; };
  return mesh;
}

/** Plano de água estilizado com brilho animado. */
export function makeWater({ size = [60, 60], pos = [0, 0, 0], deep = '#1d5f7a', shallow = '#47b6c9', opacity = 0.85 }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uDeep: { value: new THREE.Color(deep) }, uSh: { value: new THREE.Color(shallow) }, uOp: { value: opacity } }]),
    vertexShader: `varying vec2 vUv; varying vec3 vW;
#include <fog_pars_vertex>
      void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
 }`,
    fragmentShader: `uniform float uTime,uOp; uniform vec3 uDeep,uSh; varying vec2 vUv; varying vec3 vW;
#include <fog_pars_fragment>

      void main(){
        float w = sin(vW.x*0.8+uTime*1.3)*sin(vW.z*0.7-uTime*1.1)+sin((vW.x+vW.z)*1.9+uTime*2.0)*0.4;
        float sp = smoothstep(0.92, 1.25, w);
        vec3 c = mix(uDeep, uSh, 0.5+0.25*w) + vec3(sp*0.9);
        gl_FragColor = vec4(c, uOp);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.fog = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1], 1, 1), mat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(...pos);
  mesh.update = (t) => { mat.uniforms.uTime.value = t; };
  return mesh;
}

/** Brilho pontual (tocha, cristal, lanterna) com luz e halo. */
export function makeGlow(color = '#ffae4a', size = 2.2, flicker = true) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.set(size, size, 1);
  sp.userData.base = size; sp.userData.flicker = flicker; sp.userData.ph = Math.random() * 10;
  sp.update = (t) => { if (!flicker) return; const k = 1 + Math.sin(t * 9 + sp.userData.ph) * 0.06 + Math.sin(t * 23 + sp.userData.ph) * 0.04; sp.scale.set(size * k, size * k, 1); };
  return sp;
}
