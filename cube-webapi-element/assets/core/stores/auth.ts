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
import { encryptPassword } from '@/api/crypto';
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

export interface LoginOutcome {
  ok: boolean;
  /** code=0 但无令牌、message 以 mfa_required: 开头（A-05 二次验证的触发形态） */
  mfaRequired?: boolean;
  mfaToken?: string;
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

  /**
   * 获取 Challenge 公钥（每次登录都重新获取新鲜公钥，禁止缓存复用）。
   * security.challengeRequired=true 时登录前请求：密码用 RSA-OAEP/SHA-256 加密后提交，
   * 挑战失败降级明文（challengeId 留空，由后端裁决是否放行）。
   */
  async function getChallenge(): Promise<{ challengeId: string; publicKey: string } | null> {
    const r = await getRaw<{ challengeId: string; publicKey: string }>('/Auth/Challenge');
    return (r.data as any) ?? null;
  }

  /**
   * 密码登录（A-01 主通道）。
   * captcha：login.captcha=true 时必带；challengeRequired：来自 LoginConfig.security.challengeRequired，
   * **严格以后端配置为准**（true 才请求 /Auth/Challenge，false/缺省直接明文，不发起多余请求）。
   * 返回 mfaRequired=true 时进入二步验证流程（A-05，不写令牌）。
   */
  async function loginWithPassword(
    userName: string,
    password: string,
    captcha?: { captchaId: string; captchaCode: string },
    challengeRequired = false,
    remember = true,
  ): Promise<LoginOutcome> {
    const payload: Record<string, unknown> = {
      username: userName,
      password,
      // 枚举整数（后端无 JsonStringEnumConverter，传字符串会 400）
      category: AuthCategory.Password,
      remember,
      challengeId: '',
      captchaId: captcha?.captchaId || '',
      captchaCode: captcha?.captchaCode || '',
    };
    if (challengeRequired) {
      try {
        const cr = await getChallenge();
        if (cr?.publicKey) {
          const enc = await encryptPassword(password, cr.publicKey);
          if (enc) {
            payload.password = enc;
            payload.challengeId = cr.challengeId;
          }
        }
      } catch {
        /* 降级明文（challengeId 留空） */
      }
    }
    const res = await postRaw<any>('/Auth/Login', payload);
    const d = normToken(res?.data);
    const code = typeof res?.code === 'number' ? res.code : d.accessToken ? 0 : res?.code;
    // MFA 触发形态：code=0、无 accessToken、message 以 mfa_required: 开头
    const msg = String(res?.message ?? '');
    if (code === 0 && !d.accessToken && msg.startsWith('mfa_required:')) {
      return { ok: false, mfaRequired: true, mfaToken: msg.slice('mfa_required:'.length) };
    }
    if (!d.accessToken) throw new Error(res?.message || '登录失败，请检查账号密码');
    setTokens(d.accessToken, d.refreshToken, d.expireIn);
    token.value = d.accessToken;
    username.value = getUsernameFromToken() || userName;
    return { ok: true };
  }

  /**
   * 验证码登录（手机/邮箱通道，A-01）。category 取 AuthCategory.Mobile(1) / Mail(2)，
   * password 字段传验证码（不加密）。
   */
  async function loginWithCode(
    userName: string,
    code: string,
    category: AuthCategory.Mobile | AuthCategory.Mail,
  ): Promise<LoginOutcome> {
    const r = await postRaw<any>('/Auth/Login', {
      username: userName,
      password: code,
      category,
      remember: true,
      challengeId: '',
      captchaId: '',
      captchaCode: '',
    });
    const d = normToken(r?.data);
    if (!d.accessToken) throw new Error(r?.message || '登录失败，请检查验证码');
    setTokens(d.accessToken, d.refreshToken, d.expireIn);
    token.value = d.accessToken;
    username.value = getUsernameFromToken() || userName;
    return { ok: true };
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

  /** MFA 二步验证（A-05）：登录返回 mfa_required:{token} 后，用 6 位码换正式令牌 */
  async function verifyMfa(mfaToken: string, code: string): Promise<void> {
    const r = await postRaw<any>('/Mfa/Verify', { mfaToken, code });
    const payload = normToken(r?.data);
    if (r?.code !== 0 || !payload.accessToken) throw new Error(r?.message || 'MFA 验证失败');
    setTokens(payload.accessToken, payload.refreshToken, payload.expireIn);
    token.value = payload.accessToken;
    username.value = getUsernameFromToken() || username.value;
    await loadMenus(true);
  }

  /** 忘记密码——重置密码（A-03 第二步）。newPassword/confirmPassword 为明文或 Challenge 密文 */
  async function resetPassword(usernameValue: string, code: string, newPassword: string, confirmPassword: string): Promise<void> {
    const r = await postRaw<boolean>('/Auth/ResetPassword', {
      username: usernameValue,
      code,
      newPassword,
      confirmPassword,
      challengeId: '',
    });
    if (r.code !== 0) throw new Error(r.message || '重置失败');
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
    getChallenge,
    getCaptcha,
    sendCode,
    registerUser,
    verifyMfa,
    resetPassword,
    loginWithPassword,
    loginWithCode,
    loadMenus,
    logout,
  };
});
