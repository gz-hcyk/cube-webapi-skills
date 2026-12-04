# 皮肤能力基线（capability-baseline）

> 来源：《魔方皮肤功能清单》v2.1（60 条，A~J 十类，P0 21 / P1 22 / P2 10 / CFG 7）。
> **性质：目标需求清单（target），不是现状快照。** 本文把每一条翻译成「本技能该落在哪个文件」，
> 并如实标注本技能当前的覆盖程度。**标 ⬜ 的条目 = 本技能尚未覆盖，禁止对外宣称已支持。**
>
> 与其它文档的分工：`cube-page-catalog.md` 讲「魔方有哪些页面」；本文讲「皮肤必须做到什么程度、本技能做到没有」。

## 0. 读法与硬约束

| 标注 | 含义 | 使用方式 |
|:--:|---|---|
| ✅ | **已资产落地**：`assets/core/` 内有实现，拷贝即用 | 直接接线，验收时实测 |
| 🧩 | **需接线**：技能给了端点 + 扩展点/配方，但须在真实工程内落地并编译验收 | 按「落点」列的章节接线 |
| ⬜ | **缺口**：本技能未覆盖 | 按 §3 补齐指引实现；**不得跳过**，P0 缺口阻塞交付 |

三条硬约束：

1. **P0 未全绿不得交付**（§2）。P0 缺一条即视为「皮肤不可用」。
2. **CFG 项随后端开关启用后等同 P0**：开关关闭时可不渲染，开关打开时缺页面即 P0 缺陷。
3. **一条功能算完成的判据**：入口可见 + 正确调用后端 + 权限受控 + 成功/失败反馈 + 异常降级。
   只有按钮不算完成；点了报错比没有按钮更差（见 `FEATURES.md` §三 能力开关）。

> ⚠️ **口径提醒**：上游清单是按共享包 `@newlifex/cube` 口径写的（「共享包已提供」列）。
> 本技能**不使用**该共享包，等价能力由 `api/fieldRender.ts`、`api/useEntityResource.ts`、
> `components/cube/*` 自持。照抄上游的「直接用共享包 xxx」会指向不存在的模块。

## 1. 覆盖矩阵（60 条）

### 1.1 A 登录与账号

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| A-01 | 登录页按 `LoginConfig.login.*` 渲染通道；错误/限流/验证码提示 | P0 | `pages/LoginView.vue` + `api/crypto.ts`（Challenge） | ✅ |
| A-02 | 注册页：用户名/手机/邮箱/验证码，按 `register.*` 显示 | P0 | `pages/RegisterView.vue` | ✅ |
| A-03 | 找回密码：按账号格式选渠道，两步重置 | CFG | `pages/ForgotPasswordView.vue` | ✅ |
| A-04 | 激活：链接激活 + 验证码激活 + 重发 | CFG | `pages/ActivateView.vue` | ✅ ⚠️ 实测 6.15 无 `Auth/Activate`，页面显式降级 |
| A-05 | 登录 `code=-7` 后 TOTP 二次验证 | CFG | `LoginView` 内 MFA 步骤 + `POST /Mfa/Verify` | ✅ |
| A-06 | OAuth 回跳注册：预填 + `category=oauth` | CFG | SsoCallbackView 未绑定分支带身份字段跳 `/register?category=oauth`；RegisterView 只填空字段预填 + 降级提示（注册即绑定需未证实端点，绑定走 AccountView 手动） | ✅（骨架+降级） |
| A-07 | SSO/OIDC/OAuth2 入口与回跳；第三方绑定/解绑 | CFG | 回跳三分支（token/code/error）已实现；绑定/解绑走 AccountView Binds（`User/Binds` 实测）+ `Sso/UnBind`（GET 实测） | ✅ |
| A-08 | 退出登录：清状态回登录页 | P0 | `stores/auth.ts` logout + 顶栏用户菜单 | ✅ |

