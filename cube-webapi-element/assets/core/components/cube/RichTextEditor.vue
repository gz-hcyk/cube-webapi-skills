<template>
  <!--
    RichTextEditor — 富文本编辑器（D-03，itemType=html）。
    contenteditable 自实现（零第三方依赖）：常用格式工具条 + 粘贴纯文本清理。
    输出 HTML 交给父级后，**展示侧必须过 sanitizeHtml**（v-html 是 XSS 第一入口）。
  -->
  <div class="rt-editor" :class="{ 'is-disabled': disabled }">
    <div v-if="!disabled" class="rt-toolbar">
      <button
        v-for="t in tools"
        :key="t.cmd"
        type="button"
        class="rt-btn"
        :title="t.title"
        @mousedown.prevent
        @click="exec(t.cmd, t.arg)"
      >
        {{ t.label }}
      </button>
      <el-divider direction="vertical" />
      <button type="button" class="rt-btn" :title="$t('清除格式')" @mousedown.prevent @click="clearFormat">
        ⌫
      </button>
    </div>
    <div
      ref="editorRef"
      class="rt-content"
      :contenteditable="!disabled"
      :data-placeholder="placeholder"
      @input="onInput"
      @paste="onPaste"
    ></div>
  </div>
</template>

<script setup lang="ts">
/**
 * 富文本编辑器（零依赖实现，Element 版）。
 * 设计要点：
 *  - document.execCommand 虽被标记 deprecated，但仍是唯一无需第三方库的 contenteditable 格式化通道；
 *  - 粘贴富文本时先转纯文本（内部样式/脚本不做白名单，编辑产物在展示侧统一 sanitize）；
 *  - 外部值变化时同步到 contenteditable（仅当与当前内容不同，避免光标跳动）。
 */
import { onMounted, ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
    /** 编辑区高度（px） */
    height?: number;
  }>(),
  { modelValue: '', disabled: false, placeholder: '', height: 200 },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const editorRef = ref<HTMLDivElement>();

const tools: Array<{ cmd: string; arg?: string; label: string; title: string }> = [
  { cmd: 'bold', label: 'B', title: '加粗' },
  { cmd: 'italic', label: 'I', title: '斜体' },
  { cmd: 'underline', label: 'U', title: '下划线' },
  { cmd: 'strikeThrough', label: 'S', title: '删除线' },
  { cmd: 'insertUnorderedList', label: '• 列表', title: '无序列表' },
  { cmd: 'insertOrderedList', label: '1. 列表', title: '有序列表' },
  { cmd: 'formatBlock', arg: 'h3', label: 'H3', title: '标题' },
  { cmd: 'formatBlock', arg: 'blockquote', label: '❝', title: '引用' },
  { cmd: 'removeFormat', label: '✕', title: '清除所选格式' },
];

function exec(cmd: string, arg?: string) {
  editorRef.value?.focus();
  document.execCommand(cmd, false, arg);
  onInput();
}

function clearFormat() {
  exec('removeFormat');
  exec('formatBlock', 'p');
}

function onInput() {
  const html = editorRef.value?.innerHTML ?? '';
  // 空内容归一为空串（否则 <br> 会被当成有值）
  emit('update:modelValue', html === '<br>' || html === '<div><br></div>' ? '' : html);
}

/** 粘贴富文本 → 纯文本（编辑产物展示侧统一 sanitize，此处先减负） */
function onPaste(e: ClipboardEvent) {
  e.preventDefault();
  const text = e.clipboardData?.getData('text/plain') ?? '';
  document.execCommand('insertText', false, text);
}

onMounted(() => {
  if (editorRef.value && props.modelValue) editorRef.value.innerHTML = props.modelValue;
});

watch(
  () => props.modelValue,
  (v) => {
    const el = editorRef.value;
    if (el && el.innerHTML !== v && (v || el.innerHTML)) el.innerHTML = v ?? '';
  },
);
</script>

<style scoped>
.rt-editor {
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: var(--cube-radius-control);
  transition: border-color 0.2s;
}
.rt-editor:focus-within {
  border-color: var(--el-color-primary);
}
.rt-editor.is-disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.rt-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: 4px 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
}
.rt-btn {
  min-width: 28px;
  height: 24px;
  padding: 0 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: transparent;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
.rt-btn:hover {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}
.rt-content {
  min-height: v-bind('`${height}px`');
  max-height: 420px;
  padding: 8px 12px;
  overflow-y: auto;
  font-size: 14px;
  line-height: 22px;
  outline: none;
}
.rt-content:empty::before {
  color: var(--el-text-color-placeholder);
  content: attr(data-placeholder);
}
.rt-content :deep(img) {
  max-width: 100%;
}
</style>
