// The cards. Each takes a render context and returns an SVG string.
import { createHash } from 'node:crypto';
import { Card, n, textWidth, wrap } from './svg.mjs';
import { pixelText } from './pixelfont.mjs';
import { icon } from './icons.mjs';
import { mix } from './theme.mjs';
import { contributionStats, fmtDate, fmtNum, fmtRange, monthName, rng } from './data.mjs';

export const FULL = 1280;
export const HALF = 630;

// GitHub's colours for languages that may appear on project cards.
const LANG_COLORS = {
  HCL: '#844FBA', Bicep: '#519ABA', Python: '#3572A5', PowerShell: '#012456', Shell: '#89E051',
  Dockerfile: '#384D54', TypeScript: '#3178C6', JavaScript: '#F1E05A', Go: '#00ADD8', 'C#': '#178600',
  Java: '#B07219', YAML: '#CB171E', Kusto: '#E1141A', KQL: '#E1141A', Jupyter: '#DA5B0B', 'Jupyter Notebook': '#DA5B0B',
  Rust: '#DEA584', Ruby: '#701516', HTML: '#E34C26', CSS: '#663399', Makefile: '#427819',
};

const shortHash = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 7);

// ---------------------------------------------------------------------------
// 1. Header: pixel photo, pixel name on a contribution grid, role and location
// ---------------------------------------------------------------------------
export async function header({ config, theme: t, face }) {
  const W = FULL;
  const H = 420;
  const c = new Card({
    width: W,
    height: H,
    theme: t,
    period: 14,
    title: config.name,
    desc: `${config.name}: ${config.role}, ${config.location}`,
  });
  let body = '';

  // --- the photo as a grid of squares, rippling out from the centre
  const g = face.size;
  const fcell = 360 / g;
  const fsq = fcell * 0.84;
  const fx = 36;
  const fy = 30;
  const centre = (g - 1) / 2;
  const jitter = rng(config.username + ':face');
  body += '<g>';
  for (let r = 0; r < g; r++) {
    for (let col = 0; col < g; col++) {
      const v = face.cells[r * g + col];
      // light: dark pixels -> strongest shade. dark: flipped, so light pixels glow.
      const fill = v === 0 ? t.empty : t.shades[(t.mode === 'light' ? v : 8 - v) - 1];
      const dist = Math.hypot(col - centre, r - centre) / centre;
      const delay = 0.1 + dist * 1.15 + jitter() * 0.15;
      body += c.rect(fx + col * fcell, fy + r * fcell, fsq, fsq, { rx: 1.6, fill, cls: c.a(c.pop, delay) });
    }
  }
  body += '</g>';

  // --- the name, drawn in a 5x7 pixel font on a contribution grid
  const px = pixelText(config.name);
  const gx = 452;
  const area = W - gx - 40;
  const cols = Math.max(52, px.width + 4);
  const cell = Math.min(18, area / cols);
  const sq = cell * 0.8;
  const gy = 102;
  const off = Math.floor((cols - px.width) / 2);
  const lit = new Set(px.cells.map((p) => `${p.col + off},${p.row}`));
  const rand = rng(config.username + ':grid');
  const L = t.levels;
  const P = c.period;
  const H0 = c.hold;
  const LIGHT_AT = 2.1; // seconds after a square appears that the name lights up

  const gridClass = (from, isName) => {
    const to = isName ? 4 : 0;
    const cls = `g${from}${to}`;
    return c.anim(cls, [
      [0, `opacity:0;transform:scale(.3);fill:${L[from]}`],
      [0.27, 'opacity:1;transform:scale(1.15)'],
      [0.45, `opacity:1;transform:scale(1);fill:${L[from]}`],
      [LIGHT_AT, `fill:${L[from]}`],
      [LIGHT_AT + 0.5, `fill:${L[to]}`],
      [H0, `opacity:1;transform:scale(1);fill:${L[to]}`],
      [H0 + 0.35, `opacity:0;transform:scale(.3);fill:${L[to]}`],
      [P, `opacity:0;transform:scale(.3);fill:${L[from]}`],
    ]);
  };

  let clip = '';
  body += '<g>';
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < 7; row++) {
      const isName = lit.has(`${col},${row}`);
      const x = gx + col * cell;
      const y = gy + row * cell;
      const roll = rand();
      const from = roll < 0.42 ? 0 : roll < 0.67 ? 1 : roll < 0.83 ? 2 : roll < 0.94 ? 3 : 4;
      const delay = 0.05 + col * 0.03 + row * 0.012;
      body += c.rect(x, y, sq, sq, {
        rx: 2.4,
        fill: isName ? L[4] : L[0],
        cls: c.a(gridClass(from, isName), delay),
      });
      if (isName) clip += c.rect(x, y, sq, sq, { rx: 2.4 });
    }
  }
  body += '</g>';

  // --- a soft light sweeping across the lit name squares
  const sweepW = 180;
  const nameX = gx + off * cell;
  const nameW = px.width * cell;
  const sweepStart = 0.05 + (off + px.width) * 0.03 + LIGHT_AT + 0.7;
  c.defs.push(
    `<linearGradient id="sw" x1="0" x2="1" y1="0" y2="0">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
      `<stop offset=".5" stop-color="#fff" stop-opacity="${t.mode === 'light' ? 0.6 : 0.7}"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
    `<clipPath id="nm">${clip}</clipPath>`,
  );
  const travel = nameW + sweepW + 40;
  c.anim(
    'sweep',
    [
      [0, 'transform:translateX(0)'],
      [sweepStart, 'transform:translateX(0)'],
      [sweepStart + 1.5, `transform:translateX(${n(travel)}px)`],
      [P, `transform:translateX(${n(travel)}px)`],
    ],
    { box: false, ease: 'ease-in-out' },
  );
  body +=
    `<g clip-path="url(#nm)">` +
    c.rect(nameX - sweepW - 20, gy - 4, sweepW, 7 * cell + 8, { fill: 'url(#sw)', cls: 'sweep' }) +
    `</g>`;

  // --- prompt above, legend below
  body += c.text(gx, gy - 24, `~/${config.username} $ whoami`, { size: 18, fill: t.muted, cls: c.a(c.fade, 0.2) });
  const legendY = gy + 7 * cell + 22;
  const gridRight = gx + cols * cell - (cell - sq);
  let lx = gridRight - 5 * 16 - textWidth('More', 14) - 8;
  body += c.text(lx - 8, legendY, 'Less', { size: 14, fill: t.muted, anchor: 'end', cls: c.a(c.fade, 1.6) });
  for (let i = 0; i < 5; i++) {
    body += c.rect(lx + i * 16, legendY - 11, 12, 12, { rx: 2, fill: L[i], cls: c.a(c.pop, 1.6 + i * 0.06) });
  }
  body += c.text(lx + 5 * 16 + 4, legendY, 'More', { size: 14, fill: t.muted, cls: c.a(c.fade, 1.9) });

  // --- role, location, handle
  const ty = legendY + 64;
  body += c.text(gx, ty, config.role, { size: 36, weight: 700, cls: c.a(c.fade, 1.2) });
  body += icon('pin', gx - 2, ty + 22, 24, t.accent, { cls: c.a(c.pop, 1.4) });
  body += c.text(gx + 30, ty + 42, config.location, { size: 22, fill: t.muted, cls: c.a(c.fade, 1.45) });
  body += c.text(gx, ty + 84, `@${config.username}`, { size: 20, fill: t.accent, cls: c.a(c.fade, 1.7) });

  return c.render(body);
}

