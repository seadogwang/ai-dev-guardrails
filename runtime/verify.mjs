import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readJson,safe,walk,hash,revision,exceptions,approved } from './lib.mjs';

const unescape=s=>s.replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
// Resolve a bare command through PATH; a batch wrapper on Windows cannot be spawned without cmd.exe.
export function resolveExecutable(executable) {
  if (path.isAbsolute(executable) || /[\\/]/.test(executable)) return fs.existsSync(executable) ? executable : null;
  const finder = process.platform === 'win32' ? 'where' : 'which';
  const found = spawnSync(finder, [executable], { encoding: 'utf8', windowsHide: true });
  if (found.error || found.status !== 0) return null;
  const all = found.stdout.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  if (!all.length) return null;
  if (process.platform !== 'win32') return all[0];
  // `where` lists the extension-less Git-Bash script next to mvn.cmd; a shell script is not spawnable
  // without a shell, so prefer the Windows executable wrappers by extension.
  const rank = p => {
    const ext = path.extname(p).toLowerCase();
    return ext === '.exe' ? 0 : ext === '.cmd' ? 1 : ext === '.bat' ? 2 : ext === '.com' ? 3 : 9;
  };
  return [...all].sort((a, b) => rank(a) - rank(b))[0];
}
// Batch wrappers go through cmd.exe, so anything cmd would expand or interpret is refused (fail closed).
const UNSAFE_ARG = /[&|<>^"%\r\n]/;
export function launcherFor(resolved) {
  if (!resolved) return 'missing';
  return /\.(?:cmd|bat)$/i.test(resolved) ? 'batch' : 'native';
}
function attr(s,key){return unescape(new RegExp(`\\b${key}=["']([^"']*)["']`).exec(s)?.[1]??'');}
export function junit(xml) {
  // Conservative testcase-based XML subset. Unsupported/malformed input fails closed.
  if(!/<testsuites?\b/.test(xml)||/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Unsupported JUnit report');
  const cases=[],stack=[];let roots=0,last=0,unnamed=0;
  const close=()=>{
    const node=stack.pop();
    if(node.tag==='testsuite'||node.tag==='testsuites') {
      const children=cases.slice(node.offset);
      for(const [key,count] of [['tests',children.length],['failures',children.filter(c=>c.failure).length],['errors',children.filter(c=>c.error).length],['skipped',children.filter(c=>c.skipped).length]]) {
        const declared=attr(node.attrs,key);
        if(declared&&(!/^\d+$/.test(declared)||Number(declared)!==count))throw Error('Suite failure or count mismatch');
      }
    }
  };
  for(const match of xml.matchAll(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?xml[\s\S]*?\?>|<\/?[A-Za-z_][^>]*>/g)) {
    const token=match[0],gap=xml.slice(last,match.index);last=match.index+token.length;
    if((!stack.length&&gap.trim())||gap.includes('<'))throw Error('Malformed JUnit XML');
    if(token.startsWith('<!--')||token.startsWith('<?xml'))continue;
    if(token.startsWith('<![CDATA[')){if(!stack.length)throw Error('Malformed CDATA');continue;}
    const m=/^<(\/)?([A-Za-z_][\w:.-]*)([\s\S]*?)(\/?)>$/.exec(token);
    if(!m)throw Error('Malformed JUnit tag');
    const [,closing,tag,attrs,selfClosing]=m;
    if(closing){if(!stack.length||stack.at(-1).tag!==tag)throw Error('Unbalanced JUnit XML');close();continue;}
    if(!stack.length){if(!['testsuite','testsuites'].includes(tag)||roots++)throw Error('Unsupported JUnit root');}
    const node={tag,attrs,offset:cases.length};
    if(tag==='testcase'){
      if(stack.some(n=>n.tag==='testcase'))throw Error('Invalid testcase');
      // Surefire emits name="" when the class itself fails to initialise; keep and count it.
      const name=attr(attrs,'name')||`(unnamed-${++unnamed})`;
      node.test={id:`${attr(attrs,'classname')}#${name}`,failed:false,failure:false,error:false,skipped:false};cases.push(node.test);
    }
    if(['failure','error','skipped'].includes(tag)){
      const parent=stack.findLast(n=>n.test)?.test;
      if(!parent)throw Error('Unattributed suite error');
      if(tag==='skipped')parent.skipped=true;else{parent.failed=true;parent[tag]=true;}
    }
    stack.push(node);if(selfClosing)close();
  }
  if(stack.length||!roots||xml.slice(last).trim())throw Error('Incomplete JUnit XML');
  return cases;
}
// budgetMs caps the total wall-clock time of an execution. Each suite gets what is left, so one slow
// suite cannot push the others past the caller's limit; a suite that does not fit is reported as
// skipped for budget and fails the run, because an unrun suite is not a passed one.
export function suiteMatchesRepo(suite, repoFilter) {
  if (!repoFilter || repoFilter === '.') return !repoFilter || (suite.repo ?? (suite.cwd === '.' ? '.' : null)) === '.';
  if (suite.repo) return suite.repo === repoFilter;
  return suite.cwd === repoFilter || suite.cwd.startsWith(`${repoFilter}/`);
}
export function verify(root,{run=false,suite:id,inventory=false,budgetMs,repo:repoFilter,configOverride=null,exceptionsRoot=null}={}) {
  const config=configOverride??readJson(root,'.ai/verification.json');
  if(config.schemaVersion!==1||!Array.isArray(config.suites))throw Error('Invalid verification configuration');
  if(new Set(config.suites.map(s=>s.id)).size!==config.suites.length)throw Error('Duplicate suite IDs');
  if(budgetMs!==undefined&&(!Number.isSafeInteger(budgetMs)||budgetMs<=0))throw Error('Invalid time budget');
  let selected=id?config.suites.filter(s=>s.id===id):config.suites;
  if(repoFilter)selected=selected.filter(s=>suiteMatchesRepo(s,repoFilter));
  if(id&&!selected.length)throw Error('Unknown suite');
  const meta={...revision(root),startedAt:new Date().toISOString()};
  const list=exceptions(exceptionsRoot??root),results=[],openedAt=Date.now();
  for(const s of selected) {
    if(!s.id||!['test','build'].includes(s.kind)||typeof s.executable!=='string'||!s.executable||/[\r\n\0]/.test(s.executable)||!Array.isArray(s.args)||s.args.some(a=>typeof a!=='string'||a.includes('\0'))||(s.timeoutMs!==undefined&&(!Number.isSafeInteger(s.timeoutMs)||s.timeoutMs<=0)))throw Error('Invalid suite command; executable and argv required');
    const cwd=safe(root,s.cwd,'dir');
    if(s.kind==='test'&&(!Array.isArray(s.reports)||!s.reports.length||!s.discoveryEvidence?.trim()||!Array.isArray(s.expectedCases)))throw Error('Test suite needs JUnit report directories, expectedCases and discovery evidence');
    for(const p of s.reports??[])safe(root,p);
    const resolvedExe=resolveExecutable(s.executable),launcher=launcherFor(resolvedExe);
    const unsafeArgs=launcher==='batch'?s.args.filter(a=>UNSAFE_ARG.test(a)):[];
    const blocked=launcher==='missing'
      ? [`Executable not found on PATH: ${s.executable}`]
      : launcher==='batch'&&process.platform!=='win32'
        ? [`Batch wrapper cannot run on ${process.platform}: ${resolvedExe}`]
        : unsafeArgs.length
          ? [`Argument contains characters a batch wrapper would interpret: ${unsafeArgs[0]}`]
          : [];
    const planned={id:s.id,kind:s.kind,repo:s.repo??(s.cwd==='.'?'.':s.cwd.split('/')[0]),cwd:s.cwd,executable:s.executable,resolved:resolvedExe,launcher,args:s.args};
    if(!run){results.push({...planned,status:'planned',spawnable:blocked.length===0,problems:blocked});continue;}
    const failed=problems=>({id:s.id,kind:s.kind,repo:planned.repo,cwd:s.cwd,executable:s.executable,resolved:resolvedExe,launcher,spawnable:true,args:s.args,status:'failed',exitCode:null,reports:[],tests:0,executed:0,failures:0,skips:0,approvedSkips:0,missing:[],problems});
    if(blocked.length){results.push(failed(blocked));continue;}
    // What is left of the caller's budget after the suites that already ran.
    const left=budgetMs===undefined?undefined:budgetMs-(Date.now()-openedAt);
    if(left!==undefined&&left<=0){results.push(failed([`Time budget of ${budgetMs} ms is exhausted; this suite was not started`]));continue;}
    const start=Date.now();
    // Native executables run with shell:false. A reviewed batch wrapper (.cmd/.bat on Windows) is the one
    // case that must go through cmd.exe; arguments are rejected above if cmd would interpret them.
    // Subprocess output is never captured: it can be very large on failure and may contain credentials.
    // Only the exit status matters here; evidence comes from the report files.
    const spawnOpts={cwd,timeout:Math.min(s.timeoutMs??600000,left??Infinity),windowsHide:true,stdio:'ignore'};
    const r=launcher==='batch'
      ? spawnSync(`"${resolvedExe}" ${s.args.map(a=>`"${a}"`).join(' ')}`,{...spawnOpts,shell:true})
      : spawnSync(resolvedExe,s.args,{...spawnOpts,shell:false});
    const result={id:s.id,kind:s.kind,repo:planned.repo,cwd:s.cwd,executable:s.executable,resolved:resolvedExe,launcher,spawnable:true,args:s.args,status:'failed',exitCode:r.status,startedAt:new Date(start).toISOString(),finishedAt:new Date().toISOString(),reports:[],tests:0,executed:0,failures:0,skips:0,approvedSkips:0,missing:[],problems:[]};
    // Do not echo subprocess output: it can contain credentials. Read local reports and diagnostics privately.
    if(r.error?.code==='ETIMEDOUT'||r.signal==='SIGTERM')result.problems.push(`Suite exceeded its time limit of ${spawnOpts.timeout} ms and was stopped; output was not captured`);
    else if(r.error||r.status!==0)result.problems.push('Command exited non-zero or timed out; output was not captured');
    if(s.kind==='test') {
      const cases=[];
      for(const dir of s.reports) {
        let files;
        // A missing directory fails the suite; an unreadable single report does not hide the others.
        try { files=walk(root,dir,['.xml']); } catch { result.problems.push(`Missing or unsupported report directory: ${dir}`); continue; }
        if(!files.length)result.problems.push(`No XML reports: ${dir}`);
        for(const p of files) {
          try {
            const resolved=safe(root,p,'file'),stat=fs.statSync(resolved);
            if(stat.mtimeMs<start){result.problems.push(`Stale report: ${p}`);continue;}
            const text=fs.readFileSync(resolved,'utf8');
            cases.push(...junit(text));
            result.reports.push({path:p,sha256:hash(text)});
          }catch{result.problems.push(`Unparseable report: ${p}`);}
        }
      }
      const ids=new Set();
      for(const c of cases){if(ids.has(c.id))result.problems.push(`Duplicate testcase: ${c.id}`);ids.add(c.id);if(c.failed)result.failures++;if(c.skipped){result.skips++;if(approved(list,'TEST-SKIP',`${s.id}:${c.id}`,hash(`${s.id}:${c.id}`)))result.approvedSkips++;}}
      result.tests=cases.length;
      result.executed=cases.length-result.skips;
      result.observedIds=[...ids].sort();
      result.missing=s.expectedCases.filter(c=>!ids.has(c));
      if(!result.executed||result.failures||result.skips>result.approvedSkips||result.missing.length)result.problems.push('Zero executed tests, failed tests, unapproved skips or missing expected cases');
    }
    if(!result.problems.length)result.status='passed';
    results.push(result);
  }
  // An inventory may only be written from a real execution, and it reports the diff so the baseline
  // change is reviewable instead of silently absorbing a deleted test.
  let inventoryReport=null;
  if(inventory){
    if(!run)throw Error('Inventory requires --run: a case baseline may only be written from a real execution');
    const changes=[];
    for(const result of results) {
      if(!Array.isArray(result.observedIds))continue;
      const suiteConfig=config.suites.find(s=>s.id===result.id);
      const before=Array.isArray(suiteConfig.expectedCases)?[...suiteConfig.expectedCases]:[];
      const after=result.observedIds;
      if(!after.length){result.problems.push('Inventory not written: the run observed no cases');continue;}
      const beforeSet=new Set(before),afterSet=new Set(after);
      const added=after.filter(x=>!beforeSet.has(x)),removed=before.filter(x=>!afterSet.has(x));
      suiteConfig.expectedCases=after;
      changes.push({id:result.id,before:before.length,after:after.length,addedCount:added.length,removedCount:removed.length,added:added.slice(0,20),removed:removed.slice(0,20)});
    }
    if(changes.length)fs.writeFileSync(safe(root,'.ai/verification.json','file'),JSON.stringify(config,null,2)+'\n');
    inventoryReport=changes;
  }
  for(const result of results)delete result.observedIds;
  const byRepository={};
  for(const r of results){
    const key=r.repo??'.';
    if(!byRepository[key])byRepository[key]={suites:0,passed:0,failed:0};
    byRepository[key].suites++;
    if(r.status==='passed')byRepository[key].passed++;
    else if(r.status==='failed')byRepository[key].failed++;
  }
  return {ok:run&&results.length>0&&results.every(r=>r.status==='passed'),mode:run?'execution':'plan',...meta,finishedAt:new Date().toISOString(),budgetMs:budgetMs??null,durationMs:Date.now()-openedAt,results,byRepository,inventory:inventoryReport,notice:'No suites or plan-only mode is unverified. Build success is not test acceptance. Reports do not prove independent approval.'};
}
