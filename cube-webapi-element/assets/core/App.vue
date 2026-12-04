<template>
  <el-config-provider :locale="componentLocale">
    <router-view />
  </el-config-provider>
</template>

<script setup lang="ts">
/**
 * 根组件（落位：src/App.vue，替换 create-vue 生成的同名文件）
 * 版式全部由 layouts/BasicLayout 承担；这里只挂 el-config-provider ——
 * 组件库内置文案（分页/日期/确认框按钮…）跟随 B-07 语言切换即时变化。
 */
import { useLocale } from '@/locales/useLocale';

const { componentLocale } = useLocale();
</script>
