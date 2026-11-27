// shared.js — cenas genéricas que servem a qualquer mundo (reconvergência narrativa). {hero} vira o nome do herói.
export const SHARED = [
  { id: 'sh_camp', title: 'Acampamento', set: 'camp', weight: 1.2, min: 10, max: 90,
    text: 'A noite cai. {hero} monta um pequeno acampamento ao redor da fogueira. Sons estranhos vêm da escuridão…',
    question: 'Como passar a noite?',
    options: [
      { label: 'Dormir profundamente', desc: 'Recuperar energia', outcomes: [{ w: 3, text: 'Uma noite tranquila. {hero} acorda renovado!', energy: 40, life: 10, anim: 'standUp', fx: ['energy'] }, { w: 1, text: 'Ladrões aproveitaram o sono e levaram algumas moedas!', energy: 30, coins: -12, anim: 'surprise' }] },
      { label: 'Ficar de vigia', desc: 'Seguro, mas cansativo', outcomes: [{ text: 'Nada passa despercebido. Ao amanhecer, {hero} encontra pegadas que levam a um esconderijo com moedas!', courage: 8, coins: 12, energy: 10, clue: true, anim: 'pickup' }] },
      { label: 'Explorar no escuro', desc: 'Arriscado… mas curioso', outcomes: [{ if: { anyItem: ['lantern', 'torch'] }, text: 'Com luz na mão, {hero} descobre uma caverninha com um baú esquecido!', gain: ['treasure'], courage: 10, clue: true, anim: 'pickup', fx: ['item'] }, { w: 1, text: 'No escuro, {hero} tropeça e se machuca feio.', life: -15, danger: 8, anim: 'hit' }, { w: 1, text: 'No escuro, {hero} encontra uma Poção esquecida perto de uma árvore!', gain: ['potion'], anim: 'pickup' }] },
    ] },
  { id: 'sh_merchant', title: 'O Mercador Viajante', set: 'village', weight: 1, min: 5, max: 90,
    actors: [{ id: 'npc', model: 'Barbarian', spot: 'npc', anim: 'idle', loadout: ['Mug', 'Barbarian_Hat'] }],
    text: 'Um mercador animado abre sua carroça: "Poções, mapas, bugigangas! Tudo pelo melhor preço!"',
    question: 'O que fazer com o mercador?',
    options: [
      { label: 'Comprar poção (15)', desc: 'Cura automática quando precisar', req: { coins: 15 }, outcomes: [{ text: 'Negócio fechado! Uma Poção de Cura vai para a mochila.', coins: -15, gain: ['potion'], anim: 'interact' }] },
      { label: 'Comprar atlas (20)', desc: 'Mostra atalhos', req: { coins: 20 }, outcomes: [{ text: 'O mercador entrega um Atlas Antigo cheio de rotas secretas.', coins: -20, gain: ['map'], anim: 'interact' }] },
      { label: 'Vender o tesouro', desc: 'Trocar por 45 moedas', req: { item: 'treasure' }, reqLabel: 'Tesouro', outcomes: [{ text: 'O mercador arregala os olhos e paga 45 moedas pelo tesouro!', lose: ['treasure'], coins: 45, anim: 'cheer', fx: ['coins'] }] },
      { label: 'Pechinchar', desc: 'Tentar um desconto', outcomes: [{ w: 1, text: 'O mercador gargalha e dá uma Ração de Viagem de presente!', gain: ['food'], anim: 'cheer' }, { w: 1, text: 'O mercador fica ofendido e fecha a carroça. Nada feito.', courage: -3 }] },
      { label: 'Seguir viagem', desc: 'Guardar as moedas', outcomes: [{ text: '{hero} acena e segue viagem com a bolsa cheia.', progress: 8 }] },
    ] },
  { id: 'sh_bridge', title: 'A Ponte Velha', set: 'path', weight: 0.8, min: 15, max: 85, challenge: 'time' },
  { id: 'sh_chests', title: 'Os Três Baús', set: 'hall', weight: 0.9, min: 10, max: 85, challenge: 'treasure' },
  { id: 'sh_riddle', title: 'A Porta do Enigma', set: 'hall', weight: 0.9, min: 10, max: 90, challenge: 'riddle' },
  { id: 'sh_guardian', title: 'A Guardiã do Caminho', set: 'path', weight: 0.7, min: 20, max: 90, challenge: 'sacrifice',
    actors: [{ id: 'npc', model: 'Mage', spot: 'front', anim: 'casting', tint: '#7c5cff' }] },
];
