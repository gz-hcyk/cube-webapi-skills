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
          <t-button theme="primary" @click="goHome">{{ $t('回工作台') }}</t-button>
          <t-button theme="default" variant="outline" @click="goBack">{{ $t('返回上一页') }}</t-button>
          <t-button v-if="displayCode === '401'" theme="default" variant="text" @click="goLogin">
            {{ $t('重新登录') }}
          </t-button>
        </slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

/**
 * 错误页。三个来源共用：
 *   - 路由 `/403`、`/404`（静态页，`code` 由路由 props 传入）；
 *   - `api/http.ts` 的 403/429 拦截（跳 `/403?from=<原路径>`）；
 *   - 页面自身捕获的致命错误（如列表初始化失败，可挂 `code="500"`）。
 */
const props = withDefaults(
  defineProps<{
    code?: string | number
    title?: string
    description?: string
    /** 技术细节（端点、错误码、后端 message）。默认折叠，避免污染面向用户的文案 */
    detail?: string
  }>(),
  { code: 404, title: '', description: '', detail: '' },
)

const router = useRouter()

const displayCode = computed(() => String(props.code ?? 404))

const PRESET: Record<string, { title: string; desc: string }> = {
  '401': { title: '登录状态已失效', desc: '请重新登录后继续操作。' },
  '403': {
    title: '没有访问权限',
    desc: '当前账号无权访问该页面。若确需使用，请联系管理员分配对应菜单或操作权限。',
  },
  '404': { title: '页面不存在', desc: '地址可能已变更，或该功能在当前部署中未启用。' },
  '429': { title: '操作过于频繁', desc: '请求被限流，请稍后再试。' },
  '500': { title: '服务异常', desc: '后端返回了错误。可稍后重试；持续出现请把「技术细节」反馈给管理员。' },
}

const displayTitle = computed(() => props.title || PRESET[displayCode.value]?.title || '出错了')
const displayDesc = computed(() => props.description || PRESET[displayCode.value]?.desc || '请稍后重试。')

function goHome() {
  router.push('/dashboard')
}
function goBack() {
  // 直接进错误页时没有历史可退（如从外部链接打开 404），回工作台兜底
  if (window.history.length > 1) router.back()
  else router.push('/dashboard')
}
function goLogin() {
  router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
}
</script>

<style scoped>
.err-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--td-bg-color-page);
  padding: 24px;
}
.err-card {
  width: 100%;
  max-width: 520px;
  background: var(--td-bg-color-container);
  border: 1px solid var(--td-component-stroke);
  border-radius: 12px;
  padding: 40px 32px;
  text-align: center;
}
.err-code {
  font-size: 56px;
  font-weight: 700;
  line-height: 1;
  color: var(--td-brand-color);
  letter-spacing: 2px;
}
.err-title {
  margin: 16px 0 8px;
  font-size: 18px;
  font-weight: 600;
  color: var(--td-text-color-primary);
}
.err-desc {
  margin: 0;
  font-size: 14px;
  line-height: 22px;
  color: var(--td-text-color-secondary);
}
.err-detail {
  margin-top: 16px;
  text-align: left;
  font-size: 12px;
  color: var(--td-text-color-placeholder);
}
.err-detail pre {
  margin: 8px 0 0;
  padding: 10px 12px;
  background: var(--td-bg-color-secondarycontainer);
  border-radius: 8px;
  white-space: pre-wrap;
  word-break: break-all;
}
.err-actions {
  margin-top: 28px;
  display: flex;
  gap: 12px;
  justify-content: center;
  flex-wrap: wrap;
}
</style>
