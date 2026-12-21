import fs from 'node:fs';
import path from 'node:path';
import { safe } from './lib.mjs';

const TARGETS={ gitlab:'.gitlab-ci.yml', github:'.github/workflows/ai-gate.yml' };

// The server-side gate ships as an inactive template under .ai/ci, so that generating a project
// never switches on a pipeline. Adopting it is an explicit write, exactly like installing a hook.
export function adoptCi(root,{ platform, write=false }={}) {
  const target=TARGETS[platform];
  if(!target)throw Error('Unknown platform: choose gitlab or github');
  const source=safe(root,`.ai/ci/${platform}.yml`,'file'),dest=safe(root,target);
  if(fs.existsSync(dest))throw Error(`${target} already exists; merge the gate job into it by hand instead of overwriting it`);
  if(write) {
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,fs.readFileSync(source),{flag:'wx'});
  }
  return { ok:true, mode:write?'write':'preview', platform, path:target, ...(write?{}:{content:fs.readFileSync(source,'utf8')}),
    notice:write?'The pipeline file was written. Nothing is enforced until the host requires this job to pass before merging.':'Preview only; use --write to create the pipeline file.' };
}
