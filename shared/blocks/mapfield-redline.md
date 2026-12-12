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
