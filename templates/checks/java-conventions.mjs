#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null;
}

const root = path.resolve(argValue('--root') ?? process.cwd());
const filesArg = argValue('--files');
const SKIP_DIRS = new Set(['.git', '.ai', 'target', 'build', 'dist', 'node_modules', '.gradle', '.idea']);
const TEST_PATH = /(?:^|\/)(?:src\/test|tests?|__tests__|testFixtures|testdata)\/|(?:Test|Tests|IT|TestCase|Spec)\.java$/i;

function collectJavaFiles(dir, prefix = '', out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectJavaFiles(full, rel, out);
    else if (entry.isFile() && entry.name.endsWith('.java') && !TEST_PATH.test(rel)) out.push({ rel, full });
  }
  return out;
}

// Preserve newlines so every match keeps its exact 1-based line number.
function stripComments(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  while (i < n) {
    const two = src.slice(i, i + 2);
    if (two === '//') {
      const end = src.indexOf('\n', i);
      if (end < 0) break;
      out += '\n';
      i = end + 1;
      continue;
    }
    if (two === '/*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (src[i] === '"' || src[i] === "'") {
      const q = src[i];
      if (q === '"' && src.slice(i, i + 3) === '"""') {
        const end = src.indexOf('"""', i + 3);
        const stop = end < 0 ? n : end + 3;
        out += src.slice(i, stop);
        i = stop;
        continue;
      }
      let j = i + 1;
      while (j < n) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === q || src[j] === '\n') { j++; break; }
        j++;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    out += src[i];
    i++;
  }
  return out;
}

function lineOf(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') line++;
  return line;
}

