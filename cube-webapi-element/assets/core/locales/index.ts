/**
 * locales/index.ts —— i18n 基座（B-07 / J-01 的共同前置）。
 *
 * 自然键方案：键 = 中文原文；zh_CN 恒等映射；缺失键回退原文（fallbackLocale zh_CN 且键本身是中文）。
 * 添加新语言：① 在 ./lang/ 下加 `<code>.json`（顶层放 lang 字段=语言显示名）；② 在 supportedLocales 登记。
 */
import type { I18nOptions } from 'vue-i18n';
import { createI18n } from 'vue-i18n';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import en from 'element-plus/es/locale/lang/en';

export const localeConfigKey = 'cube-locale';

// 定义支持的语言列表，添加新语言时只需在此处添加
export const supportedLocales = ['zh_CN', 'en_US'] as const;
export type SupportedLocale = (typeof supportedLocales)[number];

/** Element Plus 组件库语言包映射（随应用语言即时切换） */
export const componentLocaleMap = { zh_CN: zhCn, en_US: en } as const;

const langModules = import.meta.glob<{ default: Record<string, any> }>('./lang/*.json', { eager: true });

const langList: { value: SupportedLocale; label: string }[] = [];
const messages: I18nOptions['messages'] = {};

Object.entries(langModules).forEach(([path, module]) => {
  const code = path.match(/\.\/lang\/([^.]+)\.json$/)?.[1] as SupportedLocale | undefined;
  if (!code || !supportedLocales.includes(code)) return;
  const dict = module.default ?? {};
  messages[code] = dict;
  if (typeof (dict as any).lang === 'string') langList.push({ value: code, label: (dict as any).lang });
});

export const languageList = langList;

// 获取初始语言：优先本地存储，其次浏览器偏好，最后默认中文
function getInitialLocale(): SupportedLocale {
  const stored = localStorage.getItem(localeConfigKey);
  if (stored && supportedLocales.includes(stored as SupportedLocale)) return stored as SupportedLocale;
  const preferred = navigator.languages?.[0]?.replace(/-/g, '_');
  if (preferred && supportedLocales.includes(preferred as SupportedLocale)) return preferred as SupportedLocale;
  return 'zh_CN';
}

export const initialLocale = getInitialLocale();

// B-07：首屏即同步 <html lang>（刷新后不走 useLocale 也要保证读屏器拿到正确语言）
if (typeof document !== 'undefined') {
  document.documentElement.lang = initialLocale.replace('_', '-');
}

export const i18n = createI18n({
  legacy: false,
  locale: initialLocale,
  fallbackLocale: 'zh_CN',
  messages,
  globalInjection: true,
});

export const { t } = i18n.global;
export default i18n;
