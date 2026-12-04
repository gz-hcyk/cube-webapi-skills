#!/usr/bin/env node
/**
 * J-01 i18n codemod（v2，安全版）：把 scaffold 源码中的硬编码中文 UI 文案迁到 vue-i18n。
 *
 * v1 的三处缺陷已修：
 *   ① 属性正则用 (?<![:@]) 排除已绑定属性（v1 给 :header="..." 又加了个冒号 → 语法错误）
 *   ② 文本节点扫描在「掩码副本」上进行：属性值与注释全部置空，杜绝 `>` 出现在
 *      属性表达式内（如 :disabled="countdown > 0"）造成的跨代码误匹配
 *   ③ 插值 {{ expr }} 里的中文字符串不再整体参数化，而是只把 expr 内的中文字面量
 *      包成 $t('...')（如 {{ x ? '下载/查看' : '-' }} → {{ x ? $t('下载/查看') : '-' }}）
 *
 * 覆盖面：
 *   ① 静态展示属性（placeholder/label/title/content/message/tip/header/text/empty/append）="中文"
 *   ② 绑定属性 :attr="expr 含中文字面量" → expr 内字面量包 $t
 *   ③ 纯中文文本节点 → {{ $t('中文') }}
 *   ④ 混合文本节点（文本+插值 ≤4 个）→ 命名参数 {p1..pn}，插值内中文字面量同样包 $t
 *   ⑤ 插值-only 节点 → 仅包 expr 内中文字面量
 *   ⑥ .vue 脚本层：MessagePlugin/DialogPlugin 消息、throw new Error('中文')
 *   ⑦ .ts（api/stores/utils）：仅 throw new Error('中文')
 *
 * 不碰：注释、模板字面量（`...`）、BRAND 类配置对象（手工迁）、含 . @ | { } 的纯文本键
 * （{pN} 参数占位除外）→ 输出 manual 清单。键 = 中文原文（自然键），zh 值恒等；
 * en 词表按内置字典补充，未命中键运行时回退 zh_CN 原文。
 *
 * 用法：node references/scripts/j01-i18n-codemod.mjs [srcDir]
 */
import fs from 'node:fs';
import path from 'node:path';

const srcDir = path.resolve(process.argv[2] ?? 'references/scaffold/src');
const ZH_PATH = path.join(srcDir, 'locales/lang/zh_CN.json');
const EN_PATH = path.join(srcDir, 'locales/lang/en_US.json');

