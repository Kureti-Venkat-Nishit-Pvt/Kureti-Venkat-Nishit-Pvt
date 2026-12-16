// Load fetched GitHub data, or build clearly-labelled sample data when there is none.
import { existsSync, readFileSync } from 'node:fs';

const DAY = 86400000;
export const iso = (d) => new Date(d).toISOString().slice(0, 10);
export const addDays = (date, k) => iso(Date.parse(date + 'T00:00:00Z') + k * DAY);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (date) => MONTHS[Number(date.slice(5, 7)) - 1];

export function fmtDate(date, { year = true } = {}) {
  const [y, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}` + (year ? `, ${y}` : '');
}

export function fmtRange(a, b) {
  if (!a) return '';
  if (a === b) return fmtDate(a);
  if (a.slice(0, 4) === b.slice(0, 4)) return `${fmtDate(a, { year: false })} - ${fmtDate(b)}`;
  return `${fmtDate(a)} - ${fmtDate(b)}`;
}

export function fmtNum(v) {
  if (v >= 100000) return `${Math.round(v / 1000)}k`;
  if (v >= 10000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return v.toLocaleString('en-US');
}

/** Deterministic PRNG so sample data and decorative noise never change between runs. */
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleData(config) {
  const rand = rng(config.username + ':sample');
  const today = iso(Date.now());
  const days = [];
  let streak = 0;
  for (let i = 400; i >= 0; i--) {
    const date = addDays(today, -i);
    // runs of active days with gaps, roughly like a real calendar
    if (streak > 0) streak--;
    else if (rand() < 0.12) streak = Math.floor(rand() * 18);
    const active = streak > 0 || rand() < 0.25;
    const count = active ? 1 + Math.floor(rand() ** 2 * 14) : 0;
    days.push({ date, count });
  }
  return {
    sample: true,
    login: config.username,
    totals: { commits: 812, pullRequests: 64, issues: 23, stars: 37, repos: 18, followers: 41 },
    calendar: withLevels(days),
    languages: [
      { name: 'HCL', size: 420000 },
      { name: 'Bicep', size: 260000 },
      { name: 'Python', size: 190000 },
      { name: 'PowerShell', size: 90000 },
      { name: 'Shell', size: 40000 },
      { name: 'Dockerfile', size: 12000 },
    ],
    projects: {},
  };
}

/** Add GitHub-style 0..4 levels to days that lack them (quartiles of non-zero days). */
function withLevels(days) {
  const counts = days.map((d) => d.count).filter((c) => c > 0).sort((a, b) => a - b);
  const q = (p) => counts[Math.min(counts.length - 1, Math.floor(counts.length * p))] ?? 1;
  const [q1, q2, q3] = [q(0.25), q(0.5), q(0.75)];
  return days.map((d) => ({
    ...d,
    level: d.level ?? (d.count === 0 ? 0 : d.count <= q1 ? 1 : d.count <= q2 ? 2 : d.count <= q3 ? 3 : 4),
  }));
}

export function loadData(config, file) {
  if (existsSync(file)) {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (data?.calendar?.length) {
      data.sample = false;
      data.calendar = withLevels(data.calendar);
      return data;
    }
  }
  console.log('No fetched data found: rendering sample data (cards will say "Sample data").');
  return sampleData(config);
}

/** Current and longest streaks, totals and the 53-week grid. */
export function contributionStats(calendar) {
  const days = [...calendar].sort((a, b) => a.date.localeCompare(b.date));
  const today = days.at(-1).date;
  const total = days.reduce((s, d) => s + d.count, 0);

  // longest streak (latest one wins ties)
  let best = { length: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run >= best.length) best = { length: run, start: runStart, end: d.date };
    } else run = 0;
  }

  // current streak: counts back from today, or from yesterday if today is still empty
  let i = days.length - 1;
  if (days[i].count === 0) i--;
  let current = { length: 0, start: null, end: null };
  while (i >= 0 && days[i].count > 0) {
    current = { length: current.length + 1, start: days[i].date, end: current.end ?? days[i].date };
    i--;
  }

  // the year graph: 53 week columns ending with the week that holds today
  const byDate = new Map(days.map((d) => [d.date, d]));
  const dow = new Date(today + 'T00:00:00Z').getUTCDay(); // 0 = Sunday
  const start = addDays(today, -(52 * 7 + dow));
  const weeks = [];
  for (let w = 0; w < 53; w++) {
    const week = [];
    for (let r = 0; r < 7; r++) {
      const date = addDays(start, w * 7 + r);
      if (date > today) break;
      week.push(byDate.get(date) ?? { date, count: 0, level: 0 });
    }
    weeks.push(week);
  }
  const yearTotal = weeks.flat().reduce((s, d) => s + d.count, 0);

  return { today, first: days[0].date, total, yearTotal, longest: best, current, weeks, start };
}
