// Package the actual monorepo collector/normalizer; no hand-maintained duplicate adapters.
import fs from 'node:fs/promises';
const root='supabase/functions/collect-tips/';
const read=path=>fs.readFile(path,'utf8');
const files=await Promise.all(['handler.ts','authorize.ts','deno.json'].map(async name=>({name,content:await read(root+name)})));
files.push({name:'web.ts',content:(await read('packages/collectors/src/web.ts')).replace("from './index'","from './collector-index.ts'")});
files.push({name:'collector-index.ts',content:(await read('packages/collectors/src/index.ts')).replaceAll("from './web'","from './web.ts'")});
files.push({name:'normalizer.ts',content:await read('packages/normalizer/src/index.ts')});
files.push({name:'shared.ts',content:await read('packages/shared/src/index.ts')});
await fs.mkdir('.supabase',{recursive:true});await fs.writeFile('.supabase/tips-edge-files.json',JSON.stringify(files));
console.log({files:files.length,entrypoint:'handler.ts',secretValuesIncluded:false});
