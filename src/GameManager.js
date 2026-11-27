// GameManager.js — orquestra o ciclo da aventura: cena → (previsão) → votação → (desempate) → revelação → consequência → evento → próxima cena
import { EventEmitter } from 'node:events';
import { VotingSystem } from './VotingSystem.js';
import { RankingSystem } from './RankingSystem.js';
import { CharacterStats } from './CharacterStats.js';
import { InventorySystem } from './InventorySystem.js';
import { ParticipantManager } from './ParticipantManager.js';
import { StoryEngine, checkCond } from './StoryEngine.js';
import { EventManager } from './EventManager.js';
import { ChallengeSystem } from './ChallengeSystem.js';
import { WorldManager } from './WorldManager.js';
import { RESCUE_NODE } from './content/rescue.js';

const realClock = { now: () => Date.now(), setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (t) => clearTimeout(t) };
const MAIN_KINDS = new Set(['vote', 'rescue']);
export const SET_DEFAULTS = { path: 'forest_crossroads', forest: 'forest_crossroads', camp: 'camp_night', village: 'village', castle: 'castle_gate', hall: 'castle_hall', cave: 'cave', dungeon: 'dungeon', graveyard: 'graveyard', mansion: 'mansion', beach: 'beach', base: 'space_base', city: 'city_night', ruins: 'ruins', kitchen: 'kitchen', night: 'forest_night' };

export class GameManager extends EventEmitter {
  constructor({ log, config, worlds, shared, items, events, clock = realClock }) {
    super();
    this.log = log; this.cfg = config; this.clock = clock; this.items = items;
    this.voting = new VotingSystem();
    this.ranking = new RankingSystem();
    this.stats = new CharacterStats();
    this.inv = new InventorySystem(items);
    this.people = new ParticipantManager();
    this.story = new StoryEngine(log);
    this.events = new EventManager(events);
    this.challenges = new ChallengeSystem();
    this.worlds = new WorldManager(worlds);
    this.shared = shared || [];
    this.flags = new Set();
    this.phase = 'idle'; this.phaseStart = 0; this.phaseEnd = 0; this.paused = false; this.pausedLeft = 0;
    this.timer = null; this.seq = 0; this.chapter = 0; this.adventures = 0;
    this.node = null; this.scene = null; this.options = []; this.round = null; this.result = null; this.event = null;
    this.pending = null; this.prediction = null; this.nextMods = {}; this.decisions = [];
    this.ticker = 'A aventura vai começar…';
    this.pendingVoters = []; this.voteFlush = null;
    this.lastEventAt = -5;
  }

  // ======================= utilidades =======================
  ctx() { return { stats: this.stats, inv: this.inv, flags: this.flags, shared: this.shared }; }
  T(name) { const t = this.cfg.times[name] ?? 10000; return Math.max(1000, t); }
  schedule(ms, fn) {
    this.clock.clearTimeout(this.timer);
    this.phaseStart = this.clock.now(); this.phaseEnd = this.phaseStart + ms; this.next = fn;
    if (this.paused) { this.pausedLeft = ms; return; }
    this.timer = this.clock.setTimeout(() => { this.timer = null; this.safe(fn); }, ms);
  }
  safe(fn) {
    try { fn(); } catch (e) {
      this.log.error('Erro no ciclo do jogo — recuperando para a próxima cena', e);
      this.clock.clearTimeout(this.timer);
      this.timer = this.clock.setTimeout(() => this.safe(() => this.goNext()), 3000);
    }
  }
  setPhase(p, ms, fn) { this.phase = p; this.schedule(ms, fn); this.broadcast(); }
  key(prefix) { return prefix + (++this.seq); }

