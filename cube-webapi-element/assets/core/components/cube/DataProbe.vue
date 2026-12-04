<script setup lang="ts">
/**
 * DataProbe —— 响应结构探针（未知/未实测契约页面的排障抓手）。
 *
 * 魔方框架里有一批「自定义端点」控制器（File / Widget / Index 监控…），
 * 官方 XML 文档只给动作签名、不给响应结构；首次对接最容易「猜错字段名 ⇒ 静默空白」。
 * 本组件把真实返回原样摊出来，使契约偏差一眼可见，不用翻 Network 面板。
 *
 * 约定：仅 DEV（import.meta.env.DEV）或显式 force 时渲染，生产不暴露内部结构。
 */
import { computed, ref } from 'vue';
import { ArrowDown, ArrowRight } from '@element-plus/icons-vue';

const props = withDefaults(
  defineProps<{
    /** 任意待观察的载荷（对象 / 数组 / 信封） */
    data?: unknown;
    /** 标题，默认「响应结构」 */
    label?: string;
    /** 生产也强制显示（默认仅 DEV） */
    force?: boolean;
  }>(),
  { data: undefined, label: '响应结构', force: false },
);

const open = ref(false);

/** 生产默认不渲染；DEV 或 force 才渲染 */
const visible = computed(() => props.force || import.meta.env.DEV);

const text = computed(() => {
  try {
    const d = props.data;
    if (d === undefined) return '（尚未加载）';
    if (Array.isArray(d)) {
      const first = d[0];
      return JSON.stringify(
        { __type: 'array', length: d.length, firstKeys: first && typeof first === 'object' ? Object.keys(first) : null, sample: first },
        null,
        2,
      );
    }
    if (d && typeof d === 'object') {
      return JSON.stringify({ keys: Object.keys(d as object), sample: d }, null, 2);
    }
    return String(d);
  } catch {
    return '（无法序列化）';
  }
});
</script>

<template>
  <div v-if="visible" class="data-probe">
    <div class="dp-bar" @click="open = !open">
      <el-icon :size="12"><ArrowRight v-if="!open" /><ArrowDown v-else /></el-icon>
      <span>{{ label }}</span>
      <el-tag size="small" type="warning" effect="light">DEV</el-tag>
    </div>
    <pre v-if="open" class="dp-body">{{ text }}</pre>
  </div>
</template>

<style scoped>
.data-probe {
  margin-top: 12px;
  border: 1px dashed var(--el-color-warning-light-5, #e8b339);
  border-radius: var(--cube-radius-control, 6px);
  background: var(--el-color-warning-light-9, #fff8e8);
  font-size: 12px;
}
.dp-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  cursor: pointer;
  color: var(--el-text-color-secondary);
}
.dp-body {
  margin: 0;
  padding: 10px;
  max-height: 260px;
  overflow: auto;
  border-top: 1px dashed var(--el-color-warning-light-5, #e8b339);
  font-family: Consolas, 'JetBrains Mono', monospace;
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
