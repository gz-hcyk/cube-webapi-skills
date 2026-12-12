# 字段渲染器：DataField → Element Plus 控件

> 实现只有一处：`assets/core/api/fieldRender.ts` + `components/cube/FieldControl.vue`。
> 本文是**规则表**；改规则改代码，不要在每个页面打补丁。

## 1. 选型优先级（`selectFormControl`，命中即返回）

| 序 | 条件 | 控件 | 说明 |
|---|---|---|---|
| 1 | `itemType === 'html'` | `rich-text` | 未装富文本编辑器时降级为 6 行 textarea（`CONTROL_FALLBACK`） |
| 1 | `itemType === 'image' / 'file' / 'attach'` | `upload` | 走 `FieldControl` 的 `http-request`，路径由页面给 |
| 1 | `itemType === 'password'` | `password` | 只用于自建改密表单，实体表单极少出现 |
| 2 | `typeName === 'Boolean'` | `switch` | `active-value=true` / `inactive-value=false`，别用 1/0 |
| 3 | `mapField` 非空 | 见下 | **映射字段一律下拉，不允许裸文本框** |
| 3a | └ `mapField` 以 `IDs/Ids` 结尾 | `multi-select` | `RoleNames → RoleIds` |
| 3b | └ `mapField === 'ParentID'` | `tree-select` | `ParentName → ParentID` |
| 3c | └ 其它 | `select` | `TenantName → TenantId` |
| 4 | 字段名以 `IDs/Ids` 结尾 | `multi-select` | 逗号串存储的多值外键 |
| 5 | `typeName` 是枚举类型名 | `select` | 非基础类型即枚举：`SexKinds`、`MenuTypes`、`DataScopes` |
| 6 | 字段名以 `ID/Id` 结尾（非主键） | `select` | `ParentID` 例外 → `tree-select` |
| 7 | 有 `map` 或 `dataSource` | `select` | 字典字段 |
| 8 | `DateTime/DateTimeOffset` | `datetime` | `value-format="YYYY-MM-DD HH:mm:ss"` |
| 8 | `Date/DateOnly` | `date` | `value-format="YYYY-MM-DD"` |
| 8 | `TimeSpan/Time` | `time` | `value-format="HH:mm:ss"` |
| 8 | `Int*/Double/Decimal` | `number` | 浮点带 `precision`（默认 2） |
| 8 | `String` 且 `length > 200` | `textarea` | |
| 8 | 其它 / 类型缺失 | `input` | 兜底，绝不渲染空白 |

**判定枚举**：`typeName` 非空且不在基础类型集合内 → 枚举。`Sex` 字段的 `typeName` 是 `SexKinds`，不能按字段名猜。

> ⚠️ **判定链不含 `lovCode`（2026-10-22 实测）**：`selectFormControl` 只看 `itemType / typeName / mapField / map / dataSource`。
> 仅靠 `lovCode` 才有选项的字段（典型：`ConfigController<T>` 配置页，链路同 TDesign 技能
> `references/config-controller.md` §6）会被判成 `number` / `input`。
> **调用方自行组装表单项时，必须「有选项 ⇒ 提升为 select」**（`switch` 除外），否则补了值集也不生效。
>
> ⚠️ **选项值域必须与字段值类型对齐**：值集（`Lov/Meta`）与字典的 `value` 恒为**字符串**（`"0"`/`"255"`/`"-1"`），
> 而枚举与数值属性反序列化后是 **number**。`el-select` 按值**严格匹配**，类型不一致会选不中任何项 →
> 界面露出裸数字。归一判据用 **「数值型 typeName」‖ 枚举类型**：只判数值型会漏掉枚举字段（实测枚举字段仍显示 `2`）。

## 2. 字段映射（E2，最容易被写成 bug 的一条）

### 2.1 什么是映射字段

- `mapField` 非空 → 该字段是**显示名字段**（`RoleName`），真实存储字段是 `mapField`（`RoleID`）。
- 字段名以 `ID/Id` 结尾且非主键 → 也是映射字段（`CategoryID`）。
- `IDs/Ids` 结尾 → 多值映射字段。

### 2.2 双模式

