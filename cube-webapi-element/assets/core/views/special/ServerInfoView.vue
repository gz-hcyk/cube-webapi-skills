<script setup lang="ts">
/**
 * ServerInfoView —— 服务器信息 / 运行监控页（`NewLife.Cube.Areas.Admin.Controllers.IndexController`）。
 *
 * 归属：Area 控制器 ⇒ 请求**必须带 /api**（走 http 实例，baseURL 已带 /api）。
 * IndexController 不是实体控制器（无 GetPage），故走单列专用页，进 special 注册表。
 *
 * 端点（动作签名取自 NewLife.Cube 6.15.2026.901 官方 XML 文档）：
 *   GET  /api/Admin/Index/Main           服务器信息（对象）
 *   GET  /api/Admin/Index/MonitorData    监控快照（CPU/内存…），运行曲线轮询接口
 *   GET  /api/Admin/Index/AssemblyList   程序集列表（?name= 过滤）
 *   GET  /api/Admin/Index/ProcessList    进程模块列表（?name= 过滤）
 *   GET  /api/Admin/Index/ServerVarList  服务器变量列表
 *   GET  /api/Admin/Index/MemoryFree     释放内存
 *   GET  /api/Admin/Index/Restart        重启
 *
 * ⚠️ 契约边界（务必先读）：官方文档只给定**动作签名**，未给**响应结构**。
 *    本页采取「**自适应渲染**」——不硬编码字段名，返回对象/数组按键自动成行，
 *    命中已知键（machineName / osName / startTime …）套中文标签，未知键原样展示。
 *    即使字段命名与预期不同，页面也**照样可用、不空白**；契约偏差由 DataProbe 一眼看清。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import * as echarts from 'echarts';
import { getApi } from '@/api/http';
import DataProbe from '@/components/cube/DataProbe.vue';
import { fetchAiDiagnose } from '@/api/ai';

const props = withDefaults(
  defineProps<{ area?: string; controller?: string; title?: string }>(),
  { area: 'Admin', controller: 'Index', title: '' },
);

const base = computed(() => `/${props.area || 'Admin'}/${props.controller || 'Index'}`);
const title = computed(() => props.title || '服务器信息');

/* ----------------------------- 状态 ----------------------------- */
const activeTab = ref('overview');
const loading = ref(false);
const acting = ref(false);

const mainRaw = ref<any>(null);
const monitorRaw = ref<any>(null);
const assembliesRaw = ref<any>(null);
const processesRaw = ref<any>(null);
const varsRaw = ref<any>(null);

/** 已知键 → 中文标签（未命中的键原样展示，保证「未知结构也不空白」） */
const LABELS: Record<string, string> = {
  machineName: '机器名',
  osName: '操作系统',
  osVersion: '系统版本',
  version: '平台版本',
  framework: '运行框架',
  processorCount: 'CPU 核数',
  cpuUsage: 'CPU 使用率',
  physicalMemory: '物理内存',
  memory: '内存占用',
  startTime: '启动时间',
  runTime: '运行时长',
  uptime: '运行时长',
  time: '服务器时间',
  ip: '服务器 IP',
  ips: '服务器 IP',
  tempPath: '临时目录',
  baseDirectory: '程序目录',
  processId: '进程号',
  userName: '运行账户',
};

/** 把任意对象转成可展示的键值行（键名经 camel 归一，命中 LABELS 用中文） */
function toRows(obj: any): { label: string; key: string; value: any }[] {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.keys(obj).map((k) => {
    const ck = k.charAt(0).toLowerCase() + k.slice(1);
    return { label: LABELS[ck] || LABELS[k] || k, key: k, value: (obj as any)[k] };
  });
}

const mainRows = computed(() => toRows(mainRaw.value));
const monitorRows = computed(() => toRows(monitorRaw.value));

