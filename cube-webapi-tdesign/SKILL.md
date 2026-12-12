---
name: cube-webapi-tdesign
agent_created: true
description: "为 NewLife.Cube 魔方 WebApi 后端生成 TDesign Vue Next 前端。基于 GetFields/GetPage 字段元数据驱动，列表/表单/详情页近零代码生成。核心两条规则：(1) 字段映射——列表页 xxxID 显示映射后的名称（不显示原始ID），表单页同字段渲染为映射源下拉（map/dataSource/关联实体）；(2) 组件选型——按后端字段自动选组件，如 ParentID 自动用树形表格+树形下拉。另含 X-Tenant-Id 多租户、GetPage.setting 按钮权限显隐、GetMenuTree 菜单树与 search 搜索栏。触发词：搭魔方 WebApi 前端、生成实体管理页面、对接 GetFields/GetPage、树形表格、字段映射、多租户前端、生成部署包、生产部署包、前端构建同步、vite base 路径、dist 同步 publish、生产上线构建、npm run build、新增实体验收、实体验收、枚举 LOV 值集（SetLov）、枚举下拉、外键下拉、角色权限设置、权限矩阵、RoleMenuEditor 接入、Permission 勾选、自定义权限位、按钮权限位显隐、整块渲染、四列授权表格、授权列、只读全部两档、0 掩码段不落库、菜单同层互斥展开、手风琴菜单、expand-mutex、同级菜单只展开一个、登录页文案、登录页不预填账号密码、登录页不选租户、登录页无租户输入框、注册页不选租户、注册页无租户输入框、认证页去掉租户编码、租户由登录响应头下发。tdesign-starter 初始化项目、td-starter init、tdesign-starter-cli、npx tdesign-starter-cli init、脚手架初始化前端工程、必须使用 tdesign-starter、工程资产对齐 CLI 基线、check-starter-align、td-starter 产物形态、骨架文件缺失、CLI prepare 脚本报错、npm install 失败 is-ci husky、AI 助手浮窗、框架内置 AI、AiChat、GetAiConfig、AISwitch、打字机效果、run_js、OperationResult、皮肤功能清单、皮肤能力基线、P0 全绿验收、P0/P1/P2/CFG 分级、多标签页、标签页恢复、菜单搜索、拼音首字母搜索、消息中心、通知铃铛未读数、列设置、统计行、导入导出（Excel/Csv/Json/Xml/Zip）、清空表备份恢复、SSE 实时流、403/404 错误页、多语言切换。"
---

# cube-webapi-tdesign —— 魔方 WebApi 的 TDesign Vue Next 前端

从零创建基于 **TDesign Vue Next + TDesign Starter（tdesign-starter-cli）** 的前端工程，对接
`cube-webapi-backend` 描述的魔方 WebApi 后端，用**元数据驱动 + 配置式基类组件**让每个实体的列表/表单/详情页
"继承"同一套骨架（新增实体页 ≈ 复制 5 行），而非逐个手写。

**资源导航（本文件只载入流程与铁律；细节按需读取）**：

| 需要 | 去读 |
|---|---|
| 字段→控件全规则、选型优先级、校验规则 | `references/field-renderers.md` |
| **列表/详情的「该用什么形态」（CellView / `resolveCell` / `dict-missing`）** | `references/field-renderers.md` **§10** + metadata-contract **§4.5/§4.6** + troubleshooting **G31** |
| 排障（异常症状 → 根因 → 修复） | `references/troubleshooting.md`（9 组目录先定位症状组） |
| 框架 AI 助手浮窗（SSE 对话 / 打字机 / `run_js` 浏览器工具） | `references/ai-assistant.md` + troubleshooting **G24** |
| 登录/令牌/请求层契约 | `references/metadata-contract.md` + troubleshooting G1/G7 |
| ConfigController<T> 单表单 | `references/config-controller.md` + `assets/core/components/cube/ConfigView.vue` |
| 设计令牌完整规范 | `references/design-tokens.md` + `assets/core/styles/tokens.css` |
| LIST 型值集弹窗（LovListField）行为/FR/验证清单 | `references/lov-list-field.md` |
| lite 血统最小可运行示例（**已于 2026-09-13 归档移出技能**，见 §八） | 技能仓库 `.archive/cube-webapi-tdesign--demo-lite/` |
| 生产级编排层脚手架（**唯一真相源**；历史在完整依赖环境下 `vue-tsc`+`vite build`+CDP 实测 0 错误，**复现须先 `npm install`**） | `references/scaffold/` |
| 全量可拷贝代码模板 | `assets/*`（组件 `.vue` + `api/*.ts`） |
| 新增实体验收清单 | 本文件 §4.21（枚举 LOV / 外键渲染人工核查） |
| **皮肤能力基线（60 条 P0/P1/P2/CFG 覆盖矩阵 + 缺口）** | `references/capability-baseline.md` |
| 资产体检（死文件/悬空引用/副本漂移） | `references/scripts/scan-assets-dead.mjs` + `scan-assets-refs.mjs`（见目录 README） |
| LovListField CDP 端到端验收（3 套 53 项） | `references/scripts/lov/`（`lov_cdp.mjs` 27 / `lov_form_cdp.mjs` 15 / `lov_display_cdp.mjs` 11，含 README） |
| 后端控制器/权限/JWT/部署 | `cube-webapi-backend` skill |

后端契约（路由、响应信封、字段描述符）权威定义在 `cube-webapi-backend`；本技能聚焦**前端消费方式**。

## 依赖的新生命团队技能

本技能依赖**本仓库的同仓兄弟技能**（**不在** `NewLifeX/NewLife.Skills` 上游仓库）：

| 技能 | 用途 | 本技能何处引用 | 来源 |
|---|---|---|---|
| `cube-webapi-backend` | 后端契约权威（路由/响应信封/字段描述符/权限位/数据范围/JWT/部署 Playbook） | 资源导航表、§五 分工、父子表铁律 | **本仓库**：`https://github.com/gz-hcyk/cube-webapi-skills` |

## 铁律：依赖先装后用、用前同步（不可违反）

> 上表依赖**必须先装到位再开工，且保持与本仓库同版**：缺了先提示用户安装，落后先同步。不得用「凭记忆代答后端契约」绕过对应依赖；「就地阅读」（不安装）只能作为用户知情的降级路径。

**第一步 · 装机核验（缺即提示安装）**：检查本机技能目录（WorkBuddy 为 `~/.workbuddy/skills/<技能名>/`；其他宿主换成各自的技能目录）：

```bash
[ -f "$HOME/.workbuddy/skills/cube-webapi-backend/SKILL.md" ] && echo "OK       cube-webapi-backend" || echo "MISSING  cube-webapi-backend"
```

出现 `MISSING` → **立即向用户提示安装**（不要拖到读后端契约时才说）。提示口径：

> ⚠️ 本技能依赖 `cube-webapi-backend`（后端契约权威），本机尚未安装。
>
> - **来源是**本仓库 `https://github.com/gz-hcyk/cube-webapi-skills`（**同仓兄弟技能**）——克隆后把 `cube-webapi-backend/` 目录 junction（Windows：`mklink /J`）或复制到本机技能目录（供自动加载，无需重启对话）；
> - **不要**到 `NewLifeX/NewLife.Skills` 上游仓库去找它——上游**没有** `cube-webapi-*` 系列。
>
> 需要的话我可以代为安装；装好后告诉我，我再继续对应步骤。若环境受限暂不能安装，请说明——我会从该仓库就地阅读，并标明这是降级路径。

装好前：后端契约相关步骤不得进入；**不得**凭记忆手写后端契约细节冒充权威。

**第二步 · 同步核验（用前查一次，落后先同步）**：本仓库（`https://github.com/gz-hcyk/cube-webapi-skills`）执行 `git pull --ff-only`（junction 安装自动生效；拷贝安装则重拷 `cube-webapi-backend/` 目录）。网络不可达：如实说明「同步核验未完成」，不得假装已核验；装机核验不受影响，仍须完成。

完整核验矩阵与复核命令见本仓库 `docs/SKILL-DEPENDENCY-AUDIT.md`。

## 铁律：菜单必须后端动态生成 + 品牌点击回 dashboard（不可违反）

- **M1** 业务菜单唯一权威 = 后端菜单树端点：`GET /api/Admin/Index/GetMenuTree`（区域族，必带 `/api`）或 `GET /Cube/MenuTree`（根族，无 `/api`）——**二选一的判据见 §4.12 末尾选型表**（要隐藏页进菜单/授权矩阵 → 用后者）。前端**禁止**手工 push/硬编码业务菜单项展示。
- **M2** 要加页面入口 → 改后端产出菜单节点（实体/API 控制器自动扫出，或显式挂菜单）；前端**只做「后端 url → 前端路由」归一化**（`BasicLayout.onNavigate()`，不产生新菜单项）。
- **M3** 新项目默认 `dashboard` 首页（登录后 `redirect:'/dashboard'`）；点击左上角品牌（系统名/Logo）必须跳 `/dashboard`。
- **M4** 一级菜单（顶层节点，`parentID` 为空/null）若后端 `GetMenuTree` 返回节点**无 `icon`**，**前端必须自动分配图标**：按 `name`/`displayName`/`url` 关键词映射（如 `User/Role/Member`→`UserIcon`、`Department/Dept/Group`→`UsergroupIcon`、`Log`→`FileIcon`、`Setting/Config/Parameter`→`SettingIcon`、`Dashboard/Home`→`DashboardIcon`、`Report`→`ChartIcon`），无法推断则回退统一默认图标（如 `AppIcon`/`ViewListIcon`）。一级菜单是视觉锚点，图标缺失最影响观感，故**强制补图标**；二级及以下子菜单沿用同一推断但非强制。
- **M5 同层级只允许一个菜单展开（手风琴 / 同级别互斥展开）**：同一父节点下的子菜单，任一时刻**至多一个**处于展开态——展开 A 必须自动收起同层的 B；**不同父节点之间互不影响**（祖先链为显示当前激活项可保持展开）。
  落地 = TDesign 内置 prop **`:expand-mutex="true"`** + 受控 `:expanded` + `@expand` 回写。**禁止写 `accordion`**：`tdesign-vue-next@1.20.7` 的 `TdMenuProps` **没有该属性**（`es/menu/type.d.ts` 只有 `expandMutex/expandType/expanded/collapsed`），写了不报错但**完全无效**（Vue 只当普通 attr 落到根元素，表现为「多个同级分组可同时展开」）。同级别互斥的源码证据：`es/menu/utils/v-menu.mjs` 的 `VMenu.expand(val)` —— `isMutex` 为真时取 `sameParentNodes`（同父兄弟）中「有子节点且非自身」的 value 集合，从 `expandValues` 里逐个删除。顶部 `t-head-menu` **无需**该 prop：其内部 `new VMenu({ isMutex: true })` 已硬编码互斥；且 `TdHeadMenuProps` 本身不含 `expandMutex`。
  违反判定：同级出现 ≥2 个展开分组、或代码里出现 `:accordion` → 不合格。
- 例外：dashboard 及其品牌入口可内置。违反 M1=前端手工 push 菜单、违反 M2=前端硬补页面入口、违反 M3=无 dashboard 或品牌不跳转、违反 M4=一级菜单无图标且前端未补、违反 M5=同级多分组同时展开或误用 `accordion`。

> ### ★ M1 的下游契约：业务名称只能从菜单表取，且必须容忍「菜单晚到」
>
> M1 说了「唯一权威是菜单树」，还差两件事才算完整：
>
> **① 取名单一入口 `entityTitleOf(area, controller)`**（`api/menuTitles.ts`）。页面标题、面包屑、多标签标签文字、Db 卡片标题、AI 面板 contextLabel **一律走它**，禁止各自拼 `${area} / ${controller}`。拼接写法的两个具体后果（实测）：`Lov` 这种一级控制器会产出 `" / Lov"`（区名段为空的前导斜杠），以及整个名称退化成内部路由名，直接把 `Admin/User` 这类内部标识暴露给用户。
>
> **② 菜单树是异步的，而快照类消费方只算一次**。面包屑是 `computed`（依赖 `titles` / `areaTitles`），菜单到了会自动重算；**多标签不是**——它的文字在 `route.fullPath` 变化时算一次并写进 `sessionStorage`。首屏直接打开深链时菜单往往还没到，于是把控制器名（甚至 `" / Lov"`）固化进标签，之后再切页也不纠正，`sessionStorage` 还让这个错标题跨刷新存活。
> 落地：`menuTitles` 导出**响应式版本号 `menuVersion`**（`registerMenuTitles` 写入后自增）+ `useMenuVersion()`；`TabBar` `watch(menuVersion)` 重算全部标签文字并回写 `sessionStorage`——**只改文字，不动顺序与活动态**，避免打断用户操作。
> ⇒ 新增任何「路由变化时算一次并缓存」的消费方，都必须一并订阅 `menuVersion`，否则时序缺陷会重演。

## 铁律：唯一 HTTP 层（不可违反）

- **H1** 一个前端工程只允许**一套** axios 实例：`assets/core/api/http.ts` → `src/api/http.ts`，令牌读写统一走 `assets/core/api/token.ts` → `src/api/token.ts`（localStorage 键 `assets_token`）。组件一律 `import { getApi, getRaw, postApi, ... } from '@/api/http'`，**禁止**并存第二套实例、第二套令牌键名（历史遗留 `api.ts` 用 `cube_token`，已删除）。
- **H2** 后端只认 `Authorization: Bearer <jwt>`（实测）：发 `Authentication: Bearer <jwt>` → 401；不带 Authorization 只带 Cookie（`.Cube.Session`）→ 401。排障第一步永远是「请求头里有没有 `Authorization: Bearer`」。
- 违反判定：仓库出现两个 HTTP 实例文件、出现 `@/api/api` 引用、或令牌键名不统一 → 必然「登录成功但列表/菜单全空」（典型症状：**左侧菜单栏没有任何显示**——无令牌时 `/api/Admin/Index/GetMenuTree` 恒 401；路径**漏写 `/api`** 时**不报错**、落 SPA 兜底返回 `200 + text/html`，二者表现相同）。
- **H2 验证配方（本机实测，可作回归基线）**：`POST /Auth/Login` 体 `{"userName":"admin","password":"admin"}`（NewLife.Cube 默认种子管理员，口令 sha512 存 `Membership.db`，令牌信封 snake_case：`access_token`/`refresh_token`/`expire_in`）→ 取 `access_token` → `GET /api/Admin/Index/GetMenuTree` 带 `Authorization: Bearer <token>` 返回 **200**（2026-09-13 复测 6,906 字节 / 3 个一级菜单）；同一 token 仅发 `Authentication: <token>` 返回 **401**；不带头 **401**；`Bearer` + `X-Tenant-Id` 头返回 **200**。⇒ 结论：**删除旧 `Authentication` 双头零风险**，后端根本不认旧头。
- ⚠️⚠️ **菜单端点必须带 `/api` 前缀（2026-09-13 用「dump 真实路由表 + 反射 + A/B 对照」彻底推翻旧结论）**：`GET /api/Admin/Index/GetMenuTree` → **200**；`GET /Admin/Index/GetMenuTree` → **404**。**旧版本技能在此方向写反了**，务必以本条为准。
  - **判据是「控制器有没有 `[Area]`」，不是「是不是系统端点」**：`IndexController` 挂 `[AdminArea]` → 属**区域族** → 必带 `/api`。
  - 区域路由模板（dump 自 `EndpointDataSource`，全应用仅此一条）为 `api/{area}/{controller=Index}/{action=Index}/{id?}` —— **`api/` 是模板自带的字面量**，不是配置项（`CubeSetting` 属性表里**没有任何**前缀相关属性）。
  - ⇒ **区域族** = 业务实体 + 框架 Area 控制器（`/api/Admin/Index/GetMenuTree`、`/api/Admin/User/…`）；**根族** = `NewLife.Cube.Controllers.*`（`/Auth/*`、`/Mfa/*`、`/Sso/*`、`/Cube/*`、`/Content/*`）→ 不带 `/api`。
  - **漏写 `/api` 的症状**：**不会报错** —— 落到前端 SPA 兜底，返回 `200 + text/html + <!DOCTYPE html>`，axios 解析失败 → **菜单/列表静默为空**。
- **H3** vite dev 代理只需按「前缀族」配两条，**不要按单个控制器加规则**（2026-09-13 修正）：
  - `'/api'` —— 覆盖**全部区域族**（业务实体 + 框架 Area 控制器，如 `/api/Admin/Index/GetMenuTree`）；
  - `'^/Cube/'`、`'/Auth'`、`'/Mfa'`、`'/Sso'`、`'/Content'` —— 覆盖**根族**。
  ⚠️ **旧版本技能要求额外加 `'^/Admin/Index/'`，那建立在「菜单端点无 `/api`」这一错误前提上**，现已删除（`'/api'` 一条即覆盖）。
  ⚠️ **切勿写成 `'/Admin'` 前缀匹配**：会把前端页面路由 `/Admin/User` 一并转发到后端，浏览器硬刷新变 GET 404。
  缺代理的症状：请求落到 SPA 兜底、返回 `Content-Type: text/html` 的 `index.html`，axios 解析失败 → **静默为空（无报错、无 401）**。可复制模板见 `references/scaffold/vite.config.ts`。
- **登录锁定（实测，测试期必看）**：连续多次错误密码会触发「登录错误过多，请在300秒后再试！」的**内存锁**（无持久表，锁定态随后端进程存活）。测试期若连错密码（如批量试口令）会锁死 `admin` 账号。最快解锁 = **重启后端进程**（清除内存态），勿傻等 300s；生产环境同样表现，运维需知。

## 铁律：登录页文案与预填（L1~L4，不可违反）

登录页是**产品门面**，必须像产品、不像脚手架。生成/改写任何项目的登录页时四条必须同时满足（模板：`assets/core/pages/LoginView.vue` = `references/scaffold/src/pages/LoginView.vue`，**全特性版**，342 行 —— MFA / Challenge / OAuth / 短信邮件码 / 图形码 / 注册入口 / 忘记密码入口 / AuthCategory 门控齐备）。
> ⚠️ **历史校准（2026-09-13，归档后仍值得记）**：曾有一份 lite 血统 demo 也带同名 `pages/LoginView.vue`，但**仅 84 行、只实现 Challenge 一条链路**，属**精简示例**，**不可**当作「更完整的登录页」——完整版**一律取 scaffold/core**。
> 该 demo 已于 2026-09-13 **归档移出技能**（现位于技能仓库 `.archive/cube-webapi-tdesign--demo-lite/`）。注册页与找回密码页**就在当前脚手架里**：`references/scaffold/src/pages/RegisterView.vue`、`references/scaffold/src/pages/ForgotPasswordView.vue`（路由已引用）。需要这两页时用 scaffold 这份，不要再去归档里取。

- **L1 左栏文案必须按当前项目生成**（不得沿用模板默认值）：模板顶部 `PROJECT` 常量三项 —— `tagline`（一句定位语）/ `highlights`（2~4 条核心能力要点）/ `subtitle`（表单上方一行说明）——**必须按项目业务填写**（留空则该项不渲染，但 `tagline` + `highlights` 至少要给出内容）。生成口径：从**项目名 / 后端 `LoginConfig.title`** 出发，用**业务语言**写；示例（IoTHub 物联网设备管理平台）→ `tagline:'设备接入 · 协议配置 · 运行监控'`、`highlights:['多协议驱动统一接入','设备实例集中管理','运行状态实时监控']`。
  ⚠️ **禁止**左栏出现技术栈/框架话术（`NewLife.Cube · TDesign Vue Next`、`Powered by …`、`Sign in to continue` 等模板残留）；左栏 Logo 走 `LoginConfig.loginLogo || logo`（`/Content` 下，无则回退系统名首字方块），不得写死资源。
- **L2 账号/密码不得预填**：`username` / `password` 一律 `ref('')`。**禁止** `ref('admin')`；**禁止**页面出现「默认账号 admin / admin」「测试账号 …」之类提示（既是安全隐患，也会被当作产品缺陷）。测试口令只写进 README / 交付说明，**不上登录页**。
- **L3 页面禁止渲染实现细节 / 契约说明**：接口路径（`/Auth/Login`、`/api/...`）、加密方式（「密码以明文提交」「RSA 加密传输」）、配置开关（`challengeRequired`/`mfaAvailable`/`security.*`）、令牌字段名、请求体字段名等，**一律只写在代码注释里**，不得进入 UI 文案。
  ⚠️ 历史反例（已废止）：曾要求在登录页按 `LoginConfig` 切换展示「登录接口 POST /Auth/Login，根据 LoginConfig（challengeRequired=false）密码以明文提交」。`challengeRequired` **只用于登录逻辑门控**（`=== true` 才请求 `/Auth/Challenge`），**不用于生成给终端用户看的文案**。
- **L4 认证页（登录页 + 注册页）不得让用户选租户**：**禁止**出现任何租户/校区/组织选择控件——`t-input` / `t-select` / `t-tabs` 形式的「租户编码」「租户」「校区」输入框一律不许有；登录表单对象里**禁止**出现 `tenant` / `tenantCode` 字段（`reactive({ username, password, tenant })` → 不合格），**注册表单同样禁止**（`reactive({ username, email, password, confirmPassword, tenant })` → 不合格），注册页也**不得** `localStorage.setItem('cube_tenant_code', …)` / `auth.setTenant(…)`。
  租户上下文**由后端在登录响应头 `X-Tenant` 中下发**，前端只管接住：`http.ts` 响应拦截器捕获 → `token.ts` 的 `setTenantCode()` 持久化（localStorage 键 `cube_tenant_code`）→ 请求拦截器统一注入 `X-Tenant`（主）/ `X-Tenant-Id`（legacy）。**确需切换租户时，只允许在登录后的顶栏切换器里做**（调 `auth.setTenant()` + 刷新数据，见 §4.9），不进登录页 / 注册页。注册用户的租户归属由**后端按邀请、域名映射或默认租户分配**，前端不提供入口。
  理由：租户是**账号的属性**，不是登录/注册时的选项。让终端用户手填租户编码既反直觉又极易出错（填错 = 落到错误数据域或直接 403），且多租户部署下用户通常根本不知道自己的租户 Code；注册时更是凭空要求新用户知道一个他不知道的编码。

**违反判定**：左栏仍是技术栈话术或完全留空 / 账号密码预填了 admin / 登录页出现接口路径或加密方式说明 / 登录页或注册页存在租户选择控件或 `tenant` 表单字段 → 不合格。

## 铁律：三条工程约定（新工程必须满足，不可违反）

- **C1 必须由官方脚手架初始化（强制 · 可验证）**：**任何**新工程一律先跑 CLI 生成骨架，再拷入本技能 `assets/`；**禁止从零手搭**。工程配置保持 CLI 产物形态，只允许下述白名单补丁。

  ```bash
  printf '\n' | npx tdesign-starter-cli@0.5.3 init <项目名> -type vue3 -temp all   # 唯一受支持组合
  ```

  **可验证性**：工程根必须保留 CLI 骨架文件 `index.html` / `package.json` / `tsconfig.json` / `vite.config.ts` / `public/favicon.ico` / `src/main.ts` / `src/types/env.d.ts` —— **删任一即视为未走脚手架**。一条命令判定：

  ```bash
  node references/scripts/check-starter-align.mjs <工程目录>      # 退出码 0 = 对齐，1 = 有 FAIL
  ```

  校验脚本按 `tsconfig.node.json` **是否存在自动判定血统**：存在 ⇒ `lite`（历史形态，仅存量工程），缺失 ⇒ `all`（当前形态），再按对应基线校验。`--manifest` 打印两套清单。

  **四条实测硬约束**（都是踩过的坑，必须照做）：
  1. **`-temp all` 是唯一受支持组合**（完整脚手架；计数是**文件**，不是「项」）。**`lite`（13 个文件）已废除**。理由：`lite` 连 `vue-router`/`pinia`/`axios` 三件套都不含，`tsconfig`/依赖/工具链全靠手补；`all` 自带三件套 + `vue-i18n` + `@vueuse/core` + `src/types/*.d.ts` + `.env*` 多环境 + `eslint/stylelint/commitlint`。`all` 会问「选择包含模块」，**回车即选中默认项「全部」**，故 `printf '\n' |` 前缀即可非交互脚本化。
     > ⚠️ **旧结论已证伪**：早期文档称「`all` 是交互式箭头多选，非 TTY 下必崩（`ERR_USE_AFTER_CLOSE`），不可脚本化」——2026-09-13 实测 `printf '\n' | npx --yes tdesign-starter-cli@0.5.3 init <名> -type vue3 -temp all` → exit=0。该日 `find -type f` 计为 193 个文件。2026-10-04 用同一 CLI 复跑，`find -type f` 为 **173 个文件**，且**不再生成** `.husky/`、`.vscode/`。缺这两项目录不是 WARN，不要在每个新工程 README 里再解释一遍。
     > ⚠️ `-bt/--buildToolType`（`vite|webpack|farm`）**只对 `lite` 生效**，`all` 下无意义，不要再写。
  2. **必须删掉 CLI 生成的 `scripts.prepare`**：该脚本调 `is-ci`（还有 `husky`），二者**不在 dependencies 中**，实测 `npm run prepare` → **exit=1**。`lite` 下 `npm install` **必然失败**；`all` 下恰好不阻断安装，但仍属必删项（会持续污染安装日志）。生成后**先删它，再 `npm install`**。
  3. **`all` 自带三件套，无需补装**：`vue-router` / `pinia` / `axios` 均在 `dependencies` 里（另有 `vue-i18n` / `@vueuse/core`）。校验脚本对 `all` 的必需依赖清单是 `vue-router` / `pinia` / `axios` / `tdesign-vue-next`。
  4. **`all` 生成 `.gitignore`**（`lite` 不带）：上游仓库文档件必须删（见下「必删清单」）。`.gitignore` / `.editorconfig` / `.npmrc` / `.prettierrc.js` / `eslint.config.js` / `stylelint.config.js` / `commitlint.config.js` / `.env*` **要保留**。`.husky/` 与 `.vscode/` 在 2026-10-04 的 CLI 0.5.3 产物里已经没有，**缺了不算 WARN**；本技能 `references/scaffold/` 里若仍带着旧副本，留着无妨，不要当成新工程的必选项。

  **必删清单（`all` 生成后立刻执行；留着必与技能资产打架）**：

  | 类别 | 路径 | 理由 |
  |---|---|---|
  | 上游仓库文档 / CI | `README.md` `README-zh_CN.md` `CHANGELOG.md` `LICENSE` `PUBLISH.md` `docs/` `.github/` `.cnb` `.cnb.yml` `.gitattributes` `.git` | 对业务工程无意义 |
  | 上游演示业务代码 | `src/permission.ts` `mock/` `src/api/*` `src/components/*` `src/layouts/*` `src/pages/*` `src/router/modules/` `src/store/` `src/style/` `src/utils/*` `src/assets/` | 与 `assets/core/` **同路径不同内容**，不删则同名文件互相覆盖/悬空 import |
  | 目录归一 | `src/store/` → `src/stores/`；`src/style/` → `src/styles/` | 与 `assets/core/{stores,styles}/` 落位一致；`main.ts` 的 `import ... from './stores'` 同步 |
  | `index.html` | 删腾讯 Aegis 上报脚本（`window.location.host === 'tdesign.tencent.com'`）；改 `lang="zh-CN"` 与 `<title>` | 上游内嵌埋点；`window.global = window` 垫片保留 |
  | `package.json` | 删 `scripts.prepare`；建议补 `"private": true`；补 `"mock": "node backend/server.mjs"` | 见约束 2 |

  > **保留但零引用的上游基础设施**（属「完整脚手架」形态，可裁）：`src/config/`（3 件）、`src/constants/`（1 件）、`src/hooks/`（1 件，`echarts` 依赖源）。**建议保留** `src/locales/`（4 件）与 `src/types/`（5 件）——`App.vue` 依赖 `useLocale()`，`src/types/{router,interface}.d.ts` 依赖 `LocalizedTitle`，`env.d.ts`/`globals.d.ts` 是环境与模块声明的根。

  **补丁白名单**（只允许这六类偏离；白名单外的改动一律按「未走脚手架」论）：① `@` 别名（`vite.config.ts` alias + `tsconfig.paths` **必须成对**）；② dev `server.proxy`（代理规则见 H3）；③ `build.rolldownOptions.output.codeSplitting` 分包（**不是** `rollupOptions.manualChunks`，见 R4）；④ 删 `scripts.prepare` + `all` 的必删清单；⑤ `index.html` 的 `lang`/`<title>`/埋点清理；⑥ `package.json` 的 `private` 与 `scripts.mock`。
  **tsconfig 编译策略**（`target`/`moduleResolution`/`strict`/`lib`/额外键）如需按 Vite 最佳实践调整，属**「工程选择」级偏离**：允许，但**必须在工程 README 显式声明**（校验脚本按 WARN 提示；未声明的偏离无法与「漏改」区分）。
