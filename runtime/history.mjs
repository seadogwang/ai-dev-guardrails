import { git,readJson,hash } from './lib.mjs';

// Commit-range queries and the commit message policy, shared by the push gate, the server-side gate
// and the delivery receipt so that all three judge a change the same way.
const SHA=/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
const lines=text=>text.split('\n').map(s=>s.trim()).filter(Boolean);
const invalid=()=>Error('Invalid commit message policy in .ai/gates/config.json');

export function resolveCommit(repo,value) {
  if(typeof value!=='string'||!value||value.startsWith('-'))return null;
  const out=git(repo,['rev-parse','--verify','--quiet',`${value}^{commit}`],true)?.trim();
  return SHA.test(out??'')?out:null;
}
// The branch merge requests target: origin/HEAD when Git knows it, otherwise the common names.
// Local heads are the last resort: they are right for a repository without a remote and wrong as
// soon as one exists, which is why callers must not narrow a range to the fork point of the branch
// being pushed.
export function defaultBranch(repo,remote='origin') {
  const symbolic=git(repo,['symbolic-ref','--quiet',`refs/remotes/${remote}/HEAD`],true)?.trim();
  for(const ref of [symbolic,`refs/remotes/${remote}/main`,`refs/remotes/${remote}/master`,`refs/remotes/${remote}/develop`,'refs/heads/main','refs/heads/master'])
    if(ref&&resolveCommit(repo,ref))return ref;
  return null;
}
export function mergeBase(repo,a,b) {
  const out=git(repo,['merge-base',a,b],true)?.trim();
  return SHA.test(out??'')?out:null;
}
// A null base means everything reachable from the head: a first push or an orphan branch.
export function outgoing(repo,base,head) {
  const range=base?`${base}..${head}`:head;
  return {
    range,
    commits:lines(git(repo,['rev-list','--reverse',range])),
    merges:new Set(lines(git(repo,['rev-list','--merges','--reverse',range]))),
    // Every file any commit in the range touched, so a project check can scope itself to the change.
    touched:[...new Set(git(repo,['log','--format=','--name-only','--diff-filter=ACMR','--no-renames','-m','-z',range]).split('\0').filter(Boolean))]
  };
}

// The convention is the team's to state. The template proposes Conventional Commits and leaves the
// policy pending: nothing is enforced, and readiness stays open, until the team confirms or disables it.
export function commitPolicy(root,policyDir='.ai') {
  let config;
  try { config=readJson(root,`${policyDir}/gates/config.json`); } catch(e) { if(e.code==='ENOENT')return { status:'missing' }; throw e; }
  const c=config.commitMessage;
  if(c===undefined)return { status:'missing' };
  if(config.schemaVersion!==1||!c||!['pending','confirmed','disabled'].includes(c.status)||!Array.isArray(c.types)||!c.types.length||c.types.some(t=>typeof t!=='string'||!/^[a-z][a-z0-9-]*$/.test(t))||!Number.isSafeInteger(c.subjectMaxLength)||c.subjectMaxLength<=0||!Array.isArray(c.ignore))throw invalid();
  const pattern=p=>{if(typeof p!=='string')throw invalid();try{return new RegExp(p);}catch{throw invalid();}};
  return {
    status:c.status,types:c.types,subjectMaxLength:c.subjectMaxLength,
    ticket:c.ticket===undefined||c.ticket===null?null:pattern(c.ticket),
    // Merge, revert and autosquash commits are written by Git, not by the author.
    ignore:[/^(?:Merge |Revert |Auto-merged |fixup! |squash! |amend! )/,...c.ignore.map(pattern)]
  };
}
export function messageFinding(commit,subject,policy) {
  if(!policy||policy.status!=='confirmed')return null;
  const line=String(subject).split(/\r?\n/)[0].trim();
  // Git aborts an empty message itself; there is nothing here to judge.
  if(!line||policy.ignore.some(re=>re.test(line)))return null;
  const m=/^([a-z][a-z0-9-]*)(\([^()\s]{1,60}\))?!?: (.*)$/.exec(line);
  const problems=[];
  if(!m)problems.push('the subject must follow <type>(<scope>): <summary>');
  else {
    if(!policy.types.includes(m[1]))problems.push(`unknown type "${m[1]}"; expected one of ${policy.types.join(', ')}`);
    if(!m[3].trim())problems.push('the summary is empty');
  }
  if(line.length>policy.subjectMaxLength)problems.push(`the subject is ${line.length} characters; the limit is ${policy.subjectMaxLength}`);
  if(policy.ticket&&!policy.ticket.test(line))problems.push('the subject does not reference a ticket');
  if(!problems.length)return null;
  return { rule:'COMMIT-MESSAGE', severity:'blocking', commit, subject:line, file:null, line:0, message:problems.join('; '), fingerprint:hash(`COMMIT-MESSAGE\0${commit}\0${line}`), status:'candidate' };
}
export function messageFindings(repo,range,policy) {
  if(!policy||policy.status!=='confirmed')return [];
  return git(repo,['log','--no-merges','-z','--format=%H%n%s',range]).split('\0').filter(Boolean).map(record=>{
    const cut=record.indexOf('\n');
    return messageFinding(record.slice(0,cut),record.slice(cut+1),policy);
  }).filter(Boolean);
}
