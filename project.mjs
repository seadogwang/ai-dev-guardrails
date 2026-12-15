import fs from 'node:fs';
import path from 'node:path';

// Pinned local, repository-declared defaults, not a claim about latest/support versions.
export const JAVA_DEFAULTS={javaVersion:'21',springBootVersion:'3.4.1',springCloudVersion:'2024.0.0',buildTool:'maven',mavenVersion:'3.9.6',database:'postgresql',databaseVersion:'16',persistence:'mybatis',mybatisStarterVersion:'3.0.4'};
export const KIRO_SKILLS=['kiro-spec-design','kiro-spec-impl','kiro-spec-init','kiro-spec-requirements','kiro-spec-status','kiro-spec-tasks','kiro-steering','kiro-steering-custom','kiro-validate-design','kiro-validate-gap'];
const text=s=>typeof s==='string'&&s.trim()&&!/[\r\n\0]/.test(s);
const fail=message=>{throw Error(message);};
const allowed=['schemaVersion','name','language','repositoryMode','modules','stack','commands','profiles','clients','decisions','sources','workflow','capabilities','mode','projectType','implementationLanguage','java','basePackage','features','services','git','taskManagement','workspace','codeContractPrefixes','javaQuality'];
export function normalizeProject(input) {
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Configuration must be an object');
  for(const key of Object.keys(input))if(!allowed.includes(key))fail(`Unknown configuration field: ${key}`);
  if(![1,2].includes(input.schemaVersion))fail('Invalid schemaVersion');
  const legacy=input.schemaVersion===1;
  const mode=input.mode??(legacy?'existing':null);
  if(!['existing','new'].includes(mode))fail('Choose mode: existing or new');
  if(input.workflow && input.workflow!=='kiro' && !(legacy&&['basic','spec'].includes(input.workflow)))fail('Only the validated Kiro development workflow is supported');
  const c={...input,schemaVersion:2,mode,workflow:'kiro',language:input.language??'简体中文',repositoryMode:input.repositoryMode??'single',clients:input.clients??['agents','claude'],commands:input.commands??[],sources:input.sources??[],decisions:input.decisions??[],capabilities:input.capabilities??[]};
  c.git={required:true,initialize:false,...input.git};
  if(Object.keys(c.git).some(k=>!['required','initialize','commitMessage'].includes(k))||c.git.required!==true||typeof c.git.initialize!=='boolean')fail('Git is mandatory; git accepts required=true, initialize and commitMessage');
  if(c.git.commitMessage!==undefined&&!['pending','confirmed','disabled'].includes(c.git.commitMessage))fail('Invalid git.commitMessage status');
  if(mode==='existing'&&c.git.initialize)fail('Existing-project analysis must not initialize or replace Git repositories');
  c.taskManagement=input.taskManagement??{provider:'git',decision:'default Git fallback; confirm Jira during intake'};
  if(!['git','jira'].includes(c.taskManagement.provider))fail('Task management must use Git or Jira, with Git always required');
  if(Object.keys(c.taskManagement).some(k=>!['provider','decision','jira'].includes(k)))fail('Unknown task management field');
  if(c.taskManagement.provider==='jira') {
    const j=c.taskManagement.jira;
    if(!j||!text(j.baseUrl)||!text(j.projectKey))fail('Jira needs user-supplied baseUrl and projectKey; do not copy a reference project');
    if(Object.keys(j).some(k=>!['baseUrl','projectKey','authEnv','connector','transitions'].includes(k)))fail('Jira configuration must contain references, not credentials');
    const u=new URL(j.baseUrl);
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)fail('Jira URL must be HTTPS without credentials/query/fragment');
    if(j.authEnv && (!Array.isArray(j.authEnv)||j.authEnv.some(k=>!/^[_A-Z][_A-Z0-9]*$/.test(k))))fail('Jira authEnv contains variable names only');
  }
  if(input.codeContractPrefixes!==undefined) {
    if(!Array.isArray(input.codeContractPrefixes)||input.codeContractPrefixes.some(p=>!text(p)||!/\/$/.test(p)||p.split('/').includes('..')))fail('codeContractPrefixes must be directory prefixes ending with /');
    c.codeContractPrefixes=input.codeContractPrefixes;
  }
  if(input.workspace!==undefined) {
    const w=input.workspace;
    if(!w||typeof w!=='object'||Array.isArray(w))fail('workspace must be an object');
    if(Object.keys(w).some(k=>!['repos','distribute'].includes(k)))fail('Unknown workspace field');
    if(w.distribute!==undefined&&!['pointer','snapshot'].includes(w.distribute))fail('workspace.distribute must be pointer or snapshot');
    if(!Array.isArray(w.repos)||!w.repos.length)fail('workspace.repos must be a non-empty array');
    c.workspace={...(w.distribute?{distribute:w.distribute}:{}),repos:w.repos.map(r=>{
      if(!r||typeof r!=='object'||Array.isArray(r))fail('Each workspace repository must be an object');
      if(Object.keys(r).some(k=>!['path','role','remote','branch'].includes(k)))fail('Unknown workspace repository field');
      if(!text(r.path)||r.path==='.'||path.isAbsolute(r.path)||/^[A-Za-z]:/.test(r.path)||r.path.includes('\\')||r.path.split('/').includes('..'))fail('Repository path must be a relative directory inside the workspace');
      if(!/^[A-Za-z0-9._/-]+$/.test(r.path))fail('Repository path contains unsupported characters');
      if(!text(r.role))fail('Each workspace repository needs a role');
      for(const k of ['remote','branch'])if(r[k]!==undefined&&!text(r[k]))fail(`Repository ${k} must be non-empty text`);
      return {path:r.path,role:r.role,...(r.remote?{remote:r.remote}:{}),...(r.branch?{branch:r.branch}:{})};
    })};
    if(new Set(c.workspace.repos.map(r=>r.path)).size!==c.workspace.repos.length)fail('Duplicate workspace repository path');
    c.repositoryMode='multi-repo';
  }
  if(mode==='existing') {
    c.modules=input.modules??(c.workspace?c.workspace.repos.map(r=>({path:r.path,role:r.role})):[{path:'.',role:'Existing project; inspect actual directory ownership'}]);
    c.stack=input.stack??[];c.profiles=input.profiles??['backend'];
    c.implementationLanguage=input.implementationLanguage??(/java|spring/i.test(c.stack.join(' '))?'java':'observed');
    c.projectType=input.projectType??'observed';
    c.java=input.java??null;
  } else {
    if((input.implementationLanguage??'java')!=='java')fail('New-project standards currently support Java only; other language starters are deferred');
    c.implementationLanguage='java';c.projectType=input.projectType??'spring-boot';
    if(c.repositoryMode==='multi-repo'&&!c.workspace)fail('A multi-repository project must declare workspace.repos with each repository path and role');
    if(!['spring-boot','spring-cloud'].includes(c.projectType))fail('New Java project must select spring-boot or spring-cloud');
    if(input.java&&Object.keys(input.java).some(k=>!Object.hasOwn(JAVA_DEFAULTS,k)))fail('Unknown Java baseline override');
    c.java={...JAVA_DEFAULTS,...input.java};
    if(Object.values(c.java).some(v=>!text(v)))fail('Java baseline values must be nonempty strings');
    c.basePackage=input.basePackage??'com.example.application';
    if(!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(c.basePackage))fail('Invalid Java basePackage');
    c.features=input.features??['sample'];
    if(!Array.isArray(c.features)||!c.features.length||new Set(c.features).size!==c.features.length||c.features.some(x=>! /^[a-z][a-z0-9_]*$/.test(x)))fail('features must contain unique lower-case Java package names');
    if(c.projectType==='spring-cloud') {
      if(!input.repositoryMode)c.repositoryMode='monorepo';
      if(!Array.isArray(input.services)||!input.services.length)fail('Spring Cloud requires user-supplied service boundaries, responsibilities, dependencies and dataOwnership');
      c.services=input.services.map(s=>{
        if(!s||!text(s.name)||! /^[a-z][a-z0-9-]*$/.test(s.name)||!text(s.role)||!text(s.dataOwnership)||!Array.isArray(s.dependencies)||s.dependencies.some(d=>!text(d)))fail('Each Spring Cloud service needs name, role, dependencies and dataOwnership');
        if(Object.keys(s).some(k=>!['name','path','role','dataOwnership','dependencies'].includes(k)))fail('Unknown service design field');
        return {...s,path:s.path??`services/${s.name}`};
      });
      if(new Set(c.services.map(s=>s.name)).size!==c.services.length||new Set(c.services.map(s=>s.path)).size!==c.services.length)fail('Service names and paths must be unique');
      for(const s of c.services)if(s.dependencies.some(d=>d===s.name||!c.services.some(other=>other.name===d)))fail('Service dependencies must name another declared service; do not invent services');
      c.modules=c.services.map(s=>({path:s.path,role:s.role}));
    } else {c.services=[];c.modules=input.modules??(c.workspace?c.workspace.repos.map(r=>({path:r.path,role:r.role})):[{path:'.',role:'Spring Boot monolith; organize business modules by feature'}]);}
    c.profiles=input.profiles??['backend'];
    c.stack=input.stack??[`Java ${c.java.javaVersion}; Spring Boot ${c.java.springBootVersion}; Maven ${c.java.mavenVersion}`,`Database suggestion: ${c.java.database} ${c.java.databaseVersion}; persistence suggestion: ${c.java.persistence}`,...(c.projectType==='spring-cloud'?[`Spring Cloud ${c.java.springCloudVersion}; service design supplied by user`]:[])];
  }
  return c;
}

export function projectDirectories(c) {
  if(c.mode!=='new')return [];
  const dirs=['docs/requirements','docs/design','docs/testing','docs/operations'];
  const roots=c.projectType==='spring-cloud'?c.services.map(s=>s.path):c.modules.map(m=>m.path);
  const pkg=c.basePackage.replaceAll('.','/');
  for(const root of roots) {
    const at=p=>root==='.'?p:`${root}/${p}`;
    dirs.push(at('src/main/resources/db/migration'),at(`src/test/java/${pkg}`),at('src/test/resources'));
    dirs.push(at(`src/main/java/${pkg}/shared/config`),at(`src/main/java/${pkg}/shared/error`),at(`src/main/java/${pkg}/shared/security`));
    for(const feature of c.features)for(const layer of ['api','application','domain','infrastructure'])dirs.push(at(`src/main/java/${pkg}/modules/${feature}/${layer}`));
  }
  return [...new Set(dirs)].sort();
}

export function assertNewTarget(c,target) {
  if(c.mode!=='new')return;
  for(const p of ['pom.xml','build.gradle','build.gradle.kts','package.json'])if(fs.existsSync(`${target}/${p}`))fail('Target already has a build manifest; analyze it as an existing project');
}
