// mock.js — estado de demonstração para conferir o visual sem servidor (somente testes)
const NAMES = ['ana.luz', 'Pedro_Gamer', 'marina✨', 'joaozinho77', 'Bia Santos', 'leo_dark', 'Carol', 'ThiagoRPG', 'nanda', 'rafa.br', 'Duda', 'Kaique'];
function av(i) {
  const c = ['#e2557a', '#4f8cff', '#2fbf8f', '#f2a33a', '#9b6bff', '#ff6b4a'][i % 6];
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><radialGradient id="g" cx=".35" cy=".3"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="${c}"/></radialGradient></defs><rect width="64" height="64" fill="url(#g)"/><circle cx="32" cy="26" r="12" fill="#fff" opacity=".85"/><path d="M10 62c3-14 12-20 22-20s19 6 22 20z" fill="#fff" opacity=".85"/></svg>`);
}
export function MOCK(net, mode) {
  const now = Date.now();
  const voters = NAMES.map((n, i) => ({ id: 'u' + i, name: n, avatar: av(i), choice: String((i % 3) + 1) }));
  const s = {
    phase: 'vote', world: { id: 'medieval', hero: 'Knight' }, chapter: 1,
    scene: { key: 's1', id: 'med_crossroads', title: 'A Encruzilhada', set: 'forest_crossroads', text: 'O cavaleiro chega a uma bifurcação. Três caminhos se abrem à sua frente…', actors: [] },
    round: { id: 'r1', kind: 'vote', question: 'Qual caminho o herói deve seguir?', startsAt: now, endsAt: now + 30000, total: 12, participants: 37,
      counts: { 1: 5, 2: 4, 3: 3 },
      options: [{ key: '1', label: 'Floresta Misteriosa', desc: 'Luzes azuis dançam entre as árvores', dir: 'left' }, { key: '2', label: 'Castelo Abandonado', desc: 'Torres silenciosas no alto da colina', dir: 'center' }, { key: '3', label: 'Caverna Escura', desc: 'Um brilho de tocha na entrada', dir: 'right', req: 'Lanterna' }],
      voters },
    stats: { life: 82, energy: 64, courage: 55, coins: 37, danger: 30, progress: 18 },
    inventory: [{ id: 'sword' }, { id: 'map' }, { id: 'potion' }, { id: 'key' }],
    ranking: voters.slice(0, 10).map((v, i) => ({ ...v, points: 240 - i * 17 })),
    ticker: 'Bia Santos encontrou uma pista! +30', participantsTotal: 37,
  };
  const catalog = { items: {
    sword: { name: 'Espada', model: 'gear/sword_1handed.gltf', rot: [0, 0, 0.6] }, map: { name: 'Mapa', model: 'dungeon/banner_patternA_yellow.gltf.glb' },
    potion: { name: 'Poção', model: 'dungeon/bottle_A_labeled_green.gltf.glb' }, key: { name: 'Chave Misteriosa', model: 'dungeon/key.gltf.glb', rot: [0.3, 0.4, 0.8] },
  }, worlds: { medieval: { name: 'Reino de Valdoria' } } };
  net.emit('hello', { catalog, s, config: {} });
  let i = 0;
  if (mode === 'live') setInterval(() => {
    const v = voters[i++ % voters.length]; v.choice = String(1 + Math.floor(Math.random() * 3));
    s.round.counts[v.choice]++; s.round.total++;
    net.emit('vote', { roundId: 'r1', counts: s.round.counts, total: s.round.total, voter: v, participants: s.round.total });
  }, 700);
}
