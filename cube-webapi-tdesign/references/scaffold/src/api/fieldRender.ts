/**
 * 字段渲染器 —— 把后端 DataField 翻译成 TDesign 控件定义
 * 落地为 src/api/fieldRender.ts。规则表见 references/field-renderers.md。
 *
 * 本文件贯彻两大核心规则（详见 references/field-renderers.md §3、§7）：
 *  1) 字段映射（xxxID 双模式）：列表一律显示“映射后的名称”，表单一律用“映射源”渲染下拉。
 *  2) 组件/页面选型（元数据驱动）：ListPage 用哪种表格、表单用哪种控件，全部由后端字段集合决定。
 *
 * ★★ 布尔键判定规则（极易踩坑，务必按此写）：
 *   一律写 `f.xxx === true`；**不要写 `f.xxx === false`，也不要依赖「键缺失」做判断**。
 *
 *   【权威依据】Cube 源码 `NewLife.CubeNC/ViewModels/DataField.cs`：
 *     `Nullable` / `PrimaryKey` / `ReadOnly` / `Visible` / `Required` 均为**非空 `Boolean` 值类型**，
 *     `System.Text.Json` 默认**不忽略 false**（全仓仅 `AiController.cs` 设 WhenWritingNull，只忽略 null）
 *     ⇒ 这些键在**本框架自带控制器**的 GetPage 响应中**恒下发**。
 *   实测抓包 `userpage.json`：129 个字段描述符**全部显式带**
 *     `"nullable":false,"required":false,"primaryKey":false,"readOnly":false`。
 *   【已废弃的错误断言】曾据一次抓包（只看 `primaryKey:true` 那一个字段）误判为
 *     「Cube 序列化时省略取值为 false 的布尔属性」，并据此推出「键缺失即 false」
 *     「推必填只能用 `nullable !== true`」。**该断言已被证伪：本框架的键并不省略。**
 *     同源错误：频次统计 `nullable` 387 / `required` 0 被误读成「键出现次数」，
 *     实为「取值为 true 的次数」（若是键出现次数则应为 1452 = 100%）。
 *
 *   ⚠️ 但「恒下发」只对**本框架自带控制器**成立。一旦后端换成自研控制器 / 精简 DTO /
 *     第三方实现，`nullable`、`required` **可能整键缺失**——故必填判据必须对
 *     「未下发」给出明确兜底，且兜底方向是**宽松（不必填）**，见下方 `inferRequired`。
 *
 *   ★★★ 必填判据（**三级判定**，2026-09-23 收敛）：
 *     ① `required === true`                              → **必填**
 *     ② 否则 `nullable === false`（明确 NOT NULL）        → **必填**
 *     ③ `nullable === true` 或**未下发（null·undefined）** → **不必填（默认可空）**
 *     ⇒ 一句话：**只有后端明确说「必填」或「不允许为空」才必填；没明说的，一律按可空处理。**
 *   其余布尔位（`primaryKey` / `readOnly` / `visible`）仍严格 `=== true`。
 *   ⚠️ `nullable` 是**唯一例外**：它需区分「未下发」这第三态，故判据写作 `!== false`
 *     （未下发视同 `true` = 可空）。这是唯一非 `=== true` 的布尔位，勿照搬给其它键。
 *   注：`length`/`maxWidth`/`textAlign`/`dataAction`/`header`/`headerTitle` **不在 `DataField.cs`**，
 *   而属 `NewLife.CubeNC/ViewModels/ListField.cs`，抓包为**多源合并视图**，TS 侧仍按可选声明。
 */
import type { DataField } from './useEntityResource';
import { camel } from './useEntityResource';
import { Image, Link, Icon } from 'tdesign-vue-next';

export type FieldControl =
  | 'input'
  | 'textarea'
  | 'number'
  | 'switch'
  | 'date'
  | 'datetime'
  | 'select'
  | 'multi-select'
  | 'tree-select'
  | 'email'
  | 'tel'
  | 'html'
  | 'image'
  | 'file' // itemType=file：文件上传（t-upload theme=file），值存 URL 字符串
  | 'color' // itemType=color：颜色选择器（t-color-picker），值存色值字符串
  | 'icon' // itemType=icon：图标选择器，值存图标名字符串
  | 'url' // itemType=url：网址输入（t-input type=url，校验 {type:'url'}）
  | 'json' // itemType=json：JSON 编辑器（无第三方库时退化为 t-textarea，待接编辑器）
  | 'markdown' // itemType=markdown：Markdown 编辑器（无第三方库时退化为 t-textarea）
  | 'lov-table' // itemType=lovTable / singleSelect(lovCode=List.*)：LOV 弹窗表格单选
  | 'lov-table-multi' // itemType=lovTableMulti / multipleSelect(lovCode=List.*)：LOV 弹窗表格多选
  | 'daterange' // itemType=daterange / 搜索栏 DateTime 字段：日期范围，提交 dtStart/dtEnd
  | 'datetimerange'; // itemType=datetimerange：日期时间范围，提交 dtStart/dtEnd

// ---------- 字段展示行为（元数据属性 → 前端行为）----------

/**
 * 字段展示行为：由后端元数据属性推导，**各属性语义独立，不可互相推导**。
 */
export interface FieldBehavior {
  /** 界面是否必填（加校验规则 + 红星） */
  required: boolean;
  /** 是否只读（控件禁用，值只展示） */
  readOnly: boolean;
  /** 是否允许为空：仅「明确 NOT NULL（`nullable === false`）」为 false；`true` / 未下发 均为 true */
  nullable: boolean;
  /** 是否主键（主键由系统维护，表单/列表通常排除） */
  primaryKey: boolean;
}

/**
 * ★【审计字段铁律 A1】后端自动维护的审计列 —— **列表/详情可展示，新增/编辑表单不显示、不可修改、提交不下发**。
 *
 * 覆盖字段（大小写不敏感，`ID`/`Id`/`Ids` 后缀与 `Name` 变体由归一化处理，无需逐一列举）：
 *   `CreateUser` / `CreateUserID` / `CreateIP` / `CreateTime`
 *   `UpdateUser` / `UpdateUserID` / `UpdateIP` / `UpdateTime`
 *
 * 判定方式：字段名转小写 → 剥尾部复数 `s`（`createuserids`→`createuserid`）→
 * 再剥尾部 `id` / `name` 后缀得**基名**（`createuser` / `updateuser` …）比对白名单；
 * `createtime` / `createip` 这类本身即基名的直接命中。
 *
 * 为什么不能只按固定几个全名比对（踩过）：
 *   - `Meta` 除真实列 `CreateUserID` 外，还会下发**映射变体** `CreateUserName` / `UpdateUserName`
 *     （`mapField` 指向 `CreateUserID`），以及自研控制器可能给的复数 `CreateUserIds`；
 *   - 换一套后端命名（`Creator`/`Modifier`）就要改一次名单 → 故按**基名**而非全名判定。
 *
 * 为什么必须挡在**前端渲染层**而不是后端：`Meta` 如实下发这些列是正确行为（列表/详情要用），
 * 若靠给实体加 `[ReadOnly]` 来隐藏，会连带毁掉接口的其它消费者 → 约束只能落在这里。
 */
const AUDIT_BASE_NAMES = new Set([
  'createuser', 'createtime', 'createip',
  'updateuser', 'updatetime', 'updateip',
]);

/** 从字段名归一化出「审计基名」；非审计字段返回空串 */
function auditBaseName(raw: unknown): string {
  let n = String(raw ?? '').trim().toLowerCase();
  if (!n) return '';
  // 复数后缀（多值映射字段）：createuserids → createuserid
  if (n.endsWith('s')) n = n.slice(0, -1);
  // 属性后缀：createuserid → createuser；createtime / createip 无后缀，不在此列
  for (const suf of ['name', 'id']) {
    if (n.endsWith(suf)) {
      const base = n.slice(0, -suf.length);
      if (AUDIT_BASE_NAMES.has(base)) return base;
    }
  }
  // 自身即基名（createtime / createip）
  return AUDIT_BASE_NAMES.has(n) ? n : '';
}

/**
 * 是否为审计字段（后端自动维护的创建/更新人、时间、IP）。
 *
 * 支持传 `DataField` 或裸字段名字符串；传对象时**连带检查 `mapField`**，
 * 以覆盖 `CreateUserName`（映射自 `CreateUserID`）这类虚拟字段。
 * 供 `buildFormItems`（表单过滤）/ `buildFormRules`（不生成校验）/ `useLookups`（不拉外键字典）
 * 共用，**禁止各处再写私有副本**——历史上 `useLookups` 就有一份更窄的实现，
 * 导致「表单可改审计列」与「白拉外键字典」两个问题各自为政。
 */
export function isAuditField(f: DataField | string | null | undefined): boolean {
  if (f == null) return false;
  if (typeof f === 'string') return !!auditBaseName(f);
  if (auditBaseName((f as DataField).name)) return true;
  const mapped = (f as DataField).mapField;
  return mapped ? !!auditBaseName(mapped) : false;
}

/**
 * 推导字段的展示行为。
 *
 * **必填判定（三级，关键且易错）**：
 *  - `required === true` → 必填（后端 UI 层明确要求）；
 *  - 否则由 `inferRequired` 用 `nullable` 推断：`nullable === false`（明确 NOT NULL）→ 必填；
 *  - `nullable === true` 或**未下发** → 不必填（**缺省宽松**，见文件头判据表）。
 *
 *  > ★ 为何「未下发」判可空：本框架虽恒下发布尔键，但自研控制器 / 精简 DTO 常整键缺失。
 *  > 若把「未下发」当必填，表单会被一堆后端从未声明要求的字段卡死。
 *  > ⚠️ 历史实现 `if (nullable === true) return false; … return true;` 把「未下发」
 *  > 兜底成必填，**已废弃**（2026-09-23 按用户要求改为宽松兜底）。
 *
 *  > 为何不把 `required === false` 当作「明确不必填」：实测本框架对全部字段都下发
 *  > `required:false`（1452 个描述符里 0 个 true），若照此判定则连 `Name` 这类
 *  > 业务必填项都不校验。故 `required` 只在为 `true` 时生效，其余交给 `nullable` 推断。
 */
export function resolveFieldBehavior(f: DataField): FieldBehavior {
  const required = f.required === true ? true : inferRequired(f);
  return {
    required,
    // 只读：后端显式声明 ∪ 审计字段（后端自动维护，界面一律不可编辑）
    readOnly: f.readOnly === true || isAuditField(f),
    // 是否允许为空：仅「明确 false（NOT NULL）」视为不可空；true / 未下发(null·undefined) 均视为可空。
    // 与 inferRequired 同源（均为「未下发=宽松」）；本框架恒下发，故对它行为不变。
    nullable: f.nullable !== false,
    primaryKey: f.primaryKey === true,
  };
}

/**
 * `required !== true` 时用 `nullable` 推断是否必填（**缺省宽松**）。
 * 排除主键/自增/只读/系统维护字段，避免把审计字段误判为用户必填。
 *
 * ★ 判据（2026-09-23 收敛）：**只有「明确不允许为空」才推断为必填**——
 *   - `nullable === false`（显式 NOT NULL）→ 必填；
 *   - `nullable === true` 或 **未下发（null / undefined）** → 不必填。
 *   即「后端没指定是否可为空」时，一律按**允许为空**处理，不加必填校验。
 *   （`nullable` 需区分第三态，故此处用 `!== false`——这是文件头「布尔位一律 `=== true`」
 *     的唯一例外；本框架恒下发，故对其行为与旧实现完全一致。）
 */