// ---------------------------------------------------------------------------
// 2. About: a git log --graph panel
// ---------------------------------------------------------------------------
export async function about({ config, theme: t }) {
  const items = config.about ?? [];
  const rowH = 52;
  const first = 168;
  const H = first + Math.max(0, items.length - 1) * rowH + 52;
  const c = new Card({
    width: FULL,
    height: H,
    theme: t,
    period: 12,
    title: 'About',
    desc: 'About, as a git log: ' + items.map((i) => i.message).join('; '),
  });
  let body = c.heading(40, 52, 'About', 'git log --graph');

  // terminal panel
  body += c.rect(28, 78, FULL - 56, H - 100, { rx: 10, fill: 'none', stroke: t.border });
  body += c.typed(52, 118, '$ git log --graph --oneline --decorate', { size: 18, fill: t.muted, start: 0.15, step: 0.025 });

  const gxl = 66;
  const step = 0.45;
  const start = 1.2;
  if (items.length > 1) {
    const y0 = first;
    const y1 = first + (items.length - 1) * rowH;
    const len = y1 - y0;
    c.anim(
      'draw',
      [
        [0, `stroke-dashoffset:${len}`],
        [(items.length - 1) * step, 'stroke-dashoffset:0'],
        [c.hold, 'stroke-dashoffset:0'],
        [c.hold + 0.35, `stroke-dashoffset:${len}`],
        [c.period, `stroke-dashoffset:${len}`],
      ],
      { box: false, ease: 'linear' },
    );
    body +=
      `<path d="M${gxl} ${y0}V${y1}" stroke="${t.accent}" stroke-width="3" stroke-dasharray="${len}" ` +
      `class="${c.a('draw', start)}"/>`;
  }
  items.forEach((item, i) => {
    const y = first + i * rowH;
    const d = start + i * step;
    body += c.rect(gxl - 9, y - 9, 18, 18, { rx: 3, fill: i === 0 ? t.strong : t.accent, cls: c.a(c.pop, d) });
    let x = 96;
    const size = 20;
    body += c.text(x, y + 7, shortHash(item.message), { size, fill: t.accent, cls: c.a(c.fade, d + 0.1) });
    x += textWidth('0000000 ', size);
    if (i === 0) {
      const deco = '(HEAD -> main)';
      body += c.text(x, y + 7, deco, { size, weight: 700, fill: t.strong, cls: c.a(c.fade, d + 0.15) });
      x += textWidth(deco + ' ', size);
    }
    body += c.text(x, y + 7, item.message, { size, cls: c.a(c.fade, d + 0.2) });
    if (item.date) {
      body += c.text(FULL - 52, y + 7, item.date, { size: 18, fill: t.muted, anchor: 'end', cls: c.a(c.fade, d + 0.25) });
    }
  });
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 3. Stack: tiles with a logo and a name, flipping in one by one
// ---------------------------------------------------------------------------
export async function stack({ config, theme: t }) {
  const tools = (config.stack ?? []).slice(0, 16);
  const perRow = 8;
  const tw = 138;
  const th = 128;
  const gap = 12;
  const rows = Math.max(1, Math.ceil(tools.length / perRow));
  const top = 84;
  const H = top + rows * (th + gap) - gap + 34;
  const x0 = (FULL - (perRow * tw + (perRow - 1) * gap)) / 2;
  const c = new Card({
    width: FULL,
    height: H,
    theme: t,
    period: 12,
    title: 'Tech stack',
    desc: 'Tech stack: ' + tools.map((s) => s.name).join(', '),
  });
  let body = c.heading(40, 52, 'Stack', `${tools.length} tools`);
  tools.forEach((tool, i) => {
    const x = x0 + (i % perRow) * (tw + gap);
    const y = top + Math.floor(i / perRow) * (th + gap);
    const d = 0.3 + i * 0.11;
    const lines = wrap(tool.name, 11, 2);
    let tile = c.rect(0, 0, tw, th, { rx: 10, fill: t.empty, stroke: t.border });
    tile += c.rect(tw - 16, 8, 8, 8, { rx: 1.5, fill: t.levels[1 + (i % 4)] });
    tile += icon(tool.icon, (tw - 44) / 2, 18, 44, t.text);
    lines.forEach((line, k) => {
      const ly = lines.length === 1 ? 100 : 92 + k * 21;
      tile += c.text(tw / 2, ly, line, { size: 17, anchor: 'middle' });
    });
    body += `<g transform="translate(${n(x)} ${n(y)})"><g class="${c.a(c.flip, d)}">${tile}</g></g>`;
  });
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 4. Stats: towers of stacked blocks on a log scale
// ---------------------------------------------------------------------------
export async function stats({ data, theme: t }) {
  const W = HALF;
  const H = 400;
  const tot = data.totals;
  const metrics = [
    ['Commits', tot.commits],
    ['PRs', tot.pullRequests],
    ['Issues', tot.issues],
    ['Stars', tot.stars],
    ['Repos', tot.repos],
  ];
  const c = new Card({
    width: W,
    height: H,
    theme: t,
    period: 11,
    title: 'GitHub stats',
    desc:
      (data.sample ? 'Sample data. ' : '') +
      'GitHub stats: ' + metrics.map(([k, v]) => `${k} ${v}`).join(', '),
  });
  let body = c.heading(30, 50, 'Stats', data.sample ? '' : 'all time');
  if (data.sample) body += c.sampleBadge();

  const maxBlocks = 9;
  const bs = 17;
  const st = 20;
  const base = 318;
  const max = Math.max(1, ...metrics.map(([, v]) => v));
  const slot = (W - 40) / metrics.length;
  metrics.forEach(([label, v], i) => {
    const h = v > 0 ? Math.max(1, Math.round((maxBlocks * Math.log10(v + 1)) / Math.log10(max + 1))) : 0;
    const tx = 20 + i * slot + (slot - (3 * st - (st - bs))) / 2;
    const d0 = 0.35 + i * 0.28;
    for (let r = 0; r < h; r++) {
      const fill = t.levels[1 + Math.min(3, Math.floor((r * 4) / maxBlocks))];
      let row = '';
      for (let k = 0; k < 3; k++) row += c.rect(tx + k * st, base - (r + 1) * st, bs, bs, { rx: 2.5, fill });
      body += `<g class="${c.a(c.drop, d0 + r * 0.07)}">${row}</g>`;
    }
    const cx = tx + (3 * st - (st - bs)) / 2;
    const topY = base - h * st - 14;
    body += c.text(cx, topY, fmtNum(v), { size: 24, weight: 700, anchor: 'middle', cls: c.a(c.fade, d0 + h * 0.07 + 0.2) });
    body += c.text(cx, base + 34, label, { size: 17, fill: t.muted, anchor: 'middle', cls: c.a(c.fade, d0) });
  });
  // the ground: a row of small empty squares
  for (let x = 24; x < W - 24; x += 10) {
    body += c.rect(x, base + 4, 7, 7, { rx: 1.2, fill: t.border });
  }
  body += c.text(W / 2, H - 18, 'log scale', { size: 13, fill: t.muted, anchor: 'middle' });
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 5. Languages: a 10x10 grid, one square per percent
// ---------------------------------------------------------------------------
export function languageShares(languages, maxItems = 5) {
  const total = languages.reduce((s, l) => s + l.size, 0);
  if (!total) return [];
  const sorted = [...languages].sort((a, b) => b.size - a.size);
  const items = sorted.slice(0, maxItems).map((l) => ({ name: l.name, size: l.size }));
  const rest = sorted.slice(maxItems).reduce((s, l) => s + l.size, 0);
  if (rest > 0) items.push({ name: 'Other', size: rest });
  // largest remainder, so the squares add up to exactly 100
  const exact = items.map((l) => (l.size / total) * 100);
  const squares = exact.map(Math.floor);
  let left = 100 - squares.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        squares[i]++;
        left--;
      }
    });
  let out = items.map((l, i) => ({ ...l, squares: squares[i] }));
  // fold languages that round to nothing into Other
  const zero = out.filter((l) => l.squares === 0 && l.name !== 'Other');
  if (zero.length) {
    out = out.filter((l) => l.squares > 0 || l.name === 'Other');
    const other = out.find((l) => l.name === 'Other') ?? out[out.push({ name: 'Other', size: 0, squares: 0 }) - 1];
    other.size += zero.reduce((s, l) => s + l.size, 0);
  }
  return out.filter((l) => l.squares > 0);
}

