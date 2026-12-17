---
name: ai-cross-review
description: Run an independent read-only Claude or Codex review with requirements, Git changes and test evidence, without recursive agent calls.
---

Use this only when independent review materially helps or is explicitly requested. The parent remains responsible for edits and integration.

In Codex Desktop, prepare original requirements and actual test results as separate UTF-8 files yourself, using the request and available evidence. Do not ask the user to prepare files that you can produce. Do not include a self-assessment or suggested conclusion.

Prefer the available `ai-dev-review.review_changes` MCP tool (runtime tool names may be normalized): supply absolute `cwd`, `requirements`, `tests`, `base`, and `reviewer: "claude"`. This invokes the authenticated Claude reviewer from this Desktop chat; the user does not need to open a terminal. Use `review_policy` for a no-model capability check.

In ai-review 1.0.4+, review_changes returns a jobId promptly. Query review_status with that jobId and waitMs up to 20000 until completed or failed; do not treat started as a completed review. Jobs/results live only in that MCP connection. Standard defaults to Claude Sonnet/Medium; Deep may request claudeModel opus and claudeEffort high when materially useful. If review_status is absent from the runtime tool list after an upgrade, the chat still has the old connection: report the Desktop reload requirement instead of starting another blocking review.

If the in-chat tool is unavailable, use the maintained helper internally when shell execution is allowed, and disclose that fallback. Do not redirect the user into a separate CLI development session. From the target repository the helper is:

```text
node "{{REPO_ROOT}}/scripts/shared/ai-dev.mjs" review --reviewer claude --requirements /absolute/requirements.md --tests /absolute/test-results.md --base HEAD
```

Choose `--reviewer codex` for the reverse review. Use `--dry-run` to inspect the exact restrictions before execution. The bridge refuses review children, paid-API routing variables, invalid base refs, excess input and more than four concurrent slots. Timeout is ten minutes. Claude children receive no tools or customizations. Codex children receive a self-contained packet with shell, web, plugins, MCP discovery and delegation disabled, and a read-only sandbox for any remaining built-in capability.

Read the structured findings and limits. Apply fixes in the parent. Use `--round 1` or `--round 2` for automatic re-review; no higher round is permitted. After the second correction cycle report remaining issues. Never call rescue/transfer commands from a review child.
