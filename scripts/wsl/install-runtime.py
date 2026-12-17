#!/usr/bin/env python3
"""User-local pinned Linux Node/uv runtimes. Never copies Windows auth."""
import pathlib,urllib.request,json,hashlib,tarfile,io,os,sys
base=pathlib.Path.home()/'.local/share/ai-dev-runtime'
base.mkdir(parents=True,exist_ok=True)
def get(url):
    with urllib.request.urlopen(url,timeout=120) as r: return r.read()
def extract(url,checksum,name):
    data=get(url)
    if hashlib.sha256(data).hexdigest()!=checksum: raise RuntimeError('SHA256 mismatch: '+url)
    dest=base/name; dest.mkdir(exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as t: t.extractall(dest,filter='data')
    return dest
node='v24.16.0'; name=f'node-{node}-linux-x64.tar.xz'
checks=get(f'https://nodejs.org/dist/{node}/SHASUMS256.txt').decode()
expected=next(l.split()[0] for l in checks.splitlines() if l.endswith(' '+name))
data=get(f'https://nodejs.org/dist/{node}/{name}')
if hashlib.sha256(data).hexdigest()!=expected: raise RuntimeError('Node SHA256 mismatch')
dest=base/'node'; dest.mkdir(exist_ok=True)
with tarfile.open(fileobj=io.BytesIO(data),mode='r:xz') as t: t.extractall(dest,filter='data')
uv='0.13.12'; uvname='uv-x86_64-unknown-linux-gnu.tar.gz'
url=f'https://github.com/astral-sh/uv/releases/download/{uv}/{uvname}'
uvsha=get(url+'.sha256').decode().split()[0]
uvdest=extract(url,uvsha,'uv')
bindir=pathlib.Path.home()/'.local/bin'; bindir.mkdir(exist_ok=True)
for name,target in [('node',dest/f'node-{node}-linux-x64/bin/node'),('npm',dest/f'node-{node}-linux-x64/bin/npm'),('npx',dest/f'node-{node}-linux-x64/bin/npx'),('uv',uvdest/'uv-x86_64-unknown-linux-gnu/uv'),('uvx',uvdest/'uv-x86_64-unknown-linux-gnu/uvx')]:
    link=bindir/name
    if link.exists() or link.is_symlink():
        if link.is_symlink() and link.resolve()==target.resolve(): continue
        raise RuntimeError('Unmanaged executable exists: '+str(link))
    link.symlink_to(target)
print(json.dumps({'node':node,'nodeSha256':expected,'uv':uv,'uvSha256':uvsha,'directory':str(base)},indent=2))
