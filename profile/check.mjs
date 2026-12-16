// Check the rendered cards: valid SVG, GitHub-safe, and the README points at real files.
//   node profile/check.mjs [--png <dir>]   (--png also writes a PNG of each card's resting state)
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CARDS = path.join(ROOT, 'profile', 'cards');
const pngArg = process.argv.indexOf('--png');
const pngDir = pngArg > 0 ? process.argv[pngArg + 1] : null;
if (pngDir) await mkdir(pngDir, { recursive: true });

const problems = [];
const fail = (file, msg) => problems.push(`${file}: ${msg}`);

/** A strict little XML well-formedness check (tags balance, attributes quoted, entities known). */
function wellFormed(xml) {
  const stack = [];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[0].startsWith('<!--') || m[0].startsWith('<?')) continue;
    if (m[0] === '<') return `stray "<" or malformed tag at ${m.index}: ${xml.slice(m.index, m.index + 60)}`;
    if (m[0].startsWith('&')) return `bad entity at ${m.index}`;
    const [, close, name, , selfClose] = m;
    if (close) {
      const open = stack.pop();
      if (open !== name) return `</${name}> closes <${open}> at ${m.index}`;
    } else if (!selfClose) stack.push(name);
  }
  if (stack.length) return `unclosed <${stack.at(-1)}>`;
  return null;
}

const files = (await readdir(CARDS)).filter((f) => f.endsWith('.svg')).sort();
if (!files.length) fail('profile/cards', 'no SVG files, run render.mjs first');

let totalBytes = 0;
for (const file of files) {
  const full = path.join(CARDS, file);
  const svg = await readFile(full, 'utf8');
  const size = (await stat(full)).size;
  totalBytes += size;

  const wf = wellFormed(svg);
  if (wf) fail(file, `not well-formed XML: ${wf}`);
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) fail(file, 'missing SVG namespace');
  if (/<script\b/i.test(svg)) fail(file, 'contains <script>');
  if (/\son[a-z]+\s*=/i.test(svg)) fail(file, 'contains an event handler attribute');
  if (/<foreignObject\b/i.test(svg)) fail(file, 'contains <foreignObject>');
  if (/:hover\b/.test(svg)) fail(file, 'uses :hover');
  if (/(?:href|src)\s*=\s*"(?!#)/i.test(svg)) fail(file, 'links to an outside file');
  if (/url\((?!#|data:)/i.test(svg)) fail(file, 'loads an outside url()');
  if (/@import/i.test(svg)) fail(file, 'uses @import');
  if (/<text\b/.test(svg) && !/@font-face\{font-family:JBMono;[^}]*src:url\(data:font\/woff2;base64,/.test(svg)) {
    fail(file, 'has text but no embedded JetBrains Mono');
  }
  if (!/@media \(prefers-reduced-motion:reduce\)/.test(svg)) fail(file, 'no prefers-reduced-motion rule');
  if (!/<title id="t">[^<]+<\/title>/.test(svg)) fail(file, 'no <title>');
  // every animation name used must be defined
  const defined = new Set([...svg.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  for (const [, name] of svg.matchAll(/animation:([\w-]+) /g)) if (!defined.has(name)) fail(file, `missing @keyframes ${name}`);
  const periods = new Set([...svg.matchAll(/animation:[\w-]+ ([\d.]+)s/g)].map((m) => Number(m[1])));
  for (const p of periods) if (p < 10 || p > 14) fail(file, `loop of ${p}s is outside 10-14s`);
  if (size > 1024 * 1024) fail(file, `is ${(size / 1024).toFixed(0)} KB (over 1 MB)`);

  // librsvg must parse it too
  try {
    const img = sharp(Buffer.from(svg), { density: 72 });
    const meta = await img.metadata();
    const [, w, h] = svg.match(/width="(\d+)" height="(\d+)"/);
    if (meta.width !== Number(w) || meta.height !== Number(h)) fail(file, `size mismatch ${meta.width}x${meta.height}`);
    if (pngDir) await img.png().toFile(path.join(pngDir, file.replace(/\.svg$/, '.png')));
  } catch (err) {
    fail(file, `librsvg could not parse it: ${err.message}`);
  }
}

// light and dark come in pairs
for (const file of files) {
  const other = file.endsWith('-light.svg') ? file.replace('-light.svg', '-dark.svg') : file.replace('-dark.svg', '-light.svg');
  if (!files.includes(other)) fail(file, `has no ${other}`);
}

// README
const readme = await readFile(path.join(ROOT, 'README.md'), 'utf8');
const imgs = [...readme.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
const pictures = (readme.match(/<picture>/g) ?? []).length;
if (pictures !== files.length / 2) fail('README.md', `${pictures} <picture> elements for ${files.length / 2} cards`);
for (const tag of imgs) {
  if (!/\salt="[^"]+"/.test(tag)) fail('README.md', `image without alt text: ${tag}`);
  if (!/\swidth="(100|49|23)%"/.test(tag)) fail('README.md', `unexpected width: ${tag}`);
}
for (const [, src] of readme.matchAll(/(?:src|srcset)="([^"]+)"/g)) {
  if (!existsSync(path.join(ROOT, src))) fail('README.md', `missing file ${src}`);
}

console.log(`Checked ${files.length} SVGs (${(totalBytes / 1024).toFixed(0)} KB total) and README.md (${imgs.length} images).`);
if (problems.length) {
  console.error(problems.map((p) => '  x ' + p).join('\n'));
  process.exit(1);
}
console.log('All checks passed.');
