<script setup lang="ts">
/**
 * ConfigView —— ConfigController<T> 专用「系统设置」单表单页（无 GetPage，单列处理）。
 *
 * 数据来源（两层，优先取元数据）：
 *  1) 元数据优先：先探 `GET /api/{area}/{controller}/Meta`，再回退
 *     `GET /api/{area}/{controller}/GetFields?kind=EditForm`（**两个动作名必须都试**）。
 *     取到 DataField[] 后复用 buildFormItems / buildFormRules（与实体表单同源、
 *     组件选型/校验一致），再由 GET 单对象回填当前值。
 *  2) 兜底：元数据不可用时，先取单对象，再按**返回对象的键** + JS 类型动态推断控件
 *     （未知 schema 也能先跑起来）；仍为空则显式提示，不留空白表单。
 *
 * ★【动作名坑，2026-12-12 实测】本工程 Cube 6.17 的
 *   `GET /api/Admin/Cube/GetFields?kind=EditForm` → **404**，而 `GET /api/Admin/Cube/Meta`
 *   → **200**，返回 `{entity, setting, form: DataField[]}`（`form` 是增改共用表单集，
 *   `list`/`add`/`detail` 对 ConfigController 为空）。Cube/Sys/Core/XCode/Star 五个配置
 *   控制器**全部**是这一形态。
 *   只探 `GetFields` 的后果不是报错，而是**静默空白**：元数据为空 → 退回「按 model 键推断」
 *   → 但 model 此刻尚未回填（首次加载必为空）→ 一个字段也渲染不出，页面只剩「保存/重置」。
 * ── 同一类「名字/方法随版本漂移」在实体页也踩过（`GetPage` → `Meta`，见 useEntityResource.loadSchema），
 *   配置页当时漏改。**新增任何后端取数点，一律按候选列表回退，不要单点硬编码。**
 *
 * ★【保存方法坑，2026-12-12 实测】本版保存是 `PUT /api/{area}/{ctrl}` → **200**（整对象回存）；
 *   同一路径 `POST` → **404 且响应体为空**（axios reject → 界面只显示「保存失败：Request failed with status code 404」）。
 *   故 `saveMethod` 默认 'PUT'，且 save() 在 404/405 时自动换另一个方法重试。
 *   ⚠️ 回存必须**整对象**：`ConfigController<T>.Update` 走 `Copy(value, ignoreNull:false)`，
 *   少传的字符串属性会被写成 null（别处设置一起丢失）——见 buildPayload()。
 *
 * 注意：ConfigController 仍【无 GetPage】，故绝不能走 ListPage（ListPage 依赖 GetPage 列定义）；
 * 它只是「有 Meta/GetFields、无 GetPage」——单表单页用元数据驱动，列表页照旧单列处理。
 * 后端接口形态见 cube-webapi-backend §9（Get 读 Config<T>.Current 单对象 / Update 回存整对象）。
 */
import { ref, reactive, computed, onMounted } from 'vue';
// t-form 的 @submit 回调类型是 SubmitContext<T>（{ validateResult, firstError, e }），
// 解构出 `{ validateResult: boolean }` 会因参数逆变检查失败 → TS2322。必须用官方类型。
import { MessagePlugin, type SubmitContext } from 'tdesign-vue-next';
import { getApi, postApi, putApi } from '@/api/http';
import {
  buildFormRules,
  formItemName,
  selectFormControl,
  groupFormItemsByCategory,
  resolveFieldBehavior,
  DEFAULT_CATEGORY,
} from '@/api/fieldRender';
import { normalizeSchema, camel, type DataField } from '@/api/useEntityResource';
import { useRoute } from 'vue-router';
import PageNav from './PageNav.vue';
import { settingsNav } from '@/pageNav';

const route = useRoute();

export interface ConfigField {
  name: string;
  label: string;
  type?: 'input' | 'textarea' | 'number' | 'switch' | 'select' | 'password';
  options?: { label: string; value: string | number }[];
  required?: boolean;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
}

/** 内部统一渲染字段（屏蔽 DataField / ConfigField / 动态推断三种来源） */
interface RenderField {
  name: string;
  label: string;
  control: string; // input | textarea | number | switch | select | password
  options?: { label: string; value: string | number }[];
  required?: boolean;
  placeholder?: string;
  /** 分组名：来自 GetFields 的 category；空/未设置时归入默认分组 */
  category?: string;
}

