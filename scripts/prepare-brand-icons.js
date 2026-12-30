import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.cwd(), 'public/assets/brand');
const icons = [
  ['denge-wallet-32.png', 32],
  ['denge-wallet-180.png', 180],
  ['denge-wallet-192.png', 192],
];

const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
for (const [filename, expectedSize] of icons) {
  const file = resolve(root, filename);
  const png = readFileSync(file);
  if (!png.subarray(0, 8).equals(signature)) {
    throw new Error(`Invalid PNG signature: ${filename}`);
  }
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  if (width !== expectedSize || height !== expectedSize) {
    throw new Error(`Unexpected dimensions for ${filename}: ${width}x${height}; expected ${expectedSize}x${expectedSize}`);
  }
  console.log(`Verified ${filename}: ${width}x${height}, ${png.length} bytes.`);
}