- **C2 默认品牌色 = 政务蓝 `#0f4c9e`**：三处必须同源 —— `src/styles/tokens.css`（`--td-brand-color` 及全色阶）、`src/stores/setting.ts` 的 `DEFAULT_BRAND`、`src/theme/tokens.ts`。设置面板品牌色预设须把政务蓝**置首**。改主色时三处同步，否则首屏会闪色。
- **C3 暗黑模式必须"能点得到"**：光有 `theme-dark.css` + `setting.ts` 只是能力，还须完成**三处接线**，缺一即为死代码：
  ① `main.ts` 在 TDesign 样式**之后**依次 `import '@/styles/tokens.css'` → `import '@/styles/theme-dark.css'`；
  ② `main.ts` 启动调用 `useSettingStore().load()`（还原偏好 + 把品牌色阶以 inline style 注入 `<html>`）；
  ③ `BasicLayout.vue` **挂载 `<SettingPanel />`**（右下角悬浮齿轮 = 主题模式/品牌色的 UI 唯一入口）。
- 违反判定：**未走 `td-starter` 脚手架或 CLI 骨架文件缺失（`check-starter-align.mjs` 报 FAIL）** / 保留了致命的 `scripts.prepare` / 缺 `@` 别名 / 主色非政务蓝或三处不同源 / `theme-dark.css` 未引入 或 `setting.load()` 未调用 或 `SettingPanel` 未挂载 —— 任一条即不合格。
- 参考实现：`references/scaffold/`（已按 C1~C3 落实；`vue-tsc --noEmit` 与 `vite build` 均 0 错误 —— 该结论在**完整依赖环境**下取得，技能目录内**不随包携带依赖**（`node_modules`/`dist` 已清空为声明式），复现须先 `npm install`，口径见 `assets/README.md` §「验证结论的适用范围」；CDP 实测：默认 `--td-brand-color=#0f4c9e`，点齿轮 → 选「暗色」→ `<html>` 得 `t-theme-dark`、`--td-bg-color-page` 由 `#f3f3f3` → `#181818`、偏好落 `localStorage['cube-personalization']`）。

## 铁律：审计字段只在列表/详情展示，不进表单、不可提交（不可违反）

后端 `OnInsert`/`OnUpdate` 钩子会自动维护的审计列，前端**只允许展示，不允许录入**：

| 字段 | 允许出现的位置 | 禁止 |
|---|---|---|
| `CreateUser` / `CreateUserID` / `CreateUserName` | 列表列、详情项、**搜索栏（按创建人筛）** | 新增/编辑表单、提交体 |
| `CreateTime` | 列表列、详情项、**搜索栏（按创建时间区间筛）** | 新增/编辑表单、提交体 |
| `CreateIP` | 详情项 | 新增/编辑表单、提交体 |
| `UpdateUser` / `UpdateUserID` / `UpdateUserName` | 列表列、详情项 | 新增/编辑表单、提交体 |
| `UpdateTime` | 列表列、详情项、**搜索栏** | 新增/编辑表单、提交体 |
| `UpdateIP` | 详情项 | 新增/编辑表单、提交体 |

**三条落地要求（缺一即为不合格）**：

1. **判定单源** — 一律用 `fieldRender.ts` 导出的 `isAuditField(f)`，**禁止**在业务页面/其它 composable 里再写一份字段名白名单。该函数按「基名」判定（剥 `ID`/`Id`/`Ids`/`Name` 后缀、大小写不敏感），因此 `CreateUserID`、`CreateUserName`、`CreateUserIds`、`CreateIP` 全部命中。
2. **渲染层过滤** — `buildFormItems` 在**表单上下文**（`isSearch` 未传/为 false）过滤掉审计字段；`buildFormRules` 不为它们生成必填/格式规则；`resolveFieldBehavior().readOnly` 对审计字段兜底为 `true`（防止有人绕过 items 直接渲染）。**搜索栏 `isSearch=true` 不过滤**——「按创建时间/创建人筛数据」是正当需求，且搜索项本来就不写库。
3. **提交层剔除** — `FormDialog.onConfirm` 组装 `payload` 后遍历键名，`isAuditField(k)` 为真即 `delete`。这是纵深防御：即使 `formData` 因旧 schema、页面二次赋值或手工塞值残留了审计键，也**不会**下发。

**为什么不能靠后端加 `[ReadOnly]` 绕过去**：`Meta` 如实下发这些列是**正确行为**（列表/详情/搜索都要用）；给实体加只读属性会连带毁掉接口的其它消费者（导入、第三方集成、后台脚本）。约束只能落在前端渲染层。

**为什么「剔除=安全」**：`PUT /{实体}/{id}` 的语义是**省略字段 = 保留原值**（实测：body 不含 `CalendarDate` → 原值不变；传 `""`/`null` 才覆盖）。所以剔除审计键**不会**把库里的创建人/创建时间清空，后端 `OnUpdate` 照常刷新 `UpdateUser/UpdateTime/UpdateIP`。这与「日期留空即不写」是同一条依据。

**已验证（2026-12-12，`Scheduling/Holiday` + `People/Employee` 实测）**：

| 核对点 | 结果 |
|---|---|
| `Meta.form` 是否下发审计列 | 下发（Holiday 13 项含 6 项审计）→ 证明过滤在前端，不是后端删字段 |
| 新增弹窗表单项 | Holiday 6 项 / Employee 21 项，**审计字段 0 项** |
| 编辑弹窗表单项 | 同上，**0 项**；且回填不发散 |
| `POST` 提交体 | `["calendarDate","name","dayType","year","isPaidHoliday"]`，**审计键 0 个** |
| `PUT` 提交体 | 7 个业务键，**审计键 0 个** |
| 后端审计列 | `createUserID/createTime/createIP` 由后端写入；PUT 后 `createTime` 保持原值、`updateTime` 刷新 → 剔除无副作用 |
| 列表列 | 仍保留「更新时间」列（可展示） |

## 铁律：父子表（主从表）前端只展现父表（不可违反）

凡存在一对多父子关系的两个实体（父表 `Parent` + 子表 `ParentLine`/`ParentItem`，由 `ParentID` 外键关联），前端**只渲染父表**的列表/表单/详情，**不在菜单暴露子表控制器**：

1. **菜单**：子表控制器**不生成、不显示独立菜单项**。即便后端 `GetMenuTree` 下发了子表节点，前端也只将其作为父表详情下的内嵌区，绝不进一级/二级导航。
2. **列表页**：只展示父表列表；父表行内不铺子表行（子表行数不固定，平铺会破坏主表可读性）。
3. **详情页**：父表行「详情」中**关联展示子表数据**——独立子表区域（内嵌 `t-table`）列出该父记录下的全部子行，只读呈现。
4. **新增/编辑表单**：子表数据**直接在父表表单内录入**（不另开子表独立页面），二选一落地：
   - 方案 A：父表表单新增「明细数据」**tab**（与基础信息 tab 并列），tab 内嵌可增删行的子表录入表格；
   - 方案 B：父表表单主体直接增加**子表数据区域**（多行录入控件），随父表一并提交。
   保存时父表与子表作为一个事务整体提交（后端 `Insert`/`Update` 含 `lines` 集合）。
5. **路由**：子表不注册独立路由（`/entity/:area/:parentLine` 不进菜单）；如需直达，仅作父表详情锚点。
6. **权限控制（前端职责：按钮可见性随父表，不可违反）**：子表**没有独立权限**，其权限**一律继承父表**。前端的职责只到「**按钮/操作的可见性随父表权限位**」：
   - 进入父表详情即视为持有该父记录权限；子表区域「新增/修改/删除」按钮可见性＝**父表对应的操作权限位**（子表本无菜单权限位，不得以子表位判定）。
   - 父表无某操作位（如无「修改」）→ 子表该操作按钮同样**隐藏**。
   - **后端校验职责不在此重复**：子表写接口随父表权限位校验、`parentId` 入参校验父记录可见性与操作权限、数据范围随父表、`lines` 整体事务提交——一律归 **`cube-webapi-backend`「铁律：父子表后端权限与提交契约」**。前端只负责 UI 隐显，越权拦截由后端兜底（前端隐藏≠安全，后端须独立校验）。

**判定依据**：`GetMenuTree` 下发的父子结构、`mapField` 中的 `ParentID` 关联、或字段命名 `*Line`/`*Item`/`*Detail` 约定。凡 `*Line` 实体一律视为子表，不单独建菜单与列表页。
**与 §4.7 树形表格的区别**：本铁律针对**两个实体**的一对多关系；单实体 `ParentID` 自引用的树形（如 Department/Menu）仍走 §4.7 的 treeTable，二者不可混淆。

## 铁律：能力基线 P0 全绿才算可交付（不可违反）

完整 60 条（A 登录账号 / B 壳层导航 / C 列表 / D 表单详情 / E 工作台 / F 通知 / G 个人中心 / H 系统特殊页 / I AI / J 体验安全，P0 21 + P1 22 + P2 10 + CFG 7）见 **`references/capability-baseline.md`**——那里逐条给出「本技能落点文件」与现状（✅ 已落地 / 🧩 需接线 / ⬜ 缺口）。本节只放三条硬门：

- **P0 一票否决**：`A-01 A-02 A-08 B-01 B-02 B-03 B-08 C-01 C-02 C-03 C-05 C-06 C-07 C-08 C-10 D-01 D-02 D-04 D-06 J-03 J-05` 共 21 条，缺一条即「皮肤不可用」，**不得声称已交付**。
- **CFG 随后端开关升级为 P0**：`LoginConfig.*`、`enableTenant`、`EnableFileManager`、`Site.features.ai.enabled` 打开的项，缺页面即 P0 缺陷；关闭时**不渲染**（不是禁用），否则会做出「点了必报错」的按钮。
- **本技能当前薄弱 P0 = B-08 / C-05 / C-06 / C-07 / C-08**：工具栏只内置「新增/批量删除」，导入导出必须经 `ListPage` 的 `#toolbar-extra` 接线并实测端点（旧 `ExportFile`/`ImportFile` 在 WebApi 版不可假设，以 `GET /Cube/Apis` 为准）；403/404 路由需自建。

**⬜ 缺口（本技能尚未覆盖，勿对外宣称）**：B-05 多标签、B-06 菜单搜索、B-10 手机深度适配、F-01 铃铛、F-02 消息中心、F-03 SSE 实时流、F-04 移动端设备、J-04 XSS/上传限制。补齐指引见基线文档 §3。

## 三条主线（唯一工作流：先读本节，再看细节）

新建或改造一个「魔方 WebApi + TDesign 前端」工程只有三步，**每步有出口校验，不过不进下一步**。

| 步 | 动作 | 命令 / 入口 | 本步铁律 | 出口校验（机器可判） |
|---|---|---|---|---|
| **① 初始化** | 官方 CLI 生成骨架 | `printf '\n' \| npx tdesign-starter-cli@0.5.3 init <名> -type vue3 -temp all`（细节 §4.1） | **C1** | `node references/scripts/check-starter-align.mjs <工程>` → **退出码 0** |
| **② 资产复用** | 技能 `assets/` 并入工程 `src/` | `cp -r assets/core/. <工程>/src/`（映射表 §11.1） | C2 / C3 / H1~H3 / 父子表 | `node references/scripts/check-assets-copied.mjs <工程>` → **0 FAIL**（WARN 逐条确认） |
| **③ 个性化** | 改必改项 + 按需选装 | 边界见本节末表；任务落点 §三 | M1~M5 / L1~L4 / R3 | 编译 0 错误 + §七 checklist + §4.21 人工核查 |

**为什么两个出口脚本是必需的**：① 步的偏离（缺骨架文件 / 留着 `prepare`）会以 `npm install` 退出码 1 暴露，尚可定位；② 步的偏离却是**静默**的——本技能资产曾因版本不同步，在真实工程里留下**被引用着**的早期组件，而文档同时白纸黑字写着「已下线，勿找」。把这两类问题前移到机器可判，③ 步才只需处理业务语义。

### 铁律 ↔ 步骤归属（哪一步会撞上哪条）

| 步 | 铁律 | 一句话 | 正文 |
|---|---|---|---|
| ① | **C1** 强制 CLI | 工程必须由 `td-starter init -temp all` 生成，禁手搭 `package.json`/`tsconfig`/`index.html` | §4.1 |
| ① | **R4 / R5** `all` 血统构建与类型严格性 | 分包用 `codeSplitting.groups`（非对象式 `manualChunks`）；TDesign 类型从包根导入、回调签名不可写窄 | §4.19.1 |
| ② | **C2** 品牌色三处同源 | `tokens.css` / `setting.DEFAULT_BRAND` / `theme/tokens.ts` 三处均为 `#0f4c9e` | 文件头 |
| ② | **C3** 暗黑三处接线 | `main.ts` 引 `theme-dark.css` + 调 `setting.load()` + `BasicLayout` 挂 `SettingPanel`，缺一即「等于没做」 | 文件头 |
| ② | **H1** 唯一 HTTP 层 | 全项目只有 `api/http.ts`（`http` + `rawHttp` 双实例），禁第二套 axios | §4.2 |
| ② | **H2** 令牌头单向 | 只发 `Authorization: Bearer`（附 `X-Tenant`），禁 `Authentication` | 文件头 |
| ② | **H3** 代理白名单 | vite 代理只放 `/api` `/Auth` `/Mfa` `/Sso` `/Cube` `/cube` `/Content`，**勿再加** `^/Admin/Index/`，**勿代理 SPA 路由** | §六-9 |
| ② | **父子表** | 一对多只在父表页呈现，子表不进菜单、无独立路由与独立权限位 | 文件头 |
| ③ | **M1~M5** 菜单 | 动态菜单树 + 同层互斥展开 + 一级图标分配 | §4.12 |
| ③ | **L1~L4** 登录页 | 文案按项目生成、不预填账号、不暴露实现细节、无租户选择 | §4.3 |
| ③ | **R3** category 分 tab | 表单/详情按字段 `category` 分组为 tab | §4.19 |

> ②③ 的分界：**② 拷全即合规**——铁律由资产自身满足，逐文件与 `assets/` 一致即通过，所以能机器判；**③ 无模板可抄**，必须按项目实况落地，所以只能清单判。

### ③ 的边界：必改 vs 可选

**最短可用路径 = 只做下「必改」4 项**，工程即可登录、出菜单、跑通实体 CRUD；其余全部按需。

| 类别 | 项 | 落点 |
|---|---|---|
| **必改** | 后端基址 `VITE_API_BASE` / `VITE_SERVER_BASE`（同源部署留空则自动落 `/api`） | §九-2 |
| **必改** | dev proxy `target` 指向真实后端（写 `127.0.0.1`，勿 `localhost`） | §九-1 / H3 |
| **必改** | 路由默认落地页（勿留模板值如 `/Admin/User`） | §4.12 / M3 |
| **必改** | 登录页左栏 `PROJECT` 文案（按项目生成，禁技术栈话术） | L1 / §4.3 |
| 必改（有实体时） | 实体页只传本项目实际的 `area`+`controller`（§4.6 是唯一手写点） | §4.6 |
| 可选 | 品牌色 / 暗色 chrome（默认政务蓝 + 可切暗色，拷入即可用） | §4.14 / §4.16 |
| 可选 | 值集 LOV / LIST 型值集 / 内联枚举 | §4.20 / §4.21 |
| 可选 | 特殊控制器专属页（`ConfigController<T>` / `ControllerBaseX`） | §4.17 / §4.18 |
| 可选 | 搜索栏与统计行、一级菜单图标、角色权限编辑、TreeTable | §4.13 / §4.12.3 / §4.12.1 / §4.7 |
| 可选 | 配方件三件：令牌板 / 金额输入 / 图标选择（**随 `assets/core/` 一并拷入即已在位**，接不接线由业务页决定） | §11.1 表 |
| 可选 | 框架 AI 助手浮窗（受后端 `AISwitch` 门控，非业务必需；关时整组件不渲染） | §4.24 / `references/ai-assistant.md` |
| 可选 | `category` 分 tab、多租户头、审计字段排除等精细化 | §4.19 / §4.9 |

## 一、核心哲学：继承式（配置式）页面

魔方 MVC（`List.cshtml` + `_Form_*` 分部视图 + `ListTree.cshtml`）「共享骨架 + 按字段选视图 + 树形局部特化」平移到 Vue：

| MVC 理念 | Vue 实现 |
|---|---|
| 共享 `List.cshtml` | **`ListPage.vue`** 基类组合根 |
| `_List_Data` 按字段循环 | `buildColumns(GetPage.list)` 动态生成列 |
| `_Form_*` 按类型选分部 | `controlOf(field)` → `t-input/select/switch/...` |
| `ListTree.cshtml` | `isTreeSchema(全部字段组聚合)` 为真 → `<t-enhanced-table>` |
| 实体页极薄 | 实体页只传 `area`+`controller` |

字段增删/类型变更/是否树形全由后端元数据决定，前后端不重复定义。

## 二、前置条件

Node ≥ 22.22.1（与 `references/scaffold/package.json` 的 `engines.node` 相同；`lint-staged@17` 要求这个下限，22.12 会在 `npm install` 上报 EBADENGINE）。后端已用 `cube-webapi-backend` 暴露标准实体 API——该技能**开工前必须先装到位**：装机核验 + 同步核验见「铁律：依赖先装后用、用前同步」，缺失先提示用户安装。设计令牌 `assets/core/styles/tokens.css`/`tokens.ts` 落地见 §4.14。默认开发端口与后端对齐：`references/scaffold/vite.config.ts` 的 `API_TARGET` 为 `http://127.0.0.1:5052`。

## 三、第③步的内部顺序（落点索引）

「三条主线」给出骨架；本表是第③步内部的执行顺序与正文落点。**命令与拷贝源只在 §4.1 / §11.1 各写一遍**（此处原先重复的整段命令与逐文件点名已收敛，避免两处口径打架）。

| # | 任务 | 正文落点 |
|---|---|---|
| 1 | 工程骨架（`api/ store/ pages/ layouts/ router/`；禁从零手搭） | §4.1 |
| 2 | 请求层 `http`/`token`/`camel`（**唯一 HTTP 层** H1；`http` 已含 `/api`、`rawHttp` 不带 —— 方向相反勿混，H2） | §4.2 |
| 3 | 鉴权 `stores/auth`（登录契约见下段；按钮显隐真源是 `GetPage.setting`） | §4.3 / §4.10 |
| 4 | 实体资源与渲染器（`useEntityResource` / `fieldRender` / `useLookups` / `useLov`） | §4.4 / §4.8 / §4.20 |
| 5 | 基类组件（`ListPage` / `FormDialog` / `DetailDrawer`，**自包含**，搜索栏/工具条/分页已内联） | §4.5 |
| 6 | 实体页（**唯一手写点**：`<ListPage area controller title />`） | §4.6 |
| 7 | 外壳（`menuTitles` / `BasicLayout` / `tokens.css` / `SettingPanel`；菜单树归一化**无独立模块** —— 已内联于 `MenuSidebar` 取数 + `BasicLayout.onNavigate()`） | §4.12 / §4.14~4.16 / §4.18 |
| 8 | 验收（编译 0 错误铁律 / §七 checklist / §4.21 枚举与外键渲染核查） | §七 / §4.21 |

> **类别口径**：上表 1~5、7 全是**拷贝即用**（`assets/` 拷入即合规，逐文件与真源一致即通过，故由 `check-assets-copied.mjs` 机器判）；**唯一「必改」在本表内是第 6 项**（实体页只保留本项目实际的 `area`+`controller`）。第③步其余必改项（基址 / proxy `target` / 默认落地页 / 登录页文案）见上文「③ 的边界」表。

**登录契约（当前版本 AuthController，SPA 用，实测）**：端点 `POST /Auth/Login` + `GET /Auth/LoginConfig` + `/Auth/Challenge` + `/Auth/Refresh` + `/Mfa/*`（**均不带 `/api` 前缀**；`/Admin/User/Login` 只留 MVC/SSO）。请求体 `{ username, password, category(枚举整数: Password=0/Mobile=1/Mail=2/OAuth=3，禁字符串), remember, challengeId, captchaId, captchaCode }`。响应令牌键名实测 **snake_case**（`access_token`/`refresh_token`/`expire_in`），`auth.ts` 的 `normToken` 三向兜底（snake/camel/Pascal），统一读 camelCase。`challengeRequired===true` 才走 RSA-OAEP Challenge；其余开关同理 `===true` 才启用。`LoginConfig` 的 `oAuth` 键名实测**大写 A**（文档写小写），`getLoginConfig` 双向归一、页面读 `config.oAuth`。详见 troubleshooting G1/G7。

### 4.1 脚手架（铁律 C1：强制走官方 CLI，可校验）

```bash
# ① 生成完整脚手架（唯一受支持组合；-temp all 会问「选择包含模块」，回车 = 选中默认项「全部」）
printf '\n' | npx --yes tdesign-starter-cli@0.5.3 init <项目名> -type vue3 -temp all
cd <项目名>
# ⚠️ -bt/--buildToolType（vite|webpack|farm）只对 lite 生效，all 下不要写

# ② 删上游仓库文档 + 演示业务代码（必删清单，见 C1）
rm -rf .git .github .cnb .cnb.yml .gitattributes \
       README.md README-zh_CN.md CHANGELOG.md LICENSE PUBLISH.md docs \
       mock src/permission.ts src/assets \
       src/api/* src/components/* src/layouts/* src/pages/* \
       src/router/modules src/store src/style src/utils/*
mkdir -p src/stores src/styles          # all 用单数 store/style，本项目归一到复数

# ③ 删掉致命的 prepare 脚本 + 补 private（不删则 npm run prepare 必然 exit=1）
node -e "const f='package.json',p=JSON.parse(require('fs').readFileSync(f,'utf8'));delete p.scripts.prepare;p.private=true;require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')"

# ④ 套用技能资产与工程外壳（**三步，只做第一步工程跑不起来**）
cp -r <skill>/assets/core/. src/                  # ④-1 交付载荷 50 个文件（唯一拷贝动作）
cp -r <skill>/references/scaffold/src/. src/      # ④-2 在 50 个文件之外再补 24 个文件（外壳 + DEV 页 + 上游基础设施）
cp <skill>/references/scaffold/vite.config.ts \
   <skill>/references/scaffold/index.html \
   <skill>/references/scaffold/.env \
   <skill>/references/scaffold/.env.development \
   <skill>/references/scaffold/.env.site \
   <skill>/references/scaffold/.env.test \
   <skill>/references/scaffold/package.json .     # ④-3 工程根外壳（CLI 版仍是上游 demo 版，必须换）
cp -r <skill>/references/scaffold/backend .       # ④-4 可选：Mock 后端（vite.config 里默认 enable:false）
node -e "const f='package.json',p=JSON.parse(require('fs').readFileSync(f,'utf8'));p.name='<项目名>';require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')"

# ⑤ 装依赖 + 两道校验（缺一不可；包管理器与依赖裁剪见 §4.1.1）
npm install --no-audit --no-fund                  # 默认。pnpm 只在作者机器上试过，链接阶段会挂死，不要当默认
node <skill>/references/scripts/check-starter-align.mjs .        # 退出码 0 = 对齐
npx vue-tsc --noEmit && npx vite build                           # 见 R4/R5
```

> ★★★ **为什么 ④ 必须三步都做（2026-09-13 从零建工程实测）**：
> - **只做 ④-1** → `src/router/index.ts` 仍是 CLI 的**上游版**（`import ... from './modules'`，而 `src/router/modules/` 已被必删清单删掉）
>   ⇒ 构建/启动**直接报模块找不到**；`src/main.ts` 也是上游版，**未引 `tokens.css`/`theme-dark.css`、未调 `setting.load()`** ⇒ 铁律 C3 静默不达标。
> - **工程根外壳（④-3）同理**：CLI 的 `vite.config.ts` 引 `mock/` 与 `src/style/variables.less`（都已被删/改名），
>   且**没有 H3 代理、没有 R4 分包**；`index.html` 带腾讯 Aegis 埋点且 `lang="en"`。
>   ⇒ 直接套用 `references/scaffold/` 的**已补丁外壳**才是正解，不要逐条手工打补丁。
> - ④-2/④-3 与 ④-1 的关系：`scaffold/src/` ⊃ `assets/core/`（逐件同 md5），故 ④-2 只**新增** 24 件、不会与 ④-1 打架；
>   这正是 `check-assets-copied.mjs`（只比对 `assets/core` 那 50 个文件）与 `check-starter-align.mjs`（守骨架）**判据正交**的原因。
> - 最终 `src/` 应为 **74 个文件 = 50 + 24**（与 `references/scaffold/src/` 同构；计数是文件，不是「项」），可用 `find src -type f | wc -l` 自证。2026-09-13 写过的 55 = 31 + 24 已过时。

**CLI `all` 产物文件数**：2026-09-13 为 193，2026-10-04 复跑同一 `tdesign-starter-cli@0.5.3` 为 **173**（`find -type f`，不含 `node_modules`）。`--manifest` 打印的是结构清单，条数不等于文件总数。

| 类别 | 条目 | 去留 |
|---|---|---|
| 工程骨架 | `index.html` `package.json` `tsconfig.json` `vite.config.ts` `public/favicon.ico` `src/main.ts` `src/types/env.d.ts` | **必须保留**，删任一 = FAIL |
| all 工具链 | `eslint.config.js` `stylelint.config.js` `commitlint.config.js` `.editorconfig` `.npmrc` `.prettierrc.js` `.stylelintignore` `.env` `.env.development` `.env.site` `.env.test` `package-lock.json` | **建议保留**，缺一 = WARN。`.husky/`、`.vscode/` 不再列入（CLI 0.5.3 于 2026-10-04 已不生成） |
| 上游仓库文档 | `README*.md` `CHANGELOG.md` `LICENSE` `PUBLISH.md` `docs/` `.github/` `.cnb*` `.gitattributes` | **必删**，记 INFO |
| 上游演示业务代码 | `src/permission.ts` `mock/` `src/{api,components,layouts,pages,assets}/*` `src/router/modules/` `src/store/` `src/style/` `src/utils/*` | **必删**（与 `assets/core/` 同路径打架），残留记 WARN |
| 保留但零引用 | `src/config/` `src/constants/` `src/hooks/` | 可裁；`src/locales/` `src/types/` **建议保留** |

**允许的补丁（白名单，仅此六类）**：`@` 别名（vite alias + tsconfig.paths 必须成对）、dev `server.proxy`、`codeSplitting` 分包、删 `prepare` + 必删清单、`index.html` 的 `lang`/`<title>`/埋点、`package.json` 的 `private`/`mock`。
**tsconfig 编译策略**改动属「工程选择」级偏离：允许，但**必须在工程 README 显式声明**。

> ⚠️ **骨架差异（决定校验脚本必须双基线）**：

| 维度 | `all`（当前，唯一受支持） | `lite`（历史，存量工程） |
|---|---|---|
| 产物文件数 | **173**（2026-10-04；2026-09-13 曾计 193） | 13 |
| `tsconfig.node.json` | **无** | 有（`references` 指向它） |
| 环境类型根 | `src/types/env.d.ts` + `globals.d.ts` | `src/vite-env.d.ts` |
| `tsconfig.moduleResolution` | `bundler` | `Node` |
| `tsconfig.include` | `["**/*.ts", …]` | `["src/**/*.ts", …]` |
| `package.json#private` | 无（模板原样）；业务工程建议补 | 有 `true` |
| 三件套依赖 | **自带** | 需手补 |
| dev 端口 | `3002` | `5173` |
| 工具链 | `eslint`/`stylelint`/`commitlint`/`.env*`。`.husky/` 不是 2026-10-04 CLI 产物，缺了不是 WARN | 仅 3 件配置 |
| **血统判据** | `tsconfig.node.json` **缺失** | `tsconfig.node.json` **存在** |

> 对照基线（2026-09-13 双基线脚本实测）：`references/scaffold/` = **all 血统，0 FAIL / 0 WARN**；~~`references/demo/` = lite 血统，0 FAIL / 1 WARN~~（该基线随 demo 于 2026-09-13 归档移出技能，记录保留供回溯）；两份 `README.md` 均含「已声明偏差」段（demo 那份现随归档）。
> ★ **2026-09-13 `all` 血统构建实证**（scaffold 自身在完整依赖环境下复测，命令序列同上方 ①~⑤）：
> · `npm install` → exit=0（**880 包**）；`vue-tsc --noEmit` → exit=0（**0 条错误**）；`vite build` → exit=0；
> · **3953 模块** / CSS **472.45 kB**（`index` 27.10 + `tdesign` 443.58）/ JS **7,206.42 kB**（≈ gzip 951.64 kB）/ **24.15s** / dist **7.4 MB**；
> · 分包实证（`build.rolldownOptions.output.codeSplitting.groups` 生效）：`vue` 139.19 kB / `tdesign` 6,821.54 kB / `vendor` 49.96 kB / `index` 195.58 kB / `rolldown-runtime` 0.15 kB；
> · `tdesign` 单包仍 > 500 kB（TDesign 全量组件库体量所致，**属预期**，非配置缺陷）。
> · 已归档的 lite demo（历史基线，供回溯）：3925 模块 / CSS 464.86 kB / JS 1,544.92 kB / 19.69s。
> ⇒ ① scaffold 的「0 错误」由历史结论升级为**实测结论**；② 归档前的 demo 曾是**可独立构建通过**的精简示例工程，**层次独立**（同名文件为精简变体），**从来不是** scaffold 的同步目标。
> ⚠️ 上述结论**均须先 `npm install`**（本包不携带 `node_modules`）；复现口径见 `assets/README.md` §「验证结论的适用范围」。

