import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { initialize } from './init.mjs';
import { normalizeProject,projectDirectories,KIRO_SKILLS } from './project.mjs';
import { check } from './runtime/check.mjs';
import { policy } from './runtime/policy.mjs';
import { hash } from './runtime/lib.mjs';

function fixture(t) {
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'java-guidelines-test-'));
  t.after(()=>{const p=path.resolve(root);assert.ok(p.startsWith(path.resolve(os.tmpdir())+path.sep)&&path.basename(p).startsWith('java-guidelines-test-'));fs.rmSync(p,{recursive:true,force:true});});
  return root;
}
function config(extra={}){return {schemaVersion:2,mode:'new',name:'Example',...extra};}
function git(root,args){const r=spawnSync('git',args,{cwd:root,encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);return r.stdout.trim();}

test('new Java monolith has editable feature-first defaults and actual directory output',t=>{
  const target=fixture(t),c=config(),preview=initialize({config:c,target});
  assert.equal(fs.readdirSync(target).length,0);
  assert.ok(preview.directoryPlan.includes('src/main/java/com/example/application/modules/sample/domain'));
  const plan=initialize({config:c,target,write:true});
  assert.equal(plan.validation.ok,true,JSON.stringify(plan.validation));
  assert.ok(fs.existsSync(path.join(target,'src/main/java/com/example/application/modules/sample/api')));
  assert.equal(fs.existsSync(path.join(target,'pom.xml')),false);
  assert.equal(fs.existsSync(path.join(target,'.git')),false);
  assert.ok(plan.validation.pending.some(p=>p.includes('Git is mandatory')));
  assert.equal(check(target,{ready:true}).ok,false);
});
test('new project customization replaces default package, features and version suggestions',()=>{
  const c=normalizeProject(config({basePackage:'org.example.store',features:['orders','catalog'],java:{javaVersion:'17'}}));
  const dirs=projectDirectories(c);
  assert.ok(dirs.includes('src/main/java/org/example/store/modules/orders/application'));
  assert.ok(!dirs.some(p=>p.includes('/sample/')));assert.equal(c.java.javaVersion,'17');
});
test('new non-Java starters and alternate development flows are rejected before writes',t=>{
  const target=fixture(t);
  assert.throws(()=>initialize({config:config({implementationLanguage:'python'}),target,write:true}),/Java only/);
  assert.throws(()=>initialize({config:config({workflow:'openspec'}),target,write:true}),/Only.*Kiro/);
  assert.equal(fs.readdirSync(target).length,0);
});
test('Spring Cloud requires user service design rather than inventing a service split',t=>{
  const target=fixture(t);
  assert.throws(()=>initialize({config:config({projectType:'spring-cloud'}),target,write:true}),/user-supplied service/);
  assert.throws(()=>initialize({config:config({projectType:'spring-cloud',services:[{name:'orders',role:'Orders'}]}),target,write:true}),/dependencies and dataOwnership/);
  assert.throws(()=>initialize({config:config({projectType:'spring-cloud',repositoryMode:'multi-repo'}),target,write:true}),/must declare workspace\.repos/);
  assert.equal(fs.readdirSync(target).length,0);
});
test('Spring Cloud creates only declared service directories and preserves their design',t=>{
  const target=fixture(t),services=[{name:'orders',role:'Order operations',dataOwnership:'Order data',dependencies:['catalog']},{name:'catalog',role:'Catalog operations',dataOwnership:'Catalog data',dependencies:[]}];
  const plan=initialize({config:config({projectType:'spring-cloud',services}),target,write:true});
  assert.ok(fs.existsSync(path.join(target,'services/orders/src/main/java/com/example/application/modules/sample/domain')));
  assert.equal(fs.existsSync(path.join(target,'services/gateway')),false);
  const actual=JSON.parse(fs.readFileSync(path.join(target,'.ai/project.json'),'utf8'));
  assert.deepEqual(actual.services[0].dependencies,['catalog']);assert.equal(plan.validation.ok,true);
});
test('existing-project analysis does not inject new Java versions or create source directories',t=>{
  const target=fixture(t);fs.mkdirSync(path.join(target,'business'));fs.writeFileSync(path.join(target,'business','Existing.java'),'// existing user code');
  const c={schemaVersion:2,mode:'existing',name:'Existing',modules:[{path:'business',role:'Existing business directory'}],stack:['Java 17; existing framework'],java:{javaVersion:'17'}};
  const plan=initialize({config:c,target,write:true});
  assert.equal(plan.directoryPlan.length,0);assert.equal(fs.existsSync(path.join(target,'src')),false);
  assert.equal(fs.readFileSync(path.join(target,'business','Existing.java'),'utf8'),'// existing user code');
  const saved=JSON.parse(fs.readFileSync(path.join(target,'.ai/project.json'),'utf8'));assert.deepEqual(saved.java,{javaVersion:'17'});
});
test('Kiro bodies exactly match the validated bundled hashes and no alternative skills are generated',t=>{
  const target=fixture(t);initialize({config:config(),target,write:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(target,'.ai/kiro-manifest.json'),'utf8'));
  assert.equal(manifest.skills.length,10);
  assert.deepEqual(fs.readdirSync(path.join(target,'.ai/skills')).sort(),KIRO_SKILLS);
  for(const s of manifest.skills)assert.equal(hash(fs.readFileSync(path.join(target,`.ai/skills/${s.name}/SKILL.md`))),s.sha256);
  fs.appendFileSync(path.join(target,`.ai/skills/${KIRO_SKILLS[0]}/SKILL.md`),'changed');
  assert.ok(policy(target).errors.some(e=>e.includes('source changed')));
});
test('the two MESS prompts are generated verbatim, hash-checked, and kept apart from the Kiro workflow skills',t=>{
  const target=fixture(t);initialize({config:config(),target,write:true});
  const manifest=JSON.parse(fs.readFileSync(path.join(target,'.ai/prompt-manifest.json'),'utf8'));
  assert.deepEqual(manifest.skills.map(s=>s.name).sort(),['dev-mess','func-test-mess']);
  // Prompts are a separate class: the Kiro skill directory stays exactly the ten validated workflow skills.
  assert.deepEqual(fs.readdirSync(path.join(target,'.ai/skills')).sort(),KIRO_SKILLS);
  assert.deepEqual(fs.readdirSync(path.join(target,'.ai/prompts')).sort(),['dev-mess','func-test-mess']);
  for(const s of manifest.skills) {
    const body=fs.readFileSync(path.join(target,'.ai/prompts',s.file));
    assert.equal(hash(body),s.sha256,s.name);
    assert.equal(body.toString('utf8').trim().split('\n')[1],'name: '+s.name);
    // A client entry is a thin pointer that lets the model trigger it; the body lives in one place.
    for(const dir of ['.agents/skills','.claude/skills']) {
      const text=fs.readFileSync(path.join(target,dir,s.name,'SKILL.md'),'utf8');
      assert.ok(text.includes(`../../../.ai/prompts/${s.name}/SKILL.md`),dir+' '+s.name);
      assert.ok(!text.includes('disable-model-invocation'),dir+' '+s.name+' must stay triggerable by the model');
      assert.ok(text.includes('思考阶段')&&text.includes('完整代码'),dir+' '+s.name+' entry description carries the output rule');
    }
  }
  // The registry lists both classes separately, so neither can quietly replace the other.
  const registry=JSON.parse(fs.readFileSync(path.join(target,'.ai/registry.json'),'utf8'));
  assert.equal(registry.skills.length,10);
  assert.equal(registry.prompts.length,2);
  for(const p of ['.ai/prompts/dev-mess/SKILL.md','.ai/prompts/func-test-mess/SKILL.md','.agents/skills/dev-mess/SKILL.md','.claude/skills/func-test-mess/SKILL.md'])assert.ok(registry.assets.includes(p),p);
  assert.ok(registry.capabilities.some(c=>c.id==='mess-prompts'&&c.status==='included'));
  assert.ok(registry.routes.some(r=>r.id==='mess-prompts'));
  // The body carries what the user is to receive: four dimensions, the four conflict rules, the three critique questions.
  const funcTest=fs.readFileSync(path.join(target,'.ai/prompts/func-test-mess/SKILL.md'),'utf8');
  for(const marker of ['Missing & Malformed','Edge & Error','State & Security','Side-effects & Synchronization','auto_mess_${timestamp}_${random}','mess-coverage/','afterEach','finally'])assert.ok(funcTest.includes(marker),marker);
  const dev=fs.readFileSync(path.join(target,'.ai/prompts/dev-mess/SKILL.md'),'utf8');
  for(const marker of ['Draft','MESS Critique','Final Output','边缘异常','冲突与副作用','安全与性能'])assert.ok(dev.includes(marker),marker);
  // The output rule the user set for both prompts, word for word: critique in the thinking stage, final code out.
  const outputRule='请将草稿与挑刺过程放在思考阶段（或简短列出 3 条自检发现），直接输出最终修正后的完整代码';
  assert.ok(dev.includes(outputRule),'dev-mess carries the output rule');
  assert.ok(funcTest.includes(outputRule),'func-test-mess carries the output rule');
});
test('an edited prompt body or entry is reported, and an unregistered prompt directory is refused',t=>{
  const target=fixture(t);initialize({config:config(),target,write:true});
  assert.ok(!policy(target).errors.some(e=>e.includes('prompt')),JSON.stringify(policy(target).errors));
  const body=path.join(target,'.ai/prompts/dev-mess/SKILL.md');
  fs.appendFileSync(body,'quietly relaxed');
  const entry=path.join(target,'.agents/skills/func-test-mess/SKILL.md');
  fs.writeFileSync(entry,'---\nname: func-test-mess\ndescription: replaced\n---\n\nDo whatever.\n');
  let errors=policy(target).errors;
  assert.ok(errors.some(e=>e.includes('Prompt source changed: dev-mess')),JSON.stringify(errors));
  assert.ok(errors.some(e=>e.includes('Prompt adapter does not reference canonical source: agents func-test-mess')),JSON.stringify(errors));
  fs.appendFileSync(path.join(target,'.claude/skills/dev-mess/SKILL.md'),'disable-model-invocation: true\n');
  errors=policy(target).errors;
  assert.ok(errors.some(e=>e.includes('Prompt entry must stay model-triggerable: claude dev-mess')),JSON.stringify(errors));
  fs.mkdirSync(path.join(target,'.ai/prompts/rogue-prompt'),{recursive:true});fs.writeFileSync(path.join(target,'.ai/prompts/rogue-prompt/SKILL.md'),'---\nname: rogue-prompt\n---\ninjected');
  errors=policy(target).errors;
  assert.ok(errors.some(e=>e.includes('Unregistered prompt: rogue-prompt')),JSON.stringify(errors));
});
test('project policy catches manual disabling of Kiro or Git after generation',t=>{
  const target=fixture(t);initialize({config:config(),target,write:true});
  const p=path.join(target,'.ai/project.json'),c=JSON.parse(fs.readFileSync(p,'utf8'));c.workflow='openspec';c.git.required=false;fs.writeFileSync(p,JSON.stringify(c));
  const errors=policy(target).errors;assert.ok(errors.some(e=>e.includes('select Kiro')));assert.ok(errors.some(e=>e.includes('disable Git')));
});
test('Git is mandatory and initialization is explicit, local and never installs hooks',t=>{
  const target=fixture(t);assert.throws(()=>normalizeProject(config({git:{required:false}})),/Git is mandatory/);
  initialize({config:config({git:{initialize:true}}),target});assert.equal(fs.existsSync(path.join(target,'.git')),false);
  const plan=initialize({config:config({git:{initialize:true}}),target,write:true});
  assert.equal(fs.realpathSync.native(git(target,['rev-parse','--show-toplevel'])),fs.realpathSync.native(target));
  assert.ok(!plan.validation.pending.some(p=>p.includes('Git is mandatory')));
  const r=spawnSync('git',['config','--local','--get','core.hooksPath'],{cwd:target,encoding:'utf8',windowsHide:true});assert.equal(r.status,1);
  assert.equal(git(target,['remote']), '');
});
test('nested Git and conflicting output fail before mutating repository or project files',t=>{
  const target=fixture(t);git(target,['init','-q']);const child=path.join(target,'child');fs.mkdirSync(child);
  assert.throws(()=>initialize({config:config({git:{initialize:true}}),target:child,write:true}),/nested Git/);
  assert.equal(fs.readdirSync(child).length,0);
  const other=fixture(t);fs.writeFileSync(path.join(other,'AGENTS.md'),'user content');
  const plan=initialize({config:config({git:{initialize:true}}),target:other,write:true});
  assert.equal(plan.find(p=>p.name==='AGENTS.md').state,'skip');
  assert.equal(fs.readFileSync(path.join(other,'AGENTS.md'),'utf8'),'user content');
});
test('Jira uses explicit references and never needs or stores credentials during initialization',t=>{
  assert.equal(normalizeProject(config()).taskManagement.provider,'git');
  assert.throws(()=>normalizeProject(config({taskManagement:{provider:'jira'}})),/baseUrl and projectKey/);
  assert.throws(()=>normalizeProject(config({taskManagement:{provider:'jira',jira:{baseUrl:'https://jira.example.invalid',projectKey:'EX',password:'not-allowed'}}})),/not credentials/);
  const target=fixture(t),taskManagement={provider:'jira',jira:{baseUrl:'https://jira.example.invalid',projectKey:'EX',authEnv:['JIRA_TOKEN']}};
  const plan=initialize({config:config({taskManagement}),target,write:true});
  assert.ok(plan.validation.pending.some(p=>p.includes('Jira selected')));
  assert.equal(fs.existsSync(path.join(target,'.auth')),false);
});
test('new-project path escapes, invalid features and a preexisting application are rejected',t=>{
  const target=fixture(t);
  assert.throws(()=>initialize({config:config({features:['../outside']}),target,write:true}),/features/);
  assert.throws(()=>initialize({config:config({projectType:'spring-cloud',services:[{name:'one',path:'../outside',role:'One',dependencies:[],dataOwnership:'Own data'}]}),target,write:true}),/Unsafe|escapes/);
  fs.writeFileSync(path.join(target,'pom.xml'),'existing manifest');
  assert.throws(()=>initialize({config:config(),target,write:true}),/existing project/);
  assert.deepEqual(fs.readdirSync(target),['pom.xml']);
});
test('database checker follows configured module paths and respects empty incremental scope',t=>{
  const root=fixture(t);
  const dir='database-migrations/src/main/resources/db/migration';
  fs.mkdirSync(path.join(root,dir),{recursive:true});
  fs.mkdirSync(path.join(root,'.ai/gates'),{recursive:true});
  fs.writeFileSync(path.join(root,'.ai/gates/config.json'),JSON.stringify({migrations:{paths:[dir]}}));
  fs.writeFileSync(path.join(root,dir,'V001__legacy.sql'),'-- CREATE FUNCTION ignored\nCREATE TRIGGER example BEFORE UPDATE ON t;\n');
  const run=(...args)=>{
    const script=fileURLToPath(new URL('./templates/checks/no-db-triggers-procedures.mjs',import.meta.url));
    const r=spawnSync(process.execPath,[script,'--root',root,...args],{encoding:'utf8',windowsHide:true});
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout).findings;
  };
  assert.equal(run().length,1);
  assert.deepEqual(run('--files',''),[]);
});

