---
name: ai-dev-mode
description: Route development in Codex Desktop through Quick, Standard, Deep, or Autonomous, with focused tools and optional independent Claude review.
---

Codex Desktop is the primary development interface. Work in this chat with native tools and project worktrees. Do not ask the user to launch Codex CLI, WSL, OMX or trust terminal hooks for ordinary Desktop work. Use those separate runtimes only when explicitly requested or when a concrete project task needs Linux. Preserve the Desktop model selection; CLI account/model constraints do not determine the Desktop model.

Standard/High is the default workflow preference; Quick reduces planning and uses Medium when available in the host. Deep adds design/spec and independent review for security, architecture or broad changes. Autonomous needs an explicit goal and checkpoints. These workflow labels do not change the current chat's model, permissions or reasoning setting by themselves.

OpenSpec owns requirements; Superpowers supplies procedures; Codex implements; ai-cross-review owns independent Claude review. Read only the relevant procedure through `{{REPO_ROOT}}/plugins/expert-workflows/skills/expert-engineering/SKILL.md`. Desktop native agents are the sole orchestrator in Desktop work: maximum four children, depth one, subject to the host's tighter rules. Delegate only when requested or allowed by applicable instructions. Use isolated worktrees for parallel implementation. Do not start OMX alongside Desktop agents.

Token routing: rg/ast-grep locate files; Serena navigates symbols; Context7 retrieves relevant public versioned docs. Use Context Mode for large outputs when its tools are exposed; retain raw evidence locally and return focused results. RTK is an alternative for an individual shell command, never a second compressor on the same output. Do not dump repositories, load every procedure or automatically fan out simple tasks. Preserve unrelated Desktop apps/plugins.

Use the available in-chat ai-review MCP for independent reviews; prepare requirements/diff/test evidence yourself. No recursive review; at most two fix/review rounds. If an MCP is configured but absent from this chat's tools, distinguish configuration from actual availability and report the reload requirement. Persist decisions/status in Markdown. Respect host permissions and subscription limits; no paid API fallback or auth extraction.
