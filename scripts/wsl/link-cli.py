#!/usr/bin/env python3
import pathlib,os
h=pathlib.Path.home(); p=h/'.local/share/ai-dev-cli/node_modules'; b=h/'.local/bin';b.mkdir(exist_ok=True)
targets={'codex':p/'@openai/codex/bin/codex.js'}
claude=list((p/'@anthropic-ai/claude-code-linux-x64').rglob('claude'))
if not claude: raise RuntimeError('Official Linux Claude native binary not found')
targets['claude']=claude[0]
for name,target in targets.items():
 if not target.is_file():raise RuntimeError('Missing CLI: '+str(target))
 target.chmod(target.stat().st_mode|0o111)
 link=b/name
 if link.is_symlink():
  if link.resolve()==target.resolve():continue
  raise RuntimeError('Existing CLI symlink has a different owner: '+str(link))
 if link.exists():raise RuntimeError('Existing unmanaged CLI: '+str(link))
 link.symlink_to(target)
 print(name,'->',target)
