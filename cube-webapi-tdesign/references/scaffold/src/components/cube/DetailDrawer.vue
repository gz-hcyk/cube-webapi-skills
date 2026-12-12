<template>
  <t-drawer :visible="visible" :header="title || $t('详情')" size="480px" @close="$emit('close')">
    <!-- 多分组（category 命中）：分 tab 组织详情字段 -->
    <t-tabs v-if="useTabs" v-model="activeTab" theme="card" class="cube-category-tabs">
      <t-tab-panel v-for="g in groups" :key="g.category" :value="g.category" :label="g.category">
        <t-descriptions :column="1" bordered>
          <template v-for="c in g.cells" :key="c.name">
            <t-descriptions-item :label="c.label">
              <!-- 字段回显：形态由 resolveCell 判定（与列表同源），本处只按 kind 交给 DetailCellValue 选控件 -->
              <DetailCellValue :cell="c.cell" :f="c.f" />
            </t-descriptions-item>
          </template>
        </t-descriptions>
      </t-tab-panel>
    </t-tabs>
    <!-- 单分组 / 无 category：扁平描述列表 -->
    <t-descriptions v-else :column="1" bordered>
      <template v-for="c in flatCells" :key="c.name">
        <t-descriptions-item :label="c.label">
          <DetailCellValue :cell="c.cell" :f="c.f" />
        </t-descriptions-item>
      </template>
    </t-descriptions>

    <!-- ▼ 覆盖点 L2（对标 MVC 分部视图覆盖）：详情尾部追加自定义区块
         （如用户绑定列表、令牌列表、在线设备、关联子表） -->
    <slot name="detail-extra" />
  </t-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  DEFAULT_CATEGORY,
  groupDataFieldsByCategory,
  resolveCell,
  type CellView,
  type LookupMap,
} from '../../api/fieldRender';
import { camel, useEntityResource, type DataField, type PageSchema } from '../../api/useEntityResource';
import DetailCellValue from './DetailCellValue.vue';

const props = defineProps<{
  area: string;
  controller: string;
  schema: PageSchema | null;
  id: string | number | null;
  /** 列表已返回的行数据：作为接口返回前的即时展示 / 接口不可用时的兜底（详情以接口数据为准） */
  row?: Record<string, any> | null;
  visible: boolean;
  title?: string;
  /** 外键关联源字典：{ Category: { "1": "类别A" } }，用于 xxxID 字段回显名称 */
  lookups?: LookupMap;
  /** LovController 枚举值集（lovCode=Enum.* 权威选项），用于枚举字段回显名称 */
  lovOptions?: Record<string, { value: string | number; label: string }[]>;
}>();
const emit = defineEmits<{ (e: 'close'): void }>();

const res = useEntityResource(props.area, props.controller);
const data = ref<Record<string, any>>({});
// 详情字段遍历原始 DataField[]（而非 buildFormItems 输出），确保 labelOf 能读到 map/dataSource/primaryKey
const fields = computed<DataField[]>(() => (props.schema?.detail ?? []).filter((f) => !f.primaryKey));

/** 详情单元格：字段元数据 + 共用视图模型（形态判定不在本文件，见 resolveCell） */
interface DetailCell {
  /** 字段名（与原始 DataField.name 一致，作 v-for key） */
  name: string;
  /** 显示标签 */
  label: string;
  /** 原始字段元数据（图像点击放大等回调需要） */
  f: DataField;
  /** ★ 与列表页完全相同的视图模型（CellView，来自 resolveCell） */
  cell: CellView;
}

/**
 * 单字段 → 单元格视图模型。
 *
 * ★ 这里**不再有任何分支链**：形态判定（空值/日期/数值/字典/多值/富文本/联系方式…）
 * 全部委托给 `resolveCell`，与列表页 `buildColumns` 共用同一套判定。
 * 历史教训：本文件原先自己写了一套「itemType → 多值 → 映射 → 布尔 → 文本」的判定，
 * 缺少日期/数值/富文本/联系方式分支，于是详情里日期带 `00:00:00`、空日期显示
 * `0001-01-01 00:00:00`、64 位摘要整段铺开、手机号不可点拨——「表单选了组件，
 * 详情却回显原始值」正是这样产生的。
 */
function cellOf(f: DataField): DetailCell {
  return {
    name: f.name,
    label: f.displayName ?? f.name,
    f,
    cell: resolveCell(f, data.value?.[camel(f.name)], props.lookups, props.lovOptions),
  };
}

// 按 category 分组成 tab（空 category → DEFAULT_CATEGORY「基础设置」组，排在最前），每组预计算单元格
const groups = computed(() =>
  groupDataFieldsByCategory(fields.value, DEFAULT_CATEGORY).map((g) => ({
    category: g.category,
    cells: g.items.map(cellOf),
  })),
);
// 仅 1 个分组（无有效 category）时退化为扁平描述列表，不显示 tab 头
const useTabs = computed(() => groups.value.length > 1);
// 扁平场景的单元格（fields 非空时 groups 恒有 1 组）
const flatCells = computed<DetailCell[]>(() => groups.value[0]?.cells ?? []);

const activeTab = ref<string>(DEFAULT_CATEGORY);
watch(
  groups,
  (g) => {
    if (g.length && !g.some((x) => x.category === activeTab.value)) {
      activeTab.value = g[0].category;
    }
  },
  { immediate: true },
);

/**
 * 点击图片新窗口打开大图 —— 已迁入 DetailCellValue（图像形态与回显同处一地，
 * 免得「谁负责 image」在父子组件之间来回找）。
 */

watch(
  () => [props.visible, props.id, props.row],
  async ([v, id, row]) => {
    if (!v) return;
    // 先用列表行即时展示（接口返回前抽屉不空白）
    if (row && typeof row === 'object' && Object.keys(row).length > 0) {
      data.value = row;
    }
    // **接口优先（数据一致性）**：列表行可能陈旧（他人已改过），
    // 详情一律用 `res.getById(id)` 拉最新单条（真实后端 `/Detail?id=` 实测可用），
    // 接口失败/返回空时保留列表行兜底展示。
    if (id != null) {
      try {
        const entity = await res.getById(id as string | number);
        if (entity && Object.keys(entity).length) data.value = entity;
      } catch {
        /* 静默：接口不可用则用列表行 */
      }
    }
  },
  { immediate: true },
);
</script>

<style scoped>
/* 详情分类 tab 容器与表单/配置页统一（.cube-category-tabs 在 tokens.css 全局定义） */
/* 单元格各形态（图像/色块/标签/富文本/字典未命中…）的样式随组件迁移到 DetailCellValue.vue，
   避免「样式留在父、结构搬到子」后 scoped 作用域失配。 */
</style>
