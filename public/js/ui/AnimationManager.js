// AnimationManager.js — o "diretor": transforma o estado do jogo em cenas 3D, animações do herói, câmera, efeitos e banners
import * as THREE from 'three';
import { SFX } from '../sfx.js';
import { Music } from '../music.js';
import { AvatarManager } from './AvatarManager.js';
import { itemIcon, charPortrait } from '../scene/Thumbs.js';
import { Assets } from '../scene/Assets.js';

const SPOTS = {
  stage: [0, 0, 0], entry: [0.6, 0, 8], front: [0, 0, -4.5], near: [0, 0, -3], far: [0, 0, -9],
  npc: [2.6, 0, -4.2], npc2: [-2.6, 0, -4.2], ally: [-2.2, 0, -1.5],
  enemy: [0, 0, -6.5], enemy2: [-2.6, 0, -7.2], enemy3: [2.6, 0, -7.2], enemyBack: [0, 0, -11],
  chestL: [-2.8, 0, -4.5], chestC: [0, 0, -5.5], chestR: [2.8, 0, -4.5], propL: [-3.5, 0, -3], propR: [3.5, 0, -3],
};
const DIRS = ['left', 'center', 'right'];

export class AnimationManager {
  constructor(renderer, ui, net) {
    this.R = renderer; this.ui = ui; this.net = net;
    this.sceneKey = null; this.phase = null; this.roundId = null; this.resultKey = null; this.eventKey = null;
    this.catalog = {}; this.worlds = {};
    this.busy = Promise.resolve();
    this.props = [];
    this.heroModel = 'Knight';
  }
  setCatalog(c) { this.catalog = c.items || {}; this.worlds = c.worlds || {}; }

  spot(name, anchors) {
    if (anchors?.paths?.[name]) { const a = anchors.paths[name]; return [a.x, 0, a.z]; }
    return SPOTS[name] || SPOTS.front;
  }
  ground(x, z) { return this.R.set?.groundY ? this.R.set.groundY(x, z) : 0; }

  /** Aplica um estado completo vindo do servidor. */
  apply(s, prev) {
    if (s) Music.update(s);
    this.state = s;
    this.ui.setStats(s.stats, !!prev);
    this.ui.setRanking(s.ranking || []);
    this.ui.setInventory(s.inventory || [], this.catalog);
    this.ui.setParticipants(s.participantsTotal || 0);
    if (s.ticker) this.ui.ticker(s.ticker);
    const w = this.worlds[s.world?.id] || s.world || {};
    this.ui.setWorld({ name: w.name, emblem: this.emblem }, s.chapter ? `Capítulo ${s.chapter}` : '');
    if (s.world?.hero && s.world.hero !== this.heroModel) { this.heroModel = s.world.hero; charPortrait(this.heroModel).then((u) => { this.emblem = u; this.ui.setWorld({ name: w.name, emblem: u }, `Capítulo ${s.chapter || 1}`); }); }
    else if (!this.emblem) charPortrait(this.heroModel).then((u) => { this.emblem = u; this.ui.setWorld({ name: w.name, emblem: u }, `Capítulo ${s.chapter || 1}`); });
    this.queue(() => this.applyScene(s));
    this.queue(() => this.applyPhase(s));
  }
  queue(fn) { this.busy = this.busy.then(fn).catch((e) => console.error(e)); return this.busy; }

