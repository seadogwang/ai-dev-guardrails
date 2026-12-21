import fs from 'node:fs';
import path from 'node:path';
import { git, insideRoot, readJson } from './lib.mjs';
import { verify } from './verify.mjs';
import { wireReview } from './wire-review.mjs';

const SOURCE = /\.(?:java|kt)$/i;
const TEST_PATH = /(?:^|\/)(?:src\/test|tests?|__tests__|testFixtures|testdata)\/|(?:Test|Tests|IT|TestCase|Spec)\.(?:java|kt)$/i;
const validString = value => typeof value === 'string' && value.trim().length > 0;

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

export function normalizeApiPath(...segments) {
  const joined = segments
    .filter(s => typeof s === 'string' && s.trim())
    .map(s => s.trim().replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');
  const normalized = '/' + joined.replace(/\{[^}]+\}/g, '{}');
  return normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
}

function parseMappingArgs(argsText, defaultMethod) {
  const text = (argsText ?? '').trim();
  let httpMethod = defaultMethod;
  let routePath = '';
  if (!text) return { method: httpMethod, path: routePath };
  const methodMatch = /\bRequestMethod\.(GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\b/.exec(text);
  if (methodMatch) httpMethod = methodMatch[1];
  const explicitPath = /\b(?:value|path)\s*=\s*(?:\{\s*)?"([^"]*)"/.exec(text);
  if (explicitPath) routePath = explicitPath[1];
  else {
    const bare = /^\s*"([^"]*)"/.exec(text);
    if (bare) routePath = bare[1];
  }
  return { method: httpMethod, path: routePath };
}

function parseTypeMappings(code) {
  const endpoints = [];
  const typeDeclRe = /@(FeignClient|RestController|Controller)\b(?:\s*\(([^)]*)\))?/g;
  const typeMatch = typeDeclRe.exec(code);
  if (!typeMatch) return endpoints;

  const role = typeMatch[1] === 'FeignClient' ? 'consumer' : 'provider';
  let prefix = '';
  if (role === 'consumer' && typeMatch[2]) {
    const p = /\bpath\s*=\s*"([^"]*)"/.exec(typeMatch[2]);
    if (p) prefix = p[1];
  }
  const classReqMap = /@RequestMapping\b(?:\s*\(([^)]*)\))?/.exec(code.slice(0, code.indexOf('{') + 1));
  if (classReqMap && (!role || classReqMap.index < code.indexOf('{'))) {
    const parsed = parseMappingArgs(classReqMap[1], 'ANY');
    if (parsed.path) prefix = `${prefix}/${parsed.path}`;
  }

  const bodyStart = code.indexOf('{');
  if (bodyStart === -1) return endpoints;
  const methodAnnRe = /@(Get|Post|Put|Delete|Patch|Request)Mapping\b(?:\s*\(([^)]*)\))?/g;
  let m;
  while ((m = methodAnnRe.exec(code)) !== null) {
    if (m.index < bodyStart) continue;
    const kind = m[1].toUpperCase();
    const defaultMethod = kind === 'REQUEST' ? 'ANY' : kind;
    const parsed = parseMappingArgs(m[2], defaultMethod);
    endpoints.push({
      role,
      line: lineOf(code, m.index),
      method: parsed.method,
      path: normalizeApiPath(prefix, parsed.path)
    });
  }
  return endpoints;
}

function listRepoFiles(directory) {
  const tracked = git(directory, ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], true);
  if (tracked !== null) {
    return tracked.split('\0').filter(file => file && SOURCE.test(file) && !TEST_PATH.test(file));
  }
  throw Error('Cannot enumerate Git files for contract review');
}

