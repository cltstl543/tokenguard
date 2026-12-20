/**
 * TokenGuard — Repository Context-Bloat X-Ray Scanner
 *
 * Recursively audits a workspace to separate high-signal code from invisible
 * token bloat (lockfiles, build outputs, minified bundles, sourcemaps,
 * huge data fixtures, SVG/base64 blobs, vendored trees).
 */

import fs from 'node:fs';
import path from 'node:path';
import { estimateTokens, estimateCostUsd } from './estimator.js';

const ALWAYS_SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  '.idea',
  '.vscode',
]);

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff',
  '.mp4', '.mov', '.webm', '.mp3', '.wav', '.ogg', '.flac',
  '.pdf', '.zip', '.tar', '.gz', '.7z', '.rar', '.woff', '.woff2',
  '.ttf', '.otf', '.eot', '.exe', '.dll', '.so', '.dylib', '.wasm',
  '.sqlite', '.db', '.pyc', '.class', '.o', '.a', '.jar',
]);

const LOCKFILE_NAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'bun.lockb',
  'bun.lock',
  'cargo.lock',
  'poetry.lock',
  'uv.lock',
  'composer.lock',
  'gemfile.lock',
  'go.sum',
  'pipfile.lock',
]);

const BUILD_DIR_SEGMENTS = new Set([
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  'target',
  '.turbo',
  '.cache',
  'storybook-static',
  'public/build',
]);

const VENDOR_DIR_SEGMENTS = new Set([
  'vendor',
  'third_party',
  'third-party',
  'extern',
  'external',
]);

export function classifyFile(relPath, sizeBytes, contentSample = '') {
  const normalized = relPath.replace(/\\/g, '/');
  const lower = normalized.toLowerCase();
  const base = path.posix.basename(lower);
  const ext = path.posix.extname(lower);
  const segments = lower.split('/');

  if (LOCKFILE_NAMES.has(base)) {
    return {
      kind: 'bloat',
      category: 'lockfile',
      reason: 'Dependency lockfile — high token volume, zero architectural signal',
      ignorePattern: base,
    };
  }

  for (const seg of segments.slice(0, -1)) {
    if (BUILD_DIR_SEGMENTS.has(seg)) {
      return {
        kind: 'bloat',
        category: 'build-output',
        reason: `Compiled/generated output directory (${seg}/)`,
        ignorePattern: `${seg}/`,
      };
    }
    if (VENDOR_DIR_SEGMENTS.has(seg)) {
      return {
        kind: 'bloat',
        category: 'vendored',
        reason: `Vendored third-party dependency tree (${seg}/)`,
        ignorePattern: `${seg}/`,
      };
    }
  }

  if (lower.endsWith('.map')) {
    return {
      kind: 'bloat',
      category: 'sourcemap',
      reason: 'JavaScript/CSS source map — massive serialized mappings',
      ignorePattern: '**/*.map',
    };
  }

  if (
    lower.endsWith('.min.js') ||
    lower.endsWith('.min.css') ||
    lower.endsWith('.bundle.js') ||
    (ext === '.js' && sizeBytes > 25_000 && isMinifiedSample(contentSample))
  ) {
    return {
      kind: 'bloat',
      category: 'minified-bundle',
      reason: 'Minified/bundled asset — unreadable by humans and token-hostile for LLMs',
      ignorePattern: lower.endsWith('.min.js')
        ? '**/*.min.js'
        : lower.endsWith('.min.css')
        ? '**/*.min.css'
        : normalized,
    };
  }

  if (ext === '.svg' && sizeBytes > 12_000) {
    return {
      kind: 'bloat',
      category: 'svg-asset',
      reason: 'Heavy raw SVG vector path blob (> 12 KB)',
      ignorePattern: normalized,
    };
  }

  if (['.json', '.csv', '.tsv', '.sql', '.xml', '.log', '.ndjson', '.jsonl'].includes(ext) && sizeBytes > 30_000) {
    return {
      kind: 'bloat',
      category: 'data-fixture',
      reason: `Large data/log fixture (${Math.round(sizeBytes / 1024)} KB)`,
      ignorePattern: normalized,
    };
  }

  if (sizeBytes > 120_000) {
    return {
      kind: 'bloat',
      category: 'oversized-file',
      reason: `Oversized text file (${Math.round(sizeBytes / 1024)} KB) inflates context window`,
      ignorePattern: normalized,
    };
  }

  return {
    kind: 'signal',
    category: 'source',
    reason: 'High-signal project file',
    ignorePattern: null,
  };
}

function isMinifiedSample(sample) {
  if (!sample || sample.length < 600) return false;
  const lines = sample.split('\n');
  const avgLine = sample.length / Math.max(1, lines.length);
  return avgLine > 240;
}

function loadExistingIgnorePatterns(rootDir) {
  const candidates = ['.claudeignore', '.cursorignore', '.geminiignore', '.agentignore'];
  const presentFiles = [];
  const rules = new Set();
  for (const name of candidates) {
    const p = path.join(rootDir, name);
    if (fs.existsSync(p)) {
      presentFiles.push(name);
      const raw = fs.readFileSync(p, 'utf8');
      for (const line of raw.split(/\r?\n/)) {
        const clean = line.trim();
        if (clean && !clean.startsWith('#')) rules.add(clean);
      }
    }
  }
  return { presentFiles, rules };
}

