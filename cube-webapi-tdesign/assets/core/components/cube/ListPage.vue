<template>
  <div class="cube-list-page">
    <!-- 加载失败显式提示（避免静默空白，便于定位真实后端返回结构问题） -->
    <t-alert v-if="error" theme="error" :title="`${res.base} ${t('加载失败')}`" :message="error" class="err-bar" close />

    <!-- 导航栏（内联，对应魔方 MVC 的 _List_Navbar.cshtml）：实体标题，setting.enableNavbar 控制 -->
    <div v-if="setting.enableNavbar !== false" class="cube-list-navbar">
      <div class="nb-left">
        <!-- 标题只留实体 description（后端菜单 displayName）；原先并排的
             `<t-tag>{{ area }} / {{ controller }}</t-tag>` 已移除——它与标题同文本重复一份，
             且把 `Admin / Lov` 这类内部路径暴露给用户（面包屑已表达区域层级，无需再来一份）。 -->
        <span class="nb-title">{{ title }}</span>
      </div>
      <!-- ▼ 覆盖点 L2（对标 MVC 分部视图覆盖，见 references/page-composition.md）：导航栏右侧扩展 -->
      <slot name="navbar-extra" />
    </div>

    <!-- 搜索栏（内联，对应魔方 MVC 的 _List_Search.cshtml）：GetPage.search 驱动 + 默认自带的关键词（Q）框。
         注意：@submit 勿加 .prevent！TDesign t-form 内部已 e.preventDefault()（form.mjs _onSubmit），
         onSubmit 回调参数是 { validateResult, firstError, e } 对象（无 preventDefault 方法），
         .prevent 会让 Vue withModifiers 先调 e.preventDefault() 导致 TypeError。 -->
    <t-form
      ref="searchFormRef"
      v-if="showSearch"
      layout="inline"
      :data="searchModel"
      :rules="searchRules"
      class="cube-search-bar"
      @submit="onSearchSubmit"
    >
      <!-- 关键词（Q）：NewLife.Cube 全局模糊搜索，**默认自带**（setting.enableKey 控制）。
           实测 ?Q=行政部 生效；字符串字段精确参数不生效，统一走 Q 关键词。
           ⚠️ t-input 的 @enter 回调签名是 (value: InputValue, context: { e: KeyboardEvent })，与
           t-form 的 @submit (ctx: SubmitContext) 完全不同，**不可共用同一个 handler**（会 TS2322）。
           故单独走 onSearchEnter：先调 t-form 内置 validate()，通过再查询（等价于点了「查询」）。 -->
      <t-form-item v-if="setting.enableKey !== false" :label="$t('关键词')" name="Q">
        <t-input v-model="searchKeyword" clearable :placeholder="$t('关键词')" style="width: 180px" @enter="onSearchEnter" />
      </t-form-item>
      <template v-for="item in searchItems" :key="item.name">
        <t-form-item :label="item.label" :name="item.name">
          <t-select v-if="item.control === 'select'" v-model="searchModel[item.name]" :options="item.options" clearable style="width: 180px" />
          <!-- 多值外键（xxxIDs / 映射自 RoleIds）：多选下拉 -->
          <t-select v-else-if="item.control === 'multi-select'" v-model="searchModel[item.name]" :options="item.options" multiple clearable style="width: 220px" />
          <!-- 布尔（typeName=Boolean）：开关。v-model 初始 undefined（useVModel 原样透传），
               未操作不发参数；开=true / 关=false 才筛选；「重置」清空恢复不筛选 -->
          <t-switch v-else-if="item.control === 'switch'" v-model="searchModel[item.name]" style="margin-top: 6px" />
          <t-tree-select v-else-if="item.control === 'tree-select'" v-model="searchModel[item.name]" :data="item.treeOptions" clearable style="width: 180px" />
          <t-date-picker v-else-if="item.control === 'datetime' || item.control === 'date'" v-model="searchModel[item.name]" clearable style="width: 180px" />
          <!-- 日期范围（itemType=daterange / 搜索栏 DateTime 字段）：提交 dtStart/dtEnd（后端 Search 按 MasterTime 过滤） -->
          <t-date-range-picker v-else-if="item.control === 'daterange'" v-model="searchModel[item.name]" clearable style="width: 280px" />
          <t-date-range-picker v-else-if="item.control === 'datetimerange'" v-model="searchModel[item.name]" enable-time-picker clearable style="width: 320px" />
          <t-input-number v-else-if="item.control === 'number'" v-model="searchModel[item.name]" clearable style="width: 160px" />
          <!-- 邮箱（itemType=mail）：TDesign 无 type="email"（TdInputProps.type 联合里没有 email），
               格式校验由内置 `{ type:'email' }` 规则承担（铁律 R2），故此处用 type="text" -->
          <t-input v-else-if="item.control === 'email'" v-model="searchModel[item.name]" type="text" clearable :placeholder="$t('邮箱')" style="width: 180px" />
          <!-- 手机号（itemType=mobile）：tel 输入 + 格式校验 -->
          <t-input v-else-if="item.control === 'tel'" v-model="searchModel[item.name]" type="tel" clearable :placeholder="$t('手机号')" style="width: 180px" />
          <!-- 其余（html/textarea/image/input）搜索场景统一文本输入 -->
          <t-input v-else v-model="searchModel[item.name]" clearable style="width: 180px" />
        </t-form-item>
      </template>
      <!-- ▼ 覆盖点 L2：搜索栏扩展项（对标 MVC 分部视图覆盖，GetPage.search 表达不了的自定义搜索项） -->
      <slot name="search-extra" :model="searchModel" />
      <t-form-item>
        <t-space>
          <t-button theme="primary" type="submit">{{ $t('查询') }}</t-button>
          <t-button theme="default" @click="onSearchReset">{{ $t('重置') }}</t-button>
        </t-space>
      </t-form-item>
    </t-form>

    <!-- 工具栏（内联，对应魔方 MVC 的 _List_Toolbar.cshtml）：新增 / 导入 / 导出 / 删除全部 / 批量删除，
         setting.enableToolbar 控制整体显隐；各按钮再按 enableAdd / isReadOnly / enableExport 等收窄 -->
    <t-space v-if="toolbarVisible" class="cube-list-toolbar">
      <t-button v-if="canAdd" theme="primary" @click="onAdd">
        <template #icon><t-icon name="add" /></template>{{ $t('新增') }}
      </t-button>
      <!-- 导入：一个入口吃掉 4 种格式（识别交给后端，前端只传原文件；见 api/entityTransfer.ts） -->
      <t-button v-if="canImport" theme="default" variant="outline" :loading="importing" @click="onPickImport">
        <template #icon><t-icon name="upload" /></template>{{ $t('导入') }}
      </t-button>
      <input
        ref="importInput"
        type="file"
        class="hidden-input"
        accept=".xlsx,.xls,.csv,.json,.xml,.zip"
        @change="onImportChange"
      />
      <!-- 导出：5 格式下拉。失败给显式提示（端点缺失时提示改 TRANSFER_ENDPOINTS），不静默 -->
      <t-dropdown v-if="canExport" :options="exportOptions" trigger="click" @click="onExportPick">
        <t-button theme="default" variant="outline" :loading="exporting">
          <template #icon><t-icon name="download" /></template>{{ $t('导出') }}
        </t-button>
      </t-dropdown>
      <t-button v-if="canDelete && selectedKeys.length" theme="danger" @click="onBatchDelete">{{ $t('批量删除（{p1}）', { p1: selectedKeys.length }) }}</t-button>
      <!-- 删除全部：删「当前查询条件匹配的行」，无条件时禁用（清空整表属开发模式动作 C-09） -->
      <t-tooltip :content="hasAppliedQuery ? $t('删除当前查询条件匹配的全部记录') : $t('请先设置筛选条件')">
        <t-button
          v-if="canDeleteAll"
          theme="danger"
          variant="outline"
          :disabled="!hasAppliedQuery"
          :loading="deletingAll"
          @click="onDeleteAll"
        >
          {{ $t('删除全部') }}
        </t-button>
      </t-tooltip>
      <!-- 图表（C-12）：当前页数据做分类聚合，抽屉内可切柱状/折线/饼图 -->
      <t-button v-if="canChart" theme="default" variant="outline" @click="chartVisible = true">
        <template #icon><t-icon name="chart-bar" /></template>{{ $t('图表') }}
      </t-button>
      <!-- 清空表（C-09）：仅开发模式出现；三重防护（DEV 编译剔除 + 输入 CLEAR + 端点鉴权） -->
      <t-button v-if="canClearTable" theme="danger" variant="text" :loading="clearing" @click="onClearTable">
        <template #icon><t-icon name="delete" /></template>{{ $t('清空表') }}
      </t-button>
      <!-- 列设置（C-04）：显隐 + 顺序 + 恢复默认，按 area/controller 落 localStorage -->
      <t-popup v-if="setting.enableColumnSetting !== false" trigger="click" placement="bottom-right">
        <t-button theme="default" variant="outline" shape="square">
          <t-icon name="setting" />
        </t-button>
        <template #content>
          <div class="col-setting">
            <div class="col-setting-head">
              <b>{{ $t('列设置') }}</b>
              <t-link theme="primary" @click="resetColumns">{{ $t('恢复默认') }}</t-link>
            </div>
            <div class="col-setting-list">
              <label v-for="c in allColumns" :key="String(c.colKey)" class="col-setting-item">
                <t-checkbox
                  :checked="!hiddenCols.includes(String(c.colKey))"
                  :disabled="c.colKey === 'operation'"
                  @change="(v: boolean) => toggleColumn(c.colKey, v)"
                />
                <span>{{ c.title || c.colKey }}</span>
              </label>
            </div>
          </div>
        </template>
      </t-popup>
      <!-- ▼ 覆盖点 L2：工具栏扩展按钮（对标 MVC 分部视图覆盖，用 res.loadData() 刷新） -->
      <slot name="toolbar-extra" :selected="selectedKeys" :reload="res.loadData" />
    </t-space>

    <!-- 普通表格（setting.enableSelect=true 显示选择列；enableTableDoubleClick=true 双击行打开详情） -->
    <t-table
      v-if="!isTree"
      :row-key="pkKey"
      table-layout="fixed"
      :data="rows"
      :columns="columns"
      :loading="loading"
      :pagination="pagination"
      :selected-keys="showSelect ? selectedKeys : undefined"
      @select-change="onSelectChange"
      @page-change="onPageChange"
      @sort-change="onSortChange"
      @row-dblclick="enableTableDoubleClick ? (ctx: any) => onDetail(ctx?.row) : undefined"
    >
      <template #operation="{ row }">
        <t-space>
          <t-link v-if="canDetail" theme="default" @click="onDetail(row)">{{ $t('详情') }}</t-link>
          <t-link v-if="canEdit" theme="primary" @click="onEdit(row)">{{ $t('编辑') }}</t-link>
          <t-link v-if="canDelete" theme="danger" @click="onDelete(row)">{{ $t('删除') }}</t-link>
          <slot name="row-actions" :row="row" />
          <!-- 内置功能：声明式额外行操作（吊销令牌 / 强制下线 / 立即执行 / 值集配置），
               配置见 src/entityActions.ts；未配置的实体零渲染、零请求。 -->
          <EntityActions
            v-if="enableEntityActions !== false"
            :area="area"
            :controller="controller"
            :row="row"
            :setting="setting"
            :reload="reloadAfterMutation"
          />
        </t-space>
      </template>
    </t-table>

    <!-- 树形表格（list 含 ParentID 时自动切换）：
         TDesign 文档明确「树形结构的表格请使用 EnhancedTable，Table/PrimaryTable/BaseTable 不支持树形结构」。
         注意：EnhancedTable 以 `props.tree` 为**非空对象**判定树形（enhanced-table.mjs: isTreeData = !props.tree || !Object.keys(props.tree).length），
         故**只传 `:tree` 对象、不要同时写静态 `tree` 布尔**（避免 prop 合并歧义）。 -->
    <t-enhanced-table
      v-else
      :row-key="pkKey"
      table-layout="fixed"
      :data="treeData"
      :columns="columns"
      :loading="loading"
      :tree="{ childrenKey: 'children', defaultExpandAll: true, treeNodeColumnIndex: 0 }"
      :selected-keys="showSelect ? selectedKeys : undefined"
      @select-change="onSelectChange"
      @sort-change="onSortChange"
      @row-dblclick="enableTableDoubleClick ? (ctx: any) => onDetail(ctx?.row) : undefined"
    >
      <template #operation="{ row }">
        <t-space>
          <t-link v-if="canDetail" theme="default" @click="onDetail(row)">{{ $t('详情') }}</t-link>
          <t-link v-if="canEdit" theme="primary" @click="onEdit(row)">{{ $t('编辑') }}</t-link>
          <t-link v-if="canDelete" theme="danger" @click="onDelete(row)">{{ $t('删除') }}</t-link>
          <slot name="row-actions" :row="row" />
          <!-- 内置功能：声明式额外行操作（吊销令牌 / 强制下线 / 立即执行 / 值集配置），
               配置见 src/entityActions.ts；未配置的实体零渲染、零请求。 -->
          <EntityActions
            v-if="enableEntityActions !== false"
            :area="area"
            :controller="controller"
            :row="row"
            :setting="setting"
            :reload="reloadAfterMutation"
          />
        </t-space>
      </template>
    </t-enhanced-table>

    <!-- 底部（内联，对应魔方 MVC 的 _List_Footer.cshtml）：统计行 + 记录数，setting.enableFooter 控制 -->
    <div v-if="footerVisible" class="cube-list-footer">
      <span v-if="pagination.total != null">{{ $t('共{p1}条', { p1: pagination.total }) }}</span>
      <span v-if="statText">{{ statText }}</span>
      <!-- ▼ 覆盖点 L2：底部扩展（对标 MVC 分部视图覆盖，统计补充说明 / 合计行） -->
      <slot name="footer-extra" />
    </div>

    <!-- 新增/编辑弹窗 -->
    <FormDialog
      v-if="dialogVisible"
      :area="area"
      :controller="controller"
      :schema="schema"
      :edit-id="editId"
      :row="editingRow"
      :lookups="effectiveLookups"
      :upload-url="uploadUrl"
      :lov-options="lovOptions"
      :lov-list-config="lovListConfig"
      @saved="onSaved"
      @close="dialogVisible = false"
    />

    <!-- 详情抽屉 -->
    <DetailDrawer
      v-if="detailVisible"
      :area="area"
      :controller="controller"
      :schema="schema"
      :id="detailId"
      :row="detailRow"
      :visible="detailVisible"
      :lookups="effectiveLookups"
      :lov-options="lovOptions"
      @close="detailVisible = false"
    />
    <!-- 图表抽屉（C-12）：数据取当前已加载行，所见即所图 -->
    <ChartPanel v-model:visible="chartVisible" :rows="res.rows.value" :columns="columns" />
  </div>
