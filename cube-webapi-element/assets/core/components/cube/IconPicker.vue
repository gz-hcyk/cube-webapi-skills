<template>
  <!--
    IconPicker — 图标选择器（D-03，itemType=icon）。
    Element Plus 图标全量列出（main.ts 已全局注册），支持名称搜索与分类过滤。
    值为图标名（如 "Setting"），与动态菜单 `<component :is="名称">` 的消费方式一致。
  -->
  <div class="icon-picker">
    <el-input
      :model-value="modelValue ?? ''"
      :placeholder="placeholder || $t('图标名称')"
      :disabled="disabled"
      readonly
      clearable
      class="icon-picker__input"
      @clear="emit('update:modelValue', '')"
    >
      <template #prefix>
        <el-icon v-if="modelValue">
          <component :is="modelValue" />
        </el-icon>
      </template>
      <template #append>
        <el-button :icon="More" :disabled="disabled" @click="visible = true">{{ $t('选择') }}</el-button>
      </template>
    </el-input>

    <el-dialog v-model="visible" :title="$t('选择图标')" width="640px" align-center>
      <el-input v-model="keyword" :placeholder="$t('搜索图标名（英文）')" :prefix-icon="Search" clearable />
      <div class="icon-grid">
        <button
          v-for="name in filtered"
          :key="name"
          type="button"
          class="icon-cell"
          :class="{ 'is-active': name === modelValue }"
          :title="name"
          @click="pick(name)"
        >
          <el-icon :size="20">
            <component :is="name" />
          </el-icon>
          <span class="icon-name">{{ name }}</span>
        </button>
      </div>
      <el-empty v-if="!filtered.length" :description="$t('没有匹配的图标')" :image-size="72" />
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
/**
 * 图标选择器（Element 版）。
 * 图标清单取自 @element-plus/icons-vue 全量导出（约 290 个），搜索按名称子串匹配。
 * 选中后 emit 图标名——与 MenuItems/菜单树的动态渲染消费方式一致，不额外存 SVG。
 */
import { computed, ref } from 'vue';
import { More, Search } from '@element-plus/icons-vue';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    disabled?: boolean;
    placeholder?: string;
  }>(),
  { modelValue: '', disabled: false, placeholder: '' },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const visible = ref(false);
const keyword = ref('');

const allNames = Object.keys(ElementPlusIconsVue).sort();

const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase();
  if (!k) return allNames;
  return allNames.filter((n) => n.toLowerCase().includes(k));
});

function pick(name: string) {
  emit('update:modelValue', name);
  visible.value = false;
}
</script>

<style scoped>
.icon-picker {
  width: 100%;
}
.icon-picker__input {
  width: 100%;
}
.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 4px;
  max-height: 380px;
  margin-top: 12px;
  overflow-y: auto;
}
.icon-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 4px 8px;
  color: var(--el-text-color-regular);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
}
.icon-cell:hover {
  background: var(--el-color-primary-light-9);
}
.icon-cell.is-active {
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}
.icon-name {
  max-width: 68px;
  overflow: hidden;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