function discoverContracts(root, repositories, errors) {
  const endpoints = new Map();
  const keyOf = e => JSON.stringify([e.repo, e.file, e.line, e.role]);
  for (const repo of repositories) {
    try {
      const directory = insideRoot(root, path.resolve(root, repo), 'dir');
      for (const file of listRepoFiles(directory)) {
        try {
          const absolute = insideRoot(directory, path.resolve(directory, file), 'file');
          const code = stripComments(fs.readFileSync(absolute, 'utf8'));
          const mappings = parseTypeMappings(code);
          if (/@FeignClient\b/.test(code) && !mappings.length) errors.push(`Unresolved Feign client: ${repo}/${file}`);
          for (const ep of mappings) {
            const full = { repo, file, ...ep };
            if (endpoints.has(keyOf(full))) errors.push(`Ambiguous HTTP endpoints: ${repo}/${file}:${ep.line}`);
            endpoints.set(keyOf(full), full);
          }
        } catch {
          errors.push(`Cannot inspect contract source ${repo}/${file}`);
        }
      }
    } catch {
      errors.push(`Cannot enumerate contract sources in ${repo}`);
    }
  }
  return endpoints;
}

function dependencyVersions(pomPath) {
  if (!fs.existsSync(pomPath)) return new Map();
  const xml = fs.readFileSync(pomPath, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<(dependencyManagement|profiles|build)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const props = new Map();
  const propBlock = /<properties>([\s\S]*?)<\/properties>/.exec(xml)?.[1] ?? '';
  for (const m of propBlock.matchAll(/<([A-Za-z0-9_.-]+)>([^<]+)<\/\1>/g)) {
    props.set(m[1], m[2].trim());
  }
  const deps = new Map();
  for (const m of xml.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const g = /<groupId>([^<]+)<\/groupId>/.exec(m[1])?.[1]?.trim();
    const a = /<artifactId>([^<]+)<\/artifactId>/.exec(m[1])?.[1]?.trim();
    let v = /<version>([^<]+)<\/version>/.exec(m[1])?.[1]?.trim();
    if (!g || !a || !v) continue;
    const propRef = /^\$\{([^}]+)\}$/.exec(v);
    if (propRef && props.has(propRef[1])) v = props.get(propRef[1]);
    const key = `${g}:${a}`;
    deps.set(key, deps.has(key) || /[\x24{}\[\](),]|^(LATEST|RELEASE)$/i.test(v) ? null : v);
  }
  return deps;
}

