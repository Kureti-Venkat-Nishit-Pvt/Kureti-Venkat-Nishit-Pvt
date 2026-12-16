// Light and dark palettes. Every card is drawn once per theme.

export const THEMES = {
  light: {
    mode: 'light',
    bg: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    muted: '#7A5E5A',
    // contribution levels, empty -> full
    levels: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
  },
  dark: {
    mode: 'dark',
    bg: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    muted: '#A98F8B',
    levels: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
  },
};

for (const t of Object.values(THEMES)) {
  t.empty = t.levels[0];
  t.accent = t.levels[3];
  t.strong = t.levels[4];
  // 7 shades of the accent for the photo, from faint to full.
  t.shades = ramp(t.levels.slice(1), 7);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(rgb) {
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function mix(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}

/** Spread `count` colours evenly along a list of colour stops. */
export function ramp(stops, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const pos = (i / (count - 1)) * (stops.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(stops.length - 1, lo + 1);
    out.push(mix(stops[lo], stops[hi], pos - lo));
  }
  return out;
}
