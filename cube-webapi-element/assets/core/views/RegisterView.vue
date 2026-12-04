<template>
  <AuthShell heading="创建账号" :subheading="$t('填写信息即可加入平台')">
    <el-form
      v-if="allowRegister && !done"
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      class="register-form"
      @submit.prevent="onSubmit"
    >
      <!-- A-06：OAuth 回跳注册提示（预填身份，注册后到个人中心手动绑定） -->
      <el-alert
        v-if="oauthPrefill && prefilled"
        class="form-alert"
        type="info"
        :closable="false"
        show-icon
        :title="$t('已根据第三方授权信息预填账号资料（可修改）。注册成功后，请前往「个人中心 → 第三方授权」完成绑定。')"
      />

      <el-form-item :label="$t('账号')" prop="username">
        <el-input v-model="form.username" size="large" :placeholder="$t('请输入账号')" :prefix-icon="User" clearable />
      </el-form-item>

      <el-form-item v-if="needMail" :label="$t('邮箱')" prop="email">
        <el-input v-model="form.email" size="large" :placeholder="$t('请输入邮箱')" :prefix-icon="Message" clearable />
      </el-form-item>

      <el-form-item v-if="needMobile" :label="$t('手机号')" prop="mobile">
        <el-input v-model="form.mobile" size="large" :placeholder="$t('请输入手机号')" :prefix-icon="Cellphone" clearable />
      </el-form-item>

      <template v-if="needPassword">
        <el-form-item :label="$t('密码')" prop="password">
          <el-input
            v-model="form.password"
            size="large"
            type="password"
            :placeholder="$t('密码（8–32 位）')"
            :prefix-icon="Lock"
            show-password
          />
        </el-form-item>
        <el-form-item :label="$t('确认密码')" prop="confirmPassword">
          <el-input
            v-model="form.confirmPassword"
            size="large"
            type="password"
            :placeholder="$t('请再次输入密码')"
            :prefix-icon="Lock"
            show-password
            @keyup.enter="onSubmit"
          />
        </el-form-item>
      </template>

      <el-form-item v-if="needCode" :label="$t('验证码')" prop="code">
        <div class="code-row">
          <el-input v-model="form.code" size="large" :placeholder="$t('验证码')" clearable />
          <el-button size="large" :disabled="countdown > 0" @click="onSendCode">
            {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
          </el-button>
        </div>
      </el-form-item>

      <el-form-item v-if="needCaptcha" :label="$t('图片验证码')" prop="captchaCode">
        <div class="code-row">
          <el-input v-model="form.captchaCode" size="large" :placeholder="$t('图片验证码')" clearable />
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

      <el-alert v-if="errorText" class="form-alert" :title="errorText" type="error" :closable="false" show-icon />

      <el-button type="primary" size="large" class="submit-btn" :loading="loading" @click="onSubmit">
        {{ loading ? $t('注册中…') : $t('注册') }}
      </el-button>

      <el-link type="primary" class="foot-link" :underline="false" @click="goLogin">{{ $t('已有账号？返回登录') }}</el-link>
    </el-form>

    <!-- 注册成功 -->
    <div v-else-if="done" class="ok-box">
      <el-icon class="ok-icon" :size="44" color="var(--el-color-success)"><CircleCheckFilled /></el-icon>
      <h4>{{ $t('注册已提交') }}</h4>
      <p v-if="pendingActivate">{{ $t('我们已向你的{p1}发送验证信息，请先完成激活，之后即可登录。', { p1: channel === 'Mail' ? $t('邮箱') : $t('手机') }) }}</p>
      <p v-else>{{ $t('账号已创建，现在就可以登录了。') }}</p>
      <el-button type="primary" size="large" @click="goLogin">{{ $t('前往登录') }}</el-button>
    </div>

    <!-- 未开放注册 -->
    <div v-else class="ok-box">
      <el-alert
        type="warning"
        :closable="false"
        show-icon
        :title="$t('当前未开放自助注册，请联系管理员开通账号。')"
      />
      <el-button type="primary" size="large" class="mt" @click="goLogin">{{ $t('返回登录') }}</el-button>
    </div>
  </AuthShell>
</template>

<script setup lang="ts">
/**
 * RegisterView —— 注册页（`POST /Auth/Register`，根族不带 /api）。
 *
 * 开关驱动（全部来自 `GET /Auth/LoginConfig` 的 `register` 段，零硬编码）：
 *   register.enabled              是否开放注册（false → 本页只给提示，不放表单）
 *   register.password             是否支持账号密码注册
 *   register.sms / register.mail  是否暴露手机 / 邮箱字段
 *   register.requireMobileVerify / register.requireMailVerify
 *                                 注册后是否必须验证码验证（**决定「待激活」提示**）
 *   register.captcha              是否要图片验证码
 *
 * 后端语义：开启邮箱/手机验证时，注册成功返回**待激活信息**，激活后方可登录。
 * 故成功态按 require*Verify 分流为「待激活」或「可直接登录」。
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { t } from '@/locales';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, type FormInstance, type FormRules } from 'element-plus';
import { Cellphone, CircleCheckFilled, Lock, Message, User } from '@element-plus/icons-vue';
import AuthShell from '@/components/cube/AuthShell.vue';
import { AuthCategory, useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

/**
 * A-06 OAuth 回跳注册预填：第三方登录未绑定本地账号时，回调页会带
 * `category=oauth` + 身份预填字段（username/email/mobile）跳转过来。
 * 口径：预填**只填空字段**（用户可改）；注册类别仍走 AuthCategory.Password——
 * 「注册即绑定」需要后端专用端点，未证实前不假装支持，注册成功后绑定在个人中心手动完成。
 */
const oauthPrefill = computed(() => String(route.query.category ?? '') === 'oauth');
const prefilled = ref(false);

const formRef = ref<FormInstance>();
const loading = ref(false);
const errorText = ref('');
const done = ref(false);
const pendingActivate = ref(false);

const config = ref<Record<string, any>>({});
const reg = computed(() => (config.value.register ?? {}) as Record<string, any>);
const allowRegister = computed(() => reg.value.enabled !== false);
const needMail = computed(() => !!reg.value.mail || !!reg.value.requireMailVerify);
const needMobile = computed(() => !!reg.value.sms || !!reg.value.requireMobileVerify);
const needPassword = computed(() => reg.value.password !== false);
const needCode = computed(() => !!reg.value.requireMailVerify || !!reg.value.requireMobileVerify);
const needCaptcha = computed(() => !!reg.value.captcha);
/** 验证码通道：优先按「必须验证」的通道走，其次取已开放的通道 */
const channel = computed<'Mail' | 'Sms'>(() =>
  reg.value.requireMailVerify ? 'Mail' : reg.value.requireMobileVerify ? 'Sms' : needMail.value ? 'Mail' : 'Sms',
);

const form = reactive({
  username: '',
  email: '',
  mobile: '',
  password: '',
  confirmPassword: '',
  code: '',
  captchaCode: '',
});

const rules = computed<FormRules>(() => {
  const r: FormRules = {
    username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  };
  if (needMail.value) {
    // 内置 email 校验类型，不手写正则
    r.email = [
      { required: true, message: '请输入邮箱', trigger: 'blur' },
      { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
    ];
  }
  if (needMobile.value) {
    r.mobile = [
      { required: true, message: '请输入手机号', trigger: 'blur' },
      { pattern: /^1[3-9]\d{9}$/, message: '手机号格式不正确', trigger: 'blur' },
    ];
  }
  if (needPassword.value) {
    r.password = [
      { required: true, message: '请输入密码', trigger: 'blur' },
      { min: 8, max: 32, message: '密码长度 8–32 位', trigger: 'blur' },
    ];
    r.confirmPassword = [
      { required: true, message: '请再次输入密码', trigger: 'blur' },
      { validator: (_rule: any, v: string, cb: (e?: Error) => void) => (v === form.password ? cb() : cb(new Error('两次输入的密码不一致'))), trigger: 'blur' },
    ];
  }
  if (needCode.value) {
    r.code = [{ required: true, message: '请输入验证码', trigger: 'blur' }];
  }
  if (needCaptcha.value) {
    r.captchaCode = [{ required: true, message: '请输入图片验证码', trigger: 'blur' }];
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
    }
  } catch {
    /* 验证码获取失败不阻断填写，提交时后端会再次校验 */
  }
}

/* ------------------------------ 发送验证码 ------------------------------ */

const countdown = ref(0);
let timer: number | undefined;
function startCountdown() {
  countdown.value = 60;
  timer = window.setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0 && timer) window.clearInterval(timer);
  }, 1000);
}
const codeTarget = computed(() => (channel.value === 'Mail' ? form.email : form.mobile));