export function reviewContracts(root, repositories, { executeSuite = false } = {}) {
  const errors = [];
  const report = { ok: false, status: null, discovered: [], pairs: [], execution: null, errors };
  try {
    const config = readJson(root, '.ai/contract-review.json');
    if (config.schemaVersion !== 1 || !Array.isArray(config.contracts)) {
      throw Error('Invalid contract review schema');
    }
    report.status = config.status;
    if (config.status === 'pending') {
      errors.push('Confirm the cross-service contract inventory or mark it not-applicable');
      return report;
    }

    const discovered = discoverContracts(root, repositories, errors);
    report.discovered = [...discovered.values()];
    const consumers = [...discovered.values()].filter(e => e.role === 'consumer');

    if (config.status === 'not-applicable') {
      if (!validString(config.reason) || config.contracts.length || consumers.length) {
        errors.push('Contract exclusion requires a reason, an empty contracts list and no @FeignClient consumers');
      }
      report.ok = errors.length === 0;
      return report;
    }

    if (config.status !== 'confirmed' || !config.contracts.length) {
      throw Error('Confirm the contract inventory with at least one contract entry or mark it not-applicable');
    }

    const endpointKey = (ep, role) => JSON.stringify([ep.repo, ep.file, ep.line, role]);
    const referencedConsumers = new Set();
    const caseIds = new Set();
    const ids = new Set();

    for (const item of config.contracts) {
      if (!item || !validString(item.id) || !validString(item.method) || !validString(item.path)) {
        throw Error('Each contract entry needs id, method and path');
      }
      if (ids.has(item.id)) errors.push(`Duplicate contract id: ${item.id}`);
      ids.add(item.id);

      for (const [role, ep] of [['consumer', item.consumer], ['provider', item.provider]]) {
        if (!ep || !validString(ep.repo) || !validString(ep.file) || !Number.isSafeInteger(ep.line) || ep.line <= 0) {
          throw Error(`Contract ${item.id} ${role} needs repo, file and line`);
        }
      }

      const cKey = endpointKey(item.consumer, 'consumer');
      const pKey = endpointKey(item.provider, 'provider');
      referencedConsumers.add(cKey);

      const cActual = discovered.get(cKey);
      const pActual = discovered.get(pKey);
      const expectedMethod = item.method.trim().toUpperCase();
      const expectedPath = normalizeApiPath(item.path);

      if (!cActual) errors.push(`Contract ${item.id}: consumer endpoint not found at ${item.consumer.repo}/${item.consumer.file}:${item.consumer.line}`);
      else if ((cActual.method !== expectedMethod && cActual.method !== 'ANY' && expectedMethod !== 'ANY') || cActual.path !== expectedPath) {
        errors.push(`Contract ${item.id}: consumer ${cActual.method} ${cActual.path} disagrees with declared ${expectedMethod} ${expectedPath}`);
      }

      if (!pActual) errors.push(`Contract ${item.id}: provider endpoint not found at ${item.provider.repo}/${item.provider.file}:${item.provider.line}`);
      else if ((pActual.method !== expectedMethod && pActual.method !== 'ANY' && expectedMethod !== 'ANY') || pActual.path !== expectedPath) {
        errors.push(`Contract ${item.id}: provider ${pActual.method} ${pActual.path} disagrees with declared ${expectedMethod} ${expectedPath}`);
      }

      if (validString(item.sharedArtifact)) {
        const cPom = dependencyVersions(path.join(insideRoot(root, path.resolve(root, item.consumer.repo), 'dir'), 'pom.xml'));
        const pPom = dependencyVersions(path.join(insideRoot(root, path.resolve(root, item.provider.repo), 'dir'), 'pom.xml'));
        const cv = cPom.get(item.sharedArtifact);
        const pv = pPom.get(item.sharedArtifact);
        if (!cv || !pv) {
          errors.push(`Contract ${item.id}: unresolved shared artifact ${item.sharedArtifact} in ${[!cv && item.consumer.repo, !pv && item.provider.repo].filter(Boolean).join(', ')}`);
        } else if (cv !== pv) {
          errors.push(`Contract ${item.id}: shared artifact ${item.sharedArtifact} version mismatch (${item.consumer.repo}=${cv}, ${item.provider.repo}=${pv})`);
        }
      }

      if (executeSuite && !validString(item.testCase)) errors.push(`Contract ${item.id}: missing testCase`);
      if (validString(item.testCase)) {
        if (caseIds.has(item.testCase)) errors.push(`Duplicate contract testCase: ${item.testCase}`);
        caseIds.add(item.testCase);
      }
      wireReview(root, repositories, item, false, executeSuite, errors);
      if (item.rollout) caseIds.add(item.rollout.compatibilityCase);
      report.pairs.push(item);
    }

    for (const c of consumers) {
      const k = endpointKey(c, 'consumer');
      if (!referencedConsumers.has(k)) {
        errors.push(`Unpaired Feign consumer endpoint: ${c.repo}/${c.file}:${c.line} (${c.method} ${c.path})`);
      }
    }

    if (executeSuite) {
      if (validString(config.suite)) {
        const verification = readJson(root, '.ai/verification.json');
        const suite = verification.suites?.find(s => s.id === config.suite);
        if (suite?.kind !== 'test' || !Array.isArray(suite.expectedCases) ||
            [...caseIds].some(id => !suite.expectedCases.includes(id))) {
          errors.push('The contract verification suite must require every contract testCase in expectedCases');
        }
        if (errors.length === 0) {
          const run = verify(root, { run: true, suite: config.suite });
          const result = run.results[0];
          report.execution = { id: result.id, status: result.status, executed: result.executed, failures: result.failures, skips: result.skips, missing: result.missing, reports: result.reports, problems: result.problems };
          if (!run.ok || result.skips) errors.push('Contract verification suite failed, skipped cases or produced incomplete evidence');
        }
      } else {
        errors.push('Confirmed contracts require a verification suite in .ai/contract-review.json');
      }
    }
  } catch (error) {
    errors.push(error.code === 'ENOENT' ? 'Missing contract review inventory or verification configuration' : error.message);
  }
  report.ok = errors.length === 0;
  return report;
}
