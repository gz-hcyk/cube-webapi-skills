<script setup lang="ts">
/**
 * ForgotPasswordView —— 找回密码（A-03，两步重置）。
 * 第一步：按账号格式选渠道（手机/邮箱，由 LoginConfig.login.* 决定可用性）发验证码；
 * 第二步：验证码 + 新密码调 POST /Auth/ResetPassword（Challenge 加密口径与登录一致可选）。
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/cube/AuthShell.vue';
import { useAuthStore } from '@/stores/auth';

const router = useRouter();
const auth = useAuthStore();

const step = ref<1 | 2>(1);
const sending = ref(false);
const submitting = ref(false);
const countdown = ref(0);
let timer: number | undefined;

const config = ref<any>(null);
onMounted(async () => {
  config.value = await auth.getLoginConfig();
});

/** 渠道可用性：跟随 LoginConfig（未配置时默认两渠道都给，后端兜底报错） */
const channels = computed(() => {
  const login = config.value?.login ?? config.value ?? {};
  return {
    sms: !!login.sms || !!login.sendCode,
    mail: !!login.mail || !!login.sendCode,
  };
});

const form = reactive({
  username: '',
  code: '',
  newPassword: '',
  confirmPassword: '',
});

const activeChannel = ref<'Sms' | 'Mail'>('Sms');

async function onSendCode() {
  if (!form.username.trim()) {
    ElMessage.warning('请先输入账号');
    return;
  }
  sending.value = true;
  try {
    await auth.sendCode(activeChannel.value, form.username.trim(), 'ResetPassword');
    ElMessage.success('验证码已发送，请查收');
    step.value = 2;
    startCountdown();
  } catch (e: any) {
    ElMessage.error(e?.message || '发送验证码失败');
  } finally {
    sending.value = false;
  }
}

function startCountdown() {
  countdown.value = 60;
  timer = window.setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) window.clearInterval(timer);
  }, 1000);
}

async function onSubmit() {
  if (!form.code.trim()) return ElMessage.warning('请输入验证码');
  if (form.newPassword.length < 6) return ElMessage.warning('新密码至少 6 位');
  if (form.newPassword !== form.confirmPassword) return ElMessage.warning('两次输入的密码不一致');
  submitting.value = true;
  try {
    await auth.resetPassword(form.username.trim(), form.code.trim(), form.newPassword, form.confirmPassword);
    ElMessage.success('密码已重置，请用新密码登录');
    router.replace('/login');
  } catch (e: any) {
    ElMessage.error(e?.message || '重置失败');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <AuthShell heading="找回密码" subheading="两步完成：先收验证码，再设新密码">
    <el-alert v-if="!channels.sms && !channels.mail" type="warning" :closable="false" show-icon title="本系统未开启验证码通道，请联系管理员重置密码" class="fp-alert" />

    <template v-else>
      <!-- 第一步：账号 + 渠道 + 发码 -->
      <template v-if="step === 1">
        <el-radio-group v-model="activeChannel" class="fp-channel">
          <el-radio-button v-if="channels.sms" value="Sms">手机短信</el-radio-button>
          <el-radio-button v-if="channels.mail" value="Mail">邮箱</el-radio-button>
        </el-radio-group>
        <el-form @submit.prevent="onSendCode">
          <el-form-item>
            <el-input v-model="form.username" :placeholder="activeChannel === 'Sms' ? '手机号' : '邮箱'" clearable @keyup.enter="onSendCode" />
          </el-form-item>
          <el-button type="primary" class="fp-btn" :loading="sending" @click="onSendCode">发送验证码</el-button>
        </el-form>
      </template>

      <!-- 第二步：验证码 + 新密码 -->
      <el-form v-else @submit.prevent="onSubmit">
        <el-form-item>
          <div class="fp-code-row">
            <el-input v-model="form.code" placeholder="验证码" clearable @keyup.enter="onSubmit" />
            <el-button :disabled="countdown > 0" :loading="sending" @click="onSendCode">
              {{ countdown > 0 ? `${countdown}s 后可重发` : '重发' }}
            </el-button>
          </div>
        </el-form-item>
        <el-form-item>
          <el-input v-model="form.newPassword" type="password" show-password placeholder="新密码（至少 6 位）" />
        </el-form-item>
        <el-form-item>
          <el-input v-model="form.confirmPassword" type="password" show-password placeholder="确认新密码" @keyup.enter="onSubmit" />
        </el-form-item>
        <el-button type="primary" class="fp-btn" :loading="submitting" @click="onSubmit">重置密码</el-button>
      </el-form>
    </template>

    <div class="fp-foot">
      <el-button link type="primary" @click="router.push('/login')">返回登录</el-button>
    </div>
  </AuthShell>
</template>

<style scoped>
.fp-alert { margin-bottom: 6px; }
.fp-channel { margin-bottom: 14px; }
.fp-btn { width: 100%; }
.fp-code-row { display: flex; gap: 8px; width: 100%; }
.fp-foot { margin-top: 14px; text-align: center; }
</style>
