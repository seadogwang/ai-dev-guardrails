import fs from 'node:fs';
import { readJson,safe,hash,repository } from './lib.mjs';

const skills=['kiro-spec-design','kiro-spec-impl','kiro-spec-init','kiro-spec-requirements','kiro-spec-status','kiro-spec-tasks','kiro-steering','kiro-steering-custom','kiro-validate-design','kiro-validate-gap'];
export function policy(root) {
  const errors=[],pending=[];
  const attempt=(name,fn)=>{try{return fn();}catch(e){errors.push(`${name}: ${e.message}`);return null;}};
  const config=attempt('project policy',()=>readJson(root,'.ai/project.json'));
  const settings=attempt('integrations',()=>readJson(root,'.ai/integrations.json'));
  const registry=attempt('registry',()=>readJson(root,'.ai/registry.json'));
  const manifest=attempt('Kiro manifest',()=>readJson(root,'.ai/kiro-manifest.json'));
  if(config) {
    if(config.workflow!=='kiro')errors.push('Project configuration must select Kiro only');
    if(config.git?.required!==true)errors.push('Project configuration cannot disable Git');
  }
  if(settings) {
    if(settings.workflow?.provider!=='kiro'||settings.workflow?.exclusive!==true)errors.push('Kiro is the sole development workflow');
    if(settings.versionControl?.required!==true||settings.versionControl?.provider!=='git')errors.push('Git must be required');
    if(!repository(root))pending.push('Git is mandatory but target is not its own Git root; choose/initialize the correct repository before readiness');
    if(!['git','jira'].includes(settings.taskManagement?.provider))errors.push('Task provider must be Git or Jira');
    if(settings.taskManagement?.provider==='jira') {
      if(!settings.taskManagement.jira?.baseUrl||!settings.taskManagement.jira?.projectKey)errors.push('Jira configuration incomplete');
      pending.push('Jira selected; actual connection, permissions and authorized operations are unverified');
    }
  }
  if(config?.mode==='new'&&config.implementationLanguage!=='java')errors.push('New projects currently support Java only');
  if(config?.mode==='new'&&config.projectType==='spring-cloud'&&!config.services?.length)errors.push('Spring Cloud service design missing');
  if(registry&&JSON.stringify((registry.skills??[]).map(s=>s.name).sort())!==JSON.stringify(skills))errors.push('Active Kiro skill registry incomplete or includes another workflow');
  if(manifest) {
    if(JSON.stringify((manifest.skills??[]).map(s=>s.name).sort())!==JSON.stringify(skills))errors.push('Validated Kiro source inventory incomplete');
    for(const name of skills)attempt(name,()=>{
      const item=manifest.skills.find(s=>s.name===name);
      const bytes=fs.readFileSync(safe(root,`.ai/skills/${name}/SKILL.md`,'file'));
      if(hash(bytes)!==item.sha256)throw Error('Validated Kiro source changed');
      for(const client of registry?.clients??[]) {
        const dir=client.id==='agents'?'.agents':'.claude';
        const text=fs.readFileSync(safe(root,`${dir}/skills/${name}/SKILL.md`,'file'),'utf8');
        if(!text.includes(`../../../.ai/skills/${name}/SKILL.md`))throw Error('Skill adapter does not reference canonical source');
        if(client.id==='claude'&&!text.includes('disable-model-invocation: true'))throw Error('Explicit invocation policy missing');
      }
    });
  }
  attempt('skill exclusivity',()=>{for(const name of fs.readdirSync(safe(root,'.ai/skills','dir')))if(name.startsWith('openspec-')||['change-delivery','implementation-audit'].includes(name))errors.push(`Alternative development flow present: ${name}`);});
  // Writing prompts are verified the same way as the Kiro skills, with one difference: their client entries must
  // stay triggerable by the model. An entry switched to explicit invocation would silently stop firing.
  const promptManifest=attempt('prompt manifest',()=>readJson(root,'.ai/prompt-manifest.json'));
  if(promptManifest) {
    const names=(promptManifest.skills??[]).map(s=>s.name);
    attempt('prompt inventory',()=>{
      if(!names.length||JSON.stringify([...names].sort())!==JSON.stringify(registry?.prompts?.map(p=>p.name).sort()))throw Error('Prompt manifest and registry disagree');
      for(const p of registry?.prompts??[])if(p.invocation!=='model-triggered')throw Error(`Prompt entry must stay model-triggerable: ${p.name}`);
    });
    // Body and each client entry are checked separately, so one tampered file does not hide the next.
    for(const item of promptManifest.skills??[]) {
      attempt(`prompt ${item.name}`,()=>{
        if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.name))throw Error('Prompt name must be a plain slug');
        if(item.file!==`${item.name}/SKILL.md`)throw Error('Prompt file must sit directly under its own directory');
        const bytes=fs.readFileSync(safe(root,`.ai/prompts/${item.file}`,'file'));
        if(hash(bytes)!==item.sha256)throw Error(`Prompt source changed: ${item.name}`);
        if(!bytes.toString('utf8').split('\n')[1].startsWith('name: '))throw Error('Prompt body is missing its frontmatter');
      });
      for(const client of registry?.clients??[])attempt(`prompt entry ${client.id} ${item.name}`,()=>{
        const dir=client.id==='agents'?'.agents':'.claude';
        const text=fs.readFileSync(safe(root,`${dir}/skills/${item.name}/SKILL.md`,'file'),'utf8');
        if(!text.includes(`../../../.ai/prompts/${item.name}/SKILL.md`))throw Error(`Prompt adapter does not reference canonical source: ${client.id} ${item.name}`);
        if(/^disable-model-invocation:\s*true/m.test(text))throw Error(`Prompt entry must stay model-triggerable: ${client.id} ${item.name}`);
      });
    }
    attempt('prompt exclusivity',()=>{for(const name of fs.readdirSync(safe(root,'.ai/prompts','dir')))if(!names.includes(name))errors.push(`Unregistered prompt: ${name}`);});
  }
  attempt('Kiro metadata',()=>{
    const dir=safe(root,'.kiro/specs','dir');
    for(const item of fs.readdirSync(dir,{withFileTypes:true}))if(item.isDirectory()) {
      const p=`.kiro/specs/${item.name}`;
      let meta;
      try { meta=readJson(root,`${p}/spec.json`); }
      catch(e) {
        if(e.code!=='ENOENT')throw e;
        // A directory without metadata is either a spec that lost its spec.json or not a spec at all.
        // Stage documents prove the former; an unrelated folder (models, notes, scratch data) is the
        // latter, and calling it an error would assert something the tool cannot know.
        const stage=['requirements.md','design.md','tasks.md'].filter(f=>{try{safe(root,`${p}/${f}`,'file');return true}catch{return false}});
        if(stage.length)throw Error(`Spec without spec.json: ${item.name} has ${stage.join(', ')}`);
        pending.push(`.kiro/specs/${item.name} holds no spec.json and no stage document; if it is not a spec, move it out of .kiro/specs, otherwise add the metadata`);
        continue;
      }
      const a=meta.approvals??{};
      for(const phase of ['requirements','design','tasks']) {
        if(typeof a[phase]?.generated!=='boolean'||typeof a[phase]?.approved!=='boolean')throw Error('Stage flags must be booleans');
        if(a[phase].generated)safe(root,`${p}/${phase}.md`,'file');
        if(a[phase].approved&&!a[phase].generated)throw Error('Approval without generated content');
      }
      if(a.design.generated&&!a.requirements.approved)throw Error('Design without approved requirements');
      if(a.tasks.generated&&!a.design.approved)throw Error('Tasks without approved design');
      if(meta.ready_for_implementation&&!['requirements','design','tasks'].every(phase=>a[phase].approved))throw Error('Implementation readiness without stage approval');
      if(a.design.generated&&(a.design.approved||meta.ready_for_implementation)) {
        const designText=fs.readFileSync(safe(root,`${p}/design.md`,'file'),'utf8');
        const hasPendingRow=sectionPattern=>{
          const heading=sectionPattern.exec(designText);
          if(!heading)return { found:false, pendingRows:0 };
          const rest=designText.slice(heading.index);
          const nextSection=rest.slice(heading[0].length).search(/\r?\n##\s+/);
          const block=nextSection===-1?rest:rest.slice(0,heading[0].length+nextSection);
          let pendingRows=0,sawHeader=false;
          for(const line of block.split(/\r?\n/)) {
            if(!/^\s*\|/.test(line)) { if(sawHeader)break; continue; }
            if(/^\s*\|\s*[-: ]+\|/.test(line))continue;
            if(!sawHeader) { sawHeader=true; continue; }
            const cells=line.split('|').map(c=>c.trim()).filter((_,idx,arr)=>idx>0&&idx<arr.length-1);
            if(cells.length>=2 && cells.some(c=>/^(?:待确认|pending)$/i.test(c)))pendingRows++;
          }
          return { found:true, pendingRows };
        };
        const fieldTable=hasPendingRow(/字段\/枚举定级表|字段契约/);
        const fieldExplicitNa=/字段\/枚举定级表[：:\s]*(?:不适用|无新增字段|none|n\/a)|无新增字段[、/与和]?枚举/i.test(designText);
        if(fieldTable.found) {
          if(meta.ready_for_implementation&&fieldTable.pendingRows>0)errors.push(`Spec ${item.name} has ${fieldTable.pendingRows} pending/待确认 row(s) in 字段/枚举定级表 while ready_for_implementation is true`);
        } else if(!fieldExplicitNa&&/\b(?:CREATE\s+TABLE|ALTER\s+TABLE|DTO|Entity)\b|新增字段|新增枚举|枚举值/i.test(designText)) {
          errors.push(`Spec ${item.name} design.md changes fields/enums/schema without a 字段/枚举定级表 or explicit 不适用 declaration`);
        }
        const contractTable=hasPendingRow(/契约影响表/);
        const contractExplicitNa=/契约影响表[：:\s]*(?:不适用|无跨服务契约变更|none|n\/a)/i.test(designText);
        if(contractTable.found) {
          if(meta.ready_for_implementation&&contractTable.pendingRows>0)errors.push(`Spec ${item.name} has ${contractTable.pendingRows} pending/待确认 row(s) in 契约影响表 while ready_for_implementation is true`);
        } else if(!contractExplicitNa&&/@FeignClient|\b(?:OpenFeign|RabbitMQ|Kafka|RocketMQ)\b|跨服务|跨仓/i.test(designText)) {
          errors.push(`Spec ${item.name} design.md touches cross-service contracts without a 契约影响表 or explicit 不适用 declaration`);
        }
      }
    }
  });
  return {ok:errors.length===0,errors,pending,notice:'Structural adoption only; hashes and metadata cannot authenticate human approvals or certify actual client loading.'};
}
