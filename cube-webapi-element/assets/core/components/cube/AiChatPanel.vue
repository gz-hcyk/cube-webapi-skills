<template>
  <!--
    AiChatPanel —— AI 助手（I-01）。悬浮球 + 抽屉对话。
    生命周期：挂载即拉 /Cube/GetAiConfig —— available=false 时**整个悬浮球不渲染**
    （降级原因进控制台）。页面上下文（路由 + 页面名）随每条消息带上；
    SSE 走 api/ai.ts 的 fetch 流。
  -->
  <teleport to="body">
    <el-button v-if="cfg?.available" class="ai-fab" circle size="large" :title="$t('AI 助手')" @click="visible = true">
      <el-icon :size="20"><ChatDotRound /></el-icon>
    </el-button>

    <el-drawer v-model="visible" :title="$t('AI 助手')" size="460px">
      <div class="ai-body">
        <div ref="logBox" class="ai-log">
          <div v-if="!messages.length" class="ai-empty">
            <el-icon :size="28"><ChatDotRound /></el-icon>
            <p>{{ $t('问点什么吧。当前页面：{p1}', { p1: contextLabel }) }}</p>
          </div>
          <div v-for="(m, i) in messages" :key="i" class="ai-msg" :class="m.role">
            <div class="ai-bubble">{{ m.text }}<span v-if="m.streaming" class="ai-caret">▍</span></div>
          </div>
        </div>
        <div class="ai-input">
          <el-input
            v-model="draft"
            type="textarea"
            :autosize="{ minRows: 1, maxRows: 4 }"
            :placeholder="$t('回车发送，Shift+回车换行')"
            @keydown="onKeydown"
          />
          <el-button type="primary" :loading="streaming" :disabled="!draft.trim()" @click="send">{{ $t('发送') }}</el-button>
        </div>
      </div>
    </el-drawer>
  </teleport>
</template>

<script setup lang="ts">
/**
 * 页面上下文桥接（I-01）：把「用户此刻在哪」告诉 AI —— 路由 + 页面名。
 * 表单桥接（把表单数据喂给 AI / 接收回执写回）留桥：setContext 由宿主覆盖，
 * 默认上下文只有路由信息，不做任何猜测式注入。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { ChatDotRound } from '@element-plus/icons-vue';
import { AI_ENDPOINTS, fetchAiConfig, openAiSse, type AiConfig } from '@/api/ai';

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
const contextLabel = computed(() => {
  const a = route.params.area as string;
  const c = route.params.controller as string;
  if (!a) return (route.meta?.title as string) ?? route.path;
  return `${a} / ${c}`;
});

/** 宿主可覆盖的上下文桥（默认路由级；表单级由页面通过 ref 调 setContext 覆盖） */
let contextExtra: Record<string, unknown> | null = null;
function setContext(extra: Record<string, unknown> | null) {
  contextExtra = extra;
}
defineExpose({ setContext });

onMounted(async () => {
  cfg.value = await fetchAiConfig();
  if (cfg.value && !cfg.value.available) {
    // 显式降级：入口不渲染，原因进控制台（不是静默）
    console.info(`[AI] 助手未启用：${cfg.value.reason}`);
  }
});

onBeforeUnmount(() => stopSse?.());

function scrollBottom() {
  nextTick(() => logBox.value?.scrollTo({ top: logBox.value.scrollHeight }));
}

/** 原生 keydown：Enter 发送，Shift+Enter 换行（el-input keydown 事件类型是 Event | KeyboardEvent，收窄后取 KeyboardEvent） */
function onKeydown(e: Event | KeyboardEvent) {
  if (!(e instanceof KeyboardEvent)) return;
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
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
      if (ev.status === 404) ElMessage.warning(`AI 端点不存在：${AI_ENDPOINTS.chat()}`);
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
  box-shadow: var(--cube-shadow-md);
}
.ai-body { display: flex; flex-direction: column; height: 100%; }
.ai-log {
  flex: 1;
  overflow-y: auto;
  padding: 4px 2px 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 60vh;
}
.ai-empty {
  margin: auto;
  text-align: center;
  color: var(--el-text-color-placeholder);
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
}
.ai-msg { display: flex; }
.ai-msg.user { justify-content: flex-end; }
.ai-bubble {
  max-width: 84%;
  padding: 8px 12px;
  border-radius: var(--cube-radius-control, 6px);
  background: var(--el-fill-color-light);
  font-size: 13.5px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.ai-msg.user .ai-bubble { background: var(--el-color-primary-light-9); color: var(--el-color-primary); }
.ai-caret { animation: ai-blink 0.9s infinite; color: var(--el-color-primary); }
@keyframes ai-blink {
  50% { opacity: 0.15; }
}
.ai-input {
  display: flex;
  gap: 8px;
  align-items: flex-end;
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 10px;
}
</style>
