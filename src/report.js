/**
 * TokenGuard — Offline Single-File HTML Telemetry Dashboard Renderer
 *
 * Emits a zero-CDN interactive dashboard displaying both Repository Context X-Ray
 * and Multi-Agent Local Spend Analytics.
 */

import { formatTokens, formatUsd } from './estimator.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderDashboardHtml({ scanReport, spendReport, ignorePreview = '' }) {
  const s = scanReport.summary;
  const sp = spendReport.summary;

  const maxOffenderTokens = scanReport.topOffenders[0]?.tokens || 1;
  const offenderRows =
    scanReport.topOffenders.length > 0
      ? scanReport.topOffenders
          .slice(0, 10)
          .map((f) => {
            const pct = Math.max(4, Math.round((f.tokens / maxOffenderTokens) * 100));
            return `
          <div class="bar-item">
            <div class="bar-top">
              <span class="mono path">${esc(f.path)}</span>
              <span class="badge-cat">${esc(f.category)}</span>
              <span class="mono val-bad">${esc(formatTokens(f.tokens))} tok</span>
            </div>
            <div class="track"><div class="fill-bad" style="width:${pct}%"></div></div>
          </div>`;
          })
          .join('')
      : '<p class="muted">Zero bloat offenders detected — this repository is clean.</p>';

  const maxDirTokens = scanReport.directories[0]?.totalTokens || 1;
  const dirRows = scanReport.directories
    .slice(0, 8)
    .map((d) => {
      const pct = Math.max(4, Math.round((d.totalTokens / maxDirTokens) * 100));
      const bloatShare = d.totalTokens > 0 ? Math.round((d.bloatTokens / d.totalTokens) * 100) : 0;
      return `
        <div class="bar-item">
          <div class="bar-top">
            <span class="mono path">${esc(d.dir)}</span>
            <span class="muted">${d.files} files · ${bloatShare}% bloat</span>
            <span class="mono val-accent">${esc(formatTokens(d.totalTokens))}</span>
          </div>
          <div class="track"><div class="fill-accent" style="width:${pct}%"></div></div>
        </div>`;
    })
    .join('');

  const maxDayCost = Math.max(0.01, ...spendReport.byDay.map((d) => d.costUsd));
  const dayBars = spendReport.byDay
    .map((d) => {
      const h = Math.max(8, Math.round((d.costUsd / maxDayCost) * 100));
      return `
        <div class="col-bar" title="${esc(d.name)}: ${esc(formatUsd(d.costUsd))} (${esc(formatTokens(d.inputTokens + d.outputTokens))} tokens)">
          <div class="col-val">${esc(formatUsd(d.costUsd))}</div>
          <div class="col-track"><div class="col-fill" style="height:${h}%"></div></div>
          <div class="col-lbl">${esc(d.name.slice(5))}</div>
        </div>`;
    })
    .join('');

  const agentRows = spendReport.byAgent
    .map((a) => {
      const hit = a.inputTokens > 0 ? Math.round((a.cachedTokens / a.inputTokens) * 100) : 0;
      return `<tr><td><strong>${esc(a.name)}</strong></td><td class="mono">${a.turns}</td><td class="mono">${esc(formatTokens(a.inputTokens + a.outputTokens))}</td><td class="mono">${hit}%</td><td class="mono val-good">${esc(formatUsd(a.costUsd))}</td></tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TokenGuard — Context X-Ray &amp; Agent Spend Dashboard</title>
  <style>
    :root {
      --bg: #090c10;
      --surface: #10151d;
      --border: rgba(255, 255, 255, 0.09);
      --text: #f3f6fa;
      --muted: #8b96a8;
      --good: #34d399;
      --bad: #f87171;
      --accent: #38bdf8;
      --amber: #fbbf24;
      --mono: 'JetBrains Mono', 'Cascadia Code', ui-monospace, monospace;
      --sans: 'Inter', 'Segoe UI', system-ui, sans-serif;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background:
        radial-gradient(900px 420px at 80% -10%, rgba(52, 211, 153, 0.11), transparent 60%),
        var(--bg);
      color: var(--text);
      font-family: var(--sans);
      line-height: 1.5;
    }
    .wrap { max-width: 1180px; margin: 0 auto; padding: 32px 24px 64px; }
    header {
      display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px;
      padding-bottom: 22px; border-bottom: 1px solid var(--border);
    }
    .brand { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 800; }
    .pill { font-family: var(--mono); font-size: 11px; padding: 4px 10px; border-radius: 999px; background: rgba(52, 211, 153, 0.14); color: var(--good); font-weight: 700; }
    .tabs { display: flex; gap: 8px; margin: 26px 0 20px; flex-wrap: wrap; }
    .tab {
      border: 1px solid var(--border); background: var(--surface); color: var(--muted);
      font-family: var(--mono); font-size: 12px; padding: 9px 16px; border-radius: 8px; cursor: pointer;
    }
    .tab.active { border-color: var(--good); color: var(--good); background: rgba(52, 211, 153, 0.1); }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
    .kpi-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
    .kpi-val { font-family: var(--mono); font-size: 32px; font-weight: 800; margin: 6px 0 4px; }
    .kpi-sub { font-size: 13px; color: var(--muted); }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 20px; }
    .panel { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 22px; }
    .panel h2 { margin: 0 0 16px; font-size: 16px; letter-spacing: -0.01em; }
    .bar-item { margin-bottom: 13px; }
    .bar-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 5px; }
    .path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
    .badge-cat { font-family: var(--mono); font-size: 10px; padding: 2px 7px; border-radius: 4px; background: rgba(248, 113, 113, 0.14); color: var(--bad); }
    .track { height: 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.07); overflow: hidden; }
    .fill-bad { height: 100%; background: var(--bad); border-radius: 999px; }
    .fill-accent { height: 100%; background: var(--accent); border-radius: 999px; }
    .mono { font-family: var(--mono); }
    .muted { color: var(--muted); }
    .val-good { color: var(--good); }
    .val-bad { color: var(--bad); }
    .val-accent { color: var(--accent); }
    .val-amber { color: var(--amber); }
    .col-chart { display: flex; align-items: flex-end; gap: 10px; height: 210px; padding-top: 24px; }
    .col-bar { flex: 1; display: flex; flex-direction: column; align-items: center; height: 100%; justify-content: flex-end; gap: 6px; }
    .col-val { font-family: var(--mono); font-size: 10px; color: var(--muted); }
    .col-track { width: 100%; max-width: 44px; flex: 1; display: flex; align-items: flex-end; background: rgba(255,255,255,0.04); border-radius: 6px; overflow: hidden; }
    .col-fill { width: 100%; background: linear-gradient(180deg, var(--good), var(--accent)); border-radius: 6px 6px 0 0; }
    .col-lbl { font-family: var(--mono); font-size: 11px; color: var(--muted); }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; }
    pre {
      margin: 0; padding: 16px; border-radius: 10px; background: #06080b; border: 1px solid var(--border);
      font-family: var(--mono); font-size: 12.5px; color: #a7f3d0; overflow-x: auto;
    }
    .view { display: none; }
    .view.active { display: block; }
    .btn {
      display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 8px;
      background: var(--good); color: #041c12; text-decoration: none; font-weight: 700; font-size: 13px;
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div class="brand">
        <span>TokenGuard</span>
        <span class="pill">100% LOCAL · ZERO DEPS · MCP READY</span>
      </div>
      <a class="btn" href="https://github.com/cltstl543/tokenguard" target="_blank" rel="noopener">Star on GitHub ★</a>
    </header>

    <div class="tabs">
      <button class="tab active" data-view="xray">01 · Repo Context X-Ray (${esc(scanReport.repoName)})</button>
      <button class="tab" data-view="spend">02 · Multi-Agent Spend Audit</button>
      <button class="tab" data-view="diet">03 · Generated .claudeignore / .cursorignore Diet</button>
    </div>

    <section class="view active" id="view-xray">
      <div class="kpis">
        <div class="kpi">
          <div class="kpi-label">Projected Context Diet</div>
          <div class="kpi-val val-good">-${s.savingsPercent}%</div>
          <div class="kpi-sub">${esc(formatTokens(s.bloatTokens))} bloat tokens removable</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Before → After Footprint</div>
          <div class="kpi-val">${esc(formatTokens(s.totalTokens))} → <span class="val-good">${esc(formatTokens(s.signalTokens))}</span></div>
          <div class="kpi-sub">${s.bloatFiles} bloat files / ${s.totalFiles} scanned</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Est. Savings / Full Pass</div>
          <div class="kpi-val val-accent">${esc(formatUsd(s.savingsPerPassUsd))}</div>
          <div class="kpi-sub">~${esc(formatUsd(s.estMonthlySavingsUsd))}/mo @ 2 passes/day (${esc(scanReport.model)})</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Context Health Score</div>
          <div class="kpi-val ${scanReport.healthScore >= 80 ? 'val-good' : 'val-bad'}">${scanReport.healthScore}/100 [${esc(scanReport.grade)}]</div>
          <div class="kpi-sub">Ignore files present: ${scanReport.existingIgnoreFiles.length ? esc(scanReport.existingIgnoreFiles.join(', ')) : 'None'}</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <h2>Top Context Bloat Offenders</h2>
          ${offenderRows}
        </div>
        <div class="panel">
          <h2>Token Distribution by Directory</h2>
          ${dirRows}
        </div>
      </div>
    </section>

    <section class="view" id="view-spend">
      <div class="kpis">
        <div class="kpi">
          <div class="kpi-label">Total Audited Spend</div>
          <div class="kpi-val val-good">${esc(formatUsd(sp.totalCostUsd))}</div>
          <div class="kpi-sub">Across ${sp.turns} turns (${spendReport.scannedFiles} local logs)</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Tokens Processed</div>
          <div class="kpi-val val-accent">${esc(formatTokens(sp.totalTokens))}</div>
          <div class="kpi-sub">In: ${esc(formatTokens(sp.inputTokens))} · Out: ${esc(formatTokens(sp.outputTokens))}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Prompt Cache Hit Ratio</div>
          <div class="kpi-val val-amber">${sp.cacheHitPercent}%</div>
          <div class="kpi-sub">${esc(formatTokens(sp.cachedTokens))} tokens served from cache</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="panel">
          <h2>Daily Spend Trend (USD)</h2>
          <div class="col-chart">${dayBars || '<p class="muted">No local session logs found yet.</p>'}</div>
        </div>
        <div class="panel">
          <h2>Breakdown by Coding Agent</h2>
          <table>
            <thead><tr><th>Agent</th><th>Turns</th><th>Tokens</th><th>Cache</th><th>Spend</th></tr></thead>
            <tbody>${agentRows || '<tr><td colspan="5" class="muted">No records</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="view" id="view-diet">
      <div class="panel">
        <h2>Ready-to-Apply Ignore Rules (<code>tokenguard diet --apply</code>)</h2>
        <pre>${esc(ignorePreview)}</pre>
      </div>
    </section>
  </div>

  <script>
    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        btn.classList.add('active');
        document.getElementById('view-' + btn.dataset.view).classList.add('active');
      });
    });
  </script>
</body>
</html>
`;
}
