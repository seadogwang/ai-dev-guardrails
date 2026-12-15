import fs from 'node:fs';
import path from 'node:path';
import { hash, readJson, safe, walk } from './lib.mjs';

export const START='<!-- AI-SCAFFOLD:START -->';
export const END='<!-- AI-SCAFFOLD:END -->';
export const CHILD_START='<!-- AI-SCAFFOLD:CHILD:START -->';
export const CHILD_END='<!-- AI-SCAFFOLD:CHILD:END -->';
export function entry(name) { return `${START}\n# ${name}\n\nRead .ai/instructions/core.md and .ai/instructions/workspace.md. Use .ai/README.md for task-specific routing.\n${END}`; }
// A child repository only carries a pointer back to the workspace standard, never a copy of it unless
// snapshot distribution is explicitly enabled for standalone clones/CI.
export function childEntry(workspaceName, repoPath, { bundled = false } = {}) {
  const up=Array(repoPath.split('/').length).fill('..').join('/');
  const fallback = bundled
    ? `\n\nIn a standalone clone, read .ai/shared/instructions/core.md and .ai/shared/README.md. Run \`node .ai/shared/tools/ai.mjs check\` and \`node .ai/shared/tools/ai.mjs gate ci --base <base>\`. Refresh the snapshot from the workspace using \`node ${up}/.ai/tools/ai.mjs sync --write --bundle\`.`
    : `\n\nIf the workspace shared assets are missing (a standalone clone), report the missing paths and stop changes that depend on them.`;
  return `${CHILD_START}\n# ${repoPath} — ${workspaceName} workspace component\n\nThis repository is one component of the ${workspaceName} workspace. The shared standard lives in the workspace; do not copy it here.\n\n- Operating instructions: ${up}/.ai/instructions/core.md\n- Workspace overview: ${up}/.ai/instructions/workspace.md\n- Task routing: ${up}/.ai/README.md\n- Multi-repository rules: ${up}/.ai/rules/multi-repo.md\n\nCommit in this repository.${fallback}\n${CHILD_END}`;
}
// Returns merged content when the existing file carries exactly one managed block, otherwise null.
// The block is normalised to the body plus a single newline so re-running is idempotent.
export function mergeBlock(existing, body, start=START, end=END) {
  if(existing===null)return null;
  const starts=existing.split(start).length-1, ends=existing.split(end).length-1;
  if(starts!==1||ends!==1||existing.indexOf(start)>existing.indexOf(end))return null;
  const before=existing.slice(0,existing.indexOf(start));
  const after=existing.slice(existing.indexOf(end)+end.length).replace(/^\r?\n/,'');
  return before+body.replace(/\r?\n+$/,'')+'\n'+after;
}
export function collectSnapshotFiles(root,repo) {
  const rels = [];
  for (const dir of ['.ai/instructions', '.ai/rules', '.ai/workflows', '.ai/tools', '.ai/checks']) {
    if (fs.existsSync(path.join(root, dir))) rels.push(...walk(root, dir));
  }
  for (const single of ['.ai/README.md', '.ai/gates/config.json', '.ai/gates/exceptions.json', '.ai/scan.json', '.ai/field-registry.json', '.ai/contract-review.json', '.ai/message-review.json']) {
    if (fs.existsSync(path.join(root, single))) rels.push(single);
  }
  const files = {};
  for (const rel of [...new Set(rels)].sort()) {
    const sub = rel.slice('.ai/'.length);
    files[sub] = fs.readFileSync(safe(root, rel, 'file'));
  }
  if(repo) {
    const children=(readJson(root,'.ai/registry.json').workspaceRepos??[]).map(child=>child.path+'/').sort((a,b)=>b.length-a.length);
    const own=repo+'/';
    const relativePaths=values=>values.flatMap(value=>{
      const owner=children.find(prefix=>value.startsWith(prefix));
      return owner===own?[value.slice(own.length)]:owner?[]:[value];
    }).filter(Boolean);
    for(const name of ['gates/config.json','scan.json']) {
      const config=readJson(root,`.ai/${name}`);
      if(Array.isArray(config.migrations?.paths))config.migrations.paths=relativePaths(config.migrations.paths);
      if(Array.isArray(config.codeContractPrefixes))config.codeContractPrefixes=relativePaths(config.codeContractPrefixes);
      if(Array.isArray(config.excludePrefixes))config.excludePrefixes=[...relativePaths(config.excludePrefixes),'.ai/shared/'];
      files[name]=Buffer.from(JSON.stringify(config,null,2)+'\n');
    }
  }
  return files;
}

