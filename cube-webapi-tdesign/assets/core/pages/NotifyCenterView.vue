<template>
  <!--
    NotifyCenterView — 告警中心（F-02）。
    · 数据源：`/Ops/AlertLog`（告警记录，只读）
    · 筛选：关键字 / 级别（P1、P2）/ 对象类型
    · 只读：后端控制器是 ScopedReadOnlyEntityController，不提供「标记已读」「删除」，
      因此本页没有任何写按钮（做出来就是点了必失败的假功能）
    · 端点不可用：显式降级卡片（给排查指引），不显示空列表装没事
  -->
  <div class="notify-center">
    <t-card :bordered="false">
      <div class="filter-row">
        <t-input v-model="keyword" class="f-kw" :placeholder="$t('搜索对象标识 / 正文')" clearable @enter="reload" @clear="reload">
          <template #prefix-icon><t-icon name="search" /></template>
        </t-input>
        <t-select v-model="level" class="f-state" :options="levelOptions" @change="reload" />
        <t-select v-model="targetType" class="f-cat" :placeholder="$t('全部对象')" clearable :options="targetOptions" @change="reload" />
        <t-button theme="default" variant="outline" @click="reload">{{ $t('刷新') }}</t-button>
      </div>

      <t-alert v-if="!available" theme="warning" class="nc-alert">
        <template #message>{{ warnText }}</template>
      </t-alert>

      <t-table
        v-else
        row-key="id"
        :data="rows"
        :columns="columns"
        :loading="loading"
        :pagination="{ current: page, pageSize: size, total, showJumper: true }"
        @page-change="onPage"
      >
        <template #level="{ row }">
          <t-tag :theme="row.level === 1 ? 'danger' : 'warning'" size="small" variant="light">{{ row.levelText }}</t-tag>
        </template>
        <template #content="{ row }">
          <span class="nc-content" :class="{ active: !row.recovered }">{{ row.content || row.title }}</span>
        </template>
        <template #recovered="{ row }">
          <t-tag v-if="row.recovered" theme="success" size="small" variant="light">{{ $t('已恢复') }}</t-tag>
          <t-tag v-else theme="danger" size="small" variant="light">{{ $t('未恢复') }}</t-tag>
        </template>
        <template #createTime="{ row }">
          {{ row.createTime ? dayjs(row.createTime).format('YYYY-MM-DD HH:mm') : '' }}
        </template>
      </t-table>
    </t-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import dayjs from 'dayjs';
import { fetchAlertPage, type AlertItem } from '@/api/notify';

const loading = ref(false);
const available = ref(true);
const warnText = ref('');
const rows = ref<AlertItem[]>([]);
const total = ref(0);
const page = ref(1);
const size = 20;
const keyword = ref('');
const level = ref<number | ''>('');
const targetType = ref<string | undefined>(undefined);

// ⚠️ TDesign t-select 的 value 不接受 null（TS2322）。「全部级别」用空串占位，
// 请求时再转成「不传该参数」。
const levelOptions = [
  { label: '全部级别', value: '' as const },
  { label: 'P1 立即推送', value: 1 },
  { label: 'P2 每日汇总', value: 2 },
];
/** 对象类型取值来自后端实体口径（告警由作业扫描这四类对象产生） */
const targetOptions = computed(() =>
  ['数据源', '作业', '异常存量', '接口'].map((c) => ({ label: c, value: c })),
);

const columns = [
  { colKey: 'level', title: '级别', width: 80, cell: 'level' },
  { colKey: 'category', title: '对象类型', width: 110, ellipsis: true },
  { colKey: 'targetKey', title: '对象标识', width: 140, ellipsis: true },
  { colKey: 'reason', title: '原因', width: 150, ellipsis: true },
  { colKey: 'content', title: '正文', ellipsis: true, cell: 'content' },
  { colKey: 'recovered', title: '状态', width: 90, cell: 'recovered' },
  { colKey: 'createTime', title: '推送时间', width: 170, cell: 'createTime' },
];

async function reload() {
  loading.value = true;
  const r = await fetchAlertPage({
    page: page.value,
    size,
    keyword: keyword.value || undefined,
    level: level.value === '' ? null : level.value,
    targetType: targetType.value || undefined,
  });
  loading.value = false;
  if (!r.ok) {
    available.value = false;
    warnText.value = r.reason ?? '告警端点不可用';
    return;
  }
  available.value = true;
  rows.value = r.rows;
  total.value = r.total;
}

function onPage(pi: { current: number }) {
  page.value = pi.current;
  reload();
}

onMounted(reload);
</script>

<style scoped>
.notify-center { padding: 4px 0; }
.filter-row {
  display: flex;
  gap: 12px;
  margin-bottom: 14px;
  align-items: center;
  flex-wrap: wrap;
}
.f-kw { width: 260px; }
.f-state { width: 130px; }
.f-cat { width: 140px; }
.nc-alert { margin-bottom: 12px; }
/* 正文单元格：撑满剩余宽度并单行截断，避免长文案把列挤变形 */
.nc-content {
  display: block;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nc-content.active { font-weight: 600; }
</style>
