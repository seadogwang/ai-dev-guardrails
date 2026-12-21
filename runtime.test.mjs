import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { initialize } from './init.mjs';
import { check } from './runtime/check.mjs';
import { scan,candidates,decorate } from './runtime/scan.mjs';
import { verify,junit } from './runtime/verify.mjs';
import { gate } from './runtime/gate.mjs';
import { ship } from './runtime/ship.mjs';
import { adoptCi } from './runtime/ci.mjs';
import { reviewMessages } from './runtime/message-review.mjs';
import { reviewFields } from './runtime/field-review.mjs';
import { reviewContracts } from './runtime/contract-review.mjs';
import { shape, wireReview } from './runtime/wire-review.mjs';
import { trend } from './runtime/repository-review.mjs';
import { liveFields, livePlan } from './runtime/live-fields.mjs';
import { normalizeSqlType, replaySchema } from './runtime/field-review.mjs';
import { policy } from './runtime/policy.mjs';
import { sync,START,END,CHILD_START,CHILD_END } from './runtime/sync.mjs';
import { hash,exceptions,safe,parseJson } from './runtime/lib.mjs';
import { topics } from './catalog.mjs';

function shellForHook() {
  if (process.platform !== 'win32') return 'sh';
  const gitExec = spawnSync('git', ['--exec-path'], { encoding: 'utf8', windowsHide: true });
  const execPath = gitExec.stdout?.trim();
  if (execPath) {
    const candidate = path.resolve(execPath, '../../../bin/sh.exe');
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'sh';
}

function fixture(t,profiles=['backend','frontend']) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ai-system-test-'));
  t.after(()=>{
    const absolute=path.resolve(root),prefix=path.resolve(os.tmpdir())+path.sep;
    assert.ok(absolute.startsWith(prefix)&&path.basename(absolute).startsWith('ai-system-test-'));
    fs.rmSync(absolute,{recursive:true,force:true});
  });
  const config={schemaVersion:1,name:'Fixture',language:'English',repositoryMode:'single',modules:[{path:'.',role:'fixture'}],stack:[],commands:[],profiles,clients:['agents','claude'],decisions:[],sources:[],workflow:'spec'};
  initialize({config,target:root,write:true});
  return root;
}
function json(root,p,data){fs.writeFileSync(path.join(root,p),JSON.stringify(data,null,2)+'\n');}
function read(root,p){return JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));}
function git(root,...args){const argv=args[0]==='commit'?['-c',`core.hooksPath=${path.join(root,'.git','disabled-fixture-hooks')}`,'-c','commit.gpgsign=false',...args]:args;const r=spawnSync('git',argv,{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,0,`fixture Git ${args[0]} failed: ${r.stderr}`);return r.stdout.trim();}
function repo(root){git(root,'init','-q');git(root,'config','user.email','fixture@example.invalid');git(root,'config','user.name','Fixture');git(root,'config','core.autocrlf','false');git(root,'add','.');git(root,'commit','-qm','baseline');}
function suite(root,xml,{expected=[],stale=false,exit=0}={}) {
  fs.mkdirSync(path.join(root,'reports'),{recursive:true});
  // A real suite creates its own output directory; a fixture that relies on one existing would
  // pass for the wrong reason after a reset or a clean checkout.
  const script=stale?'process.exit(0)':`require('node:fs').mkdirSync('reports',{recursive:true});require('node:fs').writeFileSync('reports/result.xml',${JSON.stringify(xml)});process.exit(${exit});`;
  if(stale){fs.writeFileSync(path.join(root,'reports/result.xml'),xml);fs.utimesSync(path.join(root,'reports/result.xml'),new Date(1),new Date(1));}
  json(root,'.ai/verification.json',{schemaVersion:1,suites:[{id:'unit',kind:'test',cwd:'.',executable:process.execPath,args:['-e',script],reports:['reports'],expectedCases:expected,discoveryEvidence:'Fixture expected test inventory explicitly recorded.'}]});
}
const pass='<testsuite tests="1"><testcase classname="Example" name="works"/></testsuite>';

test('full generation registers all capabilities, rules, workflows and tools; no false readiness',t=>{
  const root=fixture(t),result=check(root);
  assert.equal(result.ok,true,JSON.stringify(result.errors));
  assert.ok(result.pending.length>=12);assert.equal(check(root,{ready:true}).ok,false);
  const r=read(root,'.ai/registry.json');
  for(const topic of topics)assert.ok(r.assets.includes(topic.path));
  for(const p of ['.ai/tools/scan.mjs','.ai/tools/verify.mjs','.ai/hooks/pre-push','.ai/workflows/audit.md','.ai/skills/kiro-spec-impl/SKILL.md'])assert.ok(r.assets.includes(p));
  assert.ok(fs.readFileSync(path.join(root,'AGENTS.md'),'utf8').includes(START));
});
test('missing canonical instructions and scattered legacy operating sources fail checks',t=>{
  const root=fixture(t);fs.writeFileSync(path.join(root,'.ai/rules/core.md'),'duplicate instructions');
  assert.ok(check(root).errors.some(e=>e.includes('Scattered legacy')));
  fs.unlinkSync(path.join(root,'.ai/rules/core.md'));
  const registry=read(root,'.ai/registry.json');registry.instructionSources=[];json(root,'.ai/registry.json',registry);
  assert.ok(check(root).errors.some(e=>e.includes('instructionSources')));
});
test('workspace rejects concrete files but remains applicable when new implementation is added',t=>{
  const root=fixture(t),p=path.join(root,'.ai/instructions/workspace.md');
  fs.mkdirSync(path.join(root,'new-feature'));fs.writeFileSync(path.join(root,'new-feature/NewService.java'),'// future code');
  assert.equal(check(root).ok,true);
  fs.appendFileSync(p,'\nOnly implementation: new-feature/NewService.java\n');
  assert.ok(check(root).errors.some(e=>e.includes('concrete file references')));
});
test('excluded profile remains visible with a reason; tooling always generated',t=>{
  const root=fixture(t,[]),r=read(root,'.ai/registry.json');
  assert.equal(r.capabilities.find(c=>c.id==='data').status,'not-applicable');
  assert.ok(r.capabilities.find(c=>c.id==='data').reason);
  assert.ok(fs.existsSync(path.join(root,'.ai/tools/check.mjs')));
  // The always-generated NORM topic links to the SQL topic, which a project without the backend profile
  // does not receive. That reference is excluded, not broken, and must not fail the check.
  assert.ok(!fs.existsSync(path.join(root,'.ai/rules/topics/sql-functions-triggers.md')));
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
});
test('missing capability, broken route and removed asset fail integrity',t=>{
  const root=fixture(t),r=read(root,'.ai/registry.json');
  r.capabilities=r.capabilities.filter(c=>c.id!=='logging');
  r.routes.push({id:'bad',read:['.ai/missing.md']});json(root,'.ai/registry.json',r);
  fs.unlinkSync(path.join(root,'.ai/tools/scan.mjs'));
  const result=check(root);assert.equal(result.ok,false);assert.ok(result.errors.length>=3);
});
test('missing/unknown coverage and stale completeness declaration fail',t=>{
  const root=fixture(t),c=read(root,'.ai/coverage.json');c.records.shift();c.records.push({id:'imaginary'});json(root,'.ai/coverage.json',c);
  fs.writeFileSync(path.join(root,'.ai/assessment.md'),'Everything complete.');
  const result=check(root);assert.equal(result.ok,false);assert.ok(result.errors.some(e=>e.includes('completeness')));
});
test('link escapes, unsafe paths and invalid exceptions fail without reading outside',t=>{
  const root=fixture(t);fs.appendFileSync(path.join(root,'.ai/README.md'),'\n[bad](../../outside.md)\n');
  assert.equal(check(root).ok,false);assert.throws(()=>safe(root,'../outside'),/Unsafe|escapes/);
  assert.throws(()=>safe(root,'C:/outside'),/Unsafe/);
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[{rule:'X'}]});assert.throws(()=>exceptions(root),/Invalid/);
});
test('entrypoint sync preserves user text and refuses malformed markers before mutation',t=>{
  const root=fixture(t),p=path.join(root,'AGENTS.md');
  fs.writeFileSync(p,'user-prefix\n'+fs.readFileSync(p,'utf8')+'user-suffix\n');
  const c=read(root,'.ai/project.json');c.name='Renamed';json(root,'.ai/project.json',c);
  assert.equal(sync(root).mode,'preview');assert.ok(!fs.readFileSync(p,'utf8').includes('# Renamed'));
  sync(root,{write:true});assert.ok(fs.readFileSync(p,'utf8').startsWith('user-prefix'));assert.ok(fs.readFileSync(p,'utf8').endsWith('user-suffix\n'));
  const before=fs.readFileSync(p,'utf8');fs.appendFileSync(path.join(root,'CLAUDE.md'),END);
  assert.throws(()=>sync(root,{write:true}),/malformed/);assert.equal(fs.readFileSync(p,'utf8'),before);
});
test('candidate scanner distinguishes benign and risky text; never returns source values',()=>{
  assert.equal(candidates('logger.info("accepted id={}", id);','a.java').length,0);
  assert.ok(candidates('e.printStackTrace();','a.java').some(f=>f.rule==='LOG-PRINT'));
  assert.ok(candidates('logger.error(e.getMessage());','a.java').some(f=>f.rule==='LOG-MESSAGE'));
  assert.ok(candidates('catch (Exception e) {}','a.java').some(f=>f.rule==='EMPTY-CATCH'));
  assert.ok(candidates('select ${column}','a.xml').some(f=>f.rule==='SQL-DYNAMIC'));
  const secret='synthetic-'+ 'x'.repeat(20),findings=candidates('password="'+secret+'"','a.properties');
  // The family is split into named rules so a blocked author can see which shape was hit.
  assert.deepEqual(findings.map(f=>f.rule),['SECRET-ASSIGNMENT']);assert.ok(!JSON.stringify(findings).includes(secret));
});

