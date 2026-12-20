/**
 * TokenGuard — 100% Local Multi-Agent Spend & Session Auditor
 *
 * Reads local JSON/JSONL session logs from Claude Code, Codex, and Gemini CLI
 * without transmitting any data off-device. Also supports custom log dirs and
 * deterministic sample datasets for previews/tests.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { estimateCostUsd, resolveModelPricing } from './estimator.js';

function walkFiles(dir, exts, out = [], maxDepth = 5, depth = 0) {
  if (depth > maxDepth || !fs.existsSync(dir)) return out;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      walkFiles(full, exts, out, maxDepth, depth + 1);
    } else if (exts.some((ext) => e.name.toLowerCase().endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

function extractUsageRecord(obj, defaultAgent, fallbackProject, fallbackDate) {
  if (!obj || typeof obj !== 'object') return null;

  const usage =
    obj.usage ||
    obj.message?.usage ||
    obj.usageMetadata ||
    obj.response?.usage ||
    null;

  if (!usage || typeof usage !== 'object') return null;

  const input =
    Number(
      usage.input_tokens ??
        usage.prompt_tokens ??
        usage.promptTokenCount ??
        0
    ) || 0;
  const cached =
    Number(
      usage.cache_read_input_tokens ??
        usage.cached_tokens ??
        usage.cachedContentTokenCount ??
        usage.prompt_tokens_details?.cached_tokens ??
        0
    ) || 0;
  const output =
    Number(
      usage.output_tokens ??
        usage.completion_tokens ??
        usage.candidatesTokenCount ??
        0
    ) || 0;

  if (input === 0 && output === 0 && cached === 0) return null;

  const model =
    obj.model ||
    obj.message?.model ||
    obj.modelVersion ||
    (defaultAgent === 'codex'
      ? 'gpt-5-codex'
      : defaultAgent === 'gemini'
      ? 'gemini-pro'
      : 'claude-sonnet');

  const rawTs = obj.timestamp || obj.created_at || obj.createdAt || fallbackDate;
  const dateStr =
    typeof rawTs === 'string' && /^\d{4}-\d{2}-\d{2}/.test(rawTs)
      ? rawTs.slice(0, 10)
      : fallbackDate;

  const project = obj.cwd
    ? path.basename(String(obj.cwd))
    : obj.project || fallbackProject;

  const totalInput = input + cached;
  const costUsd = estimateCostUsd({
    inputTokens: totalInput,
    cachedTokens: cached,
    outputTokens: output,
    model,
  });

  return {
    agent: obj.agent || defaultAgent,
    model: resolveModelPricing(model).label,
    rawModel: model,
    project,
    date: dateStr,
    inputTokens: totalInput,
    cachedTokens: cached,
    outputTokens: output,
    costUsd,
  };
}

export function parseLogFile(filePath, defaultAgent = 'claude') {
  const records = [];
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    return records;
  }

  let mtimeDate = new Date().toISOString().slice(0, 10);
  try {
    mtimeDate = fs.statSync(filePath).mtime.toISOString().slice(0, 10);
  } catch {}
  const fallbackProject = path.basename(path.dirname(filePath)) || 'workspace';

  if (filePath.endsWith('.jsonl')) {
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(trimmed);
        const rec = extractUsageRecord(parsed, defaultAgent, fallbackProject, mtimeDate);
        if (rec) records.push(rec);
      } catch {
        // Ignore malformed lines
      }
    }
  } else {
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.messages)
        ? parsed.messages
        : Array.isArray(parsed.events)
        ? parsed.events
        : [parsed];
      for (const item of list) {
        const rec = extractUsageRecord(item, defaultAgent, fallbackProject, mtimeDate);
        if (rec) records.push(rec);
      }
    } catch {
      // Ignore non-usage JSON files
    }
  }

  return records;
}

export function aggregateSpend(records) {
  const byAgent = new Map();
  const byModel = new Map();
  const byDay = new Map();
  const byProject = new Map();

  let totalInput = 0;
  let totalCached = 0;
  let totalOutput = 0;
  let totalCostUsd = 0;

  const bump = (map, key, rec) => {
    const cur = map.get(key) || {
      name: key,
      turns: 0,
      inputTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      costUsd: 0,
    };
    cur.turns += 1;
    cur.inputTokens += rec.inputTokens;
    cur.cachedTokens += rec.cachedTokens;
    cur.outputTokens += rec.outputTokens;
    cur.costUsd = Number((cur.costUsd + rec.costUsd).toFixed(4));
    map.set(key, cur);
  };

  for (const r of records) {
    totalInput += r.inputTokens;
    totalCached += r.cachedTokens;
    totalOutput += r.outputTokens;
    totalCostUsd += r.costUsd;
    bump(byAgent, r.agent, r);
    bump(byModel, r.model, r);
    bump(byDay, r.date, r);
    bump(byProject, r.project, r);
  }

  const cacheHitPercent =
    totalInput > 0 ? Number(((totalCached / totalInput) * 100).toFixed(1)) : 0;

  return {
    summary: {
      turns: records.length,
      inputTokens: totalInput,
      cachedTokens: totalCached,
      outputTokens: totalOutput,
      totalTokens: totalInput + totalOutput,
      cacheHitPercent,
      totalCostUsd: Number(totalCostUsd.toFixed(2)),
    },
    byAgent: Array.from(byAgent.values()).sort((a, b) => b.costUsd - a.costUsd),
    byModel: Array.from(byModel.values()).sort((a, b) => b.costUsd - a.costUsd),
    byProject: Array.from(byProject.values()).sort((a, b) => b.costUsd - a.costUsd).slice(0, 10),
    byDay: Array.from(byDay.values()).sort((a, b) => a.name.localeCompare(b.name)).slice(-14),
  };
}

export function auditLocalSpend(options = {}) {
  const home = options.homeDir || os.homedir();
  const sources = options.dir
    ? [{ agent: 'custom', dir: path.resolve(options.dir), exts: ['.jsonl', '.json'] }]
    : [
        { agent: 'Claude Code', dir: path.join(home, '.claude', 'projects'), exts: ['.jsonl'] },
        { agent: 'Codex', dir: path.join(home, '.codex', 'sessions'), exts: ['.jsonl'] },
        { agent: 'Gemini CLI', dir: path.join(home, '.gemini', 'tmp'), exts: ['.json'] },
      ];

  const allRecords = [];
  const scannedFiles = [];

  for (const src of sources) {
    const files = walkFiles(src.dir, src.exts);
    for (const f of files) {
      scannedFiles.push(f);
      allRecords.push(...parseLogFile(f, src.agent));
    }
  }

  return {
    scannedFiles: scannedFiles.length,
    ...aggregateSpend(allRecords),
  };
}

export function generateSampleSpend() {
  const sampleRecords = [
    { agent: 'Claude Code', model: 'Claude Sonnet', project: 'saas-web', date: '2026-12-14', inputTokens: 620000, cachedTokens: 480000, outputTokens: 42000, costUsd: 1.19 },
    { agent: 'Codex', model: 'GPT-5 / Codex', project: 'api-core', date: '2026-12-14', inputTokens: 410000, cachedTokens: 310000, outputTokens: 35000, costUsd: 0.68 },
    { agent: 'Claude Code', model: 'Claude Opus', project: 'compiler-rs', date: '2026-12-15', inputTokens: 340000, cachedTokens: 250000, outputTokens: 28000, costUsd: 3.83 },
    { agent: 'Gemini CLI', model: 'Gemini Pro', project: 'docs-site', date: '2026-12-15', inputTokens: 510000, cachedTokens: 420000, outputTokens: 31000, costUsd: 0.47 },
    { agent: 'Claude Code', model: 'Claude Sonnet', project: 'saas-web', date: '2026-12-16', inputTokens: 890000, cachedTokens: 710000, outputTokens: 64000, costUsd: 1.71 },
    { agent: 'Codex', model: 'GPT-5 / Codex', project: 'api-core', date: '2026-12-17', inputTokens: 740000, cachedTokens: 590000, outputTokens: 58000, costUsd: 1.10 },
    { agent: 'Claude Code', model: 'Claude Sonnet', project: 'deckcraft', date: '2026-12-18', inputTokens: 520000, cachedTokens: 430000, outputTokens: 39000, costUsd: 0.98 },
    { agent: 'Gemini CLI', model: 'Gemini Flash', project: 'research-bot', date: '2026-12-18', inputTokens: 960000, cachedTokens: 780000, outputTokens: 82000, costUsd: 0.09 },
    { agent: 'Claude Code', model: 'Claude Opus', project: 'compiler-rs', date: '2026-12-19', inputTokens: 420000, cachedTokens: 320000, outputTokens: 36000, costUsd: 4.68 },
    { agent: 'Codex', model: 'GPT-5 / Codex', project: 'tokenguard', date: '2026-12-20', inputTokens: 480000, cachedTokens: 410000, outputTokens: 41000, costUsd: 0.69 },
    { agent: 'Claude Code', model: 'Claude Sonnet', project: 'tokenguard', date: '2026-12-20', inputTokens: 390000, cachedTokens: 330000, outputTokens: 33000, costUsd: 0.77 },
  ];
  return {
    scannedFiles: 11,
    isSample: true,
    ...aggregateSpend(sampleRecords),
  };
}