</template>

<script setup lang="ts">
import { t } from '@/locales';
import { computed, onMounted, reactive, ref, watch } from 'vue';
import {
  applyColumnWidths,
  buildColumns,
  buildFormItems,
  buildFormRules,
  buildTree,
  formItemName,
  RESERVED_PARAMS,
  selectFormControl,
  selectListComponent,
} from '../../api/fieldRender';
import { camel, getRowKey, useEntityResource } from '../../api/useEntityResource';
import { DialogPlugin, MessagePlugin } from 'tdesign-vue-next';
import {
  EXPORT_FORMATS,
  clearTable,
  deleteAllByQuery,
  downloadExport,
  exportCsvLocally,
  importEntityFile,
  type ExportFormat,
} from '../../api/entityTransfer';
// TDesign 官方类型从包根导入（铁律 R5）：t-form 的 @submit 回调是 SubmitContext，
// 不是自定义的 `{ validateResult?, firstError? }`。
import type { SubmitContext } from 'tdesign-vue-next';
import { useLookups, type LookupOverrides } from '../../api/useLookups';
import { useLov } from '../../api/useLov';
import FormDialog from './FormDialog.vue';
import DetailDrawer from './DetailDrawer.vue';
import ChartPanel from './ChartPanel.vue';
import EntityActions from './EntityActions.vue';
import { actionsOf } from '../../entityActions';
// 列表页四段结构（对标魔方 MVC 的 List.cshtml 分部视图）：
// Navbar（标题/路径）、SearchBar（查询条件）、Toolbar（新增/批量删除）、Footer（统计/记录数）
// —— 四段已按「公共组件层只保留被多处复用的组件」原则内联进本文件（见对应 script 分区）。

