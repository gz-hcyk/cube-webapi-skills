<script setup lang="ts">
/**
 * DbView —— 数据库管理页（H-06，对应 NewLife.Cube 的 DbController : ControllerBaseX）。
 *
 * 与实体控制器不同：DbController 不继承 EntityController<T>，因此【没有 GetPage、也不是标准 CRUD 列表】。
 * 它只暴露自定义端点：
 *   GET    /api/Admin/Db          → Json(0, null, list)，data 直接是 DbItem[]（无 rows/page 包裹）
 *   POST   /api/Admin/Db/Backup   → { name } 触发备份
 *   GET    /api/Admin/Db/Download → ?name= 下载数据库架构 XML（文件流）
 * 故不能用 ListPage（拉 GetPage 会失败），须单列此专用页。
 *
 * DbItem 契约（来自 NewLife.Cube BuildDatabaseList，字段名经 camelCase 归一后）：
 *   name(string) 连接名 / connStr(string,敏感不展示) / type(DbType 数值或名) / version(string) / backups(int 备份文件数)
 */
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';
import http, { getApi, postApi } from '@/api/http';
// 复用全局行归一（后端 PascalCase → 前端 camelCase），与实体列表页保持一致
import { normalizeRow } from '@/api/fieldRender';

export interface DbItem {
  name: string;
  connStr?: string;
  type?: number | string;
  version?: string;
  backups?: number;
  backing?: boolean;
}

const props = withDefaults(defineProps<{ area?: string; controller?: string; title?: string }>(), {
  area: 'Admin',
  controller: 'Db',
  title: '',
});

const base = computed(() => `/${props.area}/${props.controller}`);
const title = computed(() => props.title ?? `${props.area} / ${props.controller}`);

const rows = ref<DbItem[]>([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    // GET /api/Admin/Db 返回信封，data 直接是数组（非 rows 包裹）
    const r: any = await getApi<DbItem[]>(base.value);
    // 兼容两种后端形态：标准信封 { code, message, data: [...] } / 个别版本直接返回裸数组
    const payload = Array.isArray(r)
      ? r
      : Array.isArray(r?.data)
        ? r.data
        : (r?.data?.rows ?? r?.data?.list ?? []);
    rows.value = (Array.isArray(payload) ? payload : []).map((x: any) => normalizeRow(x) as DbItem);
  } catch (e: any) {
    ElMessage.error(e?.message || '加载数据库列表失败');
  } finally {
    loading.value = false;
  }
}

async function backup(row: DbItem) {
  row.backing = true;
  try {
    await postApi(`${base.value}/Backup`, { name: row.name });
    ElMessage.success(`已触发备份：${row.name}`);
    await load();
  } catch (e: any) {
    ElMessage.error(e?.message || '备份失败');
  } finally {
    row.backing = false;
  }
}

async function download(row: DbItem) {
  try {
    // 文件流下载：用 http 实例（自带令牌拦截器），responseType=blob
    const r = await http.get(`${base.value}/Download`, {
      params: { name: row.name },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${row.name}.xml`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e: any) {
    ElMessage.error(e?.message || '下载失败');
  }
}

onMounted(load);
</script>

<template>
  <div class="db-view">
    <el-card :header="title" shadow="never">
      <template #header>
        <div class="db-header">
          <span>{{ title }}</span>
          <el-button type="primary" :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
        </div>
      </template>

      <el-table v-loading="loading" :data="rows" row-key="name" stripe>
        <el-table-column prop="name" label="名称" width="180" />
        <el-table-column prop="type" label="类型" width="130" />
        <el-table-column prop="version" label="版本" min-width="160" show-overflow-tooltip />
        <el-table-column prop="backups" label="备份数" width="100" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" text :loading="row.backing" @click="backup(row as DbItem)">备份</el-button>
            <el-button text @click="download(row as DbItem)">下载架构</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="tip">备份文件落在后端 BackupPath；「下载架构」导出的是当前库表结构 XML（XCode 反向工程格式）。</div>
    </el-card>
  </div>
</template>

<style scoped>
.db-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.tip {
  margin-top: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
