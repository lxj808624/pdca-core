#!/usr/bin/env node
// 一键准备本地环境：检查 Node 版本 → 装前后端依赖 → 构建前端。
// 用法：npm run setup （之后 npm start）
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [maj, min] = process.versions.node.split('.').map(Number);
const ok = maj > 24 || maj === 24 || (maj === 23 && min >= 4) || (maj === 22 && min >= 13);
console.log(`Node ${process.versions.node}`);
if (!ok) {
  console.error('需要 Node.js 22.13+（或 23.4+ / 24+），因为依赖内置 node:sqlite。');
  process.exit(1);
}

const run = (cmd, cwd = root) => {
  console.log(`\n$ ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
};

if (!existsSync(resolve(root, 'node_modules'))) run('npm install');
else console.log('· 后端依赖已安装，跳过');

if (!existsSync(resolve(root, 'client/node_modules'))) run('npm install', resolve(root, 'client'));
else console.log('· 前端依赖已安装，跳过');

run('npm run build');

console.log(`\n完成。下一步：
  npm start                 # 打开 http://localhost:3000
  npm run seed:demo         # 想先看有数据的样子
公网部署请看 README「部署到公网」。`);
