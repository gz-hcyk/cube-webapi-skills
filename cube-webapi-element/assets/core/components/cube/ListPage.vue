<template>
  <section class="cube-page">
    <!-- 页头：标题 + 说明 + 主操作。所有实体页共用这一个骨架 -->
    <header class="cube-page__head">
      <div class="cube-page__title">
        <h1>{{ pageTitle }}</h1>
        <p>{{ description || `共 ${resource.total.value} 条记录` }}</p>
      </div>
      <div class="cube-page__actions">
        <el-button :icon="Refresh" :loading="resource.loading.value" @click="reload">{{ $t('刷新') }}</el-button>
        <el-button v-if="resource.canAdd.value && !resource.error.value" type="primary" :icon="Plus" @click="openCreate">{{ $t('新增') }}</el-button>
      </div>
    </header>

    <!-- 搜索区：关键词 + 元数据生成的字段条件（超过 3 个折叠） -->
    <el-card class="cube-card cube-card--filter" shadow="never">
      <el-form :inline="true" class="cube-search" @submit.prevent="onSearch">
        <el-form-item :label="$t('关键词')">
          <el-input
            v-model="keyword"
            :prefix-icon="Search"
            :placeholder="$t('搜索名称、编码或备注')"
            clearable
            @keyup.enter="onSearch"
            @clear="onSearch"
          />
        </el-form-item>

        <el-form-item v-for="it in visibleSearchItems" :key="it.prop" :label="it.label">
          <FieldControl v-model="searchModel[it.prop]" :item="it" />
        </el-form-item>

        <el-form-item class="cube-search__btns">
          <el-button type="primary" :icon="Search" @click="onSearch">{{ $t('查询') }}</el-button>
          <el-button :icon="RefreshLeft" @click="onReset">{{ $t('重置') }}</el-button>
          <el-button v-if="searchItems.length > SEARCH_VISIBLE" link type="primary" @click="searchExpanded = !searchExpanded">
            {{ searchExpanded ? '收起' : `展开 ${searchItems.length - SEARCH_VISIBLE} 项` }}
          </el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 数据区 -->
    <el-card class="cube-card" shadow="never">
      <div class="cube-toolbar">
        <div class="cube-toolbar__left">
          <span class="cube-toolbar__count">
            {{ $t('共') }} <b>{{ resource.total.value }}</b> {{ $t('条') }}
            <template v-if="resource.isTree.value">{{ $t('（树形结构，一次加载全部用于保持父子完整）') }}</template>
          </span>
          <!-- 批量条（C-08）：选中才出现，避免一排常驻危险按钮 -->
          <template v-if="canBatch && selectedRows.length">
            <el-divider direction="vertical" />
            <span class="cube-batch__count">{{ $t('已选') }} <b>{{ selectedRows.length }}</b> {{ $t('条') }}</span>
            <el-button v-if="resource.canDelete.value" link type="danger" :loading="batchDeleting" @click="onDeleteSelected">
              {{ $t('删除选中') }}
            </el-button>
            <el-button link @click="clearSelection">{{ $t('取消选择') }}</el-button>
          </template>
        </div>
        <div class="cube-toolbar__right">
          <!-- C-12 图表：取当前已加载行聚合绘图（所见即所图） -->
          <el-tooltip v-if="!resource.isTree.value" :content="$t('按当前列表数据绘图')" placement="top">
            <el-button :icon="TrendCharts" text :disabled="!tableData.length" @click="chartVisible = true">{{ $t('图表') }}</el-button>
          </el-tooltip>
          <!-- C-04 列设置：显隐/顺序/恢复默认；localStorage 按 area/controller 持久化 -->
          <el-popover placement="bottom-end" :width="260" trigger="click">
            <template #reference>
              <el-button :icon="Setting" text>{{ $t('列设置') }}</el-button>
            </template>
            <div class="cube-colset">
              <div class="cube-colset__head">
                <span>{{ $t('列显示与顺序') }}</span>
                <el-button link size="small" type="primary" @click="resetColState">{{ $t('恢复默认') }}</el-button>
              </div>
              <div
                v-for="(c, i) in colState.list"
                :key="c.prop"
                class="cube-colset__row"
                draggable="true"
                @dragstart="colDragIndex = i"
                @dragover.prevent
                @drop="onColDrop(i)"
              >
                <el-icon :size="12" class="cube-colset__drag"><Rank /></el-icon>
                <el-checkbox v-model="c.visible" :label="c.label" />
                <span class="cube-colset__ops">
                  <el-button link size="small" :disabled="i === 0" @click="moveCol(i, -1)">↑</el-button>
                  <el-button link size="small" :disabled="i === colState.list.length - 1" @click="moveCol(i, 1)">↓</el-button>
                </span>
              </div>
            </div>
          </el-popover>
          <!-- C-09 清空表：Develop 动作，仅开发模式编译；输入 CLEAR 口令二次确认 -->
          <el-tooltip v-if="isDev && resource.canDelete.value" :content="$t('清空整张表（仅开发模式；危险操作）')" placement="top">
            <el-button text type="danger" :icon="DeleteFilled" :loading="clearing" @click="onClearTable">{{ $t('清空表') }}</el-button>
          </el-tooltip>
          <!-- C-06 导出多格式：Excel/Csv/Json/Xml/Zip；端点与失败指引见 api/entityTransfer.ts -->
          <el-dropdown v-if="!resource.isTree.value" @command="onExportAs">
            <el-button :icon="Download" text :loading="exporting">
              {{ $t('导出') }}<el-icon class="el-icon--right"><ArrowDown /></el-icon>
            </el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="f in EXPORT_FORMATS" :key="f.value" :command="f.value">
                  {{ f.label }}
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <!-- C-07 导入：一个入口，格式由后端识别（Excel/Csv/Json/Xml/Zip 原文件整份上传） -->
          <el-tooltip v-if="resource.canEdit.value" :content="$t('导入 Excel/Csv/Json/Xml/Zip')" placement="top">
            <el-button :icon="Upload" text :loading="importing" @click="triggerImport">{{ $t('导入') }}</el-button>
          </el-tooltip>
          <input
            v-show="false"
            ref="importInputRef"
            type="file"
            accept=".xlsx,.xls,.csv,.json,.xml,.zip"
            @change="onImportFile"
          />
          <!-- C-08 删除全部：按**当前查询条件**删；无条件禁用（那是清空表，属 C-09 开发模式动作） -->
          <el-tooltip v-if="resource.canDelete.value" :content="$t('删除当前查询条件命中的全部记录（需先设置筛选条件）')" placement="top">
            <el-button text type="danger" :icon="Delete" :disabled="!hasQueryCondition" :loading="deletingAll" @click="onDeleteAll">
              {{ $t('删除全部') }}
            </el-button>
          </el-tooltip>
        </div>
      </div>

      <el-alert
        v-if="resource.error.value"
        class="cube-table-alert"
        type="error"
        :title="resource.error.value"
        :closable="false"
        show-icon
      >
        <template #default>
          <el-button link type="primary" @click="reload">{{ $t('重新加载') }}</el-button>
        </template>
      </el-alert>

      <el-table
        ref="tableRef"
        v-loading="resource.loading.value"
        class="cube-table"
        :data="tableData"
        :row-key="rowKey"
        :tree-props="treeProps"
        :default-expand-all="resource.isTree.value"
        :indent="16"
        border
        stripe
        highlight-current-row
        @sort-change="onSortChange"
        @row-dblclick="onRowDblclick"
        @selection-change="onSelectionChange"
        :show-summary="!!resource.stat.value && !resource.isTree.value"
        :summary-method="summaryMethod"
      >
        <!-- C-08 批量操作列：只读/树表不渲染；row-key 必须配合 reserve-selection 跨页保留 -->
        <el-table-column
          v-if="canBatch"
          type="selection"
          width="42"
          fixed="left"
          :reserve-selection="true"
        />
        <el-table-column
          v-for="col in displayColumns"
          :key="col.prop"
          :prop="col.prop"
          :label="col.label"
          :width="col.width"
          :min-width="col.minWidth"
          :align="col.align"
          :sortable="col.sortable ? 'custom' : false"
          :show-overflow-tooltip="col.control !== 'switch' && !isMulti(col.field)"
        >
          <template #default="{ row }">
            <el-tag
              v-if="col.control === 'switch'"
              :type="row[col.prop] ? 'success' : 'info'"
              effect="light"
              round
              size="small"
            >
              {{ row[col.prop] ? $t('是') : $t('否') }}
            </el-tag>

            <el-image
              v-else-if="col.control === 'image' && row[col.prop]"
              :src="serverUrl(row[col.prop])"
              :preview-src-list="[serverUrl(row[col.prop])]"
              preview-teleported
              fit="cover"
              hide-on-click-modal
              class="cube-cell__image"
            />

            <span v-else-if="col.control === 'color' && row[col.prop]" class="cube-cell__color">
              <i class="cube-cell__color-dot" :style="{ background: row[col.prop] }" />
              {{ row[col.prop] }}
            </span>

            <el-icon v-else-if="col.control === 'icon' && row[col.prop]" :size="18">
              <component :is="row[col.prop]" />
            </el-icon>

            <a
              v-else-if="(col.control === 'file' || col.control === 'upload') && row[col.prop]"
              :href="serverUrl(row[col.prop])"
              target="_blank"
              rel="noopener"
              @click.stop
            >
              {{ $t('查看附件') }}
            </a>

            <span v-else-if="isMulti(col.field)" class="cube-cell__tags">
              <el-tag
                v-for="(t, i) in multiLabels(col.field, row[col.prop], lookups)"
                :key="i"
                size="small"
                effect="plain"
                round
              >
                {{ t }}
              </el-tag>
              <span v-if="!multiLabels(col.field, row[col.prop], lookups).length" class="cube-cell--muted">—</span>
            </span>

            <a
              v-else-if="col.control === 'upload' && row[col.prop]"
              :href="serverUrl(row[col.prop])"
              target="_blank"
              rel="noopener"
              @click.stop
            >
              {{ $t('查看附件') }}
            </a>

            <span v-else class="cube-cell" :class="{ 'cube-cell--muted': isEmpty(row[col.prop]) }">
              {{ display(col.field, row[col.prop]) }}
            </span>
          </template>
        </el-table-column>

        <el-table-column :label="$t('操作')" :width="actionWidth" fixed="right" align="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="openDetail(row)">{{ $t('详情') }}</el-button>
            <el-button v-if="resource.canEdit.value" link type="primary" @click.stop="openEdit(row)">{{ $t('编辑') }}</el-button>
            <el-button v-if="resource.canDelete.value" link type="danger" @click.stop="onDelete(row)">{{ $t('删除') }}</el-button>
          </template>
        </el-table-column>

        <template #empty>
          <div class="cube-empty">
            <el-empty :description="resource.error.value ? $t('加载失败，请重试') : emptyText" :image-size="88" />
            <el-button
              v-if="resource.canAdd.value && !resource.error.value"
              type="primary"
              :icon="Plus"
              @click="openCreate"
            >
              {{ $t('新增第一条') }}
            </el-button>
          </div>
        </template>
      </el-table>

      <div v-if="!resource.isTree.value" class="cube-pager">
        <el-pagination
          :current-page="resource.pageIndex.value"
          :page-size="resource.pageSize.value"
          :total="resource.total.value"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @current-change="resource.changePage"
          @size-change="resource.changeSize"
        />
      </div>
    </el-card>

    <!-- 新增 / 编辑：由元数据生成表单，实体页不需要自己的表单代码 -->
    <FormDialog
      v-model="formVisible"
      :resource="resource"
      :mode="formMode"
      :row="editingRow"
      :title="formTitle"
      :upload-path="uploadPath"
      @saved="reload"
    />

    <!-- 详情：只读；父表详情可在此扩展子表区域 -->
    <DetailDrawer
      v-model="detailVisible"
      :resource="resource"
      :row="detailRow"
      :title="`${pageTitle}详情`"
      :lookups="lookups"
      :can-edit="resource.canEdit.value"
      @edit="onEditFromDetail"
    />

    <!-- C-12 图表抽屉 -->
    <ChartPanel v-model="chartVisible" :rows="tableData" :columns="displayColumns" />

    <!-- C-07 导入结果：成功/失败行数 + 逐行错误（后端返回时才有） -->
    <el-dialog v-model="importResultVisible" :title="$t('导入结果')" width="560px" align-center>
      <el-alert
        :type="importResult.failed > 0 ? 'warning' : 'success'"
        :title="importResult.message"
        :closable="false"
        show-icon
      />
      <div v-if="importResult.errors.length" class="import-errors">
        <div class="import-errors__head">{{ $t('失败明细（{p1}条）', { p1: importResult.errors.length }) }}</div>
        <el-scrollbar max-height="240px">
          <div v-for="(err, i) in importResult.errors" :key="i" class="import-errors__line">
            {{ err }}
          </div>
        </el-scrollbar>
      </div>
      <template #footer>
        <el-button type="primary" @click="importResultVisible = false">{{ $t('知道了') }}</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { t } from '@/locales';
