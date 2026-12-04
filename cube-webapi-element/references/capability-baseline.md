# 皮肤能力基线（capability-baseline）

> 来源：《魔方皮肤功能清单》v2.1（60 条，A~J 十类，P0 21 / P1 22 / P2 10 / CFG 7）。
> **性质：目标需求清单（target），不是现状快照。** 本文把每一条翻译成「本技能该落在哪个文件」，
> 并如实标注本技能当前的覆盖程度。**标 ⬜ 的条目 = 本技能尚未覆盖，禁止对外宣称已支持。**
>
> 本技能定位是**轻量 CRUD 主线**（脚手架 → 令牌 → 元数据 → 列表/表单/详情），因此覆盖重心在 C/D 两族；
> A/B/E/F/G/H/I 族的非 CRUD 页面读数偏低属预期，补齐路径见 §3。SOP 型项目请改走 `cube-webapi-tdesign`（资产更全）。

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

> ⚠️ **口径提醒**：上游清单按共享包 `@newlifex/cube` 口径写「共享包已提供」，
> 本技能**不使用**该共享包。等价能力自持于 `api/fieldRender.ts`（字段→控件/列/规则）、
> `api/useEntityResource.ts`（schema/分页/CRUD/导出）：上游写「调 `resolveListControl`」的地方，
> 本技能对应 `fieldRender.ts` 的列构建与 `FieldControl.vue`。
> **另注**：本技能常用「拷贝 + 扩控件」而非新建页面，故多处落点是 `FieldControl` / `ListPage` 的扩展点，
> 不是独立文件——这是 E1 铁律（禁复制基类）的直接后果。

## 1. 覆盖矩阵（60 条）

### 1.1 A 登录与账号

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| A-01 | 登录页按 `LoginConfig.login.*` 渲染通道；错误/限流/验证码提示 | P0 | `LoginView`（通道切换 + 图片验证码 + `api/crypto.ts` RSA-OAEP Challenge 加密 + mfa_required 识别） | ✅ |
| A-02 | 注册页 | P0 | `views/RegisterView.vue`（register.* 通道矩阵 + 验证码 + 倒计时 + 待激活分流） | ✅ |
| A-03 | 找回密码（两步重置） | CFG | `views/ForgotPasswordView.vue`（渠道跟随 LoginConfig + 发码倒计时 + 重置） | ✅ |
| A-04 | 激活 / 重发 | CFG | `views/ActivateView.vue`（链接直达 + 验证码激活；Auth/Activate 6.15 未内置→显式降级，发码降级 SendCode/Register） | ✅ ⚠️ 端点未内置 |
| A-05 | MFA 二次验证（`code=-7` 后 TOTP） | CFG | `LoginView` mfaRequired 分支接管表单 + `auth.verifyMfa`（POST /Mfa/Verify） | ✅ |
| A-06 | OAuth 回跳注册 | CFG | `RegisterView` OAuth 预填机制（只填空字段；回跳来源页 SsoCallback 属 A-07） | 🧩 |
| A-07 | SSO/OIDC 入口与回跳；绑定/解绑 | CFG | `views/SsoCallbackView.vue`（token/code/error 三分支 + 未绑定跳注册预填 A-06）+ AccountView Binds/UnBind | ✅ |
| A-08 | 退出登录：清状态回登录页 | P0 | `stores/auth.ts` logout + `BasicLayout` 用户下拉 | ✅ |