const props = defineProps<{
  area: string;
  controller: string;
  title?: string;
  /**
   * 外键关联源字典（宿主应用可直接注入，优先级最高）：{ Category: { "1": "类别A" } }。
   * 若未提供，ListPage 会按约定式 useLookups 自动拉取（见 useLookups.ts）。
   */
  lookups?: Record<string, Record<string, string>>;
  /** 关联源覆盖配置：自定义某基名对应的 area/controller/idField/nameField */
  lookupOverrides?: LookupOverrides;
  /**
   * 图像字段（itemType=image）上传端点；默认取 VITE_UPLOAD_URL，兜底 `/{area}/{controller}/UploadFile`
   * （NewLife.Cube 官方契约：POST form-data，字段名 file，返回信封 data.url；/api 前缀由 http 实例 baseURL 承载，勿重复）。
   */
  uploadUrl?: string;
  /**
   * 搜索参数名映射：{ 搜索项键 : 后端真实参数名 }（键由 `formItemName` 生成——映射字段用原始字段名，
   * 如 RoleName → roleID）。由本页 `buildSearchParams` 在拼装查询参数时应用。 */
  searchParamMap?: Record<string, string>;
  /**
   * 列表是否显示主键列（编号）。默认 true。
   * 注意：`GetPage.setting.enableKey` 的魔方语义是**关键字（Q）搜索框**，不是主键列，两者勿混用。
   */
  showIdColumn?: boolean;
  /**
   * 是否渲染「额外行操作」（src/entityActions.ts 声明的动作）。默认 true。
   * 设 false 可让本页退回纯元数据驱动（如只读报表页不想出现任何动作按钮）。
   */
  enableEntityActions?: boolean;
}>();

const res = useEntityResource(props.area, props.controller);
const schema = computed(() => res.schema.value);
/**
 * 主键名（**后端原始名**，取自元数据 `entity.primaryKey`，如 `ID` / `EmpId` / `CampusId`）。
 * ★ 不可写死 `ID`：本框架支持业务主键（`Employee.EmpId`、`Campus.CampusId`、
 *   `PunchDedup.DedupHash`），带 `sort=ID` 会让后端返业务码 500
 *   「实体类[X]不包含排序字段[ID]」，前端只显示「暂无数据」，看起来像"没数据"而非"排序参数错"。
 * 须在首个 getRowKey 调用（watch immediate）之前声明，否则命中 const 的 TDZ。
 */
const pkName = computed(() => res.schema.value?.primaryKey || 'ID');
/** 主键的行内键名（行已归一为 camelCase，故 EmpId → empId），供 row-key 与 getRowKey 使用 */
const pkKey = computed(() => camel(pkName.value));

// 外键关联源字典：优先用宿主注入的 props.lookups，否则按约定式自动拉取（useLookups）
// ★ 第 3 参传当前控制器名：供 useLookups 解析**自引用外键**（树形 ParentID → 本实体自身）
const { lookups: autoLookups, load: loadLookups } = useLookups(
  props.area,
  props.lookupOverrides,
  props.controller,
);
// LovController 值集（枚举/列表型）：schema 字段的 lovCode 命中的权威值集，退化为约定式兜底
const { lovOptions, lovListConfig, load: loadLov } = useLov();
const effectiveLookups = computed(() => ({ ...autoLookups.value, ...(props.lookups ?? {}) }));
// 树形实体自构建的父子名称字典（id→name），键为 "Parent"（大小写不敏感，labelOf 内部兜底），
// 用于树表 ParentID 列回显父级名称（而非原始 ID 数值）
const selfLookups = ref<Record<string, Record<string, string>>>({});
// 列回显实际使用的字典：宿主注入 + 自动拉取 + 树形自构建
const columnLookups = computed(() => ({ ...effectiveLookups.value, ...selfLookups.value }));