  async applyScene(s) {
    if (!s.scene || s.scene.key === this.sceneKey) return;
    const first = this.sceneKey === null;
    this.sceneKey = s.scene.key;
    this.ui.curtain(true); this.ui.clearLabels();
    if (!first) { SFX.play('whoosh'); await wait(650); }
    const sameSet = this.R.setId === s.scene.set && !first;
    if (!sameSet) await this.R.loadSet(s.scene.set, { seed: s.scene.seed || 1 });
    this.R.actors.clear(sameSet ? ['hero'] : []);
    for (const p of this.props) p.removeFromParent(); this.props = [];
    const anchors = this.R.set.anchors;
    // herói
    let hero = this.R.actors.get('hero');
    if (!hero || hero.name !== (s.world?.hero || 'Knight')) hero = await this.R.actors.spawn('hero', s.world?.hero || 'Knight', { x: SPOTS.entry[0], z: SPOTS.entry[2], ry: Math.PI });
    else { hero.group.position.set(...SPOTS.entry); hero.group.rotation.y = Math.PI; }
    // personagens secundários e inimigos
    for (const a of s.scene.actors || []) {
      const [x, , z] = this.spot(a.spot, anchors);
      const act = await this.R.actors.spawn(a.id || a.spot, a.model, { x, z, ry: a.ry ?? 0, anim: a.anim || 'idle', tint: a.tint, gear: a.gear, scale: a.scale || 1, loadout: a.loadout });
      if (act && a.face !== false) act.face(0, 2);
    }
    for (const p of s.scene.props || []) {
      const [x, , z] = this.spot(p.spot, anchors);
      const m = await Assets.prop(p.model);
      m.position.set(x, p.y || 0, z); m.rotation.y = p.ry ?? 0; m.scale.setScalar(p.s || 1);
      this.R.world.add(m); this.props.push(m);
    }
    this.R.shot('wide', { cut: true }); this.R.shot('main', { lerp: 0.9 });
    this.ui.curtain(false);
    hero.walkTo(0, 0, { then: s.scene.heroAnim || 'idle', onArrive: () => hero.face(0, -10) });
    this.ui.story(s.scene.title, s.scene.text, { mode: s.phase === 'intro' ? 'big' : 'normal' });
    this.ui.ticker(s.scene.title + ' — ' + (this.worlds[s.world?.id]?.name || ''));
  }

  async applyPhase(s) {
    const phaseKey = s.phase + ':' + (s.round?.id || '') + ':' + (s.result?.key || '') + ':' + (s.event?.key || '');
    if (phaseKey === this.phaseKey) { if (s.round) this.ui.updateCounts(s.round.counts || {}, s.round.total || 0, false); return; }
    const prevPhase = this.phase;
    this.phaseKey = phaseKey; this.phase = s.phase;
    this.ui.setPhaseClass(s.phase);
    const hero = this.R.actors.get('hero');
    const anchors = this.R.set?.anchors;
    switch (s.phase) {
      case 'intro':
        this.ui.hideVote(); this.ui.clearLabels();
        this.ui.story(s.scene?.title, s.scene?.text, { mode: 'big' });
        this.R.shot('main');
        break;
      case 'vote': case 'predict': case 'tiebreak': case 'riddle': {
        const r = s.round;
        if (!r) break;
        const fresh = r.id !== this.roundId; this.roundId = r.id;
        if (r.kind === 'riddle') this.ui.story(s.scene?.title, r.riddle, { mode: 'normal' }); else this.ui.hideStory();
        this.ui.showRound(r, s.phase);
        if (r.kind !== 'riddle' && r.kind !== 'predict') {
          const opts = r.options.filter((o) => o.dir);
          if (opts.length && s.scene?.showPaths !== false) this.ui.setLabels(opts, anchors?.paths); else this.ui.clearLabels();
        } else this.ui.clearLabels();
        if (fresh) {
          SFX.play('open');
          const t = { vote: ['Votação aberta!', 'O chat decide'], predict: ['Façam suas apostas', 'Previsão'], tiebreak: ['Empate!', 'Votação relâmpago'], riddle: ['Enigma!', 'Descubra a resposta'], rescue: ['Resgate', 'O destino do herói'] }[r.kind] || ['Votação aberta!', ''];
          if (r.fast && r.kind === 'vote') { t[0] = 'Decidam rápido!'; t[1] = 'Votação relâmpago'; }
          this.ui.banner(t[0], t[1], r.kind === 'tiebreak' || r.fast ? 'bad' : r.kind === 'predict' ? 'magic' : '');
          this.R.shot(r.kind === 'riddle' ? 'hero' : 'main', { orbitSpeed: 0.06 });
          if (hero && s.scene?.heroWaitAnim) hero.play(s.scene.heroWaitAnim);
        }
        break;
      }
      case 'reveal': {
        const res = s.result || {};
        SFX.play('close');
        this.ui.markWinner(res.key);
        this.ui.banner(res.label || 'Decidido!', res.auto ? 'Ninguém votou — o destino escolheu' : res.tieBroken ? 'Desempate decidido pelo destino' : 'A maioria escolheu', '');
        if (res.dir && anchors?.paths?.[res.dir]) { const a = anchors.paths[res.dir]; this.R.setShot([a.x * 0.25 + 1.5, 3.6, 7], [a.x * 0.8, 2, a.z], { lerp: 1.2 }); }
        if (hero) { hero.play('interact'); }
        break;
      }
      case 'consequence': case 'event': case 'defeat': case 'victory': {
        const r = s.phase === 'event' ? s.event : s.result;
        if (!r) break;
        this.ui.hideVote();
        if (s.phase !== 'event') this.ui.clearLabels();
        this.ui.story(r.title || s.scene?.title, r.text, { mode: 'big' });
        if (s.phase === 'event') { SFX.play('event'); this.ui.banner(r.title || 'Evento surpresa', 'Acontecimento inesperado', 'magic'); }
        await this.performResult(r, s.phase);
        break;
      }
      case 'idle':
        this.ui.hideVote(); this.ui.clearLabels();
        this.ui.story('Preparando a aventura', s.ticker || 'A próxima aventura começa em instantes…', { mode: 'big' });
        break;
      case 'paused':
        this.ui.banner('Pausa', 'A aventura já volta', 'magic');
        break;
    }
  }

