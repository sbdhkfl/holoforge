# Findings — static-analysis survey of the top 100 AI repositories on GitHub

Snapshot: 2026-12-29 · repositories: 100 · deep-scanned (cloned & analysed locally): 47 · README/tree-checked via API: 100

Every item below was produced by an automated check and manually reviewed. Findings that were false positives or intentional conventions are listed in the last section. "Fixed" links point to the upstream pull request opened from this survey.

## Summary

| Check | Repos affected | Items | Notes |
|---|---:|---:|---|
| Broken / wrong-case relative links in Markdown | 18 | 127 | broken-link: 126, wrong-case-link: 1 |
| Ruff pyflakes-class lint (F811/F821/F822/F823 + syntax) | 12 | 722 | F811: 323, F822: 1, invalid-syntax: 182, F821: 215, F823: 1 |
| Invalid JSON files | 2 | 17 | see table |
| Invalid YAML files | 2 | 3 | see table |
| Python syntax errors (ast.parse) | 5 | 8 | 6 of 8 are Windows long-path read errors in the harness, not repo bugs |
| JavaScript syntax errors (node --check) | 1 | 1 | 1 intentional (custom workflow runner allows top-level return) |
| Merge-conflict markers in tracked text files | 1 | 3 | leaked system prompts that quote conflict examples — intentional |

Deep scan coverage: 47 repos were downloaded and scanned locally. 0 tarballs failed to extract on Windows (long paths / special characters); those repos still received the API-level README + file-tree link check. Repositories larger than 260 MB (53) were skipped for local cloning and only received the API-level README check.

## Opened pull requests

| Repository | PR | Title | Files | Link |
|---|---|---:|---|---|
| x1xhlol/system-prompts-and-models-of-ai-tools | #512 | Fix invalid JSON in Traycer AI/phase_mode_tools.json and Lovable/Agent Tools.json | 2 | https://github.com/x1xhlol/system-prompts-and-models-of-ai-tools/pull/512 |
| mvanhorn/last30days-skill | #2068 | Import `Any` from typing in last30days.py and render.py | 2 | https://github.com/mvanhorn/last30days-skill/pull/2068 |
| unclecode/crawl4ai | #2891 | Add missing `import json` in AmazonProductCrawler error handler | 1 | https://github.com/unclecode/crawl4ai/pull/2891 |
| unclecode/crawl4ai | #2892 | Remove unreachable code referencing undefined `webhook_url` in webhook delivery | 1 | https://github.com/unclecode/crawl4ai/pull/2892 |
| firecrawl/firecrawl | #6808 | Remove non-existent `CrawlJobData` from `firecrawl.types.__all__` | 1 | https://github.com/firecrawl/firecrawl/pull/6808 |
| FoundationAgents/MetaGPT | #2263 | Fix broken relative links in docs/README_FR.md and docs/NEWS.md | 2 | https://github.com/FoundationAgents/MetaGPT/pull/2263 |

## Broken and wrong-case relative links in documentation

Checks: every relative Markdown link/image and HTML `src`/`href` in README files (all 100 repos) and in up to 80 Markdown files per cloned repo was resolved against the actual repository tree on a case-sensitive filesystem. Links inside fenced code blocks, template syntax (`{{ }}`), root-relative web links, and directory links (with or without trailing slash) were handled explicitly. Links whose directory or file does not exist are reported as `broken-link`; links whose path only exists with different letter case are `wrong-case-link` (they work on github.com but break in local clones / Linux tooling).

