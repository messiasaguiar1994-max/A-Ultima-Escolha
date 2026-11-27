// items.js — catálogo de objetos. "model" = modelo 3D usado como ícone; "value" = prioridade ao trocar com mochila cheia
export const ITEMS = {
  key: { name: 'Chave Misteriosa', model: 'dungeon/key.gltf.glb', rot: [0.3, 0.5, 0.9], value: 4, desc: 'Abre portas e baús trancados' },
  lantern: { name: 'Lanterna', model: 'halloween/lantern_standing.gltf', value: 3, desc: 'Ilumina lugares escuros' },
  sword: { name: 'Espada Afiada', model: 'gear/sword_1handed.gltf', rot: [0, 0.4, 0.7], value: 5, desc: 'Vence lutas difíceis' },
  shield: { name: 'Escudo', model: 'gear/shield_round_color.gltf', rot: [0.1, 0.6, 0], value: 4, desc: 'Bloqueia um golpe ou armadilha' },
  map: { name: 'Atlas Antigo', model: 'furniture/book_single.gltf', rot: [0.5, 0.7, 0], value: 3, desc: 'Revela atalhos (+progresso)' },
  potion: { name: 'Poção de Cura', model: 'dungeon/bottle_A_labeled_green.gltf.glb', value: 4, desc: 'Usada sozinha quando a vida fica baixa' },
  elixir: { name: 'Elixir de Energia', model: 'dungeon/bottle_C_brown.gltf.glb', value: 3, desc: 'Usado sozinho quando a energia acaba' },
  treasure: { name: 'Tesouro', model: 'dungeon/coin_stack_large.gltf.glb', value: 6, desc: 'Vale muitas moedas' },
  amulet: { name: 'Medalhão da Vida', model: 'dungeon/coin.gltf.glb', tint: '#7fe8ff', rot: [1.2, 0, 0.2], value: 8, desc: 'Salva o herói uma vez da derrota' },
  tools: { name: 'Machadinha', model: 'gear/axe_1handed.gltf', rot: [0, 0.5, 0.8], value: 3, desc: 'Corta, quebra e conserta' },
  food: { name: 'Ração de Viagem', model: 'dungeon/plate_food_A.gltf.glb', rot: [0.6, 0, 0], value: 2, desc: 'Recupera energia' },
  smokebomb: { name: 'Bomba de Fumaça', model: 'gear/smokebomb.gltf', value: 3, desc: 'Garante uma fuga' },
  spellbook: { name: 'Grimório', model: 'gear/spellbook_closed.gltf', rot: [0.3, 0.6, 0], value: 5, desc: 'Libera feitiços' },
  crossbow: { name: 'Besta', model: 'gear/crossbow_1handed.gltf', rot: [0.2, 0.9, 0], value: 4, desc: 'Ataca de longe' },
  torch: { name: 'Tocha', model: 'dungeon/torch.gltf.glb', rot: [0, 0, 0.5], value: 2, desc: 'Luz e fogo' },
};
