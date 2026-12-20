import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { installSkill } from '../src/installer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(__dirname, '..', 'bin', 'tokenguard.js');

function runCli(args) {
  return execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
}

test('CLI scan --json and spend --sample --json return structured reports', () => {
  const scanOut = JSON.parse(runCli(['scan', '.', '--json']));
  assert.ok(scanOut.summary.totalFiles >= 5);
  assert.ok(scanOut.healthScore >= 0 && scanOut.healthScore <= 100);

  const spendOut = JSON.parse(runCli(['spend', '--sample', '--json']));
  assert.equal(spendOut.isSample, true);
  assert.ok(spendOut.summary.totalCostUsd > 10);
});

test('CLI demo generates standalone interactive HTML dashboard', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenguard-demo-'));
  const htmlPath = path.join(tmpDir, 'index.html');
  try {
    runCli(['demo', '--out', htmlPath]);
    const html = fs.readFileSync(htmlPath, 'utf8');
    assert.ok(html.startsWith('<!DOCTYPE html>'));
    assert.ok(html.includes('TokenGuard'));
    assert.ok(html.includes('package-lock.json'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CLI scan --max-bloat-pct enforces CI gate threshold', () => {
  const cleanJson = JSON.parse(runCli(['scan', '.', '--max-bloat-pct', '25', '--json']));
  assert.equal(cleanJson.ciGatePassed, true);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenguard-ci-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'app.js'), 'console.log("hi");\n');
    fs.writeFileSync(path.join(tmpDir, 'package-lock.json'), '{"a":1}'.repeat(2000));
    let failed = false;
    try {
      runCli(['scan', tmpDir, '--max-bloat-pct', '10', '--json']);
    } catch (err) {
      failed = err.status === 1;
    }
    assert.equal(failed, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('installSkill copies SKILL.md and returns valid MCP config', () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenguard-skill-'));
  try {
    const res = installSkill('claude', { homeDir: tmpHome });
    assert.ok(fs.existsSync(path.join(res.installed[0].dir, 'SKILL.md')));
    assert.equal(res.mcpConfig.mcpServers.tokenguard.args[1], 'mcp');
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});
