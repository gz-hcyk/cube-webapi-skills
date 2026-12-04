<template>
  <AuthShell heading="欢迎回来" :subheading="PROJECT.subtitle">
    <!-- A-05 MFA 二次验证：mfa_required 后接管整表单，输入 6 位动态码换正式令牌 -->
    <div v-if="mfaActive" class="mfa-block">
      <el-alert
        type="info"
        :title="$t('该账号已开启两步验证，请输入动态验证码完成登录')"
        :closable="false"
        show-icon
        class="login-error"
      />
      <el-input
        v-model="mfaCode"
        size="large"
        :placeholder="$t('6 位动态验证码')"
        maxlength="6"
        @keyup.enter="onVerifyMfa"
      />
      <el-button type="primary" size="large" class="login-submit" :loading="mfaVerifying" @click="onVerifyMfa">
        {{ $t('验证并登录') }}
      </el-button>
      <el-button link class="mfa-back" @click="cancelMfa">{{ $t('返回重新登录') }}</el-button>
    </div>

    <el-form
      v-else
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      class="login-form"
      @submit.prevent="onSubmit"
    >
      <!-- A-01 通道切换：LoginConfig 配置了多通道（密码/短信/邮箱）才显示 -->
      <el-segmented
        v-if="channels.length > 1"
        v-model="channel"
        :options="channelOptions"
        block
        class="login-channels"
      />

      <el-form-item :label="$t('账号')" prop="username">
        <el-input
          v-model="form.username"
          size="large"
          :placeholder="channel === 'Mobile' ? $t('请输入手机号') : channel === 'Mail' ? $t('请输入邮箱') : $t('请输入账号')"
          :prefix-icon="User"
          autocomplete="username"
          clearable
        />
      </el-form-item>

      <!-- 密码通道 -->
      <el-form-item v-if="channel === 'Password'" :label="$t('密码')" prop="password">
        <el-input
          v-model="form.password"
          size="large"
          type="password"
          :placeholder="$t('请输入密码')"
          :prefix-icon="Lock"
          autocomplete="current-password"
          show-password
          @keyup.enter="onSubmit"
        />
      </el-form-item>

      <!-- 验证码通道（Mobile/Mail） -->
      <el-form-item v-else :label="$t('验证码')" prop="code">
        <div class="code-row">
          <el-input v-model="form.code" size="large" :placeholder="$t('验证码')" clearable @keyup.enter="onSubmit" />
          <el-button size="large" :disabled="countdown > 0" @click="onSendCode">
            {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
          </el-button>
        </div>
      </el-form-item>

      <!-- 图片验证码（login.captcha=true，仅密码通道） -->
      <el-form-item v-if="channel === 'Password' && needCaptcha" :label="$t('图片验证码')" prop="captchaCode">
        <div class="code-row">
          <el-input v-model="form.captchaCode" size="large" :placeholder="$t('图片验证码')" clearable @keyup.enter="onSubmit" />
          <img
            v-if="captcha.image"
            class="captcha-img"
            :src="captchaSrc"
            alt="验证码"
            :title="$t('点击刷新')"
            @click="loadCaptcha"
          />
        </div>
      </el-form-item>

      <el-alert
        v-if="errorText"
        :title="errorText"
        type="error"
        :closable="false"
        show-icon
        class="login-error"
      />

      <el-button type="primary" size="large" class="login-submit" :loading="loading" @click="onSubmit">
        {{ loading ? $t('登录中…') : $t('登录') }}
      </el-button>
    </el-form>
  </AuthShell>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { t } from '@/locales';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { Lock, User } from '@element-plus/icons-vue';
import AuthShell from '@/components/cube/AuthShell.vue';
import { DEFAULT_ROUTE, PROJECT } from '@/config/app';
import { AuthCategory, useAuthStore } from '@/stores/auth';

/**
 * 登录页（铁律 E5 + A-01）
 *  L1 左栏文案来自 PROJECT，按项目填业务语言，禁技术栈话术
 *  L2 账号/密码不预填，页面上不出现任何测试账号提示
 *  L3 不渲染接口路径、加密方式、配置开关等实现细节
 *  L4 不出现租户/组织选择控件——租户由登录响应头 X-Tenant 下发
 *
 * A-01 通道矩阵（全部来自 GET /Auth/LoginConfig，零硬编码）：
 *   login.captcha            → 图片验证码（仅密码通道）
 *   security.challengeRequired → Challenge-Response 密码加密（true 才请求 /Auth/Challenge）
 *   register.sms / register.mail 或 security 侧通道开关 → 手机/邮箱验证码登录通道
 *   （通道开放判据：LoginConfig 未下发 login.channels 时，保守只开密码通道）
 * MFA：loginWithPassword 返回 mfaRequired=true 时提示走二次验证（A-05）。
 */
const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const formRef = ref<FormInstance>();
const loading = ref(false);
const errorText = ref('');

const config = ref<Record<string, any>>({});

/* ------------------------------ 通道矩阵 ------------------------------ */

type Channel = 'Password' | 'Mobile' | 'Mail';
const channel = ref<Channel>('Password');

const channels = computed<Channel[]>(() => {
  const list: Channel[] = ['Password'];
  // 验证码通道开放判据：短信/邮箱注册或验证任一开启即视为通道可用（未下发则保守只开密码）
  const reg = (config.value.register ?? {}) as Record<string, any>;
  if (reg.sms || config.value.enableSmsLogin) list.push('Mobile');
  if (reg.mail || config.value.enableMailLogin) list.push('Mail');
  return list;
});

const channelOptions = computed(() =>
  channels.value.map((c) => ({ value: c, label: c === 'Password' ? '密码登录' : c === 'Mobile' ? '短信登录' : '邮箱登录' })),
);

const needCaptcha = computed(() => {
  const login = (config.value.login ?? {}) as Record<string, any>;
  const security = (config.value.security ?? {}) as Record<string, any>;
  return !!(login.captcha ?? security.captcha);
});
const challengeRequired = computed(() => {
  const security = (config.value.security ?? {}) as Record<string, any>;
  return security.challengeRequired === true;
});
/** 验证码通道：短信用手机号、邮箱用邮箱地址（username 字段复用） */
const codeChannel = computed<'Sms' | 'Mail'>(() => (channel.value === 'Mobile' ? 'Sms' : 'Mail'));

const form = reactive({ username: '', password: '', code: '', captchaCode: '' });

const rules = computed<FormRules>(() => {
  const r: FormRules = {
    username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  };
  if (channel.value === 'Password') {
    r.password = [{ required: true, message: '请输入密码', trigger: 'blur' }];
    if (needCaptcha.value) r.captchaCode = [{ required: true, message: '请输入图片验证码', trigger: 'blur' }];
  } else {
    r.code = [{ required: true, message: '请输入验证码', trigger: 'blur' }];
  }
  return r;
});

/* ------------------------------ 图片验证码 ------------------------------ */

const captcha = reactive({ id: '', image: '' });
const captchaSrc = computed(() =>
  captcha.image ? 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(captcha.image))) : '',
);
async function loadCaptcha() {
  try {
    const c = await auth.getCaptcha();
    if (c) {
      captcha.id = c.captchaId;
      captcha.image = c.image;
      form.captchaCode = '';
    }
  } catch {
    /* 验证码获取失败不阻断填写，提交时后端会再次校验 */
  }
}

