// Is every art pack online as the list says? node tools/check-packs.mjs [address of the packs]
import { createHash } from 'node:crypto';

const from = process.argv[2] ?? 'https://map-maker-site.pages.dev/packs/';
let wrong = 0;
async function get(file) {
  const res = await fetch(new URL(file, from), { headers: { Origin: 'tauri://localhost' } });
  const problems = [];
  if (!res.ok) problems.push(`answers ${res.status}`);
  if (res.headers.get('access-control-allow-origin') !== '*') problems.push('may not be read from the app');
  return { bytes: Buffer.from(await res.arrayBuffer()), problems };
}
function tell(file, problems) {
  console.log(`${file}: ${problems.join(', ') || 'fine'}`);
  wrong += problems.length;
}
const list = await get('packs.json');
tell('packs.json', list.problems);
if (!list.problems.length) {
  for (const p of JSON.parse(list.bytes).packs) {
    const zip = await get(p.file), picture = await get(p.picture);
    if (zip.bytes.length !== p.size) zip.problems.push(`is ${zip.bytes.length} bytes, not ${p.size}`);
    if (createHash('sha256').update(zip.bytes).digest('hex') !== p.sha256) zip.problems.push('has another checksum');
    if (picture.bytes.toString('latin1', 8, 12) !== 'WEBP') picture.problems.push('is no WebP picture');
    tell(p.file, zip.problems);
    tell(p.picture, picture.problems);
  }
}
process.exitCode = wrong ? 1 : 0;
