#!/usr/bin/env node
// Opens a pull request against an upstream GitHub repo using only the API (no full clone needed).
// Usage: node research/make-pr.mjs <spec.json>
// spec: { full: "owner/repo", branch: "fix/...", title, body, files: [ { path, find, replace, all?, content?, message? } ] }
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function gh(args, input = null) {
  const out = execFileSync('gh', ['api', ...args], { encoding: 'utf8', input: input === null ? undefined : JSON.stringify(input), maxBuffer: 32 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] });
  return out.trim() ? JSON.parse(out) : null;
}
const encPath = (p) => p.split('/').map(encodeURIComponent).join('/');

const me = execFileSync('gh', ['api', 'user', '-q', '.login'], { encoding: 'utf8' }).trim();
const [owner, repo] = spec.full.split('/');
const upstream = gh([`repos/${owner}/${repo}`]);
const base = spec.base || upstream.default_branch;

// 1. fork
let fork = null;
try { fork = gh([`repos/${me}/${repo}`]); } catch (_) {}
if (!fork || fork.message === 'Not Found') {
  console.log(`forking ${spec.full} → ${me}/${repo} …`);
  try { gh(['-X', 'POST', `repos/${owner}/${repo}/forks`, '-f', 'default_branch_only=true']); } catch (e) { console.log('fork request:', String(e.stderr || e.message).slice(0, 200)); }
  for (let i = 0; i < 40; i++) {
    await sleep(4000);
    try { const f = gh([`repos/${me}/${repo}`]); if (f && f.id) { fork = f; break; } } catch (_) {}
    process.stdout.write('.');
  }
  if (!fork) { console.error('fork did not become ready'); process.exit(1); }
  console.log('\nfork ready:', fork.full_name);
}
// wait until fork has commits (fork of big repo may take a moment)
for (let i = 0; i < 30; i++) {
  try { fork = gh([`repos/${me}/${repo}`]); if (fork.size > 0 && fork.default_branch) break; } catch (_) {}
  await sleep(3000);
}

// 2. head sha (upstream head preferred; fall back to fork head)
let headSha;
try { headSha = gh([`repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(base)}`]).object.sha; } catch (_) { headSha = gh([`repos/${me}/${repo}/git/ref/heads/${encodeURIComponent(fork.default_branch || base)}`]).object.sha; }
// make sure the fork has the commit; otherwise use fork head
try {
  const chk = gh([`repos/${me}/${repo}/git/commit/${headSha}`]);
  if (!chk?.sha) throw new Error('missing');
} catch (_) {
  headSha = gh([`repos/${me}/${repo}/git/ref/heads/${encodeURIComponent(fork.default_branch || base)}`]).object.sha;
  console.log('using fork head sha', headSha.slice(0, 8));
}

// 3. create branch on fork
const branch = spec.branch;
try { gh(['-X', 'POST', `repos/${me}/${repo}/git/refs`, '-f', `ref=${'refs/heads/' + branch}`, '-f', `sha=${headSha}`]); console.log('branch created:', branch); }
catch (e) { console.log('branch create note:', String(e.stderr || e.message).slice(0, 160)); }

// 4. apply file edits
for (const f of spec.files) {
  const cur = gh([`repos/${owner}/${repo}/contents/${encPath(f.path)}?ref=${headSha}`]);
  if (!cur || !cur.content) throw new Error('cannot read ' + f.path);
  let text = Buffer.from(cur.content, 'base64').toString('utf8');
  const before = text;
  if (typeof f.content === 'string') text = f.content;
  else if (typeof f.find === 'string') {
    if (!text.includes(f.find)) throw new Error(`find string not found in ${f.path}`);
    text = f.all ? text.split(f.find).join(f.replace ?? '') : text.replace(f.find, f.replace ?? '');
  }
  if (text === before) throw new Error('no change for ' + f.path);
  const out = gh(['-X', 'PUT', `repos/${me}/${repo}/contents/${encPath(f.path)}`, '--input', '-'], {
    message: f.message || spec.message || spec.title, content: Buffer.from(text, 'utf8').toString('base64'), sha: cur.sha, branch,
  });
  console.log('updated', f.path, '→', out.commit?.sha?.slice(0, 8));
}

// 5. open PR
const pr = gh(['-X', 'POST', `repos/${owner}/${repo}/pulls`, '--input', '-'], { title: spec.title, head: `${me}:${branch}`, base, body: spec.body || '', maintainer_can_modify: true });
console.log('PR:', pr.html_url || pr.message);