// 顶层计算属性（避免模板里访问嵌套 ref）
const rows = computed(() => res.rows.value);
const error = computed(() => res.error.value);
const loading = computed(() => res.loading.value);
const stat = computed(() => res.stat.value);
const allColumns = computed(() => {
  // 关键：列定义只依赖 schema（字段集合），与字典分批到达解耦 → 数组引用稳定，列宽只算一次不抖；
  // 字典通过 getLookups() 在单元格渲染时按需读取（响应式），映射名称随后到达只更新单元格、不重建列。
  // 主键列（编号）显隐由独立 prop `showIdColumn` 控制（默认显示），
  // 注意：setting.enableKey 的魔方语义是「关键字搜索框」，与主键列无关，勿混用。
  const cols = buildColumns(
    res.schema.value?.list ?? [],
    () => columnLookups.value,
    props.showIdColumn !== false,
    () => lovOptions.value,
  );
  // 列表末尾追加操作列（若未由后端字段提供）：钉在右侧。
  //
  // ★ 操作列用**固定 px**，数据列用百分比（见 applyColumnWidths 注释的实测结论）。
  //   宽度按实测按钮尺寸推算（Chromium 151，TDesign 默认 14px 字号、td padding 16px）：
  //     · 「详情 / 编辑 / 删除」各占 48px 文字 + 16px 间距
  //     · 实体动作（吊销令牌 / 强制下线）各占 80px 文字 + 16px 间距
  //   3 个内置按钮实测需 144 + 左右 padding 32 = 176px；
  //   5 个按钮（含 2 个实体动作）需 304 + 32 = 336px。
  //   故基准 176 起算，每个实体动作加 96px（80 文字 + 16 间距）。
  //
  //   这里给的是**理想宽度**，容器更宽时该列会被浏览器再放大（fixed 布局把余量给固定列），
  //   更窄时固定列优先拿满、压缩数据列 —— 两种情形都不会挤压按钮，也不会横向滚动。
  const opActions = props.enableEntityActions === false ? 0 : actionsOf(props.area, props.controller).length;
  const opWidth = 176 + opActions * 96;
  if (!cols.some((c) => c.colKey === 'operation')) {
    cols.push({ colKey: 'operation', title: '操作', fixed: 'right', width: opWidth });
  }  // 权重 → 宽度：流体列折成百分比、操作列保留 px；两者量纲一致，total 即理想总宽。
  // 为何不用 JS 量宽 + ResizeObserver：那会形成「测量→重算→列定义引用变化→表格重建→列宽抖动」
  // 的回路，正是本项目此前「列宽不断刷新」的根因；百分比交给 CSS 引擎，窗口缩放零成本重排。
  return applyColumnWidths(cols);
});

/* ---------- 列设置（C-04）：显隐 + 顺序 + 恢复默认，按实体落 localStorage ----------
 * 为什么不落后端：列偏好在魔方里已有用户级配置端点（GetPageConfig/SetPageConfig），
 * 但那是「页面级字段配置」，与「浏览器上的个人习惯」不是一回事；此处先做本地持久化，
 * 换设备不同步（可接受），换实体互不干扰（必须）。
 */
const COL_STORE_KEY = `cube_cols_v1:${props.area}/${props.controller}`;

interface ColSetting {
  hidden: string[];
  order: string[];
}

function loadColSetting(): ColSetting {
  try {
    const raw = localStorage.getItem(COL_STORE_KEY);
    if (!raw) return { hidden: [], order: [] };
    const v = JSON.parse(raw) as Partial<ColSetting>;
    return {
      hidden: Array.isArray(v.hidden) ? v.hidden.map(String) : [],
      order: Array.isArray(v.order) ? v.order.map(String) : [],
    };
  } catch {
    // 存储损坏/隐私模式：退化为「无个性化」，不影响列表可用
    return { hidden: [], order: [] };
  }
}

const initialColSetting = loadColSetting();
const hiddenCols = ref<string[]>(initialColSetting.hidden);
const orderCols = ref<string[]>(initialColSetting.order);

function saveColSetting() {
  try {
    localStorage.setItem(COL_STORE_KEY, JSON.stringify({ hidden: hiddenCols.value, order: orderCols.value }));
  } catch {
    /* 配额满：只在本次会话生效 */
  }
}

function toggleColumn(colKey: string, visible: boolean) {
  // 操作列不允许隐藏（否则行操作全部消失，用户会以为功能坏了）
  if (colKey === 'operation') return;
  hiddenCols.value = visible ? hiddenCols.value.filter((k) => k !== colKey) : [...hiddenCols.value, colKey];
  saveColSetting();
}

function resetColumns() {
  hiddenCols.value = [];
  orderCols.value = [];
  try {
    localStorage.removeItem(COL_STORE_KEY);
  } catch {
    /* ignore */
  }
}

/** 是否显示列设置入口：只读实体同样需要（它们恰恰列最多）。判据在模板里直接读 setting，
 *  避免在此处引用后面才声明的 setting（前向引用虽能跑，但 lint 会亮 no-use-before-define）。 */

/** 实际渲染的列 = 元数据默认列 → 应用保存的顺序 → 剔除隐藏列 */
const columns = computed(() => {
  const full = allColumns.value;
  const order = orderCols.value;
  let list = full;
  if (order.length) {
    const byKey = new Map(full.map((c) => [c.colKey as string, c]));
    const ordered = order.map((k) => byKey.get(k)).filter((c): c is (typeof full)[number] => !!c);
    const rest = full.filter((c) => !order.includes(String(c.colKey)));
    list = [...ordered, ...rest];
  }
  return list.filter((c) => c.colKey === 'operation' || !hiddenCols.value.includes(String(c.colKey)));
});
const treeData = computed(() => buildTree(res.rows.value));
const dialogVisible = ref(false);
const editId = ref<string | number | null>(null);
const detailVisible = ref(false);
const detailId = ref<string | number | null>(null);
// 当前操作的整行数据：详情/编辑优先复用，避免再请求不存在的单条详情接口
const editingRow = ref<any>(null);
const detailRow = ref<any>(null);
// init 幂等标志（同一挂载实例只加载一次）
let initialized = false;
// 详情为只读查看，非只读控制器下始终可看
const canDetail = computed(() => !readOnly.value);

// 列表组件选型（元数据驱动）：聚合全部字段组（list+addForm+editForm+detail+search）判定树形——
// ParentID 常不在 list 组（列表用 ParentName 映射列显示父级），只查 list 会漏判成平铺表。
const listComponent = computed(() =>
  selectListComponent([
    ...(res.schema.value?.list ?? []),
    ...(res.schema.value?.addForm ?? []),
    ...(res.schema.value?.editForm ?? []),
    ...(res.schema.value?.detail ?? []),
    ...(res.schema.value?.search ?? []),
  ]),
);
const isTree = computed(() => listComponent.value === 'tree');

// 树形实体：rows 变化（初始化 / 搜索 / 增删后）时重建 Parent(id→name) 字典，
// 供树表 ParentID 列回显父级名称（而非原始 ID）。非树形实体跳过，保持 selfLookups 为空。
// 变更守卫：仅当 Parent 字典内容真正变化才赋值，避免相同数据集重取时反复触发
// columnLookups → columns 重建（进而导致 TDesign 表格重渲染、列宽抖动）。
watch(
  () => res.rows.value,
  (rs) => {
    if (!isTree.value) return;
    const self: Record<string, string> = {};
    for (const r of rs) {
      const id = getRowKey(r, pkKey.value);
      const nm = r.name ?? r.Name;
      if (id != null && nm != null) self[String(id)] = nm;
    }
    const prev = selfLookups.value.Parent ?? {};
    const changed =
      Object.keys(self).length !== Object.keys(prev).length ||
      Object.keys(self).some((k) => self[k] !== prev[k]);
    if (changed) selfLookups.value = { Parent: self };
  },
  { immediate: true },
);

