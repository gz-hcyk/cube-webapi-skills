<script setup lang="ts">
/**
 * WidgetBoardView —— 工作台部件管理页（`NewLife.Cube.Areas.Cube.Controllers.WidgetController`）。
 *
 * 归属：Area 控制器 ⇒ 请求**必须带 /api**（走 http 实例，baseURL 已带 /api）。
 * WidgetController **不是实体控制器**（无 GetPage）⇒ 单列专用页，进 special 注册表。
 * 语义（官方文档）：列出所有注册部件；系统管理员可启用/禁用、调整分组与组内顺序
 *   （配置落在 Parameter 表 UserID=0，**全局**，不是用户级）。
 *
 * 端点（动作签名取自 NewLife.Cube 6.15.2026.901 官方 XML 文档）：
 *   GET  /api/Cube/Widget/Index                       部件列表
 *   POST /api/Cube/Widget/Enable?name=&enabled=       启用 / 禁用
 *   POST /api/Cube/Widget/SaveGroupOrder?order=       保存分组顺序（逗号分隔组名）
 *   POST /api/Cube/Widget/SaveGroupItemOrder?group=&order=  保存组内部件顺序
 *
 * ⚠️ 契约边界：官方文档只给动作签名，不给响应结构与 query 参数名。
 *    两条纪律：① 列表**自适应**（部件名/显示名/分组/启用位各兼容多种键名，全不命中退化为原样表）；
 *    ② 参数名以 XML 签名为准（name/enabled/group/order），后端形参不同只改 PARAMS 一处。
 */
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { Rank } from '@element-plus/icons-vue';
import http, { getApi } from '@/api/http';
import DataProbe from '@/components/cube/DataProbe.vue';

/** query 参数名常量（如某部署后端形参名不同，只改这里） */
const PARAMS = { name: 'name', enabled: 'enabled', group: 'group', order: 'order' };

const props = withDefaults(
  defineProps<{ area?: string; controller?: string; title?: string }>(),
  { area: 'Cube', controller: 'Widget', title: '' },
);

const base = computed(() => `/${props.area || 'Cube'}/${props.controller || 'Widget'}`);
const title = computed(() => props.title || '工作台部件');

const loading = ref(false);
const busy = ref(false);
const payload = ref<any>(null);

interface WidgetItem {
  name: string;
  displayName: string;
  group: string;
  enabled: boolean;
}

/** 多键兜底取值（后端键名因部署而异，未知则返回 undefined） */
function pick(o: any, ...keys: string[]): any {
  for (const k of keys) {
    if (o && o[k] !== undefined && o[k] !== null) return o[k];
  }
  return undefined;
}

/** 从任意形态的响应里归一化出部件数组 */
const widgets = computed<WidgetItem[]>(() => {
  const p = payload.value;
  if (!p) return [];
  let arr: any[] = [];
  if (Array.isArray(p)) arr = p;
  else if (Array.isArray(p.items)) arr = p.items;
  else if (Array.isArray(p.widgets)) arr = p.widgets;
  else if (Array.isArray(p.list)) arr = p.list;
  else if (Array.isArray(p.rows)) arr = p.rows;
  return arr
    .map((r) => {
      const name = String(pick(r, 'name', 'Name', 'widget', 'Widget') ?? '');
      return {
        name,
        displayName: String(pick(r, 'displayName', 'DisplayName', 'title', 'Title') ?? name),
        group: String(pick(r, 'group', 'Group', 'category', 'Category') ?? '默认分组'),
        enabled: pick(r, 'enabled', 'Enabled', 'enable', 'Enable') !== false,
      };
    })
    .filter((w) => w.name);
});

/** 分组顺序：优先用响应里的 groupOrder 字符串，否则按出现顺序 */
const groupOrder = ref<string[]>([]);
const groups = computed(() => {
  const seen = widgets.value.map((w) => w.group);
  const declared = groupOrder.value.filter((g) => seen.includes(g));
  const rest = seen.filter((g) => !declared.includes(g));
  return [...declared, ...Array.from(new Set(rest))];
});
const grouped = computed(() =>
  groups.value.map((g) => ({ group: g, items: widgets.value.filter((w) => w.group === g) })),
);

function readGroupOrder(p: any): string[] {
  const raw = pick(p, 'groupOrder', 'GroupOrder', 'groups', 'Groups');
  if (typeof raw === 'string' && raw.trim()) return raw.split(',').map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(raw)) return raw.map((s) => String(s));
  return [];
}

async function load() {
  loading.value = true;
  try {
    const env = await getApi<any>(base.value);
    const p = env && typeof env === 'object' && 'code' in env ? (env as any).data : env;
    payload.value = p;
    groupOrder.value = readGroupOrder(p);
  } catch (e: any) {
    ElMessage.error(e?.message || '加载部件列表失败');
    payload.value = null;
  } finally {
    loading.value = false;
  }
}

