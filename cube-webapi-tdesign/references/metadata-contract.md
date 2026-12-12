# 魔方 WebApi 元数据契约（前端视角）

> 本文件是 `cube-webapi-tdesign` 的权威契约参考。后端实现细节见 `cube-webapi-backend` 技能（第四节、第五节）。
> 所有响应经 `ApiFilter` 统一序列化：**Int64 以字符串传输**（避免 JS 精度丢失）。
>
> ⚠️ **两层大小写，不要写成一种（6.15.2026.901，2026-10-04）**：`GET /api/{area}/{controller}` 的**行 JSON 键**是 camelCase（`id`/`categoryID`/`purchasedDate`/`createTime`）。`GetFields`/`GetPage` 列定义的 **`name` 取值**仍是 PascalCase（`Id`/`Name`/`CategoryName`，`mapField` 如 `CategoryID`；本版是 `Id` 不是 `ID`）。更早版本的行键可能仍是 PascalCase。`normalizeRows` 对已经是 camelCase 的行是幂等兜底（`ID→id`、`ParentID→parentID`），不要为了迁就旧句去改 6.15 的接口。详见 SKILL.md「字段命名归一」。

## 1. 统一响应信封

```typescript
interface ApiEnvelope<T> {
  code: number;          // 0 = 成功；401 = 未登录；403 = 无权限；其它 = 业务错误
  message: string;       // 成功/失败提示
  data: T;               // 业务数据
  traceId?: string;
  fieldErrors?: { field: string; message: string }[]; // 字段级校验错误（开启 EnableFieldValidation 时）
}

interface ApiListEnvelope<T> extends ApiEnvelope<T[]> {
  page: { pageIndex: number; pageSize: number; totalCount: number; sort?: string };
  stat?: T;              // 统计行（p.State 聚合）
}
```

## 2. 实体标准接口路由（REST）

| 动作 | 路由 | 动词 | 权限位 | 返回 |
|------|------|------|--------|------|
| 列表 | `/api/{area}/{controller}` | GET | Detail(1) | `ApiListEnvelope<TEntity>` |
| 详情 | `/api/{area}/{controller}/{id}` | GET | Detail(1) | `ApiEnvelope<TEntity>` |
| 新增 | `/api/{area}/{controller}` | POST | Insert(2) | `ApiEnvelope` |
| 修改 | `/api/{area}/{controller}` | PUT | Update(4) | `ApiEnvelope`（**主键在 body，不在 URL**） |
| 删除 | `/api/{area}/{controller}?id=xxx` | DELETE | Delete(8) | `ApiEnvelope`（**id 在 query，不在 URL path**） |
| 元数据(单类) | `/api/{area}/{controller}/GetFields?kind=1` | GET | 匿名 | `ApiEnvelope<DataField[]>` |
| 页面(全量) | `/api/{area}/{controller}/GetPage` | GET | 匿名 | `ApiEnvelope<PageSchema>` |
| 上传 | `/api/{area}/{controller}/UploadFile` | POST | — | `ApiEnvelope<{attId,filePath,contentType}>`（form-data 字段 `file`，参数 `id`/`title`） |
| 图表 | `/api/{area}/{controller}/GetChartData` | GET | Detail(1) | `ApiEnvelope<Object[]>` |
| 导出 | `/api/{area}/{controller}/ExportFile?format=csv` | GET | Detail(1) | 文件流 |

> ⚠️ **修改/删除契约（高频坑，实测 405）**：第三代 WebApi 的修改/删除打**主路由**——`PUT /{area}/{controller}`（主键在 body）、`DELETE /{area}/{controller}?id=xxx`（id 在 query）。写成 `PUT|DELETE /{a}/{c}/{id}`（id 在 URL path）后端无此路由 → 405（详见 SKILL.md §七「编辑保存/删除 405」）。

> ⚠️ **端点前缀按「控制器有没有 `[Area]`」分族（2026-09-13 dump 真实路由表实证，旧结论已推翻）**：
> - **根族**（`NewLife.Cube.Controllers.*`，无 `[Area]`）→ **不带 `/api`**：登录 `/Auth/Login`、字典 `/Cube/Lookup`、签名清单 `/Cube/Apis`、菜单树 `/Cube/MenuTree`；加 `/api` 一律 **404**。
> - **区域族**（带 `[Area]`，含框架 Area 控制器）→ **必须带 `/api`**：菜单 **`/api/Admin/Index/GetMenuTree`**、实体 `/api/{area}/{controller}`。
> - ⚠️ **旧版本把菜单写成无前缀 `/Admin/Index/GetMenuTree` 是错的**（`IndexController` 挂 `[AdminArea]`）。漏前缀**不报错**，会落 SPA 兜底返回 `200 + text/html`。详见 SKILL.md 铁律 H2/H3。
> - ⚠️ **菜单两个端点分属两族**：区域族那条子级 `Where(m => m.Visible)`（隐藏页收不到）；根族 `/Cube/MenuTree` 只看 `IsAccessible`，隐藏页完整返回。**`/Cube/MenuTree` 匿名返回 302 是未登录跳转，不是「不是 API」**。选型见 SKILL.md §4.12 选型表。

