<script setup lang="ts">
/**
 * ActivateView —— 激活 / 重发（A-04）。
 *
 * ⚠️ 契约边界（对齐 tdesign 实测结论，勿"修复"此降级）：
 *   NewLife.Cube 6.15 官方 Auth 控制器**没有** `Auth/Activate` 与 `Auth/SendActivateCode`
 *   （均 404）。本页纪律：
 *   - 链接激活 / 验证码激活仍按官方签名优先调用，404/405 显式转述为「版本未内置」，不装成功；
 *   - 发码降级用实测存在的 `POST /Auth/SendCode { channel, username, action:'Register' }`。
 */
import { onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/cube/AuthShell.vue';
import { postRaw } from '@/api/http';

const route = useRoute();
const router = useRouter();

const linkState = ref<'pending' | 'ok' | 'degraded' | 'fail'>('pending');
const linkMessage = ref('');
const sending = ref(false);
const submitting = ref(false);
const countdown = ref(0);
let timer: number | undefined;

const form = reactive({ account: '', code: '' });

/** 链接激活：GET /Auth/Activate?token=&account=（不存在时显式降级提示） */
async function tryLinkActivate() {
  const q = route.query as Record<string, any>;
  const token = typeof q.token === 'string' ? q.token : '';
  const account = typeof q.account === 'string' ? q.account : '';
  if (!token) {
    linkState.value = 'degraded';
    linkMessage.value = '未携带激活令牌，请使用下方验证码方式激活。';
    return;
  }
  try {
    const env = await postRaw<any>('/Auth/Activate', { token, account });
    if (env.code !== 0) throw new Error(env.message || '激活失败');
    linkState.value = 'ok';
    linkMessage.value = '激活成功，请登录。';
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    if (/404|405|不存在/.test(msg)) {
      linkState.value = 'degraded';
      linkMessage.value = '当前框架版本未内置链接激活（Auth/Activate），请使用验证码方式。';
    } else {
      linkState.value = 'fail';
      linkMessage.value = msg;
    }
  }
}

/** 发码：先走上报的激活发码端点；404 降级到通用 SendCode（实测存在） */
async function onSendCode() {
  if (!form.account.trim()) return ElMessage.warning('请先输入账号');
  sending.value = true;
  try {
    try {
      const env = await postRaw<any>('/Auth/SendActivateCode', { account: form.account.trim() });
      if (env.code !== 0) throw new Error(env.message || '发送失败');
    } catch (e: any) {
      if (!/404|405|不存在/.test(String(e?.message ?? e))) throw e;
      const env = await postRaw<any>('/Auth/SendCode', { channel: 'Mail', username: form.account.trim(), action: 'Register' });
      if (env.code !== 0) throw new Error(env.message || '发送失败');
    }
    ElMessage.success('验证码已发送，请查收');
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

/** 验证码激活：POST /Auth/Activate { account, code }（版本未内置时显式转述） */
async function onSubmit() {
  if (!form.account.trim() || !form.code.trim()) return ElMessage.warning('请填写账号与验证码');
  submitting.value = true;
  try {
    const env = await postRaw<any>('/Auth/Activate', { account: form.account.trim(), code: form.code.trim() });
    if (env.code !== 0) throw new Error(env.message || '激活失败');
    ElMessage.success('激活成功，请登录');
    router.replace('/login');
  } catch (e: any) {
    const msg = String(e?.message ?? e);
    if (/404|405|不存在/.test(msg)) ElMessage.warning('当前框架版本未内置验证码激活（Auth/Activate），请联系管理员手动启用账号。');
    else ElMessage.error(msg);
  } finally {
    submitting.value = false;
  }
}

onMounted(tryLinkActivate);
</script>

<template>
  <AuthShell heading="账号激活" subheading="邮件链接激活或验证码激活">
    <el-alert
      v-if="linkState !== 'pending'"
      :type="linkState === 'ok' ? 'success' : linkState === 'degraded' ? 'info' : 'error'"
      :title="linkMessage"
      :closable="false"
      show-icon
      class="act-alert"
    />

    <el-form @submit.prevent="onSubmit">
      <el-form-item>
        <el-input v-model="form.account" placeholder="注册时的邮箱或手机号" clearable />
      </el-form-item>
      <el-form-item>
        <div class="act-code-row">
          <el-input v-model="form.code" placeholder="验证码" clearable @keyup.enter="onSubmit" />
          <el-button :disabled="countdown > 0" :loading="sending" @click="onSendCode">
            {{ countdown > 0 ? `${countdown}s` : '发验证码' }}
          </el-button>
        </div>
      </el-form-item>
      <el-button type="primary" class="act-btn" :loading="submitting" @click="onSubmit">激活</el-button>
    </el-form>

    <div class="act-foot">
      <el-button link type="primary" @click="router.push('/login')">返回登录</el-button>
    </div>
  </AuthShell>
</template>

<style scoped>
.act-alert { margin-bottom: 8px; }
.act-btn { width: 100%; }
.act-code-row { display: flex; gap: 8px; width: 100%; }
.act-foot { margin-top: 14px; text-align: center; }
</style>
