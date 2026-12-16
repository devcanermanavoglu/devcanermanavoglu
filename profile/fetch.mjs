// Reads public GitHub data for the configured user and saves it to profile/data/github.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const dir = new URL('./', import.meta.url);
const { username } = JSON.parse(readFileSync(new URL('config.json', dir), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set: skipping fetch. Cards will use sample data.');
  process.exit(0);
}

const query = `query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } }
    }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
      totalCount
      nodes { stargazerCount languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } } }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: username } })
});
const json = await res.json();
if (!res.ok || json.errors) throw new Error('GitHub API error: ' + JSON.stringify(json.errors || json));

const u = json.data.user, cc = u.contributionsCollection;
const levels = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const langs = {};
for (const r of u.repositories.nodes) for (const e of r.languages.edges) {
  langs[e.node.name] ??= { size: 0, color: e.node.color };
  langs[e.node.name].size += e.size;
}

const data = {
  fetchedAt: new Date().toISOString(),
  commits: cc.totalCommitContributions,
  prs: u.pullRequests.totalCount,
  issues: u.issues.totalCount,
  stars: u.repositories.nodes.reduce((s, r) => s + r.stargazerCount, 0),
  repos: u.repositories.totalCount,
  followers: u.followers.totalCount,
  total: cc.contributionCalendar.totalContributions,
  days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: levels[d.contributionLevel] ?? 0 }))),
  languages: Object.entries(langs).map(([name, v]) => ({ name, size: v.size, color: v.color })).sort((a, b) => b.size - a.size)
};

mkdirSync(new URL('data/', dir), { recursive: true });
writeFileSync(new URL('data/github.json', dir), JSON.stringify(data, null, 2));
console.log(`Saved data for ${username}: ${data.total} contributions, ${data.repos} repos.`);