## 3. GetPage —— 前端引导页的核心（一次性取齐 schema）

`GET /api/{area}/{controller}/GetPage` 返回：

```jsonc
{
  "code": 0,
  "data": {
    "setting": {                 // PageSetting（camelCase）
      "navView": 0,
      "enableNavbar": true,
      "enableToolbar": true,
      "enableAdd": true,         // 后端是否允许“新增”
      "enableKey": false,
      "enableSelect": true,
      "enableFooter": true,
      "isReadOnly": false,       // 只读控制器（ReadOnlyEntityController）为 true
      "enableTableDoubleClick": true,
      "orderByKey": true,
      "doubleDelete": false
    },
    "list":    [ /* DataField[] 列表列 */ ],
    "addForm": [ /* DataField[] 新增表单 */ ],
    "editForm":[ /* DataField[] 编辑表单 */ ],
    "detail":  [ /* DataField[] 详情 */ ],
    "search":  [ /* DataField[] 搜索条件 */ ]
  }
}
```

> **关键**：`GetPage` 只返回 **schema（字段定义）**，不含行数据。行数据由 `Index()`（`GET /api/{area}/{controller}`）单独拉取。
> 前端推荐：进入页面先 `GetPage` 取 schema（可缓存到路由级），再 `Index` 取数据。

> ### ★ `data.entity.primaryKey` —— 主键名的唯一权威（2026-12-12 实测）
>
> `Meta` / `GetPage` 响应的 `data` 下除五段视图外还有 `entity` 段，其中 `primaryKey` 是**后端原始字段名**（`ID` / `EmpId` / `StuNo`），这是排序、行键、单条读写共用的主键名来源。
>
> | 用途 | 取值方式 | 注意 |
> |---|---|---|
> | 排序参数 `sort=` | **原名** `entity.primaryKey`（如 `EmpId`） | 不要 camel |
> | 表格 `row-key` / `getRowKey()` | `camel(primaryKey)`（如 `empId`） | 行键已被 `normalizeRows` 归一为 camelCase |
> | 单条读写 id | `getRowKey(row, camel(primaryKey))` | 见 §2 的 PUT/DELETE 契约 |
>
> **禁止硬编码 `'ID'`**：业务主键实体（`Employee.EmpId`、`Student.StuNo`）没有 `ID` 列。`sort=ID` 打到这类控制器 → 后端 `code=500「不包含排序字段[ID]」`，但 **HTTP 依然是 200**，前端按「无数据」渲染 —— 极容易被误判成「后端没数据」。
> **回退链**：`entity.primaryKey` → 五段视图里 `primaryKey === true` 的 `f.name` → 都没有就**放弃**（不要猜 `id`）。落地 `useEntityResource.pickPrimaryKey()`。
>
> ⚠️ `entity` 段**不是所有部署都有**：`ConfigController` 的 `Meta` 有 `entity`、实体控制器的 `GetPage` 也有，但自定义精简 DTO 可能整段缺失 —— 故必须有字段级回退。

## 4. DataField —— 字段描述符（驱动动态表格/表单）

`GetFields` / `GetPage` 中的每一项都是一个字段描述符，序列化后（camelCase）典型结构：

**实测真实结构**（`GET /api/Admin/{Entity}/GetPage`，以 `User.DepartmentName` 为例）：

```jsonc
{
  "name": "DepartmentName", "displayName": "部门", "description": "部门。组织机构",
  "category": "登录信息", "typeName": "String", "itemType": null,
  "length": 0, "precision": 0, "scale": 0,
  "nullable": false, "primaryKey": false, "readOnly": false,
  "visible": false, "required": false, "authority": null,
  "extended1": null, "extended2": null, "extended3": null,
  "mapField": "DepartmentID", "lovCode": null,
  "getExpand": null, "retainExpand": false, "expand": null
}
```