const props = withDefaults(
  defineProps<{
    area: string;
    controller: string;
    title?: string;
    /** 静态字段声明（GetFields 不可用时的兜底） */
    fields?: ConfigField[];
    /** 取元数据的 kind，默认 EditForm（配置单对象即一个编辑表单） */
    fieldsKind?: 'List' | 'Detail' | 'AddForm' | 'EditForm' | 'Search';
    /** 自定义加载端点（默认 /{area}/{controller}，相对 /api 基址） */
    loadUrl?: string;
    /** 自定义保存端点（默认同 loadUrl） */
    saveUrl?: string;
    /**
     * 首选保存方法，默认 'PUT'。
     * ★ 本版（Cube 6.17）配置单对象**只认 `PUT /api/{area}/{ctrl}`**，`POST` 同一路径 404；
     *   但旧版/个别部署相反，故 save() 会带候选回退（首选失败且 404/405 时试另一个）。
     */
    saveMethod?: 'POST' | 'PUT';
    /**
     * 默认分组名：GetFields 返回的字段 category 为 null/空串时归入此分组。
     * 默认 '基础设置'（统一于 fieldRender.DEFAULT_CATEGORY），可经业务自定义（如「常规」）。
     */
    defaultCategory?: string;
  }>(),
  {
    title: '',
    fieldsKind: 'EditForm',
    loadUrl: '',
    saveUrl: '',
    saveMethod: 'PUT',
    defaultCategory: DEFAULT_CATEGORY,
  },
);

const model = reactive<Record<string, any>>({});
/**
 * 最近一次 GET 到的**原始**配置对象（后端 PascalCase，含未被表单渲染的字段）。
 * 保存时必须拿它当基底：`ConfigController<T>.Update` 是 `current.Copy(value, ignoreNull: false)`，
 * 第二参 false = **不忽略 null** ⇒ 只回传表单字段（或某字段为 null）时，其余字符串列会被直接写空。
 * 这是「保存一次配置，别处的设置全丢」的数据丢失事故来源，务必整对象回传。
 */
const lastLoaded = ref<Record<string, any>>({});
const loading = ref(false);
const saving = ref(false);
const metaLoaded = ref(false); // GetFields 是否成功取到元数据

/**
 * 系统设置页内导航（对齐 MVC 版 `_Object_Nav.cshtml`）。
 * MVC 把 Core / Sys / Star / XCode / Cube 五个配置控制器做成平级页，用胶囊导航串联；
 * 这里复刻同一组织方式，避免用户在五个设置页之间「断了路」（只能靠侧栏菜单翻）。
 * 仅当控制器属于该组时渲染——业务自定义的 Config<T> 不该看到「系统设置」组。
 */
const SETTINGS_CONTROLLERS = ['Core', 'Sys', 'Star', 'XCode', 'Cube'];
const settingsNavItems = computed(() => settingsNav(route.path));
const showSettingsNav = computed(() => SETTINGS_CONTROLLERS.includes(props.controller));

const _loadUrl = computed(() => props.loadUrl || `/${props.area}/${props.controller}`);
const _saveUrl = computed(() => props.saveUrl || `/${props.area}/${props.controller}`);

// 信封解包：有 code 字段视为 ApiEnvelope（取 data），否则视为裸对象
function unwrap(env: any): Record<string, any> {
  return env && typeof env === 'object' && 'code' in env ? env.data : env;
}

// 从配置对象中按字段取当前值（后端 PascalCase，formItemName 给 camelCase，大小写兜底）
function pickValue(obj: Record<string, any>, name: string, origName: string): any {
  if (obj == null) return '';
  if (obj[name] !== undefined) return obj[name];
  if (obj[origName] !== undefined) return obj[origName];
  const lower = name.toLowerCase();
  for (const k of Object.keys(obj)) if (k.toLowerCase() === lower) return obj[k];
  return '';
}

// 取枚举/字典选项（优先 dataSource，其次 map；后端已内联，无需异步 lookups）
function toOptions(f: DataField): { label: string; value: string | number }[] | undefined {
  if (Array.isArray(f.dataSource) && f.dataSource.length) {
    return f.dataSource.map((d) => ({ label: d.text, value: d.value }));
  }
  if (f.map && typeof f.map === 'object') {
    return Object.entries(f.map).map(([k, v]) => ({ label: String(v), value: k }));
  }
  return undefined;
}

