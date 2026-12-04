<template>
  <!--
    MarkdownEditor — Markdown 编辑器（D-03，itemType=markdown）。
    三档视图：编辑 / 预览 / 分栏（默认分栏）。预览走 renderSafeMarkdown（渲染 + 清理一体）。
    「插入」工具条提供常用语法，避免用户记符号。
  -->
  <div class="md-editor">
    <div class="md-toolbar">
      <t-tabs v-model="view" :bordered="false" class="md-tabs">
        <t-tab-panel value="split" :label="$t('分栏')" />
        <t-tab-panel value="edit" :label="$t('编辑')" />
        <t-tab-panel value="preview" :label="$t('预览')" />
      </t-tabs>
      <div v-if="!disabled && view !== 'preview'" class="md-inserts">
        <t-tooltip v-for="s in snippets" :key="s.label" :content="s.tip">
          <button type="button" class="md-btn" @mousedown.prevent="insert(s.text)">{{ s.label }}</button>
        </t-tooltip>
      </div>
      <span class="md-count">{{ $t('{p1}字符', { p1: modelValue.length }) }}</span>
    </div>

    <div class="md-body" :class="view">
      <textarea
        v-if="view !== 'preview'"
        ref="ta"
        class="md-input"
        :value="modelValue"
        :disabled="disabled"
        :placeholder="placeholder"
        spellcheck="false"
        @input="onInput"
      />
      <div v-if="view !== 'edit'" class="md-preview" v-html="html" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { renderSafeMarkdown } from '@/utils/sanitize';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', disabled: false, placeholder: '支持 Markdown 语法（# 标题、**粗体**、- 列表、```代码块）' },
);
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>();

const view = ref<'split' | 'edit' | 'preview'>('split');
const ta = ref<HTMLTextAreaElement | null>(null);

const html = computed(() => renderSafeMarkdown(props.modelValue || ''));

const snippets = [
  { label: 'H2', tip: '二级标题', text: '\n## 标题\n' },
  { label: 'B', tip: '粗体', text: '**粗体**' },
  { label: 'I', tip: '斜体', text: '*斜体*' },
  { label: '•', tip: '无序列表', text: '\n- 项目一\n- 项目二\n' },
  { label: '1.', tip: '有序列表', text: '\n1. 第一步\n2. 第二步\n' },
  { label: '`', tip: '行内代码', text: '`code`' },
  { label: '{ }', tip: '代码块', text: '\n```\n代码\n```\n' },
  { label: '🔗', tip: '链接', text: '[文字](https://example.com)' },
  { label: '▦', tip: '引用', text: '\n> 引用内容\n' },
] as const;

function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLTextAreaElement).value);
}

/** 在光标处插入片段，并保持焦点在插入点之后 */
function insert(text: string) {
  const el = ta.value;
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  const next = el.value.slice(0, start) + text + el.value.slice(end);
  emit('update:modelValue', next);
  requestAnimationFrame(() => {
    el.focus();
    el.selectionStart = el.selectionEnd = start + text.length;
  });
}
</script>

<style scoped>
.md-editor {
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--td-radius-default);
  overflow: hidden;
  background: var(--td-bg-color-container);
}
.md-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 6px;
  border-bottom: 1px solid var(--td-component-stroke);
  flex-wrap: wrap;
}
.md-tabs { flex: 0 0 auto; }
.md-inserts { display: flex; gap: 2px; flex-wrap: wrap; }
.md-btn {
  min-width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  color: var(--td-text-color-secondary);
}
.md-btn:hover { background: var(--td-bg-color-container-hover); }
.md-count { margin-left: auto; font-size: 11px; color: var(--td-text-color-placeholder); }
.md-body { display: flex; min-height: 180px; }
.md-input {
  flex: 1 1 50%;
  min-height: 180px;
  max-height: 360px;
  border: none;
  outline: none;
  resize: vertical;
  padding: 10px;
  font-family: var(--td-font-family-mono, ui-monospace, Consolas, monospace);
  font-size: 13px;
  line-height: 1.6;
  background: transparent;
  color: var(--td-text-color-primary);
}
.md-body.split .md-input { border-right: 1px solid var(--td-component-stroke); }
.md-preview {
  flex: 1 1 50%;
  min-height: 180px;
  max-height: 360px;
  overflow: auto;
  padding: 10px 14px;
  font-size: 14px;
  line-height: 1.75;
}
.md-preview :deep(h1), .md-preview :deep(h2), .md-preview :deep(h3) { margin: 12px 0 8px; }
.md-preview :deep(pre) {
  background: var(--td-bg-color-container-hover);
  padding: 10px;
  border-radius: 6px;
  overflow: auto;
}
.md-preview :deep(blockquote) {
  margin: 8px 0;
  padding-left: 12px;
  border-left: 3px solid var(--td-brand-color-light);
  color: var(--td-text-color-secondary);
}
</style>
