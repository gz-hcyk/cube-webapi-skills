<!-- SHARED:meta-contract -->
<!-- 本块由 shared/blocks/meta-contract.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/meta-contract.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

{{H_WHITELIST}} `IsEditableFormField` —— 哪些 `itemType` 会真的改变控件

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

{{H_TODICT}} `DataField.ToDictionary()` 的 `dataSource` 展开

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

{{H_REQUIRED}} 必填相关：两条框架层事实（不含兜底方向）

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