// ---- 4.15: code normalization. Three strengths, set by the user: SQL case functions are a review
// candidate; case conversions need a description and a human before they pass; new database routines
// and turning a missing value into an empty string are forbidden. ----
test('code normalization rules: each shape is caught, at the strength that was decided, and nothing else',()=>{
  const rules=text=>candidates(text,'src/main/java/com/x/A.java').map(f=>f.rule+':'+f.severity);
  // Case conversion and case-insensitive comparison: review, never blocking.
  assert.deepEqual(rules('String key = "order_" + status.toUpperCase();'),['CODE-CASE-CONVERSION:review']);
  assert.deepEqual(rules('if (a.equalsIgnoreCase(b)) return;'),['CODE-CASE-INSENSITIVE:review']);
  assert.deepEqual(rules('String s = input.toLowerCase(Locale.ROOT);'),['CODE-CASE-CONVERSION:review']);
  // An explicit locale is still a conversion the reader must be told about; it is not a way round the rule.
  assert.deepEqual(rules('String s = input.toUpperCase(Locale.ROOT);'),['CODE-CASE-CONVERSION:review']);
  // A method reference is also a conversion point; the rule must not depend on the call spelling.
  assert.deepEqual(rules('Function<String, String> lower = String::toLowerCase;'),['CODE-CASE-CONVERSION:review']);
  assert.deepEqual(rules('values.stream().map(String::toUpperCase).toList();'),['CODE-CASE-CONVERSION:review']);
  // SQL case functions in Java text, mapper XML and DDL alike. They are info: reported, never a reason to stop.
  assert.deepEqual(candidates('WHERE lower(campaign_code) = lower(#{code})','src/main/resources/mapper/CampaignMapper.xml').map(f=>f.rule+':'+f.severity),['CODE-SQL-CASE-FUNCTION:info']);
  assert.deepEqual(candidates('SELECT name FROM t WHERE UPPER(name) = UPPER(?)','src/main/java/com/x/A.java').map(f=>f.rule+':'+f.severity),['CODE-SQL-CASE-FUNCTION:info']);
  // A unique index that depends on lower() is a case function. It is not a routine, so it is info, never blocking.
  assert.deepEqual(candidates('CREATE UNIQUE INDEX ix ON t (lower(email));','db/V2__x.sql').map(f=>f.rule+':'+f.severity),['CODE-SQL-CASE-FUNCTION:info']);
  assert.deepEqual(candidates('SELECT count(*) FROM t WHERE name ILIKE ?;','db/V3__x.sql').map(f=>f.rule+':'+f.severity),['CODE-SQL-CASE-FUNCTION:info','SQL-AGGREGATE:info']);
  // New database routines and a missing value turned into an empty string: forbidden.
  assert.deepEqual(candidates('CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;','db/V4__x.sql').map(f=>f.rule+':'+f.severity),['CODE-DB-ROUTINE:blocking']);
  assert.deepEqual(candidates('CREATE TRIGGER trg BEFORE UPDATE ON t FOR EACH ROW EXECUTE FUNCTION set_updated_at();','db/V5__x.sql').map(f=>f.rule+':'+f.severity),['CODE-DB-ROUTINE:blocking']);
  assert.deepEqual(rules('String name = node.asText("");'),['CODE-MISSING-TO-EMPTY:blocking']);
  // Dropping a routine is not creating one. Dropping and recreating in one statement is: CREATE OR REPLACE.
  assert.deepEqual(candidates('DROP FUNCTION f(integer);','db/V6__x.sql'),[]);
  assert.deepEqual(candidates('DROP FUNCTION IF EXISTS f(integer);\nCREATE OR REPLACE FUNCTION f(integer) RETURNS int AS $$ BEGIN RETURN 1; END; $$ LANGUAGE plpgsql;','db/V6__x.sql').map(f=>[f.rule,f.line]),[['CODE-DB-ROUTINE',2]]);
  // A word that merely contains the function name, a column named like it, or a bound parameter: not a finding.
  assert.deepEqual(candidates('SELECT lower_left, upper_bound FROM t WHERE id = ?;','db/V7__x.sql'),[]);
  assert.deepEqual(candidates('SELECT id FROM t WHERE lower_id = ?;','db/V8__x.sql'),[]);
  assert.deepEqual(candidates('logger.debug("upper limit reached");','a.java'),[]);
  // The rules read code, not prose about code: a design note quoting the bad pattern is not a violation.
  assert.deepEqual(candidates('Do not write `status.toUpperCase()` or `lower(code)`; use the contract library.','docs/design/normalization.md'),[]);
  assert.deepEqual(candidates('"example": "x.toUpperCase()"','docs/example.json'),[]);
  // Text substitution and the other rules are untouched by the new family.
  assert.deepEqual(rules('String x = String.format("%s", y);'),[]);
});
test('an info finding is reported and never stops anything, in every mode, with or without an exception',t=>{
  const root=fixture(t,[]);repo(root);
  fs.mkdirSync(path.join(root,'src/main/resources/mapper'),{recursive:true});
  // One info line and, for contrast, one review line in another file.
  fs.writeFileSync(path.join(root,'src/main/resources/mapper/CampaignMapper.xml'),'<select>WHERE lower(code) = #{code}</select>\n');
  fs.writeFileSync(path.join(root,'Other.java'),'class Other { String k = s.toUpperCase(); }\n');
  git(root,'add','.');git(root,'commit','-qm','c');
  const byRule=strict=>scan(root,{all:true,strict}).findings.map(f=>f.rule+'='+f.status).sort();
  // Not strict: both are listed, the scan passes.
  let r=scan(root,{all:true});assert.equal(r.ok,true);assert.deepEqual(byRule(false),['CODE-CASE-CONVERSION=candidate','CODE-SQL-CASE-FUNCTION=candidate']);
  // Strict: the case conversion stops the scan; the info line is listed and is not what stopped it.
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,false);
  assert.deepEqual(r.findings.filter(f=>f.status==='candidate'&&f.severity!=='info').map(f=>f.rule),['CODE-CASE-CONVERSION']);
  assert.equal(r.findings.filter(f=>f.severity==='info').length,1,'the info line is still reported under strict');
  // Remove the review line: the info line alone passes even strict. No exception was needed for it.
  fs.unlinkSync(path.join(root,'Other.java'));git(root,'add','.');git(root,'commit','-qm','d');
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,true);assert.deepEqual(r.findings.map(f=>[f.rule,f.severity,f.status]),[['CODE-SQL-CASE-FUNCTION','info','candidate']]);
  assert.ok(decorate(r.findings)[0].advice,'an info finding still carries advice');
  // The same finding through the commit hook, which runs strict: the commit goes through and the line is in the report.
  fs.writeFileSync(path.join(root,'src/main/resources/mapper/OtherMapper.xml'),'<select>WHERE UPPER(name) = #{name}</select>\n');git(root,'add','.');
  const g=gate(root,'pre-commit');assert.equal(g.ok,true,JSON.stringify(g.summary));
  assert.ok(g.summary.some(s=>s.includes('OtherMapper.xml:1')&&s.includes('CODE-SQL-CASE-FUNCTION')),'the info line is in the hook report');
  // An info finding still reports as skipped when its file cannot be scanned: "reported" must not mean "unexamined".
  assert.deepEqual(scan(root,{all:true,strict:true}).skipped,[]);
});
test('code normalization rules: tests are not scanned, the contract library is where normalization lives',t=>{
  // Test paths are where variants are deliberately fed in.
  assert.deepEqual(candidates('assertEquals("A", raw.toUpperCase());','src/test/java/com/x/ATest.java'),[]);
  // Without a declared contract library, the parser itself is reported: the project must say where it is.
  const parser='src/main/java/com/x/contract/EventKey.java';
  assert.deepEqual(candidates('return raw.trim().toUpperCase(Locale.ROOT);',parser).map(f=>f.rule),['CODE-CASE-CONVERSION']);
  // Once declared, conversions inside it are the one legitimate place for them.
  const root=fixture(t,[]);
  const config=read(root,'.ai/scan.json');config.codeContractPrefixes=['src/main/java/com/x/contract/'];json(root,'.ai/scan.json',config);
  fs.mkdirSync(path.join(root,'src/main/java/com/x/contract'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/java/com/x/contract/EventKey.java'),'return raw.trim().toUpperCase(Locale.ROOT);\n');
  repo(root);
  assert.deepEqual(scan(root,{all:true,strict:true}).findings.map(f=>f.rule),[]);
  // The prefix is a directory boundary: a sibling that merely starts with the same letters is not covered.
  const bad=read(root,'.ai/scan.json');bad.codeContractPrefixes=['not-a-prefix/'];json(root,'.ai/scan.json',bad);
  assert.deepEqual(scan(root,{all:true,strict:true}).findings.map(f=>f.rule),['CODE-CASE-CONVERSION']);
  // A malformed declaration is refused, never read as "no contract library".
  for(const value of ['src/main/java', ['ok/',''],[42]]){const c=read(root,'.ai/scan.json');c.codeContractPrefixes=value;json(root,'.ai/scan.json',c);assert.throws(()=>scan(root,{all:true}),/Invalid scan configuration/);}
});
test('a case conversion passes only through an exact, human-approved exception; a database routine never does',t=>{
  const root=fixture(t,[]);repo(root);
  const today=new Date().toISOString().slice(0,10);
  fs.mkdirSync(path.join(root,'src/main/java/com/x'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/java/com/x/A.java'),'public class A { String k = s.toUpperCase(); }\n');
  // Not strict: a review candidate is listed and does not stop the author on its own.
  let r=scan(root,{all:true});assert.equal(r.ok,true);assert.deepEqual(r.findings.map(f=>f.rule),['CODE-CASE-CONVERSION']);
  // The hooks run strict. There it stops the commit, and the report says what to do.
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,false);
  const f=r.findings[0];
  // What the gate adds for a blocked author: static advice that names the family, and the values an exception needs.
  const decorated=decorate([f])[0];
  assert.ok(decorated.advice.includes('case conversion'),'advice names the rule family: '+decorated.advice);assert.ok(decorated.waiver.rule==='CODE-CASE-CONVERSION'&&decorated.waiver.fingerprint.length===64);
  // The same line, waived by a reviewer with a stated reason: it is approved-exception, and the scan passes.
  const entry=extra=>({rule:f.rule,object:f.file,fingerprint:f.fingerprint,owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'search input is normalised at the HTTP boundary, see PR-7',approvalEvidence:'review board note #12',...extra});
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({})]});
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,true);assert.deepEqual(r.findings.map(x=>x.status),['approved-exception']);
  // A self-approved or reason-less waiver of a case conversion is refused by the exception validator, as for every rule.
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({approvedBy:'author'})]});assert.throws(()=>scan(root,{all:true,strict:true}),/self-approved/);
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({reason:' '})]});assert.throws(()=>scan(root,{all:true,strict:true}),/Invalid/);
  // A new trigger is blocking: it stops even a non-strict scan, and an exception written for another line does not reach it.
  fs.mkdirSync(path.join(root,'db'),{recursive:true});fs.writeFileSync(path.join(root,'db/V2__audit.sql'),'CREATE TRIGGER trg BEFORE UPDATE ON t FOR EACH ROW EXECUTE FUNCTION f();\n');
  git(root,'add','.');git(root,'commit','-qm','c');
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({})]});
  assert.equal(scan(root,{all:true}).ok,false,'blocking stops a scan that is not strict');
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,false);
  const trig=r.findings.find(x=>x.rule==='CODE-DB-ROUTINE');assert.equal(trig.severity,'blocking');assert.equal(trig.status,'candidate');
  assert.ok(decorate([trig])[0].advice.includes('trigger'),'advice for a routine: '+decorate([trig])[0].advice);
  // "Forbidden" in this gate means: no way around it except a human deciding for that exact finding. The same
  // reviewer registers the trigger itself, with a reason, and the scan passes with the line marked as excepted.
  const routine=extra=>({rule:'CODE-DB-ROUTINE',object:'db/V2__audit.sql',fingerprint:trig.fingerprint,owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'audit trigger approved by the data owner, ADR-4',approvalEvidence:'architecture board 2026-11-30',...extra});
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({}),routine({})]});
  r=scan(root,{all:true,strict:true});assert.equal(r.ok,true,JSON.stringify(r.summary));
  assert.deepEqual(r.findings.map(x=>x.rule+'='+x.status).sort(),['CODE-CASE-CONVERSION=approved-exception','CODE-DB-ROUTINE=approved-exception']);
  // An AI cannot be the one who approved it, whichever rule it is.
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({}),routine({approvedBy:'codex'})]});assert.throws(()=>scan(root,{all:true}),/self-approved/);
});
// ---- 4.21: what a line rule cannot see. A construct that spans lines, a guard the change deletes,
// and the SQL statement hints. ----
test('a construct that spans lines is caught; a quoted or commented one is not',()=>{
  const java='src/main/java/com/x/A.java';
  // The line rule reads one line; this catch is spread over three.
  const spread='class A {\n  void f() {\n    try { g(); }\n    catch (Exception e) {\n    }\n  }\n}\n';
  assert.deepEqual(candidates(spread,java).map(f=>[f.rule,f.line]),[['EMPTY-CATCH',4]]);
  // Only the closing brace is new in this change: the finding is reported at the line the change added.
  assert.deepEqual(candidates(spread,java,new Set([5])).map(f=>[f.rule,f.line]),[['EMPTY-CATCH',5]]);
  // An untouched construct is not this change's finding.
  assert.deepEqual(candidates(spread,java,new Set([2])),[]);
  // A quoted example and a commented-out block are prose, not code.
  assert.deepEqual(candidates('class A { String s = "catch (Exception e) {}"; }\n',java),[]);
  assert.deepEqual(candidates('class A {\n  // catch (Exception e) {}\n  void f() {}\n}\n',java),[]);
  // A single-line catch is still reported exactly once.
  assert.deepEqual(candidates('class A { void f() { try { g(); } catch (Exception e) {} } }\n',java).map(f=>f.rule),['EMPTY-CATCH']);
  // Test paths are where variants are fed in on purpose.
  assert.deepEqual(candidates(spread,'src/test/java/com/x/ATest.java'),[]);
});
test('a guard the change removes is reported, and it is information rather than a blocker',t=>{
  const root=fixture(t,[]);repo(root);
  const file='src/main/java/demo/Normalizer.java';
  fs.mkdirSync(path.join(root,'src/main/java/demo'),{recursive:true});
  fs.writeFileSync(path.join(root,file),'package demo;\npublic class Normalizer {\n  String normalize(String raw) {\n    return raw.trim();\n  }\n}\n');
  git(root,'add','.');git(root,'commit','-qm','base');
  // The change drops the trim and adds an empty catch that spans lines.
  fs.writeFileSync(path.join(root,file),'package demo;\npublic class Normalizer {\n  String normalize(String raw) {\n    try { return raw; }\n    catch (RuntimeException e) {\n    }\n    return raw;\n  }\n}\n');
  git(root,'add','.');
  let r=scan(root,{staged:true,strict:true});
  assert.deepEqual(r.findings.map(f=>f.rule+':'+f.severity).sort(),['CODE-GUARD-REMOVED:info','EMPTY-CATCH:review']);
  assert.equal(r.findings.find(f=>f.rule==='CODE-GUARD-REMOVED').line,0,'a removed line has no line in the new file');
  assert.equal(r.ok,false,'the empty catch is a review candidate and the hooks run strict');
  // The removal on its own is listed and stops nothing.
  fs.writeFileSync(path.join(root,file),'package demo;\npublic class Normalizer {\n  String normalize(String raw) {\n    return raw;\n  }\n}\n');
  git(root,'add','.');
  r=scan(root,{staged:true,strict:true});
  assert.equal(r.ok,true,JSON.stringify(r.findings));
  assert.deepEqual(r.findings.map(f=>f.rule),['CODE-GUARD-REMOVED']);
  assert.ok(decorate(r.findings)[0].advice.includes('moved'),'the advice says what to confirm');
  // A removed comment that merely mentions a guard is not a removed guard.
  assert.deepEqual(candidates('class A {}\n','src/main/java/com/x/A.java',null,[],[{line:1,text:'// raw.trim() happens upstream'}]),[]);
});
test('a removed case-conversion method reference is reported as information',t=>{
  const root=fixture(t,[]);repo(root);
  const file='src/main/java/demo/Names.java';
  fs.mkdirSync(path.join(root,'src/main/java/demo'),{recursive:true});
  fs.writeFileSync(path.join(root,file),'package demo;\nclass Names {\n  Object lower = String::toLowerCase;\n}\n');
  git(root,'add','.');git(root,'commit','-qm','base');
  fs.writeFileSync(path.join(root,file),'package demo;\nclass Names {\n}\n');
  git(root,'add','.');
  const r=scan(root,{staged:true,strict:true});
  assert.deepEqual(r.findings.map(f=>f.rule+':'+f.severity),['CODE-GUARD-REMOVED:info']);
  assert.equal(r.ok,true,JSON.stringify(r.findings));
});
test('SQL statement hints are information: aggregates and unfiltered row scans are listed and stop nothing',t=>{
  const root=fixture(t,[]);repo(root);
  fs.mkdirSync(path.join(root,'src/main/resources/mapper'),{recursive:true});
  fs.mkdirSync(path.join(root,'db'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/resources/mapper/A.xml'),'<mapper namespace="a">\n  <select id="all">SELECT * FROM t</select>\n  <select id="one">SELECT * FROM t <where>AND tenant_id = #{t}<if test="x">AND a = #{a}</if></where></select>\n  <select id="dyn">SELECT * FROM t <where><if test="x">AND a = #{a}</if></where></select>\n</mapper>\n');
  fs.writeFileSync(path.join(root,'db/V1__x.sql'),'SELECT count(*) FROM t;\nUPDATE t SET x = 1 WHERE id = 1;\n');
  git(root,'add','.');git(root,'commit','-qm','c');
  const r=scan(root,{all:true,strict:true});
  assert.equal(r.ok,true,'hints never decide the result: '+JSON.stringify(r.findings.map(f=>f.rule)));
  // One aggregate; three unfiltered row scans (no filter, only a dynamic filter, and the aggregate select).
  assert.deepEqual(r.findings.filter(f=>f.severity==='info').map(f=>f.rule).sort(),['SQL-AGGREGATE','SQL-NO-FILTER','SQL-NO-FILTER','SQL-NO-FILTER']);
  // A bare `1=1` is not a filter, an INSERT has nothing to filter, and an unresolved <include> concludes nothing.
  const sql='db/V2__x.sql';
  assert.deepEqual(candidates('SELECT * FROM t WHERE 1=1;',sql).map(f=>f.rule),['SQL-NO-FILTER']);
  assert.deepEqual(candidates('INSERT INTO t (a) VALUES (1);',sql),[]);
  assert.deepEqual(candidates('<mapper namespace="a"><select id="s">SELECT * FROM t <include refid="f"/></select></mapper>\n','src/main/resources/mapper/B.xml'),[]);
  // XML that is not a mapper is not read as SQL.
  assert.deepEqual(candidates('<select>SELECT * FROM t</select>\n','src/main/resources/other.xml'),[]);
  // Every hint carries advice, like every other finding.
  for(const f of r.findings) assert.ok(decorate([f])[0].advice.includes('Information only'),f.rule);
});
test('a secret and a database routine on the same line are both reported',()=>{
  // The `secret` flag exists so a key that merely names a secret is not reported twice by a `last` rule.
  // Only secret rules set it, so its meaning does not depend on where a rule sits in the table: a blocking
  // rule from another family can never suppress a secret. An XML file is both a configuration file and a
  // code file, which is the one place the two families meet on a single line.
  const hit=(file,text)=>candidates(text,file).map(f=>f.rule);
  const xml='src/main/resources/mapper.xml';
  // The secret alone; the routine alone.
  assert.deepEqual(hit(xml,'<entry key="api-token">ABCDEFGHIJ12345</entry>'),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit(xml,'<sql>CREATE FUNCTION f() RETURNS int AS $$ BEGIN RETURN 1; END;</sql>'),['CODE-DB-ROUTINE']);
  // Together on one line: both are reported.
  const both=hit(xml,'<entry key="api-token">ABCDEFGHIJ12345</entry><sql>CREATE FUNCTION f() RETURNS int AS $$ BEGIN RETURN 1; END;</sql>');
  assert.ok(both.includes('SECRET-CONFIG-VALUE')&&both.includes('CODE-DB-ROUTINE'),JSON.stringify(both));
});
test('secret rules name the shape they caught, honour injected references and never leak the value',()=>{
  const hit=(line,file)=>candidates(line,file).map(f=>f.rule);
  // The 12 realistic forms the old single rule missed.
  assert.deepEqual(hit('spring.datasource.password=Prod123456','src/main/resources/application-prod.properties'),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit('    password: P@ssw0rd!2024','src/main/resources/application.yml'),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit('    url: jdbc:mysql://app_user:S3cretPW@10.0.0.6:3306/app','src/main/resources/application.yml'),['SECRET-URL-CREDENTIAL']);
  assert.deepEqual(hit('    url: jdbc:postgresql://db:5432/app?user=app&password=Prod123456','src/main/resources/application.yml'),['SECRET-JDBC-PASSWORD']);
  assert.deepEqual(hit('  static final String GITHUB = "ghp_16C7e42F292c6912E7710c838347Ae178B4a";','src/main/java/com/x/T.java'),['SECRET-TOKEN']);
  assert.deepEqual(hit('export AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY','deploy.sh'),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit('redis://:mypassword@redis:6379/0','src/main/resources/application.yml'),['SECRET-URL-CREDENTIAL']);
  assert.deepEqual(hit('{"password": "abc12345", "user": "app"}','config/app.json'),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit('<property name="app.token" value="abcdefghijklmnop"/>','app.xml').filter(r=>r.startsWith('SECRET')),['SECRET-CONFIG-VALUE']);
  assert.deepEqual(hit('-----BEGIN RSA PRIVATE KEY-----','keys/server.pem'),['SECRET-PRIVATE-KEY']);
  assert.deepEqual(hit('accessKeyId: LTAI5tExampleExampleEx','deploy.yaml'),['SECRET-CLOUD-KEY']);
  assert.deepEqual(hit('return "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N0THsR8U";','A.java'),['TOKEN-JWT']);
  // Values that name a secret rather than hold one, and ordinary code, stay silent.
  for(const [line,file] of [
    ['    password: ${DB_PASSWORD}','src/main/resources/application.yml'],['spring.datasource.password=${DB_PASSWORD:}','app.properties'],
    ['password: ENC(xJ8s9dfoi23nmdsklfj==)','src/main/resources/application.yml'],['export PASSWORD=changeme','deploy.sh'],
    ['DATABASE_PASSWORD=<your-password>','.env.example'],['  password: "********"','src/main/resources/application.yml'],
    ['spring.security.user.password: password','src/main/resources/application.yml'],['label.password=Password','messages.properties'],
    ['invalid.password=The password is wrong','i18n/en.json'],['    token-url: https://auth.invalid/token','src/main/resources/application.yml'],
    ['    secretName: my-ks-secret','deploy.yaml'],['public static final String TOKEN_PREFIX = "Bearer ";','A.java'],
    ['String password = user.getPassword();','A.java'],['git@github.com:acme/api.git','README.md'],['ssh://git@example.invalid/acme/api.git','README.md'],
    ['http://localhost:8080/@flush','README.md'],['stream.skip(2);','Parser.java'],['@JsonIgnore public String password;','User.java'],
    ['token.expire=3600','app.properties'],['PGPASSWORD=$PGPASSWORD','deploy.sh'],['password:   # set by operator','app.yml']
  ])assert.deepEqual(hit(line,file),[],`${file}: ${line}`);
  // The report describes the finding without quoting the credential.
  const value='Prod123456',f=candidates('spring.datasource.password='+value,'app.properties')[0];
  assert.ok(f.message&&!JSON.stringify(f).includes(value));
});
test('test-weakening patterns apply to test paths only',()=>{
  const hit=(line,file)=>candidates(line,file).map(f=>f.rule);
  assert.deepEqual(hit('  @Disabled("flaky") void shouldDeduct() {}','src/test/java/com/x/PointsTest.java'),['TEST-DISABLED']);
  assert.deepEqual(hit('  @Test @Ignore void legacy() {}','src/test/java/com/x/LegacyTest.java'),['TEST-DISABLED']);
  assert.deepEqual(hit('  it.only("focused", () => {});','src/__tests__/b.spec.ts'),['TEST-FOCUS']);
  assert.deepEqual(hit('  describe.skip("later", () => {});','src/__tests__/b.spec.ts'),['TEST-DISABLED']);
  assert.deepEqual(hit('  void t() { assertTrue(true); }','src/test/java/com/x/PointsTest.java'),['TEST-EMPTY']);
  assert.deepEqual(hit('  void t() { assertEquals(result, result); }','src/test/java/com/x/PointsTest.java'),['TEST-EMPTY']);
  assert.deepEqual(hit('  it("w", () => { expect(true).toBe(true); });','src/__tests__/a.test.ts'),['TEST-EMPTY']);
  // The same text in production code is not a weakened test, and an honest assertion is untouched.
  assert.deepEqual(hit('@Disabled("flaky") void x() {}','src/main/java/com/x/Worker.java'),[]);
  assert.deepEqual(hit('  void ok() { assertEquals(3, calculator.add(1, 2)); }','src/test/java/com/x/PointsTest.java'),[]);
});
test('a byte-order mark is reported only where a change introduces it',()=>{
  const bom='\uFEFFpackage com.x;\nclass A {}\n';
  assert.deepEqual(candidates(bom,'src/main/java/com/x/A.java').map(f=>f.rule),['TEXT-BOM']);
  assert.deepEqual(candidates(bom,'app.yml').map(f=>f.rule),['TEXT-BOM']);
  // Editing a later line of a legacy file does not re-report the mark, and prose/PowerShell are exempt.
  assert.deepEqual(candidates(bom,'src/main/java/com/x/A.java',new Set([2])),[]);
  assert.deepEqual(candidates(bom,'docs/notes.md'),[]);
  assert.deepEqual(candidates(bom,'deploy.ps1'),[]);
  assert.deepEqual(candidates('package com.x;\nclass A {}\n','src/main/java/com/x/A.java'),[]);
});
test('staged scan inspects index rather than clean unstaged content',t=>{
  const root=fixture(t);repo(root);const p=path.join(root,'Sample.java');
  fs.writeFileSync(p,'e.printStackTrace();\n');git(root,'add','Sample.java');fs.writeFileSync(p,'// safe unstaged content\n');
  const r=scan(root,{staged:true,strict:true});assert.equal(r.ok,false);assert.equal(r.findings[0].rule,'LOG-PRINT');
  assert.equal(scan(root,{all:true}).findings.length,0);
});
test('new-line scan ignores unchanged risky baseline but rejects missing scan scope',t=>{
  const root=fixture(t);fs.writeFileSync(path.join(root,'Sample.java'),'e.printStackTrace();\n');repo(root);
  fs.appendFileSync(path.join(root,'Sample.java'),'// benign addition\n');
  assert.equal(scan(root,{base:'HEAD',strict:true}).findings.length,0);
  assert.throws(()=>scan(root,{}),/exactly one/);
});
test('pre-push enforces current project checks and skips deletion-only pushes',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  fs.writeFileSync(path.join(root,'note.txt'),'safe change');git(root,'add','.');git(root,'commit','-qm','change');
  const head=git(root,'rev-parse','HEAD'),input=`refs/heads/example ${head} refs/heads/example ${baseline}\n`;
  const script=path.join(root,'.ai/checks/push-test.mjs');
  fs.writeFileSync(script,'console.log(JSON.stringify({findings:[{message:"push blocked"}]}));');
  const blocked=gate(root,'pre-push',{input});
  assert.equal(blocked.ok,false);assert.ok(blocked.checks.errors.some(x=>x.includes('push blocked')));
  fs.writeFileSync(script,'console.log(JSON.stringify({findings:[]}));');
  assert.equal(gate(root,'pre-push',{input}).ok,true);
  fs.writeFileSync(script,'process.exit(7);');
  assert.equal(gate(root,'pre-push',{input}).ok,false);
  assert.equal(gate(root,'pre-push',{input:`refs/heads/example ${'0'.repeat(40)} refs/heads/example ${head}\n`}).ok,true);
});

test('pre-push catches risky additions removed in a later outgoing commit',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  fs.writeFileSync(path.join(root,'Sample.java'),'e.printStackTrace();\n');git(root,'add','.');git(root,'commit','-qm','risky');
  fs.writeFileSync(path.join(root,'Sample.java'),'// removed\n');git(root,'add','.');git(root,'commit','-qm','remove');
  const head=git(root,'rev-parse','HEAD'),r=gate(root,'pre-push',{input:`refs/heads/example ${head} refs/heads/example ${baseline}\n`});
  assert.equal(r.ok,false);assert.equal(r.reports.length,2);assert.ok(r.reports.some(r=>r.findings.length));
  assert.equal(gate(root,'pre-push',{input:`refs/heads/example ${'0'.repeat(40)} refs/heads/example ${head}\n`}).ok,true);
});
test('merge commit additions are scanned against the first parent',t=>{
  const root=fixture(t);repo(root);const base=git(root,'rev-parse','HEAD');
  git(root,'checkout','-qb','topic');fs.writeFileSync(path.join(root,'topic.txt'),'topic\n');git(root,'add','.');git(root,'commit','-qm','topic');
  git(root,'checkout','-qb','main-fixture',base);fs.writeFileSync(path.join(root,'main.txt'),'main\n');git(root,'add','.');git(root,'commit','-qm','main');
  git(root,'merge','--no-commit','--no-ff','topic');fs.writeFileSync(path.join(root,'Merge.java'),'e.printStackTrace();\n');git(root,'add','.');git(root,'commit','-qm','merge result');
  const result=scan(root,{commit:git(root,'rev-parse','HEAD'),strict:true});assert.equal(result.ok,false);assert.ok(result.findings.some(f=>f.file==='Merge.java'));
});
test('hook installation is opt-in, target-local, conflict refusing and reversible',t=>{
  const root=fixture(t);repo(root);
  assert.equal(gate(root,'status').installed,false);gate(root,'install');assert.equal(gate(root,'status').installed,false);
  gate(root,'install',{write:true});assert.equal(gate(root,'status').installed,true);
  gate(root,'uninstall',{write:true});assert.equal(gate(root,'status').installed,false);
  git(root,'config','core.hooksPath','other-hooks');assert.throws(()=>gate(root,'install',{write:true}),/conflicts/);
});
test('a generated project nested in another repository cannot mutate parent hooks',t=>{
  const root=fixture(t);repo(root);const child=path.join(root,'nested-project');fs.mkdirSync(child);
  assert.equal(gate(child,'status').repository,false);
  assert.throws(()=>gate(child,'install',{write:true}),/own Git repository root/);
  assert.throws(()=>scan(child,{all:true}),/own Git repository root/);
  assert.equal(gate(root,'status').configured,null);
});
test('JUnit parser reports failed/skipped cases and refuses unsupported XML',()=>{
  const cases=junit('<testsuite><testcase classname="C" name="a"><failure/></testcase><testcase classname="C" name="b"><skipped/></testcase></testsuite>');
  assert.equal(cases[0].failed,true);assert.equal(cases[1].skipped,true);
  assert.throws(()=>junit('<html>ok</html>'),/Unsupported/);
  assert.throws(()=>junit('<testsuite errors="1"/>'),/Suite failure/);
});
test('verification defaults to unverified plan and never executes documented commands',t=>{
  const root=fixture(t);assert.equal(verify(root).ok,false);
  suite(root,pass);assert.equal(verify(root).ok,false);assert.equal(fs.existsSync(path.join(root,'reports/result.xml')),false);
});
test('fresh nonzero JUnit execution with expected case passes and records evidence',t=>{
  const root=fixture(t);suite(root,pass,{expected:['Example#works']});
  const r=verify(root,{run:true});assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.results[0].tests,1);assert.equal(r.results[0].reports[0].sha256.length,64);
});
test('stale, zero, failed, skipped and missing expected tests never pass',t=>{
  const root=fixture(t);
  for(const [xml,opts] of [[pass,{stale:true}],['<testsuite/>',{}],['<testsuite><testcase name="x"><failure/></testcase></testsuite>',{}],['<testsuite><testcase name="x"><skipped/></testcase></testsuite>',{}],[pass,{expected:['Missing#test']}],[pass,{exit:1}]]) {
    suite(root,xml,opts);assert.equal(verify(root,{run:true}).ok,false);
  }
});
test('independent exact skip metadata is honored; self approval and expired records fail',t=>{
  const root=fixture(t);suite(root,'<testsuite><testcase classname="C" name="runs"/><testcase classname="C" name="skip"><skipped/></testcase></testsuite>');
  const object='unit:C#skip',today=new Date().toISOString().slice(0,10);
  const exception={rule:'TEST-SKIP',object,fingerprint:hash(object),owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'synthetic fixture',approvalEvidence:'fixture human decision record'};
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[exception]});
  const r=verify(root,{run:true});assert.equal(r.ok,true);assert.equal(r.results[0].executed,1);assert.equal(r.results[0].approvedSkips,1);assert.equal(r.results[0].skips,1);
  exception.approvedBy='author';json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[exception]});assert.throws(()=>exceptions(root),/self-approved/);
  exception.approvedBy='reviewer';exception.expires='2000-01-01';json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[exception]});assert.throws(()=>exceptions(root),/expired/);
});
test('aggregate mismatches, malformed and incomplete XML fail; log CDATA is not a testcase',()=>{
  assert.throws(()=>junit('<testsuite tests="2"><testcase name="one"/></testsuite>'),/count mismatch/);
  assert.throws(()=>junit('<testsuite><testcase name="one"/>'),/Incomplete/);
  assert.throws(()=>junit('<testsuite><testcase name="one"></testsuite>'),/Unbalanced/);
  assert.equal(junit('<testsuite tests="0"><system-out><![CDATA[<testcase name="fake"/>]]></system-out></testsuite>').length,0);
});
test('all-skipped reports remain zero executed even with exact approved exceptions',t=>{
  const root=fixture(t);suite(root,'<testsuite><testcase classname="C" name="skip"><skipped/></testcase></testsuite>');
  const object='unit:C#skip',today=new Date().toISOString().slice(0,10);
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[{rule:'TEST-SKIP',object,fingerprint:hash(object),owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'fixture',approvalEvidence:'fixture decision'}]});
  const r=verify(root,{run:true});assert.equal(r.ok,false);assert.equal(r.results[0].executed,0);
});
test('readiness passes only after coverage, module adaptation, integrations and suites are accounted for',t=>{
  const root=fixture(t);repo(root);const coverage=read(root,'.ai/coverage.json'),registry=read(root,'.ai/registry.json');
  for(const record of coverage.records)Object.assign(record,{status:'confirmed',summary:'Fixture inspected.',evidence:['.ai/README.md:1'],rules:[],noConstraint:true,reason:'Fixture evidence established.'});
  for(const c of registry.capabilities)if(c.status==='pending')Object.assign(c,{status:'not-applicable',reason:'Fixture intentionally has no external integration.'});
  json(root,'.ai/coverage.json',coverage);json(root,'.ai/registry.json',registry);suite(root,pass,{expected:['Example#works']});
  assert.equal(check(root,{ready:true}).ok,false);
  Object.assign(registry.modules[0],{status:'confirmed',evidence:['fixture module inspected'],reason:'Actual fixture entrypoints recorded.'});json(root,'.ai/registry.json',registry);
  // The commit convention is a decision the team owes; readiness waits for it to be confirmed or disabled.
  assert.equal(check(root,{ready:true}).ok,false);
  assert.ok(check(root,{ready:true}).pending.some(p=>p.includes('Commit message convention')));
  const gates=read(root,'.ai/gates/config.json');gates.commitMessage.status='disabled';json(root,'.ai/gates/config.json',gates);
  assert.equal(check(root,{ready:true}).ok,true,JSON.stringify(check(root,{ready:true}).pending));
});
test('project rules require a traceable source, unique ids and a router link',t=>{
  const root=fixture(t),dir=path.join(root,'.ai/rules/project'),router=path.join(dir,'README.md');
  {const cov=read(root,'.ai/coverage.json');cov.records.find(r=>r.id==='identity').rules=['PR-001'];json(root,'.ai/coverage.json',cov);}
  const original=fs.readFileSync(router,'utf8');
  const rule=body=>fs.writeFileSync(path.join(dir,'PR-001-tenant.md'),body);
  rule('---\nid: PR-001\ndomain: identity\nsource: docs/design/tenant.md\n---\n# Tenant isolation\n');
  assert.ok(check(root).errors.some(e=>e.includes('not linked from its router')));
  fs.writeFileSync(router,original+'\n- [Tenant isolation](PR-001-tenant.md)\n');
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  rule('---\nid: PR-001\ndomain: identity\n---\n# Tenant isolation\n');
  assert.ok(check(root).errors.some(e=>e.includes('missing source')));
  rule('---\nid: PR-001\ndomain: identity\nsource: docs/design/tenant.md\n---\n# Tenant isolation\n');
  fs.writeFileSync(path.join(dir,'PR-002-other.md'),'---\nid: PR-001\ndomain: identity\nsource: docs/design/other.md\n---\n# Other\n');
  fs.writeFileSync(router,original+'\n- [Tenant](PR-001-tenant.md)\n- [Other](PR-002-other.md)\n');
  assert.ok(check(root).errors.some(e=>e.includes('Duplicate project rule id')));
  fs.unlinkSync(path.join(dir,'PR-002-other.md'));
  rule('---\nid: tenant-1\ndomain: identity\nsource: docs/design/tenant.md\n---\n# Bad id\n');
  assert.ok(check(root).errors.some(e=>e.includes('must look like PR-001')));
  rule('---\nid: PR-001\ndomain: identity\nsource: docs/design/tenant.md\ncheck: .ai/tools/x.mjs\n---\n# Bad check path\n');
  assert.ok(check(root).errors.some(e=>e.includes('must be a .ai/checks')));
  rule('---\nid: PR-001\ndomain: identity\nsource: docs/design/tenant.md\ncheck: .ai/checks/nope.mjs\n---\n# Missing check\n');
  assert.ok(check(root).errors.some(e=>e.includes('nope.mjs')));
  rule('No frontmatter at all.\n');
  assert.ok(check(root).errors.some(e=>e.includes('without frontmatter')));
});
test('project checks run isolated, honour severity, fail closed and accept exact waivers',t=>{
  const root=fixture(t),probe=path.join(root,'.ai/checks/probe.mjs');
  const write=body=>fs.writeFileSync(probe,body);
  write('console.log(JSON.stringify({findings:[{file:"src/a.java",line:7,message:"blocked"}]}))');
  let r=check(root);assert.equal(r.ok,false);assert.ok(r.errors.some(e=>e.includes('probe.mjs')&&e.includes('blocked')));
  write('console.log(JSON.stringify({findings:[{message:"advisory",severity:"warn"}]}))');
  r=check(root);assert.equal(r.ok,true,JSON.stringify(r.errors));assert.ok(r.pending.some(p=>p.includes('advisory')));
  write('process.exit(3)');
  assert.ok(check(root).errors.some(e=>e.includes('failed (exit 3)')));
  write('console.log("not json")');
  assert.ok(check(root).errors.some(e=>e.includes('not JSON')));
  write('console.log(JSON.stringify({findings:[{message:""}]}))');
  assert.ok(check(root).errors.some(e=>e.includes('without message')));
  write('console.log(JSON.stringify({findings:[{message:"odd",severity:"fatal"}]}))');
  assert.ok(check(root).errors.some(e=>e.includes('invalid severity')));
  write('console.log(JSON.stringify({findings:[{file:"src/a.java",line:7,message:"blocked"}]}))');
  const today=new Date().toISOString().slice(0,10);
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[{rule:'PROJECT-CHECK',object:'.ai/checks/probe.mjs',fingerprint:hash('src/a.java:7:blocked'),owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'synthetic fixture',approvalEvidence:'fixture human decision'}]});
  r=check(root);assert.equal(r.ok,true,JSON.stringify(r.errors));assert.ok(r.pending.some(p=>p.includes('Waived project check')));
  fs.unlinkSync(probe);
  assert.equal(check(root).ok,true);
});
test('UTF-8 BOM in project JSON is tolerated instead of crashing',t=>{
  const root=fixture(t),p=path.join(root,'.ai/project.json');
  fs.writeFileSync(p,'\uFEFF'+fs.readFileSync(p,'utf8'));
  assert.equal(parseJson(fs.readFileSync(p,'utf8')).name,'Fixture');
  assert.equal(sync(root).mode,'preview');
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
});
test('routing links may point at directories; missing targets still fail',t=>{
  const root=fixture(t),readme=path.join(root,'.ai/README.md');
  fs.appendFileSync(readme,'\nSee [topic rules](rules/topics/) for the baseline.\n');
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  fs.appendFileSync(readme,'\nSee [removed](rules/removed.md).\n');
  assert.ok(check(root).errors.some(e=>e.includes('Missing link target')));
});
test('decisions need a human owner, an ISO date and a status; rules may cite ADR ids',t=>{
  const root=fixture(t),p=path.join(root,'.ai/decisions.md');
  {const cov=read(root,'.ai/coverage.json');Object.assign(cov.records.find(r=>r.id==='identity'),{status:'confirmed',summary:'Fixture',evidence:['.ai/README.md:1'],rules:[],noConstraint:true});json(root,'.ai/coverage.json',cov);}
  const entry=(id,status='accepted',owner='architect',date='2026-11-09')=>`## ${id} — Test decision\n\n- Status: ${status}\n- Date: ${date}\n- Owner: ${owner}\n\nContext body.\n`;
  fs.writeFileSync(p,entry('ADR-001'));
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  fs.writeFileSync(p,'## ADR-001 — Test decision\n\n- Status: accepted\n- Owner: architect\n');
  assert.ok(check(root).errors.some(e=>e.includes('missing Date:')));
  fs.writeFileSync(p,entry('ADR-001','accepted','AI'));
  assert.ok(check(root).errors.some(e=>e.includes('cannot be owned by AI')));
  fs.writeFileSync(p,entry('ADR-001','accepted','architect','09/11/2026'));
  assert.ok(check(root).errors.some(e=>e.includes('date must be YYYY-MM-DD')));
  fs.writeFileSync(p,entry('ADR-001')+'\n'+entry('ADR-001'));
  assert.ok(check(root).errors.some(e=>e.includes('Duplicate decision id')));
  fs.writeFileSync(p,entry('ADR-001'));
  const dir=path.join(root,'.ai/rules/project'),router=path.join(dir,'README.md');
  fs.writeFileSync(path.join(dir,'PR-001-probe.md'),'---\nid: PR-001\ndomain: identity\nsource: ADR-002\n---\n# Probe\n');
  fs.appendFileSync(router,'\n- [Probe](PR-001-probe.md)\n');
  assert.ok(check(root).errors.some(e=>e.includes('cites unknown decision ADR-002')));
  fs.writeFileSync(path.join(dir,'PR-001-probe.md'),'---\nid: PR-001\ndomain: identity\nsource: ADR-001\n---\n# Probe\n');
  {const cov=read(root,'.ai/coverage.json');Object.assign(cov.records.find(r=>r.id==='identity'),{rules:['PR-001'],noConstraint:false});json(root,'.ai/coverage.json',cov);}
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
});
test('sync creates and refreshes child entry blocks while preserving user text',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child);
  const registry=read(root,'.ai/registry.json');
  registry.workspaceRepos=[{path:'svc-a',role:'service'}];json(root,'.ai/registry.json',registry);
  assert.equal(sync(root).plan.find(p=>p.path==='svc-a/AGENTS.md').state,'create');
  sync(root,{write:true});
  const entry=path.join(child,'AGENTS.md');
  assert.ok(fs.readFileSync(entry,'utf8').includes(CHILD_START));
  fs.writeFileSync(entry,fs.readFileSync(entry,'utf8')+'user-note\n');
  sync(root,{write:true});
  assert.ok(fs.readFileSync(entry,'utf8').endsWith('user-note\n'));
});
test('workspace repositories need an entry block, their own Git root and an ignore rule',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child);
  fs.writeFileSync(path.join(child,'AGENTS.md'),CHILD_START+'\n'+CHILD_END+'\n');
  const registry=read(root,'.ai/registry.json');
  registry.workspaceRepos=[{path:'svc-a',role:'service'}];json(root,'.ai/registry.json',registry);
  let result=check(root);
  assert.ok(result.pending.some(p=>p.includes('not its own Git root')));
  assert.ok(result.pending.some(p=>p.includes('not ignored by the workspace .gitignore')));
  fs.writeFileSync(path.join(child,'AGENTS.md'),'no markers here\n');
  assert.ok(check(root).errors.some(e=>e.includes('entry block missing or malformed')));
  fs.writeFileSync(path.join(child,'AGENTS.md'),CHILD_START+'\n- Operating instructions: ../.ai/instructions/core.md\n'+CHILD_END+'\n');
  fs.appendFileSync(path.join(root,'.gitignore'),'svc-a/\n');
  repo(child);
  result=check(root);
  assert.equal(result.ok,true,JSON.stringify(result.errors));
  assert.ok(!result.pending.some(p=>p.includes('svc-a')));
});
test('scan can be pointed at a child repository so child hooks inspect the right index',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child);fs.writeFileSync(path.join(child,'.gitkeep'),'');
  repo(root);repo(child);
  fs.writeFileSync(path.join(child,'Sample.java'),'e.printStackTrace();\n');
  git(child,'add','Sample.java');
  assert.equal(scan(root,{staged:true,strict:true}).ok,true);
  const r=scan(root,{staged:true,strict:true,repo:child});
  assert.equal(r.ok,false);assert.equal(r.findings[0].rule,'LOG-PRINT');
  assert.throws(()=>scan(root,{all:true,repo:path.join(root,'nope')}),/Expected|exists|ENOENT|not a directory/i);
});