/* ----------------------------- 启用 / 禁用 ----------------------------- */
async function toggle(item: WidgetItem, next: boolean) {
  busy.value = true;
  // 乐观更新：失败回滚（避免开关点了没反应、用户反复点）
  const prev = item.enabled;
  item.enabled = next;
  try {
    await http.post(`${base.value}/Enable`, null, { params: { [PARAMS.name]: item.name, [PARAMS.enabled]: next } });
    ElMessage.success(next ? `已启用「${item.displayName}」` : `已禁用「${item.displayName}」`);
  } catch (e: any) {
    item.enabled = prev;
    ElMessage.error(e?.message || '操作失败');
  } finally {
    busy.value = false;
  }
}

/* ----------------------------- 排序 ----------------------------- */
async function saveGroupOrder(list: string[]) {
  busy.value = true;
  try {
    await http.post(`${base.value}/SaveGroupOrder`, null, { params: { [PARAMS.order]: list.join(',') } });
    groupOrder.value = list;
    ElMessage.success('分组顺序已保存');
  } catch (e: any) {
    ElMessage.error(e?.message || '保存分组顺序失败');
    await load();
  } finally {
    busy.value = false;
  }
}

async function moveGroup(index: number, delta: number) {
  const list = [...groups.value];
  const target = index + delta;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
  await saveGroupOrder(list);
}

/** 组内重排的公共保存通道（按钮与拖拽共用） */
async function saveItemOrder(group: string, list: string[]) {
  busy.value = true;
  try {
    await http.post(`${base.value}/SaveGroupItemOrder`, null, {
      params: { [PARAMS.group]: group, [PARAMS.order]: list.join(',') },
    });
    // 本地重排（保持二次移动基于最新顺序）
    const flat = widgets.value;
    const reordered = list.map((n) => flat.find((w) => w.name === n)).filter((w): w is WidgetItem => !!w);
    const others = flat.filter((w) => w.group !== group);
    payload.value = { items: [...others, ...reordered] };
    ElMessage.success('部件顺序已保存');
  } catch (e: any) {
    ElMessage.error(e?.message || '保存部件顺序失败');
    await load();
  } finally {
    busy.value = false;
  }
}

async function moveItem(group: string, index: number, delta: number) {
  const list = grouped.value.find((g) => g.group === group)?.items.map((w) => w.name) ?? [];
  const target = index + delta;
  if (target < 0 || target >= list.length) return;
  [list[index], list[target]] = [list[target], list[index]];
  await saveItemOrder(group, list);
}

onMounted(load);

/* ----------------------------- 拖拽排序（E-02） -----------------------------
 * 原生 HTML5 DnD（零依赖），与上方「上移/下移」按钮共用同一保存端点：
 *   · 组头可拖 → 拖到另一组头释放 = 重排分组（SaveGroupOrder）
 *   · 部件卡可拖 → **仅限同组内**释放 = 重排部件（SaveGroupItemOrder）
 *     跨组拖拽不做：部件归属组的变更没有对应端点，硬做等于前端假装成功。
 * drop 落点按「释放位置在目标卡前半/后半」插入，与视觉直觉一致。
 */
type DragState = { kind: 'group'; index: number } | { kind: 'item'; group: string; index: number } | null;

const drag = ref<DragState>(null);
/** 释放预览高亮：`${kind}:${key}:${pos}`（pos = before|after） */
const dropHint = ref('');

function onDragStart(kind: 'group' | 'item', e: DragEvent, group?: string, index?: number) {
  drag.value = kind === 'group' ? { kind: 'group', index: index! } : { kind: 'item', group: group!, index: index! };
  // Firefox 必须setData才允许拖起；数据本体不重要，drag.value 才是权威
  e.dataTransfer?.setData('text/plain', kind);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
}

function onDragOver(e: DragEvent, key: string, pos: 'before' | 'after') {
  if (!drag.value) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  dropHint.value = `${drag.value.kind}:${key}:${pos}`;
}

function onDragLeave(key: string) {
  if (dropHint.value.includes(`:${key}:`)) dropHint.value = '';
}

function onDragEnd() {
  drag.value = null;
  dropHint.value = '';
}

/** 计算释放位置在目标卡的前半还是后半（光标在卡片中线以上=before） */
function posOf(e: DragEvent, el: HTMLElement): 'before' | 'after' {
  const r = el.getBoundingClientRect();
  return e.clientY < r.top + r.height / 2 ? 'before' : 'after';
}

async function onDropGroup(e: DragEvent, targetIndex: number) {
  e.preventDefault();
  const d = drag.value;
  onDragEnd();
  if (d?.kind !== 'group' || d.index === targetIndex) return;
  const list = [...groups.value];
  const [moved] = list.splice(d.index, 1);
  // 从 index 拖出后 splice 会左移一位：原 index < 目标时，插入点回退 1
  const insertAt = d.index < targetIndex ? targetIndex - 1 : targetIndex;
  list.splice(insertAt, 0, moved);
  await saveGroupOrder(list);
}

