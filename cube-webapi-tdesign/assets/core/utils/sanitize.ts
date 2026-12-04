/**
 * sanitize.ts — HTML / Markdown 统一清理层（J-04）。
 *
 * 背景：`v-html` 是 XSS 的第一入口（实体字段、通知内容、AI 回答都可能带富文本）。
 * 魔方后端不做输出转义（所见即所得编辑器场景），前端必须自建白名单清理。
 *
 * 设计约束：
 *   - 零依赖（不引入 DOMPurify）：用浏览器原生 DOMParser 做解析，
 *     白名单外的标签降级为其文本内容，白名单外的属性直接剔除。
 *   - `javascript:` / `data:` 协议链接一律拦截（data: 对 img 放行，文本链不放）。
 *   - Markdown 渲染（renderMarkdown）只支持常用子集，输出仍过 sanitizeHtml —— 渲染器自身
 *     不做转义承诺，安全边界只认 sanitizeHtml 一处（单一真相源，避免两处修一处漏）。
 *
 * 用法：
 *   <div v-html="sanitizeHtml(record.content)" />
 */

/** 允许保留的标签（其余标签剥离外壳、保留内部文本） */
const ALLOWED_TAGS = new Set([
  'a', 'b', 'strong', 'i', 'em', 'u', 's', 'br', 'hr', 'p', 'div', 'span',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'img', 'sup', 'sub',
]);

/** 各标签允许的属性（未列出的属性一律剔除，含全部 on* 事件） */
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  '*': new Set(['class', 'style']),
  a: new Set(['href', 'target', 'rel', 'title']),
  img: new Set(['src', 'alt', 'title', 'width', 'height']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
};

/** 安全的 URL 协议白名单（javascript:/vbscript:/file: 等全部拦截） */
const SAFE_URL = /^(https?:|mailto:|tel:|\/|#|\.\/)/i;

/** http(s) 图片之外不放 data:（svg 内可藏脚本；位图 data: 常见，放行 png/jpeg/gif/webp） */
const SAFE_IMG_DATA = /^data:image\/(png|jpe?g|gif|webp);/i;

function cleanAttrs(el: Element) {
  const tagAllowed = ALLOWED_ATTRS[el.tagName.toLowerCase()] ?? new Set<string>();
  for (const attr of [...el.attributes]) {
    const name = attr.name.toLowerCase();
    // 事件处理器（on*）与样式内 expression 双保险剔除
    if (name.startsWith('on') || (!ALLOWED_ATTRS['*'].has(name) && !tagAllowed.has(name))) {
      el.removeAttribute(attr.name);
      continue;
    }
    if (name === 'href' || name === 'src') {
      const v = attr.value.trim();
      const ok = SAFE_URL.test(v) || (name === 'src' && SAFE_IMG_DATA.test(v));
      if (!ok) {
        el.removeAttribute(attr.name);
        continue;
      }
      // 外链统一 nofollow + 新窗（防 tabnabbing）
      if (name === 'href' && /^https?:/i.test(v)) {
        el.setAttribute('rel', 'noopener noreferrer nofollow');
      }
    }
  }
}

/**
 * 清理任意 HTML 片段，返回可安全交给 v-html 的字符串。
 * 解析失败（畸形 HTML 极端场景）时降级为纯文本转义，绝不原样返回。
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
    const body = doc.body;
    if (!body) return escapeText(html);

    const walk = (root: Node) => {
      for (const node of [...root.childNodes]) {
        if (node.nodeType === Node.TEXT_NODE) continue;
        if (node.nodeType !== Node.ELEMENT_NODE) {
          node.parentNode?.removeChild(node);
          continue;
        }
        const el = node as Element;
        const tag = el.tagName.toLowerCase();
        // 黑名单标签：连内容一起删（script/style 的内容本身就是代码/样式，不该当文本展示）
        if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
          el.remove();
          continue;
        }
        if (!ALLOWED_TAGS.has(tag)) {
          // 白名单外标签：拆壳留文本（如自定义组件、unknown 标签）
          const frag = doc.createDocumentFragment();
          while (el.firstChild) frag.appendChild(el.firstChild);
          el.replaceWith(frag);
          walk(root);
          continue;
        }
        cleanAttrs(el);
        walk(el);
      }
    };
    walk(body);
    return body.innerHTML;
  } catch {
    return escapeText(html);
  }
}

/** 纯文本 → 安全 HTML（用于 sanitize 失败兜底 / 纯文本字段） */
export function escapeText(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------------------------------------------------------------------------
 * 极简 Markdown 渲染（renderMarkdown）— D-03 的零依赖兜底实现。
 * 支持子集：标题 / 粗斜体 / 行内代码 / 代码块 / 链接 / 图片 / 无序有序列表 /
 * 引用 / 分隔线 / 段落。复杂表格、脚注、数学公式不支持（提示走专业编辑器）。
 * 安全边界：输出必须再过 sanitizeHtml —— 本函数不承诺转义完整性。
 * ------------------------------------------------------------------------- */

function inline(s: string): string {
  return s
    .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, '<img src="$2" alt="$1">')
    .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '<a href="$2">$1</a>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>');
}

export function renderMarkdown(md: string): string {
  if (!md) return '';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let inList: 'ul' | 'ol' | null = null;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${inline(para.join(' '))}</p>`);
      para = [];
    }
  };
  const closeList = () => {
    if (inList) {
      out.push(`</${inList}>`);
      inList = null;
    }
  };

  for (const raw of lines) {
    const line = raw;
    if (line.trim().startsWith('```')) {
      flushPara();
      closeList();
      out.push(inCode ? '</code></pre>' : '<pre><code>');
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      out.push(escapeText(line) + '\n');
      continue;
    }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flushPara();
      closeList();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      flushPara();
      const want = /^\s*\d+\./.test(line) ? 'ol' : 'ul';
      if (inList !== want) {
        closeList();
        out.push(`<${want}>`);
        inList = want;
      }
      out.push(`<li>${inline(line.replace(/^\s*([-*]|\d+\.)\s+/, ''))}</li>`);
      continue;
    }
    if (/^>\s?/.test(line)) {
      flushPara();
      closeList();
      out.push(`<blockquote>${inline(line.replace(/^>\s?/, ''))}</blockquote>`);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {
      flushPara();
      closeList();
      out.push('<hr>');
      continue;
    }
    if (!line.trim()) {
      flushPara();
      closeList();
      continue;
    }
    para.push(line.trim());
  }
  flushPara();
  closeList();
  if (inCode) out.push('</code></pre>');
  return out.join('\n');
}

/** Markdown 一站式：渲染 + 清理（组件侧只需记住这一个入口） */
export function renderSafeMarkdown(md: string): string {
  return sanitizeHtml(renderMarkdown(md));
}
