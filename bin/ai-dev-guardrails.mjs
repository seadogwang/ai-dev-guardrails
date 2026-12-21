#!/usr/bin/env node
import { INIT_USAGE, runInitCli } from "../init.mjs";
import { DOCTOR_USAGE, runDoctorCli } from "../doctor.mjs";
import { version } from "../catalog.mjs";

const help = `AI Dev Guardrails ${version}

${INIT_USAGE}

${DOCTOR_USAGE}

Examples:
  node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example
  node bin/ai-dev-guardrails.mjs init --config project.example.json --target D:/work/example --write
`;

const argv = process.argv.slice(2);
if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h") {
  console.log(help);
} else if (argv[0] === "--version" || argv[0] === "-v") {
  console.log(version);
} else if (argv[0] === "init") {
  if (argv.slice(1).some((arg) => arg === "--help" || arg === "-h")) console.log(help);
  else process.exitCode = runInitCli(argv.slice(1));
} else if (argv[0] === "doctor") {
  process.exitCode = runDoctorCli(argv.slice(1));
} else {
  console.error(`Unknown command: ${argv[0]}\n\nRun "ai-dev-guardrails --help" for usage.`);
  process.exitCode = 1;
}