test('repository review scans declared child repositories and reports missing repositories',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child);
  fs.appendFileSync(path.join(root,'.gitignore'),'\nsvc-a/\nsvc-b/\n');
  const registry=read(root,'.ai/registry.json');
  registry.workspaceRepos=[{path:'svc-a',role:'service'}];
  json(root,'.ai/registry.json',registry);
  sync(root,{write:true});
  registry.workspaceRepos.push({path:'svc-b',role:'service'});
  json(root,'.ai/registry.json',registry);
  repo(root);repo(child);
  fs.writeFileSync(path.join(child,'Example.java'),'e.printStackTrace();\n');
  const result=spawnSync(process.execPath,['.ai/tools/ai.mjs','review'],{cwd:root,encoding:'utf8'});
  assert.equal(result.status,1,result.stderr);
  const report=JSON.parse(result.stdout);
  assert.equal(report.mode,'repository-review');
  assert.equal(report.repositories[0].path,'.');
  assert.equal(report.repositories[1].path,'svc-a');
  assert.equal(report.repositories[1].sha,git(child,'rev-parse','HEAD'));
  assert.ok(report.repositories[1].scan.findings.some(f=>f.rule==='LOG-PRINT'));
  assert.equal(report.repositories[2].path,'svc-b');
  assert.equal(report.repositories[2].status,'unverified');
});
test('defaultSchema merges unqualified DDL with qualified changes while isolating other schemas',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'schema-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const full=path.join(dir,'V1.sql');
  fs.writeFileSync(full,'CREATE TABLE member(id uuid); CREATE TABLE audit.member(id bigint); ALTER TABLE demo.member ADD COLUMN name varchar(30); ALTER TABLE member RENAME TO customer;');
  const tables=replaySchema([{file:'V1.sql',full}],'demo');
  assert.deepEqual([...tables.get('demo.customer').columns.keys()],['id','name']);
  assert.equal(tables.get('audit.member').columns.get('id').type,'bigint');
  assert.equal(tables.size,2);
});

