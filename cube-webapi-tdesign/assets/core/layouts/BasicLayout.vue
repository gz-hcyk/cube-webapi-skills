<template>
  <t-layout class="basic-layout">
    <!-- 侧边布局：左侧导航栏 -->
    <t-aside
      v-if="setting.layout === 'side'"
      :width="setting.collapsed ? '64px' : '232px'"
      class="side"
      :class="{ collapsed: setting.collapsed }"
    >
      <div class="side-brand" @click="goHome">
        <div class="lg">C</div>
        <b>{{ $t('魔方控制台') }}</b>
      </div>
      <!-- 菜单区：数据来自后端 GetMenuTree（铁律 M1），仅样式对齐 Starter，不写死业务菜单 -->
      <div class="side-menu">
        <MenuSidebar orientation="vertical" theme="dark" :collapsed="setting.collapsed" @navigate="onNavigate" />
      </div>
    </t-aside>

    <t-layout class="main-layout">
      <!-- 顶部布局：横向菜单直接作为顶栏（logo + 菜单 + 操作区） -->
      <t-header v-if="setting.layout === 'top'" class="topbar topbar-head">
        <MenuSidebar orientation="horizontal" :theme="menuTheme" @navigate="onNavigate">
          <template #logo>
            <div class="side-brand side-brand-head" @click="goHome">
              <div class="lg">C</div>
              <b>{{ $t('魔方控制台') }}</b>
            </div>
          </template>
          <template #operations>
            <div class="top-actions">
              <t-input v-if="!isNarrow" class="top-search" :placeholder="$t('搜索设备名称 / 编号 / IP')" clearable>
                <template #prefix-icon><t-icon name="search" /></template>
              </t-input>
              <TenantSwitcher compact />
              <NotifyBell />
              <t-dropdown :options="userMenu" @click="onUserMenu" trigger="click">
                <div class="topbar-user">
                  <t-avatar size="28px" class="avatar-btn">{{ initial }}</t-avatar>
                  <span v-if="!isNarrow" class="topbar-user-name">{{ username }}</span>
                  <t-icon name="chevron-down" size="16px" />
                </div>
              </t-dropdown>
            </div>
          </template>
        </MenuSidebar>
      </t-header>

      <!-- 侧边布局：常规顶栏（折叠按钮 + 面包屑 + 搜索 + 操作） -->
      <t-header v-else class="topbar">
        <t-button theme="default" variant="text" shape="square" @click="onUserToggleCollapsed">
          <t-icon name="menu-fold" />
        </t-button>
        <div class="crumb-nav">
          <span v-if="!isPhone">{{ areaLabel }}</span>
          <t-icon v-if="!isPhone" name="chevron-right" />
          <b>{{ controllerLabel }}</b>
        </div>
        <t-input v-if="!isNarrow" class="top-search" :placeholder="$t('搜索设备名称 / 编号 / IP')" clearable>
          <template #prefix-icon><t-icon name="search" /></template>
        </t-input>
        <div class="top-actions">
          <TenantSwitcher compact />
          <NotifyBell />
          <t-dropdown :options="userMenu" @click="onUserMenu" trigger="click">
            <div class="topbar-user">
              <t-avatar size="28px" class="avatar-btn">{{ initial }}</t-avatar>
              <span v-if="!isNarrow" class="topbar-user-name">{{ username }}</span>
              <t-icon name="chevron-down" size="16px" />
            </div>
          </t-dropdown>
        </div>
      </t-header>

      <t-content class="content">
        <!-- 多标签栏（B-05）：会话级页签，纯前端状态；首页标签常驻不可关 -->
        <TabBar />
        <div class="content-body">
          <router-view v-slot="{ Component }">
            <!-- key = 路径 + 重挂载计数器：同路径「刷新当前页」也能重建组件（见 utils/pageReload.ts） -->
            <component :is="Component" :key="route.path + '#' + pageReloadKey" />
          </router-view>
        </div>
      </t-content>
    </t-layout>

    <!--
      个性化配置入口（悬浮齿轮按钮 + 右侧抽屉）：
      主题模式（亮/暗）切换、品牌主色选择（政务蓝置首为默认）、布局、元素尺寸。
      这是「支持暗黑模式」的 UI 唯一入口 —— 不挂载它，暗黑模式就是死代码。
    -->
    <SettingPanel />
    <!-- AI 助手（I-01）：开关由 /Cube/GetAiConfig 决定，未启用时组件自降级不渲染入口 -->
    <AiChatPanel />
  </t-layout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { t } from '@/locales';