export function snapshotStatus(root,expected) {
  const dir='.ai/shared',errors=[],pending=[];
  let manifest;
  try {
    manifest=readJson(root,`${dir}/snapshot-manifest.json`);
    if(manifest?.schemaVersion!==1||!manifest.files||typeof manifest.files!=='object'||Array.isArray(manifest.files))throw Error();
  } catch {
    return {ok:false,errors:['Missing or invalid shared snapshot manifest. Re-sync from the workspace.'],pending};
  }
  const files=manifest.files;
  for(const name of ['instructions/core.md','tools/ai.mjs','checks/README.md','gates/config.json','gates/exceptions.json','scan.json']) {
    if(!Object.hasOwn(files,name))errors.push(`Required snapshot entry missing: ${name}`);
  }
  for(const [name,digest] of Object.entries(files)) {
    try {
      if(!/^[a-f0-9]{64}$/.test(digest)||hash(fs.readFileSync(safe(root,`${dir}/${name}`,'file')))!==digest) {
        errors.push(`Shared snapshot digest mismatch: ${name}`);
      }
    } catch { errors.push(`Shared snapshot file missing or unsafe: ${name}`); }
  }
  try {
    for(const name of walk(root,`${dir}/checks`,['.mjs'])) {
      if(!Object.hasOwn(files,name.slice(dir.length+1)))errors.push(`Unregistered shared snapshot checker: ${name}`);
    }
  } catch { errors.push('Shared snapshot checks directory is missing or unsafe'); }
  if(expected&&(Object.keys(files).length!==Object.keys(expected).length||
      Object.entries(expected).some(([name,buf])=>files[name]!==hash(buf)))) {
    pending.push('Shared snapshot is out of date; run ai.mjs sync --write --bundle');
  }
  return {ok:errors.length===0,mode:'snapshot-integrity',errors,pending,templateVersion:manifest.templateVersion};
}
export function sync(root,{write=false,bundle=false}={}) {
  const registry=readJson(root,'.ai/registry.json'),project=readJson(root,'.ai/project.json');
  const useBundle=bundle||project.workspace?.distribute==='snapshot';
  const plan=[];
  const add=(rel,body,start=START,end=END)=>{
    const p=safe(root,rel),existing=fs.existsSync(p)?fs.readFileSync(p,'utf8'):null;
    const merged=mergeBlock(existing,body,start,end);
    if(existing!==null&&merged===null)throw Error(`Unmanaged or malformed entrypoint: ${rel}; merge manually`);
    const content=existing===null?body:merged;
    plan.push({path:rel,state:content===existing?'unchanged':existing===null?'create':'update',content});
  };
  for(const client of registry.clients)add(client.path,entry(project.name)+'\n');
  for(const repo of registry.workspaceRepos??[]) {
    const repoDir = path.join(root, repo.path);
    const bundledRepo = useBundle && fs.existsSync(repoDir) && fs.statSync(repoDir).isDirectory();
    add(`${repo.path}/AGENTS.md`,childEntry(project.name,repo.path,{bundled:bundledRepo})+'\n',CHILD_START,CHILD_END);
  }
  const snapshotPlan = [];
  if (useBundle && (registry.workspaceRepos ?? []).length) {
    for (const repo of registry.workspaceRepos) {
      const repoDir = path.join(root, repo.path);
      if (!fs.existsSync(repoDir) || !fs.statSync(repoDir).isDirectory()) continue;
      const sharedFiles=collectSnapshotFiles(root,repo.path);
      const manifest={schemaVersion:1,templateVersion:registry.templateVersion??null,
        files:Object.fromEntries(Object.entries(sharedFiles).map(([name,buf])=>[name,hash(buf)]))};
      const manifestBuf=Buffer.from(JSON.stringify(manifest,null,2)+'\n','utf8');
      const entries = [...Object.entries(sharedFiles), ['snapshot-manifest.json', manifestBuf]];
      for (const [sub, buf] of entries) {
        const rel = `${repo.path}/.ai/shared/${sub}`;
        const dest = safe(root, rel);
        const existing = fs.existsSync(dest) ? fs.readFileSync(dest) : null;
        const state = existing === null ? 'create' : Buffer.compare(existing, buf) === 0 ? 'unchanged' : 'update';
        snapshotPlan.push({ path: rel, state, buf });
      }
    }
  }
  if(write) {
    for(const p of plan)if(p.state!=='unchanged') { fs.mkdirSync(path.dirname(safe(root,p.path)),{recursive:true}); fs.writeFileSync(safe(root,p.path),p.content,{flag:p.state==='create'?'wx':'w'}); }
    for(const p of snapshotPlan)if(p.state!=='unchanged') { const dest=safe(root,p.path); fs.mkdirSync(path.dirname(dest),{recursive:true}); fs.writeFileSync(dest,p.buf,{flag:p.state==='create'?'wx':'w'}); }
  }
  return {
    ok:true,
    mode:write?'write':'preview',
    bundled:useBundle,
    plan:plan.map(({content,...p})=>p),
    ...(useBundle?{snapshot:snapshotPlan.map(({buf,...p})=>p)}:{}),
    notice:'Managed markers only; no client loading or integration guarantee.'
  };
}
