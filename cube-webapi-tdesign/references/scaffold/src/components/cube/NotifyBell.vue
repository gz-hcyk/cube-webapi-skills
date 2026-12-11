<template>
  <!--
    NotifyBell — 顶栏告警铃铛（F-01）。
    · 数据源：告警记录 `/Ops/AlertLog`（后端唯一真实存在的告警端点；旧的 /Admin/Notify 是 404）
    · 徽标：近 24 小时新增告警数（AlertLog 无 IsRead 列，做不出真假「未读」，不编造）
    · 下拉：最近 5 条（按推送时间倒序）；「查看全部」跳告警记录列表页
    · 端点不可用：显式提示一次（tooltip），不静默装作没有告警
  -->
  <t-popup trigger="click" placement="bottom-right">
    <template #content>
      <div class="bell-panel">
        <div class="bell-head">
          <span>{{ $t('告警') }}</span>
          <t-tag v-if="fresh > 0" theme="danger" size="small">近24小时 {{ fresh }} 条</t-tag>
        </div>
        <div v-if="!available" class="bell-empty bell-warn">{{ warnText }}</div>
        <div v-else-if="!recent.length" class="bell-empty">{{ $t('暂无告警') }}</div>
        <div v-else class="bell-list">
          <div v-for="m in recent" :key="m.id" class="bell-item" :class="{ active: !m.recovered }" @click="openAll">
            <div class="bell-item-title">
              <t-tag :theme="m.level === 1 ? 'danger' : 'warning'" size="small" variant="light">{{ m.levelText }}</t-tag>
              <span class="bell-item-object">{{ m.category }}</span>
              <span v-if="!m.recovered" class="bell-item-badge">{{ $t('未恢复') }}</span>
            </div>
            <div class="bell-item-content">{{ m.content }}</div>
            <div class="bell-item-time">{{ m.createTime }}</div>
          </div>
        </div>
        <div class="bell-foot">
          <t-button theme="primary" variant="text" size="small" @click="openAll">{{ $t('查看全部') }}</t-button>
        </div>
      </div>
    </template>
    <!-- ⚠️ 不要在 t-popup 的 trigger 里再套 t-tooltip：两层浮层会同时出现，
         tooltip 的黑色气泡会压住下拉面板的标题。需要说明文字就放在面板里。 -->
    <t-badge :count="available ? fresh : 0" :offset="[2, 2]">
      <t-button theme="default" shape="square" variant="text">
        <t-icon name="notification" />
      </t-button>
    </t-badge>
  </t-popup>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import { connectAlertStream, fetchAlertPage, type AlertItem, type NotifyStreamHandle } from '@/api/notify';

const router = useRouter();

const available = ref(true); // 端点是否连通（首次失败后置 false，给一次性可读提示）
const warnText = ref('');
const fresh = ref(0);
const recent = ref<AlertItem[]>([]);
let stream: NotifyStreamHandle | null = null;
let timer: number | undefined;

/** 最近 5 条（后端已按 pushTime 倒序，最新的在最前） */
async function load() {
  const r = await fetchAlertPage({ page: 1, size: 5, fresh24h: true });
  if (!r.ok) {
    if (available.value) {
      // 只提示一次：之后静默（每 30s 报错会刷屏）
      available.value = false;
      warnText.value = r.reason ?? '告警端点不可用';
    }
    return;
  }
  available.value = true;
  fresh.value = r.fresh24h;
  recent.value = r.rows;
}

/** 告警只读、无「已读」状态，点击统一进列表页看上下文 */
function openAll() {
  router.push('/entity/Ops/AlertLog');
}

onMounted(() => {
  load();
  timer = window.setInterval(load, 30_000); // 轮询兜底（F-03：SSE 只是加速器，轮询是权威）
  stream = connectAlertStream((m) => {
    recent.value.unshift(m);
    fresh.value += 1;
    MessagePlugin.warning(`${m.levelText} 告警：${m.content}`);
  });
});

onUnmounted(() => {
  if (timer) window.clearInterval(timer);
  stream?.close();
});

// 暴露给「处理」按钮场景（告警中心复用）：当前 24 小时条数
defineExpose({ fresh: computed(() => fresh.value) });
</script>

<style scoped>
.bell-panel { width: 340px; }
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
.bell-item.active .bell-item-content { color: var(--td-text-color-primary); }
.bell-item-title { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.bell-item-object { font-weight: 600; }
.bell-item-badge { font-size: 11px; color: var(--td-error-color); }
.bell-item-content {
  font-size: 12px;
  color: var(--td-text-color-secondary);
  margin-top: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.bell-item-time { font-size: 11px; color: var(--td-text-color-placeholder); margin-top: 4px; }
.bell-foot { text-align: center; border-top: 1px solid var(--td-component-stroke); padding: 4px 0; }
</style>