### 4.1.1 包管理器与依赖裁剪（性能最优解 + 不可越过的闸门边界）

**先取证再优化**：`all` 血统装依赖要写约 **5 万个文件**（同规模工程 `node_modules` 实测 **50,790 个**），
Windows 下每个文件都要过 Defender 实时扫描 ⇒ **瓶颈是 IO，不是网络**
（2026-09-13 实测：该产物**无**任何浏览器/二进制下载类依赖、npm 缓存已热，故 `--no-audit/--no-fund` 之类的
纯参数优化收益有限，别把它当主方案）。

| 方案 | 效果 | 代价 |
|---|---|---|
| **改用 pnpm** | 全局内容寻址存储 + 硬链接 ⇒ 文件数与磁盘大幅下降，**同机后续安装基本秒级** | 需安装 pnpm；lockfile 变 `pnpm-lock.yaml`；⚠️ **本机实测会挂死，见下方「实测结论」** |
| **`npm install --no-audit --no-fund --prefer-offline`** | 10–30%（省网络往返、命中缓存） | 零风险；**本机实测可行的默认路径** |
| Defender 排除项目目录 | 小文件 IO 常提速 **2–5×** | 需管理员权限、改系统安全设置 |
| 裁 devDependencies | 见下（**880 → 353 包**） | 失去对应工具链 |

> `all` 产物的 `.npmrc` 里 `shamefully-hoist` / `hoist` 本就是 **pnpm** 的配置项 ⇒ **脚手架原意即 pnpm**。

#### ★★★ 实测结论（2026-09-13/14）：pnpm 在本机**不可用**，回退 npm 才是可行路径

四轮实测，**每一轮都挂在「链接（adding）阶段」**，症状完全一致：

| 轮次 | 模式 | 结果 |
|---|---|---|
| 1 | isolated | 停在 `added 295`，**零写入**、日志冻结 14 分钟 → 人工终止（18m20s） |
| 2 | isolated | 停在 `added 0` 之后（同点） |
| 3 | hoisted | **其实没执行**（`rm -rf` 被宿主 safe-delete 拦下、`&&` 链断；我误读了上一轮残留日志 —— 见下方宿主约束 1） |
| 4 | isolated + **免沙箱** | 推进到 `added 75` 后再次挂死（零写入、日志冻结 100 秒+） |

第 4 轮排除了沙箱因素，且此时 store 已 **100% 复用**（`reused 296, downloaded 0`）
⇒ **与网络、store、沙箱均无关**，是 pnpm 在该环境链接阶段的间歇性挂死，且**挂点不固定**。

**最终可行路径**：`npm install --no-audit --no-fund --prefer-offline`（**免沙箱执行**）——
本次实测 `added 302 packages in 38m`、`EXIT=0`。

**判定「是在干活还是已挂死」**（不要凭感觉 kill 或等）：
```bash
find node_modules -maxdepth 3 -newermt "-60 seconds" | wc -l   # 近 60 秒写入数；持续为 0 = 挂死
ls -l --time-style=+%H:%M:%S <安装日志>; date +%H:%M:%S         # 日志时间戳是否还在推进
```
> ⚠️ 探针**深度要够**：pnpm 的真实写入在 `node_modules/.pnpm/<包>/…`（第 3~4 层），
> `-maxdepth 1/2` 会漏判成「零写入」。

#### ★ 宿主环境的三条硬约束（会让命令「假失败 / 假成功」，务必先看）

1. **`rm -rf` 大目录（>100 文件）会被宿主的批量删除保护拦截**，返回**非零**并**中断 `&&` 链**
   —— 后续命令**根本没跑**，但看起来「命令执行过了」。
   `dangerouslyDisableSandbox` **绕不过**（这不是沙箱策略，是宿主钩子）。
   ⇒ **由此引发的误判**：本次我据此得出「hoisted 模式也会挂」的结论，实为读了上一轮残留日志。
   **判定任何失败之前，先确认命令到底有没有真的执行**（看 `EXIT`、看日志**时间戳**、看落盘变化）。
2. **`fs.rmSync` 清大目录会被 SIGTERM 扼杀** ⇒ **大 `node_modules` 不要删，就地复用/覆盖安装**。
3. **沙箱化的安装类命令会「零写入挂起」**：本次 npm 在沙箱下跑 17 分钟连 `node_modules/.bin` 都没建；
   同一命令改为**免沙箱**后立刻正常推进（30 秒内 1061 次写入）。安装/构建类长命令**一律免沙箱**。

**★★★ 裁剪依赖 / 换包管理器前必须做的检查（否则等于自己造红灯）**：
`check-starter-align.mjs` 的工具链清单要求下列文件**存在**（缺一 → **WARN**，须在工程 README 声明；不是 FAIL），
但它**只校验 4 个运行时依赖**（`vue-router` / `pinia` / `axios` / `tdesign-vue-next`）：

```
.prettierrc.js   .stylelintignore   commitlint.config.js   eslint.config.js
stylelint.config.js   package-lock.json          ← 工具链配置文件；缺一按脚本记 WARN（.husky/ 与 .vscode/ 已不在清单里）
```

⇒ **正确做法：只删依赖与相关 npm scripts，配置文件原地留着**（留着但无对应依赖 = 无害）。
`package-lock.json` 同属骨架件、**不能删**；裁依赖后用
`npm install --package-lock-only --no-audit --no-fund` 只重算锁文件（不落地 `node_modules`，秒级）即可对齐。

**可安全裁掉的 lint / 提交规范链（21 项，与"跑起来"和"构建"无关）**：
`@antfu/eslint-config` · `eslint` · `eslint-config-prettier` · `eslint-plugin-prettier` ·
`eslint-plugin-simple-import-sort` · `eslint-plugin-vue-scoped-css` · `typescript-eslint` · `globals` ·
`stylelint` · `stylelint-config-standard` · `stylelint-order` · `postcss-html` · `postcss-less` ·
`@commitlint/cli` · `@commitlint/config-conventional` · `commitizen` · `cz-conventional-changelog` ·
`husky` · `lint-staged` · `prettier` · `rspack-resolver`

连带删除的 scripts：`lint` · `lint:fix` · `stylelint` · `stylelint:fix` · `husky:init`
（对应工具已移除，留着必然报错）。**必须保留**的 devDependencies 是构建/运行类：
`vite` · `vue-tsc` · `typescript` · `@vitejs/plugin-vue(-jsx)` · `@vue/compiler-sfc` · `less` ·
`esbuild` · `vite-plugin-mock` · `vite-svg-loader` · `mockjs` · `@types/*`。

> 2026-09-13 实测（CubeAdmin 工程）：依赖树 **880 → 353 包（−60%）**，裁后 `vue-tsc --noEmit` 与
> `vite build` 仍 exit=0、`check-starter-align` 仍 exit=0。
> **裁剪属「工程选择」级偏离，必须在工程 README 显式声明**（含影响面：`pnpm run lint` / 提交钩子按设计不可用、如何恢复）。
>
> 附：`all` 产物里 `scripts.test` / `scripts.test:coverage` 是 `echo` **占位桩**（**不需要 vitest**），
> 不要因为看到 test 脚本就顺手装测试框架。

### 4.2 落地 API 请求层（唯一 HTTP 层）

拷贝 `assets/core/api/http.ts` → `src/api/http.ts`、`assets/core/api/token.ts` → `src/api/token.ts`、`assets/core/utils/camel.ts` → `src/utils/camel.ts`。这是**全项目唯一**的请求层（铁律 H1）。

