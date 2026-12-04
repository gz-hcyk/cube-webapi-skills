import { createApp } from 'vue';
import { createPinia } from 'pinia';
import ElementPlus from 'element-plus';
import * as ElementPlusIconsVue from '@element-plus/icons-vue';

// 样式顺序不可调：组件库 → 组件库暗色 → 我们的令牌 → 页面骨架
import 'element-plus/dist/index.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import '@/styles/tokens.css';
import '@/styles/theme-dark.css';
import '@/styles/page.css';

import App from './App.vue';
import router from './router';
import i18n from '@/locales';
import { setForbiddenHandler, setRateLimitedHandler } from '@/api/http';
import { useSettingStore } from '@/stores/setting';
import { ElMessage } from 'element-plus';

/**
 * 入口（落位：src/main.ts）
 *
 * 四件必须做的事（删任一都会有"功能消失但不报错"的症状）：
 *  1. 全局注册 Element Plus 图标——菜单图标是 `<component :is="名称">` 动态渲染的；
 *  2. 引 theme-dark.css —— 否则 html.dark 只切了变量的一半；
 *  3. 启动时 setting.load() —— 还原偏好并把品牌色阶注入 <html>（E7）；
 *  4. 注入 403/429 分流钩子（B-08/J-03）——否则越权请求只有控制台一条报错，页面无任何反馈。
 */
const app = createApp(App);

// 1) 图标全局注册：菜单/MenuItems 里用字符串名动态渲染图标
for (const [name, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(name, component as any);
}

const pinia = createPinia();
app.use(pinia);
app.use(router);
app.use(ElementPlus);

// B-07/J-01：应用级 i18n（自然键方案）；组件库文案由 App.vue 的 el-config-provider 切换
app.use(i18n);

// 3) 外观偏好必须在挂载前生效，避免首屏白闪
useSettingStore(pinia).load();

// 4) 全局 403 / 429 分流（B-08 / J-03）。
//    403 与 401 是**两件事**：401 掉线（清令牌回登录），403 只是没权限（留在原页、给可读解释）。
setForbiddenHandler((info) => {
  // 已在错误页则不重复跳转（避免连续 403 触发抖动）
  if (router.currentRoute.value.path === '/403') return;
  router.push({ path: '/403', query: info.url ? { from: info.url } : undefined });
});
setRateLimitedHandler((info) => {
  const wait = info.retryAfter ? `${info.retryAfter} 秒后` : '稍后';
  ElMessage.warning(`请求过于频繁，请${wait}再试`);
});

app.mount('#app');
