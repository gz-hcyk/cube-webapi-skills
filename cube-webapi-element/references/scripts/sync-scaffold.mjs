#!/usr/bin/env node
/**
 * 整树镜像 assets/core → references/scaffold/src。
 *
 * assets/core 是唯一真相源；本目录 src 是生成物，禁止手改（会被覆盖）。
 * 用法：node scripts/sync-scaffold.mjs   （或 scaffold 内 npm run sync）
 * 退出码 0 = 同步完成。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(here, '..', '..');
const src = path.join(skillRoot, 'assets', 'core');
const dest = path.join(skillRoot, 'references', 'scaffold', 'src');

if (!fs.existsSync(path.join(src, 'main.ts'))) {
  console.error(`[sync-scaffold] 真相源异常：${src} 下没有 main.ts`);
  process.exit(1);
}

fs.rmSync(dest, { recursive: true, force: true });
fs.cpSync(src, dest, { recursive: true });
const count = (function walk(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) n += walk(path.join(dir, e.name));
    else n++;
  }
  return n;
})(dest);
console.log(`[sync-scaffold] 已镜像 ${count} 个文件 → references/scaffold/src`);