### 1.2 B 壳层与导航

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| B-01 | 布局 + 多级菜单展开/收起 + 侧栏折叠 | P0 | `layouts/BasicLayout.vue` + `components/cube/MenuSidebar.vue` | ✅ |
| B-02 | 菜单权限过滤 / `visible` / `newWindow` / 图标 / 高亮 / 面包屑 | P0 | `MenuSidebar.vue` + `api/menuTitles.ts` + SKILL §4.12、§4.12.3 | ✅ |
| B-03 | 用户信息区：头像/昵称/角色/工作台/个人中心/安全中心/退出 | P0 | `BasicLayout` 顶栏用户区 + `computePageNav`（`pageNav.ts`） | ✅ |
| B-04 | 租户切换器：当前租户/可切换列表/切换后刷新 | CFG | `components/cube/TenantSwitcher.vue` | ✅ ⚠️ 无 `Auth/SwitchTenant` 时降级本地 `X-Tenant` + 重载 |
| B-05 | 多标签：开/切/关/关其他/关全部/刷新；首页不可关；`sessionStorage` 恢复 | P1 | `components/cube/TabBar.vue` + `utils/pageReload.ts`（挂 BasicLayout，sessionStorage 恢复） | ✅ |
| B-06 | 菜单搜索：名称 + 拼音全拼 + 首字母；`~` 快捷入口 | P1 | `MenuSidebar.vue` 搜索框（名称/url/拼音字段过滤，命中保留祖先链，折叠态隐藏） | ✅ |
| B-07 | 主题/布局/语言切换；语言更新 `html lang/dir` 与 `Accept-Language` | P1 | `SettingPanel.vue` + `theme/tokens.ts`（主题/布局 ✅）；语言见 `references/scaffold/src/locales/` | ✅（语言切换入 SettingPanel：vue-i18n 词表 + TDesign 组件语言 + html lang + Accept-Language；RTL 待接） |
| B-08 | 403/404/加载页；401 跳登录 | P0 | `api/http.ts` 401 拦截 ✅；403/404 路由缺 | ✅（ErrorView + /403 /404 路由 + 403/429 注入式分流） |
| B-09 | 响应式基础：2K/4K 不畸形，平板栅格，手机不破版 | P1 | SKILL §11.5（布局容器与表格横向滚动） | ✅（BasicLayout matchMedia 断点：1279 折侧栏/隐搜索，767 收内边距；CSS/JS 断点同步注释） |
| B-10 | 手机深度适配：抽屉菜单/触屏/折叠屏 | P2 | `styles/mobile.css` 三层适配（≤768 navbar/搜索/工具栏折行+分页居中；≤640 t-dialog 94vw 全屏化（width prop 内联需 !important）/t-drawer 92vw/铃铛面板 vw 封顶/TabBar 横滚/fixed 列阴影降级/iOS safe-area；pointer:coarse 触控目标 32px+）+ index.html viewport-fit=cover + isNarrow（matchMedia）布局切换（既有） | ✅ |

