import fs from 'node:fs';
import path from 'node:path';
import { git,safe,readJson,repository,hash,parseJson } from './lib.mjs';
import { verify } from './verify.mjs';
import { resolveCommit,mergeBase,defaultBranch } from './history.mjs';
import { reviewRange } from './review.mjs';

const SHA=/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;

// A receipt turns "the gates were run" from a claim into something a merge step can check. It is
// written only after every gate passed, at one exact commit, and it carries that commit's SHA.
// It is local evidence, not a trust boundary: whoever can write the file can forge it. The
// server-side gate exists for that. The receipt answers one question: did this head actually go
// through the gates, with real test results, before anyone asked to merge it?
export function ship(root,{ base=null, verifyReceipt=null, head=null }={}) {
  if(!repository(root))throw Error('Target must be its own Git repository root');
  const checked=head?resolveCommit(root,head):resolveCommit(root,'HEAD');
  const problems=[],summary=[];
  if(verifyReceipt) {
    if(!checked)return { ok:false, mode:'verify', head:null, problems:['Cannot resolve the head revision to verify'], notice:'No receipt was written.' };
    let receipt;
    try { receipt=parseJson(fs.readFileSync(path.resolve(root,verifyReceipt),'utf8')); }
    catch { return { ok:false, mode:'verify', head:checked, problems:['The receipt file cannot be read'], notice:'No receipt was written.' }; }
    const valid=receipt&&typeof receipt==='object'&&receipt.schemaVersion===1&&typeof receipt.head==='string'&&SHA.test(receipt.head)&&receipt.results&&typeof receipt.results==='object';
    if(!valid)problems.push('The file is not a receipt this tool wrote');
    else {
      // The digest makes a hand-edited receipt detectable; it is not a signature.
      if(receipt.digest!==hash(JSON.stringify(receipt.results)))problems.push('The receipt content does not match its digest');
      if(receipt.head!==checked)problems.push(`The receipt is for ${receipt.head.slice(0,12)} but the checked head is ${checked.slice(0,12)}`);
    }
    return { ok:!problems.length, mode:'verify', head:checked, receipt:valid?{ head:receipt.head, base:receipt.base??null, generatedAt:receipt.generatedAt??null, templateVersion:receipt.templateVersion??null }:null, problems, notice:'A receipt records what ran at one commit on one machine. It cannot prove who ran it, and it is no substitute for the server-side gate.' };
  }
  if(!checked)throw Error('Cannot resolve HEAD: nothing has been committed');
  // A receipt describes one commit, so uncommitted work is committed or removed first. Receipt files
  // themselves are local output and do not count.
  const dirty=lines(git(root,['status','--porcelain'])).filter(l=>!(l.startsWith('??')&&l.slice(3).replace(/^"|"$/g,'').startsWith('.ai/reports/')));
  if(dirty.length)problems.push(`The working tree has ${dirty.length} uncommitted change(s); a receipt is bound to a commit`);
  // Without an explicit base the change is what this branch holds beyond the default branch. On the
  // default branch itself, or in a repository that has none, the receipt covers the tip commit alone.
  let fork=base?resolveCommit(root,base):null;
  if(base&&!fork)throw Error(`Cannot resolve the base revision ${base}`);
  if(fork===null) {
    const d=defaultBranch(root),tip=d?resolveCommit(root,d):null;
    fork=tip&&tip!==checked?mergeBase(root,tip,checked):null;
    if(fork===null||fork===checked)fork=resolveCommit(root,`${checked}^`);
  }
  const review=reviewRange(root,root,fork,checked),run=verify(root,{run:true});
  if(!review.ok){problems.push('A local gate did not pass');summary.push(...review.gateChanges.map(f=>`${f.rule} ${f.subject} — ${f.message}`),...review.reports.flatMap(r=>r.findings.map(f=>`${f.rule} ${f.file}:${f.line} — ${f.message}`)),...review.messages.map(f=>`${f.rule} ${f.commit.slice(0,12)} — ${f.message}`),...review.migrations.map(f=>`${f.rule} ${f.file} — ${f.message}`),...review.checks.errors.map(e=>`PROJECT-CHECK ${e}`));}
  if(!run.results.length)problems.push('No executable verification suites are configured: a receipt requires real test evidence');
  else if(!run.ok){problems.push('Verification did not pass');summary.push(...run.results.flatMap(r=>r.problems.map(p=>`VERIFY ${r.id}: ${p}`)));}
  // An exception added by this change travels into the receipt: whoever reads it sees the waivers it rests on.
  summary.push(...review.exceptionsAdded.map(f=>`${f.rule} — ${f.message}`));
  const results={
    review:{ ok:review.ok, base:fork, commits:review.commits, mergeCommits:review.mergeCommits, touched:review.touched,
      findings:[...review.gateChanges.map(({rule,subject,message,status})=>({rule,commit:subject,message,status})),...review.reports.flatMap(r=>r.findings),...review.messages,...review.migrations].map(({rule,file,commit,line,message,status})=>({rule,file,commit,line,message,status})),
      exceptionsAdded:review.exceptionsAdded.map(({message})=>message), checks:review.checks },
    verify:{ ok:run.ok, startedAt:run.startedAt, finishedAt:new Date().toISOString(), suites:run.results.map(r=>({id:r.id,status:r.status,exitCode:r.exitCode,tests:r.tests,executed:r.executed,failures:r.failures,skips:r.skips,approvedSkips:r.approvedSkips,missing:r.missing,reports:r.reports,problems:r.problems})) }
  };
  if(problems.length)return { ok:false, mode:'run', head:checked, base:fork, receipt:null, problems, summary, notice:'No receipt was written.' };
  let templateVersion=null;
  try { templateVersion=readJson(root,'.ai/registry.json').templateVersion??null; } catch {}
  const receipt={ schemaVersion:1, template:'project-ai-scaffold', templateVersion, head:checked, tree:git(root,['rev-parse',`${checked}^{tree}`]).trim(), branch:git(root,['rev-parse','--abbrev-ref','HEAD'],true)?.trim()??null, base:fork, generatedAt:new Date().toISOString(), results, digest:hash(JSON.stringify(results)) };
  fs.mkdirSync(path.join(root,'.ai/reports'),{recursive:true });
  const file=path.join(safe(root,'.ai/reports','dir'),`ship-${checked.slice(0,12)}.json`);
  fs.writeFileSync(file,JSON.stringify(receipt,null,2)+'\n');
  return { ok:true, mode:'run', head:checked, base:fork, receipt:{ path:path.relative(root,file).split(path.sep).join('/'), digest:receipt.digest }, summary:[`Verified ${run.results.length} suite(s): ${run.results.map(r=>`${r.id} ${r.executed} executed, ${r.failures} failed`).join('; ')}`,`Reviewed ${review.commits} commit(s) from ${fork?fork.slice(0,12):'the root'}`], notice:'Receipt written. Before merging, verify it against the merge request head: the head in the receipt must be the head being merged.' };
}
const lines=text=>text.split('\n').map(s=>s.trim()).filter(Boolean);
