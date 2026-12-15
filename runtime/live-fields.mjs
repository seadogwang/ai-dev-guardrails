import { spawnSync } from 'node:child_process';

function ident(s) {
  if (typeof s !== 'string' || !/^[a-z_][a-z0-9_]*$/.test(s)) throw Error('Expected lowercase SQL identifier');
  return s;
}

// All values are identifiers validated before interpolation. Credentials come from the
// runner's PG service file or MySQL login path, never from the repository or reports.
export function livePlan(config, concepts) {
  const pg = config.dialect === 'postgresql';
  if (!pg && config.dialect !== 'mysql') throw Error('Unsupported live database dialect');
  const quote = n => (pg ? '"' : '\x60') + ident(n) + (pg ? '"' : '\x60');
  function address(ref) {
    const parts = ref.table.split('.');
    if (parts.length > 2) throw Error('Expected schema.table or table');
    const table = ident(parts.pop()), schema = ident(parts.pop() ?? config.schemas?.[ref.repo]);
    return { table, schema, sql: quote(schema) + '.' + quote(table), col: quote(ref.column) };
  }
  const checks = [];
  for (const c of concepts) {
    const home = address(c.authoritative);
    for (const r of [c.authoritative, ...c.references]) {
      const a = address(r);
      const label = c.id + ' ' + a.schema + '.' + a.table + '.' + r.column;
      const type = pg ? 'data_type' : 'column_type';
      const sql = 'SELECT ' + type + ',coalesce(character_maximum_length,0),coalesce(numeric_precision,0),coalesce(numeric_scale,0),is_nullable FROM information_schema.columns WHERE table_schema = ' +
        "'" + a.schema + "' AND table_name = '" + a.table + "' AND column_name = '" + ident(r.column) + "'";
      checks.push({label, sql, type:c.expectedType, nullable:r.actualNullable});
      if (r === c.authoritative || c.kind !== 'reference') continue;
      const join = ['a.' + home.col + '=r.' + a.col, ...(r.scopeColumns ?? []).map(k => 'a.' + quote(k) + '=r.' + quote(k))];
      checks.push({label, orphan:true, sql:'SELECT 1 FROM ' + a.sql + ' r WHERE r.' + a.col +
        ' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ' + home.sql + ' a WHERE ' + join.join(' AND ') + ') LIMIT 1'});
    }
  }
  if (!checks.length) throw Error('Empty live database plan');
  return checks;
}

export function liveFields(config, concepts, normalize, run = spawnSync) {
  const pg = config.dialect === 'postgresql';
  const profile = process.env.AI_DB_PROFILE;
  if (!profile || !/^[\w.-]+$/.test(profile)) throw Error('Set AI_DB_PROFILE to an isolated read-only database profile');
  const plan = livePlan(config, concepts);
  for (const check of plan) {
    const query = 'START TRANSACTION READ ONLY;\n' + check.sql + ';\nROLLBACK;\n';
    const args = pg ? ['-X','-qAt','-F','\t','-w','-v','ON_ERROR_STOP=1','service=' + profile]
      : ['--login-path=' + profile,'--batch','--skip-column-names','--raw','--skip-reconnect'];
    const result = run(pg ? 'psql' : 'mysql', args, {input:query, encoding:'utf8', timeout:30000, windowsHide:true});
    if (result.error || result.status !== 0 || result.stderr?.trim()) throw Error('Live DB client failed: ' + check.label);
    const output = result.stdout.trim();
    if (check.orphan) {
      if (output) throw Error('Orphan reference: ' + check.label);
      continue;
    }
    const row = output.split('\t');
    if (row.length !== 5 || !/^(YES|NO)$/.test(row[4])) throw Error('Missing or ambiguous live column: ' + check.label);
    let type = normalize(row[0]);
    if (/^(varchar|char)$/.test(type) && +row[1]) type += '(' + row[1] + ')';
    if (type === 'numeric' && +row[2]) type += '(' + row[2] + ',' + row[3] + ')';
    if (type !== check.type || (row[4] === 'YES') !== check.nullable)
      throw Error('Live type or nullability mismatch: ' + check.label + ' (' + type + ', nullable=' + row[4] + ')');
  }
  return { checks:plan.length, passed:true };
}
