<div align="center">

# TokenGuard

**别再让隐藏垃圾文件悄悄烧光你的 AI 编程 Token 额度。**

零依赖仓库上下文 X 光扫描 · 多 Agent 离线账单审计 · 一键生成 Context Diet · 原生 Stdio MCP Server

[![在线交互展厅](https://img.shields.io/badge/在线体验-交互式仪表盘-34D399?style=for-the-badge)](https://cltstl543.github.io/tokenguard/)
[![CI](https://github.com/cltstl543/tokenguard/actions/workflows/ci.yml/badge.svg)](https://github.com/cltstl543/tokenguard/actions/workflows/ci.yml)
[![零依赖](https://img.shields.io/badge/运行时依赖-0-38BDF8.svg)](#)
[![100% 本地离线](https://img.shields.io/badge/隐私保护-100%25_离线-10B981.svg)](#)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[English](README.md) | 简体中文

<br />

![TokenGuard 上下文瘦身前后对比](docs/assets/hero-banner.jpg)

</div>

---

## 为什么做 TokenGuard？

每次打开 **Claude Code、Cursor、Codex、Antigravity 或 Gemini CLI** 干活时，高达 **60%–90% 的上下文窗口和账单费用** 往往被仓库里毫无架构价值的“隐形胖子”吃掉：`package-lock.json`、`dist/` 压缩产物、`.map` 文件、几十万 Token 的测试 JSON/CSV、超大 SVG 和第三方 vendor 目录。

**TokenGuard 毫秒级本地解决这一切 —— 零外部依赖、100% 离线隐私安全**：

1. **仓库上下文膨胀 X 光扫描（`tokenguard scan`）**：内置 BPE 校准估算器（精准兼容代码、压缩 JSON 与中文），把仓库拆成「核心信号」与 8 类「上下文垃圾」，打出 `0–100` 健康分并测算可省美金。
2. **一键上下文瘦身（`tokenguard diet --apply`）**：根据本仓库实测结果，自动生成带逐条省 Token 注释的 `.claudeignore`、`.cursorignore`、`.geminiignore` 和 `.agentignore`。
3. **多 Agent 本地离线账单审计（`tokenguard spend`）**：离线扫描本机 Claude Code / Codex / Gemini CLI 会话日志，统计按天消费趋势、分模型开销与 **Prompt Cache 缓存命中率**。
4. **零依赖原生 Stdio MCP Server（`tokenguard mcp`）**：直接接入编码助手，让 AI 在盲读超大文件前先调 `estimate_file_tokens` 自检开销，从源头杜绝 Token 爆炸。

👉 **[立即打开在线交互式仪表盘体验 →](https://cltstl543.github.io/tokenguard/)**

---

## 10 秒一行命令上手（无需手动 Clone）

### Claude Code 原生插件一行安装

```bash
claude plugin install tokenguard --marketplace cltstl543/tokenguard
```

### 全平台一键安装（CLI + Agent Skill + MCP 配置）

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/cltstl543/tokenguard/main/install.sh | sh

# Windows PowerShell
irm https://raw.githubusercontent.com/cltstl543/tokenguard/main/install.ps1 | iex
```

### 常用命令

```bash
# 1. 对任意项目执行上下文 Token 膨胀 X 光扫描
node ~/.tokenguard/bin/tokenguard.js scan /path/to/your-repo

# 2. 在 CI 中加一道上下文膨胀门禁（膨胀占比超 25% 自动报错退出）
node ~/.tokenguard/bin/tokenguard.js scan . --max-bloat-pct 25

# 3. 一键生成并写入定制版 .claudeignore / .cursorignore / .geminiignore / .agentignore
node ~/.tokenguard/bin/tokenguard.js diet /path/to/your-repo --apply

# 4. 100% 离线审计本机多 Agent 消费记录并导出交互式 HTML 仪表盘
node ~/.tokenguard/bin/tokenguard.js spend --html spend-dashboard.html
```

---

## 离线交互式遥测仪表盘

加上 `--html report.html` 即可导出零外部 CDN 依赖的单文件仪表盘：

![TokenGuard 多 Agent 消费与上下文扫描仪表盘](docs/assets/dashboard-preview.jpg)

---

## 原生零依赖 MCP Server 接入

无需安装任何重型 SDK，将以下片段加入 **Claude Code / Cursor / Codex / Antigravity / Gemini CLI** 的 MCP 配置即可生效：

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

内置 3 个实用 MCP 工具：`scan_repo_tokens`（扫描仓库膨胀）、`estimate_file_tokens`（读文件前预检 Token 与费用）、`suggest_context_diet`（生成瘦身 ignore 规则）。

---

## 同系列零依赖 Agent 开源工具（by `cltstl543`）

- **[DeckCraft](https://github.com/cltstl543/deckcraft)** — 把提示词或 Markdown 变成顶级发布会质感的交互式 HTML 演示文稿（12 套 WCAG AAA 设计系统 + 自动化反 AI 塑料味质检器 + 通用 Agent Skill）。

---

## 测试与开源协议

```bash
npm test
npm run build:demo
```

本项目基于 [MIT License](LICENSE) 开源——如果它帮你省下了一笔冤枉的 Token 账单，欢迎点一颗 **★ Star** 支持！
