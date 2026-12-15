import { git,readJson,hash } from './lib.mjs';

// Versioned migrations are immutable history. Where they live and how they are named come from the
// project's gate configuration; the defaults are Flyway's, and a project without such a directory is
// simply not checked. Comparisons are made between Git trees, so the index and each commit are judged
// on what they really contain, never on a working copy.
const FLYWAY='^V(\\d+(?:[._]\\d+)*)__', UNVERSIONED='^(?:R__.*|README.*|\\.gitkeep)$';
const invalid=()=>Error('Invalid migration policy in .ai/gates/config.json');
const none=()=>({ paths:[], versioned:new RegExp(FLYWAY), allowUnversioned:new RegExp(UNVERSIONED), outOfOrder:false });

export function migrationPolicy(root,policyDir='.ai') {
  let config;
  try { config=readJson(root,`${policyDir}/gates/config.json`); } catch(e) { if(e.code==='ENOENT')return none(); throw e; }
  if(config.migrations===undefined)return none();
  const m=config.migrations;
  if(config.schemaVersion!==1||!m||!Array.isArray(m.paths)||m.paths.some(p=>typeof p!=='string'||!/^[A-Za-z0-9_./-]+$/.test(p)||p.startsWith('/')||p.endsWith('/')||p.split('/').some(s=>!s||s==='.'||s==='..'))||typeof m.versioned!=='string'||typeof m.allowUnversioned!=='string'||typeof m.outOfOrder!=='boolean')throw invalid();
  try { return { paths:m.paths, versioned:new RegExp(m.versioned), allowUnversioned:new RegExp(m.allowUnversioned), outOfOrder:m.outOfOrder }; }
  catch { throw invalid(); }
}
function tree(repo,revision,paths) {
  const entries=new Map();
  if(!paths.length)return entries;
  for(const record of git(repo,['ls-tree','-r','--full-tree','-z',revision,'--',...paths]).split('\0').filter(Boolean)) {
    const tab=record.indexOf('\t'),[mode,type,objectId]=record.slice(0,tab).split(' ');
    if(type==='blob')entries.set(record.slice(tab+1),{mode,objectId});
  }
  return entries;
}
// The index over HEAD: what a commit would contain if it were made right now.
function index(repo,paths) {
  const hasHead=!!git(repo,['rev-parse','--verify','HEAD'],true);
  const entries=hasHead?tree(repo,'HEAD',paths):new Map();
  const args=['diff','--cached','--raw','--no-abbrev','--no-renames','--ita-invisible-in-index','-z'];
  if(hasHead)args.push('HEAD');
  args.push('--',...paths);
  const diff=git(repo,args).split('\0');
  for(let i=0;i<diff.length-1;i+=2) {
    const [,mode,,objectId,status]=diff[i].split(' '),file=diff[i+1];
    if(status==='U')throw Error('Unresolved merge conflict under a migration path');
    if(mode==='000000')entries.delete(file);else entries.set(file,{mode,objectId});
  }
  return entries;
}
// Flyway compares numeric segments and ignores trailing zeros: V1_1 and V1.1.0 are the same version.
function versionOf(file,policy) {
  const m=policy.versioned.exec(file.slice(file.lastIndexOf('/')+1));
  if(!m)return null;
  const parts=String(m[1]??m[0]).split(/[._]/);
  if(!parts.length||parts.some(p=>!/^\d+$/.test(p)))return null;
  while(parts.length>1&&parts.at(-1)==='0')parts.pop();
  return parts.map(BigInt);
}
const compare=(a,b)=>{
  for(let i=0;i<Math.max(a.length,b.length);i++){const x=a[i]??0n,y=b[i]??0n;if(x!==y)return x<y?-1:1;}
  return 0;
};

export function migrations(repo,{ index:useIndex=false, candidate=null, target=null, policy=null }={}) {
  if(!policy||!policy.paths.length)return { checked:false, files:0, published:0, findings:[], ok:true };
  // The index is compared against HEAD, because that is what a commit made right now would change.
  const hasHead=useIndex && !!git(repo,['rev-parse','--verify','HEAD'],true);
  const current=useIndex?index(repo,policy.paths):tree(repo,candidate,policy.paths);
  const published=useIndex?(hasHead?tree(repo,'HEAD',policy.paths):new Map()):target?tree(repo,target,policy.paths):new Map();
  const name=file=>file.slice(file.lastIndexOf('/')+1);
  const findings=[],groups=new Map();
  let highest=null;
  const add=(file,rule,basis,message)=>findings.push({rule,severity:'blocking',file,line:0,message,fingerprint:hash(`${rule}\0${file}\0${basis}`),status:'candidate'});
  for(const [file,entry] of published) {
    const version=versionOf(file,policy);
    if(!version)continue;
    if(!highest||compare(version,highest)>0)highest=version;
    const now=current.get(file);
    if(!now)add(file,'MIGRATION-DELETED',entry.objectId,'A published migration was removed');
    else if(now.mode!==entry.mode||now.objectId!==entry.objectId)add(file,'MIGRATION-IMMUTABLE',now.objectId,'A published migration was modified');
  }
  for(const [file,entry] of current) {
    const version=versionOf(file,policy);
    if(!version) {
      if(!policy.allowUnversioned.test(name(file))&&!published.has(file))add(file,'MIGRATION-NAME','name','Neither a versioned migration nor an allowed unversioned file');
      continue;
    }
    const key=version.join('.'),group=groups.get(key)??[];
    group.push(file);groups.set(key,group);
    if(published.has(file))continue;
    // A migration is data that a tool reads. The executable bit on one means the file is not what its
    // name says, or its permissions were changed by hand; either way it is worth stopping for.
    if(entry.mode!=='100644')add(file,'MIGRATION-NAME','mode:'+entry.mode,'A migration must be a regular, non-executable file');
    // An out-of-order version is one the target has already moved past without containing it.
    if(highest&&!policy.outOfOrder&&compare(version,highest)<0)add(file,'MIGRATION-ORDER',key,`Version V${key} is below the highest published version V${highest.join('.')}`);
  }
  // Only files this change introduces are reported: a duplicate already on the target is not this change's doing.
  for(const [key,group] of groups)if(group.length>1)for(const file of group.filter(f=>!published.has(f)))add(file,'MIGRATION-DUPLICATE',key,'The version is used by more than one migration');
  return { checked:true, files:current.size, published:published.size, findings, ok:!findings.some(f=>f.status==='candidate'), notice:'Names, versions and blob identity only; nothing here reads or validates the migration content.' };
}