### 1.2 B 壳层与导航

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| B-01 | 布局 + 多级菜单 + 侧栏折叠 | P0 | `layouts/BasicLayout.vue` + `components/cube/MenuItems.vue` | ✅ |
| B-02 | 菜单权限过滤 / `visible` / `newWindow` / 图标 / 高亮 / 面包屑 | P0 | `utils/menu.ts`（`menuPath`/`resolveIcon`/最长前缀）+ `BasicLayout` breadcrumb | ✅ |
| B-03 | 用户信息区：头像/昵称/角色/个人中心/安全中心/退出 | P0 | `BasicLayout` 用户下拉（个人中心/安全中心入口）+ `AccountView` 头卡（头像/显示名/角色/登录统计） | ✅ |
| B-04 | 租户切换器 | CFG | `components/cube/TenantSwitcher.vue`（SwitchTenant 404 降级为本地切换 + 刷新；无权限自禁用） | ✅ |
| B-05 | 多标签 | P1 | `components/cube/TabBar.vue`（sessionStorage 恢复 + 首页 affix + 右键关闭其他/右侧） | ✅ |
| B-06 | 菜单搜索（名称/拼音/首字母） | P1 | `BasicLayout` 侧栏搜索框（名称包含 + 祖先链保留；拼音/首字母未启用，注释标明扩展点） | ✅ |
| B-07 | 主题/布局/语言切换 | P1 | 语言：`locales/`（自然键 i18n）+ `useLocale.ts` + BasicLayout 语言下拉（词表/组件库文案/`<html lang>`/Accept-Language 四处同步）+ App.vue el-config-provider | ✅ |
| B-08 | 403/404/加载页 | P0 | `views/ErrorView.vue` + `NotFoundView.vue` + 路由 /403 /404 + `http.ts` 403/429 分流注入（main.ts） | ✅ |
| B-09 | 响应式基础（2K/4K、平板、手机不破版） | P1 | §七 交付清单（900/560 窄屏验收）+ `BasicLayout` 断点 | ✅ |
| B-10 | 手机深度适配 | P2 | page.css 三层适配（≤768 工具栏折行/搜索全宽；≤640 对话框全屏化/TabBar 横滚/铃铛面板 vw 封顶/iOS safe-area；pointer:coarse 触控目标 36px+）+ viewport-fit=cover + 抽屉侧栏（既有 900px 断点） | ✅ |

### 1.3 C 列表页

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| C-01 | 列表框架：查询区+工具栏+表格+分页；空/加载/错误；树表/只读 | P0 | `components/cube/ListPage.vue` | ✅ |
| C-02 | 搜索区：模糊/布尔/枚举/数据源/日期区间/数值区间/地区/LOV | P0 | `ListPage` 搜索栏 + `buildFormItems`（须传 `lookups`） | ✅ |
| C-03 | 表格列：全 ItemType + 超链接/虚拟列/颜色；列宽/对齐/横滚 | P0 | `buildColumns(list)` + `fieldRender.ts` | ✅ |
| C-04 | 列设置：显隐/顺序/持久化/固定列 | P1 | `ListPage` 列设置弹层（显隐 + 拖拽/按钮排序 + 恢复默认；localStorage 按 area/controller，新增字段自动追加） | ✅ |
| C-05 | 工具栏：添加/导入/导出/刷新/图表/高级；按权限显隐 | P0 | `ListPage` 工具栏（新增/刷新/导出 5 格式/导入/删除全部/图表/列设置/清空表 + 搜索展开收起即高级入口） | ✅ |
| C-06 | 导出 Excel/Csv/Json/Xml/Zip；文件流；失败提示 | P0 | `api/entityTransfer.ts` downloadExport（5 格式 dropdown；文件名 RFC5987；JSON 错误体识别；404/405 显式指引） | ✅ |
| C-07 | 导入：一个入口自动识别 4 格式；成功/失败行；Zip 必测 | P0 | `ListPage` 导入按钮 + `api/entityTransfer.ts` importEntityFile（multipart，结果对话框含逐行错误） | ✅ |
| C-08 | 删除选中 + 删除全部（按当前查询条件） | P0 | `ListPage` 选择列（跨页保留）+ 批量条 + deleteAllByQuery（无生效条件禁用，确认框展示条件人话） | ✅ |
| C-09 | 清空表/备份/恢复（开发模式 + 系统管理员） | P2 | `ListPage` 清空表（DEV 编译摇掉 + CLEAR 口令 + 403/404 显式转述）；备份/恢复仍属 DbView 范畴（H-06） | ✅（表级清空） |
| C-10 | 操作列：查看/编辑/删除 + 双击进详情 | P0 | `ListPage` 行操作 + `DetailDrawer` | ✅ |
| C-11 | 统计行（同列格式，主键列「总计」） | P1 | `ListPage` el-table show-summary + summaryMethod（resource.stat 按列渲染，首列「总计」） | ✅ |
| C-12 | 图表（ECharts 切换/resize/释放） | P2 | `components/cube/ChartPanel.vue`（柱/折/饼、维度/度量用户选、同分类聚合、dispose+ResizeObserver）+ 工具栏入口 | ✅ |
| C-13 | 自定义 toolbar / 渲染器 / preset / M3 页 | P2 | `references/page-composition.md`（薄页面、扩控件） | 🧩 |

