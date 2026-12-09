// Evidence upload. Screenshots and videos are not committed: they go to Murmur's evidence store and the
// reports link to them. A manifest per phase (qa/evidence/<phase>.json: file -> sha256, url, id) is
// committed instead, so links survive and unchanged files are never uploaded twice.
//
//   node qa/upload.mjs qa/screenshots/phase-1            upload new or changed media, update the manifest
//   node qa/upload.mjs qa/screenshots/phase-1 --links FILE.md   then point FILE.md's screenshots/... links at the uploads
//
// Inspect media for secrets before running this. capture.mjs and ui-surfaces.mjs mask the sync code.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const MEDIA = /\.(png|jpe?g|gif|webm|mp4)$/i;
export const manifestPath = (phase) => join('qa', 'evidence', `${phase}.json`);
export const loadManifest = (phase) => (existsSync(manifestPath(phase)) ? JSON.parse(readFileSync(manifestPath(phase), 'utf8')) : {});

export function upload(dir) {
  const phase = basename(dir), man = loadManifest(phase);
  const all = readdirSync(dir).filter((f) => MEDIA.test(f));
  // pair.mjs leaves the single frames beside each labeled pair; only the pair is shared
  const files = all.filter((f) => !/-(before|after)\.png$/.test(f) || !all.includes(f.replace(/-(before|after)\.png$/, '-pair.png'))).sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b));
  let sent = 0;
  for (const f of files) {
    const sha = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex');
    if (man[f] && man[f].sha256 === sha) continue;
    const args = ['upload', ...(man[f] ? ['--replace-id', man[f].id] : ['--pr-embed']), join(dir, f)];   // a replacement keeps its sharing
    const out = execFileSync('murmur', args, { encoding: 'utf8' });
    const url = (out.match(/https:\/\/\S+/) || [])[0], id = url && url.split('/').pop();   // the URL ends with the upload ID
    if (!url || !id) throw new Error(`could not read the upload result for ${f}:\n${out}`);
    man[f] = { sha256: sha, url: man[f] && man[f].id === id ? man[f].url : url, id };
    sent++; process.stdout.write(`${f} -> ${man[f].url}\n`);
  }
  mkdirSync(join('qa', 'evidence'), { recursive: true });
  const sorted = Object.fromEntries(Object.keys(man).sort((a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b)).map((k) => [k, man[k]]));
  writeFileSync(manifestPath(phase), JSON.stringify(sorted, null, 1) + '\n');
  return { phase, sent, total: Object.keys(sorted).length };
}

// Rewrite links like (screenshots/phase-0/12-x.png) or (qa/screenshots/phase-0/12-x.png) to the uploaded URL.
export function relink(md, phases) {
  let s = readFileSync(md, 'utf8'), n = 0;
  for (const phase of phases) {
    const man = loadManifest(phase);
    s = s.replace(new RegExp(`(?:qa/)?screenshots/${phase}/([^)\\s"'?]+)(\\?raw=true)?`, 'g'), (m, f) => (man[f] ? (n++, man[f].url) : m));
  }
  writeFileSync(md, s);
  return n;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), dir = a[0], li = a.indexOf('--links');
  if (!dir) { console.error('usage: node qa/upload.mjs <qa/screenshots/phase-N> [--links file.md ...]'); process.exit(1); }
  console.log(JSON.stringify(upload(dir)));
  if (li >= 0) for (const md of a.slice(li + 1)) console.log(`${md}: ${relink(md, [basename(dir)])} links`);
}
