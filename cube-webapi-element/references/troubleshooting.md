# 排障：症状 → 根因 → 修法

先按症状查表，再进对应对照细节。**80% 的"页面空白"是前缀、令牌、代理三类问题。**

| # | 症状 | 最可能根因 | 修法 |
|---|---|---|---|
| G1 | 登录成功，但左侧菜单一条都没有 | 菜单端点漏 `/api`，或请求没有 `Authorization: Bearer` | 见 §G1 |
| G2 | 登录成功，菜单有，列表空白无报错 | dev proxy 缺规则 → 落到 SPA 兜底 `200 text/html` | 见 §G2 |
| G3 | 点登录报 404（生产环境） | `rawHttp` 还在用相对路径，请求打到了前端静态服务器 | 见 §G3 |
| G4 | 登录成功又弹回登录页 | 令牌键名不一致 / 守卫读到空令牌 | 见 §G4 |
| G5 | 编辑保存、删除报 **405** | `PUT /{a}/{c}/{id}`、`DELETE /{a}/{c}/{id}` 写错 | 见 §G5 |
| G6 | 列表显示原始 ID（`3`、`7`）而不是名称 | 没走 `labelOf`，或字段名大小写没归一 | 见 §G6 |
| G7 | 树形表只显示根节点 / 全平铺 | 判定只看了 `list` 组，或没 `buildTree`，或分页截断 | 见 §G7 |
| G8 | 多选下拉一打开就崩 `Symbol.iterator` | 值是 `null` 不是 `[]` | 见 §G8 |
| G9 | 暗色切换没反应 | 缺 `dark/css-vars.css` 或没切 `html.dark` 或令牌被覆盖 | 见 §G9 |
| G10 | 改了主色，hover/选中底色还是旧蓝 | 只改 `--el-color-primary`，没改色阶 | 见 §G10 |
| G11 | 菜单图标全部空白 | 图标没全局注册，或 `icon` 名对不上 | 见 §G11 |
| G12 | 点菜单不跳转 / 跳到 404 | url 没归一化（带 `/Index`），或路由没配动态段 | 见 §G12 |
| G13 | 表单该必填的不校验 / 不该必填的全红 | 把「未下发 nullable」当成可空 | 见 §G13 |
| G19 | 无权限时只看到 status code 403 | HTTP 错误没读魔方信封的 `message` | 见 §G19 |
| G14 | 上传附件 401 | 用了 `el-upload` 的 `action`，绕过了 axios 拦截器 | 见 §G14 |
| G15 | 导出下载下来是 `index.html` | 用 `window.open` 直连，没带令牌 | 见 §G15 |
| G16 | 生产子路径部署白屏 | `vite base` 与 `createWebHistory` base 不一致 | 见 §G16 |
| G17 | 树形下拉能把自己选成父级 | 没排除自身子树 | 见 §G17 |
| G18 | 页面样式"半套 Element Plus" | `assets/main.css` 还在 `main.ts` 里，覆盖了令牌 | 见 §G18 |

---

## G1 菜单全空（最高频）

三种可能，按顺序排除：

1. **前缀/族错**。两个菜单端点：
   - 区域族 `/api/Admin/Index/GetMenuTree`（必须带 `/api`）——写成 `/Admin/Index/GetMenuTree` 返回 **404**；
     但更多时候是落到 SPA 兜底返回 `200 + text/html`，axios 拿到的 `data` 是字符串 → `normalizeMenus` 得到空数组 → 菜单静默为空。
   - 根族 `/Cube/MenuTree`（**不能带 `/api`**，`/api/Cube/MenuTree` → 404/兜底 HTML）。它匿名访问会 **302 跳登录**，
     若你的登录态只在 `Authorization` 里而不带 Cookie，axios 会把它转成 401 → 也表现为菜单空。**这不是端点不可用**。
2. **请求头错**。只发 `Authorization: Bearer <jwt>`。
   发 `Authentication` → 401；只带 Cookie `.Cube.Session` → 401。
3. **令牌没落盘**。检查 `localStorage.cube_token` 是否存在；不存在说明 `setTokens` 没被调用，
   或登录响应字段名不认识（`access_token` / `accessToken` / `AccessToken` 三种都要兼容）。