### 1.3 C 列表页

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| C-01 | 列表框架：查询区+工具栏+表格+分页；空/加载/错误；树表/只读 | P0 | `components/cube/ListPage.vue`（+ §4.7 树形自动判定） | ✅ |
| C-02 | 搜索区：模糊/布尔/枚举单选多选/数据源/日期区间/数值区间/地区/LOV；可折叠；重置 | P0 | `ListPage` SearchBar + `api/fieldRender.ts`（`map`/`dataSource` > 数值类型） | ✅ |
| C-03 | 表格列：全 ItemType + 超链接/虚拟列/彩色文字/行底色；列宽/对齐/横滚 | P0 | `api/fieldRender.ts` + `LovListField.vue` + §4.7 | ✅ |
| C-04 | 列设置：显隐/顺序/恢复默认/本地持久化；固定列 | P1 | 无内置。后端有 `GetPageConfig`/`SetPageConfig` → `cube-page-catalog.md` §4.7 | ✅（ListPage 内置列设置，localStorage 按 area/controller 持久化） |
| C-05 | 工具栏：添加/导入/导出/刷新/图表/高级；按权限显隐 | P0 | `ListPage` 工具栏（新增/批量删除）+ `#toolbar-extra` 扩展点（`page-composition.md` §扩展点） | ✅（新增/导入/导出/批量删除/删除全部 + #toolbar-extra 扩展点） |
| C-06 | 导出 Excel/Csv/Json/Xml/Zip；文件流下载；失败提示 | P0 | 无内置。端点以 `GET /Cube/Apis` 实测为准（旧 `ExportFile` 在 WebApi 版不可假设），落 `#toolbar-extra` | ✅（`api/entityTransfer.ts` 5 格式，端点集中 TRANSFER_ENDPOINTS，失败带 URL 与排查指引） |
| C-07 | 导入：一个入口自动识别 Excel/Csv/Json/Zip；成功/失败行；Zip 必测 | P0 | 无内置。`Import` 为动作控制器（无实体列表），走专用入口 + `#toolbar-extra` | ✅（`entityTransfer.ts` 单入口 4 格式自动识别） |
| C-08 | 删除选中 + 删除全部（按当前查询条件）；无条件时禁用 | P0 | 批量删除 ✅；「删除全部」缺（条件直接取当前查询参数，无需 base64） | ✅（删除全部按钮：二次确认 + 按当前条件，无条件禁用） |
| C-09 | 清空表/备份/备份导出/恢复：仅开发模式 + 系统管理员；二次确认 | P2 | `DbView.vue` 有库级备份；表级清空缺（`Develop` 动作） | ✅（表级清空：ListPage 清空表按钮 + entityTransfer.clearTable，DEV 编译摇掉 + CLEAR 口令；备份导出/恢复仍走 DbView） |
| C-10 | 操作列与批量条：查看/编辑/删除/恢复；批量启停；自定义动作；双击编辑 | P0 | `ListPage` 行操作 + `entityActions.ts` + `#row-actions` | ✅ |
| C-11 | 统计行：与表格同列格式；金额/百分比按 ItemType；主键列「总计」 | P1 | `ListPage` Footer `stat` 渲染 | ✅ |
| C-12 | 图表：ECharts 表格/图表切换或弹窗；resize；切回释放 | P2 | `ServerInfoView.vue`（echarts 用法）+ `cube-page-catalog.md` §5.6 配方 | ✅（ListPage 图表按钮 + ChartPanel.vue：柱/折/饼、用户选维度度量、聚合、dispose+ResizeObserver） |
| C-13 | 自定义 toolbar（链接/请求/上传）、字段渲染器、preset、M3 页 | P2 | toolbar=#toolbar-extra（已有）；字段渲染器=FormDialog #field 作用域槽（整条默认控件链作兜底）；preset=FormDialog 新增 prop（仅新增流应用）；M3 页=路由任意嵌套即可，无需框架支持 | ✅ |

### 1.4 D 表单与详情

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| D-01 | 表单框架：`addForm/editForm/detail` 字段集；按 `category` 分组；只读分流 | P0 | `FormDialog.vue` + `DetailDrawer.vue` + §4.19（R3 分 tab） | ✅ |
| D-02 | 基础控件：文本/大文本/布尔/数字/日期/下拉/多选/密码 | P0 | `api/fieldRender.ts` + `FormDialog` | ✅ |
| D-03 | 完整 ItemType：LOV/地区/时长/文件/图片/富文本/Markdown/Json/颜色/图标/Map | P1 | 前 6 类 ✅（`useLookups`/`useLov`/`PriceYuanInput`）；富文本/MD/Json 编辑器缺 | ✅（新增三编辑器：RichText/Markdown/Json + FormDialog 按 control 分发 + JSON 提交拦截；颜色/图标已有；Map 不做） |
| D-04 | 必填/`fieldErrors`/只读/字段说明/保存反馈/未保存确认 | P0 | `FormDialog` 校验 + `ApiError` 分流 | ✅ |
| D-05 | 附件上传/预览/下载；文件字段回填 | P1 | `FormDialog` upload + `/Cube/Image`、`/Cube/File` | ✅ |
| D-06 | 单对象配置页：读/改/存 | P0 | `ConfigView.vue`（`config-controller.md`） | ✅ |

### 1.5 E 工作台

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| E-01 | 工作台：KPI/内容卡/监控曲线/快捷入口/个人信息/系统信息 | P1 | `pages/DashboardView.vue` + `ServerInfoView.vue` | ✅ |
| E-02 | 卡片布局：拖动排序/隐藏恢复/保存重置 | P1 | `WidgetBoardView.vue` + `GetWidgetLayout`/`SaveWidgetLayout` | ✅（部件板 HTML5 拖拽：组头拖组序、卡片段内拖部件序，复用 SaveGroupOrder/SaveGroupItemOrder；跨组拖拽显式拒绝——无对应端点） |
| E-03 | AI 诊断入口（管理员）+ SSE 展示 | P2 | `cube-page-catalog.md` §5.5 配方（`/api/Admin/Index/AiDiagnose`） | ✅（ServerInfoView AI 诊断按钮 + 结果弹窗；管理员不自证，403 显式转述；api/ai.ts 端点集中） |

