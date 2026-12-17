#!/usr/bin/env bash
set -euo pipefail
script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd -- "$script_dir/../.." && pwd)
apply=0
profile=core
while (($#)); do
  case "$1" in
    --apply) apply=1; shift ;;
    --profile) profile=${2:?profile required}; shift 2 ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; exit 2 ;;
  esac
done
if [[ "$repo" == /mnt/* ]]; then
  echo 'Copy/clone this repository into the Linux filesystem before installing; do not use a shared Windows checkout.' >&2
  exit 2
fi
if (( ! apply )); then
  printf 'Preview: profile=%s; Linux-only tools, independent official CLI login, local configuration backup.\n' "$profile"
  exit 0
fi
if [[ $(id -u) == 0 ]]; then echo 'Run as the regular development user after bootstrap.sh.' >&2; exit 2; fi
if ! command -v node >/dev/null || [[ $(command -v node) == /mnt/* ]]; then echo 'Native Linux Node.js >=24.15 required; run bootstrap.sh first.' >&2; exit 2; fi
export OPENSPEC_TELEMETRY=0 DO_NOT_TRACK=1
export PATH="$HOME/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
case "$profile" in
  expert) bash "$repo/scripts/wsl/install-expert.sh" --apply ;;
  core)
    if ! command -v codex >/dev/null || ! command -v claude >/dev/null; then
      npm install --prefix "$HOME/.local/share/ai-dev-cli" --registry=https://registry.npmjs.org/ --ignore-scripts --fetch-retries=0 --no-audit --no-fund @openai/codex@0.146.0 @anthropic-ai/claude-code@2.1.237
      python3 "$repo/scripts/wsl/link-cli.py"
    fi
    node "$repo/scripts/shared/ai-dev.mjs" backup
    node "$repo/scripts/shared/provision.mjs" install core
    node "$repo/scripts/shared/ai-dev.mjs" configure --apply
    ;;
  web|context) node "$repo/scripts/shared/provision.mjs" install "$profile" ;;
  semantic) node "$repo/scripts/shared/provision.mjs" vendor oraios/serena ;;
  omx-lab)
    [[ -z "${AI_DEV_NATIVE_ACTIVE:-}" ]] || { echo 'Native orchestration active'; exit 2; }
    node "$repo/scripts/shared/provision.mjs" vendor Yeachan-Heo/oh-my-codex
    echo 'Pinned source downloaded only. Execute scoped OMX setup only after source review. No OAuth reuse integrations.'
    ;;
  *) echo 'Unknown profile' >&2; exit 2 ;;
esac