function inferRequired(f: DataField): boolean {
  if (f.nullable !== false) return false; // 可空 / 未下发 → 不必填（缺省宽松）
  if (f.primaryKey || f.isIdentity) return false; // 主键/自增由系统生成
  if (f.readOnly === true) return false; // 只读字段无需用户填写
  if (isAuditField(f)) return false; // 审计字段由后端自动赋值（判据与表单过滤同源）
  return true; // 仅「明确 NOT NULL」且非系统维护字段 → 必填
}

// ---------- 字段分类辅助 ----------

/** 以 ID/Id 结尾的字段名后缀 */
const ID_SUFFIXES = ['ID', 'Id'];
/** 以 IDs/Ids 结尾（复数）→ 多值外键 → 多选下拉 */
const IDS_SUFFIXES = ['IDs', 'Ids'];

/**
 * `mapField` 的**双语义**判别（Cube 同一属性承载两种含义，极易误判）：
 *  ① 虚拟映射字段：[Map(nameof(ClassID), typeof(Class), "ID")] → mapField="ClassID"（真实字段名）
 *  ② 枚举字典串：  [Map("1=男,2=女")]                          → mapField="1=男,2=女"（k=v 字典串）
 * 判别法：含 `=` 或 `,`（含中文逗号）⇒ ②；纯标识符 ⇒ ①。
 *
 * ⚠️ 反向规则不可用：**不能**因为「同组字段集里找不到该名字」就判成字典串 ——
 * GetPage 的 list/addForm 只下发虚拟名称列（WarehouseName），目标列（WarehouseID）
 * 不在同组，按此误判会让外键退化成文本框。
 */
const MAP_DICT_SHAPE = /[=,，]/;

/**
 * 是否为“映射字段”：字段名以 ID/Id 结尾，且不是自身主键/自增。
 * 如 StatusID、CategoryID、CreateUserID、ParentID 都算；实体自身的 Id 不算。
 */
export function isIdField(f: DataField): boolean {
  if (f.primaryKey || f.isIdentity) return false;
  return ID_SUFFIXES.some((s) => f.name.endsWith(s));
}

/**
 * 是否为“多值映射字段”：字段名以 IDs/Ids 结尾（如 RoleIds、DataDepartmentIds）。
 * 这类字段在库中以逗号分隔字符串存储（typeName 为 String），表单应渲染多选下拉。
 */
export function isIdsField(f: DataField): boolean {
  if (f.primaryKey || f.isIdentity) return false;
  return IDS_SUFFIXES.some((s) => f.name.endsWith(s));
}

/**
 * 是否为“映射字段”：**`mapField` 属性非空即为映射字段**，该属性值就是**原始字段名称**。
 * 如 TenantName(mapField=TenantId)、RoleNames(mapField=RoleIds)、ParentName(mapField=ParentID)。
 * 映射字段一律用下拉列表展示，选项来自原始字段的关联源。
 */
export function isMappedField(f: DataField): boolean {
  const m = f.mapField && String(f.mapField).trim();
  // ★ 字典串形态（"1=男,2=女"）**不是**映射字段：走 dataSource/字典通道，见 MAP_DICT_SHAPE
  return !!m && !MAP_DICT_SHAPE.test(m);
}

/** `mapField` 是否为「枚举字典串」形态（如 `"1=男,2=女"`）—— 此时它不是外键映射字段 */
export function isMapDictField(f: DataField): boolean {
  const m = f.mapField && String(f.mapField).trim();
  return !!m && MAP_DICT_SHAPE.test(m);
}

/** 取映射字段指向的原始字段名（即 mapField 值）；非映射字段返回空串 */
export function mappedFieldName(f: DataField): string {
  return isMappedField(f) ? String(f.mapField).trim() : '';
}

/**
 * 该字段是否“指向”某个外键：字段名本身是 xxxID/xxxIDs，或它是映射字段（mapField 非空）。
 * 实测所有 mapField 值均以 ID/Id/IDs/Ids 结尾（TenantId/RoleIds/ParentID…），
 * 但按“mapField 非空即映射”的契约，此处不再要求后缀匹配。
 */
export function isForeignRef(f: DataField): boolean {
  return isIdField(f) || isIdsField(f) || isMappedField(f);
}

/** 映射字段（TenantName）的 mapField 是否指向外键字段（TenantId / RoleIds） */
export function refersToForeignKey(f: DataField): boolean {
  const m = f.mapField;
  if (!m) return false;
  return ID_SUFFIXES.some((s) => m.endsWith(s)) || IDS_SUFFIXES.some((s) => m.endsWith(s));
}

/**
 * 取外键基名（去 ID/IDs 后缀），用于 lookups 字典键：
 * CategoryID → Category、RoleIds → Role、ProductTypeId → ProductType。
 *
 * **映射字段（mapField 非空）一律以原始字段名（mapField 值）为准**：
 * TenantName(mapField=TenantId) → Tenant、RoleNames(mapField=RoleIds) → Role。
 */
export function lookupBaseName(f: DataField): string {
  // LOV 实体列表（lovCode=List.{area}.{controller}）：基名取 controller，
  // 列表/详情回显名称时按此基名查 lookups（如 List.CubeDemo.Role → 'Role'）。
  const lc = (f.lovCode ?? '').toString().trim();
  if (lc.toLowerCase().startsWith('list.')) {
    const p = parseLovListCode(lc);
    if (p) return p.controller;
  }
  // 映射字段：用 mapField（原始字段名）；否则用自身字段名
  const n = isMappedField(f) && !isIdField(f) && !isIdsField(f) ? mappedFieldName(f) : f.name;
  if (n.endsWith('IDs')) return n.slice(0, -3);
  if (n.endsWith('Ids')) return n.slice(0, -3);
  if (n.endsWith('ID')) return n.slice(0, -2);
  if (n.endsWith('Id')) return n.slice(0, -2);
  return n;
}

/**
 * 基础类型名集合（小写比较）。typeName 不在此集合内 → 判定为**枚举类型名** → 下拉。
 * 实测后端枚举：DepartmentTypes / SexKinds / MenuTypes / DataScopes / RoleTypes。
 */
const PRIMITIVE_TYPES = new Set([
  'int16', 'int32', 'int64', 'int', 'long', 'short', 'byte', 'sbyte',
  'uint16', 'uint32', 'uint64', 'uint', 'ulong', 'ushort',
  'single', 'float', 'double', 'decimal',
  'string', 'boolean', 'bool', 'datetime', 'date', 'time', 'timespan', 'guid',
]);

/** typeName 是否为枚举类型名（非基础类型且非空）→ 该字段应渲染为下拉 */
export function isEnumType(f: DataField): boolean {
  const t = ((f.typeName ?? f.type ?? '') as string).trim();
  if (!t) return false;
  return !PRIMITIVE_TYPES.has(t.toLowerCase());
}

// ---------- LOV（值集）关联源：lovCode 驱动的两种取值方式 ----------

/**
 * 关联源（lovCode）类型：
 *  - `enum`：枚举字典（`lovCode` 形如 `Enum.{命名空间}.{枚举名}`，如
 *    `Enum.CubeDemo.Areas.Test.测试枚举`）→ 走枚举字典接口，前端渲染为下拉/多选下拉。
 *  - `list`：实体列表（`lovCode` 形如 `List.{area}.{controller}`，如 `List.CubeDemo.Role`）
 *    → 走该实体 `Index` 列表弹窗表格选择，渲染为 LOV 弹窗表格（单选/多选）。
 *  - `null`：无显式关联源（纯外键走 useLookups 约定式兜底）。
 *
 * > 这是魔方「值集」字段的两种取值通道：枚举是静态字典（单/多选下拉），实体列表是动态
 * > 数据（弹窗表格）。`singleSelect`/`multipleSelect` 的 `lovCode` 决定走哪条。
 */
export function lovTypeOf(f: DataField): 'enum' | 'list' | null {
  const code = (f.lovCode ?? '').toString().trim();
  if (!code) return null;
  const lower = code.toLowerCase();
  if (lower.startsWith('list.')) return 'list';
  if (lower.startsWith('enum.')) return 'enum';
  // 兜底：未知前缀当作枚举字典
  return 'enum';
}

/**
 * 解析 `List.{area}.{controller}` 形式的 lovCode，得到 LOV 弹窗表格要拉取的实体。
 *  - `List.CubeDemo.Role` → { area: 'CubeDemo', controller: 'Role' }
 *  - 多段命名空间取首段为 area、末段为 controller（中间段并入 area，如
 *    `List.CubeDemo.Areas.Test.Role` → area='CubeDemo/Areas/Test', controller='Role'）。
 * 不含 `List.` 前缀或不足两段 → 返回 null。
 */
export function parseLovListCode(code: string): { area: string; controller: string } | null {
  const parts = code.split('.').filter(Boolean);
  if (parts.length && parts[0].toLowerCase() === 'list') parts.shift();
  if (parts.length < 2) return null;
  const controller = parts.pop() as string;
  const area = parts.join('/');
  return { area, controller };
}

// ---------- 组件选型（元数据驱动，见 field-renderers.md §7）----------

export type ListComponent = 'flat' | 'tree';

/** 列表组件选型：依据 list 字段集合判定用普通表还是树形表 */
export function selectListComponent(fields: DataField[]): ListComponent {
  return isTreeSchema(fields) ? 'tree' : 'flat';
}

/** 外键取值类型（整型 / Guid）：String 型、名带 Id 后缀的字段不在此列 */
const FOREIGN_KEY_VALUE_TYPES = new Set([
  'int16', 'int32', 'int64', 'int', 'long', 'short', 'byte', 'sbyte',
  'uint16', 'uint32', 'uint64', 'uint', 'ulong', 'ushort', 'guid',
]);

/**
 * 单值外键选型闸门：字段名虽以 ID/Id 结尾，但必须再满足其一才判为外键下拉——
 *   ① 带显式选项源：`map` / `dataSource` / `lovCode`；
 *   ② 值为整型或 Guid（约定式外键，前端靠 useLookups 兜底取选项）。
 * 由此避免把 `OAuthConfig.AppId`（「应用标识」，String 型、名带 Id 后缀却非外键）
 * 这类普通字符串字段误渲染成无选项下拉。
 */
export function isSelectableForeignKey(f: DataField): boolean {
  const lc = (f.lovCode ?? '').toString().trim();
  if (f.map || f.dataSource || lc) return true;
  const t = ((f.typeName ?? f.type ?? '') as string).trim().toLowerCase();
  return FOREIGN_KEY_VALUE_TYPES.has(t);
}

/**
 * 表单控件选型（元数据驱动，按优先级自上而下，首个命中即采用）。
 *
 * 1. `itemType` 特化编辑器：html / mail / mobile / image / TimeSpan
 * 2. `typeName === 'Boolean'` → 开关
 * 3. **映射字段（`mapField` 非空）→ 下拉**：原始字段为复数（xxxIDs/xxxIds）
 *    → 多选下拉；为 ParentID → 树形下拉；其余 → 单选下拉
 * 4. 字段名 `xxxIDs/xxxIds`（复数外键）→ 多选下拉
 * 5. `typeName` 为枚举类型名（非基础类型）→ 单选下拉
 * 6. 字段名 `xxxID/xxxId` **且**过值类型闸门（带 `map`/`dataSource`/`lovCode`，或值为
 *    整型/Guid）：ParentID → 树形下拉；其余 → 单选下拉；未过闸门则落回第 8 条
 * 7. 有 `map`/`dataSource` → 单选下拉
 * 8. 按基础 `typeName` 兜底：DateTime/数字/长文本/输入
 */