  async performResult(r, phase) {
    const hero = this.R.actors.get('hero');
    const anchors = this.R.set?.anchors;
    const P = () => hero ? hero.group.position.clone().add(new THREE.Vector3(0, 1.3, 0)) : new THREE.Vector3(0, 1.3, 0);
    // 1) o herói segue para a direção escolhida
    if (hero && r.dir && anchors?.paths?.[r.dir] && phase === 'consequence') {
      const a = anchors.paths[r.dir];
      const tx = a.x * (r.walk ?? 0.45), tz = a.z * (r.walk ?? 0.45);
      this.R.setShot([tx + 3.2, 3.6, tz + 8], [tx, 1.6, tz - 4], { lerp: 1.1 });
      await new Promise((res) => hero.walkTo(tx, tz, { run: !!r.run, then: 'idle', onArrive: res }));
      hero.face(a.x, a.z - 4);
    } else this.R.shot('hero', { lerp: 1.4 });
    // 2) ações dos outros personagens
    for (const [id, anim] of Object.entries(r.actorAnims || {})) this.R.actors.get(id)?.play(anim);
    if (r.removeActors) setTimeout(() => r.removeActors.forEach((id) => this.R.actors.remove(id)), 2200);
    // 3) animação do herói e efeitos
    if (hero && r.anim) hero.play(r.anim, { then: r.after || (phase === 'victory' ? 'cheer' : 'idle') });
    const fx = r.fx || [];
    for (const f of fx) {
      if (f === 'shake') this.R.shake(0.5);
      else if (f === 'flashRed') this.R.flashScreen('#ff2030', 0.45);
      else if (f === 'flashWhite') this.R.flashScreen('#ffffff', 0.6);
      else if (f === 'flashGold') this.R.flashScreen('#ffd36b', 0.4);
      else this.R.emit(f, P(), f === 'victory' ? 160 : 70);
    }
    const e = r.effects || {};
    if (e.life < 0) { SFX.play('hurt'); if (!fx.includes('damage')) this.R.emit('damage', P(), 50); this.R.shake(0.35); }
    if (e.life > 0) { SFX.play('heal'); if (!fx.includes('heal')) this.R.emit('heal', P(), 60); }
    if (e.energy > 0 && !fx.includes('energy')) this.R.emit('energy', P(), 40);
    if (e.coins > 0 && !fx.includes('coins')) this.R.emit('coins', P(), 40);
    // 4) itens
    for (const id of r.gained || []) {
      const def = this.catalog[id] || { name: id };
      SFX.play('item');
      this.ui.banner(def.name, 'Item encontrado', '');
      itemIcon(def).then((u) => this.ui.toast(`Novo item: <b>${def.name}</b>`, u, true));
      this.R.emit('item', P(), 80);
    }
    for (const id of r.lost || []) { const def = this.catalog[id] || { name: id }; itemIcon(def).then((u) => this.ui.toast(`Perdeu: <b>${def.name}</b>`, u, true)); }
    for (const id of r.used || []) { const def = this.catalog[id] || { name: id }; itemIcon(def).then((u) => this.ui.toast(`Usou: <b>${def.name}</b>`, u, true)); this.R.emit('magic', P(), 50); }
    // 5) previsão
    if (r.prediction) {
      const p = r.prediction;
      setTimeout(() => {
        this.ui.banner(p.label, 'A previsão certa era', 'magic');
        const n = p.winners?.length || 0;
        this.ui.toast(n ? `<b>${n}</b> ${n === 1 ? 'pessoa acertou' : 'pessoas acertaram'} a previsão!` : 'Ninguém acertou a previsão!');
        (p.winners || []).slice(0, 3).forEach((w, i) => setTimeout(() => this.ui.toast(`<b>${w.name}</b> acertou! +${p.points}`, AvatarManager.el(w)), 400 * (i + 1)));
      }, 1600);
    }
    if (r.clueUsers) this.ui.toast(`Pista encontrada! <b>+${r.cluePoints}</b> para quem votou certo`);
    // 6) fases especiais
    if (phase === 'defeat') { SFX.play('defeat'); this.R.flashScreen('#ff1020', 0.6); this.ui.banner('Derrota', 'A vida chegou a zero', 'bad'); this.R.shot('hero'); }
    if (phase === 'victory') {
      SFX.play('victory'); this.ui.banner(r.ending || 'Vitória!', 'Fim da aventura', '');
      this.R.shot('hero', { orbitSpeed: 0.35 });
      for (let i = 0; i < 5; i++) setTimeout(() => this.R.emit('victory', P(), 120), i * 900);
    }
  }

