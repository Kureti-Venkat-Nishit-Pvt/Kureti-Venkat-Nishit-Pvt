// A small SVG card builder.
//
// Timeline: every animated element runs the same keyframes for one card
// period, shifted by its own animation-delay. The keyframes go
//   hidden -> built (IN seconds) -> held -> cleared (from HOLD) -> hidden
// so the build ripples across the card in delay order, the card stays
// finished for most of the loop, then clears in the same order and rebuilds.
//
// The un-animated (resting) state of every element is its finished look,
// so with prefers-reduced-motion (or no CSS animation at all) the card is
// simply the finished card.
import { ADVANCE, FONT_FAMILY, fontFaceCss } from './font.mjs';

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Trim a number for SVG output. */
export const n = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};

export const textWidth = (str, size) => String(str).length * size * ADVANCE;

const IN = 0.45; // seconds to build one element
const OUT = 0.35; // seconds to clear one element
const DELAY_STEP = 0.02; // delays are rounded to this, so they can share classes

export class Card {
  constructor({ width, height, theme, period = 12, title, desc }) {
    this.width = width;
    this.height = height;
    this.theme = theme;
    this.period = period;
    this.hold = period - 1.7; // second the clear starts (relative to an element's own delay)
    this.title = title;
    this.desc = desc;
    this.chars = { 400: new Set(), 700: new Set() };
    this.frames = new Map();
    this.classes = new Map();
    this.delays = new Map();
    this.defs = [];
  }

  // ---- animation -------------------------------------------------------

  /** Keyframes from [seconds, css] stops on this card's period. */
  keyframes(name, stops) {
    if (this.frames.has(name)) return name;
    const P = this.period;
    const body = stops
      .map(([t, css]) => `${n(Math.max(0, Math.min(100, (t / P) * 100)))}%{${css}}`)
      .join('');
    this.frames.set(name, `@keyframes ${name}{${body}}`);
    return name;
  }

  /** Standard build-hold-clear stops between a hidden and a shown state. */
  cycle(hidden, shown, { mid, inTime = IN } = {}) {
    const H = this.hold;
    const stops = [[0, hidden]];
    if (mid) stops.push([inTime * 0.6, mid]);
    stops.push([inTime, shown], [H, shown], [H + OUT, hidden], [this.period, hidden]);
    return stops;
  }

  /** Register an animation class; returns its name. */
  anim(cls, frames, { box = true, ease = 'ease-out' } = {}) {
    if (!this.classes.has(cls)) {
      const name = this.keyframes(`k${cls}`, frames);
      this.classes.set(
        cls,
        `.${cls}{animation:${name} ${this.period}s ${ease} infinite backwards` +
          (box ? ';transform-box:fill-box;transform-origin:center' : '') +
          '}',
      );
    }
    return cls;
  }

  /** Squares popping in with a small overshoot. */
  get pop() {
    return this.anim('pop', this.cycle('opacity:0;transform:scale(.2)', 'opacity:1;transform:scale(1)', {
      mid: 'opacity:1;transform:scale(1.18)',
    }));
  }

  /** Text and lines fading in while rising a few pixels. */
  get fade() {
    return this.anim('fade', this.cycle('opacity:0;transform:translateY(6px)', 'opacity:1;transform:translateY(0)'), {
      box: false,
    });
  }

  /** Blocks dropping in from above. */
  get drop() {
    return this.anim('drop', this.cycle('opacity:0;transform:translateY(-70px)', 'opacity:1;transform:translateY(0)', {
      mid: 'opacity:1;transform:translateY(4px)',
      inTime: 0.5,
    }));
  }

  /** Tiles flipping in around their vertical axis. */
  get flip() {
    return this.anim('flip', this.cycle('opacity:0;transform:scaleX(0)', 'opacity:1;transform:scaleX(1)', {
      mid: 'opacity:1;transform:scaleX(-.35)',
      inTime: 0.6,
    }));
  }

  /** A delay class for `seconds`. */
  d(seconds) {
    const k = Math.max(0, Math.round(seconds / DELAY_STEP));
    if (!this.delays.has(k)) this.delays.set(k, `.d${k}{animation-delay:${n(k * DELAY_STEP)}s}`);
    return `d${k}`;
  }

  /** "cls dNN" for convenience. */
  a(cls, seconds) {
    return `${cls} ${this.d(seconds)}`;
  }

  // ---- drawing ---------------------------------------------------------

