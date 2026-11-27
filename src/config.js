// config.js — configurações padrão (todas ajustáveis pelo painel administrativo)
export const DEFAULT_CONFIG = {
  configVersion: 3,
  tiktokUsername: '',            // @ da conta que está ao vivo (sem o @)
  autoConnect: true,
  eulerApiKey: '',               // opcional: chave gratuita da Euler Stream se a conexão for bloqueada             // conectar automaticamente ao iniciar
  times: {                       // tempos em milissegundos
    intro: 12000, predict: 20000, vote: 30000, fast: 12000, tiebreak: 12000, riddle: 40000,
    reveal: 4000, consequence: 9000, event: 8000, defeat: 6000, victory: 15000, idle: 5000,
  },
  points: { vote: 10, streak: 5, prediction: 20, clue: 30, riddle: 25, riddleFirst: 15, challenge: 15 },
  maxOptions: 3,                 // 2, 3 ou 4 alternativas por votação
  challenges: true,              // desafios especiais (enigma, sobrevivência, tesouro, sacrifício, tempo)
  events: true,                  // eventos surpresa
  eventChance: 0.3,
  predictions: true,             // rodadas de previsão
  worldMode: 'rotate',           // rotate = mundos em sequência | random | fixed
  world: 'medieval',             // mundo usado no modo fixed / primeiro mundo
  simulation: { enabled: false, users: 40, rate: 1.2 },  // modo de teste com espectadores fictícios
  demoWhenOffline: false,        // se o chat cair, simular espectadores até reconectar
  quality: 'medio',              // leve | medio | alto (gráficos)
  sfx: true,                     // efeitos sonoros
  music: true,                   // música de fundo
  musicVolume: 0.6,              // volume da música (0 a 1)
  autoStart: true,               // iniciar aventura sozinho ao abrir
};

export function mergeConfig(base, patch) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(patch || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object') out[k] = mergeConfig(out[k], v);
    else if (k in out) out[k] = v;
  }
  return out;
}