| 属性 | 类型 | 含义 | 前端用途 |
|------|------|------|----------|
| `name` | string | 字段名（★ 实测真实后端为 **PascalCase**，如 `Name`、`ParentID`、`CategoryName`；注意这是**字段名的取值**，JSON **键名**是 camelCase） | 后端原始命名经 `camel()` 归一为 camelCase 后作行 key / 表单字段名（`id`/`parentID`）；`xxxID/xxxIDs` 后缀参与控件选型 |
| `displayName` | string | 显示名（中文标签） | 列标题 / 表单 label |
| `description` | string? | 字段说明 | placeholder / tooltip |
| `category` | string? | 分组（camelCase，可为空串或 `null`） | 表单按此分 tab，空 → 「默认」组 |
| `typeName` | string? | 类型名：基础类型（`String`/`Boolean`/`Int32`/`Int64`/`Double`/`DateTime`）**或枚举类型名**（`SexKinds`/`MenuTypes`…） | 控件选型核心依据（见 field-renderers.md §1） |
| `itemType` | string? | 特化编辑器：`html`/`mail`/`mobile`/`TimeSpan` | 富文本 / 邮箱 / 手机号输入 |
| `length` | number? | 字符串长度上限 | `maxlength`；>200 视为长文本→textarea |
| `required` | boolean? | **界面是否必填**（UI 语义） | `true` ⇒ 必填校验 + 红星 |
| `nullable` | boolean? | **是否允许为空**（NOT NULL 约束）。**三态**：`false`=明确不可空 / `true`=可空 / **未下发=按可空处理** | 仅 `false` 参与必填推断（见 §4）；`true` 与未下发均不加必填校验 |
| `primaryKey` | boolean? | 主键 | 列表/表单排除，不要求用户填写 |
| `isIdentity` | boolean? | 自增标识 | 新增表单隐藏、禁用 |
| `readOnly` | boolean? | **是否只读** | 表单控件 `disabled`，值只展示 |
| `visible` | boolean? | 是否可见 | ⚠️ 实测恒为 `false`，**不可用于判断隐藏列** |
| `sortable` | boolean? | 可排序 | 列表列 `sortable` |
| `mapField` | string? | **映射字段指向的原始字段名**（如 `DepartmentID`）；非空 ⇒ 该字段是映射字段 ⇒ 下拉 | 控件选型 + lookups 基名（见 field-renderers.md §3.6）。**⚠️ 只放原始字段名，绝不放字典串** |
| `lovCode` | string? | 关联源编码（如 `Role`） | 异步下拉字典的关联源标识 |
| `authority` | string? | 字段级权限 | 预留（实测为 `null`） |
| `extended1~3` | any? | 扩展属性 | 预留（实测为 `null`） |
| `map` | `Record<string,string>`? | 枚举/字典映射（值→显示） | 下拉选项 + 列表回显 label |
| `dataSource` | `{text,value}[]` \| `Record<string,string>`（**双形态**）? | 外键/数据字典选项源（框架注释原文：**「多选数据源」**） | 下拉选项（优先级低于 `map`），经 `fieldRender.dictEntries()` 归一。**字典必须走这里** |

> ℹ️ **`dataSource` / `lovCode` 的可得性按控制器类型分叉（2026-10-22 实测 Cube 6.13.2026.802）**：
> - **实体控制器**（`EntityController`，字段来自 XCode 字段集合）：`SetLov` 显式下发 `lovCode`
>   （`Enum.{类型全名}` 或 `List.*`）；`dataSource` 由 `FieldItem` / `DataSource` 委托产生，形态见上表双形态。
> - **`ConfigController<T>`（配置页）**：字段由 `ObjectController.GetMembers()` **反射属性**生成，
>   **既无 `dataSource` 也无 `lovCode`**（实测 Admin/Cube 82、Admin/Xcode 23、Admin/Core 15 个字段，带字典信息者 **0 个**）。
>   配置页要出中文下拉，必须由后端另发映射端点补 `lovCode`，前端再用 `useLov` 消费 ——
>   完整链路见 `config-controller.md` §6。
> - ⇒ **不要用「元数据里没有字典信息」反推「该字段没有字典」**；配置页这条支路必须显式补。
> - ⚠️ 收到对象形态的 `dataSource` 时，`Array.isArray` 判断会把它判成「无选项」而丢弃；
>   归一化请走 `fieldRender.dictEntries()`（或自行兼容 `Object.entries`），不要只判数组。

<!-- SHARED:mapfield-redline -->
<!-- 本块由 shared/blocks/mapfield-redline.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/mapfield-redline.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

