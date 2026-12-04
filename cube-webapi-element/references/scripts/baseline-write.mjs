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

// ── 批次九（2026-12-05）：F-04 移动端推送设备注册/注销 ──
rep('| F-04 | 移动端推送设备注册/注销 | P2 | 无 | ⬜ |',
  '| F-04 | 移动端推送设备注册/注销 | P2 | `api/notify.ts` registerPushDevice/unregisterPushDevice（按清单口径 `/Notify/RegisterDevice`、`/UnregisterDevice`；deviceCode 前端生成持久化作幂等键）+ `NotifyCenterView` 推送设备卡片（注册/注销开关 + 状态标签 + 端点 404 显式降级指引；NOTIFY_DEVICE_REGISTER_URL 置 null 整卡隐藏） | ✅ |');
// 幂等：若已是批次九产物（重复执行），上面的锚点已不在，允许通过——检查残留 ⬜ F-04 行
if (s.includes('| F-04 | 移动端推送设备注册/注销 | P2 | 无 | ⬜ |')) { console.error('MISS: F-04 row not replaced'); process.exit(1); }

const m = s.match(/\*\*现状汇总（60 条）\*\*：✅ \d+ ／ 🧩 \d+ ／ ⬜ \d+。[^\n]*/);
if (!m) { console.error('MISS summary'); process.exit(1); }
s = s.replace(m[0],
  '**现状汇总（60 条）**：✅ 55 ／ 🧩 5 ／ ⬜ 0。（批次九后：F-04 移动端推送设备注册/注销 → ✅，⬜ 清零。🧩 均为待端点/说明性项：D-03 LOV/地区/时长、H-04 作业/值集、H-06 残项、A-06 说明性、J-02 重试与危险确认规范残项）');

fs.writeFileSync(file, s, 'utf8');
console.log('baseline OK (chars ' + orig.length + ' -> ' + s.length + ')');
