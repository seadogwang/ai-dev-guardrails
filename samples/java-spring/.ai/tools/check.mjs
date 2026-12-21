import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readJson,safe,walk,exceptions,fileReferences,approved,hash,repository } from './lib.mjs';
import { CHILD_START,CHILD_END,collectSnapshotFiles,snapshotStatus } from './sync.mjs';
import { verify } from './verify.mjs';
import { policy } from './policy.mjs';
import { commitPolicy } from './history.mjs';
import { migrationPolicy } from './migrations.mjs';
import { reviewFields } from './field-review.mjs';
import { reviewContracts } from './contract-review.mjs';

function links(text) {
  let fenced=false;
  return text.split('\n').filter(line=>{ if(/^\s*(```|~~~)/.test(line)){fenced=!fenced;return false;} return !fenced; }).join('\n').matchAll(/\]\(([^)]+)\)/g);
}
const EXTERNAL=new Set(['ci-enforcement','client-discovery']);
// Evidence must point at something real: a citation is `path/to/file.ext:LINE` optionally followed
// by the quoted source text, which is verified against that line.
const CITATION=/((?:[\w.@-]+\/)*(?:\.[A-Za-z][\w.-]*|[\w.@-]+\.(?:java|kt|ts|tsx|js|jsx|py|go|rs|cs|sql|xml|ya?ml|properties|json|md|txt|sh|ps1))):(\d+)(?:\s+[`"']([^`"'\n]{4,200})[`"'])?/g;
const SYMBOL_SOURCE=new Set(['.java','.kt','.ts','.tsx','.js','.jsx','.py','.go','.rs','.cs','.sql','.xml','.yml','.yaml','.properties']);
const SKIP_INDEX=new Set(['node_modules','target','dist','build','.git','worktrees','.pytest_cache','.ai','vendor','coverage']);
function citationProblems(root,text,where) {
  const problems=[];
  for(const match of String(text).matchAll(CITATION)) {
    const [,rel,lineText,quote]=match,line=Number(lineText);
    let abs;try{abs=safe(root,rel);}catch{problems.push(`Citation path is unsafe: ${rel} (${where})`);continue;}
    if(!fs.existsSync(abs)||!fs.statSync(abs).isFile()){problems.push(`Citation path does not exist: ${rel} (${where})`);continue;}
    const lines=fs.readFileSync(abs,'utf8').split(/\r?\n/);
    if(!Number.isSafeInteger(line)||line<1||line>lines.length){problems.push(`Citation line out of range: ${rel}:${line} (file has ${lines.length} lines) (${where})`);continue;}
    if(quote){
      const norm=s=>s.replace(/\s+/g,' ').trim();
      if(!norm(lines[line-1]).includes(norm(quote)))problems.push(`Citation quote not found at ${rel}:${line} (${where})`);
    }
  }
  return problems;
}
// A rule that names a symbol must name a real one; this is what separates a read rule from a slogan.
const isGroundableSymbol=s=>/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/.test(s)&&s.length>=4&&!/_$/.test(s)
  &&!/\.(?:md|txt|json|ya?ml|xml|java|sql|mjs|cjs|js|ts|tsx)$/i.test(s)
  &&(/[a-z]/.test(s)&&/[A-Z]/.test(s)||s.includes('_'));
// A bounded search for directories that look like migrations, used only to explain an empty migration
// gate. Heavy and generated directories are skipped, and the result is capped: this is a hint, not an index.
const SEARCH_SKIP = new Set(['node_modules','.git','target','build','dist','coverage','.venv','venv','__pycache__','.idea','.gradle','.next','.nuxt','.turbo']);
function migrationCandidates(root, limit = 5) {
  const out = [];
  const visit = (rel, depth) => {
    if (depth > 6 || out.length >= limit) return;
    let items; try { items = fs.readdirSync(rel ? path.join(root, rel) : root, { withFileTypes: true }); } catch { return; }
    for (const item of items) {
      if (out.length >= limit) return;
      if (!item.isDirectory() || SEARCH_SKIP.has(item.name) || item.name.startsWith('.')) continue;
      const p = rel ? `${rel}/${item.name}` : item.name;
      if (item.name === 'migration' && /(?:^|\/)db$/.test(rel)) out.push(p);
      else visit(p, depth + 1);
    }
  };
  visit('', 0);
  return out;
}
// Symbols are looked up in the source files themselves. A concatenated corpus had to be capped, and a
// capped corpus reports real identifiers as invented: on a large repository the size limit became a false
// statement about the code. Inside a Git repository `git grep` answers in milliseconds and covers tracked
// and untracked files; the directory walk is the fallback, and no size budget is applied to either.
const symbolCache = new Map();
function symbolInSource(root, symbol) {
  let index = symbolCache.get(root);
  if (!index) { index = new Map(); symbolCache.set(root, index); }
  if (index.has(symbol)) return index.get(symbol);
  let found;
  if (repository(root)) {
    // Restrict to the same extensions the walk reads. Without this, `git grep` finds the identifier in
    // the rule file that names it (or in a design document) and every symbol would trivially "exist".
    const exts = [...SYMBOL_SOURCE].map(e => '*' + e);
    const r = spawnSync('git', ['grep', '-l', '-F', '--untracked', '--', symbol, '--', ...exts], { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    if (r.status === 0) found = true;
    else if (r.status === 1) found = false; // grep ran and found nothing
    // Anything else (old Git, a broken index) falls through to the walk rather than claiming absence.
  }
  if (found === undefined) {
    found = false;
    const visit = dir => {
      if (found) return;
      let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        if (found) return;
        if (SKIP_INDEX.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { visit(full); continue; }
        if (!entry.isFile() || !SYMBOL_SOURCE.has(path.extname(entry.name).toLowerCase())) continue;
        try {
          if (fs.statSync(full).size >= 2 * 1024 * 1024) continue;
          if (fs.readFileSync(full, 'utf8').includes(symbol)) { found = true; return; }
        } catch { /* unreadable file: keep looking */ }
      }
    };
    visit(root);
  }
  index.set(symbol, found);
  return found;
}
function ruleFindings(root,rel,text) {  const findings=[];
  for(const p of citationProblems(root,text,rel))findings.push({level:'error',message:p});
  const body=text.replace(/```[\s\S]*?```/g,' ');
  const ticked=[...new Set([...body.matchAll(/`([^`\n]{2,60})`/g)].map(m=>m[1].trim()))].filter(isGroundableSymbol);
  // A dotted reference such as `RealThing.guard` never appears literally in source; verify each part.
  const missingOf=s=>{
    const parts=s.split('.').filter(p=>p.length>=3);
    return parts.length?parts.filter(p=>!symbolInSource(root,p)):[s];
  };
  const missing=ticked.map(s=>({symbol:s,missing:missingOf(s)})).filter(x=>x.missing.length);
  // A rule may legitimately name a concept it forbids ("do not rely on the old field"). The tool cannot
  // tell that apart from an invented identifier, so it asks instead of asserting: pending, with the fact.
  for(const {symbol,missing:parts} of missing.slice(0,5))findings.push({level:'pending',message:`Project rule ${rel} names \`${symbol}\`, but ${parts.join(', ')} does not appear in any source file; confirm it is a concept rather than an identifier`});
  return findings;
}
// Project-owned checks: each script runs isolated. In a pre-commit context the caller passes the
// changed-file list so a check can scope itself instead of re-reporting legacy findings.
export function projectChecks(root, errors, pending, { files = null, policyDir = '.ai', sourceRoot = root } = {}) {
  let dir;try{dir=safe(root,`${policyDir}/checks`,'dir');}catch{return;}
  const scripts=fs.readdirSync(dir).filter(f=>f.endsWith('.mjs')).sort();
  if(!scripts.length)return;
  let list=[];try{list=exceptions(root,policyDir);}catch{}
  for(const file of scripts) {
    const rel=`.ai/checks/${file}`;
    let abs;try{abs=safe(root,`${policyDir}/checks/${file}`,'file');}catch(e){errors.push(`Project check ${rel}: ${e.message}`);continue;}
    const argv=[abs,'--root',sourceRoot];
    if(files!==null)argv.push('--files',files.join(';'));
    const r=spawnSync(process.execPath,argv,{cwd:sourceRoot,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,windowsHide:true,shell:false});
    // Output is withheld from the report because it may contain credentials.
    if(r.error||r.status!==0){errors.push(`Project check ${rel}: failed (exit ${r.error?'n/a':r.status}); output withheld`);continue;}
    let payload;try{payload=JSON.parse(r.stdout.trim()||'null');}catch{errors.push(`Project check ${rel}: output is not JSON`);continue;}
    const findings=Array.isArray(payload)?payload:payload?.findings;
    if(!Array.isArray(findings)){errors.push(`Project check ${rel}: missing findings array`);continue;}
    for(const f of findings) {
      if(!f||typeof f.message!=='string'||!f.message.trim()){errors.push(`Project check ${rel}: finding without message`);continue;}
      const severity=f.severity??'error';
      if(!['error','warn'].includes(severity)){errors.push(`Project check ${rel}: invalid severity`);continue;}
      const line=Number.isInteger(f.line)?f.line:0,where=`${typeof f.file==='string'&&f.file?`${f.file}:${line}: `:''}`;
      if(severity==='warn'){pending.push(`Project check ${rel}: ${where}${f.message}`);continue;}
      if(approved(list,'PROJECT-CHECK',rel,hash(`${f.file??''}:${line}:${f.message}`)))pending.push(`Waived project check ${rel}: ${where}${f.message}`);
      else errors.push(`Project check ${rel}: ${where}${f.message}`);
    }
  }
}
export function check(root,{ready=false}={}) {
  const errors=[],pending=[],external=[];
  const attempt=(label,fn)=>{try{return fn();}catch(e){errors.push(`${label}: ${e.message}`);}};
  const registry=attempt('registry',()=>readJson(root,'.ai/registry.json'));
  if(!registry) return {ok:false,errors,pending};
  if(registry.schemaVersion!==1 || !Array.isArray(registry.assets)||!Array.isArray(registry.capabilities)||!Array.isArray(registry.routes)) errors.push('Invalid registry schema');
  const assets=registry.assets??[],seen=new Set();
  for(const p of assets) {
    if(seen.has(p)) errors.push(`Duplicate asset: ${p}`);
    seen.add(p); attempt(p,()=>safe(root,p,'file'));
  }
  for(const route of registry.routes??[]) for(const p of route.read??[]) if(!seen.has(p)) errors.push(`Unregistered route target: ${p}`);
  const routed=new Set((registry.routes??[]).flatMap(r=>r.read??[]));
  const requiredInstructions=['.ai/instructions/core.md','.ai/instructions/workspace.md'];
  if(JSON.stringify(registry.instructionSources)!==JSON.stringify(requiredInstructions))errors.push('Canonical instructionSources must be core.md and workspace.md');
  for(const p of requiredInstructions)if(!seen.has(p)||!routed.has(p))errors.push(`Missing/unrouted canonical instructions: ${p}`);
  for(const legacy of ['.ai/instructions/project.md','.ai/rules/core.md'])attempt(legacy,()=>{if(fs.existsSync(safe(root,legacy)))errors.push(`Scattered legacy instruction source: ${legacy}; consolidate into instructions/`);});
  attempt('workspace overview',()=>{
    const text=fs.readFileSync(safe(root,'.ai/instructions/workspace.md','file'),'utf8');
    if(fileReferences(text).length)errors.push('Workspace overview contains concrete file references; describe directories and responsibilities only');
  });
  for(const p of assets)if((p.startsWith('.ai/rules/')||p.startsWith('.ai/adapters/modules/'))&&!routed.has(p))errors.push(`Unrouted rule/adapter: ${p}`);
  const catalog=attempt('capability catalog',()=>readJson(root,'.ai/capability-catalog.json'));
  const capabilities=registry.capabilities??[];
  if(catalog) {
    const required=catalog.capabilities;
    if(!Array.isArray(required)||new Set(required).size!==required.length) errors.push('Invalid capability catalog');
    else {
      if(new Set(capabilities.map(c=>c.id)).size!==capabilities.length) errors.push('Duplicate capability ID');
      for(const id of required) if(!capabilities.some(c=>c.id===id)) errors.push(`Missing capability: ${id}`);
      for(const c of capabilities) if(!required.includes(c.id)) errors.push(`Unknown capability: ${c.id}`);
    }
  }
  for(const c of capabilities) {
    if(!['included','pending','not-applicable'].includes(c.status)||!c.reason?.trim()) errors.push(`Invalid capability status/reason: ${c.id}`);
    if(c.status==='included' && (!c.assets?.length || c.assets.some(p=>!seen.has(p)))) errors.push(`Missing capability assets: ${c.id}`);
    if(c.status==='pending'){if(EXTERNAL.has(c.id))external.push(`Capability ${c.id}: ${c.reason}`);else pending.push(`Capability ${c.id}: ${c.reason}`);}
  }
  // A generated artefact that exists but is unregistered means the registry was never reconciled (for example after a partial re-run).
  for(const optional of ['.ai/intake.md','.ai/decisions.md','.ai/rules/project/README.md','.ai/checks/README.md','.ai/rules/multi-repo.md']) {
    if(fs.existsSync(path.join(root,optional)) && !seen.has(optional)) errors.push(`Generated artefact present but not registered: ${optional}`);
  }
  const coverage=attempt('coverage',()=>readJson(root,'.ai/coverage.json'));
  const domains=catalog?.domains??[];
  if(coverage) {
    if(coverage.schemaVersion!==1||!Array.isArray(coverage.records)) errors.push('Invalid coverage schema');
    const records=coverage.records??[];
    if(new Set(records.map(r=>r.id)).size!==records.length) errors.push('Duplicate coverage ID');
    for(const r of records) if(!domains.includes(r.id)) errors.push(`Unknown coverage ID: ${r.id}`);
    for(const id of domains) {
      const r=records.find(x=>x.id===id);
      if(!r || !['confirmed','pending','conflict','not-applicable'].includes(r.status)||!r.summary?.trim()||!Array.isArray(r.evidence)||!r.reason?.trim()) errors.push(`Invalid/missing coverage: ${id}`);
      else if(['pending','conflict'].includes(r.status)) pending.push(`Coverage ${id}: ${r.reason}`);
      else if(!r.evidence.length) errors.push(`Missing coverage evidence: ${id}`);
    }
  }
  const config=attempt('project',()=>readJson(root,'.ai/project.json'));
  if(config) {
    for(const m of config.modules??[]) attempt(`module ${m.path}`,()=>safe(root,m.path,'dir'));
    for(const s of config.sources??[]) attempt(`source ${s}`,()=>safe(root,s,'file'));
    for(const c of config.commands??[]) attempt(`command cwd ${c.cwd}`,()=>safe(root,c.cwd,'dir'));
    for(const m of config.modules??[]) {
      const matches=(registry.modules??[]).filter(x=>x.path===m.path),record=matches[0];
      if(matches.length!==1||!seen.has(record?.adapter)||!['confirmed','pending','conflict','not-applicable'].includes(record?.status)||!Array.isArray(record?.evidence)||!record.reason?.trim())errors.push(`Invalid/missing module adaptation: ${m.path}`);
      else if(['pending','conflict'].includes(record.status))pending.push(`Module ${m.path}: ${record.reason}`);
      else if(!record.evidence.length)errors.push(`Missing module adaptation evidence: ${m.path}`);
      else for(const entry of record.evidence)for(const problem of citationProblems(root,entry,`module ${m.path}`))errors.push(problem);
    }
  }
  // Workspace repositories: each needs its own entry block, its own Git root and an ignore rule.
  attempt('workspace repositories',()=>{
    const repos=registry.workspaceRepos??[];
    if(!repos.length)return;
    const ignore=fs.existsSync(path.join(root,'.gitignore'))?fs.readFileSync(path.join(root,'.gitignore'),'utf8'):'';
    for(const repo of repos) {
      let abs;try{abs=safe(root,repo.path,'dir');}catch(e){errors.push(`Workspace repository ${repo.path}: ${e.message}`);continue;}
      const entryRel=`${repo.path}/AGENTS.md`;
      attempt(`workspace entry ${entryRel}`,()=>{
        const text=fs.readFileSync(safe(root,entryRel,'file'),'utf8');
        const starts=text.split(CHILD_START).length-1,ends=text.split(CHILD_END).length-1;
        if(starts!==1||ends!==1||text.indexOf(CHILD_START)>text.indexOf(CHILD_END))throw Error('entry block missing or malformed; run ai.mjs sync');
        if(!text.includes('.ai/instructions/core.md'))throw Error('entry block does not reference the workspace instructions');
      });
      if(!repository(abs))pending.push(`Workspace repository ${repo.path}: not its own Git root; clone or initialize it before readiness`);
      const escaped=repo.path.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      if(!new RegExp(`^${escaped}/?$`,'m').test(ignore))pending.push(`Workspace repository ${repo.path}: not ignored by the workspace .gitignore`);
      const snapManifestPath=path.join(abs,'.ai/shared/snapshot-manifest.json');
      if(config?.workspace?.distribute==='snapshot'||fs.existsSync(snapManifestPath)){
        try{
          const snap=snapshotStatus(abs,collectSnapshotFiles(root,repo.path));
          errors.push(...snap.errors.map(e=>`Workspace repository ${repo.path}: ${e}`));
          pending.push(...snap.pending.map(e=>`Workspace repository ${repo.path}: ${e}`));
        }catch{pending.push(`Workspace repository ${repo.path}: unreadable .ai/shared/snapshot-manifest.json`);}
      }
    }
  });
  // Decision log: each ADR section needs a human owner, a date and a status; ids are unique.
  const decisionIds=new Set();
  attempt('decisions',()=>{
    let text;try{text=fs.readFileSync(safe(root,'.ai/decisions.md','file'),'utf8');}catch{return;}
    let current=null,body=[],fenced=false;
    const flush=()=>{
      if(!current)return;
      const section=body.join('\n');
      for(const field of ['Status:','Date:','Owner:'])if(!section.includes(field))errors.push(`Decision ${current} missing ${field}`);
      const owner=/^-\s*Owner:\s*(.+)$/m.exec(section)?.[1]?.trim()??'';
      if(owner&&/^(ai|assistant|claude|agent|system)$/i.test(owner))errors.push(`Decision ${current} cannot be owned by ${owner}`);
      const date=/^-\s*Date:\s*(.+)$/m.exec(section)?.[1]?.trim();
      if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))errors.push(`Decision ${current} date must be YYYY-MM-DD`);
    };
    for(const line of text.split(/\r?\n/)){
      if(/^\s*(?:```|~~~)/.test(line)){fenced=!fenced;if(current)body.push(line);continue;}
      if(!fenced){const m=/^##\s+(ADR-\d{3})\b/.exec(line);
        if(m){flush();current=m[1];body=[];if(decisionIds.has(current))errors.push(`Duplicate decision id ${current}`);decisionIds.add(current);continue;}}
      if(current)body.push(line);
    }
    flush();
  });
  // Project-specific rules: one home, one router, a traceable source and an optional executable check.
  const ruleDomains=new Map();
  attempt('project rules',()=>{
    let dir;try{dir=safe(root,'.ai/rules/project','dir');}catch{return;}
    const router=fs.readFileSync(safe(root,'.ai/rules/project/README.md','file'),'utf8');
    const ids=new Map();
    for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.md')&&f!=='README.md').sort()) {
      const rel=`.ai/rules/project/${file}`,text=fs.readFileSync(safe(root,rel,'file'),'utf8');
      const front=/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
      if(!front){errors.push(`Project rule without frontmatter: ${rel}`);continue;}
      const fields={};
      for(const line of front[1].split(/\r?\n/)){const m=/^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);if(m)fields[m[1].toLowerCase()]=m[2].trim();}
      if(!fields.id||!/^[A-Z]{2,6}-\d{3,}$/.test(fields.id))errors.push(`Project rule id must look like PR-001: ${rel}`);
      else if(ids.has(fields.id))errors.push(`Duplicate project rule id ${fields.id}: ${rel}`);
      else ids.set(fields.id,rel);
      if(!fields.source)errors.push(`Project rule missing source: ${rel}`);
      else if(/^ADR-\d{3}$/.test(fields.source)&&!decisionIds.has(fields.source))errors.push(`Project rule cites unknown decision ${fields.source}: ${rel}`);
      if(!fields.domain)errors.push(`Project rule missing domain: ${rel}`);
      else if(!domains.includes(fields.domain))errors.push(`Project rule declares unknown domain ${fields.domain}: ${rel}`);
      else ruleDomains.set(fields.id??rel,fields.domain);
      if(!router.includes(`](${file})`))errors.push(`Project rule not linked from its router: ${rel}`);
      if(fields.check){
        if(!/^\.ai\/checks\/[\w.-]+\.mjs$/.test(fields.check))errors.push(`Project rule check must be a .ai/checks/*.mjs path: ${rel}`);
        else { try { safe(root,fields.check,'file'); } catch { errors.push(`Project rule references a missing check script: ${rel} -> ${fields.check}`); } }
      }
      for(const finding of ruleFindings(root,rel,text))(finding.level==='pending'?pending:errors).push(finding.message);
    }
  });
  // Project-owned checks run as isolated subprocesses; their source is never imported here.
  // Coverage and rules must agree: a confirmed domain links its rules, and each rule links back.
  attempt('coverage and rules',()=>{
    const records=coverage?.records;
    if(!Array.isArray(records)||!domains.length)return;
    for(const r of records) {
      if(!Array.isArray(r.rules)){errors.push(`Coverage ${r.id}: missing rules array (add "rules": [] and set noConstraint when the domain imposes none)`);continue;}
      for(const id of r.rules)if(!ruleDomains.has(id))errors.push(`Coverage ${r.id}: unknown project rule ${id}`);
      for(const entry of r.evidence??[])for(const problem of citationProblems(root,entry,`coverage ${r.id}`))errors.push(problem);
      if(r.status==='confirmed'&&!r.rules.length&&r.noConstraint!==true)errors.push(`Coverage ${r.id}: confirmed but links no project rule; add the rule or set noConstraint: true with a reason`);
      // Without at least one resolvable citation a confirmed domain is an assertion, not evidence.
      if(r.status==='confirmed'&&![...(r.evidence??[])].some(entry=>[...String(entry).matchAll(CITATION)].length))
        errors.push(`Coverage ${r.id}: confirmed but no evidence entry cites a file:line`);
      // noConstraint means "confirmed and deliberately unconstrained"; on an open domain it is a contradiction.
      if(r.noConstraint===true&&!['confirmed','not-applicable'].includes(r.status))errors.push(`Coverage ${r.id}: noConstraint is set while the domain is still ${r.status}; only a settled domain can declare it`);
    }
    for(const [id,domain] of ruleDomains) {
      const record=records.find(x=>x.id===domain);
      if(!record)continue;
      if(!Array.isArray(record.rules)||!record.rules.includes(id))errors.push(`Project rule ${id} declares domain ${domain} but that coverage record does not list it`);
    }
  });
  attempt('project checks',()=>projectChecks(root,errors,pending));
  const verification=attempt('verification',()=>readJson(root,'.ai/verification.json'));
  if(verification && (verification.schemaVersion!==1||!Array.isArray(verification.suites))) errors.push('Invalid verification schema');
  if(!verification?.suites?.length) pending.push('No executable verification suites configured');
  for(const suite of verification?.suites??[]) {
    if(!suite.discoveryEvidence?.trim()) pending.push(`Suite ${suite.id}: discovery evidence missing`);
  }
  const plan=attempt('verification plan',()=>verify(root));
  for(const suite of plan?.results??[])if(suite.spawnable===false)pending.push(`Suite ${suite.id}: ${(suite.problems??[]).join('; ')||'executable cannot be started on this platform'}`);
  // A completed test design is a claim like any other: it must cite evidence that resolves.
  attempt('test design',()=>{
    const abs=safe(root,'.ai/test-design.md');
    if(!fs.existsSync(abs)||!fs.statSync(abs).isFile())return;
    const text=fs.readFileSync(abs,'utf8');
    // Still pending: the skeleton is untouched, so there is nothing claimed yet.
    if(/Status:\s*\*{0,2}pending/i.test(text))return;
    for(const problem of citationProblems(root,text,'.ai/test-design.md'))errors.push(problem);
    if(![...text.matchAll(CITATION)].length)errors.push('Test design declares completion without a single file:line citation');
  });
  attempt('exceptions',()=>exceptions(root));
  // Gate policy is a decision the team still owes while a gate is pending; a confirmed one is reported
  // so reviewers can see which convention the hooks actually enforce.
  attempt('gate policy',()=>{
    // A declared migration path is where migrations will live; an existing project may not have
    // created it yet, so absence is fine while a file sitting where a directory belongs is not.
    const m=migrationPolicy(root);
    for(const p of m.paths)attempt(`migration path ${p}`,()=>{const abs=safe(root,p);if(fs.existsSync(abs)&&!fs.statSync(abs).isDirectory())throw Error('exists but is not a directory');});
    // A path that does not exist means the migration gate compares nothing and reports success. That is
    // honest only if there are no migrations at all. When the repository does hold a migration directory
    // the configuration is simply wrong, and saying so is the difference between a gate and a green light.
    if(m.paths.length&&m.paths.every(p=>!fs.existsSync(path.join(root,p)))) {
      const found=migrationCandidates(root);
      if(found.length)pending.push(`No configured migration path exists (${m.paths.join(', ')}), and ${found.join(', ')} look like migration directories: the migration gate is currently comparing nothing. Set migrations.paths in .ai/gates/config.json`);
    }
    const c=commitPolicy(root);
    if(c.status==='pending')pending.push('Commit message convention: confirm or disable it in .ai/gates/config.json; while pending the commit-msg hook reports but does not block');
    else if(c.status==='missing')pending.push('Commit message convention missing in .ai/gates/config.json');
  });
  attempt('field registry',()=>{
    const p=path.join(root,'.ai/field-registry.json');
    if(!fs.existsSync(p))return;
    const cfg=readJson(root,'.ai/field-registry.json');
    if(cfg.schemaVersion!==1||!Array.isArray(cfg.concepts))throw Error('Invalid field registry schema');
    if(cfg.status==='confirmed'){
      const targets=['.',...((registry.workspaceRepos??[]).map(r=>r.path))];
      const fr=reviewFields(root,[...new Set(targets)],{executeSuite:false});
      errors.push(...fr.errors.map(e=>`Field registry: ${e}`));
      pending.push(...fr.warnings.map(w=>`Field registry: ${w}`));
    }
  });
  attempt('contract review',()=>{
    const p=path.join(root,'.ai/contract-review.json');
    if(!fs.existsSync(p))return;
    const cfg=readJson(root,'.ai/contract-review.json');
    if(cfg.schemaVersion!==1||!Array.isArray(cfg.contracts))throw Error('Invalid contract review schema');
    if(cfg.status==='confirmed'){
      const targets=['.',...((registry.workspaceRepos??[]).map(r=>r.path))];
      const cr=reviewContracts(root,[...new Set(targets)],{executeSuite:false});
      errors.push(...cr.errors.map(e=>`Contract review: ${e}`));
    }
  });
  // The gate's own code, compared with the hashes recorded when the project was generated. This is the
  // code that enforces everything else, so customising it is allowed only in the open: a file that
  // differs from its baseline is listed, and whoever reads the report knows the gate is not the
  // generated one. Policy files are not compared here. They are the project's to fill in, and they
  // are validated field by field instead; an exception list is the project's to grow, and every entry
  // a change adds is reported by the push gate.
  const tampered=attempt('gate integrity',()=>{
    let provenance;
    try { provenance=readJson(root,'.ai/provenance.json'); } catch { return []; }
    const isCode=p=>/^\.ai\/(?:tools|hooks|ci)\//.test(p);
    return Object.keys(provenance.files??{}).filter(p=>isCode(p)&&fs.existsSync(safe(root,p))).filter(p=>hash(fs.readFileSync(safe(root,p,'file')))!==provenance.files[p]);
  })??[];
  if(tampered.length)pending.push(`Gate code differs from the generated baseline: ${tampered.join(', ')}. Customising the gate's own code is allowed only as a deliberate, reviewed change`);
  // .ai/upgrade/ holds recovery copies written by an upgrade, not project documentation: their relative
  // links belong to the location they came from, so checking them here would report false breakage.
  const docs=(attempt('document discovery',()=>walk(root,'.ai',['.md']))??[]).filter(p=>!p.startsWith('.ai/upgrade/'));
  for(const p of [...docs,...(registry.clients??[]).map(c=>c.path)]) attempt(p,()=>{
    const text=fs.readFileSync(safe(root,p,'file'),'utf8');
    if(/REPLACE_ME/.test(text)) errors.push(`Unresolved placeholder: ${p}`);
    for(const match of links(text)) {
      const href=match[1];
      if(/^(?:https?:|mailto:|#)/.test(href)) continue;
      const decoded=decodeURIComponent(href.split('#')[0].replace(/^<|>$/g,''));
      const target=path.relative(root,path.resolve(root,path.dirname(p),decoded)).split(path.sep).join('/');
      // A link may point at a file or a directory; both are legitimate in a routing document.
      // A topic this project excluded on purpose is referenced, not broken: the file is absent because
      // the profile that owns it was not selected, and the registry already says so.
      const absentTopic=/^\.ai\/rules\/topics\/([a-z0-9-]+)\.md$/.exec(target);
      if(absentTopic&&(registry.capabilities??[]).some(c=>c.id===absentTopic[1]&&c.status==='not-applicable'))continue;
      attempt(`link ${p}`,()=>{ if(!fs.existsSync(safe(root,target)))throw Error(`Missing link target: ${target}`); });
    }
  });
  const adoption=attempt('project adoption policy',()=>policy(root));
  if(adoption){errors.push(...adoption.errors);pending.push(...adoption.pending);}
  const assessment=attempt('assessment',()=>fs.readFileSync(safe(root,'.ai/assessment.md','file'),'utf8'));
  if(assessment&&!assessment.includes('draft')&&pending.length) errors.push('Assessment claims completeness despite pending items');
  return {ok:errors.length===0&&(!ready||pending.length===0),mode:ready?'readiness':'asset-integrity',errors,pending,external,assets:assets.length,notice:'Structural checks do not establish implementation compliance or trusted approval. External adoptions (CI, client discovery) are listed separately and do not block readiness.'};
}
