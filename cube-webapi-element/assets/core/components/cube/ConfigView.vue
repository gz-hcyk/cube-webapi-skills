<template>
  <section class="cube-page config-view">
    <header class="cube-page__head">
      <div class="cube-page__title">
        <h1>{{ pageTitle }}</h1>
        <p>{{ description || `${controller} 单对象配置，保存即生效` }}</p>
      </div>
      <div class="cube-page__actions">
        <el-button :icon="Refresh" :loading="loading" @click="load">{{ $t('刷新') }}</el-button>
      </div>
    </header>

    <el-card class="cube-card" shadow="never" v-loading="loading">
      <el-alert
        v-if="loadError"
        class="config-alert"
        type="error"
        :title="loadError"
        :closable="false"
        show-icon
      />

      <el-form
        v-if="items.length"
        ref="formRef"
        :model="model"
        :rules="rules"
        label-width="160px"
        label-position="right"
        class="config-form"
        @submit.prevent
      >
        <!-- 单组：直接铺开；多组：按 category 分 tab（与实体表单同一组织方式） -->
        <el-tabs v-if="groups.length > 1" v-model="activeTab" class="config-tabs">
          <el-tab-pane v-for="g in groups" :key="g.category" :label="g.category" :name="g.category">
            <div class="config-grid">
              <el-form-item v-for="it in g.items" :key="it.prop" :label="it.label" :prop="it.prop">
                <FieldControl v-model="model[it.prop]" :item="it" :disabled="saving" />
                <div v-if="it.description" class="config-tip">{{ it.description }}</div>
              </el-form-item>
            </div>
          </el-tab-pane>
        </el-tabs>

        <div v-else class="config-grid">
          <el-form-item v-for="it in items" :key="it.prop" :label="it.label" :prop="it.prop">
            <FieldControl v-model="model[it.prop]" :item="it" :disabled="saving" />
            <div v-if="it.description" class="config-tip">{{ it.description }}</div>
          </el-form-item>
        </div>

        <div class="config-footer">
          <el-button :disabled="saving" @click="load">{{ $t('重置') }}</el-button>
          <el-button type="primary" :loading="saving" @click="save">{{ $t('保存') }}</el-button>
        </div>
      </el-form>

      <el-empty v-else-if="!loading" :description="$t('未取到字段元数据（GetFields），无法渲染配置表单')" />
    </el-card>
  </section>
</template>

<script setup lang="ts">
/**
 * ConfigView —— ConfigController<T> 专用「系统设置」单表单页（无 GetPage）。
 *
 * 数据来源（两层，优先取元数据）：
 *  1) 元数据优先：GET /api/{area}/{controller}/GetFields?kind=EditForm 取 DataField[]，
 *     复用 buildFormItems / buildFormRules / FieldControl（与实体表单同源、组件选型/校验一致），
 *     再由 GET 单对象回填当前值。这是「元数据驱动、不硬编码」原则的标准落地。
 *  2) 兜底：若 GetFields 不可用（老部署 / 自定义控制器），按返回对象键 + JS 类型动态推断控件。
 *
 * ⚠️ 保存必须**整对象回传**（GET 全量 → 改 → PUT 全量）：ConfigController.Update 走
 * `Copy(obj, ignoreNull=false)`，只回传部分字段时未携带的 String 列被直接写 null——
 * 既有配置被毁（后端 troubleshooting 实测事故）。因此本组件缓存 GET 原始对象 raw，
 * 保存时 `{ ...raw, ...model }` 合并回传，元数据没覆盖到的字段原样保留。
 *
 * ⚠️ 绝不能走 ListPage：它依赖 GetPage 列定义，而 ConfigController 无 GetPage，
 * 掉进 ListPage 的表现是「白屏但不报错」（H-07 的共同病灶）。
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { t } from '@/locales';
import { ElMessage, type FormInstance } from 'element-plus';
import { Refresh } from '@element-plus/icons-vue';
import FieldControl from '@/components/cube/FieldControl.vue';
import { getApi, postApi, putApi } from '@/api/http';
import {
  buildFormItems,
  buildFormRules,
  groupFormItems,
  type DataField,
  type FormItemSpec,
} from '@/api/fieldRender';

const props = withDefaults(
  defineProps<{
    area: string;
    controller: string;
    title?: string;
    description?: string;
    /** 取元数据的段，配置单对象即一个编辑表单 */
    fieldsKind?: 'List' | 'Detail' | 'AddForm' | 'EditForm' | 'Search';
    /** 自定义加载端点（默认 /{area}/{controller}，相对 /api 基址） */
    loadUrl?: string;
    /** 自定义保存端点（默认同 loadUrl） */
    saveUrl?: string;
    saveMethod?: 'PUT' | 'POST';
  }>(),
  {
    title: '',
    description: '',
    fieldsKind: 'EditForm',
    loadUrl: '',
    saveUrl: '',
    saveMethod: 'PUT',
  },
);