// 顶栏租户切换：独立组件（内置功能，逻辑见 components/cube/TenantSwitcher.vue）。
// 此处不再内联 t-select：历史实现把租户选项硬编码在布局里，换项目必须改布局，
// 且切换只改本地头、不调服务端——属「界面切了数据没切」的典型缺陷。
import TenantSwitcher from '@/components/cube/TenantSwitcher.vue';
import NotifyBell from '@/components/cube/NotifyBell.vue';
import TabBar from '@/components/cube/TabBar.vue';
import { pageReloadKey } from '@/utils/pageReload';
// TDesign 事件回调类型从包根导入：t-select 的 @change 是 `(value: SelectValue<SelectOption>)`。
// ⚠️ 参数位置按**逆变**检查（strictFunctionTypes），把它写成更窄的类型会 TS2322。
//
// ★ 版本兼容（2026-09-13 实测）：`tdesign-vue-next: ^1.20.2` 是 caret 范围，新工程会装到 1.20.7+。
//   而 1.20.7 起 t-dropdown 的 `onClick` 参数由 `DropdownOption` 改为
//   `TdDropdownItemProps['value']` = `string | number | { [key: string]: any } | undefined`
//   （旧写法 `(d: DropdownOption)` 在 1.20.2 能过、在 1.20.7 **编译失败** → 见 type DropdownClickValue）。
//   故此处一律使用**与包内声明等宽的并集**，两个版本下都成立，不再依赖具体小版本。
import { useAuthStore } from '@/stores/auth';
import { useSettingStore } from '@/stores/setting';
import { getUsernameFromToken } from '@/api/token';
import { titleOf, areaTitleOf } from '@/api/menuTitles';
import MenuSidebar from '@/components/cube/MenuSidebar.vue';
import SettingPanel from '@/components/cube/SettingPanel.vue';
import AiChatPanel from '@/components/cube/AiChatPanel.vue';

const auth = useAuthStore();
const setting = useSettingStore();
const route = useRoute();
const router = useRouter();

// 面包屑取名的路由基准：SPA 形态为 `/{area}/{controller}`；
// 早期形态 `/entity/{area}/{controller}` 仍需兼容（历史链接 / 外部跳转）。
const seg = computed(() => route.path.split('/').filter(Boolean));
const isEntity = computed(() => seg.value[0] === 'entity');

const areaRaw = computed(() => {
  const p = (route.params.area as string) || '';
  if (p) return p;
  return isEntity.value ? seg.value[1] || '' : '';
});
const controllerRaw = computed(() => {
  const p = (route.params.controller as string) || '';
  if (p) return p;
  return isEntity.value ? seg.value[2] || '' : '';
});

// 铁律 M1：面包屑显示名优先取后端菜单 displayName（由 MenuSidebar 拉菜单时 registerMenuTitles 写入），
// 查不到才回落到路由参数原文。绕过它会把 `AssetItem` 这类英文控制器名暴露给用户。
const areaLabel = computed(() => areaTitleOf(areaRaw.value) || areaRaw.value || '概览');
const controllerLabel = computed(
  () => titleOf(areaRaw.value, controllerRaw.value) || controllerRaw.value || '仪表盘',
);

// auth store 为 setup 式，用户名为 `user.name`；token 解析作兜底（刷新后用 token 恢复显示）。
const username = computed(() => auth.user?.name || getUsernameFromToken() || '管理员');
const initial = computed(() => (username.value || '管').slice(0, 1).toUpperCase());

// 顶部布局下菜单主题跟随全局模式（侧边布局固定深色以匹配深蓝侧栏）
const menuTheme = computed<'light' | 'dark'>(() => (setting.mode === 'dark' ? 'dark' : 'light'));

// 顶栏租户切换器由 <TenantSwitcher> 自持（列表来源、切换流程、降级策略都在组件内），
// 布局层不再持有租户状态——布局只负责摆放位置。

function toggleCollapsed() {
  setting.$patch({ collapsed: !setting.collapsed });
}

/* ----------------------------- 响应式（B-09） -----------------------------
 * 断点纪律（一套断点全布局共用，写死在此处避免散落）：
 *   ≥1920px  宽屏：原样（2K/4K 不拉伸变形 —— 表格/表单本身自适应宽度，无 max-width 强掰）
 *   <1280px  中屏：隐藏顶栏搜索框（平板横竖屏切换的常见宽度），用户名只留头像
 *   <1024px  窄屏：侧栏自动折叠为图标态（用户手动展开后本次窗口内不再强折）
 *   <768px   手机：内容区内边距收窄、面包屑只留末段
 * 侦听用 matchMedia（SSR 安全、无 resize 抖动节流问题）。
 */