test('review compares comparable reports and blocks unsafe rollout order',()=>{
  const report=(...ids)=>({mode:'repository-review',repositories:[{path:'.',status:'findings',scan:{findings:ids.map(fingerprint=>({status:'candidate',fingerprint}))}}]});
  assert.deepEqual(trend(report('a','b'),report('b','c')),{added:['.:c'],persisting:['.:b'],noLongerDetected:['.:a']});
  assert.throws(()=>trend(report(),{mode:'repository-review',repositories:[{status:'unverified'}]}),/incomplete/);
  const edge={event:'order.paid',publisher:{repo:'a'},subscriber:{repo:'b'},rollout:{order:['a','b'],compatibilityCase:'Upgrade#old'}};
  const errors=[];
  wireReview('.', ['a','b'],edge,true,false,errors);
  assert.match(errors.join(),/receiver before sender/);
  edge.rollout.order.reverse();
  const valid=[];
  wireReview('.', ['a','b'],edge,true,false,valid);
  assert.deepEqual(valid,[]);
});

test('wire shapes compare nested enums, error codes, required fields and fail closed',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ai-wire-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const put=(name,code,types={})=>{
    fs.writeFileSync(path.join(root,name+'.java'),code);
    return {name,file:name+'.java',repo:'.',types};
  };
  const a=put('Status','enum Status { PAID("P"), FAILED("F"); }');
  const b=put('OtherStatus','enum OtherStatus { PAID("X"), FAILED("F"); }');
  const from=put('Event','record Event(@NotNull Long id, Status status) {}',{Status:a});
  const to=put('Received','class Received { private String id; private Status status; }',{Status:b});
  const publisher=put('Send','kafkaTemplate.send("order.paid", new Event(id, status));');
  const subscriber=put('Listener','@KafkaListener(topics="order.paid") void receive(Received e) {}');
  const edge={event:'order.paid',publisher:{...publisher,line:1},subscriber:{...subscriber,line:1},payload:{from,to}};
  const run=()=>{const errors=[];wireReview(root,['.'],edge,true,true,errors);return errors.join();};
  assert.match(run(),/id: Long required vs String/);
  assert.match(run(),/Status.PAID/);
  assert.throws(()=>shape('record Event(UnknownDTO x) {}','Event'),/unregistered/);
  delete edge.payload;
  assert.match(run(),/missing publish DTO/);
});

test('live metadata and scoped logical references block drift, orphan data and client failures',t=>{
  const prev=process.env.AI_DB_PROFILE;
  process.env.AI_DB_PROFILE='isolated';
  t.after(()=>{if(prev===undefined)delete process.env.AI_DB_PROFILE;else process.env.AI_DB_PROFILE=prev;});
  const config={dialect:'postgresql'};
  const concepts=[{id:'member',kind:'reference',expectedType:'varchar(32)',
    authoritative:{table:'app.member',column:'id',actualNullable:false},
    references:[{table:'app.orders',column:'member_id',actualNullable:false,scopeColumns:['tenant_id']}]}];
  const run=(metadata,orphan,status=0)=>liveFields(config,concepts,normalizeSqlType,
    (exe,args,{input})=>({status,stdout:input.includes('NOT EXISTS')?orphan:metadata}));
  const ok='character varying\t32\t0\t0\tNO\n';
  assert.equal(run(ok,'').checks,3);
  assert.match(livePlan(config,concepts)[2].sql,/a\."tenant_id"=r\."tenant_id"/);
  assert.throws(()=>run(ok,'1'),/Orphan/);
  assert.throws(()=>run(ok.replace('32','64'),''),/mismatch/);
  assert.throws(()=>run(ok.replace('NO','YES'),''),/mismatch/);
  assert.throws(()=>run('','',1),/client failed/);
  config.dialect='mysql';
  assert.equal(run('varchar(32)\t32\t0\t0\tNO','').checks,3);
  concepts[0].references[0].column='member_id; DROP';
  assert.throws(()=>livePlan(config,concepts),/identifier/);
});

test('nightly message review rejects unpaired endpoints and failing Broker evidence',t=>{
  const root=fixture(t);
  fs.writeFileSync(path.join(root,'Publisher.java'),'Event event = factory();\nrabbitTemplate.convertAndSend(QUEUE, event);\n');
  fs.writeFileSync(path.join(root,'Subscriber.java'),'@RabbitListener(queues = QUEUE)\nvoid receive(Event event) {}\n');
  fs.writeFileSync(path.join(root,'Keys.java'),'class Keys { static final String QUEUE = "payment.completed"; }');
  fs.writeFileSync(path.join(root,'Event.java'),'record Event(Long id) {}');
  repo(root);
  const inventory={
    schemaVersion:1,status:'confirmed',suite:'unit',edges:[{
      event:'payment.completed',
      publisher:{repo:'.',file:'Publisher.java',line:2,constants:{repo:'.',file:'Keys.java'}},
      payload:{from:{repo:'.',file:'Event.java',name:'Event'},to:{repo:'.',file:'Event.java',name:'Event'}},
      subscriber:{repo:'.',file:'Subscriber.java',line:1,constants:{repo:'.',file:'Keys.java'}},
      testCase:'Example#works'
    }]
  };
  json(root,'.ai/message-review.json',inventory);
  suite(root,pass,{expected:['Example#works']});
  assert.equal(reviewMessages(root,['.']).ok,true);
  suite(root,'<testsuite><testcase classname="Example" name="works"><failure/></testcase></testsuite>',{expected:['Example#works']});
  const mismatch=reviewMessages(root,['.']);
  assert.equal(mismatch.ok,false);
  assert.equal(mismatch.execution.failures,1);
  fs.writeFileSync(path.join(root,'Keys.java'),'class Keys { static final String QUEUE = "wrong.queue"; }');
  const drift=reviewMessages(root,['.']);
  assert.match(drift.errors.join(),/route mismatch/);
  assert.equal(drift.execution,null);
  fs.appendFileSync(path.join(root,'Publisher.java'),'rabbitTemplate.convertAndSend(otherEvent);\n');
  const unpaired=reviewMessages(root,['.']);
  assert.equal(unpaired.execution,null);
  assert.ok(unpaired.errors.some(message=>message.includes('Unpaired publish endpoint') && message.includes('Publisher.java:3')));
});

