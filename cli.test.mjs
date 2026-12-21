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
  assert.match(help.stdout, /Usage: ai-dev-guardrails doctor \[--json\]/);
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

test("init --json emits a machine-readable preview and writes nothing", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guardrails-cli-json-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const work = path.join(root, "work");
  const target = path.join(root, "target");
  fs.mkdirSync(work);
  fs.mkdirSync(target);

  const result = run(["init", "--config", "project.example.json", "--target", target, "--json"], work);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.tool, "ai-dev-guardrails");
  assert.equal(payload.command, "init");
  assert.equal(payload.ok, true);
  assert.equal(payload.action, "preview");
  assert.ok(Array.isArray(payload.files));
  assert.ok(payload.files.some((file) => file.path === "AGENTS.md" && file.state === "create"));
  assert.deepEqual(fs.readdirSync(work), []);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("init --json --write exposes validation and tool prerequisites", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guardrails-cli-json-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const work = path.join(root, "work");
  const target = path.join(root, "target");
  fs.mkdirSync(work);
  fs.mkdirSync(target);

  const result = run(["init", "--config", "project.example.json", "--target", target, "--write", "--json"], work);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.action, "write");
  assert.equal(payload.ok, true);
  assert.equal(payload.validation.ok, true);
  assert.ok(Array.isArray(payload.tooling.missingRequired));
  assert.equal(fs.existsSync(path.join(target, ".ai", "project.json")), true);
  assert.equal(payload.skipped.length, 0);

  const upgrade = run(["init", "--config", "project.example.json", "--target", target, "--upgrade", "--json"], work);
  assert.equal(upgrade.status, 0, upgrade.stderr);
  const upgradePayload = JSON.parse(upgrade.stdout);
  assert.equal(upgradePayload.upgradeRequested, true);
  assert.equal(typeof upgradePayload.upgradeReport, "object");
  assert.ok(Array.isArray(upgradePayload.upgradeReport.kept));
});

test("init --json reports failures as JSON with a nonzero exit", () => {
  const result = run(["init", "--json"]);
  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.command, "init");
  assert.equal(payload.ok, false);
  assert.match(payload.errors[0], /Usage: ai-dev-guardrails init --config/);
});

test("doctor reports environment details as JSON and supports help", () => {
  const result = run(["doctor", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.schemaVersion, 1);
  assert.equal(payload.command, "doctor");
  assert.equal(payload.ok, true);
  assert.equal(payload.node.ok, true);
  assert.equal(payload.git.available, true);
  assert.equal(payload.bundle.ok, true);
  assert.equal(typeof payload.platform.os, "string");

  const help = run(["doctor", "--help"]);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage: ai-dev-guardrails doctor \[--json\]/);
});

test("doctor reports unknown options as JSON when requested", () => {
  const result = run(["doctor", "--json", "--unknown"]);
  assert.equal(result.status, 1);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, false);
  assert.match(payload.errors[0], /Unknown argument: --unknown/);
});