export function selectFormControl(f: DataField): FieldControl {
  // 1) itemType 特化编辑器（按优先级自上而下，首个命中即采用）
  const it = (f.itemType ?? '').toString().trim().toLowerCase();
  if (it === 'html') return 'html';
  if (it === 'mail') return 'email';
  if (it === 'mobile') return 'tel';
  if (it === 'image') return 'image';
  if (it === 'file') return 'file';
  if (it === 'color') return 'color';
  if (it === 'icon') return 'icon';
  if (it === 'url') return 'url';
  if (it === 'json') return 'json';
  if (it === 'markdown') return 'markdown';
  // LOV 弹窗表格选择（itemType 显式指定）
  if (it === 'lovtable') return 'lov-table';
  if (it === 'lovtablemulti') return 'lov-table-multi';
  // 日期范围（搜索栏常用）：提交 dtStart/dtEnd（后端 Search 统一按 MasterTime 过滤）
  if (it === 'daterange') return 'daterange';
  if (it === 'datetimerange') return 'datetimerange';
  // singleSelect / multipleSelect：有 lovCode=List.* → LOV 弹窗表格；否则下拉
  if (it === 'singleselect' || it === 'multipleselect') {
    const lov = lovTypeOf(f);
    if (lov === 'list') return it === 'multipleselect' ? 'lov-table-multi' : 'lov-table';
    return it === 'multipleselect' ? 'multi-select' : 'select';
  }

  // 2) Boolean → 开关
  const tn = ((f.typeName ?? f.type ?? '') as string).trim();
  const t = tn.toLowerCase();
  if (t === 'boolean' || t === 'bool') return 'switch';

  // 3) 映射字段（mapField 非空）→ 下拉；按原始字段名细分控件类型
  if (isMappedField(f)) {
    const src = mappedFieldName(f);
    if (IDS_SUFFIXES.some((s) => src.endsWith(s))) return 'multi-select';
    if (src.toLowerCase() === 'parentid') return 'tree-select';
    return 'select';
  }

  // 4) 复数外键 xxxIDs/xxxIds → 多选下拉
  if (isIdsField(f)) return 'multi-select';

  // 5) 枚举类型名（非基础类型）→ 单选下拉
  if (isEnumType(f)) return 'select';

  // 6) 单值外键 xxxID/xxxId：还需过「值类型闸门」（带选项源或整型/Guid）才判下拉
  if (isIdField(f) && isSelectableForeignKey(f)) {
    return f.name.toLowerCase() === 'parentid' ? 'tree-select' : 'select';
  }

  // 7) 枚举/字典选项源（含 mapField 字典串形态）
  if (f.map || f.dataSource || isMapDictField(f)) return 'select';

  // 8) 基础类型兜底
  if (t.includes('datetime')) return 'datetime';
  if (t === 'date') return 'date';
  if (t === 'timespan') return 'input'; // 时长：暂无专用控件，退化为输入
  if (['int16', 'int32', 'int64', 'int', 'long', 'short', 'byte', 'sbyte',
       'uint16', 'uint32', 'uint64', 'uint', 'ulong', 'ushort',
       'single', 'float', 'double', 'decimal'].includes(t)) return 'number';
  if (t === 'string' && (f.length || 0) > 200) return 'textarea';
  return 'input';
}

/** 兼容旧名 controlOf → 委托 selectFormControl */
export function controlOf(f: DataField): FieldControl {
  return selectFormControl(f);
}

/**
 * 是否为「日期范围」控件（daterange / datetimerange）。
 * 这类控件的值是 `[start, end]` 两元数组，与单值控件的读写语义不同：
 *  - 搜索栏（ListSearchBar）：拆成后端 `dtStart` / `dtEnd` 两个查询参数（后端 Search 按 MasterTime 过滤）；
 *  - 表单页（FormDialog）：实体只有一列，按逗号分隔字符串存储（见 serializeRangeValue）。
 */
export function isRangeControl(ctrl: FieldControl): boolean {
  return ctrl === 'daterange' || ctrl === 'datetimerange';
}

// ---------- 字段映射（xxxID 双模式，见 field-renderers.md §3）----------

/** lookups：外键关联源字典，键为 lookupBaseName（去 ID 后缀），值为 { 原始值: 显示名 } */
export type LookupMap = Record<string, Record<string, string>>;

/**
 * 在 lookups 中按基名（大小写不敏感）取字典：兼容 PascalCase(Parent) 与 camelCase(parent) 两种后端命名，
 * 避免“键大小写不匹配”导致外键/ParentID 列回显不出名称。
 */
function lookupDict(lookups: LookupMap | undefined, base: string): Record<string, string> | undefined {
  if (!lookups || !base) return undefined;
  const t = base.toLowerCase();
  const hit = Object.keys(lookups).find((k) => k.toLowerCase() === t);
  return hit ? lookups[hit] : undefined;
}

/** 字典串解析缓存（同一 mapField 串被列表/表单/详情多处调用，避免重复解析） */
const DICT_CACHE = new Map<string, Record<string, string> | null>();

/**
 * 解析 [Map] 字典源串：`"1=男,2=女"` → `{ '1':'男', '2':'女' }`（支持中文逗号，带缓存）。
 * 仅当串内出现 `=`/`,` 时才成立，否则返回 null（纯标识符是字段名，不是字典）。
 */
export function parseMapSource(src: string): Record<string, string> | null {
  if (!src) return null;
  const cached = DICT_CACHE.get(src);
  if (cached !== undefined) return cached;
  if (!MAP_DICT_SHAPE.test(src)) {
    DICT_CACHE.set(src, null);
    return null;
  }
  const dict: Record<string, string> = {};
  for (const part of src.split(/[,，]/)) {
    const p = part.trim();
    if (!p) continue;
    const i = p.indexOf('=');
    if (i <= 0) continue;
    const k = p.slice(0, i).trim();
    if (k) dict[k] = p.slice(i + 1).trim();
  }
  const result = Object.keys(dict).length ? dict : null;
  DICT_CACHE.set(src, result);
  return result;
}

/**
 * 把后端下发的 `dataSource` **归一为 {value,label}[]**，兼容两种形态：
 *  - 数组 `[{text,value}]` / `[{label,value}]`（部分 Cube 变体）
 *  - 字典 `{"1":"入库"}` / `{"1":{label:"入库"}}`（本后端枚举 [Description] 通道）
 * ⚠️ 不可直接 `dataSource.map()`：Record 形态没有 `map`，会抛 TypeError 白屏。
 */
export function dictEntries(ds: unknown): { value: string | number; label: string }[] {
  if (!ds) return [];
  if (Array.isArray(ds)) {
    return ds
      .filter((d) => d != null)
      .map((d: any) => ({ value: d.value ?? d.key, label: String(d.text ?? d.label ?? d.value ?? '') }));
  }
  if (typeof ds === 'object') {
    return Object.entries(ds as Record<string, any>).map(([k, v]) => ({
      value: k,
      label:
        v != null && typeof v === 'object'
          ? String((v as any).label ?? (v as any).text ?? (v as any).value ?? k)
          : String(v),
    }));
  }
  return [];
}

/** 枚举/字典 → 下拉选项（映射源）。优先级：map → dataSource（双形态）→ mapField 字典串 */
export function toOptions(f: DataField): { value: string | number; label: string }[] {
  if (f.map) return Object.entries(f.map).map(([value, label]) => ({ value, label }));
  const ds = dictEntries(f.dataSource);
  if (ds.length) return ds;
  if (isMapDictField(f)) {
    const d = parseMapSource(String(f.mapField).trim());
    if (d) return Object.entries(d).map(([value, label]) => ({ value, label }));
  }
  return [];
}

/**
 * Index 保留参数名：搜索条件与之同名会被后端**当作分页/排序参数**，而不是业务过滤条件。
 * 实测 `?sort=1` 会让列表返回 **0 行**（后端按排序列解释）；工程 mock 的 Role/Department/Menu
 * 恰好都有 `sort` 字段，一旦按字段名直发即命中该陷阱。
 * 故拼装查询参数前必须按小写过滤掉保留字（见 ListPage.buildSearchParams）。
 */
export const RESERVED_PARAMS = new Set([
  'q', 'pageindex', 'pagesize', 'sort', 'orderby', 'desc', 'asc', 'format', 'token', 'fields',
]);

/**
 * 是否为多值字段：自身字段名以 `IDs/Ids` 结尾，或作为映射字段其原始字段（mapField）
 * 以 `IDs/Ids` 结尾（如 RoleNames → RoleIds）。多值以逗号分隔字符串存储。
 */
export function isMultiValue(f: DataField): boolean {
  if (isIdsField(f)) return true;
  const src = mappedFieldName(f);
  return !!src && IDS_SUFFIXES.some((s) => src.endsWith(s));
}

/**
 * 解析下拉选项（映射源解析顺序）：
 *   1) field.map（值→名 字典，同时充当选项）
 *   2) field.dataSource（{text,value}[] 选项源）
 *   3) lovOptions[lovCode]：由 LovController `Meta` 拉取的**权威枚举值集**（lovCode=Enum.*）
 *   4) lookups[关联源基名]：由页面/前端异步拉取的 id→名 字典
 *      —— 映射字段（mapField 非空）用**原始字段名**取基名（TenantName → Tenant）
 * 四者皆无则返回空（此时该字段在表单中退化为普通输入或隐藏，由页面策略决定）。
 */
export function resolveOptions(
  f: DataField,
  lookups?: LookupMap,
  lovOptions?: Record<string, { value: string | number; label: string }[]>,
): { value: string | number; label: string }[] {
  const base = toOptions(f);
  if (base.length) return base;
  // LovController 枚举值集（lovCode=Enum.*）优先于约定式 lookups
  if (f.lovCode && lovOptions) {
    const code = String(f.lovCode).trim();
    const opts = lovOptions[code];
    if (opts && opts.length) return opts;
  }
  // 通道1：官方 /Cube/Lookup 枚举字典（按枚举类型名解析，存于 lookups[f.typeName]）。
  // 覆盖未配 lovCode 的纯枚举字段（sex/role/enable 等无实体表的静态字典）。
  if (isEnumType(f) && !f.lovCode && !f.map && !f.dataSource && lookups) {
    const ed = lookupDict(lookups, f.typeName ?? '');
    if (ed) return Object.entries(ed).map(([value, label]) => ({ value, label }));
  }
  if (isForeignRef(f) && lookups) {
    const dict = lookupDict(lookups, lookupBaseName(f));
    if (dict) return Object.entries(dict).map(([value, label]) => ({ value, label }));
  }
  return [];
}

/**
 * 列表回显（xxxID 一律显示映射名称，绝不显示原始 ID 数值）：
 *   1) field.map[value]
 *   2) field.dataSource 中 value 对应的 text
 *   3) lovOptions[lovCode]：由 LovController `Meta` 拉取的**权威枚举值集**（lovCode=Enum.*）
 *   4) lookups[关联源基名][value]
 * 都没有则返回原值（通常是无法解析的外键，页面可选择隐藏该列）。
 */