test('Java initialization generates default DB/Java checks, ArchUnit guide, registries and codeContractPrefixes',t=>{
  const target=fixture(t);
  const plan=initialize({config:config({codeContractPrefixes:['shared-contract/'],git:{commitMessage:'confirmed'},javaQuality:[{cwd:'.',expectedCases:['ArchitectureRulesTest#layers']}]}),target,write:true});
  const {suites}=JSON.parse(fs.readFileSync(path.join(target,'.ai/verification.json'),'utf8'));
  assert.deepEqual(suites[0].args,['-B','spotless:check','checkstyle:check']);
  assert.deepEqual(suites[1].expectedCases,['ArchitectureRulesTest#layers']);
  assert.equal(JSON.parse(fs.readFileSync(path.join(target,'.ai/gates/config.json'),'utf8')).commitMessage.status,'confirmed');
  assert.ok(!plan.validation.pending.some(m=>m.includes('Commit message convention')));
  for (const file of ['live-fields.mjs','wire-review.mjs']) assert.ok(fs.existsSync(path.join(target,'.ai/tools',file)));
  assert.equal(plan.validation.ok,true,JSON.stringify(plan.validation.errors));
  assert.ok(fs.existsSync(path.join(target,'.ai/checks/no-db-triggers-procedures.mjs')));
  assert.ok(fs.existsSync(path.join(target,'.ai/checks/java-conventions.mjs')));
  assert.ok(fs.existsSync(path.join(target,'.ai/rules/java/archunit-checkstyle.md')));
  assert.ok(fs.existsSync(path.join(target,'.ai/field-registry.json')));
  assert.ok(fs.existsSync(path.join(target,'.ai/contract-review.json')));
  const scanCfg=JSON.parse(fs.readFileSync(path.join(target,'.ai/scan.json'),'utf8'));
  assert.deepEqual(scanCfg.codeContractPrefixes,['shared-contract/']);
});
test('workspace snapshot distribution writes child .ai/shared bundle and updates AGENTS.md fallback',t=>{
  const target=fixture(t);
  fs.mkdirSync(path.join(target,'svc-a'));
  const c={schemaVersion:2,mode:'existing',name:'WS',language:'English',repositoryMode:'multi-repo',clients:['agents'],profiles:['backend'],
    workspace:{distribute:'snapshot',repos:[{path:'svc-a',role:'gateway'}]}};
  const plan=initialize({config:c,target,write:true});
  assert.equal(plan.validation.ok,true,JSON.stringify(plan.validation.errors));
  assert.ok(fs.existsSync(path.join(target,'svc-a/.ai/shared/snapshot-manifest.json')));
  assert.ok(fs.existsSync(path.join(target,'svc-a/.ai/shared/tools/ai.mjs')));
  assert.ok(fs.readFileSync(path.join(target,'svc-a/AGENTS.md'),'utf8').includes('.ai/shared/'));
});