// 权限/能力：以 GetPage.setting 为准（真实后端暴露的开关），前端只做 UX 显隐
const setting = computed(() => (res.schema.value?.setting as Record<string, any>) ?? {});
const readOnly = computed(() => setting.value.isReadOnly === true);
const canAdd = computed(() => !readOnly.value && setting.value.enableAdd !== false);
const canEdit = computed(() => !readOnly.value);
const canDelete = computed(() => !readOnly.value);
// setting 派生开关（GetPage.setting 各属性应用）：
//  - enableSelect：显示选择列（复选框）+ 批量删除
//  - enableTableDoubleClick：双击行打开详情
//  - enableFooter：显示表格底部统计行（分页由分页器自身控制）
//  - orderByKey：仅表示后端「默认按主键排序」的意图；前端不再据此拼 sort 参数，
//    默认排序完全交给后端 Pager（各控制器可各自覆写，见 sortState 注释）
const showSelect = computed(() => setting.value.enableSelect !== false);
const enableTableDoubleClick = computed(() => setting.value.enableTableDoubleClick !== false);
const enableFooter = computed(() => setting.value.enableFooter !== false);

/**
 * 用户显式选择的排序（点击表头后才非 null；第三次点击取消 → 回到 null）。
 *
 * ★ 前端**不得**自行决定默认排序，必须完全交给后端 Pager。
 *   后端 `SearchData`（ReadOnlyEntityController2.cs:118）已有默认策略：
 *   `OrderByKey && Sort 空 && OrderBy 空` → 整型主键降序；且**各控制器可各自覆写**
 *   （LogController 用 `ID.Desc()`、AreaController 用 `ID.Asc()`、LovController 用 `OrderBy(LovCode)`）。
 *   前端一旦硬塞 `sort=`，就等于覆盖了控制器自己的排序策略，且两侧逻辑迟早分叉。
 *
 * ★ 排序状态必须跨加载路径保持：首屏/翻页/搜索/增删改重载若有一处不带或带不同参数，
 *   就会出现「首屏顺序不对、翻页后顺序变了、回第 1 页与首屏不同」——本次故障即此。
 */
const sortState = ref<{ sort: string; desc: boolean } | null>(null);
/** 统一下发给后端的排序参数：仅用户显式排序时才有值，否则 undefined（后端按自身策略排序） */
function effectiveSortParams(): Record<string, unknown> | undefined {
  return sortState.value ? { sort: sortState.value.sort, desc: sortState.value.desc } : undefined;
}
// 勾选行主键集合（选择列）
const selectedKeys = ref<(string | number)[]>([]);
function onSelectChange(value: Array<string | number>) {
  selectedKeys.value = value ?? [];
}

// 分页（对齐 TDesign pagination 结构）。
// 关键：必须是稳定引用（reactive 对象原地变更），不能每次返回新对象的 computed ——
// 否则 TDesign t-table 每次重渲染都收到“新的 pagination 值”，会引发分页器反复重渲染/抖动，
// 在部分场景下表现为“进入列表页后页面多次自动刷新”。
const pagination = reactive({
  current: 1,
  pageSize: 20,
  total: 0,
  pageSizeOptions: [10, 20, 50, 100],
  showJumper: true,
});
// 后端分页信息 → 稳定分页对象（原地赋值，引用不变）
watch(
  () => res.pagination.value,
  (pg) => {
    pagination.current = pg.current;
    pagination.pageSize = pg.pageSize;
    pagination.total = pg.total;
  },
  { immediate: true, deep: true },
);

// ============================================================================
// 工具栏（内联，对应魔方 MVC 的 _List_Toolbar.cshtml 分部视图）
// 按钮显隐由 GetPage.setting 驱动：enableToolbar / enableAdd / isReadOnly / enableSelect。
// 能力：新增 / 导入 / 导出 / 批量删除 / 删除全部（传输层见 api/entityTransfer.ts，
// 端点集中在 TRANSFER_ENDPOINTS 一处，端点漂移只改那里）。
// ============================================================================
const importing = ref(false);
const exporting = ref(false);
const deletingAll = ref(false);
const importInput = ref<HTMLInputElement | null>(null);

const canImport = computed(() => !readOnly.value && setting.value.enableImport !== false);
const canExport = computed(() => setting.value.enableExport !== false);

// C-12 图表：有数据才给入口（空表画图是噪音）
const chartVisible = ref(false);
const canChart = computed(() => res.rows.value.length > 0);

// C-09 清空表：**仅开发模式**编译期存在（import.meta.env.DEV 在生产构建里被静态替换为 false，
// 整段按钮与处理函数随之被摇掉）。管理员判定交给后端 Develop 动作（非管理员会拿 403），
// 前端不做「我是管理员」的自证 —— 前端自证等于没有防护。
const clearing = ref(false);
const canClearTable = computed(() => import.meta.env.DEV && canDelete.value);

async function onClearTable() {
  const ok = await new Promise<boolean>((resolve) => {
    const dlg = DialogPlugin.confirm({
      header: t('清空整张表（不可撤销）'),
      body: t('此操作将删除该实体的全部记录，与筛选条件无关。点击确认后还需输入 CLEAR 二次确认。'),
      confirmBtn: { content: t('确认清空'), theme: 'danger' },
      onConfirm: () => {
        dlg.destroy();
        resolve(true);
      },
      onClose: () => {
        dlg.destroy();
        resolve(false);
      },
    });
  });
  if (!ok) return;
  const typed = window.prompt('请输入 CLEAR（大写）确认清空整张表：');
  if (typed !== 'CLEAR') return;
  clearing.value = true;
  try {
    const r = await clearTable(props.area, props.controller, typed);
    MessagePlugin.success(r.message);
    // 统一走 effectiveSortParams：保持「所有列表重载同一套排序参数」这个不变式，不留例外
    res.loadData(effectiveSortParams());
  } catch (e: any) {
    MessagePlugin.error(e?.message ?? '清空失败');
  } finally {
    clearing.value = false;
  }
}
const canDeleteAll = computed(() => canDelete.value && setting.value.enableDeleteAll !== false);
const exportOptions = EXPORT_FORMATS.map((f) => ({ content: f.label, value: f.value }));

/**
 * 已应用到列表的查询参数（**导出/删除全部必须用这份**，而不是输入框里的草稿）：
 * 用户改了条件没点查询时，屏幕上看到的是旧结果，导出/删除也必须与屏幕一致。
 */
const appliedParams = ref<Record<string, unknown>>({});
/** 是否真的带了业务筛选条件（分页/排序不算），决定「删除全部」是否可点 */
const hasAppliedQuery = computed(() =>
  Object.keys(appliedParams.value).some(
    (k) => !['sort', 'desc', 'page', 'pageSize', 'PageIndex', 'PageSize'].includes(k),
  ),
);

function onPickImport() {
  importInput.value?.click();
}

