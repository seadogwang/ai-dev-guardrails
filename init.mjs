import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { domains, domainPrompts, domainTopics, domainTriggers, topics, workflows, tools as runtimeTools, prompts, version } from './catalog.mjs';
import { entry,childEntry,mergeBlock,sync as syncEntrypoints,START,END,CHILD_START,CHILD_END } from './runtime/sync.mjs';
import { fileReferences,parseJson } from './runtime/lib.mjs';
import { normalizeProject,projectDirectories,assertNewTarget,KIRO_SKILLS } from './project.mjs';
import { git,repository } from './runtime/lib.mjs';
import { check as checkAssets } from './runtime/check.mjs';
import { probeTools,toolingLines } from './runtime/tooling.mjs';

const base = path.dirname(fileURLToPath(import.meta.url));
const fail = message => { throw new Error(message); };
const str = v => typeof v === 'string' && v.trim() && !/[\r\n]/.test(v);
function safePath(root, relative, kind) {
  if (!str(relative) || path.isAbsolute(relative) || /^[A-Za-z]:/.test(relative) || relative.includes('\\') || relative.split('/').includes('..')) fail(`Unsafe relative path: ${relative}`);
  const result = path.resolve(root, relative);
  if (result !== root && !result.startsWith(root + path.sep)) fail('Path escapes target');
  let cursor = path.parse(result).root;
  for (const part of result.slice(cursor.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    if (fs.existsSync(cursor) || (() => { try { return fs.lstatSync(cursor).isSymbolicLink(); } catch { return false; } })()) {
      if (fs.lstatSync(cursor).isSymbolicLink()) fail(`Refusing symbolic link/junction: ${cursor}`);
    }
  }
  if (kind && (!fs.existsSync(result) || !(kind === 'dir' ? fs.statSync(result).isDirectory() : fs.statSync(result).isFile()))) fail(`Missing ${kind}: ${relative}`);
  return result;
}
function validate(c, target) {
  const allowed = ['schemaVersion','name','language','repositoryMode','modules','stack','commands','profiles','clients','decisions','sources','workflow','capabilities','mode','projectType','implementationLanguage','java','basePackage','features','services','git','taskManagement','workspace','codeContractPrefixes','javaQuality'];
  if (!c || typeof c !== 'object' || Array.isArray(c)) fail('Configuration must be an object');
  for (const key of Object.keys(c)) if (!allowed.includes(key)) fail(`Unknown configuration field: ${key}`);
  if (c.schemaVersion !== 2 || !str(c.name) || !str(c.language)) fail('Invalid schemaVersion/name/language');
  if (!['single','monorepo','multi-repo'].includes(c.repositoryMode) || c.workflow!=='kiro') fail('Invalid repositoryMode or workflow; Kiro only');
  for (const key of ['modules','stack','commands','profiles','clients','decisions','sources']) if (!Array.isArray(c[key])) fail(`${key} must be an array`);
  for (const key of ['stack','decisions','sources','profiles','clients']) if (!c[key].every(str)) fail(`${key} contains invalid text`);
  if (!c.modules.length || !c.clients.length) fail('modules/clients must not be empty');
  if (c.profiles.some(x => !['backend','frontend'].includes(x)) || c.clients.some(x => !['agents','claude'].includes(x))) fail('Unknown profile/client');
  if(new Set(c.modules.map(m=>m.path)).size!==c.modules.length)fail('Module paths must be unique');
  for (const m of c.modules) { if (!m || !str(m.role)) fail('Module is missing role'); safePath(target,m.path,c.mode==='existing'?'dir':undefined); }
  if([c.name,...c.stack,...c.modules.map(m=>`${m.path}: ${m.role}`)].some(text=>fileReferences(text).length)) fail('Workspace introduction must be directory-level; put concrete file references in sources, assessment or module adapters');
  for (const v of c.commands) { if (!v || !str(v.name) || !str(v.command)) fail('Command is missing name/command'); safePath(target,v.cwd,c.mode==='existing'?'dir':undefined); }
  for (const s of c.sources) safePath(target,s,'file');
  if(c.capabilities!==undefined) {
    if(!Array.isArray(c.capabilities))fail('capabilities must be an array');
    const optional=['external-workflows','ci-enforcement','client-discovery'];
    if(new Set(c.capabilities.map(x=>x.id)).size!==c.capabilities.length)fail('Duplicate capability override');
    for(const x of c.capabilities)if(!optional.includes(x.id)||!['pending','not-applicable'].includes(x.status)||!str(x.reason))fail('Invalid optional capability override');
  }
  if (JSON.stringify(c).includes('REPLACE_ME')) fail('Replace example placeholders before proceeding');
}
const bullets = a => a.length ? a.map(x => `- ${x}`).join('\n') : '- Not configured; do not infer approval.';
// An older project keeps its own facts through an upgrade. Only what a current gate requires is added or
// brought forward, and nothing is invented: no module, command, decision or approval is written here.
export function migrateConfig(data) {
  const migrated = { ...data, schemaVersion: 2 };
  if (!['existing','new'].includes(migrated.mode)) migrated.mode = 'existing';
  if (migrated.workflow !== 'kiro') migrated.workflow = 'kiro';
  const git = migrated.git && typeof migrated.git === 'object' ? migrated.git : {};
  migrated.git = { required: true, initialize: false, ...git };
  return migrated;
}
export function initialize({ config, target, write = false, check = false, upgrade = false }) {
  if (write && check) fail('--write and --check are mutually exclusive');
  if (upgrade && check) fail('--upgrade and --check are mutually exclusive: upgrade compares against the recorded baseline instead');
  target = path.resolve(target);
  safePath(target,'.','dir');
  const c=normalizeProject(config);
  validate(c,target);
  if(!check)assertNewTarget(c,target);
  const directories=projectDirectories(c);
  for(const p of directories)safePath(target,p);
  const kiroManifest=parseJson(fs.readFileSync(path.join(base,'assets/kiro/manifest.json'),'utf8'));
  if(JSON.stringify(kiroManifest.skills.map(s=>s.name).sort())!==JSON.stringify(KIRO_SKILLS))fail('Bundled Kiro skill inventory incomplete');
  const outputs = new Map();
  outputs.set('.ai/project.json', JSON.stringify(c,null,2) + '\n');
  outputs.set('.ai/instructions/core.md',fs.readFileSync(path.join(base,'templates/instructions/core.md'),'utf8').replace('{{language}}',c.language));
  const pkgPath=c.mode==='new'?c.basePackage.replaceAll('.','/'):'';
  const layoutBullets=c.mode==='new'?[
    ...(c.projectType==='spring-cloud'?c.services.map(s=>`services/${s.name}/: ${s.role}; data owner ${s.dataOwnership}`):[]),
    ...(c.projectType==='spring-boot'?[`src/main/java/${pkgPath}/modules/<feature>/{api,application,domain,infrastructure}/: one business feature per package`]:[]),
    `src/main/java/${pkgPath}/shared/{config,error,security}/: shared configuration, error mapping and security`,
    'src/main/resources/db/migration/: versioned database migrations, additive only',
    `src/test/java/${pkgPath}/: unit and integration tests`,
    'docs/{requirements,design,testing,operations}/: project documentation'
  ]:[];
  const repoSection=c.workspace?`\n\n## Repositories\n${bullets(c.workspace.repos.map(r=>`${r.path}/: ${r.role}${r.branch?` (branch ${r.branch})`:''}${r.remote?`; remote ${r.remote}`:''}`))}\n\nThis workspace is one development standard across independent repositories. Commit each change in the repository that owns the file; a child repository is never added to the workspace repository. Details: rules/multi-repo.md.`:'';
  outputs.set('.ai/instructions/workspace.md',`# ${c.name} workspace\n\nRepository mode: ${c.repositoryMode}\n\n## Directory responsibilities\n${bullets(c.modules.map(m=>`${m.path}/: ${m.role}`))}${c.mode==='new'?`\n\n## Generated layout\n${bullets(layoutBullets)}`:''}${repoSection}\n\n## Technology and architecture\n${bullets(c.stack)}\n\n## Continued development\nThe directory responsibilities apply to existing and future implementation. This overview is not an inventory of current files or an allowlist of implementations. Discover the current code when a task starts. Detailed evidence, commands and accepted decisions are maintained outside this directory-level introduction.\n`);
  outputs.set('.ai/references/project-evidence.md',`# Project configuration evidence\n\nThese are initialization inputs; validate their status and scope against actual project evidence. Concrete file references belong here or in adapters/assessment, not in the workspace introduction.\n\n## Declared decisions\n${bullets(c.decisions)}\n\n## Validation commands (documented, not executed)\n${bullets(c.commands.map(v=>`${v.name}; cwd ${v.cwd}; command: ${v.command}`))}\n\n## Source files\n${bullets(c.sources)}\n`);
  outputs.set('.ai/references/tooling.md',fs.readFileSync(path.join(base,'templates/tooling.md'),'utf8'));
  const rules = [...new Set(c.profiles),'spec'];
  for (const rule of rules) outputs.set(`.ai/rules/${rule}.md`,fs.readFileSync(path.join(base,'templates',`${rule}.md`),'utf8'));
  const selected=topics.filter(t=>!t.profile||c.profiles.includes(t.profile));
  for(const topic of selected)outputs.set(topic.path,fs.readFileSync(path.join(base,'templates','topics',`${topic.id}.md`),'utf8'));
  for(const flow of workflows)outputs.set(`.ai/workflows/${flow}.md`,fs.readFileSync(path.join(base,'templates','workflows',`${flow}.md`),'utf8'));
  for(const report of ['change','review','release'])outputs.set(`.ai/templates/${report}.md`,fs.readFileSync(path.join(base,'templates','reports',`${report}.md`),'utf8'));
  for(const file of runtimeTools)outputs.set(`.ai/tools/${file}`,fs.readFileSync(path.join(base,'runtime',file),'utf8'));
  outputs.set('.ai/tools/README.md',fs.readFileSync(path.join(base,'templates/tools.md'),'utf8'));
  outputs.set('.ai/gates/README.md',fs.readFileSync(path.join(base,'templates/gates.md'),'utf8'));
  outputs.set('.ai/gates/exceptions.json',JSON.stringify({schemaVersion:1,exceptions:[]},null,2)+'\n');
  // Keep unconfirmed teams pending. An explicit intake decision applies immediately.
  const convention=c.git.commitMessage??'pending';
  const migrationPaths=[...(c.mode==='new'&&c.projectType==='spring-cloud'?c.services.map(s=>s.path):['.'])].map(p=>`${p==='.'?'':p+'/'}src/main/resources/db/migration`);
  outputs.set('.ai/gates/config.json',JSON.stringify({schemaVersion:1,note:'Local gate policy. commitMessage.status is pending (not enforced, reported as a readiness gap), confirmed or disabled.',commitMessage:{status:convention,reason:convention!=='pending'?'Selected during project initialization.':'Confirm the team convention during intake, then set status to confirmed to enforce it or disabled to drop it.',types:['build','chore','ci','docs','feat','fix','perf','refactor','revert','style','test'],subjectMaxLength:72,ticket:null,ignore:[]},migrations:{paths:migrationPaths,versioned:'^V(\\d+(?:[._]\\d+)*)__',allowUnversioned:'^(?:R__.*|README.*|\\.gitkeep)$',outOfOrder:false},push:{budgetMs:300000,requireSuites:c.mode==='new'}},null,2)+'\n');
  // The server-side gate ships inactive: generating a project must never switch on a pipeline.
  for(const platform of ['gitlab','github'])outputs.set(`.ai/ci/${platform}.yml`,fs.readFileSync(path.join(base,'templates/ci',`${platform}.yml`),'utf8'));
  // codeContractPrefixes: the project declares where its contract library lives — the one place code values
  // may be normalised. Empty at generation: the project fills it from its real structure.
  outputs.set('.ai/scan.json',JSON.stringify({schemaVersion:1,excludePrefixes:['.ai/tools/'],excludeDirectories:['node_modules','vendor','dist','target','.git'],maxBytes:1048576,codeContractPrefixes:c.codeContractPrefixes??[]},null,2)+'\n');
  const suites=[];
  if(c.javaQuality!==undefined){
    if(c.implementationLanguage!=='java'||!Array.isArray(c.javaQuality)||!c.javaQuality.length)fail('javaQuality requires Java and a list of Maven modules');
    const directories=new Set();
    for(const module of c.javaQuality){
      const {cwd,expectedCases}=module??{};
      if(!str(cwd)||directories.has(cwd)||!Array.isArray(expectedCases)||!expectedCases.length||
        expectedCases.some(id=>typeof id!=='string'||!/^([\w.]+\.)?ArchitectureRulesTest#[^#\r\n]+$/.test(id)))fail('javaQuality requires unique cwd and ArchitectureRulesTest expectedCases');
      safePath(target,cwd,c.mode==='existing'?'dir':undefined);
      directories.add(cwd);
      const prefix=cwd==='.'?'':cwd+'/';
      const repo=c.workspace?.repos?.find(r=>cwd===r.path||cwd.startsWith(r.path+'/'))?.path??'.';
      const base={cwd,repo,executable:'mvn'};
      suites.push({...base,id:'java-style-'+directories.size,kind:'build',args:['-B','spotless:check','checkstyle:check'],discoveryEvidence:'Project-declared Maven Spotless and Checkstyle goals'});
      suites.push({...base,id:'java-architecture-'+directories.size,kind:'test',args:['-B','test','-Dtest=ArchitectureRulesTest'],
        reports:[prefix+'target/surefire-reports'],expectedCases,discoveryEvidence:'Project-declared ArchUnit ArchitectureRulesTest cases'});
    }
  }
  outputs.set('.ai/verification.json',JSON.stringify({schemaVersion:1,suites,status:'pending',reason:'Configure reviewed executable argv, JUnit paths and expected cases for this project; documented commands are not auto-executed.'},null,2)+'\n');
  outputs.set('.ai/message-review.json',JSON.stringify({schemaVersion:1,status:'pending',reason:'Inventory all actual publishers and subscribers and configure the Broker verification suite.',suite:null,markers:[],edges:[]},null,2)+'\n');
  outputs.set('.ai/field-registry.json',JSON.stringify({schemaVersion:1,status:'pending',reason:'Inventory shared business concepts, authoritative columns, logical references, enum-to-SQL constraints and verification suite.',suite:null,ignoredColumns:[],concepts:[]},null,2)+'\n');
  outputs.set('.ai/contract-review.json',JSON.stringify({schemaVersion:1,status:'pending',reason:'Inventory cross-service HTTP/OpenFeign clients, provider controllers, shared contract versions and paired contract tests.',suite:null,contracts:[]},null,2)+'\n');
  // `required` follows the declared stack: a backend-only project is not blocked by a missing browser, but
  // a Java project without Maven, or a frontend project without Playwright, cannot produce the evidence it claims.
  const toolCatalog=parseJson(fs.readFileSync(path.join(base,'templates/tooling.json'),'utf8'));
  outputs.set('.ai/tooling.json',JSON.stringify({schemaVersion:1,tools:toolCatalog.tools.map(t=>{const {always,when,...rest}=t;return {...rest,required:always===true||(when==='java'&&c.implementationLanguage==='java')||(when==='frontend'&&c.profiles.includes('frontend'))};})},null,2)+'\n');
  for(const [name,args] of [['pre-commit','gate pre-commit'],['pre-push','gate pre-push --remote "$1"'],['commit-msg','gate commit-msg "$1"']])outputs.set(`.ai/hooks/${name}`,`#!/bin/sh\n# Works for the workspace root and for every child repository: the repository is detected at run time.\nrepo=$(git rev-parse --show-toplevel) || exit 1\nws=$(cd "$(dirname "$0")/../.." && pwd) || exit 1\nexec node "$ws/.ai/tools/ai.mjs" ${args} --quiet --repo "$repo"\n`);
  const adapterPaths=[];
  c.modules.forEach((m,index)=>{
    const p=`.ai/adapters/modules/${index+1}.md`;adapterPaths.push(p);
    outputs.set(p,`# Module: ${m.path}\n\nRole: ${m.role}\n\nStatus: pending adaptation. Locate actual entrypoints, authorized scope, contracts, write owner, data access, error/log abstractions, test discovery and deployment responsibilities. Record file:line evidence; role labels alone are not implementation evidence. References are examples, never a closed list; discover all affected current/new implementation under this directory.\n\nRead [operating instructions](../../instructions/core.md), [workspace](../../instructions/workspace.md), [rule router](../../README.md) and applicable topics. Do not invent framework names, ORM components or commands.\n`);
  });
  for(const skill of kiroManifest.skills) {
    const bytes=fs.readFileSync(path.join(base,'assets/kiro',skill.file));
    if(createHash('sha256').update(bytes).digest('hex')!==skill.sha256)fail('Bundled Kiro skill hash mismatch');
    outputs.set(`.ai/skills/${skill.name}/SKILL.md`,bytes.toString('utf8'));
    for(const client of c.clients) {
      const dir=client==='agents'?'.agents':'.claude';
      outputs.set(`${dir}/skills/${skill.name}/SKILL.md`,`---\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}\n${client==='claude'?'disable-model-invocation: true\n':''}---\n\nRead the [canonical Kiro skill](../../../.ai/skills/${skill.name}/SKILL.md). Use only actual user-supplied arguments; do not invent approval flags.\n`);
      if(client==='claude')outputs.set(skill.command.path,`---\ndescription: ${JSON.stringify(skill.description)}\nargument-hint: ${JSON.stringify(skill.command.argumentHint)}\n---\n\nRead the [canonical Kiro skill](../../../.ai/skills/${skill.name}/SKILL.md). This alias does not alter the validated stage flow or approve any phase.\n`);
    }
  }
  outputs.set('.ai/kiro-manifest.json',JSON.stringify(kiroManifest,null,2)+'\n');
  // Writing prompts are not workflow skills. They are copied verbatim under their own root with a hash manifest,
  // and each client gets a thin, model-triggerable entry: the body lives in exactly one place.
  const promptManifest=parseJson(fs.readFileSync(path.join(base,'assets/prompts/manifest.json'),'utf8'));
  if(JSON.stringify(promptManifest.skills.map(s=>s.name).sort())!==JSON.stringify(prompts))fail('Bundled prompt inventory incomplete');
  for(const skill of promptManifest.skills) {
    const bytes=fs.readFileSync(path.join(base,'assets/prompts',skill.file));
    if(createHash('sha256').update(bytes).digest('hex')!==skill.sha256)fail('Bundled prompt hash mismatch');
    outputs.set(`.ai/prompts/${skill.file}`,bytes.toString('utf8'));
    for(const client of c.clients) {
      const dir=client==='agents'?'.agents':'.claude';
      outputs.set(`${dir}/skills/${skill.name}/SKILL.md`,`---\nname: ${skill.name}\ndescription: ${JSON.stringify(skill.description)}\n---\n\nRead the [canonical prompt](../../../.ai/prompts/${skill.name}/SKILL.md). It is a writing discipline, not a development workflow, and it approves nothing.\n`);
    }
  }
  outputs.set('.ai/prompt-manifest.json',JSON.stringify(promptManifest,null,2)+'\n');
  outputs.set('.kiro/specs/.gitkeep','');
  outputs.set('.kiro/README.md','# Kiro workspace\n\nSpecs are created dynamically under specs by the validated Kiro skills. No business specification or approval is fabricated during initialization. Global instructions remain in .ai/instructions.\n');
  outputs.set('.ai/integrations.json',JSON.stringify({schemaVersion:1,projectMode:c.mode,projectType:c.projectType,backend:{language:c.implementationLanguage,baseline:c.java},workflow:{provider:'kiro',exclusive:true,specRoot:'.kiro/specs'},versionControl:{provider:'git',required:true},taskManagement:c.taskManagement},null,2)+'\n');
  outputs.set('.ai/rules/git-tasks.md',fs.readFileSync(path.join(base,'templates/git-tasks.md'),'utf8'));
  const domainRows=domains.map(id=>`| ${id} | ${domainPrompts[id][0]} | ${domainPrompts[id][1]} | \`.ai/coverage.json\` record \`${id}\` |`).join('\n');
  outputs.set('.ai/intake.md',fs.readFileSync(path.join(base,'templates/intake.md'),'utf8').replace('{{domainRows}}',domainRows));
  outputs.set('.ai/rules/project/README.md',fs.readFileSync(path.join(base,'templates/project-rules/README.md'),'utf8'));
  outputs.set('.ai/checks/README.md',fs.readFileSync(path.join(base,'templates/checks/README.md'),'utf8'));
  const enabledChecks=[];
  if(c.profiles.includes('backend')||c.implementationLanguage==='java'){
    outputs.set('.ai/checks/no-db-triggers-procedures.mjs',fs.readFileSync(path.join(base,'templates/checks/no-db-triggers-procedures.mjs'),'utf8'));
    enabledChecks.push('.ai/checks/no-db-triggers-procedures.mjs');
  }
  if(c.implementationLanguage==='java'||(c.profiles.includes('backend')&&c.stack.some(s=>/java|spring/i.test(s)))){
    outputs.set('.ai/checks/java-conventions.mjs',fs.readFileSync(path.join(base,'templates/checks/java-conventions.mjs'),'utf8'));
    enabledChecks.push('.ai/checks/java-conventions.mjs');
  }
  outputs.set('.ai/decisions.md',fs.readFileSync(path.join(base,'templates/decisions.md'),'utf8'));
  outputs.set('.ai/test-design.md',fs.readFileSync(path.join(base,'templates/test-design.md'),'utf8'));
  // Workspace repositories: one rule file and one merged entry block per child repository.
  const mergedBodies=new Map();
  // Merge a managed block in place; an unmanaged file is left untouched and reported as skipped.
  const mergeEntry=(rel,pure,start,end)=>{
    const existing=fs.existsSync(path.join(target,rel))?fs.readFileSync(path.join(target,rel),'utf8'):null;
    if(existing===null)return pure;
    const merged=mergeBlock(existing,pure,start,end);
    if(merged!==null)mergedBodies.set(rel,merged);
    return pure;
  };
  if(c.workspace){
    outputs.set('.ai/rules/multi-repo.md',fs.readFileSync(path.join(base,'templates/multi-repo.md'),'utf8'));
    const bundled=c.workspace.distribute==='snapshot';
    for(const repo of c.workspace.repos){
      const rel=`${repo.path}/AGENTS.md`;
      outputs.set(rel,mergeEntry(rel,childEntry(c.name,repo.path,{bundled})+'\n',CHILD_START,CHILD_END));
    }
  }
  outputs.set('.ai/structure-plan.md',`# Directory plan\n\nMode: ${c.mode}; type: ${c.projectType}. ${c.mode==='new'?'Feature-first directory recommendation; defaults apply unless the user supplies changes. This initializes directories and guidelines, not a runnable application or a build manifest.':'Existing structure is retained; no source directories are reorganized.'}\n\n${bullets(directories)}\n\nService design:\n${bullets((c.services??[]).map(s=>`${s.path}/ — ${s.role}; data owner: ${s.dataOwnership}; dependencies: ${s.dependencies.join(', ')||'none'}`))}\n\nSample feature names are replaceable directory suggestions, not invented business requirements. All future implementation under these directories inherits the project rules.\n`);
  if(c.implementationLanguage==='java')for(const file of fs.readdirSync(path.join(base,'templates/java')).filter(f=>f.endsWith('.md')))outputs.set(`.ai/rules/java/${file}`,fs.readFileSync(path.join(base,'templates/java',file),'utf8'));
  for(const dir of directories)outputs.set(`${dir}/.gitkeep`,'');
  if(c.mode==='new')outputs.set('.gitignore',`target/\nnode_modules/\ndist/\n.env\n.env.*\n!.env.example\n.ai/reports/\n.claude/settings.local.json\n.ai/skills/**/scripts/.auth\n*.log\n${(c.workspace?.repos??[]).map(r=>`${r.path}/\n`).join('')}`);
  const capabilityIds=[...topics.map(t=>t.id),'workflow-change','workflow-audit','workflow-field-trace','workflow-release','workflow-rule-maintenance','workflow-test-design','module-adapters','kiro-skills','java-standard','git-tasks','directory-plan','asset-checker','candidate-scanner','test-verifier','entrypoint-sync','local-hooks','project-rules','project-checks','intake-checklist','decision-log','multi-repo','alternative-workflows','ci-enforcement','client-discovery','commit-message-gate','migration-gate','field-registry','contract-review','ci-templates','delivery-receipt','mess-prompts'];
  const capabilities=topics.map(t=>({id:t.id,status:selected.includes(t)?'included':'not-applicable',reason:selected.includes(t)?'Generic rule generated; project evidence/adaptation still required.':`Profile ${t.profile} not selected; revisit if project scope changes.`,assets:selected.includes(t)?[t.path,...(t.id==='test-design'?['.ai/test-design.md']:[])]:[]}));
  for(const flow of workflows)capabilities.push({id:`workflow-${flow}`,status:'included',reason:'Portable execution protocol generated; project authorization still applies.',assets:[`.ai/workflows/${flow}.md`]});
  for(const [id,assets] of [
    ['module-adapters',adapterPaths],['kiro-skills',kiroManifest.skills.map(s=>`.ai/skills/${s.name}/SKILL.md`)],['mess-prompts',promptManifest.skills.map(s=>`.ai/prompts/${s.name}/SKILL.md`)],['git-tasks',['.ai/rules/git-tasks.md']],['directory-plan',['.ai/structure-plan.md']],
    ['asset-checker',['.ai/tools/check.mjs']],['candidate-scanner',['.ai/tools/scan.mjs']],['test-verifier',['.ai/tools/verify.mjs']],
    ['entrypoint-sync',['.ai/tools/sync.mjs']],['local-hooks',['.ai/hooks/pre-commit','.ai/hooks/pre-push','.ai/hooks/commit-msg','.ai/tools/gate.mjs','.ai/tools/review.mjs','.ai/tools/history.mjs','.ai/tools/migrations.mjs']]
  ])capabilities.push({id,status:'included',reason:id==='test-verifier'?'Runner included; executable suite adaptation pending.':id==='local-hooks'?'Hook files and installer included; dormant until explicitly installed.':id==='mess-prompts'?'Both writing prompts (development self-review, functional-test authoring) are generated with source hashes and model-triggerable client entries; the text follows the prompts supplied by the user with one output rule added at the request of the user, approves nothing and replaces no gate.':'Generic capability included; inspect documented limitations.',assets});
  capabilities.push({id:'java-standard',status:c.implementationLanguage==='java'?'included':'not-applicable',reason:c.implementationLanguage==='java'?'General Java/Spring rules; no business-specific model inherited.':'Existing implementation is not identified as Java; inspect and adapt its actual language conventions.',assets:[...outputs.keys()].filter(p=>p.startsWith('.ai/rules/java/'))});
  for(const [id,reason,assets] of [
    ['project-rules','Project-specific rule slot, router and validation included; content requires project evidence or an approved decision.',['.ai/rules/project/README.md']],
    ['project-checks',enabledChecks.length?'Project check contract, runner and default stack checks included.':'Project check contract and runner included; no project check is generated, so none is enforced yet.',['.ai/checks/README.md',...enabledChecks]],
    ['intake-checklist','Twelve-domain intake checklist generated; answers, evidence and status still require project discovery.',['.ai/intake.md']],
    ['decision-log','Decision log with a verifiable entry format included; every entry still needs a real human owner and date.',['.ai/decisions.md']]
  ])capabilities.push({id,status:'included',reason,assets});
  capabilities.push({id:'alternative-workflows',status:'not-applicable',reason:'Only the user-validated Kiro development flow is accepted.',assets:[]});
  capabilities.push(
    {id:'commit-message-gate',status:'included',reason:'Hook and policy reader are generated. Nothing is enforced until the team confirms its convention in .ai/gates/config.json.',assets:['.ai/hooks/commit-msg','.ai/gates/config.json','.ai/tools/history.mjs']},
    {id:'migration-gate',status:'included',reason:'Versioned migrations are compared between Git trees at commit, push, CI and receipt time; paths and naming follow the project policy.',assets:['.ai/tools/migrations.mjs']},
    {id:'field-registry',status:'included',reason:'Shared field registry and DDL/enum consistency reviewer generated; confirm concepts in .ai/field-registry.json to enforce across migrations and reviews.',assets:['.ai/field-registry.json','.ai/tools/field-review.mjs']},
    {id:'contract-review',status:'included',reason:'Cross-service OpenFeign/Controller contract inventory and reviewer generated; confirm contracts in .ai/contract-review.json to verify consumer/provider alignment.',assets:['.ai/contract-review.json','.ai/tools/contract-review.mjs']},
    {id:'ci-templates',status:'included',reason:'Inactive GitLab and GitHub templates are generated under .ai/ci. Adopt one with ai.mjs ci --write and require the check on the host.',assets:['.ai/ci/gitlab.yml','.ai/ci/github.yml','.ai/tools/ci.mjs']},
    {id:'delivery-receipt',status:'included',reason:'ship runs every gate plus verification and writes a receipt bound to the commit. It is local evidence, not a trust boundary.',assets:['.ai/tools/ship.mjs']}
  );
  if(c.workspace){
    capabilities.push({id:'multi-repo',status:'included',reason:'Workspace repository registry, per-repository entry blocks and commit-ownership rules generated; each child repository still needs its own Git root and hook installation.',assets:['.ai/rules/multi-repo.md']});
  } else {
    capabilities.push({id:'multi-repo',status:'not-applicable',reason:'This project declares a single repository; declare workspace.repos to enable the multi-repository layout.',assets:[]});
  }
  for(const id of ['ci-enforcement','client-discovery']) {
    const override=c.capabilities?.find(x=>x.id===id);
    capabilities.push({id,status:override?.status??'pending',reason:override?.reason??'Templates for a server-side gate are generated under .ai/ci. The pipeline job, the runner and the host-side required check are a project decision; nothing runs on a server until they are adopted.',assets:[]});
  }
  outputs.set('.ai/capability-catalog.json',JSON.stringify({schemaVersion:1,capabilities:capabilityIds,domains},null,2)+'\n');
  outputs.set('.ai/coverage.json',JSON.stringify({schemaVersion:1,records:domains.map(id=>({id,status:'pending',summary:'Project-specific discovery/adaptation has not been recorded.',evidence:[],rules:[],noConstraint:false,reason:'Review repository evidence and existing user decisions; record confirmed or justified not-applicable status, then link the project rules this domain produced.'}))},null,2)+'\n');
  outputs.set('.ai/assessment.md',`# Guideline assessment\n\nStatus: draft; project discovery and adaptation required.\n\nThe generator includes rules, workflows and checking tools, not completed project acceptance. Record inspection scope, sources, confirmed answers, observed implementation versus targets, unresolved decisions and 12-domain evidence in [coverage](coverage.json). Review every [capability](registry.json), including exclusions.\n\nModule adapters and executable verification suites need real project evidence. External integrations, hooks, client loading, CI and branch protection are separate adoption/verification steps. Keep uninspected areas explicit.\n\nRecord actual checks and results here; no business tests, hook installation, production changes or third-party skill downloads were performed by initialization.\n`);
  const clients=[...new Set(c.clients)].map(id=>({id,path:id==='agents'?'AGENTS.md':'CLAUDE.md'}));
  for(const client of clients)outputs.set(client.path,mergeEntry(client.path,entry(c.name)+'\n',START,END));
  const routerRows=domains.map(id=>{
    const picked=(domainTopics[id]??[]).filter(tid=>selected.some(s=>s.id===tid));
    const links=picked.length?picked.map(tid=>{const t=selected.find(s=>s.id===tid);return `[${t.title}](${t.path.slice(4)})`;}).join('; '):'—';
    return `| ${domainTriggers[id]} | ${id} | ${links} | [rules/project](rules/project/README.md) |`;
  }).join('\n');
  const routerSection=`## Where to start\n\nFind the change you are about to make, then read the topics for its domain. A domain only counts as covered once its record in [coverage](coverage.json) links the project rules it produced.\n\n| When you change | Domain | Read first | Project rules |\n|---|---|---|---|\n${routerRows}\n\n`;
  outputs.set('.ai/README.md',`# ${c.name} development system\n\n## Canonical instructions\nRead [operating instructions](instructions/core.md) and [directory-level workspace](instructions/workspace.md). This page only routes. Details: [project evidence](references/project-evidence.md), [assessment](assessment.md), [capabilities](registry.json), [directory plan](structure-plan.md).\n\n${routerSection}## Kiro and Git\nUse [Kiro](rules/spec.md) as the sole development workflow and [Git/tasks](rules/git-tasks.md). No alternative flow is generated. [Validated source hashes](kiro-manifest.json) and [adoption settings](integrations.json) remain separate from real client/CI verification.\n${kiroManifest.skills.map(s=>`- [${s.name}](skills/${s.name}/SKILL.md)`).join('\n')}\n\n## Writing prompts\nTwo prompts, kept apart from the workflow skills because they discipline how text and code are written and manage no stage: [dev-mess](prompts/dev-mess/SKILL.md) before any code is written and [func-test-mess](prompts/func-test-mess/SKILL.md) before any functional test is authored. Their client entries are model-triggered; the bodies are hash-checked against [prompt-manifest.json](prompt-manifest.json).\n\n## Rules\n${selected.map(t=>`- [${t.title}](${t.path.slice(4)})`).join('\n')}\n${rules.map(r=>`- [${r}](rules/${r}.md)`).join('\n')}\n${c.implementationLanguage==='java'?'- [Java/Spring standard](rules/java/README.md)\n':''}\n## Supporting workflows and modules\n${workflows.map(f=>`- [${f}](workflows/${f}.md)`).join('\n')}\n${adapterPaths.map((p,i)=>`- [Module ${c.modules[i].path}](${p.slice(4)})`).join('\n')}\n\n## Project-specific rules and checks
Start from [intake](intake.md): it lists the twelve domains, what to ask, and what evidence to record. Constraints that belong to this project go in [project rules](rules/project/README.md) with a traceable source; a constraint that can be checked automatically gets a script under [project checks](checks/README.md). Record the decision behind each constraint in the [decision log](decisions.md), then cite its ADR-### id from the rule. Never rewrite the generic topics to look project-specific. Verification plans go in the [test design](test-design.md): cite the rule each case derives from, and cite the test file and line behind every coverage claim, because a test method name does not state what it asserts. Confirm the tools each layer needs per [tooling](references/tooling.md); a missing browser or combinator makes that layer pending, never passed.

## Checks\nRead [tool boundaries](tools/README.md) and [local gates](gates/README.md). Run \`node .ai/tools/ai.mjs check\` for read-only structural self-check; \`check --ready\` also reports unresolved decisions/Git/Jira readiness. Hooks, CI, commit, push and network operations are never enabled by generation.\n`);
  const instructionSources=['.ai/instructions/core.md','.ai/instructions/workspace.md'];
  const routes=[{id:'always',read:instructionSources},{id:'project-evidence',read:['.ai/references/project-evidence.md','.ai/structure-plan.md']},{id:'tooling',read:['.ai/references/tooling.md']},{id:'intake',read:['.ai/intake.md']},{id:'project-rules',read:['.ai/rules/project/README.md']},{id:'project-checks',read:['.ai/checks/README.md']},{id:'decisions',read:['.ai/decisions.md']},{id:'test-design',read:['.ai/test-design.md']},{id:'gate-policy',read:['.ai/gates/README.md','.ai/gates/config.json']},{id:'ci-adoption',read:['.ai/ci/gitlab.yml','.ai/ci/github.yml']},...(c.workspace?[{id:'multi-repo',read:['.ai/rules/multi-repo.md']}]:[]),...rules.map(r=>({id:`baseline-${r}`,read:[`.ai/rules/${r}.md`]})),...selected.map(t=>({id:t.id,read:[t.path]})),...workflows.map(f=>({id:`workflow-${f}`,read:[`.ai/workflows/${f}.md`]})),...adapterPaths.map((p,i)=>({id:`module-${i+1}`,read:[p]})),{id:'kiro-skills',read:kiroManifest.skills.map(s=>`.ai/skills/${s.name}/SKILL.md`)},{id:'mess-prompts',read:promptManifest.skills.map(s=>`.ai/prompts/${s.name}/SKILL.md`)},{id:'git-tasks',read:['.ai/rules/git-tasks.md']},...([...outputs.keys()].filter(p=>p.startsWith('.ai/rules/java/')).map((p,i)=>({id:`java-${i}`,read:[p]})))];
  const assets=[...outputs.keys(),'.ai/registry.json','.ai/provenance.json'];
  const modules=c.modules.map((m,i)=>({path:m.path,adapter:adapterPaths[i],status:'pending',evidence:[],reason:'Inspect actual entrypoints, scope, writes, contracts, logs and test discovery before confirming adaptation.'}));
  outputs.set('.ai/registry.json',JSON.stringify({schemaVersion:1,templateVersion:version,instructionSources,assets,routes,clients,modules,...(c.workspace?{workspaceRepos:c.workspace.repos}:{}),capabilities,skills:kiroManifest.skills.map(s=>({name:s.name,source:`.ai/skills/${s.name}/SKILL.md`,invocation:'explicit'})),prompts:promptManifest.skills.map(s=>({name:s.name,source:`.ai/prompts/${s.name}/SKILL.md`,invocation:'model-triggered'}))},null,2)+'\n');
  outputs.set('.ai/provenance.json',JSON.stringify({template:'project-ai-scaffold',version,source:'Project-specific rules abstracted into a generic template; no upstream skills bundled',files:Object.fromEntries([...outputs].map(([name,body]) => [name,createHash('sha256').update(body).digest('hex')]))},null,2)+'\n');
  // Generated artefacts carry no user knowledge, so they may be refreshed in place.
  const regenerable = p => /^(?:\.claude|\.agents)\/skills\/[^/]+\/SKILL\.md$/.test(p) || /^\.claude\/commands\/kiro\/[^/]+\.md$/.test(p) || p === '.kiro/README.md' || p === '.kiro/specs/.gitkeep' || p === '.ai/provenance.json';
  // Upgrading an already-generated project is a three-way question: did the project touch the file since
  // generation, and did the template? The recorded baseline is the common ancestor. A derived index is
  // regenerated because a stale one fails `check`; tool code is template-owned, and a local patch is kept
  // as evidence under .ai/upgrade/conflicts/ rather than left in place as a broken mixed toolchain.
  const INDEX = /^\.ai\/(?:registry|capability-catalog)\.json$|^\.ai\/README\.md$/;
  const TOOL = /^\.ai\/(?:tools|hooks|skills|prompts|ci)\//;
  // The project configuration is migrated forward, never regenerated: a field a current gate needs is added,
  // and every recorded decision, command and module survives.
  const MIGRATE = /^\.ai\/project\.json$/;
  const sha = b => createHash('sha256').update(b).digest('hex');
  const baseline = upgrade ? (() => {
    const recorded = path.join(target,'.ai/provenance.json');
    if (!fs.existsSync(recorded)) fail('Upgrade requires the baseline recorded in .ai/provenance.json; run a normal initialization instead');
    // `from` records where this project was first upgraded from, and is carried forward: otherwise a second
    // upgrade would rewrite provenance with "4.16.0 -> 4.16.0" and never settle.
    const data = parseJson(fs.readFileSync(recorded,'utf8'));
    if (!data || typeof data.files!=='object' || !data.files) fail('Upgrade requires the baseline recorded in .ai/provenance.json; its file map is missing');
    return { version: typeof data.version==='string'?data.version:null, origin: typeof data.upgrade?.from==='string'?data.upgrade.from:(typeof data.version==='string'?data.version:null), files: data.files };
  })() : null;
  const conflicts = [];
  // Provenance is rebuilt from the outcome, so it is decided after every other file.
  const planInputs = upgrade ? [...outputs].filter(([name]) => name !== '.ai/provenance.json') : [...outputs];
  const plan = planInputs.map(([name,pure]) => {
    const dest = safePath(target,name);
    let body = mergedBodies.get(name) ?? pure;
    // The project's own configuration is migrated forward rather than regenerated: its recorded decisions
    // are facts this tool has no right to replace.
    if (upgrade && name === '.ai/project.json' && fs.existsSync(dest)) body = JSON.stringify(migrateConfig(parseJson(fs.readFileSync(dest,'utf8'))),null,2)+'\n';
    let state = 'create';
    if (fs.existsSync(dest)) {
      const isFile = fs.statSync(dest).isFile();
      const current = isFile ? fs.readFileSync(dest,'utf8') : null;
      // Baseline mode compares the pure template body; generation compares what would actually be written.
      if (check) state = current === pure ? 'unchanged' : 'conflict';
      else if (current === body) state = 'unchanged';
      else if (mergedBodies.has(name)) state = 'update';
      else if (regenerable(name)) state = 'update';
      else if (!upgrade) state = 'skip';
      else {
        const base = baseline.files[name];
        if (base === undefined) {
          if (MIGRATE.test(name)) state = 'upgrade';
          else { state = 'keep'; conflicts.push({ name, reason: 'exists but the recorded baseline never generated it' }); }
        }
        else if (sha(current) === base) state = 'upgrade';
        else if (INDEX.test(name) || MIGRATE.test(name)) state = 'upgrade';
        else if (TOOL.test(name)) state = 'upgrade';
        else { state = 'keep'; conflicts.push({ name, reason: 'modified since the recorded baseline' }); }
      }
    }
    return {name,body,pure,dest,state};
  });
  const backedUp = [];
  if (upgrade) {
    // What was written gets its new hash; what was kept keeps the hash recorded for it, so `check` still
    // reports it as differing from the generated baseline; a file the baseline never generated is not claimed.
    const files = {};
    for (const p of plan) {
      if (p.state === 'keep') { if (baseline.files[p.name] !== undefined) files[p.name] = baseline.files[p.name]; continue; }
      files[p.name] = sha(p.body);
    }
    const body = JSON.stringify({ template:'project-ai-scaffold', version, source:'Project-specific rules abstracted into a generic template; no upstream skills bundled',
      upgrade:{ from:baseline.origin, to:version, kept:plan.filter(p=>p.state==='keep').map(p=>p.name) }, files },null,2)+'\n';
    const dest = safePath(target,'.ai/provenance.json');
    const current = fs.existsSync(dest) ? fs.readFileSync(dest,'utf8') : null;
    plan.push({ name:'.ai/provenance.json', body, pure:body, dest, state: current===null?'create':current===body?'unchanged':'update' });
  }
  const skipped = plan.filter(p => p.state === 'skip').map(p => p.name);
  if (check) {
    if (plan.some(p => p.state !== 'unchanged')) fail(`Baseline consistency check failed: ${plan.filter(p => p.state !== 'unchanged').map(p => p.name).join(', ')}`);
  } else if (write) {
    // Validate existing parent types before any mutation.
    for (const p of plan) {
      let parent = path.dirname(p.dest);
      while (parent !== target) {
        if (fs.existsSync(parent) && !fs.statSync(parent).isDirectory()) fail(`Parent path is not a directory: ${parent}`);
        parent = path.dirname(parent);
      }
    }
    if(c.git.initialize&&!repository(target)) {
      if(git(target,['rev-parse','--show-toplevel'],true))fail('Refusing nested Git initialization inside a parent repository');
      git(target,['init','-q']);
    }
    for (const p of plan.filter(p => p.state === 'create' || p.state === 'update' || p.state === 'upgrade')) {
      safePath(target,p.name);
      fs.mkdirSync(path.dirname(p.dest),{recursive:true});
      if (p.state === 'create') fs.writeFileSync(p.dest,p.body,{flag:'wx'});
      else {
        // An upgrade that discards a local edit copies it out first. Nothing is lost; the state is not left mixed.
        if (p.state === 'upgrade') {
          const current = fs.readFileSync(p.dest);
          if (sha(current) !== baseline.files[p.name]) {
            const kept = safePath(target,`.ai/upgrade/conflicts/${p.name}`);
            fs.mkdirSync(path.dirname(kept),{recursive:true});
            fs.writeFileSync(kept,current);
            backedUp.push(p.name);
          }
        }
        fs.writeFileSync(p.dest,p.body);
      }
    }
    if(c.workspace?.distribute==='snapshot')syncEntrypoints(target,{write:true,bundle:true});
  }
  const result=plan.map(({name,body,state}) => ({name,body,state}));
  result.mode=c.mode;result.directoryPlan=directories;result.skipped=skipped;
  if(upgrade)result.upgrade={from:baseline.origin,to:version,kept:plan.filter(p=>p.state==='keep').map(p=>p.name),replaced:plan.filter(p=>p.state==='upgrade').map(p=>p.name),backedUp,conflicts};
  if(write)result.validation=checkAssets(target);
  return result;
}
export const INIT_USAGE = `Usage: ai-dev-guardrails init --config <path> --target <existing-directory> [--write | --check] [--upgrade] [--json]

Options:
  --config <path>   Local config path or bundled example name
  --target <dir>    Existing target directory
  --write           Write generated files, then run the read-only self-check
  --check           Compare the generated baseline only
  --upgrade         Upgrade a previously generated project
  --json            Print a machine-readable JSON result instead of human output

Bundled examples: existing.example.json, project.example.json, cloud.example.json, workspace.example.json`;

const BUNDLED_EXAMPLES = new Set(['existing.example.json', 'project.example.json', 'cloud.example.json', 'workspace.example.json']);

export function runInitCli(argv = process.argv.slice(2)) {
  const wantsJson = argv.includes('--json');
  try {
    if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) {
      console.log(INIT_USAGE);
      return 0;
    }
    if (argv.length === 1 && (argv[0] === '--version' || argv[0] === '-v')) {
      console.log(version);
      return 0;
    }
    const args = [...argv], opts = {};
    while (args.length) {
      const arg = args.shift();
      if (arg === '--write' || arg === '--check' || arg === '--upgrade' || arg === '--json') opts[arg.slice(2)] = true;
      else if (arg === '--config' || arg === '--target') {
        const value = args.shift(); if (!value || value.startsWith('--')) fail(`Missing argument: ${arg}`); opts[arg.slice(2)] = value;
      } else fail(`Unknown argument: ${arg}`);
    }
    if (!opts.config || !opts.target) fail(INIT_USAGE);
    if (!fs.existsSync(opts.config) && BUNDLED_EXAMPLES.has(opts.config)) {
      const bundled = path.join(base, opts.config);
      if (fs.existsSync(bundled)) opts.config = bundled;
    }
    opts.config = parseJson(fs.readFileSync(opts.config,'utf8'));
    const plan = initialize(opts);
    if (opts.json) {
      const toolReport = opts.write ? probeTools(opts.target) : undefined;
      const validationOk = plan.validation ? plan.validation.ok !== false : true;
      const payload = {
        schemaVersion: 1,
        tool: 'ai-dev-guardrails',
        version,
        command: 'init',
        ok: validationOk,
        action: opts.write ? 'write' : opts.check ? 'check' : 'preview',
        upgradeRequested: !!opts.upgrade,
        mode: plan.mode,
        target: path.resolve(opts.target),
        files: plan.map((p) => ({ path: p.name, state: p.state })),
        errors: [],
        skipped: plan.skipped ?? [],
      };
      if (plan.directoryPlan) payload.directories = plan.directoryPlan;
      if (plan.upgrade) payload.upgradeReport = plan.upgrade;
      if (plan.validation) payload.validation = plan.validation;
      if (toolReport) payload.tooling = toolReport;
      console.log(JSON.stringify(payload, null, 2));
      return validationOk ? 0 : 1;
    }
    for (const p of plan) {
      console.log(`${p.state}: ${p.name}`);
      if (!opts.write && !opts.check && (p.state === 'create' || p.state === 'update')) console.log(p.body);
    }
    if (plan.skipped?.length) console.log(`Left untouched (${plan.skipped.length}): ${plan.skipped.join(', ')}`);
    if (plan.upgrade) {
      console.log(`Upgrade ${plan.upgrade.from ?? '(unrecorded)'} -> ${plan.upgrade.to}: ${plan.upgrade.replaced.length} replaced, ${plan.upgrade.kept.length} kept, ${plan.upgrade.backedUp.length} local edit(s) preserved under .ai/upgrade/conflicts/`);
      for (const c of plan.upgrade.conflicts) console.log(`  kept: ${c.name} — ${c.reason}`);
    }
    let exitCode = 0;
    if(opts.write){
      console.log(JSON.stringify({selfCheck:plan.validation},null,2));
      const report=probeTools(opts.target);
      if(report){
        console.log('\nTool prerequisites (nothing is installed by generation):');
        for(const line of toolingLines(report))console.log(line);
        if(report.missingRequired.length)console.log('\nInstall the missing required tools before running any suite; a layer whose tool is absent is pending, never passed.');
      }
      if(!plan.validation.ok)exitCode=1;
    }
    console.log(opts.write ? 'Files generated; inspect self-check and pending adoption before readiness. No Hooks/CI/commit/push enabled.' : opts.check ? 'Baseline consistency check passed (not a business compliance check).' : 'Preview only; nothing written, including Git and project directories.');
    return exitCode;
  } catch (e) {
    if (wantsJson) {
      console.log(JSON.stringify({ schemaVersion: 1, tool: 'ai-dev-guardrails', version, command: 'init', ok: false, errors: [e.message] }, null, 2));
    } else {
      console.error(e.message);
    }
    return 1;
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) process.exitCode = runInitCli(process.argv.slice(2));
