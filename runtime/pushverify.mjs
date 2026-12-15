import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { git } from './lib.mjs';
import { verify, suiteMatchesRepo } from './verify.mjs';

// The push gate's behavioural layer. The static gates read commits; this one runs the project's own
// build and test suites, and it runs them against the commit that is being pushed, not against
// whatever happens to be in the working copy. An agent that commits and keeps editing, or that
// commits with --no-verify and fixes afterwards, is exactly the case this exists for.
export const DEFAULT_BUDGET=5*60*1000;
const NOTHING_CONFIGURED='No verification suites are configured in .ai/verification.json, so nothing was built or tested before this push';

export function verifyTips(root,repo,tips,{budgetMs,project,policy}) {
  const started=Date.now(), commits=[];
  for(const commit of tips) {
    const remaining=budgetMs-(Date.now()-started);
    const result=remaining>0
      ? verifyPush(root,repo,{tip:commit,budgetMs:remaining,project,policy})
      : {suites:0,ran:[],ok:false,blocking:true,notes:['The push verification budget expired; suites were not started']};
    commits.push({commit,...result});
  }
  return {
    mode:'verify',budgetMs,commits,durationMs:Date.now()-started,
    ok:commits.every(result=>result.ok),
    blocking:commits.some(result=>result.blocking),
    suites:commits.reduce((count,result)=>count+result.suites,0),
    ran:commits.flatMap(result=>result.ran.map(suite=>({...suite,commit:result.commit}))),
    notes:commits.flatMap(result=>result.notes.map(note=>tips.size>1?`${result.commit.slice(0,12)}: ${note}`:note))
  };
}

function suitesOf(dir) {
  try {
    const config=JSON.parse(fs.readFileSync(path.join(dir,'.ai/verification.json'),'utf8').replace(/^\uFEFF/,''));
    return Array.isArray(config?.suites)?config.suites:null;
  } catch { return null; }
}

function remapChildSuites(suites, relRepo) {
  const strip = p => (p === relRepo ? '.' : p.startsWith(`${relRepo}/`) ? p.slice(relRepo.length + 1) : p);
  return suites.filter(s => suiteMatchesRepo(s, relRepo)).map(s => ({
    ...s,
    cwd: strip(s.cwd),
    ...(Array.isArray(s.reports) ? { reports: s.reports.map(strip) } : {})
  }));
}

// A throwaway checkout of one commit, in the OS temp directory, outside the working copy.
function checkout(repo,sha) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ai-gate-push-'));
  fs.rmdirSync(dir);
  git(repo,['worktree','add','--detach','--quiet',dir,sha]);
  return dir;
}
function release(repo,dir) {
  // `worktree remove` can fail while the checkout is still being released (Windows file locks); the
  // directory is gone either way, so what must not survive is Git's record of it.
  git(repo,['worktree','remove','--force',dir],true);
  git(repo,['worktree','prune']);
  fs.rmSync(dir,{recursive:true,force:true});
}

// Static review is done; this is what the change *does*. The verdict is merged into the push report.
// It never turns a failure into a pass, and it says plainly when nothing ran.
//   push.requireSuites === true : no suites at all is a blocked push
//   otherwise                   : no suites is reported, and the push is not stopped
// When the project states nothing, a project generated with a layout for suites is held to it and an
// existing one is not: the first was given the place to put tests, the second may not have any yet.
export function verifyPush(root,repo,{ tip, budgetMs=DEFAULT_BUDGET, project=null, policy=null }={}) {
  const started=Date.now();
  const verdict={ mode:'verify', suites:0, budgetMs, ran:[], durationMs:0, ok:true, blocking:false, notes:[] };
  // The configuration travels with the commit: the suites that run are the ones the pushed revision
  // declares, not the ones lying around in the working copy. For a workspace child repository that
  // relies on the workspace verification manifest, match workspace suites scoped to that child.
  let dir;
  try { dir=checkout(repo,tip); }
  catch(e) {
    verdict.ok=false;verdict.blocking=true;
    verdict.notes.push(`A clean checkout of ${tip.slice(0,12)} could not be created, so nothing was built or tested: ${e.message}`);
    return verdict;
  }
  try {
    const relRepo=path.relative(root,repo).split(path.sep).join('/')||'.';
    let suites=suitesOf(dir);
    let configOverride=null;
    if(!suites?.length&&relRepo!=='.') {
      const wsSuites=suitesOf(root);
      if(wsSuites?.length) {
        const mapped=remapChildSuites(wsSuites,relRepo);
        if(mapped.length) {
          suites=mapped;
          configOverride={schemaVersion:1,suites:mapped};
        }
      }
    }
    verdict.suites=suites?suites.length:0;
    if(!suites?.length) {
      verdict.blocking=policy?.requireSuites??(project?.mode==='new');
      verdict.ok=!verdict.blocking;
      verdict.notes.push(NOTHING_CONFIGURED+(verdict.blocking?'. This project requires verification suites before a push: configure .ai/verification.json':''));
      return verdict;
    }
    const remaining=budgetMs-(Date.now()-started);
    if(remaining<=0) {
      verdict.ok=false;verdict.blocking=true;
      verdict.notes.push('The push verification budget expired before starting the suites');
      return verdict;
    }
    const run=verify(dir,{run:true,budgetMs:remaining,configOverride,exceptionsRoot:configOverride?root:dir});
    verdict.ran=run.results.map(r=>({id:r.id,kind:r.kind,status:r.status,tests:r.tests,executed:r.executed,failures:r.failures,skips:r.skips,approvedSkips:r.approvedSkips,missing:r.missing,problems:r.problems}));
    verdict.durationMs=run.durationMs;
    verdict.ok=run.ok;
    if(!run.ok)verdict.notes.push('A build or test suite did not pass on the pushed commit');
  } finally {
    release(repo,dir);
  }
  return verdict;
}