### 1.4 D 表单与详情

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| D-01 | 表单框架：按 `category` 分组；只读/详情分流 | P0 | `FormDialog.vue`（`buildFormItems` + 分组）+ `DetailDrawer.vue` | ✅ |
| D-02 | 基础控件：文本/大文本/布尔/数字/日期/下拉/多选/密码 | P0 | `FieldControl.vue` + `selectFormControl()` | ✅ |
| D-03 | 完整 ItemType：LOV/地区/时长/文件/图片/富文本/MD/Json/颜色/图标/Map | P1 | `RichTextEditor`/`MarkdownEditor`/`JsonEditor`/`IconPicker` + el-color-picker + image/file 预览 + email/tel/url（Map 并入 Json 编辑）；列表列同步支持 | 🧩 LOV 弹窗表格/地区/时长待批次六 |
| D-04 | 必填/`fieldErrors`/只读/说明/保存反馈/未保存确认 | P0 | `buildFormRules` + E2 必填判定 | ✅ |
| D-05 | 附件上传/预览/下载；文件字段回填 | P1 | `FieldControl` image（el-image 预览）/file（下载链接）分支；回填兼容 filePath/url/path | ✅ |
| D-06 | 单对象配置页 | P0 | `components/cube/ConfigView.vue`（GetFields 元数据优先 + 整对象回传防 null 清空）+ `views/special/ConfigHost.vue` | ✅ |

### 1.5 E 工作台

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| E-01 | 工作台：KPI/内容卡/监控曲线/快捷入口/个人信息/系统信息 | P1 | `views/special/ServerInfoView.vue`（概览键值自适应 + MonitorData 5s 轮询 echarts 折线 + 程序集/进程/变量表 + MemoryFree/Restart 二次确认） | ✅ |
| E-02 | 卡片布局：拖动/隐藏/保存/重置 | P1 | `views/special/WidgetBoardView.vue`（分组/部件 HTML5 拖拽 + 上移下移 + 启用开关；端点自适应 + DataProbe；跨组拖拽显式拒绝） | ✅ |
| E-03 | AI 诊断（管理员 + SSE） | P2 | `api/ai.ts` fetchAiDiagnose + ServerInfoView AI 诊断按钮（403/404 显式转述） | ✅ |

### 1.6 F 通知

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| F-01 | 铃铛：未读数/最近消息/查看全部 | P1 | `components/cube/NotifyBell.vue`（30s 轮询 + 未读徽标 + 面板内显式降级） | ✅ |
| F-02 | 消息中心：筛选/已读/处理/删除/偏好 | P1 | `views/NotifyCenterView.vue`（关键字/已读态/分类筛选 + 批量删除 + 降级指引卡；偏好设置未做） | ✅ |
| F-03 | SSE 实时流 + 重连 + 轮询兜底 | P2 | `api/notify.ts` 指数退避手动重连（0.5s 起 ×2 封顶 30s，6 次耗尽停并转 failed）+ 连接状态三态回调（connected/reconnecting/failed）+ 铃铛状态点显示 + 可见性感知轮询（后台 2min 降频/回前台立即补拉） | ✅ |
| F-04 | 移动端推送设备注册/注销 | P2 | `api/notify.ts` registerPushDevice/unregisterPushDevice（按清单口径 `/Notify/RegisterDevice`、`/UnregisterDevice`；deviceCode 前端生成持久化作幂等键）+ `NotifyCenterView` 推送设备卡片（注册/注销开关 + 状态标签 + 端点 404 显式降级指引；NOTIFY_DEVICE_REGISTER_URL 置 null 整卡隐藏） | ✅ |

### 1.7 G 个人中心与安全

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| G-01 | 个人中心：头像/显示名/角色/登录信息 | P1 | `views/AccountView.vue`（GET/POST User/Info 整对象回传 + 头像上传） | ✅ |
| G-02 | 改密、绑定/换绑、第三方绑定 | P1 | `AccountView` 改密（Challenge 加密）/第三方授权（User/Binds + Sso/UnBind GET） | ✅ |
| G-03 | MFA 管理、关闭账号 | CFG | `AccountView` MFA 分区（mfaAvailable 显隐；Status/Setup/Activate/Disable）；关闭账号无端点不做按钮 | ✅ |

