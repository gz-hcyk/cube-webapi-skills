<template>
  <div class="cube-layout" :class="{ 'is-collapsed': collapsed, 'is-narrow': isNarrow, 'is-mobile-open': mobileOpen }">
    <!-- 遮罩：窄屏下点空白收起侧栏 -->
    <div v-if="isNarrow && mobileOpen" class="cube-backdrop" @click="mobileOpen = false" />

    <aside class="cube-sidebar">
      <!-- 品牌区：点击必须回工作台（铁律 E4-M3） -->
      <div class="cube-brand" role="button" tabindex="0" @click="goHome" @keyup.enter="goHome">
        <div class="cube-brand__mark">{{ brandInitial }}</div>
        <span v-show="!collapsed" class="cube-brand__name">{{ appTitle }}</span>
      </div>

      <!-- B-06 菜单搜索：按名称过滤（展开态显示；命中父级自动带出子级） -->
      <div v-show="!collapsed" class="cube-menu-search">
        <el-input
          v-model="menuKeyword"
          :prefix-icon="Search"
          :placeholder="$t('搜索菜单')"
          size="small"
          clearable
        />
      </div>

      <el-scrollbar class="cube-sidebar__scroll">
        <div v-if="menuLoading" class="cube-menu-skeleton">
          <el-skeleton :rows="6" animated />
        </div>

        <div v-else-if="menuError" class="cube-menu-error">
          <p>{{ menuError }}</p>
          <el-button size="small" @click="loadMenus(true)">{{ $t('重试') }}</el-button>
        </div>

        <el-menu
          v-else
          ref="menuRef"
          :default-active="activeIndex"
          :default-openeds="openeds"
          :collapse="collapsed"
          :collapse-transition="false"
          class="cube-menu"
          @select="onSelect"
          @open="onOpen"
        >
          <MenuItems :nodes="visibleMenus" />
        </el-menu>

        <el-empty
          v-if="!menuLoading && !menuError && !visibleMenus.length"
          :description="menuKeyword ? $t('没有匹配的菜单') : $t('当前账号暂无可访问菜单')"
          :image-size="72"
        />
      </el-scrollbar>
    </aside>

    <div class="cube-main">
      <header class="cube-header">
        <div class="cube-header__left">
          <el-button text class="cube-header__icon-btn" :aria-:label="$t('collapsed ? $t(\'展开菜单\') : $t(\'收起菜单\')')" @click="toggleSidebar">
            <el-icon :size="18"><component :is="collapsed ? Expand : Fold" /></el-icon>
          </el-button>

          <el-breadcrumb separator="/" class="cube-breadcrumb">
            <el-breadcrumb-item :to="{ path: DEFAULT_ROUTE }">{{ $t('工作台') }}</el-breadcrumb-item>
            <el-breadcrumb-item v-for="node in trail" :key="node.id">{{ node.displayName }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <div class="cube-header__right">
          <!-- B-04 租户切换器：登录响应头带过租户上下文才渲染；无权限时组件自降级为只读 -->
          <TenantSwitcher v-if="tenantCode" compact />

          <!-- F-01 通知铃铛：未读数 30s 轮询 + SSE 可选加速；端点不可用时面板内显式降级 -->
          <NotifyBell />

          <!-- B-07 语言切换：词表即时生效 + 组件库文案 + Accept-Language + <html lang> -->
          <el-dropdown trigger="click" @command="changeLocale">
            <span class="cube-lang" :title="$t('语言')">
              <span class="cube-lang__label">{{ locale === 'zh_CN' ? $t('中') : 'EN' }}</span>
              <el-icon :size="12"><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="l in languageList"
                  :key="l.value"
                  :command="l.value"
                  :class="{ 'is-active-lang': locale === l.value }"
                >
                  {{ l.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>

          <el-tooltip :content="isDark ? $t('切换到浅色') : $t('切换到深色')" placement="bottom">
            <el-button text circle class="cube-header__icon-btn" aria-:label="$t('切换主题')" @click="toggleTheme">
              <el-icon :size="17"><component :is="isDark ? Sunny : Moon" /></el-icon>
            </el-button>
          </el-tooltip>

          <el-dropdown trigger="click" @command="onCommand">
            <span class="cube-user">
              <el-avatar :size="26" class="cube-user__avatar">{{ initial }}</el-avatar>
              <span class="cube-user__name">{{ displayName }}</span>
              <el-icon :size="12"><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item disabled>
                  <span class="cube-muted">{{ $t('已登录：{p1}', { p1: auth.username || '—' }) }}</span>
                </el-dropdown-item>
                <!-- B-03/G-01：个人中心入口（角色/资料/头像在 AccountView 内） -->
                <el-dropdown-item command="account" divided>{{ $t('个人中心') }}</el-dropdown-item>
                <el-dropdown-item command="security">{{ $t('安全中心') }}</el-dropdown-item>
                <el-dropdown-item command="logout" divided>{{ $t('退出登录') }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </header>

      <!-- B-05 多标签：路由变化即开/激活标签；sessionStorage 恢复；首页固定 -->
      <TabBar />

      <main class="cube-content">
        <router-view v-slot="{ Component }">
          <component :is="Component" />
        </router-view>
      </main>
    </div>

    <!-- 外观设置：主题 / 品牌色 / 密度（E7 第三处接线，删了等于没做暗色） -->
    <SettingPanel />

    <!-- I-01 AI 助手：悬浮球 + 抽屉对话；GetAiConfig 未开启时整体不渲染（显式降级） -->
    <AiChatPanel />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowDown, Expand, Fold, Moon, Search, Sunny } from '@element-plus/icons-vue';
import MenuItems from '@/components/cube/MenuItems.vue';
import SettingPanel from '@/components/cube/SettingPanel.vue';
import TabBar from '@/components/cube/TabBar.vue';
import NotifyBell from '@/components/cube/NotifyBell.vue';
import TenantSwitcher from '@/components/cube/TenantSwitcher.vue';
import AiChatPanel from '@/components/cube/AiChatPanel.vue';
import { languageList, t } from '@/locales';
import { useLocale } from '@/locales/useLocale';
import { APP_TITLE, DEFAULT_ROUTE } from '@/config/app';
import { getTenantCode } from '@/api/token';
import { useAuthStore } from '@/stores/auth';
import { useSettingStore } from '@/stores/setting';
import { flattenLeaves, menuPath, type MenuNode } from '@/utils/menu';

/**
 * 主框架（侧栏 + 顶栏 + 内容区）
 *
 * 铁律 E4：
 *  M1 菜单只来自后端 GetMenuTree，前端不 push 任何业务项
 *  M2 只做 url → 路由归一化（menuPath），不产生新入口
 *  M3 品牌点击回工作台
 *  M4 一级菜单必须有图标（resolveIcon 推断兜底）
 *  M5 同层只展开一个（@open 时关闭同父兄弟，不同父互不影响）
 */
const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const setting = useSettingStore();

const appTitle = APP_TITLE;
const DEFAULT_ROUTE_PATH = DEFAULT_ROUTE;
const tenantCode = ref(getTenantCode());
const menuRef = ref<any>(null);
const menuLoading = ref(false);
const menuError = ref('');
const mobileOpen = ref(false);
const isNarrow = ref(false);

const collapsed = computed(() => !isNarrow.value && setting.collapsed);
const isDark = computed(() => setting.isDark);

// B-07 语言切换（词表/组件库文案/<html lang>/Accept-Language 四处同步在 useLocale 内闭环）
const { locale, changeLocale } = useLocale();
const menus = computed<MenuNode[]>(() => auth.menus);

/* ------------------------------ B-06 菜单搜索 ------------------------------ */

const menuKeyword = ref('');

/**
 * 按关键字过滤菜单树（名称包含，大小写不敏感）。
 * 命中叶子的**祖先链必须保留**（否则命中项没有分组上下文）；无关键字时原样返回。
 * 拼音/首字母检索未启用（避免引入 pinyin 依赖）；有需要时可在此扩展 pinyin 匹配。
 */
const visibleMenus = computed<MenuNode[]>(() => {
  const kw = menuKeyword.value.trim().toLowerCase();
  if (!kw) return menus.value;
  const filter = (nodes: MenuNode[]): MenuNode[] => {
    const out: MenuNode[] = [];
    for (const n of nodes) {
      const kids = n.children?.length ? filter(n.children) : [];
      const self = String(n.displayName ?? '').toLowerCase().includes(kw);
      if (self || kids.length) out.push(kids.length ? { ...n, children: kids } : n);
    }
    return out;
  };
  return filter(menus.value);
});
const brandInitial = computed(() => appTitle.slice(0, 1).toUpperCase());
const displayName = computed(() => auth.username || '未命名用户');
const initial = computed(() => (auth.username || 'U').slice(0, 1).toUpperCase());

/** index → 节点（含所有层级） */
const indexMap = computed(() => {
  const map = new Map<string, MenuNode>();
  const visit = (nodes: MenuNode[]) => {
    for (const n of nodes) {
      map.set(`menu-${n.id}`, n);
      if (n.children?.length) visit(n.children);
    }
  };
  visit(menus.value);
  return map;
});

/** index → 父 index（同层互斥判定用） */
const parentOf = computed(() => {
  const map = new Map<string, string | null>();
  const visit = (nodes: MenuNode[], parent: string | null) => {
    for (const n of nodes) {
      const idx = `menu-${n.id}`;
      map.set(idx, parent);
      if (n.children?.length) visit(n.children, idx);
    }
  };
  visit(menus.value, null);
  return map;
});

function matchesRoute(node: MenuNode): boolean {
  const path = menuPath(node);
  if (!path) return false;
  return route.path === path || route.path.startsWith(path + '/');
}

/**
 * 父级 url `/Ledger` 也会前缀命中 `/Ledger/Equipment`。
 * 取路径最长的那一个，当前页才是菜单高亮和面包屑的末项。
 */
function bestMenuMatch(): [string, MenuNode] | undefined {
  let best: [string, MenuNode] | undefined;
  let bestLen = -1;
  for (const entry of indexMap.value) {
    const node = entry[1];
    if (!matchesRoute(node)) continue;
    const len = menuPath(node).length;
    if (len > bestLen) {
      best = entry;
      bestLen = len;
    }
  }
  return best;
}

const activeIndex = computed(() => bestMenuMatch()?.[0] ?? '');

const trail = computed<MenuNode[]>(() => {
  const hit = bestMenuMatch();
  if (!hit) return [];
  const chain: MenuNode[] = [];
  let cur: string | null = hit[0];
  while (cur) {
    const node = indexMap.value.get(cur);
    if (node) chain.unshift(node);
    cur = parentOf.value.get(cur) ?? null;
  }
  return chain;
});

/** 首屏展开当前路由的祖先链 */
const openeds = computed(() => {
  const chain: string[] = [];
  let cur: string | null = activeIndex.value || null;
  while (cur) {
    chain.unshift(cur);
    cur = parentOf.value.get(cur) ?? null;
  }
  return chain.slice(0, -1);
});

async function loadMenus(force = false) {
  menuLoading.value = true;
  menuError.value = '';
  try {
    await auth.loadMenus(force);
  } catch (e: any) {
    menuError.value = e?.message || '菜单加载失败';
  } finally {
    menuLoading.value = false;
  }
}

function onSelect(index: string) {
  const node = indexMap.value.get(index);
  mobileOpen.value = false;
  if (!node) return;
  const path = menuPath(node);
  if (path && path !== route.path) router.push(path);
}

/** M5：展开某分组时，关闭同父节点下的其它分组；不同父节点互不影响 */
function onOpen(index: string) {
  const parent = parentOf.value.get(index) ?? null;
  for (const [idx, p] of parentOf.value) {
    if (idx !== index && (p ?? null) === parent) menuRef.value?.close?.(idx);
  }
}

function goHome() {
  router.push(DEFAULT_ROUTE_PATH);
}

function toggleSidebar() {
  if (isNarrow.value) mobileOpen.value = !mobileOpen.value;
  else setting.toggleCollapsed();
}

function toggleTheme() {
  setting.setTheme(isDark.value ? 'light' : 'dark');
}

async function onCommand(command: string) {
  if (command === 'account') {
    router.push('/account');
    return;
  }
  if (command === 'security') {
    router.push('/account?tab=password');
    return;
  }
  if (command !== 'logout') return;
  try {
    await ElMessageBox.confirm(t('退出后需要重新登录，确定退出吗？'), '退出登录', {
      type: 'warning',
      confirmButtonText: '退出',
      cancelButtonText: '取消',
    });
  } catch {
    return;
  }
  await auth.logout();
  ElMessage.success(t('已退出登录'));
  router.replace('/login');
}

let media: MediaQueryList | null = null;
function syncNarrow() {
  isNarrow.value = !!media?.matches;
  if (!isNarrow.value) mobileOpen.value = false;
}

onMounted(() => {
  media = window.matchMedia('(max-width: 900px)');
  syncNarrow();
  media.addEventListener?.('change', syncNarrow);
  loadMenus();
});

onBeforeUnmount(() => {
  media?.removeEventListener?.('change', syncNarrow);
});

/** 路由变化：收起移动端菜单，并展开当前项的祖先链 */
watch(
  () => route.path,
  () => {
    mobileOpen.value = false;
    let cur: string | null = activeIndex.value || null;
    const chain: string[] = [];
    while (cur) {
      chain.unshift(cur);
      cur = parentOf.value.get(cur) ?? null;
    }
    chain.slice(0, -1).forEach((idx) => menuRef.value?.open?.(idx));
  },
);

/** 工作台快捷入口复用同一份菜单数据，避免第二次请求 */
const leaves = computed(() => flattenLeaves(menus.value));
defineExpose({ leaves });
</script>

<style scoped>
.cube-layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
  background: var(--el-bg-color-page);
}

/* ============================ 侧栏 ============================ */
.cube-sidebar {
  display: flex;
  flex-direction: column;
  flex: 0 0 var(--cube-sidebar-width);
  width: var(--cube-sidebar-width);
  background: var(--el-bg-color);
  border-right: 1px solid var(--el-border-color-light);
  transition: width var(--cube-duration) var(--cube-ease), flex-basis var(--cube-duration) var(--cube-ease);
  z-index: 30;
}

.is-collapsed .cube-sidebar {
  flex-basis: var(--cube-sidebar-collapsed);
  width: var(--cube-sidebar-collapsed);
}

.cube-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--cube-header-height);
  padding: 0 16px;
  flex-shrink: 0;
  cursor: pointer;
  user-select: none;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.cube-brand__mark {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  background: linear-gradient(135deg, var(--el-color-primary), var(--el-color-primary-dark-2));
  border-radius: 9px;
  box-shadow: 0 4px 10px rgba(37, 99, 235, 0.28);
}

.cube-brand__name {
  overflow: hidden;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--el-text-color-primary);
}

