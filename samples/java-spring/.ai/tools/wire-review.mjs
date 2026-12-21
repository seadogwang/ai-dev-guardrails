import fs from 'node:fs';
import path from 'node:path';
import { insideRoot } from './lib.mjs';

const identifier = /^[A-Za-z_]\w*$/;
const scalar = /^(?:byte|short|int|long|double|float|boolean|char|String|Byte|Short|Integer|Long|Double|Float|Boolean|Character|BigDecimal|BigInteger|UUID|LocalDate|LocalDateTime|OffsetDateTime|Instant)$/;

function source(root, repos, ref) {
  if (!repos.includes(ref?.repo) || !ref.file?.endsWith('.java')) throw Error('expected Java source in a declared repo');
  const dir = insideRoot(root, path.resolve(root, ref.repo), 'dir');
  const file = insideRoot(dir, path.resolve(dir, ref.file), 'file');
  return fs.readFileSync(file, 'utf8').replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    m => m.startsWith('"') ? m : m.replace(/[^\n]/g, ' '));
}

// Deliberately small grammar. A skipped field would make a partial comparison look complete.
export function shape(code, name, types = {}) {
  if (!identifier.test(name) || !name) throw Error('invalid Java type name');
  const match = new RegExp('\\b(record|class|enum)\\s+' + name + '\\b').exec(code);
  if (!match) throw Error('missing Java type ' + name);
  const tail = code.slice(match.index + match[0].length).trim();
  const fields = new Map();
  function put(key, value) {
    if (!key || fields.has(key)) throw Error('duplicate or empty member ' + key);
    fields.set(key, value);
  }
  if (match[1] === 'enum') {
    const body = /^\{([^;}]+)/.exec(tail)?.[1];
    if (!body) throw Error('unresolved enum ' + name);
    for (const part of body.split(/,(?![^()]*\))/).filter(s => s.trim())) {
      const item = /^\s*(\w+)\s*(?:\(\s*("[^"]*"|-?\d+)(?:\s*,\s*(?:"[^"]*"|-?\d+))*\s*\))?\s*$/.exec(part);
      if (!item) throw Error('unsupported enum constant in ' + name);
      put(item[1], item[2] ?? item[1]);
    }
  } else {
    const record = match[1] === 'record';
    const body = record ? /^\(([\s\S]*?)\)\s*\{/.exec(tail)?.[1] : /^\{([^{}]*)\}/.exec(tail)?.[1];
    if (!body) throw Error('unsupported or empty DTO ' + name);
    for (let part of body.split(record ? /,(?![^<>]*>)/ : ';').filter(s => s.trim())) {
      const required = /@(?:NotNull|NotEmpty|NotBlank)\b|required\s*=\s*true/.test(part);
      const alias = /@JsonProperty\(\s*(?:value\s*=\s*)?"([^"]+)"/.exec(part)?.[1];
      part = part.replace(/@JsonProperty\([^)]*\)|@(?:NotNull|NotEmpty|NotBlank|Nullable|Valid)\b/g, ' ').trim();
      if (/^(?:(?:private|public|protected|final)\s+)*static\b/.test(part)) continue;
      const field = /^(?:(?:private|public|protected|final)\s+)*([\w.]+(?:\s*<[\w.,\s<>]+>)?(?:\[\])?)\s+(\w+)$/.exec(part);
      if (!field) throw Error('unsupported field in ' + name);
      const type = field[1].replace(/\s/g, '').replace(/java\.(?:lang|util|math|time)\./g, '');
      for (const token of type.match(/[\w.]+/g)) {
        if (!scalar.test(token) && !['List','Set'].includes(token) && !Object.hasOwn(types, token))
          throw Error('unregistered nested type ' + token);
      }
      put(alias ?? field[2], type + (required ? ' required' : ''));
    }
  }
  if (!fields.size) throw Error('empty type ' + name);
  return { kind: match[1] === 'enum' ? 'enum' : 'dto', fields };
}

function compare(root, repos, left, right, label, errors, seen = new Set()) {
  const key = JSON.stringify([left?.repo, right?.repo, left?.file, right?.file, left?.name, right?.name]);
  if (seen.has(key)) return;
  seen.add(key);
  const [a,b] = [left,right].map(ref => shape(source(root, repos, ref), ref.name, ref.types));
  if (a.kind !== b.kind) throw Error('incompatible declarations for ' + label);
  for (const field of new Set([...a.fields.keys(), ...b.fields.keys()])) {
    const x = a.fields.get(field), y = b.fields.get(field);
    if (x !== y) errors.push(label + '.' + field + ': ' + (x ?? 'missing') + ' vs ' + (y ?? 'missing'));
  }
  for (const name of new Set([...Object.keys(left.types ?? {}), ...Object.keys(right.types ?? {})])) {
    compare(root, repos, left.types?.[name], right.types?.[name], label + '.' + name, errors, seen);
  }
}