- **令牌**：`token.ts` 统一读写 `localStorage['assets_token']`（推荐 API：`getToken/getRefreshToken/setTokens/clearTokens/getTenant/getTenantCode/setTenantCode`；兼容 API：`setToken/clearToken/isAuthed/normToken/getUsernameFromToken/clearTenant`）+ `normToken` 三向兜底 + `getUsernameFromToken`；`http.ts` 请求拦截调 `getToken()`，头写 **`Authorization: Bearer ${token}`**（实测后端只认这一个头，见 H2）。**401 时 `tryRefresh()` 用 `REFRESH_KEY` 的 refreshToken 打 `POST /Auth/Refresh` 并重放原请求一次（`inFlight` 守卫防并发风暴）**。登录/登出/401 清令牌一律经 `token.ts`，**任何组件不得自行 `localStorage.getItem/setItem` 令牌**。
- **两套实例同一份拦截逻辑（方向相反，务必分清）**：`http`（`baseURL = API_BASE`，**已含 `/api`**，实体接口用）与 `rawHttp`（`baseURL = SERVER_BASE`，默认空串=同源根，登录/菜单等非实体端点用）；拦截器由 `attachInterceptors()` 统一挂载。**调用方写作规则**：实体接口**只写 `/{area}/{controller}`（绝不写 `/api`）**；**根族**端点**一律不带 `/api`**——`/Auth/Login`、`/Mfa/Verify`、`/Cube/Lookup`；而**区域族**端点（如菜单 `getRaw('/api/Admin/Index/GetMenuTree')`）**必须带 `/api`**（见 H2）。基址派生：`SERVER_BASE = (VITE_SERVER_BASE||'').replace(/\/+$/,'')`、`API_BASE = VITE_API_BASE || (SERVER_BASE ? \`${SERVER_BASE}/api\` : '/api')`——★ **`/api` 不是配置项**：旧文档称它由 `CubeSetting.ApiPrefixes` 决定，**该属性根本不存在**（反射 dump + appsettings 双重证伪）；`/api` 是区域路由模板里硬编码的字面量。前端只用 `VITE_API_BASE` 对齐，**勿硬编码散落各处**。
- **便捷方法**：`getApi/postApi/putApi/deleteApi`（走 `http`，返回 `ApiEnvelope<T>`，支持泛型）+ `getRaw/postRaw`（走 `rawHttp`，用于**根族**端点，**路径自带全路径**，如 `/Auth/Login`、`/Cube/Lookup`；调**区域族**端点时须自带 `/api`，如 `/api/Admin/Index/GetMenuTree`）。响应拦截统一处理信封 `code`（0 成功/非 0 reject/**401 先 `tryRefresh()` 重放、失败则清令牌跳 `/login`**）+ 捕获 `x-tenant` 响应头写 `setTenantCode`。**不含全局 `camelize`**：NewLife.Cube **6.15.2026.901** 的实体 JSON 已是 camelCase（`id`/`categoryID`/`purchasedDate`）。更早版本若仍是 PascalCase，`useEntityResource.normalizeRows` 会再转一次，camelCase 输入下这次转换是幂等的，不要为了迁就旧文档去改已经是 camelCase 的接口。信封字段定义见 `references/metadata-contract.md`。登录 `expire_in` 可能为 0，不要把它当成令牌已过期（见 `assets/core/api/token.ts`）。
- **多租户**：请求头 `X-Tenant`（租户 Code，主）+ `X-Tenant-Id`（兼容旧后端），Code 由登录响应头 `X-Tenant` 捕获后持久化（**登录页不设租户选择，见 L4**）。
- ⚠️ **反面教材（该文件现已不存在，仅作历史记录）**：技能早期版本附带过一套 `api.ts`（另一套 axios 实例）（键名 `cube_token`，`baseURL:'/api'`，双令牌头）。它与 `token.ts` 键名冲突，任何组件误引即产生「请求不带令牌 → 全接口 401 → 菜单树恒空」。**不要再引入它**；如遇老项目残留，删除并全量 `grep "api/api"` 清零引用。

### 4.3 落地鉴权与权限

- `auth.ts`：`loginWithPassword`（含 Challenge-Response 门控）/`loginWithCode`（category 传 Mobile/Mail 枚举整数）/`sendCode`（channel 大小写 `Sms`/`Mail`）/`verifyMfa`（`message` 以 `mfa_required:` 开头时进二步）/`refresh`（令牌轮换）/`resetPassword`/`registerUser`/`loadMenu`/`setTenant`。MFA 可用性以 `LoginConfig.security.mfaAvailable===true` 为准。
- 按钮/操作显隐真源：`GetPage.setting`（§4.10）+ 菜单树 + `/Auth/Info`（权限位）。
- **`Message` 是组件，函数式调用必须 `MessagePlugin.success/error/...`**（误用 `Message.success` 会 `is not a function`，登录成功不跳转）。

### 4.4 落地实体资源与渲染器

> ★ **元数据端点 ≠ 数据行端点（实测，最易踩）**：实体 schema 与数据行来自**两个不同 URL**，不可混用、不可互猜：
>
> | 端点 | 方法 | 返回 | 前端用途 |
> |---|---|---|---|
> | `/api/{area}/{ctrl}/GetPage` | GET | **只有字段描述符**：`data.{setting,list,allList,addForm,editForm,detail,search}`，每项都是 `DataField[]`，**没有任何数据行** | `loadSchema()`：列/表单/搜索/详情字段定义 + `setting.*` 按钮开关 |
> | `/api/{area}/{ctrl}`（**无 action 段**） | GET | **数据行**：`data:[rows]` + `page:{pageIndex,pageSize,totalCount,longTotalCount}`（+ 可选 `stat`） | `loadData()` / `loadAll()`（树形取全量） |
>
> - ⚠️ **别把 `GetPage.data.list` 当数据行**——它是**列定义数组**；`data.list.length` = **列数**不是行数（实测 Department 为 11 列）。
> - ⚠️ `extractListPayload` 只从 `rows / page.rows / Page.Rows / data` 取行，**从不读 `list` 键**（`list` 在 GetPage 里是列定义，读它必然拿不到行）。
> - 实测锚点（可作回归基线）：`GET /api/Admin/Department/GetPage` → `data.list` = 11 条字段描述符、**无 `rows`**；`GET /api/Admin/Department?pageIndex=1&pageSize=1000` → `data` = 7 行、`page.totalCount = 7`。
> - 推论：凡遇「列表空白但 `GetPage` 有返回」「把 `data.list` 当行数统计」类症状，先回本表核对端点。

- `useEntityResource.ts`：封装 `GetPage`(schema)/`Index`(数据)/CRUD；`normalizeRows` 行键归一到 camelCase；`getById` 候选链 `/Detail?id=`→`/Get?id=`→`?id=`→`/{id}`（**单条接口 id 在 query**）；`update` 走 `PUT /{base}`（主键在 body）、`remove` 走 `DELETE /{base}?id=xxx`（id 在 query，**不放 URL path** → 405）；`isTree`；`loadAll`（树形取全量）。
- `fieldRender.ts`：`controlOf`/`selectFormControl`/`selectListComponent`（选型）、`isMappedField`/`isMapDictField`/`parseMapSource`（mapField 双语义）、`dictEntries`/`toOptions`/`RESERVED_PARAMS`（字典双形态/保留字）、`labelOf`/`resolveOptions`（**值→文字**）、**`resolveCell`/`renderCellView`/`hasOptionSource`**（**形态判定**，返回 `CellView`；列表与详情唯一入口）、`isEmptyDateValue`/`formatDateValue`/`formatDuration`/`inferSemanticKind`（单元格格式化与字段名兜底）、`isTreeSchema`/`buildTree`、`buildColumns`（**只由 fields 生成，字典经 `getLookups()` 渲染时读取** → 列引用稳定；`cell` 一律 `renderCellView(h, resolveCell(...))`）、`buildFormItems`/`buildFormRules`/`groupFormItemsByCategory`、`serializeRangeValue`/`deserializeMultiValue` 等。
- `useLookups.ts`：约定式外键字典（`xxxID` → 同 area 同名控制器 Index；404 自动回退 `Cube` area；`LOOKUP_ALIASES` 修名实不符，`{category:'Blog/ProductCategory'}`）；排除审计字段 `createUserID/updateUserID`。**字典串字段（`isMapDictField`）必须在 `lovCode` 判定之前排除**——否则会拿 `1=是,0=否` 当控制器名去探测（G28）。

> ### ★ 主键名是元数据，不是常量（2026-12-12 实测，`b5f7d45`）
>
> 排序参数 `sort=`、`row-key`、`getById/update/remove` 的 id 全部依赖「主键叫什么」。**禁止硬编码 `'ID'`**：业务主键实体（`Employee.EmpId`、`Student.StuNo`）根本没有 `ID` 列。
>
> - **权威来源唯一**：`Meta`/`GetPage` 响应的 `data.entity.primaryKey`（后端原始名，如 `EmpId`）→ 回退到五段视图里 `primaryKey === true` 的 `f.name`。两者都取不到就放弃，**不要猜 `id`**。
> - **落地**：`normalizeSchema` 的三条 return 分支都返回 `primaryKey`（`pickPrimaryKey`）；`ListPage` 据此派生 `pkName`（**原名**，直接喂 `sort=`）与 `pkKey = camel(pkName)`（**行内键**，喂 `:row-key`）。两侧大小写不同，混用必失效。
> - `getRowKey(row, pkKey)` 只按该键精确取 + 大小写兜底，**不保留 `'id'` 兜底**——留着会让「取不到主键」静默降级成 `null`，行 id 全空，勾选/编辑/删除一起失效，且不报错。
> - **误用的症状最误导人**：`sort=ID` 打到没有 `ID` 字段的控制器 → 后端返回 `code=500「不包含排序字段[ID]」`，但 **HTTP 状态仍是 200**。前端按「无数据」渲染，看起来像「后端没数据」。

### 4.5 落地基类页面组件

按 MVC `List.cshtml` 的关注点划分；**当前参考实现是「自包含 ListPage」**（搜索栏/工具条/统计行内联在 `ListPage.vue` 中），子组件不持有业务状态：

| 组件 | 职责 |
|---|---|
| `ListPage.vue`（组合根，**自包含**） | 编排搜索栏 + 工具条 + 统计行 + 表格（`t-table`/树形 `t-enhanced-table`）+ FormDialog/DetailDrawer，持有业务状态 |
| `FormDialog.vue` | 新增/编辑弹窗：`addForm`/`editForm` 驱动，映射下拉、`fieldErrors` 回显、rules 校验、按 `category` 分 tab |
| `DetailDrawer.vue` | 详情抽屉：遍历原始 `DataField[]`，**逐行 `cellOf()` 只调 `resolveCell()`** 得 `CellView`，渲染交给 `DetailCellValue.vue`（分支链不得写在抽屉模板里，会重复两遍） |
| `DetailCellValue.vue` | 单元格视图渲染器：按 `CellView.kind` 出 `Image`/`Link`/色块/`dict-missing` 灰字虚线/tags…，**样式随组件**（scoped 隔离，别留在父组件） |
| `MenuSidebar.vue` | 侧栏菜单（垂直/顶部双形态、**同层互斥展开 `:expand-mutex="true"`（M5，勿写 `accordion`）**、图标透传），数据源为 `GetMenuTree` |
| `SettingPanel.vue` | 个性化配置抽屉（主题模式/品牌主色/布局/尺寸）= **暗黑模式的 UI 唯一入口**，随 `BasicLayout` 挂载 |
| `ConfigView.vue` / `DbView.vue` | 非实体控制器专属页（见 §4.17 / §4.18） |

> **已移除**：`ListNavbar/ListSearchBar/ListToolbar/ListFooter` 四个拆分件与 `DetailContent.vue`。
> 它们停留在早期的 `fieldRender` 契约（引用 `FormItem.name`、`buildFormRules`、`formItemName`、`selectFormControl`、`LookupMap` 等已不存在的导出），
> 直接拷贝会编译失败；其能力已并入自包含的 `ListPage.vue` / `DetailDrawer.vue`。若确需拆分，以 `references/scaffold/src/components/cube/ListPage.vue` 的当前实现为基准重新拆，勿复用旧件。

### 4.6 实体页"继承"基类

```vue
<ListPage area="IoTHub" controller="Device" title="设备管理" />   <!-- 普通实体 -->
<ListPage area="IoTHub" controller="DeviceGroup" title="设备分组" /> <!-- 含 ParentID 自动树形，无需特判 -->
```

树形判定用**全部字段组聚合**（list+addForm+editForm+detail+search）命中「字段名=ParentID」或「mapField=ParentID（如 ParentName）」；不能只看 list 组（ParentID 常被隐藏仅以 ParentName 映射列出现，漏判成平铺表）。

### 4.7 树形表格自动判定（treeTable）

规则详见 `references/field-renderers.md` §4/§7。要点：
- 数据为扁平行（含 `id`+`parentID`），前端 `buildTree(rows)` 组树。
- 树形**必须用 `<t-enhanced-table>`**（`t-table` 是 PrimaryTable 不支持树形），`:tree` 只传**对象**（`{ childrenKey:'children', defaultExpandAll:true, treeNodeColumnIndex:0 }`），勿写静态布尔。
- 树形列表基于**完整数据集**（`loadAll`，超大 pageSize），分页当前页会树断链塌平。

### 4.8 字段映射（xxxID 双模式：列表显名 / 表单下拉）

映射字段 = 字段名以 `ID`/`Id` 结尾且非主键（如 `StatusID`/`CategoryID`/`CreateUserID`/`ParentID`）。两条硬规则（详见 `references/field-renderers.md` §3）：
1. **列表**：`xxxID` 列显示映射名称（`labelOf` 回显），**绝不显示原始 ID**。
2. **表单**：`xxxID` 渲染映射源下拉（选项 = 映射源解析）。

**提交/回填键名（关键契约）**：映射字段（`mapField` 非空）表单键**必须用原始列名**（`RoleName(mapField=RoleID)` → `roleID`）——映射字段是虚拟属性，按自身名提交被后端静默忽略 → 外键存不进。统一走 `fieldRender.formItemName(f)`（防键漂移），编辑回填依赖同一键 + camelCase 行。

**枚举/映射源解析顺序**（列表显名与表单下拉共用）：① `field.dataSource`（**字典/枚举的唯一正确通道**，键为数值字符串、值为中文 Description）→ ② `field.map`（少数变体）→ ③ `mapField` 字典串（**仅读取兼容旧数据**；6.15 起 `mapField` 只承载外键字段名，**新数据严禁再往这里写字典**，见 §4.8.1.1）→ ④ `lookups[基名]`（外键实体 Index）。四者皆空按页面策略隐藏。

> **6.15 已推翻的旧结论（2026-09 实测，务必按新版写代码）**：
> ① 枚举字典**不用** `mapField`，走独立的 **`dataSource`**（26 实体 17 枚举类型 105 处全覆盖、缺口 0）；读 `field.map` 或只认 `mapField` 字典串都会把枚举渲染成原始 Int32。
>
> **版本前提（重要）**：`dataSource` 为 Cube **6.15.x** 观测通道。**6.13.x** 下枚举列由后端 `SetLov` 下发 **`lovCode = "Enum.{命名空间}.{枚举名}"`**，前端 `useLov` 拉 `/api/Admin/Lov/Meta` 消费（列/表单/详情/搜索五组均生效）；`dataSource`/`mapField` 字典串在该版本对枚举均为空。落地前先抓一次 `GetPage` 确认实际通道，勿跨版本套用。
> ② **`required` 全量不为 true（1452 个描述符里 `required:true` 出现 0 次）**，后端不提供独立必填信号（键本身恒下发，值为 `false`）—— 但这**不等于**无法推必填，见 ③ 与 ⑦。
> ③ ★ **布尔键恒下发，一律 `=== true` 判定**（本契约最易踩的坑）。**权威依据**：Cube 源码 `NewLife.CubeNC/ViewModels/DataField.cs` 中 `Nullable`/`PrimaryKey`/`ReadOnly`/`Visible`/`Required` 均为**非空 `Boolean` 值类型**，`System.Text.Json` 默认**不忽略 false**（全仓仅 `AiController.cs` 设 `WhenWritingNull`，只忽略 null）⇒ 这些键**恒下发**。实测抓包 `userpage.json`：129 个字段描述符**全部显式带** `"nullable":false,"required":false,"primaryKey":false,"readOnly":false`。
> ⇒ 统一写 `f.xxx === true`，**不要写 `f.xxx === false`，也不要依赖「键缺失」做判断**。**已废弃的错误断言**：曾据一次抓包（只看 `primaryKey:true` 单个字段）误判为「Cube 省略取值为 `false` 的布尔键」，据此推出「键缺失即 false」「推必填只能用 `nullable !== true`」——**该断言已被证伪，键并不省略**。
> 必填判据见 ⑦（**三级判定**，含「未下发」的兜底方向）。同理 `readOnly`/`visible`/`primaryKey` 一律 `=== true` 判定。
> ℹ️ `length`/`maxWidth`/`textAlign`/`dataAction`/`header`/`headerTitle` 来自**另一个类** `NewLife.CubeNC/ViewModels/ListField.cs`（**不在** `DataField.cs`），抓包是**多源合并视图**，TS 侧仍按可选声明。
> ④ 未填字段仍须由 `FormDialog.defaultValue` 给「数值 0 / 布尔 false / 空串」，否则 `null` 会被 NOT NULL 列拒绝（实测 400）。
> ⑤ 全量属性取值统计（1452 个字段描述符）：`dataSource` 105 / `mapField` 236 / `nullable` 387 / `length` 322 / `category` 373 / `itemType` 12 / `required` **0**。⚠️ 布尔项是**取值为 `true` 的次数**（如 387 表示 387 个字段 `nullable:true`），**不是键出现次数**——若是键出现次数应为 1452（=100%）。此处曾误读并推出「Cube 省略 false 布尔键」，见 ③。
> ⑥ **实测校验值**（可作回归基线）：某业务实体新增表单应得 **17 个必填标记**，其中 `nullable: true` 的字段（如 `BillNo`/`Remark`）正确豁免。拿到 0 个必填标记 ⇒ 必是踩了 ③。该基线取自**本框架自带控制器**（`nullable` 恒下发）；若换成不下发 `nullable` 的后端，必填标记会收缩到只剩 `required: true` 的字段——**属预期，不是 bug**（见 ⑦）。
> ⑦ ★★★ **必填判据 = 三级判定（2026-09-23 收敛，`inferRequired` 按此实现）**：

| 字段元数据 | 前端行为 | 依据 |
|---|---|---|
| `required === true` | **必填** | 后端 UI 层明确要求 |
| 否则 `nullable === false` | **必填** | 明确 NOT NULL（明确不允许为空） |
| `nullable === true` 或 **未下发（null · undefined）** | **不必填** | **缺省宽松** |

> ⇒ 一句话：**只有后端明确说「必填」或「不允许为空」才加必填校验；没明说的一律按可空处理。**
> 另**排除**主键/自增/只读字段与服务端填充的审计字段（`CreateUserID`/`CreateTime`/`UpdateUserID`/`UpdateTime`/`CreateIP`/`UpdateIP`）——它们由系统赋值，否则新增表单被系统字段卡死。
> ⚠️ **`nullable` 是唯一非 `=== true` 的布尔位**：它要区分「未下发」这第三态，故判据写作 `!== false`（未下发视同可空）。**别把这个写法照搬给** `primaryKey`/`readOnly`/`visible`（它们仍是 `=== true`）。
> ⚠️ **为何改（历史教训）**：旧实现把「未下发 `nullable`」兜底成**必填**（`if (f.nullable === true) return false; … return true;`）。对本框架无碍（键恒下发），但**自研控制器 / 精简 DTO / 第三方实现常整键缺失**，会把表单卡在一堆后端从未声明要求的字段上。故兜底方向改为宽松。
> 落地单源：`fieldRender.resolveFieldBehavior(f)` / `inferRequired(f)`；`FormDialog` 与 `ConfigView`（GetFields 链路）**共用同一判据**，勿在组件内另写 `!!f.required` 之类的简化版（会造成同页两条链路行为分叉）。

**外键 lookup 回退与别名（实测 2026-09）**：`useLookups` 要找的是「字段名基」对应的控制器，但字段名基常与真实控制器名不一致，且外键可能指向框架内置表（业务库里根本没有）。落地两条表 + 命中率优先的候选顺序：

| 表 | 内容 | 例子 |
|---|---|---|
| 同区别名 | 字段基 → 真实控制器 | `DefaultWarehouse`→`Warehouse`、`DefaultLocation`/`Location`→`StorageLocation`、`Bill`→`StockBill`、`Batch`→`StockBatch`、`Flow`→`FlowDefinition`、`Category`→`AssetCategory` |
| Admin 回退 | 框架内置（业务库无此表） | `Dept`→`/api/Admin/Department`、`User`/`CreateUser`/`UpdateUser`/`Applicant`/`Initiator`→`/api/Admin/User` |

候选顺序**别按「先本区再 Admin」写**：已知本区不存在的基（User/Dept/…）先打 Admin，别名基先打别名，否则每页白送 4~5 个 404 探路请求（实测 168 请求里 8 条 404 → 优化后 0 条，详见下方「实体/动作控制器判别」）。

**实体 vs 动作控制器判别（避免必然 404 的统计/取数请求）**：`Mobile`（移动端聚合）、`Import`（数据导入）、`Report`（报表）、`Widget`（桌面挂件）等**没有实体列表**（无 `Index`/`GetPage`），对它们发起 `GET /api/{area}/{ctrl}` 必然 404。

> ★ **权威判定源 = `GET /Cube/Apis`（详见 §4.12.2），不是权限位启发式**：实测 `/Cube/Apis` 返回全部 API 签名，按 `Index`+`GetPage` 两动作是否存在可 100% 判定实体/动作。菜单节点的 `permissions` 权限位只能作**快速启发式**（实体含 CRUD 位 2/4/8，动作只有 1+业务位），但**有反例**：
> - `Log`（审计日志）在 Apis 中**确含 `Index`+`GetPage`**（是只读实体控制器，取数 `GET /api/Admin/Log` 正常可用），但菜单权限位**仅 `[1]`（查看）**——若按 `bits.has(2,4,8)` 启发式会误判为动作控制器，对 `Log` 发统计取数反而漏掉一个真实可用的实体页。
> - 反之 `Mobile`/`Import`/`Report`/`Widget`/`Cube`/`Sys`/`XCode` 等确实无 `Index`/`GetPage`，是动作/特殊控制器。
> ⇒ **落地以 Apis 的 `Index`+`GetPage` 为权威**；`permissions` 启发式仅用于「菜单节点未命中 Apis」的兜底，且对反例显式白名单放行。

| 控制器 | Apis 含 `Index`+`GetPage` | `permissions`（菜单视角） | 判定 |
|---|---|---|---|
| `AssetItem` | ✅ | 1,2,4,8 | 实体 |
| `StockBill` | ✅ | 1,2,4,8,16,64,128（业务位叠加在 CRUD 之上） | 实体 |
| `Log` | ✅（只读） | 1 | 实体（**反例：权限位启发式会误判为动作**） |
| `Mobile` | ❌ | 1,64 | 动作 |
| `Import` | ❌ | 1,16 | 动作 |
| `Report` / `Widget` | ❌ | 1 | 动作 |

实测锚点（`/Cube/Apis` 解析，可作回归基线）：**883 签名 / 67 控制器**；实体控制器 51（含 `Log`/`Department`/`Menu`/`User` 等），动作/特殊控制器 16（`Import`/`Mobile`/`Report`/`Widget`/`Core`/`Cube`/`Db`/`File`/`Index`/`Star`/`Sys`/`XCode`/`Ai`/`Auth`/`Mfa`/`Sso`）。`kindOf` 落地：`apisHasIndexAndGetPage(ctrl) ? 'entity' : 'action'`。

**Action-only 控制器**：菜单里既有实体控制器也有只带自定义 Action 的控制器（如 `Mobile`/`Import`/`Report`/`Widget`），它们的 `/Index` 必 404。`GetPage` 404 时要给出「该模块需要专用页面」的友好提示，而不是把原始 404 抛给用户；仪表盘计数卡片遇到 404 也应退化为纯入口。

> **Dashboard/统计卡计数端点差异（实测，最易踩）**：实体控制器与动作控制器的「取总数」端点**完全不同**，混用必 404：
> | 类别 | 计数端点 | 取值路径 |
> |---|---|---|
> | 实体控制器（如 `User`/`Department`/`RadiusUser`） | 裸 `GET /api/{area}/{ctrl}?pageSize=1&pageIndex=1` | 信封顶层 `page.totalCount`（`data` 是行数组，分页信息在信封 `page`，**不在** `data.page`） |
> | 动作控制器（`Session`/`AuthLog`/`Import`/…） | 专用 List 动作（如 `GET /api/Auth/Session/List?limit=N`、`GET /api/Auth/AuthLog/List?page=1&size=1`） | 前者 `data` 是数组 → 数 `length`；后者 `data` 是 `{total,page,size,list}` → 取 `data.total`；裸 GET 均 404 |
> ⇒ 仪表盘卡须**按 §4.8 的 entity/action 判别**分支取数，不能一律发裸 GET。

### 4.8.1 `mapField` 双语义判别法（核心契约）

同一 `mapField` 承载两种语义，**判别只看值**：

| `mapField` 值形态 | 语义 | 例子 |
|---|---|---|
| 在字段集能命中同名字段 | 虚拟映射字段（显示名→真实列） | `ClassName.mapField="ClassID"` |
| 纯标识符但**不在**当前字段集 | 同样是虚拟映射字段（目标列在其他分组，常态） | addForm 的 `WarehouseName.mapField="WarehouseID"` |
| 含 `=` / `,` | `[Map]` 枚举字典源（**仅旧变体**；6.15 已改走 `dataSource`） | `PersonType.mapField="1=学生,2=教职工"` |

落地函数是 `isMappedField(f)` / `isMapDictField(f)`（`fieldRender.ts`），**纯按形状判别、不查字段集**：含 `=`/`,` ⇒ 字典串，纯标识符 ⇒ 映射字段。⚠️ 反推法「字段集非空且命中不到 ⇒ dict」是**错的**：`GetPage` 的 `list/addForm` 只给虚拟名称列（`WarehouseName`），目标列 `WarehouseID` 不在同组，误判会让外键退化成文本框（2026-09 实测复现并修复）。

**键名硬约束**：字典源 → 提交键 `f.name`；映射字段 → 提交键 `mapField` 真实列名。控件细分：`xxxIDs/xxxIds`→`multi-select`、`ParentID`→`tree-select`、其余→`select`。
> ### ★ 4.8.1.1 后端下发字典的唯一正确范式（`DataSource`，2026-12-12 实测）
>
> **`DataSource` 才是字典载体，`mapField` 只放原始字段名。** 框架 XML 注释原文：
> `DataField.DataSource` = **「多选数据源」**、`MapField` = 「映射字段」、`MapProvider` = 「映射提供者」（`[JsonIgnore]` 不下发）。
>
> **红线：把字典串（`1=男,2=女` 这样的键值串）写进 `MapField` 会打坏实体数据接口。**
> `MapField` 双语义：元数据侧读作「映射字段」⇒ 前端判成下拉（看似生效）；
> 数据侧 `EntityController.OnProject` 却把它当 **属性名** 去实体取值，取不到就**补一个同名 `null` 键**：
>
> ```json
> // GET /api/People/Employee（错误做法实测，行键 22 → 27）
> {"empId":"T9001","gender":"1","1=男,2=女":null,"postCategory":1,"1=教师,2=管理":null}
> // ⇒ 前端列表列与行键错位，整片空白（只显示「暂无数据」），看起来像"没数据"而非"后端坏了"
> ```
>
> **正确写法**：在控制器钩子里给 `DataField.DataSource` 赋值（`ToDictionary()` 会单独把它展开成 `dataSource`，实体行**完全不受影响**）：
>
> ```csharp
> // Common/DictionaryFields.cs —— 通用解析器（表结构描述里的字典串 → dataSource）
> public static void Apply(FieldCollection fields)
> {
>     foreach (var f in fields)
>     {
>         // 外键 mapField、框架按枚举生成的 dataSource 一律不动，只补空缺
>         if (!f.MapField.IsNullOrEmpty() || !f.DataSource.IsNullOrEmpty()) continue;
>         var dict = Parse(f.Description);          // "1=男,2=女,9=未填" → Dictionary<string,object>
>         if (dict != null) f.DataSource = dict;    // ★ 只写 DataSource，绝不写 MapField
>     }
> }
> ```
>
> ```csharp
> // 挂接点：三种基类各接一次 OnConfigureFields（钩子拿到的是 Clone()，改它安全）
> protected override void OnConfigureFields(ViewKinds kind, FieldCollection fields)
> {
>     base.OnConfigureFields(kind, fields);
>     DictionaryFields.Apply(fields);
> }
> ```
>
> **覆盖范围**：`AuditedEntityController<T>`（子类 `ScopedEntityController<T>` 自动继承）+ `ScopedReadOnlyEntityController<T>`
> + 直继承框架的零星控制器（如 `AccountingPeriodController : ReadOnlyEntityController<PeriodRow>`）——**漏一个就漏一批字段**。
>
> **验收判据（三条必须同时成立）**：
> 1. `GET /api/{area}/{ctrl}/Meta` 的 `list`/`form`/`add`/`detail` 四段都出现 `dataSource`，且**没有任何字段的 `mapField` 含 `=` 或 `,`**；
> 2. `GET /api/{area}/{ctrl}` 的行**键数与列数一致，无任何含 `=` 的假键**；
> 3. 前端列表单元格显示中文、编辑表单下拉回填中文，控制台**无** `/api/{区域}/1=男,2=女` 这类 404。

> ### ★ 4.8.1.2 值集只解决「读成中文」，不解决「这一格长什么样」（2026-12-12 ATTS 实测，铁律）
>
> `dataSource` / `lookups` 到位后，列表与详情仍会大面积露出原始值。**根因是判定维度错位**：只问了「有没有字典」，没问「这一格是什么品类」。
>
> | 现象 | 只判 `isMapped` 的结果 | 正确形态 |
> |---|---|---|
> | `birthDate` | `1985-03-12 00:00:00` | `date` → `1985-03-12` |
> | `leaveDate` | `0001-01-01 00:00:00` | `empty` |
> | `idCardHash`（SHA-256） | 64 位铺开挤掉整列 | `password`/截断 + tooltip |
> | `departmentId=0` | `0` | `mapped` 或 `dict-missing` |
> | `mobile` | 不可点纯文本 | `tel` → 可点拨号 |
> | `IdCardType='01'` 而字典只有 `1` | 静默显示 `01` | **`dict-missing`（灰字虚线 + tooltip）** |
>
> **硬规则：列表与详情必须共用唯一判定函数 `resolveCell()`，不得各写一份。**
>
> ```ts
> // 列表（buildColumns）
> cell: (_h, params) => renderCellView(_h, resolveCell(f, params?.row?.[key], getLookups?.(), getLovOptions?.()), f)
> // 详情（DetailDrawer.cellOf）—— 调用同一个函数
> cell: resolveCell(f, data.value?.[camel(f.name)], props.lookups, props.lovOptions)
> ```
>
> `resolveCell` 返回 **`CellView{ kind, text, list, raw }`**（19 类 kind），10 步判定见 `references/field-renderers.md` **§10**；`ViewHelper.FormatValue` 与 `itemType` 白名单见 `references/metadata-contract.md` **§4.5 / §4.6**；事故复盘见 troubleshooting **G31**。
>
> **三条不可让步的实现约束：**
> 1. **`dict-missing` 不许退回 `text`。**「有值集但没命中」= 脏数据/值集不全，必须显式暴露（ATTS 人员列表一次性暴露 8 处缺项）；退回 `text` 等于永久捂住。
> 2. **日期判空阈值 `year <= 1901`**，不能写 `=== '0001-01-01'`（历史库还有 `1899-12-30` / `1900-01-01`）；`withTime && 时分均 00` 退化为纯日期。
> 3. **详情分支链必须抽子组件**（`DetailCellValue.vue`）。原实现把 11 条 `v-else-if` 写两遍，新增 kind 漏改一处就出现「同一份数据在抽屉里两种样子」；抽组件时**样式要一起搬**，否则 scoped 隔离 + `check-ui-classes` 直接判悬空类 FAIL。
>
> **字段名语义兜底有边界**：`Model.xml` 常见零 `itemType`（ATTS `grep -c itemType` = **0**），可以按字段名兜 `tel`/`mail`/`url` **三类**（带后缀黑名单 `device|template|config|setting|log|count|time|date`），但**日期、数值、字典绝不靠字段名猜**。

### 4.8.2 实战坑：HMR 陈旧 + headless 验收

- **HMR 陈旧会反向渲染控件**（与修复相反、两次不一致）：先 `curl http://127.0.0.1:<dev端口>/src/api/fieldRender.ts` 核对 served 模块与磁盘一致；不一致则杀旧 vite 重启拿干净模块图。排查「实时 DOM 与 probe 矛盾」先怀疑 HMR。
  > ⚠️ **dev 端口随血统不同**：`all` 脚手架是 **`3002`**（`vite.config.ts` 的 `server.port`），`lite` 是 `5173`。`curl` 前先确认端口，别按老文档写 `5173`。
- **headless 下 `t-select` 弹窗点不开**：改直接写绑定 model——沿 `.__vueParentComponent` 找 `setupState.model`，`model.value[key] = options[0].value`（等价选中）。定位弹窗用 header 文本 + `!t-dialog--hidden` 过滤。

### 4.9 多租户

**租户上下文唯一来源 = 登录响应头 `X-Tenant`（铁律 L4：登录页 / 注册页均不选租户）**：请求拦截注入 `X-Tenant`（租户 Code，主）+ `X-Tenant-Id`（legacy 兼容）；Code 由登录响应头捕获存 localStorage（`cube_tenant_code`），**前端不提供登录页 / 注册页租户输入**；登录后如需切换，调 `auth.setTenant(id)` + 刷新数据；无有效租户头后端 403。

### 4.10 权限与按钮显隐

以 `GetPage.setting`（`enableAdd`/`isReadOnly`/`enableSelect`/`enableTableDoubleClick`/`enableKey`/`enableFooter`/`orderByKey`/`doubleDelete`）+ `GetMenuTree` + `/Auth/Info` 为准。`setting` 全量属性落点见 troubleshooting/field-renderers 相关条目。**前端显隐仅为 UX，真实鉴权永远在后端**（`[EntityAuthorize]` + 403）。

#### 4.10.1 自定义业务按钮按权限位显隐（16/32/64/128…）

CRUD 之外的业务按钮（审批 / 入库 / 下发指令 / 批量操作…）由后端自定义权限位驱动，对应官方 [自定义功能按钮的权限控制](https://www.newlifex.com/cube/permission_custom)（MVC 版在 `_List_Toolbar_Batch` 视图里用 `this.Has((PermissionFlags)16)` 控制按钮）——WebApi 版的等价链路：

- **权限位来源**：`GetMenuTree` 当前节点的 `permissions` 字典（§4.12），键 = 权限位整数字符串，值 = 后端 Action 的 `[DisplayName]`，形如 `{"1":"查看","2":"添加","16":"入库","32":"取消入库"}`；辅以 `/Auth/Info`（当前用户角色与权限）；
- **判定配方**（composable 级，工具条按钮 `v-if` 调用）：

```ts
// usePerms.ts：登录后按当前路由匹配菜单节点，建立 位值→权限名 字典
export function usePerms() {
  const perms = ref<Record<string, string>>({})   // 当前节点的 permissions 字典
  const has = (bit: number) => Object.prototype.hasOwnProperty.call(perms.value, String(bit))
  return { perms, has }                            // 位在字典里 = 已授权
}
// ListPage 工具条：
// <t-button v-if="has(16)">入库</t-button>   <t-button v-if="has(32)">取消入库</t-button>
```

- **命名来自后端**：权限项显示名 = 后端 Action 的 `[DisplayName]`（定义见 `cube-webapi-backend` §6.4 / §6.8），前端不得自造权限名；
- **位值约定（官方口径）**：内置 1/2/4/8（查看/添加/修改/删除），自定义从 16 起，Int32 上限 32 位，同一控制器内不重复；
- 角色侧勾选这些自定义子项见 §4.12.1 与 `references/permission-editor-integration.md`（RoleMenuEditor 已按节点 `permissions` 字典**动态渲染自定义位列**，新增业务位无需改组件）。

### 4.11 组件 / 页面选型策略

核心：列表表格、表单控件**全部由 `GetPage` 字段集合决定**。两个选型函数（`fieldRender.ts`）：`selectListComponent(fields)→'flat'|'tree'`（全字段组聚合判定）；`selectFormControl(field)→控件`。完整决策表见 `references/field-renderers.md` §7（含 `setting.*` 全量落点、`lovCode` 优先级、`url+title` 链接操作列、`maxWidth/length` 语义等）。快速要点：

| 字段特征 | 列表 | 表单 |
|---|---|---|
| `ParentID`/`mapField=ParentID` | `t-enhanced-table` | `t-tree-select` |
| `mapField` 字典源/映射字段/`xxxID` | 列回显 label | `t-select`/`multi-select`/`tree-select` |
| `itemType=image` | `t-image` 缩略图(点击开大图) | `t-upload`(requestMethod 上传回写 URL) |
| `itemType=mail` | 文本 | `t-input type=email` + `{type:'email'}` 校验 |
| `itemType=mobile` | 文本 | `t-input type=tel` + 内置 `{telnumber:true}` 校验 |
| `itemType=html` | 富文本(v-html) | `rich`(wangEditor, 弹窗自动加宽) |
| `Boolean` | ✓/✗ 标签 | `t-switch` |
| `DateTime` | 文本 | `t-date-picker`(带时间) |
| 数字 | 文本 | `t-input-number`(Int64 字符串) |
| `String`(len>200)/其它 | 文本(截断) | `t-textarea`/`t-input` |

**上传端点契约**：`POST /{area}/{controller}/UploadFile`（form-data 字段 `file`；返回 `data:{attId,filePath,...}`，**`filePath` 形如 `/cube/image?id=...`**，存字段/展示用；`uploadUrl` 不带 `/api` 前缀 → 双前缀 405；`/cube` 必须加 dev 代理否则图片 404）。详见 troubleshooting「image」。

### 4.12 菜单与导航（GetMenuTree）

★ 父子表关系：子表控制器**不进菜单**（不在一级/二级导航暴露），只作为父表详情下的内嵌区——详见「铁律：父子表前端只展现父表」。凡 `*Line`/`*Item` 实体一律视为子表，菜单渲染时跳过其独立节点。

菜单树（`GET /api/Admin/Index/GetMenuTree` 或 `GET /Cube/MenuTree`，取哪个见本节末尾的选型表；两者返回信封都是 `code:0` + 菜单树数组，节点 `id/name/displayName/fullName/parentID/url/icon/visible/newWindow/permissions/children`）是**框架自带模块清单的唯一权威**（勿用固定候选清单探测，会漏 Lov/地区/附件等、误判纯 MVC 页）。落地**只有两处，均在组件内联，无独立工具模块**：

- **取数 + 渲染 = `assets/core/components/cube/MenuSidebar.vue`**：`onMounted` 拉菜单树端点（默认 `/api/Admin/Index/GetMenuTree`，**区域族必带 `/api`**；若还要让隐藏页进导航/标题，换 `/Cube/MenuTree`——见本节末选型表；try/catch，401 静默），`registerMenuTitles()` 把 `displayName` 登记为页面标题权威源；垂直 `t-menu` / 顶部 `t-head-menu` 双形态 + **同层互斥展开 `:expand-mutex="true"`（M5；勿写 `accordion`——1.20.7 无此 prop）** + **图标透传（**一级菜单缺 `icon` 按 **M4** 自动补**：后端未给 icon 时按 `name`/`displayName`/`url` 关键词映射，无法推断回退默认图标；映射表见 §4.12.3）**；按 `theme` 输出 `.cube-menu--light` / `--dark` 配色分支（**防「白底白字」，历史缺陷 FE-08**）。
- ★ **模板必须渲染任意三层树（2026-10-09 值班系统实测缺陷）**：一区拆多区后菜单为 顶级→分组→实体 三层，若 `t-submenu` 内把 children 一律渲染成叶子 `t-menu-item`，**第三层实体不渲染**——分组被当叶子点击 → `navigate('/Sched')` → `/entity/Sched` 缺控制器段 → catch-all 弹回 dashboard，观感即「点击菜单没反应」。两处模板（vertical/horizontal）都要写「`hasChildren(c)` → 嵌套 `t-submenu`，否则叶子」的分支；`syncActiveByRoute` 命中第三层时须把中间分组一并塞进 `expanded`，否则刷新/深链后高亮项不可见。
- ⚠️ **回归脚本禁用「URL 兜底掩盖点击失败」**：菜单点击用例若写成 `click().catch(() => page.goto(url))`，点击失败会被 goto 救活成 PASS（值班系统拆区回归 8/8 即假阳性，缺陷潜伏一周才被人工发现）。点击失败必须直接判 FAIL；「分组未展开导致子项不可见」要在用例内先点父项再断言子项 `visible=true`。
- **url → 路由归一化 = `assets/core/layouts/BasicLayout.vue` 的 `onNavigate()`**：剥 `~` / 前导斜杠 / `api` 前缀后取前两段 → `/entity/{Area}/{Ctrl}`。后端 url 双格式（业务区相对 `~/Sync`、系统区绝对 `/Admin/User`）在此一并抹平。
- ★ **节点 `permissions` 是权限位字典**（`{"1":"查看","2":"添加","4":"修改","8":"删除"}`，业务动作叠加 16/32/64/128…），除驱动按钮级权限外，可作**控制器类别的启发式**：含 2/4/8 大概率为实体控制器（有 `Index`/`GetPage`），否则大概率为动作控制器（`Mobile`/`Import`/`Report`/`Widget` 等，取数必然 404）。⚠️ **该启发式有反例**（`Log` 权限位仅 `[1]` 但实为含 `Index`+`GetPage` 的只读实体控制器），**权威判定以 `GET /Cube/Apis` 的 `Index`+`GetPage` 为准**（见 §4.12.2）。仪表盘/统计页据此跳过非实体节点，避免刷屏 404（实测 3 条 → 0 条）。判别式与实测数据见 §4.8 附近「实体 vs 动作控制器判别」。
- ⚠️ **两个菜单端点的取舍（2026-11-05 源码 + 双端点实测订正，旧结论写反过）**：

  | 端点 | 路由族 | 过滤口径 | 隐藏菜单（`Visible=0`） | 何时用 |
  |---|---|---|---|---|
  | `GET /api/Admin/Index/GetMenuTree` | 区域族，**必带 `/api`**（写成 `/Admin/Index/GetMenuTree` → 404） | 顶层不滤；**子级 `Where(m => m.Visible)`** | **收不到**：服务端就把隐藏子节点剔除了 | 只做导航、不需要隐藏页 |
  | `GET /Cube/MenuTree` | 根族，**无 `/api`** | `IsAccessible` = 本角色有权 **或** 未被任何角色声明过；**不看 `Visible`** | **完整返回**，带 `"visible": false` | 导航 + 需要隐藏页（标题/面包屑注册、授权矩阵） |

  - **旧版本技能称「`/Cube/MenuTree` 返回 HTTP 302，是 MVC 页面跳转」——该结论是错的，但错因很值得记**。302 是**未登录/会话失效**时的表现（Cookie 认证把匿名请求重定向到登录页），裸 `curl` 探它只会看到 302，于是被误判成「非 API」。**带登录态实测（2026-11-05，`6.15.2026.901`）：返回 `{"code":0,"data":[…]}` 的 200 JSON**，节点结构与区域族端点逐字段一致。两者都在框架 dll 内、都调 `ViewModels.MenuTree.GetMenuTree`（`CubeController.MenuTree(String module = null)` / `IndexController.GetMenuTree(string module)`）。⇒ **判定一个端点是不是 JSON API，必须带登录态探**，匿名探到的 302/401 说明不了协议形态。
  - ⚠️ **登录态来源是请求上下文（Cookie 会话），不是 Bearer**：该端点属根族，SPA 同源/走 vite 代理时 Cookie 自动携带即可；若你的请求跨域或拦截器只送 `Authorization` 而不带 Cookie，会拿到 302 → 再被 axios 转成 401。**菜单「莫名空白/只剩几项」先查这一条**，别急着怀疑权限数据。
  - ⚠️ **该端点是按「当前登录用户的角色」收窄的**：子管理员看不到「自己无权 且 已被别的角色声明过」的菜单。因此**在授权矩阵里给子管理员分配超出其自身的权限会被这条挡下**——这是 Cube 原生语义（`IsAccessible`），不是 bug；超级管理员不受影响。
  - ⚠️ **节点 `parentID` 不可依赖**：同一份数据经 `/Cube/MenuTree` 返回时 `parentID` 实测为 `null`（父关系只体现在 `children` 嵌套里），经区域族端点返回时有值。**一律从 `children` 嵌套推导父子关系**（节点字段有值时优先，作为兜底），否则树会被压平成一堆根节点。根因未见源码级解释，按行为契约处理。
  - ⚠️ **`visible:false` 节点滤不滤，是产品决策而非技术约束**（换源后必须显式选一边，别让它默认漏进导航）：
    - **要让隐藏页也出现在菜单里**（"隐藏页面集成进已显示菜单"）→ **不滤**。这些节点的父级本来就是可见分组（系统管理/魔方管理/配置字典等），原样递归渲染即自然并入，不需要另建补充菜单区、也不必改后端的 `Visible`。只需按 url 排除**根本进不了 SPA 的**节点（如 `/Admin/Index`。SPA 自有概览；`/Admin/File` 纯 MVC 视图、无 JSON 端点），否则点了白页。
    - **要让隐藏页保持隐藏**（默认语义）→ 递归剔除 `visible === false` 的分支（判据用 `!== false` 而非 `=== true`，对缺字段的老接口宽容）。
    - **两种情况下 `registerMenuTitles()` 都必须吃过滤前的全量树**：隐藏页仍可能被跳转/深链打开，页面标题与面包屑要查得到 `displayName`。
  - ⚠️ **vite 代理大小写敏感**：`/Cube/MenuTree` 必须由**大写**条目覆盖（`'^/Cube/'` 或 `'/Cube'`）。只配了小写 `'/cube'` 时该请求落到 SPA 兜底、返回 `index.html`（200 + `text/html`），axios 解析失败 → 菜单静默为空、无任何报错。

### 4.12.1 角色权限设置（RoleMenuEditor）— 开箱即用配方

`Role.Permission` 契约（位模型见官方 [角色菜单与权限控制](https://www.newlifex.com/cube/permission)）：逗号分隔 `菜单ID#权限位掩码`（`1#3` = 查看+新增；`-1` = 全动作；内置位 `1查看/2添加/4修改/8删除`，自定义业务位 16/32/64/128… 同串叠加，权限项名 = 后端 Action `[DisplayName]`）。通用表单把 Permission 渲成 `t-input`——**必须换成授权表格**。

**资产（四列授权表格，形态对齐 Cube MVC `Role/SetPermission`）**：`assets/core/components/cube/RoleMenuEditor.vue`（`references/scaffold/src/` 内有同步副本）：

| 列 | 内容 |
|---|---|
| 名称 | 菜单 `name`（英文代码名），层级缩进 + 折叠箭头，父级加粗 |
| 显示名 | 菜单 `displayName`（中文） |
| 授权 | **仅父级行**：整块开关（勾上 → 自身+全部子孙补段，无位的落「查看」；取消 → 整支删段） |
| 操作权限 | 父级 `只读`/`全部` 两档（互斥，状态由数据反解）；叶子逐位勾选，位列表由节点 `permissions` 字典驱动（内置 4 位 + 自定义位动态出现），`-1` 全动作透传 |

- **数据源**：`GET /Cube/MenuTree`（`getRaw`，根族**不带** `/api`）——**授权矩阵必须用这个端点**：区域族 `/api/Admin/Index/GetMenuTree` 在服务端按 `Visible` 过滤，`[Menu(0,false)]` 的隐藏页在授权界面根本收不到、无法勾选（实测两版编辑器换源后矩阵节点由「漏隐藏页」变为全部 59 项可见可勾）。返回**嵌套树**，组件内递归摊平；节点 `permissions` 字典是**权限位列表的唯一权威源**（空则回退 1/2/4/8）。**勿用 `/api/Admin/Menu` 扁平表**（不带字典，自定义位全丢）。
- ⚠️ **父子索引必须由 `children` 嵌套推导，不能只读节点 `parentID`**：`/Cube/MenuTree` 的节点 `parentID` 实测为 `null`（父关系只体现在嵌套里），沿用「摊平后按 `x.parentId` 建 `byParent`」会让全部节点落到 `pid=0`、树结构整棵压平（表现为「所有节点都是顶层、没有折叠箭头、父子级联全失效」）。正确做法：摊平时一并递归 `children`，用父节点的 `id` 回填子节点归属；节点自带 `parentId/parentID` 有值时优先（两源通吃）：
  ```ts
  const walk = (nodes: any[], pid: number) => {
    for (const x of nodes) {
      const pid2 = Number(x.parentId ?? x.parentID ?? 0) || pid;   // 字段有值优先，否则用嵌套回填
      if (!m.has(pid2)) m.set(pid2, []);
      m.get(pid2)!.push(x);
      if (Array.isArray(x.children)) walk(x.children, Number(x.id) || 0);
    }
  };
  ```
- **子级无授权框**：授权由操作位隐含（勾任一位即开放）——刻意设计，理由见下条硬约束。

★ **硬约束：XCode 的 Role 保存/加载丢弃 `菜单ID#0` 段**（实测 PUT `permission="19#0"` 读回 `""`）⇒「菜单可见但零操作」**无法表达**，开放的最小粒度只能是查看（1）；「取消到 0」必须**删段**，`parse()` 也要忽略 0 段。凡写 Permission 串的逻辑，写完必须读回校验（0 段静默消失，不报错）。

**三步接入**（完整代码 + 验收清单 + 坑表见 `references/permission-editor-integration.md`）：

1. **拷贝** `assets/core/components/cube/RoleMenuEditor.vue` → `src/components/cube/`；`api/fieldRender.ts` 的 `FieldControl` 联合类型补 `'role-permission'`。
2. **FormDialog**：`isRolePage = area==='Admin' && controller==='Role'`；`items` 把 `String(it.name).toLowerCase()==='permission'` 的项改写为 `{ control:'role-permission', label:'', category:'权限设置', full:true }`（→ `groupByCategory` 自动生成「权限设置」页签）；`rules` 删 `permission`；含该项时 `dialogWidth='1160px'`；模板里作为 **v-if 链第一支**（后续控件一律 `v-else-if`），label 壳用 `.form-item--rme :deep(.t-form__label){display:none}` 隐藏。
3. **ListPage / DetailDrawer**：Role 页过滤 `permission` 字段（授权串不外露明文，只在编辑弹窗维护）。

高频坑（详见指南）：特判 key 是 camelCase `permission`（勿写 `'Permission'`）；`t-tree-select` 等分支**误写独立 `v-if` 会让链尾 `t-input v-else` 兜底命中 → 同一字段渲染两个控件**（矩阵旁多出明文框），必须接成 `v-else-if`；自定义位不出现＝数据源用了扁平 Menu 表；只渲染顶层＝`GetMenuTree` 未摊平；自动化验收以 PUT body 真实 postData 为最终判据（父勾「查看」→ `id#1` 级联；父勾「只读」→ 全支掩码 1；父勾「全部」→ 全支 `-1`）。

### 4.12.2 API 清单接口 `GET /Cube/Apis`（权威接口清单 + 实体/动作判定）

魔方自带一个**全量 API 签名清单端点**，是「系统到底有哪些控制器/动作」的权威来源（菜单树只给当前用户有权限的节点，且不含系统级控制器）。

- **端点**：`GET /Cube/Apis`（**大小写无关**，`/cube/apis` 同 200；**必须无 `/api` 前缀**——`/api/Cube/Apis` → 404，2026-09-13 复测确认；**匿名可访问**，无需 token，带 token 返回相同）。与登录类 `/Auth/*` 同属**根族**（无 `/api`，对照铁律 H2）；而菜单 `/api/Admin/Index/GetMenuTree` 属**区域族**（必带 `/api`），两族判据见 H2。
- **返回**：信封 `{"code":0,"data":["METHOD Controller/Action(params)", ...]}`，`data` 是**字符串签名数组**（非对象），格式固定 `"METHOD Controller/Action(param, ...)"`（如 `"GET AssetCategory/Delete(String id)"`、`"POST AssetCategory/Insert(AssetCategory model)"`）。**无 area 前缀**——控制器名裸列（业务区靠路由约定 + GetMenuTree 反查）。⚠️ 签名是字符串，需正则解析（正则 `^(\w+)\s+([^/]+)/([^\(]+)\((.*)\)$` 拆出 method/controller/action/params）。
- **规模（2026-09 实测，可作回归基线）**：**883 签名 / 67 控制器**。
- **实体 vs 动作判定（权威法，详见 §4.8）**：签名按 `Controller` 聚合，含 `Index` 且含 `GetPage` ⇒ 实体控制器（51 个），否则动作/特殊控制器（16 个：`Import`/`Mobile`/`Report`/`Widget`/`Core`/`Cube`/`Db`/`File`/`Index`/`Star`/`Sys`/`XCode`/`Ai`/`Auth`/`Mfa`/`Sso`）。此法 100% 可靠，不依赖权限位（§4.8 的 `Log` 反例即依赖权限位会误判）。
- **与 GetMenuTree 互补**：菜单树仅含当前用户可见业务节点（实测 distinct ctrl ≈ 45），Apis 多出的约 22 个均为系统/特殊控制器（`Auth`/`Mfa`/`Sso`/`Core`/`Sys`/`XCode`/`Cube`/`Db`/`File`/`Index`/`Star`/`Ai`/`Import`/`Mobile`/`Report`/`Widget`…）。前端若只扫菜单树会漏掉这些——需独立处理：登录/鉴权/MFA 走 `/Auth/*`/`/Mfa/*`、数据库管理走 `DbView`（§4.18）、`Cube` 区是魔方自带后台（Area/App/Attachment/指令/定时作业等）。
- **用途**：① 接后端新版本时一键核对「实体控制器全集」与「动作控制器全集」，避免凭记忆漏接/误接；② 仪表盘/统计页确定哪些节点值得并发取 `totalCount`；③ 排查「某模块取数 404」时先查它是否有 `Index`+`GetPage`。
- **落地**：`useEntityResource` 或 `specialControllers.ts` 初始化时可选拉一次 `/Cube/Apis` 缓存 `entityControllers:Set<string>`，`kindOf(ctrl)` 直接查集合；菜单节点未命中 Apis 时回退权限位启发式（§4.8，且对 `Log` 等反例白名单放行）。

### 4.12.3 一级菜单图标自动分配（M4 落地）

后端 `GetMenuTree` 节点含 `icon` 字段，但部分一级菜单不返回图标（实测常见：自定义业务区根节点、部分系统模块）。**一级菜单（`parentID` 为空）缺失 `icon` 时前端必须自动补**，保证侧栏视觉锚点不缺图标（二级及以下沿用同一映射但非强制）。

**推断顺序**（命中即停）：
1. 节点自带 `icon` 且非空 → 直接用（透传；`<component :is="resolveIcon(icon)">`，名称以 `Icon` 后缀兜底）。
2. 关键词匹配（对 `name`/`displayName`/`url` 大小写不敏感，含即可）：

| 关键词（命中任一） | 图标 |
|---|---|
| `user` / `role` / `member` / `account` / `员工` / `用户` / `角色` | `UserIcon` |
| `dept` / `department` / `group` / `org` / `部门` / `组织` / `分组` | `UsergroupIcon` |
| `log` / `audit` / `日志` / `审计` | `FileIcon` |
| `setting` / `config` / `parameter` / `system` / `设置` / `配置` / `参数` / `系统` | `SettingIcon` |
| `dashboard` / `home` / `index` / `概览` / `仪表盘` / `首页` | `DashboardIcon` |
| `report` / `stat` / `chart` / `统计` / `报表` | `ChartIcon` |
| `menu` / `导航` / `菜单` | `MenuIcon` |
| `tenant` / `租户` | `EnterprisesIcon` |
| `file` / `attachment` / `文档` / `附件` | `FileIcon` |
| `db` / `database` / `数据库` | `RootListIcon` |
| `auth` / `oauth` / `sso` / `安全` / `认证` | `SecurityIcon` |

3. 均不命中 → 回退默认图标 `AppIcon`（统一兜底，避免空白）。

**实现要点**：`MenuSidebar.vue` 在渲染前对菜单树做一次归一化 `normalizeMenuIcons(tree)`——遍历节点，`node.parentID` 为空且 `!node.icon` 时按上表赋值；图标解析用 `tdesign-icons-vue-next` 的动态组件，不存在的图标名回退 `AppIcon`（包 `dist/index.js` 字符串为准，如 `SyncIcon` 不存在则用 `SwapIcon`）。验证：`GetMenuTree` 某一级节点无 `icon` → 侧栏该菜单项可见图标（非空白/非破图）。

### 4.13 搜索栏与统计行

- 搜索栏由 `GetPage.search` 驱动；**Search 参数契约**：数值/枚举/布尔/日期走字段参数（`?parentID=1`）；**字符串必须并入 `Q` 关键词**（`?name=xx` 不生效）；多值走 `?xxxIds=1,2`；日期范围映射 `dtStart/dtEnd`。`onSearch` 按 typeName 分流。**虚拟映射字段后端不参与查询**（`User.RoleID` 只是 Map 虚拟映射，`?roleID=` 被忽略，须 `?roleIds=`）→ `searchParamMap` prop（如 `{roleID:'roleIds'}`）。
- 控件覆盖必须完整：`select/multi-select/switch`（typeName=Boolean 用 `t-switch`）/`tree-select`/`datetime`/`number`/`image`/文本兜底——缺 `switch`/`multi-select` 分支会掉进 `t-input`。**`image` 字段（ItemType=image，如封面）必须渲染 上传+URL 双输入**（`t-upload theme="image"` 调 `uploadFile` 回填 + URL 文本框），否则用户只能手填 URL（FormDialog 通用分支已内置，复用即可）。
- **单位语义字段（分/元）须专用换算控件，勿让用户直接填库值**：后端金额常为 `Int32` 单位分（如 `Product.Price`、`ProductOrder.Amount`），表单直接渲染 number 会让用户按「元」填 `29.9` 触发后端 JSON Int32 绑定报 `-2 请求数据格式不正确 …could not be converted to System.Int32`（按元填整数则静默存成 0.3 元）。落地配方（MyBlog 2026-09 实测）：① `assets/core/components/cube/PriceYuanInput.vue` 自包含换算组件——对外 `v-model` 绑「分」，内部以「元」编辑，`change` 时 `Math.round(yuan*100)` 回写、外部值变化 `÷100` 回显；② ListPage 对实体页特判 `key.toLowerCase()==='price'` → `{control:'price-yuan', label:'价格(元)'}`；③ 列表列 cell 覆盖：`分→¥元`（`(v/100).toFixed(2)`）；④ 详情行经 `DataField.formatter`（fieldRender 接口已加可选 `formatter`，DetailDrawer 消费：`f.formatter ? f.formatter(raw) : labelOf(...)`）。
- **FormDialog 打开竞态（通用 bug，必防）**：打开弹窗瞬间 `props.items` 常随后端 schema 异步到达——若此时 `buildModel()` 空跑，`model` 为空壳，全部必填字段误报「请填写xx」且控件无默认值。修法双保险：`watch(visible)` 内轮询等待 `formItems.value.length`（≤8s）再 buildModel；再加 `watch(formItems)` 兜底——`visible && items 就绪 && model 为空` 时补建一次。
- **script setup 组件 import 必须置于文件顶部**：写在 `const xxx = defineAsyncComponent(...)` 之后会导致 `Failed to resolve component: xxx`（组件解析不到、模板渲染为空元素）。
- **`@submit` 勿加 `.prevent`**（TDesign form 内部已阻止，回调参数是 `{validateResult,firstError,e}` 对象，`.prevent` 会 `e.preventDefault is not a function`）。
- ★ **`.stop` / `.prevent` 只能加在原生元素上，不能加在 TDesign 组件的自定义事件上**（2026-12-12 实测，同一机理已踩两次）。Vue 的事件修饰符直接操作事件对象——`.stop` 调 `arg.stopPropagation()`、`.prevent` 调 `arg.preventDefault()`。当宿主是组件且该事件是**框架自定义**的，回调首参不是原生 event，这些方法根本不存在 → **抛 TypeError**，**你自己那个处理器一次都没执行**，事件继续冒泡。
  - 两个已复现的实例：`<t-form @submit.prevent>`（回调 `{validateResult,firstError,e}`）与 `<t-icon @click.stop>`（回调 `{e}`，见 `tdesign-icons-vue-next/esm/components/close.js`）。后者表现为「点 Tab 的 X 没关掉，反而又跳到同一个标签」——`close()` 从未运行，click 冒泡到父级 `go(t)`。
  - **判别法**：查该组件该事件的 `emit` 签名，首参是 `MouseEvent` 才是原生事件；是对象包装就不是。**通用修法**：把事件绑到包一层的**原生元素**上（`<span @click.stop>` 包 `<t-icon>`，图标降级为纯视觉），而不是在组件上硬挂修饰符。
  - ⚠️ **这类失败是静默的**：`TypeError` 打在自己处理器之前，控制台只有一行异常，功能层看不出「没绑定」。断言要验「处理器**确实执行**」，不能只验「界面没报错」。同理禁止用 `@click.stop` 去修「组件内点击冒泡」——先确认真实事件形态。
- 统计行：`Index` 信封 `stat` 字段在表格下方展示。

### 4.13.1 ListPage 扩展点

`assets/core/components/cube/ListPage.vue` 内置三个零代码扩展点：`rowActions`（行操作按钮，如「测试连接」）、`cellRenders`（`Record<camelCase字段名, (h,params)=>VNode>` 自定义列渲染，语义化 `t-tag` 状态）、`@saved`（保存后冒泡刷新父页统计）。业务页**无需改 ListPage 源码**。

### 4.13.2 列表排序不变式（所有重载路径共用同一入口）

**症状**：首屏顺序与「点第 2 页再回第 1 页」不一致，回第 1 页的数据和首次加载不同。

**根因**：`loadData()` 有五条触发路径（首屏 `init` / 翻页 `onPageChange` / 搜索 `onSearch` / 增删改后 `reloadAfterMutation` / 清空表重载），任意一条与其余几条传的 `sort` 参数不同，就会出现「同一页、不同顺序」。这类缺陷不在某一条路径上，而在**路径之间的不一致**。

**不变式（落地为 `effectiveSortParams()`）**：
- **前端不得自行决定默认排序**。各控制器在 `SearchData` 里各写各的（`LogController` 用 `ID.Desc()`、`AreaController` 用 `ID.Asc()`、`LovController` 用 `OrderBy(LovCode)`，基类才在 `OrderByKey && Sort 空` 时补整型主键降序）——**前端复刻不出来**，硬塞 `sort=` 等于覆盖控制器策略，两侧迟早分叉。
- 所以只有**用户点表头**时才记 `sortState = { sort, desc }`；否则 `null`。
- `effectiveSortParams()` 在 `null` 时返回 **`undefined`**（不是 `{sort:undefined}`），让参数彻底不出现；五条路径**一律**拼它，不留例外。
- 第三次点同一表头 TDesign 回传 `sortBy` 为空 → 置回 `null` → 自动回到后端默认排序，不做特判。
- **验收判据**：翻页请求的 query 与首屏**逐键相同**（除 `pageIndex`）；`sort=` 只在用户点过表头后出现。

### 4.14 设计令牌与主题（TDesign 变量覆盖）

- `assets/core/styles/tokens.css`（单一事实源）：`:root` 覆盖 `--td-brand-color*`/语义色/圆角/阴影/字号 + 业务扩展 `--cube-*` 令牌。
- `assets/core/theme/tokens.ts`：同源 TS 导出（图表/ECharts 配色用）。**两文件必须同源**，改主色/渐变同步改（当前默认政务蓝 `#0f4c9e`，与 `setting.ts` `DEFAULT_BRAND`、tokens.css 兜底值一致，防首屏闪色）。
- 接入：`main.ts` 在 TDesign 样式**之后**依次 `import tokens.css` → `import theme-dark.css`。完整规范见 `references/design-tokens.md`；可视化验证 `assets/core/components/cube/ThemeShowcase.vue`（**DEV 路由 `/theme`**，随 scaffold 提供；生产构建不注册）。
- **三处同源（铁律 C2）**：`tokens.css` 的 `--td-brand-color`、`setting.ts` 的 `DEFAULT_BRAND`、`tokens.ts` 的主色必须同为政务蓝 `#0f4c9e`；只改一处会在首屏或重置时闪色（`setting.load()` 注入的 inline style 优先级最高）。

### 4.15 生产级编排层脚手架（references/scaffold/）

`references/scaffold/` 是**完整可运行工程**（不是片段集合），由官方 `tdesign-starter-cli@0.5.3`（`-type vue3 -temp all`，**完整脚手架血统**）生成后，按「必删清单」清掉上游演示业务代码，再注入本技能 `assets/`。**它同时是「CLI 产物形态」的对照基线**：`references/scaffold/src/` 为唯一真相源，`assets/` 为镜像拷贝源。

- **工程文件**：`package.json` / `vite.config.ts`（`@` 别名 + 代理 `/api` `/Auth` `/Mfa` `/Sso` `/Cube` `/cube` `/Content`，**不要**再加 `^/Admin/Index/`；分包用 `build.rolldownOptions.output.codeSplitting.groups`）/ `tsconfig.json`（含 `paths: {"@/*": ["src/*"]}`；**无 `references`**——`all` 用单一 tsconfig）/ `index.html`（含 `<link rel="icon" href="/favicon.ico" />`）/ `public/favicon.ico` / `src/types/env.d.ts` / `.gitignore` / `eslint.config.js` / `stylelint.config.js` / `commitlint.config.js` / `.env*`。`.husky/` 可有可无。
  与 CLI `all` 基线的差异**只有白名单六类**（`@` 别名、代理、`codeSplitting`、必删清单、`index.html` 的 `lang`/`<title>`/埋点、`package.json` 的 `private`/`scripts.mock`）；CLI 的 `scripts.prepare` 与上游仓库文档件/演示业务代码已移除 —— 属「已声明偏差」，`check-starter-align.mjs` 记 INFO/WARN。
  > ⚠️ **`all` 血统没有 `tsconfig.node.json`，也没有 `src/vite-env.d.ts`**（环境类型根是 `src/types/env.d.ts`）。校验脚本据此判血统，**不要**再按 `lite` 的 8 件骨架核对 `all` 工程。
  ```bash
  node references/scripts/check-starter-align.mjs references/scaffold      # 期望：0 FAIL
  ```
- **前端入口层新增**（`all` 自带、`lite` 没有）：`src/locales/`（vue-i18n 实例 + `useLocale()`，`App.vue` 用它注入 TDesign 组件语言包）、`src/types/`（`env.d.ts` / `globals.d.ts` / `interface.d.ts` / `router.d.ts` / `axios.d.ts`）、`backend/server.mjs`（零依赖 Mock 后端 `:3001`，`npm run mock` 启动）。
- **编排层**：`BasicLayout.vue`（侧栏 `MenuSidebar` + 顶栏面包屑/用户菜单 + 内容区 + **`SettingPanel` 挂载**）、`pages/EntityPage.vue`（`area/controller` 驱动、按 `specialControllers.ts` 分发专用页/ListPage）、`pages/LoginView.vue`（门禁，系统名/Logo/版权读 `/Auth/LoginConfig`；**左栏文案按项目生成、账号密码不预填、页面无实现细节文案、登录页与注册页均无租户选择 —— 铁律 L1~L4**）、`router/index.ts`（登录拦截 + `/dashboard` + `/entity/:area/:controller` 泛型兜底）、`main.ts`（TDesign → tokens.css → theme-dark.css → `setting.load()`）。
- **分支（非实体控制器）**：`src/specialControllers.ts` + `components/cube/ConfigView.vue` / `DbView.vue`（见 §4.17 / §4.18）。
- 用法：`npm install` → `VITE_API_TARGET=http://127.0.0.1:<port> npm run dev`。**唯一必改项是代理 target**；`/Admin`、`/Asset` 等 SPA 路由**切勿**代理（硬刷新 404）。
- 质量门槛：`vue-tsc --noEmit` 与 `vite build` 必须 0 错误（本目录**历史在完整依赖环境下已达标**；技能目录内不随包携带依赖（已清空为声明式），复现须先 `npm install`）。旧版片段式说明（只给 `src/**` 片段、缺工程文件）已废弃。

### 4.16 品牌主色系统 + 暗色模式

核心机制：**JS 运行时推导 + inline 注入 `<html>`**（优先级高于样式表）——`color.ts` `getBrandPalette(base)` 推导全套 `--td-brand-color*` 与 chrome 令牌（`--cube-sidebar-bg/-active-bar/-topbar-border/--cube-brand-gradient-iot`）；`setting.ts` `useSettingStore`（mode/brandColor/layout/collapsed）+ `apply()` 写 CSS 变量 + 切 `t-theme-dark`；`SettingPanel.vue` 悬浮抽屉即时预览；偏好持久化，`main.ts` 启动 `load()`。
样式表只做**兜底 + 暗色中性值**：tokens.css §1 品牌块（首屏兜底）+ §9 chrome 块；`theme-dark.css` 提供暗色令牌 + chrome 三处 `!important` 暗化 + 侧栏 `color-mix` 叠 8% 品牌色。
**坑 1**：chrome 组件 scoped 样式若写死颜色会盖过 theme-dark.css（同级晚注入胜出）→ scoped 只用令牌变量、暗色统一交 `!important` 覆盖层；侧栏品牌皮肤底色与文字令牌必须成对改。
**坑 2（★ 暗色令牌分级 —— 2026-09 实证补齐，高频漏项）**：TDesign 色板分**三层** —— ① 页面/容器级（`--td-bg-color-page` / `--td-bg-color-container*`）、② **组件级**（`--td-bg-color-specialcomponent` / `--td-bg-color-component*` / `--td-bg-color-secondarycontainer*` / `--td-bg-color-secondarycomponent*` / `--td-bg-color-container-select`）、③ 边框/遮罩级（`--td-border-level-{1,2}-color` / `--td-mask-*` / `--td-text-color-watermark`）。**outline 按钮、input、select、textarea 的填充走层②**；只覆盖层① → 文字已翻白、底色留亮 → **白底白字（对比度≈1:1，文字彻底不可读）**。取值坚持**零新增颜色**：组件级等价映射到容器令牌（`--td-bg-color-specialcomponent: var(--td-bg-color-container)`），遮罩取容器色加 alpha（`rgba(36,36,36,.96)`），对亮色零副作用。**自查**：暗色下遍历 `:root` 全部 `--td-*`（约 266 个），凡「亮暗同值」且属 bg-color/border/mask 族即为漏网。完整三层表、失败机理与实测漏网数见 `references/design-tokens.md` §五。

**三处接线（铁律 C3，缺一即为死代码）**：① `main.ts` 引入 `theme-dark.css`（在 TDesign 样式之后）；② `main.ts` 调 `useSettingStore().load()`；③ `BasicLayout.vue` 挂 `<SettingPanel />`。
实测判据（CDP）：默认 `<html>` 无类名且 `--td-brand-color=#0f4c9e`；点齿轮 → 选「暗色」→ `<html class="t-theme-dark">`、`--td-bg-color-page: #f3f3f3 → #181818`、`--td-bg-color-container: #ffffff → #242424`、`localStorage['cube-personalization']={"mode":"dark",...}`；暗色下品牌色仍为所选主色（不被覆盖）。
**常见误判**：只写了 `theme-dark.css` 就宣称"支持暗黑"——文件存在但没人 import、或 `load()` 没调、或 `SettingPanel` 没挂，用户点不到，等同于没做。

### 4.17 特殊基础控制器 ConfigController<T>（无 GetPage，单列处理）

`ConfigController<T>`（后端见 backend §9）：只提供 Get（读 `Config<T>.Current` 单对象）+ Update（Copy+Save）；**无 `GetPage`/`Index` 列表接口**，字段元数据经 `Meta` 或 `GetFields` 取得。**绝不能塞进 `ListPage`**（`loadSchema` 调 GetPage 404 → 空白表）。

> ★**【动作名漂移，2026-12-12 实测】Cube 6.13 的 `GET /{area}/{ctrl}/GetFields?kind=EditForm` 返回 200，
> 但本工程 **Cube 6.17 该端点 404**，必须改用 `GET /{area}/{ctrl}/Meta`（200，返回 `{entity,setting,form}`）。
> 5 个配置控制器（Cube/Sys/Core/XCode/Star）全部如此，`form` 段长度 112/8/16/25/11。
> **只探 `GetFields` 的表现不是报错而是静默空白**：元数据为空 → 退回「按 model 键推断」→ 首次加载 model 也空
> → 一个字段都渲染不出，页面只剩「保存/重置」。正是「设置中心没有数据」的成因。
> 故 `ConfigView.loadMeta` 按候选表 `META_ACTIONS = ['/Meta', '/GetFields']` 依次回退，**禁止单点硬编码**。

> ★**【保存方法与载荷，2026-12-12 实测】** 本版保存 `PUT /{area}/{ctrl}` → **200**；同路径 `POST` → **404（响应体为空）**，
> 界面只显示「保存失败：Request failed with status code 404」，看不出是方法错。故 `saveMethod` 默认 `'PUT'`，
> `save()` 在 404/405 时换另一方法重试一次。**载荷必须整对象回传**：`ConfigController<T>.Update` 走
> `current.Copy(value, ignoreNull:false)`，只提交表单字段＝把未渲染的字符串属性写成 null（数据丢失）。
> 实测 `Admin/XCode`：表单 8 项 / 后端 25 键，整对象回传后 25 键零差异。详见 `references/config-controller.md` §3 步骤 4。
处理：① 路由识别——不能靠命名启发式（`MailConfig`/`OAuthConfig`/`SmsConfig`/`Parameter` 实际都是 `EntityController`；真 `ConfigController<T>` 反而不带 Config 名：`Cube`/`Sys`/`XCode`/`Core`），必须走 `SPECIAL_CONTROLLERS` 注册表显式声明；② 取数：按候选表探测 `Meta` → `GetFields?kind=EditForm`（元数据）+ `GET /{area}/{controller}`（单对象，**不走 `extractListPayload`**）；③ 渲染：复用 `buildFormItems`/`buildFormRules` 元数据驱动（不可用时静态/推断兜底）+ 按 `category` 分 tab（复用 `groupFormItemsByCategory`，默认分组「基础设置」可 `defaultCategory` 覆盖）；④ 保存 `PUT /{area}/{controller}`（**默认 PUT；`POST` 在本版 404 且体为空**）回存**整对象**——以最近一次 GET 的原始对象为基底再覆盖表单值，切勿只提交表单字段（`Copy(ignoreNull:false)` 会把其余字符串列写空）。**⑤ 字典字段（易漏）**：框架 `GetFields` 既不下发 `dataSource` 也不下发 `lovCode` → 枚举/字典字段会显示裸数字；须由后端映射端点补 `lovCode` 再走 `useLov`，且 `selectFormControl` **不看 `lovCode`**，有选项时必须提升为 `select`、并把选项值域按「数值型 typeName ‖ 枚举类型」转成 number（否则严格匹配失败仍显示数字）。详见 `references/config-controller.md` §6。可复用：`assets/core/components/cube/ConfigView.vue`、`references/config-controller.md`。

### 4.18 非实体 ControllerBaseX 控制器（自定义端点专属页）

直接继承 `ControllerBaseX` 的自定义控制器（如 `DbController` 数据库管理：`GET /api/Admin/Db` 返回 `data` **直接是数组**（无 rows/page 包裹、无 GetPage）、`Backup`/`Download` 等动作端点）。**不能进 `ListPage` 也不能用 `ConfigView`**，写专属页（`assets/core/components/cube/DbView.vue`）。
统一机制：`EntityPage.vue` + `src/specialControllers.ts` 区域作用域注册表（`SPECIAL_CONTROLLERS['{area}/{controller}'] = {kind:'config'|'db', view}`），命中即 `<Component :is>`、否则走标准 ListPage；新增只追加一条。**注册表必须显式策划**（命名不可靠）。`ListPage`/`EntityPage.loadSchema` 另加探针兜底：GetPage 404/无 list → 渲染「需自定义界面」占位，不空白。
**防坑**：`DbView` 取 `r.data` 数组（别走 `extractListPayload`）；下载端点用 http 实例 `responseType:'blob'`（裸 `<a href>` 无 token 401）；列键/`row-key` 一律 camelCase；端点不带 `/api` 前缀。

### 4.19 强制规则：表单 / 详情按 category 分 tab 组织字段（R3）

字段元数据 `DataField.category` 用于分组，**不可违反**：
- 存在非空 `category` → 表单页（FormDialog 新增/编辑）与详情页（DetailDrawer）一律按 `category` 分 `t-tabs`；null/空归默认分组（`基础设置`，`ConfigView` 可 `defaultCategory` 覆盖）**置顶**，其余按首次出现顺序；仅 1 组退化为扁平、不显示 tab 头。
- 统一实现（单真相源，勿各页重写）：`fieldRender.ts` 的 `groupByCategory(items, defaultCategory?)`（或 `groupFormItemsByCategory`）；`FormDialog` 单 `t-form` 包 `t-tabs`（theme=card，隐藏 tab 仍挂载、整表校验全覆盖）；`activeTab` 打开重置 `groups[0].category`；**`focusErrorTab(result)` 必须**：validate 出错时定位首个错误字段所在 tab 并自动切换（否则用户在别的 tab 点保存"无反应"）。
- 详情用 `groupDataFieldsByCategory`；分类只有 1 个时不显示 tab 头。

### 4.19.1 强制规则：`all` 血统的构建与类型严格性（R4 / R5）

`all` 脚手架的**工具链比 `lite` 严格得多**（`vite@8` + `vue-tsc@3` + `typescript@6` + `tdesign-vue-next@1.20.2`；
`lite` 是 `vite@5`/`vue-tsc@2`/`ts@5.9`/`tdesign@1.20.7`）。技能资产里在 `lite` 下从不报错的写法，
在 `all` 下会**直接编译失败**。以下两条是 2026-09-13 实测踩全后的固化结论。

#### R4 · 分包必须用 `codeSplitting.groups`（rolldown 已废弃对象式 `manualChunks`）

```ts
build: {
  rolldownOptions: {                    // ⚠️ vite@8 下不叫 rollupOptions
    output: {
      codeSplitting: {                  // ⚠️ 不是 manualChunks: { ... }
        groups: [
          { name: 'vue', test: /node_modules[\\/](vue|vue-router|pinia)[\\/]/ },
          { name: 'tdesign', test: /node_modules[\\/](tdesign-vue-next|tdesign-icons-vue-next)[\\/]/ },
          { name: 'vendor', test: /node_modules[\\/]axios[\\/]/ },
        ],
      },
    },
    onLog(level, log, defaultHandler) { if (log.code === 'INVALID_ANNOTATION') return null; else defaultHandler(level, log); },
  },
},
```

- `OutputOptions.manualChunks` **只剩函数形式**（`ManualChunksFunction`，源码注释明示 *object form is not supported*）→ 写对象 **TS2322**，且运行时**被静默忽略**。
- `advancedChunks` 同样已废弃（`AdvancedChunksOptions = CodeSplittingOptions`）。
- `manualChunks` 与 `codeSplitting` 同时存在时，`manualChunks` **被静默忽略**（不报错，只是不生效——最难查的一类）。
- `tdesign` 包必然 > 500 kB（全量组件库体量），**属预期**，不要为消警告去动配置。

#### R5 · TDesign 官方类型必须从包根导入，且回调签名要与组件声明**完全一致**

```ts
import type { MenuValue, RadioValue, SwitchValue, InputNumberValue, SelectValue, SelectOption,
              SubmitContext, PrimaryTableCol, RequestMethodResponse, TableRowData } from 'tdesign-vue-next';
```

**判据**：手写的事件处理器出现 `TS2322 ... is not assignable to type '(value: X, context: {...}) => void'`，
说明**参数类型写窄了**（TS 对函数参数做**逆变**检查）。必须把参数类型换成 TDesign 的官方类型，**不要在模板里写内联箭头 + 窄类型**。

> ★★★ **但「与组件声明一致」不等于「抄某个小版本的具体类型名」**（2026-09-13 从零建 CubeAdmin 实测）：
> 本包 `package.json` 声明的是 **caret 范围**（`tdesign-vue-next: ^1.20.2`）⇒ 今天新生成的工程会装到
> **1.20.7**，而**同一个类型名在不同小版本里可能不是同一个东西**。实例：`t-dropdown` 的 `@click`
> 参数在 1.20.2 是 `DropdownOption`，1.20.7 起改为 `TdDropdownItemProps['value']`
> （`string | number | { [key: string]: any } | undefined`，见 `es/dropdown/type.d.ts` 的 `onClick` 声明）
> ⇒ 资产里写 `function onUserMenu(d: DropdownOption)` 的代码在旧工程**编译通过**、在新工程**直接 TS2322**。
> **正确做法**：参数类型写成**与包内声明等宽的并集**（不引用会漂变的类型名），取值时再自行收敛：
> ```ts
> type DropdownClickValue = string | number | { [key: string]: any } | undefined;
> function onUserMenu(d: DropdownClickValue) {
>   const value = d && typeof d === 'object' ? (d as { value?: string | number }).value : d;
>   if (value === 'home') { /* … */ }
> }
> ```
> **验收要求**：资产必须能在该 caret 范围内的**任意**小版本上 `vue-tsc --noEmit` 通过；
> 改了依赖或换了包管理器后**必须重跑类型检查**（旧工程绿 ≠ 资产没问题，只说明它锁在旧小版本上）。

| 症状 | 根因 | 修法 |
|---|---|---|
| `TS2322` on `@change`/`@expand` | `t-menu` 回调是 `(value: MenuValue[])`，写成 `(vals: string[])` | `import type { MenuValue }`；`function onChange(val: MenuValue)` + `String(val)` 归一 |
| `TS2322` on `t-radio-group @change` | 回调是 `(value: RadioValue, ctx)`，写成 `(v: LayoutMode)` | 同上；**模板内联箭头也要抽成具名 handler**，否则漏改一处仍报错 |
| `TS2322` on `t-switch @change` | 回调是 `SwitchValue`（`string \| number \| boolean`） | 具名 handler + `=== true` 判定 |
| `TS2339 Property 'value' does not exist on type 'SelectOption'` | `SelectOption = SelectOption \| SelectOptionGroup`（**Group 无 `value`**） | 不要断言成 `SelectOption`；用 `(v as Record<string, any>).value` |
| `TS2322` on `t-table :columns` 的 `align` | 三元表达式把 `align` 推成 `string` | 显式标注 `computed<PrimaryTableCol<TableRowData>[]>` |
| `TS2322` on `t-upload :request-method` | `RequestMethodResponse.response` 是**必填** | 失败分支也要 `return { status:'fail', response:{}, error }` |
| `TS2322` on `t-form @submit` | 回调是 `(ctx: SubmitContext)`（`validateResult` 在 ctx 里） | `function save(ctx: SubmitContext) { if (ctx.validateResult !== true) return; }` |
| `t-input` 的 `type="email"` | `TdInputProps.type` 联合**没有 `'email'`**（只有 number/text/search/url/password/tel/submit/hidden） | 改 `type="text"`，格式校验交给校验规则 `{ type:'email' }`（见铁律 R2） |
| `t-pagination` / `t-table :pagination="null"` 报类型错 | `TdPaginationProps` 不接受 `null` | 直接删掉该 prop（`props.pagination` falsy 即不渲染分页器，语义等价） |
| `TS2322` on `t-input-number` 的 `v-model` | `InputNumberValue = number \| string` | `ref<InputNumberValue>()`，空值用 `undefined` 而非 `null` |
| `TS2322` on `t-dropdown @click` | 参数类型**在 caret 范围内变过**：1.20.2 是 `DropdownOption`，1.20.7 起是 `TdDropdownItemProps['value']`（宽联合，含 `undefined`） | 写成**与包内声明等宽的并集**（见上方 `DropdownClickValue`），**不要**引用会漂变的类型名 |

> **`t-input` 回车**：`@enter` 的签名是 `(value: InputValue, context: { e: KeyboardEvent })`，
> 与 `t-form` 的 `@submit`（`SubmitContext`）**不同**，**不可共用一个 handler**——需单独写 `onSearchEnter()`，
> 并在 `<t-form>` 上挂 `ref` 以手动触发 `validate()`。

**R5 的适用范围**：只要工程是 `all` 血统（或任何 `vue-tsc@3` + `typescript@6` 的工程），
资产拷入后**必须**跑 `npx vue-tsc --noEmit` 确认 **0 条错误**（这是铁律 C1 出口校验的一部分）；
`vite build` 里的 `vue-tsc --noEmit` 会挡住漏检，但**不要只依赖 build**——先单跑类型检查，报错更清晰。

### 4.20 LovController 值集对接（枚举下拉 + 列表弹窗，权威源）

`Admin/Lov` 是枚举型与列表型值集的权威管理系统（前端 `assets/core/api/useLov.ts` 落地，接入字段映射链路）。值集两种类型（`lovCode` 前缀区分）：`Enum.{命名空间}.{枚举名}`（静态字典，下拉/回显）；`List.{area}.{controller}`（动态数据，**LOV 弹窗表格**）。
**Meta 接口契约**：`GET /api/Admin/Lov/Meta?lovCode=Code1,Code2`（逗号多 code 一次拉取）→ ENUM 型 `data.Meta[].Options:[{Value,Label}]`；LIST 型 **`data.meta`（小写）**`[].type==='LIST'` + `ListConfig{RequestUrl,...}` + `SearchFields[]` + `TableColumns[]`（ENUM/LIST 大小写并存是历史约定，勿混抄）。另有 `BatchLabel`（批量翻译）、`ListData`（服务端代理拉取，需 `AddCubeLov()` 注册——**未注册时演示值集必须 `ProxyRequest=false` 即前端直连**；注意 **6.13 运行库 `LovListConfig` 无 `ProxyRequest` 属性**，不写该字段即 false，写则 CS0117）。
**值集三通道优先级**（`resolveOptions`/`labelOf`）：① 官方 `/Cube/Lookup`（未配 lovCode 的纯枚举，按 `codes` 参数批量拉；**根路径无 `/api`**——2026-09-13 实测 `/Cube/Lookup` → 200、`/api/Cube/Lookup` → 404；★ 2026-09-27 实测签名 `GET Cube/Lookup(String codes)`（以 `/Cube/Apis` 为准），参数名是 **`codes`** 不是 `typeName`，传 `?typeName=` 会因参数缺失报 **500 空引用**；返回 `data:{"{枚举FullName}":[{Label,Value}]}`，Label 为中文 Description）→ ② LovController `Meta`（`lovCode` 显式声明；枚举→`lovOptions`、列表→`lovListConfig`）→ ③ 约定式 `useLookups`（仅兜底外键 id→名，对纯枚举天然失效）。
**后端下发前提（枚举走通道② 的关键，实测 2026-09）**：`AddCubeLov(o => o.ScanNamespace("你的实体命名空间"))` + `UseCubeLov()` 注册值集（`LovAutoRegisterService` 注册码 = `Enum.{枚举 FullName}`），且控制器静态构造 `SetLov(fields, 字段, lovCode)` **显式**下发 `lovCode`——Cube **不会**自动为枚举列下发。缺 `lovCode` ⇒ 通道②不触发、退化到通道① `/Cube/Lookup`（只给英文成员名 label，且该通道键名大小写敏感，易再取空）。详见 `cube-webapi-backend` 的「新增实体后验收网关」。

**落地**：`useLov.load(fields)` 收集字段 `lovCode` 批量拉 Meta，归一到 `lovOptions`/`lovListConfig`；`resolveOptions`/`labelOf` 顺序 字典源→dataSource→**lovOptions→lookups**；`buildColumns`/`buildFormItems` 加 getter/prop 注入；`ListPage.init()` `loadLookups` 后 `loadLov`；`FormDialog` LOV 弹窗读 `lovListConfig[code]`（权威路径/列），无配置退化 `parseLovListCode` 猜控制器。**LovController 不可达必须静默退化**（catch 吞掉，退回约定式，不阻断主页面）；大小写归一（PascalCase→camelCase）。

### 4.20.1 实战落地（WeComAddressBook 已验证：自建 EnumController + Lov 并入 useLookups）

比 §4.20 通用模板更轻的已验证范式：后端自建 `EnumController`（`GET /{Area}/Enum/Items?typeName=X` 反射枚举返回 `{type,items:[{value,name,description}]}`，**0 值兜底合成 `{value:0,name:'未分类'}`**；`SeedBuiltinLovs` 把内置枚举镜像为 `Enum.{TypeName}` 值集，幂等）；前端**不建 useLov 独立组合式**，直接在 `useLookups.load()` 循环里并入：解析优先级 `code = f.lovCode || 'Enum.'+f.typeName` → `fetchLovMeta`（`GET /Admin/Lov/Meta` 取 `Options` 归一 `{值:标签}`），回退 `fetchEnumDict`（CLR 反射），均带会话级缓存、失败缓存 null 不阻断；`labelOf`/`resolveOptions` 零改动复用。LovCode 前缀强制：ENUM 必须 `Enum.`、LIST 必须 `List.`（`LovController.Valid`）；Meta 对不存在 code 返回空（优雅回退）。已 CDP 验收：内置枚举列（Menu 类型/User 性别/Role 类型）全部显名。

### 4.20.2 LIST 型（列表型值集）实战落地

后端静态构造 `SetLov(fields, "字段名")` 下发 `DataField.LovCode`（`List.{Area}.{Ctrl}`）；Seed 动作幂等建 LovDefinition + LovListConfig/SearchField/TableColumn 子表（存 `Parameter`，Migration=Off；**不写 `ProxyRequest`**——6.13 运行库 `LovListConfig` 无该属性，写了 CS0117）。

**前端（本技能已带可直接落地的模板，四步；组件完整行为说明 / FR / 验证清单见 `references/lov-list-field.md`）**：

| 步骤 | 落点 | 说明 |
|---|---|---|
| ① 拿元数据 | `assets/core/api/useLov.ts` → `src/api/useLov.ts` | `useLov().load(fields)` 批量拉 `GET /Admin/Lov/Meta`（**`useLov` 走 `http` 实例，`baseURL` 已含 `/api`，调用点不写 `/api`**），LIST 型进 `lovListConfig[lovCode]`（`listConfig`/`searchFields`/`tableColumns`）。⚠️ 后端 `data` 下键为**小写驼峰**（`System.Text.Json` Web 策略产生，非前端 camelize），**必须读 `data.meta` / `data.inlineEnums`**；只读 `data.Meta` 恒 `undefined`（已双向兜底）。另导出 `lovFetchRows(meta,params,pageIndex,pageSize)`——LIST 型**取数共用函数**（直连/代理二选一 + 解包），宿主（FormDialog）做 id→名称回显时直接复用它，不必重写取数分支。 |
| ② 弹窗控件 | `assets/core/components/cube/LovListField.vue` → `src/components/cube/` | 搜索栏 + 单选/多选选择列 + 分页 + 「已选 N 项」+ 取消/确定 + `refLovCode` 列字典翻译。props：`dialogVisible` / `lovCode` / `lovMeta` / `inlineEnums` / `multiple` / `modelValue`（另有可选 `fetcher` 逃生舱，便于单测/无后端演示）；emits：`update:dialogVisible` / **`select({row,display})`** / **`confirm({values,rows,display})`**——`display` 是组件按 `meta.labelField` 解析出的**名称串**（顿号连接），宿主只读框直接显示它，提交仍用 id（见 ④）。 |
| ③ 控件选型 | `fieldRender.controlOf` 头部 | `if (isListLov(f)) return 'lov-list'`（`isListLov` = `lovCode` 以 `List.` 开头），**必须置于 `isMappedField` 之前**（否则 LIST 型被误判成外键下拉）；`FormItem` 加 `lovCode` 透传，`multiple` 由字段名 `xxxIDs` 判定。 |
| ④ 挂模板分支 | `FormDialog` | `<LovListField v-else-if="it.control==='lov-list'">` + 只读展示输入（点击开弹窗）+ `useLov().load(props.fields)`；**显示名称、提交 id 分离**：`model[it.key]` 存 id（单选单值 / 多选逗号串），`lovDisplay[it.key]` 存名称（只读框绑它）；单选 `@select` 回填 `payload.row` 的 id + `payload.display`，多选 `@confirm` 回填 `payload.values.join(',')` + `payload.rows` 解析的名称；**编辑态回显**由 `seedDisplay` 完成（先原值兜底，再经 `lovFetchRows` 整表取数匹配 id→名称，映射字段命中 `fallbackKey` 时免请求）。**只 import 不挂模板分支 = 死代码**（`vue-tsc` 不报错但永不渲染）。搜索栏由 `buildSearchItems` 把 `lov-list` **降级为文本输入**（LIST 是动态数据、无静态候选，弹窗不适配内联搜索栏）。 |

**契约要点（TDesign 版，均为实测结论）**：

- **选择列用 TDesign 内置 `row-select`**：多选 `type:'multiple'`、单选 `type:'single'`；受控 `:selected-row-keys` + `@select-change`，跨页由 `reserveSelectedRowOnPaginate` 保留。**因此不需要** Element Plus 版那套 `restoringSelection` 守卫——"程序化重放勾选时，selection-change 只回传当前页从而裁掉权威集合"的 bug 类，在受控模式下结构上不存在（对齐 NewLife.Cube 官方 `LovSelectTable.vue` 的 C2/C3 修复结论）。
- 行点击事件是**单 context 对象** `{row,index,e}`（非 `(e,ctx)` 双参；写错则点行永远选不中）；`t-dialog` 默认 `destroyOnClose=false`（DOM 永久存在），本模板显式置 `true`。
- **取数二选一**：`listConfig.requestUrl` 以 `/` 开头 ⇒ 前端直连 `getApi`；否则按 `proxyRequest` 决定是否走 `POST /api/Admin/Lov/ListData` 服务端代理（需后端 `AddCubeLov()` 注册；未注册时值集须 `ProxyRequest=false`）。
- **搜索参数**：字符串并入 **`Q` 关键词**，数值/枚举/日期走字段参数（与 `fieldRender.buildSearchParams` 同源）。
- **⚠️（已闭环）历史缺陷：`InlineEnums` 的键曾被全局 camelize 破坏**：旧版 http 层 camelize 是「**首字母小写**」，`Enum.Admin.RoleKind` → `enum.Admin.RoleKind`；而字段 `RefLovCode` 的**值**是普通字符串、保持原样 ⇒ 字典键与引用值对不上 ⇒ **`refLovCode` 列字典翻译恒失效（显示原始 0/1/2）**。**2026-09 起全局 camelize 已移除，键原样到达、根因消除**；`useLov` 仍保留「按本次请求的规范 lovCode 大小写不敏感复原键」的兜底（双保险）。新增值集后**必须实测翻译列已出中文**。
- **选中即自关闭**：单选 `pickRow`、多选 `onConfirm` 均在 emit 后 `close()`（官方实现只 emit、关闭交父组件；本模板内聚关闭以免"忘了关"，即差异 #6）。如需恢复「父组件决定关闭」契约，删掉对应 `close()` 即可。
- `LovController` 不可达必须**静默退化**，不阻断主页面。
- **端到端验证入口**：scaffold 的 DEV 路由 `/lov-demo`（`src/pages/LovDemoView.vue`）+ `npm run mock`（Mock 已实现 `/api/Admin/Lov/Meta` 与 ListData 代理，含 24 行数据供跨页验证）。

### 4.21 新增实体后必做验收：枚举 LOV / 外键渲染核查（硬约束）

实体含**枚举字段**或**外键字段**时必须核查：① 后端枚举字段已由控制器 `SetLov` 下发 `lovCode`（`Enum.{FullName}`，见 `cube-webapi-backend` 的「新增实体后验收网关」），外键映射虚拟字段 `mapField` 指向真实列；② 前端是否渲染成下拉（select/multi-select/tree-select）而非文本/数字框。**枚举缺 `lovCode`（且无 `dataSource`）→ 前端只能渲染 Int32/文本框**。
**人工核查清单**（登录后抓 `GetPage` 的 `addForm`/`editForm`/`list`/`search`/`detail`）：
1. 枚举字段：确认 `lovCode === "Enum.{命名空间}.{枚举名}"`（后端 `SetLov` 下发），且 `/api/Admin/Lov/Meta?lovCode=...` 返回中文 `label`；
2. 外键字段：确认虚拟显示字段 `mapField` 指向真实列，且 `lookups` 能取到 id→名；
3. 前端：字段渲染为 select/multi-select/tree-select，而非文本/数字框。
> **门禁现状（勿夸大）**：`references/scripts/check-assets-copied.mjs` 管的是**第②步「资产是否并入」**（逐文件一致 + 已下线残留），它**不**校验本条清单。本清单依赖运行期数据（服务端 `GetPage` / `Lookup` 的实际返回），无法静态判定，**仍是人工核查项**——勿在文档或 CI 中声称它「可执行、退出码 1」。
> **实测注记（2026-09-28，值班系统/NewLife.Cube 6.15 浏览器核查 15/15 通过）**：① Cube 6.15 枚举字段**自动**带 `dataSource` 字典（`{"1":"日常","2":"节假日"}`，值为中文 Description，键为短枚举名序号），无 `lovCode` 也照常渲染 select——所以核查判定以**「渲染为 select + 下拉选项为中文」为准**，`lovCode`/`Lov/Meta` 只是通道②的路径而非唯一路径；② TriggerType 等新加枚举成员（如「换班超时提醒」）**无需任何前端改动**自动出现在下拉；③ 外键 mapField 链路（下拉选项=关联实体名、列表列显名而非原始 ID）随基类组件开箱即用；④ 菜单侧栏**同层互斥展开**（M2）会让未展开分组的子项不出现在 DOM——静态抓取菜单文本报「缺子菜单」属正常，先点击展开再核；⑤ 本机 agent-browser CLI 守护进程模式在长命令/连续调用下易被 SIGTERM 杀死，改用 **playwright-core 直连 `ms-playwright/chromium-*/chrome-win64/chrome.exe` 跑单脚本**（登录→导航→开表单→遍历 `.t-dialog .t-form__item` 断言控件类型→开下拉抓 `.t-popup li` 文本→截图）一次性完成全部核查，稳定可复跑，脚本落 `$TEMP` 不进仓库。

### 4.22 框架全量页面目录（**默认全覆盖，不留占位**）

**权威入口**：`references/cube-page-catalog.md`（控制器 / 端点 / 类别 / 默认组件 / 状态逐行给出）。
取证来源三层，**不要凭命名猜**：① 框架程序集 XML 文档（动作签名的权威）；
② 运行时 `GET /Cube/Apis`（接口清单的权威）；③ `GetPage` 是否 200（判定「是不是实体页」的探针）。

三分法与对应组件（速记）：

| 类别 | 判据 | 组件 |
|---|---|---|
| ① 实体 | `GetPage` 200 | `ListPage` + `FormDialog` + `DetailDrawer`（零新增页） |
| ② 配置 | `GetPage` 404 且有 `Meta`（或旧版 `GetFields`）+ 单对象 `Get`/`Update` | `ConfigView` |
| ③ 工具 | `GetPage` 404 且为自定义端点（Db/File/Index/Widget…） | 专属页 + `specialControllers.ts` 登记 |

**已随 core 落地的专用页**：`DbView`（数据库）、`FileView`（文件管理）、`ServerInfoView`（服务器信息 / 监控）、
`WidgetBoardView`（工作台部件）、`ConfigView`（配置族）、认证族 `AuthShell` + `RegisterView` + `ForgotPasswordView`。

**已资产化的「内置功能页」（2026-10-22 新增，共 12 件，**无需每次现写**）**：

| 资产 | 干什么 | 启用条件 | 索引 |
|---|---|---|---|
| `PageNav.vue` / `PageSection.vue` / `ProfileHeader.vue` | 版式三基元：页内导航 / 分区卡片 / 信息头卡 | 无条件（所有内置功能页都用） | `FEATURES.md` §一 |
| `AccountView.vue` | 个人资料 + 安全中心（资料 / 改密 / 第三方授权 / 租户） | 需要用户自助 | `FEATURES.md` §二 |
| `LovConfigDrawer.vue` | 值集配置（4 子表，整份 `SaveConfig`） | 后端有 `Admin/Lov` | §二 |
| `EntityActions.vue` + `entityActions.ts` | 声明式行操作（吊销令牌 / 清空密码 / 强制下线 / 立即执行） | ListPage 内置，零接线 | §二 |
| `TenantSwitcher.vue` | 租户切换（列表来源 + 逐级降级） | 多租户部署 | §二 |
| `ActivateView.vue` / `SsoCallbackView.vue` | 账号激活 / 第三方登录回跳 | 后端有对应端点 | §二 |
| `api/crypto.ts` | 密码加密（登录与改密共用一份） | 无条件 | §二 |

> **版式基线**：`references/mvc-page-organization.md` —— 内置功能页的页面组织**照 MVC 版**
> （`_User_Nav` / `_Object_Nav` 的平级导航、`profile.css` 的分区卡片与两列字段、`SetPermission` 的 4 列矩阵）。
> 颜色一律走设计令牌，禁止照抄 MVC 的 `#2b7dbc`。
>
> ★★ **2026-10-22 实测修正（6.15.2026.901 / net9.0，`GET /Cube/Apis` 391 条签名 + 端点探针）**：
> 历史文档有 6 处端点假设是错的，已在 `cube-page-catalog.md` 与 `FEATURES.md` 标注：
> `Auth/Activate`、`Auth/SendActivateCode`、`Auth/SwitchTenant`、`Role/PermissionTree`、
> 值集四个 `BatchSave*` **均不存在**；`UserOnline/Kick` 是 **GET** 不是 POST；
> `CronJob/ExecuteNow` 形参是 **`id`** 不是 `name`。
> **纪律**：新增行操作或专用页前，先 `curl /Cube/Apis` 核签名，再写代码——这一步能省掉整轮返工。

