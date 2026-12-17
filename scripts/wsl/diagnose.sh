#!/usr/bin/env bash
set -euo pipefail
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)
node "$repo/scripts/shared/ai-dev.mjs" diagnose "$@"