  // ======================= controle =======================
  start(worldId) { this.paused = false; this.newAdventure(worldId); }
  pause() {
    if (this.paused) return;
    this.paused = true; this.pausedLeft = Math.max(0, this.phaseEnd - this.clock.now());
    this.clock.clearTimeout(this.timer); this.timer = null;
    this.log.info('Jogo pausado'); this.broadcast();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    const left = Math.max(800, this.pausedLeft);
    const now = this.clock.now(); this.phaseEnd = now + left;
    if (this.round) { this.round.endsAt = this.phaseEnd; this.round.startsAt = this.phaseEnd - Math.max(left, this.round.endsAt - this.round.startsAt); }
    if (this.voting.round) this.voting.round.endsAt = this.phaseEnd;
    const fn = this.next;
    this.timer = this.clock.setTimeout(() => { this.timer = null; this.safe(fn); }, left);
    this.log.info('Jogo retomado'); this.broadcast();
  }
  stop() { this.clock.clearTimeout(this.timer); this.timer = null; this.phase = 'idle'; this.broadcast(); }
  /** Pula a fase atual (painel). */
  skip() { if (this.paused) return; const fn = this.next; this.clock.clearTimeout(this.timer); this.timer = null; if (fn) this.safe(fn); }

  // ======================= aventura =======================
  newAdventure(worldId) {
    const w = this.worlds.choose(worldId, this.cfg);
    this.adventures++; this.chapter = 0;
    this.stats.reset(w.startStats || {});
    this.inv.clear(); for (const it of w.startItems || []) this.inv.add(it);
    this.story.reset(); this.events.reset(); this.flags.clear(); this.nextMods = {};
    this.log.info(`Nova aventura: ${w.name}`);
    this.ticker = `Nova aventura: ${w.name}!`;
    this.goScene(this.story.pickNext(w, this.ctx()));
  }
  get world() { return this.worlds.current; }

  goNext(forcedId) {
    if (this.stats.dead) return this.defeat();
    this.goScene(this.story.pickNext(this.world, this.ctx(), forcedId));
  }

  /** Monta a cena (mundo, cenário, atores) e começa a apresentação. */
  goScene(node, { keepSet = false } = {}) {
    if (node.challenge && this.cfg.challenges !== false) node = this.challenges.build(node, this.world, this.ctx());
    else if (node.challenge) node = this.challenges.build({ ...node, challenge: 'survival' }, this.world, this.ctx());
    this.node = node; this.chapter++;
    this.round = null; this.result = null; this.event = null; this.prediction = null;
    const set = node.set ? (this.world.sets?.[node.set] || SET_DEFAULTS[node.set] || node.set) : (keepSet && this.scene ? this.scene.set : this.world.sets?.path || 'forest_crossroads');
    this.scene = {
      key: this.key('s'), id: node.id, title: fill(node.title, this.world), text: fill(node.text, this.world), set,
      seed: hashStr(node.id) % 97 + 1, actors: node.actors || [], props: node.props || [],
      heroAnim: node.heroAnim, heroWaitAnim: node.heroWaitAnim, showPaths: node.showPaths,
    };
    this.options = this.story.availableOptions(node, this.ctx(), this.cfg.maxOptions);
    this.decisions.push({ t: Date.now(), world: this.world.id, scene: this.scene.title, choice: null });
    if (this.decisions.length > 300) this.decisions.shift();
    this.ticker = `${this.scene.title}`;
    const introMs = node.quick ? Math.min(6000, this.T('intro')) : this.T('intro');
    this.setPhase('intro', introMs, () => this.afterIntro());
  }

  afterIntro() {
    const n = this.node;
    if (n.riddle) return this.openRiddle();
    if (n.prediction && this.cfg.predictions !== false) return this.openPrediction();
    this.openMainVote();
  }

  // ======================= votações =======================
  openRound(kind, options, ms, question, extra = {}) {
    const now = this.clock.now();
    const id = this.key('r');
    this.voting.open({ id, kind, options, startsAt: now, endsAt: now + ms });
    this.round = { id, kind, question, options: options.map(pubOpt), counts: {}, total: 0, voters: [], startsAt: now, endsAt: now + ms, participants: 0, ...extra };
    for (const o of options) this.round.counts[o.key] = 0;
    this.pendingVoters = [];
    return this.round;
  }

  openPrediction() {
    const p = this.node.prediction;
    const opts = p.options.map((label, i) => ({ key: String(i + 1), label }));
    this.openRound('predict', opts, this.T('predict'), p.q);
    this.setPhase('predict', this.T('predict'), () => {
      const res = this.voting.close();
      this.prediction = { q: p.q, options: opts, byKey: res.byKey, total: res.total };
      this.ticker = `${res.total} palpites registrados!`;
      this.openMainVote();
    });
  }