import { ElMessage, ElMessageBox } from 'element-plus';
import { ArrowDown, Delete, DeleteFilled, Download, Plus, Rank, Refresh, RefreshLeft, Search, Setting, TrendCharts, Upload } from '@element-plus/icons-vue';
import FieldControl from './FieldControl.vue';
import FormDialog from './FormDialog.vue';
import DetailDrawer from './DetailDrawer.vue';
import ChartPanel from './ChartPanel.vue';
import {
  clearTable,
  deleteAllByQuery,
  downloadExport,
  EXPORT_FORMATS,
  importEntityFile,
  type ExportFormat,
  type ImportOutcome,
} from '@/api/entityTransfer';
import { serverUrl } from '@/api/http';
import { useEntityResource } from '@/api/useEntityResource';
import {
  buildColumns,
  buildFormItems,
  isMultiValue,
  isUnsetValue,
  labelOf,
  multiLabels,
  toSearchParams,
  type DataField,
} from '@/api/fieldRender';

/**
 * 实体列表页基类（对应 MVC 的共享 List.cshtml）
 * 新实体页只需：
 *   <ListPage area="Admin" controller="User" title="用户管理" />
 * 列表列、表单、详情、树形、权限、分页全部由 GetPage 元数据推导。
 */
const props = withDefaults(
  defineProps<{
    area: string;
    controller: string;
    title?: string;
    description?: string;
    pageSize?: number;
    /** 虚拟映射字段 → 真实查询字段，如 { roleID: 'roleIds' } */
    searchParamMap?: Record<string, string>;
    /** 上传接口完整路径，默认 `${base}/UploadFile` */
    uploadPath?: string;
  }>(),
  { title: '', description: '', pageSize: 20, searchParamMap: () => ({}), uploadPath: '' },
);

