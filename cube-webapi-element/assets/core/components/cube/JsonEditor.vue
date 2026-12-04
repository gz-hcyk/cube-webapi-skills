<template>
  <!--
    JsonEditor — JSON 编辑器（D-03，itemType=json / map）。
    校验在前端做（JSON.parse），格式化一键展开；非法 JSON 不阻断输入，
    但保存时后端会拒绝——错误即时可见，避免提交后才发现。
  -->
  <div class="json-editor">
    <div class="json-toolbar">
      <el-tag v-if="errorText" type="danger" size="small" effect="light">{{ $t('JSON 无效') }}</el-tag>
      <el-tag v-else type="success" size="small" effect="light">{{ $t('JSON 有效') }}</el-tag>
      <span class="json-hint">{{ errorText || '对象 {}、数组 []、字符串需双引号' }}</span>
      <el-button size="small" text :disabled="disabled || !!errorText" @click="format">{{ $t('格式化') }}</el-button>
    </div>
    <el-input
      v-model="text"
      type="textarea"
      :rows="rows"
      :disabled="disabled"
      :placeholder="placeholder"
      class="json-input"
      spellcheck="false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

/**
 * JSON 编辑器（Element 版）。
 * modelValue 可以是对象（元数据直接下发结构）也可以是字符串（后端存原始 JSON 文本）——
 * 两种形态都能编辑，输出统一为**解析后的对象**（后端 WebApi 反序列化两者都兼容）。
 */
const props = withDefaults(
  defineProps<{
    modelValue?: unknown;
    disabled?: boolean;
    placeholder?: string;
    rows?: number;
  }>(),
  { modelValue: undefined, disabled: false, placeholder: '', rows: 8 },
);

const emit = defineEmits<{ 'update:modelValue': [value: unknown] }>();

const text = ref('');

/** 外部值 → 文本框（对象/数组 JSON.stringify；字符串原样；空为 ''） */
watch(
  () => props.modelValue,
  (v) => {
    if (v === null || v === undefined || v === '') {
      text.value = '';
      return;
    }
    if (typeof v === 'string') {
      text.value = v;
      return;
    }
    try {
      text.value = JSON.stringify(v, null, 2);
    } catch {
      text.value = String(v);
    }
  },
  { immediate: true },
);

const errorText = computed(() => {
  const s = text.value.trim();
  if (!s) return '';
  try {
    JSON.parse(s);
    return '';
  } catch (e: any) {
    return e?.message || '解析失败';
  }
});

/** 文本框 → 外部值：合法 JSON 输出解析结果，非法时保持字符串原样（校验已标红，不再改写用户输入） */
watch(text, (s) => {
  const t = s.trim();
  if (!t) {
    emit('update:modelValue', '');
    return;
  }
  try {
    emit('update:modelValue', JSON.parse(t));
  } catch {
    emit('update:modelValue', s);
  }
});

function format() {
  try {
    text.value = JSON.stringify(JSON.parse(text.value), null, 2);
  } catch {
    /* errorText 已提示，这里不重复 */
  }
}
</script>

<style scoped>
.json-editor {
  width: 100%;
}
.json-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.json-hint {
  flex: 1;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
}
.json-input :deep(.el-textarea__inner) {
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 13px;
  line-height: 20px;
}
</style>
