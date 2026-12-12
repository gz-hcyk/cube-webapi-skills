import { ref } from 'vue'

/**
 * 菜单显示名注册表：`{area}/{controller}` → 后端 `GetMenuTree` 的 displayName。
 *
 * 铁律 M1：菜单与业务名称的**唯一权威**来自后端，前端不得硬编码。
 * 页面标题 / 面包屑一律查这张表，查不到才回落控制器名。
 */
const titles = ref<Record<string, string>>({})
const areaTitles = ref<Record<string, string>>({})

/**
 * 菜单表版本号：每次 `registerMenuTitles` 写入后自增。
 *
 * 存在原因（时序缺陷）：菜单树是**异步**拉取的，而 TabBar 的标签文字只在
 * `route.fullPath` 变化时算一次并写进 `sessionStorage`。首屏进入实体页时菜单树
 * 往往还没到，标签会把 `Lov` 甚至 `/ Lov` 这类路径串固化下来，之后再也不会纠正。
 * 面包屑是 `computed`（依赖 titles/areaTitles 这两个 ref）所以能自动重算，
 * 标签不是——故需要一个显式的版本号供其 watch。
 */
const menuVersion = ref(0)

/** 后端 url 归一化为 `{area}/{controller}` 形态（绝对路径才可归一；`~/X` 无区名，跳过） */
function norm(url?: string): string {
  const u = String(url || '').trim()
  if (!u || u === '~' || u.startsWith('~/')) return ''
  return u.replace(/^\/+/, '').replace(/^api\//i, '').toLowerCase()
}

export function registerMenuTitles(roots: any[]): void {
  const m: Record<string, string> = { ...titles.value }
  const a: Record<string, string> = { ...areaTitles.value }
  for (const r of roots || []) {
    const ak = norm(r?.url).split('/')[0]
    if (ak) a[ak] = r.displayName || r.name || ak
    for (const c of r?.children || []) {
      const k = norm(c?.url)
      if (k) m[k] = c.displayName || c.name || k
    }
  }
  titles.value = m
  areaTitles.value = a
  menuVersion.value++
}

/** 菜单表版本号（响应式）：供一次性快照类消费方 watch 后重算，见文件头说明 */
export function useMenuVersion() {
  return menuVersion
}

export function titleOf(area?: string, controller?: string): string {
  if (!area || !controller) return ''
  return titles.value[`${area}/${controller}`.toLowerCase()] || ''
}

export function areaTitleOf(area?: string): string {
  if (!area) return ''
  return areaTitles.value[String(area).toLowerCase()] || ''
}

/**
 * 页面/标签/标题的**统一取名入口**——凡是把 area/controller 展示给用户的地方都走这里，
 * 不要在调用点自行拼 `${area} / ${controller}`：那会把 `Admin / Lov` 这类内部路径
 * 暴露给用户，也正是「面包屑显示值集管理、标题行显示 Admin / Lov」不一致的成因。
 *
 * 优先级（铁律 M1：业务名称唯一权威在后端）：
 *   1. 后端菜单 `displayName`（= 不超过 20 字的实体 DisplayName，如「值集管理」）；
 *   2. 控制器名原文（菜单尚未就绪或该控制器未挂菜单时的降级，宁可难看也不显示空）；
 *   3. 空串（area/controller 都缺，调用方自行兜底）。
 *
 * @param area 区域名（如 `Admin`）
 * @param controller 控制器名（如 `Lov`）
 */
export function entityTitleOf(area?: string, controller?: string): string {
  if (!controller) return areaTitleOf(area)
  return titleOf(area, controller) || String(controller)
}
