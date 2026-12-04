import { useLocalStorage } from '@vueuse/core';
import type { GlobalConfigProvider } from 'tdesign-vue-next';
import { computed } from 'vue';

import type { SupportedLocale } from '@/locales/index';
import { i18n, localeConfigKey, supportedLocales } from '@/locales/index';

export function useLocale() {
  const locale = computed({
    get: () => i18n.global.locale.value,
    set: (val: string) => {
      i18n.global.locale.value = val;
    },
  });
  const storedLocale = useLocalStorage<SupportedLocale>(localeConfigKey, 'zh_CN');

  const changeLocale = (lang: string) => {
    const validLang = supportedLocales.includes(lang as SupportedLocale) ? (lang as SupportedLocale) : 'zh_CN';
    locale.value = validLang;
    storedLocale.value = validLang;
    // B-07：语言切换要同步两处 —— <html lang>（SEO/读屏/RTL 前提）与后续请求头。
    // Accept-Language 在 http.ts 拦截器里按 localStorage 实时读取（避免 api 层反向依赖本模块）。
    document.documentElement.lang = validLang.replace('_', '-');
    // J-01 RTL：按语言基码决定 <html dir>。当前词表仅 zh_CN/en_US（均 LTR），
    // 未来接入 ar/he/fa/ur 等 RTL 语言时，此处零改动自动生效；TDesign 组件本身
    // 对 RTL 支持有限，落地 RTL 皮肤时需同步做组件级镜像审查。
    const RTL_BASES = ['ar', 'he', 'fa', 'ur'];
    document.documentElement.dir = RTL_BASES.includes(validLang.split('_')[0]) ? 'rtl' : 'ltr';
  };

  const getComponentsLocale = computed(() => {
    return (i18n.global.getLocaleMessage(locale.value) as Record<string, any>).componentsLocale as GlobalConfigProvider;
  });

  return {
    changeLocale,
    getComponentsLocale,
    locale,
  };
}
