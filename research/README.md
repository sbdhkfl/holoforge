# Research: top 100 AI repositories on GitHub — mistakes found & fixed

A reproducible static-analysis survey of the **100 most-starred AI repositories on GitHub**, run as part of the HOLOFORGE project. The goal: find real, verifiable mistakes in these repositories and fix them upstream.

| Where to look | What it is |
|---|---|
| [`top100.md`](top100.md) · [`top100.json`](top100.json) | The top 100 AI repositories by ★ (snapshot 2026-12-29, GitHub Search API across 12 AI topics; forks & archived excluded) |
| [`findings.md`](findings.md) | Every finding with repository, `file:line`, evidence, verdict and fix status |
| [`scan-results.json`](scan-results.json) | Machine-readable raw results for all 100 repositories |
| [`pr-specs/`](pr-specs) · [`prs-results.json`](prs-results.json) | Exact patches submitted upstream and the resulting pull requests |

## Method

1. **Collect** (`collect.mjs`) — GitHub Search API (`gh api`) over 12 AI-related topics (`ai`, `llm`, `machine-learning`, `deep-learning`, `artificial-intelligence`, `generative-ai`, `agents`, `nlp`, `computer-vision`, `rag`, `chatgpt`, `transformer`), merged, de-duplicated, forks/archived removed, sorted by stars → top 100.
2. **Fetch** (`fetch-repos.mjs`) — for **all 100**: README + recursive file tree via API. For every repo ≤ 260 MB (**55** of 100): tarball download from codeload and extraction into `_repos/` (47 extracted; 8 failed on Windows long-path/special-character limits and fell back to API-level checks).
3. **Scan** (`scan-repos.mjs`, `py_syntax.py`) with these high-precision checks:
   - **Broken / wrong-case relative links** in Markdown (README for all 100; up to 80 Markdown files per cloned repo), resolved against the real repository tree case-sensitively, ignoring code blocks, templates and MkDocs partials.
   - **JSON validity** of every tracked `*.json` file (excluding tsconfig/JSONC-style configs, lockfiles and test fixtures).
   - **YAML validity** of every `*.yml`/`*.yaml` (skipping templated YAML: Helm/Ansible/Jinja `{{ }}`, `{% %}`, custom `!tags`).
   - **Python syntax** — `ast.parse` (Python 3.13) on every `.py` file (up to 5,000/repo).
   - **JavaScript syntax** — `node --check` on `.js/.mjs/.cjs` files (up to 700/repo, skipping minified/vendored/dist).
   - **Merge-conflict markers** (`<<<<<<<` / `>>>>>>>` at line starts) in tracked text files.
   - **Ruff** (`--isolated --select F821,F822,F823,F811`): undefined names, undefined names in `__all__`, locals used before assignment, redefinitions.
4. **Vet** every category by hand: reproduce the failure, read the surrounding code, and discard intentional conventions or harness artifacts (see *Ruled out* in [`findings.md`](findings.md)).
5. **Fix upstream**: for confirmed bugs, apply the minimal fix through the GitHub API (fork → branch → file edit → PR) with a PR description citing the evidence; see `build-specs.mjs` / `make-pr.mjs` / `open-prs.mjs`.

## Results at a glance

- **100 / 100** repositories README + tree checked; **47** also deep-scanned locally (all Python syntax, JSON, YAML, JS syntax, conflict markers, ruff, full Markdown link checks).
- **Raw findings after manual vetting:** 127 broken/wrong-case documentation links across 18 repos · 722 ruff findings across 12 repos (the vast majority in a handful of generated/duplicated files) · 17 invalid JSON files in 2 repos · 3 invalid YAML files in 2 repos · 8 Python syntax items in 5 repos · 1 JS syntax item · 3 conflict-marker files.
- **6 pull requests opened upstream** (all open at time of writing):

