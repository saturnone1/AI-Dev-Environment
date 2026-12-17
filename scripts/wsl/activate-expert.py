#!/usr/bin/env python3
import pathlib,os
h=pathlib.Path.home();r=h/'source/repos/AI-Dev-Environment';p=h/'.local/bin/omx'
if p.is_symlink():
 expected=h/'.local/share/ai-dev-omx/node_modules/oh-my-codex/dist/cli/omx.js'
 if p.resolve()!=expected.resolve():raise RuntimeError('Unmanaged omx symlink; preserved')
 p.unlink()
elif p.exists() and 'omx-safe.mjs' not in p.read_text():raise RuntimeError('Unmanaged omx executable; preserved')
p.write_text('#!/usr/bin/env node\nimport '+repr((r/'scripts/shared/omx-safe.mjs').as_uri())+';\n');p.chmod(0o755)
print('OMX safe launcher activated; original CLI retained')