export function labelOf(
  f: DataField,
  value: unknown,
  lookups?: LookupMap,
  lovOptions?: Record<string, { value: string | number; label: string }[]>,
): unknown {
  if (value == null) return value;
  if (f.map) return f.map[String(value)] ?? value;
  const ds = dictEntries(f.dataSource);
  if (ds.length) {
    const hit = ds.find((d) => String(d.value) === String(value));
    if (hit) return hit.label;
  }
  if (isMapDictField(f)) {
    const d = parseMapSource(String(f.mapField).trim());
    const hit = d?.[String(value)];
    if (hit != null) return hit;
  }
  // LovController 枚举值集（lovCode=Enum.*）优先于约定式 lookups
  if (f.lovCode && lovOptions) {
    const code = String(f.lovCode).trim();
    const opts = lovOptions[code];
    if (opts && opts.length) {
      if (isMultiValue(f)) {
        const parts = String(value)
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 1) {
          return parts
            .map((p) => opts.find((o) => String(o.value) === p)?.label ?? p)
            .join('、');
        }
      }
      const hit = opts.find((o) => String(o.value) === String(value));
      if (hit) return hit.label;
    }
  }
  // 通道1：官方 /Cube/Lookup 枚举字典（按枚举类型名解析，存于 lookups[f.typeName]）
  if (isEnumType(f) && !f.lovCode && !f.map && !f.dataSource && lookups) {
    const ed = lookupDict(lookups, f.typeName ?? '');
    if (ed) {
      const hit = ed[String(value)];
      if (hit != null) return hit;
    }
  }
  if (isForeignRef(f) && lookups) {
    const dict = lookupDict(lookups, lookupBaseName(f));
    if (dict) {
      // 多值外键（RoleIds="1,3,5"）：逐个映射后用顿号拼接
      if (isMultiValue(f)) {
        const parts = String(value)
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        if (parts.length > 1) {
          return parts.map((p) => dict[p] ?? p).join('、');
        }
      }
      return dict[String(value)] ?? value;
    }
  }
  // Boolean 字段在列表里显示为「是/否」，比 true/false 更友好
  const t = ((f.typeName ?? f.type ?? '') as string).toLowerCase();
  if (t === 'boolean' || t === 'bool') {
    if (value === true || value === 1 || value === '1' || value === 'true') return '是';
    if (value === false || value === 0 || value === '0' || value === 'false') return '否';
  }
  return value;
}

// ---------- 树形（见 field-renderers.md §4）----------

/**
 * 树形判定：传入**全部字段组聚合**（list + addForm + editForm + detail + search），
 * 命中任一即树形：
 *  1) 存在名为 ParentID 的字段（不区分大小写）；
 *  2) 存在 `mapField === ParentID` 的**映射字段**（如 ParentName —— 列表列用映射名称显示
 *     父级，但 ParentID 本身可能不在 list 组、只在表单/搜索组出现）。
 * 只查 list 组会漏判：NewLife.Cube 常把 ParentID 从 list 列隐藏、仅以 ParentName 映射列展示。
 */
export function isTreeSchema(fields: DataField[]): boolean {
  return fields.some(
    (f) =>
      f.name.toLowerCase() === 'parentid' ||
      String(f.mapField ?? '').toLowerCase() === 'parentid',
  );
}

/**
 * 扁平数组（含 parentID）→ 树（带 children）。
 *
 * **归一化（关键，修复真实后端树状显示失效）**：
 * NewLife.Cube 真实后端常返回 **PascalCase** 字段名（ID/ParentID/Name），
 * 而前端列 colKey、t-table 的 `row-key="id"`、t-tree-select 的 value/label
 * 均按 **camelCase**（id/parentID/name）访问。
 * 若直接按 'parentID' 取父键会得到 undefined，导致所有节点都被判为根节点
 * → 树塌成平铺（用户看到的“表没树状显示”）。
 * 故此处先把每行 key 归一到 camelCase（同时兼容 PascalCase/混合命名），
 * 保证父子链接、row-key、列回显三者一致。返回新对象，不改动原始 rows（避免污染编辑回填）。
 */
export function buildTree(rows: any[], idKey = 'id', parentKey = 'parentID'): any[] {
  if (!rows.length) return [];
  // 归一化每行 key 为 camelCase（兼容后端 PascalCase / 混合命名）
  const nodes = rows.map((r) => {
    const o: Record<string, any> = {};
    for (const k of Object.keys(r)) o[camel(k)] = r[k];
    return o;
  });
  const childrenMap = new Map<any, any[]>();
  const roots: any[] = [];
  for (const r of nodes) {
    const pid = r[parentKey];
    if (pid == null || pid === '' || pid === 0) roots.push(r);
    else {
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid)!.push(r);
    }
  }
  const link = (node: any) => {
    const c = childrenMap.get(node[idKey]);
    if (c) {
      node.children = c;
      c.forEach(link);
    }
  };
  roots.forEach(link);
  return roots;
}

/** 树节点 → t-tree-select 数据格式（排除自身，避免选自己为父） */
export function toTreeSelectData(nodes: any[], excludeId?: string | number): any[] {
  return nodes
    .filter((n) => excludeId == null || String(n[idName(n)]) !== String(excludeId))
    .map((n) => ({
      label: n.name ?? n[idName(n)],
      value: n[idName(n)],
      children: n.children ? toTreeSelectData(n.children, excludeId) : undefined,
    }));
}
function idName(n: any): string {
  return 'id' in n ? 'id' : Object.keys(n).find((k) => k.toLowerCase() === 'id') ?? 'id';
}

// ---------- 单元格视图模型（列表 / 详情共用单源，见 field-renderers.md §10）----------

/**
 * 单元格渲染类型。**列表页（buildColumns）与详情抽屉（DetailDrawer）共用这一套判定**，
 * 避免出现「表单已用下拉、列表仍显示裸值」这种三端不一致。
 *
 * 为什么要有这一层：`labelOf` 只回答「这个值映射成什么文字」，回答不了
 * 「这一格该用什么组件/什么形态」。于是列表只判 `isMapped` 就渲染，导致日期显示
 * `2026-12-01 00:00:00`、空日期显示 `0001-01-01 00:00:00`、超长摘要整段铺开、
 * 手机号不可点拨——这些都是「显示原始值」的具体形态。
 */
export type CellKind =
  | 'empty' // 空值（含 XCode 的 0001-01-01 空日期）→ 「-」
  | 'text' // 原样文本
  | 'password' // itemType=password → 掩码
  | 'image' // itemType=image/avatar → 缩略图
  | 'color' // itemType=color → 色块 + 色值
  | 'file' // itemType=file/attachment → 下载链接
  | 'icon' // itemType=icon → 字体图标
  | 'tags' // 多值（逗号分隔）→ 逐个映射后顿号拼接
  | 'mapped' // 字典命中 → 回显名称
  | 'dict-missing' // 有字典源但值未命中 → 原值 + 灰字提示（不静默显示裸值）
  | 'bool' // 布尔 → 是/否
  | 'date' // 纯日期 → yyyy-MM-dd
  | 'datetime' // 日期时间 → yyyy-MM-dd HH:mm（00:00 省略时间）
  | 'duration' // itemType=TimeSpan（秒）→ 「N天 HH:mm:ss」
  | 'number' // 数值 → 按 scale 定小数位
  | 'mail' // itemType=mail/email → mailto 链接
  | 'tel' // itemType=mobile/phone/fax → tel 链接
  | 'url' // itemType=url → 外链
  | 'html' // itemType=html/richtext/markdown → 列表剥标签取纯文本
  | 'link'; // 行级链接操作列（url 模板，非行值渲染）

/** 单元格视图模型：一个字段 + 一个值 → 「怎么显示」的唯一答案 */
export interface CellView {
  kind: CellKind;
  /** 单值显示文本（tags 时为顿号拼接的合并文本） */
  text: string;
  /** kind=tags 时逐项映射后的标签列表 */
  list: string[];
  /** 原值（image/color/file 需要原文，详情点击放大也用得上） */
  raw: unknown;
}

/** 数值型 typeName 集合（用于判断是否按数字格式化，而非直接 String()） */
const NUMERIC_TYPES = new Set([
  'int16', 'int32', 'int64', 'int', 'long', 'short', 'byte', 'sbyte',
  'uint16', 'uint32', 'uint64', 'uint', 'ulong', 'ushort',
  'single', 'float', 'double', 'decimal',
]);

/**
 * 富文本 → 纯文本（列表单元格用）。只剥标签、压空白，不试图解析 HTML 实体，
 * 因为列表里放的是「看一眼知道大概」，详情页才渲染原始 HTML。
 */
export function stripHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 日期格式化（列表/详情共用）。为什么不交给 TDesign：
 * TDesign 的 `cell` 返回字符串时就是原样输出，`2026-12-01 00:00:00` 会连着时分秒一起显示。
 *
 * 规则：
 *  - 空值 / XCode 基准日期（年 ≤ 1901）→ 空串（由调用方渲染为「-」）
 *  - `withTime=false` → `yyyy-MM-dd`
 *  - `withTime=true`  → `yyyy-MM-dd HH:mm`，**时分均为 00 时退化为纯日期**
 *    （避免「本身就是日期」的列被加上无意义的 00:00）
 *  - 无法解析的字符串原样返回（不吞掉后端可能给的本地化日期）
 */
