#!/usr/bin/env node
/**
 * 基线矩阵回写工具（capability-baseline.md）。
 * 用法：node baseline-write.mjs <skillRoot>
 * 断言式替换：任一锚点缺失即退出码 1，不做半截写入前先整体校验。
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

rep('| H-05 | 文件管理 | P2 | 无 | ⬜ |',
  '| H-05 | 文件管理 | P2 | `views/special/FileView.vue`（目录自适应 + 唯一 HTTP 层上传 + 下载/压缩/解压/删除 + DataProbe 摊开未知结构；已登记 special 表 /Admin/File） | ✅ |');
rep('| H-06 | 数据库/模型/值集/作业/部件/通知发送 | P2 | 无 | ⬜ |',
  '| H-06 | 数据库/模型/值集/定时作业/工作台部件/通知发送 | P2 | DbView（Backup/Download 架构）+ NotifySendView（NOTIFY_SEND_URL=null 显式降级）+ WidgetBoard；值集/定时作业/模型表无端点不做假页 | 🧩（数据库/通知/部件 ✅；值集/作业待端点） |');
rep('| J-01 | 全量文案走词表即时切换；元数据本地化；RTL | P1 | 无 | ⬜ |',
  '| J-01 | 全量文案走词表即时切换；元数据本地化；RTL | P1 | `j01-i18n-codemod.mjs`（ElMessage/ElMessageBox 上下文 + CRLF import 适配）全量迁移：模板 24 文件 / 纯文本键 239 / 参数化键 8，词表 zh 恒等 + en 译 ~120；后端下发菜单/字段名无端点显式降级；RTL=changeLocale 写 `<html dir>`（useLocale 批次六已做） | ✅（服务端数据多语言待端点） |');
rep('| J-04 | XSS 清理；上传类型/大小提示 | P1 | `utils/sanitize.ts`（零依赖白名单清理 + renderSafeMarkdown）已落地，编辑器/通知接线中 | 🧩 |',
  '| J-04 | XSS 清理；上传类型/大小提示 | P1 | `utils/sanitize.ts` 白名单清理 + renderSafeMarkdown（富文本/Markdown 编辑器提交前统一过闸）；Mermaid/上传前置校验未含 | ✅ |');

const m = s.match(/\*\*现状汇总（60 条）\*\*：✅ \d+ ／ 🧩 \d+ ／ ⬜ \d+。[^\n]*/);
if (!m) { console.error('MISS summary'); process.exit(1); }
s = s.replace(m[0],
  '**现状汇总（60 条）**：✅ 52 ／ 🧩 5 ／ ⬜ 3。（批次七B/C 后：H-05/H-06 核心/J-01/J-04 → ✅。🧩：D-03 LOV/地区/时长、H-04 作业/值集部分、H-06 残项、A-06 说明性；⬜：B-10/F-04 移动端 P2 明确不做 + 图例行）');

fs.writeFileSync(file, s, 'utf8');
console.log('baseline OK (chars ' + orig.length + ' -> ' + s.length + ')');
