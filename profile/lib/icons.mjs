// Logos from simple-icons; a simple line icon when simple-icons has none.
import * as simpleIcons from 'simple-icons';
import { n } from './svg.mjs';

// 24x24 stroked line icons.
export const LINE_ICONS = {
  cloud: 'M7 18.5h10.5a4.5 4.5 0 0 0 .6-8.96A6.5 6.5 0 0 0 5.6 8.6 5 5 0 0 0 7 18.5z',
  pipeline: 'M2.5 8.5h6v7h-6zM15.5 8.5h6v7h-6zM8.5 12h6.5M12.5 9.5L15 12l-2.5 2.5',
  braces: 'M8.5 3.5H7.5A2.5 2.5 0 0 0 5 6v3.5L3 12l2 2.5V18a2.5 2.5 0 0 0 2.5 2.5h1M15.5 3.5h1A2.5 2.5 0 0 1 19 6v3.5l2 2.5-2 2.5V18a2.5 2.5 0 0 1-2.5 2.5h-1',
  terminal: 'M3 4.5h18v15H3zM7 9.5l3 2.5-3 2.5M12.5 15h4.5',
  query: 'M3.5 4.5h17l-6.5 7.5v6l-4 2v-8z',
  mail: 'M3 5.5h18v13H3zM3.5 6.5l8.5 6.5 8.5-6.5',
  in: 'M3.5 3.5h17v17h-17zM8 10.5V17M8 7.2v.1M12 17v-6.5M12 13.5a3 3 0 0 1 6 0V17',
  star: 'M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.8l-5.3 2.9 1.1-6-4.4-4.2 6-.8z',
  repo: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3',
  pin: 'M12 21s-6.5-5.8-6.5-11a6.5 6.5 0 0 1 13 0c0 5.2-6.5 11-6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  square: 'M4.5 4.5h15v15h-15z',
};

function simpleIcon(slug) {
  if (!slug) return null;
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
  return simpleIcons[key] ?? null;
}

/** Does simple-icons (or the line set) know this name? */
export function iconKind(name) {
  if (simpleIcon(name)) return 'logo';
  if (LINE_ICONS[name]) return 'line';
  return 'none';
}

/**
 * An icon of `size` px at (x, y) top-left, drawn in `color`.
 * `name` is a simple-icons slug or a LINE_ICONS key.
 */
export function icon(name, x, y, size, color, { cls = '' } = {}) {
  const s = size / 24;
  const open = `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s * 1000) / 1000})">`;
  const inner = cls ? `<g class="${cls}">` : '';
  const close = (cls ? '</g>' : '') + '</g>';
  const si = simpleIcon(name);
  if (si) return `${open}${inner}<path d="${si.path}" fill="${color}"/>${close}`;
  const d = LINE_ICONS[name] ?? LINE_ICONS.square;
  return (
    `${open}${inner}<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(1.8)}" ` +
    `stroke-linecap="round" stroke-linejoin="round"/>${close}`
  );
}
