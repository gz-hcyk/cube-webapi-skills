/* eslint-disable simple-import-sort/imports */
import { createApp } from 'vue';
import TDesign from 'tdesign-vue-next';

import App from './App.vue';
import i18n from './locales';
import router from './router';
// ⚠️ 目录名必须是 stores（复数）：all 模板原带 src/store/，本项目统一归一为 src/stores/，
// 与 assets/core/stores/{auth,setting}.ts 的落位保持一致（scaffold 已同步）。
import { store } from './stores';

import { useSettingStore } from '@/stores/setting';
import { setForbiddenHandler, setRateLimitedHandler } from '@/api/http';
import { MessagePlugin } from 'tdesign-vue-next';

import 'tdesign-vue-next/es/style/index.css';
// 设计令牌：覆盖 TDesign 主题变量（默认品牌色 = 政务蓝 #0f4c9e）。
// ⚠️ 铁律 C3①：必须排在 TDesign 样式**之后**，否则变量被上游样式表覆盖。
import '@/styles/tokens.css';
// 暗色模式令牌：同样必须在 TDesign 样式之后才生效。
import '@/styles/theme-dark.css';
// 工程全局样式（reset + less 变量）：排在令牌之后、业务样式之前。
import '@/styles/index.less';
// B-10 手机深度适配（三层断点/对话框全屏化/触控目标/safe-area）：排在所有样式之后，
// 断点与触控覆盖才能压过上面全部规则（含 tokens/theme-dark）。
import '@/styles/mobile.css';

const app = createApp(App);

app.use(store);
app.use(router);
app.use(i18n);
app.use(TDesign);

// 铁律 C3②：启动即还原个性化偏好（主题模式 light/dark、品牌主色、布局、折叠）。
// 由 setting store 以 inline style 写入 <html>，优先级高于样式表 → 首屏不闪色。
useSettingStore().load();

/**
 * 全局 403 / 429 分流（B-08 / J-03）。
 * 403 与 401 是**两件事**：401 掉线（清令牌回登录），403 只是没权限（留在原页、给可读解释）。
 * 混为一谈的典型后果：越权点击后用户被踢回登录页，以为账号被停用。
 */
setForbiddenHandler((info) => {
  // 已在错误页则不重复跳转（避免连续 403 触发抖动）
  if (router.currentRoute.value.path === '/403') return;
  router.push({ path: '/403', query: info.url ? { from: info.url } : undefined });
});
setRateLimitedHandler((info) => {
  const wait = info.retryAfter ? `${info.retryAfter} 秒后` : '稍后';
  MessagePlugin.warning(`请求过于频繁，请${wait}再试`);
});

app.mount('#app');
