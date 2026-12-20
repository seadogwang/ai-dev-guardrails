import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { version } from "./catalog.mjs";

const cli = fileURLToPath(new URL("./bin/ai-dev-guardrails.mjs", import.meta.url));
const init = fileURLToPath(new URL("./init.mjs", import.meta.url));
const pkg = JSON.parse(fs.readFileSync(fileURLToPath(new URL("./package.json", import.meta.url)), "utf8"));

function run(args, cwd) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
}

test("npm CLI exposes the package version and init usage", () => {
  const versionResult = run(["--version"]);
  assert.equal(versionResult.status, 0);
  assert.equal(versionResult.stdout.trim(), version);
  assert.equal(pkg.version, version);
  assert.equal(pkg.private, true);
  assert.equal(pkg.bin["ai-dev-guardrails"], "./bin/ai-dev-guardrails.mjs");

  const help = run(["--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: ai-dev-guardrails init --config/);
  assert.match(help.stdout, /Bundled examples: existing\.example\.json, project\.example\.json/);
  assert.doesNotMatch(help.stdout, /\bnpx\b/);
  assert.match(help.stdout, /node bin\/ai-dev-guardrails\.mjs init/);

  const initHelp = run(["init", "--help"]);
  assert.equal(initHelp.status, 0);
  assert.equal(initHelp.stdout, help.stdout);
});

test("direct init.mjs help remains available", () => {
  const result = spawnSync(process.execPath, [init, "--help"], { encoding: "utf8", windowsHide: true });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: ai-dev-guardrails init --config/);
});

test("unknown commands and missing init arguments fail with guidance", () => {
  const unknown = run(["unknown"]);
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /Unknown command: unknown/);

  const missing = run(["init"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Usage: ai-dev-guardrails init --config/);
});

test("init resolves a bundled example config from another working directory", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guardrails-cli-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const work = path.join(root, "work");
  const target = path.join(root, "target");
  fs.mkdirSync(work);
  fs.mkdirSync(target);

  const result = run(
    ["init", "--config", "project.example.json", "--target", target],
    work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Preview only; nothing written/);
  assert.deepEqual(fs.readdirSync(work), []);
  assert.deepEqual(fs.readdirSync(target), []);
});