> ### ★ `mapField` 与 `dataSource` 的分工（2026-12-12，Cube 6.17.2026.1202 反编译 + 实测）
>
> | 属性 | 框架 XML 注释原文 | 下发 JSON | 正确用途 |
> |------|------------------|----------|---------|
> | `mapField` | 「映射字段」 | 有 | **值 = 原始字段名**（`DepartmentName` → `mapField="DepartmentID"`） |
> | `dataSource` | 「**多选数据源**」 | 有 | 字典 / 值集选项（`{"1":"男","2":"女"}`） |
> | `MapProvider` | 「映射提供者」 | **无**（`[JsonIgnore]`） | 服务端内部，前端不可见 |
> | `valueField` | 「取值字段。列表单元格优先取该字段值，为空时回退到本字段」 | 有 | 列表列取值重定向 |
>
> **红线：字典串（`"1=男,2=女"`）绝不能写进 `mapField`。**
> `mapField` 是双语义的：元数据侧读作「映射字段」⇒ 前端判成下拉；
> 但数据侧 `EntityController.OnProject` 会把它当 **属性名** 去实体取值，取不到就**补一个同名 null 键**：
>
> ```json
> // GET /api/People/Employee（错误做法实测）
> {"empId":"T9001","gender":"1","1=男,2=女":null}   // 行键 22 → 27，列表整片空白
> ```
>
> 正确做法：`OnConfigureFields` 里给 `field.DataSource` 赋 `Dictionary<string,object>`，
> `ToDictionary()` 会单独把它展开成 `dataSource`，**实体行不受任何影响**。
>
> **三条推论，写完代码前逐条对照：**
>
> 1. **`MapField` 的合法值只有「本实体/本视图上真实存在的字段名」**，且该字段通常就是外键列（`DepartmentID`）。
>    写成 `"1=男,2=女"`、`"Sex"`、甚至中文标签，都会让行 JSON 多出一个 `null` 假列。
> 2. **行键数量是自检指标**：同一接口若某次改动后多出行键（22 → 27），先查 `mapField` 是否被写脏，
>    再查 `Extended*` / 自定义投影。假列不会报错，只会让表格空白或后半列错位。
> 3. **前端 `labelOf` / `resolveCell` 只读 `map` / `dataSource` / `lookups`**，绝不从 `mapField` 取字典值——
>    `mapField` 的唯一用途是**表单控件选型**与 `lookupBaseName` 取字典基名。

<!-- /SHARED:mapfield-redline -->

> **必填判定（三级，2026-09-23 收敛，务必按此实现）**：`required` 是 UI 语义、`nullable` 是数据库约束，二者**不可互相推导**。
> - `required === true` → 必填；
> - 否则 `nullable === false`（明确 NOT NULL）→ 必填；
> - `nullable === true` 或 **未下发（null / undefined）** → **不必填（缺省宽松）**。
>   另排除主键/自增/`readOnly`/审计字段（`CreateTime`/`UpdateTime`/`CreateUserID`/`UpdateUserID`/`CreateIP`/`UpdateIP`…）——它们由系统赋值。
>   ⇒ 一句话：**只有后端明确说「必填」或「不允许为空」才必填；没明说的一律按可空处理。**
> - ⚠️ 本框架实测对所有字段下发 `required:false`（**1452 个描述符中 `required:true` 出现 0 次**），若把
>   `required===false` 当「明确不必填」，连 `Name` 这类业务必填项都不会校验。**故 `required` 仅在为 `true` 时生效**。
> - ⚠️ 反例：直接用 `!nullable`（即把「未下发」也当不可空）当必填，会把 `ID`/`CreateTime`/`CreateUserID` 也标红星；这类系统字段须由排除表豁免。
> - ⚠️ **`nullable` 是唯一非 `=== true` 的布尔位**：它要区分「未下发」这第三态，判据写作 `!== false`（未下发视同可空）。
> - ⚠️ **布尔键「恒下发」——不得据「键缺失」做判断**（旧版本文档曾断言「Cube 省略取值为 false 的布尔键」，
>   **已证伪**）：频次统计 `nullable` 387 / `required` 0 曾被误读成「键出现次数」，实为「**取值为 `true` 的次数**」
>   （若是键出现次数则应为 1452 = 100%）。真实 `GetPage` 抓包 `userpage.json`：129/129 字段全部显式带
>   `"nullable":false,"required":false,"primaryKey":false,"readOnly":false`。
>   **源码依据**：`NewLife.CubeNC/ViewModels/DataField.cs` 中这些属性均为非空 `Boolean` 值类型，
>   `System.Text.Json` 默认不忽略 false（全仓仅 `AiController.cs` 设 `WhenWritingNull`，只忽略 null）。
>   故 `primaryKey`/`readOnly`/`visible` 等统一写 `f.xxx === true`，**不要写 `f.xxx === false`，也不要依赖键缺失**；
>   **唯一例外是 `nullable`** —— 它需区分「未下发」第三态，判据为 `!== false`（未下发视同可空，见上「必填判定」）。
>   ⚠️ 上述「恒下发」只对**本框架自带控制器**成立；自研控制器 / 精简 DTO / 第三方实现可能整键缺失，
>   故必填兜底方向必须是**宽松（不必填）**，否则表单会被卡在一堆后端从未声明要求的字段上。
> 统一实现见 `fieldRender.resolveFieldBehavior()`。
>
> ℹ️ `textAlign`/`maxWidth`/`dataAction`/`header`/`headerTitle` 来自 `NewLife.CubeNC/ViewModels/ListField.cs`
> （**不在** `DataField.cs`），抓包是**多源合并视图**。