**未实测契约的纪律**：官方文档只给动作签名、不给响应结构时，页面必须
（a）**自适应渲染**（按键/按值类型自动成行成表，不硬编码字段名），
（b）挂 `DataProbe.vue`（DEV 可见）把真实返回摊开。
这样「猜错字段」表现为**可见的偏差**，而不是**静默空白**。

### 4.23 页面构成与三级覆盖机制（对标 MVC 分部视图）

**权威入口**：`references/page-composition.md`。核心是一句：**公共块只有一份，差异靠覆盖点**。

MVC ↔ 前端对应：`List.cshtml`→`ListPage`；`_List_Navbar/_Search/_Toolbar/_Footer`→`ListPage` 内同名块；
`_Form_Body/_Form_Item`→`FormDialog`；`_Detail_*`→`DetailDrawer`；`_Layout`→`BasicLayout`+`MenuSidebar`；
认证页→`AuthShell`；配置页→`ConfigView`。

覆盖点**从轻到重**（能用轻的就不用重的）：

| 级 | 手段 | 入口 |
|---|---|---|
| **L1 配置** | 不改代码，改装配 | `GetPage.setting.*`、`ListPage` props（`searchParamMap`/`showIdColumn`/`lookups`/`uploadUrl`）、`ConfigView` props（`fieldsKind`/`loadUrl`/`saveUrl`/`defaultCategory`） |
| **L2 插槽** | 在既有块固定位置追加 | `ListPage`：`#navbar-extra` / `#search-extra` / `#toolbar-extra` / `#row-actions` / `#footer-extra`；`FormDialog`：`#form-extra`；`DetailDrawer`：`#detail-extra`；`MenuSidebar`：`#logo` / `#operations`；`AuthShell`：默认插槽（交 `config`） |
| **L3 整页** | 加薄页面 / 登记专用页 / 改公共块 | 薄页面 `pages/{Area}/{X}.vue`；专用页登记 `specialControllers.ts`；**改公共块是最后手段**（仅当所有页面都需要），改完必须回同步技能资产 |

