/**
 * 鉴权 store（登录 / 菜单 / 登出）
 * 落位：src/stores/auth.ts
 *
 * 契约要点：
 *  · 登录 POST /Auth/Login（根族，不带 /api），body { username, password }
 *  · 令牌字段可能是 access_token / accessToken / AccessToken，统一走 normToken
 *  · 菜单 GET /api/Admin/Index/GetMenuTree（区域族，必须带 /api）
 *  · 权限位不在独立接口里，而以 GetPage.setting 与菜单树为准
 */
import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { getRaw, postRaw } from '@/api/http';
import {
  clearTenant,
  clearTokens,
  getToken,
  getUsernameFromToken,
  normToken,
  setTokens,
} from '@/api/token';
import { normalizeMenus, type MenuNode } from '@/utils/menu';

/**
 * 注册/登录类别（后端 RegisterModel.Category 是**整数枚举**，
 * 无 JsonStringEnumConverter——传字符串 'Password' 会 400，必须传数字）。
 */
export enum AuthCategory {
  /** 账号密码登录（默认） */
  Password = 0,
  /** 手机号 + 短信验证码 */
  Mobile = 1,
  /** 邮箱 + 邮件验证码 */
  Mail = 2,
  /** 第三方 OAuth */
  OAuth = 3,
}

export interface OAuthProvider {
  name: string;
  logo: string;
  nickName?: string;
}

export interface LoginConfig {
  code?: number | null;
  name?: string;
  copyright?: string;
  registration?: string;
  loginTip?: string;
  logo?: string;
  loginLogo?: string;
  loginBackground?: string;
  /** 注册段（A-02 注册页的开关矩阵全部来自这里，零硬编码） */
  register?: {
    enabled?: boolean;
    password?: boolean;
    sms?: boolean;
    mail?: boolean;
    requireMobileVerify?: boolean;
    requireMailVerify?: boolean;
    captcha?: boolean;
    [key: string]: unknown;
  };
  /** 登录段（验证码 / Challenge 加密） */
  login?: { captcha?: boolean; challengeRequired?: boolean; [key: string]: unknown };
  security?: { mfaAvailable?: boolean; challengeRequired?: boolean; [key: string]: unknown };
  /** 第三方登录通道（A-06/A-07） */
  oAuth?: OAuthProvider[];
  enableTenant?: boolean;
  [key: string]: unknown;
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref(getToken());
  const username = ref(getUsernameFromToken());
  const menus = ref<MenuNode[]>([]);
  const menuLoaded = ref(false);
  const logging = ref(false);

  const isLoggedIn = computed(() => !!token.value);

  /** 登录：成功后立即持久化令牌，租户由响应头 X-Tenant 在拦截器里落盘 */
  async function login(userName: string, password: string): Promise<void> {
    logging.value = true;
    try {
      const res = await postRaw<any>('/Auth/Login', { username: userName, password });
      const payload = normToken(res?.data);
      if (!payload.accessToken) throw new Error(res?.message || '登录失败，请检查账号密码');
      setTokens(payload.accessToken, payload.refreshToken, payload.expireIn);
      token.value = payload.accessToken;
      username.value = getUsernameFromToken() || userName;
    } finally {
      logging.value = false;
    }
  }

  /**
   * 登录配置（LoginConfig）：注册通道矩阵 / 验证码 / MFA / OAuth 的唯一开关来源。
   * 拉取失败不抛——注册/登录页按「未配置」渲染（enabled 缺省视为开放，与后端默认一致）。
   */
  async function getLoginConfig(tenant?: string): Promise<LoginConfig> {
    const r = await getRaw<LoginConfig>('/Auth/LoginConfig', tenant ? { tenant } : undefined);
    const d = (r.data ?? {}) as Record<string, any>;
    // 真实后端返回 oAuth（驼峰）；兼容旧后端 oauth 写法，统一归一到 oAuth
    const cfg: LoginConfig = { ...(d as LoginConfig) };
    if (!cfg.oAuth && d.oauth) cfg.oAuth = d.oauth as OAuthProvider[];
    return cfg;
  }

  /** 获取图片验证码（login/register.captcha=true 时），返回 captchaId + SVG 文本 */
  async function getCaptcha(): Promise<{ captchaId: string; image: string } | null> {
    const r = await getRaw<{ captchaId: string; image: string }>('/Auth/Captcha');
    return (r.data as any) ?? null;
  }

  /** 发送验证码（Register / ResetPassword / Login 三动作共用） */
  async function sendCode(
    channel: 'Sms' | 'Mail',
    username: string,
    action: 'Login' | 'Register' | 'ResetPassword',
  ): Promise<void> {
    const r = await postRaw<number>('/Auth/SendCode', { channel, username, action });
    if (r.code !== 0) throw new Error(r.message || '发送验证码失败');
  }

  /**
   * 注册（POST /Auth/Register，根族不带 /api）。
   * requireMailVerify / requireMobileVerify 开启时需附 code（SendCode action=Register 下发）。
   * 成功后是否「待激活」由调用方按 register.require*Verify 判定（后端语义：验证开启时注册成功 ≠ 可登录）。
   */
  async function registerUser(payload: {
    username: string;
    email?: string;
    mobile?: string;
    password: string;
    confirmPassword: string;
    code?: string;
    category?: AuthCategory;
    captchaId?: string;
    captchaCode?: string;
  }): Promise<void> {
    const r = await postRaw<boolean>('/Auth/Register', {
      category: payload.category ?? AuthCategory.Password,
      username: payload.username,
      email: payload.email || '',
      mobile: payload.mobile || '',
      password: payload.password,
      confirmPassword: payload.confirmPassword,
      code: payload.code || '',
      captchaId: payload.captchaId || '',
      captchaCode: payload.captchaCode || '',
    });
    if (r.code !== 0) throw new Error(r.message || '注册失败');
  }

  /** 菜单：全局只拉一次；换账号/刷新页面后重新拉 */
  async function loadMenus(force = false): Promise<MenuNode[]> {
    if (menuLoaded.value && !force) return menus.value;
    const res = await getRaw<MenuNode[]>('/api/Admin/Index/GetMenuTree');
    menus.value = normalizeMenus(res?.data ?? []);
    menuLoaded.value = true;
    return menus.value;
  }

  async function logout(): Promise<void> {
    try {
      await postRaw('/Auth/Logout');
    } catch {
      /* 后端未实现登出接口也不阻断前端清理 */
    }
    clearTokens();
    clearTenant();
    token.value = '';
    username.value = '';
    menus.value = [];
    menuLoaded.value = false;
  }

  return {
    token,
    username,
    menus,
    menuLoaded,
    logging,
    isLoggedIn,
    login,
    getLoginConfig,
    getCaptcha,
    sendCode,
    registerUser,
    loadMenus,
    logout,
  };
});