test('gate installs hooks into the workspace and every checked-out child repository',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child);fs.writeFileSync(path.join(child,'.gitkeep'),'');
  repo(root);repo(child);
  const registry=read(root,'.ai/registry.json');
  registry.workspaceRepos=[{path:'svc-a',role:'service'}];json(root,'.ai/registry.json',registry);
  let status=gate(root,'status');
  assert.equal(status.installed,false);assert.equal(status.repositories.length,2);
  gate(root,'install',{write:true});
  assert.equal(gate(root,'status').installed,true);
  const childState=gate(root,'status').repositories.find(r=>r.path==='svc-a');
  assert.equal(childState.installed,true);
  assert.equal(childState.expected,'../.ai/hooks');
  gate(root,'uninstall',{write:true});
  assert.equal(gate(root,'status').repositories.find(r=>r.path==='svc-a').installed,false);
});
test('pre-commit reports every finding with its location, rule, fingerprint and advice',t=>{
  const root=fixture(t);repo(root);
  fs.mkdirSync(path.join(root,'src/main/resources/db/migration'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/resources/application.yml'),'spring:\n  datasource:\n    password: Prod123456\n');
  fs.writeFileSync(path.join(root,'src/main/resources/db/migration/V1__init.sql'),'CREATE TABLE t(id INT);\n');
  git(root,'add','src');
  const r=gate(root,'pre-commit');
  assert.equal(r.ok,false);
  const secret=r.scan.findings.find(f=>f.rule==='SECRET-CONFIG-VALUE');
  assert.ok(secret,JSON.stringify(r.scan.findings));
  assert.equal(secret.file,'src/main/resources/application.yml');assert.equal(secret.line,3);
  assert.equal(secret.fingerprint.length,64);assert.ok(secret.advice);assert.ok(secret.waiver.rule);
  assert.ok(r.summary.some(s=>s.includes('src/main/resources/application.yml:3')&&s.includes('SECRET-CONFIG-VALUE')),'summary names file, line and rule');
  assert.ok(!JSON.stringify(r).includes('Prod123456'),'the value itself is never echoed');
});
test('the commit-time gate enforces project rules on staged files only',t=>{
  const root=fixture(t),child=path.join(root,'src');
  fs.mkdirSync(child,{recursive:true});
  const probe=path.join(root,'.ai/checks/staged-probe.mjs');
  fs.writeFileSync(probe,'import fs from "node:fs";const a=process.argv;const i=a.indexOf("--files");const scope=i>-1?a[i+1].split(";").filter(Boolean):null;const out=[];for(const p of (scope??fs.readdirSync("src").map(n=>"src/"+n))){try{if(fs.readFileSync(p,"utf8").includes("BAD"))out.push({file:p,message:"bad token"})}catch{}}console.log(JSON.stringify({findings:out}));');
  repo(root);
  fs.writeFileSync(path.join(child,'Legacy.java'),'// BAD legacy content\n');
  assert.equal(gate(root,'pre-commit').ok,true,'nothing staged yet');
  git(root,'add','src/Legacy.java');
  const blocked=gate(root,'pre-commit');
  assert.equal(blocked.ok,false);assert.equal(blocked.staged,1);
  assert.ok(blocked.checks.errors.some(e=>e.includes('bad token')),JSON.stringify(blocked));
  git(root,'restore','--staged','src/Legacy.java');
  fs.writeFileSync(path.join(child,'Clean.java'),'// fine\n');
  git(root,'add','src/Clean.java');
  assert.equal(gate(root,'pre-commit').ok,true,'legacy file is no longer in scope');
});
test('the commit-time gate keeps non-ASCII and spaced staged paths',t=>{
  const root=fixture(t),child=path.join(root,'src');
  fs.mkdirSync(child,{recursive:true});
  const probe=path.join(root,'.ai/checks/staged-probe.mjs');
  fs.writeFileSync(probe,'import fs from "node:fs";const a=process.argv;const i=a.indexOf("--files");const scope=i>-1?a[i+1].split(";").filter(Boolean):null;const out=[];for(const p of (scope??fs.readdirSync("src").map(n=>"src/"+n))){try{if(fs.readFileSync(p,"utf8").includes("BAD"))out.push({file:p,message:"bad token "+p})}catch{}}console.log(JSON.stringify({findings:out}));');
  repo(root);
  git(root,'config','core.quotePath','true');
  fs.writeFileSync(path.join(child,'中文.java'),'// BAD token\n');
  fs.writeFileSync(path.join(child,'A B.java'),'// BAD token\n');
  git(root,'add','src/中文.java','src/A B.java');
  const blocked=gate(root,'pre-commit');
  assert.equal(blocked.staged,2);
  assert.equal(blocked.ok,false,JSON.stringify(blocked));
  assert.ok(blocked.checks.errors.some(e=>e.includes('src/中文.java')),JSON.stringify(blocked.checks.errors));
  assert.ok(blocked.checks.errors.some(e=>e.includes('src/A B.java')),JSON.stringify(blocked.checks.errors));
});
test('a confirmed domain must link its rules and each rule must link back',t=>{
  const root=fixture(t),dir=path.join(root,'.ai/rules/project'),router=path.join(dir,'README.md');
  const coverage=read(root,'.ai/coverage.json');
  const identity=coverage.records.find(r=>r.id==='identity');
  Object.assign(identity,{status:'confirmed',summary:'Fixture',evidence:['.ai/README.md:1'],rules:[],noConstraint:false});
  json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('confirmed but links no project rule')));
  Object.assign(identity,{noConstraint:true});
  json(root,'.ai/coverage.json',coverage);
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  // A rule must declare a real domain.
  fs.writeFileSync(path.join(dir,'PR-001-x.md'),'---\nid: PR-001\ndomain: imaginary\nsource: fixture\n---\n# X\n');
  fs.appendFileSync(router,'\n- [X](PR-001-x.md)\n');
  assert.ok(check(root).errors.some(e=>e.includes('unknown domain imaginary')));
  // A declared domain must list the rule back.
  fs.writeFileSync(path.join(dir,'PR-001-x.md'),'---\nid: PR-001\ndomain: identity\nsource: fixture\n---\n# X\n');
  assert.ok(check(root).errors.some(e=>e.includes('that coverage record does not list it')));
  Object.assign(identity,{rules:['PR-001'],noConstraint:false});
  json(root,'.ai/coverage.json',coverage);
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  // A dangling rule reference is an error.
  Object.assign(identity,{rules:['PR-001','PR-999']});
  json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('unknown project rule PR-999')));
  // A record without the rules array is rejected with an actionable message.
  delete identity.rules;json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('missing rules array')));
  // noConstraint on an open domain is a contradiction, not a shortcut.
  Object.assign(identity,{rules:[],noConstraint:true,status:'pending'});
  json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('only a settled domain can declare it')));
});
test('a Windows batch wrapper is resolved and run; unsafe arguments are refused',t=>{
  const root=fixture(t);
  if(process.platform!=='win32'){t.skip('batch wrapper path is Windows-specific');return;}
  fs.writeFileSync(path.join(root,'writer.mjs'),'import fs from "node:fs";fs.mkdirSync("reports",{recursive:true});fs.writeFileSync("reports/result.xml","<testsuite tests=\\"1\\"><testcase classname=\\"C\\" name=\\"via-cmd\\"/></testsuite>");');
  const cmd=path.join(root,'run-tests.cmd');
  fs.writeFileSync(cmd,'@echo off\r\nnode "%~dp0writer.mjs"\r\n');
  const suite=(args)=>({schemaVersion:1,suites:[{id:'batch',kind:'test',cwd:'.',executable:cmd,args,reports:['reports'],expectedCases:['C#via-cmd'],discoveryEvidence:'fixture cmd wrapper'}]});
  json(root,'.ai/verification.json',suite([]));
  const planned=verify(root);
  assert.equal(planned.results[0].launcher,'batch');
  assert.equal(planned.results[0].spawnable,true);
  const r=verify(root,{run:true});
  assert.equal(r.ok,true,JSON.stringify(r.results[0]));
  assert.equal(r.results[0].tests,1);
  assert.equal(r.results[0].resolved,cmd);
  json(root,'.ai/verification.json',suite(['a&b']));
  const refused=verify(root,{run:true});
  assert.equal(refused.ok,false);
  assert.match(refused.results[0].problems.join(' '),/would interpret/);
});
test('a missing executable is reported up front instead of being attempted',t=>{
  const root=fixture(t);
  json(root,'.ai/verification.json',{schemaVersion:1,suites:[{id:'ghost',kind:'build',cwd:'.',executable:'definitely-not-a-real-command-xyz',args:[]}]});
  const planned=verify(root);
  assert.equal(planned.results[0].launcher,'missing');
  assert.equal(planned.results[0].spawnable,false);
  assert.match(planned.results[0].problems[0],/not found on PATH/);
  const r=verify(root,{run:true});
  assert.equal(r.ok,false);
  assert.match(r.results[0].problems[0],/not found on PATH/);
  assert.ok(check(root).pending.some(p=>p.includes('Suite ghost')));
});
test('surefire empty-name cases are counted, and one bad report does not hide the others',t=>{
  // Surefire writes name="" when the test class itself fails to initialise.
  const alone=junit('<testsuite tests="1" errors="1"><testcase name="" classname="C"><error/></testcase></testsuite>');
  assert.equal(alone.length,1);assert.equal(alone[0].failed,true);assert.ok(alone[0].id.startsWith('C#'));
  const root=fixture(t);
  fs.mkdirSync(path.join(root,'reports'),{recursive:true});
  const good='<testsuite tests="1"><testcase classname="G" name="ok"/></testsuite>';
  // The reports must be rewritten during the run, otherwise freshness checking rejects them as stale.
  const writer=`const fs=require('node:fs');fs.writeFileSync('reports/good.xml',${JSON.stringify(good)});fs.writeFileSync('reports/bad.xml',${JSON.stringify('<html>not junit</html>')});`;
  json(root,'.ai/verification.json',{schemaVersion:1,suites:[{id:'mixed',kind:'test',cwd:'.',executable:process.execPath,args:['-e',writer],reports:['reports'],expectedCases:['G#ok'],discoveryEvidence:'fixture: one good and one unparseable report'}]});
  const r=verify(root,{run:true});
  assert.equal(r.results[0].tests,1);
  assert.ok(r.results[0].problems.some(p=>p.includes('Unparseable report')));
  assert.equal(r.ok,false,'an unparseable report must not be a silent pass');
});
test('the case inventory is written from a real run and a vanished case is detected',t=>{
  const root=fixture(t);
  const two='<testsuite tests="2"><testcase classname="C" name="a"/><testcase classname="C" name="b"/></testsuite>';
  suite(root,two,{expected:[]});
  assert.throws(()=>verify(root,{inventory:true}),/requires --run/);
  const first=verify(root,{run:true,inventory:true});
  assert.equal(first.inventory[0].after,2);
  assert.equal(first.inventory[0].addedCount,2);
  const saved=read(root,'.ai/verification.json');
  assert.deepEqual([...saved.suites[0].expectedCases].sort(),['C#a','C#b']);
  // The suite now emits only one case; the baseline must notice the missing one.
  suite(root,'<testsuite tests="1"><testcase classname="C" name="a"/></testsuite>',{expected:saved.suites[0].expectedCases});
  const second=verify(root,{run:true});
  assert.equal(second.ok,false);
  assert.deepEqual(second.results[0].missing,['C#b']);
  // A run that observes nothing must not wipe an existing baseline.
  suite(root,'<testsuite/>',{expected:saved.suites[0].expectedCases});
  const third=verify(root,{run:true,inventory:true});
  assert.ok(third.results[0].problems.some(p=>p.includes('Inventory not written')));
  assert.deepEqual([...read(root,'.ai/verification.json').suites[0].expectedCases].sort(),['C#a','C#b']);
});
test('evidence citations must resolve to a real line, and quotes must match it',t=>{
  const root=fixture(t);
  fs.mkdirSync(path.join(root,'src/main/java'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/java/RealThing.java'),'public class RealThing {\n  void guard() { return; }\n}\n');
  const coverage=read(root,'.ai/coverage.json');
  const identity=coverage.records.find(r=>r.id==='identity');
  Object.assign(identity,{status:'confirmed',summary:'Fixture',rules:[],noConstraint:true});
  identity.evidence=['src/main/java/RealThing.java:2 "void guard()"'];
  json(root,'.ai/coverage.json',coverage);
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  identity.evidence=['src/main/java/Nowhere.java:1'];json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('does not exist')));
  identity.evidence=['src/main/java/RealThing.java:99'];json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('line out of range')));
  identity.evidence=['src/main/java/RealThing.java:2 "a sentence that is not there"'];json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('quote not found')));
  identity.evidence=['src/main/java/RealThing.java:2 "void guard()"'];json(root,'.ai/coverage.json',coverage);
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  // A dotfile is a legitimate citation target.
  identity.evidence=['.gitignore:1'];json(root,'.ai/coverage.json',coverage);
  assert.ok(check(root).errors.some(e=>e.includes('does not exist')||e.includes('out of range')));
});
test('a rule naming a symbol that does not exist in the repository is questioned, not invented',t=>{
  const root=fixture(t),dir=path.join(root,'.ai/rules/project'),router=path.join(dir,'README.md');
  fs.mkdirSync(path.join(root,'src/main/java'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/java/RealThing.java'),'public class RealThing { void guard() {} }\n');
  // A symbol that exists only in a query file is found there, not in a capped corpus.
  fs.mkdirSync(path.join(root,'database-migrations'),{recursive:true});
  fs.writeFileSync(path.join(root,'database-migrations/V1__roles.sql'),'GRANT SELECT ON ALL TABLES TO app_reader;\n');
  const coverage=read(root,'.ai/coverage.json');
  Object.assign(coverage.records.find(r=>r.id==='identity'),{status:'confirmed',summary:'Fixture',evidence:['src/main/java/RealThing.java:1'],rules:['PR-001'],noConstraint:false});
  json(root,'.ai/coverage.json',coverage);
  const rule=body=>fs.writeFileSync(path.join(dir,'PR-001-probe.md'),body);
  fs.appendFileSync(router,'\n- [Probe](PR-001-probe.md)\n');
  rule('---\nid: PR-001\ndomain: identity\nsource: src/main/java/RealThing.java:1\n---\n# Probe\n\nReads `RealThing.guard` and the `app_reader` role before writing.\n');
  assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
  // A symbol nobody can find is a question: a rule may be forbidding a concept rather than naming an
  // identifier, and the tool cannot tell the difference, so it must not call the rule wrong.
  rule('---\nid: PR-001\ndomain: identity\nsource: src/main/java/RealThing.java:1\n---\n# Probe\n\nReads `GhostThing.phantom` before writing.\n');
  const r=check(root);
  assert.ok(r.pending.some(e=>e.includes('GhostThing')&&e.includes('confirm it is a concept')),JSON.stringify(r.pending));
  assert.ok(!r.errors.some(e=>e.includes('GhostThing')),JSON.stringify(r.errors));
  // Naming a symbol in a document does not make it exist: only the source extensions count, so a rule
  // cannot satisfy its own claim, and a design note cannot vouch for a class that was never written.
  fs.writeFileSync(path.join(root,'docs-notes.md'),'GhostThing.phantom is planned.\n');
  const again=check(root);
  assert.ok(again.pending.some(e=>e.includes('GhostThing')),'a markdown mention must not count as the identifier existing');
});
test('generated CLI is portable, read-only by default, and reports pending readiness',t=>{
  const root=fixture(t);repo(root);
  for(const [args,status] of [[['check'],0],[['check','--ready'],1],[['doctor'],0],[['verify'],1],[['sync'],0]]) {
    const r=spawnSync(process.execPath,[path.join(root,'.ai/tools/ai.mjs'),...args],{cwd:os.tmpdir(),encoding:'utf8',windowsHide:true});
    assert.equal(r.status,status,r.stderr);assert.ok(JSON.parse(r.stdout));
  }
  assert.equal(git(root,'status','--porcelain'),'');
});

// ---- Gates added in 4.12: file hygiene, commit message, migrations, server-side gate, receipt ----
const confirmConvention=root=>{const g=read(root,'.ai/gates/config.json');Object.assign(g.commitMessage,{status:'confirmed'});json(root,'.ai/gates/config.json',g);return g;};
test('private, artifact, ignored and oversized files are reported without being opened',t=>{
  const root=fixture(t);repo(root);
  fs.writeFileSync(path.join(root,'.env.production'),'DATABASE_PASSWORD=Prod123456\n');
  fs.writeFileSync(path.join(root,'application.pid'),'12345\n');
  fs.writeFileSync(path.join(root,'app.log'),'started\n');
  fs.writeFileSync(path.join(root,'.env.example'),'DATABASE_PASSWORD=<set-me>\n');
  // A file the project ignores is local output. Git itself keeps it out of a normal add; the rule
  // exists for the case where a tool forces it in anyway.
  fs.writeFileSync(path.join(root,'.gitignore'),'*.log\nbuild/\n');fs.mkdirSync(path.join(root,'build'),{recursive:true});fs.writeFileSync(path.join(root,'build/out.js'),'x\n');
  fs.mkdirSync(path.join(root,'libs'),{recursive:true});fs.writeFileSync(path.join(root,'libs/app.jar'),Buffer.alloc(1100000,1));
  git(root,'add','-A');
  assert.equal(git(root,'diff','--cached','--name-only','--','build/out.js'),'','an ignored file is not staged by a normal add');
  git(root,'add','-f','build/out.js');
  const r=gate(root,'pre-commit');
  assert.equal(r.ok,false);
  const byFile=Object.fromEntries(r.scan.findings.map(f=>[f.file,f.rule]));
  const rulesFor=file=>r.scan.findings.filter(f=>f.file===file).map(f=>f.rule).sort();
  // A file that is private by nature is blocking; local output is a review candidate that --strict blocks.
  assert.equal(byFile['.env.production'],'FORBIDDEN-FILE');
  assert.equal(byFile['application.pid'],'ARTIFACT-FILE');
  // build/ is ignored and nothing else describes it: only the ignore rule reports it.
  assert.deepEqual(rulesFor('build/out.js'),['IGNORED-FILE']);
  assert.equal(byFile['libs/app.jar'],'LARGE-FILE');
  // The template for a dotenv file is legitimate and stays silent.
  assert.ok(!byFile['.env.example']);
  assert.ok(!JSON.stringify(r).includes('Prod123456'));
  // A file the project tracks but later decided to ignore is not re-reported by an unrelated change:
  // the rule judges additions, not history.
  fs.writeFileSync(path.join(root,'kept.log'),'kept\n');git(root,'add','-f','kept.log');git(root,'commit','-qm','chore: keep a log');
  fs.appendFileSync(path.join(root,'kept.log'),'more\n');git(root,'add','kept.log');
  assert.ok(!gate(root,'pre-commit').scan.findings.some(f=>f.rule==='IGNORED-FILE'));
});
test('the commit message convention is not enforced until the team confirms it',t=>{
  const root=fixture(t);repo(root);
  const msg=text=>{const p=path.join(root,'.git','COMMIT_EDITMSG');fs.writeFileSync(p,text+'\n');return p;};
  let r=gate(root,'commit-msg',{message:msg('did some stuff')});
  assert.equal(r.ok,true,'pending: reported, not blocked');assert.equal(r.status,'pending');
  confirmConvention(root);
  r=gate(root,'commit-msg',{message:msg('did some stuff')});
  assert.equal(r.ok,false);assert.equal(r.findings[0].rule,'COMMIT-MESSAGE');
  assert.equal(gate(root,'commit-msg',{message:msg('feat(points): deduct on refund')}).ok,true);
  assert.equal(gate(root,'commit-msg',{message:msg('feat(points)!: breaking rename')}).ok,true);
  assert.equal(gate(root,'commit-msg',{message:msg('Merge branch \'topic\'')}).ok,true);
  assert.equal(gate(root,'commit-msg',{message:msg('Revert "feat: x"')}).ok,true);
  assert.equal(gate(root,'commit-msg',{message:msg('# comment only')}).ok,true);
  const long='feat: '+'x'.repeat(80);
  r=gate(root,'commit-msg',{message:msg(long)});
  assert.equal(r.ok,false);assert.match(r.findings[0].message,/limit is 72/);
  // A ticket reference is enforced only when the team declares the pattern. It is written the way a
  // person would write it in the JSON file, backslashes included, so the test proves that form works.
  const g=confirmConvention(root);g.commitMessage.ticket=JSON.parse('"'+String.fromCharCode(92,92)+'((?:PROJ|APP)-'+String.fromCharCode(92,92)+'d+'+String.fromCharCode(92,92)+')"');json(root,'.ai/gates/config.json',g);
  assert.equal(gate(root,'commit-msg',{message:msg('feat(points): deduct on refund')}).ok,false);
  assert.equal(gate(root,'commit-msg',{message:msg('feat(points): deduct on refund (APP-123)')}).ok,true);
  // Malformed policy fails closed.
  g.commitMessage.types='nope';json(root,'.ai/gates/config.json',g);
  assert.throws(()=>gate(root,'commit-msg',{message:msg('feat: x')}),/Invalid commit message policy/);
});
test('the push gate judges each outgoing commit subject, and merges are exempt',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  const commit=(file,text,message)=>{fs.writeFileSync(path.join(root,file),text);git(root,'add','.');git(root,'commit','-qm',message);};
  commit('a.txt','a\n','did some stuff');
  const head=git(root,'rev-parse','HEAD'),input=`refs/heads/example ${head} refs/heads/example ${baseline}\n`;
  // Pending: the bad subject passes the push gate untouched.
  assert.equal(gate(root,'pre-push',{input}).ok,true);
  confirmConvention(root);
  const r=gate(root,'pre-push',{input});
  assert.equal(r.ok,false);
  assert.deepEqual(r.commits.findings.map(f=>f.rule),['COMMIT-MESSAGE']);
  assert.ok(r.summary.some(s=>s.includes('did some stuff')));
  // Rewording the commit is the fix; an amended head then passes.
  git(root,'commit','-q','--amend','-m','feat(a): add a');
  const amended=git(root,'rev-parse','HEAD');
  assert.equal(gate(root,'pre-push',{input:`refs/heads/example ${amended} refs/heads/example ${baseline}\n`}).ok,true);
});
test('a new branch pushes its whole history and merges are scanned by their own additions',t=>{
  const root=fixture(t);repo(root);
  const commit=(file,text,message)=>{fs.writeFileSync(path.join(root,file),text);git(root,'add','.');git(root,'commit','-qm',message);};
  commit('a.txt','a\n','feat: a');
  git(root,'checkout','-qb','topic');commit('t.txt','t\n','feat: t');
  git(root,'checkout','-q','-');commit('b.txt','b\n','feat: b');
  git(root,'merge','-q','--no-ff','topic','-m','Merge topic');
  fs.writeFileSync(path.join(root,'Merge.java'),'e.printStackTrace();\n');git(root,'add','.');git(root,'commit','-qm','feat: merge result');
  const head=git(root,'rev-parse','HEAD');
  const r=gate(root,'pre-push',{input:`refs/heads/example ${head} refs/heads/example ${'0'.repeat(40)}\n`});
  // The merge itself introduced nothing; the follow-up commit's addition is what gets caught.
  assert.equal(r.ok,false);
  assert.ok(r.reports.some(x=>x.findings.some(f=>f.file==='Merge.java'&&f.rule==='LOG-PRINT')));
  assert.ok(!r.reports.some(x=>x.findings.some(f=>f.file==='t.txt'||f.file==='a.txt')));
});
test('published migrations are immutable and new versions are unique and increasing',t=>{
  const root=fixture(t),dir=path.join(root,'src/main/resources/db/migration');
  fs.mkdirSync(dir,{recursive:true});
  const mig=(n,body)=>fs.writeFileSync(path.join(dir,`V${n}__x.sql`),body);
  mig(1,'CREATE TABLE a(id INT);\n');mig(2,'CREATE TABLE b(id INT);\n');repo(root);
  const staged=()=>gate(root,'migrations',{});
  assert.equal(staged().ok,true,'index equals HEAD');
  // Editing a published migration.
  mig(2,'CREATE TABLE b(id BIGINT);\n');git(root,'add','.');
  let r=staged();assert.equal(r.ok,false);assert.deepEqual(r.findings.map(f=>f.rule),['MIGRATION-IMMUTABLE']);
  git(root,'restore','--staged','.');fs.writeFileSync(path.join(dir,'V2__x.sql'),'CREATE TABLE b(id INT);\n');
  // V3 and V3.0 are the same version to Flyway, so they collide; a file with no version is not a migration.
  mig('3','CREATE TABLE c(id INT);\n');mig('3.0','CREATE TABLE d(id INT);\n');fs.writeFileSync(path.join(dir,'notes.txt'),'x\n');git(root,'add','.');
  r=staged();
  assert.deepEqual(r.findings.filter(f=>f.rule==='MIGRATION-DUPLICATE').map(f=>path.basename(f.file)).sort(),['V3.0__x.sql','V3__x.sql']);
  assert.ok(r.findings.some(f=>f.rule==='MIGRATION-NAME'&&f.file.endsWith('notes.txt')));
  assert.equal(r.ok,false);
  fs.unlinkSync(path.join(dir,'V3.0__x.sql'));fs.unlinkSync(path.join(dir,'notes.txt'));git(root,'add','.');
  // A version the published history has already passed is out of order, unless the project allows it.
  assert.ok(staged().ok,'V3 above V2 is the normal case');
  fs.unlinkSync(path.join(dir,'V3__x.sql'));mig('1_1','CREATE TABLE e(id INT);\n');git(root,'add','.');
  assert.deepEqual(staged().findings.map(f=>f.rule),['MIGRATION-ORDER']);
  const gates=read(root,'.ai/gates/config.json');gates.migrations.outOfOrder=true;json(root,'.ai/gates/config.json',gates);
  assert.equal(staged().ok,true,'outOfOrder is an explicit project decision');
  gates.migrations.outOfOrder=false;json(root,'.ai/gates/config.json',gates);
  fs.unlinkSync(path.join(dir,'V1_1__x.sql'));git(root,'add','.');
  // A bad name and an illegal file mode are both reported.
  fs.writeFileSync(path.join(dir,'V4.x.sql'),'SELECT 1;\n');git(root,'add','.');
  assert.ok(staged().findings.some(f=>f.rule==='MIGRATION-NAME'&&f.file.endsWith('V4.x.sql')));
  fs.unlinkSync(path.join(dir,'V4.x.sql'));fs.writeFileSync(path.join(dir,'V4__y.sql'),'SELECT 1;\n');git(root,'add','.');git(root,'update-index','--chmod=+x','src/main/resources/db/migration/V4__y.sql');
  assert.ok(staged().findings.some(f=>f.rule==='MIGRATION-NAME'&&f.file.endsWith('V4__y.sql')));
  // Unversioned files are allowed when they match the allow list; others are not.
  git(root,'update-index','--chmod=-x','src/main/resources/db/migration/V4__y.sql');
  fs.writeFileSync(path.join(dir,'R__views.sql'),'SELECT 1;\n');git(root,'add','.');
  assert.ok(!staged().findings.some(f=>f.file.endsWith('R__views.sql')));
  // A removal of a published migration is never allowed.
  git(root,'rm','-q','--cached','src/main/resources/db/migration/V1__x.sql');
  assert.ok(staged().findings.some(f=>f.rule==='MIGRATION-DELETED'));
  // The commit gate includes the same judgement.
  assert.equal(gate(root,'pre-commit').ok,false);
});
test('the server-side gate is the push gate at one revision and refuses to run without a base',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  fs.writeFileSync(path.join(root,'A.java'),'e.printStackTrace();\n');git(root,'add','.');git(root,'commit','-qm','feat: a');
  const head=git(root,'rev-parse','HEAD');
  // A missing base is a misconfigured job, not a green pipeline.
  assert.throws(()=>gate(root,'ci',{head}),/base revision is required/);
  assert.throws(()=>gate(root,'ci',{base:'not-a-rev',head}),/not in this clone/);
  const r=gate(root,'ci',{base:baseline,head});
  assert.equal(r.ok,false);assert.equal(r.mode,'ci');
  assert.ok(r.summary.some(s=>s.includes('A.java:1')&&s.includes('LOG-PRINT')));
  // A zero base is a first push: change-scoped checks are skipped, and that fact is reported rather than hidden.
  const first=gate(root,'ci',{base:'0'.repeat(40),head});
  assert.equal(first.ok,true);assert.ok(first.skipped[0].includes('First push'));
});
test('the CI template is adopted only on request and never overwrites a pipeline',t=>{
  const root=fixture(t);
  for(const p of ['gitlab','github'])assert.ok(fs.existsSync(path.join(root,`.ai/ci/${p}.yml`)),p);
  const preview=adoptCi(root,{platform:'gitlab'});
  assert.equal(preview.mode,'preview');assert.ok(!fs.existsSync(path.join(root,'.gitlab-ci.yml')));
  adoptCi(root,{platform:'gitlab',write:true});
  assert.ok(fs.readFileSync(path.join(root,'.gitlab-ci.yml'),'utf8').includes('gate ci'));
  assert.throws(()=>adoptCi(root,{platform:'gitlab',write:true}),/already exists/);
  adoptCi(root,{platform:'github',write:true});
  assert.ok(fs.existsSync(path.join(root,'.github/workflows/ai-gate.yml')));
});
test('a delivery receipt is bound to one commit, needs passing gates and real tests, and verifies by head',t=>{
  const root=fixture(t);repo(root);
  // No suites: there is nothing to attest, so no receipt.
  let r=ship(root);
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>p.includes('No executable verification suites')));
  suite(root,pass,{expected:['Example#works']});
  const commit=(file,text,message)=>{fs.writeFileSync(path.join(root,file),text);git(root,'add','.');git(root,'commit','-qm',message);};
  // The suite configuration is a gate file: it decides what "verified" means, so the gate asks for it
  // to be committed on its own, before the change that will be verified by it.
  git(root,'add','.');git(root,'commit','-qm','chore: configure the unit suite');
  commit('a.txt','a\n','feat: a');
  const head=git(root,'rev-parse','HEAD');
  // Uncommitted work is not part of any commit, so the receipt waits.
  fs.writeFileSync(path.join(root,'b.txt'),'b\n');
  assert.equal(ship(root).ok,false);
  fs.unlinkSync(path.join(root,'b.txt'));
  // A secret in the outgoing change blocks the receipt.
  fs.writeFileSync(path.join(root,'c.yml'),'password: Prod123456\n');git(root,'add','.');git(root,'commit','-qm','feat: c');
  r=ship(root);assert.equal(r.ok,false);assert.ok(r.summary.some(s=>s.includes('SECRET-CONFIG-VALUE')));
  git(root,'reset','-q','--hard',head);
  r=ship(root);
  assert.equal(r.ok,true,JSON.stringify({problems:r.problems,summary:r.summary}));
  assert.equal(r.receipt.path,`.ai/reports/ship-${head.slice(0,12)}.json`);
  const receipt=read(root,r.receipt.path);
  assert.equal(receipt.head,head);assert.equal(receipt.results.verify.suites[0].executed,1);
  assert.equal(receipt.results.verify.suites[0].reports[0].sha256.length,64);
  assert.equal(receipt.digest.length,64);
  // Verification accepts the receipt for this head and rejects it for another.
  assert.equal(ship(root,{verifyReceipt:r.receipt.path}).ok,true);
  assert.equal(ship(root,{verifyReceipt:r.receipt.path,head:'HEAD~1'}).ok,false);
  const unresolved=ship(root,{verifyReceipt:r.receipt.path,head:'refs/heads/missing'});
  assert.equal(unresolved.ok,false);assert.match(unresolved.problems[0],/Cannot resolve the head/);
  // An edited receipt no longer matches its digest.
  receipt.results.verify.ok=false;json(root,r.receipt.path,receipt);
  const forged=ship(root,{verifyReceipt:r.receipt.path});
  assert.equal(forged.ok,false);assert.ok(forged.problems.some(p=>p.includes('digest')));
  // The receipt and the test report are local output: they never modify a tracked file.
  assert.equal(git(root,'status','--porcelain','--untracked-files=no'),'');
  assert.ok(fs.existsSync(path.join(root,'.ai/reports')));
});
test('the installed hooks run through a real git commit and push',t=>{
  const root=fixture(t);repo(root);
  // Hooks are installed for real; commits below must not use the helper that disables them.
  gate(root,'install',{write:true});
  assert.equal(gate(root,'status').installed,true);
  const raw=(...args)=>{const r=spawnSync('git',['-c','commit.gpgsign=false',...args],{cwd:root,encoding:'utf8',windowsHide:true});return {status:r.status,out:r.stdout+r.stderr};};
  // 1. A plaintext credential in configuration is refused at commit time and the message says where.
  fs.writeFileSync(path.join(root,'src-prod.properties'),'db.password=Prod123456\n');git(root,'add','src-prod.properties');
  let c=raw('commit','-qm','feat: leak');
  assert.notEqual(c.status,0,'the commit is refused');
  assert.ok(c.out.includes('SECRET-CONFIG-VALUE')&&c.out.includes('src-prod.properties:1'),c.out);
  assert.ok(!c.out.includes('Prod123456'),'the value is not echoed');
  assert.equal(raw('log','--oneline','-1').out.split('\n')[0].endsWith('baseline'),true,'nothing was committed');
  // 2. Once fixed, the same change goes through, and the hook prints nothing on success.
  fs.writeFileSync(path.join(root,'src-prod.properties'),'db.password=${DB_PASSWORD}\n');git(root,'add','src-prod.properties');
  c=raw('commit','-qm','feat: inject the password');
  assert.equal(c.status,0,c.out);assert.equal(c.out,'');
  // 3. The commit-msg hook enforces the convention once the team confirmed it, and --no-verify is the only way around it.
  confirmConvention(root);
  fs.writeFileSync(path.join(root,'b.txt'),'b\n');git(root,'add','b.txt');
  c=raw('commit','-qm','did some stuff');
  assert.notEqual(c.status,0);assert.ok(c.out.includes('COMMIT-MESSAGE'));
  c=raw('commit','-qm','feat(b): add b');
  assert.equal(c.status,0,c.out);
  // 4. The push gate sees the same things over the whole outgoing range, including a secret that a
  // later commit removed. Both commits skip the local hooks: this is the history a bypassed gate leaves behind.
  fs.writeFileSync(path.join(root,'gone.properties'),'k=1\ntoken=abcdefghijklmnop\n');git(root,'add','gone.properties');
  let bypassed=raw('commit','--no-verify','-qm','feat: add then remove');
  assert.equal(bypassed.status,0,bypassed.out);
  fs.unlinkSync(path.join(root,'gone.properties'));git(root,'add','-A');
  bypassed=raw('commit','--no-verify','-qm','chore: remove it');
  assert.equal(bypassed.status,0,bypassed.out);
  const head=git(root,'rev-parse','HEAD'),baseline=git(root,'rev-list','--max-parents=0','HEAD');
  const pushed=spawnSync(shellForHook(),[path.join(root,'.ai/hooks/pre-push'),'origin','git@example.invalid:acme/app.git'],{cwd:root,encoding:'utf8',input:`refs/heads/main ${head} refs/heads/main ${baseline}\n`,windowsHide:true});
  assert.notEqual(pushed.status,0,'the push is refused');
  const text=pushed.stdout+pushed.stderr;
  assert.ok(text.includes('SECRET-CONFIG-VALUE')&&text.includes('gone.properties'),text.slice(0,600));
  gate(root,'uninstall',{write:true});
  assert.equal(gate(root,'status').installed,false);
});
test('synthetic test material can be waived exactly; a secret anywhere else cannot',t=>{
  const root=fixture(t);repo(root);const today=new Date().toISOString().slice(0,10);
  const test='src/test/java/com/x/LoginTest.java',prod='src/main/java/com/x/LoginService.java';
  fs.mkdirSync(path.dirname(path.join(root,test)),{recursive:true});fs.mkdirSync(path.dirname(path.join(root,prod)),{recursive:true});
  const line='    private static final String PASSWORD = "Str0ngPassw0rd!";';
  fs.writeFileSync(path.join(root,test),'class LoginTest {\n'+line+'\n}\n');
  fs.writeFileSync(path.join(root,prod),'class LoginService {\n'+line+'\n}\n');
  git(root,'add','src');
  const f=gate(root,'pre-commit').scan.findings.find(x=>x.rule==='SECRET-ASSIGNMENT'&&x.file===test);
  assert.ok(f,'the literal is reported in the test path too');
  const entry=extra=>({rule:f.rule,object:f.file,fingerprint:f.fingerprint,owner:'author',approvedBy:'reviewer',approvedAt:today,expires:'2099-01-01',reason:'synthetic credential for a unit test',approvalEvidence:'fixture decision record',...extra});
  // Not declared synthetic: refused.
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({})]});
  assert.throws(()=>exceptions(root),/synthetic material under a test path/);
  // Declared synthetic but outside a test path: refused, so a real credential cannot be laundered.
  const prodF=candidates(line,prod)[0];
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({object:prodF.file,fingerprint:prodF.fingerprint,synthetic:true})]});
  assert.throws(()=>exceptions(root),/synthetic material under a test path/);
  // Declared synthetic under a test path: that exact finding is waived, the production one is not.
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[entry({synthetic:true})]});
  const r=gate(root,'pre-commit');
  assert.equal(r.ok,false,'the production literal still blocks');
  assert.equal(r.scan.findings.find(x=>x.file===test).status,'approved-exception');
  assert.equal(r.scan.findings.find(x=>x.file===prod).status,'candidate');
  // A waiver is per exact line: editing the literal needs a new decision.
  fs.writeFileSync(path.join(root,test),'class LoginTest {\n    private static final String PASSWORD = "An0therPassw0rd!";\n}\n');git(root,'add','src');
  assert.equal(gate(root,'pre-commit').scan.findings.find(x=>x.file===test).status,'candidate');
});
test('the generated project passes its own strict gates',t=>{
  // Whatever the template emits must be clean under the template's own rules, or every new project
  // would start with a blocked first commit.
  for(const newMode of [false,true]) {
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'ai-system-test-'));
    t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    const config=newMode
      ?{schemaVersion:2,mode:'new',name:'Example Application',language:'简体中文',projectType:'spring-boot',basePackage:'com.example.application',features:['sample'],workflow:'kiro',git:{required:true,initialize:false},taskManagement:{provider:'git',decision:'fixture'}}
      :{schemaVersion:1,name:'Fixture',language:'English',repositoryMode:'single',modules:[{path:'.',role:'fixture'}],stack:[],commands:[],profiles:['backend','frontend'],clients:['agents','claude'],decisions:[],sources:[],workflow:'spec'};
    initialize({config,target:root,write:true});repo(root);
    const all=scan(root,{all:true,strict:true});
    assert.equal(all.ok,true,`${newMode?'new':'existing'}: ${JSON.stringify(all.findings.map(f=>f.rule+' '+f.file+':'+f.line))}`);
    assert.equal(gate(root,'pre-commit').ok,true);
    assert.equal(check(root).ok,true,JSON.stringify(check(root).errors));
    for(const p of ['.ai/hooks/commit-msg','.ai/gates/config.json','.ai/ci/gitlab.yml','.ai/ci/github.yml','.ai/tools/migrations.mjs','.ai/tools/ship.mjs'])assert.ok(fs.existsSync(path.join(root,p)),p);
    const registry=read(root,'.ai/registry.json');
    for(const id of ['commit-message-gate','migration-gate','ci-templates','delivery-receipt'])assert.equal(registry.capabilities.find(c=>c.id===id)?.status,'included',id);
    if(newMode)assert.deepEqual(read(root,'.ai/gates/config.json').migrations.paths,['src/main/resources/db/migration']);
  }
});

