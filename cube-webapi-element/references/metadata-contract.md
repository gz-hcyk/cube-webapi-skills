# 魔方 WebApi 元数据契约（前端视角）

> 后端权威定义见 `cube-webapi-backend` 技能。本文只写**前端怎么消费**。
> 所有响应经 `ApiFilter` 统一序列化：**Int64 以字符串传输**（避免 JS 精度丢失）。

## 1. 响应信封

```ts
interface ApiEnvelope<T> {
  code: number;      // 0 成功；401 未登录；403 无权限；其它为业务错误
  message: string;
  data: T;
  traceId?: string;
  page?: { pageIndex: number; pageSize: number; totalCount: number; sort?: string; desc?: boolean };
  stat?: T;          // 合计行
  fieldErrors?: { field: string; message: string }[];  // 字段级校验错误
}
```

`http.ts` 的响应拦截器：`code !== 0` 直接 reject，并把 `fieldErrors` 挂到 error 上；`code === 401` 清令牌跳登录。

## 2. 路由前缀：按「控制器有没有 `[Area]`」分族

| 族 | 判据 | 前缀 | 例子 |
|---|---|---|---|
| 区域族 | 控制器带 `[Area]` | **必须 `/api`** | `/api/Admin/User`、`/api/Admin/Index/GetMenuTree`、`/api/Lab/LabAsset/GetPage` |
| 根族 | `NewLife.Cube.Controllers.*`，无 Area | **不带 `/api`** | `/Auth/Login`、`/Mfa/Verify`、`/Sso/*`、`/Cube/Lookup`、`/Cube/Apis`、`/Cube/MenuTree` |

> 菜单有**两个**端点分属两族：区域族 `/api/Admin/Index/GetMenuTree`（子级按 `Visible` 过滤）、根族 `/Cube/MenuTree`（不滤 `Visible`，隐藏页完整返回，匿名 302 跳登录）。选型见 SKILL 铁律 E4-M1。

- `http` 实例 `baseURL = /api` → 调用方写 `/{area}/{controller}`；
- `rawHttp` 实例 `baseURL = 后端根` → 调用方写全路径。

⚠️ **漏写或多写 `/api` 都不会报错**：请求落到 SPA 兜底，返回 `200 + text/html`，axios 解析出 `undefined` → 菜单/列表静默为空。这是本技能排障的第一嫌疑。

## 3. 实体标准接口

| 动作 | 路由 | 动词 | 关键点 |
|---|---|---|---|
| 列表 | `/api/{area}/{controller}` | GET | 参数 `pageIndex` `pageSize` `Q` `sort` `desc` + 字段参数 |
| 详情 | `/api/{area}/{controller}/Detail?id=` | GET | 写成 `/{id}` 会 404 |
| 新增 | `/api/{area}/{controller}` | POST | |
| 修改 | `/api/{area}/{controller}` | PUT | **主键在 body，不在 URL** |
| 删除 | `/api/{area}/{controller}?id=xxx` | DELETE | **id 在 query**，写进 path 会 405 |
| 元数据 | `.../GetFields?kind=n` | GET | 匿名 |
| 页面 | `.../GetPage` | GET | 匿名，**核心** |
| 上传 | `.../UploadFile` | POST | form-data `file`，参数 `id`/`title` |
| 图表 | `.../GetChartData` | GET | |
| 导出 | `.../ExportFile?format=csv` | GET | 文件流，需带令牌 → 用 axios blob |

## 4. GetPage —— 一次取齐 schema

```jsonc
{
  "code": 0,
  "data": {
    "setting": {
      "enableAdd": true,        // 是否允许新增
      "isReadOnly": false,      // 只读控制器
      "enableSelect": true,     // 是否允许打开详情
      "enableTableDoubleClick": true,
      "doubleDelete": false,
      "orderByKey": true
    },
    "list": [],     // 列表列
    "addForm": [],  // 新增表单
    "editForm": [], // 编辑表单
    "detail": [],   // 详情
    "search": []    // 搜索条件
  }
}
```

`GetPage` **只给 schema，不含行数据**；行数据由 `Index`（`GET /{area}/{controller}`）单独拉。

前端权限只认 `setting`：

- `enableAdd !== false && !isReadOnly` → 显示「新增」；
- `!isReadOnly` → 显示「编辑 / 删除」；
- 自定义权限位（16/32…）由后端在动作级拦截；前端若要按位隐藏，需后端在 `GetPage` 扩展字段下发。

## 5. DataField

