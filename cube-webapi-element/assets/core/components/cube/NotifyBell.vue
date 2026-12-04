<template>
  <!--
    NotifyBell — 顶栏通知铃铛（F-01）。
    · 未读数徽标：30s 轮询 + 可选 SSE（connectNotifyStream 返回 null 时仅轮询）
    · 下拉：最近 5 条；「查看全部」跳消息中心 /notify（F-02）
    · 端点不可用：显式提示一次（面板内），不静默装作没有通知
  -->
  <el-popover trigger="click" placement="bottom-end" :width="340" popper-class="cube-bell-popper">
    <template #reference>
      <el-tooltip :content="available ? $t('通知') : $t('通知（端点未连通）')" placement="bottom">
        <el-badge :value="available && unread > 0 ? unread : undefined" :max="99" class="bell-badge">
          <el-button text :icon="Bell" circle />
        </el-badge>
      </el-tooltip>
    </template>

    <div class="bell-panel">
      <div class="bell-head">
        <span>{{ $t('通知') }}</span>
        <el-tag v-if="unread > 0" type="danger" size="small" effect="light" round>{{ $t('{p1}未读', { p1: unread }) }}</el-tag>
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
        <el-button link type="primary" size="small" @click="goCenter">{{ $t('查看全部') }}</el-button>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { Bell } from '@element-plus/icons-vue';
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
    ElMessage.info(m.title || '收到新通知');
  });
  stream = s;
});

onUnmounted(() => {
  if (timer) window.clearInterval(timer);
  stream?.close();
});

defineExpose({ unread: computed(() => unread.value) });
</script>

<style scoped>
.bell-badge {
  display: inline-flex;
}
.bell-panel {
  width: 100%;
}
.bell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 4px 8px;
  font-weight: 600;
}
.bell-empty {
  padding: 24px 8px;
  color: var(--el-text-color-placeholder);
  text-align: center;
}
.bell-warn {
  font-size: 12px;
  line-height: 1.7;
  text-align: left;
}
.bell-list {
  max-height: 320px;
  overflow: auto;
  margin: 0 -4px;
}
.bell-item {
  padding: 10px 8px;
  cursor: pointer;
  border-top: 1px solid var(--el-border-color-lighter);
}
.bell-item:hover {
  background: var(--el-fill-color-light);
}
.bell-item.unread .bell-item-title {
  font-weight: 600;
}
.bell-item-title {
  font-size: 13px;
}
.bell-item-content {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.bell-item-time {
  margin-top: 4px;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
}
.bell-foot {
  padding: 4px 0;
  text-align: center;
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
