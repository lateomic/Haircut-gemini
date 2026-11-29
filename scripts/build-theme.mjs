import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const theme = path.join(root, 'shopify-theme');
const dist = path.join(root, 'dist');
const zipPath = path.join(dist, 'haircut-gemini-shopify-theme.zip');
const storeCopy = '/cursor/stores/self/haircut-gemini-shopify-theme.zip';

const required = [
  'layout/theme.liquid',
  'templates/index.json',
  'templates/product.json',
  'templates/collection.json',
  'templates/cart.json',
  'config/settings_schema.json',
  'config/settings_data.json',
  'locales/fr.default.json',
  'sections/header.liquid',
  'sections/footer.liquid',
  'sections/scroll-hero-3d.liquid',
  'sections/duo-showcase.liquid',
  'sections/engineering-macro.liquid',
  'sections/featured-product.liquid',
  'sections/header-group.json',
  'sections/footer-group.json',
  'snippets/cart-drawer.liquid',
  'assets/theme.css',
  'assets/theme.js',
  'assets/cart.js',
  'assets/scroll-hero-3d.js',
  'assets/frame_001.webp',
  'assets/frame_121.webp',
  'assets/logo-haircut.jpg',
  'assets/gemini-duo.jpg',
  'assets/moteur-demonte.jpg',
  'assets/hero-poster.png'
];

const missing = required.filter((file) => !existsSync(path.join(theme, file)));
if (missing.length) {
  console.error('Fichiers manquants dans le thème :');
  missing.forEach((file) => console.error(' - ' + file));
  process.exit(1);
}

const frames = readdirSync(path.join(theme, 'assets')).filter((name) => /^frame_\d+\.webp$/.test(name));
if (frames.length !== 121) {
  console.error('Le thème doit contenir 121 frames, trouvé : ' + frames.length);
  process.exit(1);
}

mkdirSync(dist, { recursive: true });
execFileSync('zip', [
  '-r', '-X', '-q', zipPath,
  'assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'
], { cwd: theme });

const zipStat = statSync(zipPath);
console.log('Zip : ' + zipPath + ' (' + (zipStat.size / (1024 * 1024)).toFixed(1) + ' Mo)');

const listing = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
const neededPrefixes = ['layout/', 'templates/', 'sections/', 'snippets/', 'config/', 'locales/', 'assets/'];
for (const prefix of neededPrefixes) {
  if (!listing.includes(prefix)) {
    console.error('Structure Shopify incomplète, préfixe absent : ' + prefix);
    process.exit(1);
  }
}

if (existsSync('/cursor/stores/self')) {
  copyFileSync(zipPath, storeCopy);
  console.log('Copie : ' + storeCopy);
}