function inspectJavaFile(rel, raw, findings) {
  const code = stripComments(raw);
  const lines = code.split(/\r?\n/);

  // 1. @Lazy masking circular dependencies
  for (const m of code.matchAll(/@(?:[\w.]+\.)?Lazy\b/g)) {
    findings.push({
      file: rel,
      line: lineOf(code, m.index),
      severity: 'error',
      message: 'JAVA-LAZY-DI: Do not mask circular dependencies with @Lazy; refactor service/module boundaries instead.'
    });
  }

  // 2. Dynamic SQL ${...} inside Spring/MyBatis annotations
  for (const m of code.matchAll(/@(?:Select|Update|Delete|Insert)\s*\(([\s\S]*?)\)\s*(?=@|\b(?:public|protected|private|default|static|abstract|List|Map|Set|Optional|int|long|void|boolean|[A-Z]))/g)) {
    const idx = m[1].indexOf('${');
    if (idx !== -1) {
      const absIdx = m.index + m[0].indexOf(m[1]) + idx;
      findings.push({
        file: rel,
        line: lineOf(code, absIdx),
        severity: 'error',
        message: 'JAVA-ANNOTATION-SQL-DYNAMIC: Dynamic SQL ${...} in Java persistence annotation can inject raw input; use #{...} binding.'
      });
    }
  }

  // 3. Optional.orElse("") / Objects.toString(x, "") advisory check
  for (const m of code.matchAll(/\.orElse\(\s*""\s*\)|Objects\.toString\([^,;\n]+,\s*""\s*\)/g)) {
    findings.push({
      file: rel,
      line: lineOf(code, m.index),
      severity: 'warn',
      message: 'JAVA-MISSING-TO-EMPTY: Converting missing value to empty string; ensure code/contract values are rejected rather than defaulted.'
    });
  }

  // 4. @Transactional misuse: non-public method & same-class self-invocation
  const txMethodDeclLines = new Map();
  for (let i = 0; i < lines.length; i++) {
    if (!/@(?:[\w.]+\.)?Transactional\b/.test(lines[i])) continue;
    let sig = '';
    const startLine = i + 1;
    let declLine = startLine;
    let j = i;
    while (j < lines.length && j < i + 8) {
      sig += ' ' + lines[j].trim();
      if (/\{|;/.test(lines[j])) { declLine = j + 1; break; }
      j++;
    }
    if (/\b(?:class|interface|record|enum)\b/.test(sig)) continue;
    const methodMatch = /\b([A-Za-z_]\w*)\s*\([^)]*\)\s*(?:throws\b[^{;]*)?\{/.exec(sig);
    if (!methodMatch) continue;
    const methodName = methodMatch[1];
    if (!txMethodDeclLines.has(methodName)) txMethodDeclLines.set(methodName, new Set());
    for (let ln = startLine; ln <= declLine; ln++) txMethodDeclLines.get(methodName).add(ln);
    const beforeName = sig.slice(0, methodMatch.index);
    if (!/\bpublic\b/.test(beforeName)) {
      findings.push({
        file: rel,
        line: startLine,
        severity: 'error',
        message: `JAVA-TRANSACTIONAL-MISUSE: @Transactional method '${methodName}' is not public; Spring AOP proxy ignores non-public methods.`
      });
    }
  }
  for (const [name, declLines] of txMethodDeclLines) {
    const selfCallRe = new RegExp(`(?<![.\\w])(?:this\\.)?\\b${name}\\s*\\(`, 'g');
    let match;
    while ((match = selfCallRe.exec(code)) !== null) {
      const lineNum = lineOf(code, match.index);
      if (declLines.has(lineNum)) continue;
      findings.push({
        file: rel,
        line: lineNum,
        severity: 'error',
        message: `JAVA-TRANSACTIONAL-MISUSE: Intra-class call to @Transactional method '${name}()' bypasses Spring proxy; move to another bean.`
      });
    }
  }

  // 5. Controller boundaries: no Mapper/Repository injection, no Entity/DO/PO exposure
  const isController = /@(?:RestController|Controller)\b/.test(code);
  if (isController) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/\b[A-Z]\w*(?:Mapper|Repository)\b|\b(?:JdbcTemplate|NamedParameterJdbcTemplate|SqlSession|EntityManager)\b/.test(line) &&
          !line.trim().startsWith('import ') &&
          /(?:private|protected|public|final|@Autowired|@Resource|\()/.test(line)) {
        findings.push({
          file: rel,
          line: i + 1,
          severity: 'error',
          message: 'JAVA-CONTROLLER-MAPPER: Controller must not directly inject Mapper, Repository or JDBC/EntityManager; call application service.'
        });
      }
    }

    for (const m of code.matchAll(/@(?:Request|Get|Post|Put|Delete|Patch)Mapping\b(?:\s*\([^)]*\))?[\s\S]{0,240}?\b(?:public|protected|private)?\s+([A-Za-z0-9_<>,.\s\[\]?]+?)\s+[a-z_]\w*\s*\(([^)]*)\)/g)) {
      const returnType = m[1].trim();
      const params = m[2].trim();
      const entityTypeRe = /\b[A-Z][A-Za-z0-9]*(?:Entity|DO|PO)\b/;
      if (entityTypeRe.test(returnType) || entityTypeRe.test(params)) {
        findings.push({
          file: rel,
          line: lineOf(code, m.index),
          severity: 'error',
          message: 'JAVA-CONTROLLER-ENTITY-IO: Controller endpoint uses Entity/DO/PO in request or response; map to an explicit DTO.'
        });
      }
    }
  }
}

const targets = filesArg
  ? filesArg
      .split(';')
      .map(p => p.trim())
      .filter(p => p && p.endsWith('.java') && !TEST_PATH.test(p.replaceAll('\\', '/')))
      .map(p => ({ rel: p.replaceAll('\\', '/'), full: path.resolve(root, p) }))
      .filter(x => fs.existsSync(x.full))
  : collectJavaFiles(root);

const findings = [];
for (const { rel, full } of targets) {
  inspectJavaFile(rel, fs.readFileSync(full, 'utf8'), findings);
}

console.log(JSON.stringify({ findings }));
