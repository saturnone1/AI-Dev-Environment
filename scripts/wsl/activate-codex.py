#!/usr/bin/env python3
"""Switch only the managed Codex symlink; preserve previous CLI and auth."""
import pathlib,os,json,datetime,uuid,sys
home=pathlib.Path.home()
old=home/'.local/share/ai-dev-cli/node_modules/@openai/codex/bin/codex.js'
new=home/'.local/share/ai-dev-codex-0.174.0/node_modules/@openai/codex/bin/codex.js'
target=old if '--restore' in sys.argv else new
link=home/'.local/bin/codex'
if not target.is_file():raise RuntimeError('Managed target is missing')
if not link.is_symlink() or link.resolve() not in [old.resolve(),new.resolve()]:raise RuntimeError('Unmanaged Codex entrypoint; preserved')
if link.resolve()==target.resolve():print('Already using requested managed Codex');sys.exit(0)
record=home/'.local/state/ai-dev-environment/cli-switches';record.mkdir(parents=True,exist_ok=True,mode=0o700)
receipt={'before':os.readlink(link),'after':str(target),'time':datetime.datetime.now(datetime.timezone.utc).isoformat(),'authModified':False}
stamp=uuid.uuid4().hex
(record/(stamp+'.json')).write_text(json.dumps(receipt,indent=2));(record/(stamp+'.json')).chmod(0o600)
tmp=link.with_name('codex-switch-'+stamp);tmp.symlink_to(target);os.replace(tmp,link)
print('Activated '+str(target)+'; old CLI preserved; auth unchanged')