/** 数组类结果统一取行集（兼容裸数组 / { rows } / { list } / { items }） */
function rowsOf(raw: any): any[] {
  if (!raw) return [];
  let arr: any[] = [];
  if (Array.isArray(raw)) arr = raw;
  else if (Array.isArray(raw.rows)) arr = raw.rows;
  else if (Array.isArray(raw.list)) arr = raw.list;
  else if (Array.isArray(raw.items)) arr = raw.items;
  else if (Array.isArray(raw.data)) arr = raw.data;
  else if (raw && typeof raw === 'object' && Array.isArray((raw as any).data?.rows)) arr = (raw as any).data.rows;
  return arr.filter((r) => r && typeof r === 'object');
}

const assemblies = computed(() => rowsOf(assembliesRaw.value));
const processes = computed(() => rowsOf(processesRaw.value));
const vars = computed(() => rowsOf(varsRaw.value));

/** 数组列定义：按首行键自动生成（未知结构照样成表） */
function autoColumns(rows: any[]): { prop: string; label: string; minWidth?: number }[] {
  const first = rows[0];
  if (!first || typeof first !== 'object') return [];
  return Object.keys(first).map((k) => {
    const ck = k.charAt(0).toLowerCase() + k.slice(1);
    return { prop: k, label: LABELS[ck] || k, minWidth: 140 };
  });
}
const assemblyColumns = computed(() => autoColumns(assemblies.value));
const processColumns = computed(() => autoColumns(processes.value));
const varColumns = computed(() => autoColumns(vars.value));

/* ----------------------------- 监控曲线（E-01） -----------------------------
 * 从监控快照里挑出**数值型**键，累积成多条折线。
 * 不预设字段名（cpu/memory 等命名因部署而异），只按「值是数字」判定 ⇒ 自适应。
 */
const chartRef = ref<HTMLDivElement | null>(null);
// 用 ReturnType 取实例类型，避免绑定具体 echarts 版本的导出名
let chart: ReturnType<typeof echarts.init> | null = null;
const numericKeys = ref<string[]>([]);
const series = ref<Record<string, number[]>>({});
const MAX_POINTS = 60;

function pushMonitor(raw: any) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const point: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === 'number' && Number.isFinite(v)) point[k] = v;
  }
  if (!Object.keys(point).length) return;
  for (const k of Object.keys(point)) {
    const arr = series.value[k] ?? (series.value[k] = []);
    arr.push(point[k]);
    if (arr.length > MAX_POINTS) arr.shift();
  }
  numericKeys.value = Object.keys(series.value);
  renderChart();
}

function renderChart() {
  if (!chartRef.value) return;
  if (!chart) chart = echarts.init(chartRef.value);
  const keys = numericKeys.value;
  chart.setOption(
    {
      tooltip: { trigger: 'axis' },
      legend: { data: keys, top: 0 },
      grid: { left: 48, right: 20, top: 34, bottom: 28 },
      xAxis: { type: 'category', boundaryGap: false, data: keys.length ? series.value[keys[0]].map((_, i) => String(i)) : [] },
      yAxis: { type: 'value' },
      series: keys.map((k) => ({ name: k, type: 'line', smooth: true, showSymbol: false, data: series.value[k] })),
    },
    true,
  );
}

let timer: number | undefined;
const polling = ref(false);
function startPolling() {
  if (timer) return;
  polling.value = true;
  loadMonitor();
  timer = window.setInterval(loadMonitor, 5000);
}
function stopPolling() {
  if (timer) window.clearInterval(timer);
  timer = undefined;
  polling.value = false;
}

/* ----------------------------- 加载 ----------------------------- */
async function call<T>(action: string, params?: Record<string, unknown>): Promise<any> {
  const env = await getApi<T>(`${base.value}/${action}`, params);
  // 信封优先取 data；部分实现直接返回裸对象
  const anyEnv = env as any;
  if (anyEnv && typeof anyEnv === 'object' && 'code' in anyEnv) return anyEnv.data;
  return env;
}

async function loadMain() {
  try {
    mainRaw.value = await call('Main');
  } catch (e: any) {
    ElMessage.error(e?.message || '加载服务器信息失败');
  }
}

