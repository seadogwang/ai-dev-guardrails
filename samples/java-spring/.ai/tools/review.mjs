import { git,exceptions,waive,parseJson,hash } from './lib.mjs';
import { scan,decorate,gateSelfChange } from './scan.mjs';
import { projectChecks } from './check.mjs';
import { migrations,migrationPolicy } from './migrations.mjs';
import { outgoing,messageFindings,commitPolicy } from './history.mjs';

const EXCEPTIONS='.ai/gates/exceptions.json';
const blob=(repo,revision,file)=>git(repo,['show',`${revision}:${file}`],true);

// Exception entries this change adds, judged by comparing the file at both ends of the range. An
// exception is a human decision; one that appears in the same change it excuses is worth a line of
// its own in the report, whether or not it was legitimate.
function addedExceptions(repo,base,tip) {
  const read=revision=>{
    const text=revision?blob(repo,revision,EXCEPTIONS):null;
    if(text===null)return new Map();
    try {
      const data=parseJson(text);
      return new Map((Array.isArray(data.exceptions)?data.exceptions:[]).map(e=>[e.fingerprint,e]));
    } catch { return new Map(); }
  };
  const before=read(base),after=read(tip),added=[];
  for(const [fingerprint,entry] of after)if(!before.has(fingerprint))added.push({ rule:'EXCEPTION-ADDED', severity:'review', file:EXCEPTIONS, line:0, subject:undefined,
    message:`This change adds an exception for ${entry.rule} on ${entry.object}${entry.approvedBy?`, approved by ${entry.approvedBy}`:''}`,
    fingerprint:hash(`EXCEPTION-ADDED\0${fingerprint}`), status:'candidate' });
  return added;
}

// One change, from a base to a tip, judged the way every gate judges it: each commit's own additions,
// the commit subjects, the migration tree and the project checks scoped to the touched files. The push
// gate, the server-side gate and the delivery receipt all call this, so they cannot drift apart.
export function reviewRange(root,repo,base,tip,{policyDir='.ai'}={}) {
  const out=outgoing(repo,base,tip),list=exceptions(root,policyDir),errors=[],pending=[];
  const reports=out.commits.map(commit=>{
    const r=scan(root,{commit,strict:true,repo,policyDir});
    return {commit,ok:r.ok,scanned:r.scanned,count:r.findings.length,findings:decorate(r.findings),skipped:r.skipped};
  });
  // Every commit in the range is judged on its own: a gate edit folded into a business change is
  // hidden exactly as well when the range is long.
  const gateChanges=out.commits.flatMap(commit=>{
    const files=git(repo,['diff-tree','--no-commit-id','--name-only','-r','--no-renames',commit]).split('\n').map(s=>s.trim()).filter(Boolean);
    const finding=gateSelfChange(files);
    return finding?[{...finding,commit,file:undefined,subject:commit.slice(0,12)}]:[];
  });
  const messages=decorate(waive(list,messageFindings(repo,out.range,commitPolicy(root,policyDir))));
  const tree=decorate(waive(list,migrations(repo,{candidate:tip,target:base,policy:migrationPolicy(root,policyDir)}).findings));
  const exceptionsAdded=decorate(addedExceptions(repo,base,tip));
  try { projectChecks(root,errors,pending,{files:out.touched,policyDir,sourceRoot:repo}); }
  catch(e) { errors.push(`Project checks failed: ${e.message}`); }
  return { base,commits:out.commits.length,mergeCommits:out.merges.size,touched:out.touched.length,reports,messages,migrations:tree,gateChanges,exceptionsAdded,checks:{errors,pending},
    ok:reports.every(r=>r.ok)&&!messages.some(f=>f.status==='candidate')&&!tree.some(f=>f.status==='candidate')&&!gateChanges.length&&!errors.length };
}
