<template>
  <!--
    TabBar — 多标签（B-05）。
    · sessionStorage 恢复（刷新不丢标签）；首页标签不可关；
    · 与面包屑共用一份「当前路由」——路由变化即开/激活标签；
    · 右键菜单：关闭当前 / 关闭其他 / 关闭右侧。
  -->
  <div class="cube-tabbar" v-if="tabs.length">
    <div class="cube-tabbar__list">
      <el-tag
        v-for="t in tabs"
        :key="t.path"
        :type="t.path === active ? 'primary' : 'info'"
        :effect="t.path === active ? 'light' : 'plain'"
        :closable="!t.affix"
        round
        size="small"
        class="cube-tabbar__tag"
        @click="go(t.path)"
        @close="close(t.path)"
        @contextmenu.prevent="openMenu(t.path, $event)"
      >
        {{ t.title }}
      </el-tag>
    </div>
    <teleport to="body">
      <div
        v-if="ctx.visible"
        class="cube-tabbar__ctx"
        :style="{ left: ctx.x + 'px', top: ctx.y + 'px' }"
      >
        <div v-if="ctx.path !== HOME" class="cube-tabbar__ctx-item" @click="close(ctx.path)">{{ $t('关闭当前') }}</div>
        <div class="cube-tabbar__ctx-item" @click="closeOthers(ctx.path)">{{ $t('关闭其他') }}</div>
        <div class="cube-tabbar__ctx-item" @click="closeRight(ctx.path)">{{ $t('关闭右侧') }}</div>
      </div>
    </teleport>
  </div>
</template>

<script setup lang="ts">
/**
 * 多标签（Element 版精简实现）。
 * 持久化只存路径数组；标题从菜单树实时解析（菜单变更后旧标签自动跟随新名称）。
 * 首页（DEFAULT_ROUTE）affix 固定不可关。
 */
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { DEFAULT_ROUTE } from '@/config/app';
import { useAuthStore } from '@/stores/auth';
import { flattenLeaves, menuPath } from '@/utils/menu';

interface TabItem {
  path: string;
  title: string;
  affix?: boolean;
}

const HOME = DEFAULT_ROUTE;
const STORAGE_KEY = 'cube-tabbar';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const tabs = ref<TabItem[]>([]);
const ctx = reactive({ visible: false, x: 0, y: 0, path: '' });

const active = computed(() => route.path);

function titleOf(path: string): string {
  if (path === HOME) return '工作台';
  const hit = flattenLeaves(auth.menus).find((n) => menuPath(n) === path);
  return hit?.displayName || path.replace(/^\//, '') || '页面';
}

function persist() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs.value.map((t) => t.path)));
  } catch {
    /* sessionStorage 满/不可用：降级为内存态 */
  }
}

function restore() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const paths = JSON.parse(raw) as string[];
    if (Array.isArray(paths)) tabs.value = paths.map((p) => ({ path: p, title: titleOf(p), affix: p === HOME }));
  } catch {
    /* 脏数据忽略 */
  }
}

/** 路由变化：开标签 / 更新标题（同名去重） */
watch(
  () => route.path,
  (path) => {
    if (route.meta.public) return; // 登录/注册/全屏 404 不进标签
    const hit = tabs.value.find((t) => t.path === path);
    if (hit) hit.title = titleOf(path);
    else tabs.value.push({ path, title: titleOf(path), affix: path === HOME });
    persist();
  },
  { immediate: true },
);

function go(path: string) {
  if (path !== route.path) router.push(path);
}

function close(path: string) {
  const idx = tabs.value.findIndex((t) => t.path === path);
  if (idx < 0 || tabs.value[idx].affix) return;
  tabs.value.splice(idx, 1);
  persist();
  if (path === route.path) {
    const next = tabs.value[idx] ?? tabs.value[idx - 1];
    router.push(next?.path ?? HOME);
  }
}

function closeOthers(path: string) {
  tabs.value = tabs.value.filter((t) => t.affix || t.path === path);
  persist();
  if (!tabs.value.some((t) => t.path === route.path)) router.push(path);
}

function closeRight(path: string) {
  const idx = tabs.value.findIndex((t) => t.path === path);
  if (idx < 0) return;
  tabs.value = tabs.value.filter((t, i) => i <= idx || t.affix);
  persist();
  if (!tabs.value.some((t) => t.path === route.path)) router.push(path);
}

function openMenu(path: string, e: MouseEvent) {
  ctx.visible = true;
  ctx.x = e.clientX;
  ctx.y = e.clientY;
  ctx.path = path;
}

function hideMenu() {
  ctx.visible = false;
}

onMounted(() => {
  restore();
  document.addEventListener('click', hideMenu);
});
onUnmounted(() => document.removeEventListener('click', hideMenu));
</script>

<style scoped>
.cube-tabbar {
  padding: 6px 20px 0;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.cube-tabbar__list {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  overflow-x: auto;
  scrollbar-width: none;
}
.cube-tabbar__list::-webkit-scrollbar {
  display: none;
}
.cube-tabbar__tag {
  flex-shrink: 0;
  cursor: pointer;
  user-select: none;
}
.cube-tabbar__ctx {
  position: fixed;
  z-index: 2000;
  min-width: 96px;
  padding: 4px;
  background: var(--el-bg-color-overlay);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  box-shadow: var(--cube-shadow-lg);
}
.cube-tabbar__ctx-item {
  padding: 6px 12px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  border-radius: 4px;
  cursor: pointer;
}
.cube-tabbar__ctx-item:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
</style>
