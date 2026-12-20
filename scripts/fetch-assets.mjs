// Downloads CC0 Kenney kits (https://kenney.nl/assets/<slug>, license CC0) into .cache/kenney/<slug>/.
// Usage: node scripts/fetch-assets.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const KITS = [
  { slug: 'food-kit', id: '6173736574732f666f6f642d6b6974' },
  { slug: 'car-kit', id: '6173736574732f6361722d6b6974' },
  { slug: 'mini-characters', id: '6173736574732f6d696e692d63686172616374657273' },
  { slug: 'blocky-characters', id: '6173736574732f626c6f636b792d63686172616374657273' }
];
const root = path.resolve('.cache/kenney');
fs.mkdirSync(root, { recursive: true });
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';

for (const kit of KITS) {
  const dir = path.join(root, kit.slug);
  const zip = path.join(root, `${kit.slug}.zip`);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length > 0) {
    console.log('cached', kit.slug);
    continue;
  }
  const linkRes = await fetch(`https://kenney.nl/download-link/${kit.id}`, {
    headers: { 'User-Agent': UA, Referer: `https://kenney.nl/assets/${kit.slug}` }
  });
  const data = await linkRes.json();
  if (!data.url) throw new Error(`no url for ${kit.slug}: ${JSON.stringify(data)}`);
  console.log('downloading', kit.slug, '...');
  const bin = await fetch(data.url, { headers: { 'User-Agent': UA } });
  if (!bin.ok) throw new Error(`download failed ${kit.slug}: ${bin.status}`);
  fs.writeFileSync(zip, Buffer.from(await bin.arrayBuffer()));
  fs.mkdirSync(dir, { recursive: true });
  // C:/Windows/System32/tar.exe is bsdtar and extracts zip; GNU tar in git-bash cannot.
  const tarExe = process.env.SystemRoot ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  execFileSync(tarExe, ['-xf', zip, '-C', dir], { stdio: 'inherit' });
  console.log('  ok', kit.slug, `${(fs.statSync(zip).size / 1024 / 1024).toFixed(1)} MB`);
}
console.log('done ->', root);