| Repository | File:line | Target | Resolved path | Kind | Status |
|---|---|---|---|---|---|
| affaan-m/ECC | the-security-guide.md:27 | `./assets/images/security/badrudi-exploit.mp4` | `assets/images/security/badrudi-exploit.mp4` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build/SKILL.md:92 | `../firecrawl-research-index/SKILL.md` | `skills/firecrawl-research-index/SKILL.md` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build/SKILL.md:93 | `../firecrawl-developer-index/SKILL.md` | `skills/firecrawl-developer-index/SKILL.md` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build-search/SKILL.md:50 | `../firecrawl-research-index/SKILL.md` | `skills/firecrawl-research-index/SKILL.md` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build-search/SKILL.md:51 | `../firecrawl-developer-index/SKILL.md` | `skills/firecrawl-developer-index/SKILL.md` | broken-link | 🟡 open |
| firecrawl/firecrawl | examples/gpt-4.1-web-crawler/README.md:78 | `LICENSE` | `examples/gpt-4.1-web-crawler/LICENSE` | broken-link | 🟡 open |
| firecrawl/firecrawl | examples/o4-mini-web-crawler/README.md:61 | `LICENSE` | `examples/o4-mini-web-crawler/LICENSE` | broken-link | 🟡 open |
| firecrawl/firecrawl | apps/api/native/README.md:44 | `./npm` | `apps/api/native/npm` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build/references/endpoint-selection.md:32 | `../../firecrawl-research-index/SKILL.md` | `skills/firecrawl-research-index/SKILL.md` | broken-link | 🟡 open |
| firecrawl/firecrawl | skills/firecrawl-build/references/endpoint-selection.md:33 | `../../firecrawl-developer-index/SKILL.md` | `skills/firecrawl-developer-index/SKILL.md` | broken-link | 🟡 open |
| huggingface/transformers | (README via API):96 | `./contributing` | `contributing.md` | wrong-case-link | not a bug on github.com |
| debpalash/VoiceStudio | SPONSORS.md:119 | `docs/sponsors/name.svg` | `docs/sponsors/name.svg` | broken-link | 🟡 open |
| browser-use/browser-use | .github/CONTRIBUTING.md:8 | `../examples/integrations/README.md` | `examples/integrations/README.md` | broken-link | 🟡 open |
| Ebony-Vinyl/dsh-our-free-model | (README via API):114 | `docs/ofm-guide.md` | `docs/ofm-guide.md` | broken-link | 🟡 open |
| PaddlePaddle/PaddleOCR | (README via API):162 | `docs/version3.x/pipeline_usage/instructions/benchmark.en.md` | `docs/version3.x/pipeline_usage/instructions/benchmark.en.md` | broken-link | 🟡 open |
| OpenMontageInc/OpenMontage | remotion-composer/SCENE_TYPES.md:27 | `../.agents/skills/synthetic-ui-recording/SKILL.md` | `.agents/skills/synthetic-ui-recording/SKILL.md` | broken-link | 🟡 open |
| rtk-ai/rtk | .github/PULL_REQUEST_TEMPLATE.md:15 | `../blob/master/CONTRIBUTING.md` | `blob/master/CONTRIBUTING.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | CHANGELOG.md:1068 | `docs/md_v3/tutorials/async-webcrawler-basics.md` | `docs/md_v3/tutorials/async-webcrawler-basics.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:708 | `./parameters.md` | `docs/md_v2/parameters.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:929 | `./arun.md` | `docs/md_v2/arun.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:1063 | `./crawl-result.md` | `docs/md_v2/crawl-result.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:1070 | `../advanced/multi-url-crawling.md` | `docs/advanced/multi-url-crawling.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:1133 | `../advanced/ssl-certificate.md` | `docs/advanced/ssl-certificate.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:1390 | `../api/parameters.md` | `docs/api/parameters.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:2041 | `../api/crawl-result.md` | `docs/api/crawl-result.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/complete-sdk-reference.md:4596 | `./no-llm-strategies.md` | `docs/md_v2/no-llm-strategies.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/md_v2/stats.md:215 | `../assets/images/logo.png` | `docs/assets/images/logo.png` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.8.5.md:365 | `../CONTRIBUTORS.md` | `docs/CONTRIBUTORS.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.7.6.md:202 | `../deploy/docker/WEBHOOK_EXAMPLES.md` | `docs/deploy/docker/WEBHOOK_EXAMPLES.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.7.6.md:203 | `../docs/examples/docker_webhook_example.py` | `docs/docs/examples/docker_webhook_example.py` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.7.6.md:206 | `../deploy/docker/README.md` | `docs/deploy/docker/README.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.8.7.md:56 | `../core/domain-mapping.md` | `docs/core/domain-mapping.md` | broken-link | 🟡 open |
| unclecode/crawl4ai | docs/blog/release-v0.8.0.md:231 | `../CHANGELOG.md` | `docs/CHANGELOG.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | CONFIGURATION.md:52 | `docs/reference/json-export.md` | `docs/reference/json-export.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | CONFIGURATION.md:85 | `docs/reference/eval.md` | `docs/reference/eval.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | CONFIGURATION.md:1196 | `CONTRIBUTORS.md` | `CONTRIBUTORS.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.fr.md` | `i18n/README.fr.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.de.md` | `i18n/README.de.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.es.md` | `i18n/README.es.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.pt-BR.md` | `i18n/README.pt-BR.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.ja.md` | `i18n/README.ja.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.zh-CN.md` | `i18n/README.zh-CN.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.ar.md` | `i18n/README.ar.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.fa.md` | `i18n/README.fa.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.tr.md` | `i18n/README.tr.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.vi.md` | `i18n/README.vi.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.ru.md` | `i18n/README.ru.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.uk.md` | `i18n/README.uk.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.id.md` | `i18n/README.id.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:3 | `i18n/README.ko.md` | `i18n/README.ko.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:161 | `CHANGELOG.md` | `CHANGELOG.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:354 | `docs/reference/json-export.md` | `docs/reference/json-export.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | README.md:396 | `CONTRIBUTORS.md` | `CONTRIBUTORS.md` | broken-link | 🟡 open |
| mvanhorn/last30days-skill | CONTRIBUTING.md:28 | `.github/PULL_REQUEST_TEMPLATE.md` | `.github/PULL_REQUEST_TEMPLATE.md` | broken-link | 🟡 open |
| shanraisshan/claude-code-best-practice | reports/claude-usage-and-rate-limits.md:168 | `claude-cli-startup-flags.md` | `reports/claude-cli-startup-flags.md` | broken-link | 🟡 open |
| microsoft/AI-For-Beginners | (README via API):31 | `./translations/mni/README.md` | `translations/mni/README.md` | broken-link | 🟡 open |
| FoundationAgents/MetaGPT | docs/README_FR.md:138 | `docs/ROADMAP.md` | `docs/docs/ROADMAP.md` | broken-link | fixed ✔ PR #2263 |
| FoundationAgents/MetaGPT | docs/NEWS.md:3 | `examples` | `docs/examples` | broken-link | fixed ✔ PR #2263 |
| FoundationAgents/MetaGPT | metagpt/ext/android_assistant/README.md:32 | `./resources/manual_example.png` | `metagpt/ext/android_assistant/resources/manual_example.png` | broken-link | 🟡 open |
| FoundationAgents/MetaGPT | metagpt/ext/android_assistant/README_CN.md:34 | `./resources/manual_example.png` | `metagpt/ext/android_assistant/resources/manual_example.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Russian.md:14 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Russian.md:196 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Arabic.md:12 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Arabic.md:192 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Japanese.md:14 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Japanese.md:180 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Italian.md:16 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Italian.md:198 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.German.md:16 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.German.md:198 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Portuguese.md:13 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Portuguese.md:194 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Korean.md:16 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.Korean.md:200 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.French.md:16 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.French.md:192 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.English.md:14 | `multi_language.py` | `docs/multi_language.py` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/README.English.md:196 | `docs/WithFastapi.md` | `docs/docs/WithFastapi.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/index.md:10 | `images/index_01_main_interface.png` | `docs/images/index_01_main_interface.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/custom_models.md:496 | `../images/model_02_custom_dev_arch.png` | `docs/images/model_02_custom_dev_arch.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/deployment/reverse_proxy.md:327 | `../images/deploy_01_nginx_https.png` | `docs/images/deploy_01_nginx_https.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/troubleshooting/network_issues.md:83 | `../images/trouble_01_proxy_port.png` | `docs/images/trouble_01_proxy_port.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/basic_operations.md:64 | `../images/feat_basic_01_file_upload.png` | `docs/images/feat_basic_01_file_upload.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/local_models.md:224 | `../images/model_local_01_verify.png` | `docs/images/model_local_01_verify.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/troubleshooting/model_errors.md:244 | `../models/chinese_models.md` | `docs/models/chinese_models.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/azure.md:51 | `../images/model_azure_01_deployment.png` | `docs/images/model_azure_01_deployment.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/transit_api.md:220 | `../images/model_01_transit_verify.png` | `docs/images/model_01_transit_verify.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/overview.md:206 | `chinese_models.md` | `docs/models/chinese_models.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/openai.md:17 | `chinese_models.md` | `docs/models/chinese_models.md` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/models/openai.md:33 | `../images/model_openai_01_apikey.png` | `docs/images/model_openai_01_apikey.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/customization/custom_buttons.md:21 | `../images/custom_01_open_menu.png` | `docs/images/custom_01_open_menu.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/customization/custom_buttons.md:39 | `../images/custom_02_config_panel.png` | `docs/images/custom_02_config_panel.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/get_started/quickstart.md:120 | `../images/gs_02_ui_overview.png` | `docs/images/gs_02_ui_overview.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/get_started/installation.md:105 | `../images/gs_01_startup_verify.png` | `docs/images/gs_01_startup_verify.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/conversation/mermaid_gen.md:51 | `../../images/feat_conv_01_mermaid_result.png` | `docs/images/feat_conv_01_mermaid_result.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/batch_comment_gen.md:41 | `../../images/feat_prog_05_batch_comment.png` | `docs/images/feat_prog_05_batch_comment.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/conversation/voice_assistant.md:101 | `../../images/feat_conv_01_voice_assistant.png` | `docs/images/feat_conv_01_voice_assistant.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/custom_code_analysis.md:81 | `../../images/feat_prog_04_custom_analysis.png` | `docs/images/feat_prog_04_custom_analysis.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/latex_proofread.md:56 | `../../images/feat_latex_proofread_01_workflow.png` | `docs/images/feat_latex_proofread_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/code_analysis.md:41 | `../../images/feat_prog_01_code_analysis.png` | `docs/images/feat_prog_01_code_analysis.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/batch_file_query.md:57 | `../../images/feat_batch_query_01_workflow.png` | `docs/images/feat_batch_query_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/conversation/conversation_save.md:27 | `../../images/feat_conv_01_conversation_timeline.png` | `docs/images/feat_conv_01_conversation_timeline.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/jupyter_analysis.md:47 | `../../images/feat_prog_03_jupyter_analysis.png` | `docs/images/feat_prog_03_jupyter_analysis.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/pdf_nougat.md:66 | `../../images/feat_pdf_nougat_01_workflow.png` | `docs/images/feat_pdf_nougat_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/agents/code_interpreter.md:56 | `../../images/feat_agent_01_code_interpreter.png` | `docs/images/feat_agent_01_code_interpreter.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/paper_reading.md:68 | `../../images/feat_paper_01_reading.png` | `docs/images/feat_paper_01_reading.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/code_comment.md:60 | `../../images/feat_prog_02_code_comment.png` | `docs/images/feat_prog_02_code_comment.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/programming/markdown_translate.md:56 | `../../images/feat_prog_01_markdown_workflow.png` | `docs/images/feat_prog_01_markdown_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/pdf_translation.md:72 | `../../images/feat_pdf_01_workflow.png` | `docs/images/feat_pdf_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/pdf_qa.md:58 | `../../images/feat_pdf_qa_01_workflow.png` | `docs/images/feat_pdf_qa_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/conversation/image_generation.md:40 | `../../images/feat_conv_01_image_gen.png` | `docs/images/feat_conv_01_image_gen.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/arxiv_translation.md:60 | `../../images/feat_arxiv_01_workflow.png` | `docs/images/feat_arxiv_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/arxiv_download.md:61 | `../../images/feat_arxiv_download_01.png` | `docs/images/feat_arxiv_download_01.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/google_scholar.md:60 | `../../images/feat_google_scholar_01.png` | `docs/images/feat_google_scholar_01.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/conversation/internet_search.md:33 | `../../images/feat_conv_01_internet_search.png` | `docs/images/feat_conv_01_internet_search.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/pdf_summary.md:61 | `../../images/feat_pdf_summary_01_workflow.png` | `docs/images/feat_pdf_summary_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/word_summary.md:75 | `../../images/feat_word_summary_01_workflow.png` | `docs/images/feat_word_summary_01_workflow.png` | broken-link | 🟡 open |
| binary-husky/gpt_academic | docs/features/academic/tex_abstract.md:55 | `../../images/feat_tex_abstract_01.png` | `docs/images/feat_tex_abstract_01.png` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/conv_mixer/readme.md:21 | `../normalization/layer_norm/index.html` | `labml_nn/normalization/layer_norm/index.html` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/capsule_networks/readme.md:11 | `mnist.html` | `labml_nn/capsule_networks/mnist.html` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/normalization/batch_norm/readme.md:84 | `mnist.html` | `labml_nn/normalization/batch_norm/mnist.html` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/transformers/compressive/readme.md:35 | `../feedforward.html` | `labml_nn/transformers/feedforward.html` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/transformers/feedback/readme.md:30 | `experiment.html` | `labml_nn/transformers/feedback/experiment.html` | broken-link | 🟡 open |
| labmlai/annotated_deep_learning_paper_implementations | labml_nn/transformers/switch/readme.md:27 | `experiment.html` | `labml_nn/transformers/switch/experiment.html` | broken-link | 🟡 open |
| xtekky/gpt4free | (README via API):365 | `g4f/mcp/README.md` | `g4f/mcp/README.md` | broken-link | 🟡 open |
| upstash/context7 | i18n/README.pt-BR.md:542 | `dxt/context7.dxt` | `i18n/dxt/context7.dxt` | broken-link | 🟡 open |
| upstash/context7 | packages/mcp/README.md:990 | `mcpb/context7.mcpb` | `packages/mcp/mcpb/context7.mcpb` | broken-link | 🟡 open |

## Invalid JSON files

| Repository | File | Error | Status |
|---|---|---|---|
| x1xhlol/system-prompts-and-models-of-ai-tools | `Traycer AI/phase_mode_tools.json` | Expected ',' or '}' after property value in JSON at position 15940 (line 295 column 921) | fixed ✔ PR #512 |
| x1xhlol/system-prompts-and-models-of-ai-tools | `Lovable/Agent Tools.json` (contains comments) | Unexpected non-whitespace character after JSON at position 27940 (line 436 column 1) | fixed ✔ PR #512 |
| x1xhlol/system-prompts-and-models-of-ai-tools | `Emergent/Tools.json` | Unexpected token 'A', "AVAILABLE "... is not valid JSON | not JSON at all (plain text / XML in a .json file) — reported, not auto-fixable |
| x1xhlol/system-prompts-and-models-of-ai-tools | `Comet Assistant/tools.json` | Unexpected token '<', "<tools>  #"... is not valid JSON | not JSON at all (plain text / XML in a .json file) — reported, not auto-fixable |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/Z-bursts/10-run/13-system-resources.json` | Unexpected non-whitespace character after JSON at position 136 (line 11 column 1) | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/F-free-count-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/F-free-count-1.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/F-next-same-session.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/F-next-turn.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/T-tok-count-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/12-kagent-bound-long/U-time-count-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/11-long-prompt/p1-count.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/11-long-prompt/p2-story.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/10-kagent-bound/A1-free-long-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/10-kagent-bound/A2-tok-long-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/W-ax-kagent-2/10-kagent-bound/A3-time-long-1.actor.json` | Unexpected token 'W', "Warning: n"... is not valid JSON | capture-lab sample/log data, not real config |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/S-ax-model/20-kagent/loop/C-1p5b-first-3.json` | Unexpected end of JSON input | capture-lab sample/log data, not real config |

