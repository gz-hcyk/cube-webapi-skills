<template>
  <!--
    NotifyBell — 顶栏通知铃铛（F-01）。
    · 未读数徽标：30s 轮询 + 可选 SSE（connectNotifyStream 返回 null 时仅轮询）
    · 下拉：最近 5 条未读 / 全部；「查看全部」跳消息中心 /notify（F-02）
    · 端点不可用：显式提示一次（tooltip），不静默装作没有通知
  -->
  <t-popup trigger="click" placement="bottom-right">
    <template #content>
      <div class="bell-panel">
        <div class="bell-head">
          <span>{{ $t('通知') }}</span>
          <t-tag v-if="unread > 0" theme="danger" size="small">{{ $t('{p1}未读', { p1: unread }) }}</t-tag>
        </div>
        <div v-if="!available" class="bell-empty bell-warn">{{ warnText }}</div>
        <div v-else-if="!recent.length" class="bell-empty">{{ $t('暂无通知') }}</div>
        <div v-else class="bell-list">
          <div
            v-for="m in recent"
            :key="m.id"
            class="bell-item"
            :class="{ unread: !m.isRead }"
            @click="openOne(m)"
          >
            <div class="bell-item-title">{{ m.title || m.category || $t('通知') }}</div>
            <div class="bell-item-content">{{ m.content }}</div>
            <div class="bell-item-time">{{ m.createTime }}</div>
          </div>
        </div>
        <div class="bell-foot">
          <t-button theme="primary" variant="text" size="small" @click="goCenter">{{ $t('查看全部') }}</t-button>
        </div>
      </div>
    </template>
    <t-tooltip :content="available ? $t('通知') : $t('通知（端点未连通）')">
      <t-badge :count="available ? unread : 0" :offset="[2, 2]">
        <t-button theme="default" shape="square" variant="text">
          <t-icon name="notification" />
        </t-button>
      </t-badge>
    </t-tooltip>
  </t-popup>
</template>

<script setup lang="ts">
import { t } from '@/locales';
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import {
  connectNotifyStream,
  fetchNotifyPage,
  markNotifyRead,
  type NotifyMessage,
  type NotifyStreamHandle,
} from '@/api/notify';

const router = useRouter();

const available = ref(true); // 端点是否连通（首次失败后置 false，给一次性可读提示）
const warnText = ref('');
const unread = ref(0);
const recent = ref<NotifyMessage[]>([]);
let stream: NotifyStreamHandle | null = null;
let timer: number | undefined;

/** 最近 5 条（未读优先）—— 铃铛场景只展示「需要行动的」 */
async function load() {
  const r = await fetchNotifyPage({ page: 1, size: 5, isRead: null });
  if (!r.ok) {
    if (available.value) {
      // 只提示一次：之后静默（每 30s 报错会刷屏）
      available.value = false;
      warnText.value = r.reason ?? '通知端点不可用';
    }
    return;
  }
  available.value = true;
  unread.value = r.unread;
  recent.value = [...r.rows].sort((a, b) => Number(a.isRead) - Number(b.isRead));
}

async function openOne(m: NotifyMessage) {
  try {
    if (!m.isRead) await markNotifyRead(m); // 点击 = 标已读（不删除；删除在消息中心做）
  } catch {
    /* 已读失败不阻塞跳转 */
  }
  if (m.url) router.push(m.url);
  load();
}

function goCenter() {
  router.push('/notify');
}

onMounted(() => {
  load();
  timer = window.setInterval(load, 30_000); // 轮询兜底（F-03：SSE 只是加速器，轮询是权威）
  const s = connectNotifyStream((m) => {
    if (!m.isRead) unread.value += 1;
    recent.value.unshift(m);
    MessagePlugin.info(m.title || t('收到新通知'));
  });
  stream = s;
});

onUnmounted(() => {
  if (timer) window.clearInterval(timer);
  stream?.close();
});

// 暴露给「处理」按钮场景（消息中心复用）：当前未读数
defineExpose({ unread: computed(() => unread.value) });
</script>

<style scoped>
.bell-panel { width: 320px; }
.bell-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px 8px;
  font-weight: 600;
}
.bell-empty { padding: 24px 16px; text-align: center; color: var(--td-text-color-placeholder); }
.bell-warn { font-size: 12px; line-height: 1.6; text-align: left; }
.bell-list { max-height: 320px; overflow: auto; }
.bell-item {
  padding: 10px 16px;
  cursor: pointer;
  border-top: 1px solid var(--td-component-stroke);
}
.bell-item:hover { background: var(--td-bg-color-container-hover); }
.bell-item.unread .bell-item-title { font-weight: 600; }
.bell-item-title { font-size: 13px; }
.bell-item-content {
  font-size: 12px;
  color: var(--td-text-color-secondary);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.bell-item-time { font-size: 11px; color: var(--td-text-color-placeholder); margin-top: 4px; }
.bell-foot { text-align: center; border-top: 1px solid var(--td-component-stroke); padding: 4px 0; }
</style>