// ---- 4.13: the behavioural layer, and the gate protecting itself ----
// A suite whose command is this process: it writes the JUnit report named by SUITE_XML and exits with
// SUITE_EXIT. Both travel in argv, so no shell quoting is involved anywhere.
const suiteScript=`require('node:fs').mkdirSync('reports',{recursive:true});require('node:fs').writeFileSync('reports/result.xml',process.argv[1]);process.exit(Number(process.argv[2]));`;
const xmlPassing='<testsuite tests="1"><testcase classname="C" name="works"/></testsuite>';
const xmlFailing='<testsuite tests="1"><testcase classname="C" name="broken"><failure/></testcase></testsuite>';
const xmlSleeping='<testsuite tests="1"><testcase classname="C" name="slow"/></testsuite>';
const configure=(root,suites)=>json(root,'.ai/verification.json',{schemaVersion:1,suites});
const oneSuite=(id,xml,exit=0,extra={})=>({id,kind:'test',cwd:'.',executable:process.execPath,args:['-e',suiteScript,xml,String(exit)],reports:['reports'],expectedCases:['C#'+(xml===xmlFailing?'broken':xml===xmlSleeping?'slow':'works')],discoveryEvidence:'fixture: the suite writes its own report',...extra});
// Commit only what is named, with the hooks the test helper disables.
const commitFiles=(root,files,message)=>{for(const f of files)git(root,'add','-f',f);git(root,'commit','-qm',message);return git(root,'rev-parse','HEAD');};
const pushInput=(head,base,ref='refs/heads/main')=>`${ref} ${head} ${ref} ${base}\n`;