| 页面 | 行为 | 函数 |
|---|---|---|
| 列表 / 详情 | 显示映射后的**名称**，绝不显示原始 ID | `labelOf(field, value, lookups)` |
| 表单 | 渲染**映射源下拉**，值为原始 ID | `resolveOptions(field, lookups)` |

### 2.3 选项解析顺序

1. `field.map`（`Record<value,label>`）——Cube 的 `[Map]` 特性序列化结果，覆盖 90% 场景；
2. `field.dataSource`（`{text,value}[]` 或 `Record` 双形态）——`dictEntries()` 归一；
3. `lookups[lookupBaseName(field)]`——前端自己拉的 `id→name` 字典。

`lookupBaseName` 的取值：`RoleName/RoleNames/RoleIds → Role`、`DepartmentID → Department`。
所以同一实体的多个字段共用一个字典，不重复请求。

### 2.4 多值（`RoleIds = '1,3'`）

| 环节 | 处理 | 函数 |
|---|---|---|
| 表单回填 | 逗号串 → 数组 | `deserializeMultiValue`（**永远返回数组**） |
| 表单提交 | 数组 → 逗号串 | `serializeMultiValue` |
| 列表回显 | 逐个映射后用「、」拼接 | `labelOf` |
| 详情 | 拆成多个 `el-tag` | `multiLabels` |

> `el-select multiple` 收到 `null` 会直接抛 `Cannot read properties of null (reading 'Symbol(Symbol.iterator)')`。
> `FormDialog.resetForm()` 已把所有 `multiple` 字段初始化为 `[]`，自建表单也必须照做。

### 2.5 后端没给 map/dataSource 时

按 `lookupBaseName` 拉关联实体组装字典。基名不是控制器名：`CategoryID` 得到 `Category`，设备台账里的控制器是 `EquipmentCategory`。`useEntityResource` 用 `GetMenuTree` 在**同一区域**里做后缀匹配（多命中取最长），再请求 `GET /api/{area}/{controller}`。

表单控件的 `prop` 必须是 `mapField`（`categoryID`），不能是显示字段 `categoryName`。只提交显示字段时，外键列仍是 0，后端返回「分类不可以为空」。

`map` / `dataSource` / 外键字典的纯数字键要转成 number 再交给 `el-option`。枚举字段提交 `"0"` 时，Cube 的 JSON 转换会失败；提交 `0` 才成功。外键行值也是 number，选项若保持字符串，编辑弹窗会回显裸 ID。

## 3. 必填 / 只读 / 主键

判定（`resolveFieldBehavior`，以 Cube 6.15 设备台账实机为准）：

1. `required === true` → 必填；
2. `nullable === true` → 不必填；
3. **未下发 `nullable` → 非空，必填**。可空字段才会带 `nullable: true`（如存放位置）；名称、编码、分类都不带这个键，后端仍返回「不可以为空」。不要等 `nullable: false`，当前版本不会下发它。

同时排除 `primaryKey` / `isIdentity` / `readOnly` / 审计字段（`CreateTime`、`UpdateUserID`、`CreateIP`…）/ 布尔开关（`false` 是合法值）。

| 场景 | 处理 |
|---|---|
| 新增表单 | `primaryKey` / `isIdentity` 字段**不渲染** |
| 编辑表单 | 主键渲染但 `disabled` |
| 详情 | 全部只读 |
| 只读控制器（`setting.isReadOnly`） | 隐藏新增/编辑/删除按钮 |

> 主键和审计字段先被排除，所以「未下发即可空」不会把 `ID`、`CreateTime` 标成必填。
> 列表、详情、表单里若同时有 `UpdateUser` 和 `UpdateUserID`（`CreateUser` / `CreateDept` 同理），只保留名称字段。ID 字段的值经常是 `0` 或 `1`，标题却也叫「更新者」。搜索栏的外键下拉和表单共用 `lookups`，只给表单传字典时，搜索里的分类会是空下拉。

未填的日期在 Cube 里常是 `0001-01-01`（`DateTime` 默认值）。列表和详情把它当成空，显示「—」。`description` 与 `displayName` 相同时不另起一行说明。

## 4. 树形（自引用 ParentID）

### 4.1 判定

**必须五组字段聚合**：`list + addForm + editForm + detail + search` 中任一字段 `name === 'ParentID'` 或 `mapField === 'ParentID'`。