### 1.6 F 通知

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| F-01 | 铃铛：未读数/最近消息/查看全部 | P1 | `BasicLayout` 已有「通知」入口位（无数据） | ✅（`NotifyBell.vue`：30s 轮询 + 徽标 + 下拉最近 5 条 + 查看全部） |
| F-02 | 消息中心：分类/已读/时间/关键字筛选；已读/处理/删除；偏好 | P1 | 无 | ✅（`pages/NotifyCenterView.vue` 路由 /notify；端点不可用时显式降级卡） |
| F-03 | SSE 实时流 + 断线重连 + 轮询兜底 | P2 | 无（SSE 手法见 §5.5 配方） | 🧩（`api/notify.ts` connectNotifyStream 骨架已就位：NOTIFY_STREAM_URL 证实端点后填入即启用，轮询兜底已在跑） |
| F-04 | 移动端推送设备注册/注销 | P2 | `api/notify.ts` registerPushDevice/unregisterPushDevice（按清单口径 `/Notify/RegisterDevice`、`/UnregisterDevice`；deviceCode 前端生成持久化作幂等键）+ `NotifyCenterView` 推送设备卡片（注册/注销 + DialogPlugin 确认 + 状态标签 + 端点 404 显式降级指引；NOTIFY_DEVICE_REGISTER_URL 置 null 整卡隐藏） | ✅ |

### 1.7 G 个人中心与安全

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| G-01 | 个人中心：头像/显示名/角色/登录次数/上次登录 IP/注册时间 | P1 | `pages/AccountView.vue` + `ProfileHeader.vue` | ✅ |
| G-02 | 改密、绑定/换绑邮箱手机、第三方绑定解绑 | P1 | `AccountView` + `/api/Admin/User/ChangePassword`、`BindByVerifyCode` | ✅ |
| G-03 | MFA 管理（开/关/状态）、关闭账号 | CFG | `AccountView` MFA 块（受 `mfaAvailable` 控）；关闭账号 ⚠️ 无端点 → 改「导出个人数据」 | ✅ ⚠️ |

### 1.8 H 系统管理特殊页

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| H-01 | 通用实体页：列表/表单/树表/只读，全按 `GetPage` 渲染 | P1 | `pages/EntityPage.vue` + `ListPage` | ✅ |
| H-02 | 角色权限树：菜单树 + 权限位 + 保存 | P1 | `RoleMenuEditor.vue`（走 Role 实体 `PUT`，非 `SavePermission` 端点） | ✅ |
| H-03 | 用户角色分配：主角色 + 角色组 | P1 | `FormDialog` 字段渲染（`roleId`/`roleIds` 走映射） | ✅（fieldRender 通用管线已覆盖：xxxID 去 ID 后缀映射 FK 下拉 = 主角色；multipleSelect → multi-select/lov-table-multi = 角色组，零特判） |
| H-04 | 设置中心：5 个单对象配置 + 4 个列表型配置 | P1 | `ConfigView` ×5 + `pageNav.ts` `settingsNav()` | ✅ |
| H-05 | 文件管理：浏览/上传/下载/删除/压缩/解压/复制/移动 | P2 | `FileView.vue` | ✅ |
| H-06 | 数据库/模型/值集/定时作业/工作台部件/通知发送 | P2 | DbView/LovConfigDrawer/WidgetBoard/CronJob ✅；通知发送=NotifySendView 骨架（NOTIFY_SEND_URL 未证实→整页降级，填常量即启用）；模型表页 ⬜ 无端点不做假页 | 🧩（通知发送✅骨架；模型表待端点） |
| H-07 | 特殊页降级：无 `/meta` 或接口型控制器显示说明页，不白屏 | P1 | `specialControllers.ts` + 三类控制器判定（`cube-page-catalog.md` §三） | ✅ |

