<template>
  <!--
    JsonEditor — JSON 编辑器（D-03，itemType=json）。
    能力：格式化 / 压缩 / 校验 / 折叠树预览。零依赖（JSON.parse + 自绘树）。
    校验策略：**输入时只提示不阻断**（用户可能在输入中间态），保存由表单校验兜底；
    校验状态通过 status 事件外抛，供 FormDialog 在提交前拦截非法 JSON。
  -->
  <div class="json-editor" :class="{ invalid: !!error }">
    <div class="je-toolbar">
      <t-button size="small" variant="text" @mousedown.prevent="format">{{ $t('格式化') }}</t-button>
      <t-button size="small" variant="text" @mousedown.prevent="minify">{{ $t('压缩') }}</t-button>
      <t-button size="small" variant="text" :disabled="!error" @mousedown.prevent="lint">{{ $t('校验') }}</t-button>
      <t-button size="small" variant="text" @mousedown.prevent="treeOpen = !treeOpen">
        {{ treeOpen ? $t('收起树') : $t('树视图') }}
      </t-button>
      <span class="je-status" :class="{ bad: !!error }">{{ error || $t('JSON 合法') }}</span>
    </div>
    <div class="je-body" :class="{ split: treeOpen }">
      <textarea
        ref="ta"
        class="je-input"
        :value="modelValue"
        :disabled="disabled"
        spellcheck="false"
        :placeholder="placeholder"
        @input="onInput"
      />
      <div v-if="treeOpen" class="je-tree">
        <JsonNode v-if="parsed.ok" :name="''" :value="parsed.value" :depth="0" />
        <span v-else class="je-tree-err">{{ error }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref, type PropType } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', disabled: false, placeholder: '{\n  "key": "value"\n}' },
);
const emit = defineEmits<{
  (e: 'update:modelValue', v: string): void;
  (e: 'status', valid: boolean, message?: string): void;
}>();

const ta = ref<HTMLTextAreaElement | null>(null);
const treeOpen = ref(false);
const error = ref('');

const parsed = computed<{ ok: boolean; value?: unknown }>(() => {
  const s = (props.modelValue || '').trim();
  if (!s) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(s) };
  } catch {
    return { ok: false };
  }
});

/** 只读 JSON 树（递归渲染；深度配色区分层级，长对象可折叠） */
const JsonNode = defineComponent({
  name: 'JsonNode',
  props: {
    name: { type: [String, Number] as PropType<string | number>, default: '' },
    value: { type: null as unknown as PropType<unknown>, default: null },
    depth: { type: Number, default: 0 },
  },
  setup(p): any {
    const open = ref(p.depth < 3);
    return (): any => {
      const v = p.value;
      const isObj = v !== null && typeof v === 'object';
      const key = p.name === '' ? '' : `${p.name}: `;
      if (!isObj) {
        const color =
          typeof v === 'string' ? 'var(--td-success-color)' : typeof v === 'number' ? 'var(--td-brand-color)' : 'var(--td-warning-color)';
        return h('div', { class: 'jn-row', style: { paddingLeft: `${p.depth * 12}px` } }, [
          h('span', { class: 'jn-key' }, key),
          h('span', { style: { color } }, JSON.stringify(v)),
        ]);
      }
      const entries = Object.entries(v as Record<string, unknown>);
      const summary = Array.isArray(v) ? `[${entries.length}]` : `{${entries.length}}`;
      return h('div', {}, [
        h(
          'div',
          { class: 'jn-row jn-toggle', style: { paddingLeft: `${p.depth * 12}px` }, onClick: () => (open.value = !open.value) },
          [h('span', { class: 'jn-caret' }, open.value ? '▾' : '▸'), h('span', { class: 'jn-key' }, key), h('span', { class: 'jn-sum' }, summary)],
        ),
        open.value ? entries.map(([k, val]) => h(JsonNode, { name: k, value: val, depth: p.depth + 1 })) : null,
      ]);
    };
  },
});

function onInput(e: Event) {
  const s = (e.target as HTMLTextAreaElement).value;
  emit('update:modelValue', s);
  const t = s.trim();
  if (!t) {
    error.value = '';
    emit('status', true);
    return;
  }
  try {
    JSON.parse(t);
    error.value = '';
    emit('status', true);
  } catch (err: any) {
    error.value = `非法 JSON：${err?.message ?? ''}`.slice(0, 80);
    emit('status', false, error.value);
  }
}

function format() {
  try {
    const v = JSON.parse(props.modelValue || 'null');
    emit('update:modelValue', JSON.stringify(v, null, 2));
    error.value = '';
    emit('status', true);
  } catch (err: any) {
    error.value = `无法格式化：${err?.message ?? ''}`.slice(0, 80);
  }
}

function minify() {
  try {
    emit('update:modelValue', JSON.stringify(JSON.parse(props.modelValue || 'null')));
  } catch (err: any) {
    error.value = `无法压缩：${err?.message ?? ''}`.slice(0, 80);
  }
}

function lint() {
  onInput({ target: ta.value } as unknown as Event);
}
</script>

<style scoped>
.json-editor {
  border: 1px solid var(--td-component-stroke);
  border-radius: var(--td-radius-default);
  overflow: hidden;
  background: var(--td-bg-color-container);
}
.json-editor.invalid { border-color: var(--td-error-color); }
.je-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border-bottom: 1px solid var(--td-component-stroke);
}
.je-status { margin-left: auto; font-size: 11px; color: var(--td-text-color-placeholder); }
.je-status.bad { color: var(--td-error-color); }
.je-body { display: flex; }
.je-input {
  flex: 1 1 50%;
  min-height: 160px;
  max-height: 340px;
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
.je-body.split .je-input { border-right: 1px solid var(--td-component-stroke); }
.je-tree {
  flex: 1 1 50%;
  min-height: 160px;
  max-height: 340px;
  overflow: auto;
  padding: 8px 10px;
  font-family: var(--td-font-family-mono, ui-monospace, Consolas, monospace);
  font-size: 12px;
  line-height: 1.7;
}
.je-tree-err { color: var(--td-error-color); }
:deep(.jn-row) { white-space: pre-wrap; word-break: break-all; }
:deep(.jn-toggle) { cursor: pointer; }
:deep(.jn-caret) { display: inline-block; width: 12px; color: var(--td-text-color-placeholder); }
:deep(.jn-key) { color: var(--td-text-color-secondary); }
:deep(.jn-sum) { color: var(--td-text-color-placeholder); }
</style>
