<!-- SHARED:formatvalue -->
<!-- 本块由 shared/blocks/formatvalue.md 注入生成，禁止在本文件内直接编辑；
     要改请改 shared/blocks/formatvalue.md 后运行 `node shared/scripts/inject-shared.mjs --write`。 -->

> 反编译 `NewLife.Cube.dll` **6.17.2026.1202**，`NewLife.Cube/ViewHelper.cs`，静态方法签名：
> `public static String FormatValue(String itemType, Object value, String description = null)`

这是**原生刀锋页**渲染单元格的格式化函数。前端自研列表/详情要做到「和框架看到的一样」，就必须按此函数的口径实现，而不是按 `typeName` 猜。

| `itemType` 前缀 | 值语义 | 框架算法 | 前端对应 |
|---|---|---|---|
| `TimeSpan`（`TimeSpan` 开头任意大小写） | **值 = 秒数**（不是毫秒、不是 tick） | `Utility.ToInt(value, 0)` → `TimeSpan.FromSeconds(...)`；再按 `description` 关键字切单位：含「毫秒/ms/millisecond」→ `TotalMilliseconds`、含「分/minute」→ `TotalMinutes`、含「小时/hour」→ `TotalHours`，都不含则 `TotalSeconds`；格式串取 `TimeSpan:` **冒号后**的部分（如 `TimeSpan:HH:mm`） | `formatDuration()`：秒 → `N天 HH:mm:ss`（{{SEC_DURATION}}） |
| `Time`（`Time` 开头且不是 `TimeSpan`） | **值 = 时间戳**（Unix 秒或 XCode 的 OMaticTime） | `ToDateTime(ToLong(value)).ToLocalTime()`；**`Year <= 1` 返回空串** | 按 `datetime` 渲染，判空走 `isEmptyDateValue`（{{SEC_DATE}}） |
| `GMK` / `file*` / `image*` | 值 = 文件 id | 返回 `<a href="/Cube/Download?id={value}">{value}</a>` **原始 HTML 串** | 渲染成 {{RENDER_FILES}} 里的下载链接 / 缩略图，**不要 `v-html` 这串** |
| 空 / 其它 | — | `value?.ToString()` | 走 `resolveCell()` 的常规判定 |

**三条必须照抄的细节：**

1. **`TimeSpan` 的单位是秒。** 若 `Model.xml` 里声明 `itemType="TimeSpan"` 却存分钟数，列表会显示 `1:40:00` 而不是 `00:01:40`——值域错了格式化救不回来。存秒还是存分钟必须在 `description` 里写明，前端按 `description` 关键字切单位。
2. **`Time` 的 `Year <= 1` 判空** 与 XCode 空 `DateTime` 落 `0001-01-01` 是**同一物理事实的两处表现**。前端判空阈值放宽到 `year <= 1901`（覆盖 `1899-12-30` / `1900-01-01` 两种历史脏值），见 {{SEC_DATE}}。
3. **`GMK`/`file`/`image` 返回的是带 `<a>` 的 HTML 串**，直接 `v-html` 有 XSS 面（`value` 未转义进 `href`）。前端自己拼链接 / 图片组件，不用框架这串。

> ⚠️ **`FormatValue` 的入参是 `itemType`，不是 `typeName`。** `itemType` 为空时它只做 `ToString()`——这正是「日期显示成 `2026-12-01 00:00:00`、空日期显示 `0001-01-01 00:00:00`」的根因：**框架原生页面走的是别的分支（`ListField` 上有独立格式化），并非 `FormatValue` 兜底**。所以前端不能把 `FormatValue` 当唯一真相，它是**语义字典**：告诉我们 `TimeSpan`=秒、`Time`=时间戳、`Year<=1`=空，而日期/数值/字典的具体形态仍由 `resolveCell()` 按类型判定。

<!-- /SHARED:formatvalue -->
