#!/usr/bin/env bash
set -euo pipefail
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
if [[ "${1:-}" != --apply ]]; then echo 'Preview: install pinned Codex 0.174.0 separately, switch only managed entrypoint; preserve old CLI/auth. Use --apply.'; exit 0; fi
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
dest="$HOME/.local/share/ai-dev-codex-0.174.0"
mkdir -p "$dest"
node --input-type=module - "$repo" "$dest" <<'JS'
import fs from 'node:fs';import path from 'node:path';
const [repo,dest]=process.argv.slice(2),lock=JSON.parse(fs.readFileSync(path.join(repo,'manifests/wsl-codex.package-lock.json')));
fs.writeFileSync(path.join(dest,'package.json'),JSON.stringify({...lock.packages[''],private:true}));
fs.writeFileSync(path.join(dest,'package-lock.json'),JSON.stringify(lock));
JS
npm ci --prefix "$dest" --registry=https://registry.npmjs.org/ --ignore-scripts --no-audit --no-fund --fetch-retries=0
python3 "$repo/scripts/wsl/activate-codex.py"
codex --version