自测命令（替换 token）：

```bash
curl -i -H "Authorization: Bearer <jwt>" http://127.0.0.1:5052/api/Admin/Index/GetMenuTree
# 期望 200 + application/json；若为 200 + text/html，就是前缀错
```

## G2 列表空白、无 401 无 404

`vite.config.ts` 的 `server.proxy` 必须覆盖两族：

```ts
proxy: {
  '/api':    { target: 'http://127.0.0.1:5052', changeOrigin: true },  // 区域族全包
  '/Auth':   { target: 'http://127.0.0.1:5052', changeOrigin: true },
  '/Mfa':    { target: 'http://127.0.0.1:5052', changeOrigin: true },
  '/Sso':    { target: 'http://127.0.0.1:5052', changeOrigin: true },
  '/Cube':   { target: 'http://127.0.0.1:5052', changeOrigin: true },
  '/Content':{ target: 'http://127.0.0.1:5052', changeOrigin: true },
}
```

- 写 `127.0.0.1`，不要写 `localhost`（Node 18+ 可能解析成 IPv6）。
- **不要**写 `'/Admin'`：会把前端页面路由 `/Admin/User` 也转发到后端，刷新变 404。
- 判断是否命中：打开 DevTools → Network，看该请求的 `Content-Type`。是 `text/html` 就是没代理上。

## G3 生产环境登录 404

`rawHttp` 的 `baseURL` 是 `SERVER_BASE`。同源部署留空即可；**独立域名部署必须填**
`VITE_SERVER_BASE=https://api.example.com`，否则 `/Auth/Login` 会打到静态服务器。
跨域还需要后端 `CorsOrigins` 放行（落在 Membership 库 `Parameter` 表，不是 appsettings）。

## G4 登录后又回登录页

- 两处令牌键必须一致：`api/token.ts` 的 `TOKEN_KEY` 与 `router` 守卫用的 `isAuthed()`（同一模块导出）。
- 常见错误：某个页面自己写了 `localStorage.getItem('token')`——违反 E3，删掉。
- 拦截器把 401 一律跳登录；登录接口本身返回 401（密码错）时**不能**再跳转（`isAuthEndpoint` 已排除）。

## G5 405

```
✅ PUT    /api/Lab/LabAsset            body 含 id
✅ DELETE /api/Lab/LabAsset?id=123
❌ PUT    /api/Lab/LabAsset/123
❌ DELETE /api/Lab/LabAsset/123
```

`useEntityResource.update/remove` 已按正确契约实现；自写调用时照抄。

## G6 列表显示原始 ID

1. 确认列渲染走 `labelOf(col.field, row[col.prop], lookups)`，不是 `{{ row.xxx }}`；
2. 确认行 key 已 `normalizeRow`（后端可能返回 `ParentID`，列 prop 是 `parentID`）；
3. 确认字段本身带 `map`/`dataSource`，否则需要 `lookups`（按 `lookupBaseName` 拉关联实体）。

## G7 树形塌成平铺 / 只有根节点

三个条件缺一不可：

1. **判定聚合五组字段**：`isTreeSchema([list, addForm, editForm, detail, search])`；
2. **数据是树**：`el-table :data="buildTree(rows)"` + `row-key="id"`；
3. **不分页**：树形走 `loadAll()`（`pageSize=10000`），否则跨页父子断链；
4. 想默认展开：`default-expand-all`，否则只能看到根。

## G8 多选崩溃

```
Cannot read properties of null (reading 'Symbol(Symbol.iterator)')
```

`el-select multiple` 的 `v-model` 必须是数组。`deserializeMultiValue` 永远返回数组；
新增表单初始化时 `form[prop] = []`（`FormDialog.emptyValue` 已处理）。

★ **编辑回填路径是更隐蔽的缺口**（2026-10-23 实测：Role 编辑弹窗**完全打不开**，控制台反复
`object null is not iterable`）：`Object.assign(formData, row)` 把后端行里的 `null`（如
`DataDepartmentIds: null`）直接写进多选字段，而 `await res.getById()` **之间已渲染一帧**，
`el-select multiple` 收到 null 当场崩——归一化循环排在 await 之后，来不及兜。

