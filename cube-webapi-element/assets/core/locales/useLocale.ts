/**
 * useLocale —— 语言切换 composable（B-07）。
 *
 * 切换语言要同步四处，缺一处都是「切了但没切干净」：
 *   1. vue-i18n 全局 locale（$t / t 即时生效）；
 *   2. localStorage（刷新后还原）；
 *   3. <html lang>（SEO / 读屏 / RTL 前提）；
 *   4. Element Plus 组件库语言包 —— 由 App.vue 的 el-config-provider 读取 componentLocale。
 * Accept-Language 请求头在 http.ts 拦截器里按 localStorage 实时读取（避免 api 层反向依赖本模块）。
 *
 * J-01 RTL：按语言基码决定 <html dir>。当前词表仅 zh_CN/en_US（均 LTR），
 * 未来接入 ar/he/fa/ur 等 RTL 语言时此处零改动自动生效。
 */
import { computed } from 'vue';
import { i18n, localeConfigKey, componentLocaleMap, supportedLocales, type SupportedLocale } from '@/locales';

export function useLocale() {
  const locale = computed<SupportedLocale>({
    get: () => (i18n.global.locale.value as SupportedLocale) ?? 'zh_CN',
    set: (val) => {
      i18n.global.locale.value = val;
    },
  });

  /** Element Plus 组件库语言包（App.vue 的 el-config-provider 用） */
  const componentLocale = computed(() => componentLocaleMap[locale.value] ?? componentLocaleMap.zh_CN);

  function changeLocale(lang: string) {
    const valid = (supportedLocales.includes(lang as SupportedLocale) ? lang : 'zh_CN') as SupportedLocale;
    locale.value = valid;
    localStorage.setItem(localeConfigKey, valid);
    // B-07：语言切换要同步 <html lang>（SEO/读屏/RTL 前提）与后续请求头。
    document.documentElement.lang = valid.replace('_', '-');
    // J-01 RTL：按语言基码决定 <html dir>。
    const RTL_BASES = ['ar', 'he', 'fa', 'ur'];
    document.documentElement.dir = RTL_BASES.includes(valid.split('_')[0]) ? 'rtl' : 'ltr';
  }

  return { locale, componentLocale, changeLocale };
}
