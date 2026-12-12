#!/usr/bin/env node
/**
 * 把 shared/blocks/*.md 注入到各技能文档的 <!-- SHARED:xxx --> 标记块内。
 *
 * 设计目标（为什么不是「抽走后只留一行引用」）：
 *   技能是独立安装单元——`~/.workbuddy/skills/cube-webapi-tdesign` 是指向本仓库的 junction。
 *   若技能文档里只写 `../shared/xxx.md`，装上之后该相对路径会解析到 `~/.workbuddy/skills/shared/`，
 *   那里不存在 ⇒ 断链。所以共享内容必须**物理落进**技能文件，shared/ 只作单一维护源。
 *
 * 变量替换：块内可写 {{RENDER_LIST}} / {{RENDER_DETAIL}} / {{RENDER_FILES}} / {{EMPTY_MARK}}，
 *   由 shared/inject-map.json 按「目标技能」取值，两库在同一段算法上只差渲染宿主。
 *
 * 用法：
 *   node shared/scripts/inject-shared.mjs            # 只校验，不写盘（默认；CI 用这个）
 *   node shared/scripts/inject-shared.mjs --write    # 渲染并写盘
 *   node shared/scripts/inject-shared.mjs --check    # 同默认，但差异时退出码 1
 *
 * 退出码：0 = 一致 / 写入成功；1 = 发现漂移或错误。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const blocksDir = path.join(repoRoot, 'shared', 'blocks');
const mapFile = path.join(repoRoot, 'shared', 'inject-map.json');

const argv = process.argv.slice(2);
const WRITE = argv.includes('--write');
const CHECK_MODE = argv.includes('--check') || !WRITE;

// ---------- 前置校验：共享源本身要健康 ----------
if (!fs.existsSync(blocksDir)) {
  console.error(`[inject-shared] 共享块目录不存在：${blocksDir}`);
  process.exit(1);
}
if (!fs.existsSync(mapFile)) {
  console.error(`[inject-shared] 映射文件不存在：${mapFile}`);
  process.exit(1);
}

const injectMap = JSON.parse(fs.readFileSync(mapFile, 'utf8').replace(/^\uFEFF/, ''));
const targets = injectMap.targets;
if (!Array.isArray(targets) || targets.length === 0) {
  console.error('[inject-shared] inject-map.json 缺少 targets 数组');
  process.exit(1);
}

// 加载共享块：文件名 → 内容；块内 SHARED 标记必须与文件名一致
const blocks = new Map();
for (const f of fs.readdirSync(blocksDir)) {
  if (!f.endsWith('.md')) continue;
  const key = f.replace(/\.md$/, '');
  const raw = fs.readFileSync(path.join(blocksDir, f), 'utf8').replace(/^\uFEFF/, '');

  const openTag = `<!-- SHARED:${key} -->`;
  const closeTag = `<!-- /SHARED:${key} -->`;
  if (!raw.includes(openTag) || !raw.trimEnd().endsWith(closeTag)) {
    console.error(`[inject-shared] 块标记不规范：${f} 应以 ${openTag} 开头、以 ${closeTag} 结尾`);
    process.exit(1);
  }
  blocks.set(key, raw);
}

// 校验每个 target 声明的 block 都存在
for (const t of targets) {
  for (const b of t.blocks ?? []) {
    if (!blocks.has(b)) {
      console.error(`[inject-shared] ${t.name} 引用了不存在的共享块：${b}`);
      process.exit(1);
    }
  }
}

// ---------- 反向校验：vars 是否与块内实际用到的变量一一对应 ----------
// 多声明（声明了但块里没用）说明映射表在腐化；少声明会在渲染时被抓到。
for (const t of targets) {
  const used = new Set();
  for (const key of t.blocks ?? []) {
    for (const m of blocks.get(key).matchAll(/\{\{([A-Z0-9_]+)\}\}/g)) used.add(m[1]);
  }
  const declared = new Set(Object.keys(t.vars ?? {}));
  const extra = [...declared].filter((k) => !used.has(k));
  if (extra.length) {
    console.warn(`[inject-shared] 警告：${t.name} 声明了未使用的变量 ${extra.join(', ')}（可从 inject-map.json 删除）`);
  }
}

// ---------- 渲染 ----------
// vars 从 inject-map.json 直接取，不做白名单 —— 新增变量只改 json，不改脚本。
// 但每个 target 必须声明齐块内用到的全部变量，缺一个就报错（防止拼错变量名后静默留占位符）。
const varsOf = (target) => ({ ...(target.vars ?? {}) });

function renderBlock(key, target) {
  let body = blocks.get(key);
  const v = varsOf(target);
  body = body.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, name) => {
    if (!(name in v)) {
      console.error(`[inject-shared] 未知变量 ${m}（在块 ${key}，目标 ${target.name}）`);
      console.error(`            请到 shared/inject-map.json 的 ${target.name}.vars 里补声明`);
      process.exit(1);
    }
    return v[name];
  });
  return body;
}

/**
 * 把一个标记块替换为渲染结果。
 * 用「找开标记 → 找对应闭标记」的定位法，而不是正则贪婪匹配，
 * 避免同文件内多个块互相吞并。
 *
 * ★ rendered 必须**先归一到目标文件的换行风格**再插入：共享块源文件恒为 LF，
 *   若直接塞进 CRLF 文件，写盘时统一转 CRLF，下次读回比较就会因块内外换行不一致而永远「漂移」。
 */
