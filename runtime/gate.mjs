import fs from 'node:fs';
import path from 'node:path';
import { git,safe,repository,readJson,insideRoot,exceptions,waive } from './lib.mjs';
import { scan,summaryLine,decorate,gateSelfChange } from './scan.mjs';
import { projectChecks } from './check.mjs';
import { migrations,migrationPolicy } from './migrations.mjs';
import { reviewRange } from './review.mjs';
import { DEFAULT_BUDGET, verifyTips } from './pushverify.mjs';
import { resolveCommit,mergeBase,defaultBranch,messageFinding,commitPolicy } from './history.mjs';

const SHA=/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/,ZERO=/^0+$/;
const lines=text=>text.split('\n').map(s=>s.trim()).filter(Boolean);
// A child repository points at the workspace hook directory through a relative core.hooksPath.
function expectedHooks(root, repoAbs) {
  return path.relative(repoAbs, path.join(root, '.ai/hooks')).split(path.sep).join('/') || '.';
}
function repoState(root, repoAbs) {
  const expected = expectedHooks(root, repoAbs);
  const configured = git(repoAbs, ['config', '--local', '--get', 'core.hooksPath'], true)?.trim() ?? null;
  return { configured, expected, installed: configured === expected };
}
function target(root,repoArg) {
  const repo=repoArg?insideRoot(root,repoArg,'dir'):root;
  if(!repository(repo))throw Error('Target must be its own Git repository root; parent hooks will not be changed');
  return repo;
}
const where=(root,repo)=>path.relative(root,repo)||'.';
// Every finding leaves with its location, rule, fingerprint and advice; a blocked author never has to
// run a second command to learn what to fix.
const scanReport=r=>({ok:r.ok,scanned:r.scanned,count:r.findings.length,findings:decorate(r.findings),skipped:r.skipped});
const reportLines=(reports=[],findings=[],skipped=[])=>[
  ...reports.flatMap(r=>r.findings.map(summaryLine)),
  ...findings.map(summaryLine),
  ...skipped.map(s=>`NOT-SCANNED ${s.file} — ${s.reason}`)
];