修法：把多值/范围归一化抽成 `normalizeMultiFields()`，**每次 `Object.assign` 之后同步调用一次**
（assign(row) 后、assign(entity) 后各一次），不依赖 await 之后的单次循环。

泛化铁律：**多选控件的 v-model 永远不允许是 null/undefined**。凡把后端行数据写进 `formData` 的路径
（初始 build / row 兜底 / entity 覆盖 / 编辑回填），每条落点都必须跟一次归一化；新增回填路径时逐条核对。

## G9 暗色不生效

三处接线，缺一即死代码：

1. `main.ts` 引入 `element-plus/theme-chalk/dark/css-vars.css`；
2. `setting.apply()` 里 `document.documentElement.classList.toggle('dark', dark)`；
3. `BasicLayout` 挂载 `<SettingPanel />`（没有入口，用户永远碰不到）。

另外确认 `src/assets/main.css` 已从 `main.ts` 移除——它的 `body { background: #fff }` 会盖掉暗色底。

## G10 主色改了但色阶没变

Element Plus 的 hover/选中底色用的是 `--el-color-primary-light-*` 系列。
只改 `--el-color-primary` → 按钮变了，选中行、hover 边框还是旧色。
用 `utils/color.ts` 的 `elementPrimaryPalette()` 一次性生成 7 个变量（`setting.apply()` 已如此实现）。

## G11 图标空白

- 图标必须在 `main.ts` **全局注册**（`app.component(name, comp)`），否则 `<component :is="'User'">` 解析不到；
- 后端 `icon` 可能是 `user`、`td-user`、`UserIcon` 等形态，`resolveIcon()` 会尝试 Pascal 化并校验是否真实存在，
  不存在则按名称关键词推断，最后兜底 `Menu`；
- `el-icon` 内必须包一层 `<component :is="...">`，直接写文本不显示。

## G12 菜单点击无反应

- `menuPath()` 会把 `/api/Admin/User`、`/Admin/User/Index` 统一成 `/Admin/User`；
- 路由必须有 `/:area/:controller/:rest(.*)*` 才能接住两段路径；
- 若菜单 url 是外链（`http...`），不要 `router.push`，改用 `window.open`。

## G13 必填判定

```ts
required = !key && !readonly && !boolean && (f.required === true || f.nullable !== true)
```

设备台账 `GetPage`：`Location` 带 `nullable: true`；`Name` / `Code` / `CategoryName` 省略 `nullable`，也没有 `required`。省略就是非空。等 `nullable === false` 时，分类不会出现必填星号，提交才由后端报「分类不可以为空」。

主键和审计字段先排除，所以这条规则不会给 `ID`、`CreateTime` 打星。布尔开关排除，避免 `false` 被当成没填。

## G20 搜索外键下拉是空的

表单里的分类有「计量仪器 / 办公设备」，搜索栏同一个字段打开却是「无数据」。`GetPage.search` 里的字段名是 `CategoryID`，没有内联 `dataSource`，选项只在 `lookups` 里。`ListPage` 生成搜索项时必须把 `resource.lookups` 传进 `buildFormItems`。只在 `FormDialog` 里传，搜索栏对不上。

## G21 面包屑停在父级，当前菜单不高亮

`/Ledger` 是 `/Ledger/Equipment` 的前缀。`route.path.startsWith(path + '/')` 会先命中父节点。父节点是 `el-sub-menu`，设成 `default-active` 不会点亮子项，面包屑也少最后一级。在所有命中里取 `menuPath` 最长的那个。

## G22 暗色选中态是浅色块

`theme-dark.css` 把 `--el-color-primary-light-9` 写成 `#15264a`。`setting.apply()` 若按浅色公式把 light-9 设成 `#e9effd` 并写到 `html` 的 inline style，会盖掉样式表。深色下改走 `elementPrimaryPaletteDark`。默认政务蓝与 `theme-dark.css` 同一组色值。

## G23 空日期显示 0001-01-01

没填购置日期时，后端给出 `0001-01-01 00:00:00`。这不是业务日期。`isUnsetValue` 把它和 `null` 一样收成「—」。

