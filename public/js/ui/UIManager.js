// UIManager.js — atualiza toda a interface (HUD, narração, votação, participantes, ranking, inventário, banners)
import { AvatarManager } from './AvatarManager.js';
import { itemIcon } from '../scene/Thumbs.js';
import { SFX } from '../sfx.js';

const $ = (id) => document.getElementById(id);
const OPT_COLORS = ['var(--o1)', 'var(--o2)', 'var(--o3)', 'var(--o4)'];
const OPT_HEX = ['#3fa9ff', '#3ddc84', '#c56bff', '#ff9f43'];
const DANGER = [[0, 'Calmo'], [25, 'Tenso'], [50, 'Perigoso'], [75, 'Mortal']];

export class UIManager {
  constructor(net) {
    this.net = net;
    this.stats = {};
    this.optEls = new Map();
    this.people = new Map(); // id -> el
    this.peopleOrder = [];
    this.rankPrev = new Map();
    this.labels = new Map();
    this.typing = null;
    this.round = null;
    this.invKey = '';
    this.fit();
    window.addEventListener('resize', () => this.fit());
    setInterval(() => this.tickTimer(), 200);
  }

  /** Mantém o palco 1080x1920 encaixado na janela (9:16). */
  fit() {
    const s = Math.min(window.innerWidth / 1080, window.innerHeight / 1920);
    $('stage').style.transform = `scale(${s})`;
    this.scale = s;
  }

  // ---------- HUD ----------
  setWorld(world, chapter) {
    $('worldName').textContent = world?.name || '';
    $('chapterName').textContent = chapter || '';
    if (world?.emblem) $('worldEmblem').src = world.emblem;
  }
  setStats(s, animate = true) {
    for (const k of ['life', 'energy', 'courage']) {
      const el = document.querySelector(`.stat[data-stat=${k}]`);
      const v = Math.round(s[k] ?? 0), old = this.stats[k];
      el.querySelector('.fill').style.width = v + '%';
      el.querySelector('.val').textContent = v;
      el.classList.toggle('low', k !== 'courage' && v <= 25);
      if (old === undefined || !animate) el.querySelector('.ghost').style.width = v + '%';
      else if (v < old) { el.querySelector('.ghost').style.width = old + '%'; requestAnimationFrame(() => setTimeout(() => { el.querySelector('.ghost').style.width = v + '%'; }, 50)); }
      else el.querySelector('.ghost').style.width = v + '%';
      if (animate && old !== undefined && v !== old) this.floatAt(el, (v > old ? '+' : '') + (v - old), k === 'life' ? (v > old ? '#7dffb0' : '#ff6b78') : k === 'energy' ? '#7fdcff' : '#ffc46b');
    }
    const c = Math.round(s.coins ?? 0);
    if (animate && this.stats.coins !== undefined && c !== this.stats.coins) { this.floatAt($('coinsVal'), (c > this.stats.coins ? '+' : '') + (c - this.stats.coins), '#ffe27a'); if (c > this.stats.coins) SFX.play('coin'); }
    $('coinsVal').textContent = c;
    const d = Math.round(s.danger ?? 0);
    $('dangerFill').style.width = d + '%';
    $('dangerLbl').textContent = DANGER.filter(([t]) => d >= t).pop()[1];
    const p = Math.round(s.progress ?? 0);
    $('progressFill').style.width = p + '%'; $('progressMarker').style.left = p + '%';
    $('progressLbl').textContent = `Jornada ${p}%`;
    this.stats = { ...s };
  }
  floatAt(el, text, color) {
    const r = el.getBoundingClientRect(), sr = $('stage').getBoundingClientRect();
    const f = document.createElement('div'); f.className = 'floater'; f.textContent = text; f.style.color = color;
    f.style.left = ((r.left + r.width / 2 - sr.left) / this.scale) + 'px';
    f.style.top = ((r.top - sr.top) / this.scale + 10) + 'px';
    $('floaters').appendChild(f); setTimeout(() => f.remove(), 1900);
  }

  // ---------- Narração ----------
  story(title, text, { mode = 'normal', speed = 28 } = {}) {
    const box = $('story');
    box.classList.remove('hide');
    box.classList.toggle('big', mode === 'big');
    $('storyTitle').textContent = title || '';
    const el = $('storyText');
    if (this.typing) clearInterval(this.typing);
    const html = String(text || '').replace(/\*(.+?)\*/g, '<span class="fx">$1</span>').replace(/\[-(.+?)\]/g, '<span class="bad">$1</span>').replace(/\[\+(.+?)\]/g, '<span class="good">$1</span>');
    // efeito máquina de escrever preservando marcações
    const tmp = document.createElement('div'); tmp.innerHTML = html;
    const full = tmp.textContent; let i = 0;
    el.innerHTML = '';
    this.typing = setInterval(() => {
      i += 2;
      if (i >= full.length) { el.innerHTML = html; clearInterval(this.typing); this.typing = null; return; }
      el.textContent = full.slice(0, i);
    }, 1000 / speed);
  }
  hideStory() { $('story').classList.add('hide'); }

