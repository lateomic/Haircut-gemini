import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dest = path.join(root, 'shopify-theme', 'assets');

const candidates = [
  process.env.ASSET_BUNDLE,
  '/agent/uploads/assets-bundle.tar_bc0a.gz',
  '/agent/uploads/assets-bundle.tar.gz',
  path.join(root, 'uploads/assets-bundle.tar.gz'),
  path.join(root, 'assets-bundle.tar.gz'),
  '/tmp/assets-bundle.tar.gz'
].filter(Boolean);

const archive = candidates.find((file) => existsSync(file));
if (!archive) {
  console.error('Archive introuvable. Chemins essayés :');
  candidates.forEach((file) => console.error(' - ' + file));
  process.exit(1);
}

mkdirSync(path.join(dest, 'frames'), { recursive: true });
mkdirSync(path.join(dest, 'images'), { recursive: true });

const size = statSync(archive).size;
console.log('Extraction de ' + archive + ' (' + size + ' octets)');

const tmp = path.join(root, '.asset-extract');
mkdirSync(tmp, { recursive: true });
execFileSync('tar', ['-xzf', archive, '-C', tmp], { stdio: 'inherit' });

execFileSync('bash', ['-lc', `
  set -euo pipefail
  shopt -s globstar nullglob
  src="${tmp}"
  dest="${dest}"
  frame=$(find "$src" -type f -name 'frame_001.webp' | head -1)
  if [[ -n "$frame" ]]; then
    mkdir -p "$dest/frames"
    cp -f "$(dirname "$frame")"/frame_*.webp "$dest/frames/"
  fi
  for name in logo-haircut.jpg gemini-duo.jpg moteur-demonte.jpg hero-poster.png; do
    file=$(find "$src" -type f -name "$name" | head -1 || true)
    if [[ -n "$file" ]]; then
      mkdir -p "$dest/images"
      cp -f "$file" "$dest/images/$name"
    fi
  done
  count=$(find "$dest/frames" -name 'frame_*.webp' | wc -l | tr -d ' ')
  echo "Frames copiées : $count"
  ls -lh "$dest/images" || true
`], { stdio: 'inherit' });

void createReadStream;