只看 `list` 组会漏判——Cube 常把 `ParentID` 从列表列隐藏，只留 `ParentName`（`mapField=ParentID`）。

### 4.2 列表

`el-table` 原生支持树形，不需要额外组件：

```vue
<el-table :data="treeRows" row-key="id" :tree-props="{ children: 'children' }" default-expand-all>
```

三个必做项：

1. `row-key="id"` —— 缺了就没有展开箭头；
2. 数据必须是 `buildTree(rows)` 组装后的树——扁平数组喂进去只会平铺；
3. `default-expand-all` —— 否则用户只看到根节点，以为功能没生效。

### 4.3 数据必须全量

分页只返回当前页，跨页父子会断链，树会塌成多棵孤树。`useEntityResource` 在 `isTree === true` 时一律走 `loadAll()`（`pageSize=10000`）并隐藏分页器。

### 4.4 表单里的父级

`ParentID` → `el-tree-select`，数据来自当前实体全量树，且**排除自身及子树**（`toTreeSelectData(nodes, editingId)`），否则可以把节点挂到自己下面，形成环。

## 5. 分类分组（category）

`DataField.category` 直接决定表单/详情的分区：

- 只有 1 组 → 平铺两列（信息密度更高）；
- ≥2 组 → `el-tabs`，顺序按后端返回顺序，空值归入「基础信息」。

对应魔方 MVC 的 `_Form_Group` 分部视图，不要在页面里手写 tab。

## 6. 上传字段

- 路径：`{area}/{controller}/UploadFile`，form-data 字段名 `file`；
- 返回 `{ attId, filePath, contentType }`，表单只存 `filePath`；
- 回显时必须 `serverUrl(filePath)`（独立域名部署时相对路径会 404）；
- `el-upload` 用 `:http-request` 走统一 axios 实例，**不要**用 `action`（那样带不上令牌头）。

## 7. 日期与数字的坑

| 坑 | 正确写法 |
|---|---|
| 日期绑定成 `Date` 对象，提交后后端解析失败 | `value-format="YYYY-MM-DD"` / `"YYYY-MM-DD HH:mm:ss"` |
| `Int64` 精度丢失 | 保持字符串，`el-input-number` 关闭时会转 number——ID 类字段不要用数字控件 |
| 小数位漂移 | `:precision="field.precision ?? 2"` |
| 时间范围查询 | 后端要 `start,end` 两参数时用 `daterange` + `serializeRangeValue` |
## 8. 单元格视图模型（列表 / 详情共用单源，2026-12 起）

> **本节回答的问题：**「表单已经成下拉了，为什么列表和详情还显示原始值？」
> —— 因为 §1 的 `selectFormControl` 回答的是**编辑**用什么控件，「这一格**该长什么样**」是另一个问题，
> 必须单独有一个纯函数，且列表与详情只准调它。

### 8.1 一次真实事故：三套分支链各自演化

历史上 `ListPage` 的表格插槽是一条 8 段 `v-else-if`（`isEmpty → isBool → isUpload → isMulti → isLongText → 映射 → 文本`），
`DetailDrawer` 的模板又是一条 **11 段**的独立分支链（`isUpload → isMulti → isDate → isBool → isLongText → …`）。
两处都不完整，且都在各自进化，于是同一份数据在列表与抽屉里出现两种形态，**且不报任何错**。

`GET /api/People/Employee` 实测（ATTS，`Model.xml` 一个 `itemType` 都没声明）：

| 症状 | 根因 |
|---|---|
| `birthDate` 显示 `1985-03-12 00:00:00` | 列表/详情都没有日期形分支，`String(value)` 原样输出 |
| `leaveDate` 显示 `0001-01-01 00:00:00` | XCode 空 `DateTime` 落 `DateTime.MinValue`，`isEmpty` 只挡 `null/''` |
| `idCardHash` 整段 64 位 SHA256 铺开 | 没有「摘要」概念，全靠 `show-overflow-tooltip` 掩盖 |
| `departmentId: 0` 显示裸 `0` | `labelOf` 拿不到字典时返回原值，**且调用方无法知道它没命中** |
| `mobile` 是不可点的纯文本 | 没有联系方式形分支；`itemType` 缺失时无兜底 |