async function loadMonitor() {
  try {
    monitorRaw.value = await call('MonitorData');
    pushMonitor(monitorRaw.value);
  } catch {
    /* 监控轮询失败不弹错（避免每 5s 干扰一次），由探针与页面留白体现 */
  }
}

async function loadTabData(tab: string) {
  loading.value = true;
  try {
    if (tab === 'assembly') assembliesRaw.value = await call('AssemblyList');
    else if (tab === 'process') processesRaw.value = await call('ProcessList');
    else if (tab === 'vars') varsRaw.value = await call('ServerVarList');
  } catch (e: any) {
    ElMessage.error(e?.message || '加载失败');
  } finally {
    loading.value = false;
  }
}

function onTabChange(v: string | number) {
  const key = String(v);
  activeTab.value = key;
  if (key === 'monitor') {
    startPolling();
    // 图表容器在 tab 切换后才挂载，延一帧初始化
    window.setTimeout(renderChart, 0);
  } else {
    stopPolling();
  }
  if (key !== 'overview' && key !== 'monitor') loadTabData(key);
}

/* ----------------------------- 运维动作（高风险操作，二次确认） ----------------------------- */
async function confirmAct(label: string, action: string, tip: string) {
  try {
    await ElMessageBox.confirm(tip, label, { type: 'warning', confirmButtonText: '确认执行', cancelButtonText: '取消' });
  } catch {
    return;
  }
  acting.value = true;
  try {
    await call(action);
    ElMessage.success(`${label}指令已下发`);
  } catch (e: any) {
    ElMessage.error(e?.message || `${label}失败`);
  } finally {
    acting.value = false;
  }
}

onMounted(loadMain);
onBeforeUnmount(() => {
  stopPolling();
  chart?.dispose();
  chart = null;
});

/* ----------------------------- AI 诊断（E-03） -----------------------------
 * 管理员判定不自证：按钮对所有人展示，403 由后端给出、这里显式转述。
 * 响应结构未知（官方只给动作签名），自适应：文本直接展示、对象 JSON 化展示。
 */
const aiLoading = ref(false);
const aiVisible = ref(false);
const aiText = ref('');

async function runAiDiagnose() {
  aiLoading.value = true;
  try {
    const r = await fetchAiDiagnose();
    aiText.value = r || '（后端返回空结果）';
    aiVisible.value = true;
  } catch (e: any) {
    const msg = e?.message ?? String(e);
    if (/403|权限/.test(msg)) ElMessage.error('AI 诊断被拒绝（403）：该动作仅系统管理员可用。');
    else if (/404|405/.test(msg)) ElMessage.warning(`AI 诊断端点不可用：${base.value}/AiDiagnose。部署未内置时属正常，无需处理。`);
    else ElMessage.error(msg);
  } finally {
    aiLoading.value = false;
  }
}
</script>

