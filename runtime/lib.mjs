import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const hash = value => createHash('sha256').update(value).digest('hex');
// Windows editors commonly emit a UTF-8 BOM; JSON.parse rejects it, so strip it before parsing.
export function parseJson(text) {
  return JSON.parse(String(text).replace(/^\uFEFF/, ''));
}
// Deliberately limited lexical check for concrete file references in a directory-level overview.
export function fileReferences(text) {
  const brands=new Set(['node.js','next.js','vue.js','react.js','nuxt.js','express.js','ember.js','backbone.js','d3.js','three.js','nest.js','sails.js']);
  return [...text.matchAll(/(?:[\w.@-]+[\\/])*[\w.@-]+\.(?:md|json|jsonc|ya?ml|xml|sql|java|kt|scala|groovy|js|jsx|mjs|cjs|ts|tsx|py|go|rs|cs|cpp|hpp|cc|c|h|css|scss|html|sh|ps1|cmd|bat|properties|toml|gradle|txt|vue|svelte|rb|php|swift|dart)(?=$|[^\w.-])/gi)].map(m=>m[0]).filter(p=>!brands.has(p.toLowerCase()));
}
export function safe(root, relative, kind) {
  root=path.resolve(root);
  if(typeof relative!=='string' || !relative || /[\r\n\0]/.test(relative) || path.isAbsolute(relative) || /^[A-Za-z]:/.test(relative) || relative.includes('\\') || relative.split('/').includes('..')) throw Error('Unsafe relative path');
  const result=path.resolve(root,relative);
  if(result!==root && !result.startsWith(root+path.sep)) throw Error('Path escapes root');
  let current=path.parse(result).root;
  for(const part of result.slice(current.length).split(path.sep).filter(Boolean)) {
    current=path.join(current,part);
    try { if(fs.lstatSync(current).isSymbolicLink()) throw Error('Symbolic link/junction refused'); }
    catch(e) { if(e.code!=='ENOENT') throw e; }
  }
  if(kind && !(kind==='file'?fs.statSync(result).isFile():fs.statSync(result).isDirectory())) throw Error(`Expected ${kind}`);
  return result;
}
export function readJson(root,p) { return parseJson(fs.readFileSync(safe(root,p,'file'),'utf8')); }
// A workspace may contain independent repositories; they must still live under the workspace root.
export function insideRoot(root, value, kind) {
  root = path.resolve(root);
  const abs = path.resolve(value);
  const realish = p => {
    let base = p;
    const tail = [];
    while (!fs.existsSync(base)) {
      const parent = path.dirname(base);
      if (parent === base) break;
      tail.unshift(path.basename(base));
      base = parent;
    }
    let resolved;
    try { resolved = fs.realpathSync.native(base); } catch { resolved = path.resolve(base); }
    return tail.length ? path.join(resolved, ...tail) : resolved;
  };
  let realRoot = realish(root), realAbs = realish(abs);
  if (process.platform === 'win32') { realRoot = realRoot.toLowerCase(); realAbs = realAbs.toLowerCase(); }
  if (realAbs !== realRoot && !realAbs.startsWith(realRoot + path.sep)) throw Error('Path is outside the workspace root');
  let current = path.parse(abs).root;
  for (const part of abs.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { if (fs.lstatSync(current).isSymbolicLink()) throw Error('Symbolic link/junction refused'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  if (kind && !(kind === 'file' ? fs.statSync(abs).isFile() : fs.statSync(abs).isDirectory())) throw Error(`Expected ${kind}`);
  return abs;
}
const GIT_CONFIG = ['-c','core.quotePath=false','-c','diff.noprefix=false','-c','diff.mnemonicPrefix=false'];
export function git(root,args,allowFailure=false,options={}) {
  const r=spawnSync('git',[...GIT_CONFIG,...args],{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024,windowsHide:true,...options});
  if((r.error || r.status!==0) && !allowFailure) throw Error('Git operation failed');
  return r.status===0?r.stdout:null;
}
export function repository(root) {
  const top=git(root,['rev-parse','--show-toplevel'],true)?.trim();
  if(!top)return false;
  const normalize=p=>{
    let resolved;
    try{resolved=fs.realpathSync.native(p);}catch{resolved=path.resolve(p);}
    return process.platform==='win32'?resolved.toLowerCase():resolved;
  };
  return normalize(top)===normalize(root);
}
export function revision(root) { return {sha:git(root,['rev-parse','HEAD'],true)?.trim()??null,dirty:!!git(root,['status','--porcelain'],true)?.trim()}; }
export function walk(root,relative,extensions) {
  const dir=safe(root,relative,'dir'), out=[];
  for(const item of fs.readdirSync(dir,{withFileTypes:true})) {
    const p=relative==='.'?item.name:`${relative}/${item.name}`;
    safe(root,p);
    if(item.isDirectory()) out.push(...walk(root,p,extensions));
    else if(item.isFile() && (!extensions || extensions.includes(path.extname(p)))) out.push(p);
  }
  return out;
}
// Test paths are where synthetic credentials and weakened tests are judged; a production path is never one.
export const isTestPath=p=>/(?:^|\/)(?:tests?|__tests__|e2e|integration-test|integration_test|testFixtures|testdata|test-data|__mocks__|cypress|playwright)\/|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:_test\.(?:go|rs)|[._]tests?\.(?:cs|php|rb)|_spec\.rb|test_[^/]*\.py|[^/]*_test\.py)$|(?:Test|Tests|IT|TestCase|Spec)\.(?:java|kt|groovy|scala)$/i.test(p);
export function exceptions(root,policyDir='.ai') {
  const data=readJson(root,`${policyDir}/gates/exceptions.json`);
  if(data.schemaVersion!==1 || !Array.isArray(data.exceptions)) throw Error('Invalid exceptions schema');
  for(const e of data.exceptions) {
    const fields=['rule','object','fingerprint','owner','approvedBy','approvedAt','expires','reason','approvalEvidence'];
    if(fields.some(k=>typeof e[k]!=='string'||!e[k].trim()) || e.owner===e.approvedBy || /^(ai|assistant|codex|claude)$/i.test(e.approvedBy) || /[*?]/.test(e.object) || !/^[a-f0-9]{64}$/.test(e.fingerprint) || (e.synthetic!==undefined&&typeof e.synthetic!=='boolean')) throw Error('Invalid or self-approved exception');
    // A secret is never waived in general. The one exception is synthetic material under a test path,
    // declared as such, so a real credential cannot be laundered through the exception list.
    if(/^SECRET/.test(e.rule)&&!(e.synthetic===true&&isTestPath(e.object))) throw Error('Secret exceptions may only cover synthetic material under a test path');
    const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s;
    if(!validDate(e.approvedAt)||!validDate(e.expires)||e.approvedAt>new Date().toISOString().slice(0,10)||e.expires<new Date().toISOString().slice(0,10)||e.expires<e.approvedAt) throw Error('Invalid or expired exception');
  }
  return data.exceptions;
}
export function approved(list,rule,object,fingerprint) { return list.find(e=>e.rule===rule&&e.object===object&&e.fingerprint===fingerprint); }
// An exact approved exception turns a candidate into a waived one; it stays visible and is never counted as clean.
export function waive(list,findings) { for(const f of findings)if(approved(list,f.rule,f.object??f.file,f.fingerprint))f.status='approved-exception'; return findings; }
export function parseArgs(args,flags=[],values=[]) {
  const out={};
  while(args.length) {
    const key=args.shift();
    if(flags.includes(key)) out[key.slice(2)]=true;
    else if(values.includes(key)) { const value=args.shift(); if(!value||value.startsWith('--')) throw Error(`Missing ${key}`); out[key.slice(2)]=value; }
    else throw Error(`Unknown option: ${key}`);
  }
  return out;
}