> 不同后端版本个别属性名可能微调（如 `type` vs `typeName`）。以 `cube-webapi-backend` 与运行时实际 JSON 为准；渲染器对缺失字段做容错。

## 4.5 ★ `ViewHelper.FormatValue` —— 框架官方的「值 → 文字」权威（前端必须对齐）

<!-- SHARED:formatvalue -->
<!-- 本块由 shared/blocks/formatvalue.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/formatvalue.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

> 反编译 `NewLife.Cube.dll` **6.17.2026.1202**，`NewLife.Cube/ViewHelper.cs`，静态方法签名：
> `public static String FormatValue(String itemType, Object value, String description = null)`

这是**原生刀锋页**渲染单元格的格式化函数。前端自研列表/详情要做到「和框架看到的一样」，就必须按此函数的口径实现，而不是按 `typeName` 猜。

| `itemType` 前缀 | 值语义 | 框架算法 | 前端对应 |
|---|---|---|---|
| `TimeSpan`（`TimeSpan` 开头任意大小写） | **值 = 秒数**（不是毫秒、不是 tick） | `Utility.ToInt(value, 0)` → `TimeSpan.FromSeconds(...)`；再按 `description` 关键字切单位：含「毫秒/ms/millisecond」→ `TotalMilliseconds`、含「分/minute」→ `TotalMinutes`、含「小时/hour」→ `TotalHours`，都不含则 `TotalSeconds`；格式串取 `TimeSpan:` **冒号后**的部分（如 `TimeSpan:HH:mm`） | `formatDuration()`：秒 → `N天 HH:mm:ss`（`field-renderers.md` §10.5） |
| `Time`（`Time` 开头且不是 `TimeSpan`） | **值 = 时间戳**（Unix 秒或 XCode 的 OMaticTime） | `ToDateTime(ToLong(value)).ToLocalTime()`；**`Year <= 1` 返回空串** | 按 `datetime` 渲染，判空走 `isEmptyDateValue`（`field-renderers.md` §10.4） |
| `GMK` / `file*` / `image*` | 值 = 文件 id | 返回 `<a href="/Cube/Download?id={value}">{value}</a>` **原始 HTML 串** | 渲染成 `renderCellView`（`assets/core/api/fieldRender.ts`）+ `DetailCellValue.vue` 里的下载链接 / 缩略图，**不要 `v-html` 这串** |
| 空 / 其它 | — | `value?.ToString()` | 走 `resolveCell()` 的常规判定 |

**三条必须照抄的细节：**

1. **`TimeSpan` 的单位是秒。** 若 `Model.xml` 里声明 `itemType="TimeSpan"` 却存分钟数，列表会显示 `1:40:00` 而不是 `00:01:40`——值域错了格式化救不回来。存秒还是存分钟必须在 `description` 里写明，前端按 `description` 关键字切单位。
2. **`Time` 的 `Year <= 1` 判空** 与 XCode 空 `DateTime` 落 `0001-01-01` 是**同一物理事实的两处表现**。前端判空阈值放宽到 `year <= 1901`（覆盖 `1899-12-30` / `1900-01-01` 两种历史脏值），见 `field-renderers.md` §10.4。
3. **`GMK`/`file`/`image` 返回的是带 `<a>` 的 HTML 串**，直接 `v-html` 有 XSS 面（`value` 未转义进 `href`）。前端自己拼链接 / 图片组件，不用框架这串。