  // ---------- Votação ----------
  showRound(round, phase) {
    this.round = round;
    const box = $('vote');
    box.classList.remove('hide');
    const kind = $('voteKind');
    kind.className = 'vote-kind' + (round.kind === 'tiebreak' || round.fast ? ' flash' : round.kind === 'predict' ? ' predict' : round.kind === 'riddle' ? ' riddle' : '');
    kind.textContent = { vote: 'VOTAÇÃO', predict: 'PREVISÃO', tiebreak: 'DESEMPATE', riddle: 'ENIGMA', rescue: 'RESGATE' }[round.kind] || 'VOTAÇÃO';
    if (round.fast && round.kind === 'vote') kind.textContent = 'RELÂMPAGO';
    $('voteQ').textContent = round.question || '';
    const wrap = $('options'); wrap.innerHTML = ''; this.optEls.clear();
    if (round.kind === 'riddle') {
      wrap.innerHTML = `<div class="riddle-box"><div class="hint" id="riddleHint">${round.hint || ''}</div><div class="solvers" id="solvers"></div></div>`;
      $('howto').innerHTML = 'Comente a <b>resposta</b> do enigma';
    } else {
      round.options.forEach((o, i) => {
        const el = document.createElement('div');
        const c = OPT_COLORS[(+o.key - 1) % 4];
        el.className = 'opt enter' + (o.locked ? ' off' : '');
        el.style.setProperty('--c', c); el.style.animationDelay = (i * 0.12) + 's';
        el.innerHTML = `<div class="fillbar"></div><div class="num">${o.key}</div><div class="txt"><div class="lbl">${esc(o.label)}${o.req ? `<span class="req">${esc(o.req)}</span>` : ''}</div><div class="desc">${esc(o.desc || '')}</div></div><div class="score"><div class="pct">0%</div><div class="cnt">0 votos</div></div>`;
        wrap.appendChild(el); this.optEls.set(o.key, el);
      });
      $('howto').innerHTML = round.kind === 'predict' ? 'Comente o <b>número</b> do seu palpite · acerto vale pontos' : `Comente <b>${round.options.map((o) => o.key).join(', ').replace(/, ([^,]*)$/, ' ou $1')}</b> no chat`;
    }
    this.updateCounts(round.counts || {}, round.total || 0, false);
    this.clearPeople();
    for (const v of (round.voters || []).slice(-12)) this.addVoter(v, false);
    $('peopleCount').textContent = round.participants ?? round.total ?? 0;
  }
  hideVote() { $('vote').classList.add('hide'); }
  updateCounts(counts, total, bump = true) {
    $('totalVotes').textContent = total;
    for (const [k, el] of this.optEls) {
      const n = counts[k] || 0, pct = total ? Math.round((n / total) * 100) : 0;
      el.querySelector('.fillbar').style.width = pct + '%';
      const pe = el.querySelector('.pct');
      if (pe.textContent !== pct + '%' && bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
      pe.textContent = pct + '%';
      el.querySelector('.cnt').textContent = `${n} ${n === 1 ? 'voto' : 'votos'}`;
      const lab = this.labels.get(k); if (lab) lab.querySelector('.pct').textContent = pct + '%';
    }
  }
  markWinner(key) {
    for (const [k, el] of this.optEls) { el.classList.toggle('win', k === key); el.classList.toggle('lose', k !== key); }
    for (const [k, el] of this.labels) { el.classList.toggle('win', k === key); el.classList.toggle('lose', k !== key); }
  }
  tickTimer() {
    const r = this.round, el = $('timer');
    if (!r || !r.endsAt) return;
    const left = Math.max(0, (r.endsAt - this.net.now()) / 1000), dur = Math.max(1, (r.endsAt - r.startsAt) / 1000);
    const sec = Math.ceil(left);
    if ($('timerVal').textContent !== String(sec)) { $('timerVal').textContent = sec; if (sec <= 5 && sec > 0 && !$('vote').classList.contains('hide')) SFX.play('tick'); }
    $('timerArc').style.strokeDashoffset = String(276.5 * (1 - left / dur));
    el.classList.toggle('hurry', left <= 5.5);
  }
  riddleSolver(u) {
    const s = $('solvers'); if (!s) return;
    const d = document.createElement('div'); d.className = 'pc'; d.style.setProperty('--c', '#3ddc9a');
    d.appendChild(AvatarManager.el(u)); const n = document.createElement('div'); n.className = 'nm'; n.textContent = u.name; d.appendChild(n);
    s.appendChild(d); while (s.children.length > 6) s.firstChild.remove();
  }
  riddleHint(h) { const e = $('riddleHint'); if (e) e.textContent = h; }

  // ---------- Participantes ----------
  clearPeople() { $('peopleGrid').innerHTML = ''; this.people.clear(); this.peopleOrder = []; }
  addVoter(v, sound = true) {
    const grid = $('peopleGrid');
    const c = OPT_COLORS[(+v.choice - 1) % 4] || '#aaa';
    let el = this.people.get(v.id);
    if (el) {
      el.style.setProperty('--c', c);
      el.querySelector('.ch').textContent = v.choice;
      el.classList.remove('changed'); void el.offsetWidth; el.classList.add('changed');
      grid.prepend(el);
      this.peopleOrder = [v.id, ...this.peopleOrder.filter((x) => x !== v.id)];
      return;
    }
    el = document.createElement('div'); el.className = 'pc'; el.style.setProperty('--c', c);
    el.appendChild(AvatarManager.el(v));
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = v.name; el.appendChild(nm);
    const ch = document.createElement('div'); ch.className = 'ch'; ch.textContent = v.choice; el.appendChild(ch);
    grid.prepend(el);
    this.people.set(v.id, el); this.peopleOrder.unshift(v.id);
    while (this.peopleOrder.length > 8) { const id = this.peopleOrder.pop(); this.people.get(id)?.remove(); this.people.delete(id); }
    if (sound) SFX.play('pop');
  }
  setParticipants(n) { $('peopleCount').textContent = n; }

  // ---------- Ranking ----------
  setRanking(list) {
    const ol = $('rankList'); ol.innerHTML = '';
    list.slice(0, 10).forEach((r, i) => {
      const li = document.createElement('li');
      if (i === 0) li.className = 'first';
      const prev = this.rankPrev.get(r.id);
      if (prev !== undefined && prev > i) { li.classList.add('up'); }
      li.innerHTML = `<span class="pos">${i + 1}</span>`;
      li.appendChild(AvatarManager.el(r, 'av'));
      li.insertAdjacentHTML('beforeend', `<span class="n">${esc(r.name)}</span><span class="p">${r.points}</span>`);
      ol.appendChild(li);
    });
    this.rankPrev = new Map(list.slice(0, 10).map((r, i) => [r.id, i]));
  }

  // ---------- Inventário ----------
  async setInventory(items, catalog) {
    const key = items.map((i) => i.id + ':' + (i.qty || 1)).join(',');
    if (key === this.invKey) return;
    const prev = new Set(this.invKey.split(',').map((s) => s.split(':')[0]));
    this.invKey = key;
    const box = $('invSlots'); box.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('div'); s.className = 'slot'; box.appendChild(s);
      const it = items[i]; if (!it) continue;
      const def = catalog[it.id] || {};
      if (!prev.has(it.id) && this.invKey) s.classList.add('new');
      const img = new Image(); img.alt = def.name || it.id; s.appendChild(img);
      itemIcon(def).then((u) => { img.src = u; });
    }
  }