const EN_DICT = {
  '新增': 'Add', '编辑': 'Edit', '删除': 'Delete', '批量删除': 'Delete Selected', '删除全部': 'Delete All',
  '清空': 'Clear', '取消': 'Cancel', '确定': 'OK', '确认清空': 'Confirm Clear', '保存': 'Save',
  '搜索': 'Search', '重置': 'Reset', '刷新': 'Refresh', '导入': 'Import', '导出': 'Export',
  '操作': 'Actions', '列设置': 'Columns', '恢复默认': 'Restore Defaults', '查看全部': 'View All',
  '标记已读': 'Mark as Read', '全部已读': 'Mark All Read', '发布通知': 'Publish Notice',
  '返回登录': 'Back to Login', '返回': 'Back', '登录': 'Sign In', '注册': 'Sign Up',
  '退出登录': 'Sign Out', '个人资料': 'Profile', '主题': 'Theme', '语言': 'Language',
  '布局': 'Layout', '通知': 'Notifications', '消息中心': 'Message Center', '已读': 'Read',
  '未读': 'Unread', '全部': 'All', '分类': 'Category', '标题': 'Title', '内容': 'Content',
  '时间': 'Time', '关键字': 'Keyword', '账号': 'Username', '密码': 'Password',
  '验证码': 'Verification Code', '手机号': 'Mobile', '邮箱': 'Email', '租户': 'Tenant',
  '加载中': 'Loading', '请稍候': 'Please wait', '创建账号': 'Create Account',
  '忘记密码': 'Forgot Password', '第三方登录': 'Third-party Sign-in', '请输入': 'Please enter',
  '请选择': 'Please select', '上移': 'Move Up', '下移': 'Move Down', '启用': 'Enabled',
  '禁用': 'Disabled', '关闭': 'Close', '复制': 'Copy', '已复制': 'Copied', '详情': 'Details',
  '更多': 'More', '展开': 'Expand', '收起': 'Collapse', '首页': 'Home', '工作台': 'Dashboard',
  '菜单': 'Menu', '设置': 'Settings', '保存成功': 'Saved', '删除成功': 'Deleted',
  '操作成功': 'Success', '发布': 'Publish', '发送': 'Send', '图表': 'Chart', '预览': 'Preview',
  '格式化': 'Format', '压缩': 'Minify', '树视图': 'Tree View', '收起树': 'Collapse Tree',
  'JSON 合法': 'Valid JSON', '下载/查看': 'Download / View', '选择': 'Select', '选择数据': 'Select Data',
  '全选': 'Select All', '处理': 'Process', '无数据': 'No data', '暂无数据': 'No data',
  '加载失败': 'Load failed', '请求失败': 'Request failed', '没有访问权限': 'Access denied',
  '批量删除（{p1}）': 'Delete Selected ({p1})', '删除（{p1}）': 'Delete ({p1})',
  '已选{p1}': '{p1} selected', '共{p1}条': '{p1} total', '{p1}字符': '{p1} chars', '{p1}字': '{p1} chars',
  '{p1}未读': '{p1} unread', '小{p1}px': 'S {p1}px', '中{p1}px': 'M {p1}px', '大{p1}px': 'L {p1}px',
  '超大{p1}px': 'XL {p1}px', '{p1}px 魔方': '{p1}px Cube', '问点什么吧。当前页面：{p1}': 'Ask something. Current page: {p1}',
  '获取验证码': 'Get Code', '发送验证码': 'Send Code', '重新发送': 'Resend', '秒后重发': 's to resend',
  '确认删除': 'Confirm Delete', '确认清空该表？': 'Clear this table?',
  '删除当前查询条件匹配的全部记录': 'Delete ALL records matching the current query',
  '请先设置筛选条件': 'Set query conditions first',
  '通知（端点未连通）': 'Notifications (endpoint unreachable)',
  '会话已过期，请重新登录': 'Session expired, please sign in again',
  '正在校验授权信息…': 'Verifying authorization…',
  '登录成功，正在进入工作台…': 'Signed in, entering workspace…',
  '已登录，正在进入工作台…': 'Signed in, entering workspace…',
  '该第三方账号尚未绑定本地账号，请先注册。': 'This third-party identity is not linked yet. Please register first.',
  '未收到授权信息，请重新登录': 'No authorization payload received, please sign in again',
  '授权信息仅用于登录校验': 'Authorization is used for sign-in verification only',
  '不会读取第三方账号的其他数据': 'No other third-party account data will be read',
  '如需解绑请前往个人资料': 'To unlink, go to Profile',
  '正在完成第三方登录': 'Completing third-party sign-in',
  '正在校验授权结果': 'Verifying authorization result',
  '正在校验授权信息，请稍候。': 'Verifying authorization, please wait.',
};

const isZh = (s) => /[\u4e00-\u9fff]/.test(s);
const hasForbidden = (s) => /[.@|{}]/.test(s); // {pN} 占位不进纯键
const escKey = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

function walk(dir, out = []) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      if (f === 'locales' || f === 'node_modules') continue;
      walk(p, out);
    } else if (/\.(vue|ts)$/.test(f)) out.push(p);
  }
  return out;
}

function commentRanges(s) {
  const ranges = [];
  const re = /<!--[\s\S]*?-->|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;
  let m;
  while ((m = re.exec(s))) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}
const inRanges = (ranges, pos) => ranges.some(([a, b]) => pos >= a && pos < b);