## G19 403 只剩状态码

`GET /api/Ledger/Equipment` 对无「查看」权限的账号返回 HTTP 403，正文仍是 `{ code, message }`。拦截器若直接抛 axios 错误，列表告警只有 `Request failed with status code 403`。要读 `response.data.message`。401 仍走刷新令牌，不要把 403 当成未登录。

`GetPage` 在这个样例里匿名可取，`enableAdd` 仍是 true。列表加载失败时不要再画「暂无数据 / 新增第一条」，否则无权限页面看起来像空表。

## G14 上传 401

`el-upload` 用 `:http-request` 走 `api/http.ts`（`FieldControl.vue` 已实现）；
用 `action="/api/..."` 是浏览器原生请求，带不上 `Authorization` 头。

## G15 导出拿到 HTML

`ExportFile` 需要令牌。用 `resource.exportFile()`（axios `responseType: 'blob'`）。
`window.open(url)` 只会发一个无头 GET，被 401 后重定向到登录页 HTML。

## G16 子路径部署白屏

两处必须一致：

```ts
// vite.config.ts
base: '/admin/'
// router
createWebHistory(import.meta.env.BASE_URL)
```

`http.ts` 的 `LOGIN_PATH` 也用 `BASE_URL` 拼，保证 401 跳转不跳出应用目录。

## G17 树形下拉自选

`toTreeSelectData(nodes, editingId)` 会剪掉自身及整棵子树。
新增时传 `undefined`；编辑时传当前行 `id`。

## G18 样式半套

`main.ts` 引入顺序固定：

```
element-plus/dist/index.css
element-plus/theme-chalk/dark/css-vars.css
@/styles/tokens.css
@/styles/theme-dark.css
@/styles/page.css
```

`tokens.css` 必须**在组件库之后**，否则它的 `:root` 变量会被组件库默认值覆盖。
`create-vue` 生成的 `import './assets/main.css'` 必须删掉。

## G24 ★★★ 角色授权表格：0 掩码段不落库 / GetMenuTree 嵌套未摊平（2026-10-23 实测）

配方见 SKILL §5.7.1，组件 `components/cube/RoleMenuEditor.vue`。

1. **`菜单ID#0` 段会被 XCode 丢弃** —— PUT `permission="19#0"` 读回 `""`。⇒ 开放最小粒度＝查看（1）；
   「取消到 0」必须删段；写串后读回校验（0 段静默消失，不报错）。
2. **菜单树是嵌套树**（`children`，`/api/Admin/Index/GetMenuTree` 与 `/Cube/MenuTree` 都是）——必须递归摊平，否则只渲染顶层分组、子级全丢。
   `/Cube/MenuTree` 的 `parentID` 实测为 **`null`** ⇒ 摊平时要同时记「子 id → 父 id」，`byParent` 只读字段会全挤到根下。
3. **数据源勿用 `/api/Admin/Menu`**（不带 `permissions` 字典，自定义位 16/32/64/128 全丢）。
4. **授权矩阵必须用 `/Cube/MenuTree`**：区域族端点子级 `Where(m => m.Visible)`，隐藏页不出现 ⇒ 隐藏页无法授权。

## G25 ★★★ 同一字段渲染出两个控件：v-if 链尾 v-else 兜底命中（2026-10-23 实测）

症状：权限表格旁多出一个 `1#1,6#1…` 明文输入框（同一字段两个控件）。

根因：`el-tree-select` 分支写成了独立 `v-if`，Vue 视为新链起点；链尾 `el-input v-else` 条件恒真命中。

修法：新分支接成 `v-else-if`，**一条控件链只允许链首一个 `v-if`**。
排查：数容器内 `input` 个数，或看分支序列是否出现两个连续 `v-if`。

## G26 ★★★ 列表 / 详情直接显示字段原始值：只有「值→文字」，没有「该用什么形态」（2026-12-12 ATTS 实测修复）

> 对应 TDesign 技能 `references/troubleshooting.md` **G31**（同一次事故的另一端）。两端症状相同、根因相同、
> 修法相同；**唯一差异是渲染宿主**：TDesign 用 `renderCellView(h, cv, f)` 出 vnode，Element 用 `DetailCellValue.vue` 出模板。