const SEARCH_VISIBLE = 2;

const resource = useEntityResource({
  area: () => props.area,
  controller: () => props.controller,
  pageSize: props.pageSize,
});

const pageTitle = computed(() => props.title || props.controller);
const lookups = computed(() => resource.lookups.value);
const columns = computed(() => buildColumns(resource.listFields.value));

/* ----- C-04 列设置：显隐/顺序/恢复默认；localStorage 按 area/controller 持久化 ----- */
const COLS_KEY = `cube-cols:${props.area}/${props.controller}`;
interface ColStateItem {
  prop: string;
  label: string;
  visible: boolean;
}
const colState = reactive<{ list: ColStateItem[] }>({ list: [] });
const colDragIndex = ref(-1);
/** 是否存在用户自定义（无自定义时不落任何状态，跟随元数据） */
const colCustomized = ref(false);

watch(
  columns,
  (cols) => {
    const saved = colCustomized.value ? readColPrefs() : null;
    if (saved) {
      // 元数据字段优先按保存顺序排；新增字段追加到尾部（默认可见）
      const ordered: ColStateItem[] = [];
      for (const p of saved.order) {
        const hit = cols.find((c) => c.prop === p);
        if (hit) ordered.push({ prop: hit.prop, label: hit.label, visible: !saved.hidden.includes(hit.prop) });
      }
      for (const c of cols) {
        if (!ordered.some((o) => o.prop === c.prop)) ordered.push({ prop: c.prop, label: c.label, visible: true });
      }
      colState.list = ordered;
    } else {
      colState.list = cols.map((c) => ({ prop: c.prop, label: c.label, visible: true }));
    }
  },
  { immediate: true },
);