  // ---------- Ticker / banners / toasts ----------
  ticker(text) { $('lastEvent').textContent = text; }
  banner(main, sub = '', kind = '') {
    const b = document.querySelector('.banner-inner');
    b.className = 'banner-inner ' + kind; $('bannerMain').textContent = main; $('bannerSub').textContent = sub;
    void b.offsetWidth; b.classList.add('show');
  }
  toast(html, img, isIcon = false) {
    const t = document.createElement('div'); t.className = 'toast';
    if (img) { const im = img instanceof HTMLElement ? img : Object.assign(new Image(), { src: img }); if (isIcon) im.className = 't-ico'; t.appendChild(im); }
    t.insertAdjacentHTML('beforeend', `<span>${html}</span>`);
    $('toasts').appendChild(t); setTimeout(() => t.remove(), 3300);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  }
  curtain(on) { $('curtain').classList.toggle('on', on); }
  setNet(status, text) {
    const b = $('netBadge'); b.className = 'ui' + (status !== 'connected' ? ' show' : ''); b.textContent = text || '';
  }
  setPhaseClass(phase) { document.body.className = 'phase-' + phase; }

  // ---------- Rótulos 3D das opções ----------
  setLabels(options, anchors) {
    const wrap = $('sceneLabels'); wrap.innerHTML = ''; this.labels.clear();
    if (!options || !anchors) return;
    for (const o of options) {
      const a = anchors[o.dir]; if (!a) continue;
      const el = document.createElement('div'); el.className = 'slabel';
      el.style.setProperty('--c', OPT_HEX[(+o.key - 1) % 4]);
      el.innerHTML = `<div class="gem">${o.key}</div><div class="pct">0%</div><div class="stem"></div>`;
      el._anchor = a; wrap.appendChild(el); this.labels.set(o.key, el);
    }
  }
  clearLabels() { $('sceneLabels').innerHTML = ''; this.labels.clear(); }
  /** Posiciona os rótulos projetando as âncoras 3D na tela. */
  updateLabels(project) {
    for (const el of this.labels.values()) {
      const p = project(el._anchor);
      if (!p) { el.style.opacity = 0; continue; }
      el.style.left = (p.x * 1080) + 'px'; el.style.top = (p.y * 1920) + 'px';
      el.style.opacity = p.y > 0.16 && p.y < 0.5 && p.x > 0.06 && p.x < 0.94 ? '' : 0;
    }
  }
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