```jsonc
{
  "name": "DepartmentName",     // ★ 取值是 PascalCase（键名是 camelCase）
  "displayName": "部门",
  "description": "部门。组织机构",
  "category": "登录信息",
  "typeName": "String",         // 或枚举类型名，如 SexKinds
  "itemType": null,             // html / mail / mobile / image
  "length": 0, "precision": 0, "scale": 0,
  "nullable": false, "primaryKey": false, "readOnly": false,
  "visible": false, "required": false,
  "mapField": "DepartmentID",
  "lovCode": null,
  "map": { "1": "启用", "0": "停用" },
  "dataSource": [{ "text": "启用", "value": "1" }]
}
```

| 属性 | 前端用途 |
|---|---|
| `name` | 行 key / 表单字段名，经 `camel()` 归一 |
| `displayName` | 列标题、表单 label |
| `category` | 表单 tab / 详情分区 |
| `typeName` | 控件选型核心 |
| `length` | `maxlength`；> 200 走 textarea |
| `required` / `nullable` | 必填三级判定（见 field-renderers §3） |
| `primaryKey` / `isIdentity` | 新增隐藏、编辑禁用 |
| `readOnly` | 控件 disabled |
| `mapField` | **非空即映射字段 ⇒ 下拉** |
| `lovCode` | 异步值集标识（可选能力） |
| `map` / `dataSource` | 选项源 / 列表回显 |
| `sortable` | `el-table-column sortable="custom"` |
| `visible` | ⚠️ 实测恒为 `false`，**不可用于判断隐藏列** |

> ⚠️ **`dataSource` 有双形态**：`{text,value}[]`（上面示例）**或** `{ 值: 标签 }` **对象** ——
> 后者才是 `DataField.ToDictionary()` / 配置类（`ConfigController<T>`）的真实输出形态。
> 只判 `Array.isArray` 会把对象形态当成「无选项」丢弃，务必先 `Object.entries` 兜一层。
>
> ⚠️ **`ConfigController<T>`（配置页）的 `GetFields` 既无 `dataSource` 也无 `lovCode`**
> （字段由 `ObjectController.GetMembers()` 反射属性生成；实测 82/23/15 个字段全部为 0），
> 需后端另发映射端点补 `lovCode`，链路与后端实现见 TDesign 技能 `references/config-controller.md` §6
> 与 `cube-webapi-backend` §9.2。

> **布尔位一律写 `=== true`**：Cube 的 `DataField` 是非空 `bool`，`false` 也会下发，不能靠"键缺失"判断。
> `nullable` 是例外：只在可空时下发 `true`。键缺失表示非空（必填），不是第三态的「可空」。`required` 同样经常缺键，不能把缺键当成 `false`。

## 5.5 ★ `ViewHelper.FormatValue` —— 框架官方的「值 → 文字」权威（前端必须对齐）

<!-- SHARED:formatvalue -->
<!-- 本块由 shared/blocks/formatvalue.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/formatvalue.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

> 反编译 `NewLife.Cube.dll` **6.17.2026.1202**，`NewLife.Cube/ViewHelper.cs`，静态方法签名：
> `public static String FormatValue(String itemType, Object value, String description = null)`

这是**原生刀锋页**渲染单元格的格式化函数。前端自研列表/详情要做到「和框架看到的一样」，就必须按此函数的口径实现，而不是按 `typeName` 猜。

| `itemType` 前缀 | 值语义 | 框架算法 | 前端对应 |
|---|---|---|---|
| `TimeSpan`（`TimeSpan` 开头任意大小写） | **值 = 秒数**（不是毫秒、不是 tick） | `Utility.ToInt(value, 0)` → `TimeSpan.FromSeconds(...)`；再按 `description` 关键字切单位：含「毫秒/ms/millisecond」→ `TotalMilliseconds`、含「分/minute」→ `TotalMinutes`、含「小时/hour」→ `TotalHours`，都不含则 `TotalSeconds`；格式串取 `TimeSpan:` **冒号后**的部分（如 `TimeSpan:HH:mm`） | `formatDuration()`：秒 → `N天 HH:mm:ss`（`field-renderers.md` §8.6） |
| `Time`（`Time` 开头且不是 `TimeSpan`） | **值 = 时间戳**（Unix 秒或 XCode 的 OMaticTime） | `ToDateTime(ToLong(value)).ToLocalTime()`；**`Year <= 1` 返回空串** | 按 `datetime` 渲染，判空走 `isEmptyDateValue`（`field-renderers.md` §8.5） |
| `GMK` / `file*` / `image*` | 值 = 文件 id | 返回 `<a href="/Cube/Download?id={value}">{value}</a>` **原始 HTML 串** | 渲染成 `resolveCell`（`assets/core/api/fieldRender.ts`）+ `DetailCellValue.vue` 里的下载链接 / 缩略图，**不要 `v-html` 这串** |
| 空 / 其它 | — | `value?.ToString()` | 走 `resolveCell()` 的常规判定 |

