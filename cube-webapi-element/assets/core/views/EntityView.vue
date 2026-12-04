<template>
  <!-- H-07：先查 specialControllers 注册表，命中渲染专属视图；
       未命中才走 ListPage——无 GetPage 的控制器掉进 ListPage 是「白屏但不报错」。 -->
  <component
    :is="specialComp"
    v-if="specialComp"
    :key="`special-${area}/${controller}`"
  />
  <ListPage
    v-else-if="area && controller"
    :key="`${area}/${controller}`"
    :area="area"
    :controller="controller"
    :title="title"
  />
  <el-result v-else icon="warning" :title="$t('路由参数缺失')" sub-title="页面地址应为 /{area}/{controller}" />
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue';
import { useRoute } from 'vue-router';
import ListPage from '@/components/cube/ListPage.vue';
import { useAuthStore } from '@/stores/auth';
import { flattenLeaves, menuPath } from '@/utils/menu';
import { resolveSpecialView } from '@/config/special';

/**
 * 泛型实体页（模板继承的"最后一公里"）
 *
 * 路由 /:area/:controller 直接吃后端菜单 url，因此**新增实体不需要新增页面文件**。
 * 两级分流：
 *  1. special 注册表命中（ConfigController<T>、数据库浏览等无 GetPage 控制器）→ 专属视图；
 *  2. 其余 → ListPage，列/表单/详情全部由 GetPage 元数据推导。
 */
const route = useRoute();
const auth = useAuthStore();

const area = computed(() => String(route.params.area ?? ''));
const controller = computed(() => String(route.params.controller ?? ''));

/** special 注册表命中 → 懒加载专属视图（未命中返回 undefined，走 ListPage） */
const specialComp = computed(() => {
  const loader = resolveSpecialView(area.value, controller.value);
  return loader ? defineAsyncComponent(loader) : null;
});

/** 标题优先用菜单里的中文名，其次退回控制器名（避免面包屑出现英文） */
const title = computed(() => {
  const path = `/${area.value}/${controller.value}`;
  const hit = flattenLeaves(auth.menus).find((n) => menuPath(n) === path);
  return hit?.displayName || controller.value;
});
</script>