  onVote(m) {
    if (!this.state?.round || m.roundId !== this.state.round.id) return;
    this.state.round.counts = m.counts; this.state.round.total = m.total;
    this.ui.updateCounts(m.counts, m.total);
    if (m.voter) this.ui.addVoter(m.voter);
    if (m.voters) for (const v of m.voters) this.ui.addVoter(v, false);
    if (m.voters?.length) import('../sfx.js').then(({ SFX }) => SFX.play('pop'));
    this.ui.setParticipants(m.participants ?? m.total);
  }
  onFx(m) {
    if (m.kind === 'rankUp' && m.user) { SFX.play('rank'); this.ui.toast(`<b>${m.user.name}</b> subiu para <b>#${m.pos}</b> no ranking!`, AvatarManager.el(m.user)); }
    if (m.kind === 'riddleSolver') this.ui.riddleSolver(m.user);
    if (m.kind === 'riddleHint') this.ui.riddleHint(m.hint);
    if (m.kind === 'toast') this.ui.toast(m.html);
    if (m.kind === 'banner') this.ui.banner(m.main, m.sub || '', m.style || '');
  }

  /** Chamado a cada quadro: posiciona rótulos 3D. */
  frame() {
    const cam = this.R.camera, v = new THREE.Vector3();
    this.ui.updateLabels((a) => {
      v.set(a.x, 1.4 + this.ground(a.x, a.z), a.z).project(cam);
      if (v.z > 1) return null;
      return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
    });
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