export function formatDateValue(value: unknown, withTime = false): string {
  if (value == null || value === '') return '';
  if (isEmptyDateValue(value)) return '';

  let d: Date | null = null;
  if (value instanceof Date) {
    d = value;
  } else if (typeof value === 'number') {
    d = new Date(value);
  } else {
    const s = String(value).trim();
    if (/^\d{10}$/.test(s)) d = new Date(Number(s) * 1000);
    else if (/^\d{13}$/.test(s)) d = new Date(Number(s));
    else if (/^\d{4}[-/]\d{1,2}/.test(s)) d = new Date(s.replace(/\//g, '-').replace(' ', 'T'));
  }
  if (!d || Number.isNaN(d.getTime())) return String(value).trim();

  const p = (n: number) => String(n).padStart(2, '0');
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (!withTime) return day;
  const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  return hm === '00:00' ? day : `${day} ${hm}`;
}

/**
 * 时长格式化：Cube 的 `itemType=TimeSpan` 语义是**秒数**（见 ViewHelper.FormatValue 反编译），
 * 直接显示 `7200` 完全无法阅读，这里转成 `2:00:00`；超过一天前缀天数。
 */
export function formatDuration(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? '');
  const neg = n < 0;
  let sec = Math.abs(Math.round(n));
  const day = Math.floor(sec / 86400);
  sec -= day * 86400;
  const h = Math.floor(sec / 3600);
  sec -= h * 3600;
  const m = Math.floor(sec / 60);
  sec -= m * 60;
  const p = (x: number) => String(x).padStart(2, '0');
  const body = `${p(h)}:${p(m)}:${p(sec)}`;
  return `${neg ? '-' : ''}${day ? `${day}天 ` : ''}${body}`;
}

/**
 * 该字段**是否存在可用的选项源**（即「它应该能被映射成名称」）。
 * 用于区分两种「值没变」：
 *  - 没字典 ⇒ 本来就没有名称可显示（原值即真相）
 *  - 有字典但值没命中 ⇒ **字典缺项**（脏数据或值集不全，需要被看见）
 */
export function hasOptionSource(
  f: DataField,
  lookups?: LookupMap,
  lovOptions?: Record<string, { value: string | number; label: string }[]>,
): boolean {
  if (f.map && Object.keys(f.map).length) return true;
  if (dictEntries(f.dataSource).length) return true;
  if (isMapDictField(f)) return true;
  if (f.lovCode) {
    const code = String(f.lovCode).trim();
    if (lovOptions && (lovOptions[code]?.length ?? 0) > 0) return true;
  }
  if (isEnumType(f) && lookups && lookupDict(lookups, f.typeName ?? '')) return true;
  if (isForeignRef(f) && lookups && lookupDict(lookups, lookupBaseName(f))) return true;
  return false;
}

/**
 * 字段名语义兜底：**未声明 `itemType` 时**，按字段名推断「这一格该用什么形态」。
 *
 * 为什么必须有这一层：ATTS 的 `Model.xml` 一个 `itemType` 都没声明（实测 `grep -c itemType` = 0），
 * 魔方 RCL 自带的实体也大多如此——`Mobile`/`Email` 只有 `DataType=String`。若只认 `itemType`，
 * 手机号永远是不可点的纯文本、邮箱永远不能点开写邮件，「组件选择」在缺元数据时静默退化为原样输出。
 * 这是**兜底而非覆盖**：`itemType` 一旦显式声明，一律以 `itemType` 为准（见 resolveCell 第 2 步）。
 *
 * 只推断**语义确定、误判无副作用**的几类（多/少一个 mailto 链接不影响数据理解）；
 * 日期、数值、字典这些**已有类型/元数据权威依据**的，绝不靠字段名猜。
 */
function inferSemanticKind(name: string): 'mail' | 'tel' | 'url' | null {
  const n = name.toLowerCase();
  // 排除常见的「看起来像但语义不同」：mobileDevice / emailTemplate 之类后缀字段
  if (/(device|template|config|setting|log|count|time|date)$/.test(n)) return null;
  if (/(^|_)?(mobile|phone|tel|fax)(no|number)?$/.test(n)) return 'tel';
  if (/(^|_)?(email|mail)(address)?$/.test(n)) return 'mail';
  if (/(^|_)?(url|homepage|website|link)$/.test(n)) return 'url';
  return null;
}

/**
 * **字段 + 值 → 单元格视图模型**（列表与详情的唯一判定入口）。
 *
 * 判定顺序（自上而下，首个命中即采用）：
 *  1. 空值（含空日期）→ `empty`
 *  2. `itemType` 展示型特化：password / image / avatar / attachment / color / file / icon
 *  3. 富文本 html / richtext / markdown → 剥标签
 *  4. 多值（逗号分隔）→ 逐项映射成 tags
 *  5. 字典 / 外键 / 枚举 → mapped；值未命中 → dict-missing
 *  6. Boolean / 开关控件 → bool
 *  7. DateTime / date / TimeSpan → 格式化
 *  8. mail / mobile / url → 可点击
 *  9. 数值 → 按 scale 定小数位
 * 10. 兜底 text
 */
export function resolveCell(
  f: DataField,
  value: unknown,
  lookups?: LookupMap,
  lovOptions?: Record<string, { value: string | number; label: string }[]>,
): CellView {
  const base: CellView = { kind: 'text', text: '', list: [], raw: value };
  const it = (f.itemType ?? '').toString().trim().toLowerCase();
  const tn = ((f.typeName ?? f.type ?? '') as string).trim().toLowerCase();

  // 1) 空值：统一「-」；XCode 的空 DateTime 是 0001-01-01，必须也算空
  const dateLike = tn.includes('datetime') || tn === 'date' || it.startsWith('time');
  if (value == null || value === '' || (dateLike && isEmptyDateValue(value))) {
    return { ...base, kind: 'empty' };
  }

  const raw = String(value);

  // 2) 展示型 itemType（与表单控件无关，纯回显形态）
  if (it === 'password') return { ...base, kind: 'password', text: '••••••' };
  if (isMediaField(f)) return { ...base, kind: 'image', text: raw };
  if (it === 'color') return { ...base, kind: 'color', text: raw };
  if (it.startsWith('file')) return { ...base, kind: 'file', text: raw };
  if (it === 'icon') return { ...base, kind: 'icon', text: raw };

  // 3) 富文本 / Markdown：列表只显示纯文本预览，详情才渲染原 HTML
  if (it === 'html' || it === 'richtext' || it === 'markdown') {
    return { ...base, kind: 'html', text: stripHtml(value) };
  }

  // 4) 多值（"1,3,5"）：逐项映射后「、」拼接；一项都没命中且本来有字典 → 标 dict-missing
  if (isMultiValue(f)) {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) {
      const list = parts.map((x) => String(labelOf(f, x, lookups, lovOptions)));
      return { ...base, kind: 'tags', list, text: list.join('、') };
    }
  }

  // 5) 字典 / 外键：命中回显名称；有字典源却没命中，说明值集缺项，必须显性标记
  const foreign = isForeignRef(f);
  if (hasOptionSource(f, lookups, lovOptions) || foreign) {
    const label = labelOf(f, value, lookups, lovOptions);
    const mapped = label != null && String(label) !== raw;
    return { ...base, kind: mapped ? 'mapped' : 'dict-missing', text: mapped ? String(label) : raw };
  }

  // 6) 布尔
  if (tn === 'boolean' || tn === 'bool' || selectFormControl(f) === 'switch') {
    const truthy = value === true || value === 1 || value === '1' || value === 'true';
    const falsy = value === false || value === 0 || value === '0' || value === 'false';
    if (truthy || falsy) return { ...base, kind: 'bool', text: truthy ? '是' : '否' };
  }

  // 7) 日期 / 时长
  if (it.startsWith('timespan')) return { ...base, kind: 'duration', text: formatDuration(value) };
  if (tn.includes('datetime')) return { ...base, kind: 'datetime', text: formatDateValue(value, true) };
  if (tn === 'date') return { ...base, kind: 'date', text: formatDateValue(value, false) };

  // 8) 联系方式 / 网址：渲染成可点击，避免用户手动复制
  //    itemType 显式声明时以它为准；未声明时按字段名语义兜底（见 inferSemanticKind 说明）。
  const semantic = it ? null : inferSemanticKind(String(f.name ?? ''));
  if (it === 'mail' || it === 'email' || semantic === 'mail') return { ...base, kind: 'mail', text: raw };
  if (it === 'mobile' || it === 'phone' || it === 'fax' || semantic === 'tel') return { ...base, kind: 'tel', text: raw };
  if (it === 'url' || semantic === 'url') return { ...base, kind: 'url', text: raw };

  // 9) 数值：按 scale 定小数位（12.5 + scale=2 → 12.50），其余去掉浮点尾巴
  if (NUMERIC_TYPES.has(tn)) {
    const n = Number(value);
    if (Number.isFinite(n)) {
      const scale = typeof f.scale === 'number' && f.scale > 0 ? f.scale : undefined;
      return { ...base, kind: 'number', text: scale != null ? n.toFixed(scale) : String(n) };
    }
  }

  return { ...base, text: raw };
}

/**
 * 单元格视图模型 → TDesign 表格 cell 的 vnode。
 *
 * ⚠️ TDesign 1.20.x 的 `col.cell` 签名为 `(h, params)`：**第 1 参数是渲染函数 h**，
 * 行数据在 `params.row` 里。切勿写成 `({ row }) => ...`（会把 h 当 params，row 恒为 undefined）。
 */
export function renderCellView(h: any, cv: CellView, f?: DataField): any {
  switch (cv.kind) {
    case 'empty':
      return '-';
    case 'image':
      return h(Image, {
        src: cv.text,
        fit: 'cover',
        style: { width: '48px', height: '48px', borderRadius: '4px', cursor: 'pointer', display: 'block' },
        onClick: () => window.open(cv.text, '_blank'),
      });
    case 'color':
      return h('div', { style: { display: 'inline-flex', alignItems: 'center' } }, [
        h('span', {
          style: {
            display: 'inline-block',
            width: '14px',
            height: '14px',
            borderRadius: '3px',
            background: cv.text,
            border: '1px solid var(--td-component-border)',
            marginRight: '6px',
          },
        }),
        h('span', { style: { color: 'var(--td-text-color-secondary)' } }, cv.text),
      ]);
    case 'file':
      return h(Link, { href: cv.text, target: '_blank', hover: 'color', onClick: (e: any) => e.stopPropagation() }, () => '下载/查看');
    case 'icon':
      return h(Icon, { name: cv.text, style: { fontSize: '18px' } });
    case 'mail':
      return h(Link, { href: `mailto:${cv.text}`, hover: 'color', onClick: (e: any) => e.stopPropagation() }, () => cv.text);
    case 'tel':
      return h(Link, { href: `tel:${cv.text}`, hover: 'color', onClick: (e: any) => e.stopPropagation() }, () => cv.text);
    case 'url':
      return h(Link, { href: cv.text, target: '_blank', hover: 'color', onClick: (e: any) => e.stopPropagation() }, () => cv.text);
    case 'dict-missing':
      // 有字典源但没命中：以占位灰字显示原值 + tooltip 说明，让「值集缺项」可见而非静默
      return h(
        'span',
        { style: { color: 'var(--td-text-color-placeholder)' }, title: `未匹配到字典项${f?.displayName ? `（${f.displayName}）` : ''}，请检查后端 dataSource 是否覆盖该值` },
        cv.text,
      );
    default:
      // text / mapped / bool / tags / date / datetime / duration / number / html / password
      return cv.text;
  }
}

/**
 * 由 list 字段生成 t-table 列定义。xxxID / 有 map / 有 dataSource 的列一律回显映射名称。
 *
 * **自适应列宽 + 不抖动的关键设计（同时满足“自适应列宽”与“操作列固定右侧”两项原始需求）**：
 *  - 列定义（colKey/title/ellipsis/sortable/cell）**只由 schema 字段决定**，与字典/行数据解耦。
 *    字典分批到达（schema → lookups → data）时，列定义数组引用**保持不变**，
 *    因此 TDesign 表格不会反复重建列头/重分布列宽（这是此前“列宽不断刷新”的根因）。
 *  - 单元格映射名称通过 `getLookups()` 在**渲染时**按需读取（getLookups 返回响应式字典，
 *    字典到达后表格自动重渲对应单元格），只刷新单元格内容、不重建列。
 *  - 数据列**不写死 width**：列宽交由 TDesign 表格在 `table-layout:auto` 下按内容自适应，
 *    窗口/容器尺寸变化时列宽随之调整，满足“自适应列宽”诉求。
 *  - 长文本列配合 `ellipsis` 截断，避免单行被撑爆。
 *
 * @param fields   list 字段集合（来自 GetPage.schema.list）
 * @param getLookups  可选；返回当前外键/枚举字典的 getter（应为响应式读取，如 `() => columnLookups.value`）。
 *                    传值而非闭包捕获构建时的字典，列定义引用才不随字典分批到达而反复变化。
 * @param showKey  可选；为 true 时保留主键列（GetPage.setting.enableKey=true 显示编号列），默认隐藏。
 * @param getLovOptions  可选；返回 LovController 枚举值集的 getter（响应式，如 `() => lovOptions.value`），
 *                    供 labelOf 在第 3 优先级回显枚举值集名称（lovCode=Enum.*）。
 */