  openMainVote() {
    const n = this.node;
    const fast = !!(n.fast || this.nextMods.fast);
    const ms = fast ? this.T('fast') : this.T('vote');
    const q = fill(n.question || 'O que o herói deve fazer?', this.world);
    this.openRound(n.kind === 'rescue' ? 'rescue' : 'vote', this.options, ms, q, { fast, double: !!this.nextMods.double, challenge: n.challenge || null });
    this.round.kind = n.kind === 'rescue' ? 'rescue' : 'vote';
    this.nextMods = {};
    this.setPhase('vote', ms, () => this.closeMainVote());
  }

  closeMainVote() {
    const res = this.voting.close();
    this.lastRes = res;
    this.awardParticipation(res);
    if (res.total === 0) return this.noVotes();
    if (res.winners.length > 1) return this.openTiebreak(res.winners);
    this.decide(res.winners[0], res);
  }

  openTiebreak(keys) {
    const opts = this.options.filter((o) => keys.includes(o.key));
    this.ticker = `Empate entre ${keys.map((k) => '#' + k).join(' e ')}! Votação relâmpago!`;
    const prevRound = this.round;
    this.openRound('tiebreak', opts, this.T('tiebreak'), 'EMPATE! Desempatem agora:', { fast: true, double: prevRound?.double, challenge: prevRound?.challenge });
    this.setPhase('tiebreak', this.T('tiebreak'), () => {
      const res = this.voting.close();
      const already = new Set(this.lastRes?.voters || []);
      for (const id of res.voters) if (!already.has(id)) { const u = this.people.get(id); if (u) this.ranking.add(u, Math.round(this.cfg.points.vote / 2), 'Votou no desempate'); }
      let key, broken = false;
      if (res.winners.length === 1) key = res.winners[0];
      else { const pool = res.winners.length ? res.winners : keys; key = pool[Math.floor(Math.random() * pool.length)]; broken = true; }
      // une votos das duas rodadas para pistas/pontos de desafio
      const merged = { ...res, byKey: mergeBy(this.lastRes?.byKey, res.byKey) };
      this.decide(key, merged, { tieBroken: broken });
    });
  }

  noVotes() {
    const n = this.node;
    this.ticker = 'Ninguém votou… o destino decidiu!';
    if (n.noVote) return this.consequence({ label: 'Sem votos', key: '0', auto: true }, { ...n.noVote }, null);
    const pool = n.autoOption !== undefined ? [this.options[Math.min(n.autoOption, this.options.length - 1)]] : this.options;
    const opt = pool[Math.floor(Math.random() * pool.length)];
    this.decide(opt.key, null, { auto: true });
  }

  /** Revela a opção vencedora e depois executa a consequência. */
  decide(key, res, flags = {}) {
    const opt = this.options.find((o) => o.key === key) || this.options[0];
    const outcome = this.story.resolve(opt, this.ctx());
    const last = this.decisions[this.decisions.length - 1];
    if (last) { last.choice = opt.label; last.votes = res?.total || 0; last.auto = !!flags.auto; }
    this.result = { key: opt.key, label: opt.label, dir: opt.dir, auto: !!flags.auto, tieBroken: !!flags.tieBroken, counts: res?.counts };
    this.log.info(`Decisão: "${opt.label}" (${res?.total || 0} votos${flags.auto ? ', automática' : ''}${flags.tieBroken ? ', desempate aleatório' : ''})`);
    this.setPhase('reveal', this.T('reveal'), () => this.consequence(opt, outcome, res));
  }

