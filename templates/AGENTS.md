# Project development rules

Codex owns implementation and integration. Standard is the default; use ai-dev-mode for risk-based selection. Claude independent reviews use ai-cross-review and cannot edit or delegate. Use separate worktrees for parallel implementation and never run Native and OMX orchestration together.

Select relevant skills automatically; users need not name them. For development work, state the change goal and owner/scope at the start. End with four brief items: change, owner/scope, verification passed/remaining, and user decision (none if unnecessary). Reviewer machine-readable outputs retain their required schema. Do not repeat unchanged status or pause for already-authorized routine choices.

Record architecture in docs/architecture.md, decisions in docs/decisions.md, and current checkpoints in docs/status.md. OpenSpec owns durable change requirements. Run the project's relevant build/test commands and record actual results. No credentials, session logs, indexes or generated output in Git. Remote pushes and destructive actions require task-specific authorization.