const isNarrow = ref(false);
const isPhone = ref(false);
let mqTablet: MediaQueryList | null = null;
let mqPhone: MediaQueryList | null = null;
/** 用户在窄屏下手动展开过侧栏 → 本窗口内不再自动折叠 */
let userExpandedInNarrow = false;

function applyBreakpoints() {
  isNarrow.value = !!mqTablet?.matches;
  isPhone.value = !!mqPhone?.matches;
  if (isNarrow.value && !userExpandedInNarrow && !setting.collapsed) {
    setting.$patch({ collapsed: true });
  }
}

function onTabletMq(e: MediaQueryListEvent) {
  isNarrow.value = e.matches;
  if (e.matches) {
    // 进入窄屏：自动折叠；用户随后手动展开则尊重（本次窗口内不再强折）
    if (!setting.collapsed) setting.$patch({ collapsed: true });
  } else if (userExpandedInNarrow) {
    userExpandedInNarrow = false;
  }
}

function onUserToggleCollapsed() {
  // 侧栏折叠按钮走这里：窄屏下手动展开要被记住
  if (isNarrow.value && setting.collapsed) userExpandedInNarrow = true;
  toggleCollapsed();
}

onMounted(() => {
  mqTablet = window.matchMedia('(max-width: 1279px)');
  mqPhone = window.matchMedia('(max-width: 767px)');
  mqTablet.addEventListener('change', onTabletMq);
  mqPhone.addEventListener('change', applyBreakpoints);
  applyBreakpoints();
});
onBeforeUnmount(() => {
  mqTablet?.removeEventListener('change', onTabletMq);
  mqPhone?.removeEventListener('change', applyBreakpoints);
});

/**
 * 后端菜单 url → 前端路由。
 * 后端形态多样：`/Asset/AssetItem`、`Asset/AssetItem`、`~/Ai`、`/api/Admin/User`。
 * 统一剥离 `~` / 前导斜杠 / `api` 前缀后取前两段，落到 `/entity/{area}/{controller}`。
 * ⚠️ 必须补 `/entity/` 前缀：路由表注册的是 `entity/:area/:controller`，
 * 若只拼 `/{area}/{controller}` 会落到 catch-all 重定向回 /dashboard，点击菜单「没反应」
 * （2026-09-13 CubeSkillLab 真机验收发现）。
 */