**结论：形态判定必须抽成纯函数 `resolveCell`，列表与详情都只调它。**

### 8.2 三个类型：`CellKind` / `CellView` / 判定入口

```ts
export type CellKind =
  | 'empty' | 'text' | 'password' | 'image' | 'color' | 'file' | 'icon'
  | 'tags' | 'mapped' | 'dict-missing' | 'bool' | 'date' | 'datetime'
  | 'duration' | 'number' | 'mail' | 'tel' | 'url' | 'html' | 'link';

export interface CellView {
  kind: CellKind;   // 形态：决定渲染器出什么元素
  text: string;     // 主文本：兜底渲染 / tooltip / 导出都取它（tags 为顿号拼接结果）
  list: string[];   // kind=tags 时逐项映射后的标签
  raw: unknown;     // 原值，供排序、导出、二次加工
}

// ★ Element 版签名只有三个参数：本仓没有 useLov()，lovCode 尚未接入运行时
export function resolveCell(f: DataField, value: unknown, lookups?: LookupMap): CellView
```

> **与 TDesign 版的差异（有意为之，别对着抄）：** TDesign 版签名为
> `resolveCell(f, value, lookups?, lovOptions?)`，多一个 `lovOptions`——因为它有 `useLov()`。
> Element 仓全文只有 `lovCode?: string | null` 一处声明，没有 `useLov` 运行时，
> **一旦签名多一个永远为空的参数，就会诱导调用方以为「LOV 值集已解决」**。
> 接入 `useLov` 时改这一个签名即可，两个调用点会一起被类型检查顶出来。

两个消费方（唯一入口，不得旁路）：

| 消费方 | 调用 |
|---|---|
| 列表 | `ListPage.vue` → `cellOf(f, v)` → `<DetailCellValue :cell="cellOf(col.field, row[col.prop])" :f="col.field" />` |
| 详情 | `DetailDrawer.vue` → `cellOf(f)` → `<DetailCellValue :cell="cellOf(f)" :f="f" />` |

两处的 `cellOf` 都只有一行：

```ts
function cellOf(f: DataField, v: unknown): CellView {
  return resolveCell(f, v, lookups.value);   // 详情侧传 props.lookups
}
```

### 8.3 判定顺序（首个命中即采用，顺序本身是契约）

1. **空值**：`isUnsetValue(value)`（`null`/`''`/`0001-01-01` 前缀）**或** `isEmptyDateValue(value)`（年 ≤ 1901）→ `empty` → 渲染 `—`
2. **展示型 `itemType`**（看控件，不看值）：`password` → 掩码 `••••••`；`image` → 缩略图；`color` → 色点；`icon` → 字体图标；`file`/`upload` → 下载链接
3. **富文本**：`rich-text`/`markdown` → `html`（`stripHtml()` 剥标签取纯文本）；`json` → `text`（`JSON.stringify`）
4. **多值**（`isMultiValue(f)` 或值是数组）→ `multiLabels()` 逐项映射后 `tags`
5. **字典 / 外键** → 命中 `mapped`；**有源未命中 → `dict-missing`**
6. **布尔**（`control === 'switch'`）→ `bool`（是/否）
7. **日期 / 时长**：`datetime` → `formatDateValue(v, true)`；`date` → `formatDateValue(v, false)`；`time` 且 `itemType` 以 `timespan` 开头 → `formatDuration(v)`（**值是秒**），否则 `duration` 直出原串
8. **联系 / 网址**：`control` 为 `tel`/`email`/`url` 优先；`itemType` 为空时用 `inferSemanticKind(f.name)` 兜底 → `tel` / `mail` / `url`
9. **数值**：`control === 'number'` 或 `typeName` 在 `NUMERIC_TYPE_NAMES` 内 → `number`，按 `f.scale` 定小数位
10. **兜底** → `text`（`labelOf(...) || String(value)`）

> **第 1 步必须在第 7 步之前**，否则空日期会被格式化成 `0001-01-01`——这是最容易在重构中被挤后的两处之一（另一处是第 5 步字典）。

### 8.4 ★ `dict-missing`：把「值集缺项」变成可见缺陷

第 5 步刻意把「值没变」拆成两种**语义完全不同**的情况：