const keys = new Set();
const paramKeys = new Map();
const manual = [];
const filesUsingScriptT = new Set();
let changedFiles = 0;

const addKey = (k) => {
  if (!isZh(k) || hasForbidden(k)) return false;
  keys.add(k);
  return true;
};

/** 表达式内的中文字符串字面量 → $t('...')；模板字面量/特殊字符键 → 原样 + manual */
function wrapExprLiterals(expr, file, ctx) {
  if (expr.includes('`')) {
    manual.push(`${file}: ${ctx} 模板字面量未迁：${expr.slice(0, 40)}`);
    return expr;
  }
  return expr.replace(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g, (mm, k) => {
    if (!addKey(k)) {
      manual.push(`${file}: ${ctx} 字面量"${k.slice(0, 24)}"（特殊字符，未迁）`);
      return mm;
    }
    return `$t('${escKey(k)}')`;
  });
}

function processVue(file, src) {
  const tplStart = src.indexOf('<template>');
  const scriptStart = src.indexOf('<script');
  if (tplStart !== 0 || scriptStart < 0) return src;
  const tplEnd = src.lastIndexOf('</template>', scriptStart);
  if (tplEnd < 0) return src;
  let tpl = src.slice(0, tplEnd + '</template>'.length);
  let rest = src.slice(tplEnd + '</template>'.length);
  const origTpl = tpl;

  const cRanges = commentRanges(tpl);
  // 属性值区间（真实 tpl 上）：`attr="value"`（含 : 绑定 / @ 事件 / v- 指令）
  const attrRanges = [];
  {
    const re = /[\w:@.\-\[\]]+="[^"\n]*"/g;
    let m;
    while ((m = re.exec(tpl))) attrRanges.push([m.index, m.index + m[0].length]);
  }

  // ── ⑤b 插值-only 节点（真实 tpl 上）：{{ expr 含中文字面量 }} → expr 内字面量包 $t ──
  {
    const re = /\{\{([^{}]*[\u4e00-\u9fff][^{}]*)\}\}/g;
    const edits = [];
    let m;
    while ((m = re.exec(tpl))) {
      if (inRanges(cRanges, m.index)) continue;
      if (attrRanges.some(([a, b]) => m.index >= a && m.index < b)) continue; // 属性内表达式走 ②
      const wrapped = wrapExprLiterals(m[1], file, '插值');
      if (wrapped !== m[1]) edits.push({ idx: m.index, len: m[0].length, rep: `{{${wrapped}}}` });
    }
    for (const e of edits.reverse()) tpl = tpl.slice(0, e.idx) + e.rep + tpl.slice(e.idx + e.len);
  }

  // ── ③④⑤ 纯文本 / 混合文本节点（掩码上定位，真实串上替换） ──
  {
    // 掩码副本：注释 + 属性值 + 插值内部 全部置空（保长度），
    // 杜绝 `>` 出现在属性/插值表达式内（如 :disabled="countdown > 0"）造成的跨代码误匹配
    // 注：⑤b 已改写 tpl，注释区间须在当前 tpl 上重算
    const cR4 = commentRanges(tpl);
    let mask = tpl;
    for (const [a, b] of cR4) mask = mask.slice(0, a) + ' '.repeat(b - a) + mask.slice(b);
    mask = mask.replace(/[\w:@.\-\[\]]+="[^"\n]*"/g, (m) => ' '.repeat(m.length));
    mask = mask.replace(/\{\{[\s\S]*?\}\}/g, (m) => m.slice(0, 2) + ' '.repeat(m.length - 4) + m.slice(-2));
    const re = />([^<>]*[\u4e00-\u9fff][^<>]*)</g;
    const edits = [];
    let m;
    while ((m = re.exec(mask))) {
      const inner = tpl.slice(m.index + 1, m.index + 1 + m[1].length); // 真实内容
      if (!inner.trim()) continue;
      const parts = inner.split(/\{\{|\}\}/);
      const texts = parts.filter((_, i) => i % 2 === 0);
      const exprs = parts.filter((_, i) => i % 2 === 1);
      if (exprs.length > 4) {
        manual.push(`${file}: 文本"${inner.trim().slice(0, 24)}…"（插值过多，未迁）`);
        continue;
      }
      const outsideHasZh = texts.some(isZh);
      if (!outsideHasZh) continue; // 插值-only 已由 ⑤b 处理
      // ③④ 纯文本 / 混合
      const key = texts.map((p, i) => p.trim() + (i < exprs.length ? `{p${i + 1}}` : '')).join('');
      if (/\n/.test(key)) {
        manual.push(`${file}: 跨行文本"${key.trim().slice(0, 24)}…"（未迁，人工处理）`);
        continue;
      }
      const keyCore = key.replace(/\{p\d\}/g, '');
      if (hasForbidden(keyCore) || /[<>]/.test(keyCore)) {
        manual.push(`${file}: 文本"${keyCore.slice(0, 24)}"（特殊字符，未迁）`);
        continue;
      }
      if (exprs.length === 0) {
        if (!addKey(key)) continue;
        const rep = inner.replace(key, `{{ $t('${escKey(key)}') }}`);
        edits.push({ idx: m.index + 1, len: m[1].length, rep });
      } else {
        paramKeys.set(key, exprs);
        const params = exprs.map((e, i) => `p${i + 1}: ${e.trim()}`).join(', ');
        // 注意：文本已并入键（key 含 {pN} 占位），整节点只输出一个插值，勿把文本再拼回去（会双重渲染）
        const rep = `{{ $t('${escKey(key)}', { ${params} }) }}`;
        edits.push({ idx: m.index + 1, len: m[1].length, rep });
      }
    }
    for (const e of edits.reverse()) tpl = tpl.slice(0, e.idx) + e.rep + tpl.slice(e.idx + e.len);
  }

  // ── ② 绑定属性：expr 内中文字面量包 $t（文本节点改写后跑；跳过已含 $t( 的值防嵌套） ──
  {
    const cR2 = commentRanges(tpl);
    const re = /(:[\w.\-]+)="([^"\n]*[\u4e00-\u9fff][^"\n]*)"/g;
    const edits = [];
    let m;
    while ((m = re.exec(tpl))) {
      if (inRanges(cR2, m.index)) continue;
      if (m[2].includes('$t(')) continue;
      const wrapped = wrapExprLiterals(m[2], file, `绑定属性 ${m[1]}`);
      if (wrapped !== m[2]) edits.push({ idx: m.index, len: m[0].length, rep: `${m[1]}="${wrapped}"` });
    }
    for (const e of edits.reverse()) tpl = tpl.slice(0, e.idx) + e.rep + tpl.slice(e.idx + e.len);
  }

  // ── ① 静态展示属性：attr="中文" → :attr="$t('中文')" ──
  {
    const cR3 = commentRanges(tpl);
    const re = /(?<![:@.])\b(placeholder|label|title|content|message|tip|header|text|empty|append)="([^"\n]*[\u4e00-\u9fff][^"\n]*)"/g;
    const edits = [];
    let m;
    while ((m = re.exec(tpl))) {
      if (inRanges(cR3, m.index)) continue;
      const val = m[2];
      if (!addKey(val)) {
        manual.push(`${file}: 属性 ${m[1]}="${val.slice(0, 24)}"（特殊字符，未迁）`);
        continue;
      }
      edits.push({ idx: m.index, len: m[0].length, rep: `:${m[1]}="$t('${escKey(val)}')"` });
    }
    for (const e of edits.reverse()) tpl = tpl.slice(0, e.idx) + e.rep + tpl.slice(e.idx + e.len);
  }

  // ── ⑥ 脚本层安全上下文 ──
  const scriptRanges = commentRanges(rest);
  const wrapCtx = (re, make) => {
    const edits = [];
    let m;
    while ((m = re.exec(rest))) {
      if (inRanges(scriptRanges, m.index)) continue;
      const rep = make(m);
      if (rep && rep !== m[0]) edits.push({ idx: m.index, len: m[0].length, rep });
    }
    for (const e of edits.reverse()) rest = rest.slice(0, e.idx) + e.rep + rest.slice(e.idx + e.len);
    return edits.length;
  };
  wrapCtx(/\b(MessagePlugin|DialogPlugin)\.(success|error|warning|info)\((?:\s*([\w$?.[\]]+\s*\|\|\s*))?'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g, (m) => {
    if (!addKey(m[4])) return null;
    filesUsingScriptT.add(file);
    return `${m[1]}.${m[2]}(${m[3] ?? ''}t('${escKey(m[4])}')`;
  });
  wrapCtx(/throw new Error\('([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g, (m) => {
    if (!addKey(m[1])) return null;
    filesUsingScriptT.add(file);
    return `throw new Error(t('${escKey(m[1])}')`;
  });

  // 补 import t
  if (filesUsingScriptT.has(file) && !/import\s*\{[^}]*\bt\b[^}]*\}\s*from\s*'@\/locales'/.test(rest)) {
    rest = rest.replace(/(<script setup lang="ts">\n)/, `$1import { t } from '@/locales';\n`);
  }

  if (tpl !== origTpl || rest !== src.slice(tplEnd + '</template>'.length)) changedFiles++;
  return tpl + rest;
}

