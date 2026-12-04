<script setup lang="ts">
/**
 * SsoCallbackView —— 第三方登录回跳（A-07）。
 *
 * 三分支（对齐 tdesign 实测口径）：
 *   1) query 已带令牌（token/accessToken/access_token）→ 直接落库进工作台；
 *   2) 只有授权码（code）→ `GET /Sso/LoginInfo?id=&code=&state=`（根域，rawHttp）换令牌；
 *      后端识别「未绑定本地账号」返回身份预填信息（无令牌）→ 带身份字段跳注册页预填（A-06）；
 *   3) error 分支 / 无令牌无授权码 → 失败态 + 返回登录。
 */
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { CircleCheckFilled, CircleCloseFilled, Loading } from '@element-plus/icons-vue';
import AuthShell from '@/components/cube/AuthShell.vue';
import DataProbe from '@/components/cube/DataProbe.vue';
import { getRaw } from '@/api/http';
import { getToken, normToken, setTokens } from '@/api/token';

const route = useRoute();
const router = useRouter();

type Status = 'pending' | 'ok' | 'fail';
const status = ref<Status>('pending');
const message = ref('');
const raw = ref<any>(null);

/** 从 query 读取令牌/授权码（键名多版本兜底） */
function readQuery() {
  const q = route.query as Record<string, any>;
  const pickStr = (...keys: string[]) => {
    for (const k of keys) {
      const v = q[k];
      if (typeof v === 'string' && v) return v;
    }
    return '';
  };
  return {
    token: pickStr('token', 'accessToken', 'access_token'),
    code: pickStr('code', 'authCode', 'auth_code'),
    // ★ 实测：`GET Sso/LoginInfo(String id, String code, String state)` —— 三个形参都接受
    id: pickStr('id', 'provider', 'name'),
    state: pickStr('state'),
    error: pickStr('error', 'error_description', 'errmsg'),
  };
}

function enterDashboard(delay = 600) {
  window.setTimeout(() => router.replace('/dashboard'), delay);
}

async function run() {
  const { token, code, id, state, error } = readQuery();

  if (error) {
    status.value = 'fail';
    message.value = error;
    return;
  }

  // ① 已带令牌：直接落库
  if (token) {
    try {
      setTokens(token, '', 0);
      status.value = 'ok';
      message.value = '登录成功，正在进入工作台…';
      // 稍作停顿让用户看到结果态，再整页跳转（保证 axios 拦截器按新令牌工作）
      enterDashboard();
      return;
    } catch (e: any) {
      status.value = 'fail';
      message.value = e?.message || '保存登录状态失败';
      return;
    }
  }

  // ② 只有授权码：换取令牌（`GET Sso/LoginInfo(id, code, state)`）
  if (code) {
    try {
      const params: Record<string, string> = { code };
      if (id) params.id = id;
      if (state) params.state = state;
      const env = await getRaw<any>('/Sso/LoginInfo', params);
      raw.value = env;
      if (env.code !== 0) throw new Error(env.message || '授权校验失败');
      const d = normToken(env.data ?? {});
      if (!d.accessToken) {
        // A-06：后端识别到「第三方身份未绑定本地账号」时会返回身份预填信息（无令牌）。
        const pend = (env.data ?? {}) as Record<string, unknown>;
        const ident = [pend.username, pend.userName, pend.nickName, pend.nickname, pend.email, pend.mail].some(
          (v) => typeof v === 'string' && v,
        );
        if (ident) {
          status.value = 'ok';
          message.value = '该第三方账号尚未绑定本地账号，请先注册。';
          const q = new URLSearchParams({ category: 'oauth' });
          const pairs = [
            ['username', ['username', 'userName', 'nickName', 'nickname']],
            ['email', ['email', 'mail']],
          ] as const;
          for (const [k, keys] of pairs) {
            for (const key of keys) {
              const v = pend[key];
              if (typeof v === 'string' && v) {
                q.set(k, v);
                break;
              }
            }
          }
          window.setTimeout(() => router.replace(`/register?${q.toString()}`), 800);
          return;
        }
        throw new Error('授权成功但未返回令牌');
      }
      setTokens(d.accessToken, d.refreshToken, d.expireIn);
      status.value = 'ok';
      message.value = '登录成功，正在进入工作台…';
      enterDashboard();
      return;
    } catch (e: any) {
      status.value = 'fail';
      message.value = e?.message || '授权校验失败';
      return;
    }
  }

  // ③ 无令牌无授权码：可能已登录（从别处跳来），否则视为失败
  if (getToken()) {
    status.value = 'ok';
    message.value = '已登录，正在进入工作台…';
    enterDashboard(400);
    return;
  }
  status.value = 'fail';
  message.value = '未收到授权信息，请重新登录';
}

function goLogin() {
  router.push('/login');
}

onMounted(run);
</script>

<template>
  <AuthShell heading="第三方登录" subheading="正在校验授权结果">
    <div class="sso-state">
      <template v-if="status === 'pending'">
        <el-icon class="sso-spin" :size="32"><Loading /></el-icon>
        <p class="sso-text">正在校验授权信息…</p>
      </template>
      <template v-else-if="status === 'ok'">
        <el-icon :size="44" class="ok-icon"><CircleCheckFilled /></el-icon>
        <p class="sso-text">{{ message }}</p>
      </template>
      <template v-else>
        <el-icon :size="44" class="fail-icon"><CircleCloseFilled /></el-icon>
        <p class="sso-text">{{ message }}</p>
        <el-button type="primary" size="large" class="sso-btn" @click="goLogin">返回登录</el-button>
      </template>
    </div>
    <DataProbe :data="raw" label="SSO LoginInfo 响应结构" />
  </AuthShell>
</template>

<style scoped>
.sso-state { text-align: center; padding: 12px 0 4px; }
.ok-icon { color: var(--el-color-success); }
.fail-icon { color: var(--el-color-danger); }
.sso-spin { color: var(--el-color-primary); animation: sso-rotate 1s linear infinite; }
@keyframes sso-rotate {
  to { transform: rotate(360deg); }
}
.sso-text {
  color: var(--el-text-color-secondary);
  font-size: 13.5px;
  line-height: 1.7;
  margin: 12px 0 0;
}
.sso-btn { margin-top: 20px; }
</style>
