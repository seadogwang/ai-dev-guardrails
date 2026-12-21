import fs from 'node:fs';
import path from 'node:path';
import { git, insideRoot, readJson } from './lib.mjs';
import { verify } from './verify.mjs';
import { wireReview } from './wire-review.mjs';

const SOURCE = /\.(?:java|kt|groovy|scala|ya?ml|properties|xml)$/i;
const PUBLISH = /\.\s*(?:convertAndSend|asyncSend|syncSend|sendOneWay|sendMessageInTransaction)\s*\(|\b(?:rabbitTemplate|amqpTemplate|kafkaTemplate|rocketMQTemplate|streamBridge)\s*\.\s*send\s*\(/gi;
const SUBSCRIBE = /@(?:[\w$]+\.)*(?:RabbitListener|KafkaListener|RocketMQMessageListener|JmsListener)\b|\bSimpleMessageListenerContainer\b|\bKafkaMessageListenerContainer\b/gi;
const roles = ['publish', 'subscribe'];
const endpointKey = endpoint => JSON.stringify([endpoint.repo, endpoint.file, endpoint.line, endpoint.role]);
const validString = value => typeof value === 'string' && value.trim().length > 0;

function discover(root, repositories, markers, errors) {
  const endpoints = new Map();
  for (const repo of repositories) {
    try {
      const directory = insideRoot(root, path.resolve(root, repo), 'dir');
      const files = new Set(git(directory, ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(file => SOURCE.test(file)));
      for (const file of files) {
        try {
          const absolute = insideRoot(directory, path.resolve(directory, file), 'file');
          const raw = fs.readFileSync(absolute, 'utf8');
          const text = /\.(java|kt|groovy|scala)$/.test(file)
            ? raw.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => m.startsWith('"') ? m : m.replace(/[^\n]/g, ' '))
            : raw;
          const record = (role, line) => {
            const endpoint = { repo, file, line, role };
            endpoints.set(endpointKey(endpoint), endpoint);
          };
          for (const [role, pattern] of [['publish', PUBLISH], ['subscribe', SUBSCRIBE]]) {
            let line = 1;
            let offset = 0;
            let lastMatchLine = 0;
            for (const match of text.matchAll(pattern)) {
              for (; offset < match.index; offset++) if (text[offset] === '\n') line++;
              if (lastMatchLine === line) errors.push(`Multiple ${role} endpoints on one line: ${repo}/${file}:${line}`);
              lastMatchLine = line;
              record(role, line);
            }
          }
          if (markers.length) text.split(/\r?\n/).forEach((line, index) => {
            for (const marker of markers) if (line.includes(marker.text)) record(marker.role, index + 1);
          });
        } catch {
          errors.push(`Cannot inspect message source ${repo}/${file}`);
        }
      }
    } catch {
      errors.push(`Cannot enumerate message sources in ${repo}`);
    }
  }
  return endpoints;
}

export function reviewMessages(root, repositories) {
  const errors = [];
  const report = { ok: false, discovered: [], pairs: [], execution: null, errors };
  try {
    const config = readJson(root, '.ai/message-review.json');
    const markers = config.markers ?? [];
    if (config.schemaVersion !== 1 || !Array.isArray(config.edges) || !Array.isArray(markers) ||
        markers.some(marker => !roles.includes(marker?.role) || !validString(marker.text))) {
      throw Error('Invalid message review inventory or discovery markers');
    }
    const discovered = discover(root, repositories, markers, errors);
    report.discovered = [...discovered.values()];
    if (config.status === 'not-applicable') {
      if (!validString(config.reason) || config.edges.length || discovered.size) {
        errors.push('Messaging exclusion requires a reason, an empty inventory and no discovered endpoints');
      }
      report.ok = errors.length === 0;
      return report;
    }
    if (config.status !== 'confirmed' || !config.edges.length || !validString(config.suite)) {
      throw Error('Confirm the messaging inventory and configure a Broker verification suite');
    }
    const referenced = new Set();
    const caseIds = new Set();
    const pairKeys = new Set();
    const events = new Map();
    for (const edge of config.edges) {
      if (!validString(edge?.event) || !validString(edge.testCase)) throw Error('Each message edge needs an event and a JUnit case ID');
      const keys = [];
      for (const [role, endpoint] of [['publish', edge.publisher], ['subscribe', edge.subscriber]]) {
        if (!endpoint || !validString(endpoint.repo) || !validString(endpoint.file) ||
            !Number.isSafeInteger(endpoint.line) || endpoint.line <= 0) throw Error('Each message endpoint needs repo, file and line');
        const key = endpointKey({ ...endpoint, role });
        keys.push(key);
        referenced.add(key);
        if (!discovered.has(key)) errors.push(`Inventory endpoint not found: ${role} ${endpoint.repo}/${endpoint.file}:${endpoint.line}`);
      }
      const pairKey = JSON.stringify([edge.event, ...keys]);
      if (caseIds.has(edge.testCase) || pairKeys.has(pairKey)) errors.push(`Duplicate message pair or JUnit case: ${edge.testCase}`);
      pairKeys.add(pairKey);
      caseIds.add(edge.testCase);
      wireReview(root, repositories, edge, true, true, errors);
      if (edge.rollout) caseIds.add(edge.rollout.compatibilityCase);
      report.pairs.push(edge);
      if (!events.has(edge.event)) events.set(edge.event, { publishers: new Set(), subscribers: new Set() });
      events.get(edge.event).publishers.add(keys[0]);
      events.get(edge.event).subscribers.add(keys[1]);
    }
    for (const [event, { publishers, subscribers }] of events) {
      for (const publisher of publishers) for (const subscriber of subscribers) {
        if (!pairKeys.has(JSON.stringify([event, publisher, subscriber]))) {
          errors.push(`Missing pair for ${event}: ${publisher} -> ${subscriber}`);
        }
      }
    }
    for (const [key, endpoint] of discovered) {
      if (!referenced.has(key)) errors.push(`Unpaired ${endpoint.role} endpoint: ${endpoint.repo}/${endpoint.file}:${endpoint.line}`);
    }
    const verification = readJson(root, '.ai/verification.json');
    const suite = verification.suites?.find(item => item.id === config.suite);
    if (suite?.kind !== 'test' || !Array.isArray(suite.expectedCases) ||
        [...caseIds].some(id => !suite.expectedCases.includes(id))) {
      errors.push('The Broker suite must require every message pair JUnit case in expectedCases');
    }
    if (errors.length === 0) {
      const run = verify(root, { run: true, suite: config.suite });
      const result = run.results[0];
      report.execution = { id: result.id, status: result.status, executed: result.executed, failures: result.failures, skips: result.skips, missing: result.missing, reports: result.reports, problems: result.problems };
      if (!run.ok || result.skips) errors.push('Messaging suite failed, skipped cases or produced incomplete evidence');
    }
  } catch (error) {
    errors.push(error.code === 'ENOENT' ? 'Missing messaging inventory or verification configuration' : error.message);
  }
  report.ok = errors.length === 0;
  return report;
}
