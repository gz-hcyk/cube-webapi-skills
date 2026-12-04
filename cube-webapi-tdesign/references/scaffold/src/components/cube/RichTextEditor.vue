<template>
  <!--
    RichTextEditor — 富文本编辑器（D-03，itemType=html）。
    零依赖：contenteditable + document.execCommand（已弃用但浏览器全支持，不引第三方编辑器）。
    安全边界：输出一律过 sanitizeHtml（utils/sanitize.ts），粘贴的 HTML 也会被清理。
    受控组件：外部改值 → 仅在未聚焦时回写 innerHTML，避免打断光标。
  -->
  <div class="rt-editor" :class="{ disabled }">
    <div v-if="!disabled" class="rt-toolbar">
      <t-tooltip v-for="b in tools" :key="b.cmd" :content="b.tip">
        <button type="button" class="rt-btn" @mousedown.prevent="exec(b.cmd, b.arg)">
          {{ b.label }}
        </button>
      </t-tooltip>
      <span class="rt-sep" />
      <t-tooltip :content="$t('清除格式')">
        <button type="button" class="rt-btn" @mousedown.prevent="exec('removeFormat')">Tx</button>
      </t-tooltip>
      <span class="rt-count">{{ $t('{p1}字', { p1: plainLength }) }}</span>
    </div>
    <div
      ref="box"
      class="rt-body"
      :contenteditable="!disabled"
      :data-placeholder="placeholder"
      @input="onInput"
      @paste="onPaste"
      @focus="onFocus"
      @blur="onBlur"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { sanitizeHtml } from '@/utils/sanitize';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', disabled: false, placeholder: '请输入内容…' },
);
const emit = defineEmits<{ (e: 'update:modelValue', v: string): void }>();

const box = ref<HTMLDivElement | null>(null);
const focused = ref(false);

const tools: Array<{ cmd: string; arg?: string; label: string; tip: string }> = [
  { cmd: 'bold', label: 'B', tip: '加粗（Ctrl+B）' },
  { cmd: 'italic', label: 'I', tip: '斜体（Ctrl+I）' },
  { cmd: 'underline', label: 'U', tip: '下划线' },
  { cmd: 'strikeThrough', label: 'S', tip: '删除线' },
  { cmd: 'formatBlock', arg: 'h3', label: 'H', tip: '小标题' },
  { cmd: 'insertUnorderedList', label: '••', tip: '无序列表' },
  { cmd: 'insertOrderedList', label: '1.', tip: '有序列表' },
  { cmd: 'createLink', label: '🔗', tip: '插入链接（选中文字后点）' },
];

const plainLength = computed(() => (props.modelValue || '').replace(/<[^>]+>/g, '').trim().length);

function syncIn() {
  if (!box.value) return;
  const next = sanitizeHtml(props.modelValue || '');
  if (box.value.innerHTML !== next) box.value.innerHTML = next;
}

onMounted(syncIn);
watch(
  () => props.modelValue,
  () => {
    if (!focused.value) syncIn(); // 聚焦中不回写，否则光标跳到开头
  },
);

function exec(cmd: string, arg?: string) {
  box.value?.focus();
  if (cmd === 'createLink') {
    const url = window.prompt('链接地址（https://…）');
    if (!url) return;
    // 只放行 http(s)/相对地址；javascript: 一律拒绝（即便 sanitize 兜底，这里也不该让用户输入通过）
    if (!/^(https?:|\/|#)/i.test(url)) {
      window.alert('仅支持 http(s):// 或站内相对地址');
      return;
    }
    document.execCommand(cmd, false, url);
  } else {
    document.execCommand(cmd, false, arg);
  }
  onInput();
}

function onInput() {
  const html = sanitizeHtml(box.value?.innerHTML ?? '');
  emit('update:modelValue', html);
}

/** 粘贴：默认按纯文本插入（避免把 Word/网页的整段样式与脚本带进来；需要保留格式用富文本源） */
function onPaste(e: ClipboardEvent) {
  const text = e.clipboardData?.getData('text/plain') ?? '';
  if (!text) return;
  e.preventDefault();
  document.execCommand('insertText', false, text);
  onInput();
}

function onBlur() {
  focused.value = false;
  onInput();
}
function onFocus() {
  focused.value = true;
}
</script>

<style scoped>
.rt-editor {
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--td-radius-default);
  background: var(--td-bg-color-container);
}
.rt-editor.disabled { background: var(--td-bg-color-container-hover); }
.rt-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 6px;
  border-bottom: 1px solid var(--td-component-stroke);
  flex-wrap: wrap;
}
.rt-btn {
  min-width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
  color: var(--td-text-color-primary);
}
.rt-btn:hover { background: var(--td-bg-color-container-hover); }
.rt-sep { width: 1px; height: 16px; background: var(--td-component-stroke); }
.rt-count { margin-left: auto; font-size: 11px; color: var(--td-text-color-placeholder); }
.rt-body {
  min-height: 120px;
  max-height: 320px;
  overflow: auto;
  padding: 8px 10px;
  outline: none;
  font-size: 14px;
  line-height: 1.7;
}
.rt-body:empty::before {
  content: attr(data-placeholder);
  color: var(--td-text-color-placeholder);
}
</style>
