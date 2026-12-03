// After `vite build` for YouTube (npm run build:youtube): check the bundle against the
// Playables size limits and pack dist-youtube/ into cube-climb-youtube-<version>.zip,
// index.html at the zip's root, ready to upload in the Playables Developer Portal.
// No dependencies: a plain zip writer on top of node:zlib.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync, gzipSync } from 'node:zlib';

const DIR = 'dist-youtube';
const MiB = 1024 * 1024;
// https://developers.google.com/youtube/gaming/playables/certification/requirements_stability
const LIMIT = { file: 30 * MiB, initial: 30 * MiB, initialRec: 15 * MiB, total: 250 * MiB, files: 8000 };

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const files = [];
(function walk(d) {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
})(DIR);

// ---- size check. "initial" counts every file gzipped, as if all of it loaded up front
// (really only one language chunk does), so the real first load is a little smaller.
let total = 0, gz = 0, problems = [];
for (const f of files) {
  const b = readFileSync(f);
  total += b.length;
  gz += gzipSync(b).length;
  if (b.length > LIMIT.file) problems.push(`${f} is ${(b.length / MiB).toFixed(1)} MiB (limit 30 MiB per file)`);
}
if (files.length > LIMIT.files) problems.push(`${files.length} files (limit ${LIMIT.files})`);
if (total > LIMIT.total) problems.push(`total ${(total / MiB).toFixed(1)} MiB (limit 250 MiB)`);
if (gz > LIMIT.initial) problems.push(`initial load ~${(gz / MiB).toFixed(1)} MiB gzipped (limit 30 MiB)`);
const kb = (n) => (n / 1024).toFixed(0) + ' KiB';
console.log(`YouTube bundle: ${files.length} files, ${kb(total)} raw, ~${kb(gz)} initial (gzipped).`
  + ` Limits: 30 MiB per file, 30 MiB initial (15 recommended), 250 MiB total.`);
if (problems.length) { console.error('Over the Playables limits:\n  ' + problems.join('\n  ')); process.exit(1); }

// ---- zip (stored paths use forward slashes; deflate for everything)
const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (b) => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };

const parts = [], central = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(relative(DIR, f).split('\\').join('/'));
  const raw = readFileSync(f), data = deflateRawSync(raw, { level: 9 }), crc = crc32(raw);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6);
  local.writeUInt16LE(8, 8); local.writeUInt32LE(0x00210000, 10);   // time 00:00, date 1980-01-01 local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22);
  local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(0, 8); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(0x00210000, 12);
  cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(data.length, 20); cen.writeUInt32LE(raw.length, 24);
  cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
  parts.push(local, name, data); central.push(cen, name);
  offset += local.length + name.length + data.length;
}
const cenBuf = Buffer.concat(central), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
const out = `cube-climb-youtube-${version}.zip`;
writeFileSync(out, Buffer.concat([...parts, cenBuf, end]));
console.log(`Wrote ${out} (${kb(statSync(out).size)}). Upload it in the Playables Developer Portal.`);