/**
 * 取元数据返回的字段数组，兼容多种结构：
 *  - `Meta`：`{entity, setting, form, list, add, detail, search}`（本工程 Cube 6.17 实际形态，
 *    ConfigController 只有 `form` 有内容，且它是**增改共用**的表单字段集）；
 *  - `GetFields`：扁平 `fields` 数组 / 裸数组（更新版与部分部署）；
 *  - 五段式：`{list, addForm, editForm, detail, search}`。
 *
 * 优先序说明：配置页要的是**可编辑字段**，故 `form`（增改共用）排在 `editForm`/`addForm` 之前；
 * `list` 仅作最后兜底——列表列集常含只读列与虚拟列，拿来当表单会渲染出不该录的项。
 */
function extractMetaFields(raw: any): DataField[] {
  if (!raw || typeof raw !== 'object') return Array.isArray(raw) ? (raw as DataField[]) : [];
  const sc = normalizeSchema(raw);
  if (sc) {
    const pick = sc.editForm?.length
      ? sc.editForm
      : sc.addForm?.length
        ? sc.addForm
        : sc.list?.length
          ? sc.list
          : [];
    if (pick.length) return pick as DataField[];
  }
  // normalizeSchema 对「只有 form」的结构会走契约 A 分支（form 已映射到 addForm/editForm），
  // 但仍保留一条直读兜底：某些部署的 Meta 只回 form 且不带 setting 等其他段。
  if (Array.isArray((raw as any).form)) return (raw as any).form as DataField[];
  if (Array.isArray((raw as any).fields)) return (raw as any).fields as DataField[];
  if (Array.isArray(raw)) return raw as DataField[];
  return [];
}

/** 元数据来源 → 内部渲染字段 */
const metaFields = ref<DataField[]>([]);
const renderFields = computed<RenderField[]>(() => {
  if (metaLoaded.value && metaFields.value.length) {
    return metaFields.value
      .filter((f) => !f.primaryKey && !f.isIdentity)
      .map((f) => {
        const ctrl = selectFormControl(f);
        const control =
          ctrl === 'switch'
            ? 'switch'
            : ctrl === 'number'
              ? 'number'
              : ctrl === 'textarea' || ctrl === 'html'
                ? 'textarea'
                : f.itemType === 'password'
                  ? 'password'
                  : ctrl === 'select' || ctrl === 'multi-select'
                    ? 'select'
                    : 'input';
        const opts = toOptions(f);
        return {
          name: formItemName(f),
          label: f.displayName ?? f.name,
          control,
          options: opts && opts.length ? opts : undefined,
          // 必填走与 ListPage/FormDialog 同一判据（resolveFieldBehavior）：
          // required===true 或 nullable===false 才必填；**元数据未下发一律不必填**。
          // ⚠️ 勿退回 `!!f.required`——那样会漏掉 `nullable===false` 的必填，
          //    且与 buildFormRules 分支判据不一致（同页两条链路行为分叉）。
          required: resolveFieldBehavior(f).required,
          placeholder: f.description,
          category: f.category ?? undefined,
        };
      });
  }
  // 兜底：静态声明
  if (props.fields && props.fields.length) {
    return props.fields.map((f) => ({
      name: f.name,
      label: f.label,
      control: f.type ?? 'input',
      options: f.options,
      required: f.required,
      placeholder: f.placeholder,
    }));
  }
  // 兜底：按返回对象动态推断（加载完成后才有 model 键）
  return Object.keys(model).map((k) => {
    const v = model[k];
    let control: RenderField['control'] = 'input';
    if (typeof v === 'boolean') control = 'switch';
    else if (typeof v === 'number') control = 'number';
    else if (typeof v === 'string' && v.length > 100) control = 'textarea';
    return { name: k, label: k, control };
  });
});

const rules = computed<Record<string, any>>(() => {
  if (metaLoaded.value && metaFields.value.length) {
    return buildFormRules(metaFields.value);
  }
  const r: Record<string, any> = {};
  for (const f of renderFields.value) {
    if (f.required) {
      r[f.name] = [
        { required: true, message: `${f.label}必填`, type: f.control === 'number' ? 'number' : 'error' },
      ];
    }
  }
  return r;
});