.cube-menu-search {
  padding: 8px 12px 0;
}

.cube-menu-search :deep(.el-input__wrapper) {
  background: var(--el-fill-color-light);
  box-shadow: none;
}

.cube-sidebar__scroll {
  flex: 1;
  padding: 8px 0 16px;
  overflow-x: hidden;
}

.cube-menu {
  border-right: none;
  background: transparent;
}

.cube-menu:not(.el-menu--collapse) {
  width: 100%;
}

/* 菜单项：8px 圆角 + 选中底色 + 左侧 3px 指示条 */
.cube-menu :deep(.el-menu-item),
.cube-menu :deep(.el-sub-menu__title) {
  height: 38px;
  line-height: 38px;
  margin: 2px 8px;
  padding-left: 12px !important;
  border-radius: var(--cube-radius-control);
  font-size: 13.5px;
  color: var(--el-text-color-regular);
}

.cube-menu :deep(.el-menu-item:hover),
.cube-menu :deep(.el-sub-menu__title:hover) {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
}

.cube-menu :deep(.el-menu-item.is-active) {
  position: relative;
  font-weight: 500;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.cube-menu :deep(.el-menu-item.is-active)::before {
  content: '';
  position: absolute;
  left: 0;
  top: 50%;
  width: 3px;
  height: 16px;
  background: var(--el-color-primary);
  border-radius: 0 3px 3px 0;
  transform: translateY(-50%);
}

.cube-menu :deep(.el-sub-menu .el-menu-item) {
  min-width: 0;
  padding-left: 40px !important;
}

.cube-menu :deep(.el-icon) {
  width: 18px;
  font-size: 16px;
}

.cube-menu-skeleton {
  padding: 8px 16px;
}

.cube-menu-error {
  padding: 16px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
}

.cube-menu-error .el-button {
  margin-top: 8px;
}

/* ============================ 主区 ============================ */
.cube-main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.cube-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: var(--cube-header-height);
  padding: 0 20px 0 12px;
  flex-shrink: 0;
  background: var(--el-bg-color);
  border-bottom: 1px solid var(--el-border-color-light);
}

