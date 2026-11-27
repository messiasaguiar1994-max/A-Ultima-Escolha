// AvatarManager.js — fotos de perfil reais dos espectadores, com cache e alternativa (iniciais) se a foto falhar
const failed = new Set();
const palette = ['#e2557a', '#4f8cff', '#2fbf8f', '#f2a33a', '#9b6bff', '#ff6b4a', '#19b5c9', '#c9488f'];

function colorFor(id) { let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return palette[h % palette.length]; }
function initials(name) { return (String(name || '?').replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2) || '?').toUpperCase(); }

export const AvatarManager = {
  /** Cria um elemento de avatar (img real ou círculo com iniciais). */
  el(user, cls = 'av') {
    const url = user?.avatar;
    if (url && !failed.has(url)) {
      const img = new Image();
      img.className = cls; img.referrerPolicy = 'no-referrer'; img.decoding = 'async'; img.loading = 'eager';
      img.alt = ''; img.src = url;
      img.onerror = () => { failed.add(url); img.replaceWith(AvatarManager.fallback(user, cls)); };
      return img;
    }
    return AvatarManager.fallback(user, cls);
  },
  fallback(user, cls) {
    const d = document.createElement('div');
    d.className = cls + ' av-fallback';
    d.style.background = `radial-gradient(circle at 35% 30%, #ffffff55, ${colorFor(user?.id || user?.name)} 60%)`;
    d.textContent = initials(user?.name);
    return d;
  },
};
