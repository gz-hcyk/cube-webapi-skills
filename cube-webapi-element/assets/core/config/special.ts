/**
 * special.ts —— 特殊控制器注册表（H-07 / D-06 的共同前置）。
 *
 * 背景：`EntityView` 默认把 `/:area/:controller` 全部交给 `ListPage`。
 * 无 GetPage 的控制器（ConfigController<T>、数据库浏览、报表等）掉进 ListPage 的表现是
 * **白屏但不报错**——GetPage 返回空 schema，列和行全空。所以必须先查这张表：
 * 命中 → 渲染专属视图（defineAsyncComponent 懒加载）；未命中 → 走 ListPage。
 *
 * key 规范：`/{area}/{controller}`（与菜单 url 归一化后一致）。
 * 新增特殊页两步：① 写 `views/special/XxxView.vue`；② 在下面登记一行。
 */
import type { Component } from 'vue';

export const SPECIAL_VIEWS: Record<string, () => Promise<Component>> = {
  // 系统设置族（ConfigController<T> 单对象；H-04 的 5 个单对象页共用 ConfigView）
  '/Admin/Core': () => import('@/views/special/ConfigHost.vue').then((m) => m.default),
  '/Admin/Sys': () => import('@/views/special/ConfigHost.vue').then((m) => m.default),
  '/Admin/Star': () => import('@/views/special/ConfigHost.vue').then((m) => m.default),
  '/Admin/XCode': () => import('@/views/special/ConfigHost.vue').then((m) => m.default),
  '/Admin/Cube': () => import('@/views/special/ConfigHost.vue').then((m) => m.default),
  // 服务器信息 / 运行监控（IndexController 非实体控制器；E-01/E-03）
  '/Admin/Index': () => import('@/views/special/ServerInfoView.vue').then((m) => m.default),
  // 文件管理（FileController 非实体控制器；H-05）
  '/Admin/File': () => import('@/views/special/FileView.vue').then((m) => m.default),
  // 数据库管理（DbController 非实体控制器；H-06）
  '/Admin/Db': () => import('@/views/special/DbView.vue').then((m) => m.default),
  // 发布通知（H-06 骨架 + NOTIFY_SEND_URL 显式降级）
  '/Cube/NotifySend': () => import('@/views/special/NotifySendView.vue').then((m) => m.default),
  // 工作台部件管理（WidgetController 非实体控制器；E-02）
  '/Cube/Widget': () => import('@/views/special/WidgetBoardView.vue').then((m) => m.default),
};

/** 查表：命中返回视图加载器，未命中返回 undefined（EntityView 退回 ListPage） */
export function resolveSpecialView(area: string, controller: string) {
  return SPECIAL_VIEWS[`/${area}/${controller}`];
}
