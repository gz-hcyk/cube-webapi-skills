<template>
  <!--
    NotifyCenterView — 消息中心（F-02）。
    · 筛选：关键字 / 已读状态 / 分类（分类取自数据 distinct，不依赖枚举端点）
    · 动作：标已读 / 删除 / 批量删除；点击「处理」= 已读 + 跳转（有 url 时）
    · 端点不可用：显式降级卡片（给排查指引），不显示空列表装没事
  -->
  <section class="cube-page">
    <header class="cube-page__head">
      <div class="cube-page__title">
        <h1>消息中心</h1>
        <p>共 {{ total }} 条，未读 {{ unread }} 条</p>
      </div>
      <div class="cube-page__actions">
        <el-button :icon="Refresh" :loading="loading" @click="reload">刷新</el-button>
      </div>
    </header>

    <el-card class="cube-card" shadow="never">
      <div class="nc-filter">
        <el-input
          v-model="keyword"
          class="nc-filter__kw"
          :prefix-icon="Search"
          placeholder="搜索标题 / 内容"
          clearable
          @keyup.enter="onFilterChange"
          @clear="onFilterChange"
        />
        <el-select v-model="readState" class="nc-filter__state" @change="onFilterChange">
          <el-option label="全部" value="all" />
          <el-option label="未读" value="unread" />
          <el-option label="已读" value="read" />
        </el-select>
        <el-select
          v-if="categories.length"
          v-model="category"
          class="nc-filter__cat"
          placeholder="全部分类"
          clearable
          @change="onFilterChange"
        >
          <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
        </el-select>
        <el-button
          type="danger"
          plain
          :disabled="!selectedIds.length"
          :loading="deleting"
          @click="onDeleteSelected"
        >
          删除{{ selectedIds.length ? `（${selectedIds.length}）` : '' }}
        </el-button>
      </div>

      <el-alert v-if="!available" type="warning" :title="warnText" :closable="false" show-icon class="nc-alert" />

      <el-table
        v-else
        ref="tableRef"
        v-loading="loading"
        :data="rows"
        row-key="id"
        border
        stripe
        @selection-change="onSelectionChange"
      >
        <el-table-column type="selection" width="42" fixed="left" :reserve-selection="true" />
        <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip />
        <el-table-column label="内容" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <span :class="{ 'nc-unread': !row.isRead }">{{ row.content || row.title }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="category" label="分类" width="110" show-overflow-tooltip />
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.isRead" type="info" size="small" effect="light" round>已读</el-tag>
            <el-tag v-else type="danger" size="small" effect="light" round>未读</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="160">
          <template #default="{ row }">
            <span v-if="row.createTime">{{ String(row.createTime).replace('T', ' ').slice(0, 16) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <el-button v-if="!row.isRead" link type="primary" @click="onMarkRead(row as NotifyMessage)">已读</el-button>
            <el-button v-if="row.url" link type="primary" @click="onOpen(row as NotifyMessage)">处理</el-button>
            <el-button link type="danger" @click="onDelete(row as NotifyMessage)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无通知" :image-size="88" />
        </template>
      </el-table>

      <div class="cube-pager">
        <el-pagination
          :current-page="page"
          :page-size="size"
          :total="total"
          layout="total, prev, pager, next, jumper"
          background
          @current-change="onPage"
        />
      </div>
    </el-card>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Search } from '@element-plus/icons-vue';
import { deleteNotify, fetchNotifyPage, markNotifyRead, type NotifyMessage } from '@/api/notify';

const router = useRouter();

const loading = ref(false);
const deleting = ref(false);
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
const tableRef = ref();

function onSelectionChange(rs: NotifyMessage[]) {
  selectedIds.value = rs.map((r) => r.id);
}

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

/** 筛选条件变化：回第一页再查（条件变了页码无意义） */
function onFilterChange() {
  page.value = 1;
  reload();
}

function onPage(pi: number) {
  page.value = pi;
  reload();
}

async function onMarkRead(m: NotifyMessage) {
  try {
    await markNotifyRead(m);
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message ?? '标记已读失败');
  }
}

function onOpen(m: NotifyMessage) {
  if (!m.isRead) onMarkRead(m);
  if (m.url) router.push(m.url);
}

async function onDelete(m: NotifyMessage) {
  try {
    await ElMessageBox.confirm('确认删除该通知？', '删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
    });
  } catch {
    return;
  }
  try {
    await deleteNotify(m.id);
    ElMessage.success('删除成功');
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message ?? '删除失败');
  }
}

async function onDeleteSelected() {
  try {
    await ElMessageBox.confirm(`确认删除选中的 ${selectedIds.value.length} 条通知？`, '批量删除确认', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
    });
  } catch {
    return;
  }
  deleting.value = true;
  try {
    for (const id of selectedIds.value) {
      // 失败即停：不做半途吞错
      await deleteNotify(id);
    }
    ElMessage.success('删除完成');
    tableRef.value?.clearSelection();
    selectedIds.value = [];
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message ?? '删除失败');
  } finally {
    deleting.value = false;
  }
}

onMounted(reload);
</script>

<style scoped>
.nc-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}
.nc-filter__kw {
  width: 240px;
}
.nc-filter__state {
  width: 110px;
}
.nc-filter__cat {
  width: 140px;
}
.nc-alert {
  margin-bottom: 12px;
}
.nc-unread {
  font-weight: 600;
}
</style>
