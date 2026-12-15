import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { initialize } from './init.mjs';
import { version } from './catalog.mjs';
import { check } from './runtime/check.mjs';
import { policy } from './runtime/policy.mjs';
const sha = b => createHash('sha256').update(b).digest('hex');
function fixture(t) {
  const target = fs.mkdtempSync(path.join(os.tmpdir(),'ai-scaffold-'));
  t.after(() => fs.rmSync(target,{recursive:true,force:true}));
  const config = {schemaVersion:1,name:'Demo',language:'English',repositoryMode:'single',modules:[{path:'.',role:'app'}],stack:['Java'],commands:[],profiles:['backend'],clients:['agents'],decisions:[],sources:[],workflow:'basic'};
  return {target,config};
}
test('preview writes nothing, selects requested profiles and always includes Kiro',t => {
  const f=fixture(t), plan=initialize(f);
  assert.equal(fs.readdirSync(f.target).length,0);
  assert.ok(plan.some(p=>p.name === '.ai/rules/backend.md'));
  assert.ok(!plan.some(p=>p.name.includes('frontend')));
  assert.ok(plan.some(p=>p.name==='.ai/rules/spec.md'));
  assert.ok(plan.some(p=>p.name==='.ai/skills/kiro-spec-init/SKILL.md'));
  assert.ok(plan.some(p=>p.name==='.ai/rules/topics/code-normalization.md'));
  assert.ok(!plan.some(p=>p.name.includes('change-delivery')));
});
test('write is idempotent and check detects drift',t => {
  const f=fixture(t); initialize({...f,write:true});
  assert.ok(initialize({...f,write:true}).every(p=>p.state === 'unchanged'));
  initialize({...f,check:true});
  fs.appendFileSync(path.join(f.target,'AGENTS.md'),'drift');
  assert.throws(()=>initialize({...f,check:true}),/check failed/);
});
test('an unmanaged entrypoint is left untouched while the rest is generated',t => {
  const f=fixture(t); fs.writeFileSync(path.join(f.target,'AGENTS.md'),'existing hand written\n');
  const plan=initialize({...f,write:true});
  assert.equal(plan.find(p=>p.name==='AGENTS.md').state,'skip');
  assert.deepEqual(plan.skipped,['AGENTS.md']);
  assert.equal(fs.readFileSync(path.join(f.target,'AGENTS.md'),'utf8'),'existing hand written\n');
  assert.ok(fs.existsSync(path.join(f.target,'.ai/registry.json')));
  assert.ok(fs.existsSync(path.join(f.target,'.ai/decisions.md')));
});
test('a managed entrypoint is merged in place and surrounding text survives',t => {
  const f=fixture(t);
  fs.writeFileSync(path.join(f.target,'AGENTS.md'),'prefix\n<!-- AI-SCAFFOLD:START -->\nold block\n<!-- AI-SCAFFOLD:END -->\nsuffix\n');
  const plan=initialize({...f,write:true});
  assert.equal(plan.find(p=>p.name==='AGENTS.md').state,'update');
  const text=fs.readFileSync(path.join(f.target,'AGENTS.md'),'utf8');
  assert.ok(text.startsWith('prefix\n'));assert.ok(text.endsWith('suffix\n'));
  assert.ok(text.includes('# Demo'));assert.ok(!text.includes('old block'));
});
test('reject escaping paths, missing references and unknown profiles',t => {
  const f=fixture(t);
  f.config.modules[0].path='../elsewhere'; assert.throws(()=>initialize(f),/path/);
  f.config.modules[0].path='.'; f.config.sources=['missing.md']; assert.throws(()=>initialize(f),/Missing/);
  f.config.sources=[]; f.config.profiles=['unknown']; assert.throws(()=>initialize(f),/Unknown/);
});
test('reject a symlink or junction output parent',t => {
  const f=fixture(t), other=fixture(t);
  try { fs.symlinkSync(other.target,path.join(f.target,'.ai'),process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (e) { if (e.code === 'EPERM') { t.skip('This environment prohibits link creation; rejection of real links remains unverified'); return; } throw e; }
  assert.throws(()=>initialize({...f,write:true}),/symbolic link|junction/);
  assert.equal(fs.readdirSync(other.target).length,0);
});
test('invalid parent prevents any partial writes',t => {
  const f=fixture(t); fs.mkdirSync(path.join(f.target,'.ai')); fs.writeFileSync(path.join(f.target,'.ai','rules'),'file');
  assert.throws(()=>initialize({...f,write:true}),/not a directory/);
  assert.deepEqual(fs.readdirSync(path.join(f.target,'.ai')),['rules']);
});
test('all optional outputs and provenance reflect actual content',t => {
  const f=fixture(t); f.config.clients=['agents','claude']; f.config.profiles=['backend','frontend']; f.config.workflow='spec';
  initialize({...f,write:true}); initialize({...f,check:true});
  assert.ok(fs.existsSync(path.join(f.target,'CLAUDE.md')));
  assert.ok(fs.existsSync(path.join(f.target,'.ai/rules/spec.md')));
  const manifest=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/provenance.json'),'utf8'));
  assert.equal(manifest.version,version); assert.ok(manifest.files['CLAUDE.md']); assert.ok(manifest.files['.ai/prompts/func-test-mess/SKILL.md']);
});
test('optional integrations cannot claim unverified adoption or silently override core capabilities',t=>{
  const f=fixture(t);
  f.config.capabilities=[{id:'external-workflows',status:'not-applicable',reason:'Use built-in portable workflows.'}];
  assert.ok(initialize(f).some(p=>p.name==='.ai/registry.json'));
  f.config.capabilities[0].status='included';assert.throws(()=>initialize(f),/Invalid optional/);
  f.config.capabilities[0]={id:'security',status:'not-applicable',reason:'skip'};assert.throws(()=>initialize(f),/Invalid optional/);
});
test('instructions have one canonical home and clients contain navigation only',t=>{
  const f=fixture(t),plan=initialize(f),names=plan.map(p=>p.name);
  assert.ok(names.includes('.ai/instructions/core.md'));
  assert.ok(names.includes('.ai/instructions/workspace.md'));
  assert.ok(!names.includes('.ai/instructions/project.md'));
  assert.ok(!names.includes('.ai/rules/core.md'));
  const entry=plan.find(p=>p.name==='AGENTS.md').body;
  assert.ok(entry.includes('.ai/instructions/core.md'));
  assert.ok(!entry.includes('Preserve existing changes'));
  assert.ok(!entry.includes('Tools:'));
});
test('the code normalization topic is generated, routed and configurable in the scan policy',t=>{
  const f=fixture(t);f.config.name='FixtureProjectToken';initialize({...f,write:true});
  const registry=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/registry.json'),'utf8'));
  assert.ok(registry.assets.includes('.ai/rules/topics/code-normalization.md'));
  assert.ok(registry.routes.some(r=>r.id==='code-normalization'&&r.read.includes('.ai/rules/topics/code-normalization.md')));
  // Both routed domains reach it from the generated router table.
  const readme=fs.readFileSync(path.join(f.target,'.ai/README.md'),'utf8');
  for(const trigger of ['New module, package layout or dependency direction','Schema, migration, write path or audit field'])
    assert.ok(readme.split('\n').some(l=>l.includes(trigger)&&l.includes('code-normalization')),trigger);
  const scanPolicy=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/scan.json'),'utf8'));
  assert.deepEqual(scanPolicy.codeContractPrefixes,[]);
  // The topic text itself carries no company-specific residue.
  const topic=fs.readFileSync(path.join(f.target,'.ai/rules/topics/code-normalization.md'),'utf8');
  assert.ok(topic.includes('normalisation point')&&topic.includes('CODE-DB-ROUTINE'));
  assert.ok(topic.includes('cross-service-contract.md')&&topic.includes('sql-functions-triggers.md'));
  assert.ok(!topic.includes('FixtureProjectToken'));
  // The design-time field contract: an incomplete row blocks the implementation task, and the tasks
  // stage schedules the round-trip test, executed per the field-trace workflow.
  for(const marker of ['one row per field','pending','round-trip test','updates the row','UX only'])assert.ok(topic.includes(marker),marker);
  // Every new field or enum value is classified, and a code-time discovery goes back into the design row.
  for(const marker of ['classified before implementation','non-code field','code-first registration'])assert.ok(topic.includes(marker),marker);
  assert.ok(topic.includes('field-trace.md'));
  // The Kiro rule carries the same obligation into design and tasks, where it is actually read.
  const spec=fs.readFileSync(path.join(f.target,'.ai/rules/spec.md'),'utf8');
  assert.ok(spec.includes('字段契约')&&spec.includes('topics/code-normalization.md')&&spec.includes('../workflows/field-trace.md'));
  for(const marker of ['字段/枚举定级表','固定枚举','数据库配置','外部定义','非编码字段','待确认','先补表'])assert.ok(spec.includes(marker),marker);
  assert.equal(check(f.target).ok,true,JSON.stringify(check(f.target).errors));
});
test('cross-service and SQL constraints are generated, routed and carry no project residue',t=>{
  const f=fixture(t);f.config.name='FixtureProjectToken';initialize({...f,write:true});
  const registry=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/registry.json'),'utf8'));
  const readme=fs.readFileSync(path.join(f.target,'.ai/README.md'),'utf8');
  for(const [id,trigger,phrase] of [
    ['cross-service-contract','HTTP API, DTO, event or error code','paired contract test'],
    ['sql-functions-triggers','Schema, migration, write path or audit field','scans the whole table']
  ]){
    assert.ok(registry.assets.includes(`.ai/rules/topics/${id}.md`),id);
    assert.ok(registry.routes.some(r=>r.id===id&&r.read.includes(`.ai/rules/topics/${id}.md`)),id);
    assert.ok(readme.split('\n').some(l=>l.includes(trigger)&&l.includes(id)),id);
    const topic=fs.readFileSync(path.join(f.target,`.ai/rules/topics/${id}.md`),'utf8');
    assert.ok(topic.includes(phrase),id);
    assert.ok(!topic.includes('FixtureProjectToken'),id);
  }
});
test('the field-trace workflow is generated, routed, and free of project specifics',t=>{
  const f=fixture(t);f.config.name='FixtureProjectToken';initialize({...f,write:true});
  const p=path.join(f.target,'.ai/workflows/field-trace.md');
  assert.ok(fs.existsSync(p));
  const text=fs.readFileSync(p,'utf8');
  // The method's load-bearing parts, not just a title.
  for(const marker of ['one field at a time','file:line','not inspected','auto_mess_','Re-save','verified','code-confirmed','suspected','classification table'])assert.ok(text.includes(marker),marker);
  // It judges only from the table: the four conditions are named.
  for(const marker of ['different writers produce different spellings','incompatible with at least one reader','saving without changing anything','only the client restricts'])assert.ok(text.includes(marker),marker);
  // The source steering file's project example and layer names must not travel with it.
  assert.ok(!text.includes('FixtureProjectToken'));
  const registry=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/registry.json'),'utf8'));
  assert.ok(registry.assets.includes('.ai/workflows/field-trace.md'));
  assert.equal(registry.capabilities.find(c=>c.id==='workflow-field-trace')?.status,'included');
  assert.ok(registry.routes.some(r=>r.id==='workflow-field-trace'&&r.read.includes('.ai/workflows/field-trace.md')));
  assert.ok(fs.readFileSync(path.join(f.target,'.ai/README.md'),'utf8').includes('workflows/field-trace.md'));
  assert.equal(check(f.target).ok,true,JSON.stringify(check(f.target).errors));
});
test('upgrade requires a recorded baseline and refuses to guess',t=>{
  const f=fixture(t);
  assert.throws(()=>initialize({...f,upgrade:true}),/baseline/);
});
test('upgrade three-way classifies against the recorded baseline: untouched is replaced, customised is kept',t=>{
  const f=fixture(t);initialize({...f,write:true});
  const root=f.target;
  const provPath=path.join(root,'.ai/provenance.json');
  const baseline=JSON.parse(fs.readFileSync(provPath,'utf8'));
  const sha=b=>createHash('sha256').update(b).digest('hex');
  // (a) untouched since the baseline, but older than the current template: the recorded hash is the old body's,
  // and the file still has exactly that body. This is what an upgrade is for.
  const toolOld='const x = 1; // older template body\n';
  fs.writeFileSync(path.join(root,'.ai/tools/verify.mjs'),toolOld);
  baseline.files['.ai/tools/verify.mjs']=sha(toolOld);
  // (b) project content cutomised after generation: kept byte for byte, its baseline hash left alone.
  const coreCustom='# Operating instructions\n\nThis team added its own paragraph.\n';
  fs.writeFileSync(path.join(root,'.ai/instructions/core.md'),coreCustom);
  baseline.files['.ai/instructions/core.md']=sha('# previous baseline\n');
  // (c) tool code hand-patched: replaced, but the patch is copied out first so nothing is lost.
  const gatePatched='// locally patched gate\n';
  fs.writeFileSync(path.join(root,'.ai/tools/gate.mjs'),gatePatched);
  baseline.files['.ai/tools/gate.mjs']=sha('# another baseline\n');
  // (d) a generated index edited by hand: regenerated, because a stale index fails check.
  const registryPath=path.join(root,'.ai/registry.json');
  const registryOld=fs.readFileSync(registryPath,'utf8')+'\n';
  fs.writeFileSync(registryPath,registryOld);
  baseline.files['.ai/registry.json']=sha('# an older registry body\n');
  // (e) a file outside the generated set, and (f) a project-added file under .ai: both untouched.
  fs.mkdirSync(path.join(root,'.ai/history'),{recursive:true});
  fs.writeFileSync(path.join(root,'.ai/history/notes.md'),'project history\n');
  fs.writeFileSync(path.join(root,'.ai/project-local.md'),'project addition\n');
  baseline.version='0.9.0';
  fs.writeFileSync(provPath,JSON.stringify(baseline,null,2)+'\n');
  const plan=initialize({...f,upgrade:true});
  const stateOf=name=>plan.find(p=>p.name===name)?.state;
  assert.equal(stateOf('.ai/tools/verify.mjs'),'upgrade');
  assert.equal(stateOf('.ai/instructions/core.md'),'keep');
  assert.equal(stateOf('.ai/tools/gate.mjs'),'upgrade');
  assert.equal(stateOf('.ai/registry.json'),'upgrade');
  // Nothing is written by a preview.
  assert.equal(fs.readFileSync(path.join(root,'.ai/tools/verify.mjs'),'utf8'),toolOld);
  assert.equal(fs.readFileSync(path.join(root,'.ai/instructions/core.md'),'utf8'),coreCustom);
  // Write it.
  const done=initialize({...f,upgrade:true,write:true});
  assert.equal(fs.readFileSync(path.join(root,'.ai/tools/verify.mjs'),'utf8'),plan.find(p=>p.name==='.ai/tools/verify.mjs').body,'the untouched file is replaced by the current body');
  assert.equal(fs.readFileSync(path.join(root,'.ai/instructions/core.md'),'utf8'),coreCustom,'a customised instruction file is never overwritten');
  assert.equal(fs.readFileSync(path.join(root,'.ai/history/notes.md'),'utf8'),'project history\n');
  assert.equal(fs.readFileSync(path.join(root,'.ai/project-local.md'),'utf8'),'project addition\n');
  // The hand-patched gate file was replaced, and its patch survives in the conflict directory.
  assert.equal(fs.readFileSync(path.join(root,'.ai/tools/gate.mjs'),'utf8'),plan.find(p=>p.name==='.ai/tools/gate.mjs').body);
  assert.equal(fs.readFileSync(path.join(root,'.ai/upgrade/conflicts/.ai/tools/gate.mjs'),'utf8'),gatePatched);
  // The index was regenerated, and the previous one is kept beside the conflicts.
  assert.equal(fs.readFileSync(path.join(root,'.ai/upgrade/conflicts/.ai/registry.json'),'utf8'),registryOld);
  // Provenance is truthful after an upgrade: new hashes for what was written, the old hash for what was kept.
  const after=JSON.parse(fs.readFileSync(provPath,'utf8'));
  assert.equal(after.version,version);
  assert.equal(after.files['.ai/tools/verify.mjs'],sha(plan.find(p=>p.name==='.ai/tools/verify.mjs').body));
  assert.equal(after.files['.ai/instructions/core.md'],sha('# previous baseline\n'),'a kept file keeps its old baseline hash, so drift stays visible');
  assert.ok(!after.files['.ai/project-local.md'],'a project-added file is not claimed as generated');
  assert.deepEqual(done.upgrade.kept.includes('.ai/instructions/core.md'),true);
  // Running it again changes nothing: the upgrade is idempotent.
  const again=initialize({...f,upgrade:true,write:true});
  assert.deepEqual(again.filter(p=>p.state==='upgrade'||p.state==='create'||p.state==='update').map(p=>p.name),[]);
  // And the written tree still passes the template's own self-check.
  assert.equal(done.validation.ok,true,JSON.stringify(done.validation.errors));
});
test('a directory under .kiro/specs is only an error when it looks like a spec with no metadata',t=>{
  const f=fixture(t);initialize({...f,write:true});
  const base=path.join(f.target,'.kiro/specs');
  // Not a spec at all: no metadata, no stage documents. Reported, not failed.
  fs.mkdirSync(path.join(base,'example-models'),{recursive:true});
  fs.writeFileSync(path.join(base,'example-models','cases.pict'),'Model: A, B\n');
  let r=check(f.target);
  assert.equal(r.ok,true,JSON.stringify(r.errors));
  assert.ok(r.pending.some(p=>p.includes('example-models')&&p.includes('move it out')),JSON.stringify(r.pending));
  // A spec that lost its metadata: stage documents exist, so this is a real defect.
  fs.mkdirSync(path.join(base,'half-spec'),{recursive:true});
  fs.writeFileSync(path.join(base,'half-spec','requirements.md'),'# Requirements\n');
  r=check(f.target);
  assert.equal(r.ok,false);
  assert.ok(r.errors.some(e=>e.includes('Spec without spec.json: half-spec')),JSON.stringify(r.errors));
  // A complete metadata stub with nothing generated is valid and keeps the check green.
  fs.rmSync(path.join(base,'half-spec'),{recursive:true});
  const meta={feature_name:'draft',phase:'draft',approvals:{requirements:{generated:false,approved:false},design:{generated:false,approved:false},tasks:{generated:false,approved:false}},ready_for_implementation:false};
  fs.mkdirSync(path.join(base,'draft-spec'),{recursive:true});
  fs.writeFileSync(path.join(base,'draft-spec','spec.json'),JSON.stringify(meta,null,2)+'\n');
  r=check(f.target);
  assert.equal(r.ok,true,JSON.stringify(r.errors));
});
test('upgrade migrates the project configuration forward without replacing recorded decisions',t=>{
  const f=fixture(t);initialize({...f,write:true});
  const root=f.target, provPath=path.join(root,'.ai/provenance.json');
  const baseline=JSON.parse(fs.readFileSync(provPath,'utf8'));
  const legacy={schemaVersion:1,name:'Fixture',language:'English',repositoryMode:'single',
    modules:[{path:'.',role:'fixture'}],profiles:['backend'],clients:['agents'],stack:['Java 21'],
    workflow:'spec',commands:[{name:'unit',cwd:'.',command:'node --test'}],
    decisions:['Keep the existing single repository'],sources:[]};
  fs.writeFileSync(path.join(root,'.ai/project.json'),JSON.stringify(legacy,null,2)+'\n');
  baseline.files['.ai/project.json']=sha('# the file as generated at the old version\n');
  baseline.version='0.8.0';
  fs.writeFileSync(provPath,JSON.stringify(baseline,null,2)+'\n');
  initialize({...f,upgrade:true,write:true});
  const migrated=JSON.parse(fs.readFileSync(path.join(root,'.ai/project.json'),'utf8'));
  assert.equal(migrated.schemaVersion,2);
  assert.equal(migrated.mode,'existing');
  assert.equal(migrated.workflow,'kiro');
  assert.deepEqual(migrated.git,{required:true,initialize:false});
  // Everything the project recorded is still there, unchanged.
  assert.deepEqual(migrated.decisions,legacy.decisions);
  assert.deepEqual(migrated.commands,legacy.commands);
  assert.deepEqual(migrated.modules,legacy.modules);
  // The previous file is kept for review, and the policy that reads the config is satisfied.
  assert.ok(fs.existsSync(path.join(root,'.ai/upgrade/conflicts/.ai/project.json')));
  const p=policy(root);
  assert.ok(!p.errors.some(e=>/select Kiro only|disable Git/.test(e)),JSON.stringify(p.errors));
  // A second run is a no-op, so the migration settles.
  const again=initialize({...f,upgrade:true});
  assert.equal(again.find(x=>x.name==='.ai/project.json').state,'unchanged');
});
test('check does not treat upgrade recovery copies as project documentation',t=>{
  const f=fixture(t);initialize({...f,write:true});
  const conflict=path.join(f.target,'.ai/upgrade/conflicts/.ai/README.md');
  fs.mkdirSync(path.dirname(conflict),{recursive:true});
  // A relative link that is correct where the file came from and wrong where the copy sits.
  fs.writeFileSync(conflict,'# copied router\n\n[core](instructions/core.md)\n');
  const result=check(f.target);
  assert.equal(result.ok,true,JSON.stringify(result.errors));
});
test('check says so when the configured migration paths exist nowhere but migrations do',t=>{
  const f=fixture(t);initialize({...f,write:true});
  // The generated default points at a single-module layout; this repository keeps migrations elsewhere.
  // Absence alone is allowed, so the first check is green.
  assert.ok(!check(f.target).pending.some(p=>/comparing nothing/.test(p)),JSON.stringify(check(f.target).pending));
  fs.mkdirSync(path.join(f.target,'database-migrations/src/main/resources/db/migration'),{recursive:true});
  const pending=check(f.target).pending.filter(p=>/comparing nothing/.test(p));
  assert.equal(pending.length,1,JSON.stringify(check(f.target).pending));
  assert.ok(pending[0].includes('database-migrations/src/main/resources/db/migration'),pending[0]);
  // Once the policy names the real directory, the warning is gone.
  const gates=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/gates/config.json'),'utf8'));
  gates.migrations.paths=['database-migrations/src/main/resources/db/migration'];
  fs.writeFileSync(path.join(f.target,'.ai/gates/config.json'),JSON.stringify(gates,null,2)+'\n');
  assert.ok(!check(f.target).pending.some(p=>/comparing nothing/.test(p)),JSON.stringify(check(f.target).pending));
});
test('project rules, project checks, intake and decisions have one generated home',t=>{
  const f=fixture(t),plan=initialize({...f,write:true}),names=plan.map(p=>p.name);
  const generated=['.ai/rules/project/README.md','.ai/checks/README.md','.ai/intake.md','.ai/decisions.md'];
  for(const p of generated)assert.ok(names.includes(p),p);
  const registry=JSON.parse(fs.readFileSync(path.join(f.target,'.ai/registry.json'),'utf8'));
  const routed=new Set(registry.routes.flatMap(r=>r.read));
  for(const p of generated){assert.ok(registry.assets.includes(p),`asset ${p}`);assert.ok(routed.has(p),`route ${p}`);}
  for(const id of ['project-rules','project-checks','intake-checklist','decision-log'])assert.equal(registry.capabilities.find(c=>c.id===id)?.status,'included',id);
  const intake=fs.readFileSync(path.join(f.target,'.ai/intake.md'),'utf8');
  assert.ok(!intake.includes('{{domainRows}}'));
  for(const id of ['purpose','identity','data','governance'])assert.ok(intake.includes('`'+id+'`'),id);
  assert.ok(intake.includes('rules/project/README.md')&&intake.includes('checks/README.md'));
});
test('new projects describe the generated layout instead of a single dot module',t=>{
  const target=fs.mkdtempSync(path.join(os.tmpdir(),'ai-scaffold-new-'));
  t.after(()=>fs.rmSync(target,{recursive:true,force:true}));
  const config={schemaVersion:2,mode:'new',name:'Layout',language:'English',repositoryMode:'single',clients:['agents'],profiles:['backend'],basePackage:'com.demo.member',features:['member','points'],stack:[],commands:[],sources:[],decisions:[]};
  const workspace=initialize({config,target}).find(p=>p.name==='.ai/instructions/workspace.md').body;
  assert.ok(workspace.includes('## Generated layout'));
  assert.ok(workspace.includes('modules/<feature>'));
  assert.ok(workspace.includes('src/main/java/com/demo/member'));
  assert.ok(workspace.includes('db/migration'));
});
test('multi-repository workspace generates child entry blocks, a rule file and a repository registry',t=>{
  const target=fs.mkdtempSync(path.join(os.tmpdir(),'ai-scaffold-ws-'));
  t.after(()=>fs.rmSync(target,{recursive:true,force:true}));
  for(const d of ['svc-api','svc-engine'])fs.mkdirSync(path.join(target,d));
  const config={schemaVersion:2,mode:'existing',name:'Workspace',language:'English',repositoryMode:'multi-repo',clients:['agents'],profiles:['backend'],
    workspace:{repos:[{path:'svc-api',role:'gateway',branch:'master'},{path:'svc-engine',role:'engine'}]}};
  const plan=initialize({config,target,write:true});
  assert.ok(plan.some(p=>p.name==='svc-api/AGENTS.md'));
  const workspace=fs.readFileSync(path.join(target,'.ai/instructions/workspace.md'),'utf8');
  assert.ok(workspace.includes('## Repositories'));
  assert.ok(workspace.includes('svc-api/'));
  assert.ok(fs.existsSync(path.join(target,'.ai/rules/multi-repo.md')));
  for(const d of ['svc-api','svc-engine']){
    const text=fs.readFileSync(path.join(target,d,'AGENTS.md'),'utf8');
    assert.ok(text.includes('AI-SCAFFOLD:CHILD:START'),d);
    assert.ok(text.includes('../.ai/instructions/core.md'),d);
  }
  const registry=JSON.parse(fs.readFileSync(path.join(target,'.ai/registry.json'),'utf8'));
  assert.equal(registry.workspaceRepos.length,2);
  assert.equal(registry.capabilities.find(c=>c.id==='multi-repo').status,'included');
  assert.ok(registry.routes.some(r=>r.id==='multi-repo'));
  // Re-running must merge the child block instead of refusing, and must keep surrounding user text.
  const child=path.join(target,'svc-api','AGENTS.md');
  fs.writeFileSync(child,fs.readFileSync(child,'utf8')+'\nTeam note that must survive.\n');
  const renamed={...config,name:'Workspace Renamed'};
  const again=initialize({config:renamed,target,write:true});
  assert.equal(again.find(p=>p.name==='svc-api/AGENTS.md').state,'update');
  const merged=fs.readFileSync(child,'utf8');
  assert.ok(merged.includes('Team note that must survive.'));
  assert.ok(merged.includes('Workspace Renamed'));
});
test('a workspace repository without a managed block is skipped, not overwritten',t=>{
  const target=fs.mkdtempSync(path.join(os.tmpdir(),'ai-scaffold-ws2-'));
  t.after(()=>fs.rmSync(target,{recursive:true,force:true}));
  fs.mkdirSync(path.join(target,'svc-api'));
  fs.writeFileSync(path.join(target,'svc-api','AGENTS.md'),'hand written, no markers\n');
  const config={schemaVersion:2,mode:'existing',name:'Workspace',language:'English',repositoryMode:'multi-repo',clients:['agents'],
    workspace:{repos:[{path:'svc-api',role:'gateway'}]}};
  const plan=initialize({config,target,write:true});
  assert.equal(plan.find(p=>p.name==='svc-api/AGENTS.md').state,'skip');
  assert.equal(fs.readFileSync(path.join(target,'svc-api','AGENTS.md'),'utf8'),'hand written, no markers\n');
  assert.ok(fs.existsSync(path.join(target,'.ai/rules/multi-repo.md')));
});
test('workspace stays directory-level while commands and file evidence remain available elsewhere',t=>{
  const f=fixture(t);fs.writeFileSync(path.join(f.target,'sample.java'),'example');
  f.config.sources=['sample.java'];f.config.commands=[{name:'check',cwd:'.',command:'node custom-check.mjs'}];
  f.config.stack=['Node.js 18 and Next.js'];
  const plan=initialize(f),workspace=plan.find(p=>p.name==='.ai/instructions/workspace.md').body;
  assert.ok(!workspace.includes('sample.java'));assert.ok(!workspace.includes('custom-check.mjs'));
  assert.ok(workspace.includes('future implementation'));
  const evidence=plan.find(p=>p.name==='.ai/references/project-evidence.md').body;
  assert.ok(evidence.includes('sample.java'));assert.ok(evidence.includes('custom-check.mjs'));
  f.config.modules[0].role='Implementation in src/OnlyService.java';
  assert.throws(()=>initialize(f),/directory-level/);
});