**三条必须照抄的细节：**

1. **`TimeSpan` 的单位是秒。** 若 `Model.xml` 里声明 `itemType="TimeSpan"` 却存分钟数，列表会显示 `1:40:00` 而不是 `00:01:40`——值域错了格式化救不回来。存秒还是存分钟必须在 `description` 里写明，前端按 `description` 关键字切单位。
2. **`Time` 的 `Year <= 1` 判空** 与 XCode 空 `DateTime` 落 `0001-01-01` 是**同一物理事实的两处表现**。前端判空阈值放宽到 `year <= 1901`（覆盖 `1899-12-30` / `1900-01-01` 两种历史脏值），见 `field-renderers.md` §8.5。
3. **`GMK`/`file`/`image` 返回的是带 `<a>` 的 HTML 串**，直接 `v-html` 有 XSS 面（`value` 未转义进 `href`）。前端自己拼链接 / 图片组件，不用框架这串。

> ⚠️ **`FormatValue` 的入参是 `itemType`，不是 `typeName`。** `itemType` 为空时它只做 `ToString()`——这正是「日期显示成 `2026-12-01 00:00:00`、空日期显示 `0001-01-01 00:00:00`」的根因：**框架原生页面走的是别的分支（`ListField` 上有独立格式化），并非 `FormatValue` 兜底**。所以前端不能把 `FormatValue` 当唯一真相，它是**语义字典**：告诉我们 `TimeSpan`=秒、`Time`=时间戳、`Year<=1`=空，而日期/数值/字典的具体形态仍由 `resolveCell()` 按类型判定。

<!-- /SHARED:formatvalue -->

## 5.6 ★ `itemType` 白名单与 `dataSource` 展开规则（反编译实证）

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

## 5.7 ★ `mapField` 与 `dataSource` 的分工（本仓原缺此节，2026-12 补齐）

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

## 6. 命名大小写（两层，别混）

- **JSON 键名**：camelCase（`displayName`、`mapField`、`parentID`）；
- **字段名取值**：PascalCase（`Id`、`Name`、`ParentID`、`CategoryName`）。

`normalizeRow()` 对行 key 做幂等 camel 归一。判定后缀（`ID`/`IDs`）时用**原值**，不要先 camel 再判。

## 7. 查询参数（实测）

| 字段类型 | 传参方式 | 例子 |
|---|---|---|
| 字符串 | **`Q` 关键词模糊**，字段精确参数**不生效** | `?Q=行政部` |
| 数值 / 枚举 / 布尔 / 日期 | 字段参数，大小写不敏感 | `?parentID=1`、`?enable=true` |
| 虚拟映射字段（如 `User.RoleID`） | **不参与**，需映射到真实字段 | `?roleIds=999` |

`useEntityResource.buildQuery` + `fieldRender.toSearchParams` 已实现上述分流；虚拟字段用 `searchParamMap` 适配。

## 8. 鉴权

```http
POST /Auth/Login          body { username, password }
  → { code:0, data:{ access_token, refresh_token, expire_in } }
POST /Auth/Refresh        body { refreshToken }
POST /Auth/Logout
GET  /api/Admin/Index/GetMenuTree   → 仅当前用户有权限的节点
```

- 令牌头只发 **`Authorization: Bearer <jwt>`**；发 `Authentication`、或只带 Cookie `.Cube.Session` 都 401（症状：登录成功但列表/菜单全空）。
- 令牌字段三向兼容：`access_token` / `accessToken` / `AccessToken`（`normToken`）。
- 登录失败次数过多会触发**内存锁**（约 300s），最快解锁是重启后端进程；测试期别批量试口令。
- 轮换：401 且非认证端点时用 refresh token 自动续期一次并重放，并发用 `refreshInFlight` 去重。

## 9. 多租户

- 租户上下文唯一来源：**登录响应头 `X-Tenant`**；拦截器捕获 → `token.ts` 落盘 → 之后每请求注入 `X-Tenant`（主）/`X-Tenant-Id`（legacy）。
- 登录页 / 注册页**不得**出现租户选择控件（E5-L4）；切换租户只在登录后的顶栏做（当前实现为只读展示，需要切换时再调 `setTenant` + 刷新）。
- 未处于有效租户上下文，后端 fail-closed 返回 403。

## 10. 数据范围

行级权限由后端按 `DataScope` 自动过滤，前端**不自行过滤**，只负责按钮显隐。前端隐藏 ≠ 安全，后端必须独立校验。