function replaceBlock(text, key, rendered, fileLabel, nl) {
  const openTag = `<!-- SHARED:${key} -->`;
  const closeTag = `<!-- /SHARED:${key} -->`;

  const start = text.indexOf(openTag);
  if (start < 0) return { text, changed: false, found: false };
  if (text.indexOf(openTag, start + 1) >= 0) {
    console.error(`[inject-shared] ${fileLabel}: ${openTag} 出现多次，无法定位`);
    process.exit(1);
  }
  const end = text.indexOf(closeTag, start);
  if (end < 0) {
    console.error(`[inject-shared] ${fileLabel}: 找到 ${openTag} 但缺少 ${closeTag}`);
    process.exit(1);
  }
  const body = rendered.trimEnd().replace(/\r\n/g, '\n').split('\n').join(nl);
  const after = text.slice(end + closeTag.length);
  const replaced = text.slice(0, start) + body + after;
  return { text: replaced, changed: replaced !== text, found: true };
}

// ---------- 执行 ----------
let totalChanged = 0;
const changedFiles = [];

for (const target of targets) {
  const filePath = path.join(repoRoot, target.file);
  if (!fs.existsSync(filePath)) {
    console.error(`[inject-shared] 目标文件不存在：${target.file}`);
    process.exit(1);
  }

  const original = fs.readFileSync(filePath, 'utf8');
  const eol = original.includes('\r\n') ? '\r\n' : '\n';

  let text = original;
  for (const key of target.blocks ?? []) {
    const rendered = renderBlock(key, target);
    const r = replaceBlock(text, key, rendered, target.file, eol);
    if (!r.found) {
      console.error(`[inject-shared] ${target.file}: 未找到标记块 ${key}（需先手工建好首尾标记）`);
      process.exit(1);
    }
    if (r.changed) text = r.text;
  }

  if (text !== original) {
    totalChanged++;
    changedFiles.push(target.file);
    if (WRITE) {
      // 保持目标文件原有换行风格（仓库内 CRLF/LF 混存，写错会让 diff 显示整文件重写）
      const body = eol === '\r\n'
        ? text.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n')
        : text.replace(/\r\n/g, '\n');
      fs.writeFileSync(filePath, body, 'utf8');
      console.log(`[inject-shared] 已更新 ${target.file}（${(target.blocks ?? []).length} 块，${eol === '\r\n' ? 'CRLF' : 'LF'}）`);
    } else {
      console.log(`[inject-shared] 漂移 ${target.file} —— 与 shared/blocks 不一致`);
    }
  }
}

// ---------- 反向校验：有没有孤儿块（shared 里有、但没人注入） ----------
const claimed = new Set(targets.flatMap((t) => t.blocks ?? []));
const orphans = [...blocks.keys()].filter((k) => !claimed.has(k));
if (orphans.length) {
  console.warn(`[inject-shared] 警告：以下共享块未被任何目标引用：${orphans.join(', ')}`);
}

if (totalChanged === 0) {
  console.log(`[inject-shared] ✓ ${targets.length} 个目标文件全部与 shared/blocks 一致（${blocks.size} 个共享块）`);
  process.exit(0);
}

if (WRITE) {
  console.log(`[inject-shared] ✓ 写入完成，共 ${totalChanged} 个文件`);
  process.exit(0);
}

console.error(`[inject-shared] ✗ ${totalChanged} 个文件与共享源不一致：${changedFiles.join(', ')}`);
console.error('            运行 `node shared/scripts/inject-shared.mjs --write` 修复；');
console.error('            若改动本应属于技能专属内容，请把它移出 SHARED 标记块。');
process.exit(CHECK_MODE ? 1 : 0);