<template>
  <section class="cube-page">
    <header class="cube-page__head">
      <div class="cube-page__title">
        <h1>{{ title }}</h1>
        <p>运行环境与实时监控；字段随部署自适应渲染，未知键原样展示。</p>
      </div>
      <div class="cube-page__actions">
        <el-button :loading="aiLoading" @click="runAiDiagnose">AI 诊断</el-button>
        <el-button :loading="acting" @click="confirmAct('释放内存', 'MemoryFree', '将请求运行时回收内存，可能引起短暂卡顿。确认继续？')">
          释放内存
        </el-button>
        <el-button type="danger" plain :loading="acting" @click="confirmAct('重启服务', 'Restart', '重启会中断当前所有连接，请确认已安排好维护窗口。确认继续？')">
          重启服务
        </el-button>
        <el-button type="primary" plain @click="loadMain">刷新</el-button>
      </div>
    </header>

    <el-card class="cube-card" shadow="never">
      <el-tabs :model-value="activeTab" @tab-change="onTabChange">
        <!-- 概览：服务器信息键值 -->
        <el-tab-pane label="服务器信息" name="overview">
          <el-descriptions v-if="mainRows.length" :column="2" border size="default">
            <el-descriptions-item v-for="r in mainRows" :key="r.key" :label="r.label">
              {{ r.value === null || r.value === undefined || r.value === '' ? '-' : r.value }}
            </el-descriptions-item>
          </el-descriptions>
          <el-empty v-else description="暂无服务器信息" />
          <DataProbe :data="mainRaw" label="Main 响应结构" />
        </el-tab-pane>

        <!-- 实时监控：自适应数值折线 + 当前快照 -->
        <el-tab-pane label="运行监控" name="monitor">
          <div class="mon-tip">
            <el-tag :type="polling ? 'success' : 'info'" effect="light" size="small">
              {{ polling ? '每 5 秒自动刷新' : '已停止' }}
            </el-tag>
            <span class="mon-desc">仅采集返回中的数值型指标，字段命名随部署自适应</span>
          </div>
          <div ref="chartRef" class="mon-chart" />
          <el-descriptions v-if="monitorRows.length" :column="3" border size="small" class="mon-kv">
            <el-descriptions-item v-for="r in monitorRows" :key="r.key" :label="r.label">
              {{ r.value === null || r.value === undefined ? '-' : r.value }}
            </el-descriptions-item>
          </el-descriptions>
          <DataProbe :data="monitorRaw" label="MonitorData 响应结构" />
        </el-tab-pane>

        <!-- 程序集 -->
        <el-tab-pane label="程序集" name="assembly" lazy>
          <el-table v-if="assemblyColumns.length" v-loading="loading" size="small" stripe :data="assemblies" max-height="520">
            <el-table-column v-for="c in assemblyColumns" :key="c.prop" :prop="c.prop" :label="c.label" :min-width="c.minWidth" show-overflow-tooltip />
          </el-table>
          <el-empty v-else description="暂无程序集数据" />
          <DataProbe :data="assembliesRaw" label="AssemblyList 响应结构" />
        </el-tab-pane>

        <!-- 进程模块 -->
        <el-tab-pane label="进程模块" name="process" lazy>
          <el-table v-if="processColumns.length" v-loading="loading" size="small" stripe :data="processes" max-height="520">
            <el-table-column v-for="c in processColumns" :key="c.prop" :prop="c.prop" :label="c.label" :min-width="c.minWidth" show-overflow-tooltip />
          </el-table>
          <el-empty v-else description="暂无进程数据" />
          <DataProbe :data="processesRaw" label="ProcessList 响应结构" />
        </el-tab-pane>

        <!-- 服务器变量 -->
        <el-tab-pane label="服务器变量" name="vars" lazy>
          <el-table v-if="varColumns.length" v-loading="loading" size="small" stripe :data="vars" max-height="520">
            <el-table-column v-for="c in varColumns" :key="c.prop" :prop="c.prop" :label="c.label" :min-width="c.minWidth" show-overflow-tooltip />
          </el-table>
          <el-empty v-else description="暂无变量数据" />
          <DataProbe :data="varsRaw" label="ServerVarList 响应结构" />
        </el-tab-pane>
      </el-tabs>

      <!-- AI 诊断结果（E-03）：结构未知 → 文本原样展示（对象已 JSON 化） -->
      <el-dialog v-model="aiVisible" title="AI 诊断结果" width="720px">
        <pre class="ai-diag">{{ aiText }}</pre>
      </el-dialog>
    </el-card>
  </section>
</template>

<style scoped>
.mon-tip { display: flex; align-items: center; gap: 10px; margin-bottom: 10px; }
.mon-desc { font-size: 12px; color: var(--el-text-color-secondary); }
.mon-chart { width: 100%; height: 260px; }
.mon-kv { margin-top: 12px; }
.ai-diag {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 13.5px;
  line-height: 1.8;
  max-height: 60vh;
  overflow: auto;
}
</style>