/* ------------------------------ 短信/邮箱验证码 ------------------------------ */

const countdown = ref(0);
let timer: number | undefined;
function startCountdown() {
  countdown.value = 60;
  timer = window.setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) window.clearInterval(timer);
  }, 1000);
}

async function onSendCode() {
  if (!form.username) {
    ElMessage.warning(channel.value === 'Mobile' ? '请先填写手机号' : '请先填写邮箱');
    return;
  }
  try {
    await auth.sendCode(codeChannel.value, form.username, 'Login');
    startCountdown();
    ElMessage.success(t('验证码已发送'));
  } catch (e: any) {
    ElMessage.error(e?.message || '发送验证码失败');
  }
}

/* ------------------------------ 提交 ------------------------------ */

async function onSubmit() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  loading.value = true;
  errorText.value = '';
  try {
    if (channel.value === 'Password') {
      const outcome = await auth.loginWithPassword(
        form.username.trim(),
        form.password,
        needCaptcha.value ? { captchaId: captcha.id, captchaCode: form.captchaCode } : undefined,
        challengeRequired.value,
      );
      if (outcome.mfaRequired && outcome.mfaToken) {
        // A-05：进入 MFA 二次验证步骤（POST /Mfa/Verify 用动态码换正式令牌）
        mfaActive.value = true;
        mfaToken.value = outcome.mfaToken;
        errorText.value = '';
        return;
      }
    } else {
      await auth.loginWithCode(form.username.trim(), form.code, channel.value === 'Mobile' ? AuthCategory.Mobile : AuthCategory.Mail);
    }
    afterLogin();
  } catch (e: any) {
    errorText.value = normalizeError(e);
    if (needCaptcha.value) loadCaptcha();
  } finally {
    loading.value = false;
  }
}