  // ======================= consequências =======================
  consequence(opt, out, res) {
    const fx = applyOutcome(this, out);
    const text = [fill(out.text || '', this.world), ...fx.notes].filter(Boolean).join(' ');
    this.result = {
      ...(this.result || {}), key: opt.key, label: opt.label, dir: out.stay ? null : opt.dir, auto: opt.auto || this.result?.auto,
      title: out.title || null, text, anim: out.anim || (fx.changed.life < 0 ? 'hit' : fx.gained.length ? 'pickup' : 'idle'), after: out.after,
      fx: out.fx || [], run: !!out.run, walk: out.walk, effects: fx.changed, gained: fx.gained, lost: fx.lost, used: fx.used,
      actorAnims: out.actorAnims, removeActors: out.removeActors, resultKey: this.key('c'),
    };
    // pontos: pista e desafios
    const winners = (res?.byKey?.[opt.key] || []).map((id) => this.people.get(id)).filter(Boolean);
    const mult = this.round?.double ? 2 : 1;
    if (out.clue && winners.length) {
      for (const u of winners) this.ranking.add(u, this.cfg.points.clue * mult, 'Encontrou uma pista');
      this.result.clueUsers = winners.length; this.result.cluePoints = this.cfg.points.clue * mult;
      this.ticker = `Pista encontrada! +${this.cfg.points.clue * mult} para ${winners.length} pessoa(s)`;
    }
    if (this.round?.challenge && res) {
      const all = res.voters.map((id) => this.people.get(id)).filter(Boolean);
      for (const u of all) this.ranking.add(u, this.cfg.points.challenge * mult, 'Participou de um desafio');
      if (out.points) for (const u of winners) this.ranking.add(u, out.points * mult, 'Desafio vencido');
    }
    // previsão
    if (this.prediction) {
      const ans = out.reveal || this.prediction.options[Math.floor(Math.random() * this.prediction.options.length)].key;
      const label = this.prediction.options.find((o) => o.key === ans)?.label || '';
      const ok = (this.prediction.byKey[ans] || []).map((id) => this.people.get(id)).filter(Boolean);
      for (const u of ok) this.ranking.add(u, this.cfg.points.prediction, 'Acertou a previsão');
      this.result.prediction = { answerKey: ans, label, points: this.cfg.points.prediction, winners: ok.slice(0, 20).map((u) => this.people.public(u)), count: ok.length };
      this.prediction = null;
    }
    this.emitRankUps();
    if (out.flag) this.flags.add(out.flag);
    if (out.mods) Object.assign(this.nextMods, out.mods);
    const lifeBefore = this.stats.get('life');
    const phase = out.end && !this.stats.dead ? 'consequence' : 'consequence';
    this.setPhase(phase, this.T('consequence') + (fx.gained.length ? 1500 : 0), () => this.afterConsequence(out, lifeBefore));
  }

  afterConsequence(out) {
    if (this.stats.dead) {
      if (this.inv.has('amulet')) {
        this.inv.remove('amulet'); this.stats.set('life', 45);
        return this.instantEvent({ title: 'O Medalhão brilhou!', text: 'Quando tudo parecia perdido, o *Medalhão da Vida* se quebrou e devolveu o herói à luta!', fx: ['magic', 'flashWhite'], anim: 'standUp', effects: { life: 45 }, used: ['amulet'] }, () => this.goNext(out.next));
      }
      return this.defeat();
    }
    if (out.end) return this.victory();
    if (this.node?.kind === 'rescue') return this.goNext();
    // evento surpresa?
    const ev = this.cfg.events !== false && !out.next && this.chapter - this.lastEventAt >= 2 && Math.random() < (this.cfg.eventChance ?? 0.3)
      ? this.events.pick(this.world, this.ctx(), this.scene?.set) : null;
    if (ev) { this.lastEventAt = this.chapter; return this.runEvent(ev); }
    this.goNext(out.next);
  }

  runEvent(ev) {
    this.log.info(`Evento surpresa: ${ev.title}`);
    if (ev.options) {
      // evento com decisão: vira uma mini-cena no mesmo cenário
      const node = { ...ev, id: ev.id, quick: true, fast: ev.fast, set: null };
      return this.goScene(node, { keepSet: true });
    }
    const out = { progress: 0, energy: ev.energy ?? 0, danger: ev.danger ?? 0, ...ev };
    const fx = applyOutcome(this, out);
    this.instantEvent({ ...ev, text: [fill(ev.text, this.world), ...fx.notes].join(' '), effects: fx.changed, gained: fx.gained, lost: fx.lost, used: fx.used }, () => this.goNext(ev.next));
  }

  instantEvent(e, then) {
    this.event = { key: this.key('e'), title: e.title, text: fill(e.text, this.world), fx: e.fx || [], anim: e.anim, effects: e.effects || {}, gained: e.gained || [], lost: e.lost || [], used: e.used || [] };
    this.ticker = `Evento: ${e.title}`;
    if (e.mods) Object.assign(this.nextMods, e.mods);
    this.setPhase('event', this.T('event'), () => (this.stats.dead ? this.defeat() : then()));
  }