export function gate(root, action, { write = false, input = '', repo: repoArg, message = '', base, head, remoteName = 'origin', policyDir = '.ai' } = {}) {
  // Commit-time gate: generic staged scan plus the project's own rules and the migration index.
  if (action === 'pre-commit') {
    const repo = target(root,repoArg);
    // Every staged path, removals included: a gate that is being deleted is a change to the gate too.
    const stagedAll = lines(git(repo, ['diff', '--cached', '--name-only', '--no-renames']));
    const staged = lines(git(repo, ['diff', '--cached', '--name-only', '--diff-filter=ACMR']));
    const empty = { ok: true, scanned: 0, count: 0, findings: [], skipped: [] };
    if (!stagedAll.length) return { ok: true, mode: 'pre-commit', repository: where(root,repo), staged: 0, scan: empty, migrations: [], checks: { errors: [], pending: [] }, summary: [], notice: 'Nothing staged; nothing to check.' };
    const errors = [], pending = [];
    // The gate cannot waive a change to itself: that rule is judged here, before any exception list is read.
    const selfChange = gateSelfChange(stagedAll);
    try { projectChecks(root, errors, pending, { files: staged, sourceRoot: repo }); }
    catch (e) { errors.push(`Project checks failed: ${e.message}`); }
    const report = scanReport(scan(root, { staged: true, strict: true, repo }));
    const tree = decorate(waive(exceptions(root), migrations(repo, { index: true, policy: migrationPolicy(root) }).findings));
    return {
      ok: !selfChange && report.ok && errors.length === 0 && !tree.some(f => f.status === 'candidate'),
      mode: 'pre-commit',
      repository: where(root,repo),
      staged: staged.length,
      scan: report,
      migrations: tree,
      checks: { errors, pending },
      gateChange: selfChange ? decorate([selfChange]) : [],
      summary: [...(selfChange ? [summaryLine(selfChange)] : []), ...reportLines([], report.findings, report.skipped), ...tree.map(summaryLine), ...errors.map(e => `PROJECT-CHECK ${e}`)],
      notice: 'Local checks are bypassable and cover only what they implement; they are not a merge gate.'
    };
  }
  // The message is judged before the commit exists, so a bad subject costs a rewrite, not a rebase.
  if (action === 'commit-msg') {
    const repo = target(root,repoArg);
    if (!message) throw Error('Usage: gate commit-msg [--repo DIR] <message-file>');
    const policy = commitPolicy(root), text = fs.readFileSync(path.resolve(repo, message), 'utf8');
    const subject = text.split(/\r?\n/).find(l => l.trim() && !l.trim().startsWith('#'))?.trim() ?? '';
    const findings = decorate([messageFinding('', subject, policy)].filter(Boolean));
    return { ok: !findings.length, mode: 'commit-msg', repository: where(root,repo), status: policy.status, subject, findings, summary: findings.map(summaryLine),
      notice: policy.status === 'confirmed' ? 'Subjects are judged by the convention the team confirmed in .ai/gates/config.json.' : 'The commit message convention is not enforced: commitMessage.status in .ai/gates/config.json is not confirmed.' };
  }
  if (action === 'pre-push') {
    const repo = target(root,repoArg), reviews = new Map(), tips = new Set();
    for (const line of input.trim().split(/\r?\n/).filter(Boolean)) {
      const parts = line.trim().split(/\s+/);
      if (parts.length !== 4) throw Error('Invalid pre-push input');
      const [, local, , remote] = parts;
      if (!SHA.test(local) || !SHA.test(remote)) throw Error('Invalid pre-push SHA');
      if (ZERO.test(local)) continue;
      // For a new remote branch the whole history is pushed. The range may only be narrowed to the
      // fork point from the default branch when the pushed branch is not that default branch itself:
      // otherwise the fork point is the head, the range is empty and nothing would be inspected.
      const fork = ZERO.test(remote) ? null : remote;
      const defaultTip = ZERO.test(remote) ? defaultBranch(repo, remoteName) : null, point = defaultTip ? resolveCommit(repo, defaultTip) : null;
      const forkPoint = fork ?? (point && point !== local ? mergeBase(repo, point, local) : null);
      const key = `${forkPoint}\0${local}`;
      if (!reviews.has(key)) reviews.set(key, reviewRange(root, repo, forkPoint, local));
      // One push may name several branches; each tip is verified as the commit it is.
      tips.add(local);
    }
    const all = [...reviews.values()], reports = all.flatMap(r => r.reports), messages = all.flatMap(r => r.messages), tree = all.flatMap(r => r.migrations);
    const errors = all.flatMap(r => r.checks.errors), pending = all.flatMap(r => r.checks.pending);
    const gateChanges = all.flatMap(r => r.gateChanges), exceptionsAdded = all.flatMap(r => r.exceptionsAdded);
    // Static review first: it is seconds, and there is no reason to spend minutes of test time on a
    // change that is already refused. Only a statically clean push reaches the behavioural layer.
    const staticOk = all.every(r => r.ok);
    const project = (()=>{try{return readJson(root,'.ai/project.json');}catch{return null;}})();
    const policy = (()=>{try{return readJson(root,'.ai/gates/config.json').push??{};}catch{return {};}})();
    const budgetMs = Number.isSafeInteger(policy.budgetMs)&&policy.budgetMs>0?policy.budgetMs:DEFAULT_BUDGET;
    // A deletion-only push moves no commits: there is nothing to build or test, and that is stated rather than left blank.
    const verification = !tips.size
      ? { mode:'verify', suites:0, ran:[], durationMs:0, ok:true, blocking:false, notes:['Nothing to verify: this push only deletes a remote branch'] }
      : !staticOk
        ? { mode:'verify', suites:0, ran:[], durationMs:0, ok:false, blocking:true, notes:['The build and test suites were not started: the static review already refused this push'] }
        : verifyTips(root,repo,tips,{budgetMs,project,policy});
    const dirty = !!git(repo,['status','--porcelain']).trim();
    return {
      ok: staticOk && verification.ok,
      mode: 'pre-push',
      repository: where(root,repo),
      reports,
      commits: { checked: all.reduce((n, r) => n + r.commits - r.mergeCommits, 0), enforced: commitPolicy(root).status === 'confirmed', findings: messages },
      migrations: tree,
      checks: { errors, pending },
      gateChanges,
      exceptionsAdded,
      verification,
      summary: [
        ...reportLines(reports, messages), ...tree.map(summaryLine),
        ...gateChanges.map(f=>summaryLine({...f,commit:undefined})), ...exceptionsAdded.map(summaryLine),
        ...errors.map(e => `PROJECT-CHECK ${e}`),
        ...(dirty?['WORKTREE-NOTE Project checks ran against the working copy, which has uncommitted changes; they describe that copy, not the commits being pushed']:[]),
        ...verification.notes.map(n=>`VERIFY ${n}`),
        ...verification.ran.filter(r=>r.status!=='passed').flatMap(r=>r.problems.map(p=>`VERIFY ${tips.size>1?r.commit.slice(0,12)+' ':''}${r.id}: ${p}`)),
        ...verification.ran.filter(r=>r.status==='passed').map(r=>`VERIFY ${tips.size>1?r.commit.slice(0,12)+' ':''}${r.id} passed: ${r.executed??'n/a'} executed, ${r.failures??0} failed`)
      ],
      notice: 'Project checks inspect the current workspace. Build and test suites run against clean checkouts of the pushed tips. Local checks are bypassable.'
    };
  }
  // The same judgement on the server, where a local --no-verify cannot reach it.
  if (action === 'ci') {
    const repo = target(root,repoArg), tip = resolveCommit(repo, head ?? 'HEAD');
    if (!tip) throw Error('Cannot resolve the head revision');
    if(policyDir!=='.ai'&&(tip!==resolveCommit(repo,'HEAD')||git(repo,['status','--porcelain','--untracked-files=no']).trim())) {
      throw Error('Standalone CI requires the requested head to be checked out with a clean index and tracked working tree');
    }
    // A zero base is Git saying "nothing existed before this push". A missing base is a misconfigured
    // job and must not quietly become a green pipeline.
    if (typeof base !== 'string' || !base.trim()) throw Error('A base revision is required: pass --base or set AI_GATE_BASE');
    let review, skipped = [];
    if (ZERO.test(base) && policyDir!=='.ai') {
      review=reviewRange(root,repo,null,tip,{policyDir});
    } else if (ZERO.test(base)) {
      skipped.push('First push of this branch: there is nothing to compare against, so change-scoped checks did not run');
      const policy = migrationPolicy(root);
      review = { base: null, commits: 0, mergeCommits: 0, reports: [], messages: [], gateChanges: [], exceptionsAdded: [], migrations: decorate(waive(exceptions(root), migrations(repo, { candidate: tip, policy }).findings)), checks: { errors: [], pending: [] }, ok: true };
    } else {
      const start = resolveCommit(repo, base);
      if (!start) throw Error(`Base revision ${base.slice(0, 40)} is not in this clone; fetch the full history (GIT_DEPTH: 0)`);
      review = reviewRange(root, repo, mergeBase(repo, start, tip) ?? start, tip,{policyDir});
    }
    return {
      ok: review.ok && !review.migrations.some(f => f.status === 'candidate'),
      mode: 'ci',
      repository: where(root,repo),
      head: tip,
      base: review.base ?? null,
      commits: { checked: review.commits - review.mergeCommits, enforced: commitPolicy(root,policyDir).status === 'confirmed', findings: review.messages },
      reports: review.reports,
      migrations: review.migrations,
      gateChanges: review.gateChanges,
      exceptionsAdded: review.exceptionsAdded,
      checks: review.checks,
      skipped,
      summary: [...reportLines(review.reports, review.messages), ...review.migrations.map(summaryLine), ...review.gateChanges.map(f=>summaryLine({...f,commit:undefined})), ...review.exceptionsAdded.map(summaryLine), ...review.checks.errors.map(e => `PROJECT-CHECK ${e}`)],
      notice: 'The local gates, run on the server at one revision. It proves what these tools implement; it is not business acceptance and replaces no review.'
    };
  }
  // Manual use, and the form a CI job can call when it does not run the whole gate.
  if (action === 'migrations') {
    const repo = target(root,repoArg), policy = migrationPolicy(root), staged = base === undefined;
    const tip = staged ? null : resolveCommit(repo, head ?? 'HEAD'), start = staged ? null : resolveCommit(repo, base ?? '');
    if (!staged && (!tip || !start)) throw Error('Cannot resolve the base or head revision');
    const findings = decorate(waive(exceptions(root), migrations(repo, staged ? { index: true, policy } : { candidate: tip, target: mergeBase(repo, start, tip) ?? start, policy }).findings));
    return { ok: !findings.some(f => f.status === 'candidate'), mode: staged ? 'staged' : 'range', repository: where(root,repo), findings, summary: findings.map(summaryLine),
      notice: policy.paths.length ? 'Versioned migration files are compared between Git trees.' : 'No migration paths are configured in .ai/gates/config.json; nothing was checked.' };
  }
  if (!['status', 'install', 'uninstall'].includes(action)) throw Error('Unknown gate action');
  if (!repository(root)) {
    if (action === 'status') return { ok: true, repository: false, configured: null, installed: false, notice: 'Target is not its own Git root; parent configuration is not inspected or changed.' };
    throw Error('Target must be its own Git repository root; parent hooks will not be changed');
  }
  const registry = readJson(root, '.ai/registry.json');
  const hookPaths = ['.ai/hooks/pre-commit', '.ai/hooks/pre-push', '.ai/hooks/commit-msg'];
  for (const p of hookPaths) safe(root, p, 'file');
  const declared = (registry.workspaceRepos ?? []).map(r => path.join(root, r.path));
  const targets = [root, ...declared];
  const collect = () => {
    const list = [];
    for (const target of targets) {
      const rel = path.relative(root, target).split(path.sep).join('/') || '.';
      if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) { list.push({ path: rel, configured: null, expected: null, installed: false, skipped: 'not checked out' }); continue; }
      if (!repository(target)) { list.push({ path: rel, configured: null, expected: null, installed: false, skipped: 'not its own Git root' }); continue; }
      list.push({ path: rel, ...repoState(root, target) });
    }
    return list;
  };
  const before = collect();
  const rootState = before[0];
  if (action === 'status') return { ok: true, repository: true, hooks: ['pre-commit', 'pre-push', 'commit-msg'], configured: rootState.configured, installed: rootState.installed, repositories: before, notice: 'Configuration status only; hook execution and CI not verified.' };
  for (const state of before) {
    if (state.skipped) continue;
    if (state.configured && state.configured !== state.expected) throw Error(`Existing hooksPath conflicts in ${state.path}; manual integration required`);
  }
  if (write) {
    for (const state of before) {
      if (state.skipped) continue;
      const target = state.path === '.' ? root : path.join(root, state.path);
      if (action === 'install') {
        for (const p of hookPaths) fs.chmodSync(safe(root, p), 0o755);
        git(target, ['config', '--local', 'core.hooksPath', state.expected]);
      } else if (state.installed) git(target, ['config', '--local', '--unset', 'core.hooksPath']);
    }
  }
  const after = write ? collect() : before;
  const afterRoot = after[0];
  return { ok: true, mode: write ? 'write' : 'preview', action, before: rootState.configured, after: write ? afterRoot.configured : rootState.configured, configured: afterRoot.configured, installed: afterRoot.installed, repositories: after, notice: 'No installation occurs without --write. Local hooks do not configure CI/branch protection.' };
}