- **没有字典源** ⇒ 原值就是真相（`Occupation = "工程师"`），渲染 `text`，正常显示；
- **有字典源但没命中** ⇒ **脏数据 / 值集不全**，渲染 `dict-missing`：原值 + 灰字虚线下划线 + tooltip「未匹配到字典项」。

判据 `hasOptionSource(f, lookups)`：`map` 非空 / `dictEntries(dataSource)` 非空 / `lovCode` 非空 /
**映射字段或外键字段能在 `lookups` 里找到非空字典**——任一成立即为「有源」。

> **为什么值得单独一个 kind：** 静默显示原值时，`性别=9` 和「值集还没加载」看起来一样"正常"，
> 缺项会永远藏在页面里。ATTS 一上此形态**一次暴露 8 处值集缺项**（`身份证件类型=01`、`民族代码=01`…），
> 全是 `map` 没覆盖到的码值——**退回 `text` 就再也发现不了**。

### 8.5 日期：`isEmptyDateValue` 为什么比 `isUnsetValue` 宽

`isUnsetValue` 只挡 `0001-01-01` **前缀**。但真实库里的「空日期」至少有三种：

| 来源 | 落值 |
|---|---|
| XCode `DateTime.MinValue` | `0001-01-01 00:00:00` |
| 历史 Excel 导入（1900 基准） | `1899-12-30` |
| 手工清洗过的脏值 | `1900-01-01` |

故 `isEmptyDateValue` 用 **`getFullYear() <= 1901`** 判空，与框架 `ViewHelper.FormatValue` 的 `Year <= 1` 同源，
刻意放宽 100 年以覆盖上述脏值。`formatDateValue(value, withTime)` 的规则：

- `withTime=false` → `yyyy-MM-dd`
- `withTime=true` → `yyyy-MM-dd HH:mm:ss`，但**时分均为 `00` 时退化为纯日期**（本身就是日期的列不该被加上无意义的 `00:00:00`）
- 空值 / 基准日期 → `''`（由 `empty` 渲染成 `—`）
- 无法解析 → 原样返回字符串（不吞数据）

### 8.6 时长：`TimeSpan` 的值语义是**秒**（反编译实证）

依据框架 `ViewHelper.FormatValue(string itemType, object value, string description)`
（`NewLife.Cube.dll` 6.17.2026.1202 反编译）：

- `TimeSpan` 前缀 → `TimeSpan.FromSeconds(Utility.ToInt(value, 0))`，**值是秒**，不是毫秒、不是 tick；
  并按 `description` 含「毫秒 / 分 / 小时」切换单位
- `Time` 前缀 → 值是**时间戳**：`ToDateTime(ToLong(value)).ToLocalTime()`，`Year <= 1` 返回 `""`
- `GMK` / `file` / `image` → `<a href="/Cube/Download?id={value}">{value}</a>`
- `itemType` 为空 → `value.ToString()`

`formatDuration(value)`：秒 → `N天 HH:mm:ss`（`7200` → `02:00:00`，`180000` → `2天 02:00:00`），非数字原样返回。

### 8.7 ★ `itemType` 缺失时的字段名语义兜底（本项目必需）

**ATTS 的 `Model.xml` 一个 `itemType` 都没声明**（`grep -c itemType` = 0），魔方 RCL 自带实体也大多如此——
`Mobile`/`Email` 只有 `DataType=String`。只认 `itemType` 的话，「组件选择」在缺元数据时会**静默退化为原样输出**。

`inferSemanticKind(name)` 仅在 **`itemType` 为空时**按字段名兜底：

| 字段名匹配 | kind | 例 |
|---|---|---|
| `mobile` / `phone` / `tel` / `fax`（可带 `no`/`number`） | `tel` | `Mobile`、`ContactPhone`、`FaxNo` |
| `email` / `mail`（可带 `address`） | `mail` | `Email`、`MailAddress` |
| `url` / `homepage` / `website` / `link` | `url` | `Homepage` |

**边界（刻意收窄，不要扩）：**
- 只兜底**误判无副作用**的三类（多/少一个 `mailto` 链接不影响读数据）；
- 后缀黑名单 `device|template|config|setting|log|count|time|date`：`MobileDevice`、`EmailTemplate` 不误判；
- **日期、数值、字典绝不靠字段名猜**——它们已有 `typeName` / `map` / `mapField` / `dataSource` 这些权威依据；
- `itemType` 一旦显式声明，**一律以 `itemType` 为准**（第 2 步先于第 8 步命中，兜底不覆盖显式声明）。