// ---------- 列 / 表单项生成（统一使用选型函数）----------

/**
 * 图像类 `itemType` 的判定（单源，供 `resolveCell` 与列宽计算共用）。
 *
 * 为什么必须单源：`resolveCell` 早先写作 `it.startsWith('image') || it === 'avatar' || it === 'attachment'`，
 * 而 `estimateColWidth` 只写了 `item === 'image'`。两处判定不一致的直接后果是
 * **头像列（`itemType=avatar`）按文本列拿到了 88 的流体权重**，在窄容器里被压到
 * 28px（见 `estimateColWidth` 注释中的实测），图片完全不可见。
 * 判定逻辑只允许有一份，否则新增一个 `imagexxx` 变体时必然再次漏掉某一边。
 */
export function isMediaField(f: DataField): boolean {
  const it = (f.itemType ?? '').toString().trim().toLowerCase();
  return it.startsWith('image') || it === 'avatar' || it === 'attachment';
}

/**
 * 必须用**固定 px** 而不是百分比折算的列宽（返回 null 表示该列走流体百分比）。
 *
 * 判据：单元格内是**像素级定尺元素**——图片 48×48、字体图标 18px。
 * 这类内容被压窄不是「截断后可读」，而是**直接消失**（列宽 < 左右 padding 之和时
 * 内容区为负）。文本列压窄最差是省略号 + tooltip，二者不可用同一条折算规则。
 *
 * 数值推导（`--td-comp-paddingLR-l` 实测 16px，左右共 32px）：
 *   · 图像：48 + 32 = 80 → 取 88，留 8px 呼吸位，避免图片贴边
 *   · 图标：18 + 32 = 50 → 取 80，与图像列视觉对齐（同为图标语义的列不宜比图像窄太多）
 */
export function mediaColWidth(f: DataField): number | null {
  const it = (f.itemType ?? '').toString().trim().toLowerCase();
  if (isMediaField(f)) return 88;
  if (it === 'icon') return 80;
  return null;
}

/**
 * 估算一列的**显示权重**（单位 px，仅用于按比例分配宽度，不是最终渲染宽度）。
 *
 * ── 为什么需要它（2026-12-12 实测）──────────────────────────────────────
 * `table-layout: auto` 下想让列「自适应」，实际效果是**反向**的：auto 布局里
 * `<td>` 的宽度由内容决定，而 `ellipsis: true` 渲染出的 `.t-text-ellipsis`
 * 带 `white-space: nowrap`，使该单元格的 min-content 等于 max-content 等于
 * **完整文本宽度**——`overflow: hidden` 永远不触发（容器没有确定宽度可供溢出），
 * 列被撑到全表最长那条文本的宽度。字段一多，总宽必然超出容器 → 横向滚动。
 *
 * 所以「自适应」必须落到 `table-layout: fixed`：先给出宽度，浏览器才肯截断。
 * 但全给固定 px 又不随窗口变化，故用「权重 → 纯百分比」折算（见 applyColumnWidths）。
 * 注意不能用 `calc((100% - Npx) * r)`：该写法在 `<col>` 上会被浏览器忽略，实测见该函数注释。
 *
 * ── 权重从哪来 ────────────────────────────────────────────────────────
 * 按「这类字段最窄要多少像素才不至于看不清」定基准，再用两个约束修正：
 *   · `length` 上调（列表场景 length 语义是列宽上限，长文本列给宽些）；
 *   · **表头文字宽度是硬下限**——表头折行比内容截断更难看。
 *
 * ── ⚠️ 媒体列（图像/头像/图标）例外：不能折算百分比 ────────────────────
 * 像素级的媒体元素对「比例折算」是零容忍的：图片固定 48×48，单元格左右 padding
 * 各 16px（`--td-comp-paddingLR-l` = 16px），故列宽必须 ≥ 80px 才不裁图。
 * 但按权重折百分比时，头像这种「88 权重 / 全表 2600+ 总权重」的窄列会被压到：
 *   容器 906px → 列宽 28.1px → 扣 32px padding 后内容区 **−3.9px** → 图片完全不可见
 *   （Admin/User 实测：行首只剩一条红边，正是此因）。
 * 文本列被压窄只是「截断 + tooltip」，尚可读；媒体列被压窄是「彻底看不见」，
 * 二者性质不同，不能用同一条折算规则。故媒体列在 ListPage 里以**固定 px** 出列，
 * 见 `mediaColWidth()`（列宽唯一的固定宽度出口）与 `isMediaField()`。
 */
