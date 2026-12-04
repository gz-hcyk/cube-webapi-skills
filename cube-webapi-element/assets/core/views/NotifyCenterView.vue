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
        <h1>{{ $t('消息中心') }}</h1>
        <p>{{ $t('共{p1}条，未读{p2}条', { p1: total, p2: unread }) }}</p>
      </div>
      <div class="cube-page__actions">
        <el-button :icon="Refresh" :loading="loading" @click="reload">{{ $t('刷新') }}</el-button>
      </div>
    </header>

    <el-card class="cube-card" shadow="never">
      <div class="nc-filter">
        <el-input
          v-model="keyword"
          class="nc-filter__kw"
          :prefix-icon="Search"
          :placeholder="$t('搜索标题 / 内容')"
          clearable
          @keyup.enter="onFilterChange"
          @clear="onFilterChange"
        />
        <el-select v-model="readState" class="nc-filter__state" @change="onFilterChange">
          <el-option :label="$t('全部')" value="all" />
          <el-option :label="$t('未读')" value="unread" />
          <el-option :label="$t('已读')" value="read" />
        </el-select>
        <el-select
          v-if="categories.length"
          v-model="category"
          class="nc-filter__cat"
          :placeholder="$t('全部分类')"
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
        >{{ $t('删除{p1}', { p1: selectedIds.length ? `（${selectedIds.length}）` : '' }) }}</el-button>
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
        <el-table-column prop="title" :label="$t('标题')" min-width="160" show-overflow-tooltip />
        <el-table-column :label="$t('内容')" min-width="220" show-overflow-tooltip>
          <template #default="{ row }">
            <span :class="{ 'nc-unread': !row.isRead }">{{ row.content || row.title }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="category" :label="$t('分类')" width="110" show-overflow-tooltip />
        <el-table-column :label="$t('状态')" width="80" align="center">
          <template #default="{ row }">
            <el-tag v-if="row.isRead" type="info" size="small" effect="light" round>{{ $t('已读') }}</el-tag>
            <el-tag v-else type="danger" size="small" effect="light" round>{{ $t('未读') }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column :label="$t('时间')" width="160">
          <template #default="{ row }">
            <span v-if="row.createTime">{{ String(row.createTime).replace('T', ' ').slice(0, 16) }}</span>
          </template>
        </el-table-column>
        <el-table-column :label="$t('操作')" width="130" fixed="right" align="center">
          <template #default="{ row }">
            <el-button v-if="!row.isRead" link type="primary" @click="onMarkRead(row as NotifyMessage)">{{ $t('已读') }}</el-button>
            <el-button v-if="row.url" link type="primary" @click="onOpen(row as NotifyMessage)">{{ $t('处理') }}</el-button>
            <el-button link type="danger" @click="onDelete(row as NotifyMessage)">{{ $t('删除') }}</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :description="$t('暂无通知')" :image-size="88" />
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

    <!-- F-04：移动端推送设备注册/注销。端点常量置 null 时整卡隐藏 -->
    <el-card v-if="pushEnabled" class="cube-card nc-push" shadow="never">
      <div class="nc-push__row">
        <div class="nc-push__info">
          <div class="nc-push__title">
            <span>{{ $t('移动端推送设备') }}</span>
            <el-tag :type="pushRegistered ? 'success' : 'info'" size="small" effect="light" round>
              {{ pushRegistered ? $t('已注册') : $t('未注册') }}
            </el-tag>
          </div>
          <p class="nc-push__desc">
            {{
              pushRegistered
                ? $t('设备码：{p1}。本机已加入推送通道，管理员发布的通知可送达此设备', { p1: deviceCode })
                : $t('注册当前设备后，管理员发布的通知可通过推送通道送达本机（浏览器 / PWA）')
            }}
          </p>
          <p v-if="pushWarn" class="nc-push__warn">{{ pushWarn }}</p>
        </div>
        <el-button v-if="!pushRegistered" type="primary" :loading="pushBusy" @click="onRegisterDevice">
          {{ $t('注册本设备') }}
        </el-button>
        <el-button v-else :loading="pushBusy" plain @click="onUnregisterDevice">{{ $t('注销设备') }}</el-button>
      </div>
    </el-card>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { t } from '@/locales';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Refresh, Search } from '@element-plus/icons-vue';
import {
  collectDeviceInfo,
  deleteNotify,
  fetchNotifyPage,
  getDeviceCode,
  isDeviceRegisteredLocally,
  markNotifyRead,
  NOTIFY_DEVICE_REGISTER_URL,
  registerPushDevice,
  unregisterPushDevice,
  type NotifyMessage,
} from '@/api/notify';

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
    await ElMessageBox.confirm(t('确认删除该通知？'), '删除确认', {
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
    ElMessage.success(t('删除成功'));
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
    ElMessage.success(t('删除完成'));
    tableRef.value?.clearSelection();
    selectedIds.value = [];
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message ?? '删除失败');
  } finally {
    deleting.value = false;
  }
}

/* --------------------------- F-04：推送设备注册/注销 --------------------------- */
const pushEnabled = !!NOTIFY_DEVICE_REGISTER_URL;
const pushBusy = ref(false);
const pushRegistered = ref(isDeviceRegisteredLocally());
const pushWarn = ref('');
const deviceCode = ref(getDeviceCode());

async function onRegisterDevice() {
  pushBusy.value = true;
  const r = await registerPushDevice(collectDeviceInfo());
  pushBusy.value = false;
  if (!r.ok) {
    pushWarn.value = r.reason ?? '';
    return;
  }
  pushRegistered.value = true;
  pushWarn.value = '';
  ElMessage.success(t('注册成功，本设备已加入推送通道'));
}

async function onUnregisterDevice() {
  try {
    await ElMessageBox.confirm(t('确认注销本设备的推送接收？注销后不再收到推送通知'), t('注销确认'), {
      type: 'warning',
      confirmButtonText: '注销',
      cancelButtonText: '取消',
      confirmButtonClass: 'el-button--danger',
    });
  } catch {
    return;
  }
  pushBusy.value = true;
  const r = await unregisterPushDevice(deviceCode.value);
  pushBusy.value = false;
  if (!r.ok) {
    pushWarn.value = r.reason ?? '';
    return;
  }
  pushRegistered.value = false;
  pushWarn.value = '';
  ElMessage.success(t('已注销本设备'));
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
/* F-04 推送设备卡片（B-10：≤768 折行，按钮换行不挤压信息区） */
.nc-push {
  margin-top: 14px;
}
.nc-push__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
.nc-push__info {
  flex: 1;
  min-width: 0;
}
.nc-push__title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 600;
}
.nc-push__desc {
  margin: 6px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.nc-push__warn {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
}
</style>
