// Actors.js — personagens 3D animados (protagonista, aliados e inimigos)
import * as THREE from 'three';
import { Assets, applyLoadout } from './Assets.js';

// Nomes lógicos de animação → clipes KayKit
export const ANIM = {
  idle: ['Idle', 'Unarmed_Idle'],
  walk: ['Walking_A', 'Walking_B'],
  run: ['Running_A', 'Running_B'],
  cheer: ['Cheer'],
  victory: ['Cheer'],
  hit: ['Hit_A', 'Hit_B'],
  surprise: ['Dodge_Backward', 'Hit_B'],
  fear: ['Blocking', 'Block'],
  sad: ['Sit_Floor_Idle', 'Sit_Floor_Pose'],
  sitDown: ['Sit_Floor_Down'],
  death: ['Death_A'],
  dead: ['Death_A_Pose'],
  interact: ['Interact'],
  pickup: ['PickUp'],
  useItem: ['Use_Item'],
  attack: ['1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Chop', '2H_Melee_Attack_Slice'],
  spin: ['2H_Melee_Attack_Spin', '1H_Melee_Attack_Slice_Horizontal'],
  cast: ['Spellcast_Shoot', 'Spellcast_Long'],
  casting: ['Spellcasting'],
  shoot: ['1H_Ranged_Shoot', '2H_Ranged_Shoot'],
  jump: ['Jump_Full_Short', 'Jump_Full_Long'],
  dodge: ['Dodge_Forward', 'Dodge_Left'],
  throw: ['Throw'],
  block: ['Block', 'Blocking'],
  lie: ['Lie_Idle'],
  standUp: ['Lie_StandUp', 'Sit_Floor_StandUp'],
  awaken: ['Skeletons_Awaken_Floor', 'Skeletons_Awaken_Standing'],
  taunt: ['Skeletons_Taunt', 'Taunt', 'Cheer'],
};
const ONE_SHOT = new Set(['cheer', 'victory', 'hit', 'surprise', 'death', 'interact', 'pickup', 'useItem', 'attack', 'spin', 'cast', 'shoot', 'jump', 'dodge', 'throw', 'block', 'sitDown', 'standUp', 'awaken', 'taunt']);
const HOLD_LAST = new Set(['death', 'sitDown']);

export class Actor {
  constructor(id, root, clips, name) {
    this.id = id; this.name = name;
    this.root = root;
    this.group = new THREE.Group();
    this.group.add(root);
    this.mixer = new THREE.AnimationMixer(root);
    this.clips = new Map(clips.map((c) => [c.name, c]));
    this.current = null; this.currentKey = '';
    this.target = null; this.speed = 0; this.onArrive = null;
    this.queue = null;
    this.mixer.addEventListener('finished', (e) => {
      if (e.action !== this.current) return;
      if (HOLD_LAST.has(this.currentKey)) return;
      const next = this.queue || 'idle'; this.queue = null;
      this.play(next);
    });
  }
  clipFor(key) {
    const names = ANIM[key] || [key];
    for (const n of names) if (this.clips.has(n)) return this.clips.get(n);
    for (const [n, c] of this.clips) if (n.toLowerCase().includes(String(key).toLowerCase())) return c;
    return null;
  }
  play(key, { then = null, fade = 0.25, speed = 1 } = {}) {
    const clip = this.clipFor(key);
    if (!clip) return;
    const act = this.mixer.clipAction(clip);
    act.reset();
    act.timeScale = speed;
    if (ONE_SHOT.has(key)) { act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; this.queue = then; }
    else { act.setLoop(THREE.LoopRepeat, Infinity); this.queue = null; }
    act.enabled = true;
    if (this.current && this.current !== act) act.crossFadeFrom(this.current, fade, true);
    act.play();
    this.current = act; this.currentKey = key;
  }
  walkTo(x, z, { run = false, then = 'idle', onArrive = null } = {}) {
    this.target = new THREE.Vector3(x, this.group.position.y, z);
    this.speed = run ? 5.2 : 2.1;
    this.afterWalk = then; this.onArrive = onArrive;
    this.play(run ? 'run' : 'walk');
  }
  face(x, z) { this.group.rotation.y = Math.atan2(x - this.group.position.x, z - this.group.position.z); }
  update(dt) {
    this.mixer.update(dt);
    if (this.target) {
      const p = this.group.position, d = this.target.clone().sub(p); d.y = 0;
      const dist = d.length();
      if (dist < 0.08) {
        this.target = null;
        const cb = this.onArrive; this.onArrive = null;
        if (this.afterWalk) this.play(this.afterWalk);
        if (cb) cb();
      } else {
        const yaw = Math.atan2(d.x, d.z);
        let dy = yaw - this.group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        this.group.rotation.y += dy * Math.min(1, dt * 8);
        p.addScaledVector(d.normalize(), Math.min(dist, this.speed * dt));
      }
    }
  }
  dispose() { this.mixer.stopAllAction(); this.group.removeFromParent(); }
}

export class ActorManager {
  constructor(scene) { this.scene = scene; this.actors = new Map(); this.groundY = () => 0; }
  async spawn(id, model, { x = 0, y = 0, z = 0, ry = 0, scale = 1, anim = 'idle', loadout, tint, gear } = {}) {
    if (this.actors.has(id)) this.remove(id);
    const c = await Assets.character(model);
    if (!c) return null;
    applyLoadout(c.root, model, loadout);
    if (tint) tintModel(c.root, tint);
    const a = new Actor(id, c.root, c.clips, model);
    a.group.position.set(x, y, z); a.group.rotation.y = ry; a.group.scale.setScalar(scale);
    if (gear) await attachGear(c.root, gear);
    this.scene.add(a.group);
    this.actors.set(id, a);
    a.play(anim);
    return a;
  }
  get(id) { return this.actors.get(id); }
  remove(id) { const a = this.actors.get(id); if (a) { a.dispose(); this.actors.delete(id); } }
  clear(keep = []) { for (const id of [...this.actors.keys()]) if (!keep.includes(id)) this.remove(id); }
  update(dt) { for (const a of this.actors.values()) { a.update(dt); const p = a.group.position; p.y = this.groundY(p.x, p.z) + (a.yOffset || 0); } }
}

function tintModel(root, tint) {
  const col = new THREE.Color(tint);
  root.traverse((o) => {
    if (o.isMesh) {
      o.material = o.material.clone();
      o.material.color = o.material.color.clone().lerp(col, 0.35);
      if (tint.emissive) o.material.emissive = new THREE.Color(tint.emissive);
    }
  });
}

/** Prende armas aos ossos "handslot" dos esqueletos KayKit. */
async function attachGear(root, gear) {
  for (const [bone, path] of Object.entries(gear)) {
    let slot = null;
    root.traverse((o) => { if (!slot && o.name && o.name.toLowerCase().replace(/[^a-z]/g, '').includes(bone)) slot = o; });
    if (!slot) continue;
    const m = await Assets.prop(path);
    slot.add(m);
  }
}
