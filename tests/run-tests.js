// run-tests.js — testes obrigatórios do motor do jogo (rode com: npm test)
import { GameManager } from '../src/GameManager.js';
import { DEFAULT_CONFIG, mergeConfig } from '../src/config.js';
import { WORLDS, ITEMS, EVENTS, SHARED } from '../src/content/index.js';
import { parseChoice } from '../src/VotingSystem.js';
import { TikTokChatConnector, normalizeChat } from '../src/TikTokChatConnector.js';
import { SimulatedChat } from '../src/SimulatedChat.js';

// ---------- relógio falso (acelera o tempo) ----------
class FakeClock {
  constructor() { this.t = 1_000_000; this.q = []; this.id = 0; }
  now() { return this.t; }
  setTimeout(fn, ms) { const id = ++this.id; this.q.push({ id, at: this.t + Math.max(0, ms), fn }); return id; }
  clearTimeout(id) { this.q = this.q.filter((x) => x.id !== id); }
  advance(ms) {
    const end = this.t + ms;
    for (;;) {
      this.q.sort((a, b) => a.at - b.at || a.id - b.id);
      const next = this.q[0];
      if (!next || next.at > end) break;
      this.q.shift(); this.t = next.at; next.fn();
    }
    this.t = end;
  }
}
const silent = { info() {}, warn() {}, error(m, e) { console.error('   [erro do jogo]', m, e?.message || e || ''); errors++; }, debug() {} };
let errors = 0;
function makeGame(patch = {}) {
  const clock = new FakeClock();
  const cfg = mergeConfig(DEFAULT_CONFIG, { events: false, predictions: false, challenges: true, ...patch });
  const g = new GameManager({ log: silent, config: cfg, worlds: WORLDS, shared: SHARED, items: ITEMS, events: EVENTS, clock });
  const states = []; const votes = [];
  g.on('state', (s) => states.push(s)); g.on('vote', (v) => votes.push(v));
  return { g, clock, cfg, states, votes };
}
const user = (i) => ({ id: 'u' + i, uniqueId: 'user' + i, name: 'Usuário ' + i, avatar: '', msgId: '' });
const say = (g, i, text) => g.onChat({ ...user(i), text, msgId: 'm' + Math.random() });
/** Avança até a fase indicada (ou falha). */
function until(env, phase, max = 120000) {
  const { g, clock } = env; let t = 0;
  while (g.phase !== phase && t < max) { clock.advance(250); t += 250; }
  if (g.phase !== phase) throw new Error(`não chegou na fase "${phase}" (está em "${g.phase}")`);
}
function startAt(env, nodeId, world = 'medieval') {
  const { g } = env;
  g.start(world);
  const node = g.world.nodes.find((n) => n.id === nodeId) || g.shared.find((n) => n.id === nodeId);
  if (node) g.goScene(node);
  until(env, 'vote');
}

