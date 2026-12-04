<template>
  <!--
    NotifyCenterView — 消息中心（F-02）。
    · 筛选：关键字 / 已读状态 / 分类（分类取自数据 distinct，不依赖枚举端点）
    · 动作：标已读 / 删除；点击行 = 已读 + 跳转（有 url 时）
    · 端点不可用：显式降级卡片（给排查指引），不显示空列表装没事
  -->
  <div class="notify-center">
    <t-card :bordered="false">
      <div class="filter-row">
        <t-input v-model="keyword" class="f-kw" :placeholder="$t('搜索标题 / 内容')" clearable @enter="reload" @clear="reload">
          <template #prefix-icon><t-icon name="search" /></template>
        </t-input>
        <t-select v-model="readState" class="f-state" :options="readOptions" @change="reload" />
        <t-select
          v-if="categories.length"
          v-model="category"
          class="f-cat"
          :placeholder="$t('全部分类')"
          clearable
          :options="categoryOptions"
          @change="reload"
        />
        <t-button theme="default" variant="outline" @click="reload">{{ $t('刷新') }}</t-button>
        <!-- H-06：发布通知入口（骨架页；端点未证实时页面内降级） -->
        <t-button theme="primary" variant="outline" @click="router.push('/notify-send')">{{ $t('发布通知') }}</t-button>
        <t-button theme="danger" variant="outline" :disabled="!selectedIds.length" @click="onDeleteSelected">{{ $t('删除（{p1}）', { p1: selectedIds.length }) }}</t-button>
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
        :selected-row-keys="selectedIds"
        select-on-row-click
        @page-change="onPage"
        @select-change="(k: (string | number)[]) => (selectedIds = k)"
      >
        <template #content="{ row }">
          <span class="nc-content" :class="{ unread: !row.isRead }">{{ row.content || row.title }}</span>
        </template>
        <template #isRead="{ row }">
          <t-tag v-if="row.isRead" theme="default" size="small">{{ $t('已读') }}</t-tag>
          <t-tag v-else theme="danger" size="small">{{ $t('未读') }}</t-tag>
        </template>
        <template #op="{ row }">
          <t-space size="8px">
            <t-link v-if="!row.isRead" theme="primary" hover="color" @click.stop="onMarkRead(row)">{{ $t('已读') }}</t-link>
            <t-link v-if="row.url" theme="primary" hover="color" @click.stop="onOpen(row)">{{ $t('处理') }}</t-link>
            <t-popconfirm :content="$t('确认删除该通知？')" @confirm="onDelete(row)">
              <t-link theme="danger" hover="color">{{ $t('删除') }}</t-link>
            </t-popconfirm>
          </t-space>
        </template>
      </t-table>
    </t-card>
  </div>
</template>

<script setup lang="ts">
import { t } from '@/locales';
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { MessagePlugin } from 'tdesign-vue-next';
import { deleteNotify, fetchNotifyPage, markNotifyRead, type NotifyMessage } from '@/api/notify';
import dayjs from 'dayjs';

const router = useRouter();

const loading = ref(false);
const available = ref(true);
const warnText = ref('');
const rows = ref<NotifyMessage[]>([]);
const total = ref(0);
const unread = ref(0);
const page = ref(1);
const size = 20;
const keyword = ref('');
const readState = ref<'all' | 'unread' | 'read'>('all');
const category = ref<string | undefined>(undefined);
const categories = ref<string[]>([]);
const selectedIds = ref<(string | number)[]>([]);

const readOptions = [
  { label: '全部', value: 'all' },
  { label: '未读', value: 'unread' },
  { label: '已读', value: 'read' },
];
const categoryOptions = computed(() => categories.value.map((c) => ({ label: c, value: c })));

const columns = [
  { colKey: 'row-select', type: 'multiple' as const, width: 46 },
  { colKey: 'title', title: '标题', width: 180, ellipsis: true },
  { colKey: 'content', title: '内容', ellipsis: true, cell: 'content' },
  { colKey: 'category', title: '分类', width: 110, ellipsis: true },
  { colKey: 'isRead', title: '状态', width: 80, cell: 'isRead' },
  { colKey: 'createTime', title: '时间', width: 170, cell: (h: any, { row }: any) => (row.createTime ? dayjs(row.createTime).format('YYYY-MM-DD HH:mm') : '') },
  { colKey: 'op', title: '操作', width: 140, cell: 'op' },
];

async function reload() {
  loading.value = true;
  const r = await fetchNotifyPage({
    page: page.value,
    size,
    keyword: keyword.value || undefined,
    category: category.value || undefined,
    isRead: readState.value === 'all' ? null : readState.value === 'unread' ? false : true,
  });
  loading.value = false;
  if (!r.ok) {
    available.value = false;
    warnText.value = r.reason ?? '通知端点不可用';
    return;
  }
  available.value = true;
  rows.value = r.rows;
  total.value = r.total;
  unread.value = r.unread;
  const cats = new Set<string>();
  r.rows.forEach((m) => m.category && cats.add(m.category));
  if (cats.size) categories.value = [...new Set([...categories.value, ...cats])];
}

function onPage(pi: { current: number }) {
  page.value = pi.current;
  reload();
}

async function onMarkRead(m: NotifyMessage) {
  try {
    await markNotifyRead(m);
    reload();
  } catch (e: any) {
    MessagePlugin.error(e?.message ?? '标记已读失败');
  }
}

function onOpen(m: NotifyMessage) {
  if (!m.isRead) onMarkRead(m);
  if (m.url) router.push(m.url);
}

async function onDelete(m: NotifyMessage) {
  try {
    await deleteNotify(m.id);
    MessagePlugin.success(t('删除成功'));
    reload();
  } catch (e: any) {
    MessagePlugin.error(e?.message ?? '删除失败');
  }
}

async function onDeleteSelected() {
  for (const id of selectedIds.value) {
    try {
      await deleteNotify(id);
    } catch (e: any) {
      MessagePlugin.error(`删除 ${id} 失败：${e?.message ?? ''}`);
      break; // 失败即停：不做半途吞错
    }
  }
  selectedIds.value = [];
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
.f-kw { width: 240px; }
.f-state { width: 110px; }
.f-cat { width: 140px; }
.nc-alert { margin-bottom: 12px; }
.nc-content.unread { font-weight: 600; }
</style>