### 1.9 I AI、J 体验与安全

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| I-01 | AI 助手：`Site.features.ai.enabled` 控显隐；SSE 对话；页面上下文；表单桥接 | P2 | `cube-page-catalog.md` §5.5 配方（`/Cube/GetAiConfig`、`/Ai/AiChat`、`/Ai/OperationResult`） | ✅（AiChatPanel 悬浮球 + 抽屉：GetAiConfig 多键自适应判开关、未启用整球不渲染；fetch-SSE（EventSource 不能带鉴权头）；路由级上下文随消息携带，表单级留 setContext 桥） |
| J-01 | 全量文案走词表即时切换；菜单/实体名/字段名由后端按语言下发；RTL | P1 | 模板层/提示/确认/品牌文案全量 $t（j01-i18n-codemod.mjs + 两轮人工收尾）；词表自然键 zh 恒等 + en 译 ~120；后端下发菜单/字段名无端点（服务端数据切语言不翻译，显式降级）；RTL=changeLocale 按语言基码写 `<html dir>` | ✅（服务端数据多语言待端点） |
| J-02 | 加载/空/错/重试、操作反馈、危险确认、权限按钮显隐 | P1 | `ListPage` 状态位 + `MessagePlugin`/`DialogPlugin` + `setting` 权限位 | ✅ |
| J-03 | 401/403/429 处理；令牌只走 `Authorization`；SSE 用一次性 ticket | P0 | `api/http.ts` 拦截 + `api/token.ts` | ✅ |
| J-04 | XSS 清理（HTML/Markdown/Mermaid）；上传类型/大小提示 | P1 | 无统一清理层 | ✅（`utils/sanitize.ts`：白名单清理 + 极简 MD 渲染；AuthShell copyright 已接；Mermaid/上传提示未含） |
| J-05 | UI/UX 设计先行：先定布局/配色/字体/间距/圆角再开发，禁止堆默认组件 | P0 | `references/design-tokens.md` + `theme/tokens.ts`（铁律 C2 三处同源） | ✅ |

**现状汇总（60 条）**：✅ 58 ／ 🧩 2 ／ ⬜ 0。（⬜ 清零：F-04 与 B-10 已于批次九转 ✅。🧩 均为待端点/说明性项）

- ~~⬜ 1 条：B-10 手机深度适配（P2）~~：批次九补齐（styles/mobile.css 三层断点 + viewport-fit=cover）。F-04 移动端推送设备同批转 ✅（同 element 版口径）。
- ~~🧩 中另有 5 条属 **P0**（B-08、C-05、C-06、C-07、C-08）~~：2026-12-04 批次一已全部转 ✅，P0 门槛满足。

## 2. P0 门槛（交付前逐条实测，缺一不可）

`A-01 A-02 A-08 B-01 B-02 B-03 B-08 C-01 C-02 C-03 C-05 C-06 C-07 C-08 C-10 D-01 D-02 D-04 D-06 J-03 J-05`

其中 **B-08 / C-05 / C-06 / C-07 / C-08 是本技能的薄弱 P0**：
- B-08：403/404 路由与加载页需自建（`api/http.ts` 只处理了 401）；
- C-05/C-06/C-07：工具栏只内置「新增/批量删除」，导入导出必须经 `#toolbar-extra` 接线并实测端点；
- C-08：只有「删除选中」，缺「删除全部（按当前查询条件）」。

**这 5 条不补齐，不得声称「P0 全绿」。**

## 3. 缺口补齐指引（⬜ + 薄弱 P0）

### 3.1 P0 优先（阻塞交付）

| 项 | 落点 | 做法要点 |
|---|---|---|
| B-08 | `router/index.ts` + `views/ErrorView.vue` | 加 `/403`、`/404` + 兜底 `pathMatch(.*)*`；403 由 `http.ts` 拦截 403 后 `router.replace('/403')`；加载页用 `ListPage` 的 loading 态即可，勿另造骨架屏组件 |
| C-05/C-06 | `ListPage` `#toolbar-extra` | 工具栏项目按 `setting` 权限显隐；导出直接 `window.open`/`fetch` 文件流（`responseType:'blob'`），失败必须给 `MessagePlugin.error`，不能静默 |
| C-07 | 同上 | **一个**入口按钮 + 隐藏 `input[type=file]`，按扩展名分流；Zip 必测（后端可能拒收超大包） |
| C-08 | `ListPage` 工具栏 | 「删除全部」直接复用当前查询参数（不做 base64 二次编码）；无查询条件时按钮禁用 |

