<!-- SHARED:cellview -->
<!-- 本块由 shared/blocks/cellview.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/cellview.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

> **本模型回答的问题：**「表单已经成下拉了，为什么列表和详情还显示原始值？」
> —— 因为「控件选择」回答的是**编辑**用什么组件，「这一格**该长什么样**」是另一个问题，
> 必须单独有一个纯函数，且列表与详情只准调它。

{{H_ACCIDENT}} 一次真实事故：多套分支链各自演化

`labelOf` 只回答「这个值**映射成什么文字**」，回答不了「这一格**该用什么形态**」。

历史上两仓都犯过同一个错，只是症状位置不同：

| 仓 | 列表侧 | 详情侧 |
|---|---|---|
| TDesign | `buildColumns` 只判一个 `isMapped` 就交给 `labelOf` | `DetailDrawer.cellOf` 另写一套「itemType → 多值 → 映射 → 布尔 → 文本」 |
| Element Plus | `ListPage` 表格插槽 8 段 `v-else-if` | `DetailDrawer` 模板 11 段独立分支链 |

两处都不完整，且都在各自进化，于是同一份数据在列表与抽屉里出现两种形态，**且不报任何错**。
`GET /api/People/Employee` 实测（ATTS，`Model.xml` 一个 `itemType` 都没声明）：

| 症状 | 根因 |
|---|---|
| `birthDate` 显示 `1985-03-12 00:00:00` | 列表/详情都没有日期形分支，`String(value)` 原样输出 |
| `leaveDate` 显示 `0001-01-01 00:00:00` | XCode 空 `DateTime` 落 `DateTime.MinValue`，`isEmpty` 只挡 `null/''` |
| `idCardHash` 整段 64 位 SHA256 铺开 | 没有「摘要 / 长文本」概念，全靠 `ellipsis` / `show-overflow-tooltip` 掩盖 |
| `departmentId: 0` 显示裸 `0` | `labelOf` 拿不到字典时返回原值，**且调用方无法知道它没命中** |
| `mobile` 是不可点的纯文本 | 没有联系方式形分支；`itemType` 缺失时无兜底 |

**结论：形态判定必须抽成纯函数 `resolveCell`，列表与详情都只调它。**

{{H_TYPES}} 三个类型：`CellKind` / `CellView` / 判定入口

```ts
export type CellKind =
  | 'empty' | 'text' | 'password' | 'image' | 'color' | 'file' | 'icon'
  | 'tags' | 'mapped' | 'dict-missing' | 'bool' | 'date' | 'datetime'
  | 'duration' | 'number' | 'mail' | 'tel' | 'url' | 'html' | 'link';

export interface CellView {
  kind: CellKind;   // 形态：决定渲染器出什么元素
  text: string;     // 主文本：兜底渲染 / tooltip / 导出都取它（tags 为顿号拼接结果）
  list: string[];   // kind=tags 时逐项映射后的标签
  raw: unknown;     // 原值，供排序、导出、二次加工（image/color/file 也需要）
}

export function resolveCell(f: DataField, value: unknown, lookups?: LookupMap): CellView
```

> **★ 签名按仓而定，不是笔误：** 上面是**基线签名（三参数）**。若该仓已实现 `useLov()` 运行时，
> 追加第四个可选参数 `lovOptions?: Record<string, { value: string|number; label: string }[]>`。
> **没有 `useLov` 的运行时就绝不要加空参数占位** —— 一个永远为空的 `lovOptions` 会诱导调用方
> 以为「LOV 值集已解决」，从而不去查为什么 LOV 字段仍显示原始码值。
> 接入 `useLov` 时改这一个签名即可，所有调用点会一起被类型检查顶出来。

`resolveCell` 是**唯一判定入口**，两个消费方都不得旁路：

| 消费方 | 取值 | 渲染 |
|---|---|---|
| 列表 | `resolveCell(f, row[camel(primaryKey)]...)` | `{{RENDER_LIST}}` |
| 详情 | `resolveCell(f, data[camel(f.name)], lookups)` | `{{RENDER_DETAIL}}` |

{{H_ORDER}} 判定顺序（首个命中即采用，顺序本身是契约）

1. **空值**：`isUnsetValue(value)`（`null` / `''` / `0001-01-01` 前缀）**或** `isEmptyDateValue(value)`（年 ≤ 1901）→ `empty` → 渲染空占位 {{EMPTY_MARK}}
2. **展示型 `itemType`**（看控件，不看值）：`password` → 掩码 `••••••`；`image`/`avatar`/`attachment` → 缩略图；`color` → 色点；`icon` → 字体图标；`file`/`upload` → 下载链接
3. **富文本**：`html`/`richtext`/`markdown` → `html`（**列表一律剥标签取纯文本**，见下方渲染差异）；`json` → `text`（`JSON.stringify`）
4. **多值**（`isMultiValue(f)` 或值是数组，逗号分隔串见 `mapField` 多值约定）→ 逐项 `labelOf` 后 `tags`
5. **字典 / 外键** → 命中 `mapped`；**有源未命中 → `dict-missing`**
6. **布尔** → `bool`（是 / 否）
7. **日期 / 时长**：`datetime` → `formatDateValue(v, true)`；`date` → `formatDateValue(v, false)`；`itemType` 以 `timespan` 开头 → `formatDuration(v)`（**值是秒**）
8. **联系 / 网址**：`control` 为 `tel`/`email`/`url` 优先；`itemType` 为空时用 `inferSemanticKind(f.name)` 兜底 → `tel` / `mail` / `url`
9. **数值**：`control === 'number'` 或 `typeName` 在 `NUMERIC_TYPE_NAMES` 内 → `number`，按 `f.scale` 定小数位
10. **兜底** → `text`（`labelOf(...) || String(value)`）

