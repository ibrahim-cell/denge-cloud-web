import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, 'scripts/assets/denge-wallet-192.png.base64');
const target = resolve(root, 'public/assets/brand/denge-wallet-192.png');
const encoded = readFileSync(source, 'utf8').replace(/\\s+/g, '');

if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
  throw new Error('Denge app icon source contains invalid base64 data.');
}
const png = Buffer.from(encoded, 'base64');
const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
if (!png.subarray(0, 8).equals(signature) || png.length !== 6048) {
  throw new Error('Denge app icon failed PNG integrity validation.');
}
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, png);
console.log('Prepared Denge wallet icon: 192x192 PNG, 6048 bytes.');
