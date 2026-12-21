import fs from 'node:fs';
import path from 'node:path';
import { git, insideRoot, readJson } from './lib.mjs';
import { migrationPolicy } from './migrations.mjs';
import { verify } from './verify.mjs';
import { liveFields } from './live-fields.mjs';

const validString = value => typeof value === 'string' && value.trim().length > 0;

function stripSqlComments(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const two = sql.slice(i, i + 2);
    if (two === '--') {
      const end = sql.indexOf('\n', i);
      if (end < 0) break;
      out += '\n';
      i = end + 1;
      continue;
    }
    if (two === '/*') {
      const end = sql.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += sql.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
      continue;
    }
    if (two === '$$') {
      const end = sql.indexOf('$$', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    const ch = sql[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === '\\') { j += 2; continue; }
        if (sql[j] === ch) {
          if (ch === "'" && sql[j + 1] === "'") { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      out += sql.slice(i, j);
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function splitTopLevel(text, delimiter) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let i = 0;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === ch) {
          if (ch === "'" && text[j + 1] === "'") { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      i = j;
      continue;
    }
    if (text.startsWith('$$', i)) {
      const end = text.indexOf('$$', i + 2);
      i = end < 0 ? n : end + 2;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    else if (ch === delimiter && depth === 0) {
      const part = text.slice(start, i).trim();
      if (part) parts.push(part);
      start = i + 1;
    }
    i++;
  }
  const tail = text.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function cleanIdent(raw) {
  return String(raw ?? '')
    .trim()
    .split('.')
    .map(seg => seg.trim().replace(/^[`"\[]|[`"\]]$/g, '').toLowerCase())
    .join('.');
}

export function normalizeSqlType(raw) {
  let s = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\s*\(\s*/g, '(')
    .replace(/\s*,\s*/g, ',')
    .replace(/\s*\)\s*/g, ')');
  if (!s) return '';
  s = s.replace(/^character varying\b/, 'varchar');
  s = s.replace(/^nvarchar\b/, 'varchar');
  s = s.replace(/^character\b/, 'char');
  s = s.replace(/^nchar\b/, 'char');
  s = s.replace(/^decimal\b/, 'numeric');
  s = s.replace(/^int8\b/, 'bigint');
  s = s.replace(/^bigserial\b/, 'bigint');
  s = s.replace(/^int4\b/, 'integer');
  s = s.replace(/^serial\b/, 'integer');
  s = s.replace(/^int2\b/, 'smallint');
  s = s.replace(/^smallserial\b/, 'smallint');
  s = s.replace(/^int(?=\(|$|\s)/, 'integer');
  s = s.replace(/^bool\b/, 'boolean');
  s = s.replace(/^timestamptz\b/, 'timestamp with time zone');
  return s.trim();
}

function extractBalancedParen(text, openIdx) {
  let depth = 0;
  let i = openIdx;
  const n = text.length;
  while (i < n) {
    const ch = text[i];
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue; }
        if (text[j] === ch) {
          if (ch === "'" && text[j + 1] === "'") { j += 2; continue; }
          j++;
          break;
        }
        j++;
      }
      i = j;
      continue;
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return { body: text.slice(openIdx + 1, i), endIdx: i };
    }
    i++;
  }
  return null;
}

function extractCheckIn(expr) {
  const m = /\b([A-Za-z_"`\[]\w*[`"\]]?)\s+IN\s*\(([^)]+)\)/i.exec(expr);
  if (!m) return null;
  const column = cleanIdent(m[1]);
  const values = [];
  for (const lit of m[2].matchAll(/'((?:''|[^'])*)'/g)) {
    values.push(lit[1].replace(/''/g, "'"));
  }
  return values.length ? { column, values } : null;
}

function parseColumnType(rest) {
  // Capture SQL type before column constraint keywords.
  const stopRe = /\b(?:NOT\s+NULL|NULL|DEFAULT|PRIMARY\s+KEY|UNIQUE|CHECK|REFERENCES|GENERATED|COMMENT|AUTO_INCREMENT|COLLATE|CONSTRAINT|ON\s+UPDATE)\b/i;
  const m = stopRe.exec(rest);
  const typeSlice = m ? rest.slice(0, m.index) : rest;
  return normalizeSqlType(typeSlice);
}

function parseColumnItem(item) {
  const head = /^([A-Za-z_"`\[][\w"`\]]*)\s+([\s\S]+)$/.exec(item.trim());
  if (!head) return null;
  const name = cleanIdent(head[1]);
  const rest = head[2];
  const type = parseColumnType(rest);
  if (!type) return null;
  const notNull = /\bNOT\s+NULL\b/i.test(rest) || /\bPRIMARY\s+KEY\b/i.test(rest);
  const explicitNull = !/\bNOT\s+NULL\b/i.test(rest) && /\bNULL\b/i.test(rest);
  const fkMatch = /\bREFERENCES\s+([A-Za-z0-9_."`\[]+)\s*\(\s*([A-Za-z0-9_"`\[]+)\s*\)/i.exec(rest);
  const fk = fkMatch ? { targetTable: cleanIdent(fkMatch[1]), targetColumn: cleanIdent(fkMatch[2]) } : null;
  const checks = [];
  const checkMatch = /\bCHECK\s*\(/i.exec(rest);
  if (checkMatch) {
    const paren = extractBalancedParen(rest, rest.indexOf('(', checkMatch.index));
    if (paren) {
      const parsed = extractCheckIn(paren.body);
      if (parsed) checks.push(parsed.values);
    }
  }
  return { name, type, nullable: notNull ? false : explicitNull ? true : true, fk, checks };
}

function versionSegments(file, policy) {
  const base = file.slice(file.lastIndexOf('/') + 1);
  const m = policy.versioned.exec(base);
  if (!m) return null;
  const parts = String(m[1] ?? m[0]).split(/[._]/);
  if (!parts.length || parts.some(p => !/^\d+$/.test(p))) return null;
  while (parts.length > 1 && parts.at(-1) === '0') parts.pop();
  return parts.map(BigInt);
}

function compareVersions(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0n, y = b[i] ?? 0n;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

function collectSqlFilesInDir(dir, prefix = '') {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSqlFilesInDir(full, rel));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.sql')) out.push({ rel, full });
  }
  return out;
}

function repoMigrationFiles(root, repositories, repo, policy) {
  const repoAbs = insideRoot(root, path.resolve(root, repo), 'dir');
  const paths = [];
  const otherRepos = repositories.filter(r => r !== '.');
  for (const p of policy.paths) {
    if (repo === '.') {
      if (!otherRepos.some(r => p === r || p.startsWith(`${r}/`))) paths.push(p);
    } else if (p === repo) {
      paths.push('.');
    } else if (p.startsWith(`${repo}/`)) {
      paths.push(p.slice(repo.length + 1));
    }
  }
  if (repo !== '.' && !paths.length) paths.push('src/main/resources/db/migration');
  const seen = new Set();
  const files = [];
  for (const relDir of paths) {
    const absDir = path.resolve(repoAbs, relDir);
    if (!absDir.startsWith(repoAbs)) continue;
    for (const item of collectSqlFilesInDir(absDir)) {
      const repoRel = relDir === '.' ? item.rel : `${relDir}/${item.rel}`;
      if (seen.has(repoRel)) continue;
      seen.add(repoRel);
      const ver = versionSegments(repoRel, policy);
      if (ver) files.push({ file: repoRel, full: item.full, version: ver });
    }
  }
  files.sort((a, b) => compareVersions(a.version, b.version) || a.file.localeCompare(b.file));
  return files;
}

export function replaySchema(migrationFiles, defaultSchema = '') {
  if (typeof defaultSchema !== 'string' || (defaultSchema && !/^[a-z_][a-z0-9_]*$/.test(defaultSchema))) throw Error('Invalid defaultSchema');
  const qualify = name => {
    const key = cleanIdent(name);
    return defaultSchema && !key.includes('.') ? defaultSchema + '.' + key : key;
  };
  const tables = new Map();
  const ensureTable = tableName => {
    const key = qualify(tableName);
    if (!tables.has(key)) tables.set(key, { name: key, columns: new Map(), foreignKeys: [], checks: [] });
    return tables.get(key);
  };

  for (const { file, full } of migrationFiles) {
    const raw = fs.readFileSync(full, 'utf8');
    const clean = stripSqlComments(raw);
    for (const stmt of splitTopLevel(clean, ';')) {
      const trimmed = stmt.trim();
      const createMatch = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z0-9_."`\[]+)\s*\(/i.exec(trimmed);
      if (createMatch) {
        const paren = extractBalancedParen(trimmed, trimmed.indexOf('(', createMatch[0].length - 1));
        if (!paren) continue;
        const table = ensureTable(createMatch[1]);
        for (const item of splitTopLevel(paren.body, ',')) {
          const upper = item.trim().toUpperCase();
          if (/^(?:CONSTRAINT\s+\S+\s+)?(?:PRIMARY\s+KEY|UNIQUE|INDEX|KEY)\b/.test(upper)) continue;
          if (/^(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\b/.test(upper)) {
            const fk = /\bFOREIGN\s+KEY\s*\(\s*([A-Za-z0-9_"`\[]+)\s*\)\s*REFERENCES\s+([A-Za-z0-9_."`\[]+)\s*\(\s*([A-Za-z0-9_"`\[]+)\s*\)/i.exec(item);
            if (fk) table.foreignKeys.push({ column: cleanIdent(fk[1]), targetTable: cleanIdent(fk[2]), targetColumn: cleanIdent(fk[3]), source: file });
            continue;
          }
          if (/^(?:CONSTRAINT\s+\S+\s+)?CHECK\b/.test(upper)) {
            const parenIdx = item.indexOf('(');
            if (parenIdx !== -1) {
              const inner = extractBalancedParen(item, parenIdx);
              if (inner) {
                const parsed = extractCheckIn(inner.body);
                if (parsed) table.checks.push({ ...parsed, source: file });
              }
            }
            continue;
          }
          const col = parseColumnItem(item);
          if (col) {
            table.columns.set(col.name, { type: col.type, nullable: col.nullable, source: file });
            if (col.fk) table.foreignKeys.push({ column: col.name, ...col.fk, source: file });
            for (const values of col.checks) table.checks.push({ column: col.name, values, source: file });
          }
        }
        continue;
      }

      const dropMatch = /^DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([A-Za-z0-9_."`\[]+)/i.exec(trimmed);
      if (dropMatch) {
        tables.delete(qualify(dropMatch[1]));
        continue;
      }

      const alterMatch = /^ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?([A-Za-z0-9_."`\[]+)\s+([\s\S]+)$/i.exec(trimmed);
      if (alterMatch) {
        const tableKey = qualify(alterMatch[1]);
        const table = ensureTable(tableKey);
        for (const action of splitTopLevel(alterMatch[2], ',')) {
          const act = action.trim();
          const renameTable = /^RENAME\s+TO\s+([A-Za-z0-9_."`\[]+)/i.exec(act);
          if (renameTable) {
            const nextKey = tableKey.includes('.') && !renameTable[1].includes('.')
              ? tableKey.split('.')[0] + '.' + cleanIdent(renameTable[1]) : qualify(renameTable[1]);
            tables.delete(tableKey);
            table.name = nextKey;
            tables.set(nextKey, table);
            continue;
          }
          const addCol = /^ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?(?!(?:CONSTRAINT|PRIMARY|UNIQUE|CHECK|FOREIGN|INDEX|KEY)\b)([\s\S]+)$/i.exec(act);
          if (addCol) {
            const col = parseColumnItem(addCol[1]);
            if (col) {
              table.columns.set(col.name, { type: col.type, nullable: col.nullable, source: file });
              if (col.fk) table.foreignKeys.push({ column: col.name, ...col.fk, source: file });
              for (const values of col.checks) table.checks.push({ column: col.name, values, source: file });
            }
            continue;
          }
          const alterType = /^ALTER\s+(?:COLUMN\s+)?([A-Za-z0-9_"`\[]+)\s+(?:SET\s+DATA\s+)?TYPE\s+([\s\S]+?)(?:\s+USING\b[\s\S]*)?$/i.exec(act);
          if (alterType) {
            const colName = cleanIdent(alterType[1]);
            const existing = table.columns.get(colName) ?? { type: '', nullable: true, source: file };
            existing.type = parseColumnType(alterType[2]);
            existing.source = file;
            table.columns.set(colName, existing);
            continue;
          }
          const setNull = /^ALTER\s+(?:COLUMN\s+)?([A-Za-z0-9_"`\[]+)\s+(SET|DROP)\s+NOT\s+NULL\b/i.exec(act);
          if (setNull) {
            const colName = cleanIdent(setNull[1]);
            const existing = table.columns.get(colName);
            if (existing) existing.nullable = setNull[2].toUpperCase() === 'DROP';
            continue;
          }
          const modifyCol = /^MODIFY\s+(?:COLUMN\s+)?([\s\S]+)$/i.exec(act);
          if (modifyCol) {
            const col = parseColumnItem(modifyCol[1]);
            if (col) table.columns.set(col.name, { type: col.type, nullable: col.nullable, source: file });
            continue;
          }
          const changeCol = /^CHANGE\s+(?:COLUMN\s+)?([A-Za-z0-9_"`\[]+)\s+([\s\S]+)$/i.exec(act);
          if (changeCol) {
            table.columns.delete(cleanIdent(changeCol[1]));
            const col = parseColumnItem(changeCol[2]);
            if (col) table.columns.set(col.name, { type: col.type, nullable: col.nullable, source: file });
            continue;
          }
          const dropCol = /^DROP\s+(?:COLUMN\s+)?(?:IF\s+EXISTS\s+)?([A-Za-z0-9_"`\[]+)/i.exec(act);
          if (dropCol) {
            table.columns.delete(cleanIdent(dropCol[1]));
            continue;
          }
          const renameCol = /^RENAME\s+(?:COLUMN\s+)?([A-Za-z0-9_"`\[]+)\s+TO\s+([A-Za-z0-9_"`\[]+)/i.exec(act);
          if (renameCol) {
            const oldName = cleanIdent(renameCol[1]);
            const newName = cleanIdent(renameCol[2]);
            const existing = table.columns.get(oldName);
            if (existing) {
              table.columns.delete(oldName);
              table.columns.set(newName, existing);
            }
            continue;
          }
          const addFk = /^ADD\s+(?:CONSTRAINT\s+\S+\s+)?FOREIGN\s+KEY\s*\(\s*([A-Za-z0-9_"`\[]+)\s*\)\s*REFERENCES\s+([A-Za-z0-9_."`\[]+)\s*\(\s*([A-Za-z0-9_"`\[]+)\s*\)/i.exec(act);
          if (addFk) {
            table.foreignKeys.push({ column: cleanIdent(addFk[1]), targetTable: cleanIdent(addFk[2]), targetColumn: cleanIdent(addFk[3]), source: file });
            continue;
          }
          const addCheck = /^ADD\s+(?:CONSTRAINT\s+\S+\s+)?CHECK\s*\(/i.exec(act);
          if (addCheck) {
            const paren = extractBalancedParen(act, act.indexOf('(', addCheck.index));
            if (paren) {
              const parsed = extractCheckIn(paren.body);
              if (parsed) table.checks.push({ ...parsed, source: file });
            }
          }
        }
      }
    }
  }
  return tables;
}

function resolveTable(tables, rawName) {
  const key = cleanIdent(rawName);
  if (tables.has(key)) return tables.get(key);
  if (!key.includes('.')) {
    const matches = [...tables.entries()].filter(([k]) => k.endsWith(`.${key}`));
    if (matches.length === 1) return matches[0][1];
  } else {
    const bare = key.split('.').at(-1);
    if (tables.has(bare)) return tables.get(bare);
  }
  return null;
}

function stripJavaComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

function parseJavaEnumValues(filePath, enumName) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const code = stripJavaComments(raw);
  const pattern = enumName
    ? new RegExp(`\\benum\\s+${enumName}\\b[^{]*\\{`)
    : /\benum\s+[A-Za-z_]\w*[^{]*\{/;
  const m = pattern.exec(code);
  if (!m) return null;
  const openIdx = code.indexOf('{', m.index);
  let depth = 0;
  let endIdx = -1;
  for (let i = openIdx; i < code.length; i++) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') {
      depth--;
      if (depth === 0) { endIdx = i; break; }
    }
  }
  if (endIdx === -1) return null;
  const body = code.slice(openIdx + 1, endIdx);
  // Constant list ends at the first top-level semicolon.
  let semiIdx = -1;
  let pDepth = 0;
  let bDepth = 0;
  let inStr = null;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'") { inStr = ch; continue; }
    if (ch === '(') pDepth++;
    else if (ch === ')' && pDepth > 0) pDepth--;
    else if (ch === '{') bDepth++;
    else if (ch === '}' && bDepth > 0) bDepth--;
    else if (ch === ';' && pDepth === 0 && bDepth === 0) { semiIdx = i; break; }
  }
  const constSection = (semiIdx >= 0 ? body.slice(0, semiIdx) : body).trim();
  const entries = splitTopLevel(constSection, ',');
  const values = [];
  let sawExplicitString = false;
  for (const entry of entries) {
    const cleaned = entry.replace(/@[A-Za-z_][\w.]*(?:\([^)]*\))?\s*/g, '').trim();
    const ident = /^([A-Za-z_]\w*)/.exec(cleaned)?.[1];
    if (!ident) continue;
    const argsMatch = /^[A-Za-z_]\w*\s*\(([\s\S]*)\)/.exec(cleaned);
    let wire = null;
    if (argsMatch) {
      const strLit = /"((?:\\.|[^"\\])*)"/.exec(argsMatch[1]);
      if (strLit) {
        wire = strLit[1];
        sawExplicitString = true;
      }
    }
    values.push({ constant: ident, wire });
  }
  return values.map(v => (sawExplicitString && v.wire !== null ? v.wire : v.constant));
}

function sameTableRef(a, b) {
  const ca = cleanIdent(a), cb = cleanIdent(b);
  return ca === cb || ca.split('.').at(-1) === cb.split('.').at(-1);
}

export function reviewFields(root, repositories, { executeSuite = false } = {}) {
  const errors = [];
  const warnings = [];
  const report = {
    ok: false,
    status: null,
    concepts: [],
    schemas: {},
    execution: null,
    errors,
    warnings
  };

  try {
    const config = readJson(root, '.ai/field-registry.json');
    if (config.schemaVersion !== 1 || !Array.isArray(config.concepts)) {
      throw Error('Invalid field registry schema');
    }
    report.status = config.status;

    if (config.status === 'pending') {
      errors.push('Confirm the shared field registry or mark it not-applicable');
      report.ok = false;
      return report;
    }

    const policy = migrationPolicy(root);
    const schemas = new Map();
    for (const repo of repositories) {
      const files = repoMigrationFiles(root, repositories, repo, policy);
      const schema = replaySchema(files,config.defaultSchema);
      schemas.set(repo, schema);
      report.schemas[repo] = {
        migrations: files.map(f => f.file),
        tables: [...schema.keys()]
      };
    }

    if (config.status === 'not-applicable') {
      if (!validString(config.reason) || config.concepts.length) {
        errors.push('Field registry exclusion requires a reason and an empty concepts list');
      }
      for (const [repo, schema] of schemas) {
        for (const [tableName, table] of schema) {
          if (executeSuite) for (const col of table.columns.keys()) {
            if (col.endsWith('_id')) errors.push(`Cannot exclude field registry with logical reference candidate ${repo}:${tableName}.${col}`);
          }
          if (table.foreignKeys.length) {
            errors.push(`Field registry marked not-applicable but ${repo} ${tableName} defines foreign key(s)`);
          }
          if (table.checks.length) {
            errors.push(`Field registry marked not-applicable but ${repo} ${tableName} defines CHECK IN constraint(s)`);
          }
        }
      }
      report.ok = errors.length === 0;
      return report;
    }

    if (config.status !== 'confirmed' || !config.concepts.length) {
      throw Error('Confirm the field registry with at least one concept or mark it not-applicable');
    }

    const ignored = new Set(
      (Array.isArray(config.ignoredColumns) ? config.ignoredColumns : []).map(x => cleanIdent(x))
    );
    const registeredCols = new Set();
    const markRegistered = (repo, table, column) => {
      const t = cleanIdent(table);
      const c = cleanIdent(column);
      registeredCols.add(`${repo}:${t}.${c}`);
      registeredCols.add(`${repo}:${t.split('.').at(-1)}.${c}`);
    };
    const isRegisteredOrIgnored = (repo, table, column) => {
      const t = cleanIdent(table);
      const c = cleanIdent(column);
      const bare = t.split('.').at(-1);
      return (
        registeredCols.has(`${repo}:${t}.${c}`) ||
        registeredCols.has(`${repo}:${bare}.${c}`) ||
        ignored.has(`${repo}:${t}.${c}`) ||
        ignored.has(`${repo}:${bare}.${c}`) ||
        ignored.has(`${t}.${c}`) ||
        ignored.has(`${bare}.${c}`) ||
        ignored.has(c)
      );
    };

    const conceptIds = new Set();
    const caseIds = new Set();
    for (const concept of config.concepts) {
      if (!concept || !validString(concept.id) || !['reference', 'enum', 'shared-column'].includes(concept.kind) || !validString(concept.type)) {
        throw Error('Each field concept needs id, kind (reference|enum|shared-column) and type');
      }
      if (conceptIds.has(concept.id)) errors.push(`Duplicate field concept id: ${concept.id}`);
      conceptIds.add(concept.id);

      const expectedType = normalizeSqlType(concept.type);
      const auth = concept.authoritative;
      if (!auth || !validString(auth.repo) || !validString(auth.table) || !validString(auth.column)) {
        throw Error(`Concept ${concept.id} is missing authoritative repo, table and column`);
      }
      if (!schemas.has(auth.repo)) {
        errors.push(`Concept ${concept.id} authoritative repo not declared or unavailable: ${auth.repo}`);
        continue;
      }

      const authTable = resolveTable(schemas.get(auth.repo), auth.table);
      const authColName = cleanIdent(auth.column);
      const authCol = authTable?.columns.get(authColName) ?? null;
      markRegistered(auth.repo, auth.table, auth.column);

      if (!authCol) {
        errors.push(`Concept ${concept.id}: missing authoritative column ${auth.repo}:${auth.table}.${auth.column}`);
      } else {
        if (authCol.type !== expectedType) {
          errors.push(`Concept ${concept.id}: authoritative ${auth.repo}:${auth.table}.${auth.column} has type ${authCol.type}, expected ${expectedType}`);
        }
        if (typeof concept.nullable === 'boolean' && authCol.nullable !== concept.nullable) {
          errors.push(`Concept ${concept.id}: authoritative ${auth.repo}:${auth.table}.${auth.column} nullable=${authCol.nullable}, expected ${concept.nullable}`);
        }
      }

      const refs = Array.isArray(concept.references) ? concept.references : [];
      if (concept.kind === 'reference' && !refs.length) {
        errors.push(`Concept ${concept.id} of kind reference must declare at least one reference column`);
      }

      const refSummaries = [];
      for (const ref of refs) {
        if (!ref || !validString(ref.repo) || !validString(ref.table) || !validString(ref.column)) {
          throw Error(`Concept ${concept.id} has an invalid reference entry`);
        }
        if (!schemas.has(ref.repo)) {
          errors.push(`Concept ${concept.id} reference repo not declared or unavailable: ${ref.repo}`);
          continue;
        }
        markRegistered(ref.repo, ref.table, ref.column);
        const refTable = resolveTable(schemas.get(ref.repo), ref.table);
        const refCol = refTable?.columns.get(cleanIdent(ref.column)) ?? null;
        if (!refCol) {
          errors.push(`Concept ${concept.id}: missing reference column ${ref.repo}:${ref.table}.${ref.column}`);
        } else {
          if (refCol.type !== expectedType) {
            errors.push(`Concept ${concept.id}: reference ${ref.repo}:${ref.table}.${ref.column} has type ${refCol.type}, expected ${expectedType}`);
          }
          if (typeof ref.nullable === 'boolean' && refCol.nullable !== ref.nullable) {
            errors.push(`Concept ${concept.id}: reference ${ref.repo}:${ref.table}.${ref.column} nullable=${refCol.nullable}, expected ${ref.nullable}`);
          }
        }
        if (Array.isArray(ref.scopeColumns)) {
          for (const sc of ref.scopeColumns) {
            const scope = authTable?.columns.get(cleanIdent(sc));
            const local = refTable?.columns.get(cleanIdent(sc));
            if (!scope || (local && local.type !== scope.type)) {
              errors.push(`Concept ${concept.id}: missing or incompatible authoritative scopeColumn ${sc}`);
            }
            if (!local) {
              errors.push(`Concept ${concept.id}: reference ${ref.repo}:${ref.table} is missing scopeColumn ${sc}`);
            }
          }
        }
        refSummaries.push({ ...ref, actualType: refCol?.type ?? null, actualNullable: refCol?.nullable ?? null });
      }

      if (concept.kind === 'enum' || Array.isArray(concept.enumValues)) {
        if (!Array.isArray(concept.enumValues) || !concept.enumValues.length) {
          errors.push(`Concept ${concept.id}: enum concept must declare non-empty enumValues`);
        } else {
          const allowedSet = new Set(concept.enumValues.map(String));
          const allTargets = [auth, ...refs];
          for (const target of allTargets) {
            const tObj = schemas.get(target.repo) ? resolveTable(schemas.get(target.repo), target.table) : null;
            if (!tObj) continue;
            const colChecks = tObj.checks.filter(ch => ch.column === cleanIdent(target.column));
            for (const ch of colChecks) {
              const checkSet = new Set(ch.values);
              const missingInCheck = [...allowedSet].filter(v => !checkSet.has(v));
              const extraInCheck = [...checkSet].filter(v => !allowedSet.has(v));
              if (missingInCheck.length || extraInCheck.length) {
                errors.push(`Concept ${concept.id}: SQL CHECK on ${target.repo}:${target.table}.${target.column} (${ch.source}) disagrees with enumValues (missing: [${missingInCheck.join(',')}], extra: [${extraInCheck.join(',')}])`);
              }
            }
          }
          if (concept.javaEnum) {
            const je = concept.javaEnum;
            if (!validString(je.repo) || !validString(je.file)) {
              throw Error(`Concept ${concept.id} javaEnum requires repo and file`);
            }
            const repoDir = insideRoot(root, path.resolve(root, je.repo), 'dir');
            const javaAbs = insideRoot(repoDir, path.resolve(repoDir, je.file), 'file');
            const parsedValues = parseJavaEnumValues(javaAbs, je.enumName);
            if (!parsedValues) {
              errors.push(`Concept ${concept.id}: could not parse Java enum in ${je.repo}/${je.file}`);
            } else {
              const javaSet = new Set(parsedValues);
              const missingInJava = [...allowedSet].filter(v => !javaSet.has(v));
              const extraInJava = [...javaSet].filter(v => !allowedSet.has(v));
              if (missingInJava.length || extraInJava.length) {
                errors.push(`Concept ${concept.id}: Java enum ${je.repo}/${je.file} disagrees with enumValues (missing: [${missingInJava.join(',')}], extra: [${extraInJava.join(',')}])`);
              }
            }
          }
        }
      }

      if (executeSuite && !validString(concept.testCase)) errors.push(`Concept ${concept.id}: missing testCase`);
      if (validString(concept.testCase)) {
        if (caseIds.has(concept.testCase)) errors.push(`Duplicate field testCase: ${concept.testCase}`);
        caseIds.add(concept.testCase);
      }
      report.concepts.push({
        id: concept.id,
        kind: concept.kind,
        expectedType,
        authoritative: { ...auth, actualType: authCol?.type ?? null, actualNullable: authCol?.nullable ?? null },
        references: refSummaries
      });
    }

    // Detect unregistered foreign keys, CHECK IN constraints, or *_id columns in migrations.
    const discoverIds = executeSuite || config.discoverIdColumns !== false;
    for (const [repo, schema] of schemas) {
      for (const [tableName, table] of schema) {
        for (const fk of table.foreignKeys) {
          if (!isRegisteredOrIgnored(repo, tableName, fk.column)) {
            errors.push(`Unregistered foreign key column ${repo}:${tableName}.${fk.column} (${fk.source}) -> ${fk.targetTable}.${fk.targetColumn}`);
          }
        }
        for (const ch of table.checks) {
          if (!isRegisteredOrIgnored(repo, tableName, ch.column)) {
            errors.push(`Unregistered SQL CHECK enum constraint on ${repo}:${tableName}.${ch.column} (${ch.source})`);
          }
        }
        if (discoverIds) {
          for (const [colName, col] of table.columns) {
            if (colName !== 'id' && colName.endsWith('_id') && !isRegisteredOrIgnored(repo, tableName, colName)) {
              const isSelfScope = colName === 'tenant_id' && config.ignoreTenantId !== false;
              if (!isSelfScope) {
                (executeSuite ? errors : warnings).push(`Unregistered *_id column ${repo}:${tableName}.${colName} (${col.source})`);
              }
            }
          }
        }
      }
    }

    // Direct read-only probes supplement the project verification suite.
    if (executeSuite) {
      if (validString(config.suite)) {
        const verification = readJson(root, '.ai/verification.json');
        const suite = verification.suites?.find(item => item.id === config.suite);
        if (suite?.kind !== 'test' || !Array.isArray(suite.expectedCases) ||
            [...caseIds].some(id => !suite.expectedCases.includes(id))) {
          errors.push('The DB verification suite must require every field consistency JUnit case in expectedCases');
        }
        if (errors.length === 0) {
          if (config.live !== undefined) report.live = liveFields(config.live, report.concepts, normalizeSqlType);
          const run = verify(root, { run: true, suite: config.suite });
          const result = run.results[0];
          report.execution = { id: result.id, status: result.status, executed: result.executed, failures: result.failures, skips: result.skips, missing: result.missing, reports: result.reports, problems: result.problems };
          if (!run.ok || result.skips) errors.push('Field verification suite failed, skipped cases or produced incomplete evidence');
        }
      } else {
        errors.push('Confirmed fields require a DB verification suite in .ai/field-registry.json');
      }
    }
  } catch (error) {
    errors.push(error.code === 'ENOENT' ? 'Missing field registry or verification configuration' : error.message);
  }

  report.ok = errors.length === 0;
  return report;
}

export { sameTableRef };