### 3.2 P1/P2（排期补齐）

| 项 | 落点 | 做法要点 |
|---|---|---|
| B-05 多标签 | `BasicLayout` 内容区上方 | 标签状态存 `sessionStorage`（刷新恢复）；首页标签固定不可关；与 `MenuSidebar` 高亮联动，勿各自维护「当前路由」 |
| B-06 菜单搜索 | `MenuSidebar` | 筛选框只过滤不清空树；拼音/首字母需后端 `pinYin`/`initials` 下发，前端不要内置全量字典 |
| F-01/F-02 | `BasicLayout` 铃铛 → `/notify` | 未读数走轮询/SSE，铃铛只显示数字；消息中心独立路由，分类 + 已读批量操作 |
| F-03 | `notify` store | SSE 用 `fetch` + `ReadableStream`（axios 不便流式）；断线重连 + 轮询兜底，切换页不留悬挂连接 |
| J-04 | `utils/sanitize.ts` | HTML/Markdown 渲染前统一过一遍白名单；上传前置校验类型与大小，错误文案写清限制值 |

## 4. 按配置开关矩阵（CFG 项的开关来源）

| 开关 | 控制的 UI | 本技能落点 |
|---|---|---|
| `LoginConfig.login.*` / `register.*` | 登录/注册通道与验证码 | `LoginView` / `RegisterView` |
| `LoginConfig.security.mfaAvailable` | MFA 登录步骤 + 安全中心 MFA 块 | `LoginView` / `AccountView` |
| `LoginConfig.oauth[]` | 第三方登录入口与回跳注册 | `LoginView` / `SsoCallbackView` |
| SSO/OIDC 配置 | 单点登录入口与回跳 | `SsoCallbackView` |
| `LoginConfig.enableTenant` / `Auth/Info.enableTenant` | 租户切换器与租户字段 | `TenantSwitcher` |
| `CubeSetting.EnableFileManager` | 文件管理菜单与页面 | `FileView` |
| `Site.features.ai.enabled` / `AISwitch` | AI 助手浮窗 | 配方 §5.5 |

> 开关关闭时**不渲染**（不是禁用），否则会做出「点了必报错」的按钮（`FEATURES.md` §三）。

## 5. 验收方法（对齐清单 §6）

1. **构建**：`npx vue-tsc --noEmit` 0 错误 + `npm run build` 通过（编译清零铁律）。
2. **不重复测后端**：字段映射/权限/分页由后端契约保证，前端只测自己的页面状态、渲染分支、请求参数。
3. **E2E 至少 8 条**（清单原文口径）：
   登录（密码/验证码/OAuth/SSO）→ 菜单 → 列表 → 新增/编辑/删除；
   不同角色菜单差异与无权限拦截；
   搜索区每种控件（布尔/枚举单多选/数据源单多选/模糊/日期区间/数值区间/地区/LOV）；
   列表每种 ItemType 渲染与列宽横滚；
   导出 5 格式 + 导入 4 格式（含 Zip）；
   批量启停删/自定义操作/删除全部/清空表；
   表单每种 ItemType + 必填 + `fieldErrors`；
   工作台渲染与布局保存 + 通知 + 多语言即时切换。
4. **手工冒烟**：登录 → 工作台 → 列表 → 表单 → 导出/导入 → 消息中心 → 个人中心/安全中心 → 切主题/语言 → 退出。

## 6. 不适用项（不要实现）

| 项 | 原因 |
|---|---|
| 分享、同步 | API 版无对应端点 |
| 生成列表/表单/搜索/批量页、视图解析诊断 | Razor 专属；SPA 由 `/meta`（`GetPage`）驱动 |
| MVC 视图重载、主题切换 | MVC 专属 |
| 旧端点（`Detail?id=`、主键在 body 的 `PUT`、`DeleteSelect`、`DeleteAll`、`GetPage`、`GetFields`、`GetChartData`、`ExportFile`、`ImportFile`、`UploadFile`） | 已移除，**不做兼容**；导出/导入端点须以 `GET /Cube/Apis` 实测为准 |
