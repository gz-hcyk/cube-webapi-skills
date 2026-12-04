<template>
  <ConfigView :key="`${area}/${controller}`" :area="area" :controller="controller" :title="title" />
</template>

<script setup lang="ts">
/**
 * ConfigHost —— special 路由的薄包装（H-04 五个系统设置控制器共用）。
 * 从 `/:area/:controller` 动态路由取参，转交给通用 ConfigView。
 * 标题优先用菜单中文名（与 EntityView 同一取法），避免面包屑出现英文控制器名。
 */
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import ConfigView from '@/components/cube/ConfigView.vue';
import { useAuthStore } from '@/stores/auth';
import { flattenLeaves, menuPath } from '@/utils/menu';

const route = useRoute();
const auth = useAuthStore();

const area = computed(() => String(route.params.area ?? ''));
const controller = computed(() => String(route.params.controller ?? ''));

const title = computed(() => {
  const path = `/${area.value}/${controller.value}`;
  const hit = flattenLeaves(auth.menus).find((n) => menuPath(n) === path);
  return hit?.displayName || `${controller.value} 设置`;
});
</script>
