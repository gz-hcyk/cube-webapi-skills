import { ref } from 'vue'

/**
 * 页面重挂载信号（B-05「刷新当前页」用）。
 *
 * 为什么需要它：`<component :is="Component" :key="route.path">` 的 key 只随路径变化，
 * 同一路径 `router.replace` 不会重建组件 → 数据不会重拉。改 key 里带上本计数器即可：
 * 计数器 +1 ⇒ key 变化 ⇒ Vue 销毁重建组件 ⇒ `ListPage.onMounted` 重新拉元数据与数据。
 *
 * 之所以不用 `location.reload()`：整页刷新会丢登录态以外的全部前端状态（主题、标签、折叠），
 * 且带一次白屏，体验上不像「刷新一个页签」。
 */
export const pageReloadKey = ref(0)

export function bumpPageReload() {
  pageReloadKey.value += 1
}
