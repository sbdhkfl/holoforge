// Builds validated PR specs for the upstream fixes found by the scan.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'pr-specs');
fs.mkdirSync(OUT, { recursive: true });
const S = path.join(__dirname, '..', '_repos', 'src');

const specs = [
  {
    id: '01-x1xhlol-json',
    full: 'x1xhlol/system-prompts-and-models-of-ai-tools',
    branch: 'fix/invalid-json-data-files',
    title: 'Fix invalid JSON in Traycer AI/phase_mode_tools.json and Lovable/Agent Tools.json',
    body: `Two dataset files cannot be parsed as JSON, so any tool that loads them with \`JSON.parse\` / \`json.load\` fails:

- **\`Traycer AI/phase_mode_tools.json\`** — the \`write_phases.description\` string contains unescaped double quotes around \`cut-over\` (\`final "cut-over" phase\`, line 295 column 921), which terminates the JSON string early: \`Expected ',' or '}' after property value in JSON at position 15940\`. Escaped them as \`\\"cut-over\\"\`.
- **\`Lovable/Agent Tools.json\`** — the JSON document itself is valid, but it is followed by a stray Markdown code fence (\`\\\`\\\`\\\`\` on line 436), producing \`Unexpected non-whitespace character after JSON at position 27940\`. Removed the trailing fence.

Both files now parse cleanly (checked with \`JSON.parse\` and \`python -m json.tool\`); no keys or other content changed.

Found during a static-analysis survey of popular AI repositories (invalid-JSON check).`,
    files: [
      {
        path: 'Traycer AI/phase_mode_tools.json',
        find: 'final "cut-over" phase',
        replace: 'final \\"cut-over\\" phase',
        validate: 'json',
      },
      {
        path: 'Lovable/Agent Tools.json',
        find: '}\n```\n',
        replace: '}\n',
        validate: 'json',
      },
    ],
  },
  {
    id: '02-last30days-any',
    full: 'mvanhorn/last30days-skill',
    branch: 'fix/missing-any-typing-import',
    title: 'Import `Any` from typing in last30days.py and render.py',
    body: `\`ruff check --select F821\` reports undefined name \`Any\` in:

- \`skills/last30days/scripts/last30days.py:4465\` (\`config: dict[str, Any]\`) — the file only imports \`NamedTuple\` from \`typing\`.
- \`skills/last30days/scripts/lib/render.py:2555,2565\` (\`value: Any\`, \`raw_title: Any\`, \`raw_url: Any\`) — \`typing\` is not imported at all.

Both modules use \`from __future__ import annotations\`, so this does not crash at runtime, but the annotations reference an undefined name: ruff (F821), mypy and pyright all report it. This adds \`Any\` to the imports.

Verified with \`ruff check --select F821,F822,F823,F811\` (no remaining findings in these files).

Found during a static-analysis survey of popular AI repositories.`,
    files: [
      {
        path: 'skills/last30days/scripts/last30days.py',
        find: 'from typing import NamedTuple',
        replace: 'from typing import Any, NamedTuple',
      },
      {
        path: 'skills/last30days/scripts/lib/render.py',
        find: 'from datetime import date\nfrom urllib.parse import urlparse',
        replace: 'from datetime import date\nfrom typing import Any\nfrom urllib.parse import urlparse',
      },
    ],
  },
  {
    id: '03-crawl4ai-amazon-json',
    full: 'unclecode/crawl4ai',
    branch: 'fix/amazon-crawler-missing-import-json',
    title: 'Add missing `import json` in AmazonProductCrawler error handler',
    body: `\`crawl4ai/crawlers/amazon_product/crawler.py\` calls \`json.dumps(...)\` in its \`except\` handler (line 17) but never imports \`json\`:

\`\`\`python
except Exception as e:
    self.logger.error(f"Crawl failed: {str(e)}")
    return json.dumps({
        "error": str(e),
        "metadata": self.meta  # Include meta in error response
    })
\`\`\`

Any exception raised in \`run()\` therefore raises \`NameError: name 'json' is not defined\` instead of returning the JSON error payload. Adding \`import json\` fixes the error path.

Found by ruff (\`F821 Undefined name \\\`json\\\`\`).`,
    files: [
      {
        path: 'crawl4ai/crawlers/amazon_product/crawler.py',
        find: 'from crawl4ai.hub import BaseCrawler\n',
        replace: 'import json\n\nfrom crawl4ai.hub import BaseCrawler\n',
      },
    ],
  },
  {
    id: '04-crawl4ai-webhook-dead-code',
    full: 'unclecode/crawl4ai',
    branch: 'fix/webhook-remove-unreachable-dead-code',
    title: 'Remove unreachable code referencing undefined `webhook_url` in webhook delivery',
    body: `In \`deploy/docker/webhook.py\`, the tail of \`WebhookDeliveryService._deliver()\` contains an unreachable block after \`raise _WebhookBlocked("too many webhook redirects")\` (lines 183-186):

\`\`\`python
        raise _WebhookBlocked("too many webhook redirects")

        logger.error(
            f"Webhook delivery failed after {self.max_attempts} attempts to {webhook_url}"
        )
        return False
\`\`\`

- It can never run because of the \`raise\` above it.
- \`webhook_url\` is not defined in \`_deliver()\` (it is a parameter of \`send_webhook()\`), so ruff flags it as \`F821 Undefined name \\\`webhook_url\\\`\` and running it would raise \`NameError\`.
- \`send_webhook()\` already logs failures per attempt and returns \`False\` when retries are exhausted (lines 126-147).

This was leftover from an earlier refactor; the block can simply be removed.

Found during a static-analysis survey of popular AI repositories (ruff F821 + unreachable code).`,
    files: [
      {
        path: 'deploy/docker/webhook.py',
        find: '        raise _WebhookBlocked("too many webhook redirects")\n\n        logger.error(\n            f"Webhook delivery failed after {self.max_attempts} attempts to {webhook_url}"\n        )\n        return False\n',
        replace: '        raise _WebhookBlocked("too many webhook redirects")\n',
      },
    ],
  },
  {
    id: '05-firecrawl-types-all',
    full: 'firecrawl/firecrawl',
    branch: 'fix/python-sdk-crawljbdata-export',
    title: 'Remove non-existent `CrawlJobData` from `firecrawl.types.__all__`',
    body: `\`apps/python-sdk/firecrawl/types.py\` lists \`'CrawlJobData'\` in \`__all__\` (line 149), but that symbol is not defined or imported anywhere in the repository (the crawl job type is \`CrawlJob\`, imported from \`.v2.types\`).

Consequences:
- \`from firecrawl.types import *\` raises \`AttributeError: module 'firecrawl.types' has no attribute 'CrawlJobData'\`.
- \`__all__\` advertises an export that does not exist (ruff \`F822 Undefined name \\\`CrawlJobData\\\` in \\\`__all__\\\`\`).

This removes the stale entry from \`__all__\`. All other 87 names in \`__all__\` resolve (checked with an AST scan of the module).

Found during a static-analysis survey of popular AI repositories.`,
    files: [
      {
        path: 'apps/python-sdk/firecrawl/types.py',
        find: "    'CrawlJob',\n    'CrawlJobData',\n",
        replace: "    'CrawlJob',\n",
      },
    ],
  },
  {
    id: '06-metagpt-docs-links',
    full: 'FoundationAgents/MetaGPT',
    branch: 'docs/fix-broken-relative-links',
    title: 'Fix broken relative links in docs/README_FR.md and docs/NEWS.md',
    body: `Two links inside \`docs/\` are written relative to the repository root, but GitHub resolves relative links from the file's own directory, so they 404:

- \`docs/README_FR.md:138\` links to \`docs/ROADMAP.md\`, which resolves to \`docs/docs/ROADMAP.md\`. The file lives at \`docs/ROADMAP.md\`, so the link should be \`ROADMAP.md\`.
- \`docs/NEWS.md:3\` links to \`examples\` ("check the [code](examples)!"), which resolves to \`docs/examples\`. The directory is \`examples/\` at the repository root, so the link should be \`../examples\`.

Verified both targets exist at the corrected paths.

Found during a static-analysis survey of popular AI repositories (broken relative Markdown link check).`,
    files: [
      {
        path: 'docs/README_FR.md',
        find: '[Élaborer une feuille de route](docs/ROADMAP.md)',
        replace: '[Élaborer une feuille de route](ROADMAP.md)',
      },
      {
        path: 'docs/NEWS.md',
        find: '[code](examples)',
        replace: '[code](../examples)',
      },
    ],
  },
];

let ok = true;
for (const spec of specs) {
  const dirName = spec.full.replace('/', '__');
  for (const f of spec.files) {
    const local = path.join(S, dirName, f.path);
    let text = fs.readFileSync(local, 'utf8');
    const count = text.split(f.find).length - 1;
    if (count !== 1) { console.log(`✗ ${spec.id} ${f.path}: find matched ${count} times`); ok = false; continue; }
    text = text.replace(f.find, f.replace);
    if (f.validate === 'json') {
      try { JSON.parse(text); } catch (e) { console.log(`✗ ${spec.id} ${f.path}: JSON invalid after edit: ${e.message}`); ok = false; continue; }
    }
    console.log(`✓ ${spec.id} ${f.path} (${count} match)`);
  }
  const outSpec = { full: spec.full, branch: spec.branch, title: spec.title, body: spec.body, files: spec.files.map(({ path: p, find, replace, all }) => ({ path: p, find, replace, all })) };
  fs.writeFileSync(path.join(OUT, spec.id + '.json'), JSON.stringify(outSpec, null, 2));
}
console.log(ok ? 'all specs validated' : 'SOME SPECS FAILED');
process.exit(ok ? 0 : 1);