function readColPrefs(): { order: string[]; hidden: string[] } | null {
  try {
    const raw = localStorage.getItem(COLS_KEY);
    return raw ? (JSON.parse(raw) as { order: string[]; hidden: string[] }) : null;
  } catch {
    return null;
  }
}

watch(
  () => colState.list.map((c) => `${c.prop}:${c.visible ? 1 : 0}`).join(','),
  () => {
    if (!colCustomized.value) return;
    const prefs = {
      order: colState.list.map((c) => c.prop),
      hidden: colState.list.filter((c) => !c.visible).map((c) => c.prop),
    };
    try {
      localStorage.setItem(COLS_KEY, JSON.stringify(prefs));
    } catch {
      /* 存储满/隐私模式：列设置退化为会话级，不阻断 */
    }
  },
);

/** 实际渲染列 = 用户显隐/排序后的列（回指完整列定义，保留 width/control/field 等元数据） */
const displayColumns = computed(() =>
  colState.list
    .filter((c) => c.visible)
    .map((c) => columns.value.find((col) => col.prop === c.prop))
    .filter((c): c is (typeof columns.value)[number] => !!c),
);

function moveCol(index: number, delta: number) {
  const target = index + delta;
  if (target < 0 || target >= colState.list.length) return;
  const list = colState.list;
  [list[index], list[target]] = [list[target], list[index]];
  colCustomized.value = true;
}