/** 导入：交给后端识别格式，前端只展示「成功/失败行 + 逐行错误」 */
async function onImportChange(e: Event) {
  const el = e.target as HTMLInputElement;
  const file = el.files?.[0];
  // 选同一文件第二次不触发 change → 每次都清空，避免「点了没反应」
  el.value = '';
  if (!file) return;
  importing.value = true;
  try {
    const r = await importEntityFile(props.area, props.controller, file);
    if (r.failed > 0) MessagePlugin.warning(r.message);
    else MessagePlugin.success(r.message);
    // 逐行错误：只给前 5 条（全量在控制台，避免弹窗刷屏）
    if (r.errors.length) {
      console.warn('[import] 失败行：', r.errors);
      MessagePlugin.info(`有 ${r.errors.length} 行失败，明细见控制台`);
    }
    reloadAfterMutation();
  } catch (err: any) {
    // 端点缺失 / 后端拒绝都在这里显式呈现（entityTransfer 已拼好可读文案）
    MessagePlugin.error(err?.message ?? '导入失败');
  } finally {
    importing.value = false;
  }
}

/** 导出：格式由下拉决定；端点不支持时提示到「技术细节」可查的具体路径 */
async function onExportPick(option: { value?: string | number | Record<string, any> }) {
  const format = String(option.value ?? 'xlsx') as ExportFormat;
  exporting.value = true;
  try {
    const r = await downloadExport(props.area, props.controller, format, appliedParams.value);
    MessagePlugin.success(r.message);
  } catch (err: any) {
    MessagePlugin.error(err?.message ?? '导出失败');
  } finally {
    exporting.value = false;
  }
}

/** 删除全部：二次确认 + 明确写清「按当前条件」而非清空整表 */
async function onDeleteAll() {
  if (!hasAppliedQuery.value) {
    MessagePlugin.warning(t('请先设置筛选条件；清空整表属开发模式动作（C-09）。'));
    return;
  }
  const confirmed = await new Promise<boolean>((resolve) => {
    const dlg = DialogPlugin.confirm({
      header: t('删除全部匹配记录'),
      body: t('将删除当前查询条件匹配的全部记录，且不可撤销。确认继续？'),
      theme: 'danger',
      confirmBtn: t('确认删除'),
      onConfirm: () => {
        dlg.hide();
        resolve(true);
      },
      onClose: () => {
        dlg.hide();
        resolve(false);
      },
    });
  });
  if (!confirmed) return;
  deletingAll.value = true;
  try {
    const r = await deleteAllByQuery(props.area, props.controller, appliedParams.value);
    MessagePlugin.success(r.message);
    selectedKeys.value = [];
    reloadAfterMutation();
  } catch (err: any) {
    MessagePlugin.error(err?.message ?? '删除失败');
  } finally {
    deletingAll.value = false;
  }
}

/**
 * 工具栏整体显隐：任何一枚按钮可用即显示。
 * 注意历史上这里只判「新增」→ 只读实体（如日志、报表）连导出按钮都不出现，
 * 而只读实体恰恰最需要导出。
 */
const toolbarVisible = computed(
  () =>
    setting.value.enableToolbar !== false &&
    (canAdd.value ||
      canImport.value ||
      canExport.value ||
      canDeleteAll.value ||
      canChart.value ||
      canClearTable.value ||
      (showSelect.value && canDelete.value && selectedKeys.value.length > 0)),
);

// ============================================================================
// 底部（内联，对应魔方 MVC 的 _List_Footer.cshtml 分部视图）
// 统计/合计行（Index 响应的 stat）+ 记录数摘要，由 setting.enableFooter 控制显隐。
// ============================================================================
const statText = computed(() => {
  const s = stat.value;
  if (!s) return '';
  if (typeof s === 'string') return `统计：${s}`;
  try {
    return `统计：${JSON.stringify(s)}`;
  } catch {
    return '统计：-';
  }
});
// 有统计行或有总记录数才显示（enableFooter=false 时整体隐藏）
const footerVisible = computed(() => enableFooter.value && (!!statText.value || pagination.total != null));

// ============================================================================
// 搜索栏（内联，对应魔方 MVC 的 _List_Search.cshtml 分部视图）
// GetPage.search 字段驱动；控件选型复用 buildFormItems（与表单页同源）；
// 查询参数拼装内聚 NewLife.Cube Search 契约（见 buildSearchParams）。
// ============================================================================
const searchFields = computed(() => res.schema.value?.search ?? []);
// 关键词框默认自带（setting.enableKey），故即使 search 组为空也应显示搜索栏；
// 仅当「无 search 字段」且「后端关闭关键字搜索」时才隐藏。
const showSearch = computed(() => searchFields.value.length > 0 || setting.value.enableKey !== false);
/** 搜索条件模型（键 = formItemName(f)，映射字段用原始字段名如 RoleName → roleID） */
const searchModel = reactive<Record<string, any>>({});
/** 搜索表单实例：供关键词框回车时手动触发内置校验（validate()） */
const searchFormRef = ref();
/** 关键词（全局模糊搜索 Q）：独立于 search 字段组，默认自带 */
const searchKeyword = ref('');
// 搜索项控件（复用表单控件选型，searchMode=true；字典/值集分批到达后自动重建）
const searchItems = computed(() => buildFormItems(searchFields.value, effectiveLookups.value, lovOptions.value, true));
/**
 * 搜索栏校验规则（元数据驱动，单源）：复用 buildFormRules，**不含必填规则**——搜索项均为可选；
 * 但 itemType=mail→`{type:'email'}`、itemType=mobile→`{telnumber:true}` 格式规则仍追加，
 * 输入非法格式时拦截查询（TDesign t-form 提交时自动校验，通过 @submit 的 firstError 判断是否放行）。
 */
const searchRules = computed(() => buildFormRules(searchFields.value, { required: false }));

/**
 * 搜索项的初值类型对齐（否则控制台噪音 + 控件行为异常）：
 * `t-date-range-picker` 的 value **必须是数组**，绑定 `undefined` 会打
 * `typeof value: undefined must be Array!`（TDesign 源码里 console.error，不抛异常、
 * 页面照常显示，所以极易被忽略）。多选下拉同理需要数组初值。
 * 搜索项由元数据异步构建，这里在 searchItems 变化时补齐。
 */
watch(
  searchItems,
  (its) => {
    for (const it of its) {
      if ((it.range || it.multiple) && !Array.isArray(searchModel[it.name])) searchModel[it.name] = [];
    }
  },
  { immediate: true },
);

/**
 * Search 参数契约（curl 实测）：
 *  - 数值/枚举/布尔/日期字段：字段参数直接过滤（parentID / enable / type，大小写不敏感）；
 *  - 字符串字段精确参数不生效（code=011、name=行政部 返回全量）→ 并入 Q 关键词模糊搜索；
 *  - 数组（多值外键）原样发；虚拟映射字段（User.RoleID）经 searchParamMap 映射。
 */
