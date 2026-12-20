---
name: tokenguard
description: Audit repository context bloat, estimate file token costs before reading large files, generate tailored .claudeignore/.cursorignore/.geminiignore context diets, and audit local multi-agent token spend offline. Use whenever a workspace feels slow, token bills spike, or before onboarding a coding agent onto a new repository.
---

# TokenGuard — Context-Budget & Token-Discipline Skill

Never blindly ingest lockfiles, compiled bundles, sourcemaps, or massive JSON/CSV fixtures into the context window.

## Workflow

1. **X-Ray the Workspace First**:
   ```bash
   tokenguard scan . --json
   ```
   Review `healthScore`, `summary.bloatPercent`, and `topOffenders`.

2. **Apply a Targeted Context Diet** when `bloatPercent >= 20%`:
   ```bash
   tokenguard diet . --apply
   ```
   This writes repo-specific `.claudeignore`, `.cursorignore`, `.geminiignore`, and `.agentignore` files annotated with exact token savings per rule.

3. **Pre-Flight Check Suspect Files (via CLI or MCP)**:
   - If the `tokenguard` MCP server is connected, call `estimate_file_tokens` before reading unfamiliar JSON/SVG/generated files.
   - If a file exceeds `15,000` tokens, read targeted line slices instead of loading the entire file.

4. **Audit Local Multi-Agent Spend Offline**:
   ```bash
   tokenguard spend --html spend-dashboard.html
   ```
   Inspect cache hit ratio (aim for `>= 70%`) and flag sessions burning uncached input tokens.