### 8.8 详情侧：`DetailCellValue.vue`（把 11 段分支链收成一个组件）

`DetailDrawer` 原来是「tab 分支」与「扁平分枝」各写一遍同一套 `v-if` 链，任何新增形态都只能改一处、必定漂移。
现抽为 `components/cube/DetailCellValue.vue`，模板只剩一行：

```vue
<el-descriptions-item v-for="f in g.fields" :key="f.name" :label="f.displayName || f.name">
  <DetailCellValue :cell="cellOf(f)" :f="f" />
  <div v-if="hint(f)" class="cube-detail__hint">{{ hint(f) }}</div>
</el-descriptions-item>
```

组件按 `cell.kind` 分支，**详情专属的三处表现**：

| kind | 详情渲染 | 列表渲染 |
|---|---|---|
| `html` | 纯文本（同列表；Element 仓未引 `v-html`，避免 XSS 面） | 纯文本 |
| `dict-missing` | `el-tooltip` + `.cube-cell__dict-missing` 灰字虚线下划线 | 同一类名（全局 `page.css`） |
| `empty` | 灰 `—` | 灰 `—` |

**样式归属（踩过的坑）：** `cube-cell--muted` / `cube-cell__tags` / `cube-cell__image` / `cube-cell__color` /
`cube-cell__color-dot` 这些是 `assets/core/styles/page.css` 里的**全局类**，子组件直接引用即可，
**不要**搬进 `<style scoped>` 复制一遍。只有新造的 `.dc-image` / `.dc-richtext` / `.cube-cell__dict-missing`
写在组件自己的 `<style scoped>` 里——否则 `check-ui-classes` 会判悬空类（类名无对应规则）。

### 8.9 列表侧的两个细节（`el-table` 与 TDesign `table` 不一样）

1. **`show-overflow-tooltip` 要与形态联动**：
   `:show-overflow-tooltip="col.control !== 'switch' && !isMulti(col.field)"`。
   `switch` 与多值（`tags`）本身不换行也不该出省略号 tooltip，否则鼠标悬停会飘出一个重复内容的黑框。
2. **列宽由 `buildColumns` 的 `control` 决定，不由 `kind` 决定**：
   `datetime` 168 / `date` 120 / `time` 100 / `number` 120 / `switch` 88 / `color|icon|image` 96，
   长文本（`textarea`/`rich-text`/`markdown`/`json`）给 `minWidth: 220`，其余 `minWidth: 110~140`。
   **`buildColumns` 不用改**——`kind` 是运行时按**值**算的（同一列可能既有空值又有日期），
   拿它定列宽会导致同一列宽随数据跳动。

### 8.10 落地检查清单（动这一层时逐条过）

- [ ] `resolveCell` 的**判定顺序**没被打乱（尤其第 1 步空值、第 5 步字典，二者最易被新分支挤后）
- [ ] 新增 `CellKind` 时，`DetailCellValue.vue` **加了对应分支**（列表与详情共用这一个组件，加一次即两处生效）
- [ ] 新增 `CellKind` 时，用到的类名**都有样式规则**（全局 `page.css` 或组件 `scoped` 之一），否则 `check-ui-classes` 判悬空
- [ ] `DetailDrawer` 模板里**没有**再长出第二份分支链，只剩 `<DetailCellValue>` 一行
- [ ] `ListPage` 里**没有**残留 `display()` / `isEmpty()` / `labelOf` / `multiLabels` 的本地调用（应只剩 `cellOf`）
- [ ] `dict-missing` **不许**退回 `text`（否则值集缺项重新隐形）
- [ ] 判空阈值仍是 `year <= 1901`，没有为了「看起来正常」改成精确匹配 `0001-01-01`
- [ ] 改完跑：`vue-tsc --noEmit` → `vite build` → `check-all.mjs "<工程绝对路径>/web"`
- [ ] 有真实数据时浏览器复核：日期不带 `00:00:00`、空日期显示 `—`、外键显示名称、手机号可点、缺项灰字虚线