export function estimateColWidth(f: DataField): number {
  const t = ((f.typeName ?? f.type ?? '') as string).trim().toLowerCase();
  const item = (f.itemType ?? '').toString().trim().toLowerCase();
  const title = String(f.displayName ?? f.name ?? '');

  // 表头：中日韩字符按 14px/字，其余按 8px/字；再加 44px 给排序箭头与左右 padding
  let titleW = 44;
  for (const ch of title) {
    titleW += /[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/.test(ch) ? 14 : 8;
  }

  let w: number;
  // 媒体列优先判定：图片/头像列的 typeName 通常是 string，但即便被声明成其他类型，
  // 媒体语义也必须压过类型语义（否则会拿到文本列权重，见上方例外说明）。
  if (isMediaField(f)) w = 88;
  else if (t.includes('datetime')) w = 172;
  else if (t.includes('date')) w = 128;
  else if (t === 'time' || t === 'timespan') w = 104;
  else if (t === 'boolean' || t === 'bool') w = 84;
  else if (item === 'color') w = 112;
  else if (item === 'icon') w = 80;
  else if (item === 'file') w = 104;
  // 映射类（外键/枚举/字典串）回显的是名称，通常比原始值长
  else if (
    isMappedField(f) ||
    isForeignRef(f) ||
    isEnumType(f) ||
    !!f.map ||
    !!f.dataSource ||
    lovTypeOf(f) === 'list'
  )
    w = 128;
  else if (t === 'string') w = 120;
  else w = 104; // 数值与其他

  if (t === 'string' && f.length && f.length > 0) {
    w = Math.max(w, Math.min(f.length * 8 + 40, 360));
  }
  // 主键/业务编号（EmpId、StuNo）是定长短码，不必按表头或 length 放大
  if (f.primaryKey) w = Math.min(w, 140);

  return Math.max(w, titleW);
}

/**
 * 把列上的权重 `_w` 折算成 `table-layout: fixed` 可用的宽度。
 *
 * ── 产出两族宽度（2026-12-12 实测结论）────────────────────────────────
 *   · 流体列（带 `_w`、无 `width`）→ **纯百分比**：`(w / total * 100)%`
 *   · 固定列（带数字 `width`）→ **原样保留 px**。目前有两个来源：
 *       ① 行末操作列（ListPage 按按钮数推 `176 + 实体动作数×96`）；
 *       ② **媒体列**（图像/头像/图标，见 `mediaColWidth()`）——像素级元素不能折算比例。
 *
 * 权重 `_w` 与固定列 `width` 是**同一量纲（px 当量）**，故 `total` = Σ权重 + Σ固定宽
 * 就是「这张表的理想总宽」。浏览器在 `table-layout: fixed` 下按 total 与容器宽的关系分两种：
 *   · 容器 < total（挤）：**固定列优先拿满**，百分比列等比压缩；
 *   · 容器 > total（松）：百分比列按自身百分比精确放大，**剩余全部给固定列**。
 * 两条分支合起来即「总宽恒等于容器宽，永不横向滚动」，且固定列任何宽度下都不低于其 px。
 * 实测（Chromium 151，13 数据列 + 88px 头像列 + 368px 操作列，total=2632）：
 *   容器 640/768/906/1024/1280/1440/1684/1920 八档，头像列恒为 88px、
 *   内容区恒为 56px（48px 图片 + 8px 呼吸位），九档均无横向滚动条。
 *
 * ── ⚠️ 为什么数据列不能写 `calc((100% - 256px) * r)` ────────────────────
 * 该写法在 `<col>` 上**被浏览器直接忽略**（CSSOM 仍会把它化简成 `calc(9% - 23.2px)`，
 * `CSS.supports` 也返回 true，极具迷惑性）。实测：8 个等权列都写它时每列 133px，
 * 看着像生效（其实是 auto 布局把剩余宽均分）；换成 1:2:3:4 不等权立刻暴露——
 * 声明 `calc(10% - 25.6px)` 的列实测只有 6px。对照 `width: 40%` 精确得到 400/1000 表宽。
 * **纯百分比是 `<col>` 上唯一可靠的相对宽度写法。**
 *
 * ── 为什么用 CSS 百分比而不是 JS 测量 ────────────────────────────────
 *   1. 无需 ResizeObserver / window.resize 监听，也就没有「测量 → 重算 → 重渲染 →
 *      列定义引用变化 → 表格重建 → 列宽抖动」这条历史故障链（见列定义注释）；
 *   2. 百分比相对 `<table>` 宽度，而本项目已强制 `table { width: 100% }`，
 *      故 100% ≡ 容器宽，窗口缩放由浏览器自行重排。
 *
 * 流体列末位取余量、其余 6 位小数取整，故 **Σ流体百分比 + 固定宽/total 恒 = 100%**。
 *
 * @param cols  列定义数组。流体列带内部字段 `_w`；固定列带数字 `width`
 */
export function applyColumnWidths(cols: any[]): any[] {
  const isFluid = (c: any) => typeof c._w === 'number' && typeof c.width !== 'number';
  // 理想总宽：流体权重 + 固定像素宽（同一量纲，直接相加）
  const total = cols.reduce(
    (s, c) => s + (isFluid(c) ? (c._w as number) : typeof c.width === 'number' ? (c.width as number) : 0),
    0,
  );
  const lastFluidIdx = cols.reduce((last, c, i) => (isFluid(c) ? i : last), -1);

  // ★ 末列取余量而非各自四舍五入：逐列 toFixed 会把舍入误差累加。
  //   余量按「流体列百分比应占的总额」补，即 100 * (total - 固定宽之和) / total。
  const fixedSum = cols.reduce((s, c) => s + (!isFluid(c) && typeof c.width === 'number' ? (c.width as number) : 0), 0);
  const fluidPctTotal = total > 0 ? ((total - fixedSum) / total) * 100 : 0;

  let acc = 0;
  return cols.map((c, i) => {
    // `_w` 是内部字段，必须从最终列定义里剔除：TDesign 会把未知键带到 DOM 属性上
    const { _w, ...rest } = c;
    if (!isFluid(c) || !total) return rest;
    let p: number;
    if (i === lastFluidIdx) {
      p = Number((fluidPctTotal - acc).toFixed(6)); // 余量兜底
    } else {
      p = Number((((_w as number) / total) * 100).toFixed(6));
      acc += p;
    }
    return { ...rest, width: `${p.toFixed(6)}%` };
  });
}

/** 主键是否为业务编号（字符串型）。数字型主键一律视为代理键，默认不进列表。 */
export function isBusinessKey(f: DataField): boolean {
  if (!f.primaryKey) return false;
  const t = ((f.typeName ?? f.type ?? '') as string).trim().toLowerCase();
  return t === 'string';
}

/**
 * 由 list 字段生成 t-table 列定义。xxxID / 有 map / 有 dataSource 的列一律回显映射名称。
 *
 * **列定义稳定性的关键设计**：
 *  - 列定义（colKey/title/ellipsis/sortable/cell）**只由 schema 字段决定**，与字典/行数据解耦。
 *    字典分批到达（schema → lookups → data）时，列定义数组引用**保持不变**，
 *    因此 TDesign 表格不会反复重建列头/重分布列宽（这是此前“列宽不断刷新”的根因）。
 *  - 单元格映射名称通过 `getLookups()` 在**渲染时**按需读取（getLookups 返回响应式字典，
 *    字典到达后表格自动重渲对应单元格），只刷新单元格内容、不重建列。
 *  - 宽度不在本函数折算：只产出内部权重 `_w`，由调用方（ListPage）交给
 *    `applyColumnWidths()` 折成**纯百分比**宽度。**必须配合 `table-layout: fixed`**，
 *    否则百分比宽度会被 auto 布局的内容宽度覆盖，`ellipsis` 也不会截断（见 estimateColWidth 注释）。
 *
 * @param fields   list 字段集合（来自 GetPage.schema.list）
 * @param getLookups  可选；返回当前外键/枚举字典的 getter（应为响应式读取，如 `() => columnLookups.value`）。
 *                    传值而非闭包捕获构建时的字典，列定义引用才不随字典分批到达而反复变化。
 * @param showKey  可选；为 true 时保留主键列（GetPage.setting.enableKey=true 显示编号列），默认隐藏。
 * @param getLovOptions  可选；返回 LovController 枚举值集的 getter（响应式，如 `() => lovOptions.value`），
 *                    供 labelOf 在第 3 优先级回显枚举值集名称（lovCode=Enum.*）。
 */
export function buildColumns(
  fields: DataField[],
  getLookups?: () => LookupMap | undefined,
  showKey?: boolean,
  getLovOptions?: () => Record<string, { value: string | number; label: string }[]> | undefined,
): any[] {
  return fields
    // 主键列默认隐藏（对齐 Cube `setting.enableKey` 语义：自增 Id / 雪花 Id 是代理键，占一列没信息量），
    // 但**字符串型主键是业务编号**——如人员表的 `EmpId`（教职工号），它是这张表最有识别度的字段，
    // 隐藏它会让「列表没有工号」这种问题以「列没渲染」的形态出现，很难联想到是主键过滤。
    // 数字型主键仍按默认隐藏；个别长摘要主键（如指纹表的 DedupHash）可用列设置手动关掉。
    .filter((f) => !f.primaryKey || showKey || isBusinessKey(f))
    .map((f) => {
      const key = camel(f.name);
      // 链接操作列：typeName 为空/null 且 url 非空（如 Link/Token/Log/OAuthLog:
      // url="/Admin/UserConnect?userId={ID}"）——渲染为行级链接，{ID} 替换为主键。
      const isLink = !((f.typeName ?? f.type ?? '').toString().trim()) && !!f.url;
      // 列对齐：GetPage.textAlign 0=左 1=中 2=右（TDesign col.align 取值 left/center/right）
      const ALIGN_NAMES = ['left', 'center', 'right'] as const;
      const align: any = [0, 1, 2].includes(f.textAlign as number)
        ? ALIGN_NAMES[f.textAlign as number]
        : undefined;
      // 列宽权重：供 `applyColumnWidths` 按比例折成百分比（见该函数注释）。
      // ★ 曾经这里写的是 `maxWidth: colMaxWidth`，但那**从未生效**——已核实 TDesign 1.20.2
      //   全量 `es/table/`：`maxWidth` 唯一的读取点是 `useColumnResize.mjs:129` 的
      //   `col.resize.maxWidth`（拖拽调宽的范围上限），`base-table.mjs` 的 `renderColGroup()`
      //   只输出 `width` 与 `minWidth`，`col.maxWidth` 没有任何读取点。
      //   保留为死代码会让人以为「已经限宽了」，故改为内部权重字段 `_w`。
      const mediaW = mediaColWidth(f);
      return {
        colKey: key,
        title: f.displayName,
        align,
        // 表头悬停显示全称：窄容器下表头会被截断（见 ListPage 的 th 截断样式），
        // 截断后必须能看全称，否则「基本工资」显示成「基本…」就丢了信息。
        // TDesign 表头 th 的属性来源是 `col.attrs`（thead.mjs：mergeProps({...}, attrs, ...)），
        // 不是 `ellipsisTitle`——后者虽原生带 tooltip，但换 320ms 后才出现，且表头无需那么多结构。
        attrs: f.displayName ? { title: String(f.displayName) } : undefined,
        // 宽度：媒体列（图像/头像/图标）出**固定 px**，其余出权重 `_w` 交给
        // ListPage → applyColumnWidths 折成百分比。二者互斥：
        //   · 媒体列一旦参与百分比折算，窄容器下会被压到不足 padding 宽 → 内容区为负 →
        //     图片彻底不可见（Admin/User 头像列实测 28.1px / 内容区 −3.9px）。
        //   · 固定 px 列的代价是「容器更窄时不收缩」，但它同时是固定列的优先级——
        //     applyColumnWidths 的 total 已把它计入，故总宽仍然恒等于容器宽，不会横滚。
        ...(mediaW != null ? { width: mediaW } : { _w: estimateColWidth(f) }),
        ellipsis: true,
        sortable: f.sortable ? true : undefined,
        // ★ 单元格形态单源：不在这里写分支链，一律交给 resolveCell + renderCellView。
        // 为什么：分支链一旦写在 buildColumns 里，详情抽屉就得再写一遍，两处必然漂移。
        // 上一版就是「只判 isMapped 就渲染」，于是日期带时分秒、空日期显 0001-01-01、
        // 超长摘要整段铺开、手机号不可点——这些都是「显示原始值」的具体形态。
        //
        // ⚠️ TDesign 1.20.x 的 col.cell 签名为 (h, params)：第 1 参数是渲染函数 h，
        // row 在 params.row 里，切勿写成 ({ row }) => ...（会把 h 当 params，row 恒为 undefined）。
        // 字典在渲染时经 getLookups() 取最新值（响应式），字典随后到达也能正确回显名称。
        cell: isLink
          ? (_h: any, params: any) => {
              // 链接操作列：url 模板中 {ID} 占位符替换为当前行主键（兼容行键大小写），新窗口打开
              const row = params?.row;
              const idKey = row ? Object.keys(row).find((k) => k.toLowerCase() === 'id') : undefined;
              const id = idKey ? String(row[idKey] ?? '') : '';
              const href = String(f.url || '').replaceAll('{ID}', encodeURIComponent(id)).replaceAll('{Id}', encodeURIComponent(id));
              return _h(
                Link,
                {
                  title: f.title ?? f.headerTitle ?? f.description ?? undefined,
                  onClick: () => window.open(href, '_blank'),
                },
                () => f.displayName,
              );
            }
          : (_h: any, params: any) =>
              // ★ 列表与详情共用同一判定：形态（日期/数值/链接/未命中字典）全部由 resolveCell 给出，
              // 这里只负责把 CellView 渲染成 vnode。新增字段类型时只需改 resolveCell，两端同时生效。
              renderCellView(
                _h,
                resolveCell(
                  f,
                  params?.row?.[key],
                  getLookups ? getLookups() : undefined,
                  getLovOptions ? getLovOptions() : undefined,
                ),
                f,
              ),
      };
    });
}

/**
 * 表单字段提交/回填/校验的统一键名（关键契约）：
 * **映射字段（mapField 非空）用原始字段名**（RoleName→roleID、DepartmentName→departmentID、
 * ParentName→parentID、AreaName→areaId）——后端 POST/详情只认真实列，映射字段是虚拟属性，
 * 按自身名提交（roleName:2）会被后端忽略 → 保存后外键为空（实测 User 新增后角色/部门列空白）。
 * 非映射字段用自身字段名。buildFormItems / FormDialog.rules / 回填 / v-model 必须共用此函数，防止键漂移。
 */
export function formItemName(f: DataField): string {
  const mappedSrc = f.mapField && String(f.mapField).trim();
  return mappedSrc ? camel(mappedSrc) : camel(f.name);
}

/** 由 form 字段生成表单项定义（供 FormDialog 渲染） */
export function buildFormItems(
  fields: DataField[],
  lookups?: LookupMap,
  lovOptions?: Record<string, { value: string | number; label: string }[]>,
  isSearch?: boolean,
): any[] {
  return fields
    .filter((f) => {
      if (f.primaryKey || f.isIdentity) return false;
      // ★ 审计字段（CreateUserID / CreateTime / UpdateIP …）：新增/编辑表单**不显示**。
      //   列表与详情不受影响（走 buildColumns / DetailDrawer 的字段，不经过此处）。
      //   搜索栏（isSearch）**保留**：按创建时间区间、按创建人筛数据是常见需求，
      //   且 search 组下发的是独立字段集，不存在「能改审计列」的风险。
      if (!isSearch && isAuditField(f)) return false;
      return true;
    })
    .map((f) => {
      let ctrl = selectFormControl(f);
      // 搜索栏：日期字段渲染为范围选择器（后端 Search 只读 dtStart/dtEnd 过滤 MasterTime），
      // 单日期搜索后端无对应支持，故 DateTime/date 一律按范围处理。
      if (isSearch) {
        const sit = (f.itemType ?? '').toString().trim().toLowerCase();
        if (sit === 'datetimerange') ctrl = 'datetimerange';
        else if (sit === 'daterange') ctrl = 'daterange';
        else if (ctrl === 'datetime' || ctrl === 'date') ctrl = 'daterange';
      }
      const isTree = ctrl === 'tree-select';
      const isSelect = ctrl === 'select' || ctrl === 'multi-select';
      const behavior = resolveFieldBehavior(f);
      // 宽字段在 3 列网格中占满整行，避免挤压。
      // **判据收紧（2026-12-12）**：只有「控件本身需要横向空间」的类型才 full——
      // 长文本 / 富文本 / JSON / Markdown / LOV 弹窗表格（表格列多）。
      // 图像、文件、树形下拉、多选下拉、日期与日期范围**不再 full**：它们在单列（约 328px）内
      // 完全可用，强制换行会把 12 字段的表单切成 7 行、把弹窗抬出视口（Admin/User 实测 1050px > 900px）。
      // 若个别字段确需整行，由后端 category 分组或页面覆盖槽（FormDialog #field）表达，不靠类型猜测。
      const full =
        ctrl === 'textarea' ||
        ctrl === 'html' ||
        ctrl === 'json' ||
        ctrl === 'markdown' ||
        ctrl === 'lov-table' ||
        ctrl === 'lov-table-multi';
      // 多值外键（自身 xxxIDs 或映射自 RoleIds）以逗号分隔字符串存储 → 表单值与数组互转
      const multiple = ctrl === 'multi-select' || ctrl === 'lov-table-multi';
      const isLovTable = ctrl === 'lov-table' || ctrl === 'lov-table-multi';
      // 日期范围控件（daterange / datetimerange）：控件值为 [start, end] 数组。
      // 搜索栏由 ListSearchBar 映射为 dtStart/dtEnd 两个查询参数；
      // 表单页（FormDialog）落到实体单列，按逗号分隔字符串存储（serializeRangeValue）。
      const range = isRangeControl(ctrl);
      return {
        name: formItemName(f),
        label: f.displayName,
        // 分组：后端返回 camelCase `category`（可能为空串/null）→ 交由页面归到「默认」
        category: ((f.category ?? (f as any).Category ?? '') as string) || '',
        control: ctrl,
        // 必填取 UI 语义的 required（nullable 仅作兜底推断），只读取 readOnly
        required: behavior.required,
        disabled: behavior.readOnly,
        nullable: behavior.nullable,
        full,
        multiple,
        // 日期范围字段标记：控件值为 [start, end] 数组（供 FormDialog 回填/提交时转字符串）
        range,
        maxlength: f.length && f.length > 0 && f.length <= 200 && !isLovTable && !range ? f.length : undefined,
        // 映射源：map/dataSource 直接给；枚举 lovCode 走 LovController 权威值集；外键用 lookups 异步字典
        options: isSelect ? resolveOptions(f, lookups, lovOptions) : undefined,
        // 树形下拉选项（ParentID）：由页面取同实体 Index 组装，且排除自身
        treeOptions: isTree ? lookups?.__selfTree : undefined,
        // LOV 关联源（singleSelect/multipleSelect/lovTable/lovTableMulti）：
        // lovCode（Enum.*=枚举字典下拉 / List.*=实体列表弹窗表格）+ lovType 提示通道
        lovCode: (f.lovCode ?? null) as string | null,
        lovType: lovTypeOf(f),
        placeholder: f.description,
      };
    });
}

/**
 * 由 addForm/editForm 字段元数据生成 TDesign 表单校验规则（**元数据驱动，单源**）。
 *
 * 与 buildFormItems 共用同一套键名契约（formItemName：映射字段用原始字段名，
 * 如 RoleName→roleID），保证规则键与 t-form-item 的 name 完全一致，规则才真正生效。
 *
 * **规则生成（对齐铁律 R2：组件库/框架内置校验规则优先，禁止手写正则重复实现）**：
 *  1) 必填：`resolveFieldBehavior(f).required` 为真 → `{ required: true, message }`。
 *     ⚠️ 该判据为**三级**（见文件头判据表）：`required===true` 或 `nullable===false` 才必填；
 *     **`nullable` 未下发（null / undefined）时一律按可空处理，不加必填校验**（缺省宽松）。
 *  2) itemType === 'mail' → 追加 TDesign/async-validator **内置** `{ type:'email', message }`
 *     （非必填空值由 async-validator 自动跳过格式校验，无需手工判空）。
 *  3) itemType === 'mobile' → 追加 TDesign **内置** `{ telnumber: true, message }`
 *     （正则 /^1[3-9]\d{9}$/，复用框架内置规则，不重复实现）。
 *
 * 系统维护字段（主键/自增）不做界面校验，直接跳过。
 */
export interface BuildFormRulesOptions {
  /**
   * 是否包含「必填」规则。
   *  - 表单页（addForm/editForm）默认 true：必填项加红星 + required 校验。
   *  - 搜索栏传 false：搜索项均为可选，不强制必填；但 itemType 的**格式规则**
   *    （mail→email / mobile→telnumber）仍追加，输入非法格式时拦截查询。
   */
  required?: boolean;
}

export function buildFormRules(fields: DataField[], opts: BuildFormRulesOptions = {}): Record<string, any[]> {
  const withRequired = opts.required !== false; // 默认包含必填规则
  const r: Record<string, any[]> = {};
  for (const f of fields) {
    if (f.primaryKey || f.isIdentity) continue; // 系统维护字段不做界面校验
    // 审计字段：前者（表单场景）本就不渲染，后者（搜索栏）保留但搜索项均无必填/格式要求
    if (withRequired && isAuditField(f)) continue;
    const name = formItemName(f);
    const list: any[] = [];
    // 必填（仅表单页；搜索栏搜索项均可选，不强制必填）
    if (withRequired && resolveFieldBehavior(f).required) {
      list.push({ required: true, message: `请填写${f.displayName}` });
    }
    const it = (f.itemType ?? '').toString().trim().toLowerCase();
    // itemType 特化格式校验：优先用 TDesign/async-validator 内置规则（铁律 R2）
    // 注意：非必填空值由 async-validator 自动跳过格式校验，故搜索栏留空不会误报。
    if (it === 'mail') {
      list.push({ type: 'email', message: `${f.displayName}格式不正确` });
    } else if (it === 'mobile') {
      list.push({ telnumber: true, message: `${f.displayName}格式不正确` });
    } else if (it === 'url') {
      list.push({ type: 'url', message: `${f.displayName}格式不正确` });
    }
    if (list.length) r[name] = list;
  }
  return r;
}

/**
 * 多值外键字段值的序列化：数组 → 逗号分隔字符串（提交给后端）。
 * 如 RoleIds: ['1','3'] → '1,3'
 */
export function serializeMultiValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.join(',');
  return value;
}