.cube-header__left,
.cube-header__right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cube-header__icon-btn {
  color: var(--el-text-color-regular);
}

.cube-breadcrumb {
  font-size: 13px;
}

.cube-breadcrumb :deep(.el-breadcrumb__inner) {
  color: var(--el-text-color-secondary);
  font-weight: 400;
}

.cube-breadcrumb :deep(.el-breadcrumb__item:last-child .el-breadcrumb__inner) {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.cube-tenant {
  font-family: var(--cube-font-mono);
  font-size: 11px;
}

/* B-07 语言切换触发器 */
.cube-lang {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: var(--cube-radius-control, 6px);
  cursor: pointer;
  color: var(--el-text-color-regular);
  transition: background-color var(--cube-duration) var(--cube-ease);
}
.cube-lang:hover {
  background: var(--el-fill-color-light);
  color: var(--el-color-primary);
}
.cube-lang__label {
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
}
:global(.is-active-lang) {
  color: var(--el-color-primary);
  font-weight: 600;
  background: var(--el-color-primary-light-9);
}

.cube-user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--cube-radius-control);
  cursor: pointer;
  transition: background var(--cube-duration) var(--cube-ease);
}

.cube-user:hover {
  background: var(--el-fill-color-light);
}

.cube-user__avatar {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary-dark-2);
  font-size: 12px;
  font-weight: 600;
}

.cube-user__name {
  max-width: 120px;
  overflow: hidden;
  font-size: 13px;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.cube-content {
  flex: 1;
  padding: var(--cube-page-padding);
  overflow: auto;
}

/* ============================ 窄屏 ============================ */
.is-narrow .cube-sidebar {
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  transform: translateX(-100%);
  transition: transform var(--cube-duration) var(--cube-ease);
  box-shadow: var(--cube-shadow-lg);
}

.is-narrow.is-mobile-open .cube-sidebar {
  transform: none;
}

.cube-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.4);
  z-index: 25;
}

.is-narrow .cube-content {
  padding: 12px;
}

@media (max-width: 640px) {
  .cube-user__name,
  .cube-tenant {
    display: none;
  }
}
</style>