  defeat() {
    this.log.info('Derrota — abrindo votação de resgate');
    this.result = { key: '0', label: 'Derrota', title: 'Derrota…', text: 'O herói caiu! Mas a história ainda não acabou… o chat vai decidir o destino dele.', anim: 'death', fx: ['flashRed', 'smoke'], effects: {}, gained: [], lost: [], resultKey: this.key('d') };
    this.ticker = 'O herói caiu! Votação de resgate a seguir';
    this.setPhase('defeat', this.T('defeat'), () => this.goScene({ ...RESCUE_NODE }, { keepSet: true }));
  }

  victory() {
    const w = this.world;
    const end = (w.endings || []).find((e) => checkCond(e.if, this.ctx())) || { title: 'Vitória!', text: 'A aventura terminou com o herói vitorioso!' };
    const top = this.ranking.publicTop(3);
    this.result = { key: 'v', title: end.title, ending: end.title, text: fill(end.text, w) + (top.length ? ` Grandes heróis do chat: ${top.map((t) => t.name).join(', ')}!` : ''), anim: 'cheer', after: 'cheer', fx: ['victory', 'flashGold'], effects: {}, gained: [], lost: [], resultKey: this.key('v') };
    this.ticker = `${end.title} — ${w.name} concluído!`;
    this.log.info(`Vitória em ${w.name}: ${end.title}`);
    this.decisions.push({ t: Date.now(), world: w.id, scene: 'FINAL', choice: end.title });
    if (this.decisions.length > 300) this.decisions.shift();
    this.setPhase('victory', this.T('victory'), () => this.newAdventure());
  }

  // ======================= pontos =======================
  awardParticipation(res) {
    if (!res || !MAIN_KINDS.has(res.kind)) return;
    const users = res.voters.map((id) => this.people.get(id)).filter(Boolean);
    const pts = this.round?.double ? { ...this.cfg.points, vote: this.cfg.points.vote * 2, streak: this.cfg.points.streak * 2 } : this.cfg.points;
    this.ranking.awardParticipation(users, pts);
    this.emitRankUps();
  }
  emitRankUps() {
    for (const up of this.ranking.rankChanges()) {
      const u = this.people.get(up.id) || this.ranking.scores.get(up.id);
      if (u) this.emit('fx', { kind: 'rankUp', user: this.people.public(u) || { id: u.id, name: u.name, avatar: u.avatar }, pos: up.pos });
    }
  }

  // ======================= chat =======================
  onChat(ev) {
    const u = this.people.upsert(ev);
    if (this.paused) return;
    if (this.phase === 'riddle') return this.checkRiddle(u, ev.text);
    if (!this.voting.isOpen) return;
    const r = this.voting.cast(u, ev.text);
    if (!r || r.repeat) return;
    this.pendingVoters.push({ id: u.id, name: u.name, avatar: u.avatar, choice: r.choice, changed: r.changed });
    if (!this.voteFlush) this.voteFlush = this.clock.setTimeout(() => this.flushVotes(), 120);
  }
  flushVotes() {
    this.voteFlush = null;
    if (!this.round) return;
    const counts = this.voting.counts(), total = this.voting.total;
    this.round.counts = counts; this.round.total = total; this.round.participants = total;
    const voters = this.pendingVoters.splice(0);
    const seen = new Set(); const uniq = [];
    for (let i = voters.length - 1; i >= 0; i--) { if (!seen.has(voters[i].id)) { seen.add(voters[i].id); uniq.unshift(voters[i]); } }
    this.emit('vote', { roundId: this.round.id, counts, total, participants: total, voters: uniq.slice(-24) });
  }

