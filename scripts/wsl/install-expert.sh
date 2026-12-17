#!/usr/bin/env bash
set -euo pipefail
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
if [[ "${1:-}" != --apply ]]; then echo 'Preview: Expert on prepared Linux core; pinned tools, backups, compatible plugins, exclusive OMX project setup. Use --apply.'; exit 0; fi
[[ "$repo" == /home/* && $(id -u) != 0 ]] || { echo 'Use a regular user and a separate Linux checkout under /home.' >&2; exit 2; }
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin" DO_NOT_TRACK=1 OPENSPEC_TELEMETRY=0
[[ -f "$repo/.tools/upstream/superpowers/LICENSE" && -x "$repo/.tools/upstream/serena/.venv/bin/serena" ]] || { echo 'Prepare pinned Superpowers source and Serena venv first; see expert-configuration.md.' >&2; exit 2; }
node "$repo/scripts/shared/ai-dev.mjs" backup
bash "$repo/scripts/wsl/upgrade-codex.sh" --apply
node "$repo/scripts/shared/provision.mjs" install context
omx_root="$HOME/.local/share/ai-dev-omx"
mkdir -p "$omx_root"
node --input-type=module - "$repo" "$omx_root" <<'JS'
import fs from 'node:fs';import path from 'node:path';
const [repo,dest]=process.argv.slice(2),lock=JSON.parse(fs.readFileSync(path.join(repo,'manifests/orchestration.package-lock.json')));
fs.writeFileSync(path.join(dest,'package.json'),JSON.stringify({...lock.packages[''],private:true}));
fs.writeFileSync(path.join(dest,'package-lock.json'),JSON.stringify(lock));
JS
npm ci --prefix "$omx_root" --registry=https://registry.npmjs.org/ --ignore-scripts --no-audit --no-fund --fetch-retries=0
node "$repo/scripts/shared/omx-runtime.mjs"
node "$repo/scripts/shared/context-compat.mjs"
node "$repo/scripts/shared/expert.mjs" build
codex plugin marketplace add "$repo" --json
codex plugin add expert-workflows@ai-dev-environment --json
claude plugin marketplace add "$repo"
claude plugin install expert-workflows@ai-dev-environment
claude plugin marketplace add "$repo/.tools/context/node_modules/context-mode"
claude plugin install context-mode@context-mode
node "$repo/scripts/shared/context-compat.mjs"
node "$repo/scripts/shared/ai-dev.mjs" configure --apply
node "$repo/scripts/shared/expert.mjs" configure --apply
python3 "$repo/scripts/wsl/activate-expert.py"
node "$repo/scripts/shared/setup-omx.mjs" "$repo"
