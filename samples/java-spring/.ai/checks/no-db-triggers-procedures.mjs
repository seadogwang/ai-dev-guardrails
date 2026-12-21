#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

function argValue(flag) {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : null;
}

const root = path.resolve(argValue('--root') ?? process.cwd());
const filesArg = argValue('--files');

function collectSqlFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSqlFiles(full, out);
    else if (entry.isFile() && /\.sql$/i.test(entry.name)) out.push(full);
  }
  return out;
}

function migrationFiles() {
  const config = path.join(root, '.ai/gates/config.json');
  const dirs = fs.existsSync(config)
    ? JSON.parse(fs.readFileSync(config, 'utf8').replace(/^\uFEFF/, '')).migrations?.paths
    : undefined;
  if (dirs !== undefined && !Array.isArray(dirs)) throw Error('Invalid migration paths');
  const files = new Set();
  for (const dir of dirs?.length ? dirs : ['src/main/resources/db/migration']) {
    if (typeof dir !== 'string' || !dir.trim() || path.isAbsolute(dir) || dir.split(/[\\/]/).includes('..'))
      throw Error('Invalid migration directory');
    const folder = path.resolve(root, dir);
    if (!fs.existsSync(folder)) continue;
    const relative = path.relative(fs.realpathSync(root), fs.realpathSync(folder));
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw Error('Migration directory outside root');
    for (const file of collectSqlFiles(folder)) files.add(file);
  }
  return [...files];
}

const targets = filesArg !== null
  ? filesArg
      .split(';')
      .map((p) => p.trim())
      .filter((p) => p && /\.sql$/i.test(p))
      .map((p) => path.resolve(root, p))
      .filter((p) => fs.existsSync(p))
  : migrationFiles();

const PATTERN = /\bCREATE\s+(?:OR\s+REPLACE\s+)?(?:DEFINER\s*=\s*\S+\s+)?(TRIGGER|PROCEDURE|FUNCTION)\b/i;
const findings = [];

for (const filePath of targets) {
  const rel = path.relative(root, filePath).replaceAll('\\', '/');
  const raw = fs.readFileSync(filePath, 'utf8');
  // Strip block comments while preserving line numbers
  const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const lines = stripped.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const noLineComment = lines[i].replace(/--.*$/, '');
    const match = PATTERN.exec(noLineComment);
    if (match) {
      const kind = /^trigger$/i.test(match[1]) ? 'TRIGGER' : /^procedure$/i.test(match[1]) ? 'PROCEDURE' : 'FUNCTION';
      findings.push({
        file: rel,
        line: i + 1,
        severity: 'error',
        message: `Prohibited database ${kind}: move logic to Java application/persistence layer instead of CREATE ${kind}.`,
      });
    }
  }
}

console.log(JSON.stringify({ findings }));
