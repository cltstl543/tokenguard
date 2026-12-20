import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { auditLocalSpend, handleMcpRequest, MCP_TOOLS } from '../src/index.js';

test('auditLocalSpend parses JSONL session logs and computes cache hit ratio', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tokenguard-logs-'));
  try {
    const logPath = path.join(dir, 'session-1.jsonl');
    const lines = [
      JSON.stringify({
        timestamp: '2026-12-19T10:00:00Z',
        cwd: '/workspace/demo-app',
        message: {
          model: 'claude-sonnet-4.5',
          usage: { input_tokens: 20000, cache_read_input_tokens: 80000, output_tokens: 2500 },
        },
      }),
      JSON.stringify({
        timestamp: '2026-12-20T12:00:00Z',
        cwd: '/workspace/demo-app',
        model: 'gpt-5-codex',
        usage: { prompt_tokens: 30000, cached_tokens: 70000, completion_tokens: 4000 },
      }),
    ];
    fs.writeFileSync(logPath, lines.join('\n'), 'utf8');

    const report = auditLocalSpend({ dir });
    assert.equal(report.summary.turns, 2);
    assert.equal(report.summary.cacheHitPercent, 75);
    assert.ok(report.summary.totalCostUsd > 0);
    assert.equal(report.byDay.length, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('MCP JSON-RPC 2.0 handler supports initialize, tools/list, and tools/call', () => {
  const init = handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
  assert.equal(init.result.serverInfo.name, 'tokenguard');

  const list = handleMcpRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(list.result.tools.length, MCP_TOOLS.length);

  const call = handleMcpRequest({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'estimate_file_tokens', arguments: { paths: ['package.json'] } },
  });
  const payload = JSON.parse(call.result.content[0].text);
  assert.equal(payload.results.length, 1);
  assert.ok(payload.results[0].tokens > 50);
});
