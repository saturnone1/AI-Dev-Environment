#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { backup, sealBackup, atomicWrite } from './state.mjs';
import { run, npmCommand } from './process.mjs';
const home=os.homedir(),rel='.serena/language_servers/static/TypeScriptLanguageServer/ts-lsp';
const dir=path.join(home,rel);await fs.mkdir(dir,{recursive:true});
const files=['.npmrc','package.json','package-lock.json'].map(name=>rel+'/'+name);
const b=await backup(home,files);
try {
  const file=path.join(dir,'.npmrc');let config=await fs.readFile(file,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
  for(const [key,value] of Object.entries({registry:'https://registry.npmjs.org/','ignore-scripts':'true'})){
    const re=new RegExp('^\\s*'+key+'\\s*=.*$','m');config=re.test(config)?config.replace(re,key+'='+value):config.trimEnd()+'\n'+key+'='+value+'\n';
  }
  await atomicWrite(file,config.trim()+'\n');
  const result=await run(...npmCommand(['install','--prefix',dir,'typescript@5.9.3','typescript-language-server@5.1.3',
    '--registry=https://registry.npmjs.org/','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0']),{cwd:dir,timeout:120000});
  if(result.code!==0)throw new Error(result.stderr.slice(-1500));
  console.log(JSON.stringify({installed:true,typescript:'5.9.3',languageServer:'5.1.3',globalNpmConfigChanged:false,backupId:b.id}));
}finally{await sealBackup(b);}
