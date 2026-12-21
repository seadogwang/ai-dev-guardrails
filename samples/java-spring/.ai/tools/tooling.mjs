import { spawnSync } from 'node:child_process';
import { readJson } from './lib.mjs';
import { resolveExecutable, launcherFor } from './verify.mjs';

const PROBE_TIMEOUT = 15000;
// A version probe prints a handful of bytes. The ban on capturing output applies to test runs, whose
// failure output can be enormous and may contain credentials; it does not apply here.
const MAX_OUTPUT = 32 * 1024;
const SAFE_ARG = /[\r\n\0]/;

function describe(r) {
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean)[0] ?? '';
  return text.slice(0, 80);
}

// Probe one declared tool. Returns started|missing|unprobeable; the caller decides what the exit code means,
// because some tools signal "usage" rather than success when invoked without arguments.
function spawnOnce(resolved, launcher, args) {
  const options = { timeout: PROBE_TIMEOUT, windowsHide: true, encoding: 'utf8', maxBuffer: MAX_OUTPUT, stdio: ['ignore', 'pipe', 'pipe'] };
  let r;
  try {
    r = launcher === 'batch'
      ? spawnSync(`"${resolved}" ${args.map(a => `"${a}"`).join(' ')}`.trim(), { ...options, shell: true })
      : spawnSync(resolved, args, { ...options, shell: false });
  } catch (e) {
    return { status: 'unprobeable', resolved, exitCode: null, detail: e.message };
  }
  if (r.error) return { status: 'unprobeable', resolved, exitCode: null, detail: r.error.message };
  return { status: 'started', resolved, exitCode: r.status, detail: describe(r) };
}

function run(command, args) {
  const resolved = resolveExecutable(command);
  const launcher = launcherFor(resolved);
  if (launcher === 'missing') return { status: 'missing', resolved: null, exitCode: null, detail: null };
  if (launcher === 'batch' && process.platform !== 'win32') return { status: 'unprobeable', resolved, exitCode: null, detail: `Batch wrapper cannot run on ${process.platform}` };
  if (args.some(a => SAFE_ARG.test(a))) return { status: 'unprobeable', resolved, exitCode: null, detail: 'Probe argument contains a newline or NUL' };
  const first = spawnOnce(resolved, launcher, args);
  // A console-script wrapper can fail its first cold start on Windows. Reporting a working tool as broken
  // sends someone to install what they already have, so retry once; a genuinely broken tool only costs
  // one extra timeout, and `missing` never reaches this path.
  return first.status === 'unprobeable' ? spawnOnce(resolved, launcher, args) : first;
}

/**
 * Probe the tool manifest generated at `.ai/tooling.json`.
 *
 * A tool is reported `available` only when its probe starts and exits with a declared code. A resolved
 * path that cannot run, or that exits unexpectedly, is `unprobeable` rather than assumed working.
 * Nothing is installed and nothing is escalated: this reports the environment, it does not change it.
 */
export function probeTools(root) {
  let config;
  try { config = readJson(root, '.ai/tooling.json'); } catch { return null; }
  if (!config || config.schemaVersion !== 1 || !Array.isArray(config.tools) || !config.tools.length) return null;
  const tools = [];
  for (const tool of config.tools) {
    if (!tool || typeof tool.id !== 'string' || !tool.id || !Array.isArray(tool.probe) || !tool.probe.length) continue;
    if (tool.probe.some(p => typeof p !== 'string' || !p)) continue;
    const okExit = Array.isArray(tool.okExit) ? tool.okExit : [0];
    const r = run(tool.probe[0], tool.probe.slice(1));
    const status = r.status !== 'started'
      ? r.status
      : okExit.includes(r.exitCode) ? 'available' : 'unprobeable';
    tools.push({
      id: tool.id,
      layer: typeof tool.layer === 'string' ? tool.layer : null,
      required: tool.required === true,
      status,
      version: status === 'available' ? r.detail : null,
      resolved: r.resolved,
      exitCode: r.exitCode,
      detail: r.detail,
      install: typeof tool.install === 'string' ? tool.install : null,
      neededFor: typeof tool.neededFor === 'string' ? tool.neededFor : null
    });
  }
  if (!tools.length) return null;
  // Required means the declared stack needs it; optional means it is needed only when that layer is used.
  const missingRequired = tools.filter(t => t.required && t.status !== 'available');
  return {
    ok: missingRequired.length === 0,
    tools,
    missingRequired: missingRequired.map(t => t.id),
    missingOptional: tools.filter(t => !t.required && t.status === 'missing').map(t => t.id),
    notice: 'Nothing was installed. A missing required tool blocks the layer that needs it, not repository readiness.'
  };
}

/** One-line-per-tool prompt used by `init` and `doctor`, so the install hint is never buried in JSON. */
export function toolingLines(report) {
  if (!report) return ['Tool prerequisites: no .ai/tooling.json was found; nothing could be probed.'];
  const lines = report.tools.map(t => {
    const tag = t.status === 'available' ? 'ok' : t.status;
    const version = t.version ? ` ${t.version}` : '';
    const scope = t.required ? 'required' : 'optional';
    return `  [${tag}] ${t.id} (${scope}, ${t.layer ?? 'unspecified'})${version}`;
  });
  const missing = report.tools.filter(t => t.status !== 'available');
  if (missing.length) {
    lines.push('');
    for (const t of missing) lines.push(`  install ${t.id}: ${t.install ?? 'no documented install step'}`);
    if (report.missingRequired.length) lines.push(`  MISSING AND REQUIRED: ${report.missingRequired.join(', ')} — the layers that need them cannot produce evidence.`);
  }
  return lines;
}