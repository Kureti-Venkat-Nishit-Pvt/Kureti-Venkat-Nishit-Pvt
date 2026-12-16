// JetBrains Mono, cut down to the characters a card uses and inlined as base64.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const FONT_DIR = fileURLToPath(new URL('../../node_modules/@fontsource/jetbrains-mono/files/', import.meta.url));
const FILES = {
  400: 'jetbrains-mono-latin-400-normal.woff2',
  700: 'jetbrains-mono-latin-700-normal.woff2',
};

export const FONT_FAMILY = 'JBMono';
/** JetBrains Mono advance width, as a fraction of the font size. */
export const ADVANCE = 0.6;

const sources = new Map();
const cache = new Map();

async function source(weight) {
  if (!sources.has(weight)) sources.set(weight, await readFile(FONT_DIR + FILES[weight]));
  return sources.get(weight);
}

/** @font-face rules for the given characters per weight. */
export async function fontFaceCss(charsByWeight) {
  const rules = [];
  for (const [weight, chars] of Object.entries(charsByWeight)) {
    if (!chars.size) continue;
    const text = [...chars].sort().join('');
    const key = `${weight}:${text}`;
    if (!cache.has(key)) {
      const buf = await subsetFont(await source(weight), text, { targetFormat: 'woff2' });
      cache.set(key, buf.toString('base64'));
    }
    rules.push(
      `@font-face{font-family:${FONT_FAMILY};font-weight:${weight};` +
        `src:url(data:font/woff2;base64,${cache.get(key)}) format('woff2')}`,
    );
  }
  return rules.join('');
}
