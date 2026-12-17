#!/usr/bin/env python3
import pathlib,urllib.request,json,hashlib,tarfile,io
def get(u):
 with urllib.request.urlopen(u,timeout=180) as r:return r.read()
d=json.loads(get('https://builds.dotnet.microsoft.com/dotnet/release-metadata/10.0/releases.json'))
sdk=next(r['sdk'] for r in d['releases'] if 'sdk' in r)
f=next(f for f in sdk['files'] if f['rid']=='linux-x64' and f['url'].endswith('.tar.gz'))
data=get(f['url'])
if hashlib.sha512(data).hexdigest()!=f['hash'].lower():raise RuntimeError('Official .NET SHA512 mismatch')
dest=pathlib.Path.home()/'.local/share/ai-dev-runtime/dotnet';dest.mkdir(parents=True,exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as t:t.extractall(dest,filter='data')
link=pathlib.Path.home()/'.local/bin/dotnet';target=dest/'dotnet'
if link.is_symlink() and link.resolve()==target.resolve():pass
elif link.exists() or link.is_symlink():raise RuntimeError('Existing unmanaged dotnet executable')
else:link.symlink_to(target)
print(json.dumps({'dotnet':sdk['version'],'url':f['url'],'sha512':f['hash']},indent=2))
