// index.js — banco de dados local de histórias (para adicionar um mundo: crie o arquivo em worlds/ e inclua aqui)
import medieval from './worlds/medieval.js';
import terror from './worlds/terror.js';
import sobrevivencia from './worlds/sobrevivencia.js';
import futurista from './worlds/futurista.js';
import misterio from './worlds/misterio.js';
import fantasia from './worlds/fantasia.js';
import pos_apocaliptico from './worlds/pos_apocaliptico.js';
import comedia from './worlds/comedia.js';
export { ITEMS } from './items.js';
export { EVENTS } from './events.js';
export { SHARED } from './shared.js';
export const WORLDS = [medieval, terror, sobrevivencia, futurista, misterio, fantasia, pos_apocaliptico, comedia];