export async function languages({ data, theme: t }) {
  const W = HALF;
  const H = 400;
  const shares = languageShares(data.languages ?? []);
  const palette = [t.strong, t.accent, t.levels[2], t.levels[1], t.muted];
  const other = mix(t.muted, t.bg, 0.55);
  shares.forEach((s, i) => (s.color = s.name === 'Other' ? other : palette[Math.min(i, palette.length - 1)]));
  const c = new Card({
    width: W,
    height: H,
    theme: t,
    period: 12,
    title: 'Languages',
    desc:
      (data.sample ? 'Sample data. ' : '') +
      'Languages by code size: ' + shares.map((s) => `${s.name} ${s.squares}%`).join(', '),
  });
  let body = c.heading(30, 50, 'Languages', data.sample ? '' : 'by bytes');
  if (data.sample) body += c.sampleBadge();

  const cell = 25;
  const sq = 21;
  const x0 = 34;
  const y0 = 86;
  const fills = shares.flatMap((s) => Array(s.squares).fill(s.color));
  for (let i = 0; i < 100; i++) {
    const x = x0 + (i % 10) * cell;
    const y = y0 + Math.floor(i / 10) * cell;
    body += c.rect(x, y, sq, sq, { rx: 3, fill: fills[i] ?? t.empty, cls: c.a(c.pop, 0.3 + i * 0.03) });
  }

  const lx = 316;
  shares.forEach((s, k) => {
    const y = 112 + k * 40;
    const d = 0.4 + k * 0.25;
    const name = s.name.length > 13 ? s.name.slice(0, 12) + '.' : s.name;
    body += c.rect(lx, y - 15, 18, 18, { rx: 3, fill: s.color, cls: c.a(c.pop, d) });
    body += c.text(lx + 30, y, name, { size: 19, cls: c.a(c.fade, d + 0.05) });
    body += c.text(W - 34, y, `${s.squares}%`, { size: 19, weight: 700, anchor: 'end', cls: c.a(c.fade, d + 0.1) });
  });
  if (!shares.length) body += c.text(lx, 120, 'No language data yet', { size: 18, fill: t.muted });
  body += c.text(x0, H - 20, '1 square = 1%', { size: 14, fill: t.muted });
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 6. Streak: the year graph, the longest streak lighting up, and the numbers
// ---------------------------------------------------------------------------
export async function streak({ data, theme: t }) {
  const W = FULL;
  const H = 330;
  const s = contributionStats(data.calendar);
  const c = new Card({
    width: W,
    height: H,
    theme: t,
    period: 14,
    title: 'Contributions',
    desc:
      (data.sample ? 'Sample data. ' : '') +
      `${s.total} total contributions, current streak ${s.current.length} days, longest streak ${s.longest.length} days.`,
  });
  let body = c.heading(40, 52, 'Contributions', 'last 12 months');
  if (data.sample) body += c.sampleBadge();

  const cell = 15;
  const sq = 12;
  const gx = 96;
  const gy = 112;

  // month labels
  let lastMonth = null;
  let lastX = -99;
  s.weeks.forEach((week, w) => {
    const m = week[0]?.date.slice(0, 7);
    if (m && m !== lastMonth) {
      const x = gx + w * cell;
      if (x - lastX >= 3 * cell && w < 51) {
        body += c.text(x, gy - 12, monthName(week[0].date), { size: 14, fill: t.muted, cls: c.a(c.fade, 0.2 + w * 0.028) });
        lastX = x;
      }
      lastMonth = m;
    }
  });
  [
    [1, 'Mon'],
    [3, 'Wed'],
    [5, 'Fri'],
  ].forEach(([r, label]) => {
    body += c.text(gx - 10, gy + r * cell + 10, label, { size: 14, fill: t.muted, anchor: 'end', cls: c.a(c.fade, 0.2) });
  });

  // the squares
  const pos = new Map();
  s.weeks.forEach((week, w) => {
    week.forEach((day, r) => {
      const x = gx + w * cell;
      const y = gy + r * cell;
      pos.set(day.date, [x, y]);
      body += c.rect(x, y, sq, sq, { rx: 2.4, fill: t.levels[day.level], cls: c.a(c.pop, 0.2 + w * 0.028 + r * 0.012) });
    });
  });

  // the longest streak, one day at a time (or the longest one inside the window if it is older)
  let run = [];
  const inWindow = (st) => {
    const out = [];
    if (!st.start) return out;
    for (let d = st.start; d <= st.end; d = addDay(d)) if (pos.has(d)) out.push(d);
    return out;
  };
  run = inWindow(s.longest);
  if (!run.length) {
    let cur = [];
    for (const day of s.weeks.flat()) {
      if (day.count > 0) cur.push(day.date);
      else cur = [];
      if (cur.length >= run.length) run = [...cur];
    }
  }
  const litStart = 2.0;
  const litStep = run.length ? Math.min(0.12, 2.6 / run.length) : 0;
  run.forEach((date, i) => {
    const [x, y] = pos.get(date);
    body += c.rect(x - 1, y - 1, sq + 2, sq + 2, {
      rx: 3,
      fill: t.accent,
      stroke: t.text,
      sw: 1.4,
      cls: c.a(c.pop, litStart + i * litStep),
    });
  });

  // legend
  const ly = gy + 7 * cell + 28;
  body += c.rect(gx, ly - 12, 13, 13, { rx: 2.5, fill: t.accent, stroke: t.text, sw: 1.4 });
  body += c.text(gx + 22, ly, 'longest streak', { size: 14, fill: t.muted });
  const right = gx + 53 * cell - (cell - sq);
  let lx = right - 5 * 16 - textWidth('More', 14) - 6;
  body += c.text(lx - 8, ly, 'Less', { size: 14, fill: t.muted, anchor: 'end' });
  for (let i = 0; i < 5; i++) body += c.rect(lx + i * 16, ly - 12, 12, 12, { rx: 2, fill: t.levels[i] });
  body += c.text(lx + 5 * 16 + 2, ly, 'More', { size: 14, fill: t.muted });
  body += c.text(gx, ly + 40, `${fmtNum(s.yearTotal)} contributions in the last year`, {
    size: 17,
    fill: t.text,
    cls: c.a(c.fade, 1.8),
  });

  // the numbers
  const sx = 960;
  for (let y = 84; y < H - 24; y += 12) body += c.rect(sx - 32, y, 6, 6, { rx: 1, fill: t.border });
  const blocks = [
    ['Total contributions', fmtNum(s.total), `${fmtDate(s.first)} - Present`],
    [
      'Current streak',
      `${s.current.length} ${s.current.length === 1 ? 'day' : 'days'}`,
      s.current.length ? fmtRange(s.current.start, s.current.end) : 'no active streak',
    ],
    [
      'Longest streak',
      `${s.longest.length} ${s.longest.length === 1 ? 'day' : 'days'}`,
      s.longest.length ? fmtRange(s.longest.start, s.longest.end) : '-',
    ],
  ];
  blocks.forEach(([label, value, sub], i) => {
    const y = 96 + i * 80;
    const d = 0.6 + i * 0.3;
    body += c.text(sx, y, label, { size: 16, fill: t.muted, cls: c.a(c.fade, d) });
    body += c.text(sx, y + 32, value, { size: 30, weight: 700, fill: i === 2 ? t.accent : t.text, cls: c.a(c.fade, d + 0.1) });
    body += c.text(sx, y + 54, sub, { size: 15, fill: t.muted, cls: c.a(c.fade, d + 0.2) });
  });
  return c.render(body);
}

const addDay = (d) => new Date(Date.parse(d + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// 7. Projects: a heading card and one card per project
// ---------------------------------------------------------------------------
export async function projectsHeading({ config, theme: t }) {
  const H = 100;
  const count = (config.projects ?? []).length;
  const c = new Card({ width: FULL, height: H, theme: t, period: 10, title: 'Projects', desc: `Projects: ${count} cards follow.` });
  let body = c.heading(40, 60, 'Projects', 'click a card to open it');
  // a strip of squares that fills from faint to full
  const n0 = 26;
  for (let i = 0; i < n0; i++) {
    const x = FULL - 40 - (n0 - i) * 17;
    const lvl = Math.min(4, Math.floor((i / n0) * 5));
    body += c.rect(x, 41, 13, 13, { rx: 2.4, fill: t.levels[lvl], cls: c.a(c.pop, 0.2 + i * 0.05) });
  }
  return c.render(body);
}

export function projectInfo(p, data, config) {
  const fetched = p.repo ? data.projects?.[p.repo.toLowerCase()] : null;
  const [owner, repoName] = p.repo ? p.repo.split('/') : [config.username, null];
  const language = fetched?.language?.name || p.language || '';
  return {
    name: p.name || repoName || 'Project',
    owner,
    path: p.repo ? `github.com/${p.repo}` : `github.com/${config.username}`,
    url: p.url || fetched?.url || (p.repo ? `https://github.com/${p.repo}` : `https://github.com/${config.username}`),
    description: p.description || fetched?.description || '',
    language,
    languageColor: fetched?.language?.color || LANG_COLORS[language] || null,
    tags: p.tags?.length ? p.tags : fetched?.topics ?? [],
    stars: fetched ? fetched.stars : null,
  };
}

export async function project({ info, theme: t }) {
  const W = HALF;
  const H = 210;
  const c = new Card({
    width: W,
    height: H,
    theme: t,
    period: 10,
    title: info.name,
    desc: [info.name, info.description, info.language, info.tags.join(', ')].filter(Boolean).join('. '),
  });
  let body = '';
  body += icon('repo', 30, 31, 28, t.accent, { cls: c.a(c.pop, 0.2) });
  body += c.text(70, 54, info.name, { size: 26, weight: 700, cls: c.a(c.fade, 0.3) });
  body += c.text(70, 80, info.path, { size: 15, fill: t.muted, cls: c.a(c.fade, 0.4) });

  // a 3x3 corner motif
  for (let i = 0; i < 9; i++) {
    const lvl = [1, 2, 3, 2, 3, 4, 3, 4, 4][i];
    body += c.rect(W - 66 + (i % 3) * 13, 26 + Math.floor(i / 3) * 13, 10, 10, {
      rx: 1.8,
      fill: t.levels[lvl],
      cls: c.a(c.pop, 0.3 + ((i % 3) + Math.floor(i / 3)) * 0.08),
    });
  }

  const lines = info.description ? wrap(info.description, 52, 2) : [];
  lines.forEach((line, k) => {
    body += c.text(30, 122 + k * 26, line, { size: 18, cls: c.a(c.fade, 0.5 + k * 0.12) });
  });

  // bottom row: language, tags, stars
  const by = H - 28;
  let x = 30;
  let d = 0.8;
  if (info.language) {
    body += c.rect(x, by - 12, 13, 13, { rx: 2.5, fill: info.languageColor || t.accent, cls: c.a(c.pop, d) });
    body += c.text(x + 21, by, info.language, { size: 16, fill: t.muted, cls: c.a(c.fade, d) });
    x += 21 + textWidth(info.language, 16) + 20;
  }
  const limit = W - 30 - (info.stars != null ? 70 : 0);
  for (const tag of info.tags) {
    const w = textWidth(tag, 14) + 18;
    if (x + w > limit) break;
    d += 0.1;
    body += c.rect(x, by - 18, w, 25, { rx: 5, fill: t.empty, stroke: t.border, cls: c.a(c.pop, d) });
    body += c.text(x + 9, by, tag, { size: 14, fill: t.text, cls: c.a(c.fade, d) });
    x += w + 8;
  }
  if (info.stars != null) {
    const label = fmtNum(info.stars);
    body += c.text(W - 30, by, label, { size: 16, fill: t.muted, anchor: 'end', cls: c.a(c.fade, d + 0.1) });
    body += icon('star', W - 30 - textWidth(label, 16) - 24, by - 16, 19, t.muted, { cls: c.a(c.pop, d + 0.1) });
  }
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 8. Links: one small button per link
// ---------------------------------------------------------------------------
export async function link({ link: l, theme: t }) {
  const W = 300;
  const H = 84;
  const c = new Card({ width: W, height: H, theme: t, period: 10, title: l.label, desc: `${l.label}: ${l.url.replace(/^mailto:/, '')}` });
  let body = '';
  body += icon(l.icon, 26, 25, 34, t.text, { cls: c.a(c.pop, 0.2) });
  body += c.text(76, 51, l.label, { size: 22, weight: 700, cls: c.a(c.fade, 0.35) });
  // a pixel arrow pointing up-right
  const arrow = ['..###', '...##', '..#.#', '.#...', '#....'];
  arrow.forEach((row, r) =>
    [...row].forEach((p, k) => {
      if (p !== '#') return;
      body += c.rect(W - 56 + k * 6, 27 + r * 6, 5, 5, { rx: 1, fill: t.accent, cls: c.a(c.pop, 0.5 + (k + 4 - r) * 0.05) });
    }),
  );
  return c.render(body);
}

// ---------------------------------------------------------------------------
// 9. Footer: git push, a filling bar, "Everything up-to-date"
// ---------------------------------------------------------------------------
export async function footer({ config, theme: t }) {
  const W = FULL;
  const H = 210;
  const c = new Card({ width: W, height: H, theme: t, period: 12, title: 'git push origin main', desc: 'git push origin main. Everything up-to-date.' });
  let body = '';
  body += c.text(40, 62, '$', { size: 24, weight: 700, fill: t.accent, cls: c.a(c.fade, 0.1) });
  body += c.typed(70, 62, 'git push origin main', { size: 24, start: 0.25, step: 0.06 });
  const count = 50;
  const stepX = (W - 80) / count;
  const size = stepX - 5;
  const start = 1.7;
  for (let i = 0; i < count; i++) {
    const lvl = 1 + Math.min(3, Math.floor((i / count) * 4));
    body += c.rect(40 + i * stepX, 88, size, size, { rx: 2.5, fill: t.levels[lvl], cls: c.a(c.pop, start + i * 0.035) });
  }
  const done = start + count * 0.035 + 0.2;
  body += c.text(40, 160, 'Everything up-to-date', { size: 24, weight: 700, fill: t.accent, cls: c.a(c.fade, done) });
  body += c.text(W - 40, 160, `github.com/${config.username}`, { size: 16, fill: t.muted, anchor: 'end', cls: c.a(c.fade, done + 0.2) });
  return c.render(body);
}