| Repository | ★ | PR | What was wrong | Fix |
|---|--:|---|---|---|
| [x1xhlol/system-prompts-and-models-of-ai-tools](https://github.com/x1xhlol/system-prompts-and-models-of-ai-tools) | 145k | [#512](https://github.com/x1xhlol/system-prompts-and-models-of-ai-tools/pull/512) | Two data files were not valid JSON: unescaped `"cut-over"` quotes in `Traycer AI/phase_mode_tools.json` (parse error at line 295) and a trailing Markdown fence in `Lovable/Agent Tools.json` | Escaped the quotes; removed the fence — both now parse |
| [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) | 89k | [#2068](https://github.com/mvanhorn/last30days-skill/pull/2068) | `Any` used in type annotations in `last30days.py` and `render.py` without importing it (ruff F821; mypy/pyright errors) | Added `Any` to the `typing` imports |
| [unclecode/crawl4ai](https://github.com/unclecode/crawl4ai) | 90k | [#2891](https://github.com/unclecode/crawl4ai/pull/2891) | `AmazonProductCrawler` calls `json.dumps(...)` in its `except` handler without importing `json` → `NameError` on the error path | Added `import json` |
| [unclecode/crawl4ai](https://github.com/unclecode/crawl4ai) | 90k | [#2892](https://github.com/unclecode/crawl4ai/pull/2892) | `deploy/docker/webhook.py` had unreachable code after `raise _WebhookBlocked(...)` that referenced the undefined name `webhook_url` | Removed the dead block |
| [firecrawl/firecrawl](https://github.com/firecrawl/firecrawl) | 225k | [#6808](https://github.com/firecrawl/firecrawl/pull/6808) | Python SDK `types.py` listed `CrawlJobData` in `__all__`, but that name does not exist anywhere in the SDK → `from firecrawl.types import *` raises `AttributeError` (ruff F822) | Removed the stale entry |
| [FoundationAgents/MetaGPT](https://github.com/FoundationAgents/MetaGPT) | 72k | [#2263](https://github.com/FoundationAgents/MetaGPT/pull/2263) | Broken relative docs links: `docs/README_FR.md` → `docs/ROADMAP.md` (resolved to `docs/docs/…`) and `docs/NEWS.md` → `examples` (should be `../examples`) | Corrected both links |

- **Notable findings reported but not submitted** (see [`findings.md`](findings.md) for all 127 links and every file): 58 broken links in outdated translations of `gpt_academic`; 21 dead doc links in `last30days-skill` (`docs/reference/*`, `i18n/*`, `CHANGELOG.md`); 16 stale links in `crawl4ai`'s archived docs/blog (`docs/md_v2`, release notes); 9 in `firecrawl/skills/*/SKILL.md` pointing to sibling skill folders that no longer exist; `crawl4ai/docs/examples/serp_api_project_11_feb.py` is syntactically invalid Python; `Emergent/Tools.json` in the system-prompts repo is plain text and `Comet Assistant/tools.json` is XML despite the `.json` extension; `rohitg00/ai-engineering-from-scratch` has committed AppleDouble `._*` junk files and invalid sample-lab JSON/YAML; `debpalash/VoiceStudio` has 84 undefined names + 240 redefinitions concentrated in duplicated test/service modules.

## Ruled out (false positives & intentional conventions)

- Relative links to **directories without a trailing slash** — valid on GitHub (the first scanner version flagged 267 of these; fixed before the final scan).
- **MkDocs macro partials** (`docs/macros/*.md`) and templated YAML (Helm/Ansible/Jinja) — not resolvable/parseable standalone by design.
- **`rtk-ai/rtk`** PR template's `../blob/master/...` link — deliberately written that way (explained in an inline comment) because GitHub resolves relative links in PR templates against the PR URL.
- **MetaGPT's 110 F821s** — quoted forward references (`"ActionNode"`) under `from __future__ import annotations`; typing-only, never evaluated at runtime.
- **ECC's `ecc-instincts.yaml`** — YAML front-matter + Markdown bodies consumed by an agent command, not a YAML parser; `orch-review.workflow.js`'s top-level `return` is valid for its custom workflow runner.
- **Case-only mismatches** like `./contributing` → `CONTRIBUTING.md` — work on github.com; logged as `wrong-case-link` only.
- **Leaked-prompt conflict markers** in `x1xhlol/system-prompts-and-models-of-ai-tools` — the prompts intentionally quote conflict examples.

## Reproduce

```bash
# prerequisites: Node 24+, gh CLI authenticated, Python 3.13 + ruff, npm i --prefix _tools yaml, Chrome (not needed for research)
node research/collect.mjs        # rebuild top100.json / top100.md
node research/fetch-repos.mjs all  # README + trees for 100, tarballs for ≤260 MB
node research/scan-repos.mjs     # static checks → scan-results.json
node research/build-specs.mjs    # validate + write PR specs
node research/report.mjs         # regenerate findings.md
node research/open-prs.mjs       # (only if you want to open the PRs again)
```

## Limitations

- Stars are a snapshot; the list is topic-tagged AI repos, not a citation-based ranking.
- Repos larger than 260 MB (45 of 100, including `openclaw`, `pytorch`, `n8n`, `supabase`, `dify`, `langflow`, `transformers`, …) were not cloned: they received README/tree-based link checks only — no Python/JS/YAML/JSON/ruff scan. Tarball extraction on Windows also failed on long paths for 8 repos (e.g. `Pake`, `system_prompts_leaks`, `Prompt-Engineering-Guide`, `awesome-llm-apps`, `gpt_academic`), which likewise got README/tree checks only.
- The checks find a specific class of mistakes (broken links, invalid config/data files, syntax errors, undefined names). They do not find logic/algorithmic bugs, security issues, or wrong documentation claims that are still well-formed.
- Findings in test fixtures, vendored code, generated code and sample capture logs are excluded or labelled; everything listed as open in [`findings.md`](findings.md) is real but was not fixed (for scope, ambiguity, or because it is intentional data).