function afterLogin() {
  ElMessage.success(t('登录成功'));
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : DEFAULT_ROUTE;
  router.replace(redirect);
}

function normalizeError(e: any): string {
  if (e?.response?.status === 401 || e?.code === 401) return '账号或密码不正确';
  if (e?.message) {
    // 后端会返回「登录错误过多，请在 N 秒后再试」这类业务提示，原样展示即可
    return String(e.message);
  }
  return '暂时无法连接服务器，请稍后再试';
}

/* ----- A-05 MFA 二次验证 ----- */
const mfaActive = ref(false);
const mfaToken = ref('');
const mfaCode = ref('');
const mfaVerifying = ref(false);

async function onVerifyMfa() {
  if (mfaCode.value.trim().length < 6) {
    errorText.value = '';
    ElMessage.warning(t('请输入 6 位动态验证码'));
    return;
  }
  mfaVerifying.value = true;
  try {
    await auth.verifyMfa(mfaToken.value, mfaCode.value.trim());
    mfaActive.value = false;
    afterLogin();
  } catch (e: any) {
    ElMessage.error(e?.message || 'MFA 验证失败');
  } finally {
    mfaVerifying.value = false;
  }
}

function cancelMfa() {
  mfaActive.value = false;
  mfaToken.value = '';
  mfaCode.value = '';
}

onMounted(async () => {
  try {
    config.value = (await auth.getLoginConfig()) as Record<string, any>;
  } catch {
    config.value = {};
  }
  if (needCaptcha.value) loadCaptcha();
});
</script>

<style scoped>
.login-channels {
  margin-bottom: 18px;
}
.login-form :deep(.el-form-item) {
  margin-bottom: 20px;
}

.login-form :deep(.el-form-item__label) {
  padding-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}

.login-form :deep(.el-input__wrapper) {
  padding: 1px 12px;
  border-radius: var(--cube-radius-control);
  box-shadow: 0 0 0 1px var(--el-border-color) inset;
}

.login-form :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1px var(--el-color-primary) inset;
}

.code-row {
  display: flex;
  gap: 8px;
  width: 100%;
}
.code-row .el-input {
  flex: 1;
}
.captcha-img {
  height: 40px;
  cursor: pointer;
  border: 1px solid var(--el-border-color);
  border-radius: var(--cube-radius-control);
}

.login-error {
  margin-bottom: 16px;
}

/* A-05 MFA 块 */
.mfa-block .login-submit {
  margin-top: 16px;
}
.mfa-back {
  margin-top: 10px;
  width: 100%;
}

.login-submit {
  width: 100%;
  height: 42px;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 500;
  border-radius: var(--cube-radius-control);
}
</style>