> ⚠️ **`FormatValue` 的入参是 `itemType`，不是 `typeName`。** `itemType` 为空时它只做 `ToString()`——这正是「日期显示成 `2026-12-01 00:00:00`、空日期显示 `0001-01-01 00:00:00`」的根因：**框架原生页面走的是别的分支（`ListField` 上有独立格式化），并非 `FormatValue` 兜底**。所以前端不能把 `FormatValue` 当唯一真相，它是**语义字典**：告诉我们 `TimeSpan`=秒、`Time`=时间戳、`Year<=1`=空，而日期/数值/字典的具体形态仍由 `resolveCell()` 按类型判定。

<!-- /SHARED:formatvalue -->

## 4.6 ★ `itemType` 白名单与 `dataSource` 展开规则（反编译实证）

<!-- SHARED:meta-contract -->
<!-- 本块由 shared/blocks/meta-contract.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/meta-contract.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

### `IsEditableFormField` —— 哪些 `itemType` 会真的改变控件

> 反编译 `NewLife.Cube.dll` **6.17.2026.1202**，`NewLife.Cube/ViewModels/FormField.cs` 附近（`IsEditableFormField`）。

框架认得的 `itemType` 是**一个封闭白名单**，不在表内的值一律被当作普通输入框（**不报错、不提示**，这是「写了 `itemType="datetime"` 却什么都没变」的原因）：

```
json  html  icon  mail  area  richtext  markdown  password  textarea
lovtable  color  email  phone  money  area1  area2  area3  area4
avatar  mobile  number  fax  url  attachment  percentage  percent
singleselect  multipleselect  lovtablemulti
```

另有两类**前缀 / 正则**式识别：

- `file*`、`image*` → 文件 / 图片上传（`itemType.StartsWith("file")` / `"image"`）
- `decimal(x,y)` → 定点小数（正则 `^decimal\(\d+,\d+\)$`）

**前端对齐要点：**

- 声明式 `itemType` 优先于任何字段名推断。`itemType` 非空且在白名单内 ⇒ 按它选控件；**不在白名单内 ⇒ 忽略它**（别让一个拼错的 `itemType` 把字段变成异常形态）。
- `mobile` / `phone` / `fax` 框架认；`tel` **不在白名单**。但前端渲染可点拨号链接时 `tel` 是自己的 `CellKind`，不依赖后端 `itemType`——两者是不同层面的东西，别混。
- `percentage` / `percent` 是两套并存命名，判定要同时认。
- `number` 是「普通数字」；带精度的小数用 `decimal(18,2)` 这种写法，**`scale` 才是小数位权威**（`resolveCell` 数值分支按它 `toFixed`）。

### `DataField.ToDictionary()` 的 `dataSource` 展开

> 反编译 `NewLife.Cube.dll` 6.17.2026.1202，`NewLife.CubeNC/ViewModels/DataField.cs`（约 `ToDictionary()`，第 250 行）。

```csharp
// 三件事，按顺序
1) DataSource(null) 返回 IDictionary ⇒ 强转 Dictionary<string,string> ⇒ dictionary["dataSource"]
2) if (ItemType.EqualIgnoreCase("multipleSelect") || Name.EndsWith("s"))
       dictionary["multiple"] = true;          // ← 多选标志，前端判据之一
3) if (DataSource == null && Type.IsEnum)
       // 用枚举成员的 [Description] 现场生成 dataSource
```

三条落地结论：

1. **`dataSource` 是对象形态（`Record<string,string>`）时不要用 `Array.isArray` 判空**，走 `dictEntries()` 归一（本文件已声明双形态，此处给出源码依据）。`hasOptionSource()` / `resolveOptions()` 全靠这一步，判错会把整个字典列降级成原值。
2. **`multiple` 键可能凭空出现**：`Name.EndsWith("s")` 会让 `Remarks`、`Status`、`Address` 这类字段被判成多选。**不要只信 `multiple`**——真多选的判据应由 `typeName` 是否为数组/集合类型优先，`multiple` 仅作补充信号。两仓 `isMultiValue()` 均未读该键，是刻意的。
3. **枚举字段即使后端没配 `dataSource`，`ToDictionary()` 也会现场生成**。所以「枚举字段没有 dataSource」本身是异常信号，值得查注册顺序；另注意 `[DisplayName]` 加在**枚举成员**上会 `CS0592`（只允许类/方法/属性等），枚举成员只能用 `[Description]`——**这也是「下拉里全是英文枚举名」的根因**。

