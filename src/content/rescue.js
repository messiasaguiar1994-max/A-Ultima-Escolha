// rescue.js — votação especial quando a vida chega a zero (nunca trava a aventura)
export const RESCUE_NODE = {
  id: 'rescue', kind: 'rescue', title: 'Entre a Vida e a Sombra', quick: true,
  text: 'O herói está caído… Uma luz e uma sombra disputam seu destino. O chat decide o que acontece agora!',
  question: 'Como o herói deve voltar?', autoOption: 1,
  heroAnim: 'lie',
  options: [
    { label: 'Resgate misterioso', desc: 'Volta com metade da vida, perde metade das moedas', outcomes: [{ text: 'Uma figura encapuzada surge, cura o herói… e leva metade das moedas como pagamento.', life: 50, energy: 30, coinsPct: -50, progress: 0, anim: 'standUp', fx: ['heal', 'magic'] }] },
    { label: 'Recomeçar o capítulo', desc: 'Volta descansado, mas recua na jornada', outcomes: [{ text: 'O herói desperta no último acampamento, descansado, mas mais longe do objetivo.', life: 70, energy: 60, progress: -15, anim: 'standUp', fx: ['heal'] }] },
    { label: 'Pacto sombrio', desc: 'Vida cheia, mas um preço terrível', outcomes: [{ text: 'Uma voz sombria aceita o pacto. O herói se ergue com força total… mas algo foi tirado dele.', life: 100, energy: 50, courage: -25, danger: 30, lose: ['random'], progress: 0, anim: 'standUp', fx: ['magic', 'smoke', 'flashRed'] }] },
  ],
};
