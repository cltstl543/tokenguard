/**
 * TokenGuard — Universal Agent Skill Installer & MCP Config Helper
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SOURCE_SKILL_DIR = path.resolve(__dirname, '..', 'skills', 'tokenguard');
const CLI_ENTRY = path.resolve(__dirname, '..', 'bin', 'tokenguard.js');

export function resolveSkillTargets(target = 'project', options = {}) {
  const home = options.homeDir || os.homedir();
  const cwd = options.cwd || process.cwd();
  const map = {
    claude: path.join(home, '.claude', 'skills', 'tokenguard'),
    cursor: path.join(home, '.cursor', 'skills', 'tokenguard'),
    codex: path.join(home, '.agents', 'skills', 'tokenguard'),
    antigravity: path.join(home, '.gemini', 'antigravity', 'skills', 'tokenguard'),
    gemini: path.join(home, '.gemini', 'skills', 'tokenguard'),
    project: path.join(cwd, '.agents', 'skills', 'tokenguard'),
  };

  if (target === 'all') {
    return Object.entries(map)
      .filter(([k]) => k !== 'project')
      .map(([name, dir]) => ({ name, dir }));
  }
  if (!map[target]) {
    throw new Error(`Unknown target "${target}". Valid: ${Object.keys(map).join(', ')}, all`);
  }
  return [{ name: target, dir: map[target] }];
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dest, e.name);
    if (e.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

export function installSkill(target = 'project', options = {}) {
  const targets = resolveSkillTargets(target, options);
  for (const t of targets) {
    copyDir(SOURCE_SKILL_DIR, t.dir);
  }
  return {
    installed: targets,
    mcpConfig: {
      mcpServers: {
        tokenguard: {
          command: 'node',
          args: [CLI_ENTRY, 'mcp'],
        },
      },
    },
  };
}