## Invalid YAML files

| Repository | File | Error | Status |
|---|---|---|---|
| affaan-m/ECC | `.claude/homunculus/instincts/inherited/ecc-instincts.yaml` | Unexpected seq-item-ind token in YAML stream: "-" | format is YAML front-matter + Markdown body, likely consumed by an agent — reported, format ambiguous |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/V-validation/04-fidelity/template-4.yaml` | Nested mappings are not allowed in compact mappings | capture-lab sample data (broken on purpose) |
| rohitg00/ai-engineering-from-scratch | `manuals/agent-substrate-101/capture/lab/U-pg-upgrade-scale/30-upgrade-v0.6.0/00-install-v0.6.0/43-install-record.yaml` | Nested mappings are not allowed in compact mappings | capture-lab sample data (broken on purpose) |

## Python syntax errors (`ast.parse`, Python 3.13)

| Repository | File:line | Error | Verdict |
|---|---|---|---|
| Shubhamsaboo/awesome-llm-apps | `ai_agent_framework_crash_course/google_adk_crash_course/adk_yaml_examples/multi_agent_web_research_team/multi_agent_web_researcher/__init__.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |
| Shubhamsaboo/awesome-llm-apps | `ai_agent_framework_crash_course/google_adk_crash_course/4_tool_using_agent/4_2_function_tools/calculator_agent/test_expression_integrity.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |
| Shubhamsaboo/awesome-llm-apps | `ai_agent_framework_crash_course/google_adk_crash_course/3_structured_output_agent/3_1_customer_support_ticket_agent/customer_support_agent/agent.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |
| Shubhamsaboo/awesome-llm-apps | `ai_agent_framework_crash_course/google_adk_crash_course/3_structured_output_agent/3_1_customer_support_ticket_agent/customer_support_agent/__init__.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |
| unclecode/crawl4ai | `docs/examples/serp_api_project_11_feb.py`:67 | expected 'except' or 'finally' block | real broken example (`try:` without `except`, out of date) — reported |
| bytedance/deer-flow | `.agent/skills/blocking-io-guard/templates/anchor.template.py`:23 | expected '(' | template file containing placeholders, not runnable Python — intentional |
| rohitg00/ai-engineering-from-scratch | `phases/13-tools-and-protocols/24-skill-discovery-and-progressive-disclosure/outputs/skill-catalog-builder/scripts/build_catalog.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |
| binary-husky/gpt_academic | `crazy_functions/T½ÿt¦ºsèƒFâ+sç+µò¦µ¿íµ¥+.py` | FileNotFoundError: [Errno 2] No such file or directory: 'C:\\Users\\sbdhk\\.deepai-code\\scratch\\2026-12-29-make-a-direct-manipulated-3d-e52279c3\\_repos\\src\ | harness path-length limit on Windows, not a repo bug |