function processTs(file, src) {
  const ranges = commentRanges(src);
  const re = /throw new Error\('([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g;
  const edits = [];
  let m;
  while ((m = re.exec(src))) {
    if (inRanges(ranges, m.index)) continue;
    if (!addKey(m[1])) {
      manual.push(`${file}: Error("${m[1].slice(0, 24)}…")（特殊字符，未迁）`);
      continue;
    }
    edits.push({ idx: m.index, len: m[0].length, rep: `throw new Error(t('${escKey(m[1])}')` });
    filesUsingScriptT.add(file);
  }
  let out = src;
  for (const e of edits.reverse()) out = out.slice(0, e.idx) + e.rep + out.slice(e.idx + e.len);
  if (edits.length && !/import\s*\{[^}]*\bt\b[^}]*\}\s*from\s*'@\/locales'/.test(out)) {
    out = out.replace(/^(import[^\n]*\n)/m, `$1import { t } from '@/locales';\n`);
  }
  if (edits.length) changedFiles++;
  return out;
}

// ─── 主流程 ───
for (const f of walk(srcDir)) {
  const src = fs.readFileSync(f, 'utf8');
  const next = f.endsWith('.vue') ? processVue(f, src) : processTs(f, src);
  if (next !== src) fs.writeFileSync(f, next, 'utf8');
}

// ─── 词表写入 ───
const zh = JSON.parse(fs.readFileSync(ZH_PATH, 'utf8'));
const en = JSON.parse(fs.readFileSync(EN_PATH, 'utf8'));
let zhAdded = 0, enAdded = 0;
const allKeys = [...keys, ...paramKeys.keys()];
for (const k of allKeys) {
  if (!(k in zh)) { zh[k] = k; zhAdded++; }
  if (EN_DICT[k] && !(k in en)) { en[k] = EN_DICT[k]; enAdded++; }
}
fs.writeFileSync(ZH_PATH, JSON.stringify(zh, null, 2) + '\n', 'utf8');
fs.writeFileSync(EN_PATH, JSON.stringify(en, null, 2) + '\n', 'utf8');

console.log(`改动文件 ${changedFiles}；纯文本键 ${keys.size}；参数化键 ${paramKeys.size}（zh +${zhAdded} / en +${enAdded}）`);
console.log('参数化键:', [...paramKeys.keys()].join(' | ') || '无');
console.log('\n=== manual（人工处理）===');
for (const m of manual) console.log(' -', m.slice(m.indexOf('src') > 0 ? m.indexOf('src') + 4 : 0));