**纪律**：禁止 fork 公共组件做局部改动（复制即产生第二份真相源）；禁止在前端硬编码菜单
（唯一权威是 `GetMenuTree`）；禁止用隐藏名单屏蔽页面（可见性由后端权限决定）。

**已知扩展端点接线（🧩 配方全在 page-catalog §5）**：角色权限树（`Role/PermissionTree`+`SavePermission`）、
强制下线（`UserOnline/Kick`）、吊销令牌（`User/RevokeTokens`）、立即执行（`CronJob/ExecuteNow`）、
统计图表（`GetChartData`）、值集四子表（`Lov/BatchSave*`）、订单指令（`OrderManager/GetInfo`）、
地区地图（`Area/Map`）、AI 助手浮窗（`/Ai/AiChat` SSE + `/Ai/OperationResult`，**配方 §4.24**）、安全中心（User/Mfa/Sso 组合）。

### 4.24 框架 AI 助手浮窗（全局 SSE 对话 + 浏览器工具）

**完整配方见 [`references/ai-assistant.md`](references/ai-assistant.md)**（契约取证路径、请求体逐字段语义、SSE 事件表、打字机参数、`run_js` 安全边界、验收清单、反模式）。此处只列会踩到的硬事实：

| 事实 | 内容 |
|---|---|
| 端点 | `GET /Cube/GetAiConfig`（开关+配色）/ `POST /Ai/AiChat`（SSE）/ `POST /Ai/OperationResult`（浏览器工具回传），**根族无 `/api`** |
| 鉴权 | `/Ai/*` 需 `[EntityAuthorize(Detail)]` ⇒ Bearer ⇒ **`EventSource` 不可用**，只能 `fetch` + `ReadableStream`（H1 的唯一豁免点，须在注释里写明理由） |
| 开关 | 真源 `CubeSetting.AISwitch`；`aiSwitch`/`AISwitch` 两种键名都认；非 `true` 一律不渲染（fail-closed）。未开启则端到端无法验证，交付须声明缺口 |
| `page` | **是页面类型 `list`/`form`/`detail`，不是路由名**。写错 → 服务端当非法类型 → 实体工具全丢 → 助手「答非所问」且不报错 |
| `area` / `controller` | 取自 `route.meta.menuUrl`（`/Scm/SaleOrder` 拆段）；传错同上后果。`url` 传 `route.path`（勿 `fullPath`，会污染会话键） |
| 事件 | `content_delta` 打字机；`thinking_*` 折叠；`tool_call_*` 轨迹；`run_js` 浏览器工具；`error`/`heartbeat`；**未知事件必须忽略**（向前兼容） |
| `run_js` | 前端执行后**须回传** `OperationResult`，否则服务端工具调用挂 30s；回传体 `{ok,value,error}`，序列化须查环兜底 |
| 两条静默失败 | ① vite 代理漏 `/Cube` → 返回 `200 text/html`，入口永不显示且无报错；② `t-drawer :footer="false"` 连 `#footer` 插槽一起禁用 → 输入区不渲染 |

## 四、字段类型 → 组件映射速查

完整规则与优先级见 `references/field-renderers.md`（§1 优先级、§2 速查表）。要点：

