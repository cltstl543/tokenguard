/**
 * TokenGuard — Zero-Dependency Native Stdio MCP Server (JSON-RPC 2.0)
 *
 * Exposes 3 token-awareness tools to Claude Code, Cursor, Codex,
 * Antigravity, and Gemini CLI over newline-delimited JSON-RPC stdio:
 *   - scan_repo_tokens
 *   - estimate_file_tokens
 *   - suggest_context_diet
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { scanRepository } from './scanner.js';
import { estimateTokens, estimateCostUsd, formatTokens } from './estimator.js';
import { buildDietRules, renderIgnoreFile } from './diet.js';

export const MCP_TOOLS = [
  {
    name: 'scan_repo_tokens',
    description:
      'X-ray a repository to measure total token footprint, identify hidden context bloat (lockfiles, bundles, fixtures, build dirs), and compute projected token savings.',
    inputSchema: {
      type: 'object',
      properties: {
        directory: {
          type: 'string',
          description: 'Absolute or relative path to the repository directory (defaults to cwd).',
        },
        model: {
          type: 'string',
          description: 'Pricing model baseline (e.g. claude-sonnet, claude-opus, gpt-5, gemini-pro).',
        },
      },
    },
  },
  {
    name: 'estimate_file_tokens',
    description:
      'Check the BPE token count and input cost of specific files BEFORE loading them into the agent context window.',
    inputSchema: {
      type: 'object',
      properties: {
        paths: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of file paths to measure.',
        },
        model: {
          type: 'string',
          description: 'Pricing model baseline (default: claude-sonnet).',
        },
      },
      required: ['paths'],
    },
  },
  {
    name: 'suggest_context_diet',
    description:
      'Generate tailored .claudeignore / .cursorignore / .geminiignore rules annotated with exact token savings for the given repository.',
    inputSchema: {
      type: 'object',
      properties: {
        directory: {
          type: 'string',
          description: 'Repository directory to analyze (defaults to cwd).',
        },
      },
    },
  },
];

export function handleMcpRequest(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params = {} } = msg;

  // Notifications have no id and require no response
  if (id === undefined && method && method.startsWith('notifications/')) {
    return null;
  }

  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });

  try {
    if (method === 'initialize') {
      return ok({
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'tokenguard', version: '1.0.0' },
      });
    }

    if (method === 'ping') {
      return ok({});
    }

    if (method === 'tools/list') {
      return ok({ tools: MCP_TOOLS });
    }

    if (method === 'tools/call') {
      const toolName = params.name;
      const args = params.arguments || {};

      if (toolName === 'scan_repo_tokens') {
        const report = scanRepository(args.directory || process.cwd(), {
          model: args.model || 'claude-sonnet',
        });
        const compact = {
          repoName: report.repoName,
          healthScore: report.healthScore,
          grade: report.grade,
          summary: report.summary,
          bloatByCategory: report.bloatByCategory,
          topOffenders: report.topOffenders.slice(0, 10),
        };
        return ok({
          content: [{ type: 'text', text: JSON.stringify(compact, null, 2) }],
        });
      }

      if (toolName === 'estimate_file_tokens') {
        const paths = Array.isArray(args.paths) ? args.paths : [];
        const model = args.model || 'claude-sonnet';
        const results = paths.map((p) => {
          const resolved = path.resolve(p);
          if (!fs.existsSync(resolved)) {
            return { path: p, error: 'File not found' };
          }
          const raw = fs.readFileSync(resolved, 'utf8');
          const tokens = estimateTokens(raw, path.extname(resolved));
          const costUsd = estimateCostUsd({ inputTokens: tokens, model });
          return {
            path: p,
            bytes: Buffer.byteLength(raw, 'utf8'),
            tokens,
            formatted: formatTokens(tokens),
            estimatedInputCostUsd: costUsd,
            warning: tokens > 15_000 ? 'Large file (>15K tokens) — consider reading targeted line ranges.' : null,
          };
        });
        return ok({
          content: [{ type: 'text', text: JSON.stringify({ model, results }, null, 2) }],
        });
      }

      if (toolName === 'suggest_context_diet') {
        const report = scanRepository(args.directory || process.cwd());
        const rules = buildDietRules(report);
        const ignoreContent = renderIgnoreFile(report, rules);
        return ok({
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  repoName: report.repoName,
                  savingsPercent: report.summary.savingsPercent,
                  savedTokens: report.summary.bloatTokens,
                  ignoreFilePreview: ignoreContent,
                },
                null,
                2
              ),
            },
          ],
        });
      }

      return err(-32601, `Unknown tool: ${toolName}`);
    }

    return err(-32601, `Method not found: ${method}`);
  } catch (e) {
    return err(-32000, e.message || 'Internal MCP server error');
  }
}

export function startMcpStdioServer(input = process.stdin, output = process.stdout) {
  const rl = readline.createInterface({ input, crlfDelay: Infinity });
  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed);
      const reply = handleMcpRequest(msg);
      if (reply) {
        output.write(JSON.stringify(reply) + '\n');
      }
    } catch {
      // Ignore non-JSON framing headers if client sends Content-Length lines
    }
  });
  return rl;
}
