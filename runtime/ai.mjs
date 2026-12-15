#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from './lib.mjs';
import { check } from './check.mjs';
import { scan } from './scan.mjs';
import { verify } from './verify.mjs';
import { sync, snapshotStatus } from './sync.mjs';
import { gate } from './gate.mjs';
import { ship } from './ship.mjs';
import { adoptCi } from './ci.mjs';
import { probeTools } from './tooling.mjs';
import { reviewWorkspace } from './repository-review.mjs';
import { reviewFields } from './field-review.mjs';
import { reviewContracts } from './contract-review.mjs';
import { readJson } from './lib.mjs';

const policyRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const standalone=path.basename(policyRoot)==='shared'&&path.basename(path.dirname(policyRoot))==='.ai';
const root=path.resolve(policyRoot,standalone?'../..':'..');
try {
  const [command,...rawArgs]=process.argv.slice(2);
  const args=rawArgs.filter(a=>a!=='--quiet'),quiet=args.length!==rawArgs.length;
  let result;
  if(standalone) {
    const snapshot=snapshotStatus(root);
    if(command==='check') {
      if(args.length)throw Error('Snapshot check accepts no options');
      result=snapshot;
    } else if(command==='gate'&&args.shift()==='ci') {
      const options=parseArgs(args,[],['--base','--head']);
      result=snapshot.ok
        ? gate(root,'ci',{base:options.base??process.env.AI_GATE_BASE,head:options.head??process.env.AI_GATE_HEAD,policyDir:'.ai/shared'})
        : snapshot;
    } else {
      throw Error('Standalone snapshot supports check and gate ci. Run workspace-wide commands from the workspace.');
    }
  } else switch(command) {
    case 'check': result=check(root,parseArgs(args,['--ready']));break;
    case 'review': result=reviewWorkspace(root,parseArgs(args,['--nightly'],['--previous']));break;
    case 'fields': {
      const options=parseArgs(args,['--run']);
      const declared=readJson(root,'.ai/registry.json').workspaceRepos??[];
      const targets=[...new Set(['.',...declared.map(item=>item.path)])];
      result=reviewFields(root,targets,{executeSuite:!!options.run});break;
    }
    case 'contracts': {
      const options=parseArgs(args,['--run']);
      const declared=readJson(root,'.ai/registry.json').workspaceRepos??[];
      const targets=[...new Set(['.',...declared.map(item=>item.path)])];
      result=reviewContracts(root,targets,{executeSuite:!!options.run});break;
    }
    case 'scan': result=scan(root,parseArgs(args,['--staged','--all','--strict'],['--base','--commit','--repo']));break;
    case 'verify': result=verify(root,parseArgs(args,['--run','--inventory'],['--suite','--repo']));break;
    case 'sync': result=sync(root,parseArgs(args,['--write','--bundle']));break;
    case 'doctor': {
      if(args.length)throw Error('doctor accepts no options');
      const base=check(root),toolsReport=probeTools(root);
      // A missing tool is an environment gap, not a repository defect, so it never flips `ok`. It is still
      // reported as pending, because the layer that needs it cannot produce the evidence it would claim.
      if(toolsReport?.missingRequired.length)base.pending.push(...toolsReport.missingRequired.map(id=>`Tool ${id}: required by the declared stack but not available on this machine`));
      result={...base,hooks:gate(root,'status'),tools:toolsReport,clientLoading:'unverified',ci:'unverified',branchProtection:'unverified'};break;
    }
    case 'ship': result=ship(root,parseArgs(args,[],['--base','--verify','--head']));break;
    case 'ci': {
      const options=parseArgs(args,['--write'],['--platform']);
      result=adoptCi(root,{platform:options.platform,write:!!options.write});break;
    }
    case 'gate': {
      const action=args.shift(),file=action==='commit-msg'?args.shift():undefined,options=parseArgs(args,['--write'],['--repo','--base','--head','--remote']);
      // A CI job names its revisions through AI_GATE_BASE / AI_GATE_HEAD; explicit options win.
      if(action==='ci') { options.base=options.base??process.env.AI_GATE_BASE; options.head=options.head??process.env.AI_GATE_HEAD; }
      result=gate(root,action,{...options,remoteName:options.remote,input:action==='pre-push'?fs.readFileSync(0,'utf8'):'',message:file});break;
    }
    default: throw Error('Usage: ai.mjs check [--ready] | review [--nightly] | fields [--run] | contracts [--run] | scan --staged|--all|--base REF|--commit SHA [--strict] [--repo DIR] | verify [--run [--suite ID] [--repo DIR] [--inventory]] | sync [--write] [--bundle] | doctor | ship [--base REF] | ship --verify FILE [--head SHA] | ci --platform gitlab|github [--write] | gate status|install|uninstall [--write] | gate pre-commit [--repo DIR] | gate pre-push [--repo DIR] [--remote NAME] | gate commit-msg [--repo DIR] <message-file> | gate ci --base REF [--head SHA] [--repo DIR] | gate migrations --staged | --base REF [--head SHA] [--repo DIR]');
  }
  if(!result.ok)process.exitCode=1;
  // --quiet keeps successful hook runs silent; failures still print the full report.
  if(!(quiet&&result.ok))console.log(JSON.stringify(result,null,2));
} catch(e) { console.error(e.message);process.exitCode=2; }