function onColDrop(targetIndex: number) {
  const from = colDragIndex.value;
  colDragIndex.value = -1;
  if (from < 0 || from === targetIndex) return;
  const list = colState.list;
  const [moved] = list.splice(from, 1);
  list.splice(from < targetIndex ? targetIndex - 1 : targetIndex, 0, moved);
  colCustomized.value = true;
}

function resetColState() {
  colCustomized.value = false;
  try {
    localStorage.removeItem(COLS_KEY);
  } catch {
    /* ignore */
  }
  colState.list = columns.value.map((c) => ({ prop: c.prop, label: c.label, visible: true }));
}

/* ----- C-11 统计行：resource.stat（后端 GetPage 附带）按列渲染；主键列「总计」 ----- */
function summaryMethod(param: { columns: Array<{ property?: string; label?: string }> }): string[] {
  const stat = (resource.stat.value ?? {}) as Record<string, unknown>;
  return param.columns.map((col, i) => {
    if (i === 0) return '总计';
    if (!col.property) return '';
    const v = stat[col.property];
    if (v === undefined || v === null || v === '') return '';
    return String(v);
  });
}

/* ----- C-09 清空表：Develop 动作；仅开发模式；输入 CLEAR 口令确认 ----- */
const isDev = import.meta.env.DEV;
const clearing = ref(false);
async function onClearTable() {
  try {
    const { value } = await ElMessageBox.prompt(
      '将清空整张表（不受当前筛选影响），删除后不可恢复。输入 CLEAR 以确认。',
      '清空表确认',
      { type: 'error', confirmButtonText: '清空', cancelButtonText: '取消', inputPlaceholder: 'CLEAR' },
    );
    if (value !== 'CLEAR') {
      ElMessage.warning(t('口令不匹配，已取消。'));
      return;
    }
  } catch {
    return; // 用户取消
  }
  clearing.value = true;
  try {
    const result = await clearTable(resource.area.value, resource.controller.value, 'CLEAR');
    ElMessage.success(result.message || '已清空');
    reload();
  } catch (e: any) {
    const msg = e?.message || '清空失败';
    // 403/404：后端未开 DEBUG 编译或权限不足——显式转述而不是笼统报错
    if (/403|权限/.test(msg)) ElMessage.error(t('清空表被拒绝（403）：该动作仅开发模式下的系统管理员可用。'));
    else if (/404|405/.test(msg)) ElMessage.warning(`清空端点不存在：/${resource.area.value}/${resource.controller.value}/Clear。生产编译默认关闭，属正常。`);
    else ElMessage.error(msg);
  } finally {
    clearing.value = false;
  }
}

/* ----- C-12 图表抽屉 ----- */
const chartVisible = ref(false);
const searchItems = computed(() =>
  buildFormItems(resource.searchFields.value, {
    mode: 'search',
    onlyEditable: false,
    // 不传 lookups 时，搜索栏的 CategoryID 会渲成空下拉（表单有、搜索没有）
    lookups: resource.lookups.value,
  }),
);

const keyword = ref('');
const searchModel = reactive<Record<string, any>>({});
const searchExpanded = ref(false);
const visibleSearchItems = computed(() =>
  searchExpanded.value ? searchItems.value : searchItems.value.slice(0, SEARCH_VISIBLE),
);

