#!/usr/bin/env node
/**
 * 基线矩阵回写工具（capability-baseline.md）。
 * 用法：node baseline-write.mjs <skillRoot>
 * 断言式替换：任一锚点缺失即整体退出（不写盘），防止半截回写。
 * 锚点内容随批次演进；本文件是「基线回写的唯一入口」，勿用 bash 内联 node -e
 * （反引号会被 shell 展开吞掉，历史已踩两次）。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const file = path.join(root, 'references/capability-baseline.md');
let s = fs.readFileSync(file, 'utf8');
const orig = s;
const rep = (a, b) => {
  if (!s.includes(a)) { console.error('MISS: ' + a.slice(0, 80)); process.exit(1); }
  s = s.replace(a, b);
};

// ── 批次八（2026-12-05）：B-10 手机深度适配 + F-03 SSE 补强 ──
rep('| B-10 | 手机深度适配 | P2 | 无 | ⬜ |',
  '| B-10 | 手机深度适配 | P2 | page.css 三层适配（≤768 工具栏折行/搜索全宽；≤640 对话框全屏化/TabBar 横滚/铃铛面板 vw 封顶/iOS safe-area；pointer:coarse 触控目标 36px+）+ viewport-fit=cover + 抽屉侧栏（既有 900px 断点） | ✅ |');
rep('| F-03 | SSE 实时流 + 重连 + 轮询兜底 | P2 | `api/notify.ts`（NOTIFY_STREAM_URL=null 显式降级 + EventSource + 30s 轮询兜底） | ✅ |',
  '| F-03 | SSE 实时流 + 重连 + 轮询兜底 | P2 | `api/notify.ts` 指数退避手动重连（0.5s 起 ×2 封顶 30s，6 次耗尽停并转 failed）+ 连接状态三态回调（connected/reconnecting/failed）+ 铃铛状态点显示 + 可见性感知轮询（后台 2min 降频/回前台立即补拉） | ✅ |');

const m = s.match(/\*\*现状汇总（60 条）\*\*：✅ \d+ ／ 🧩 \d+ ／ ⬜ \d+。[^\n]*/);
if (!m) { console.error('MISS summary'); process.exit(1); }
s = s.replace(m[0],
  '**现状汇总（60 条）**：✅ 54 ／ 🧩 5 ／ ⬜ 1。（批次八后：B-10 手机深度适配 → ✅、F-03 补强指数退避重连+可见性轮询 → ✅。🧩 均为待端点项：D-03 LOV/地区/时长、H-04 作业/值集、H-06 残项、A-06 说明性；⬜ 仅剩 F-04 移动端推送设备注册——依赖与 F-03 同源的未证实端点）');

fs.writeFileSync(file, s, 'utf8');
console.log('baseline OK (chars ' + orig.length + ' -> ' + s.length + ')');
