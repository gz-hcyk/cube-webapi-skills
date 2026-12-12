<template>
  <el-tag v-if="cell.kind === 'bool'" :type="cell.text === '是' ? 'success' : 'info'" effect="light" size="small" round>
    {{ cell.text }}
  </el-tag>

  <span v-else-if="cell.kind === 'tags'" class="cube-cell__tags">
    <el-tag v-for="(t, i) in cell.list" :key="i" size="small" effect="plain" round>{{ t }}</el-tag>
    <span v-if="!cell.list.length" class="cube-cell--muted">—</span>
  </span>

  <el-image
    v-else-if="cell.kind === 'image' && cell.text"
    :src="serverUrl(cell.text)"
    :preview-src-list="[serverUrl(cell.text)]"
    preview-teleported
    fit="cover"
    hide-on-click-modal
    class="dc-image"
  />

  <span v-else-if="cell.kind === 'color' && cell.text" class="cube-cell__color">
    <i class="cube-cell__color-dot" :style="{ background: cell.text }" />
    {{ cell.text }}
  </span>

  <el-icon v-else-if="cell.kind === 'icon' && cell.text" :size="18">
    <component :is="cell.text" />
  </el-icon>

  <a v-else-if="cell.kind === 'file' && cell.text" :href="serverUrl(cell.text)" target="_blank" rel="noopener">
    {{ $t('查看附件') }}
  </a>

  <a v-else-if="cell.kind === 'tel' && cell.text" :href="`tel:${cell.text}`">{{ cell.text }}</a>

  <a v-else-if="cell.kind === 'mail' && cell.text" :href="`mailto:${cell.text}`">{{ cell.text }}</a>

  <a v-else-if="cell.kind === 'url' && cell.text" :href="cell.text" target="_blank" rel="noopener">{{ cell.text }}</a>

  <div v-else-if="cell.kind === 'html'" class="dc-richtext">{{ cell.text }}</div>

  <span v-else-if="cell.kind === 'password'">{{ cell.text }}</span>

  <span v-else-if="cell.kind === 'empty'" class="cube-cell--muted">—</span>

  <!-- 有值集但没命中：脏数据 / 值集不全。必须显式暴露，不能退回原值。 -->
  <el-tooltip v-else-if="cell.kind === 'dict-missing'" :content="$t('未匹配到字典项：{v}', { v: cell.text })" placement="top">
    <span class="cube-cell__dict-missing">{{ cell.text }}</span>
  </el-tooltip>

  <span v-else>{{ cell.text }}</span>
</template>

<script setup lang="ts">
import { serverUrl } from '@/api/http';
import { type CellView, type DataField } from '@/api/fieldRender';

/**
 * 详情/列表共用的单元格渲染器。
 * 只按 `CellView.kind` 出元素，不做任何判定——判定全部在 `resolveCell()` 里，
 * 这样列表与详情不可能漂移成两种样子。
 */
defineProps<{ cell: CellView; f?: DataField }>();
</script>

<style scoped>
.dc-image {
  width: 40px;
  height: 40px;
  border-radius: var(--cube-radius-sm);
}

.dc-richtext {
  white-space: pre-wrap;
  line-height: 20px;
}

.cube-cell__dict-missing {
  color: var(--el-text-color-placeholder);
  text-decoration: underline dashed;
  text-underline-offset: 3px;
  cursor: help;
}
</style>