const rowKey = 'id';
const treeProps = { children: 'children', hasChildren: 'hasChildren' };
const tableData = computed(() => (resource.isTree.value ? resource.treeRows.value : resource.rows.value));

const actionWidth = computed(() => {
  const n = 1 + (resource.canEdit.value ? 1 : 0) + (resource.canDelete.value ? 1 : 0);
  return n * 56 + 24;
});

const emptyText = computed(() => (keyword.value ? '没有匹配的记录，试试换个关键词' : '暂无数据，可先新增一条'));

/* ------------------------------ 搜索 ------------------------------ */

function onSearch() {
  const params = toSearchParams(resource.searchFields.value, searchModel, props.searchParamMap);
  if (keyword.value.trim()) params.Q = keyword.value.trim();
  resource.applySearch(params);
}

function onReset() {
  keyword.value = '';
  for (const key of Object.keys(searchModel)) delete searchModel[key];
  resource.resetSearch();
}

/* ------------------------------ 排序 / 翻页 ------------------------------ */

function onSortChange(data: { prop: string | null; order: 'ascending' | 'descending' | null }) {
  resource.changeSort(data.prop ?? '', data.order);
}

function reload() {
  resource.refresh().catch((e: any) => ElMessage.error(e?.message || '加载失败'));
}

/* ------------------------------ 表单 / 详情 ------------------------------ */

const formVisible = ref(false);
const formMode = ref<'create' | 'edit'>('create');
const editingRow = ref<Record<string, any> | null>(null);

const formTitle = computed(() => `${formMode.value === 'create' ? '新增' : '编辑'}${pageTitle.value}`);

const uploadPath = computed(() => props.uploadPath || `${resource.base.value}/UploadFile`);

function openCreate() {
  formMode.value = 'create';
  editingRow.value = null;
  formVisible.value = true;
}

function openEdit(row: Record<string, any>) {
  formMode.value = 'edit';
  editingRow.value = { ...row };
  formVisible.value = true;
}

const detailVisible = ref(false);
const detailRow = ref<Record<string, any> | null>(null);

function openDetail(row: Record<string, any>) {
  if (resource.setting.value.enableSelect === false) return;
  detailRow.value = { ...row };
  detailVisible.value = true;
}

function onRowDblclick(row: Record<string, any>) {
  if (resource.setting.value.enableTableDoubleClick === false) return;
  openDetail(row);
}

function onEditFromDetail(row: Record<string, any>) {
  detailVisible.value = false;
  openEdit(row);
}

/* ------------------------------ 删除 / 导出 ------------------------------ */

async function onDelete(row: Record<string, any>) {
  try {
    await ElMessageBox.confirm(
      `确定删除这条记录吗？删除后不可恢复。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
    );
  } catch {
    return; // 用户取消
  }
  try {
    await resource.remove(row.id);
    ElMessage.success(t('已删除'));
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message || '删除失败');
  }
}

const exporting = ref(false);
async function onExportAs(format: ExportFormat) {
  exporting.value = true;
  try {
    const result = await downloadExport(resource.area.value, resource.controller.value, format, currentQueryParams());
    ElMessage.success(result.message);
  } catch (e: any) {
    ElMessage.error(e?.message || '导出失败');
  } finally {
    exporting.value = false;
  }
}

/* ------------------------------ 导入 / 批量删除 ------------------------------ */

/**
 * 当前**已生效**的查询条件（点「查询」写入的那份）+ 关键词。
 * 导出 / 导入后刷新 / 删除全部共用：必须与屏幕上看到的数据一致，
 * 不能取搜索框草稿——用户改了条件没点查询时，草稿与列表是两份数据。
 */
function currentQueryParams(): Record<string, unknown> {
  return { ...resource.activeParams.value, ...(keyword.value.trim() ? { Q: keyword.value.trim() } : {}) };
}

const hasQueryCondition = computed(() => {
  const p = currentQueryParams();
  return Object.keys(p).some((k) => {
    const v = p[k];
    return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
  });
});

/* ----- C-07 导入 ----- */

const importInputRef = ref<HTMLInputElement>();
const importing = ref(false);
const importResultVisible = ref(false);
const importResult = reactive<ImportOutcome>({ success: 0, failed: 0, message: '', errors: [] });

function triggerImport() {
  importInputRef.value?.click();
}

async function onImportFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  // 同名文件连续导入时 change 不触发，必须清空 value
  input.value = '';
  if (!file) return;
  importing.value = true;
  try {
    const outcome = await importEntityFile(resource.area.value, resource.controller.value, file);
    Object.assign(importResult, outcome);
    importResultVisible.value = true;
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message || '导入失败');
  } finally {
    importing.value = false;
  }
}

/* ----- C-08 批量删除 / 删除全部 ----- */

const tableRef = ref();
const selectedRows = ref<Record<string, any>[]>([]);
const canBatch = computed(() => !resource.isTree.value && resource.canDelete.value && !resource.error.value);
const batchDeleting = ref(false);
const deletingAll = ref(false);

function onSelectionChange(rows: Record<string, any>[]) {
  selectedRows.value = rows;
}

function clearSelection() {
  tableRef.value?.clearSelection();
  selectedRows.value = [];
}

async function onDeleteSelected() {
  const ids = selectedRows.value.map((r) => r.id).filter((id) => id !== undefined && id !== null);
  if (!ids.length) {
    ElMessage.warning(t('请先勾选要删除的记录'));
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定删除选中的 ${ids.length} 条记录吗？删除后不可恢复。`,
      '批量删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
    );
  } catch {
    return;
  }
  batchDeleting.value = true;
  try {
    await resource.removeMany(ids);
    ElMessage.success(`已删除 ${ids.length} 条`);
    clearSelection();
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message || '批量删除失败');
  } finally {
    batchDeleting.value = false;
  }
}