> ⚠️ **`MapProvider` 分支只对 `FormField` 生效**（源码：`else if (this is FormField && !IsNullOrEmpty(MapField) && MapProvider != null)`），且受 `Config<CubeSetting>.Current.MaxDropDownList` 限流。
> 这解释了一个高频困惑：`mapField` 在**表单**侧能出下拉，在**列表**侧看似也生效，但**数据侧** `OnProject` 会把 `mapField` 当属性名投影（补同名 `null` 键，行键 22 → 27，见本文件「`mapField` 与 `dataSource` 的分工」红线）。
> ⇒ **`mapField` 只用于表单控件选型与 `lookupBaseName` 取字典基名，绝不承载字典值。** 字典值只有两个来源：`map` / `dataSource`（后端给）与 `lookups`（前端拉）。

> ⇒ **`mapField` 只用于表单控件选型与 `lookupBaseName` 取字典基名，绝不承载字典值。** 字典值只有两个来源：`map` / `dataSource`（后端给）与 `lookups`（前端拉）。

### 必填相关：两条框架层事实（不含兜底方向）

> 这两条是 `DataField` 的客观行为，与本前端用什么 UI 库无关；**具体判据和第三态兜底方向属技能专属**，
> 见各仓「必填 / 只读 / 主键」一节 —— 两仓在此**有意分叉**，不要合并。

**事实一：`required` 在本框架里恒为 `false`。**
实测 **1452 个描述符中 `required:true` 出现 0 次**。故 `required` 只在为 `true` 时才有信息量；
把 `required === false` 当作「后端明确说不必填」会让 `Name` 这类业务必填项失去校验。

**事实二：布尔键「恒下发」，不得据「键缺失」做判断。**
旧文曾断言「Cube 省略取值为 false 的布尔键」，**已证伪**：频次统计 `nullable 387 / required 0` 曾被误读成
「键出现次数」，实为「**取值为 `true` 的次数**」（若是键出现次数则应为 1452 = 100%）。
真实 `GetPage` 抓包 `userpage.json`：129/129 字段全部显式带
`"nullable":false,"required":false,"primaryKey":false,"readOnly":false`。
**源码依据**：`NewLife.CubeNC/ViewModels/DataField.cs` 中这些属性均为**非空 `Boolean` 值类型**，
`System.Text.Json` 默认不忽略 `false`（全仓仅 `AiController.cs` 设 `WhenWritingNull`，只忽略 `null`）。
⇒ `primaryKey` / `readOnly` / `visible` 统一写 `f.xxx === true`，**不要写 `=== false`，也不要依赖键缺失**。
唯一需要区分第三态的是 `nullable`，它的写法由各仓自己定（见技能专属节）。

> ⚠️ 上述「恒下发」只对**本框架自带控制器**成立。自研控制器 / 精简 DTO / 第三方实现可能整键缺失，
> 前端必须在两种物理现实之间选一边兜底——这个选择权留给技能，共享层不预设。

<!-- /SHARED:meta-contract -->

## 5. kind 取值（GetFields?kind=）

| kind | 含义 | 适用 |
|------|------|------|
| 1 | List 列表列 | 表格列 |
| 2 | Detail 详情 | 详情抽屉 |
| 3 | AddForm 新增表单 | 新增弹窗 |
| 4 | EditForm 编辑表单 | 编辑弹窗 |
| 5 | Search 搜索条件 | 搜索栏 |

> **Search 参数契约（curl 实测真实后端）**：列表接口对查询参数的识别——**数值/枚举/布尔/日期字段**走**字段参数**（`?parentID=1` / `?enable=true` / `?type=0` 均生效，大小写不敏感）；**字符串字段精确字段参数不生效**（`?code=011`、`?name=行政部` 返回全量），必须走 **`Q` 关键词**模糊搜索（`?Q=行政部` 生效）。**虚拟映射字段（非数据库真实列，如 User.RoleID——列表 RoleName.mapField=RoleID 仅 Map 虚拟映射）不参与查询**（`?roleID=999` 返回全量，`?roleIds=999` 才过滤）。前端 `ListPage.onSearch` 按 typeName 分流（string→Q、其余→字段参数），并经 `searchParamMap` prop 适配虚拟字段→真实字段（见 SKILL.md §4.13）。

## 6. 鉴权接口

```http
POST /Auth/Login              body: { username, password }   → 200 { code:0, data:{ access_token:"jwt", token_type:null, expire_in, refresh_token, scope:null } }
POST /Admin/User/Login        body: { username, password }   → 200 同上（两路由均注册，任选其一）
GET  /api/Admin/Index/GetMenuTree → 200 { code:0, data:[ 菜单树，仅含当前用户有权限的节点 ] }
```