async function onSendCode() {
  if (!codeTarget.value) {
    ElMessage.warning(channel.value === 'Mail' ? '请先填写邮箱' : '请先填写手机号');
    return;
  }
  try {
    await auth.sendCode(channel.value, codeTarget.value, 'Register');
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
    await auth.registerUser({
      username: form.username,
      email: form.email,
      mobile: form.mobile,
      password: form.password,
      confirmPassword: form.confirmPassword,
      code: form.code,
      // 枚举整数（后端无 JsonStringEnumConverter，传字符串会 400）
      category: AuthCategory.Password,
      captchaId: captcha.id,
      captchaCode: form.captchaCode,
    });
    pendingActivate.value = needCode.value;
    done.value = true;
  } catch (e: any) {
    errorText.value = e?.message || '注册失败';
    if (needCaptcha.value) loadCaptcha();
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  // A-06：OAuth 回跳带来的身份预填（只填空字段，用户可改）
  const q = route.query as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = q[k];
      if (typeof v === 'string' && v) return v;
    }
    return '';
  };
  const u = pick('username', 'userName', 'nickName', 'nickname');
  const m = pick('email', 'mail');
  const p = pick('mobile', 'phone');
  if (u && !form.username) {
    form.username = u;
    prefilled.value = true;
  }
  if (m && !form.email) {
    form.email = m;
    prefilled.value = true;
  }
  if (p && !form.mobile) {
    form.mobile = p;
    prefilled.value = true;
  }
  try {
    config.value = (await auth.getLoginConfig()) as Record<string, any>;
  } catch {
    config.value = {};
  }
  if (needCaptcha.value) loadCaptcha();
});

function goLogin() {
  router.push('/login');
}
</script>

<style scoped>
.register-form :deep(.el-form-item) {
  margin-bottom: 18px;
}
.form-alert {
  margin-bottom: 16px;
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
.submit-btn {
  width: 100%;
  height: 42px;
  margin-top: 4px;
  font-size: 15px;
  font-weight: 500;
  border-radius: var(--cube-radius-control);
}
.foot-link {
  display: block;
  margin-top: 16px;
  text-align: center;
}
.ok-box {
  padding: 8px 0 20px;
  text-align: center;
}
.ok-box h4 {
  margin: 12px 0 6px;
  font-size: 18px;
}
.ok-box p {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 20px;
  color: var(--el-text-color-secondary);
}
.mt {
  margin-top: 16px;
}
</style>