/**
 * 按 GetFields 的 category 字段分组，组织成 tab（复用 fieldRender.groupFormItemsByCategory）。
 * - 没有 category（空串/null）的字段归入默认分组（props.defaultCategory，默认「基础设置」）。
 * - 默认分组始终排在最前，其余分组按 category 首次出现顺序排列。
 * - 仅 1 个分组时（即没有有效 category）退化为扁平表单，不显示 tab 头。
 */
interface TabGroup {
  name: string;
  fields: RenderField[];
}

const activeTab = ref<string>(props.defaultCategory);

const tabGroups = computed<TabGroup[]>(() =>
  groupFormItemsByCategory(renderFields.value, props.defaultCategory).map((g) => ({
    name: g.category,
    fields: g.items,
  })),
);

const useTabs = computed(() => tabGroups.value.length > 1);

/**
 * 元数据动作候选表（**顺序即优先级**，靠前的优先）。
 * 为什么是表而不是单值：动作名随 Cube 版本漂移，且不同版本叫法不同——
 *   · 本工程 Cube 6.17：`Meta`（200，`form` 段有内容）；`GetFields` **404**；
 *   · 更新版 / 部分部署：`GetFields?kind=EditForm`（返回 `DataField[]`）。
 * 单点硬编码会静默空白（见文件头「动作名坑」）。新增/改版时只改这张表，不改调用方。
 */
const META_ACTIONS = [
  { path: '/Meta', withKind: false },
  { path: '/GetFields', withKind: true },
];

async function loadMeta(): Promise<boolean> {
  for (const act of META_ACTIONS) {
    const url = `${_loadUrl.value}${act.path}${act.withKind ? `?kind=${props.fieldsKind}` : ''}`;
    try {
      const env = await getApi<any>(url);
      const fields = extractMetaFields(unwrap(env));
      if (fields.length) {
        metaFields.value = fields;
        metaLoaded.value = true;
        return true;
      }
    } catch {
      /* 该动作不可用 → 试下一个 */
    }
  }
  metaFields.value = [];
  metaLoaded.value = false;
  return false;
}

async function load() {
  loading.value = true;
  try {
    await loadMeta();
    const env = await getApi<Record<string, any>>(_loadUrl.value);
    const obj = unwrap(env) || {};
    // 原始对象留底：保存时以它为基底整对象回传（见 buildPayload 的为什么）
    lastLoaded.value = obj;
    // 键来源：有元数据 → 按元数据字段（含 Pascal/camel 双名回填）；
    // 无元数据 → **必须用刚取回的 obj 的键**，不能用 `Object.keys(model)`。
    //   `model` 是上一次的渲染结果，首次加载时必为空 → 一个字段都推断不出来 →
    //   页面只剩「保存/重置」（这正是「设置中心没有数据」的最终表现）。
    const keys = metaLoaded.value
      ? metaFields.value.map((f) => ({ name: formItemName(f), orig: f.name }))
      : Object.keys(obj).map((k) => ({ name: camel(k), orig: k }));
    const next: Record<string, any> = {};
    for (const k of keys) {
      next[k.name] = pickValue(obj, k.name, k.orig);
    }
    Object.keys(model).forEach((k) => delete model[k]);
    Object.assign(model, next);
    // 无元数据且单对象也是空 → 显式提示，不静默留下空白表单
    if (!metaLoaded.value && !Object.keys(next).length) {
      MessagePlugin.warning('未取到配置字段：元数据与配置对象均为空，请检查该控制器端点');
    }
    const first = tabGroups.value[0];
    if (first) activeTab.value = first.name;
  } catch (e: any) {
    MessagePlugin.error(`加载配置失败：${e?.message || e}`);
  } finally {
    loading.value = false;
  }
}

/**
 * 组装保存载荷：以最近一次 GET 的原始对象为基底，再把表单值按「大小写不敏感」写回原键。
 * 两个理由：① 后端 Copy(ignoreNull:false) 要求整对象，缺字段会被写空；
 *          ② 保持后端 PascalCase 形态，避免同一属性以 camel/Pascal 双键提交（绑定顺序依赖解析器）。
 */
function buildPayload(): Record<string, any> {
  const base: Record<string, any> = { ...lastLoaded.value };
  const origByLower = new Map<string, string>();
  for (const k of Object.keys(base)) origByLower.set(k.toLowerCase(), k);
  for (const [k, v] of Object.entries(model)) {
    base[origByLower.get(k.toLowerCase()) ?? k] = v;
  }
  return base;
}

