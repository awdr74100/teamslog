#!/usr/bin/env node
// PostToolUse hook：對 Claude 透過 Edit / Write / MultiEdit 修改的 JS/TS 檔，
// 自動執行 oxc 工具鏈（oxlint --fix + oxfmt）。
// 以 Node 撰寫而非 shell + jq，確保跨平台相容、不依賴外部 CLI。
// 任何狀況都以 exit 0 結束，避免阻擋 Claude 的流程。
import { spawnSync } from 'node:child_process';

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];

function readStdin() {
  return new Promise((resolve) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', () => resolve(''));
  });
}

const raw = await readStdin();

let file;
try {
  file = JSON.parse(raw || '{}')?.tool_input?.file_path;
} catch {
  process.exit(0);
}

if (!file || !EXTENSIONS.some((ext) => file.endsWith(ext))) {
  process.exit(0);
}

const cwd = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const isWindows = process.platform === 'win32';

const run = (args) =>
  spawnSync('pnpm', ['exec', ...args, file], {
    cwd,
    stdio: 'ignore',
    shell: isWindows,
  });

run(['oxlint', '--fix']);
run(['oxfmt']);

process.exit(0);