  // ======================= enigma =======================
  openRiddle() {
    const r = this.node.riddle;
    const ms = this.T('riddle');
    this.openRound('riddle', [], ms, 'Qual é a resposta?', { riddle: r.q, hint: mask(r.answers[0], 0) });
    this.voting.round = null;
    this.riddle = { answers: r.answers.map(norm), solvers: [], solved: new Set(), hintStep: 0 };
    this.setPhase('riddle', ms, () => this.closeRiddle());
    // dicas progressivas
    const tick = (step) => this.clock.setTimeout(() => {
      if (this.phase !== 'riddle' || !this.riddle || this.riddle.hintStep >= step) return;
      this.riddle.hintStep = step; this.round.hint = mask(r.answers[0], step);
      this.emit('fx', { kind: 'riddleHint', hint: this.round.hint });
    }, ms * (step / 3));
    tick(1); tick(2);
  }
  checkRiddle(u, text) {
    const R = this.riddle; if (!R || R.solved.has(u.id)) return;
    const t = norm(text);
    if (!t) return;
    const words = t.split(/\s+/);
    const ok = R.answers.some((a) => t === a || (a.split(' ').length === 1 ? words.includes(a) : t.includes(a)));
    if (!ok) return;
    R.solved.add(u.id); R.solvers.push(u.id);
    const pts = this.cfg.points.riddle + (R.solvers.length === 1 ? this.cfg.points.riddleFirst : 0);
    this.ranking.add(u, pts, R.solvers.length === 1 ? 'Primeiro a resolver o enigma' : 'Resolveu o enigma');
    this.round.total = R.solvers.length; this.round.participants = R.solvers.length;
    this.emit('fx', { kind: 'riddleSolver', user: this.people.public(u), first: R.solvers.length === 1 });
    this.emit('vote', { roundId: this.round.id, counts: {}, total: R.solvers.length, participants: R.solvers.length });
    this.emitRankUps();
  }
  closeRiddle() {
    const R = this.riddle; const n = this.node;
    const solved = R.solvers.length > 0;
    const first = solved ? this.people.get(R.solvers[0]) : null;
    const out = { ...(solved ? n.riddle.success : n.riddle.fail) };
    out.text = (solved ? `*${first.name}* foi o primeiro a acertar: "${n.riddle.answers[0]}"! ` : `Ninguém acertou! A resposta era "${n.riddle.answers[0]}". `) + (out.text || '');
    this.riddle = null;
    this.result = { key: solved ? '1' : '0', label: solved ? 'Enigma resolvido!' : 'Enigma sem resposta' };
    this.consequence({ key: solved ? '1' : '0', label: this.result.label }, out, null);
  }

  // ======================= estado público =======================
  publicState() {
    const w = this.world;
    const users = this.people.users;
    const round = this.round ? { ...this.round, voters: this.voting.round?.id === this.round.id ? this.voting.recentVoters(users, 12) : [] } : null;
    if (round && this.voting.round?.id === round.id) { round.counts = this.voting.counts(); round.total = this.voting.total; round.participants = round.total; }
    return {
      phase: this.paused ? 'paused' : this.phase, phaseEnd: this.phaseEnd, paused: this.paused,
      world: w ? { id: w.id, name: w.name, hero: w.hero } : null, chapter: this.chapter, adventure: this.adventures,
      scene: this.scene, round: ['vote', 'predict', 'tiebreak', 'riddle', 'reveal'].includes(this.phase) || this.paused ? round : (this.phase === 'reveal' ? round : null),
      result: ['reveal', 'consequence', 'defeat', 'victory'].includes(this.phase) ? this.result : null,
      event: this.phase === 'event' ? this.event : null,
      stats: this.stats.toJSON(), inventory: this.inv.items.map((id) => ({ id })),
      ranking: this.ranking.publicTop(10), ticker: this.ticker, participantsTotal: this.people.count,
    };
  }
  broadcast() { this.emit('state', this.publicState()); }

  // ======================= salvamento =======================
  toJSON() {
    return {
      world: this.world?.id, worldIndex: this.worlds.index, stats: this.stats.toJSON(), inv: this.inv.toJSON(), story: this.story.toJSON(),
      flags: [...this.flags], chapter: this.chapter, adventures: this.adventures, nodeId: this.node?.id, decisions: this.decisions.slice(-100), ticker: this.ticker,
    };
  }
  /** Restaura a aventura salva e recomeça a partir da cena em que parou. */
  restore(d) {
    if (!d?.world || !this.worlds.get(d.world)) return false;
    this.worlds.set(d.world, d.worldIndex);
    this.stats.reset(d.stats); this.inv.items = (d.inv || []).filter((i) => this.items[i]);
    this.story.load(d.story); this.flags = new Set(d.flags || []); this.chapter = Math.max(0, (d.chapter || 1) - 1); this.adventures = d.adventures || 1;
    this.decisions = d.decisions || [];
    const node = this.world.nodes.find((n) => n.id === d.nodeId) || this.shared.find((n) => n.id === d.nodeId);
    this.log.info(`Aventura restaurada: ${this.world.name}, capítulo ${d.chapter}`);
    if (this.stats.dead) { this.defeat(); return true; }
    if (node && !node.kind) this.goScene(node); else this.goNext();
    return true;
  }
}