async function save(ctx: SubmitContext) {
  // FormValidateResult<T> = boolean | ValidateResultObj<T>，只有严格 === true 才代表校验全通过
  if (ctx.validateResult !== true) return;
  saving.value = true;
  try {
    const payload = buildPayload();
    // ★【保存方法随版本漂移，2026-12-12 实测】本版 Cube 6.17：`PUT /api/{area}/{ctrl}` → 200，
    //   同一路径 `POST` → **404**（响应体为空，axios reject → 提示「保存失败：Request failed with status code 404」）。
    //   旧版及部分部署相反，故按候选表回退；**仅在 404/405 时换方法重试**，业务错误原样抛出。
    const methods: ('POST' | 'PUT')[] =
      props.saveMethod === 'PUT' ? ['PUT', 'POST'] : ['POST', 'PUT'];
    let lastErr: any = null;
    let ok = false;
    for (const m of methods) {
      try {
        await (m === 'PUT' ? putApi : postApi)(_saveUrl.value, payload);
        ok = true;
        break;
      } catch (e: any) {
        lastErr = e;
        const st = e?.response?.status;
        if (st !== 404 && st !== 405) throw e;
      }
    }
    if (!ok) throw lastErr;
    MessagePlugin.success('配置已保存');
    await load();
  } catch (e: any) {
    MessagePlugin.error(`保存失败：${e?.message || e}`);
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="config-view">
    <!-- 系统设置组页内导航（对齐 MVC `_Object_Nav`）：仅在 Core/Sys/Star/XCode/Cube 之间显示 -->
    <PageNav v-if="showSettingsNav" :items="settingsNavItems" variant="pills" />
    <t-card :title="title || `${controller} 设置`" :loading="loading">
      <t-form v-if="!loading" :data="model" :rules="rules" label-width="200px" @submit="save">
        <!-- 多分组（category 命中）：分 tab 组织字段 -->
        <t-tabs v-if="useTabs" v-model="activeTab" theme="card" class="cube-category-tabs">
          <t-tab-panel
            v-for="g in tabGroups"
            :key="g.name"
            :value="g.name"
            :label="g.name"
          >
            <t-form-item
              v-for="f in g.fields"
              :key="f.name"
              :name="f.name"
              :label="f.label"
            >
              <t-textarea
                v-if="f.control === 'textarea'"
                v-model="model[f.name]"
                :placeholder="f.placeholder"
                :rows="4"
              />
              <t-input-number
                v-else-if="f.control === 'number'"
                v-model="model[f.name]"
                theme="column"
              />
              <t-switch v-else-if="f.control === 'switch'" v-model="model[f.name]" />
              <t-select
                v-else-if="f.control === 'select'"
                v-model="model[f.name]"
                :options="f.options"
                :placeholder="f.placeholder"
              />
              <t-input
                v-else
                v-model="model[f.name]"
                :type="f.control === 'password' ? 'password' : 'text'"
                :placeholder="f.placeholder"
              />
            </t-form-item>
          </t-tab-panel>
        </t-tabs>
        <!-- 单分组 / 无 category：扁平表单 -->
        <template v-else>
          <t-form-item
            v-for="f in renderFields"
            :key="f.name"
            :name="f.name"
            :label="f.label"
          >
            <t-textarea
              v-if="f.control === 'textarea'"
              v-model="model[f.name]"
              :placeholder="f.placeholder"
              :rows="4"
            />
            <t-input-number
              v-else-if="f.control === 'number'"
              v-model="model[f.name]"
              theme="column"
            />
            <t-switch v-else-if="f.control === 'switch'" v-model="model[f.name]" />
            <t-select
              v-else-if="f.control === 'select'"
              v-model="model[f.name]"
              :options="f.options"
              :placeholder="f.placeholder"
            />
            <t-input
              v-else
              v-model="model[f.name]"
              :type="f.control === 'password' ? 'password' : 'text'"
              :placeholder="f.placeholder"
            />
          </t-form-item>
        </template>
        <t-form-item>
          <t-space>
            <t-button theme="primary" type="submit" :loading="saving">保存</t-button>
            <t-button theme="default" :disabled="saving" @click="load">重置</t-button>
          </t-space>
        </t-form-item>
      </t-form>
    </t-card>
  </div>
</template>

<style scoped>
.config-view {
  max-width: 820px;
  margin: 0 auto;
}
</style>