export function scanRepository(targetDir, options = {}) {
  const rootDir = path.resolve(targetDir || process.cwd());
  if (!fs.existsSync(rootDir)) {
    throw new Error(`Directory not found: ${rootDir}`);
  }
  const model = options.model || 'claude-sonnet';
  const maxFileBytes = options.maxFileBytes || 2_000_000;
  const files = [];
  const skippedBinaries = [];

  function walk(dir) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');

      if (entry.isDirectory()) {
        if (ALWAYS_SKIP_DIRS.has(entry.name)) continue;
        walk(fullPath);
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (BINARY_EXTS.has(ext)) {
        skippedBinaries.push(relPath);
        continue;
      }

      let stat;
      try {
        stat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (stat.size === 0) continue;

      let tokens = 0;
      let sample = '';
      if (stat.size <= maxFileBytes) {
        try {
          const buf = fs.readFileSync(fullPath);
          // Skip NUL-byte binaries with unknown extension
          if (buf.subarray(0, 512).includes(0)) {
            skippedBinaries.push(relPath);
            continue;
          }
          const text = buf.toString('utf8');
          sample = text.slice(0, 4096);
          tokens = estimateTokens(text, ext);
        } catch {
          continue;
        }
      } else {
        // Estimate directly from byte size for huge multi-MB text/log/lock files
        tokens = Math.round(stat.size / 3.1);
      }

      const classification = classifyFile(relPath, stat.size, sample);
      files.push({
        path: relPath,
        dir: path.posix.dirname(relPath) === '.' ? '(root)' : path.posix.dirname(relPath).split('/')[0] + '/',
        bytes: stat.size,
        tokens,
        ...classification,
      });
    }
  }

  walk(rootDir);

  files.sort((a, b) => b.tokens - a.tokens);

  const totalTokens = files.reduce((s, f) => s + f.tokens, 0);
  const bloatFiles = files.filter((f) => f.kind === 'bloat');
  const signalFiles = files.filter((f) => f.kind === 'signal');
  const bloatTokens = bloatFiles.reduce((s, f) => s + f.tokens, 0);
  const signalTokens = signalFiles.reduce((s, f) => s + f.tokens, 0);
  const bloatRatio = totalTokens > 0 ? bloatTokens / totalTokens : 0;

  // Group by top-level directory
  const dirMap = new Map();
  for (const f of files) {
    const entry = dirMap.get(f.dir) || { dir: f.dir, totalTokens: 0, bloatTokens: 0, files: 0 };
    entry.totalTokens += f.tokens;
    if (f.kind === 'bloat') entry.bloatTokens += f.tokens;
    entry.files += 1;
    dirMap.set(f.dir, entry);
  }
  const directories = Array.from(dirMap.values()).sort((a, b) => b.totalTokens - a.totalTokens);

  // Group bloat by category
  const catMap = new Map();
  for (const f of bloatFiles) {
    const entry = catMap.get(f.category) || { category: f.category, tokens: 0, files: 0 };
    entry.tokens += f.tokens;
    entry.files += 1;
    catMap.set(f.category, entry);
  }
  const bloatByCategory = Array.from(catMap.values()).sort((a, b) => b.tokens - a.tokens);

  // Health score 0-100: 100 means zero bloat; heavily penalized by bloat share
  const existingIgnores = loadExistingIgnorePatterns(rootDir);
  let healthScore = Math.round(100 - bloatRatio * 88);
  if (bloatFiles.length > 0 && existingIgnores.presentFiles.length === 0) {
    healthScore = Math.max(0, healthScore - 8);
  }
  healthScore = Math.max(0, Math.min(100, healthScore));
  const grade =
    healthScore >= 92 ? 'A' : healthScore >= 78 ? 'B' : healthScore >= 60 ? 'C' : healthScore >= 40 ? 'D' : 'F';

  const costBeforePass = estimateCostUsd({ inputTokens: totalTokens, model });
  const costAfterPass = estimateCostUsd({ inputTokens: signalTokens, model });
  const savingsPerPassUsd = Number(Math.max(0, costBeforePass - costAfterPass).toFixed(4));

  return {
    rootDir,
    repoName: path.basename(rootDir),
    model,
    healthScore,
    grade,
    existingIgnoreFiles: existingIgnores.presentFiles,
    summary: {
      totalFiles: files.length,
      signalFiles: signalFiles.length,
      bloatFiles: bloatFiles.length,
      skippedBinaries: skippedBinaries.length,
      totalTokens,
      signalTokens,
      bloatTokens,
      bloatPercent: Number((bloatRatio * 100).toFixed(1)),
      savingsPercent: Number((bloatRatio * 100).toFixed(1)),
      costBeforePassUsd: costBeforePass,
      costAfterPassUsd: costAfterPass,
      savingsPerPassUsd,
      estMonthlySavingsUsd: Number((savingsPerPassUsd * 60).toFixed(2)), // ~2 full-context passes/day
    },
    bloatByCategory,
    directories: directories.slice(0, 12),
    topOffenders: bloatFiles.slice(0, 15),
    topSignalFiles: signalFiles.slice(0, 10),
    files,
  };
}
