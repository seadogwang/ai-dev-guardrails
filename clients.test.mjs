import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const cursorFile = path.join(root, 'clients/cursor/.cursor/rules/ai-dev-guardrails.mdc');
const copilotFile = path.join(root, 'clients/copilot/.github/copilot-instructions.md');
const sample = path.join(root, 'samples/java-spring');
const canonical = [
  '.ai/README.md',
  '.ai/instructions/core.md',
  '.ai/instructions/workspace.md',
  '.ai/rules/project'
];

test('client recipes exist at their documented entry-point paths', () => {
  assert.equal(fs.existsSync(cursorFile), true);
  assert.equal(fs.existsSync(copilotFile), true);
});

test('client recipes stay thin pointers to canonical guardrail files', () => {
  const cursor = fs.readFileSync(cursorFile, 'utf8');
  const copilot = fs.readFileSync(copilotFile, 'utf8');
  assert.match(cursor, /^---\n[\s\S]*alwaysApply: true[\s\S]*\n---\n/);
  for (const file of canonical) {
    assert.ok(cursor.includes(file), `Cursor recipe must reference ${file}`);
    assert.ok(copilot.includes(file), `Copilot recipe must reference ${file}`);
    assert.equal(fs.existsSync(path.join(sample, file)), true, `sample must contain ${file}`);
  }
  assert.ok(cursor.length < 2000, 'Cursor recipe must remain a thin entry point');
  assert.ok(copilot.length < 2000, 'Copilot recipe must remain a thin entry point');
});

test('client recipe documentation names both clients and official references', () => {
  for (const file of ['clients/README.md', 'clients/README.zh-CN.md']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    assert.match(text, /Cursor/);
    assert.match(text, /Copilot/);
    assert.match(text, /cursor\.com\/docs\/context\/rules/);
    assert.match(text, /docs\.github\.com\/en\/copilot\//);
  }
});