function resolveRoute(root, repos, ep, expression, expected, code) {
  if (!expression || !expected) throw Error('unresolved route at ' + ep.file);
  let value = /^"([^"]+)"$/.exec(expression)?.[1];
  if (!value) {
    const constant = expression.split('.').at(-1);
    if (!identifier.test(constant)) throw Error('unsupported route expression');
    const text = ep.constants ? source(root, repos, ep.constants) : code;
    const matches = [...text.matchAll(new RegExp('\\bString\\s+' + constant + '\\s*=\\s*"([^"]+)"\\s*;', 'g'))];
    if (matches.length !== 1) throw Error('unresolved routing constant ' + expression);
    value = matches[0][1];
  }
  if (value !== expected) throw Error('route mismatch at ' + ep.file + ', expected ' + expected);
}

function binding(root, repos, endpoint, ref, role, expected) {
  const code = source(root, repos, endpoint);
  const section = code.split('\n').slice(endpoint.line - 1).join('\n')
    .replace(/"[^"]*"/g, m => m.replace(/[;{}]/g, '_')).split(/[;{]/)[0].trim();
  const name = ref?.name;
  if (role === 'request' || role === 'response') {
    const method = section.replace(/@[\w.]+(?:\s*\([^()]*\))?/g, ' ').trim();
    const sig = /([\w.<>,?]+)\s+\w+\s*\(([^()]*)\)$/.exec(method);
    if (!sig) throw Error('unresolved HTTP signature');
    const body = role === 'response' ? sig[1] : sig[2];
    if (!ref) {
      if (role === 'response' ? !/^(?:void|Void|ResponseEntity<Void>)$/.test(body) :
          /@RequestBody\b/.test(section) || (body.trim() && !/@(?:PathVariable|RequestParam|RequestHeader)\b/.test(section)))
        throw Error('body cannot be marked absent');
      return;
    }
    if (!name || !identifier.test(name) || !new RegExp('\\b' + name + '\\b').test(body))
      throw Error('unresolved HTTP ' + role + ' DTO');
    return;
  }
  if (!name || !identifier.test(name)) throw Error('missing ' + role + ' DTO');
  if (role === 'publish') {
    const call = /\.(\w+)\s*\((.*)\)$/s.exec(section);
    if (!call) throw Error('unresolved publish call');
    const args = call[2].split(/,(?![^()]*\))/).map(x => x.trim());
    const arg = args.pop();
    const declaration = identifier.test(arg) && new RegExp('\\b' + name + '\\s+' + arg + '\\b');
    if (!(declaration && declaration.test(code)) && !new RegExp('^new\\s+' + name + '\\s*\\(').test(arg))
      throw Error('unresolved publisher payload ' + name);
    resolveRoute(root, repos, endpoint, call[1] === 'convertAndSend' ? args.at(-1) : args[0], expected, code);
  } else {
    const route = /\b(?:queues|topics|topic|destination)\s*=\s*("[^"]+"|[\w.]+)\s*[,)]/.exec(section);
    resolveRoute(root, repos, endpoint, route?.[1], expected, code);
    const params = /\(([^()]*)\)\s*$/.exec(section.replace(/@[\w.]+(?:\s*\([^()]*\))?/g,' '))?.[1];
    if (!params || !new RegExp('\\b' + name + '\\b').test(params)) throw Error('unresolved consumer payload ' + name);
  }
}

export function wireReview(root, repos, edge, mq, strict, errors) {
  const label = edge.id ?? edge.event;
  if (edge.rollout !== undefined) {
    const {order, direction, compatibilityCase} = edge.rollout ?? {};
    const receiving = mq ? edge.subscriber.repo : direction === 'request' ? edge.provider.repo : edge.consumer.repo;
    const sending = mq ? edge.publisher.repo : direction === 'request' ? edge.consumer.repo : edge.provider.repo;
    if ((!mq && !['request','response'].includes(direction)) || !Array.isArray(order) ||
        new Set(order).size !== order.length || order.some(repo=>!repos.includes(repo)) ||
        order.indexOf(receiving) < 0 || order.indexOf(receiving) >= order.indexOf(sending))
      errors.push(label + ': rollout must deploy receiver before sender');
    if (typeof compatibilityCase !== 'string' || !compatibilityCase.trim() || compatibilityCase === edge.testCase)
      errors.push(label + ': rollout needs a distinct compatibilityCase');
  }
  const pairs = mq ? ['payload'] : ['request','response'];
  for (const slot of pairs) {
    const pair = edge[slot];
    if (!strict && pair === undefined) continue;
    try {
      const [from,to] = mq ? [edge.publisher,edge.subscriber] :
        slot === 'request' ? [edge.consumer,edge.provider] : [edge.provider,edge.consumer];
      binding(root, repos, from, pair?.from, mq ? 'publish' : slot, edge.event);
      binding(root, repos, to, pair?.to, mq ? 'subscribe' : slot, mq && /@RabbitListener\b/.test(source(root,repos,to).split('\n')[to.line-1]) ? edge.queue ?? edge.event : edge.event);
      if (!mq && pair?.absentReason?.trim() && !pair.from && !pair.to) continue;
      compare(root, repos, pair.from, pair.to, label + '.' + slot, errors);
    } catch (e) { errors.push(label + '.' + slot + ': ' + e.message); }
  }
  for (const pair of edge.sharedTypes ?? []) {
    try { compare(root, repos, pair.from, pair.to, label + '.' + pair.from.name, errors); }
    catch (e) { errors.push(label + '.sharedTypes: ' + e.message); }
  }
}
