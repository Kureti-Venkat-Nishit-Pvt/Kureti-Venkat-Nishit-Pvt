// Read public GitHub data for the profile cards and save it to profile/data/github.json.
//   GITHUB_TOKEN=... node profile/fetch.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const ROOT = new URL('./', import.meta.url);
const OUT_DIR = new URL('data/', ROOT);
const OUT_FILE = new URL('github.json', OUT_DIR);
const API = 'https://api.github.com/graphql';
const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping the fetch. render.mjs will use sample data.');
  process.exit(0);
}

const config = JSON.parse(await readFile(new URL('config.json', ROOT), 'utf8'));
const login = config.username;

async function gql(query, variables, { allowPartial = false } = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(API, {
      method: 'POST',
      headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
      body: JSON.stringify({ query, variables }),
    });
    if (res.status >= 500 && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`GitHub API ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
    if (body.errors?.length && !allowPartial) throw new Error(`GitHub API: ${body.errors.map((e) => e.message).join('; ')}`);
    return body.data;
  }
}

// ---- profile, totals, repositories and languages -------------------------

const USER = `query($login:String!,$cursor:String){
  user(login:$login){
    login name createdAt
    followers{totalCount}
    pullRequests{totalCount}
    issues{totalCount}
    repositories(first:100,after:$cursor,ownerAffiliations:OWNER,privacy:PUBLIC){
      totalCount
      pageInfo{hasNextPage endCursor}
      nodes{
        name isFork stargazerCount
        languages(first:20,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}
      }
    }
  }
}`;

let cursor = null;
let user;
const repos = [];
do {
  const data = await gql(USER, { login, cursor });
  if (!data.user) throw new Error(`GitHub user "${login}" not found`);
  user = data.user;
  repos.push(...user.repositories.nodes);
  cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (cursor);

const languageSizes = new Map();
for (const repo of repos) {
  if (repo.isFork) continue;
  for (const { size, node } of repo.languages.edges) {
    const cur = languageSizes.get(node.name) ?? { name: node.name, color: node.color, size: 0 };
    cur.size += size;
    languageSizes.set(node.name, cur);
  }
}

// ---- contribution calendar, one year at a time ----------------------------

const CAL = `query($login:String!,$from:DateTime!,$to:DateTime!){
  user(login:$login){
    contributionsCollection(from:$from,to:$to){
      totalCommitContributions
      contributionCalendar{weeks{contributionDays{date contributionCount contributionLevel}}}
    }
  }
}`;

const now = new Date();
const days = new Map();
let commits = 0;
for (let year = new Date(user.createdAt).getUTCFullYear(); year <= now.getUTCFullYear(); year++) {
  const from = new Date(Math.max(Date.UTC(year, 0, 1), Date.parse(user.createdAt)));
  const to = new Date(Math.min(Date.UTC(year, 11, 31, 23, 59, 59), now.getTime()));
  const data = await gql(CAL, { login, from: from.toISOString(), to: to.toISOString() });
  const cc = data.user.contributionsCollection;
  commits += cc.totalCommitContributions;
  for (const week of cc.contributionCalendar.weeks) {
    for (const d of week.contributionDays) {
      // neighbouring years can both list a boundary day (time zones); keep the larger count
      if ((days.get(d.date)?.count ?? -1) >= d.contributionCount) continue;
      days.set(d.date, { date: d.date, count: d.contributionCount, level: LEVELS[d.contributionLevel] ?? 0 });
    }
  }
}

// ---- the repositories shown on the project cards ---------------------------

const projects = {};
const projectRepos = (config.projects ?? []).map((p) => p.repo).filter(Boolean);
if (projectRepos.length) {
  const fields = projectRepos
    .map((full, i) => {
      const [owner, name] = full.split('/');
      return `p${i}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){
        nameWithOwner url description isPrivate stargazerCount forkCount
        primaryLanguage{name color}
        repositoryTopics(first:8){nodes{topic{name}}}
      }`;
    })
    .join('\n');
  const data = (await gql(`query{${fields}}`, {}, { allowPartial: true })) ?? {};
  projectRepos.forEach((full, i) => {
    const r = data[`p${i}`];
    if (!r || r.isPrivate) {
      console.log(`  ${full}: not public or not found, using config.json only`);
      return;
    }
    projects[full.toLowerCase()] = {
      url: r.url,
      description: r.description,
      stars: r.stargazerCount,
      forks: r.forkCount,
      language: r.primaryLanguage,
      topics: r.repositoryTopics.nodes.map((t) => t.topic.name),
    };
  });
}

// ---- save ---------------------------------------------------------------

const out = {
  fetchedAt: now.toISOString(),
  login: user.login,
  name: user.name,
  createdAt: user.createdAt,
  totals: {
    commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
    repos: user.repositories.totalCount,
    followers: user.followers.totalCount,
  },
  calendar: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  languages: [...languageSizes.values()].sort((a, b) => b.size - a.size),
  projects,
};

await mkdir(OUT_DIR, { recursive: true });
await writeFile(OUT_FILE, JSON.stringify(out, null, 2) + '\n');
console.log(
  `Saved profile/data/github.json: ${out.calendar.length} days, ${out.totals.repos} repos, ` +
    `${out.languages.length} languages, ${Object.keys(projects).length} project repos.`,
);