> **与旧版文档的重要更正**：官方魔方 WebApi **没有** `/Auth/Info` 这种“返回权限位”的接口。
> 登录路径实测有**两条**：`/Auth/Login`（**推荐**，框架根级属性路由）与 `/Admin/User/Login`。入参键大小写**不敏感**（`username` 与 `userName` 均 200，实测）。
> 权限位不通过独立接口下发，而是体现在 `GetPage.setting`（enableAdd/isReadOnly…）与菜单树中。
> ⚠️ **前缀铁律（2026-09-13 实测）**：根族加前缀即 404（`/api/Auth/Login` → 404、`/api/Cube/Apis` → 404）；**区域族漏前缀亦 404**（`/Admin/Index/GetMenuTree` → 404，正确写法 `/api/Admin/Index/GetMenuTree` → 200）。
> 非实体控制器**一律挂在根路径**，前端 auth.ts / MenuSidebar 必须用 `getRaw`/`postRaw`（`rawHttp`）走全路径，勿加 `/api`。

**令牌传递方式（实测：只发 `Authorization: Bearer <jwt>`，勿加 `Authentication`）**：
后端可接受的形态有 `Authentication: <jwt>`（官方文档推荐）／ **`Authorization: Bearer <jwt>`（本项目多次实测的**唯一**可用头——单发 `Authentication: Bearer` → 401；只带 Cookie `.Cube.Session` → 401）** ／ `Cookie`（后端 Set-Cookie）／ Query `?token=xxx`。
因此技能 `http.ts` 请求拦截**只注入 `Authorization: Bearer ${token}` 一个头**（外加 `X-Tenant` / `X-Tenant-Id`），避免多头发送带来的歧义；**根族端点**（`/Auth/*`、`/Mfa/*`、`/Sso/*`、字典 `/Cube/Lookup`、签名清单 `/Cube/Apis`）走 `rawHttp`（`getRaw`/`postRaw`，路径**不带 `/api`**）；**区域族端点**（实体接口 + 菜单 **`/api/Admin/Index/GetMenuTree`**）走 `http`（`baseURL` 已含 `/api`，调用方只写 `/{area}/{controller}`）。★ 菜单端点用 `getRaw` 时**要写全 `/api` 前缀**；两实例分工判据是「有没有 `[Area]`」。

**前端权限判定（以 GetPage.setting 为准，而非独立权限位接口）**：
- `setting.enableAdd !== false && !setting.isReadOnly` ⇒ 显示“新增”；
- `!setting.isReadOnly` ⇒ 显示“编辑/删除”；
- 自定义业务权限位（16/32…）由后端 `[EntityAuthorize]` 在动作级拦截，前端如需按位隐藏某按钮，权限位数据须由后端在 `GetPage` 扩展字段或菜单树动作中下发。
`PermissionFlags` 位语义（仅供后端对照）：1=查看(Detail) / 2=新增(Insert) / 4=修改(Update) / 8=删除(Delete) / 16、32…=自定义业务权限 / `All`=0xFFFFFFFF。

## 7. 多租户

开启 `CubeSetting.EnableTenant` 时，请求需携带租户上下文，常见做法：
- 请求头 `X-Tenant-Id: <tenantId>`（推荐，前端在 axios 拦截器统一注入）；
- 或用户当前租户由登录态决定，前端提供租户切换器，切换后更新该请求头并刷新数据。
未处于有效租户上下文的请求，后端 fail-closed 返回 403。

⚠️ **租户不在登录页 / 注册页选（铁律 L4）**：登录响应头 `X-Tenant` 是租户上下文的**唯一来源**——前端在响应拦截器捕获后持久化（`cube_tenant_code`），请求拦截器统一注入 `X-Tenant`（主）/ `X-Tenant-Id`（legacy）。**登录页与注册页均不得渲染「租户编码」输入框、租户下拉或租户 Tab**，两张表单也不得有 `tenant` 字段，注册页更不得自行写 `cube_tenant_code`。需切换租户时，只在**登录后的顶栏切换器**做；新注册用户的租户归属由后端按邀请 / 域名映射 / 默认租户分配。

## 8. 数据范围（行级权限）

列表/详情数据已由后端按角色 `DataScope`（本部门/本人等）或控制器 `[DataPermission]` 表达式**自动过滤**，
前端无需、也不能自行过滤数据；只需正确传递令牌与租户头即可。前端仅负责“能否看到某按钮”（UI 层权限），真实鉴权永远在后端。
