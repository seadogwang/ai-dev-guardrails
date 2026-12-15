import fs from 'node:fs';
import path from 'node:path';
import { check } from './check.mjs';
import { insideRoot, readJson, repository, revision } from './lib.mjs';
import { scan } from './scan.mjs';
import { reviewMessages } from './message-review.mjs';
import { reviewFields } from './field-review.mjs';
import { reviewContracts } from './contract-review.mjs';

// Compare only equivalent completed scans. An unavailable repository cannot resolve findings.
export function trend(previous, current) {
  function inventory(report) {
    if (report?.mode !== 'repository-review' || !report.repositories?.length) throw Error('Expected repository review report');
    const keys = new Set();
    for (const repo of report.repositories) {
      if (!['passed','findings'].includes(repo.status) || !Array.isArray(repo.scan?.findings) || repo.scan.skipped?.length)
        throw Error('Cannot compare incomplete repository scans');
      for (const item of repo.scan.findings) if (item.status === 'candidate') {
        if (!item.fingerprint) throw Error('Cannot compare finding without fingerprint');
        keys.add(repo.path + ':' + item.fingerprint);
      }
    }
    return {keys, paths:JSON.stringify(report.repositories.map(r=>r.path).sort())};
  }
  const a=inventory(previous), b=inventory(current);
  if (a.paths !== b.paths) throw Error('Review repository sets differ');
  return {
    added:[...b.keys].filter(k=>!a.keys.has(k)),
    persisting:[...b.keys].filter(k=>a.keys.has(k)),
    noLongerDetected:[...a.keys].filter(k=>!b.keys.has(k))
  };
}

export function reviewWorkspace(root, { nightly = false, previous } = {}) {
  const startedAt = new Date().toISOString();
  const structure = check(root);
  const repositories = [];
  const errors = [];
  let targets = ['.'];
  try {
    const declared = readJson(root, '.ai/registry.json').workspaceRepos ?? [];
    if (!Array.isArray(declared) || declared.some(item => typeof item?.path !== 'string' || !item.path.trim())) {
      throw Error('Invalid workspace repository list');
    }
    targets = [...new Set(['.', ...declared.map(item => item.path)])];
  } catch {
    errors.push('The workspace repository list could not be read. Verify .ai/registry.json.');
  }

  for (const target of targets) {
    try {
      const directory = insideRoot(root, path.resolve(root, target), 'dir');
      if (!repository(directory)) {
        repositories.push({ path: target, status: 'unverified', reason: 'Not its own checked-out Git repository' });
        continue;
      }
      const source = revision(directory);
      const result = scan(root, { all: true, strict: true, repo: directory });
      repositories.push({
        path: target, ...source,
        status: !source.sha || result.skipped.length ? 'unverified' : result.ok ? 'passed' : 'findings',
        scan: result
      });
    } catch {
      repositories.push({ path: target, status: 'unverified', reason: 'Repository unavailable or scan failed. Check the checkout and scan configuration.' });
    }
  }

  const allAvailable = !repositories.some(item => item.status === 'unverified') && errors.length === 0;
  const messageReview = nightly
    ? !allAvailable
      ? { ok: false, errors: ['Message review requires every declared repository to be available'] }
      : reviewMessages(root, targets)
    : null;
  let fieldReview = null;
  if (nightly) {
    fieldReview = !allAvailable
      ? { ok: false, errors: ['Field review requires every declared repository to be available'] }
      : reviewFields(root, targets, { executeSuite: true });
  } else if (allAvailable && fs.existsSync(path.join(root, '.ai/field-registry.json'))) {
    try {
      const frCfg = readJson(root, '.ai/field-registry.json');
      if (frCfg.status === 'confirmed') fieldReview = reviewFields(root, targets, { executeSuite: false });
    } catch {}
  }
  let contractReview = null;
  if (nightly) {
    contractReview = !allAvailable
      ? { ok: false, errors: ['Contract review requires every declared repository to be available'] }
      : reviewContracts(root, targets, { executeSuite: true });
  } else if (allAvailable && fs.existsSync(path.join(root, '.ai/contract-review.json'))) {
    try {
      const crCfg = readJson(root, '.ai/contract-review.json');
      if (crCfg.status === 'confirmed') contractReview = reviewContracts(root, targets, { executeSuite: false });
    } catch {}
  }
  const report = {
    ok: structure.ok && errors.length === 0 && repositories.every(item => item.status === 'passed') && (messageReview?.ok ?? true) && (fieldReview?.ok ?? true) && (contractReview?.ok ?? true),
    mode: 'repository-review',
    startedAt,
    finishedAt: new Date().toISOString(),
    structure,
    repositories,
    ...(nightly ? { messageReview } : {}),
    ...(fieldReview ? { fieldReview } : {}),
    ...(contractReview ? { contractReview } : {}),
    errors,
    unverified: [
      'Messaging and HTTP contract discovery depend on supported annotations and project inventories. Inspect custom transport and gateway wiring during adoption.',
      ...(nightly ? [] : ['Message compatibility, cross-service HTTP contract suites, live DB schema metadata and orphan data checks require a nightly run.']),
      'Architectural and semantic rules need their declared checker or human review.'
    ]
  };
  if (previous) {
    try { report.trend = trend(readJson(root,previous),report); }
    catch (e) { report.ok=false; errors.push('Review comparison failed: ' + e.message); }
  }
  return report;
}
