<template>
  <!-- 多标签栏（B-05）：对标 MVC 版的页签式导航。
       设计取舍：标签是**纯前端会话态**，不参与权限判定——权限仍由菜单与后端控制；
       标签只解决「在多个列表/详情间来回切换不想重新查询」这一件事。 -->
  <div class="cube-tabbar">
    <div class="tab-scroll">
      <div
        v-for="t in tabs"
        :key="t.path"
        class="tab-item"
        :class="{ active: t.path === activePath, home: t.pinned }"
        @click="go(t)"
        @contextmenu.prevent="onContextMenu($event, t)"
      >
        <span class="tab-text" :title="t.label">{{ t.label }}</span>
        <t-icon
          v-if="!t.pinned"
          name="close"
          class="tab-close"
          @click.stop="close(t)"
        />
      </div>
    </div>
    <t-dropdown :options="menuOptions" trigger="click" @click="onMenuPick">
      <t-button theme="default" variant="text" shape="square" class="tab-more">
        <t-icon name="ellipsis" />
      </t-button>
    </t-dropdown>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { titleOf, areaTitleOf } from '@/api/menuTitles'
import { bumpPageReload } from '@/utils/pageReload'

/**
 * 多标签栏。要点（都是踩过的坑）：
 *  1. **首页标签常驻不可关**：否则「关全部」会把用户扔到一个没有标签的空壳里；
 *  2. 状态落 `sessionStorage`：刷新保留、关浏览器即清（不污染下次会话，也不跨账号串味）；
 *  3. 同一 path 重复打开只更新标题、不新增标签；标题以**菜单权威名**为准，
 *     取不到时退回路由路径（不要显示 `Admin/User` 这类内部路径给用户）。
 */
interface TabItem {
  path: string
  label: string
  /** 首页标签（工作台）常驻 */
  pinned?: boolean
}

const STORAGE_KEY = 'cube_tabs_v1'
const HOME: TabItem = { path: '/dashboard', label: '工作台', pinned: true }

const route = useRoute()
const router = useRouter()

const tabs = ref<TabItem[]>(load())
const activePath = computed(() => route.fullPath)

function load(): TabItem[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    const list = raw ? (JSON.parse(raw) as TabItem[]) : []
    if (!Array.isArray(list) || !list.length) return [{ ...HOME }]
    // 首页口径统一：老数据里可能没有 pinned 标记
    const rest = list.filter((t) => t.path !== HOME.path)
    return [{ ...HOME }, ...rest]
  } catch {
    return [{ ...HOME }]
  }
}

function persist() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs.value))
  } catch {
    /* 隐私模式/配额满：标签退化为「仅本次内存有效」，不阻断导航 */
  }
}

/**
 * 标题解析（优先菜单权威名，其次路由名，最后路径末段）：
 *  - `/entity/{area}/{controller}` → `titleOf(area, controller)`（后端 displayName）；
 *  - `/dashboard`、`/account` 这类内置页给固定中文名（它们不在菜单树里）；
 *  - 取不到就退回末段路径——宁可难看，也不要显示空标签。
 */
const BUILTIN: Record<string, string> = {
  '/dashboard': '工作台',
  '/account': '个人资料',
  '/403': '无权限',
  '/404': '页面不存在',
}

function labelFor(path: string): string {
  const pure = path.split('?')[0]
  if (BUILTIN[pure]) return BUILTIN[pure]
  const seg = pure.split('/').filter(Boolean)
  // /entity/:area/:controller
  if (seg[0] === 'entity' && seg.length >= 3) {
    const t = titleOf(seg[1], seg[2]) || `${areaTitleOf(seg[1])} / ${seg[2]}`
    if (t) return t
  }
  return seg.length ? decodeURIComponent(seg[seg.length - 1]) : HOME.label
}

function addTab(path: string) {
  const exist = tabs.value.find((t) => t.path === path)
  if (exist) {
    exist.label = labelFor(path)
    persist()
    return
  }
  tabs.value.push({ path, label: labelFor(path) })
  persist()
}

watch(
  () => route.fullPath,
  (p) => {
    if (p) addTab(p)
  },
  { immediate: true },
)

function go(t: TabItem) {
  if (t.path !== route.fullPath) router.push(t.path)
}

function close(t: TabItem) {
  if (t.pinned) return
  const idx = tabs.value.findIndex((x) => x.path === t.path)
  tabs.value = tabs.value.filter((x) => x.path !== t.path)
  persist()
  // 关掉的是当前页 → 落到右侧邻居，没有则左侧，再没有则首页
  if (t.path === route.fullPath) {
    const next = tabs.value[idx] ?? tabs.value[idx - 1] ?? tabs.value[0] ?? HOME
    router.push(next.path)
  }
}

function closeOthers(keep: TabItem) {
  tabs.value = tabs.value.filter((x) => x.pinned || x.path === keep.path)
  persist()
  if (keep.path !== route.fullPath) router.push(keep.path)
}

function closeAll() {
  tabs.value = tabs.value.filter((x) => x.pinned)
  persist()
  if (route.fullPath !== HOME.path) router.push(HOME.path)
}

function refresh(t: TabItem) {
  // 刷新 = 让当前页组件重挂载（细节见 utils/pageReload.ts）：
  // 不整页 reload，保住主题/标签/折叠等前端状态，只重拉这一页的数据。
  if (t.path !== route.fullPath) router.push(t.path)
  else bumpPageReload()
}

const menuOptions = [
  { content: '关闭其他', value: 'others' },
  { content: '关闭全部', value: 'all' },
  { content: '刷新当前页', value: 'refresh' },
]

function onMenuPick(opt: { value?: string | number | Record<string, any> }) {
  const cur = tabs.value.find((t) => t.path === route.fullPath) ?? tabs.value[0]
  if (opt.value === 'others' && cur) closeOthers(cur)
  else if (opt.value === 'all') closeAll()
  else if (opt.value === 'refresh' && cur) refresh(cur)
}

/** 右键菜单：只做「关闭」，避免下拉里再塞一层 */
function onContextMenu(_e: MouseEvent, t: TabItem) {
  close(t)
}
</script>

<style scoped>
.cube-tabbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: var(--td-bg-color-container);
  border-bottom: 1px solid var(--td-component-stroke);
}
.tab-scroll {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}
.tab-scroll::-webkit-scrollbar {
  display: none;
}
.tab-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--td-component-stroke);
  border-radius: 6px;
  background: var(--td-bg-color-container);
  color: var(--td-text-color-secondary);
  cursor: pointer;
  max-width: 200px;
  flex: 0 0 auto;
  transition: color 0.15s, border-color 0.15s, background 0.15s;
}
.tab-item:hover {
  color: var(--td-brand-color);
  border-color: var(--td-brand-color-light-active);
}
.tab-item.active {
  color: var(--td-brand-color);
  border-color: var(--td-brand-color);
  background: var(--td-brand-color-light);
  font-weight: 500;
}
.tab-text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}
.tab-close {
  font-size: 14px;
  border-radius: 50%;
}
.tab-close:hover {
  background: var(--td-bg-color-component-hover);
}
.tab-more {
  flex: 0 0 auto;
}
</style>