function buildSearchParams(): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  // 关键词优先（放在 Q 串最前），与字符串字段条件合并为一个 Q（空格分隔）
  const q: string[] = [];
  const kw = searchKeyword.value != null ? String(searchKeyword.value).trim() : '';
  if (kw) q.push(kw);
  for (const f of searchFields.value) {
    if (f.primaryKey || f.isIdentity) continue;
    let k = formItemName(f);
    const v = searchModel[k];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    // 日期范围 → dtStart/dtEnd（后端 ReadOnlyEntityController2.Search 统一按 MasterTime 过滤）。
    // 日期范围取值为 [start, end] 数组：日期型补 00:00:00 / 23:59:59 成当天闭区间；
    // 日期时间型（enable-time-picker）值已含时分秒，原样下发。
    const ctrl = selectFormControl(f);
    if (ctrl === 'daterange' || ctrl === 'datetimerange') {
      if (Array.isArray(v) && v.length === 2) {
        const s = v[0];
        const e = v[1];
        if (s) params['dtStart'] = ctrl === 'datetimerange' ? String(s) : `${s} 00:00:00`;
        if (e) params['dtEnd'] = ctrl === 'datetimerange' ? String(e) : `${e} 23:59:59`;
      }
      continue;
    }
    k = props.searchParamMap?.[k] ?? k;
    // ★ 保留字过滤：与 Q/分页/排序同名的业务字段（如 sort）若原样下发，后端会按
    //   排序参数解释 → 列表返回 0 行（实测）。宁可漏过滤，也不能把结果集打成空。
    if (RESERVED_PARAMS.has(String(k).toLowerCase())) continue;
    const tn = ((f.typeName ?? f.type ?? '') as string).toLowerCase();
    if (Array.isArray(v)) {
      params[k] = v;
    } else if (tn === 'string' || tn === 'text' || tn.includes('char')) {
      q.push(String(v));
    } else {
      params[k] = v;
    }
  }
  if (q.length) params.Q = q.join(' ');
  return params;
}

/**
 * 查询提交：TDesign t-form 提交时会自动按 :rules 校验，并把结果通过
 * `SubmitContext`（{ validateResult, firstError, e }）传给 @submit。
 * ⚠️ 铁律 R5：参数类型必须是官方 `SubmitContext`，写成自定义窄形状
 *    （如 `{ validateResult?: Record<string, any> }`）会因参数逆变检查失败 → TS2322。
 * FormValidateResult<T> = boolean | ValidateResultObj<T>，只有严格 === true 才算校验全过。
 */
function onSearchSubmit(ctx?: SubmitContext) {
  if (ctx?.validateResult !== true) return; // 校验未过（如邮箱/手机号格式非法），不发起查询
  onSearch(buildSearchParams());
}
/**
 * 关键词框回车：与「查询」按钮等价。因 t-input 的 @enter 与 t-form 的 @submit 签名不同，
 * 单独走此 handler：先调用 t-form 内置 validate()（复用 R2 的内置校验规则），通过后再查询。
 */
async function onSearchEnter() {
  const r = await searchFormRef.value?.validate?.();
  if (r !== true) return;
  onSearch(buildSearchParams());
}
/** 重置：清空全部条件（含关键词）后按无过滤条件重新加载 */
function onSearchReset() {
  for (const k of Object.keys(searchModel)) delete searchModel[k];
  // 重置后 range/multiple 字段要回到「空数组」而不是 undefined（见 searchItems 的 watch 说明）
  for (const it of searchItems.value) if (it.range || it.multiple) searchModel[it.name] = [];
  searchKeyword.value = '';
  onSearch({});
}

function onSearch(params: Record<string, unknown> = {}) {
  // 记下「已生效」的条件：导出/删除全部都按这份走，保证「屏幕上看到什么 = 导出/删除什么」
  appliedParams.value = { ...params };
  // 树形列表：搜索同样基于完整数据集（loadAll）再重建树；非树形走常规分页
  if (isTree.value) res.loadAll(params);
  else {
    res.pagination.value = { ...res.pagination.value, current: 1 };
    // ★ 带上排序：否则搜索后后端回落自己的默认分支，与首屏顺序不一致
    res.loadData({ ...params, ...effectiveSortParams() });
  }
}

// 翻页：页码/每页条数未变化则忽略，避免程序化重复触发导致的反复加载
function onPageChange(page: { current: number; pageSize: number }) {
  if (page.current === res.pagination.value.current && page.pageSize === res.pagination.value.pageSize) return;
  res.pagination.value = { ...res.pagination.value, current: page.current, pageSize: page.pageSize };
  // ★ 关键：翻页必须沿用当前排序。此前不带 sort，后端回落默认分支，
  //   导致第 N 页与第 1 页来自两套不同排序 —— 回到第 1 页的数据自然和首屏不一样。
  res.loadData(effectiveSortParams());
}

async function init() {
  // 幂等保护：避免同一挂载实例内因任何意外（重复 onMounted / 响应式副作用）重复加载
  if (initialized) return;
  initialized = true;
  try {
    await res.loadSchema();
    if (res.schema.value) {
      // 拉取所有字段组（list/form/detail/search）里出现的 xxxID 外键字典，不限于 list
      const sc = res.schema.value;
      const allFields = [
        ...(sc.list ?? []),
        ...(sc.addForm ?? []),
        ...(sc.editForm ?? []),
        ...(sc.detail ?? []),
        ...(sc.search ?? []),
      ];
      await loadLookups(allFields);
      // 枚举/列表型值集：lovCode 命中的字段经 LovController.Meta 拉取权威选项/配置，
      // LovController 不可达时静默跳过，退化为约定式 useLookups。
      await loadLov(allFields);
    }
    // 树形列表必须基于完整数据集构建（分页只取当前页会断链），故走 loadAll；否则常规分页
    if (isTree.value) await res.loadAll();
    // ★ 首屏与后续加载共用同一排序来源；未显式排序时不传 sort，由后端 Pager 按控制器自身策略排序
    else await res.loadData(effectiveSortParams());
    // 列定义由 computed 随 schema / 字典（effectiveLookups / selfLookups）自动重建，无需手动赋值
  } catch (e: any) {
    res.error.value = '页面初始化失败：' + (e?.message ?? String(e));
  }
}

// 官方排序参数：?sort=字段&desc=true（或 ?orderBy=字段 desc 复合排序）
function onSortChange(sort: { sortBy: string; descending: boolean } | any) {
  // 树形列表：层级由父子关系决定，排序无意义；重载完整数据集保持树结构
  if (isTree.value) {
    res.loadAll();
    return;
  }
  // ★ 记下用户选择：后续翻页/搜索/重载都要复用它，否则排序只生效一次
  if (sort?.sortBy) sortState.value = { sort: sort.sortBy, desc: !!sort.descending };
  else sortState.value = null; // 取消排序（第三次点击表头）→ 回到后端默认排序
  res.loadData(effectiveSortParams());
}
function onAdd() {
  editId.value = null;
  dialogVisible.value = true;
}
function onEdit(row: any) {
  const id = getRowKey(row, pkKey.value);
  if (id == null) return;
  editId.value = id;
  editingRow.value = row;
  dialogVisible.value = true;
}
function onDetail(row: any) {
  const id = getRowKey(row, pkKey.value);
  if (id == null) return;
  detailId.value = id;
  detailRow.value = row;
  detailVisible.value = true;
}
async function onDelete(row: any) {
  const id = getRowKey(row, pkKey.value);
  if (id == null) return;
  const ok = await (window as any).confirm?.(t('确认删除 {p1} ?', { p1: String(row.name ?? row.Name ?? id) })) ?? true;
  if (!ok) return;
  const r = await res.remove(id);
  if (r.code === 0) {
    MessagePlugin.success(t('已删除'));
    selectedKeys.value = selectedKeys.value.filter((k) => String(k) !== String(id));
    reloadAfterMutation();
  }
}