const base = computed(() => props.loadUrl || `/${props.area}/${props.controller}`);
const saveUrl = computed(() => props.saveUrl || base.value);
const pageTitle = computed(() => props.title || `${props.controller} 设置`);

const formRef = ref<FormInstance>();
const loading = ref(false);
const saving = ref(false);
const loadError = ref('');
const metaLoaded = ref(false);
const metaFields = ref<DataField[]>([]);

/** GET 单对象原始返回：保存时整对象合并回传（防 Copy(null) 清空，见文件头铁律） */
const rawObject = ref<Record<string, any>>({});
const model = reactive<Record<string, any>>({});
const activeTab = ref('');

// 信封解包：有 code 字段视为 ApiEnvelope（取 data），否则视为裸对象
function unwrap(env: any): Record<string, any> {
  return env && typeof env === 'object' && 'code' in env ? env.data : env;
}

/** 取 GetFields 返回的字段数组（兼容 5 段 / 扁平 fields / 裸数组多种结构） */
function extractMetaFields(raw: any): DataField[] {
  if (!raw || typeof raw !== 'object') return [];
  const sc = raw as Record<string, any>;
  const seg = (k: string) => (Array.isArray(sc[k]) ? (sc[k] as DataField[]) : []);
  const pick = seg('editForm').length
    ? seg('editForm')
    : seg('addForm').length
      ? seg('addForm')
      : seg('list').length
        ? seg('list')
        : Array.isArray(raw)
          ? (raw as DataField[])
          : [];
  return pick;
}

const items = computed<FormItemSpec[]>(() =>
  buildFormItems(metaFields.value, { mode: 'edit' }),
);
const groups = computed(() => groupFormItems(items.value));
const rules = computed(() => buildFormRules(items.value, 'edit'));

/** 从配置对象按字段取当前值（后端 PascalCase，prop 是 camelCase，大小写兜底） */
function pickValue(obj: Record<string, any>, prop: string, origName: string): any {
  if (obj == null) return '';
  if (obj[prop] !== undefined) return obj[prop];
  if (obj[origName] !== undefined) return obj[origName];
  const lower = prop.toLowerCase();
  for (const k of Object.keys(obj)) if (k.toLowerCase() === lower) return obj[k];
  return '';
}

function fillModel(obj: Record<string, any>) {
  for (const it of items.value) {
    model[it.prop] = pickValue(obj, it.prop, it.field.name);
  }
}

async function load() {
  loading.value = true;
  loadError.value = '';
  try {
    // 1) 元数据（失败不阻断：走对象键兜底）
    try {
      const env = await getApi<any>(`${base.value}/GetFields?kind=${props.fieldsKind}`);
      const fields = extractMetaFields(unwrap(env));
      if (fields.length) {
        metaFields.value = fields;
        metaLoaded.value = true;
      }
    } catch {
      metaLoaded.value = false;
    }

    // 2) 单对象当前值
    const env = await getApi<Record<string, any>>(base.value);
    const obj = unwrap(env) || {};
    rawObject.value = { ...obj };

    if (items.value.length) {
      fillModel(obj);
    } else {
      // 兜底：按返回对象键 + JS 类型动态推断（未知 schema 也能先跑起来）
      for (const [k, v] of Object.entries(obj)) {
        rawObject.value[k] = v;
        model[k] = v;
      }
    }
    activeTab.value = groups.value[0]?.category ?? '';
  } catch (e: any) {
    loadError.value = e?.message || '加载配置失败';
  } finally {
    loading.value = false;
  }
}

async function save() {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) return;

  saving.value = true;
  try {
    // 整对象回传：raw（GET 全量）打底，表单值覆盖。绝不能只发 model——
    // 未携带的 String 列会被后端 Copy(obj, false) 写成 null。
    const payload = { ...rawObject.value, ...model };
    if (props.saveMethod === 'POST') await postApi(saveUrl.value, payload);
    else await putApi(saveUrl.value, payload);
    ElMessage.success(t('配置已保存'));
    await load();
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败');
  } finally {
    saving.value = false;
  }
}

onMounted(load);

defineExpose({ load, save });
</script>

<style scoped>
.config-view {
  max-width: 860px;
}
.config-alert {
  margin-bottom: 16px;
}
.config-tabs :deep(.el-tabs__header) {
  margin-bottom: 16px;
}
.config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 24px;
}
.config-tip {
  grid-column: 1 / -1;
  margin-top: 2px;
  font-size: 12px;
  line-height: 18px;
  color: var(--el-text-color-placeholder);
}
.config-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}
@media (max-width: 767px) {
  .config-grid {
    grid-template-columns: 1fr;
  }
}
</style>