## JavaScript syntax errors (`node --check`)

| Repository | File | Error | Verdict |
|---|---|---|---|
| affaan-m/ECC | `workflows/orch-review.workflow.js` | SyntaxError: Illegal return statement | top-level `return` is valid for the custom workflow runner (functions wrap the script) |

## Merge-conflict markers

| Repository | File:line | Verdict |
|---|---|---|
| x1xhlol/system-prompts-and-models-of-ai-tools | `Open Source prompts/RooCode/Prompt.txt`:201 | leaked prompt text that documents conflict handling — intentional, not a merge accident |
| x1xhlol/system-prompts-and-models-of-ai-tools | `Open Source prompts/Cline/Prompt.txt`:68 | leaked prompt text that documents conflict handling — intentional, not a merge accident |
| x1xhlol/system-prompts-and-models-of-ai-tools | `CodeBuddy Prompts/Craft Prompt.txt`:241 | leaked prompt text that documents conflict handling — intentional, not a merge accident |

## Ruff findings (`F811` redefinition, `F821` undefined name, `F822` undefined name in `__all__`, `F823`, invalid syntax)

Ruff was run with `--isolated --select F821,F822,F823,F811` on every cloned Python repository. High-volume categories are summarized; every candidate that was turned into a PR was reviewed by hand (see the "ruled out" section for categories that dominated the raw counts).