// ---------- aplicação de consequências ----------
export function applyOutcome(g, out) {
  const notes = [], gained = [], lost = [], used = [];
  const fx = { life: out.life || 0, energy: out.energy || 0, courage: out.courage || 0, coins: out.coins || 0, danger: out.danger || 0, progress: out.progress ?? (out.end ? 0 : (g.world?.step ?? 9)) };
  if (out.coinsPct) fx.coins += Math.round(g.stats.get('coins') * out.coinsPct / 100);
  // itens que protegem automaticamente
  if (fx.life < 0 && out.blockable !== false && g.inv.has('shield') && fx.life <= -15 && Math.random() < 0.5) {
    fx.life = Math.round(fx.life / 3); notes.push('O *Escudo* absorveu boa parte do golpe!');
  }
  if (out.use && g.inv.has(out.use)) { g.inv.remove(out.use); used.push(out.use); }
  for (const id of out.lose || []) {
    if (id === 'random') { const r = g.inv.removeRandom(['amulet']); if (r) lost.push(r); }
    else if (g.inv.remove(id)) lost.push(id);
  }
  for (const id of out.gain || []) {
    const r = g.inv.add(id);
    if (r.ok) { gained.push(id); if (r.dropped) { lost.push(r.dropped); notes.push(`(A mochila estava cheia: ${g.items[r.dropped].name} ficou para trás.)`); } }
    else if (r.full) { fx.coins += 8; notes.push(`(Mochila cheia: o herói vendeu ${g.items[id].name} por 8 moedas.)`); }
  }
  if (gained.includes('treasure') && g.inv.count() >= 6) { g.inv.remove('treasure'); fx.coins += 40; notes.push('O tesouro virou *40 moedas*!'); }
  // desgaste da jornada
  fx.energy += out.energy === undefined ? -4 : 0;
  fx.danger += out.danger === undefined ? -2 : 0;
  if (g.inv.has('map') && fx.progress > 0 && Math.random() < 0.3) { fx.progress += 5; notes.push('O *Atlas Antigo* mostrou um atalho!'); }
  if (g.stats.get('energy') + fx.energy <= 0) { fx.life -= 6; notes.push('[-O herói está exausto e perde vida.]'); }
  const changed = g.stats.apply(fx);
  // uso automático de itens
  if (g.stats.get('life') > 0 && g.stats.get('life') <= 30 && g.inv.has('potion')) {
    g.inv.remove('potion'); used.push('potion'); const c = g.stats.apply({ life: 35 }); changed.life = (changed.life || 0) + (c.life || 0); notes.push('[+A Poção de Cura foi usada automaticamente!]');
  }
  if (g.stats.get('energy') <= 15) {
    const it = g.inv.has('elixir') ? 'elixir' : g.inv.has('food') ? 'food' : null;
    if (it) { g.inv.remove(it); used.push(it); const c = g.stats.apply({ energy: 35 }); changed.energy = (changed.energy || 0) + (c.energy || 0); notes.push(`[+${g.items[it].name} recuperou a energia!]`); }
  }
  return { changed, gained, lost, used, notes };
}

function pubOpt(o) { return { key: o.key, label: o.label, desc: o.desc || '', dir: o.dir, req: o.reqLabel || null, locked: !!o.locked }; }
function mergeBy(a = {}, b = {}) { const out = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = [...new Set([...(out[k] || []), ...v])]; return out; }
export function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function mask(word, step) {
  const w = String(word).toUpperCase();
  return [...w].map((c, i) => (c === ' ' ? ' ' : (i === 0 && step >= 1) || (i === w.length - 1 && step >= 2) || (step >= 2 && i === Math.floor(w.length / 2)) ? c : '_')).join('');
}
function fill(t, w) { return String(t || '').replace(/\{hero\}/g, w?.heroName || 'o herói').replace(/\{world\}/g, w?.name || ''); }
function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
