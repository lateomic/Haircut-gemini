import { execFileSync, spawnSync } from 'node:child_process';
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
  'sections/arcade-selector.liquid',
  'sections/scroll-hero-3d.liquid',
  'sections/duo-showcase.liquid',
  'sections/engineering-macro.liquid',
  'sections/featured-product.liquid',
  'sections/header-group.json',
  'sections/footer-group.json',
  'snippets/cart-drawer.liquid',
  'assets/theme.css',
  'assets/arcade.css',
  'assets/theme.js',
  'assets/cart.js',
  'assets/arcade-selector.js',
  'assets/scroll-hero-3d.js',
  'assets/arena-bg.webp',
  'assets/spawn-intro.mp4',
  'assets/spawn-poster.webp',
  'assets/spawn-end.webp',
  'assets/player1-gemini.webp',
  'assets/player2-gemini-one.webp',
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

const assetNames = readdirSync(path.join(theme, 'assets'));
const nested = assetNames.filter((name) => statSync(path.join(theme, 'assets', name)).isDirectory());
if (nested.length) {
  console.error('assets/ doit rester plat. Dossiers trouvés : ' + nested.join(', '));
  process.exit(1);
}

const frames = assetNames.filter((name) => /^frame_\d+\.webp$/.test(name));
if (frames.length !== 121) {
  console.error('Le thème doit contenir 121 frames, trouvé : ' + frames.length);
  process.exit(1);
}

function commandExists(bin) {
  const result = spawnSync('which', [bin], { stdio: 'ignore' });
  return result.status === 0;
}

mkdirSync(dist, { recursive: true });

const folders = ['assets', 'config', 'layout', 'locales', 'sections', 'snippets', 'templates'];

if (commandExists('zip')) {
  execFileSync('zip', ['-r', '-X', '-q', zipPath, ...folders], { cwd: theme });
} else {
  console.log('zip absent — repli Python zipfile');
  const py = `
import os, sys, zipfile
root, dest = sys.argv[1], sys.argv[2]
folders = sys.argv[3].split(",")
os.makedirs(os.path.dirname(dest), exist_ok=True)
if os.path.exists(dest):
    os.remove(dest)
with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as zf:
    for folder in folders:
        base = os.path.join(root, folder)
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [name for name in dirnames if not name.startswith(".")]
            for name in filenames:
                if name.startswith("."):
                    continue
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, root).replace(os.sep, "/")
                if rel.startswith("assets/") and "/" in rel[len("assets/"):]:
                    raise SystemExit("Dossier imbriqué dans assets/: " + rel)
                zf.write(full, rel)
print("python-zip", dest)
`;
  execFileSync('python3', ['-c', py, theme, zipPath, folders.join(',')], { stdio: 'inherit' });
}

const zipStat = statSync(zipPath);
console.log('Zip : ' + zipPath + ' (' + (zipStat.size / (1024 * 1024)).toFixed(1) + ' Mo)');

let listing = '';
if (commandExists('unzip')) {
  listing = execFileSync('unzip', ['-l', zipPath], { encoding: 'utf8' });
} else {
  const py = `
import sys, zipfile
zf = zipfile.ZipFile(sys.argv[1])
print("\\n".join(zf.namelist()))
`;
  listing = execFileSync('python3', ['-c', py, zipPath], { encoding: 'utf8' });
}

const neededPrefixes = ['layout/', 'templates/', 'sections/', 'snippets/', 'config/', 'locales/', 'assets/'];
for (const prefix of neededPrefixes) {
  if (!listing.includes(prefix)) {
    console.error('Structure Shopify incomplète, préfixe absent : ' + prefix);
    process.exit(1);
  }
}
if (listing.includes('assets/frames/') || listing.includes('assets/arcade/')) {
  console.error('Le zip contient un sous-dossier dans assets/.');
  process.exit(1);
}

if (existsSync('/cursor/stores/self')) {
  copyFileSync(zipPath, storeCopy);
  console.log('Copie : ' + storeCopy);
}
