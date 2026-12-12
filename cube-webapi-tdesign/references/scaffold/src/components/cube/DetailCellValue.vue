<template>
  <!-- 详情单元格回显：形态由 resolveCell 给出的 kind 决定，本组件只负责「按 kind 选控件」。
       刻意抽成独立组件：此前这段分支链在 DetailDrawer 里被复制了两遍（tab 分支 / 扁平分枝），
       任何新增形态都只能改一处、另一处必然漏改 —— 列表与详情「显示原始值」的根因之一。 -->
  <t-image v-if="cell.kind === 'image'" :src="cell.text" fit="contain" class="dc-image" @click="openImage" />
  <span v-else-if="cell.kind === 'color'" class="color-swatch">
    <i class="swatch" :style="{ background: cell.text || 'transparent' }"></i>
    {{ cell.text || '-' }}
  </span>
  <t-link v-else-if="cell.kind === 'file'" :href="cell.text || undefined" target="_blank" hover="color">
    {{ cell.text ? $t('下载/查看') : '-' }}
  </t-link>
  <t-link v-else-if="cell.kind === 'mail'" :href="`mailto:${cell.text}`" hover="color">{{ cell.text }}</t-link>
  <t-link v-else-if="cell.kind === 'tel'" :href="`tel:${cell.text}`" hover="color">{{ cell.text }}</t-link>
  <t-link v-else-if="cell.kind === 'url'" :href="cell.text" target="_blank" hover="color">{{ cell.text }}</t-link>
  <span v-else-if="cell.kind === 'icon'">
    <t-icon v-if="cell.text" :name="cell.text" class="dc-icon" />
    <span v-else>-</span>
  </span>
  <span v-else-if="cell.kind === 'tags'" class="tag-group">
    <t-tag v-for="(lb, i) in cell.list" :key="i" theme="primary" variant="light">{{ lb }}</t-tag>
  </span>
  <!-- 字典有源但值未命中：显性提示，不静默显示裸值（否则脏数据永远看不见） -->
  <t-tooltip
    v-else-if="cell.kind === 'dict-missing'"
    :content="`未匹配到字典项${f?.displayName ? `（${f.displayName}）` : ''}，请检查后端 dataSource / map 是否覆盖该值`"
  >
    <span class="dc-dict-missing">{{ cell.text }}</span>
  </t-tooltip>
  <t-tag v-else-if="cell.kind === 'bool'" :theme="cell.text === $t('是') ? 'success' : 'default'">{{ cell.text }}</t-tag>
  <!-- 富文本：详情里渲染原 HTML（列表侧只剥标签取预览）。数据来自本人后台，信任边界在接口侧 -->
  <div v-else-if="cell.kind === 'html'" class="dc-richtext" v-html="String(cell.raw ?? '')"></div>
  <span v-else-if="cell.kind === 'password'" class="dc-password">{{ cell.text }}</span>
  <span v-else-if="cell.kind === 'empty'" class="dc-empty">-</span>
  <!-- 兜底（text / mapped / bool 之外的 date、datetime、duration、number）：纯文本，
       class 留给父级描述列表的行内排版，不另建样式规则 -->
  <span v-else>{{ cell.text }}</span>
</template>

<script setup lang="ts">
import type { CellView } from '../../api/fieldRender';
import type { DataField } from '../../api/useEntityResource';

const props = defineProps<{
  /** 由 resolveCell 统一给出的单元格视图模型（列表与详情共用同一判定） */
  cell: CellView;
  /** 原始字段元数据（图像放大 / 提示文案需要） */
  f?: DataField;
}>();

/** 点击图片新窗口打开大图 */
function openImage() {
  if (props.cell.text) window.open(props.cell.text, '_blank');
}
</script>

<style scoped>
/* 图像字段：缩略图展示，点击新窗口打开大图 */
.dc-image {
  max-width: 200px;
  max-height: 160px;
  border-radius: 4px;
  cursor: zoom-in;
  display: block;
}
/* 图标字段：放大到 20px 便于辨认 */
.dc-icon {
  font-size: 20px;
}
/* 多值外键（RoleIds 等）在详情里以标签组回显 */
.tag-group {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
/* 颜色字段：色块 + 色值 */
.color-swatch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.color-swatch .swatch {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  border: 1px solid var(--td-component-border);
}
/* 字典未命中：灰字 + 虚线底，视觉上「可疑」但仍在原位 */
.dc-dict-missing {
  color: var(--td-text-color-placeholder);
  text-decoration: underline dotted;
}
.dc-empty {
  color: var(--td-text-color-placeholder);
}
/* 富文本详情：保留原有段落/列表间距，避免与描述列表行高打架 */
.dc-richtext {
  line-height: 1.6;
  word-break: break-word;
}
.dc-richtext :deep(img) {
  max-width: 100%;
}
.dc-password {
  letter-spacing: 2px;
}
</style>