async function onDeleteAll() {
  const params = currentQueryParams();
  if (!hasQueryCondition.value) {
    // 双保险：按钮已禁用，防止编程式调用绕过
    ElMessage.warning(t('无查询条件时禁止「删除全部」——请先设置筛选条件'));
    return;
  }
  try {
    await ElMessageBox.confirm(
      `确定删除当前查询条件命中的全部记录吗？条件：${describeConditions(params)}。删除后不可恢复。`,
      '删除全部确认',
      { type: 'warning', confirmButtonText: '全部删除', cancelButtonText: '取消', confirmButtonClass: 'el-button--danger' },
    );
  } catch {
    return;
  }
  deletingAll.value = true;
  try {
    const result = await deleteAllByQuery(resource.area.value, resource.controller.value, params);
    ElMessage.success(result.message);
    clearSelection();
    reload();
  } catch (e: any) {
    ElMessage.error(e?.message || '删除失败');
  } finally {
    deletingAll.value = false;
  }
}

/** 把查询参数翻译成人话（确认框里展示，避免用户盲删） */
function describeConditions(params: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (['pageIndex', 'pageSize', 'sort', 'desc'].includes(k)) continue;
    const label = searchItems.value.find((it) => it.prop === k)?.label ?? k;
    parts.push(`${label}=${Array.isArray(v) ? v.join(',') : String(v)}`);
  }
  return parts.length ? parts.join('、') : '（无）';
}

/* ------------------------------ 展示辅助 ------------------------------ */

function isMulti(f: DataField) {
  return isMultiValue(f);
}

function isEmpty(v: unknown) {
  return isUnsetValue(v);
}

function display(f: DataField, v: unknown) {
  if (isEmpty(v)) return '—';
  return labelOf(f, v, lookups.value);
}

onMounted(() => resource.init());

defineExpose({ resource, reload, openCreate, openEdit });
</script>

<style scoped>
.cube-table-alert {
  margin-bottom: 12px;
}

.cube-batch__count {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.import-errors {
  margin-top: 12px;
}

.import-errors__head {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 500;
}

.import-errors__line {
  padding: 4px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-color-danger);
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.import-errors__line + .import-errors__line {
  margin-top: 4px;
}

/* C-04 列设置弹层 */
.cube-colset__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 500;
}
.cube-colset__row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
  cursor: grab;
}
.cube-colset__row:active {
  cursor: grabbing;
}
.cube-colset__row :deep(.el-checkbox) {
  flex: 1;
  margin-right: 0;
}
.cube-colset__drag {
  color: var(--el-text-color-placeholder);
}
.cube-colset__ops {
  flex: none;
}
</style>
