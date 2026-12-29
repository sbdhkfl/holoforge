// Research step 1: collect the top 100 AI repositories on GitHub by stars (via authenticated gh api).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gh = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const QUERIES = [
  'topic:artificial-intelligence',
  'topic:machine-learning',
  'topic:deep-learning',
  'topic:llm',
  'topic:ai',
  'topic:generative-ai',
  'topic:agents',
  'topic:nlp',
  'topic:computer-vision',
  'topic:rag',
  'topic:chatgpt',
  'topic:transformer',
];

const byFull = new Map();
for (const q of QUERIES) {
  for (let page = 1; page <= 3; page++) {
    let out;
    try {
      out = gh(['api', `-X`, 'GET', 'search/repositories', '-f', `q=${q} stars:>500`, '-f', 'sort=stars', '-f', 'order=desc', '-f', `per_page=100`, '-f', `page=${page}`]);
    } catch (err) {
      console.error('query failed', q, page, String(err.message || err).slice(0, 120));
      break;
    }
    const items = out.items || [];
    for (const it of items) {
      if (it.fork || it.archived) continue;
      if (!byFull.has(it.full_name)) byFull.set(it.full_name, {
        full_name: it.full_name, owner: it.owner.login, name: it.name, html_url: it.html_url, description: it.description || '',
        stars: it.stargazers_count, forks: it.forks_count, issues: it.open_issues_count, language: it.language || '?', license: it.license?.spdx_id || 'NOASSERTION',
        size_kb: it.size, default_branch: it.default_branch, pushed_at: it.pushed_at, created_at: it.created_at, topics: it.topics || [], homepage: it.homepage || '', archived: !!it.archived,
      });
    }
    if (items.length < 100) break;
    await sleep(300);
  }
  console.log(q, '→ total unique so far', byFull.size);
}

const all = [...byFull.values()].sort((a, b) => b.stars - a.stars);
const top100 = all.slice(0, 100).map((r, i) => ({ rank: i + 1, ...r }));
fs.writeFileSync(path.join(__dirname, 'top100.json'), JSON.stringify({ collected_at: new Date().toISOString(), queries: QUERIES, repos: top100 }, null, 2));

// markdown table
const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ').slice(0, 110);
let md = `# Top 100 AI repositories on GitHub\n\nCollected ${new Date().toISOString().slice(0, 10)} via GitHub Search API (topics: ${QUERIES.join(', ')}; sorted by stars; forks & archived excluded; non-archived). Stars are a snapshot.\n\n| # | Repository | ★ Stars | Language | License | Size | Open issues | Description |\n|--:|---|--:|---|---|--:|--:|---|\n`;
for (const r of top100) md += `| ${r.rank} | [${r.full_name}](${r.html_url}) | ${r.stars.toLocaleString()} | ${r.language} | ${r.license} | ${(r.size_kb / 1024).toFixed(1)} MB | ${r.issues} | ${esc(r.description)} |\n`;
const langs = {}; for (const r of top100) langs[r.language] = (langs[r.language] || 0) + 1;
md += `\n**Language mix:** ${Object.entries(langs).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ')}\n`;
md += `**Total stars of the top 100:** ${top100.reduce((s, r) => s + r.stars, 0).toLocaleString()}\n`;
fs.writeFileSync(path.join(__dirname, 'top100.md'), md);
console.log('top100 written:', top100.length, 'top 5:', top100.slice(0, 5).map((r) => `${r.full_name}(${r.stars})`).join(', '));
console.log('language mix:', JSON.stringify(langs));
