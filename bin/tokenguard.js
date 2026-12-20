#!/usr/bin/env node
/**
 * TokenGuard CLI
 *
 * Usage:
 *   tokenguard scan [dir] [--model claude-sonnet] [--html out.html] [--json]
 *   tokenguard diet [dir] [--apply] [--targets claude,cursor,gemini,agent] [--json]
 *   tokenguard spend [--dir <logs>] [--sample] [--html out.html] [--json]
 *   tokenguard mcp
 *   tokenguard install [--target claude|cursor|codex|antigravity|gemini|project|all]
 *   tokenguard demo [--out docs/index.html]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  scanRepository,
  applyContextDiet,
  buildDietRules,
  renderIgnoreFile,
  auditLocalSpend,
  generateSampleSpend,
  renderDashboardHtml,
  startMcpStdioServer,
  installSkill,
  formatTokens,
  formatUsd,
} from '../src/index.js';

const VERSION = '1.1.0';

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else if (arg.startsWith('-') && arg.length === 2) {
      const shortMap = { o: 'out', m: 'model', h: 'help', v: 'version' };
      const key = shortMap[arg[1]] || arg[1];
      const next = argv[i + 1];
      if (!next || next.startsWith('-')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positionals.push(arg);
    }
  }
  return { command: positionals[0] || 'help', args: positionals.slice(1), flags };
}

function bar(ratio, width = 22) {
  const filled = Math.max(0, Math.min(width, Math.round(ratio * width)));
  return '#'.repeat(filled) + '-'.repeat(width - filled);
}

function printHelp() {
  console.log(`
TokenGuard v${VERSION} — Context-bloat X-ray, local spend auditor & zero-dep MCP server.

Usage:
  tokenguard scan [dir] [--model claude-sonnet] [--max-bloat-pct <n>] [--html report.html] [--json]
  tokenguard diet [dir] [--apply] [--targets claude,cursor,gemini,agent] [--json]
  tokenguard spend [--dir <logs>] [--sample] [--html spend.html] [--json]
  tokenguard mcp
  tokenguard install [--target claude|cursor|codex|antigravity|gemini|project|all]
  tokenguard demo [--out docs/index.html]

Options:
  -m, --model <name>       Pricing baseline (claude-sonnet, claude-opus, gpt-5, gemini-pro, deepseek-v4)
  --max-bloat-pct <0-100>  CI gate: exit with code 1 if bloat share exceeds threshold
  --html <file>            Export offline interactive HTML telemetry dashboard
  --apply              Write generated .claudeignore / .cursorignore / .geminiignore / .agentignore files
  --json               Emit machine-readable JSON output
  -v, --version        Print version
  -h, --help           Show this help
`.trim());
}

function cmdScan(args, flags) {
  const targetDir = args[0] || process.cwd();
  const report = scanRepository(targetDir, { model: flags.model || 'claude-sonnet' });

  if (flags.html) {
    const spend = auditLocalSpend();
    const rules = buildDietRules(report);
    const html = renderDashboardHtml({
      scanReport: report,
      spendReport: spend.summary.turns > 0 ? spend : generateSampleSpend(),
      ignorePreview: renderIgnoreFile(report, rules),
    });
    fs.mkdirSync(path.dirname(path.resolve(flags.html)), { recursive: true });
    fs.writeFileSync(flags.html, html, 'utf8');
  }

  const maxBloatPct =
    flags['max-bloat-pct'] !== undefined ? Number(flags['max-bloat-pct']) : null;
  const ciFailed =
    maxBloatPct !== null &&
    !Number.isNaN(maxBloatPct) &&
    report.summary.bloatPercent > maxBloatPct;

  if (flags.json) {
    const { files, ...compact } = report;
    console.log(JSON.stringify({ ...compact, ciGatePassed: !ciFailed }, null, 2));
    return ciFailed ? 1 : 0;
  }

  const s = report.summary;
  console.log(`\nTokenGuard Context X-Ray: ${report.repoName} (Health: ${report.healthScore}/100 [${report.grade}])`);
  console.log(`  Scanned     : ${s.totalFiles} text files (${s.skippedBinaries} binaries skipped)`);
  console.log(
    `  Footprint   : ${formatTokens(s.totalTokens)} total -> ${formatTokens(s.signalTokens)} clean signal | ${formatTokens(s.bloatTokens)} bloat (-${s.savingsPercent}% diet possible)`
  );
  console.log(
    `  Est. Cost   : ${formatUsd(s.costBeforePassUsd)} -> ${formatUsd(s.costAfterPassUsd)} / full pass (est. ${formatUsd(s.estMonthlySavingsUsd)}/mo saved on ${report.model})`
  );

  if (report.topOffenders.length > 0) {
    const maxTok = report.topOffenders[0].tokens || 1;
    console.log('\n  Top Context Bloat Offenders:');
    for (const f of report.topOffenders.slice(0, 8)) {
      console.log(
        `    [${bar(f.tokens / maxTok, 16)}] ${formatTokens(f.tokens).padStart(7)}  ${f.category.padEnd(15)} ${f.path}`
      );
    }
    console.log('\n  Run `tokenguard diet --apply` to generate tailored ignore files.');
  } else {
    console.log('\n  Clean repository — zero active context bloat detected!');
  }
  if (flags.html) {
    console.log(`  HTML Dashboard written to: ${flags.html}`);
  }
  if (ciFailed) {
    console.error(
      `  CI Gate FAILED: bloat share ${s.bloatPercent}% exceeds --max-bloat-pct ${maxBloatPct}%`
    );
    return 1;
  }
  console.log('');
  return 0;
}

function cmdDiet(args, flags) {
  const targetDir = args[0] || process.cwd();
  const report = scanRepository(targetDir, { model: flags.model || 'claude-sonnet' });
  const targets = flags.targets
    ? String(flags.targets)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : ['claude', 'cursor', 'gemini', 'agent'];

  const result = applyContextDiet(report, {
    targets,
    dryRun: !flags.apply,
  });

  if (flags.json) {
    console.log(JSON.stringify(result, null, 2));
    return 0;
  }

  if (flags.apply) {
    console.log(`\nApplied Context Diet (-${result.savingsPercent}%, ~${formatTokens(result.savedTokens)} tokens saved):`);
    for (const w of result.written) {
      console.log(`  ✓ wrote ${w.path}`);
    }
  } else {
    console.log(`\nContext Diet Preview (dry-run — pass --apply to write files):\n`);
    console.log(result.content);
  }
  return 0;
}

function cmdSpend(flags) {
  const report = flags.sample
    ? generateSampleSpend()
    : auditLocalSpend({ dir: flags.dir });

  if (flags.html) {
    const scan = scanRepository(process.cwd());
    const rules = buildDietRules(scan);
    const html = renderDashboardHtml({
      scanReport: scan,
      spendReport: report,
      ignorePreview: renderIgnoreFile(scan, rules),
    });
    fs.mkdirSync(path.dirname(path.resolve(flags.html)), { recursive: true });
    fs.writeFileSync(flags.html, html, 'utf8');
  }

  if (flags.json) {
    console.log(JSON.stringify(report, null, 2));
    return 0;
  }

  const sp = report.summary;
  console.log(`\nTokenGuard Local Spend Audit${report.isSample ? ' (Sample Data)' : ''}`);
  console.log(`  Logs Scanned : ${report.scannedFiles} | Turns: ${sp.turns}`);
  console.log(
    `  Total Spend  : ${formatUsd(sp.totalCostUsd)} | Tokens: ${formatTokens(sp.totalTokens)} | Cache Hit: ${sp.cacheHitPercent}%`
  );
  if (report.byAgent.length > 0) {
    console.log('\n  By Agent:');
    for (const a of report.byAgent) {
      console.log(
        `    - ${a.name.padEnd(14)} ${formatUsd(a.costUsd).padStart(8)}  (${formatTokens(a.inputTokens + a.outputTokens)} tokens, ${a.turns} turns)`
      );
    }
  } else {
    console.log('\n  No local session logs detected yet. Pass --sample to preview or --dir <path>.');
  }
  console.log('');
  return 0;
}

function cmdInstall(flags) {
  const res = installSkill(flags.target || 'project');
  if (flags.json) {
    console.log(JSON.stringify(res, null, 2));
    return 0;
  }
  console.log('\nInstalled TokenGuard Agent Skill:');
  for (const r of res.installed) {
    console.log(`  ✓ ${r.name.padEnd(12)} -> ${r.dir}`);
  }
  console.log('\nAdd this native zero-dependency MCP Server to your agent config:\n');
  console.log(JSON.stringify(res.mcpConfig, null, 2));
  console.log('');
  return 0;
}

function cmdDemo(flags) {
  const outPath = flags.out || path.resolve(process.cwd(), 'docs', 'index.html');
  // Build a realistic sample context report mirroring an un-dieted web monorepo
  const sampleScan = {
    rootDir: '/workspace/acme-saas-monorepo',
    repoName: 'acme-saas-monorepo',
    model: 'claude-sonnet',
    healthScore: 16,
    grade: 'F',
    existingIgnoreFiles: [],
    summary: {
      totalFiles: 148,
      signalFiles: 134,
      bloatFiles: 14,
      skippedBinaries: 32,
      totalTokens: 842_400,
      signalTokens: 118_200,
      bloatTokens: 724_200,
      bloatPercent: 86.0,
      savingsPercent: 86.0,
      costBeforePassUsd: 2.5272,
      costAfterPassUsd: 0.3546,
      savingsPerPassUsd: 2.1726,
      estMonthlySavingsUsd: 130.36,
    },
    directories: [
      { dir: '(root)', totalTokens: 294_000, bloatTokens: 282_000, files: 14 },
      { dir: 'dist/', totalTokens: 248_000, bloatTokens: 248_000, files: 6 },
      { dir: 'fixtures/', totalTokens: 136_000, bloatTokens: 132_000, files: 5 },
      { dir: 'coverage/', totalTokens: 62_200, bloatTokens: 62_200, files: 3 },
      { dir: 'src/', totalTokens: 74_800, bloatTokens: 0, files: 86 },
      { dir: 'test/', totalTokens: 27_400, bloatTokens: 0, files: 34 },
    ],
    topOffenders: [
      { path: 'package-lock.json', category: 'lockfile', tokens: 282_000, ignorePattern: 'package-lock.json', kind: 'bloat' },
      { path: 'dist/app.bundle.min.js', category: 'build-output', tokens: 164_000, ignorePattern: 'dist/', kind: 'bloat' },
      { path: 'fixtures/prod-snapshot.json', category: 'data-fixture', tokens: 132_000, ignorePattern: 'fixtures/prod-snapshot.json', kind: 'bloat' },
      { path: 'dist/app.bundle.js.map', category: 'build-output', tokens: 84_000, ignorePattern: 'dist/', kind: 'bloat' },
      { path: 'coverage/lcov-report.json', category: 'build-output', tokens: 62_200, ignorePattern: 'coverage/', kind: 'bloat' },
    ],
    files: [
      { path: 'package-lock.json', category: 'lockfile', tokens: 282_000, ignorePattern: 'package-lock.json', kind: 'bloat' },
      { path: 'dist/app.bundle.min.js', category: 'build-output', tokens: 164_000, ignorePattern: 'dist/', kind: 'bloat' },
      { path: 'fixtures/prod-snapshot.json', category: 'data-fixture', tokens: 132_000, ignorePattern: 'fixtures/prod-snapshot.json', kind: 'bloat' },
      { path: 'dist/app.bundle.js.map', category: 'build-output', tokens: 84_000, ignorePattern: 'dist/', kind: 'bloat' },
      { path: 'coverage/lcov-report.json', category: 'build-output', tokens: 62_200, ignorePattern: 'coverage/', kind: 'bloat' },
    ],
  };

  const rules = buildDietRules(sampleScan);
  const html = renderDashboardHtml({
    scanReport: sampleScan,
    spendReport: generateSampleSpend(),
    ignorePreview: renderIgnoreFile(sampleScan, rules),
  });
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  console.log(`Generated live interactive demo dashboard: ${outPath}`);
  return 0;
}

function main() {
  const { command, args, flags } = parseArgs(process.argv.slice(2));
  if (flags.version || command === 'version') {
    console.log(VERSION);
    return 0;
  }
  if (flags.help || command === 'help') {
    printHelp();
    return 0;
  }

  try {
    switch (command) {
      case 'scan':
        return cmdScan(args, flags);
      case 'diet':
        return cmdDiet(args, flags);
      case 'spend':
        return cmdSpend(flags);
      case 'mcp':
        startMcpStdioServer();
        return 0;
      case 'install':
        return cmdInstall(flags);
      case 'demo':
        return cmdDemo(flags);
      default:
        console.error(`Unknown command "${command}". Run "tokenguard --help" for usage.`);
        return 1;
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    return 1;
  }
}

process.exitCode = main();