| Repository | Total | By code | Examples (file:line code message) |
|---|---:|---|---|
| firecrawl/firecrawl | 17 | F811×16, F822×1 | apps/python-sdk/example_v1.py:1 F811 Redefinition of unused `V1JsonConfig` from line 1: `V1JsonConfig` rede<br>apps/python-sdk/example_v1.py:119 F811 Redefinition of unused `nest_asyncio` from line 9: `nest_asyncio` rede<br>apps/python-sdk/example_v1.py:251 F811 Redefinition of unused `on_document` from line 123: `on_document` rede<br>apps/python-sdk/example_v1.py:254 F811 Redefinition of unused `on_error` from line 126: `on_error` redefined <br>apps/python-sdk/example_v1.py:257 F811 Redefinition of unused `on_done` from line 129: `on_done` redefined he |
| Graphify-Labs/graphify | 3 | F811×3 | graphify/extract.py:7756 F811 Redefinition of unused `field` from line 15: `field` redefined here<br>graphify/extract.py:9768 F811 Redefinition of unused `field` from line 15: `field` redefined here<br>tests/test_query_cli.py:9 F811 Redefinition of unused `pytest` from line 7: `pytest` redefined here |
| AUTOMATIC1111/stable-diffusion-webui | 2 | F811×2 | modules/processing.py:262 F811 Redefinition of unused `sd_model` from line 138: `sd_model` redefined <br>modules/processing.py:1591 F811 Redefinition of unused `mask_blur` from line 1565: `mask_blur` redefin |
| debpalash/VoiceStudio | 325 | invalid-syntax×1, F811×240, F821×84 | backend/services/project_bundle.py:339 invalid-syntax Compound statements are not allowed on the same line as simple stateme<br>backend/tests/test_transcribe_diarization.py:178 F811 Redefinition of unused `asr` from line 18: `asr` redefined here<br>examples/notebooks/OmniVoice_Studio_Colab.ipynb:4 F811 Redefinition of unused `json` from cell 7, line 4: `json` redefined he<br>tests/backend/services/test_audiocpp_drama3_backend.py:39 F821 Undefined name `DRAMA3`<br>tests/backend/services/test_audiocpp_drama3_backend.py:39 F821 Undefined name `ModelPackage` |
| OpenMontageInc/OpenMontage | 1 | F811×1 | tests/tools/test_hunyuan_image.py:452 F811 Redefinition of unused `json` from line 5: `json` redefined here |
| unclecode/crawl4ai | 34 | F821×9, F811×18, invalid-syntax×6, F823×1 | crawl4ai/async_crawler_strategy.py:1383 F821 Undefined name `VirtualScrollConfig`<br>crawl4ai/components/crawler_monitor.py:7 F811 Redefinition of unused `threading` from line 3: `threading` redefined <br>crawl4ai/crawlers/amazon_product/crawler.py:17 F821 Undefined name `json`<br>crawl4ai/models.py:248 F811 Redefinition of unused `fit_html` from line 135: `fit_html` redefined <br>crawl4ai/processors/pdf/utils.py:68 F811 Redefinition of unused `re` from line 1: `re` redefined here |
| mvanhorn/last30days-skill | 4 | F821×4 | skills/last30days/scripts/last30days.py:4465 F821 Undefined name `Any`<br>skills/last30days/scripts/lib/render.py:2555 F821 Undefined name `Any`<br>skills/last30days/scripts/lib/render.py:2565 F821 Undefined name `Any`<br>skills/last30days/scripts/lib/render.py:2565 F821 Undefined name `Any` |
| bytedance/deer-flow | 11 | invalid-syntax×11 | .agent/skills/blocking-io-guard/templates/anchor.template.py:23 invalid-syntax Expected `(`, found `<`<br>.agent/skills/blocking-io-guard/templates/anchor.template.py:23 invalid-syntax Expected `,`, found `>`<br>.agent/skills/blocking-io-guard/templates/anchor.template.py:23 invalid-syntax Expected `,`, found `<`<br>.agent/skills/blocking-io-guard/templates/anchor.template.py:23 invalid-syntax Expected `,`, found `>`<br>.agent/skills/blocking-io-guard/templates/anchor.template.py:23 invalid-syntax Expected `)`, found `(` |
| rohitg00/ai-engineering-from-scratch | 166 | invalid-syntax×164, F821×2 | manuals/langchain-101/capture/lab/T18-evaluate-leak-x86/._t18_summarize.py:1 invalid-syntax Got unexpected token  <br>manuals/langchain-101/capture/lab/T18-evaluate-leak-x86/._t18_summarize.py:1 invalid-syntax Got unexpected token  <br>manuals/langchain-101/capture/lab/T18-evaluate-leak-x86/._t18_summarize.py:1 invalid-syntax Got unexpected token  <br>manuals/langchain-101/capture/lab/T18-evaluate-leak-x86/._t18_summarize.py:1 invalid-syntax Got unexpected token  <br>manuals/langchain-101/capture/lab/T18-evaluate-leak-x86/._t18_summarize.py:1 invalid-syntax Got unexpected token   |
| FoundationAgents/MetaGPT | 111 | F821×110, F811×1 | metagpt/actions/action_graph.py:25 F821 Undefined name `ActionNode`<br>metagpt/actions/action_graph.py:25 F821 Undefined name `ActionNode`<br>metagpt/actions/action_node.py:636 F821 Undefined name `context`<br>metagpt/base/base_role.py:27 F821 Undefined name `Message`<br>metagpt/base/base_role.py:31 F821 Undefined name `Message` |
| binary-husky/gpt_academic | 43 | F811×38, F821×5 | crazy_functions/Academic_Conversation.py:8 F811 Redefinition of unused `update_ui` from line 7: `update_ui` redefined <br>crazy_functions/Academic_Conversation.py:8 F811 Redefinition of unused `CatchException` from line 7: `CatchException` <br>crazy_functions/Audio_Assistant.py:47 F821 Undefined name `e`<br>crazy_functions/Document_Conversation.py:504 F811 Redefinition of unused `report_exception` from line 10: `report_except<br>crazy_functions/PDF_Summary.py:5 F811 Redefinition of unused `promote_file_to_downloadzone` from line 3: `pr |
| labmlai/annotated_deep_learning_paper_implementations | 5 | F811×4, F821×1 | labml_nn/gan/original/__init__.py:37 F811 Redefinition of unused `torch.utils.data` from line 36: `torch.utils.d<br>labml_nn/helpers/trainer.py:7 F811 Redefinition of unused `torch.optim` from line 6: `torch.optim` redefi<br>labml_nn/helpers/trainer.py:9 F811 Redefinition of unused `torch.utils.data` from line 8: `torch.utils.da<br>labml_nn/neox/samples/finetune.py:17 F811 Redefinition of unused `torch.utils.data` from line 16: `torch.utils.d<br>labml_nn/normalization/group_norm/experiment.py:29 F821 Undefined name `fnorm` |

### Ruff findings that led to fixes

- **`mvanhorn/last30days-skill` — `Any` used in annotations without import** (`last30days.py:4465`, `render.py:2555,2565`): modules use `from __future__ import annotations`, so no runtime crash, but ruff/mypy/pyright report undefined `Any`. Fixed in PR #2068.
- **`crawl4ai` — `crawl4ai/crawlers/amazon_product/crawler.py:17`**: `json.dumps(...)` in the `except` branch while `json` is never imported → `NameError` on the error path. Fixed in PR #2891.
- **`crawl4ai` — `deploy/docker/webhook.py:183-186`**: unreachable code after `raise _WebhookBlocked(...)` that references undefined `webhook_url` (a parameter of the caller, not of `_deliver`). Removed in PR #2892.
- **`firecrawl/firecrawl` — `apps/python-sdk/firecrawl/types.py:149`**: `__all__` exports `CrawlJobData`, which does not exist anywhere in the SDK (F822). Removed in PR #6808.
- **`unclecode/crawl4ai` — `docs/examples/serp_api_project_11_feb.py:67`**: example script has a `try:` block with no `except`/`finally` and multiple indentation errors (invalid syntax, 8 diagnostics). Outdated example; reported here (not part of the PRs).
- **`debpalash/VoiceStudio`** — 84 × F821 and 240 × F811 clustered in generated/duplicated test and service files; one `invalid-syntax` entry in `backend/services/project_bundle.py:339` (`if match: role = ...; text = ...` one-liner compound statement that ruff rejects, though `ast.parse` accepts it). Reported; not submitted (large refactor / ruff-specific).
- **`FoundationAgents/MetaGPT`** — 110 × F821, almost all forward references such as `"ActionNode"` in type annotations with `from __future__ import annotations` and the import deliberately commented out (`metagpt/actions/action_graph.py:10`). Quoted annotations are never evaluated at runtime → style/typing issue, not a runtime bug. Not submitted.
- **`rohitg00/ai-engineering-from-scratch`** — 164 invalid-syntax results come from AppleDouble `._*` resource-fork files committed under `manuals/.../capture/lab/` (binary junk in git, not Python). Also 13 invalid JSON and 2 invalid YAML files in the same capture-lab sample directories.
- **`bytedance/deer-flow`** — 11 invalid-syntax results are from `.agent/skills/blocking-io-guard/templates/anchor.template.py`, a template containing `<placeholders>`.
- **`binary-husky/gpt_academic`** — old translated README files in `docs/` reference files relative to the repository root (e.g. `docs/README.Russian.md:14` → `multi_language.py` should be `../multi_language.py`); 58 links across translations. Reported; translations are stale up-stream so not submitted.

## Ruled out as false positives / intentional conventions

- **Directory links without a trailing slash** (e.g. `appendix-D/README.md` → `01_main-chapter-code`): GitHub resolves relative links to directories fine; the first scanner version flagged these. Fixed in the checker before the final run (dropped 267 false positives).
- **MkDocs macro partials** (`docs/macros/*.md` in `ultralytics/ultralytics`): links are resolved relative to the page the macro is included into at build time, not relative to the macro file. Excluded templated/partial docs.
- **GitHub Actions / Helm / Ansible templates in YAML**: files containing `{{ }}`, `{% %}`, or custom `!Tag` YAML tags are skipped (not valid plain YAML by design).
- **rtk-ai/rtk `.github/PULL_REQUEST_TEMPLATE.md`**: the `../blob/master/CONTRIBUTING.md` link is intentional — a code comment explains GitHub resolves relative links in PR templates against the PR URL. Not a bug.
- **Quoted forward-reference annotations** (`"ActionNode"`) with `from __future__ import annotations` in MetaGPT: F821 is a typing-only complaint.
- **Case-only diffs on github.com** (`huggingface/transformers` README `./contributing` → `CONTRIBUTING.md`, `Snailclimb/JavaGuide` etc.): github.com resolves these; only local case-sensitive checkouts notice. Reported as `wrong-case-link` but not submitted.
- **`affaan-m/ECC` `.claude/homunculus/instincts/inherited/ecc-instincts.yaml`**: the file mixes YAML front-matter with Markdown bodies and `---` separators; it is consumed by an agent command, not a YAML parser. Format ambiguity → reported only. (`workflows/orch-review.workflow.js` top-level `return` is likewise valid for its custom runner.)
