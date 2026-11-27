// Monta a pasta "dist" do aplicativo: o jogo 3D, o motor e o menu num só lugar.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(RAIZ, 'dist');
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

await build({
  entryPoints: [path.join(RAIZ, 'app/main.js')],
  bundle: true,
  format: 'esm',
  target: ['chrome90'],
  minify: true,
  outfile: path.join(DIST, 'app.js'),
  alias: { 'node:events': path.join(RAIZ, 'app/events-shim.js') },
  logLevel: 'warning',
});

for (const d of ['models', 'fonts', 'css']) fs.cpSync(path.join(RAIZ, 'public', d), path.join(DIST, d), { recursive: true });
fs.copyFileSync(path.join(RAIZ, 'app/app.css'), path.join(DIST, 'app.css'));
fs.rmSync(path.join(DIST, 'css/admin.css'), { force: true });

let html = fs.readFileSync(path.join(RAIZ, 'public/index.html'), 'utf8');
html = html.replace(/<script type="importmap">[\s\S]*?<\/script>\n?/, '');
html = html.replace(/<meta name="viewport"[^>]*>/, '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">');
html = html.replace('</head>', '<link rel="stylesheet" href="/app.css">\n</head>');
html = html.replace(/<title>[^<]*<\/title>/, '<title>A Última Escolha</title>');
html = html.replace('<script type="module" src="/js/main.js"></script>', `${fs.readFileSync(path.join(RAIZ, 'app/menu.html'), 'utf8')}\n<script type="module" src="/app.js"></script>`);
if (!html.includes('/app.js')) throw new Error('não achei o script do jogo no index.html');
fs.writeFileSync(path.join(DIST, 'index.html'), html);
console.log('Aplicativo montado em dist/');
