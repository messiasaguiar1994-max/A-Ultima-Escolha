// ChallengeSystem.js — desafios especiais com regras próprias: sobrevivência, enigma, tesouro, sacrifício e tempo
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

export class ChallengeSystem {
  build(node, world, ctx) {
    const C = world.challenges || {};
    const kind = node.challenge;
    if (kind === 'riddle') {
      const list = C.riddles || DEFAULT_RIDDLES;
      const rd = list[Math.floor(Math.random() * list.length)];
      return { ...node, title: node.title || 'Desafio do Enigma', text: node.text || rd.intro || 'Uma porta antiga exibe um enigma. Só quem responder poderá passar!',
        riddle: { q: rd.q, answers: rd.answers,
          success: { text: rd.success || 'A porta se abre com um rangido. Lá dentro, um pequeno tesouro!', coins: 20, gain: [rd.reward || 'map'], courage: 8, progress: 12, anim: 'cheer', fx: ['magic', 'coins'] },
          fail: { text: rd.fail || 'A porta permanece fechada. O herói precisa dar a volta pelo caminho mais longo.', energy: -15, progress: 5, anim: 'sad', after: 'standUp' } } };
    }
    if (kind === 'treasure') {
      const contents = shuffle(['gold', 'monster', 'item']);
      const item = ['amulet', 'spellbook', 'sword', 'shield', 'potion'][Math.floor(Math.random() * 5)];
      const out = { gold: { text: 'O baú estava cheio de moedas de ouro!', coins: 35, fx: ['coins', 'flashGold'], anim: 'cheer', reveal: '1', points: 15 },
        monster: { text: 'Um esqueleto saltou de dentro do baú e atacou!', life: -18, danger: 10, fx: ['damage', 'shake'], anim: 'hit', reveal: '2', actorAnims: {} },
        item: { text: 'Dentro do baú, um objeto raro brilhava…', gain: [item], fx: ['item'], anim: 'pickup', reveal: '3', points: 15 } };
      const names = ['Baú da esquerda', 'Baú do meio', 'Baú da direita'];
      return { ...node, title: node.title || 'Desafio do Tesouro', text: node.text || 'Três baús idênticos. Um guarda ouro, outro um objeto raro… e um deles esconde um monstro!',
        question: 'Qual baú o herói deve abrir?', props: [{ model: 'dungeon/chest.glb', spot: 'chestL', ry: 0.3 }, { model: 'dungeon/chest.glb', spot: 'chestC' }, { model: 'dungeon/chest.glb', spot: 'chestR', ry: -0.3 }],
        prediction: node.prediction ?? { q: 'O que vocês acham que vai sair do baú escolhido?', options: ['Ouro', 'Um monstro', 'Um objeto raro'] },
        options: names.map((label, i) => ({ label, desc: 'Abrir e torcer', outcomes: [{ ...out[contents[i]], walk: 0.2 }] })) };
    }
    if (kind === 'sacrifice') {
      const s = C.sacrifice || {};
      return { ...node, title: node.title || 'Desafio do Sacrifício', text: node.text || s.text || 'Uma guardiã bloqueia o caminho: "Para passar, deixe algo para trás."',
        question: 'O que o herói vai sacrificar?', options: [
          { label: 'Energia', desc: 'Perder 30 de energia', outcomes: [{ text: 'O herói entrega suas forças. A passagem se abre.', energy: -30, courage: 5, anim: 'useItem' }] },
          { label: 'Moedas', desc: 'Pagar 20 moedas', req: { coins: 20 }, outcomes: [{ text: 'As moedas tilintam na mão da guardiã. Pode passar.', coins: -20, anim: 'interact' }] },
          { label: 'Um objeto', desc: 'Deixar um item da mochila', req: { hasItems: 1 }, outcomes: [{ text: 'O herói abre mão de um objeto querido. A guardiã sorri.', lose: ['random'], courage: 10, anim: 'interact' }] },
          { label: 'Recusar e enfrentar', desc: 'Lutar pela passagem', outcomes: [{ text: 'A guardiã se irrita! Uma luta dura acontece antes da passagem.', life: -22, courage: 12, anim: 'attack', fx: ['damage', 'shake'] }] },
        ] };
    }
    if (kind === 'time') {
      const t = C.time || {};
      return { ...node, title: node.title || 'Desafio do Tempo', text: node.text || t.text || 'O chão começa a tremer e a ponte vai desabar! Decidam antes que o tempo acabe!', fast: true,
        question: t.question || 'Rápido! O que fazer?', noVote: { text: t.noVote || 'Ninguém decidiu a tempo… a ponte desabou com o herói junto!', life: -30, anim: 'hit', fx: ['damage', 'shake', 'smoke'] },
        options: t.options || [
          { label: 'Correr para frente', desc: 'Atravessar antes de cair', outcomes: [{ w: 2, text: 'Um salto heroico! O herói chega do outro lado no último segundo!', courage: 10, progress: 14, anim: 'jump', run: true, points: 10 }, { w: 1, text: 'Por pouco! O herói escorrega e se machuca, mas atravessa.', life: -12, run: true, anim: 'hit' }] },
          { label: 'Voltar correndo', desc: 'Segurança em primeiro lugar', outcomes: [{ text: 'O herói volta a tempo, mas terá de achar outro caminho.', energy: -10, progress: 3, run: true }] },
          { label: 'Segurar nas cordas', desc: 'Arriscado, mas pode dar certo', outcomes: [{ w: 1, text: 'As cordas aguentam! O herói desce em segurança e acha uma moeda antiga.', coins: 10, anim: 'cheer', points: 10 }, { w: 1, text: 'As cordas arrebentam! Queda feia.', life: -20, anim: 'hit', fx: ['damage'] }] },
        ] };
    }
    // sobrevivência (padrão)
    const sv = C.survival || {};
    const enemy = sv.enemy || 'Skeleton_Warrior';
    return { ...node, title: node.title || 'Desafio de Sobrevivência', text: node.text || sv.text || 'Uma criatura surge das sombras e começa a perseguir o herói!', fast: true,
      actors: node.actors || [{ id: 'enemy', model: enemy, spot: 'enemy', anim: 'run' }],
      question: 'O herói está sendo perseguido! O que fazer?',
      noVote: { text: 'Sem decisão, o herói congelou de medo… e levou um golpe!', life: -25, anim: 'hit', fx: ['damage', 'shake'] },
      options: [
        { label: 'Lutar', desc: 'Enfrentar a criatura', outcomes: [{ if: { anyItem: ['sword', 'crossbow', 'spellbook'] }, text: 'Com sua arma em punho, o herói derrota a criatura!', courage: 15, coins: 12, anim: 'attack', fx: ['flashWhite', 'coins'], actorAnims: { enemy: 'death' }, removeActors: ['enemy'], points: 15 }, { w: 1, text: 'Luta feroz! O herói vence, mas sai ferido.', life: -15, courage: 10, anim: 'attack', actorAnims: { enemy: 'death' }, removeActors: ['enemy'] }, { w: 1, text: 'A criatura é forte demais! O herói apanha e foge.', life: -25, anim: 'hit', fx: ['damage', 'shake'] }] },
        { label: 'Correr', desc: 'Fugir o mais rápido possível', outcomes: [{ if: { item: 'smokebomb' }, text: 'POF! A bomba de fumaça cobre tudo e o herói some!', use: 'smokebomb', energy: -5, run: true, fx: ['smoke'] }, { w: 2, text: 'Uma corrida desesperada… e o herói escapa!', energy: -20, run: true, progress: 8 }, { w: 1, text: 'O herói tropeça na fuga e se machuca.', life: -15, energy: -10, run: true, anim: 'hit' }] },
        { label: 'Se esconder', desc: 'Prender a respiração e esperar', outcomes: [{ w: 1, text: 'Silêncio total… a criatura passa direto. Ufa!', courage: -5, anim: 'fear' }, { w: 1, text: 'A criatura farejou o herói! Ataque surpresa!', life: -20, anim: 'hit', fx: ['damage'] }] },
      ] };
  }
}

export const DEFAULT_RIDDLES = [
  { q: 'Quanto mais se tira, maior eu fico. O que sou?', answers: ['buraco'] },
  { q: 'Tenho cidades, mas não casas. Tenho rios, mas não água. O que sou?', answers: ['mapa'] },
  { q: 'Anda sem pernas, chora sem olhos e voa sem asas. O que é?', answers: ['nuvem'] },
  { q: 'Quanto mais seca, mais molhada fica. O que é?', answers: ['toalha'] },
  { q: 'Fala sem boca e responde sem ouvir. O que é?', answers: ['eco'] },
  { q: 'Tem dentes, mas não morde. O que é?', answers: ['pente', 'chave'] },
  { q: 'Sobe e desce, mas nunca sai do lugar. O que é?', answers: ['escada'] },
  { q: 'Quanto mais cresce, menos se vê. O que é?', answers: ['escuridao', 'escuro'] },
  { q: 'Tem coroa, mas não é rei. Tem escamas, mas não é peixe. O que é?', answers: ['abacaxi'] },
  { q: 'Pode quebrar sem ser tocado e sem ser visto. O que é?', answers: ['silencio', 'promessa'] },
];