  /** A <text> element. Every string drawn as text must go through here so it lands in the font subset. */
  text(x, y, str, { size = 20, weight = 400, fill = this.theme.text, anchor, cls, extra = '' } = {}) {
    const s = String(str);
    for (const ch of s) this.chars[weight].add(ch);
    const attrs = [
      `x="${n(x)}"`,
      `y="${n(y)}"`,
      `font-size="${size}"`,
      weight !== 400 ? `font-weight="${weight}"` : '',
      `fill="${fill}"`,
      anchor ? `text-anchor="${anchor}"` : '',
      cls ? `class="${cls}"` : '',
      extra,
    ].filter(Boolean);
    return `<text ${attrs.join(' ')}>${esc(s)}</text>`;
  }

  /** Text drawn one character at a time, each character fading in after the previous one. */
  typed(x, y, str, { size = 20, weight = 400, fill, start = 0, step = 0.05 } = {}) {
    const w = size * ADVANCE;
    return [...String(str)]
      .map((ch, i) => (ch === ' ' ? '' : this.text(x + i * w, y, ch, { size, weight, fill, cls: this.a(this.fade, start + i * step) })))
      .join('');
  }

  rect(x, y, w, h, { rx = 0, fill = 'none', stroke, sw = 1, cls, extra = '' } = {}) {
    return (
      `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"` +
      (rx ? ` rx="${n(rx)}"` : '') +
      ` fill="${fill}"` +
      (stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : '') +
      (cls ? ` class="${cls}"` : '') +
      (extra ? ` ${extra}` : '') +
      '/>'
    );
  }

  /** The card background and border. */
  frame() {
    const t = this.theme;
    return this.rect(0.5, 0.5, this.width - 1, this.height - 1, { rx: 14, fill: t.bg, stroke: t.border });
  }

  /** Card heading: three small squares, a title and an optional muted note. */
  heading(x, y, title, note) {
    const t = this.theme;
    let out = '';
    [t.levels[2], t.levels[3], t.levels[4]].forEach((c, i) => {
      out += this.rect(x + i * 11, y - 15, 8, 8 + 0, { rx: 1.5, fill: c, cls: this.a(this.pop, i * 0.08) });
      out += this.rect(x + i * 11, y - 4, 8, 8, { rx: 1.5, fill: i === 1 ? t.levels[1] : c, cls: this.a(this.pop, 0.12 + i * 0.08) });
    });
    out += this.text(x + 44, y, title, { size: 24, weight: 700, cls: this.a(this.fade, 0.15) });
    if (note) {
      out += this.text(x + 44 + textWidth(title, 24) + 14, y, note, { size: 18, fill: t.muted, cls: this.a(this.fade, 0.3) });
    }
    return out;
  }

  /** A small "Sample data" label in the top right corner. */
  sampleBadge() {
    const t = this.theme;
    const label = 'Sample data';
    const w = textWidth(label, 14) + 28;
    const x = this.width - 20 - w;
    return (
      `<g>` +
      this.rect(x, 16, w, 26, { rx: 6, fill: t.bg, stroke: t.accent }) +
      this.rect(x + 9, 25, 7, 7, { rx: 1.5, fill: t.accent }) +
      this.text(x + 22, 34, label, { size: 14, fill: t.muted }) +
      `</g>`
    );
  }

  async render(body) {
    const t = this.theme;
    const css = [
      await fontFaceCss(this.chars),
      `text{font-family:${FONT_FAMILY},ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}`,
      ...this.frames.values(),
      ...this.classes.values(),
      // delay rules come last so they win over the animation shorthand
      ...[...this.delays.entries()].sort((a, b) => a[0] - b[0]).map(([, rule]) => rule),
      '@media (prefers-reduced-motion:reduce){*{animation:none!important}}',
    ].join('\n');
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" ` +
      `viewBox="0 0 ${this.width} ${this.height}" role="img" aria-labelledby="t d">\n` +
      `<title id="t">${esc(this.title)}</title>\n<desc id="d">${esc(this.desc ?? this.title)}</desc>\n` +
      `<style>\n${css}\n</style>\n` +
      (this.defs.length ? `<defs>${this.defs.join('')}</defs>\n` : '') +
      this.frame() +
      '\n' +
      body +
      `\n</svg>\n`
    );
  }
}

/** Wrap text to at most `maxChars` per line (monospace), up to `maxLines` lines. */
export function wrap(str, maxChars, maxLines = Infinity) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= maxChars) line += ' ' + w;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length + 3 > maxChars && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    kept[maxLines - 1] = last + '...';
    return kept;
  }
  return lines;
}