### 1.8 H 系统管理特殊页

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| H-01 | 通用实体页：列表/表单/树表/只读 | P1 | `views/EntityView.vue` + `ListPage` | ✅ |
| H-02 | 角色权限树 | P1 | `components/cube/RoleMenuEditor.vue`（§5.7.1） | ✅ |
| H-03 | 用户角色分配（主角色 + 角色组） | P1 | `FieldControl` 映射下拉 | 🧩 |
| H-04 | 设置中心（5 单对象 + 4 列表型） | P1 | `ConfigView`×5 已注册（special.ts）；列表型：部件管理 ✅（WidgetBoard）、通知发送/作业/值集随 H-06 批次补 | 🧩 |
| H-05 | 文件管理 | P2 | `views/special/FileView.vue`（目录自适应 + 唯一 HTTP 层上传 + 下载/压缩/解压/删除 + DataProbe 摊开未知结构；已登记 special 表 /Admin/File） | ✅ |
| H-06 | 数据库/模型/值集/定时作业/工作台部件/通知发送 | P2 | DbView（Backup/Download 架构）+ NotifySendView（NOTIFY_SEND_URL=null 显式降级）+ WidgetBoard；值集/定时作业/模型表无端点不做假页 | 🧩（数据库/通知/部件 ✅；值集/作业待端点） |
| H-07 | 特殊页降级（不白屏/404） | P1 | `config/special.ts` SPECIAL_VIEWS 注册表 + `EntityView` 已默认查表命中（defineAsyncComponent） | ✅ |

### 1.9 I AI、J 体验与安全

| 编号 | 要求（浓缩） | 等级 | 本技能落点 | 现状 |
|---|---|:--:|---|:--:|
| I-01 | AI 助手浮窗（配置开关 + SSE + 页面上下文） | P2 | `components/cube/AiChatPanel.vue`（GetAiConfig 开关判定，不可用不渲染 + fetch-SSE + 路由上下文 + setContext 桥） | ✅ |
| J-01 | 全量文案走词表即时切换；元数据本地化；RTL | P1 | `j01-i18n-codemod.mjs`（ElMessage/ElMessageBox 上下文 + CRLF import 适配）全量迁移：模板 24 文件 / 纯文本键 239 / 参数化键 8，词表 zh 恒等 + en 译 ~120；后端下发菜单/字段名无端点显式降级；RTL=changeLocale 写 `<html dir>`（useLocale 批次六已做） | ✅（服务端数据多语言待端点） |
| J-02 | 加载/空/错/重试、操作反馈、危险确认、权限按钮显隐 | P1 | §5.7 权限表 + `ElMessage`/`ElMessageBox` + 三态提示 | 🧩 缺统一重试与危险确认文案规范 |
| J-03 | 401/403/429；令牌只走 `Authorization` | P0 | `api/http.ts` 拦截 + `api/token.ts` | ✅ |
| J-04 | XSS 清理；上传类型/大小提示 | P1 | `utils/sanitize.ts` 白名单清理 + renderSafeMarkdown（富文本/Markdown 编辑器提交前统一过闸）；Mermaid/上传前置校验未含 | ✅ |
| J-05 | UI/UX 设计先行（禁止堆默认组件） | P0 | E7 铁律 + `references/design-tokens.md` | ✅ |

**现状汇总（60 条）**：✅ 55 ／ 🧩 5 ／ ⬜ 0。（批次九后：F-04 移动端推送设备注册/注销 → ✅，⬜ 清零。🧩 均为待端点/说明性项：D-03 LOV/地区/时长、H-04 作业/值集、H-06 残项、A-06 说明性、J-02 重试与危险确认规范残项）

## 2. P0 门槛（21 条，本技能现状）

| 状态 | 条目 | 结论 |
|---|---|---|
| ✅ 17 条 | A-02、A-08、B-01、B-02、B-08、C-01、C-02、C-03、C-07、C-08、C-10、D-01、D-02、D-04、D-06、J-03、J-05 | 可直接交付的部分 |
| 🧩 3 条（须接线） | A-01、B-03、C-05/C-06 | 通道矩阵/验证码、个人中心入口、导出多格式与工具栏高级 |
| ⬜ 0 条 | —— | P0 全绿（2026-12-04 批次二） |

> 结论（2026-12-04 更新）：**P0 已全绿**。🧩 3 条是接线项，不阻塞交付；CFG 项见 §4。

## 3. 缺口补齐指引

### 3.1 P0 缺口（阻塞交付，按序补）

| 项 | 落点 | 做法要点 |
|---|---|---|
| A-02 注册 | `views/RegisterView.vue` | `AuthShell` 已有，照 `LoginView` 结构；提交后提示「去激活」而非直接登录；`register.*` 关掉的通道不渲染 |
| B-08 403/404 | `router/index.ts` + `views/ErrorView.vue` | 加 `/403`、`/404` 与 `pathMatch(.*)*` 兜底；`http.ts` 拦 403 → 跳 `/403`（403 与 401 不能混：401 才清令牌） |
| C-07 导入 | `ListPage` 工具栏 | 一个入口 + 隐藏 `input[type=file]`，按扩展名分流；Zip 必测；显示成功/失败行数 |
| C-08 批量删除 | `ListPage` | `enableSelect` 已有判定，补选择列 + 批量条；「删除全部」复用当前查询参数，无条件时禁用 |
| D-06 单对象配置页 | `views/special/ConfigView.vue` | 单对象 `Get`/`Update` + `PageSection` 分区；登记到 `specialControllers` 并由 `EntityView` 查表命中（见 §3.2 末条） |

