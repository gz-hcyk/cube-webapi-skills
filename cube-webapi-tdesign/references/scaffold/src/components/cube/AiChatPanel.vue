<template>
  <!--
    AiChatPanel —— AI 助手（I-01）。悬浮球 + 抽屉对话。
    生命周期：挂载即拉 /Cube/GetAiConfig —— available=false 时**整个悬浮球不渲染**
    （v-if 由外层 features.ai 控制，本组件内部只在 config.available 时才显示对话区）。
    页面上下文（路由 + 实体名）随每条消息带上；SSE 走 api/ai.ts 的 fetch 流。
  -->
  <teleport to="body">
    <t-button
      v-if="cfg?.available"
      class="ai-fab"
      shape="circle"
      size="large"
      :title="$t('AI 助手')"
      @click="visible = true"
    >
      <t-icon name="chat" />
    </t-button>

    <t-drawer v-model:visible="visible" :header="$t('AI 助手')" size="460px" :footer="false">
      <div class="ai-log" ref="logBox">
        <div v-if="!messages.length" class="ai-empty">
          <t-icon name="chat" size="28px" />
          <p>{{ $t('问点什么吧。当前页面：{p1}', { p1: contextLabel }) }}</p>
        </div>
        <div v-for="(m, i) in messages" :key="i" class="ai-msg" :class="m.role">
          <div class="ai-bubble">{{ m.text }}<span v-if="m.streaming" class="ai-caret">▍</span></div>
        </div>
      </div>
      <div class="ai-input">
        <t-textarea
          v-model="draft"
          :autosize="{ minRows: 1, maxRows: 4 }"
          :placeholder="$t('回车发送，Shift+回车换行')"
          @keydown="onKeydown"
        />
        <t-button theme="primary" :loading="streaming" :disabled="!draft.trim()" @click="send">{{ $t('发送') }}</t-button>
      </div>
    </t-drawer>
  </teleport>
</template>

<script setup lang="ts">
/**
 * 页面上下文桥接（I-01）：把「用户此刻在哪」告诉 AI —— 路由 + 面包屑名。
 * 表单桥接（把表单数据喂给 AI / 接收回执写回）留桥：emit('context') 由宿主覆盖，
 * 默认上下文只有路由信息，不做任何猜测式注入。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import { AI_ENDPOINTS, fetchAiConfig, openAiSse, type AiConfig } from '@/api/ai';
import { areaTitleOf, entityTitleOf } from '@/api/menuTitles';

const cfg = ref<AiConfig | null>(null);
const visible = ref(false);
const draft = ref('');
const streaming = ref(false);
const logBox = ref<HTMLDivElement | null>(null);

interface Msg {
  role: 'user' | 'ai';
  text: string;
  streaming?: boolean;
}
const messages = ref<Msg[]>([]);
let stopSse: (() => void) | null = null;

const route = useRoute();
// 「当前页面」描述要喂给 AI 当上下文，**层级信息有意义**（只给实体名会丢掉所在区）。
// 但旧写法 `${areaTitleOf(a) || a} / ${titleOf(a, c) || c}` 在菜单未就绪时会拼出 `/ Lov`
// 这类空前缀；改为收集非空段再 join，命名入口统一走 areaTitleOf / entityTitleOf。
const contextLabel = computed(() => {
  const a = route.params.area as string;
  const c = route.params.controller as string;
  if (!a) return route.meta?.title ?? route.path;
  return [areaTitleOf(a) || a, c ? entityTitleOf(a, c) : ''].filter(Boolean).join(' / ');
});

/** 宿主可覆盖的上下文桥（默认路由级；表单级由页面通过 provide 覆盖） */
let contextExtra: Record<string, unknown> | null = null;
function setContext(extra: Record<string, unknown> | null) {
  contextExtra = extra;
}
defineExpose({ setContext });

onMounted(async () => {
  cfg.value = await fetchAiConfig();
  if (cfg.value && !cfg.value.available) {
    // 显式降级：入口不渲染，原因进控制台（不是 console.silent）
    console.info(`[AI] 助手未启用：${cfg.value.reason}`);
  }
});

onBeforeUnmount(() => stopSse?.());

function scrollBottom() {
  nextTick(() => logBox.value?.scrollTo({ top: logBox.value.scrollHeight }));
}

/** TDesign t-textarea @keydown 契约：(value, { e }) —— 键盘事件在 context 里 */
function onKeydown(_value: unknown, ctx: { e: KeyboardEvent }) {
  if (ctx.e.key === 'Enter' && !ctx.e.shiftKey) {
    ctx.e.preventDefault();
    send();
  }
}

function send() {
  const q = draft.value.trim();
  if (!q || streaming.value) return;
  draft.value = '';
  messages.value.push({ role: 'user', text: q });
  const reply: Msg = { role: 'ai', text: '', streaming: true };
  messages.value.push(reply);
  streaming.value = true;
  scrollBottom();

  const body = {
    question: q,
    context: {
      path: route.fullPath,
      area: route.params.area,
      controller: route.params.controller,
      page: contextLabel.value,
      ...contextExtra,
    },
  };
  stopSse?.();
  stopSse = openAiSse(AI_ENDPOINTS.chat(), body, (ev) => {
    if (ev.type === 'delta' && ev.text) {
      reply.text += ev.text;
      scrollBottom();
    } else if (ev.type === 'done') {
      reply.streaming = false;
      streaming.value = false;
    } else if (ev.type === 'error') {
      reply.streaming = false;
      streaming.value = false;
      reply.text = reply.text || `⚠️ ${ev.text ?? 'AI 服务异常'}`;
      if (ev.status === 404) MessagePlugin.warning(`AI 端点不存在：${AI_ENDPOINTS.chat()}`);
    }
    scrollBottom();
  });
}
</script>

<style scoped>
.ai-fab {
  position: fixed;
  right: 24px;
  bottom: 32px;
  z-index: 1600;
  box-shadow: var(--td-shadow-2);
}
.ai-log { flex: 1; overflow-y: auto; padding: 4px 2px 12px; display: flex; flex-direction: column; gap: 12px; min-height: 60vh; }
.ai-empty { margin: auto; text-align: center; color: var(--td-text-color-placeholder); display: flex; flex-direction: column; gap: 8px; align-items: center; }
.ai-msg { display: flex; }
.ai-msg.user { justify-content: flex-end; }
.ai-bubble {
  max-width: 84%;
  padding: 8px 12px;
  border-radius: var(--td-radius-medium);
  background: var(--td-bg-color-secondarycontainer);
  font-size: 13.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.ai-msg.user .ai-bubble { background: var(--td-brand-color-light); color: var(--td-brand-color); }
.ai-caret { animation: ai-blink 0.9s infinite; color: var(--td-brand-color); }
@keyframes ai-blink { 50% { opacity: 0.15; } }
.ai-input { display: flex; gap: 8px; align-items: flex-end; border-top: 1px solid var(--td-component-stroke); padding-top: 10px; }
</style>
