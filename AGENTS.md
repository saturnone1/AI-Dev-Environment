# AI development environment

Codex owns implementation and integration. Standard is the default mode. For development tasks use the `ai-dev-mode` skill; load detailed workflows only when relevant.

Keep Windows and WSL executables, paths, authentication, and checkouts separate. Use independent Git worktrees for parallel implementation. Native Codex agents are the default orchestrator; never combine their orchestration with OMX Team. Limit child agents to four, one delegation level, and the host's smaller limit. Count cross-review processes toward this limit.

Use Claude for independent review when risk or complexity warrants it. Reviewers receive requirements, changes, and test results, without the implementer's self-assessment. Review children cannot delegate, edit, run shell commands, or invoke the opposite bridge. At most two automatic fix/review rounds.

Respect the active sandbox. External filesystem changes, system changes, remote pushes, and destructive actions require appropriate explicit authorization. Never enable permission bypasses, extract OAuth tokens, or fall back to paid APIs. Credentials, private logs, and local indexes never enter Git.

Validate changes with `npm test` and `npm run verify`. Installation and restore tests must use isolated homes. Report unsupported and pending checks honestly. Do not automatically refresh pinned dependencies or overwrite unmanaged settings.