async function onDropItem(e: DragEvent, targetGroup: string, targetIndex: number) {
  e.preventDefault();
  const d = drag.value;
  onDragEnd();
  if (d?.kind !== 'item') return;
  if (d.group !== targetGroup) {
    ElMessage.warning('跨组拖拽未支持：部件归属组的变更没有对应后端动作，请用分组内上移/下移。');
    return;
  }
  if (d.index === targetIndex) return;
  const list = grouped.value.find((g) => g.group === targetGroup)?.items.map((w) => w.name) ?? [];
  const [moved] = list.splice(d.index, 1);
  const insertAt = d.index < targetIndex ? targetIndex - 1 : targetIndex;
  list.splice(insertAt, 0, moved);
  await saveItemOrder(targetGroup, list);
}
</script>

<template>
  <section class="cube-page">
    <header class="cube-page__head">
      <div class="cube-page__title">
        <h1>{{ title }}</h1>
        <p>启用的部件会出现在工作台；分组与组内顺序决定工作台卡片的排布。此处配置为全局（对所有用户生效）。</p>
      </div>
      <div class="cube-page__actions">
        <el-button :loading="loading" @click="load">刷新</el-button>
      </div>
    </header>

    <el-card class="cube-card" shadow="never" v-loading="loading">
      <el-empty v-if="!grouped.length" description="没有读取到部件，请用下方「响应结构」确认字段命名" />

      <div
        v-for="(g, gi) in grouped"
        :key="g.group"
        class="group"
        :class="{ 'drop-before': dropHint === `group:${g.group}:before`, 'drop-after': dropHint === `group:${g.group}:after` }"
        @dragover="(e) => onDragOver(e, g.group, posOf(e, e.currentTarget as HTMLElement))"
        @drop="(e) => onDropGroup(e, gi + (posOf(e, e.currentTarget as HTMLElement) === 'after' ? 1 : 0))"
        @dragleave="onDragLeave(g.group)"
      >
        <div class="group-head" draggable="true" @dragstart="(e) => onDragStart('group', e, undefined, gi)" @dragend="onDragEnd">
          <el-icon class="g-drag"><Rank /></el-icon>
          <span class="g-name">{{ g.group }}</span>
          <el-tag size="small" effect="plain">{{ g.items.length }} 个部件</el-tag>
          <span class="g-ops">
            <el-button size="small" text :disabled="gi === 0 || busy" @click="moveGroup(gi, -1)">上移</el-button>
            <el-button size="small" text :disabled="gi === grouped.length - 1 || busy" @click="moveGroup(gi, 1)">下移</el-button>
          </span>
        </div>

        <div class="items">
          <div
            v-for="(w, wi) in g.items"
            :key="w.name"
            class="item"
            :class="{
              off: !w.enabled,
              'drop-before': dropHint === `item:${w.name}:before`,
              'drop-after': dropHint === `item:${w.name}:after`,
            }"
            draggable="true"
            @dragstart="(e) => onDragStart('item', e, g.group, wi)"
            @dragend="onDragEnd"
            @dragover.stop="(e) => onDragOver(e, w.name, posOf(e, e.currentTarget as HTMLElement))"
            @drop.stop="(e) => onDropItem(e, g.group, wi + (posOf(e, e.currentTarget as HTMLElement) === 'after' ? 1 : 0))"
            @dragleave="onDragLeave(w.name)"
          >
            <div class="it-main">
              <el-icon class="it-drag"><Rank /></el-icon>
              <span class="it-name">{{ w.displayName }}</span>
              <span class="it-code">{{ w.name }}</span>
            </div>
            <div class="it-ops">
              <el-button size="small" text :disabled="wi === 0 || busy" @click="moveItem(g.group, wi, -1)">上移</el-button>
              <el-button size="small" text :disabled="wi === g.items.length - 1 || busy" @click="moveItem(g.group, wi, 1)">下移</el-button>
              <el-switch :model-value="w.enabled" :disabled="busy" @change="(v: any) => toggle(w, !!v)" />
            </div>
          </div>
        </div>
      </div>

      <DataProbe :data="payload" label="Widget/Index 响应结构" />
    </el-card>
  </section>
</template>

<style scoped>
.group { margin-bottom: 18px; }
.group-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.g-name { font-weight: 600; font-size: 14px; color: var(--el-text-color-primary); }
.g-ops { margin-left: auto; }
.items {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: var(--cube-radius-control, 6px);
  background: var(--el-bg-color);
  transition: box-shadow 150ms ease, opacity 150ms ease;
  cursor: grab;
}
.item:active { cursor: grabbing; }
.item:hover { box-shadow: var(--cube-shadow-sm); }
.item.off { opacity: 0.62; }
.it-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.it-name { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--el-text-color-primary); }
.it-code { font-size: 11.5px; color: var(--el-text-color-placeholder); font-family: Consolas, monospace; }
.it-ops { flex: none; display: flex; align-items: center; }
.g-drag, .it-drag { color: var(--el-text-color-placeholder); cursor: grab; flex: none; align-self: center; }
.drop-before { box-shadow: inset 0 2px 0 0 var(--el-color-primary); }
.drop-after { box-shadow: inset 0 -2px 0 0 var(--el-color-primary); }
</style>
