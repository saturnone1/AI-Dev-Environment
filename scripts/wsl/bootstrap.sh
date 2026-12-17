#!/usr/bin/env bash
# System packages only in a dedicated Ubuntu development distribution.
set -euo pipefail
if [[ $(id -u) != 0 ]]; then echo 'Run bootstrap as root (wsl -d Ubuntu-24.04 -u root).' >&2; exit 2; fi
dev_user=${1:-taewon}
[[ "$dev_user" =~ ^[a-z_][a-z0-9_-]*$ ]] || { echo 'Invalid user'; exit 2; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq git curl ca-certificates unzip xz-utils python3 python3-venv ripgrep tmux bubblewrap
if ! id "$dev_user" >/dev/null 2>&1; then useradd --create-home --shell /bin/bash "$dev_user"; fi
if [[ -f /etc/wsl.conf && ! -f /etc/wsl.conf.ai-dev-before ]]; then cp -p /etc/wsl.conf /etc/wsl.conf.ai-dev-before; fi
python3 - "$dev_user" <<'PY'
import configparser,sys,pathlib
p=pathlib.Path('/etc/wsl.conf'); c=configparser.ConfigParser()
if p.exists(): c.read(p)
if not c.has_section('user'): c.add_section('user')
c.set('user','default',sys.argv[1])
with p.open('w') as f: c.write(f)
PY
echo 'System prerequisites ready. No sudo bypass or password was created.'
