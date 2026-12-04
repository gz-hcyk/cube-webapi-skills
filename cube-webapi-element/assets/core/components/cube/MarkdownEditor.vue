<template>
  <!--
    MarkdownEditor — Markdown 编辑器（D-03，itemType=markdown）。
    三档视图：编辑 / 预览 / 分栏（默认分栏）。预览走 renderSafeMarkdown（渲染 + 清理一体）。
    「插入」工具条提供常用语法，避免用户记符号。
  -->
  <div class="md-editor">
    <div class="md-toolbar">
      <el-radio-group v-model="view" size="small">
        <el-radio-button value="split">{{ $t('分栏') }}</el-radio-button>
        <el-radio-button value="edit">{{ $t('编辑') }}</el-radio-button>
        <el-radio-button value="preview">{{ $t('预览') }}</el-radio-button>
      </el-radio-group>
      <div v-if="!disabled && view !== 'preview'" class="md-inserts">
        <el-tooltip v-for="s in snippets" :key="s.label" :content="s.tip" placement="top">
          <button type="button" class="md-btn" @mousedown.prevent="insert(s.text)">{{ s.label }}</button>
        </el-tooltip>
      </div>
      <span class="md-count">{{ $t('{p1}字符', { p1: (modelValue ?? '').length }) }}</span>
    </div>

    <div class="md-body" :class="view">
      <textarea
        v-if="view !== 'preview'"
        ref="ta"
        class="md-input"
        :value="modelValue ?? ''"
        :disabled="disabled"
        :placeholder="placeholder"
        spellcheck="false"
        @input="onInput"
      />
      <!-- 预览 HTML 已过 sanitizeHtml 白名单（renderSafeMarkdown），此处 v-html 安全 -->
      <div v-if="view !== 'edit'" class="md-preview" v-html="html" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { renderSafeMarkdown } from '@/utils/sanitize';

/**
 * Markdown 编辑器（零依赖实现，Element 版）。
 * 预览渲染必须走 renderSafeMarkdown——MD 渲染器自身不承诺转义完整性，
 * 安全边界只认 sanitizeHtml 一处（见 utils/sanitize.ts 头注）。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
    height?: number;
  }>(),
  { modelValue: '', disabled: false, placeholder: '', height: 200 },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const ta = ref<HTMLTextAreaElement>();
const view = ref<'split' | 'edit' | 'preview'>('split');

const html = computed(() => renderSafeMarkdown(props.modelValue ?? ''));

const snippets = [
  { label: 'B', tip: '粗体 **文本**', text: '**粗体**' },
  { label: 'I', tip: '斜体 *文本*', text: '*斜体*' },
  { label: 'H2', tip: '二级标题', text: '\n## 标题\n' },
  { label: '链接', tip: '插入链接', text: '[标题](https://)' },
  { label: '图片', tip: '插入图片', text: '![说明](https://)' },
  { label: '代码', tip: '行内代码', text: '`代码`' },
  { label: '```', tip: '代码块', text: '\n```\n代码块\n```\n' },
  { label: '•', tip: '无序列表', text: '\n- 选项一\n- 选项二\n' },
  { label: '1.', tip: '有序列表', text: '\n1. 第一步\n2. 第二步\n' },
  { label: '❝', tip: '引用', text: '\n> 引用内容\n' },
  { label: '—', tip: '分隔线', text: '\n---\n' },
];

function onInput(e: Event) {
  emit('update:modelValue', (e.target as HTMLTextAreaElement).value);
}

/** 在光标处插入片段（预览态/禁用态不响应） */
function insert(text: string) {
  const el = ta.value;
  if (!el || props.disabled) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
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
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: var(--cube-radius-control);
}
.md-editor:focus-within {
  border-color: var(--el-color-primary);
}
.md-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}
.md-inserts {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
}
.md-btn {
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
.md-btn:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.md-count {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.md-body {
  display: grid;
  min-height: v-bind('`${height}px`');
}
.md-body.split {
  grid-template-columns: 1fr 1fr;
}
.md-input {
  padding: 8px 12px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: none;
  outline: none;
  resize: none;
}
.md-preview {
  max-height: 420px;
  padding: 8px 12px;
  overflow-y: auto;
  font-size: 14px;
  line-height: 22px;
  border-left: 1px solid var(--el-border-color-lighter);
}
.md-body:not(.split) .md-preview {
  border-left: none;
}
.md-preview :deep(pre) {
  padding: 10px;
  overflow-x: auto;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.md-preview :deep(code) {
  padding: 1px 4px;
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 12px;
  background: var(--el-fill-color-light);
  border-radius: 3px;
}
.md-preview :deep(pre code) {
  padding: 0;
  background: transparent;
}
.md-preview :deep(blockquote) {
  margin: 8px 0;
  padding: 4px 12px;
  color: var(--el-text-color-secondary);
  border-left: 3px solid var(--el-border-color);
}
.md-preview :deep(img) {
  max-width: 100%;
}
</style>