/**
 * 多值外键字段值的反序列化：逗号分隔字符串 → 数组（回填表单多选控件）。
 * 如 RoleIds: '1,3' → ['1','3']
 *
 * **防御（关键，修复 select.tsx 崩溃）**：
 * TDesign 多选 `t-select` 内部的 `getMultipleContent` 会用 `for...of` 遍历 `props.value`，
 * 一旦收到 `null`/`undefined`/空串就会抛
 * `TypeError: can't access property Symbol.iterator, r is null`。
 * 因此这里保证返回值**永远是数组**：
 *  - `null`/`undefined`/空串 → `[]`
 *  - 已是数组 → 原样返回
 *  - 逗号分隔串 → 拆分、去空白、去空项
 *  - 其它单值（如 '3'）→ 包装为 `[value]`
 * 绝不下发 `null`/`undefined`，从源头杜绝多选崩溃。
 */
export function deserializeMultiValue(value: unknown): unknown {
  if (value == null || value === '') return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [value];
}

/**
 * 日期空值判定：XCode 的 `DateTime` 列没有真正的 NULL，空值以**基准日期**落库。
 *
 * 实测（2026-12-12，本工程 `/api/Admin/User/1`）：`registerTime` 返回
 * `"0001-01-01 00:00:00"` —— DateTime.MinValue。历史库/导出的空日期还可能是
 * `1899-12-30`（OLE 基准）、`1900-01-01`（SQL Server 风格）。这些值传给
 * `t-date-picker` 会被渲染成 `1901-01-01`，看着像真实数据，用户一保存就写回库。
 *
 * 判据：年份 ≤ 1901 一律视为空（考勤系统的业务日期都在 2000 年之后，
 * 不存在真实 1901 年数据，取这个宽边界足以覆盖上述三种基准且不会误伤）。
 */
export function isEmptyDateValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') {
    const s = value.trim();
    if (!s) return true;
    const m = /^(\d{4})[-/]/.exec(s);
    if (!m) return false; // 非「年-月」开头（如时间戳/中文日期）交由控件自行处理
    const y = Number(m[1]);
    return !Number.isFinite(y) || y <= 1901;
  }
  return false;
}

/**
 * 日期范围字段值的序列化：`[start, end]` 数组 → 逗号分隔字符串（提交给后端单列存储）。
 *  - `['2026-01-01','2026-01-31']` → `'2026-01-01,2026-01-31'`
 *  - 空数组 / 全空项 → `''`（清空该列，而非提交 `'[object Object]'` 或 `'undefined'`）
 *
 * > 表单页与搜索栏语义不同：搜索栏的范围拆成 `dtStart`/`dtEnd` 两个**查询参数**
 * > （见 `ListSearchBar.buildParams`）；表单页落到实体的**一个列**，只能存字符串。
 */
export function serializeRangeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    const parts = value.map((v) => (v == null ? '' : String(v).trim())).filter(Boolean);
    return parts.join(',');
  }
  if (value == null) return '';
  return value;
}

/**
 * 日期范围字段值的反序列化：逗号分隔字符串 → `[start, end]` 数组（回填 t-date-range-picker）。
 *
 * **防御（关键）**：TDesign `t-date-range-picker` 的 `value` 期望**两元数组**，
 * 收到 `null`/`undefined`/字符串会导致内部取 `value[0]`/`value[1]` 异常或范围显示错乱。
 * 因此这里保证返回值**永远是数组**：
 *  - `null`/`undefined`/空串 → `[]`（picker 显示为空，可正常选择）
 *  - 已是数组 → 取前两项（多余项丢弃；不足 2 项时用首项补齐成单日范围）
 *  - `'a,b'` → `['a','b']`
 *  - 单值 `'2026-01-01'` → `['2026-01-01','2026-01-01']`（语义为单日闭区间，避免半空数组）
 */
export function deserializeRangeValue(value: unknown): string[] {
  const pick = (arr: string[]): string[] => {
    const parts = arr.map((v) => (v == null ? '' : String(v).trim())).filter(Boolean);
    if (!parts.length) return [];
    if (parts.length === 1) return [parts[0], parts[0]];
    return [parts[0], parts[1]];
  };
  if (value == null || value === '') return [];
  if (Array.isArray(value)) return pick(value as string[]);
  if (typeof value === 'string') return pick(value.split(','));
  return pick([String(value)]);
}

/**
 * 表单/详情「按 category 分 tab」统一默认分组名。
 * category 为空串 / null / 空白时，字段归入此默认分组；该分组始终排在最前。
 * 各页面（ConfigView / FormDialog）可经 prop 覆盖为业务自定义名。
 */
export const DEFAULT_CATEGORY = '基础设置';

/**
 * 通用：把带 `category` 字段的项按 category 分组（供表单/详情渲染 tab）。
 * 规则：category 为空 / 空白 → 归入 defaultCategory 组；defaultCategory 组排在最前，其余按出现顺序。
 * 返回数组顺序即 tab 顺序；调用方用 `groups.length > 1` 决定是否显示 tab 头（仅 1 组时退化为扁平）。
 */
export function groupByCategory<T extends { category?: string | null }>(
  items: T[],
  defaultCategory: string = DEFAULT_CATEGORY,
): { category: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const cat = (it.category ?? '').toString().trim() || defaultCategory;
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(it);
  }
  const keys = [...map.keys()].sort((a, b) => {
    if (a === defaultCategory) return -1;
    if (b === defaultCategory) return 1;
    return 0;
  });
  return keys.map((cat) => ({ category: cat, items: map.get(cat)! }));
}

/**
 * 表单项（buildFormItems 输出，含 .category）按 category 分组（供 FormDialog 渲染 tab）。
 * @param defaultCategory 空 category 归入的分组名，默认 DEFAULT_CATEGORY（'基础设置'）。
 */
export function groupFormItemsByCategory(items: any[], defaultCategory: string = DEFAULT_CATEGORY): { category: string; items: any[] }[] {
  return groupByCategory(items, defaultCategory);
}

/**
 * DataField[]（详情页 / ConfigView）按 category 分组（供详情页渲染 tab）。
 * @param defaultCategory 空 category 归入的分组名，默认 DEFAULT_CATEGORY（'基础设置'）。
 */
export function groupDataFieldsByCategory(fields: DataField[], defaultCategory: string = DEFAULT_CATEGORY): { category: string; items: DataField[] }[] {
  return groupByCategory(fields, defaultCategory);
}
