<template>
  <!--
    ChartPanel — 列表数据图表视图（C-12）。
    · 入口：ListPage 工具栏「图表」→ 抽屉；数据取当前已加载行（所见即所图，不额外全量拉取）
    · 维度/度量由用户选（分类列 → X 轴；数值列 → Y 轴），不做「猜哪个字段是金额」这种魔法
    · 生命周期：show 时 init，hide/unmount 时 dispose（避免隐藏后仍吃帧与内存）
  -->
  <t-drawer v-model:visible="visible" :header="$t('数据图表')" size="720px" :footer="false" @close="dispose">
    <div class="cp-bar">
      <t-select v-model="dim" class="cp-sel" :placeholder="$t('分类字段（X 轴）')" :options="dimOptions" @change="render" />
      <t-select v-model="metrics" class="cp-sel" multiple :placeholder="$t('数值字段（Y 轴）')" :options="metricOptions" @change="render" />
      <t-radio-group v-model="kind" variant="default-filled" size="small" @change="render">
        <t-radio-button value="bar">{{ $t('柱状') }}</t-radio-button>
        <t-radio-button value="line">{{ $t('折线') }}</t-radio-button>
        <t-radio-button value="pie">{{ $t('饼图') }}</t-radio-button>
      </t-radio-group>
    </div>
    <div v-if="!rows.length" class="cp-empty">{{ $t('当前列表没有数据可绘图（先查询出数据再打开）') }}</div>
    <div v-else-if="!metricOptions.length" class="cp-empty">
      {{ $t('当前页没有可聚合的数值列。图表按「分类列 + 数值列」聚合，纯文本实体无法绘图。') }}
    </div>
    <div v-show="rows.length && metricOptions.length" ref="box" class="cp-canvas" />
  </t-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import * as echarts from 'echarts';

const props = defineProps<{
  rows: Record<string, any>[];
  /** 列定义（ListPage 传入，用于挑出分类列与数值列） */
  columns: Array<{ colKey: string; title?: string }>;
}>();

const visible = defineModel<boolean>('visible', { default: false });

const box = ref<HTMLDivElement | null>(null);
let chart: ReturnType<typeof echarts.init> | null = null;
let ro: ResizeObserver | null = null;

const dim = ref<string>('');
const kind = ref<'bar' | 'line' | 'pie'>('bar');
const metrics = ref<string[]>([]);

/** 分类候选：非纯数值的列（排除操作列） */
const dimOptions = computed(() =>
  props.columns
    .filter((c) => c.colKey !== 'operation' && c.colKey !== 'row-select')
    .filter((c) => !isNumericColumn(c.colKey))
    .map((c) => ({ label: c.title ?? c.colKey, value: c.colKey })),
);

/** 数值候选：整列可转数字（≥60% 非空值可转）才列出，避免把编号当度量 */
const metricOptions = computed(() =>
  props.columns
    .filter((c) => c.colKey !== 'operation' && c.colKey !== 'row-select')
    .filter((c) => isNumericColumn(c.colKey))
    .map((c) => ({ label: c.title ?? c.colKey, value: c.colKey })),
);

function numOf(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[,\s¥$%]/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function isNumericColumn(key: string): boolean {
  const vals = props.rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined && v !== '');
  if (!vals.length) return false;
  const numeric = vals.filter((v) => typeof v === 'number' || (typeof v === 'string' && /^-?[\d,.\s¥$%]+$/.test(v))).length;
  return numeric / vals.length >= 0.6;
}

/** 聚合：同一分类下的行求和（列表常有重复分类，画原值会糊成一团） */
function aggregate(): { labels: string[]; series: Array<{ name: string; data: number[] }> } {
  const labels: string[] = [];
  const idx = new Map<string, number>();
  const acc = metrics.value.map(() => [] as number[]);
  for (const r of props.rows) {
    const label = String(r[dim.value] ?? '(空)');
    let i = idx.get(label);
    if (i === undefined) {
      i = labels.length;
      idx.set(label, i);
      labels.push(label);
      acc.forEach((a) => a.push(0));
    }
    metrics.value.forEach((m, mi) => {
      acc[mi][i] += numOf(r[m]);
    });
  }
  return { labels, series: metrics.value.map((m, mi) => ({ name: m, data: acc[mi] })) };
}

function render() {
  if (!box.value || !props.rows.length || !metrics.value.length || !dim.value) return;
  if (!chart) chart = echarts.init(box.value);
  const { labels, series } = aggregate();
  const isPie = kind.value === 'pie';

  chart.setOption(
    {
      tooltip: { trigger: isPie ? 'item' : 'axis' },
      legend: { top: 0, type: 'scroll' },
      grid: isPie ? undefined : { left: 48, right: 24, top: 40, bottom: 64 },
      xAxis: isPie ? undefined : { type: 'category', data: labels, axisLabel: { interval: 0, rotate: labels.length > 8 ? 30 : 0 } },
      yAxis: isPie ? undefined : { type: 'value' },
      series: isPie
        ? series.map((s) => ({
            name: s.name,
            type: 'pie',
            radius: '62%',
            data: labels.map((l, i) => ({ name: l, value: s.data[i] })),
          }))
        : series.map((s) => ({
            name: s.name,
            type: kind.value,
            smooth: kind.value === 'line',
            data: s.data,
            barMaxWidth: 36,
          })),
    },
    true,
  );
}

function dispose() {
  chart?.dispose();
  chart = null;
  ro?.disconnect();
  ro = null;
}

/** 打开时：自动选第一组可用维度/度量（可用就免手选，用户仍可改） */
watch(visible, async (v) => {
  if (!v) {
    dispose();
    return;
  }
  await nextTick();
  if (!dim.value && dimOptions.value.length) dim.value = dimOptions.value[0].value;
  if (!metrics.value.length && metricOptions.value.length) metrics.value = [metricOptions.value[0].value];
  render();
  if (box.value && !ro) {
    ro = new ResizeObserver(() => chart?.resize()); // 抽屉尺寸变化/窗口缩放都要 resize
    ro.observe(box.value);
  }
});

watch(() => props.rows, () => { if (visible.value) render(); });

onUnmounted(dispose);
</script>

<style scoped>
.cp-bar { display: flex; gap: 10px; margin-bottom: 14px; flex-wrap: wrap; align-items: center; }
.cp-sel { width: 200px; }
.cp-canvas { width: 100%; height: 420px; }
.cp-empty { padding: 60px 0; text-align: center; color: var(--td-text-color-placeholder); }
</style>