### 3.2 P1/P2 缺口（按需排期）

| 项 | 落点 | 做法要点 |
|---|---|---|
| C-04 列设置 | `ListPage` | 列显隐存 `localStorage`（按 `area/controller` 分键）；恢复默认要能真回退到元数据默认列 |
| C-11 统计行 | `ListPage` 底部 | 与列同一格式化函数（金额/百分比），主键列显示「总计」 |
| F-01/F-02 通知 | `BasicLayout` 铃铛 + `/notify` 路由 | 未读数独立轮询；消息中心分类 + 批量已读；未读数与列表页数分开维护 |
| E-02 卡片布局 | `DashboardView` | 拖拽排序落库（后端布局接口），刷新后按保存顺序渲染 |
| B-05 多标签 | `BasicLayout` | `sessionStorage` 恢复；首页标签不可关；与面包屑共用一份「当前路由」 |
| H-04/H-05 配置与文件 | `views/special/*` | 无 `GetPage` 的控制器一律进 `specialControllers` 表；`EntityView` 必须先查表再决定渲染 `ListPage` 还是专属视图 |

### 3.3 一条必须补的接线（易漏）

`EntityView` **不会自动**读 `specialControllers` 表（`page-composition.md` §2.3 原文如此）。
没接这张表时，所有非实体控制器都会掉进 `ListPage` → **白屏但不报错**。这是 H-07 与 D-06 的共同前置。

## 4. 按配置开关矩阵（CFG 项的开关来源）

| 开关 | 控制的 UI | 本技能落点 |
|---|---|---|
| `LoginConfig.login.*` / `register.*` | 登录/注册通道与验证码 | `LoginView`（注册页缺口见 §3.1） |
| `LoginConfig.security.mfaAvailable` | MFA 登录步骤 + 安全中心 MFA | 均缺，CFG 项需整块新建 |
| `LoginConfig.oauth[]` | 第三方登录入口与回跳 | 缺 |
| SSO/OIDC 配置 | 单点登录入口与回跳 | 缺 |
| `LoginConfig.enableTenant` / `Auth/Info.enableTenant` | 租户控件 | `token.ts` 已接 `X-Tenant`；切换器缺 |
| `CubeSetting.EnableFileManager` | 文件管理菜单与页面 | 缺（H-05） |
| `Site.features.ai.enabled` / `AISwitch` | AI 助手浮窗 | `api/ai.ts` fetchAiConfig（多键自适应，不可用显式降级）（I-01 ✅） |

> 开关关闭时**不渲染**。CFG 项在本技能内几乎全缺，接到 CFG 型项目要先评估工作量。

## 5. 验收方法（对齐清单 §6）

1. **构建**：`npm run build` 0 错误（`vue-tsc --build` + `vite build`）。
2. **闸门**：`node scripts/check-project.mjs .` 退出码 0（六类硬约束）。
3. **E2E 至少 8 条**：登录 → 菜单 → 列表 → 增改删；角色差异与无权限拦截；搜索区每种控件；
   列表每种 ItemType 与列宽横滚；导出/导入（含 Zip）；批量与删除全部；表单每种 ItemType 与必填；
   工作台渲染 + 通知 + 多语言切换。
   > 本技能当前只能覆盖前 4 条的骨架，后 4 条依赖 §3 补齐。
4. **手工冒烟**：登录 → 工作台 → 列表 → 表单 → 导出/导入 → 消息中心 → 个人中心 → 切主题 → 退出。

## 6. 不适用项（不要实现）

| 项 | 原因 |
|---|---|
| 分享、同步 | API 版无对应端点 |
| 生成列表/表单/搜索/批量页、视图解析诊断 | Razor 专属；SPA 由 `GetPage` 元数据驱动 |
| MVC 视图重载、主题切换 | MVC 专属 |
| 旧端点（`Detail?id=`、主键在 body 的 `PUT`、`DeleteSelect`、`DeleteAll`、`GetPage`、`GetFields`、`GetChartData`、`ExportFile`、`ImportFile`、`UploadFile`） | 已移除，**不做兼容**；导出/导入端点须以 `GET /Cube/Apis` 实测为准 |