### 症状（一次列表刷新同时出现五种污染）

`GET /api/People/Employee` 实测：

| 列 | 界面显示 | 应该是 |
|---|---|---|
| `birthDate` | `1985-03-12 00:00:00` | `1985-03-12` |
| `leaveDate` | `0001-01-01 00:00:00` | `—` |
| `idCardHash` | 64 位 SHA256 铺满整格 | 截断 + tooltip |
| `departmentId` | 裸 `0` | 部门名称，或灰字标「缺项」 |
| `mobile` | 不可点的纯文本 | `tel:` 可点 |

### 根因：`display()` 与 `labelOf` 都只回答了一半

`ListPage` 的表格插槽是 8 段 `v-else-if`，`DetailDrawer` 模板是 11 段独立分支链，两处都在判「值映射成什么文字」：

```ts
// 旧 ListPage.display()（已删除）
function display(f: DataField, v: unknown) {
  if (isEmpty(v)) return '—';
  if (isMapped(f)) return labelOf(f, v, lookups.value);   // ← 全部形态问题都塞进这一个分支
  return String(v);                                        // ← 日期/数值/布尔全走这里
}
```

三个致命点：

1. **`labelOf` 是「值 → 文字」函数**，它拿到日期只会 `String(value)`，拿到未命中的外键只会返回原值——**它无法表达「这一格该不该是链接、该不该是色块」**。
2. **`isMapped` 之后没有第二层判定**：字典命中与字典缺项被合并成同一条路径，值集不全**永远不可见**。
3. **两条链各自演化**：详情侧多写了 `isDate`（只判 `DateTime`，漏了 `DateOnly`）和 `isLongText`，列表侧没有 —— 同一字段两处两种样子。

### 修法：`resolveCell()` 唯一判定 + `DetailCellValue.vue` 唯一渲染

**① `fieldRender.ts` 增「单元格视图模型」段**（`CellKind` 19 类 / `CellView` / `resolveCell` 10 步 / `isEmptyDateValue` / `formatDateValue` / `formatDuration` / `hasOptionSource` / `stripHtml`），详见 `field-renderers.md §8`。

**② 列表：8 段分支链 → 一行**

```vue
<template #default="{ row }">
  <DetailCellValue :cell="cellOf(col.field, row[col.prop])" :f="col.field" />
</template>
```

```ts
function cellOf(f: DataField, v: unknown): CellView {
  return resolveCell(f, v, lookups.value);
}
```

**③ 详情：11 段分支链 → 一行**

```vue
<el-descriptions-item v-for="f in g.fields" :key="f.name" :label="f.displayName || f.name">
  <DetailCellValue :cell="cellOf(f)" :f="f" />
</el-descriptions-item>
```

**④ 删掉的东西（不删就一定留双源）**

| 文件 | 删除项 |
|---|---|
| `ListPage.vue` | `display()`、`isEmpty()`、`labelOf`/`multiLabels`/`isUnsetValue` 的导入、`import { serverUrl }` |
| `DetailDrawer.vue` | `isBool`/`isMulti`/`isLongText`/`isUpload`/`isEmpty`/`text` 六个函数、`isDateField`/`isDayField`/`isMultiValue`/`isUnsetValue`/`labelOf`/`multiLabels`/`serverUrl` 的导入、失效样式 `.cube-detail__longtext` |

> `isMulti()` 在 `ListPage` 里**保留**——`show-overflow-tooltip` 还在用 `isMultiValue` 判断「多值不该出省略号」。

### ★ 最容易做错的一步：`isUnsetValue` 不够，必须补 `isEmptyDateValue`

```ts
// 只挡 0001-01-01 前缀 —— 覆盖不了 1899-12-30（Excel 基准）与 1900-01-01（清洗过的脏值）
export function isUnsetValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  return String(value).trim().startsWith('0001-01-01');
}

// 年 ≤ 1901 即空（与框架 ViewHelper.FormatValue 的 Year <= 1 同源，刻意放宽 100 年覆盖脏值）
export function isEmptyDateValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  const t = new Date(String(value).replace(' ', 'T')).getTime();
  if (Number.isNaN(t)) return false;
  return new Date(t).getFullYear() <= 1901;
}
```

