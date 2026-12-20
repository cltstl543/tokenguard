<div align="center">

# TokenGuard

**Stop burning AI coding tokens on invisible repository bloat.**

Zero-dependency repo Context-Bloat X-Ray · Multi-Agent Local Spend Auditor · 1-Command Context Diet · Native Stdio MCP Server

[![Live Dashboard](https://img.shields.io/badge/Live_Demo-Interactive_Dashboard-34D399?style=for-the-badge)](https://cltstl543.github.io/tokenguard/)
[![CI](https://github.com/cltstl543/tokenguard/actions/workflows/ci.yml/badge.svg)](https://github.com/cltstl543/tokenguard/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-38BDF8.svg)](#)
[![100% Local](https://img.shields.io/badge/privacy-100%25_offline-10B981.svg)](#)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

English | [简体中文](README_CN.md)

<br />

![TokenGuard Before vs After Context Diet](docs/assets/hero-banner.jpg)

</div>

---

## Why TokenGuard?

Every time you point **Claude Code, Cursor, Codex, Antigravity, or Gemini CLI** at a real repository, up to **60–90% of your context window and token bill** silently vanishes into invisible junk: `package-lock.json`, `dist/` bundles, `.map` sourcemaps, huge JSON/CSV fixtures, raw SVG blobs, and vendored trees.

**TokenGuard fixes this locally in milliseconds — with zero external dependencies and zero data leaving your machine:**

1. **Repo Context-Bloat X-Ray (`tokenguard scan`)** — Measures BPE-calibrated tokens per file and directory, separates clean source signal from 8 categories of context bloat, scores your repo `0–100`, and calculates exact USD savings per pass.
2. **1-Command Context Diet (`tokenguard diet --apply`)** — Generates tailored `.claudeignore`, `.cursorignore`, `.geminiignore`, and `.agentignore` files annotated with exact token savings per pattern.
3. **100% Offline Multi-Agent Spend Audit (`tokenguard spend`)** — Parses local session logs from Claude Code, Codex, and Gemini CLI to compute daily spend, per-model breakdown, and **Prompt Cache Hit %**.
4. **Native Zero-Dep Stdio MCP Server (`tokenguard mcp`)** — Lets your coding agent inspect repo bloat and pre-check file token cost (`estimate_file_tokens`) *before* blindly reading a 200K-token file.

👉 **[Explore the Live Interactive Dashboard →](https://cltstl543.github.io/tokenguard/)**

---

## Quickstart (One Line — Zero Clone Needed)

### Claude Code Native Plugin (1 Command)

```bash
claude plugin install tokenguard --marketplace cltstl543/tokenguard
```

### Universal 1-Line Installer (All Agents + CLI + MCP Config)

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/cltstl543/tokenguard/main/install.sh | sh

# Windows PowerShell
irm https://raw.githubusercontent.com/cltstl543/tokenguard/main/install.ps1 | iex
```

### Core Commands

```bash
# 1. X-ray any repository for hidden token bloat
node ~/.tokenguard/bin/tokenguard.js scan /path/to/your-repo

# 2. Enforce a Context-Bloat CI Gate in GitHub Actions (exits 1 if bloat > 25%)
node ~/.tokenguard/bin/tokenguard.js scan . --max-bloat-pct 25

# 3. Apply a tailored Context Diet (.claudeignore, .cursorignore, .geminiignore, .agentignore)
node ~/.tokenguard/bin/tokenguard.js diet /path/to/your-repo --apply

# 4. Audit your local multi-agent token spend offline
node ~/.tokenguard/bin/tokenguard.js spend --html spend-dashboard.html
```

---

## Interactive Offline Dashboard

Export an offline single-file HTML telemetry report from any repo with `--html report.html`:

![TokenGuard Multi-Agent Spend and Context X-Ray Dashboard](docs/assets/dashboard-preview.jpg)

---

## Sample Terminal X-Ray Output

```text
$ tokenguard scan ./acme-saas-monorepo

TokenGuard Context X-Ray: acme-saas-monorepo (Health: 16/100 [F])
  Scanned     : 148 text files (32 binaries skipped)
  Footprint   : 842.4K total -> 118.2K clean signal | 724.2K bloat (-86.0% diet possible)
  Est. Cost   : $2.53 -> $0.35 / full pass (est. $130.36/mo saved on claude-sonnet)

  Top Context Bloat Offenders:
    [################]  282.0K  lockfile        package-lock.json
    [#########-------]  164.0K  build-output    dist/app.bundle.min.js
    [#######---------]  132.0K  data-fixture    fixtures/prod-snapshot.json
    [#####-----------]   84.0K  build-output    dist/app.bundle.js.map
    [####------------]   62.2K  build-output    coverage/lcov-report.json

  Run `tokenguard diet --apply` to generate tailored ignore files.
```

---

## Native Zero-Dependency MCP Server

No `@modelcontextprotocol/sdk` install required — TokenGuard speaks clean JSON-RPC 2.0 over stdio out of the box.

Add to **Claude Code / Cursor / Codex / Antigravity / Gemini CLI** MCP settings:

```json
{
  "mcpServers": {
    "tokenguard": {
      "command": "node",
      "args": ["/path/to/tokenguard/bin/tokenguard.js", "mcp"]
    }
  }
}
```

**Exposed MCP Tools:**
- `scan_repo_tokens` — X-ray any repository's token footprint & bloat categories
- `estimate_file_tokens` — Pre-flight check token count & input cost of files before reading them
- `suggest_context_diet` — Generate repo-specific ignore rules with per-rule token savings

---

## Programmatic API

```js
import { scanRepository, applyContextDiet, auditLocalSpend } from 'tokenguard';

const scan = scanRepository('./my-project', { model: 'claude-sonnet' });
console.log(scan.healthScore, scan.summary.savingsPercent);

const diet = applyContextDiet(scan, { targets: ['claude', 'cursor'], dryRun: false });
const spend = auditLocalSpend();
```

---

## Running Tests

Zero external dependencies — powered by Node.js native test runner:

```bash
npm test
npm run build:demo
```

---

## More Zero-Dep Agent Tools by `cltstl543`

- **[DeckCraft](https://github.com/cltstl543/deckcraft)** — Turn prompts or Markdown into keynote-grade interactive HTML decks (12 WCAG-AAA design systems + automated Anti-Slop Craft Linter + universal Agent Skill).

---

## License

Released under the [MIT License](LICENSE). If TokenGuard just saved you from burning tokens on another 280K-token `package-lock.json`, consider giving it a **★ Star**!