let pass = 0, fail = 0;
const results = [];
function test(name, fn) {
  try { fn(); pass++; results.push(`  ✔ ${name}`); }
  catch (e) { fail++; results.push(`  ✘ ${name}\n      → ${e.message}`); }
}
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'valor'}: esperado ${JSON.stringify(b)}, recebido ${JSON.stringify(a)}`); }
function ok(v, msg) { if (!v) throw new Error(msg || 'condição falsa'); }

// =================== TESTES OBRIGATÓRIOS ===================
test('1. Um espectador votando', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '2');
  eq(env.g.voting.counts(), { 1: 0, 2: 1, 3: 0 }, 'contagem');
  until(env, 'reveal');
  eq(env.g.result.key, '2', 'opção vencedora');
});

test('2. Vários espectadores votando (maioria vence)', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  for (let i = 0; i < 7; i++) say(env.g, i, '3');
  for (let i = 7; i < 10; i++) say(env.g, i, '1');
  for (let i = 10; i < 12; i++) say(env.g, i, '2');
  eq(env.g.voting.counts(), { 1: 3, 2: 2, 3: 7 }, 'contagem');
  eq(env.g.voting.total, 12, 'total');
  until(env, 'reveal');
  eq(env.g.result.key, '3', 'maioria');
});

test('3. Um espectador mudando de voto (substitui o anterior)', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '1'); say(env.g, 1, '3');
  eq(env.g.voting.counts(), { 1: 0, 2: 0, 3: 1 }, 'voto substituído');
  eq(env.g.voting.total, 1, 'continua 1 participante');
  say(env.g, 1, '3'); say(env.g, 1, '3!!');
  eq(env.g.voting.total, 1, 'sem duplicidade');
  env.clock.advance(200);
  const v = env.votes.at(-1); ok(v.voters.some((x) => x.id === 'u1' && x.choice === '3'), 'tela recebeu a troca de voto');
});

test('4. Dois ou mais participantes na mesma opção', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '1'); say(env.g, 2, '1'); say(env.g, 3, 'opção 1');
  eq(env.g.voting.counts()['1'], 3, 'três votos na opção 1');
});

test('5. Empate → votação relâmpago só entre as empatadas', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '1'); say(env.g, 2, '3');
  until(env, 'tiebreak');
  eq(env.g.round.options.map((o) => o.key), ['1', '3'], 'somente opções empatadas');
  ok(env.g.round.endsAt - env.g.round.startsAt <= env.cfg.times.tiebreak, 'tempo relâmpago');
  say(env.g, 5, '2'); // opção 2 não vale no desempate
  eq(env.g.voting.total, 0, 'voto inválido no desempate ignorado');
  say(env.g, 5, '3');
  until(env, 'reveal');
  eq(env.g.result.key, '3', 'desempate decidido');
});

test('5b. Empate também no desempate → destino escolhe entre as empatadas', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '1'); say(env.g, 2, '2');
  until(env, 'tiebreak');
  until(env, 'reveal');
  ok(['1', '2'].includes(env.g.result.key) && env.g.result.tieBroken, 'escolha aleatória entre empatadas');
});

test('6. Ausência de votos não trava a aventura', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  until(env, 'reveal');
  ok(env.g.result.auto, 'decisão automática');
  until(env, 'consequence');
  until(env, 'intro');
  ok(env.g.chapter >= 2, 'próxima cena começou');
});

test('6b. Ausência de votos em desafio usa consequência pré-definida', () => {
  const env = makeGame(); startAt(env, 'med_ambush');
  ok(env.g.node.noVote, 'desafio tem consequência automática');
  const life = env.g.stats.get('life');
  until(env, 'consequence');
  ok(env.g.stats.get('life') < life, 'consequência aplicada');
});

test('7. Encerramento automático da votação no tempo certo', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '1');
  env.clock.advance(env.cfg.times.vote - 500); eq(env.g.phase, 'vote', 'ainda aberta antes do tempo');
  env.clock.advance(800); eq(env.g.phase, 'reveal', 'fechou ao zerar');
  say(env.g, 2, '2'); eq(env.g.lastRes.total, 1, 'voto após o fim não conta');
});

test('8. Execução automática da decisão vencedora', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  say(env.g, 1, '2');
  until(env, 'consequence');
  eq(env.g.result.dir, 'center', 'herói segue o caminho escolhido');
  until(env, 'intro');
  eq(env.g.node.id, 'med_castle_gate', 'história continuou pelo castelo');
});

test('9. Atualização dos atributos', () => {
  const env = makeGame(); startAt(env, 'med_fairy_ring');
  const before = env.g.stats.toJSON();
  say(env.g, 1, '1'); // pedir força: vida +20, coragem +15, moedas -10
  until(env, 'consequence');
  const after = env.g.stats.toJSON();
  eq(after.courage, Math.min(100, before.courage + 15), 'coragem');
  eq(after.coins, Math.max(0, before.coins - 10), 'moedas');
  ok(after.progress > before.progress, 'progresso avançou');
  ok(after.energy < before.energy, 'cansaço da jornada');
});

test('10. Recebimento de itens e opção liberada por item', () => {
  const env = makeGame(); startAt(env, 'med_village');
  say(env.g, 1, '1'); // ouvir a maga → grimório
  until(env, 'consequence');
  ok(env.g.inv.has('spellbook'), 'grimório na mochila');
  ok(env.g.publicState().inventory.some((i) => i.id === 'spellbook'), 'inventário enviado à tela');
  env.g.goScene(env.g.world.nodes.find((n) => n.id === 'med_king'));
  ok(env.g.options.some((o) => o.label === 'Quebrar o feitiço'), 'nova alternativa liberada pelo item');
});

test('11. Atualização do ranking (sem pontos repetidos por spam) e bônus consecutivo', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  for (let k = 0; k < 20; k++) say(env.g, 1, '1');
  say(env.g, 2, '2');
  until(env, 'reveal');
  eq(env.g.ranking.scores.get('u1').points, env.cfg.points.vote, 'só 10 pontos mesmo com 20 mensagens');
  until(env, 'vote');
  say(env.g, 1, '1');
  until(env, 'reveal');
  eq(env.g.ranking.scores.get('u1').points, env.cfg.points.vote * 2 + env.cfg.points.streak, 'bônus de votação consecutiva');
  eq(env.g.publicState().ranking[0].id, 'u1', 'primeiro colocado');
});

test('12. Reconexão do chat (camada independente)', () => {
  const c = new TikTokChatConnector(silent); c.wanted = true; c.username = 'teste';
  const st = []; c.on('status', (s) => st.push(s.status));
  c.scheduleReconnect('Conexão perdida');
  eq(c.status, 'waiting', 'aguardando reconexão'); ok(c.retryTimer, 'nova tentativa agendada');
  clearTimeout(c.retryTimer); clearInterval(c.watchdog);
  const got = []; c.on('chat', (e) => got.push(e));
  const raw = { common: { msgId: '777' }, user: { userId: '42', uniqueId: 'fulano', nickname: 'Fulano', profilePicture: { url: ['https://x/a.jpg'] } }, comment: '2' };
  c.onChat(raw); c.onChat(raw);
  eq(got.length, 1, 'evento duplicado descartado');
  eq([got[0].id, got[0].name, got[0].avatar, got[0].text], ['42', 'Fulano', 'https://x/a.jpg', '2'], 'nome, id, foto e texto');
  const v3 = normalizeChat({ common: { msgId: '9', createTime: '1764000000000' }, user: { id: '5', displayId: 'bia', nickname: 'Bia', avatarThumb: { urlList: ['https://y/b.webp'] } }, content: '1' });
  eq([v3.id, v3.uniqueId, v3.avatar, v3.text], ['5', 'bia', 'https://y/b.webp', '1'], 'formato novo da biblioteca');
  // o jogo continua sem chat
  const env = makeGame(); let scenes = 0; env.g.on('state', (s) => { if (s.phase === 'intro') scenes++; });
  env.g.start('medieval'); env.clock.advance(10 * 60 * 1000);
  ok(scenes >= 8, `aventura seguiu sozinha sem chat (${scenes} cenas em 10 min)`);
});

test('13. Grande quantidade de participantes (5.000 espectadores)', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  const t0 = performance.now();
  for (let i = 0; i < 5000; i++) say(env.g, i, String((i % 3) + 1));
  for (let i = 0; i < 1000; i++) say(env.g, i, '1'); // mil trocas de voto
  const ms = performance.now() - t0;
  eq(env.g.voting.total, 5000, 'total de participantes');
  eq(env.g.voting.counts()['1'], 1667 + 666, 'contagem após trocas');
  env.clock.advance(200);
  ok(env.votes.at(-1).voters.length <= 24, 'tela recebe lote limitado (desempenho)');
  ok(ms < 1500, `processou 6.000 mensagens em ${ms.toFixed(0)}ms`);
});

test('14. Reinício da aventura', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  env.g.stats.apply({ life: -50, coins: 30 }); env.g.inv.add('key');
  env.g.start('terror');
  eq(env.g.world.id, 'terror', 'mundo selecionado');
  eq(env.g.stats.get('life'), 100, 'vida restaurada');
  ok(!env.g.inv.has('key') && env.g.inv.has('lantern'), 'inventário reiniciado com itens iniciais');
  eq(env.g.phase, 'intro', 'nova cena em apresentação');
});

test('15. Funcionamento contínuo (6 horas simuladas, todos os mundos, eventos e desafios)', () => {
  const env = makeGame({ events: true, eventChance: 0.4, predictions: true });
  const g = env.g;
  const sim = new SimulatedChat(); sim.makeUsers(60);
  const ctx = () => { const r = g.voting.round; if (g.phase === 'riddle') return { kind: 'riddle', answers: g.node?.riddle?.answers || [] }; return r?.open ? { kind: r.kind, keys: r.keys } : {}; };
  sim.ctx = ctx; sim.on('chat', (e) => g.onChat(e));
  g.start('medieval');
  const seen = new Set(); const phases = new Set(); let victories = 0, defeats = 0, last = '';
  g.on('state', (s) => { phases.add(s.phase); if (s.phase !== last) { if (s.phase === 'victory') victories++; if (s.phase === 'defeat') defeats++; last = s.phase; } if (s.world) seen.add(s.world.id); });
  const HOURS = 6;
  for (let t = 0; t < HOURS * 3600 * 1000; t += 1000) {
    env.clock.advance(1000);
    for (let k = 0; k < 2; k++) if (Math.random() < 0.6) sim.step();
  }
  ok(errors === 0, `${errors} erro(s) durante a execução`);
  ok(seen.size >= 4, `passou por ${seen.size} mundos`);
  for (const p of ['intro', 'vote', 'reveal', 'consequence']) ok(phases.has(p), `fase ${p} ocorreu`);
  ok(phases.has('tiebreak') || phases.has('predict'), 'desempates/previsões ocorreram');
  ok(victories >= 2, `${victories} vitórias`);
  ok(g.decisions.length <= 300, 'histórico limitado (memória)');
  ok(g.ranking.history.length <= 2000, 'histórico de pontos limitado');
  results.push(`      (${victories} vitórias, ${defeats} derrotas/resgates, ${seen.size} mundos, capítulo ${g.chapter}, fases: ${[...phases].join(', ')})`);
});

// =================== EXTRAS ===================
test('Extra: mensagens que não são votos são ignoradas', () => {
  const keys = ['1', '2', '3'];
  eq(['1', ' 2 ', '3!', 'opção 2', 'opcao 3', '#1', '2️⃣', '3⃣', '111', 'vou no 2', '1 🔥', 'dois', 'Três!', '１'].map((t) => parseChoice(t, keys)), ['1', '2', '3', '2', '3', '1', '2', '3', '1', '2', '1', '2', '3', '1'], 'válidos');
  eq(['4', '12', '1 2', 'oi', 'vou de 1 e 2', '', '0', 'quatro', '@ana123 1'].map((t) => parseChoice(t, keys)), [null, null, null, null, null, null, null, null, null], 'inválidos');
});

test('Extra: enigma resolvido pelo chat dá pontos (primeiro ganha bônus)', () => {
  const env = makeGame(); env.g.start('medieval');
  env.g.goScene({ id: 'teste_riddle', challenge: 'riddle', set: 'hall' });
  until(env, 'riddle');
  const ans = env.g.node.riddle.answers[0];
  say(env.g, 1, 'acho que é ' + ans); say(env.g, 2, ans.toUpperCase()); say(env.g, 3, 'nada');
  eq(env.g.riddle.solvers, ['u1', 'u2'], 'quem acertou');
  until(env, 'consequence');
  eq(env.g.ranking.scores.get('u1').points, env.cfg.points.riddle + env.cfg.points.riddleFirst, 'pontos do primeiro');
});

test('Extra: previsão separada da votação principal concede pontos a quem acertou', () => {
  const env = makeGame({ predictions: true }); env.g.start('medieval');
  env.g.goScene(env.g.world.nodes.find((n) => n.id === 'med_cave'));
  until(env, 'predict');
  say(env.g, 1, '1'); say(env.g, 2, '2'); say(env.g, 3, '3');
  until(env, 'vote');
  say(env.g, 9, '3'); // voltar devagar → urso (2)
  until(env, 'consequence');
  const p = env.g.result.prediction; ok(p, 'previsão revelada');
  const right = p.answerKey; const id = { 1: 'u1', 2: 'u2', 3: 'u3' }[right];
  eq(env.g.ranking.scores.get(id)?.points, env.cfg.points.prediction, 'acertou ganhou 20');
});

test('Extra: vida zero → derrota → votação de resgate', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  env.g.stats.set('life', 5);
  env.g.inv.clear();
  say(env.g, 1, '3'); // caverna (pode machucar) — forçamos dano:
  until(env, 'consequence'); env.g.stats.set('life', 0);
  until(env, 'defeat');
  until(env, 'vote');
  eq(env.g.node.id, 'rescue', 'votação de resgate');
  say(env.g, 1, '2');
  until(env, 'consequence');
  ok(env.g.stats.get('life') > 0, 'herói voltou à vida');
});

test('Extra: Medalhão da Vida salva da derrota', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  env.g.inv.add('amulet'); say(env.g, 1, '1');
  until(env, 'consequence'); env.g.stats.set('life', 0);
  until(env, 'event');
  ok(env.g.stats.get('life') > 0 && !env.g.inv.has('amulet'), 'medalhão usado');
});

test('Extra: chefe final → vitória → nova aventura no próximo mundo', () => {
  const env = makeGame(); env.g.start('medieval');
  env.g.goScene(env.g.world.boss);
  until(env, 'vote');
  const opt = env.g.options.find((o) => o.label === 'Atacar com tudo') ? null : null;
  // força a vitória: dá a pista do ponto fraco e vota nela
  env.g.flags.add('knows_weakness'); env.g.goScene(env.g.world.boss); until(env, 'vote');
  const k = env.g.options.find((o) => o.label === 'Abrir as janelas').key;
  say(env.g, 1, k);
  until(env, 'victory');
  ok(env.g.result.ending, 'final especial');
  until(env, 'intro');
  eq(env.g.world.id, 'terror', 'próximo mundo');
});

test('Extra: pausar e continuar mantém o tempo restante', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  env.clock.advance(10000); env.g.pause();
  env.clock.advance(60000); eq(env.g.phase, 'vote', 'não andou pausado');
  env.g.resume(); env.clock.advance(env.cfg.times.vote - 10000 - 500); eq(env.g.phase, 'vote', 'ainda votando');
  env.clock.advance(1500); eq(env.g.phase, 'reveal', 'terminou no tempo');
});

test('Extra: salvar e restaurar a aventura', () => {
  const env = makeGame(); startAt(env, 'med_crossroads');
  env.g.inv.add('key'); env.g.stats.apply({ coins: 33 });
  const data = JSON.parse(JSON.stringify(env.g.toJSON()));
  const env2 = makeGame(); ok(env2.g.restore(data), 'restaurou');
  ok(env2.g.inv.has('key'), 'inventário'); eq(env2.g.stats.get('coins'), env.g.stats.get('coins'), 'moedas');
});

test('Extra: todas as cenas de todos os mundos têm opções e consequências válidas', () => {
  const sets = new Set(['forest_crossroads', 'forest_night', 'castle_gate', 'castle_hall', 'cave', 'cave_alien', 'village', 'camp_night', 'graveyard', 'mansion', 'beach', 'space_base', 'city_night', 'ruins', 'kitchen', 'dungeon']);
  const env = makeGame();
  for (const w of WORLDS) {
    env.g.start(w.id);
    for (const n of [...w.nodes, w.boss, ...SHARED]) {
      env.g.goScene({ ...n });
      ok(sets.has(env.g.scene.set), `${w.id}/${n.id}: cenário "${env.g.scene.set}" existe`);
      if (!env.g.node.riddle) ok(env.g.options.length >= 2, `${w.id}/${n.id}: tem pelo menos 2 opções`);
      for (const o of env.g.node.options || []) for (const out of o.outcomes || []) {
        for (const it of [...(out.gain || []), ...(out.lose || []).filter((x) => x !== 'random')]) ok(ITEMS[it], `${n.id}: item ${it} existe`);
        if (out.next) ok(w.nodes.some((x) => x.id === out.next), `${n.id}: próxima cena ${out.next} existe`);
      }
    }
    ok(w.endings?.length, `${w.id}: tem finais`);
  }
});

console.log('\n=== A ÚLTIMA ESCOLHA — TESTES ===');
console.log(results.join('\n'));
console.log(`\n${pass} passaram, ${fail} falharam\n`);
process.exit(fail ? 1 : 0);