test('a push runs the configured suites against the pushed commit, not the working copy',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  // The suite is configured and committed on its own: it is a gate file.
  configure(root,[oneSuite('unit',xmlPassing)]);const withSuite=commitFiles(root,['.ai/verification.json'],'chore: configure the unit suite');
  // The commit being pushed fails its test. The working copy is then "fixed" without committing.
  fs.writeFileSync(path.join(root,'src'), '');
  configure(root,[oneSuite('unit',xmlFailing,1)]);
  const bad=commitFiles(root,['.ai/verification.json'],'feat: a change that breaks the suite');
  configure(root,[oneSuite('unit',xmlPassing)]);
  let r=gate(root,'pre-push',{input:pushInput(bad,withSuite)});
  assert.equal(r.ok,false,'a failing suite on the pushed commit stops the push');
  assert.equal(r.verification.ran[0].status,'failed');assert.equal(r.verification.ran[0].failures,1);
  assert.ok(r.summary.some(s=>s.startsWith('VERIFY unit:')&&s.includes('failed')),'the suite and its problem are named');
  // The push leaves no throwaway checkout behind.
  assert.equal(git(root,'worktree','list').split('\n').length,1);
  // A passing suite on the pushed commit passes, and its count is reported.
  configure(root,[oneSuite('unit',xmlPassing)]);
  const good=commitFiles(root,['.ai/verification.json'],'fix: the suite passes again');
  git(root,'checkout','-q',good);configure(root,[oneSuite('unit',xmlFailing,1)]);
  r=gate(root,'pre-push',{input:pushInput(good,withSuite)});
  assert.equal(r.ok,true,JSON.stringify(r.verification));
  assert.deepEqual(r.verification.ran.map(x=>[x.id,x.status,x.executed]),[['unit','passed',1]]);
  assert.ok(r.summary.some(s=>s.includes('VERIFY unit passed: 1 executed, 0 failed')));
  const batch=gate(root,'pre-push',{input:pushInput(bad,withSuite,'refs/heads/bad')+
    pushInput(good,withSuite,'refs/heads/good')+pushInput(good,withSuite,'refs/heads/alias')});
  assert.equal(batch.ok,false);
  assert.deepEqual(batch.verification.commits.map(({commit,ok})=>[commit,ok]),[[bad,false],[good,true]]);
  // A static refusal does not spend test time: the suites are not started and the report says so.
  fs.writeFileSync(path.join(root,'leak.properties'),'db.password=Prod123456\n');
  const leaky=commitFiles(root,['leak.properties'],'feat: leak');
  r=gate(root,'pre-push',{input:pushInput(leaky,good)});
  assert.equal(r.ok,false);assert.equal(r.verification.ran.length,0);
  assert.ok(r.verification.notes[0].includes('not started'));
});
test('with no suites configured a push is stopped for a project that requires them and only reported otherwise',t=>{
  const existing=fixture(t);repo(existing);const base=git(existing,'rev-parse','HEAD');
  fs.writeFileSync(path.join(existing,'a.txt'),'a\n');const head=commitFiles(existing,['a.txt'],'feat: a');
  let r=gate(existing,'pre-push',{input:pushInput(head,base)});
  assert.equal(r.ok,true);assert.equal(r.verification.blocking,false);
  assert.ok(r.summary.some(s=>s.startsWith('VERIFY No verification suites')),'but the fact is in the report, not hidden');
  const gates=read(existing,'.ai/gates/config.json');gates.push.requireSuites=true;json(existing,'.ai/gates/config.json',gates);
  const strictHead=commitFiles(existing,['.ai/gates/config.json'],'chore: require suites before push');
  r=gate(existing,'pre-push',{input:pushInput(strictHead,base)});
  assert.equal(r.ok,false);assert.equal(r.verification.blocking,true);
  assert.ok(r.summary.some(s=>s.includes('requires verification suites')));
  // A new project is generated with that requirement on.
  const fresh=fs.mkdtempSync(path.join(os.tmpdir(),'ai-system-test-'));
  t.after(()=>fs.rmSync(fresh,{recursive:true,force:true}));
  initialize({config:{schemaVersion:2,mode:'new',name:'Layout',language:'English',projectType:'spring-boot',workflow:'kiro',git:{required:true,initialize:false},taskManagement:{provider:'git',decision:'fixture'}},target:fresh,write:true});
  assert.equal(read(fresh,'.ai/gates/config.json').push.requireSuites,true);
});
test('the push time budget is honoured: a suite that does not fit is not started and fails the run',t=>{
  const root=fixture(t);repo(root);
  // The first suite spends the whole budget sleeping; the second never starts.
  const sleeper={id:'sleeper',kind:'build',cwd:'.',executable:process.execPath,args:['-e','setTimeout(()=>process.exit(0),4000)'],timeoutMs:60000};
  const quick=oneSuite('unit',xmlPassing);
  configure(root,[sleeper,quick]);
  const plan=verify(root);
  assert.equal(plan.results.length,2);
  const run=verify(root,{run:true,budgetMs:1200});
  assert.equal(run.ok,false);
  assert.equal(run.results[0].status,'failed');assert.match(run.results[0].problems.join(' '),/time limit/);
  assert.equal(run.results[1].status,'failed');assert.match(run.results[1].problems.join(' '),/budget of 1200 ms is exhausted/);
  assert.ok(run.durationMs<3500,'the run returned when the budget ran out');
  assert.throws(()=>verify(root,{run:true,budgetMs:-1}),/Invalid time budget/,'a nonsense budget is refused');
});
test('a commit that edits the gate together with something else is refused, and cannot be waived',t=>{
  const root=fixture(t);repo(root);
  fs.writeFileSync(path.join(root,'src'), '');
  fs.writeFileSync(path.join(root,'a.txt'),'a\n');fs.writeFileSync(path.join(root,'.ai/tools/scan.mjs'),fs.readFileSync(path.join(root,'.ai/tools/scan.mjs'),'utf8')+'// edited\n');
  git(root,'add','-f','a.txt','.ai/tools/scan.mjs');
  let r=gate(root,'pre-commit');
  assert.equal(r.ok,false);assert.equal(r.gateChange[0].rule,'GATE-CHANGE');
  assert.ok(r.summary[0].includes('GATE-CHANGE')&&r.summary[0].includes('1 gate file(s) and 1 other file(s)'));
  // An exception cannot waive it: that is the whole point of the rule.
  const f=r.gateChange[0];
  json(root,'.ai/gates/exceptions.json',{schemaVersion:1,exceptions:[{rule:'GATE-CHANGE',object:f.waiver.object??'',fingerprint:f.waiver.fingerprint,owner:'dev',approvedBy:'lead',approvedAt:new Date().toISOString().slice(0,10),expires:'2099-01-01',reason:'self approval',approvalEvidence:'none'}]});
  assert.equal(gate(root,'pre-commit').ok,false);
  // Committed on its own, the gate edit is allowed through: it is one visible line in review.
  git(root,'restore','--staged','.ai/tools/scan.mjs');git(root,'checkout','--','.ai/tools/scan.mjs');
  assert.equal(gate(root,'pre-commit').ok,true);
  git(root,'commit','-qm','feat: a');
  fs.appendFileSync(path.join(root,'.ai/tools/scan.mjs'),'// edited\n');git(root,'add','.ai/tools/scan.mjs');
  assert.equal(gate(root,'pre-commit').ok,true);
  // Removing a gate file counts as changing the gate.
  git(root,'commit','-qm','chore: edit the scanner');git(root,'rm','-q','.ai/hooks/pre-commit');fs.writeFileSync(path.join(root,'b.txt'),'b\n');git(root,'add','b.txt');
  assert.equal(gate(root,'pre-commit').gateChange[0].rule,'GATE-CHANGE');
});
test('the push gate finds a gate edit folded into any commit of the range and lists exceptions the change adds',t=>{
  const root=fixture(t);repo(root);const baseline=git(root,'rev-parse','HEAD');
  fs.writeFileSync(path.join(root,'a.txt'),'a\n');
  // The gate file has to actually change for the commit to contain a change to the gate.
  const gates=read(root,'.ai/gates/config.json');gates.commitMessage.status='disabled';json(root,'.ai/gates/config.json',gates);
  const folded=commitFiles(root,['a.txt','.ai/gates/config.json'],'feat: a change that also touches the gate');
  // A clean commit after it: the folded edit must still be found, wherever it sits in the range.
  fs.writeFileSync(path.join(root,'c.txt'),'c\n');
  const head=commitFiles(root,['c.txt'],'feat: c');
  const r=gate(root,'pre-push',{input:pushInput(head,baseline)});
  assert.equal(r.ok,false);
  assert.equal(r.gateChanges.length,1);assert.ok(r.gateChanges[0].subject.length===12,'the offending commit is named');
  assert.ok(r.summary.some(s=>s.includes('GATE-CHANGE')&&s.includes(folded.slice(0,12))));
  // The server-side gate shares the judgement.
  assert.equal(gate(root,'ci',{base:baseline,head}).gateChanges.length,1);
  // An exception added by the change is reported as its own line, whatever it excuses.
  git(root,'reset','-q','--hard',baseline);git(root,'clean','-fdq');
  fs.writeFileSync(path.join(root,'note.txt'),'x\n');
  const clean=commitFiles(root,['note.txt'],'feat: clean');
  const before=read(root,'.ai/gates/exceptions.json');
  before.exceptions.push({rule:'TEST-DISABLED',object:'src/test/java/A.java',fingerprint:'a'.repeat(64),owner:'dev',approvedBy:'lead',approvedAt:new Date().toISOString().slice(0,10),expires:'2099-01-01',reason:'flaky',approvalEvidence:'ticket'});
  json(root,'.ai/gates/exceptions.json',before);
  const waived=commitFiles(root,['.ai/gates/exceptions.json'],'chore: register an exception');
  const after=gate(root,'pre-push',{input:pushInput(waived,clean)});
  assert.equal(after.ok,true,'an exception committed on its own does not block the push');
  assert.equal(after.exceptionsAdded.length,1);
  assert.ok(after.summary.some(s=>s.includes('EXCEPTION-ADDED')&&s.includes('TEST-DISABLED')&&s.includes('lead')));
  // Pushing a range that predates the exception does not report it.
  const earlier=gate(root,'pre-push',{input:pushInput(clean,baseline)});
  assert.equal(earlier.exceptionsAdded.length,0);
});
test('check reports gate code that no longer matches the generated baseline',t=>{
  const root=fixture(t);
  assert.ok(!check(root).pending.some(p=>p.includes('Gate code differs')),'a fresh project is at its baseline');
  // Policy is the project's to fill in: doing so is not drift.
  const gates=read(root,'.ai/gates/config.json');gates.commitMessage.status='disabled';json(root,'.ai/gates/config.json',gates);
  assert.ok(!check(root).pending.some(p=>p.includes('Gate code differs')));
  // The gate's own code is compared, and an edit is named file by file.
  fs.appendFileSync(path.join(root,'.ai/tools/scan.mjs'),'// one more line\n');
  let r=check(root);
  assert.equal(r.ok,true,'it is reported, not treated as a broken repository');
  assert.ok(r.pending.some(p=>p.includes('Gate code differs')&&p.includes('.ai/tools/scan.mjs')));
  // A gate file that is gone is not compared: its absence is reported elsewhere.
  fs.unlinkSync(path.join(root,'.ai/hooks/commit-msg'));
  assert.ok(check(root).errors.some(e=>e.includes('.ai/hooks/commit-msg')));
  // A project generated before provenance existed is simply not compared.
  fs.unlinkSync(path.join(root,'.ai/provenance.json'));
  assert.ok(!check(root).pending.some(p=>p.includes('Gate code differs')));
});