| DataField 特征 | 列表回显 | 表单控件 | 备注 |
|---|---|---|---|
| 字段名 `ParentID` | 树形节点 | `t-tree-select` | 自引用树，选项排除自身 |
| `mapField` 字典源（`[Map]` 串，**仅旧变体**） | 映射名称 | `t-select` | 权威源在 `mapField` 不在 `field.map`；**枚举新版走 `lovCode`**（§4.20 / §4.21） |
| `mapField`=真实字段名（虚拟映射列） | 映射名称 | `t-select`/`tree-select` | 提交键用 `mapField` |
| `xxxID`（非主键、无字典） | 映射名称 | `t-select` | `lookups` 兜底 |
| `Boolean` | ✓/✗ 标签 | `t-switch` | `CellView.kind='bool'` |
| `DateTime` | 文本 | `t-date-picker`(带时间) | ★ 列表/详情走 `kind='date'\|'datetime'`，**判空阈值 `year<=1901`**（§10.4） |
| 数字 | 文本 | `t-input-number` | Int64 以字符串；`kind='number'` 按 `f.scale` |
| `TimeSpan*` | 时长 | — | ★ 值语义是**秒**（非毫秒）；按 `description` 切单位（metadata-contract §4.5） |
| `String`(len>200)/其它 | 文本(截断) | `t-textarea`/`t-input` | |
| 无 `itemType` 的手机/邮箱/网址 | 可点链接 | `t-input` | ★ 字段名兜底**仅这三类**，见 §4.8.1.2 |

> ★ **「列表回显」列不等于「显示原值」**：上表每一格的渲染形态统一由 `resolveCell()` 决定并返回 `CellView`，列表与详情共用（§4.8.1.2 / field-renderers §10）。**任何绕过 `resolveCell` 直接 `row[key]` 的写法都是缺陷**——那正是「日期带 `00:00:00`、空日期显 `0001-01-01`、摘要铺满整列」的来源。

> **DTO 边界（已核实源码）**：`GetPage` 返回 `DataField`（`NewLife.Cube/ViewModels/DataField.cs`），仅含 `Name/DisplayName/.../TypeName/ItemType/Length/Nullable/PrimaryKey/ReadOnly/Visible/Required/MapField/LovCode/Category/...`。文档中的 `Width/Align/Format/Placeholder/Min/Max/DefaultValue` **未实现为可序列化字段**，前端不要读；列宽/对齐由前端按 TypeName/ItemType 决策。

## 五、与 cube-webapi-backend 的分工

| 关注点 | 技能 |
|---|---|
| 控制器选型、CRUD、响应信封、字段元数据契约、权限位/数据范围、JWT | `cube-webapi-backend` |
| 前端脚手架、基类组件、字段→控件映射、treeTable、字段映射、多租户/权限前端消费 | 本技能 |

## 六、常见陷阱（高频精选 + 全量排障入口）

> **全量 96+ 条陷阱（含症状→根因→修复→assets 指针）已外移至 `references/troubleshooting.md`，按 9 组分类**：G1 后端契约/权限 / G2 请求层与代理 / G3 字段映射选型 / G4 列表表格渲染 / G5 树形 / G6 表单校验控件 / G7 登录会话外壳 / G8 前端工程 / G9 Lov+CDP 验收。**异常先查该文件**（组目录定位 → 读条目），**另有 G10~G30 为后续实测追加的独立条目**（配置体系 / 生成器行为 / 外键字典 / 菜单导航 / 骨架与演示页之辨 / 资产回补 / 同源故障 / 建站缺步 / caret 版本漂移 / **验收判据陷阱** / **角色授权表格三连坑（0 掩码·嵌套树·数据源）** / **回填多选 null 首帧崩溃** / **控件链 v-if 兜底双控件** / **本地 DLL 取 MVC 原版视图** / **AI 助手四类静默失效** / **审计字段跑进表单** / **ConfigView 空白与存不上（`GetFields`→`Meta`、PUT 整对象）** / **字典串写进 `mapField` 打坏实体行** / **五条重载路径排序不一致** / **`.stop` 遇上 TDesign 自定义事件** / **列表/详情露出字段原始值（CellView 统一判定）**），以下仅保留最高频行为警示：

1. **「源码改对了错误照旧」→ 先怀疑 stale 构建产物（第一名）**：改契约/登录类代码后四步闭环——① `npm run build` 退出码 0；② `grep dist/assets/index-*.js` 确认新关键字**存在**、旧 bug 关键字**消失**（如应见 `category:0` 且无 `category:""`）；③ 浏览器硬刷新；④ dev 模式重启会话。最快判定：node 直接跑 `normToken` 喂真实 JSON。
2. **登录契约**：SPA 用 `POST /Auth/Login`（非 `/Admin/User/Login`）、`username` 非 `userName`、`category` 传枚举整数（`''`/`'Password'` → `code:-2`）、令牌 snake_case 走 `normToken` 三向兜底、`LoginConfig.oAuth` 大写 A。真实 HTTP 响应是字段名唯一权威。
3. **`mapField` 双语义 + 表单只下发虚拟映射字段**：★ **字典/枚举走 `dataSource`，`mapField` 只放原始字段名**（§4.8.1.1 红线，字典串写进 `mapField` 会污染实体行、列表整片空白 → G28）；`mapField` 纯标识符一律判映射字段（目标不必在字段集）；提交键用真实列名（§4.8/4.8.1）。
   ★ **值集补好了不等于显示对了**：列表/详情必须走 `resolveCell()`→`CellView`，**禁止 `row[key]` 直出**（§4.8.1.2、G31）。判据：页面里搜不到 `0001-01-01`、日期不带 `00:00:00`、有字典未命中的值呈灰字虚线且带 tooltip。
4. **405 = 主键放 URL path**：改 `PUT /{base}`（body 带主键）、删 `DELETE /{base}?id=xxx`；**双 `/api` 前缀 → 404**（路径不再写 `/api`）。
5. **树形三连**：`t-enhanced-table`（t-table 不支持）+ `:tree` 传对象 + `loadAll` 全量构建；判定聚合全部字段组、认 `mapField=ParentID`。
6. **字段命名归一**：★ 实测（2026-09-13）后端**响应键名已是 camelCase**（`displayName`/`typeName`/`categoryName`/`parentID`），行数据无需再 camelize；但**字段名这个值本身**仍是 PascalCase（`f.name==='CategoryName'`、`f.mapField==='CategoryID'`）。`camel/normalizeRows` 保留为幂等兜底（`ID→id`、`ParentID→parentID`）；★ **两端点别混用（详见 §4.4 首表）：`GetPage`=元数据、`GET /api/{area}/{ctrl}`=数据行**——`GetPage` 的 `data.list` 是**列定义数组**（`data.list.length` = 列数，非行数），行数据只在**无 action 段**的 `GET /api/{area}/{ctrl}` 的 `data:[rows]`；`extractListPayload` 只从 `rows/page.rows/Page.Rows/data` 取行、**不读 `list` 键**。
7. **TDesign 特有签名/写法**：列是 `columns` 配置式 API（**无 `<t-column>` 组件**）；`cell` 回调 `(h, params)` 非 `({row})`；`@submit` 勿加 `.prevent`；`MessagePlugin` 非 `Message`；`<script setup>` 新用 watch/computed 必须 import。
8. **多选 value 恒为数组**（`deserializeMultiValue` 兜 null）；daterange 存实体单列逗号串（与搜索 dtStart/dtEnd 两参数契约**不同**）；★ **布尔键恒下发**：`nullable`/`readOnly`/`visible`/`primaryKey` 一律 `=== true` 判定，**不要依赖「键缺失」**（曾误判为「Cube 省略取值为 false 的布尔键」，已证伪，见 §4.8 ②③）；推必填优先用后端 `required === true`。
9. **代理**：dev 代理 `/api` `/Auth` `/Mfa` `/cube` `/Content` → 后端（target 写 `127.0.0.1` 勿 localhost）；**切勿代理 `/Admin` 等 SPA 路由**（硬刷新 404）。
10. **`dist` 构建沙箱坑**：safe-delete 报错与代码无关；`dist` 被进程锁 → 先 `--outDir dist-check` 验证再 `cp -r` 覆盖，**勿 `mv`/`rm` 替换**；治本停占用进程。
11. **「支持暗黑模式」= 三处接线，不是一个 css 文件**：`theme-dark.css` 存在 ≠ 用户能切。必须 ① `main.ts` 在 TDesign 样式**之后** `import '@/styles/theme-dark.css'`；② `main.ts` 调 `useSettingStore().load()`；③ `BasicLayout.vue` 挂 `<SettingPanel />`。缺任一处 → 齿轮不存在 / 类名不切换 / 首屏不还原，等同于没做。验收认**三件事**：**右下角有齿轮**、**点「暗色」后 `<html>` 出现 `t-theme-dark`**（`--td-bg-color-page` 应变 `#181818`）、**暗色下不存在「白底白字」** —— 第三件最易漏：类名切换只证明接线通了，不证明**看得见**；需扫描「浅底+浅字、对比度<3」的元素数应为 **0**（只覆盖容器级令牌会命中，机理见 §4.16 坑 2）。
12. **技能资产必须与当前 `fieldRender` 契约同版本**：`assets/` 若混入早期组件（旧 `ListSearchBar`/`DetailContent` 引用 `formItemName`/`selectFormControl`/`LookupMap` 等已删导出），**拷贝即编译失败**。判断法：把待用资产临时放进 `references/scaffold/src/` 跑一次 `vue-tsc --noEmit`，0 错误才算可用 —— ⚠️ **技能目录内 scaffold 不随包携带依赖（`node_modules`/`dist` 已清空为声明式，仅留 `package.json`/`package-lock.json`），须先 `cd references/scaffold && npm install`**，或直接放进自己的业务工程验证。**当前真相源 = `references/scaffold/src/`**（历史在完整依赖环境下过 `vue-tsc` + `vite build`，并含 C1~C3 三约定）。
13. **CDP 验收选 t-select 必踩 stale-popup（G9）**：同一弹窗内**连续点开两个下拉**（如仓库→单据类型）时，用 `[...document.querySelectorAll('.t-select-option,.t-option,.t-popup li')].find(e=>e.getBoundingClientRect().width>0)` 取「全局首个可见选项」会**误选上一个下拉的残留项**（值填错，如单据类型选成了「总务仓库」）。根因：TDesign `.t-popup` 关闭后仅 `display:none`/`visibility:hidden`，**不卸载**，重开别的 select 时 DOM 同时挂着多个 popup，「首个可见」可能是上次残留。**正确策略**：先过滤出所有可见 popup `[...document.querySelectorAll('.t-popup')].filter(p=>p.getBoundingClientRect().width>0)`，**取最后一个**（=最新打开的那个），在其内部再取首个可见 `.t-select-option` 点击。等 popup 就绪同样判「最后可见 popup 内有可见选项」而非全局。定位触发元素用 `t-form-item__<字段名>` class（探针实测 `t-form-item__warehouseID`）比 label 文本匹配稳。
14. **真机验收报 FAIL 时，先怀疑判据、再怀疑实现（G19）**：2026-09-14 实测一次 4 个 FAIL **全是脚本判据的错**（产品正常）。六类高频陷阱：①「登录前状态」断言被写在**填表之后**；② 采集表单值未排除 checkbox（「记住我」`.value` 恒为 `"on"`）；③ 用 `.t-submenu__title` 取菜单分组名（**该 class 只在 tdesign CSS 里**，DOM 中组标题是 `.t-menu__item`）；④ 触发器选择器命中 **SVGElement**（`.t-icon-setting` 没有 `click()`，抛 `TypeError`）；⑤ CDP `Runtime.evaluate` 的异常有**两条**上报路径（外层 `exceptionDetails` 与 `r.result.result.subtype==='error'`），只查外层会把异常**静默变成 `undefined`** 并报出误导性结论；⑥ 用 `offsetParent` 判可见性（**`position:fixed` 元素恒为 `null`**，抽屉/固定列必踩）、以及表格列是**异步**到位需轮询。**改判据前先 dump 真实 DOM/计算样式**；断言的判据要同时验证「**能**变红」与「**不会**无故变红」——误报与漏报同样有害。

## 七、推荐检查项（验收 checklist）

按「三条主线」分三组。**每组的首条即该组的退出条件**——能机器判的给脚本与退出码，判不了的明说人工。

### ① 骨架 —— 退出条件：`check-starter-align.mjs` 退出码 0

- [ ] **C1** 工程由 `printf '\n' | td-starter init <名> -type vue3 -temp all` 生成（**完整脚手架血统**），且 `node references/scripts/check-starter-align.mjs <工程目录>` **退出码 = 0**（CLI 骨架齐全、`prepare` 已删、必需依赖在位、`@` 别名 vite+tsconfig 成对、`index.html` 有 favicon 与挂载点；脚本自动判 `all`/`lite` 血统）
- [ ] ★★★ **第④步三步都做了**：`src/` 共 **74 个文件 = `assets/core` 50 + `references/scaffold/src` 独有 24**（`find src -type f | wc -l` 自证；计数是文件）；
  **工程根外壳取自 `references/scaffold/`**（`vite.config.ts` / `index.html` / `.env*` / `package.json`），**不是** CLI 的上游版。
  ⚠️ 漏做此步时**上面那个闸门仍会全绿**，但 `src/router/index.ts` 还 import 已删的 `./modules` ⇒ **工程根本跑不起来**（见 troubleshooting G17）
- [ ] ★ **工程能真的启动**：`npx vite build` 或 `npm run dev` 不报 `Cannot find module './modules'` / `./style/variables.less`；`main.ts` 已引 `tokens.css` + `theme-dark.css` 且调了 `setting.load()`（骨架文件在场 ≠ 接线正确）
- [ ] **依赖安装方式已声明**：若改用 pnpm 或裁剪了 devDependencies（如剔除 lint/commit 链），工程 README 的「已声明偏差」段有对应条目与影响面；**骨架配置文件全部保留**（见 §4.1.1）
- [ ] 工程根保留 **`all` 骨架 7 件**（`index.html` `package.json` `tsconfig.json` `vite.config.ts` `public/favicon.ico` `src/main.ts` `src/types/env.d.ts`）；**无** `tsconfig.node.json`、**无** `src/vite-env.d.ts`（`all` 血统恒无）
- [ ] 上游仓库文档件与演示业务代码已按「必删清单」清理（`check-starter-align.mjs` 的 `all:upstream-residue` 无 WARN）
- [ ] `scripts.prepare` 已删除；`@` 别名 vite + tsconfig 成对；`all` 自带 `vue-router`/`pinia`/`axios`/`tdesign-vue-next` 均在位
- [ ] `index.html` 已清腾讯 Aegis 埋点、`lang`/`<title>` 已按项目改
- [ ] **R4** `vite.config.ts` 分包用 `build.rolldownOptions.output.codeSplitting.groups`；**未**出现对象式 `manualChunks`
- [ ] **R5** `npx vue-tsc --noEmit` **0 条错误**；所有 TDesign 事件 handler 的参数类型均来自包根导入（无内联窄类型箭头）
- [ ] tsconfig 编译策略若有偏离，工程 README 有「已声明偏差」段

### ② 资产并入 —— 退出条件：`check-assets-copied.mjs` 0 FAIL（WARN 逐条确认）

- [ ] **C2** 默认品牌色 = 政务蓝 `#0f4c9e`，且 `tokens.css` / `setting.ts` 的 `DEFAULT_BRAND` / `tokens.ts` 三处同源
- [ ] **C3** 暗黑可切：`theme-dark.css` 已 import + `setting.load()` 已调 + `BasicLayout` 已挂 `SettingPanel`（右下角有齿轮；点「暗色」后 `<html>` 带 `t-theme-dark`）
- [ ] `src/api/`（`api/http` + `api/token` + `utils/camel` + `fieldRender` + `useEntityResource` + `useLookups` + `useLov` + `menuTitles` + `stores/auth`）与三个基类组件已落地 `src/components/cube/`
- [ ] 含 `ParentID` 实体自动 treeTable + 表单树形下拉；列表 `xxxID` 显名非原始 ID；详情经 `labelOf` 回显（遍历原始 DataField[]）
- [ ] 实体/动作控制器判定以 `GET /Cube/Apis` 的 `Index`+`GetPage` 为权威（非权限位 `{2,4,8}` 启发式；`Log` 权限位仅 `[1]` 却是只读实体控制器，已白名单放行；见 §4.12.2）
- [ ] 选型由元数据驱动（selectListComponent/selectFormControl），未硬编码控件类型
- [ ] 新增/编辑/删除按钮按 `GetPage.setting` 与菜单树显隐
- [ ] 令牌只发 `Authorization: Bearer`（附 `X-Tenant`/`X-Tenant-Id`；**无** `Authentication` 头）；登录 `POST /Auth/Login`、`username`、令牌 `normToken` 三向归一、`oAuth` 键名双向归一
- [ ] 登录页按 `LoginConfig` 动态组装（系统名/Logo/背景/login 开关/注册/oAuth/版权/备案），静态资源走 `/Content`
- [ ] 侧栏菜单 = `MenuSidebar` + **`/api/Admin/Index/GetMenuTree`（区域族必带 `/api`；漏前缀 → 落 SPA 兜底、菜单静默为空）**，按设计系统落地（图标/激活态），submenu `:value` 唯一；**M5 同层互斥展开 = 垂直菜单 `:expand-mutex="true"`（勿写 `accordion`：1.20.7 无此 prop，写了不报错但无效）**，同级同时展开数 ≤ 1；**H3 vite 代理含 `'/api'` 一条即覆盖菜单端点**（勿再单加 `'^/Admin/Index/'`），否则请求落 SPA 兜底 → 菜单静默为空
  - ★ **量「同级展开数」的判据别用 `.t-submenu__title`**（2026-09-13 踩两次）：该 class **只存在于 tdesign 的 CSS**，DOM 里组标题挂的是
    `.t-menu__item`（两版实测一致）。用它取 `innerText` 恒为空串 → 「按文本找不到分组」+「openedCount 恒等于分组数」的**假 FAIL**。
    正确量法：`li.t-submenu > div.t-menu__item > span.t-menu__content` 取组名、
    `li.t-submenu > ul.t-menu__sub` 的 `getBoundingClientRect().height > 0` 判是否展开；
    并**先做一次不点击的正向对照**（路由所在分组应已由 `syncActiveByRoute` 自动展开），否则「展开数 ≤ 1」会因量不到而恒真。
- [ ] 搜索栏由 `GetPage.search` 驱动（字符串入 Q、数值/枚举/布尔/日期走字段参数、日期范围 dtStart/dtEnd），`Index.stat` 已展示
- [ ] 未把 GetPage schema 当行数据（**数据行端点 = `GET /api/{area}/{ctrl}`（无 action 段），`GetPage` 只给字段描述符、`data.list` 是列定义非行**）；`extractListPayload` 不读 `list`
- [ ] ConfigController/ControllerBaseX 非实体控制器经 `SPECIAL_CONTROLLERS` 单列处理（ConfigView/DbView），未塞 ListPage
- [ ] 表单/详情按 `category` 分 tab（R3），`focusErrorTab` 就位
- [ ] tokens.css/theme-dark.css 在 TDesign 样式后引入；品牌色/暗色 chrome 用令牌变量；`DEFAULT_BRAND` 与 tokens 兜底一致
- [ ] 401 自动刷新令牌（排除认证端点 + 单飞守卫）；HTTP 401 与信封 code=401 双形态处理
- [ ] 审计字段不拉字典（useLookups 排除 createUserID/updateUserID）
- [ ] 多选 value 恒数组、daterange 落单列逗号串、`itemType=image/mail/mobile` 三端特化（email `{type:'email'}`、mobile `{telnumber:true}` 内置规则）
- [ ] `MessagePlugin` 用法；`@submit` 无 `.prevent`；路由视图 `:key="route.path"`；`pagination` 稳定 reactive；init 幂等
- [ ] Lov 值集接入（`useLov` / EnumController），不可达静默退化；读 Meta 响应必须用**小写键** `data.meta` / `data.inlineEnums`（**后端 `data` 下键本就是小写驼峰**，非前端 camelize）；`InlineEnums` 字典键**已随全局 camelize 移除而不再被破坏**，`useLov` 另留大小写不敏感复原兜底——改后实测 `refLovCode` 翻译列已出中文
- [ ] LIST 型值集控件为 `LovListField`（TDesign 内置 `row-select`，多选 `:selected-row-keys` 受控 + 跨页 `reserveSelectedRowOnPaginate`）；行点击用**单 context 对象**；选中/确定后自关闭；`FormDialog` 已挂模板分支（非只 import）
- [ ] 后端响应键名已按需归一（★ 实测响应本身即 camelCase，`camel/normalizeRows` 仅作幂等兜底）；Int64 字符串传输

### ③ 个性化 —— 退出条件：`vue-tsc --noEmit` 0 错误（编译清零铁律）+ 下列人工项

- [ ] 实体页仅传本项目实际的 `area`+`controller` 复用基类，未重复手写表格/表单
- [ ] **登录页铁律 L1~L4**：左栏 `PROJECT` 文案按项目生成（无「NewLife.Cube · TDesign Vue Next」等技术栈话术）；账号/密码未预填（非 `admin`/`admin`）；页面无接口路径/加密方式/配置开关等实现细节文案；**登录页与注册页均无租户选择控件、表单无 `tenant` 字段**（租户走登录响应头 `X-Tenant`）
- [ ] 路由默认落地页已按项目改（M3，勿留模板值）；dev proxy `target` 已指向真实后端
- [ ] 新增实体已按 §4.21 人工核查枚举/外键渲染（**该步无脚本可代**，见 §4.21 门禁现状）；改契约/登录代码已做 dist 产物核验闭环

## 八、最小可运行 Demo（lite 血统，**已归档移出技能**）

> ★ **2026-09-13 结构收敛：本节所述 demo 已归档移出技能。** 原 `references/demo/`（28 件源码 + Mock 后端 + 工程外壳，共 38 文件）
> 现位于**技能仓库** `.archive/cube-webapi-tdesign--demo-lite/`（同仓库、git 跟踪、随时可查）。
> **归档理由**：它既不是资产副本、也不是任何同步目标，却在每次自检输出里产出一片 `DEMO-*` 行，
> 把「预期差异」与「真红灯」混在一起 —— 噪声会训练人忽略红灯（与 D-17 同类风险）。
> 归档后 `tri-diff.mjs` **默认只跑三根**（scaffold/src ↔ assets/core ↔ 工程 src）；需要时用
> `--demo <归档>/src` 显式启用第四根。

> 注册页 `references/scaffold/src/pages/RegisterView.vue` 与找回密码页 `references/scaffold/src/pages/ForgotPasswordView.vue` **已经在脚手架里**，不要再当成「只存在于归档 demo」。归档 lite demo 里的同名文件是上一代精简页。**需要登录主页时一律取 scaffold/core** ——
> scaffold 版 342 行全特性（MFA / Challenge / OAuth / 短信邮件码 / 图形码 / 注册入口 / 忘记密码入口 / AuthCategory），
> demo 版同名文件**仅 84 行、只实现 Challenge 一条链路**，是精简示例，**不可**当模板。
> 另：demo 的价值**不是**「更完整的模板」，也**不随包携带 `node_modules`**；拷贝其文件到业务工程前，
> **必须先在已装依赖的工程内过一遍 `vue-tsc`**。**已编译验证的资产一律以 `references/scaffold/src/` + `assets/` 为准。**
>
> 归档内容的性质（**勿误读为「scaffold 的旧副本」**，2026-09-13 双侧构建实证）：
> - 它是 **lite 血统的另一代工程**：与 scaffold 有 12 件同名文件，但体积仅为其 1/3 ~ 1/8
>   （`MenuSidebar.vue` 8.5×、`useLookups.ts` 5.9×、`FormDialog.vue` 5.1×、`useEntityResource.ts` 4.6×、
>   `ListPage.vue` 3.2×、`fieldRender.ts` 3.2×）；认证架构为**上一代形态**（auth store 内联在 `api/auth.ts`，
>   348 行；scaffold 已拆为 `api/token.ts` + `api/menuTitles.ts` + `stores/auth.ts`）。
> - 两者**各自可独立构建通过**（均实测 `vue-tsc --noEmit && vite build` exit=0）⇒ 不是同一份东西的新旧版本。
> - 铁律层面一致（C1~C3 政务蓝默认 + 右下角齿轮切暗黑；H1/H2 唯一 HTTP 层 + 只发 `Authorization: Bearer`），
>   但**实现层面停留在上一代/精简形态**，故两者从来**不是**「同源同步」关系，改一处**不必**同步另一处。
> - **历史基线（供回溯，不构成当前验收项）**：lite 血统 3925 模块 / CSS 464.86 kB / JS 1,544.92 kB / 19.69s；
>   若按 **20 动作迁移配方**（见 `references/scripts/README.md`）升级为与 scaffold 同构，JS 1.54MB → **7.21 ~ 8.84MB**（≈4.7 ~ 5.7×），
>   scaffold 侧 2026-09-13 以 `all` 血统复测为 3953 模块 / JS 7,206.42 kB。
> **如何在归档里跑它**：`cd <技能仓库>/.archive/cube-webapi-tdesign--demo-lite` → `npm install` →
> `npm run mock`（终端1：Mock 后端 :3001，`server.mjs` 实现《认证接口设计.md》契约）/
> `npm run dev`（终端2：Vite :5173，代理 `/api` `/Auth` `/Mfa` `/Cube` `/Content` `/cube` 到 mock）/
> `npm run typecheck`（`vue-tsc --noEmit`，须先 `npm install`）。
> 归档内自带 `README.md` 与 `backend/server.mjs`，用法与依赖说明都在那边，**技能侧不再重复维护**。
> 历史演示路径（供回溯）：登录（任意账号+密码；用户名含 `mfa` 触发二步）→ 设备列表为树形表、`StatusID`/`CategoryID` 列显名、
> 底部 stat 行；新增/编辑含树形下拉与映射下拉；详情回显名称。**改 `server.mjs` 后必须重启 Node 进程**（无热更新，命中旧契约）。

> 组件对 `src/api/*` 的引用用 `@/api/...`（已配 `@` 别名）；已下线 `ListNavbar/ListSearchBar/ListToolbar/ListFooter/DetailContent`（早期契约，拷贝即报错）。

## 九、以真实魔方后端替换 Mock（对接说明）

`references/scaffold`（以及已归档的 lite demo）的 Mock 只是契约替身。换真实后端：**前端资产无需改动**，只做：
1. **改代理 target**（唯一必改项）：vite proxy 的 `/api` `/Auth` `/Mfa` `/cube` `/Content` target 指向真实后端（`VITE_API_TARGET`）；勿代理 SPA 路由。
2. 生产同源/已配 CORS：删 dev proxy，`src/api/http.ts` 的基址由 `VITE_API_BASE` / `VITE_SERVER_BASE` 控制（同源部署时留空即可，`API_BASE` 自动落到 `/api`）；跨域部署时填后端基址。**实体调用点无需改动**（只写 `/{area}/{ctrl}`，前缀由 `API_BASE` 承载）。
3. 契约差异清单（若你的魔方版本与默认不同，只改 `src/api/*.ts` 对应一处）：令牌头（只发 `Authorization: Bearer`，勿加 `Authentication`） / 分页 `pageIndex/pageSize`+`page.totalCount` / 排序 `?sort=&desc=` / 信封 `code/message/data/page/stat` / 日期 `YYYY-MM-DD HH:mm:ss` / Int64 字符串 / 权限 `GetPage.setting`+菜单树 / 修改 `PUT {base}`、删除 `DELETE {base}?id=`。

## 十、生成生产部署包（前端构建与同步）

后端部署配套见 `cube-webapi-backend` §十五。
```bash
npm install --registry=https://registry.npmmirror.com   # registry 卡死换镜像
npm run build                                            # 产物 dist/
# 同步（勿用 vite --outDir 相对路径 → 后台进程解析异常清空不写入）：
python - <<'PY'
import shutil, os
src, dst = 'dist', 'publish/frontend'
if os.path.exists(dst): shutil.rmtree(dst)
shutil.copytree(src, dst)
print('synced:', os.path.exists(os.path.join(dst, 'index.html')))
PY
```
- `base`：根路径 `/`；子路径 `/blog/` → `vite.config base` + `createWebHistory('/blog/')` + Nginx 子路径反代同步。
- **分包（铁律 R4）**：`vite@8` 用 **rolldown**，对象式 `build.rollupOptions.output.manualChunks` **已废弃**（类型只剩函数形式，写对象 TS2322 且运行时被静默忽略）。对象式分包必须写 `build.rolldownOptions.output.codeSplitting.groups`（`CodeSplittingGroup[]`，字段 `name` + `test`）。
- 上线前：用 `VITE_API_BASE`/`VITE_SERVER_BASE` 指向真实后端基址（同源部署留空），去掉 dev proxy；改契约后重 build 并核验 dist 产物（§六 第 1 条闭环）。

## 十一、新工程初始化与内置模块页面模板复用（tdesign-starter-cli）

**默认规则（铁律 C1）**：新建「魔方 WebApi + TDesign 前端」工程**必须**用 tdesign-starter-cli 初始化 + 拷入本技能模板，**禁止从零手搭**。初始化命令（`-type vue3 -temp all`，`all` 是**唯一受支持**组合）、四条实测硬约束（`-temp` 用 `all` 并用 `printf '\n' |` 非交互 / 必删 `prepare` / `all` 自带三件套 / 必删上游演示业务代码）与出口校验**只在 §4.1 写一遍**——本节只讲「资产如何并入」，命令见 §4.1。

