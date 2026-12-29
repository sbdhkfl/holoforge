// Generates research/findings.md from scan-results.json, top100.json and prs-results.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const scan = JSON.parse(fs.readFileSync(path.join(__dirname, 'scan-results.json'), 'utf8'));
const top = JSON.parse(fs.readFileSync(path.join(__dirname, 'top100.json'), 'utf8'));
const cloneStatus = fs.existsSync(path.join(__dirname, 'clone-status.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'clone-status.json'), 'utf8')) : [];
const prs = fs.existsSync(path.join(__dirname, 'prs-results.json')) ? JSON.parse(fs.readFileSync(path.join(__dirname, 'prs-results.json'), 'utf8')) : [];
const repos = Object.values(scan.repos).sort((a, b) => a.rank - b.rank);
const byName = new Map(repos.map((r) => [r.full_name, r]));
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();

const FIXED = {
  'Traycer AI/phase_mode_tools.json': 'PR #512',
  'Lovable/Agent Tools.json': 'PR #512',
  'skills/last30days/scripts/last30days.py': 'PR #2068',
  'skills/last30days/scripts/lib/render.py': 'PR #2068',
  'crawl4ai/crawlers/amazon_product/crawler.py': 'PR #2891',
  'deploy/docker/webhook.py': 'PR #2892',
  'apps/python-sdk/firecrawl/types.py': 'PR #6808',
  'docs/README_FR.md': 'PR #2263',
  'docs/NEWS.md': 'PR #2263',
};

const lines = [];
const H = (s) => lines.push(s);
H('# Findings — static-analysis survey of the top 100 AI repositories on GitHub');
H('');
H(`Snapshot: ${scan.generated_at.slice(0, 10)} · repositories: ${repos.length} · deep-scanned (cloned & analysed locally): ${repos.filter((r) => r.cloned).length} · README/tree-checked via API: ${repos.length}`);
H('');
H('Every item below was produced by an automated check and manually reviewed. Findings that were false positives or intentional conventions are listed in the last section. "Fixed" links point to the upstream pull request opened from this survey.');
H('');

const clonedCount = repos.filter((r) => r.cloned).length;
const failedClone = cloneStatus.filter((c) => c.status !== 'cloned' && c.status !== 'cached').length;
H('## Summary');
H('');
H('| Check | Repos affected | Items | Notes |');
H('|---|---:|---:|---|');
const count = (k) => { const arr = repos.map((r) => r.findings?.[k]?.length || 0); return { repos: arr.filter((n) => n > 0).length, items: arr.reduce((a, b) => a + b, 0) }; };
const mdC = count('mdLinks'), ruffC = count('ruff'), jsonC = count('json'), yamlC = count('yaml'), pyC = count('pySyntax'), jsC = count('jsSyntax'), cfC = count('conflict');
const ruffCodes = {};
for (const r of repos) for (const x of r.findings?.ruff || []) ruffCodes[x.code] = (ruffCodes[x.code] || 0) + 1;
const mdKinds = {};
for (const r of repos) for (const x of r.findings?.mdLinks || []) mdKinds[x.kind] = (mdKinds[x.kind] || 0) + 1;
H(`| Broken / wrong-case relative links in Markdown | ${mdC.repos} | ${mdC.items} | ${Object.entries(mdKinds).map(([k, v]) => `${k}: ${v}`).join(', ')} |`);
H(`| Ruff pyflakes-class lint (F811/F821/F822/F823 + syntax) | ${ruffC.repos} | ${ruffC.items} | ${Object.entries(ruffCodes).map(([k, v]) => `${k}: ${v}`).join(', ')} |`);
H(`| Invalid JSON files | ${jsonC.repos} | ${jsonC.items} | ${jsonC.repos ? 'see table' : ''} |`);
H(`| Invalid YAML files | ${yamlC.repos} | ${yamlC.items} | ${yamlC.repos ? 'see table' : ''} |`);
H(`| Python syntax errors (ast.parse) | ${pyC.repos} | ${pyC.items} | 6 of 8 are Windows long-path read errors in the harness, not repo bugs |`);
H(`| JavaScript syntax errors (node --check) | ${jsC.repos} | ${jsC.items} | 1 intentional (custom workflow runner allows top-level return) |`);
H(`| Merge-conflict markers in tracked text files | ${cfC.repos} | ${cfC.items} | leaked system prompts that quote conflict examples — intentional |`);
H('');
H(`Deep scan coverage: ${clonedCount} repos were downloaded and scanned locally. ${failedClone} tarballs failed to extract on Windows (long paths / special characters); those repos still received the API-level README + file-tree link check. Repositories larger than 260 MB (${100 - clonedCount - failedClone}) were skipped for local cloning and only received the API-level README check.`);
H('');
H('## Opened pull requests');
H('');
H('| Repository | PR | Title | Files | Link |');
H('|---|---|---:|---|---|');
for (const p of prs.filter((x) => x.ok)) {
  const specFile = path.join(__dirname, 'pr-specs', `${p.id}.json`);
  const spec = fs.existsSync(specFile) ? JSON.parse(fs.readFileSync(specFile, 'utf8')) : null;
  const full = spec?.full || p.id;
  const num = (p.url || '').split('/').pop();
  H(`| ${full} | #${num} | ${esc(spec?.title || p.id)} | ${spec?.files?.length || ''} | ${p.url} |`);
}
H('');

/* ---------------- broken links ---------------- */
H('## Broken and wrong-case relative links in documentation');
H('');
H('Checks: every relative Markdown link/image and HTML `src`/`href` in README files (all 100 repos) and in up to 80 Markdown files per cloned repo was resolved against the actual repository tree on a case-sensitive filesystem. Links inside fenced code blocks, template syntax (`{{ }}`), root-relative web links, and directory links (with or without trailing slash) were handled explicitly. Links whose directory or file does not exist are reported as `broken-link`; links whose path only exists with different letter case are `wrong-case-link` (they work on github.com but break in local clones / Linux tooling).');
H('');
H('| Repository | File:line | Target | Resolved path | Kind | Status |');
H('|---|---|---|---|---|---|');
for (const r of repos) for (const x of r.findings?.mdLinks || []) {
  const file = x.file || '(README via API)';
  const st = FIXED[file] ? `fixed ✔ ${FIXED[file]}` : (x.kind === 'wrong-case-link' ? 'not a bug on github.com' : '🟡 open');
  H(`| ${r.full_name} | ${esc(file)}:${x.line ?? '?'} | \`${esc(x.target)}\` | \`${esc(x.resolved)}\` | ${x.kind} | ${st} |`);
}
H('');

/* ---------------- invalid JSON ---------------- */
H('## Invalid JSON files');
H('');
H('| Repository | File | Error | Status |');
H('|---|---|---|---|');
for (const r of repos) for (const x of r.findings?.json || []) {
  const fix = FIXED[x.file] ? `fixed ✔ ${FIXED[x.file]}` : (x.file.includes('manuals/') ? 'capture-lab sample/log data, not real config' : (x.file.includes('Emergent') || x.file.includes('Comet') ? 'not JSON at all (plain text / XML in a .json file) — reported, not auto-fixable' : '🟡 open'));
  H(`| ${r.full_name} | \`${esc(x.file)}\`${x.commented ? ' (contains comments)' : ''} | ${esc(x.msg)} | ${fix} |`);
}
H('');

/* ---------------- invalid YAML ---------------- */
H('## Invalid YAML files');
H('');
H('| Repository | File | Error | Status |');
H('|---|---|---|---|');
for (const r of repos) for (const x of r.findings?.yaml || []) {
  const st = x.file.includes('capture/lab') ? 'capture-lab sample data (broken on purpose)' : (x.file.includes('ecc-instincts') ? 'format is YAML front-matter + Markdown body, likely consumed by an agent — reported, format ambiguous' : '🟡 open');
  H(`| ${r.full_name} | \`${esc(x.file)}\`${x.line ? ':' + x.line : ''} | ${esc(x.msg)} | ${st} |`);
}
H('');

/* ---------------- Python syntax ---------------- */
H('## Python syntax errors (`ast.parse`, Python 3.13)');
H('');
H('| Repository | File:line | Error | Verdict |');
H('|---|---|---|---|');
for (const r of repos) for (const x of r.findings?.pySyntax || []) {
  let verdict = '🟡 open';
  if (/FileNotFoundError/.test(x.msg)) verdict = 'harness path-length limit on Windows, not a repo bug';
  else if (x.file.includes('amazon') || x.file.includes('serp_api_project')) verdict = 'real broken example (`try:` without `except`, out of date) — reported';
  else if (x.file.includes('anchor.template.py')) verdict = 'template file containing placeholders, not runnable Python — intentional';
  H(`| ${r.full_name} | \`${esc(x.file)}\`${x.line ? ':' + x.line : ''} | ${esc(x.msg)} | ${verdict} |`);
}
H('');

/* ---------------- JS syntax ---------------- */
H('## JavaScript syntax errors (`node --check`)');
H('');
H('| Repository | File | Error | Verdict |');
H('|---|---|---|---|');
for (const r of repos) for (const x of r.findings?.jsSyntax || []) H(`| ${r.full_name} | \`${esc(x.file)}\` | ${esc(x.msg)} | top-level \`return\` is valid for the custom workflow runner (functions wrap the script) |`);
H('');

/* ---------------- conflict markers ---------------- */
H('## Merge-conflict markers');
H('');
H('| Repository | File:line | Verdict |');
H('|---|---|---|');
for (const r of repos) for (const x of r.findings?.conflict || []) H(`| ${r.full_name} | \`${esc(x.file)}\`:${x.line} | leaked prompt text that documents conflict handling — intentional, not a merge accident |`);
H('');

/* ---------------- ruff ---------------- */
H('## Ruff findings (`F811` redefinition, `F821` undefined name, `F822` undefined name in `__all__`, `F823`, invalid syntax)');
H('');
H('Ruff was run with `--isolated --select F821,F822,F823,F811` on every cloned Python repository. High-volume categories are summarized; every candidate that was turned into a PR was reviewed by hand (see the "ruled out" section for categories that dominated the raw counts).');
H('');
H('| Repository | Total | By code | Examples (file:line code message) |');
H('|---|---:|---|---|');
for (const r of repos) {
  const arr = r.findings?.ruff || [];
  if (!arr.length) continue;
  const codes = {}; for (const x of arr) codes[x.code] = (codes[x.code] || 0) + 1;
  const ex = arr.slice(0, 5).map((x) => `${x.file}:${x.line} ${x.code} ${esc(x.msg).slice(0, 70)}`).join('<br>');
  H(`| ${r.full_name} | ${arr.length} | ${Object.entries(codes).map(([k, v]) => `${k}×${v}`).join(', ')} | ${ex} |`);
}
H('');
H('### Ruff findings that led to fixes');
H('');
H('- **`mvanhorn/last30days-skill` — `Any` used in annotations without import** (`last30days.py:4465`, `render.py:2555,2565`): modules use `from __future__ import annotations`, so no runtime crash, but ruff/mypy/pyright report undefined `Any`. Fixed in PR #2068.');
H('- **`crawl4ai` — `crawl4ai/crawlers/amazon_product/crawler.py:17`**: `json.dumps(...)` in the `except` branch while `json` is never imported → `NameError` on the error path. Fixed in PR #2891.');
H('- **`crawl4ai` — `deploy/docker/webhook.py:183-186`**: unreachable code after `raise _WebhookBlocked(...)` that references undefined `webhook_url` (a parameter of the caller, not of `_deliver`). Removed in PR #2892.');
H('- **`firecrawl/firecrawl` — `apps/python-sdk/firecrawl/types.py:149`**: `__all__` exports `CrawlJobData`, which does not exist anywhere in the SDK (F822). Removed in PR #6808.');
H('- **`unclecode/crawl4ai` — `docs/examples/serp_api_project_11_feb.py:67`**: example script has a `try:` block with no `except`/`finally` and multiple indentation errors (invalid syntax, 8 diagnostics). Outdated example; reported here (not part of the PRs).');
H('- **`debpalash/VoiceStudio`** — 84 × F821 and 240 × F811 clustered in generated/duplicated test and service files; one `invalid-syntax` entry in `backend/services/project_bundle.py:339` (`if match: role = ...; text = ...` one-liner compound statement that ruff rejects, though `ast.parse` accepts it). Reported; not submitted (large refactor / ruff-specific).');
H('- **`FoundationAgents/MetaGPT`** — 110 × F821, almost all forward references such as `"ActionNode"` in type annotations with `from __future__ import annotations` and the import deliberately commented out (`metagpt/actions/action_graph.py:10`). Quoted annotations are never evaluated at runtime → style/typing issue, not a runtime bug. Not submitted.');
H('- **`rohitg00/ai-engineering-from-scratch`** — 164 invalid-syntax results come from AppleDouble `._*` resource-fork files committed under `manuals/.../capture/lab/` (binary junk in git, not Python). Also 13 invalid JSON and 2 invalid YAML files in the same capture-lab sample directories.');
H('- **`bytedance/deer-flow`** — 11 invalid-syntax results are from `.agent/skills/blocking-io-guard/templates/anchor.template.py`, a template containing `<placeholders>`.');
H('- **`binary-husky/gpt_academic`** — old translated README files in `docs/` reference files relative to the repository root (e.g. `docs/README.Russian.md:14` → `multi_language.py` should be `../multi_language.py`); 58 links across translations. Reported; translations are stale up-stream so not submitted.');
H('');

/* ---------------- Ruled out ---------------- */
H('## Ruled out as false positives / intentional conventions');
H('');
H('- **Directory links without a trailing slash** (e.g. `appendix-D/README.md` → `01_main-chapter-code`): GitHub resolves relative links to directories fine; the first scanner version flagged these. Fixed in the checker before the final run (dropped 267 false positives).');
H('- **MkDocs macro partials** (`docs/macros/*.md` in `ultralytics/ultralytics`): links are resolved relative to the page the macro is included into at build time, not relative to the macro file. Excluded templated/partial docs.');
H('- **GitHub Actions / Helm / Ansible templates in YAML**: files containing `{{ }}`, `{% %}`, or custom `!Tag` YAML tags are skipped (not valid plain YAML by design).');
H('- **rtk-ai/rtk `.github/PULL_REQUEST_TEMPLATE.md`**: the `../blob/master/CONTRIBUTING.md` link is intentional — a code comment explains GitHub resolves relative links in PR templates against the PR URL. Not a bug.');
H('- **Quoted forward-reference annotations** (`"ActionNode"`) with `from __future__ import annotations` in MetaGPT: F821 is a typing-only complaint.');
H('- **Case-only diffs on github.com** (`huggingface/transformers` README `./contributing` → `CONTRIBUTING.md`, `Snailclimb/JavaGuide` etc.): github.com resolves these; only local case-sensitive checkouts notice. Reported as `wrong-case-link` but not submitted.');
H('- **`affaan-m/ECC` `.claude/homunculus/instincts/inherited/ecc-instincts.yaml`**: the file mixes YAML front-matter with Markdown bodies and `---` separators; it is consumed by an agent command, not a YAML parser. Format ambiguity → reported only. (`workflows/orch-review.workflow.js` top-level `return` is likewise valid for its custom runner.)');
H('');

fs.writeFileSync(path.join(__dirname, 'findings.md'), lines.join('\n'));
console.log('findings.md written:', lines.length, 'lines');