test('field review replays DDL migrations, detects type/enum drift, unregistered FKs and verifies live DB suite',t=>{
  const root=fixture(t);
  fs.mkdirSync(path.join(root,'src/main/resources/db/migration'),{recursive:true});
  fs.mkdirSync(path.join(root,'src/main/java/demo'),{recursive:true});
  fs.writeFileSync(path.join(root,'src/main/java/demo/OrderStatus.java'),
    'package demo;\npublic enum OrderStatus {\n  PENDING("pending"), PAID("paid");\n  OrderStatus(String c){}\n}\n');
  fs.writeFileSync(path.join(root,'src/main/resources/db/migration/V1__init.sql'),
    'CREATE TABLE app.member (id bigserial PRIMARY KEY, tenant_id bigint NOT NULL);\n' +
    'CREATE TABLE app.orders (id bigint PRIMARY KEY, tenant_id bigint NOT NULL, member_id varchar(32) NOT NULL, status character varying(32) NOT NULL, CHECK (status IN (\'pending\', \'legacy\')));\n');
  repo(root);
  json(root,'.ai/field-registry.json',{
    schemaVersion:1,status:'confirmed',suite:'unit',
    concepts:[
      {
        id:'member_id',kind:'reference',type:'bigint',nullable:false,
        authoritative:{repo:'.',table:'app.member',column:'id'},
        references:[{repo:'.',table:'app.orders',column:'member_id',nullable:false,scopeColumns:['tenant_id']}],
        testCase:'FieldIT#memberId'
      },
      {
        id:'order_status',kind:'enum',type:'varchar(32)',
        authoritative:{repo:'.',table:'app.orders',column:'status'},
        enumValues:['pending','paid'],
        javaEnum:{repo:'.',file:'src/main/java/demo/OrderStatus.java',enumName:'OrderStatus'},
        testCase:'FieldIT#orderStatus'
      }
    ]
  });
  suite(root,'<testsuite tests="2"><testcase classname="FieldIT" name="memberId"/><testcase classname="FieldIT" name="orderStatus"/></testsuite>',{expected:['FieldIT#memberId','FieldIT#orderStatus']});
  let fr=reviewFields(root,['.'],{executeSuite:false});
  assert.equal(fr.ok,false);
  assert.ok(fr.errors.some(e=>e.includes('member_id')&&e.includes('varchar(32)')&&e.includes('bigint')),JSON.stringify(fr.errors));
  assert.ok(fr.errors.some(e=>e.includes('order_status')&&e.includes('CHECK')&&e.includes('paid')),JSON.stringify(fr.errors));

  // Fix type and CHECK via additive V2 migration.
  fs.writeFileSync(path.join(root,'src/main/resources/db/migration/V2__fix_types.sql'),
    'ALTER TABLE app.orders ALTER COLUMN member_id TYPE bigint;\n' +
    'ALTER TABLE app.orders ADD CONSTRAINT chk_status CHECK (status IN (\'pending\', \'paid\'));\n');
  // Remove old conflicting CHECK only in V1 for clean test (since V1 is unapplied in this unit fixture)
  fs.writeFileSync(path.join(root,'src/main/resources/db/migration/V1__init.sql'),
    'CREATE TABLE app.member (id bigserial PRIMARY KEY, tenant_id bigint NOT NULL);\n' +
    'CREATE TABLE app.orders (id bigint PRIMARY KEY, tenant_id bigint NOT NULL, member_id varchar(32) NOT NULL, status character varying(32) NOT NULL);\n');
  fr=reviewFields(root,['.'],{executeSuite:true});
  assert.equal(fr.ok,true,JSON.stringify(fr.errors));
  assert.equal(fr.execution.executed,2);
  const inventory=read(root,'.ai/field-registry.json');
  delete inventory.concepts[0].testCase;
  json(root,'.ai/field-registry.json',inventory);
  assert.match(reviewFields(root,['.'],{executeSuite:true}).errors.join(),/missing testCase/);

  // An unregistered foreign key in V3 fails the review.
  fs.writeFileSync(path.join(root,'src/main/resources/db/migration/V3__fk.sql'),
    'CREATE TABLE app.audit_item (id bigint PRIMARY KEY, coupon_id bigint REFERENCES app.member(id));\n');
  fr=reviewFields(root,['.'],{executeSuite:false});
  assert.equal(fr.ok,false);
  assert.ok(fr.errors.some(e=>e.includes('Unregistered foreign key column')&&e.includes('coupon_id')),JSON.stringify(fr.errors));
});

test('java-conventions check catches @Lazy, Controller Mapper/Entity exposure, @Transactional misuse and dynamic annotation SQL',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ai-java-check-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  initialize({config:{schemaVersion:2,mode:'new',name:'JavaApp',language:'English',projectType:'spring-boot',workflow:'kiro',git:{required:true,initialize:false},taskManagement:{provider:'git',decision:'fixture'}},target:root,write:true});
  const badCtrl=path.join(root,'src/main/java/com/example/application/modules/sample/api/BadController.java');
  fs.writeFileSync(badCtrl,
    'package com.example.application.modules.sample.api;\n' +
    '@RestController\npublic class BadController {\n' +
    '  @Lazy private OrderMapper orderMapper;\n' +
    '  @GetMapping("/orders")\n  public UserEntity list(OrderDO req) { return null; }\n' +
    '}\n');
  const badSvc=path.join(root,'src/main/java/com/example/application/modules/sample/application/BadService.java');
  fs.writeFileSync(badSvc,
    'package com.example.application.modules.sample.application;\n' +
    'public class BadService {\n' +
    '  public void outer() { inner(); }\n' +
    '  @Transactional\n  private void inner() {}\n' +
    '  @Select("SELECT * FROM t WHERE name = ${name}")\n  public String find(String name) { return name; }\n' +
    '}\n');
  const r=check(root);
  assert.equal(r.ok,false);
  for(const code of ['JAVA-LAZY-DI','JAVA-CONTROLLER-MAPPER','JAVA-CONTROLLER-ENTITY-IO','JAVA-TRANSACTIONAL-MISUSE','JAVA-ANNOTATION-SQL-DYNAMIC']){
    assert.ok(r.errors.some(e=>e.includes(code)),`Expected ${code} in ${JSON.stringify(r.errors)}`);
  }
});

test('policy validates Kiro design.md classification and contract impact tables when design is approved',t=>{
  const root=fixture(t);
  const specDir=path.join(root,'.kiro/specs/order-flow');
  fs.mkdirSync(specDir,{recursive:true});
  const meta={feature_name:'order-flow',phase:'tasks',approvals:{requirements:{generated:true,approved:true},design:{generated:true,approved:true},tasks:{generated:true,approved:true}},ready_for_implementation:true};
  fs.writeFileSync(path.join(specDir,'requirements.md'),'# Req\n');
  fs.writeFileSync(path.join(specDir,'tasks.md'),'# Tasks\n');
  fs.writeFileSync(path.join(specDir,'spec.json'),JSON.stringify(meta,null,2)+'\n');
  fs.writeFileSync(path.join(specDir,'design.md'),'# Design\nALTER TABLE orders ADD COLUMN status varchar(16);\nUses OpenFeign to call billing.\n');
  let p=policy(root);
  assert.ok(p.errors.some(e=>e.includes('字段/枚举定级表')),JSON.stringify(p.errors));
  assert.ok(p.errors.some(e=>e.includes('契约影响表')),JSON.stringify(p.errors));

  fs.writeFileSync(path.join(specDir,'design.md'),
    '# Design\n## 字段/枚举定级表\n| 字段/枚举 | 变更类型 | 定级 | 状态 |\n|---|---|---|---|\n| status | 新增 | 固定枚举 | 待确认 |\n\n## 契约影响表\n| 契约 | 状态 |\n|---|---|\n| billing | 已确认 |\n');
  p=policy(root);
  assert.ok(p.errors.some(e=>e.includes('pending/待确认')),JSON.stringify(p.errors));

  fs.writeFileSync(path.join(specDir,'design.md'),
    '# Design\n## 字段/枚举定级表\n| 字段/枚举 | 变更类型 | 定级 | 状态 |\n|---|---|---|---|\n| status | 新增 | 固定枚举 | 已确认 |\n\n## 契约影响表\n| 契约 | 状态 |\n|---|---|\n| billing | 已确认 |\n');
  p=policy(root);
  assert.equal(p.ok,true,JSON.stringify(p.errors));
});

test('cross-repo contract review pairs Feign consumers with providers, checks shared artifact versions and runs contract suite',t=>{
  const root=fixture(t);
  const api=path.join(root,'svc-api'),orders=path.join(root,'svc-orders');
  fs.mkdirSync(path.join(api,'src/main/java/demo'),{recursive:true});
  fs.mkdirSync(path.join(orders,'src/main/java/demo'),{recursive:true});
  fs.appendFileSync(path.join(root,'.gitignore'),'\nsvc-api/\nsvc-orders/\n');
  const reg=read(root,'.ai/registry.json');
  reg.workspaceRepos=[{path:'svc-api',role:'api'},{path:'svc-orders',role:'orders'}];
  json(root,'.ai/registry.json',reg);

  fs.writeFileSync(path.join(api,'pom.xml'),'<project><dependencies><dependency><groupId>com.demo</groupId><artifactId>orders-contract</artifactId><version>1.0.0</version></dependency></dependencies></project>');
  fs.writeFileSync(path.join(orders,'pom.xml'),'<project><dependencies><dependency><groupId>com.demo</groupId><artifactId>orders-contract</artifactId><version>1.1.0</version></dependency></dependencies></project>');
  fs.writeFileSync(path.join(api,'src/main/java/demo/OrdersClient.java'),
    '@FeignClient(name = "orders", path = "/api/v1")\npublic interface OrdersClient {\n  @GetMapping("/orders/{id}")\n  OrderDto getOrder();\n}\n');
  fs.writeFileSync(path.join(orders,'src/main/java/demo/OrdersController.java'),
    '@RestController\n@RequestMapping("/api/v1")\npublic class OrdersController {\n  @GetMapping("/orders/{orderId}")\n  public OrderDto getOrder() { return null; }\n}\n');
  for (const dir of [api,orders]) fs.writeFileSync(path.join(dir,'OrderDto.java'),'record OrderDto(Long id) {}');
  repo(api);repo(orders);repo(root);

  json(root,'.ai/contract-review.json',{
    schemaVersion:1,status:'confirmed',suite:'unit',
    contracts:[{
      id:'get-order',
      consumer:{repo:'svc-api',file:'src/main/java/demo/OrdersClient.java',line:3},
      provider:{repo:'svc-orders',file:'src/main/java/demo/OrdersController.java',line:4},
      method:'GET',path:'/api/v1/orders/{id}',
      sharedArtifact:'com.demo:orders-contract',
      request:{absentReason:'Path variable only'},
      response:{from:{repo:'svc-orders',file:'OrderDto.java',name:'OrderDto'},to:{repo:'svc-api',file:'OrderDto.java',name:'OrderDto'}},
      testCase:'ContractIT#getOrder'
    }]
  });
  suite(root,'<testsuite tests="1"><testcase classname="ContractIT" name="getOrder"/></testsuite>',{expected:['ContractIT#getOrder']});
  let cr=reviewContracts(root,['.','svc-api','svc-orders'],{executeSuite:true});
  assert.equal(cr.ok,false);
  assert.ok(cr.errors.some(e=>e.includes('version mismatch')),JSON.stringify(cr.errors));

  // Align contract dependency version -> passes.
  fs.writeFileSync(path.join(api,'pom.xml'),'<project><dependencies><dependency><groupId>com.demo</groupId><artifactId>orders-contract</artifactId><version>1.1.0</version></dependency></dependencies></project>');
  cr=reviewContracts(root,['.','svc-api','svc-orders'],{executeSuite:true});
  assert.equal(cr.ok,true,JSON.stringify(cr.errors));

  // Path mismatch between Feign and Controller fails.
  fs.writeFileSync(path.join(api,'OrderDto.java'),'record OrderDto(String id) {}');
  fs.writeFileSync(path.join(api,'pom.xml'),'<project/>');
  const config=read(root,'.ai/contract-review.json');
  delete config.contracts[0].testCase;
  json(root,'.ai/contract-review.json',config);
  const failed=reviewContracts(root,['.','svc-api','svc-orders'],{executeSuite:true});
  for (const msg of ['unresolved shared artifact','missing testCase','response.id']) assert.ok(failed.errors.join().includes(msg),failed.errors.join());
  assert.equal(failed.execution,null);

  fs.writeFileSync(path.join(api,'src/main/java/demo/OrdersClient.java'),
    '@FeignClient(name = "orders", path = "/api/v2")\npublic interface OrdersClient {\n  @GetMapping("/orders/{id}")\n  Object getOrder();\n}\n');
  cr=reviewContracts(root,['.','svc-api','svc-orders'],{executeSuite:false});
  assert.equal(cr.ok,false);
  assert.ok(cr.errors.some(e=>e.includes('/api/v2/orders/{}')),JSON.stringify(cr.errors));
});

test('standalone child checkout checks snapshot contents and runs its own CI gate',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  const clone=fs.mkdtempSync(path.join(os.tmpdir(),'ai-standalone-child-'));
  t.after(()=>fs.rmSync(clone,{recursive:true,force:true}));
  fs.mkdirSync(child);
  fs.appendFileSync(path.join(root,'.gitignore'),'\nsvc-a/\n');
  const registry=read(root,'.ai/registry.json');
  registry.workspaceRepos=[{path:'svc-a',role:'service'}];
  json(root,'.ai/registry.json',registry);
  fs.writeFileSync(path.join(root,'.ai/checks/child-policy.mjs'),
    "import fs from 'node:fs'; let findings=[]; if(fs.existsSync('bad.txt'))findings.push({file:'bad.txt',message:'child rule triggered'}); console.log(JSON.stringify({findings}));");
  sync(root,{write:true,bundle:true});
  repo(root);repo(child);
  const base=git(child,'rev-parse','HEAD');
  fs.writeFileSync(path.join(child,'good.txt'),'allowed\n');
  const clean=commitFiles(child,['good.txt'],'feat: good change');
  fs.writeFileSync(path.join(child,'bad.txt'),'denied\n');
  const bad=commitFiles(child,['bad.txt'],'feat: bad change');
  // Copy the fixture's own Git database and worktree outside the umbrella.
  // This exercises standalone Git operations without a clone transport.
  fs.cpSync(child,clone,{recursive:true});
  assert.equal(git(clone,'rev-parse','HEAD'),bad);
  const cli=(...args)=>{
    const r=spawnSync(process.execPath,['.ai/shared/tools/ai.mjs',...args],{cwd:clone,encoding:'utf8'});
    return {status:r.status,body:JSON.parse(r.stdout),stderr:r.stderr};
  };
  git(clone,'checkout','--quiet','--detach',clean);
  assert.equal(cli('check').status,0);
  assert.equal(cli('gate','ci','--base',base,'--head',clean).status,0);
  git(clone,'checkout','--quiet','--detach',bad);
  const refused=cli('gate','ci','--base',clean,'--head',bad);
  assert.equal(refused.status,1);
  assert.ok(refused.body.checks.errors.some(e=>e.includes('child rule triggered')));
  for(const dir of [clone,child])fs.appendFileSync(path.join(dir,'.ai/shared/instructions/core.md'),'\nchanged snapshot content\n');
  const changed=cli('gate','ci','--base',clean,'--head',bad);
  assert.equal(changed.status,1);
  assert.ok(changed.body.errors.some(e=>e.includes('digest mismatch: instructions/core.md')));
  assert.ok(check(root).errors.some(e=>e.includes('digest mismatch: instructions/core.md')));
});

test('sync bundle distributes child .ai/shared snapshot, check detects drift and child pre-push runs workspace suites',t=>{
  const root=fixture(t),child=path.join(root,'svc-a');
  fs.mkdirSync(child,{recursive:true});
  fs.appendFileSync(path.join(root,'.gitignore'),'\nsvc-a/\n');
  const reg=read(root,'.ai/registry.json');
  reg.workspaceRepos=[{path:'svc-a',role:'service'}];
  json(root,'.ai/registry.json',reg);
  fs.writeFileSync(path.join(child,'app.txt'),'v1\n');
  repo(child);repo(root);

  const synced=sync(root,{write:true,bundle:true});
  assert.equal(synced.bundled,true);
  assert.ok(fs.existsSync(path.join(child,'.ai/shared/snapshot-manifest.json')));
  assert.ok(fs.readFileSync(path.join(child,'AGENTS.md'),'utf8').includes('.ai/shared/'));
  assert.equal(check(root).pending.some(p=>p.includes('snapshot is out of date')),false);

  // Mutating workspace rule flags child snapshot as stale until re-synced.
  fs.appendFileSync(path.join(root,'.ai/instructions/core.md'),'\n<!-- rule update -->\n');
  assert.ok(check(root).pending.some(p=>p.includes('snapshot is out of date')));
  sync(root,{write:true,bundle:true});
  assert.equal(check(root).pending.some(p=>p.includes('snapshot is out of date')),false);

  // Configure workspace suite scoped to svc-a and verify verify(--repo) + child pre-push.
  const script=`require('node:fs').mkdirSync('reports',{recursive:true});require('node:fs').writeFileSync('reports/r.xml',${JSON.stringify('<testsuite tests="1"><testcase classname="Child" name="ok"/></testsuite>')});process.exit(0);`;
  fs.mkdirSync(path.join(child,'reports'),{recursive:true});
  json(root,'.ai/verification.json',{schemaVersion:1,suites:[{id:'svc-a-unit',repo:'svc-a',kind:'test',cwd:'svc-a',executable:process.execPath,args:['-e',script],reports:['svc-a/reports'],expectedCases:['Child#ok'],discoveryEvidence:'Child unit suite.'}]});
  const vFiltered=verify(root,{run:true,repo:'svc-a'});
  assert.equal(vFiltered.ok,true,JSON.stringify(vFiltered));
  assert.equal(vFiltered.byRepository['svc-a'].passed,1);

  const base=git(child,'rev-parse','HEAD');
  fs.writeFileSync(path.join(child,'app.txt'),'v2\n');
  const head=commitFiles(child,['app.txt'],'feat: update svc-a');
  const push=gate(root,'pre-push',{repo:child,input:`refs/heads/main ${head} refs/heads/main ${base}\n`});
  assert.equal(push.ok,true,JSON.stringify(push));
  assert.equal(push.verification.ran[0].id,'svc-a-unit');
  assert.equal(push.verification.ran[0].status,'passed');
});
test('pre-commit gate handles a repository with no commits yet',t=>{
  const root=fixture(t);
  git(root,'init','-q');
  fs.writeFileSync(path.join(root,'a.txt'),'a\n');
  git(root,'add','a.txt');
  const r=gate(root,'pre-commit');
  assert.equal(r.ok,true,JSON.stringify(r.summary));
});