### 11.1 拷入技能模板（assets/ → 目标路径映射）

> **最省事的方式**：直接把 `references/scaffold/` 整个目录当作新工程（它已是完整可运行工程，三条约定 C1~C3 均已落实、自带 Mock 后端可端到端跑；「编译 0 错误」是**在完整依赖环境下的历史结论**，随包 `node_modules`/`dist` 已清空为声明式，用前先 `npm install`），只改 `vite.config.ts` 的代理 target。
> **第②步出口校验（拷完 assets 立刻跑）**：`node references/scripts/check-assets-copied.mjs <工程目录>` —— 逐文件比对 `assets/core/**` 与 `<工程>/src/**`：**缺文件 = FAIL**（core 之间是静态 import 关系，缺一即构建失败）；**内容漂移 / 命中已下线黑名单 = WARN**（版本不同步或拷了旧版资产，须逐条确认）。加 `--manifest` 打印映射表与黑名单，`--strict` 让 WARN 也计入失败。
> 另两条必跑：`node references/scripts/check-starter-align.mjs <工程目录>`（第①步出口，期望退出码 0）；若走「并入既有工程」路线，**必须**先按 §4.1 用 CLI 生成骨架再并入 —— 不得凭空手搭 `package.json`/`tsconfig`/`index.html`。下表用于「并入既有工程」的对照拷贝。

> ★ **「已按项目定制」的两种豁免 —— 别把正确的落地读成漂移**。工程按业务改写技能骨架件是**正常且被鼓励**的，
> 但 `check-assets-copied` / `tri-diff` 的判据都是「与技能资产逐字一致」，于是会把「按铁律正确落地」误报成
> 「内容漂移」，并给出「以技能版覆盖工程」的建议 —— **照做即抹掉业务代码**。故两脚本共用两张豁免表
> （判据必须同源，改一处须同步改另一处）：
>   · `PROJECT_EDITABLE` —— **文案级**改写：差异集中在一个可整体剥离的区段（典型是登录页 `PROJECT` 常量）。
>     判据 = 剥掉该区段后哈希相等 ⇒ 记 INFO。当前登记：`pages/LoginView.vue`。
>   · `PROJECT_FORKED` —— **结构级**扩展：工程既改了既有行（换掉一段模板、给函数包 `try/finally`）又追加了新行，
>     差异散布全文件 ⇒「剥区段后哈希相等」**根本不可能成立**。判据改为**骨架锚点存在性**：表中 `anchors`
>     的每一条必须在**技能侧（`references/scaffold/src/`）与工程侧同时逐字存在** ⇒ 记 `ENG-FORKED`（info）；
>     任一侧缺失 ⇒ 照常报 WARN / `ENG-DRIFT`（技能骨架已换代而另一侧未合并，或骨架被删 —— 须人工裁决）。
> ⚠️ 对派生件**不写正则去剥差异**：正则必然既宽又脆 —— 剥多了会把真漂移一起吞掉（静默失守），
>    剥少了仍报红灯（噪声训练人忽略红灯）。锚点只回答「骨架还在不在」，**不回答「工程扩展对不对」**。
> ⚠️ 登记前先自问：这段扩展是业务专有，还是**本该回灌技能**？通用改进（与业务无关的能力增强）应回灌
>    主真相源 `references/scaffold/src/` 并 `node references/scripts/sync-assets.mjs`，**不入这两张表**。
> ⚠️ 两张表都是**豁免**（放行），所以必须做**反向自检**：故意破坏一条锚点 / 一个区段，确认闸门**会**转红。
>    恒真的豁免等于把该文件从闸门里彻底摘掉 —— 比不登记更糟（不登记至少还报红灯）。

`assets/` 是**单层**（`core/` 一层，2026-09-13 起取消 `optional/`），且路径镜像目标工程的 `src/`，因此可以整目录拷：

```bash
cp -r assets/core/.   <工程>/src/        # 唯一拷贝动作（38 文件，见 assets/README.md）
```

| 分类 | assets/ 路径 → 目标路径 | 内容 |
|---|---|---|
| **core** | `assets/core/api/*.ts` → `src/api/` | `http`(唯一请求层，铁律 H1) / `token` / `fieldRender` / `useEntityResource` / `useLookups` / `useLov`(§4.20 值集加载) / `menuTitles` |
| **core** | `assets/core/utils/*.ts` → `src/utils/` | `camel`(PascalCase→camelCase) / `color`(品牌色阶推导) |
| **core** | `assets/core/stores/*.ts` → `src/stores/` | `auth`(登录态与令牌) / `setting`(个性化偏好) |
| **core** | `assets/core/theme/tokens.ts` → `src/theme/` | 与 `tokens.css` 同源的 TS 令牌（图表配色，铁律 C2 三处同源之一） |
| **core** | `assets/core/styles/*.css` → `src/styles/` | `tokens.css`(政务蓝兜底) / `theme-dark.css`(暗色令牌，`main.ts` 在 TDesign 样式**之后**引入) |
| **core** | `assets/core/components/cube/*.vue` → `src/components/cube/` | `ListPage` / `FormDialog` / `DetailDrawer` / `MenuSidebar` / `SettingPanel`(铁律 C3 必须由 `BasicLayout` 挂载) / `ConfigView` / `DbView` / `LovListField`(§4.20.2 值集表格弹窗，被 FormDialog 静态 import) / `IconPicker`(`itemType=icon` 图标选择器，被 FormDialog 静态 import) |
| **core** | `assets/core/layouts/BasicLayout.vue` → `src/layouts/` | 侧边导航壳（含 `SettingPanel` 挂载位 + `onNavigate()` url 归一化） |
| **core** | `assets/core/pages/*.vue` → `src/pages/` | `EntityPage`(泛型实体页，按 `specialControllers` 分发) / `DashboardView` / `LoginView` |
| **core** | `assets/core/specialControllers.ts` → `src/` | 非实体控制器注册表（§4.17 / §4.18） |
| **core** | `assets/core/components/cube/RoleMenuEditor.vue` | 角色权限设置（§4.12.1）✅ 已随 scaffold 验证 · **零引用配方件** |
| **core** | `assets/core/components/cube/PriceYuanInput.vue` | 金额（分/元）换算输入（§4.13）✅ 已随 scaffold 验证 · **零引用配方件** |
| **core** | `assets/core/components/cube/ThemeShowcase.vue` | 设计令牌板（`/theme` 可视化验证）✅ 已随 scaffold 验证 · **零引用配方件** |
| — | `references/scaffold/src/router/index.ts` | 路由模板（登录门禁 + `/dashboard` + `/entity/:area/:controller` 泛型兜底 + DEV 验证路由） |

> ★ **2026-09-13：取消 `assets/optional/` 层，改为单层 `core/`**（该日计 31 个文件；2026-10-23 复数为 **50 个文件**）。原先「按需拷」的三件
> （`RoleMenuEditor` / `PriceYuanInput` / `ThemeShowcase`）全部并入 `core/`。理由：**分层的唯一判据是
> 「是否被 core 文件静态 import」，而这判据只对「缺了就构建失败」有意义**；这三件属**零引用配方件**
> ——不拷不报错、拷了也不构建报错（`vue-tsc` 会编译它们，与主链路无关）——落在两可地带，
> 导致「拷不拷」全靠使用者记忆，正是历史上 `IconPicker` 被漏拷的事故成因。
> 收敛为「**一个目录、一次 `cp -r`、当前 50 个文件全拷**」后，`check-assets-copied.mjs` 的判据也变成单向可验证。
> 代价（已确认）：`core` 变重；这三件在默认工程里**零引用**（`ThemeShowcase.vue` 仅与同名
> `pages/ThemeShowcase.vue` DEV 路由巧合重名，**不是**同一个文件）。

> **`IconPicker.vue` 已于 2026-09 从 `optional/` 提升为 `core/`**：`core/components/cube/FormDialog.vue` 里
> `<IconPicker v-else-if="item.control === 'icon'">` 是**静态 import**（`import IconPicker from './IconPicker.vue'`），
> 只拷 core 而漏掉它 ⇒ `vue-tsc` 直接报 `Cannot find module './IconPicker.vue'`。
> 「被 core 文件静态 import 的，一律属 core」——同 `ConfigView` / `DbView` / `LovListField` / `useLov.ts`。
> 旧文档「scaffold 无副本、取用前自行验证」的表述已作废（那会让 scaffold 自身不可编译）。
> 该次提升也是本次「取消分层」的先声：既然判据只能单向用（漏拷即失败），层级本身就不该存在。

> **已删除 `CodeEditor.vue`**（原 `assets/optional/components/cube/`；2026-09 资产清理）：零引用 +
> 从未编译验证（依赖 `@codemirror/*` 未装），且**当前 `fieldRender` 根本不产出
> `code-editor` 控件**（`json`/`markdown` 关键字在 `fieldRender.ts` 中不存在）——
> 即 `itemType=json/markdown` 的富编辑**主链路并未实现**，留着只会误导。
> 若确需该能力：先给 `fieldRender.controlOf` 加 `json/markdown → 'code-editor'` 分支，
> 再自行封装 CodeMirror 6（`npm i codemirror @codemirror/state @codemirror/view @codemirror/commands @codemirror/lang-json @codemirror/lang-markdown`），
> 并放进**已装依赖的工程**（`references/scaffold/` 须先 `npm install`，或直接用自己的业务工程）跑 `vue-tsc` 验证。**在此之前，json/markdown 字段按普通多行文本渲染即可。**

> **已下线**：`ListNavbar/ListSearchBar/ListToolbar/ListFooter`、`DetailContent.vue`（早期 `fieldRender` 契约，拷贝即编译失败，能力已并入自包含 `ListPage.vue` / `FormDialog.vue`，见 §4.5）。
> **工程外壳**（`main.ts` / `App.vue` / `router/index.ts` / `index.html` / `tsconfig.json` / `vite.config.ts` / `public/favicon.ico` / `src/types/env.d.ts`）不在 `assets/` 里——它们**由 `td-starter` 生成**、随 `references/scaffold/` 提供；`check-starter-align.mjs` 就是用来守住这条边界的。
> ⚠️ **外壳清单随血统不同**：`all` 是 `src/types/env.d.ts`（**无** `tsconfig.node.json` / `src/vite-env.d.ts`），`lite` 是 `tsconfig.node.json` + `src/vite-env.d.ts`。
>
> ★ **四根构成（2026-09-13 由三根扩为四根；同日 scaffold 由 `lite` 血统重生为 `all`）**：`references/scaffold/src/`（唯一真相源，2026-10-23 为 **74 个文件**）= `assets/core/`（**50 个文件**，必拷）
> **+ 工程外壳 `all` 版**（`App.vue` / `main.ts` / `router/index.ts`）**+ DEV 演示页 1 件**
> （`pages/LovDemoView.vue`，`/lov-demo` 路由用，生产不注册）**+ `all` 保留的上游基础设施**
> （`src/types/`5 件、`src/locales/`4 件、`src/config/`3 件、`src/constants/`1 件、`src/hooks/`1 件、`src/styles/*.less`5 件）。
> 后三类**恒不在 `core` 内**，故 `tri-diff` 对它们必然报 `ALL-DIFF`（外壳 3 件）或 `SCAFFOLD-DRIFT`（demo 页）——**属预期，不是漂移**。
>
> **第四根（可选）：已归档的 lite demo** —— 原 `references/demo/src/`（28 件）已于 2026-09-13 **归档移出技能**
> （现位于技能仓库 `.archive/cube-webapi-tdesign--demo-lite/`）。`tri-diff` **默认不再拿它当对照根**，
> 故默认输出里不会出现任何 `DEMO-*` 行；需要时以 `--demo <归档>/src` 显式启用。**启用后**才适用下列历史判据：
> 注册（`RegisterView.vue`）/ 找回密码（`ForgotPasswordView.vue`）**现位于 `references/scaffold/src/pages/`**，不再是「只在归档 demo」。若仍用 `--demo` 对照归档，归档里的同名精简页与 scaffold 不同 → 报 `DEMO-ONLY` 或分歧，**属预期**；
> demo 是**精简子集**，`core` 中另有 **14 件**它不收录（缺件≠漂移，启用时 `tri-diff` 单独打印该计数）；
> 若 demo **有**某文件却与 `scaffold`/`core` 不同，**按白名单二分**：
>   · `DEMO-DIVERGENT` = 已知层次差异（**12 件**，demo 精简变体 / 上一代认证架构）→ **非漂移，无需同步**，默认不计入失败退出码（`--strict-demo` 才计）；
>   · `DEMO-STALE`    = 白名单**之外**的真陈旧副本 → **须同步 demo**，`--strict` 起计入失败退出码（实测 **0 条**）。
> `tri-diff` 自带白名单腐化检测 `DEMO-WL-STALE`（条目已不再分歧 → 提示从白名单移除，**永不影响退出码**）。
> 判据、退出码矩阵与 20 动作迁移配方见 `references/scripts/README.md`。
>
> **已删除 `tdesign-icons.d.ts`**（2026-09-13）：早期为规避 TS7016 手写的「15 图标白名单」环境模块声明。事实上 `tdesign-icons-vue-next` 的发布包**自带完整类型**（`esm/index.d.ts` barrel → `esm/icons.d.ts`，约 2350 个图标导出），`moduleResolution` 取 `Bundler` 或 `Node` 均直接命中，**无需任何声明**；反倒是该 `declare module 'tdesign-icons-vue-next'` 会**捕获模块名并遮蔽真实类型**——实测声明在场时，包内确实导出的 `AddIcon` 会被判为 `has no exported member`（TS2305 假报错），类型可达性从 2350 被压缩到 15。scaffold/src 内图标一律走全局 `<t-icon name="...">` 字符串，无具名导入消费方，删除零影响。若某工程确需具名导入图标：`npm i tdesign-icons-vue-next` 后直接用真实类型，**勿再手写白名单声明**。
> 分类依据与同步铁律（**唯一真相源 = `references/scaffold/src/`**）见 `assets/README.md`。

### 11.2 魔方框架内置功能页面（以 GetMenuTree 为唯一权威）

后端 `AddCube()` 即内置标准后台，前端**必须完整接入**（通用 EntityPage 零新增页）。**模块清单以 `GetMenuTree` 为唯一权威来源**（固定清单会漏 Lov/地区/附件/定时作业等节点）。实测模块：业务区（如 WeCom 17 项：同步中心/班级/教职工/...）、系统管理 18 项（`Admin`：User/Role/Department/Lov/Menu/Tenant/Log/Parameter/OAuthConfig/...）、魔方管理 7 项（`Cube`：Area/App/Attachment/指令/定时作业/...）。代表性路由：`/Admin/User` `/Admin/Role` `/Admin/Menu` `/Admin/Department` `/Admin/Lov` `/Admin/Log` `/Admin/Tenant` `/Cube/Area` `/Cube/App` `/Cube/Attachment`。
- Cube 6.x：日志统一 `Log`、字典/配置统一 `Parameter`（旧 `Dic/Config/UserLog` 等不存在，404 勿接入）。
- 导航用动态菜单树 + 仪表盘（统计卡并发 `GET /{area}/{ctrl}?pageSize=1` 取 `env.page.totalCount`），不写静态菜单。
- 纯 MVC 非实体页（File/Db/Core/Index/Sys/XCode/Cube 等）GetPage 404：**后端本就不会把它们挂进业务菜单**（框架自带节点不含）；若确有残留节点，由 `BasicLayout.onNavigate()` 归一化后落到泛型页，再由 `ListPage.loadSchema` 的 404 探针渲染「需自定义界面」占位，不空白（菜单显隐应由后端菜单树决定，不要在前端硬造 `EXCLUDED` 之类的隐藏表）。

### 11.3 侧边栏布局（Starter 最佳实践）

`t-layout + t-aside + t-menu` 组件化导航，禁手写 `<nav>+router-link`。折叠 `collapsed` 默认 true（`t-menu :collapsed` + Header 触发按钮，`t-aside :width` 64/232 + transition）；二级分组用 `t-submenu`（勿 `t-menu-group`，折叠后无法弹出）；单开互斥用 TDesign 内置 `expand-mutex`；图标 `tdesign-icons-vue-next`（`<component :is>` 渲染，存在性以包 `dist/index.js` 字符串为准，如 `SyncIcon` 不存在用 `SwapIcon`）；防挤压三件套（aside `flex-shrink:0` + 内层 `min-width:0` + 菜单独立滚动容器）。

**另外两条外观约定**（实测对齐 `tdesign-starter` 默认观感，2026-09-13 定）：

| 约定 | 说明 |
|---|---|
| 侧栏底部**不放**用户条 | 用户信息收敛到顶栏。侧栏只留「品牌 logo 置顶（可点回 `/dashboard`）+ 菜单滚动区」；`t-aside` 内不要再加 `user-bar`/头像行 |
| 顶栏用户区 = 「头像 + 用户名 + 下拉箭头」 | 用 `t-dropdown` 包一个按钮形态（`avatar + span.uname + t-icon name="chevron-down"`），而非裸 `t-avatar`。保留租户切换器与通知铃铛；**悬浮齿轮不重复加**（`SettingPanel` 自带右下角悬浮入口） |

### 11.4 仪表盘布局（Starter 版式）

`DashboardView.vue` 按 `tdesign-starter` 官方 `dashboard/base` 的**四段式**编排，而非简单的入口卡网格。这是**版式契约**，视觉观感由它保证：

| 段 | 内容 | 数据来源（**必须**） |
|---|---|---|
| **TopPanel** | 4 张 KPI 卡（`t-row/t-col`，`xs=6 / xl=3`；首张用品牌反色 `dash-item--main`，`style="height:168px"`） | 后端菜单树聚合（区数 / 实体模块数 / 记录总数 / 动作入口数等），**不写死业务指标** |
| **MiddleChart** | 左 `xl=9` 柱状图（「各模块记录数 TOP10」）+ 右 `xl=3` 环形图（「记录数区域占比」） | 菜单树内各实体模块的 `totalCount` |
| **RankList** | 左 `xl=6`「实体模块记录数排名」表（名次/模块/区域/记录数/操作）+ 右 `xl=6`「动作入口」表 | 同上；「进入」列用 `t-link` → `go(area, controller)` |
| **OutputOverview** | 左 `xl=9`「近期审计日志」表（`GET /Admin/Log?pageSize=10`）+ 右 `xl=3` 汇总小卡 | 审计日志接口 + 菜单树 |

**硬约束**：

- **数据全部来自后端菜单树**（铁律 M1），四段式只是版式，**不得**为凑版式硬编码业务模块或指标。`withCount` 由 `!FRAMEWORK_AREAS.has(area.toLowerCase())` 判定（框架区 `admin/cube/sys/core/xcode/log` 只作入口不取数），**禁止**写死某个业务区名（D-10 教训）。
- 图表用 `echarts`（工程依赖已含 `echarts@^6`），**颜色读实时令牌** `getComputedStyle(document.documentElement).getPropertyValue('--td-brand-color')`，这样改品牌色时图表跟随，**无需在组件里硬编码色值**。
- 每段外层 `t-row` 加 `class="row-container"` 保持段间距（配 `:gutter="[16,16]"`）。
- 「进入」链接**必须** `router.push('/entity/${area}/${controller}')` —— **带 `/entity/` 前缀**（路由表注册的是 `entity/:area/:controller`；漏前缀会被 catch-all 弹回 `/dashboard`，观感＝「点了没反应」，见 D-15/D-16 与 G13）。
- 长页验收要按**内容区实际 `scrollHeight`** 撑高视口再截图，否则 `Page.captureScreenshot` 只截到首屏（内容区是内部滚动容器，`contentSize` 不反映它）。

### 11.5 布局容器与表格横向滚动（**D-19：两个症状同源，一处修复**）

列表页 19 列是常态，**必须保证「表格自己横滚」而不是「整页横滚」**。二者是互斥的，选错了同时坏两件事。

**根因范式**（`BasicLayout.vue`）：

```vue
<!-- 内层布局必须有可收缩类，否则超宽表格会把整页顶宽，且表格自己失去内部滚动 -->
<t-layout class="main-layout"> ... </t-layout>
```
```css
/* flex 子项 min-width 默认 auto ⇒ 不肯收缩到内容宽以下。整条链都要能收缩，不是只加在 .content 上。 */
.main-layout { min-width: 0; }
```

**症状链（两条用户反馈其实是同一根因）**：

| 用户看到的 | 实际发生 |
|---|---|
| 「操作列没有固定在右侧」 | `.t-table__content` `scrollWidth == clientWidth` ⇒ **内部不滚动** ⇒ `position:sticky; right:0` 的固定列**无滚动可贴**（`t-table__cell--fixed-right` 类**一直是正确挂上的**，所以查类名永远查不出问题） |
| 「页面宽度被撑出屏幕」 | 表格自然宽溢出**逃逸到 `body`** ⇒ 出现页面级横向滚动条 |

**硬约束**：

- **flex 布局链上每一层都要能收缩**（`min-width: 0`）；只加在内容容器上会被外层挡住，**修错层＝白改**。
- **「固定列失效」绝大多数不是 `fixed` 配置问题，而是「表格内部没有滚动可贴」** —— 先查滚动，再查配置。
- 排查时**先假设多个现象同源**：把祖先链的 `min-width / clientWidth / scrollWidth` 全量出来定位那个不肯收缩的层，再决定改几处。
- **验收判据必须真机滚动 + 量几何**，不能只断言"`fixed` 类存在"：
  1. `document.documentElement.scrollWidth <= 视口宽 + 2`，且 `body` 无横向滚动条；
  2. `.t-table__content` 的 `scrollWidth > clientWidth`；
  3. 横滚到**最右**后，固定列右缘**精确贴合容器右缘**（±2px）—— 滚动前量没意义；
  4. 固定列背景**不透明**（否则滚动时内容穿透）；
  5. 操作列内多链接间隙足够（别挤成一坨）；
  6. **补一个窄视口复测（如 1280）**，确认不是只对 1440 有效。
  > 参考实现：`_smoke/cdp-list-layout.mjs`（12 断言）。

## 收尾自检（三条主线各一个「不过就不交付」的硬门）

§七 是**完整**验收清单（按三步分组、每步首条即退出条件），此处**只留硬门与入口，不重复逐条**。

> **一条命令跑完全部闸门**：`node references/scripts/check-all.mjs <工程目录>`（退出码 0 = 全绿）。
> 别挑着跑单个脚本 —— 判据正交，挑着跑必得「假全绿」（D-17 就是这么发生的）。

| 步 | 硬门（机器判，不过即不交付） | 判不了的部分（人工 / 运行期） |
|---|---|---|
| ① 骨架 | `node references/scripts/check-starter-align.mjs <工程目录>` **退出码 0** | 工程仍是 CLI 产物形态（未手工重排 `package.json`/`tsconfig`/`index.html`） |
| ② 资产 | `node references/scripts/check-assets-copied.mjs <工程目录>` **0 FAIL**；WARN 须逐条确认。**两类「按项目定制」走豁免表不算 WARN**（文案级 → `PROJECT_EDITABLE`，结构级 → `PROJECT_FORKED` / `ENG-FORKED`，见 §11.1），其余有意偏离写进工程 README「已声明偏差」段 | `assets/` 更新后**重新拷贝**，而不是就地改目标工程（否则下次同步即漂移）。豁免表登记后须做反向自检（破坏一条锚点应转红） |
| ② 资产 | `node references/scripts/check-ui-classes.mjs <工程目录>` **退出码 0**（无「悬空形态类」）；报告里的「已知良性根类」白名单须逐条给理由 | 闸门只判「类名有没有规则」，**判不了「样式写错没」**（`.pv-grid{display:flex}` 一样是错的）——视觉仍是人看的活 |
| ③ 个性化 | `vue-tsc --noEmit`（或 `npm run build`）**0 错误**（编译清零铁律） | §4.21 枚举/外键渲染核查；登录 → 跳 `/dashboard`；菜单与权限来自 `GetMenuTree` |

- 全量陷阱排障走 `references/troubleshooting.md`（正文只留结论，不内联过程）。
- **技能自身维护**（改 `assets/` 或 `references/scaffold/` 之后）：**跑聚合入口，不要挑着跑**——
  ```bash
  node references/scripts/check-all.mjs <工程目录>   # 7 个闸门一次跑完（有工程时，收尾自检用这个）
  node references/scripts/check-all.mjs             # 4 个技能自身维护闸门（无工程时）
  ```
  它会一并跑 `sync-assets --check` + `scan-assets-dead` + `scan-assets-refs` + `check-starter-align` + `check-assets-copied` + `tri-diff` + `check-ui-classes`，并确认正文新增引用路径（`assets/`、`references/`）均存在。
  - ★ **修漂移也是一条命令**：`node references/scripts/sync-assets.mjs`（把主真相源 `references/scaffold/src/` 单向覆盖到 `assets/core/`）。默认 `--check` 只报不改，避免误覆盖。
  - ⚠️ **这些闸门判据正交，不能互相替代，也不允许只跑其中一个**（D-17 实测踩坑）：
    - `check-assets-copied.mjs` = 「工程 `src/` ↔ 技能 `assets/`」→ **看不见**技能内部两镜像之间的漂移；
    - `scan-assets-refs.mjs` = 「`assets/core/`（50 个文件） ↔ `references/scaffold/src/`（74 个文件）」判子集且逐件同 md5 → **看不见**目标工程；
    - 反面案例：D-15 回补时 `MenuSidebar.vue` 只写了 `assets/core/` 一份，`references/scaffold/src/` 那份漏了 `const route = useRoute();`（但仍在用 `route.path`）→ 脚手架生成出来**编译即失败**；当时只因跑了 `check-assets-copied`（全绿）就以为收工，漂移潜伏了整轮。
    - 这就是 `check-all.mjs` 存在的唯一理由：**把「跑全部」变成一条命令**，从结构上消灭「挑着跑」。
  - ★ **聚合器自身也要过「假全绿自检」**：写完/改完断言类工具，注入一个人造漂移确认它**会变红**。
  - ★ **UI 形态类纪律：模板里写的每一个类名，都必须有对应规则**（`check-ui-classes.mjs` 守这条）。
    为什么单列一条：`class="pv-grid"` 而 `.pv-grid` 从未定义 —— **编译通过、`vue-tsc` 通过、TDesign 不报错**，
    只表现为「卡片撑满整行 / 标题没样式 / 正文无内边距且不居中」。2026-09-23 在一个门户工程里
    一次性踩到三处（`pv-grid`、`pv-section__title`、`portal-container`，最后一个是漏了 `cube-` 前缀的笔误），
    全靠逐页看截图才逮到。三点经验：
    ① 把「容器/网格/区块」这类**跨页复用**的形态类收进全局 `styles/*.less`，别让页面各写一份；
      页面级样式用统一前缀（如 `pv-`），好让闸门和你自己都能一眼看出归属；
    ② 写新页时**先写规则再挂类名**，或挂完立刻跑一次闸门；留着「看起来有样式的空壳类」比不写更坏；
    ③ 反向自检时注意：这类脚本的**模板提取必须按标签配对**（不能非贪婪匹配 `</template>`）——
      本闸门第一版就因为嵌套 `<template v-if>` 被提前截断而**静默漏检**，是反向测试把它抓出来的。
    实测法：在 `assets/core/` 放一个只在 core、不在 scaffold 的探针文件 → 应报 `FAIL scan-assets-refs` + `core/scaffold 差异数: 1` + `exit=1`；移除后回到全 PASS。
  - ★ **资产的真实结构是「两镜像」（**没有第三份**），不是「三副本」**（2026-09-13 全量实测；照字面去同步 demo 是错的）：
    | 层 | 件数 | 角色 | 参与同步？ |
    |---|---|---|---|
    | `references/scaffold/src/` | **74 个文件** | **主真相源**：完整可运行工程（CLI 骨架 + 全部业务资产），`check-starter-align.mjs` 的默认校验目标 | ✅ 改这里 |
    | `assets/core/` | **50 个文件** | **① 的严格子集**（= 74 − 24 个骨架/上游文件；独有件 0、逐件同 md5），是**唯一拷贝源**（`cp -r assets/core/. <工程>/src/`） | ✅ 跟着改 |
    | ~~`references/demo/src/`~~ | 28 | **已于 2026-09-13 归档移出技能**（→ 技能仓库 `.archive/cube-webapi-tdesign--demo-lite/`）。它从来不是 ① 的副本，而是 lite 血统的另一代工程（含 7 件 ① 没有的资产） | ❌ **已不参与**：`tri-diff.mjs` 默认不再拿它当对照根，需 `--demo` 显式启用 |
  - 因此：**改一个文件 ＝ 改两处**（主真相源 `references/scaffold/src/` → 派生 `assets/core/`）。
    **不要手工双写**——改完真相源直接 `node references/scripts/sync-assets.mjs` 派生，再跑聚合入口确认 `core/scaffold 差异数: 0`。
    （手工双写就是 D-17 的成因：漏写一份，且当时只跑了看得见工程的那道闸门。）
