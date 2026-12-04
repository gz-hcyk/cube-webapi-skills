<template>
  <!-- 通用错误页（403 / 404 / 500 / 任意码）：一个组件覆盖全部非正常态，
       避免为每种错误复制一份页面（复制即分叉，第 3 种错误就开始不一致）。 -->
  <div class="err-page">
    <div class="err-card">
      <div class="err-code">{{ displayCode }}</div>
      <h1 class="err-title">{{ displayTitle }}</h1>
      <p class="err-desc">{{ displayDesc }}</p>

      <!-- 技术细节：默认折叠，排障时展开；生产不给用户看堆栈式文案 -->
      <details v-if="detail" class="err-detail">
        <summary>{{ $t('技术细节') }}</summary>
        <pre>{{ detail }}</pre>
      </details>

      <div class="err-actions">
        <slot name="actions">
          <el-button type="primary" @click="goHome">{{ $t('回工作台') }}</el-button>
          <el-button @click="goBack">{{ $t('返回上一页') }}</el-button>
          <el-button v-if="displayCode === '401'" link type="primary" @click="goLogin">{{ $t('重新登录') }}</el-button>
        </slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';

/**
 * 错误页。三个来源共用：
 *   - 路由 `/403`、`/404`（静态页，`code` 由路由 props 传入）；
 *   - `api/http.ts` 的 403 拦截（跳 `/403?from=<原路径>`）；
 *   - 页面自身捕获的致命错误（如列表初始化失败，可挂 `code="500"`）。
 */
const props = withDefaults(
  defineProps<{
    code?: string | number;
    title?: string;
    description?: string;
    /** 技术细节（端点、错误码、后端 message）。默认折叠，避免污染面向用户的文案 */
    detail?: string;
  }>(),
  { code: 404, title: '', description: '', detail: '' },
);

const router = useRouter();

const displayCode = computed(() => String(props.code ?? 404));

const PRESET: Record<string, { title: string; desc: string }> = {
  '401': { title: '登录状态已失效', desc: '请重新登录后继续操作。' },
  '403': {
    title: '没有访问权限',
    desc: '当前账号无权访问该页面。若确需使用，请联系管理员分配对应菜单或操作权限。',
  },
  '404': { title: '页面不存在', desc: '地址可能已变更，或该功能在当前部署中未启用。' },
  '429': { title: '操作过于频繁', desc: '请求被限流，请稍后再试。' },
  '500': { title: '服务异常', desc: '后端返回了错误。可稍后重试；持续出现请把「技术细节」反馈给管理员。' },
};

const displayTitle = computed(() => props.title || PRESET[displayCode.value]?.title || '出错了');
const displayDesc = computed(() => props.description || PRESET[displayCode.value]?.desc || '请稍后重试。');

function goHome() {
  router.push('/dashboard');
}
function goBack() {
  // 直接进错误页时没有历史可退（如从外部链接打开 404），回工作台兜底
  if (window.history.length > 1) router.back();
  else router.push('/dashboard');
}
function goLogin() {
  router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } });
}
</script>

<style scoped>
.err-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--el-bg-color-page);
}
.err-card {
  width: 100%;
  max-width: 520px;
  padding: 40px 32px;
  text-align: center;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}
.err-code {
  font-size: 56px;
  font-weight: 700;
  line-height: 1;
  color: var(--el-color-primary);
  opacity: 0.85;
}
.err-title {
  margin: 16px 0 8px;
  font-size: 20px;
}
.err-desc {
  margin: 0 0 8px;
  font-size: 14px;
  line-height: 22px;
  color: var(--el-text-color-secondary);
}
.err-detail {
  margin: 12px 0 0;
  text-align: left;
}
.err-detail summary {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  cursor: pointer;
  user-select: none;
}
.err-detail pre {
  max-height: 200px;
  margin: 8px 0 0;
  padding: 12px;
  overflow: auto;
  font-size: 12px;
  line-height: 18px;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.err-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 24px;
}
</style>