`resolveCell` 第 1 步必须 `isUnsetValue(value) || isEmptyDateValue(value)` **两个都判**。只写 `isUnsetValue` 时，
历史库的 `1899-12-30` 会一路走到日期格式化分支，被 `formatDateValue` 二次判空——**巧合能过**；
但一旦有人为了「性能」把 `formatDateValue` 里的判空删掉，空日期立刻变回 `1899-12-30`。**判空只准有一处主判据。**

### ★ 第二个易错点：`dict-missing` 不许退回 `text`

`resolveCell` 第 5 步：

```ts
const options = resolveOptions(f, lookups);
if (options.length) {
  const hit = options.find((o) => String(o.value) === String(value));
  if (hit) return makeCell('mapped', hit.label, raw);
  return makeCell('dict-missing', String(value), raw);   // ← 有源未命中
}
if (hasOptionSource(f, lookups)) {
  return makeCell('dict-missing', String(value), raw);   // ← 有源但选项还没加载（不能静默当 text）
}
```

「无字典源」才是 `text`（原值即真相）。二者混淆的直接后果：ATTS **一次暴露 8 处值集缺项**
（`身份证件类型=01`、`民族代码=01`、`用工性质=9`…），全部是 `map` 未覆盖的码值。
**如果当时退回 `text`，这 8 处现在仍然藏在页面里。**

### ★ 第三个易错点：抽子组件时样式不能留在父组件

- `cube-cell--muted` / `cube-cell__tags` / `cube-cell__image` / `cube-cell__color` / `cube-cell__color-dot`
  在 `assets/core/styles/page.css` 是**全局类**，子组件直接引用，**不要复制进 `<style scoped>`**；
- 新造的 `.dc-image` / `.dc-richtext` / `.cube-cell__dict-missing` 写在 `DetailCellValue.vue` 自己的 `<style scoped>`；
- 兜底 `<span>` **不加没有样式规则的类名**——`check-ui-classes` 会把悬空类判 FAIL。

### 第四个易错点：列宽由 `control` 定，不由 `kind` 定

`buildColumns` 不动。`kind` 是**运行时按值**算的（同一列可能空值/日期混排），拿它定列宽会让列宽随数据跳动。
宽度继续按 `control`：`datetime` 168 / `date` 120 / `time` 100 / `number` 120 / `switch` 88 / `color|icon|image` 96 / 长文本 `minWidth 220`。

### 验收（Playwright，2026-12-12）

| # | 断言 | 结果 |
|---|---|---|
| 1 | 列表日期列无 `00:00:00` | PASS |
| 2 | 列表空日期显示 `—` | PASS |
| 3 | 列表外键列显示名称 | PASS |
| 4 | `dict-missing` 灰字虚线下划线 + tooltip | PASS |
| 5 | 手机号渲染为 `tel:` 链接 | PASS |
| 6 | 布尔列为 `是/否` 标签 | PASS |
| 7 | 多值列 tags 分隔正确 | PASS |
| 8 | 图片列缩略图 + 预览 | PASS |
| 9 | 详情抽屉与列表同字段同形态 | PASS |
| 10 | 详情富文本不露出 `<p>` 标签 | PASS |
| 11 | 搜索栏/表单控件未受影响 | PASS |
| 12 | `check-all.mjs` 七闸门全 PASS | PASS |

### 排查提示

- **「改了没生效」先看是不是改在了 `references/scaffold/src/`**：Element 仓方向是 `assets/core → references/scaffold/src`（`node references/scripts/sync-scaffold.mjs` 整树镜像），改 scaffold 会被覆盖。
- **「某一列还是原始值」查 `resolveCell` 第几步漏了**：临时在前端 `console.log(f.name, resolveCell(f, v, lookups))`，看 `kind` 是 `text` 还是期望值——`kind` 对了说明渲染器缺分支，`kind` 错了说明判定顺序被挤后。
- **`col.cell` 在 TDesign 是 `(h, params)`，在 Element 是插槽 `#default="{ row }"`**：跨仓抄代码时这一层必须重写，抄过来只会得到空白列。