function onNavigate(url: string) {
  if (!url) return;
  const stripped = url.replace(/^~/, '').replace(/^\/+/, '').replace(/^api\//i, '');
  const parts = stripped.split('/').filter(Boolean).slice(0, 2);
  if (!parts.length) return;
  const target = '/entity/' + parts.join('/');
  if (target === route.path) return;
  router.push(target);
}

// 铁律 M3：默认落地页为 dashboard —— 品牌区（系统名/Logo）与用户菜单均回仪表盘
function goHome() {
  if (route.path !== '/dashboard') router.push('/dashboard');
}

// J-01：用户菜单走词表（computed 随语言即时切换）
const userMenu = computed(() => [
  { content: t('个人资料'), value: 'account' },
  { content: t('返回仪表盘'), value: 'home' },
  { content: t('退出登录'), value: 'logout' },
]);

// t-dropdown 的 @click 参数可能与 `{ value: string | number }` 形状的选项对象、也可能是裸值为真值的
// 宽联合（见上方「版本兼容」说明）。统一收敛成字符串值再做分支，避免依赖具体版本的选项形状。
type DropdownClickValue = string | number | { [key: string]: any } | undefined;

function onUserMenu(d: DropdownClickValue) {
  const value = d && typeof d === 'object' ? (d as { value?: string | number }).value : d;

  if (value === 'account') {
    if (route.path !== '/account') router.push('/account');
    return;
  }
  if (value === 'home') {
    goHome();
    return;
  }
  if (value === 'logout') {
    auth.logout();
    router.push('/login');
  }
}
</script>

<style scoped>
.basic-layout { height: 100vh; }
.side { background: var(--cube-sidebar-bg, var(--cube-sidebar-bg-solid)); border-right: 1px solid var(--cube-sidebar-border); display: flex; flex-direction: column; flex-shrink: 0; transition: width 0.2s; overflow: hidden; }
.side-brand { height: 56px; display: flex; align-items: center; gap: 10px; padding: 0 16px; border-bottom: 1px solid var(--cube-sidebar-border); cursor: pointer; white-space: nowrap; }
.side-brand .lg { width: 30px; height: 30px; flex-shrink: 0; border-radius: 8px; background: var(--cube-brand-gradient); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; }
.side-brand b { font-size: 15px; color: var(--cube-sidebar-text-strong); }
.side-menu { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 8px; min-width: 0; }
.topbar { height: 56px; background: #fff; border-bottom: 2px solid var(--cube-topbar-border); display: flex; align-items: center; padding: 0 20px; gap: 16px; }
.crumb-nav { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--td-text-color-secondary); }
.crumb-nav b { color: var(--td-text-color-primary); font-weight: 500; }
.top-search { flex: 1; max-width: 360px; }
.top-actions { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.tenant { width: 180px; }
.avatar-btn { cursor: pointer; background: var(--cube-brand-gradient); color: #fff; }
/* 顶栏用户区：对齐 Starter 的 header-user-btn 形态（头像 + 用户名 + 下拉箭头） */
.topbar-user {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--td-radius-default);
  transition: background-color var(--td-anim-duration-base);
}
.topbar-user:hover { background-color: var(--td-bg-color-container-hover); }
.topbar-user-name {
  display: inline-flex;
  align-items: center;
  font-size: 14px;
  color: var(--td-text-color-primary);
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
/* ★ 关键：内层 t-layout 也必须 min-width:0。
   它同样是 flex 子项，默认 min-width:auto 表示「不小于内容的 min-content 宽」——列表页宽表
   （LabAsset 实测 19 列 = 1982px，视口 1424px）会把它整个顶宽，.content 随之被顶宽；
   .content 一旦「宽 = 内容宽」，它自身的 scrollWidth == clientWidth 就不再产生内部横向滚动，
   内容溢出于是逃逸到 body → 页面级横向滚动条（观感＝「列表页把页面宽度撑出屏幕」）。
   更隐蔽的连带故障：t-table 的 fixed 列靠 `position:sticky; right:0` 贴靠**滚动容器**
   （.t-table__content，overflow-x:auto）——当滚动发生在 body 而非表格内部时，sticky 列
   永远停在表格末尾、不会贴右，观感＝「操作列没有固定在右侧」。
   故此处 min-width:0 让内层布局可收缩，把滚动权交还给 .content / .t-table__content。
   （2026-09-13 CubeSkillLab 真机实测定位，见 troubleshooting G16） */
.main-layout { min-width: 0; }
/* 内容区：min-width:0 是关键——作为 t-layout 的 flex 子项，默认 min-width:auto 会被超宽表格撑大，
   导致页面出现浏览器横向滚动条，且 t-table 自身横向滚动失效。
   加入多标签栏后改为「纵向 flex 容器」：标签栏固定高度不滚动，正文在 .content-body 内滚动
   （若仍让 .content 整体滚动，标签栏会跟着内容一起滚走，失去「页签常驻」的意义）。 */
.content {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--cube-content-bg);
  min-width: 0;
  padding: 0;
}
.content-body {
  flex: 1;
  min-height: 0;
  min-width: 0;
  padding: 20px;
  overflow: auto;
}

/* 顶部布局：横向菜单作为顶栏，贴合容器底色、去掉默认描边 */
.topbar-head { height: auto; padding: 0; background: var(--td-bg-color-container); border-bottom: 1px solid var(--td-component-stroke); }
.side-brand-head { height: 100%; border-bottom: none; }

/* 侧边栏折叠态：仅显示 logo 与头像，隐藏文字 */
.side.collapsed .side-brand { justify-content: center; padding: 0; }
.side.collapsed .side-brand b { display: none; }

/* ----------------------------- 响应式（B-09） -----------------------------
 * 断点与脚本层 matchMedia 一致（1279/767）：JS 管「组件级显隐/折叠」，
 * CSS 管「间距/字号收缩」。两处断点数字必须同步改。
 * 2K/4K 不做 max-width 强掰：表格与表单本身自适应宽度，硬限宽反而产生大片空白。 */
@media (max-width: 1279px) {
  .topbar { gap: 10px; padding: 0 12px; }
}
@media (max-width: 767px) {
  .content-body { padding: 12px; }
  .topbar { padding: 0 8px; gap: 6px; }
  .side-brand { padding: 0 10px; }
  .side-brand b { display: none; }
}
</style>