/**
 * 批量删除（setting.enableSelect=true 时可用）：逐个调用删除接口。
 * doubleDelete 语义由后端 setting.doubleDelete 表达，前端已用 confirm 二次确认。
 */
async function onBatchDelete() {
  if (!selectedKeys.value.length) return;
  const ok = await (window as any).confirm?.(t('确认删除选中的 {p1} 条记录 ?', { p1: selectedKeys.value.length })) ?? true;
  if (!ok) return;
  let fail = 0;
  for (const id of selectedKeys.value) {
    const r = await res.remove(id);
    if (r.code !== 0) fail++;
  }
  selectedKeys.value = [];
  if (fail === 0) MessagePlugin.success(t('批量删除成功'));
  else MessagePlugin.warning(`批量删除完成，${fail} 条失败`);
  reloadAfterMutation();
}
/**
 * 新增/编辑/删除后的重载：树形列表必须基于完整数据集重建（loadAll），
 * 否则分页只取当前页会让树断链（子节点找不到父节点 → 树塌成平铺）。
 */
function reloadAfterMutation() {
  if (isTree.value) res.loadAll();
  // ★ 增删改后重载同样沿用当前排序，避免新增行出现位置/整页顺序发生跳变
  else res.loadData(effectiveSortParams());
}
function onSaved() {
  dialogVisible.value = false;
  reloadAfterMutation();
}

onMounted(init);
defineExpose({ res, columns, isTree, listComponent });
</script>

<style scoped>
/* 页面容器：宽度自适应屏幕 + 允许收缩（min-width:0），
   避免被内部超宽表格顶宽把页面撑出屏幕（配合外层 .content 的 min-width:0）。 */
.cube-list-page { width: 100%; min-width: 0; }
.err-bar { margin-bottom: 12px; }

/* ---- 导航栏（内联，原 ListNavbar）---- */
.cube-list-navbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.nb-left { display: flex; align-items: center; gap: 10px; }
.nb-title { font-size: 16px; font-weight: 600; color: var(--td-text-color-primary); }

/* ---- 搜索栏 / 工具栏（内联，原 ListSearchBar / ListToolbar）---- */
.cube-search-bar { margin-bottom: 12px; }
.cube-list-toolbar { margin-bottom: 12px; }
/* 导入用的原生 file input：只作为触发器（浏览器不允许脚本直接弹选择框），
   用 display:none 而非 visibility:hidden，避免它参与 t-space 的布局占位。 */
.hidden-input { display: none; }

/* ---- 列设置面板（C-04）---- */
.col-setting { width: 220px; padding: 4px 2px; }
.col-setting-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--td-component-stroke);
  font-size: 13px;
}
.col-setting-list {
  max-height: 320px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.col-setting-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 4px;
  border-radius: 4px;
  font-size: 13px;
  color: var(--td-text-color-primary);
  cursor: pointer;
}
.col-setting-item:hover { background: var(--td-bg-color-container-hover); }

/* ---- 底部（内联，原 ListFooter）---- */
.cube-list-footer {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 12px;
  color: var(--td-text-color-secondary);
  font-size: 13px;
}

/* 表格宽度契约（`table-layout: fixed`，2026-12-12 改）
   ─────────────────────────────────────────────────────────────
   列宽由 applyColumnWidths 产出**两族**：流体列纯百分比、固定列原始 px（权重同量纲）。
   固定列有两类：行末操作列（按按钮数推宽）、**媒体列**（图像/头像/图标，见
   `fieldRender.mediaColWidth()` —— 48px 图片 + 左右 padding 32px 必须 ≥ 80px，
   折算百分比会在窄容器下把内容区压成负数，图片彻底不可见）。
   `table-layout: fixed` 下浏览器据此分两种情形，合起来即「总宽恒等于容器宽」：
     · 容器 < 理想总宽：固定列（操作列、媒体列）**优先拿满**，百分比列等比压缩；
     · 容器 > 理想总宽：百分比列按百分比精确放大，**余量全给固定列** → 无空白也无溢出。
     实测 640/768/906/1024/1280/1440/1684/1920 八档均无横向滚动条，
     且 88px 头像列在全部档位下恒定 88px（内容区 56px = 48px 图片 + 8px 呼吸位）。
     · fixed 布局下单元格有确定宽度，`ellipsis: true` 的 text-overflow 才真正生效
       （auto 布局里 `.t-text-ellipsis` 的 `white-space: nowrap` 使 min-content = 全文宽度，
        截断永不触发，列被撑到最长文本宽 —— 这才是此前「列表被撑大」的真实根因）。

   ⚠️ 数据列不能写 `calc((100% - Npx) * r)`：实测该写法在 <col> 上被浏览器**直接忽略**
   （CSSOM 会化简成 `calc(9% - 23.2px)`、CSS.supports 也返回 true，极具迷惑性；
   不等权复测时声明 10% 的列只剩 6px）。纯百分比是 <col> 上唯一可靠的相对宽度写法。

   `min-width` 是**最后的防线**：字段极多时百分比会把每列压到几十像素（表头折成竖排更难读），
   此时宁可横向滚动也不做「压扁」。触发条件是列数 × 最小可读宽 > 容器宽，
   即用户主动打开了大量列（列设置里手工勾选），属其自选结果，滚动是合理降级。
   注意 min-width 生效后 <table> 会比容器宽，TDesign 检测到 scrollWidth > clientWidth
   会启用自身横向滚动条，配合操作列 fixed:'right' 的 sticky 定位仍钉在右缘。 */
.cube-list-page :deep(.t-table > table),
.cube-list-page :deep(.t-table .t-table__content table) {
  width: 100%;
  min-width: 560px;
}

/* 表头不折行，超长截断 + 原生 title 提示（2026-12-12 实测补充）
   ─────────────────────────────────────────────────────────────
   上面的契约保证「永不横向滚动」，但容器窄时数学上必然把列压窄：
   容器 640px、8 数据列 + 368px 操作列时，流体列总和只剩 248px，平均每列约 31px。
   此时表头若允许折行，会按单字换行把表头撑高——实测 640px 下「基本工资」列宽 20px，
   折成竖排 4 行，整行表头高度 113px（不折行为 47px），既拥挤又让首屏行数骤减。
   故表头与行数据采用同一策略：**单行 + 截断 + 悬停看全称**（th 上带 title）。
   注意只作用于 th 内层，不影响 TDesign 的排序图标 / 筛选图标布局。 */
.cube-list-page :deep(.t-table th .t-table__th-cell-inner) {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
