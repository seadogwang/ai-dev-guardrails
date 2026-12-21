import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { version } from "./catalog.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));

export const DOCTOR_USAGE = `Usage: ai-dev-guardrails doctor [--json]

Checks the Node.js runtime, Git and bundled generator assets without changing files.`;

function readNodeRequirement() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    return typeof pkg.engines?.node === "string" ? pkg.engines.node : ">=22";
  } catch {
    return ">=22";
  }
}

function checkGit() {
  const result = spawnSync("git", ["--version"], {
    encoding: "utf8",
    timeout: 5000,
    windowsHide: true,
  });
  if (result.error) {
    return { available: false, version: null, detail: result.error.message };
  }
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || `exit code ${result.status}`).trim();
    return { available: false, version: null, detail: detail.slice(0, 300) };
  }
  return {
    available: true,
    version: (result.stdout || "").trim().split(/\r?\n/)[0] || null,
  };
}

function checkBundle() {
  const required = [
    "package.json",
    "init.mjs",
    "catalog.mjs",
    "doctor.mjs",
    "bin/ai-dev-guardrails.mjs",
    "runtime",
    "templates",
    "assets",
    "references",
    "existing.example.json",
    "project.example.json",
    "cloud.example.json",
    "workspace.example.json",
  ];
  const missing = required.filter((file) => !fs.existsSync(path.join(root, file)));
  return { ok: missing.length === 0, missing };
}

export function runDoctorCli(argv = process.argv.slice(2)) {
  const wantsJson = argv.includes("--json");
  try {
    if (argv.length === 1 && (argv[0] === "--help" || argv[0] === "-h")) {
      console.log(DOCTOR_USAGE);
      return 0;
    }
    let json = false;
    for (const arg of argv) {
      if (arg === "--json") json = true;
      else throw new Error(`Unknown argument: ${arg}\n\n${DOCTOR_USAGE}`);
    }

    const nodeVersion = process.versions.node;
    const nodeMajor = Number.parseInt(nodeVersion.split(".")[0], 10);
    const required = readNodeRequirement();
    const minimum = Number.parseInt(required.replace(/^[^0-9]*/, ""), 10);
    const nodeOk = Number.isFinite(nodeMajor) && Number.isFinite(minimum) && nodeMajor >= minimum;
    const git = checkGit();
    const bundle = checkBundle();
    const ok = nodeOk && git.available && bundle.ok;
    const platform = { os: process.platform, arch: process.arch };

    if (json) {
      console.log(
        JSON.stringify(
          {
            schemaVersion: 1,
            tool: "ai-dev-guardrails",
            version,
            command: "doctor",
            ok,
            node: { version: nodeVersion, required, ok: nodeOk },
            git,
            bundle,
            platform,
            errors: [],
          },
          null,
          2,
        ),
      );
    } else {
      console.log(`AI Dev Guardrails ${version} doctor`);
      console.log(`${nodeOk ? "[ok]" : "[fail]"} Node.js ${nodeVersion} (requires ${required})`);
      console.log(`${git.available ? "[ok]" : "[fail]"} Git${git.version ? ` ${git.version}` : ""}${!git.available && git.detail ? `: ${git.detail}` : ""}`);
      console.log(`${bundle.ok ? "[ok]" : "[fail]"} Bundled generator assets${bundle.ok ? "" : ` missing: ${bundle.missing.join(", ")}`}`);
      console.log(ok ? "No blocking environment problems found." : "Environment problems found. Fix the failed checks before initializing.");
    }
    return ok ? 0 : 1;
  } catch (e) {
    if (wantsJson) {
      console.log(
        JSON.stringify(
          {
            schemaVersion: 1,
            tool: "ai-dev-guardrails",
            version,
            command: "doctor",
            ok: false,
            errors: [e.message],
          },
          null,
          2,
        ),
      );
    } else {
      console.error(e.message);
    }
    return 1;
  }
}