> **第 1 步必须在第 7 步之前**，否则空日期会被格式化成 `0001-01-01`——这是最容易在重构中被挤后的两处之一（另一处是第 5 步字典）。
> **第 5 步必须在第 6/7 步之前**，否则枚举字段会先被数值分支吃掉（`性别=2` 显示 `2` 而不是「女」）。

{{H_DICTMISS}} ★ `dict-missing`：把「值集缺项」变成可见缺陷

第 5 步刻意把「值没变」拆成两种**语义完全不同**的情况：

- **没有字典源** ⇒ 原值就是真相（`Occupation = "工程师"`），渲染 `text`，正常显示；
- **有字典源但没命中** ⇒ **脏数据 / 值集不全**，渲染 `dict-missing`：原值 + 灰字虚线下划线 + tooltip「未匹配到字典项」。

判据 `hasOptionSource(f, lookups)`：`map` 非空 / `dictEntries(dataSource)` 非空 / `isMapDictField` /
`lovCode` 有值集 / 枚举字段在 `lookups` 里有非空字典 / 外键字段能在 `lookups` 里找到非空字典 —— 任一成立即为「有源」。

> **为什么值得单独一个 kind：** 静默显示原值时，`性别=9` 和「值集还没加载」看起来一样"正常"，
> 缺项会永远藏在页面里。ATTS 一上此形态**一次暴露 8 处值集缺项**（`身份证件类型=01`、`民族代码=01`…），
> 全是 `map` 未覆盖的码值——**退回 `text` 就再也发现不了**。

{{H_DATE}} 日期：`isEmptyDateValue` 为什么比 `isUnsetValue` 宽

`isUnsetValue` 只挡 `0001-01-01` **前缀**。但真实库里的「空日期」至少有三种：

| 来源 | 落值 |
|---|---|
| XCode `DateTime.MinValue` | `0001-01-01 00:00:00` |
| 历史 Excel 导入（1900 基准） | `1899-12-30` |
| 手工清洗过的脏值 | `1900-01-01` |

故 `isEmptyDateValue` 用 **`getFullYear() <= 1901`** 判空，与框架 `ViewHelper.FormatValue` 的 `Year <= 1` 同源，
刻意放宽 100 年以覆盖上述脏值。`formatDateValue(value, withTime)` 的规则：

- `withTime=false` → `yyyy-MM-dd`
- `withTime=true` → `yyyy-MM-dd HH:mm:ss`，但**时分秒均为 `00` 时退化为纯日期**（本身就是日期的列不该被加上无意义的 `00:00:00`）
- 空值 / 基准日期 → `''`（由 `empty` 渲染成占位符）
- 支持 `Date` 对象、`10 位` / `13 位` 时间戳、`yyyy-MM-dd` / `yyyy/MM/dd` 字符串；**无法解析 → 原样返回**（不吞数据）

{{H_DURATION}} 时长：`TimeSpan` 的值语义是**秒**（反编译实证）

依据框架 `ViewHelper.FormatValue(string itemType, object value, string description)`
（`NewLife.Cube.dll` 6.17.2026.1202 反编译，完整契约见本文件 `FormatValue` 一节）：

- `TimeSpan` 前缀 → `TimeSpan.FromSeconds(Utility.ToInt(value, 0))`，**值是秒**，不是毫秒、不是 tick；
  并按 `description` 含「毫秒 / 分 / 小时」切换单位
- `Time` 前缀 → 值是**时间戳**：`ToDateTime(ToLong(value)).ToLocalTime()`，`Year <= 1` 返回 `""`
- `GMK` / `file` / `image` → `<a href="/Cube/Download?id={value}">{value}</a>`
- `itemType` 为空 → `value.ToString()`

`formatDuration(value)`：秒 → `N天 HH:mm:ss`（`7200` → `02:00:00`，`180000` → `2天 02:00:00`），非数字原样返回。

{{H_INFER}} ★ `itemType` 缺失时的字段名语义兜底（本项目必需）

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

{{H_CHECKLIST}} 落地检查清单（动这一层时逐条过）

- [ ] `resolveCell` 的**判定顺序**没被打乱（尤其第 1 步空值、第 5 步字典，二者最易被新分支挤后）
- [ ] 新增 `CellKind` 时，**列表渲染器与详情组件都加了分支**（{{RENDER_FILES}}）
- [ ] 新增 `CellKind` 时，用到的类名**都有样式规则**（{{CHECK_CLASSES}}）
- [ ] 详情模板里**没有**再长出第二份分支链，只剩一行 `<DetailCellValue>`
- [ ] 列表页里**没有**残留 `display()` / `isEmpty()` / `labelOf` / `multiLabels` 的本地调用（应只剩 `cellOf`）
- [ ] `dict-missing` **不许**退回 `text`（否则值集缺项重新隐形）
- [ ] 判空阈值仍是 `year <= 1901`，没有为了「看起来正常」改成精确匹配 `0001-01-01`
- [ ] 改完跑：{{CHECK_ALL}}
- [ ] 有真实数据时浏览器复核：日期不带 `00:00:00`、空日期显示占位符、外键显示名称、手机号可点、缺项灰字虚线

<!-- /SHARED:cellview -->
