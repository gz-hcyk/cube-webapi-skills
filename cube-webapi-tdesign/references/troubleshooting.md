---
name: troubleshooting
description: cube-webapi-tdesign 前端排障手册 —— 契约/渲染/树形/表单/工程全量陷阱（症状→根因→修复→assets 指针）。SKILL.md 只保留最高频警示（§六），遇到其余异常先查本文件：按下方 9 组目录定位症状组，再读对应条目。
---

# Troubleshooting —— 前端全量陷阱手册（按主题分组）

> 本文件收纳原 SKILL.md「常见陷阱」节（旧 §七，现 SKILL.md §六 精选版）全部条目（**保真**）。排障路径：**先看每组标题列表（症状关键词）→ 命中再读对应条目全文**。文内 `§4.x`/`§10.x` 指 SKILL.md 章节；`见 §七` 类自引用均指**本文件内其他条目**；`assets/` 指技能 assets 目录（拷贝模板源）；`lite-demo`（lite 血统最小可运行示例工程）**已于 2026-09-13 归档移出技能**，现位于技能仓库 `.archive/cube-webapi-tdesign--demo-lite/`——它从来**不是** scaffold 的同步目标（认证架构为上一代形态，store 内联在 `api/auth.ts`；独占资产仅注册/找回密码两页）。**下文历史条目中的「（已归档）lite-demo/」即指该归档，技能内已无此目录，读到该前缀时按「历史记录」理解，勿当作可拷贝的资产路径。**多数条目已注明修复落地的资产文件，表示该坑在 `assets/` 模板中已按正确做法实现，仅当自定义改动破坏约定时回查。


## G1 后端契约与权限（前端需消费的后端事实）

**目录**：
- Int64 精度
- GetPage 不含行数据
- 前端权限≠后端鉴权
- 只读控制器
- 自定义权限位
- 多租户漏带头
- 登录端点契约有两套形态并存（高频坑：端点 + 字段名完全不同，禁混用）
- 登录/注册的 `category` 必须是枚举整数，不能是字符串（高频坑，实测 `code:-2`）
- 登录返回令牌字段是 snake_case，前端读 camelCase 会拿不到 token 误判「登录失败」（高频坑）
- ⚠️ `GetPage` 五段式契约（`list`/`addForm`/`editForm`/`detail`/`search`）
- 6.15 行 JSON 已是 camelCase；GetFields.name 仍是 PascalCase（不要混成一种大小写）
- 登录契约以《Doc/Api/认证接口设计.md》为权威，SPA 用 `/Auth/Login`（非 `/Admin/User/Login`）（高频坑：端点偏差会静默登录失败）
- 后端契约不要猜：从 NuGet 包 dll 反射导出枚举值与模型字段（权威实证方法，可复用工作流）
- 前端必须完整覆盖 NewLife.Cube 框架自带系统管理模块（避免"前端只做业务页、漏掉框架自带后台"）

**条目全文**：

- **Int64 精度**：主键/大整数以**字符串**传输与回填，表单 `t-input-number` 注意类型，避免 JS 精度丢失。

- **GetPage 不含行数据**：`GetPage` 只给 schema，行数据要再调 `Index()`；别把 `GetPage.data` 当列表。

- **前端权限≠后端鉴权**：按钮隐藏只是体验，后端 `[EntityAuthorize]` 才是真正闸门；别因"按钮藏了"就省略后端权限。

- **只读控制器**：`ReadOnlyEntityController` 无写接口，`setting.isReadOnly=true`，前端应隐藏新增/编辑/删除按钮（`ListPage` 已按 `setting` 处理）。

- **自定义权限位**：后端用 `(PermissionFlags)16/32` + `[DisplayName]` 在动作级 `[EntityAuthorize]` 拦截；前端若按位隐藏业务按钮，权限位数据可由 `GET /api/Auth/Info`（AuthController.Info，返回用户+权限位）或 `GetPage`/`菜单树` 下发。

- **多租户漏带头**：切换租户后必须刷新数据，否则看到的是旧租户数据或 403。租户头来源见铁律 **L4**——登录响应头 `X-Tenant` 捕获持久化后由拦截器注入，**登录页与注册页均不提供租户选择**（放了就是设计缺陷：用户填错 Code 立即 403 或落到错误数据域；注册页更甚——新用户根本无从得知租户 Code）。

- **登录端点契约有两套形态并存（高频坑：端点 + 字段名完全不同，禁混用）**：落地前**必须用 `curl` 探真实后端**确定形态，文档与旧契约都不可盲信。
  - **形态 A（当前版本 AuthController，SPA 推荐，本项目实测）**：`POST /Auth/Login` + `GET /Auth/LoginConfig` + `GET /Auth/Challenge` + `POST /Auth/Refresh` + `/Mfa/*`（**均不带 `/api` 前缀**）；请求体 `{ username, password, category(枚举整数), remember, challengeId, captchaId, captchaCode }`；响应信封 `code/message/data`，`data` 令牌键名实测 **snake_case**（`access_token`/`refresh_token`/`expire_in`，另有 `token_type`/`scope`）——走 `normToken` 三向兜底。
  - **形态 B（老版 MVC 皮肤 / SSO 回调）**：`POST /api/Admin/User/Login`，入参 `{ userName, password }`，返回 OAuth 风格信封 `data.access_token`（含 `token_type/expire_in/refresh_token/scope`）。
  - **差异清单（切换形态时三处要同步改，缺一即静默失败）**：端点前缀（`/Auth/*` ↔ `/api/Admin/*`）、用户名字段（`username` ↔ `userName`）、是否带 `category` 枚举整数、响应令牌键名（snake/camel/Pascal 三向归一）。菜单树在 6.15.2026.901 上两个端点都可用、但**族不同**：`GET /api/Admin/Index/GetMenuTree`（区域族）为 200，写成不带 `/api` 的 `/Admin/Index/GetMenuTree` 为 404；另有 `GET /Cube/MenuTree`（根族，**不能带 `/api`**，带登录态 200、匿名 302 跳登录页）。按用途选：只做导航用前者；要隐藏页/授权矩阵用后者（前者子级已按 `Visible` 过滤）。Mock 若仍兼容无前缀别名，只当历史兼容，前端不要再发无前缀路径。

- **登录/注册的 `category` 必须是枚举整数，不能是字符串（高频坑，实测 `code:-2`）**：`/Auth/Login` 的 `LoginModel.Category`、`/Auth/Register` 的 `AuthRegisterModel.Category` 都是枚举 `NewLife.Cube.Enums.AuthCategory`（`Password=0 / Mobile=1 / Mail=2 / OAuth=3`）。**魔方后端未注册 `JsonStringEnumConverter`，System.Text.Json 只接受整数**：传 `''`（空串）或 `'Password'`（枚举名）均被拒，返回 `{"code":-2,"fieldErrors":[{"field":"$.category","error":"The JSON value could not be converted to NewLife.Cube.Enums.AuthCategory..."}]}`。前端必须定义 `export enum AuthCategory { Password=0, Mobile=1, Mail=2, OAuth=3 }`，登录传 `category: AuthCategory.Password`、验证码登录传 `AuthCategory.Mobile`/`AuthCategory.Mail`、注册 `category: payload.category ?? AuthCategory.Password`（**禁止裸字符串 `'mobile'`/`'mail'` 或魔法数字，统一走枚举**）。`assets/core/stores/auth.ts`（`AuthCategory` 枚举 + `loginWithPassword`/`loginWithCode`/`registerUser`）已按此修正。

- **登录返回令牌字段是 snake_case，前端读 camelCase 会拿不到 token 误判「登录失败」（高频坑）**：魔方后端字段命名不统一——错误信封与 `LoginConfig` 是 camelCase（`code`/`message`/`data`），但登录成功的 `data` 令牌对象实际是 **snake_case**：`access_token`/`refresh_token`/`expire_in`（实测真实后端 `/Auth/Login` 返回即如此）。前端若只读 `d.accessToken`，`d.accessToken` 为 `undefined` → `loginWithPassword` 走 `throw new Error(r.message || '登录失败')` → 后端明明成功却提示失败且不跳转。必须在 auth store 边界用 `normEnv`/`normToken` 三向归一化（兼容 snake/camel/Pascal 任意形态）：`accessToken = o.accessToken ?? o.AccessToken ?? o.access_token ?? ''`、`refreshToken = o.refreshToken ?? o.RefreshToken ?? o.refresh_token ?? ''`、`expireIn = o.expireIn ?? o.ExpireIn ?? o.Expire ?? o.expire_in ?? 0`；信封 `code` 兼容 `r.code ?? r.Code`、`message` 兼容 `r.message ?? r.Message`、`data` 兼容 `r.data ?? r.Data`。`assets/core/stores/auth.ts` 与 `（已归档）lite-demo/src/api/auth.ts` 的 `loginWithPassword`/`loginWithCode`/`verifyMfa`/`refresh` 已统一 `normEnv`+`normToken`（三向）。**注意**：不要盲信某版文档写的 `data.accessToken`(驼峰) 或 `AccessToken`(Pascal)——不同后端版本形态不一致，靠归一化兜底，不靠单一字段名。

- **⚠️ `GetPage` 五段式契约（`list`/`addForm`/`editForm`/`detail`/`search`）**：各段**已按场景裁剪**——`addForm` 不含主键/只读/审计字段、`detail` 由后端剔除主键与审计、`search` 段给出的就是**后端真实查询参数名**（如 `Student` 的 `ClassID`，而 list 只暴露虚拟列 `ClassName`），正好替代手工 `searchParamMap`；表单新增走 `addForm`、编辑走 `editForm`。`useEntityResource.loadSchema` 将五段存入 `schema`，`ListPage` 分别消费。**注意（2026-10-04，Cube 6.15.2026.901）**：实体**行** JSON 键已是 camelCase（`id`/`categoryID`/`purchasedDate`）。`GetFields`/`GetPage` 列定义里的 `name` 取值仍是 PascalCase（`Id`/`CategoryName`，`mapField` 如 `CategoryID`）。`http` 层**没有**全局 `camelize`，所以更早版本若仍回 PascalCase 行，键会原样到达；`useEntityResource.normalizeRows` 只在发现大写开头的 key 时才拷贝，camelCase 行是幂等的。前端提交时 `toPascal` 把 camel 载荷还原为 `mapField` 真实列名。`Lov/Meta` 的 `data.meta`/`data.inlineEnums` 与内联枚举字典键不要再套一层全局 camelize。

- **行 JSON 与 `GetFields.name` 不是同一种大小写（6.15.2026.901 实测）**：`GET /api/{area}/{controller}` 的行键是 camelCase（`id`/`name`/`categoryID`/`purchasedDate`/`createTime`）。`GetFields` 的 `name` 取值仍是 PascalCase（`Id`/`Name`/`CategoryName`，不是全大写 `ID`）。更早版本的行键可能是 `ID`/`ParentID`/`CreateTime`。`http` 层没有全局 `camelize`，PascalCase 行会原样到达；`normalizeRows` 是行数据的唯一归一入口（camelCase 输入幂等），`buildTree` 内的 `camel(k)` 同理。不要按旧句把 6.15 的行改回 PascalCase。朴素「仅小写首字母」会把 `ID`→`iD`、`URL`→`uRL`、`ParentID`→`parentID` 的 `ID` 部分错成 `iD`，污染 `t-table row-key="id"`、列 `colKey`、外键回显与 `buildTree` 父子链接，表现为「表没树状显示 / 外键列显示原始 ID / 主键取不到」。**正确做法**：① `camel(name)` 用正则 `/^([A-Z]+)([a-z].*)?$/` 处理纯大写缩写（`ID/URL/IP`→`id/url/ip`，无后缀直接小写；有后缀 `ParentID`→`parentID`）；② `useEntityResource.normalizeRows(rows)` 在 `loadData/loadAll/getById` 处把**行 key 统一归一为 camelCase**（仅当检测到含大写开头 key 才真正拷贝，camelCase 数据原样返回）；列定义、`row-key`、`buildTree`、`FormDialog` 回填全部据此一致。`assets/core/api/useEntityResource.ts`（`camel`/`normalizeRows`）、`assets/core/api/fieldRender.ts`（`buildTree` 内 `camel(k)` 归一）已落地。

- **登录契约以《Doc/Api/认证接口设计.md》为权威，SPA 用 `/Auth/Login`（非 `/Admin/User/Login`）（高频坑：端点偏差会静默登录失败）**：该文档明确——**当前版本 SPA 登录接口是 `POST /Auth/Login`**（不带 `/api`，由 `AuthController` 提供）；`/Admin/User/Login` 仅**保留**给 MVC 皮肤与 SSO 回调，**不是** TDesign SPA 的登录端点。请求体 `username` 与 `userName` 在 6.15 上都能绑定（模型绑定不区分大小写，2026-10-04 两条都 HTTP 200）；前端表单字段用 `username`。**响应令牌字段名不统一（snake/camel/Pascal 都可能）**：真实运行的后端 `/Auth/Login` 返回 **`data.access_token` / `data.refresh_token` / `data.expire_in`**（snake_case），而文档/旧版契约可能写 `accessToken`/`AccessToken`（驼峰/Pascal）。**不要硬编码单一字段名**，统一在 `normToken` 三向兜底（`o.accessToken ?? o.AccessToken ?? o.access_token`）。密码登录是否走 Challenge-Response 严格以 `LoginConfig.security.challengeRequired` 为准（`true`=加密/`false`=明文），不要环境假设。登录页 `onMounted` 须拉 `GET /Auth/LoginConfig` 取 `name`/`copyright`/`login`(开关)/`oAuth`（兼容旧键 `oauth`）/`security`，按开关渲染密码/短信/邮箱 Tab、忘记密码、OAuth、注册、版权。MFA：`code=0 & 无 accessToken & message 以 mfa_required: 开头` → 进 `/Mfa/Verify` 二步验证。**正确做法**：`assets/core/stores/auth.ts` + `assets/core/pages/LoginView.vue`（= `references/scaffold/src/pages/LoginView.vue`，**全特性登录页模板**，15512 B）已按此契约落地（`normToken` 三向归一）；⚠️ **不要拿 `（已归档）lite-demo/src/pages/LoginView.vue` 当模板**——那个只有 83 行、仅 Challenge 一条链路，是精简示例（`DEMO-DIVERGENT`）。改登录相关代码时**勿回退**到旧 `/Admin/User/Login`+`userName` 写法（那是已被取代的旧约定）。若你的真实后端确为老式 `Admin/User/Login`+`access_token`，则**以后端为准**，但需显式标注、不要混用两套字段名。

- **后端契约不要猜：从 NuGet 包 dll 反射导出枚举值与模型字段（权威实证方法，可复用工作流）**：魔方后端契约的三处关键事实（`AuthCategory` 只收整数、`LoginModel` 精确属性集、令牌实体字段命名）都是靠此法一次性确定的，比反复试错接口快一个数量级。当后端源码不可得、只有 NuGet 包时，用 **`System.Reflection.Metadata`（`PEReader` + `MetadataReader`）直接读 dll 元数据**——**切勿**用 `Assembly.LoadFrom`（目标框架/依赖不匹配会直接抛异常）：
  ```bash
  mkdir -p /tmp/enumdump && cd /tmp/enumdump
  cat > enumdump.csproj <<'EOF'
  <Project Sdk="Microsoft.NET.Sdk">
    <PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework></PropertyGroup>
  </Project>
  EOF
  # Program.cs 要点：
  #   var md = new PEReader(File.OpenRead(dll)).GetMetadataReader();
  #   枚举：遍历 TypeDefinitions，字段含 "value__" 即为枚举；跳过 value__，
  #         用 fd.GetDefaultValue() + md.GetConstant() 读常量（Int32 用 BlobReader.ReadInt32）
  #         → 得 AuthCategory: Password=0, Mobile=1, Mail=2, OAuth=3
  #   模型：打印 td.GetProperties() 的属性名
  #         → 得 LoginModel: Category/Username/Password/Remember/ChallengeId/Pkey/CaptchaId/CaptchaCode
  dotnet run
  ```
  dll 路径：`~/.nuget/packages/newlife.cube.core/<版本>/lib/<tfm>/NewLife.Cube.dll`。
  **关键推论（决定前端怎么写）**：若 dll 中**未注册 `JsonStringEnumConverter`**（魔方默认即如此），`System.Text.Json` 对枚举**只接受整数**——传 `"Password"` 或 `""` 一律 `code:-2` + `The JSON value could not be converted to ...`；前端**必须**定义 `export enum AuthCategory { Password=0, Mobile=1, Mail=2, OAuth=3 }` 并传整数。
  **注意**：dll 反射给出的是**程序内的 C# 属性名**（PascalCase），**不等于** HTTP 上的 JSON 键名——本项目实测 C# 是 `AccessToken`，实际 HTTP 却是 `access_token`。故 dll 反射用于确定**枚举值、字段有无、请求模型结构**（高可信），而**响应 JSON 键名必须抓真实 HTTP 响应确认**（见上一条 stale/normToken 陷阱）。两者互补，不可互替。

- **前端必须完整覆盖 NewLife.Cube 框架自带系统管理模块（避免"前端只做业务页、漏掉框架自带后台"）**：Cube 6.x 经 `AddCube()` 自动注册一组标准后台模块（Area=`/Admin` 与 `/Cube`），后端已就绪但前端常漏接。经实测可达的实体模块共 **9 个**（均为 `EntityController<T>`、返回完整 GetPage 五段式、可直接复用通用 `EntityPage` 零新增代码）：`/Admin/User`(用户)、`/Admin/Role`(角色)、`/Admin/Menu`(菜单)、`/Admin/Department`(部门)、`/Admin/Parameter`(参数/字典)、`/Admin/Log`(审计日志)、`/Admin/OAuthConfig`(OAuth 配置)、`/Admin/Tenant`(租户)、`/Cube/App`(应用)。Cube 6.x 已精简：**日志统一为 `Log`、字典/配置统一为 `Parameter`**，`Dic`/`Config`/`UserLog`/`VisitLog`/`TaskLog`/`RoleMenu`/`ModelNote`/`File`/`Stat`/`Index` 等返回 404（无需接入）。**接入方式**：只在 `BasicLayout` 菜单加"系统管理"组挂这 9 个链接（Area 大小写敏感：`/entity/Admin/User` 非 `/entity/admin/User`），通用 `EntityPage`（`/entity/:area/:controller`，props:true）直接消费 GetPage。**登录后首页应是系统仪表盘**（统计概览：并发 `GET /{area}/{controller}?pageSize=1` 取 `env.page.totalCount`），而非停在业务页。  **Swagger 路径**：NewLife.Cube 的 Swagger UI 默认 `/Swagger`，但若后端 `Program.cs` 仅 `AddCube()` 未显式 `UseSwagger()`/`UseSwaggerUI()`，则 `/Swagger` 返回 404——需后端补 `app.UseSwagger(); app.UseSwaggerUI(c=>c.RoutePrefix="Swagger")` 并重启才可达；"通用挂载"可用接口探测等价确认，不依赖 Swagger。

- **⚠️ FileController 有 JSON 端点，但 Index 是否返回真实文件列表取决于框架版本（版本敏感，2026-11-05 反射+提交历史实证）**：6.15.2026.901 的 `FileController : ControllerBaseX`，反射可见 `[Index, Upload, Download, Delete, …]` 等动作——**端点是存在的**。但源码提交历史显示 `Index` 在 GitHub master 的 `8edda30`（2026-08-06，统一 /api 前缀重构）~ `18b08e3`（2026-10-25，修复文件列表丢失）之间返回 **`Json(0,"ok")` 空壳**（动作 200 成功但丢文件列表），`18b08e3` 起才修复为返回实际列表。6.15.2026.901（约 2026-09 构建）正处于该区间——**所以旧结论「File 无 JSON 端点」对部分版本不准确，正确表述是「Index 端点存在但可能返回空壳」**。含义：① File 页能否 SPA 化取决于框架版本，**不能以"无端点"一概而论**；② 判断某版本行为时，优先用「GitHub 源码提交历史 + `~/.nuget/packages/newlife.cube/<版本>/lib/net8.0/NewLife.Cube.dll` 反射」双证据（方法见上条与 cube-page-catalog.md §六），不要拿单一版本的经验外推；③ 框架升级（≥ v6.16.2026.1027）后 File 列表页可能变成可接入的通用页，`specialControllers.ts` 的决策要**随版本重估**，不要把"该版本不可接入"写成永久结论。

**目录**：
- 代理 `/api` + `/cube`，切勿代理前端 SPA 路由 → GET 404
- 代理目标错配 → 登录/菜单 500
- 实体接口切勿写 `/api` 前缀 → 写了反而双前缀 404（铁律 H2，2026-09 口径反转）
- 编辑保存/删除 405 = 把主键放进了 URL path（高频坑，实测 405 Method Not Allowed）
- 加载失败要显式暴露，勿静默空白
- 详情/编辑必须「接口优先」取单条（数据一致性），列表 row 仅作即时展示/兜底
- `extractListPayload` 绝不读 `list` 键，`loadSchema` 绝不取内联数据（固定契约：GetPage 只返回元数据，数据行在其他接口）
- `rawHttp` 端点（`/Auth/*`、`/Mfa/*`）不带 `/api` 前缀，dev 代理须显式转发，否则登录 404（高频坑）

**条目全文**：

- **代理 `/api` + `/cube`，切勿代理前端 SPA 路由 → GET 404**：Vite `server.proxy` 配 **`/api`（后端接口）+ `/cube`（附件/图片资源）** 两条。真实后端所有接口（实体 + 登录 + 菜单）统一在 `/api` 下；上传接口返回的附件路径形如 `/cube/image?id=xxx.png`（`filePath`）是**后端资源前缀**，若不代理，浏览器会把 `/cube/image` 当 SPA 路由返回 index.html → 图片 404。前端菜单导航（如 `/Admin/User`、`/Sys/Config`）由 **Vue Router 在浏览器内**处理，是 SPA 路由，**不是 API 调用**——一旦为 `/Admin` 等前缀配了代理，浏览器硬刷新 `/Admin/User` 时该 GET 会被转发到后端，后端无此资源 → **404**（请求路径形如 `GET http://localhost:5173/Admin/User [404]`）。这是「登录能通、点菜单/硬刷新 404」的典型根因。正确做法：代理仅 `/api` + `/cube`；若需要 SPA 兜底在某深链硬刷新时不 404，确保 Vite `appType:'spa'`（默认）已开启，且这些路径未被任何 proxy 规则命中。默认 `secure:false` 已兼容本地自签证书。

- **代理目标错配 → 登录/菜单 500**：代理 `/api` 的目标必须指向**实际运行**的后端。Mock 演示默认 `http://localhost:3001`；对接真实后端设 `VITE_API_TARGET`。若目标写错端口（如后端未起、或 https 握手失败），前端会收到 **Vite 返回的 500**（不是 404），且耗时接近连接超时（数秒）。先确认后端在跑、端口正确，再改代理目标。

- **实体接口切勿写 `/api` 前缀 → 写了反而双前缀 404（铁律 H2，2026-09 口径反转）**：`src/api/http.ts` 导出**两个 Axios 实例**——实体 `http`（`baseURL: API_BASE`，`API_BASE = VITE_API_BASE || (SERVER_BASE ? \`${SERVER_BASE}/api\` : '/api')`，**已自带 `/api`**）与 `rawHttp`（`baseURL: SERVER_BASE`）。故**实体调用路径只写 `/{area}/{controller}`、绝不写 `/api`**：`useEntityResource` 的 `base` = `` `/${area()}/${controller()}` ``；`useLookups` 拉外键字典写 `/${a}/${ctrl}`，框架内置表（Dept/User/Role）回退 `/Admin/{控制器}`；`DbView`/`ConfigView`/`DashboardView`/`RoleMenuEditor` 同理。**误加 `/api` → 实际请求 `/api/api/{area}/{ctrl}` 实测 404**，典型表现：**列表空白、外键列只剩原始 ID、表单下拉为空**。反过来，**`getRaw`/`postRaw` 端点必须带 `/api`**（`rawHttp.baseURL === SERVER_BASE`，是后端根，不自动补前缀），如 `getRaw('/api/Admin/Index/GetMenuTree')`——**两者方向相反，勿混**。`assets/core/...` 与 `references/scaffold/src/...` 已按此修正。**落地后务必全量 `grep` `src` 中 `getApi(`/`postApi(`/`putApi(`/`deleteApi(`/`http.get(` 的调用，确认无 `/api/` 残留**。

- **编辑保存/删除 405 = 把主键放进了 URL path（高频坑，实测 405 Method Not Allowed）**：NewLife.Cube 官方契约（NewLife.CubeVue 前端 + ObjectController 源码证实）是 **修改 `PUT /{Area}/{Controller}`（主键在 body，不在 URL）**、**删除 `DELETE /{Area}/{Controller}?id=xxx`（id 在 query，不在 URL path）**——`add: post(url) / update: put(url, data) / remove: delete(url, params:{id})` 全部打**主路由**。若前端写成 `PUT /{base}/{id}`、`DELETE /{base}/{id}`（id 在 URL path），后端无此路由 → **405 Method Not Allowed**（AxiosError status 405，栈落在 `putApi`/`deleteApi`）。**正确做法**：`useEntityResource.update(id, row)` 发 `putApi(base, body)`（body 合并主键兜底：`if (body.id==null && body.Id==null) body.id = id`）；`remove(id)` 发 `deleteApi(\`${base}?id=${encodeURIComponent(String(id))}\`)`。`assets/core/api/useEntityResource.ts` 已按此修正。**注意**：这是「第三代 WebApi 主路由风格」；老版 EntityController（Insert/Update/Delete Action 命名）另当别论，落地前 curl 探后端 swagger 确认。

- **加载失败要显式暴露，勿静默空白**：`useEntityResource.loadSchema/loadData` 必须 `try/catch` 并把错误写入 `error` ref，列表页顶部用 `t-alert` 红色错误条展示「`/api/{area}/{controller}` + 失败原因」。否则「真实后端 `GetPage` 返回扁平 `fields` 而非五段数组」或「`schema.list` 为 `undefined` 致 `buildColumns` 抛错」时，页面会**静默空白**，用户只看到“右侧没数据”而无法定位。兼容策略见 §4.15 与 `assets/core/api/useEntityResource.ts` 的 `normalizeSchema`/`extractListPayload`（覆盖「五段数组」「扁平 fields + 视图标志位」「兜底空 schema」「`data` 直接数组/`{rows,page}`/`{list,page}`/`{page.rows}` 多种包裹」）。

- **详情/编辑必须「接口优先」取单条（数据一致性），列表 row 仅作即时展示/兜底**：**单条接口是 `GET /api/{area}/{ctrl}/Detail?id={id}`（id 在 query，不是 path）——curl 实测 200，返回信封 `data` 为实体对象**。此前误判「无单条接口」是因为只试了**路径形式** `/{id}`、`/Detail/{id}`、`/Get/{id}`（三者确实 404）。**为什么要接口优先**：列表行是进入页面那一刻的快照，可能已被他人修改，直接用它回填并保存会**覆盖他人改动**。**正确做法**（`getById` 候选链，首个成功即返回、404 继续下一个）：① `/Detail?id=`（主路径，对象）② `/Get?id=` ③ `?id=`（**列表接口+主键过滤**，返回数组取首行，兜底可靠）④ `/{id}`（REST 风格部署兼容）。组件侧：`DetailDrawer`/`FormDialog` 先用 `props.row` 即时渲染（不空白），随后 `await res.getById(id)` 用接口最新值**覆盖**；接口失败/返回空则保留 row 兜底。另：`onEdit/onDetail` 取主键必须用 `getRowKey(row)`（遍历行键、小写精确匹配 `id`，兼容 `id/ID/Id`），**勿写死 `row.id`**（NewLife 主键常大写 `ID`，小写取不到 → 传 undefined → 请求 `/.../undefined`）。`assets/core/components/cube/ListPage.vue`、`assets/core/components/cube/DetailDrawer.vue`、`assets/core/components/cube/FormDialog.vue`、`assets/core/api/useEntityResource.ts`（含 `getRowKey`/`getById`）已落地。

- **`extractListPayload` 绝不读 `list` 键，`loadSchema` 绝不取内联数据（固定契约：GetPage 只返回元数据，数据行在其他接口）**：契约固定——**GetPage 返回的只有字段描述符（元数据），不含数据行**；数据行一律由列表接口（裸 GET / Search / GetList / Index）返回，载体只可能是 `rows` / `page.rows` / `Page.Rows` / `data`。因此：① `extractListPayload` **只从四个数据载体取行、不读 `list` 键**，无数据载体一律返回空数组（否则当某端点只返回 `{ list:[字段] }` 时，字段描述符被当行数据，`t-table` 的 `name` 列渲染出 `row.name`=字段名如 `ClassName`/`parentID`，即“表格行显示字段 name”）；② `loadSchema` **不要尝试从 GetPage 提取内联首页数据**（`embeddedRows` 兜底是错误假设，已删除），schema 就只解析字段元数据。`assets/core/api/useEntityResource.ts`（`extractListPayload` 已删 `list` 兜底、`loadSchema` 已删内联提取）已落地。

- **根族 `rawHttp` 不带 `/api`，区域族菜单必须带 `/api`（2026-10-04 复测推翻同文件旧句）**：`http.ts` 同时导出两个 Axios 实例。`rawHttp`（`baseURL` 为后端根）上：`/Auth/LoginConfig`、`/Auth/Login`、`/Mfa/Verify`、`/Cube/Lookup` **不带** `/api`；菜单是区域族，必须 `getRaw('/api/Admin/Index/GetMenuTree')`。NewLife.Cube 6.15.2026.901 实测：`GET /api/Admin/Index/GetMenuTree` → **200**，`GET /Admin/Index/GetMenuTree` → **404**。代理只要 `/api`、`/Auth`、`/Mfa`、`/Sso`、`/Cube`、`/cube`、`/Content`。**不要再加 `'^/Admin/Index/'`**。`'/api'` 已经覆盖菜单。若只代理 `/api` 而漏了 `/Auth`，登录会落到 SPA 的 `index.html`。


## G3 字段映射与组件选型（mapField / typeName / lookups）

**目录**：
- ⚠️ `mapField` 双语义：`[Map]` 枚举字典源在 `mapField`，不在 `field.map`（Cube 通用列表页历史坑，2026-09 复现并修复）
- ⚠️ 外键字段名与控制器名不一致 → 下拉 404（高频坑，实测 CategoryId→ProductCategory）
- ⚠️ Cube WebApi 表单常只下发「映射虚拟字段」、省略原始外键 → 映射字段被误判成普通输入框（高频坑，实测 CategoryName 变文本框）
- `mapField` 非空 ⇒ 映射字段 ⇒ 用下拉展示，该值就是原始字段名（核心契约）
- 字段选型要按真实 `typeName`/`itemType`/`mapField` 判定，勿只看字段名（高频坑）
- 外键/ParentID 字典查找大小写不敏感（兼容 PascalCase 后端）

**条目全文**：

- **⚠️ `mapField` 双语义：`[Map]` 枚举字典源在 `mapField`，不在 `field.map`（Cube 通用列表页历史坑，2026-09 复现并修复）**：6.13 的 `DataField` **没有 `map` 字段**，`FieldItem.Map` 的 `k=v` 串被原样序列化进 `mapField`。枚举字段（如 `PersonType`/`ValueMode`/`Gender`/`WeComStatus`）若代码去读 `field.map`（不存在）→ 列表渲染成**原始 Int32**（`1`/`2`/`3`）、表单变纯 `t-input`。正确做法：用 `mapFieldKind`/`mapDictOf` 解析 `mapField` 字典串——列表 `labelOf` 显名、表单 `controlOf` 出 `t-select`（`options` 来自 `parseMapSource`）。**判别法**：`mapField` 能在字段集命中同名字段 → 映射字段（`field`，提交键用 `mapField`）；否则 → 字典源（`dict`，提交键用 `f.name`）。后端 `[Map("0=未知,1=男,2=女")]` 需加在**生成实体**上（`FieldItem.Map` 只读，手写实体加 `[Map]` 特性）。详见 §4.8.1。

- **⚠️ 外键字段名与控制器名不一致 → 下拉 404（高频坑，实测 CategoryId→ProductCategory）**：`useLookups` 按「外键基名 = 同 area 同名控制器」约定式拼 URL（`CategoryId`→`/api/{area}/Category`）。但当**外键字段名与真实控制器名不同**（如 `CategoryId` 指向 `ProductCategoryController`，真实路由是 `/api/Blog/ProductCategory`）时，约定式猜测 404 → 下拉**无选项**、显示原始数字 ID。**修复**：`useLookups` 增加 `LOOKUP_ALIASES: Record<基名小写, 'Area/Controller'>`（如 `{ category: 'Blog/ProductCategory' }`），`fetchDict` 把别名 URL 放到候选**最前**优先尝试（仍失败才回退约定式 `/api/{area}/{base}` 与 `/api/Cube/{base}`）。新增外键若名实不符，只在此表补一行，不散改拉取逻辑。`assets/core/api/useLookups.ts` 已落地。

- **⚠️ Cube WebApi 表单常只下发「映射虚拟字段」、省略原始外键 → 映射字段被误判成普通输入框（高频坑，实测 CategoryName 变文本框）**：`GetPage` 表单段（addForm/editForm）里，外键常以**虚拟显示字段**出现（如 `CategoryName`，`mapField="CategoryId"`），而**原始 `CategoryId` 字段不在字段集内**（列表 list 段也只暴露虚拟列）。旧 `mapFieldKind` 用「mapField 能否在字段集命中同名字段」判别 → 找不到 `CategoryId` → 误判成字典源/普通字符串 → `controlOf` 出 `t-input`（用户投诉"分类是文本框不是下拉"）。**修复（`mapFieldKind` 双语义终极判别）**：① `mapField` 含 `=`/中文逗号 → 字典源（枚举 `[Map]` 串，如 `Kind.mapField="0=免费,1=收费"`）；② 其余（纯标识符、如 `CategoryId`）**一律判为映射字段（field）**，指向真实字段名，**不再要求目标字段存在于当前字段集**——Cube 表单只下发虚拟字段是常态。③ 控件细分：`xxxIDs/xxxIds`→`multi-select`、`ParentID`→`tree-select`、其余→`select`；提交键用 `mapField` 真实列名。`useLookups.load` 同时把**映射虚拟字段**纳入字典拉取目标（`isMappedField(f)`），否则虚拟字段的下拉也拿不到选项。`assets/core/api/fieldRender.ts`（`mapFieldKind`）、`assets/core/api/useLookups.ts`（`load` 目标含 `isMappedField`）已落地。

- **`mapField` 非空 ⇒ 映射字段 ⇒ 用下拉展示，该值就是原始字段名（核心契约）**：`DataField.mapField` 非空即表示该字段是「映射/显示名」字段（如 `TenantName`），**必须用下拉列表**渲染；`mapField` 的值即真实存储字段（如 `TenantId`）。前端据此三件事：① `isMappedField(f)` 判定，**不要额外要求 `mapField` 以 ID 结尾**（契约是「非空即映射」）；② `mappedFieldName(f)` 取原始字段名；③ `lookupBaseName(f)` 对映射字段**一律以 `mapField` 值为准**去 ID/IDs 后缀（`TenantId→Tenant`、`RoleIds→Role`），于是 `RoleName`(RoleID) 与 `RoleNames`(RoleIds) 共用同一个 `Role` 字典，不重复拉取。控件按原始字段名细分：`xxxIDs/xxxIds`→`multi-select`（`RoleNames`）、`ParentID`→`tree-select`（`ParentName`）、其余→`select`。多值判定统一走 `isMultiValue(f)`，供 `labelOf` 的「、」拼接、`t-select multiple`、详情标签组共用。详见 `references/field-renderers.md` §3.6。

- **字段选型要按真实 `typeName`/`itemType`/`mapField` 判定，勿只看字段名（高频坑）**：真实 NewLife.Cube 的 `GetPage` 字段描述符是 **camelCase + 丰富属性**，远不止 `name/displayName/type`：`typeName`（基础类型 `Int32/String/Boolean/Double/DateTime/Int64`，**也可能是枚举类型名**如 `DepartmentTypes/SexKinds/MenuTypes/DataScopes/RoleTypes`）、`itemType`（特化编辑器 `html/mail/mobile/TimeSpan`）、`mapField`（外键关联真实字段，`TenantName→TenantId`、`RoleNames→RoleIds`）、`lovCode`（关联源编码，如 `Role`）、`category`（分组，camelCase，可能为空串或 `null`）。**典型误判**：以为 `Sex` 是 Boolean（实际 `typeName=SexKinds` 枚举→应下拉）；以为 `RoleIds` 是普通 String（实际是复数外键→应多选下拉）；忽略 `itemType=html` 的 `Remark`（应富文本）。落地前务必 `curl` 真实 `GetPage` 统计一遍 `typeName` 全量取值再写规则。判定优先级见 `references/field-renderers.md` §1（itemType → Boolean → xxxIDs → 枚举 → xxxID → map → 基础类型兜底）。

- **外键/ParentID 字典查找大小写不敏感（兼容 PascalCase 后端）**：`useLookups` 写字典键、后端返回键可能 PascalCase（`Parent`/`Role`），而 `lookupBaseName` 产出 camelCase（`parent`/`role`），直接 `lookups[lookupBaseName(f)]` 会大小写失配、外键列回显不出名称。**正确做法**：`fieldRender.lookupDict(lookups, base)` 按 `base.toLowerCase()` 在 `lookups` 键里模糊匹配命中（`Parent`/`parent` 通吃），`labelOf`/`resolveOptions` 统一走它。`assets/core/api/fieldRender.ts` 已落地。


## G4 列表与表格渲染（columns / cell / 刷新抖动）

**目录**：
- ⚠️ 列表页 `table-layout:auto` + `fixed:'right'` 操作列 = 双坑（页面撑出屏幕 + 固定列失效，实测 NV8021X）
- 列表「列宽不断刷新」的根因是 `columns` 引用被反复重建，而非「没写死 width」（高频坑，实测）
- TDesign `t-table` 的 `col.cell` 回调签名是 `(h, params)`，不是 `({ row })`（高频坑，实测崩溃）
- 进入列表页后「页面多次自动刷新」（高频坑，四层根因 + 多层防御）
- `buildColumns` 内 `const` 前向引用致列表列全丢（TDZ，高频坑）
- ⚠️ TDesign 表格没有 `<t-column>` 组件——columns 配置式 API，Element Plus 风格子组件写法被静默忽略（高频坑，实测「列表页无数据」）

**条目全文**：

- **⚠️ 列表页 `table-layout:auto` + `fixed:'right'` 操作列 = 双坑（页面撑出屏幕 + 固定列失效，实测 NV8021X）**：TDesign 固定列**只在 `table-layout:fixed`（默认值）下可靠生效**——fixed 布局渲染 `<colgroup>`，`width` 来自列定义（无 width 的列 overflow 时被压成 100px，故**每列必须显式 width**）；列宽合计 > 容器时 `.t-table__content` 自身出横向滚动条，sticky 操作列钉住可视区右缘。写成 `table-layout="auto"` 后：① 内部 `<table>` 宽由内容决定（`width:100%` 在 auto 下是"下限"而非"上限"），超宽表把**整个页面撑出屏幕宽度**；② 表格外层容器被撑宽后 scrollWidth==clientWidth，TDesign 的 `isWidthOverflow` 永远 false → **操作列 `fixed:'right'` 完全不生效**（用户投诉"操作栏没钉在右侧"）。**修法**：两张表一律显式 `table-layout="fixed"`；`buildColumns` 按元数据推导权重 `_w`（bool 84/日期时间 172/日期 128/时间 104/图片 88/颜色 112/图标 80/文件 104/映射·枚举·外键 128/文本 120/兜底 104，文本按 `length×8+40` 钳制 [120,360]，主键 ≤140，且不窄于标题宽），再由 `applyColumnWidths()` 折成**纯百分比**；操作列走**固定 px**（`176 + 实体动作数×96`）。两者同一量纲，合起来即"总宽恒等于容器宽"。⚠️ 早期此处写的是 `table-layout:auto` + 无 width 依赖内容自适应 + `width:120` 操作列 —— **该方案已被证伪并整体撤回**，它与"压进一屏、不横向滚动"的目标直接冲突（auto 下 `ellipsis` 的 `nowrap` 使 min-content = max-content = 全文宽度，截断永不触发，列被撑到最长文本宽）。外层另保留 `min-width:0`（.content/.cube-list-page）防 flex 撑爆。`assets/core/components/cube/ListPage.vue` 与 `fieldRender.ts` 已按此落地。

- **列表「列宽不断刷新」的根因是 `columns` 引用被反复重建，而非「没写死 width」（高频坑，实测）**：典型现象——打开列表页列宽不停抖动。**`fieldRender.buildColumns` 生成的列定义数组「引用」必须稳定**：TDesign 表格每次拿到新 `columns` 数组就重建列头、重算列宽。**根因**：`columns` 若依赖 `columnLookups`（外键/枚举字典），而字典在初始化期 `schema → lookups → data` 分批到达（映射列还会从「原始 ID」变成「名称」），每次字典到达就生成新 `columns` 数组 → 列宽被反复重分布 → 即「列宽不断刷新」。**正确修复**：① `buildColumns(fields, getLookups?)` 只由 `fields`（schema.list）生成列定义，**不接收也不依赖字典**；字典通过 `getLookups()` 在 `cell` 渲染时**按需读取**（如 `() => columnLookups.value`，响应式），字典到达后表格自动重渲对应单元格、只更新内容不重建列；② 列宽**不用 JS 量宽 + ResizeObserver**——那会形成「测量 → 重算 → 列定义引用变化 → 表格重建 → 列宽抖动」的回路，正是本坑的成因；宽度交给 CSS 引擎（纯百分比），窗口缩放零成本重排；③ 操作列 `fixed:'right'` + **固定 px** `width`（fixed 列需明确 width 才能正确 sticky 钉右）；④ 两张 `<t-table>` 显式 `table-layout="fixed"`。⚠️ 此处旧文曾主张"数据列不写 width、靠 `table-layout:auto` 按内容自适应"作为"同时满足自适应 + 钉右"的修复 —— **该结论已撤回**：auto 布局下列宽由内容决定，长文本列会把表撑大，既不"自适应容器"也不"压进一屏"；且 `fixed:'right'` 在不溢出的容器里本就无从生效。现行实现见 `assets/core/api/fieldRender.ts`（`estimateColWidth` → `_w` → `applyColumnWidths` 折百分比）与 `assets/core/components/cube/ListPage.vue`（两表 `table-layout="fixed"` + 操作列固定 px + `min-width:560px` 兜底）；⑤ **媒体列（图像/头像/图标）必须固定 px，不参与百分比折算**——见下条。
- **头像/图像列必须走固定 px，不能参与百分比折算（实测 Admin/User：头像只剩一条红边）**：现象——列表页头像列显示不出来，单元格里只剩一条 1~2px 的红边或完全空白。**根因**：媒体列被当成文本列参与了「权重 → 百分比」折算。图像单元格是 48×48 定尺元素，左右 padding 各 16px（`--td-comp-paddingLR-l`），故列宽必须 ≥ 80px；而头像列权重只有 88，占全表 2600+ 总权重约 3%，在 **906px** 内容区里折算出 **28.1px**，扣掉 32px padding 后**内容区为 −3.9px** → 图片彻底不可见。容器 640px 时更糟（13.4px / −18.6px）。文本列被压窄只是省略号 + tooltip，尚可读；媒体列被压窄是直接消失，两者不能用同一条规则。**修法**：`fieldRender.mediaColWidth(f)` 返回固定 px（图像 88 = 48 图片 + 32 padding + 8 呼吸位；图标 80），`buildColumns` 据此出 `width` 而非 `_w`，由 `applyColumnWidths` 原样保留；`isMediaField()` 作为 `itemType` 图像类判定的**唯一来源**，`resolveCell` 与列宽计算共用——此前两处判定不一致（一处写 `startsWith('image') || avatar || attachment`，另一处只写 `=== 'image'`），头像正是漏在后者。实测 640/768/906/1024/1280/1440/1684/1920/2560 九档，头像列恒 88px、内容区恒 56px、图片恒 48px 完整可见，且无横向滚动。

- **TDesign `t-table` 的 `col.cell` 回调签名是 `(h, params)`，不是 `({ row })`（高频坑，实测崩溃）**：`fieldRender.buildColumns` 生成列表列时若给列传了 `cell` 渲染函数，**必须写成 `(_h, params) => ...` 并取 `params.row`**，绝不能写成 `({ row }) => ...`。原因：TDesign 1.20.x 内部实现 `col.cell(h, params)`（`tr.mjs` 的 `renderCell`），**第 1 个参数是渲染函数 `h`，第 2 个才是 `{ row, rowIndex, col, colIndex }`**。若写成 `({ row })`，实际是在解构 `h`（一个函数），`row` 恒为 `undefined`，一旦访问 `row[xxx]` 就抛 `TypeError: can't access property "xxx", row is undefined`（报错栈 `cell fieldRender.ts` + `renderCell tr.tsx`）。**典型现象**：任何含映射/布尔列（`Sex`/`Enable` 等）的列表页整页崩溃白屏。**务必** `cell: (h, params) => labelOf(f, params?.row?.[key], lookups)` 并用 `?.` 防御 `params.row` 为 `undefined`。`assets/core/api/fieldRender.ts`（`buildColumns`）已按此修正。

- **进入列表页后「页面多次自动刷新」（高频坑，四层根因 + 多层防御）**：典型现象——点菜单进入列表页，Network 里连发多个 GET、表格反复重渲染/抖动。先排除 TDesign 分页器：读 `tdesign-vue-next/es/table/hooks/usePagination.mjs` 与 `pagination/pagination.mjs` 可知，`page-change`/`onChange` **只在用户点击翻页/改每页条数时**由 `toPage` 发出，`toPage` 有 `if (toPageCurrent === innerCurrent.value) return;` 守卫，本地分页只更新内部 `dataSource` 不回发。**故 TDesign 不会因 pagination 对象身份变化而自动回发 page-change**，真正诱因是以下四个、需逐个加防御：① **候选列表端点回退探测连发多 GET**：`loadData` 依次试 `''`/`/Search`/`/GetList`/`/Index`，裸 GET 404 时会连发 2~4 个 GET，视觉上就是「多次刷新」。正确做法：`useEntityResource` 内用模块级 `let discoveredListEndpoint` 缓存首次命中的端点，命中后把它放候选数组最前（`[discoveredListEndpoint, '', '/Search', '/GetList', '/Index']`），后续直连不再逐个回退。② **路由视图 `:key="route.fullPath"` 致组件重挂载**：query/hash 任何变化（含重复导航）都会改变 `fullPath` → `<component :key>` 变 → 整页销毁重建 → `onMounted(init)` 再跑一遍 → 再发请求。正确做法：把 key 改为 `route.path`（同实体页仅依赖 path，query/hash 抖动不重挂）。③ **`onNavigate` 重复 `router.push`**：菜单 `url` 归一化后与当前 `route.path` 相同仍执行 `push`，触发 ② 的重挂链。正确做法：`onNavigate` 归一化菜单 url 为 `/Area/Controller`（取前两段，兼容 `/Admin/User`、`/api/Admin/User`、`Admin/User/Index`），`if (clean === route.path) return;` 去重。④ **`pagination` 用「每次返回新对象的 computed」引发对象身份抖动**：`t-table` 每次重渲染都收到新 pagination 引用，可能触发分页器反复重渲染/抖动。正确做法：`pagination` 改为**稳定 `reactive` 对象**，再用 `watch(() => res.pagination.value, ...)` **原地赋值**（`pagination.current = pg.current`…），引用永远不变；`onPageChange` 加 no-op 守卫（`if (page.current === res.pagination.value.current && page.pageSize === res.pagination.value.pageSize) return;`），页码/每页条数未变则忽略，杜绝程序化重复触发。`init` 再加幂等守卫（`let initialized = false; if (initialized) return; initialized = true;`），保证同一挂载实例只加载一次。`assets/core/components/cube/ListPage.vue`、`assets/core/api/useEntityResource.ts`、`references/scaffold/src/layouts/BasicLayout.vue` 均已落地上述修复。

- **`buildColumns` 内 `const` 前向引用致列表列全丢（TDZ，高频坑）**：`fieldRender.buildColumns` 的 `.map()` 回调里，若在 `isMapped` 复合行**提前引用**某个尚未声明的 `const` 标志（如 `isLovList` 由 `lovTypeOf(f) === 'list'` 派生，却声明在 `isMapped` 之后），触发 `ReferenceError: can't access lexical declaration 'isLovList' before initialization`（暂时性死区）。错误发生在 `.map()` 内会让整个列数组构建中断——只有 `ListPage` 单独追加的**操作列残留**、其余数据列全部消失，且接口明明有返回数据。正确做法：凡由 `lovTypeOf(f)` / 函数派生的 `is*` 标志，**必须声明在 `isMapped` 复合行之前**；`lovTypeOf` 等顶层函数声明可提升、无此问题。`assets/core/api/fieldRender.ts` 已修正 `isLovList` 上移。（`（已归档）lite-demo/src/api/fieldRender.ts` **不含** `isLovList`——它是精简变体，此坑对它不适用。）

- **⚠️ TDesign 表格没有 `<t-column>` 组件——columns 配置式 API，Element Plus 风格子组件写法被静默忽略（高频坑，实测「列表页无数据」）**：**tdesign-vue-next 的 `t-table` 是 `columns` 配置式 API**（实证：`node_modules/tdesign-vue-next/es/table/` 目录下**无任何 column 子组件**，列只存在于 `columns` prop / `PrimaryTableCol` 定义里）。若照 Element Plus 习惯在模板里写 `<t-column title=".." col-key=".."><template #cell>`，Vue 会把它当**未知元素静默忽略**（运行时不报错、控制台不警告）→ 表格没有任何列 → **表体空白**；而**分页器独立于列渲染**，仍正常显示「共 N 条」——「分页器有数、表体空白」就是**列未被注册**的典型特征（接口数据其实已进入 state，只是没有列可渲染）。**正确做法**：① 列全部改为 `:columns="columns"` 配置数组（`{ title, colKey, width, cell? }`）；② 自定义单元格用 `cell` 渲染函数 `(_h, params) => h(Tag, {...}, () => ...)`（**签名 `(h, params)`**，见下方 cell 回调坑），需要的组件直接 `import { Tag, Link, Space } from 'tdesign-vue-next'` 用 `h()` 挂载；③ 排查方法：先查 `node_modules/tdesign-vue-next/es/<组件目录>/` 有无对应子组件文件，不存在即说明该组件只支持配置式/事件式用法。本项目 ArticleList/CategoryList/TagList 三个列表页均踩此坑，已改为 columns 配置修复（commit 2e48095）。


## G5 树形（基类 / 判定 / 数据构建 / 组件）

**目录**：
- 树形用错基类
- 树形列表必须基于「完整数据集」构建（loadAll），不能用当前页（高频坑：树断链塌成平铺）
- 树形判定必须聚合全部字段组 + 认 `mapField=ParentID`（高频坑：元数据有 ParentID 却不走 treeTable）
- 树形表格必须用 `t-enhanced-table`，且 `:tree` 只传对象、勿写静态布尔（高频坑：Table 系不支持树形）

**条目全文**：

- **树形用错基类**：后端若实体继承 `EntityTree<TEntity>`，必须用 `EntityTreeApiController`
  （返回 JSON），而非 `EntityTreeController`（MVC 版 `Up/Down` 返回 302 重定向）。前端只要检测到
  `ParentID` 即走 tree 模式，与后端基类正确与否无关，但后端错了列表数据会是重定向而非 JSON。

- **树形列表必须基于「完整数据集」构建（loadAll），不能用当前页（高频坑：树断链塌成平铺）**：分页只返回当前页，跨页的父子关系会让子节点找不到父节点 → 树断链、子节点丢失或整树塌平。实测部门等有层级实体尤甚。**正确做法**：新增 `useEntityResource.loadAll(params?)`（超大 `pageSize:10000` 一次性取全量，忽略前端分页 UI），`ListPage` 的 `init`/`onSearch`/`onSortChange`/`onSaved`/`onDelete` 树形一律走 `loadAll`、非树走 `loadData`；树形 `ParentID` 列经自构建 `selfLookups['Parent']`（id→name）回显父级名称（而非原始 ID）。`FormDialog` 的 `ParentID` 树形下拉同样取全量（排除自身）。`assets/core/api/useEntityResource.ts`（`loadAll`）、`assets/core/components/cube/ListPage.vue`（树形重载统一 `reloadAfterMutation`）、`assets/core/components/cube/FormDialog.vue` 已落地。

- **树形判定必须聚合全部字段组 + 认 `mapField=ParentID`（高频坑：元数据有 ParentID 却不走 treeTable）**：`isTreeSchema`/`selectListComponent` 若只查 `schema.list` 里是否有名为 `ParentID` 的字段会**漏判**——NewLife.Cube 常把 `ParentID` 从列表列隐藏、仅以 `ParentName`（`mapField=ParentID`）映射列展示（实测 `Admin/Department` 的 list 组只有 `ParentName`，`ParentID` 仅在 search 组）。漏判 → 选成 flat 平铺表，用户看到「有 ParentID 却不树状」。**正确做法**：① `isTreeSchema` 判定条件扩展为「字段名=ParentID（不区分大小写）**或** `mapField=ParentID` 的映射字段（如 ParentName）」；② 判定输入用**全部字段组聚合**（list + addForm + editForm + detail + search），`ListPage` 的 `listComponent` 与 `useEntityResource.isTree` 都传聚合数组。`assets/core/api/fieldRender.ts`（`isTreeSchema`）、`assets/core/components/cube/ListPage.vue`、`assets/core/api/useEntityResource.ts` 已落地。附验证：Department 全组聚合判定 True、真实 7 行数据 buildTree 得 2 根 + 5 子链。

- **树形表格必须用 `t-enhanced-table`，且 `:tree` 只传对象、勿写静态布尔（高频坑：Table 系不支持树形）**：**TDesign 文档明确「树形结构的表格请使用 EnhancedTable，Table/PrimaryTable/BaseTable 等不支持树形结构」**（官方示例代码注释即「!!! 树形结构 EnhancedTable 才支持，普通 Table 不支持 !!!」）。源码实证（tdesign-vue-next 1.20.7）：`table/index.mjs` 的 `Table = withInstall(cloneDeep(_PrimaryTable), "TTable")`（`t-table` 实为 PrimaryTable）；`tree` prop 只存在于 `enhanced-table-props.mjs`；`useTreeData` hooks 仅被 `enhanced-table.mjs` 引用。**用 `t-table` 渲染树形时 `tree` prop 被静默忽略 → 子节点不显示/只平铺根节点**。**正确做法**：① 树形分支用 **`<t-enhanced-table>`**（列/分页/事件与 `t-table` 一致）；② **`:tree` 只传对象**（如 `:tree="{ childrenKey: 'children', defaultExpandAll: true, treeNodeColumnIndex: 0 }"`）——EnhancedTable 以 `props.tree` 为**非空对象**判定树形（`enhanced-table.mjs`：`isTreeData = !props.tree || !Object.keys(props.tree).length`），**不要同时写静态 `tree` 布尔**（prop 合并歧义）；③ `defaultExpandAll: true` 让子节点开箱即见（否则默认收起）；`childrenKey` 与 `buildTree` 产出的 `children` 键一致（官方默认 `children`，可用 `tree.childrenKey` 定义别名如 `list`）；`treeNodeColumnIndex` 指定第几列作树形操作列（默认 0=首列，展开图标落在该列）；`tree.indent` 设置缩进。`assets/core/components/cube/ListPage.vue`（树形分支 `t-enhanced-table` + `:tree` 对象）已落地。


## G6 表单 / 校验 / 规则 / 控件

**目录**：
- ⚠️ 字段级默认值走 `FIELD_DEFAULTS` 覆盖表，勿在组件里散写（高频坑：排序未默认 0）
- 编辑表单下拉显示数字 ID 而非名称 = 值类型不匹配（高频坑）
- `required` / `nullable` / `readOnly` 语义各自独立，勿混用（高频坑）；必填为**三级判定**，`nullable` **未下发 → 默认不必填**
- 业务必填/格式校验表达不了时，用「控制器.字段」显式规则覆盖表（高频坑：DB 可空字段但后端 `Valid()` 强制必填 → 空值提交被吞成「添加失败！」）
- TDesign `t-tabs` 在「activeTab 与任何 panel 都不匹配」的空/未就绪状态渲染，会在切换 tab 时崩溃（高频坑，实测 TypeError: can't access property "parentNode"
- 表单字段按 `category` 分 tab + 横向网格布局
- 多选 `t-select multiple` 的 `value` 必须为数组（高频坑：`can't access property Symbol.iterator, r is null`）
- `<script setup>` 新增响应式 API 调用务必同步 import（高频坑：`ReferenceError: watch is not defined`）
- `itemType=image` 字段三端统一用图像组件，表单支持上传（功能规范）
- `itemType=mail` 表单页必须加 email 格式校验（功能规范，遵循铁律 R2 优先用内置规则）
- `itemType=mobile` 表单页必须加手机号校验——用 TDesign 内置 `telnumber` 规则（功能规范，遵循铁律 R2）
- `FormDialog` 日期范围控件（daterange/datetimerange）落到实体单列，存「开始,结束」逗号串（与搜索栏 dtStart/dtEnd 语义不同，务必分清）
- ⚠️ TDesign `<t-form>` 的 `@submit.prevent` 会抛 `e.preventDefault is not a function`（高频坑，实测崩溃）
- ★★ 父表表单提交 DTO 白名单：服务端托管字段（单号/状态/DateTime）提交空串 `""` 炸 .NET 反序列化 → `dto is required`（父子表契约高频坑，实测）
- ★ 多 Area 拆分后跨区字典 404：基础档案下拉恒空无报错 → `useLookups` 候选区探测 + `AREA_ALIAS` 列名别名（实测）

**条目全文**：

- **⚠️ 字段级默认值走 `FIELD_DEFAULTS` 覆盖表，勿在组件里散写（高频坑：排序未默认 0）**：`controlOf` 对 `number` 的通用默认是 `null`，但业务要求特定字段有初值（如 `Sort` 排序默认 `0`、用户铁律"排序默认 0"）。若只在 `FormDialog.defaultValue` 写死，会污染所有数字字段。**修复（与 `FIELD_BIZ_RULES` 同机制）**：`fieldRender` 增加 `FIELD_DEFAULTS: Record<'控制器.字段键', any>`（键小写，如 `'product.sort': 0`）+ `applyDefaults(items, controller)`——在 `ListPage.formItems` 由 `buildFormItems` 生成后合并 `it.default`；`FormDialog.defaultValue` 优先级 **`it.default` ＞ 控件通用默认**（switch=false/number=null/''）。编辑回填时真实值经 `?? defaultValue(it)` 兜底，**不会覆盖**已有值。模式优势：泛型页零特判、默认值集中可审、只补业务增量。`assets/core/api/fieldRender.ts`（`FIELD_DEFAULTS`/`applyDefaults`）、`assets/core/components/cube/FormDialog.vue`（`defaultValue` 优先 `it.default`）已落地。

- **编辑表单下拉显示数字 ID 而非名称 = 值类型不匹配（高频坑）**：TDesign `t-select` 用**严格相等 `===`** 匹配 value。而 `useLookups` 建字典用 `dict[String(idv)] = name` → **`resolveOptions` 生成的 options.value 全是字符串**；接口/列表行返回的外键 ID 却常是**数字**（JSON number）→ 类型不同匹配失败 → 下拉显示不出 label、回退显示原始数字 ID。**修复（`FormDialog` 两处，缺一不可）**：① **回填时类型对齐**——在 `options` 中按「值相同」找命中项，用它的 value（保持原类型）写回 `formData`（多值字段逐项对齐）；② **提交时还原数字**——单选 select 字段若值是纯数字字符串则 `Number(v)`（后端 Int32/Int64 严格反序列化，字符串可能绑定失败；仅对 `it.control === 'select'` 生效，避免误转普通文本数字字段如 `Code="123"`）。多值外键走 `serializeMultiValue`（逗号串，String 字段）不受影响。`assets/core/components/cube/FormDialog.vue` 已落地。

- **`required` / `nullable` / `readOnly` 语义各自独立，勿混用（高频坑）**：字段元数据属性都是**辅助前端展示**的，但含义不同：`required`=**界面是否必填**（UI 语义）、`nullable`=**数据库是否允许为空**（NOT NULL 约束）、`readOnly`=**是否只读**（控件禁用）、`visible`=是否可见（**实测后端恒为 `false`，绝不可用于判断隐藏列**）、`primaryKey`=主键（表单/列表排除）。**典型 bug**：把 `nullable===false` 直接当必填，导致 `ID`、`CreateTime`、`CreateUserID`、`Ex1/Ex2` 等 77 个字段全被标红星要求用户填写（实测 137 个表单字段中 77 个是 NOT NULL）。正确做法（**三级判定，2026-09-23 收敛**）：① `required===true` → 必填；② 否则 `nullable===false`（**明确 NOT NULL**）→ 必填；③ `nullable===true` 或 **未下发（null/undefined）** → **不必填（缺省宽松）**——即「后端没指定能否为空」时一律按**允许为空**处理。另排除主键/自增/`readOnly`/审计字段（`CreateTime`/`UpdateTime`/`CreateUserID`/`UpdateUserID`/`CreateIP`/`UpdateIP`）——它们由系统赋值。⚠️ 实测本框架对所有字段下发 `required:false`（0 个 true），**故 `required` 仅在为 `true` 时生效，不能把 `false` 当「明确不必填」**，否则连 `Name` 都不校验。⚠️ **`nullable` 是唯一非 `=== true` 的布尔位**（它要区分「未下发」第三态，判据写作 `!== false`），**勿把该写法照搬给** `primaryKey`/`readOnly`/`visible`。统一走 `fieldRender.resolveFieldBehavior()`（返回 `{required, readOnly, nullable, primaryKey}`），表单校验、`buildFormItems` **以及 `ConfigView` 的 GetFields 链路**都用它，勿各处散写 `f.nullable===false` 或 `!!f.required`。

- **业务必填/格式校验表达不了时，用「控制器.字段」显式规则覆盖表（高频坑：DB 可空字段但后端 `Valid()` 强制必填 → 空值提交被吞成「添加失败！」）**：GetPage 只下发列元数据——`required`（后端常恒 false）、`nullable`（DB 约束）。**业务规则在控制器 `Valid()` 里**（如 SinglePageController：Slug 必填 + `^[a-z0-9][a-z0-9-]*$`），但 Slug 列在 DB **可空**（`nullable=true`）→ 前端按元数据推断**不生成必填规则** → 空值可提交 → 后端 `Valid()` 抛 `InvalidOperationException` 被框架吞成 `code=500「添加失败！」` → 用户无明确提示。**修复（显式规则覆盖，勿碰通用推断）**：`fieldRender` 增加 `FIELD_BIZ_RULES: Record<'控制器.字段键', { required?; extraRules: any[] }>`（键小写，如 `'singlepage.slug'`）+ `applyBizRules(items, controller)`——在 `ListPage.formItems` 由 `buildFormItems` 生成后合并：命中则置 `it.required=true` 并 `push` extraRules。规则一律 async-validator **内置类型**（`required`/`pattern`/`max`…），**message 与后端 `Valid()` 文案逐字一致**，使前端拦截提示与后端兜底语义完全对齐。模式优势：泛型页零特判（不写 `if controller===`）、字段规则集中一处可审、只补业务增量不覆盖元数据推断。`applyBizRules` 对新增/编辑表单都生效（`formItems` 合并点覆盖两模式）；搜索项不要合并（`buildSearchItems` 已清空 rules）。典型断言：E2E 验证空值提交**不发 POST** + 行内出现后端同款文案（可先做负向验证：临时禁用该条规则配置 → 用例报红，证明防护真实生效）。

- **TDesign `t-tabs` 在「activeTab 与任何 panel 都不匹配」的空/未就绪状态渲染，会在切换 tab 时崩溃（高频坑，实测 TypeError: can't access property "parentNode", node is null）**：`t-tabs` 的导航栏（`t-tab-nav`）把「nav 项数组」作为**片段（array 子节点）**渲染，active-bar（`t-tabs__bar`）是这个片段里的「锚点兄弟」。当 `panels` 从 **0 个 → N 个**（典型：schema 异步加载，首帧 `groups` 为空、`t-tabs` 已以 `activeTab='默认'` 渲染，随后 schema 到达 `groups` 变非空）时，Vue 在 `patchKeyedChildren` 里要把新建的 nav 项插入到 bar **之前**，而 bar 此刻 `el` 尚为 `null` → `hostInsert(child, container, anchor=null)` → `hostParentNode(null)` → 抛 `parentNode` 空引用（栈：`onTabChange2 tabs.tsx` → `useVModel` → `set value` → `componentUpdateFn` → `patchKeyedChildren`）。**修复**：① 用 `v-if="groups.length"` 包裹 `t-tabs`，**只在分组就绪（至少 1 个 tab）时才渲染**，绝不让 `t-tabs` 在空/未匹配状态存在；② `activeTab` 初值由 `watch(groups, immediate)` 设为首个分组 `category`，保证始终匹配某个 panel；③ panel 内容不要再用 `<template v-for>` 片段（改为 `v-for` 直接挂在真实 `t-form-item` 元素上），减少 tab 重渲染时的 keyed 片段 patch。`assets/core/components/cube/FormDialog.vue` 已按此修正（`t-tabs` 加 `v-if="groups.length"` + 内容改为 `v-for` on `t-form-item`）。

- **表单字段按 `category` 分 tab + 横向网格布局**：新增/编辑表单字段多时，用 `fieldRender.groupFormItemsByCategory(items)` 把字段按 `category`（后端常为 PascalCase `Category`，读取时兼容 `category ?? Category`）分组成 tab；`category` 为空/空白 → 归入「默认」组且排在最前。每个 tab 内用 **2 列 CSS 网格**（`display:grid; grid-template-columns: repeat(2,1fr); column-gap:24px`）横向组织字段，宽字段（长文本 `textarea`、树形下拉 `tree-select`、日期时间 `datetime`）加 `grid-full`（`grid-column:1/-1`）占满整行。`t-form` 设 `label-align="top"` 适配网格。TDesign `t-tabs` 默认（`lazy=false`）**保留所有 tab 面板挂载**（仅切换 `display`），跨 tab 的 `t-form-item` 仍全部注册，校验 `formRef.validate()` 覆盖隐藏 tab 的必填项，无需特殊处理。`assets/core/api/fieldRender.ts`（`buildFormItems` 已输出 `category`/`full`、`groupFormItemsByCategory`）、`assets/core/components/cube/FormDialog.vue`（tabs+grid 实现）已落地。

- **多选 `t-select multiple` 的 `value` 必须为数组（高频坑：`can't access property Symbol.iterator, r is null`）**：TDesign 内部 `getMultipleContent` 用 `for...of` 遍历 `props.value`，收到 `null`/`undefined`/空串直接抛错。触发场景：新增记录（多值字段键缺失→`undefined`）、编辑记录（库中多值外键为 `null`，如 `RoleIds=null`）。**正确做法**：`deserializeMultiValue` 保证**永远返回数组**（`null`/`undefined`/空串→`[]`、已是数组→原样、逗号串→拆分去空项、单值 `'3'`→`['3']`）；`FormDialog` 的 `editId` watch 在清空表单后、回填前，先对所有 `it.multiple` 字段置 `[]`，避免首帧绑定 null。`assets/core/api/fieldRender.ts`（`deserializeMultiValue`）、`assets/core/components/cube/FormDialog.vue`（防御初始化）已落地。

- **`<script setup>` 新增响应式 API 调用务必同步 import（高频坑：`ReferenceError: watch is not defined`）**：esbuild 打包**不校验未定义全局变量**，所以漏 import 的 `watch`/`computed`/`watchEffect`/`nextTick` 会**构建通过、运行期才崩溃**。典型现象：新增 `watch(() => res.rows.value, ...)` 后忘记在 `import { ... } from 'vue'` 补 `watch`，页面 setup 时抛 `ReferenceError: watch is not defined`。**正确做法**：每次在 `<script setup>` 里新用任一 Vue 响应式 API，立刻核对顶部 import 是否包含它。`assets/core/components/cube/ListPage.vue` 已补 `watch`。**实战推论（排查技巧）**：缺 import 的组件若被某编辑/详情页当**子组件**使用，宿主页会**整页空白**（仅浏览器 console 有 `ReferenceError`，Vite 浮层不一定出现，且重载后若会话丢失连空白都难复现）——这是「某页表单/列表完全不渲染、console 有 `is not defined`」的首要嫌疑，**优先查该页引用的具名子组件顶部 import**，而非怀疑宿主页自身。

- **`itemType=image` 字段三端统一用图像组件，表单支持上传（功能规范）**：字段元数据 `itemType === 'image'` 时：① **列表** `buildColumns` 对该列 cell 渲染 `t-image` 缩略图（`fit:cover` 48×48、圆角、cursor:pointer），点击 `window.open` 开大图，值空显示 `-`；② **详情** `DetailDrawer` 对 `isImage(f)` 用 `t-image`（`fit:contain` max 200×160、zoom-in 光标）点击开大图；③ **表单** `selectFormControl` 返回 `'image'`，`FormDialog` 渲染 `t-upload theme="image" accept="image/*" :max="1"`，**`requestMethod` 自定义上传**（`postApi` + `FormData('file', file.raw)`，绕开响应拦截器信封校验），兼容后端返回 `data` 为 URL 字符串或 `{url}` 对象，成功回写 `formData[字段]=url`（提交时随实体一起保存）；编辑时把已有 URL 回显为 `{name,url,status:'success'}` 文件列表。**上传端点（官方契约，高频坑）**：NewLife.Cube 官方前端（NewLife.CubeVue）的上传接口是 **`POST /{Area}/{Controller}/UploadFile(IFormFile file, String id, String title)`**（form-data 字段名 `file`；`id`=实体主键，编辑场景传主键关联已有实体、新增场景省略走临时实体路径；`title`=附件标题，传字段 displayName、为空后端回退 `entity.ToString()`；返回信封 `data.url` 或 `data={id,url}` 附件结构），**不是** `/api/Admin/Index/Upload` 这类全局端点。`uploadUrl` 默认值 = `/${area}/${controller}/UploadFile`（**不带 `/api` 前缀**，由 `postApi` 的 http 实例 baseURL 承载），经 `uploadUrl` prop → `VITE_UPLOAD_URL` 覆盖。**坑（实测 405）**：uploadUrl 若写成带 `/api` 前缀（如 `/api/Admin/Index/Upload`），`postApi` 会拼出 `/api/api/...` **双前缀**，后端路由错位 → 405 Method Not Allowed。**返回解析（实测真实结构）**：上传成功返回 `{code:0, message:null, data:{attId:"...", filePath:"/cube/image?id=xxx.png", contentType:"image/png"}}`——`code=0` 成功；`attId` 附件 id；**`filePath` 是附件经后端访问的相对路径（存表单字段、展示图片都用它）**；`contentType` 文件类型。兼容解析：`data` 直接是 URL 字符串 / `{url}` / `{id,url}` / `{attId,filePath,contentType}` / `{path}` 等（`url ?? Url ?? path ?? Path ?? filePath ?? FileName`）。**坑**：`filePath` 是 `/cube/...` 前缀（非 `/api`），必须给 Vite 代理加 `/cube`，否则浏览器把它当 SPA 路由返回 index.html → 图片 404（见本文件 G2「代理 /api + /cube」）。**坑**：① 不要用 `t-upload` 的 `action` 原生上传（走不到项目 axios 拦截器，且 token 头/信封解析都要手工配）——统一用 `requestMethod`；② `requestMethod` 只收 file 拿不到字段名 → 模板用闭包 `:request-method="(f) => uploadRequest(item, f)"` 传入 item，才能拼 `title` 参数；③ 表单 `imageFiles`（t-upload v-model）与 `formData[字段]`（URL 字符串）是两套值，editId watch 清空/回填时**同步初始化**，`on-success` 写回 URL、`on-remove` 清空，勿只更新其一导致提交丢值或回显失效；④ 图像字段在 2 列网格里占整行（`full:true`）。`assets/core/api/fieldRender.ts`（`'image'` 控件 + 列缩略图 cell + full）、`assets/core/components/cube/FormDialog.vue`（`t-upload` + `uploadRequest(item,file)` 拼 id/title + `onUploadSuccess`/`onUploadRemove` + 回填）、`assets/core/components/cube/DetailDrawer.vue`（`isImage`/`openImage`）、`assets/core/components/cube/ListPage.vue`（透传 `uploadUrl`）已落地。

- **`itemType=mail` 表单页必须加 email 格式校验（功能规范，遵循铁律 R2 优先用内置规则）**：`selectFormControl` 对 `itemType==='mail'` 已返回 `'email'`（渲染 `t-input type="email"`），但**仅 `type="email"` 不触发校验**——必须同时在 `FormDialog` 的 `rules` 里为该字段追加 `{ type:'email', message:'xx格式不正确' }`（async-validator 内置邮箱类型）。**要点**：① 与必填规则**叠加**（先 `required` 后 `type:'email'`，两者可并存于同一字段的规则数组）；② 对**非必填**字段的空值（`undefined`/`''`）自动跳过 `type:'email'` 校验，因此「可选邮箱留空」不会误报格式错误，无需自己判空；③ **铁律 R2**：TDesign/async-validator 内置的校验类型（`type:'email'`、`required`、`len/min/max/pattern`、TDesign 扩展 `telnumber`/`idcard` 等，见 `form-model.mjs` 的 `VALIDATE_MAP`）**必须优先使用**，不得手写正则/自定义 validator 重复实现；内置无法满足业务语义时才自定义并注明原因；④ 只对 `itemType==='mail'` 追加，普通 String 字段不做邮箱校验。`assets/core/components/cube/FormDialog.vue`（`rules` computed 按 itemType 追加 email 规则）已落地。

- **`itemType=mobile` 表单页必须加手机号校验——用 TDesign 内置 `telnumber` 规则（功能规范，遵循铁律 R2）**：`selectFormControl` 对 `itemType==='mobile'` 已返回 `'tel'`（渲染 `t-input type="tel"`），但**仅 `type="tel"` 不触发校验**——必须同时在 `FormDialog` 的 `rules` 里追加 `{ telnumber: true, message:'xx格式不正确' }`。**要点**：① **TDesign 内置了 `telnumber` 校验**（`/^1[3-9]\d{9}$/`，中国手机号），见 `tdesign-vue-next/es/form/utils/form-model.mjs` 的 `VALIDATE_MAP`——按铁律 R2 **必须用内置规则**，勿手写正则/自定义 validator；② 内置的 `telnumber`/`idcard` 等非标准 async-validator 类型在 `VALIDATE_MAP` 里，同样可用；③ 与必填规则**叠加**（`required` + `telnumber` 并存）；④ 非必填字段空值自动跳过格式校验，可选手机号留空不误报。`assets/core/components/cube/FormDialog.vue`（`rules` computed 按 itemType 追加 email/telnumber 规则）已落地。

- **`FormDialog` 日期范围控件（daterange/datetimerange）落到实体单列，存「开始,结束」逗号串（与搜索栏 dtStart/dtEnd 语义不同，务必分清）**：`selectFormControl` 对 `itemType==='daterange'`/`'datetimerange'` 返回 `'daterange'`/`'datetimerange'`，`FormDialog` 用 `<t-date-range-picker>` 渲染（datetimerange 加 `enable-time-picker`，`value-type` 分别为 `YYYY-MM-DD` / `YYYY-MM-DD HH:mm:ss`），**控件值恒为 `[start, end]` 数组**。**关键坑（与搜索栏差异）**：① 表单页实体只有一列，不能像搜索栏那样拆成 `dtStart`/`dtEnd` 两个查询参数（后端会忽略非列参数）——提交前由 `serializeRangeValue` 把 `[start,end]` 数组转成 `"start,end"` 逗号分隔字符串存实体单列；② 回填时 `deserializeRangeValue` 把字符串/数组还原为数组（空值→`[]`、单值→`[v,v]`），`FormDialog` 首帧把 range 字段初始化为 `[]`，避免 `t-date-range-picker` 绑定 `null`/`''`/`undefined` 时内部 `value[0]`/`value[1]` 访问崩溃（与多选控件同理）；③ `buildFormItems` 对 range 控件**不写 `maxlength`**（range 值非字符串）；④ range 与 multi/lov-table 并列归入 `full`（占整行栅格）。`assets/core/api/fieldRender.ts`（`isRangeControl`/`serializeRangeValue`/`deserializeRangeValue`）、`assets/core/components/cube/FormDialog.vue`（两个 `t-date-range-picker` 分支 + 首帧 `[]` 初始化 + 回填 `deserializeRangeValue` + 提交 `serializeRangeValue`）已落地。`ListSearchBar` 的 daterange 仍按 `dtStart`/`dtEnd` 两查询参数映射（见 §4.13），两者契约**不可混用**。

- **⚠️ TDesign `<t-form>` 的 `@submit.prevent` 会抛 `e.preventDefault is not a function`（高频坑，实测崩溃）**：`<t-form>` **不是原生 `<form>` 元素**，它**不发射原生 DOM submit 事件**，而是发射 TDesign 自定义 `submit` 事件，回调参数为 `{ validateResult, firstError, e }`（`e` 才是原生 event）。Vue 模板里写 `@submit.prevent="onSubmit"` 时，`.prevent` 修饰符会让 Vue 把**整个自定义对象**当原生 event 去调 `.prevent()` → 该对象无 `preventDefault` 方法 → 抛 `TypeError: e.preventDefault is not a function`（栈：`prevent runtime-dom.esm-bundler.js` → `onSubmit form.tsx`）。**修复（二选一）**：① **最简**：改 `@submit="onSubmit"`（**去掉 `.prevent`**）——TDesign `t-form` 内部已阻止原生表单提交与页面刷新，`onSubmit` 不需要、也不应使用原生 event；② 若确需原生 `preventDefault`，回调解构出 `e`：`onSubmit({ e }: any){ e?.preventDefault() }`，不要直接对首个参数调 `.prevent()`。**注意**：`onSubmit` 自身若不使用 event（绝大多数登录/提交场景），直接 `@submit="onSubmit"` 最干净。其它用 `type="submit"` 按钮 + 自定义 `@click` 提交（不经 `@submit`）的表单不受影响。本项错误写法曾出现在个人博客 Login.vue，已修正为 `@submit="onSubmit"`。


- ★★ **父表表单提交必须走 DTO 白名单：服务端托管字段提交空串会炸 .NET 反序列化 → `"The dto field is required."`（父子表整体提交契约，2026-09 实测）**：后端 `EntityController<TEntity, TUpsertDto>` 双泛型把 `Insert/Update` 绑定到 Upsert DTO（只含业务可写列），但前端 `GetPage` 元数据下发的字段集是**实体全字段**（含单号 BillNo、状态 Status、OccurTime/ConfirmTime 等服务端托管字段）。`FormDialog` 若照全字段集渲染并提交，新增场景这些字段以**控件通用默认值**入 payload：`date` 默认 `""`、number 默认 `""` → .NET JSON 反序列化对 `DateTime` 字段收到 `""` **直接抛绑定异常 → 整个 dto=null** → 框架报 `"The dto field is required."`（误导性文案：其实是某个 DateTime 成员炸了，不是 dto 本身没传；curl 二分逐个删键才定位到 `OccurTime:""`）。**修复三层（缺一不可）**：① 父表加 **`submitFields` 白名单**——`ListPage.formFields` 只保留 DTO 真实字段（camelCase 键，如 StockBill=`['billType','warehouseID','toWarehouseID','supplierID','deptID','userID','sourceType','sourceID','remark']`），白名单**按「提交目标字段名」匹配**：`isMappedField(f) ? f.mapField : f.name`——直接按 `f.name` 匹配会把 `WarehouseName→mapField=WarehouseID` 这类**虚拟名称列一起滤掉**（列名不在白名单，但它提交时写回的是白名单里的 warehouseID），实测踩过；② `FormDialog.defaultValue` 对 `date/datetime` 控件返回 **`null` 而非 `""`**（null 能被 .NET 正常反序列化为可空/缺省）；③ 明细行 `blankLine()` 里 number/lov 列初值给 **`0` 不给 `""`**（Int32 列同理炸）。**判据**：后端 400 且 message 含 `dto field is required` → 先抓真实请求体逐键删（curl 复现），99% 是空串喂给了非 string 列。注册表范式见项目 `src/masterDetail.ts`（父子表唯一权威：childController/fk/columns/minLines/submitFields/readOnlyDetail）。

- ★ **多 Area 拆分后跨区字典 404：基础档案下拉恒空，useLookups 须按候选区探测 + 列名别名（2026-09 实测）**：Cube 按业务拆 Area（Basic/Bill/Flow/Asset）后，`useLookups` 若固定用**父表所在区**拉外键字典（如 Bill 区的 StockBill 表单拉 `Warehouse`/`Supplier`/`StorageLocation`——这些实体在 **Basic 区**），请求 `GET /api/Bill/Warehouse/Index` 直接 404 → 下拉**静默空**（无报错，最难察觉）。**修复两招**：① `ENTITY_AREAS=['Basic','Bill','Flow','Asset']`，`candidates()` 对每个外键实体生成**跨区候选端点**（排除自身区后依次探测，命中即用）；② TDesign form-item class 与后端列名的驼峰差异要补 **`AREA_ALIAS`**：`towarehouse/fromwarehouse → 'Warehouse'`（`ToWarehouseID`/`FromWarehouseID` 剥 ID 后首字母小写得 `toWarehouse`，实际实体叫 `Warehouse`）。**通用规律**：外键字典解析 = 「列名剥后缀 → 猜实体名 → 跨区探测」三步，任何一步写死单区/单名都会在新实体接入时静默失效；新增实体验收必查表单下拉**有选项**（不只是不报错）。


## G7 登录页 / 会话 / 菜单外壳

**目录**：
- 菜单 submenu value 必须稳定唯一，否则"点一个全展开"
- ⚠️ `MenuSidebar` 必须显式传 `orientation`，否则侧栏变横向菜单多出 "..." 项（高频坑）
- ⚠️ 侧栏是「品牌色皮肤」，底色与文字令牌必须成对（两个方向都踩过坑，勿拆）
- 左侧菜单须按设计系统落地，勿用裸 `t-menu`
- 登录页必须按 `LoginConfig` 全字段动态组装，静态资源走 `/Content`（高频坑）
- 登录页四条约束：左栏文案按项目生成、账号密码不预填、页面不渲染实现细节、登录页与注册页均不让用户选租户（铁律 L1~L4）
- `security.challengeRequired` 严格以 LoginConfig 返回值为准：`true` 才走 Challenge-Response，`false`/缺省明文（高频坑：多余的挑战请求）
- `security.mfaAvailable` / `passwordComplexity` 等同理严格以 LoginConfig 返回值为准（高频坑：页面/校验与后端开关脱节）
- `MenuSidebar` 菜单请求必须 `try/catch`，401 不可抛到外层（高频坑，Uncaught AxiosError）
- 401 自动刷新令牌须排除认证端点 + 单飞守卫（高频坑：刷新死循环 / 并发重复刷新）
- 登录相关页调用 `auth` store helper，勿在组件内动态 `import('@/api/api')`（高频坑：构建告警 + 循环依赖）
- `Message.success/error` 报 `is not a function`（高频坑，会导致"登录成功不跳首页"）

**条目全文**：

- **菜单 submenu value 必须稳定唯一，否则"点一个全展开"**：`t-submenu` 的 `:value` 切勿用会冲突的 `node.text||node.title`——当真实后端菜单字段名不是 `text/title`（NewLife 常用 `Name`/`Url`/`Childs`/`Icon`，且常 PascalCase）时，这些取值全部为空/`undefined` → 多个 submenu 同 value → 点击任意一个，所有同值菜单同步展开（表现为"点一个全展开"）。必须按 `优先 url → 每行 id → 层级路径(m-i/m-i-j)` 生成唯一 value；并设 `t-menu :expand-mutex="true"` **同级别互斥展开（手风琴，一次仅一个；⚠️ 别写 `accordion`——`tdesign-vue-next@1.20.7` 的 `TdMenuProps` 无此属性，源码互斥逻辑只认 `expandMutex`，见 `es/menu/utils/v-menu.mjs` 的 `VMenu.expand()`）** + 受控 `expanded` 与 `@expand` 同步。字段读取需大小写兜底（`text/Text/name/Name`、`children/Children/Childs`、`url/Url`…）。`assets/core/components/cube/MenuSidebar.vue` 已落地该健壮实现（含图标 + 设计系统激活态）。

- **⚠️ `MenuSidebar` 必须显式传 `orientation`，否则侧栏变横向菜单多出 "..." 项（高频坑）**：组件内部是 `v-if="orientation === 'vertical'"` → `t-menu`（垂直）/ `v-else` → `t-head-menu`（横向弹层）。宿主 BasicLayout 若不传 `orientation="vertical"`，侧栏里会渲染成**横向 t-head-menu**——菜单项总宽超过 232px 窄容器时 TDesign 自动把溢出项折叠进一个 **"..."（more）菜单**，表现为"菜单莫名多出一层 ..."。正确装配：侧边布局 `<MenuSidebar orientation="vertical" :theme="setting.mode" :collapsed="setting.collapsed">` 放 t-aside；顶部布局（layout='top'）另放一份 `orientation="horizontal"` 于 t-header 并隐藏 t-aside；`theme/collapsed` 从 `useSettingStore()` 读取（`stores/setting.ts`，main.ts 已 `load()`）。

- **⚠️ 侧栏是「品牌色皮肤」，底色与文字令牌必须成对（两个方向都踩过坑，勿拆）**：设计体系=「品牌深底 + 白字」。`.side` 底色用 `var(--cube-sidebar-bg)`（tokens.css 政务蓝渐变兜底，运行时 `utils/color.ts` `getBrandPalette(主色)` inline 注入 `--cube-sidebar-bg/-bg-solid/-active-bg/-active-bar/-topbar-border`，随 SettingPanel 所选主色实时联动），菜单文字/激活/悬停用 `--cube-sidebar-text/-text-strong/-text-weak/-hover-bg`（白系）。坑①：把 `.side` 写成 `var(--td-bg-color-container)`（白底）→ 切主色侧栏无感知，用户投诉"没有应用主色调"；坑②：为迁就白底把文字改成 `--td-text-color-primary` → 恢复品牌深底后深底深字不可见。**铁律：成对改**——恢复品牌皮肤时 `.side`→`--cube-sidebar-bg` 且菜单文字→`--cube-sidebar-text` 系同时落地。暗色模式由 `theme-dark.css` `.t-theme-dark .side{background:color-mix(...)!important}` 接管为品牌暗调底，白字令牌在其上仍可读。顶栏可保留白底，但 `border-bottom:1px solid var(--cube-topbar-border)` 与主色联动作呼应。

- **左侧菜单须按设计系统落地，勿用裸 `t-menu`**：设计系统（见 `design-proposal.md` 与 `prototype.html` 侧边栏规范）要求每个菜单带图标、激活态为「品牌色浅底 `#f2f7ff` + 品牌色文字 + 字重 500 + 左侧 3px 品牌色强调条」、悬停态浅灰底、菜单项圆角 40px 高（子级 13px），且一级分组名视为分组标题视觉。裸 `t-menu` 仅用默认激活色、无图标、无强调条，即“未落地设计系统”。参考 `assets/core/components/cube/MenuSidebar.vue` 的 `:deep(.t-menu__item.t-is-active)` 等样式直接复用。

- **登录页必须按 `LoginConfig` 全字段动态组装，静态资源走 `/Content`（高频坑）**：登录页左栏系统名、`loginLogo`/`logo`、登录背景 `loginBackground`、登录方式开关（`login.password/sms/mail/captcha`）、注册入口（`register.enabled`）、第三方登录（**实测真实后端键名为 `oAuth`（大写 A），文档写全小写 `oauth`**——只按文档读 `config.oauth` 会导致按钮不渲染；统一读 `config.oAuth`，`getLoginConfig` 内已双向归一）、版权（`copyright` 含 HTML 链接，用 `v-html` 渲染）、备案号（`registration`）全部由 `GET /Auth/LoginConfig` 返回驱动，**前端不得硬编码**文案/Logo（注：此处「不得硬编码」指**系统名/Logo/版权等可配置项**；左栏业务定位语等 `LoginConfig` 不提供的文案，按铁律 **L1** 由项目生成的 `PROJECT` 常量给出，二者不冲突）。**⚠️ `LoginConfig` 可带 `?tenant=` 查询参数，但登录页 / 注册页不得因此新增租户选择控件（铁律 L4）**——租户由后端在登录响应头 `X-Tenant` 下发，前端只接住。后端返回的静态资源路径（Logo/背景/OAuth 图标）一律落在 **`/Content` 目录下**（如 `/Content/images/logo/NewLife.png`），**无需登录即可公开访问**；前端 `vite.config.ts` 须把 `/Content` 也加入 dev 代理（与 `/api`/`/Auth`/`/Mfa`/`/cube` 并列）转发到后端，否则浏览器把 `/Content/...` 当 SPA 路由返回 `index.html` → 图片 404。**切忌**给这些路径加 `/api` 前缀或当 SPA 路由。`security.passwordComplexity=true` 时表单下展示密码强度规则（`security.passwordStrength` 正则）；`register.requireMailVerify`/`requireMobileVerify` 控制注册校验。`assets/core/pages/LoginView.vue`（**全特性登录页模板**，15512 B；`assets/` 下**有此文件**，勿再误传「只在 demo」）已按此动态组装落地（Logo 回退：有 `loginLogo`/`logo` 走 `<img>`，否则系统名首字母方块；OAuth logo `onerror` 降级为文字）。

- **登录页四条约束：左栏文案按项目生成 / 账号密码不预填 / 页面不渲染实现细节 / 不让用户选租户（铁律 L1~L4，2026-09 新增）**：① **L1**——登录页左栏的品牌定位语（`PROJECT.tagline`）、核心能力要点（`PROJECT.highlights`）、表单上方说明（`PROJECT.subtitle`）**必须按当前项目业务生成**，模板默认值是空串，留空即不渲染；**严禁**照抄「NewLife.Cube · TDesign Vue Next」这类技术栈话术，也不要用「Sign in to continue」之类通用英文占位。`LoginConfig` 只提供系统名 / Logo / 版权，**给不出**业务定位语，故 L1 的文案只能由生成时按项目填写。② **L2**——`username` / `password` 一律 `ref('')`，**严禁** `ref('admin')`；页面**严禁**出现「默认账号 admin / admin」「测试账号 …」之类提示（测试口令只写进 README / 交付说明）。③ **L3**——页面**严禁**渲染任何实现细节或契约说明：接口路径（`/Auth/Login`、`/Auth/Challenge`、`/api/...`）、加密方式（「密码以明文提交」「RSA 加密传输」）、配置开关名（`challengeRequired`、`mfaAvailable`、`security.*`）、环境状态（「本环境未启用…」）。这些**只写在代码注释里**。④ **L4**——**登录页与注册页均严禁**出现租户/校区/组织选择控件（形如 `<t-input v-model="pw.tenant" placeholder="租户编码（可选，多租户）">`、租户 `t-select`、租户 `t-tabs`），登录表单对象里**严禁**有 `tenant` / `tenantCode` 字段（`reactive({ username, password, tenant })` → 不合格），**注册表单同样严禁**（`reactive({ username, email, password, confirmPassword, tenant })` → 不合格），且注册页**不得** `localStorage.setItem('cube_tenant_code', …)` / `auth.setTenant(…)`（那是登录响应拦截器的活儿）。租户上下文**由后端在登录响应头 `X-Tenant` 下发**：`http.ts` 响应拦截器捕获 → `setTenantCode()` 持久化（`cube_tenant_code`）→ 请求拦截器统一注入 `X-Tenant`（主）/ `X-Tenant-Id`（legacy）。确需切换租户，只允许在**登录后的顶栏切换器**做（`auth.setTenant()` + 刷新数据）。注册用户的租户归属由**后端按邀请 / 域名映射 / 默认租户分配**，前端不提供入口。理由：租户是**账号的属性**而非登录/注册选项，手填租户 Code 反直觉且极易出错（填错 → 落到错误数据域或直接 403），多租户部署下用户通常根本不知道自己的租户 Code，注册时更是凭空要求新用户知道一个他不知道的编码。四条均为交付验收项，见 `SKILL.md`。落地文件：`assets/core/pages/LoginView.vue`、`references/scaffold/src/pages/LoginView.vue`（两份相同）、`（已归档）lite-demo/src/pages/LoginView.vue`、`（已归档）lite-demo/src/pages/RegisterView.vue`。

- **`security.challengeRequired` 严格以 LoginConfig 返回值为准：`true` 才走 Challenge-Response，`false`/缺省明文（高频坑：多余的挑战请求）**：登录是否加密由 `LoginConfig.security.challengeRequired` 决定，**不是**无条件请求。`/Auth/Challenge` 是取 RSA 公钥的公开端点；`challengeRequired===true` 时才请求 `/Auth/Challenge` 并用 RSA-OAEP/SHA-256 加密密码提交；`challengeRequired===false` 或该字段缺失时密码以明文提交（`challengeId` 留空），**不得再请求 `/Auth/Challenge`**（否则多发一次后端未启用的挑战请求、与配置自相矛盾，实测：config 返回 `challengeRequired:false` 登录仍请求 `/Auth/Challenge`）。正确做法：`loginWithPassword` 增加 `challengeRequired` 入参（**默认 `false`、`严格以 LoginConfig 为准`**），调用方传 `config.security?.challengeRequired === true`（而非 `!== false`），仅该值为 `true` 时加密；`false`/缺省**跳过**，直接明文。
  **⚠️ 该值只做「逻辑门控」，不生成任何给终端用户看的文案（2026-09 口径变更，废止旧要求）**：曾要求在登录页按 `=== true` 切换展示「加密传输 / 明文提交」说明，并写「根据 LoginConfig（challengeRequired=…）」——**已废止**，与铁律 **L3**（页面禁止渲染实现细节 / 契约说明）直接冲突。`challengeRequired` / `mfaAvailable` / `security.*` 等开关一律**只写在代码注释里**，不得进入 UI 文案；需要给用户的提示只写业务语义（如「请输入账号密码」），不写接口路径、加密方式、配置项名。`assets/core/stores/auth.ts`（`loginWithPassword` 的 `challengeRequired` 参数门控，默认 `false`）+`assets/core/pages/LoginView.vue`（**全特性登录页模板**，含 MFA / Challenge / OAuth / 短信邮件码 / 图形码 / AuthCategory；2026-09-13 实测校准：**它才是完整版**，`（已归档）lite-demo/src/pages/LoginView.vue` 仅 83 行才是精简版）（调用传 `=== true`，页面不再渲染 `loginNote` 类实现细节文案）已落地。

- **`security.mfaAvailable` / `passwordComplexity` 等同理严格以 LoginConfig 返回值为准（高频坑：页面/校验与后端开关脱节）**：`LoginConfig.security` 下的每个布尔开关都必须**直接驱动**页面与登录逻辑，禁止硬编码默认开启或「缺省即开」。① `mfaAvailable===true` 才允许进入二步验证步骤（即便后端误返回 `mfa_required` 也按失败提示，不进 MFA）；`false`/缺省不渲染 MFA。② `passwordComplexity===true` 且后端给出 `passwordStrength` 正则时，注册/重置密码**才**套该正则（TDesign 内置 `pattern`，R2 优先内置），同时仅在二者皆有时才显示复杂度提示文案（避免 config 缺 `passwordStrength` 时显示不匹配的提示）；`false`/缺省不强制复杂度（仅非空）。③ 登录方式/找回密码渠道同样严格：`login.sendCode===true` 或 `login.sms/mail===true` 才显示「忘记密码」入口与对应渠道（单选 radio 按 `channels` 动态生成，无可用渠道则禁用并回登录）；`login.captcha===true` 才渲染图形验证码；`register.enabled!==true` 直接回登录、不渲染注册表单；`register.requireMailVerify/requireMobileVerify===true` 才出现邮箱/手机字段。`assets/core/pages/LoginView.vue`（**全特性登录页**，含 MFA / Challenge / OAuth / 短信邮件码 / 图形码 / AuthCategory）、`（已归档）lite-demo/src/pages/RegisterView.vue`、`（已归档）lite-demo/src/pages/ForgotPasswordView.vue`（后两页为 demo 独占，`DEMO-ONLY`，scaffold/core 不提供）均已按上述开关驱动。

- **`MenuSidebar` 菜单请求必须 `try/catch`，401 不可抛到外层（高频坑，Uncaught AxiosError）**：侧边栏 `onMounted` 调 `getRaw('/api/Admin/Index/GetMenuTree')` 拉菜单，**必须包 `try/catch`**——该请求 401（未登录/令牌失效）时，Axios 拒绝若无接收方会冒泡成 `Uncaught (in promise) AxiosError: Request failed with status code 401`（控制台红错，且渲染链被打断）。`http.ts` 拦截器本就会处理 401（清 token + 跳 `/login`），故菜单加载器只需 **`catch` 中静默忽略 401、其余异常仅 `console.warn`**，绝不 `throw`。同因：任何 `onMounted`/`watch` 内的 `getRaw`/`getApi` 在未登录即可触发的请求都需 `try/catch`，否则一个未捕获 401 就崩整页。`assets/core/components/cube/MenuSidebar.vue` 已落地（`catch` 静默 401）。

- **401 自动刷新令牌须排除认证端点 + 单飞守卫（高频坑：刷新死循环 / 并发重复刷新）**：`accessToken` 过期后前端应自动用 `refreshToken` 调 `POST /Auth/Refresh` 续期并重放原请求（技能 `assets/core/api/http.ts` 当前为「401 直接清令牌跳登录」，**未内置静默刷新**；若需按文档 §6 开启令牌轮换，请在 `src/api/http.ts` 响应拦截器内自行落地，并遵守本节三处避雷）。三处必避雷：① **`/Auth/Refresh` 本身及全部认证端点（`/Auth/Login`、`/Auth/LoginConfig`、`/Auth/Challenge`、`/Mfa/*`）必须排除在刷新逻辑外**（`isAuthEndpoint` 判定）——否则刷新请求自己 401 又触发刷新，形成死循环；② **并发单飞守卫**（`refreshInFlight` 模块级 Promise）：多个受保护接口同时 401 时只真正刷新一次，其余复用同一结果，避免并发打爆 `/Auth/Refresh`；③ **刷新失败即跳登录**（`handleUnauthorized` 清令牌 + `location.href='/login'`，非 `router.push`、加 `pathname!=='/login'` 防循环），不再无限重试。登录/刷新/MFA 走 `rawHttp`（无 `/api` 前缀），这些端点自动绕开刷新分支。

- **登录相关页调用 `auth` store helper，勿在组件内动态 `import('@/api/api')`（高频坑：构建告警 + 循环依赖）**：`ForgotPasswordView`/`RegisterView`（这两页的实现样例随 lite demo 归档，见技能仓库 `.archive/cube-webapi-tdesign--demo-lite/src/pages/`）需 `resetPassword`/`registerUser` 时，应直接调用已注入的 `auth` store 方法，而非在组件内 `import('@/api/api')` 动态引入——后者触发 Vite 动态导入告警且易与 api 实例形成循环依赖（且 `@/api/api` 这一路径已按铁律 H1 删除，动态导入会直接构建失败）。`assets/core/stores/auth.ts` 已导出 `resetPassword`/`registerUser`/`sendCode`/`verifyMfa`，登录三页统一经 store 调用。

- **`Message.success/error` 报 `is not a function`（高频坑，会导致"登录成功不跳首页"）**：TDesign Vue Next 中 `Message` 是**组件**，`MessagePlugin` 才是**函数式调用对象**。`import { Message } from 'tdesign-vue-next'` 后调 `Message.success(...)` 会抛 `TypeError: Message.success is not a function`；若该调用处在 `try` 内、其后还有 `router.replace(...)` 等跳转逻辑，异常会中断 `onSubmit`，表现为"后端已返回登录成功、token 已写入 localStorage，但页面不跳首页、必须刷新才进"——刷新后应用重启读到 localStorage 的 token 直接进首页，极具迷惑性。**统一写法**：`import { MessagePlugin } from 'tdesign-vue-next'` 并 `MessagePlugin.success/error/warning/info(...)`。`app.use(TDesign)` 全量引入已自动注册 `MessagePlugin`，无需额外 `app.use`。本项目 `LoginView/SyncCenter/ListPage/FormDialog` 已全部修正为 `MessagePlugin`。


- **左侧菜单栏一片空白（真凶＝令牌键名不一致 + 白底白字）——2026-09 实测（FE-08）**：症状「登录成功、外壳正常、左侧菜单没有任何显示」。两个必查点：① **请求头有没有 `Authorization: Bearer`**——若组件误引了第二套 axios 实例（技能早期 `api.ts`，令牌键 `cube_token`，与 `token.ts` 的 `assets_token` 不一致），请求拦截器取不到令牌 → `GET /api/Admin/Index/GetMenuTree` 恒 **401** → `menus` 恒为空数组。修复：统一到 `@/api/http` 并删除第二套实例（铁律 H1/H2）。实测后端只认 `Authorization: Bearer <jwt>`：发 `Authentication: Bearer` 头 → 401；不带 Authorization 仅带 Cookie（`.Cube.Session`）→ 401。② **菜单底色与文字色是否同色**——`MenuSidebar` 早期无条件使用 `--cube-sidebar-text`（白色系变量，为深色侧栏设计），若宿主 `BasicLayout .side` 是白底，就构成「白底白字」：DOM 里菜单节点齐全（实测 53 个 `.t-menu__item`、`GetMenuTree` 200）却肉眼完全不可见。修复：组件按 `theme` prop 输出 `.cube-menu--light` / `.cube-menu--dark` 分支，默认 light 使用 `--td-text-color-primary`。**自查手段（CDP）**：读 `document.querySelectorAll('.t-menu__item').length` 与 `getComputedStyle(el).color` 及祖先链背景色——数量 > 0 而两者同色（对比度≈1）即为配色问题，数量 = 0 则回到 ①。

## G8 前端工程实践（Vite / 构建 / 脚手架 / 编辑器）

**目录**：
- 构建清空 dist 触发 safe-delete 报错 / dist 被进程锁定（环境 artifact + 正确处置）
- ⚠️ `@wangeditor/editor-for-vue` 禁止把钩子放进 `defaultConfig`（高频坑，粘贴即抛错）
- 📦 前端工程实践聚合（Vite / npm / 构建 / 脚手架 / 请求层，实测于 NewLife.Cube WebApi + Vue3 + TDesign 个人博客项目）
- ⚠️ **tdesign-starter-cli 初始化四坑**（用 `-temp all` 且用 `printf '\n' |` 非交互 / `prepare` 致命 / 上游演示业务代码必删 / 对象式 `manualChunks` 在 vite@8 已废弃）—— **铁律 C1 · R4 · R5**
- 改 Mock 后端 `backend/server.mjs` 后必须重启 Node 进程（高频坑：命中旧契约）
- 「源码明明改对了，错误却一模一样复现」→ 先怀疑 stale（陈旧）构建产物，而非继续改源码（高频坑第一名，实测反复发生）

**条目全文**：

- **⚠️ tdesign-starter-cli 初始化四坑（铁律 C1 / R4 / R5）**：**唯一受支持组合 = `printf '\n' | npx --yes tdesign-starter-cli@0.5.3 init <名> -type vue3 -temp all`**（v0.5.3，**完整脚手架**。2026-09-13 `find -type f` 为 193；**2026-10-04 同一命令复跑为 173，且不再生成 `.husky/`、`.vscode/`**。缺这两项目录不是失败。`-bt/--buildToolType` 只对 `lite` 生效，别再写）。四个坑按下面顺序处理：
  1. **`-temp all` 的「选择包含模块」提示可以脚本化**：它会弹 `? 选择包含模块：`（选项 `全部` / `自定义选择`），**回车即选中默认项「全部」**，故命令前加 `printf '\n' |` 即可非交互执行。2026-09-13 实测 exit=0、193 件；2026-10-04 同一 CLI 为 exit=0、**173** 件。
     > ⚠️ **旧断言已证伪**：早期文档称「`all` 是交互式箭头多选，非 TTY 下必崩（`ERR_USE_AFTER_CLOSE`），不可脚本化，固定用 `-temp lite`」——**作废**。`lite`（13 件）已废除：它连 `vue-router`/`pinia`/`axios` 都不含、没有 `tsconfig.paths`、没有 `@` 别名、没有 `.gitignore`，全部要手补。选 `all` 的收益正是「工具链完整」。
     清单：`node references/scripts/check-starter-align.mjs --manifest`（打印 `all` / `lite` **两套**）。
  2. **CLI 的 `scripts.prepare` 会让 `npm install` 失败（最致命）**：CLI 生成的 `package.json` 带 `"prepare": "node -e \"if(require('fs').existsSync('.git')){process.exit(1)}\" || is-ci || husky install"`，而 **`is-ci` 根本不在 `dependencies` 里**；CLI 又**自行 `git init`**（`.git/HEAD` = `refs/heads/master`），于是 `existsSync('.git')` 为真 → `process.exit(1)` → 短路落到 `is-ci` → 命令不存在 → **实测 `npm run prepare` exit=1**。
     - `lite` 下 ⇒ **`npm install` 必然失败**；`all` 下 ⇒ 恰好**不阻断安装**（exit=0），但会持续污染安装日志。
     - **两种血统都必须删**，生成后第一件事：
     ```bash
     node -e "const f='package.json',p=JSON.parse(require('fs').readFileSync(f,'utf8'));delete p.scripts.prepare;p.private=true;require('fs').writeFileSync(f,JSON.stringify(p,null,2)+'\n')"
     ```
     - 若要保留 husky 能力，可另起一个非 `prepare` 名的脚本：`"husky:init": "husky"`。
  3. **`all` 的 `src/permission.ts`、`src/pages/**`、`src/layouts/**`、`src/api/**`、`src/router/modules/**`、`src/store/**`、`src/style/**`、`src/utils/**`、`src/components/**`、`src/assets/**`、`mock/**` 必须删**：这些是上游演示业务代码，与本技能 `assets/core/` **同路径不同内容** —— 不删则「同名文件互相覆盖 / 悬空 import / 编译出一堆与本技能无关的页」。删完记得**目录归一**：`src/store/` → `src/stores/`、`src/style/` → `src/styles/`（与 `assets/core/{stores,styles}/` 一致，`main.ts` 的 `import ... from './stores'` 同步改）。
     另删上游仓库文档与 CI：`README*.md` `CHANGELOG.md` `LICENSE` `PUBLISH.md` `docs/` `.github/` `.cnb*` `.gitattributes`。
     **要保留**的 `all` 工具链件：`.gitignore` `.editorconfig` `.npmrc` `.prettierrc.js` `.stylelintignore` `.vscode/` `.husky/` `.env*` `eslint.config.js` `stylelint.config.js` `commitlint.config.js` `package-lock.json`。
  4. **`all` 是 `vite@8`（rolldown），对象式 `manualChunks` 已废弃**：写 `build.rollupOptions.output.manualChunks = { ... }` 会 **TS2322**（该字段只剩函数形式，源码注释明示 *object form is not supported*）且运行时**被静默忽略**；`manualChunks` 与 `codeSplitting` 并存时前者被静默忽略。对象式分包必须写 **`build.rolldownOptions.output.codeSplitting.groups`**（`CodeSplittingGroup[]`，字段 `name` + `test`）。详见 SKILL.md §4.19.1 R4。
     > 附带坑（R5）：`all` 用 `vue-tsc@3` + `typescript@6` + `tdesign-vue-next@1.20.2`，**TDesign 事件/属性类型远比 `lite` 严格**。模板里写内联窄类型箭头（如 `@change="(v: LayoutMode) => ..."`）会因**参数逆变**报 `TS2322`。修法见 SKILL.md §4.19.1 R5 的症状对照表。
  **验证**：`node references/scripts/check-starter-align.mjs <工程目录>`，退出码 0 = 仍是 CLI 产物形态（脚本**自动判 `all`/`lite` 血统**：骨架齐全 / 无 `prepare` / 必需依赖在位 / `@` 别名 vite+tsconfig 成对 / `index.html` 有 favicon 与挂载点 / 无对象式 `manualChunks`）。再补 `npx vue-tsc --noEmit`（**0 错误**）+ `npx vite build`。
  **症状 → 根因速查**：`npm install` 报 `'is-ci' 不是内部或外部命令` → 坑 2；`init` 提示「选择包含模块」卡住 → 漏了 `printf '\n' |`（坑 1，**不是**「不可脚本化」）；`Cannot find module 'vue-router'` → 误用了 `-temp lite`（坑 3）；`vue-tsc` 报一串 `TS2322 ... is not assignable to type '(value: X, ...) => void'` → R5（事件参数写窄了）；`vite.config.ts` 写对象式 `manualChunks` 报 TS2322 → R4；`public/favicon.ico` 缺失 / 浏览器对 `/favicon.ico` 报 404 → CLI 产物被误删或未走 CLI；`build` 不做类型检查 → 未把 `build` 保持为 `vue-tsc --noEmit && vite build`。

- **构建清空 dist 触发 safe-delete 报错 / dist 被进程锁定（环境 artifact + 正确处置）**：在 WorkBuddy 沙箱中 `vite build` 清空旧 `dist` 时，底层把 `fs.rmSync` 包装成 trash 操作，可能在 Windows 上抛 `safe-delete` 错误（**与代码无关，模块编译均通过**，不是编译失败）。此外若有 node 进程（静态服务 / vite 监视器）持有 `dist` 内文件句柄，`dist` 会**创建/改名均 `Permission denied`**。**正确处置（按序）**：① 先构建到**临时目录**验证编译与产物：`npm run build -- --outDir dist-check`，再 `grep` 该目录产物确认新逻辑存在；② **不要**对 `dist` 做 `mv`/`rm -rf` 后再 `mv` 新目录回去——沙箱 shim 会异步清掉临时目录，实测出现「`dist` 和 `dist-check` 同时消失、产物丢失」；③ 若 `dist` 被锁（服务正持有其句柄），直接 `cp -r dist-check/. dist/` **覆盖内容**（服务持有的目录句柄不变，硬刷新即生效），并核验 `index.html` 引用的 hash 与新产物一致（`grep -oE 'assets/index-[A-Za-z0-9_-]+\.js' dist/index.html`，再确认该文件存在）；④ 治本：停掉占用 `dist` 的服务进程（Windows：`Get-CimInstance Win32_Process -Filter "Name='node.exe'"` 找 PID → `Stop-Process -Id <pid> -Force`）后再 `npm run build`。

- **⚠️ `@wangeditor/editor-for-vue` 禁止把钩子放进 `defaultConfig`（高频坑，粘贴即抛错）**：包装层在运行时检测 `props.defaultConfig.customPaste` 等钩子，一旦存在即抛 `Error: 请使用 '@customPaste' 事件，不要放在 props 中 / Please use '@customPaste' event instead of props`（源码 `genErrorInfo()` 写死文案；**触发时机是用户粘贴时**，创建编辑器不报错，故容易漏测）。受影响钩子全集：`customPaste`/`onCreated`/`onChange`/`onDestroyed`/`onMaxLength`/`onFocus`/`onBlur`/`customAlert`。**铁律：钩子一律走模板事件**（`@on-created` / `@on-change` / `@custom-paste` / `@custom-alert`），`defaultConfig` 只放纯配置（`placeholder`/`MENU_CONF`/`readOnly` 等）。`customPaste` 事件签名 `(editor, event, callback)`：处理完自定义逻辑后 `event.preventDefault()` + `callback(false)` 阻止默认粘贴、`callback(true)` 放行（返回值 false 亦可阻止）。典型用途——粘贴 Markdown 自动转富文本：检测剪贴板 `text/plain` 像 Markdown 且无 `text/html` → `editor.dangerouslyInsertHtml(markdownIt.render(text))` + `callback(false)`。本项目 RichEditor.vue 曾把 `editorConfig.customPaste = ...` 写进 defaultConfig 导致生产站每次粘贴抛错且功能失效，已改为 `@custom-paste` 事件修复（commit 3406d4c）。

- **📦 前端工程实践聚合（Vite / npm / 构建 / 脚手架 / 请求层，实测于 NewLife.Cube WebApi + Vue3 + TDesign 个人博客项目）**：以下前端专属落地细节统一归口本 skill（与 `cube-webapi-backend` 第十四节后端契约互补，避免前后端知识错置）：
  - **Vite 代理 target 必须 `127.0.0.1` 而非 `localhost`**：Windows 沙箱下 `localhost` 间歇 502（DNS 解析问题）。代理白名单与 H3 相同：`/api` `/Auth` `/Mfa` `/Sso` `/Cube` `/cube` `/Content` → `http://127.0.0.1:<后端端口>`（默认 5052）。不要再加 `'^/Admin/Index/'`。代理 target 用 127.0.0.1；浏览器入口可以用 localhost。排查先 `netstat` 确认监听协议栈。
  - **npm registry 卡死**：默认 registry 在沙箱/国内环境会**长时间无进展**（实测 21 分钟 0 输出）。改用 `npm install --registry=https://registry.npmmirror.com`（2 分钟装完）。`rm -rf node_modules` 触发沙箱批量删除拦截，**不要强删**，直接重试 install 增量对齐。
  - **TDesign 全量引入 chunk 过大**：`npm run build` 报 chunk >500KB。**`all` 血统（vite@8 / rolldown）用 `build.rolldownOptions.output.codeSplitting.groups`** 拆 `vue`/`tdesign`/`vendor` 独立包（**不要**写对象式 `manualChunks`，已废弃，见铁律 R4）；`lite` 血统（vite@5 / rollup）才是 `build.rollupOptions.output.manualChunks`。⚠️ 无论怎么拆，`tdesign` 单包仍会 >500KB（全量组件库体量），**属预期**，不要为消警告去改配置。
  - **生产 base 路径**：部署到子路径（如 `/blog/`）时 `vite.config.ts` 设 `base: '/blog/'`，`createWebHistory('/blog/')` 同步，Nginx 按子路径反向代理（前端 `/blog` + 后端 `/blog/api`）。
  - **删除确认用 `DialogPlugin.confirm`** 而非 `window.confirm`（TDesign 规范、可定制文案、可防误删）。
  - **SQLite 并发死锁 → 首页加载转圈**：后端 SQLite 同页 3+ 并发查询会死锁（busy timeout 不够），前端表现为列表永远 loading。**前端规避**：串行发请求（先 `loadMeta()` await 完再 `loadArticles()`），勿 `Promise.all` 并发打同库多接口；治本在后端连接串加 `Journal Mode=Wal;Busy Timeout=30000`（与 `cube-webapi-backend` §14.5 / §14.8 同一条，键名是带空格的 `Data Source=`）。不要再写 `Busy Timeout=15000`。
  - **富文本编辑器选 `@wangeditor/editor-for-vue@5` + Markdown 粘贴兼容**：博客/内容站需要在「富文本可视化编辑」与「Markdown 源码粘贴」之间兼容。做法：① 安装 `@wangeditor/editor@^5.1.23` 与 `@wangeditor/editor-for-vue@^5.1.12`；② 封装 `RichEditor.vue`，`v-model` 接收/输出 HTML 字符串；③ 编辑器图片上传用 `editor.getConfig().MENU_CONF['uploadImage'].customUpload`，内部调项目封装的 `postApi('/{Area}/{Controller}/UploadFile', formData)`（字段名 `file`），成功后 `insertFn(filePath)`；④ Markdown 粘贴转富文本：**用 `@custom-paste` 事件绑定**（切勿写进 `defaultConfig.customPaste`，包装层会在粘贴时抛错，见本文件 G8 对应条目）——事件回调 `(editor, event, callback)` 里检测剪贴板 `text/plain` 像 Markdown 且无 `text/html` → `editor.dangerouslyInsertHtml(markdownIt.render(text))` + `callback(false)`；⑤ 详情渲染组件做 HTML 直通：检测到内容以 `<` 开头即 `v-html`，否则走 `markdown-it` 渲染旧数据，保证历史 Markdown 文章不破。
  - **wangEditor v5 内容注入契约（无源码模式，实测）**：① v5 **没有「源码模式」**，把 HTML 写入编辑器只有两条路——真实 Ctrl+V 粘贴富文本（`text/html` 剪贴板数据），或代码 `editor.setHtml(htmlString)`；② **合成 `ClipboardEvent('paste')` 派发不生效**（wangEditor 内部粘贴处理不响应合成事件），端到端验证必须真实键盘粘贴；③ 粘贴会**过滤 `<video>`**（`<img>` 正常）——视频需在编辑器工具栏放开 `group-video` 菜单 + 配置 `MENU_CONF['uploadVideo']` 走 UploadFile 上传后插入，或 `setHtml` 注入；④ 外部文章转 wangEditor 发布时，div 卡片/网格/flex 布局会被拍平成段落，须重构为编辑器原生元素（h1-h5/p/blockquote/table/ol/ul/img + span 内联 style），CSS `<style>` 块会被丢弃须全内联（完整转换流程已沉淀在 `inline-html-for-wangeditor` 技能）。
  - **请求层三件套完整代码不再内嵌**：`http.ts` / `camel.ts` / `auth.ts`（token 存取、`camel`/`camelize` 消费端归一、双 axios 实例 + Bearer 注入 + 401 刷新重放）真身在 `assets/`（拷贝模板源）与 `references/scaffold/src/`（生产级编排层，唯一真相源），直接拷贝该处代码，避免双份漂移。⚠️ **勿从 lite demo（已归档，`.archive/cube-webapi-tdesign--demo-lite/src/api/`）取**：demo 的 `http.ts`（9105B vs 14427B，未拆出 `./token`）/ `camel.ts`（879B vs 2306B）/ `auth.ts`（store 内联，上一代形态）均为**精简变体**（`DEMO-DIVERGENT`）；且 demo **没有** `api/token.ts`，照抄会造成「令牌能力缺失」。分页/门户两种 `data` 形状差异仍在业务层分支处理；后端契约（`access_token` snake、6.15 实体行 camelCase、路由 `Detail?id=`）见 `cube-webapi-backend` skill §14。

- **改 Mock 后端 `backend/server.mjs` 后必须重启 Node 进程（高频坑：命中旧契约）**：Node 运行 `server.mjs` **不热更新**——改文件不杀旧进程，新请求仍由旧代码处理（典型：把 `oAuth` 改 `oauth` 后 curl 仍返旧键名，误以为前端没生效）。正确做法：改完先 `pkill -f "node backend/server.mjs"`（Windows `Stop-Process -Id <pid>`）杀旧 PID，再 `npm run mock` 重启；验证用 `curl :3001/Auth/LoginConfig` 直连确认契约已更新。同理 Vite `npm run dev` 端口（如 5173）被占时会顺延到 **5174**（以终端输出为准）——`curl` 验证须认准实际端口，否则命中旧 dev（其代理指向旧 Mock）造成「改了没生效」假象。

- **「源码明明改对了，错误却一模一样复现」→ 先怀疑 stale（陈旧）构建产物，而非继续改源码（高频坑第一名，实测反复发生）**：典型序列——修好 `src/api/auth.ts` 的 `category`、编译 0 错误，但页面报错照旧。**此时第一动作是核验「实际在被服务的那份产物」，不是继续读源码**：`grep -roE 'category:"[^"]*"|access_token|AccessToken' dist/assets/index-*.js`。实测真实案例：源码已是 `category: AuthCategory.Password`（=整数 0），`dist/assets/index-*.js` 里却仍 grep 到 `category:""`（旧 bug）——用户一直在跑修复前构建的 `dist`，于是 `$.category` 转换失败无限复现，**源码对了也白搭**。
  **验证闭环（改完登录/契约类代码必做四步，缺一即「改了没生效」）**：① `npm run build` 退出码 0；② **grep 产物**确认新逻辑关键字**存在**、旧 bug 关键字**不存在**（新包应有 `category:0`、`access_token`，且**无** `category:""`）；③ 浏览器**硬刷新**（Ctrl+Shift+R）；④ dev 模式则**重启 dev server 会话**（旧会话可能未热更）。
  **最快判定手段：用 node 直接跑归一化函数验证真实 payload**——把后端返回的真实 JSON 喂给 `normToken`，看输出 `accessToken` 是否非空，可立刻区分「前端解析 bug」「产物陈旧」「后端问题」三类根因：
  ```bash
  node -e 'const real={code:0,data:{access_token:"JWT.xxx",refresh_token:"REF.xxx",expire_in:0}};
  const normToken=d=>{const o=d??{};return{accessToken:o.accessToken??o.AccessToken??o.access_token??"",refreshToken:o.refreshToken??o.RefreshToken??o.refresh_token??"",expireIn:o.expireIn??o.ExpireIn??o.Expire??o.expire_in??0}};
  console.log(JSON.stringify(normToken(real.data)));'
  ```
  **契约铁律**：字段名以后端**真实 HTTP 响应**为唯一权威（本次实测令牌为 snake_case），靠 `normToken` 三向兜底，不硬编码单一命名——文档、dll 反射、旧契约都可能与运行中的后端不一致。


## G9 Lov 值集 / CDP 验收技巧

**目录**：
- ⚠️ TDesign `<t-select>` 渲染为 `<div class="t-select">`，不是原生 `<select>`（验收高频误判）
- ★ **`Lov/Meta` 响应 `data` 下键为小写驼峰（`meta`/`inlineEnums`，后端序列化产物，非前端 camelize）** → 读 `data.meta` / `data.inlineEnums`（大写字为首字母的键恒 `undefined`）
- ★ **（已闭环）`InlineEnums` 的"键"曾被全局 camelize 破坏**：`Enum.X` → `enum.X` 与 `RefLovCode` 值对不上 → `refLovCode` 列翻译恒失效（显示原始 0/1/2）；**2026-09 camelize 已移除，根因消除**，`useLov` 另留大小写不敏感复原兜底
- ★ 非实体端点 `GetMenuTree` 带 `/api` 前缀；Mock/代理不匹配前缀会落到实体正则 → 404 → 菜单空
- LIST 型值集模板已有：`assets/core/components/cube/LovListField.vue`（TDesign 版，勿再手搓）
- 值集弹窗选择列用 TDesign 内置 `row-select`（受控），**不需要** Element Plus 版的 `restoringSelection` 守卫
- 值集弹窗行点击事件签名是单 context 对象（不是 `(e, ctx)` 双参）
- TDesign t-input 根在无 prefix/suffix 时就是 input 元素本身，class 挂 input 上
- TDesign form item 类名是 `.t-form__item`（BEM 风格），不是 `.t-form-item`
- TDesign dialog 关闭后仍在 DOM 且**无** `t-dialog--hidden` 类 → 判定可见性必须用 `getBoundingClientRect().width>0`
- NewLife.Cube 6.13.2026.802 NuGet 运行库的 `LovListConfig` 实体没有 `ProxyRequest` 属性
- `Lov/Meta` 端点 LIST 型键是 `data.meta`（小写），ENUM 型是 `data.Meta`（大写）——并存是历史约定
- ★★ **CDP 连续点开两个 t-select 必踩 stale-popup**：`.t-popup` 关闭不卸载，「全局首个可见选项」会误点上一下拉残留 → 必须取「最后一个可见 popup」内首项（2026-09 父子表验收实测）

**条目全文**：

- **★ `/api/Admin/Lov/Meta` 响应 `data` 下键是小写驼峰（`meta` / `inlineEnums`），读 `r.data.Meta` 恒 `undefined`（2026-09 口径修正）**：该响应形如 `{ code:0, data:{ meta:[...], inlineEnums:null }, traceId }`——**`data` 下的键全部小写驼峰**，由后端 `System.Text.Json` 的 Web 序列化策略产生，**与前端无关**（`http` 层已无全局 `camelize`，见上）。历史缺陷：`useLov.load()` 曾只读 `r.data.Meta` / `r.data.InlineEnums` → 值集永远拉不到、`lovListConfig` 一直空 → LIST 型字段退化成普通下拉/text，且**不报错**（静默失效，最难查）。**正确写法**：`const metaArr = Array.isArray(r.data) ? r.data : (r.data.meta ?? r.data.Meta)`；`const inline = r.data.inlineEnums ?? r.data.InlineEnums`（大小写两侧兜底，已落地）。通用规律：**读后端信封内的键，一律用小写驼峰**；`meta` 每项为 `{ lovCode, type:"ENUM", name, options:[{ value:"0", label:"本地创建", extra:null }] }`，**`value` 是字符串**（`labelOf` 须 `String(o.value)===String(value)` 兼容数字），单码与逗号批量（`?lovCode=A,B`）均可用。**调用点写 `getApi('/Admin/Lov/Meta?lovCode=...')`（不带 `/api`）**——`useLov` 走 `http` 实例，`baseURL` 已含 `/api`（铁律 H2）。

- **★（已闭环）历史缺陷：全局 camelize 会把 `InlineEnums` 的"键"也小写，导致 `refLovCode` 列字典翻译恒失效（2026-09 实测 B5 → 同月修复）**：旧版 `http` 响应拦截器对整个信封 camelize 只把**首字母**小写，使内联枚举字典的键 `Enum.Admin.RoleKind` → `enum.Admin.RoleKind`；而字段描述符里 `RefLovCode` 的**值**（`'Enum.Admin.RoleKind'`）是普通字符串、保持原样 → `inlineEnums['Enum.Admin.RoleKind']` 恒 `undefined` → 该列**永远显示原始值**（`1`/`2`）且不报错。**现状（2026-09 口径变更）**：**全局 camelize 已从 `http` 层移除**，键保持原样、缺陷根因消除；同时 `useLov` 保留了「按本次请求规范 lovCode 大小写不敏感复原键」的兜底（`codes.find(c => c.toLowerCase() === rawKey.toLowerCase()) ?? rawKey`），双保险。**验收**：任何 `refLovCode` 列必须实测出中文（LovListField 的 `textOf` 走同一字典）。注意：LovListField **不需要**改（它按 `col.refLovCode` 原值查字典，字典键复原后即命中）。

- **菜单路径以 6.15.2026.901 为准：必须带 `/api`（2026-09-13「不带 `/api`」已作废）**：2026-10-04 对运行中的 Cube 复测，`GET /api/Admin/Index/GetMenuTree` → **200**，`GET /Admin/Index/GetMenuTree` → **404**。前端写 `getRaw('/api/Admin/Index/GetMenuTree')`。不要把菜单改回无前缀，也不要为它再加 vite 正则 `'^/Admin/Index/'`（`'/api'` 已覆盖）。菜单空且控制台无红错时：① curl 带 `/api` 的后端路径 ② 看 vite 代理有没有 `/api` 与 `/Auth` ③ 401 是令牌头 ④ 200 但 DOM 空才查配色。

- **LIST 型值集模板已有：`assets/core/components/cube/LovListField.vue`（TDesign 版，勿再手搓）**：移植自 NewLife.Cube 官方 Element Plus 实现 `LovSelectTable.vue`（461 行），保留其全部功能契约（搜索栏 / 单选·多选选择列 / 分页 / 底部「已选 N 项」/ 取消·确定 / `modelValue` 回显 / `refLovCode` 列字典翻译 / **id→名称展示回显**），并按 TDesign 惯例重写。落地：拷到 `src/components/cube/`，配合 `assets/core/api/useLov.ts`，`controlOf` 出 `'lov-list'`、`FormDialog` 挂模板分支（只 import 不挂 = 死代码）。端到端验证走 scaffold 的 DEV 路由 `/lov-demo`（`npm run mock` 起 Mock 后端，已实现 `/api/Admin/Lov/Meta` 与 ListData 代理，24 行数据供跨页验证）。**选中即自关闭**（单选 `pickRow` / 多选 `onConfirm` 都在 emit 后 `close()`；官方实现交由父组件关闭——如需该契约删 `close()`）。
  - **⚠️ 资产分类（2026-09 修订）**：`useLov.ts` 与 `LovListField.vue` 已从 `assets/optional/` **移入 `assets/core/`**——因为 `core` 的 `FormDialog.vue` 对它们**静态 import**，只拷 core 会构建失败（与 `ConfigView`/`DbView` 同一判定标准）。
  - **★ 只读框显示名称、提交存 id**：`select`/`confirm` 的载荷是**对象** `{ value, display, rows }`（不再是裸 `row` / `string[]`）——`display` 是按 `meta.labelField`（缺省 `name`）拼出的名称串。宿主应把 `display` 渲染到只读输入框、`value` 存进模型。组件内部维护 `rowPool` 行缓存，使**跨页已选行**也能解析出名称。编辑态回显：宿主按 id 反查行（本地字典优先，否则整表取数匹配），**不要**把 id 直接显示给用户。

- **值集弹窗选择列用 TDesign 内置 `row-select`（受控），因此不需要 Element Plus 版的 `restoringSelection` 守卫**：官方 Element Plus 实现踩过一个坑——`restoreSelection()` 用 `toggleRowSelection()` 重放勾选时，`el-table` 的 `@selection-change` **只回传"本次重放的当前页行"**，把权威集合 `selectedValues`（含跨页/未加载项）裁掉 → 现象是「翻页后已选数不对 / 点了才更新 / 重开弹窗回显不全」。修法是加 `restoringSelection` 守卫 + 重放不回写。**TDesign 版结构上不存在该 bug 类**：选择列是受控的，勾选视图完全由 `:selected-row-keys="selectedKeys"` 派生，`@select-change` 只在真实用户操作时触发（程序化改 prop 不会回抛事件）。写 TDesign 版时**不要照抄守卫**（会变成空转死代码）；反向地，若在 Element Plus 项目里复用这套思路，也**不要**丢掉守卫。

- **LIST 型值集行点击事件签名是单 context 对象（不是 `(e, ctx)` 双参）**：TDesign Vue Next 的 `t-table` 事件 `row-click` / `row-dblclick` 回调参数是**单个** `RowEventContext` 对象 `{ row, index, e }`（类型定义实测，无 `rowIndex`），**不是** `onRowClick(_e, ctx)` 这种「事件对象 + context」双参。若组件写 `function selectRow(_e, ctx) { selected.value = ctx?.row }` —— `_e` 实际是 context 对象、`ctx` 是 `undefined`，**选中行永远不生效**。**正确写法**：`function selectRow(ctx: RowEventContext) { selected.value = ctx?.row || null }`（单参即可）。同理 `rowClassName` 的参数也是单对象 `{ row, rowIndex, rowKey?, type? }`，`onSelectChange(selectedRowKeys, options)` 才是双参。

- **TDesign t-input 根在无 prefix/suffix 时就是 input 元素本身，class 挂 input 上**：与 `<input class="..."/>` 原生 input 行为一致——`<t-input class="lov-display" :model-value="..." readonly />` 实际渲染为 `<input class="t-input t-input--readonly lov-display t-input__inner" ... />`，**根就是 input 元素**而非 div 包裹。CDP 验收取 value 用 `input.t-input__inner` 直接取 `.value`，**不要** `div.lov-display input`（找不到，因没有外层 div.lov-display）。`@click="open"` 监听原生 input 的 click 即可触发弹窗。带 prefix/suffix 模板时 TDesign 会插入 `.t-input__wrap` 容器结构，此时 class 挂在外层 div——按需调整选择器。

- **TDesign form item 类名是 `.t-form__item`（BEM 风格），不是 `.t-form-item`**：CDP 验收用 `document.querySelectorAll('.t-form__item')` 取表单项（含 label `.t-form__label`）。`fieldRender` 与 `FormDialog` 模板不直接使用类名（用 TDesign 组件），故源码无碍；CDP 验收脚本写错类名会导致「表单已渲染但选择器返回 0」误判。FormDialog 找「新增」/「编辑」弹窗靠 `.t-dialog__header` 文本严格匹配；值集弹窗靠 header 含「值集弹窗」关键字。

- **TDesign dialog 隐藏时仍留在 DOM（无 `t-dialog--hidden` 类），判定可见性必须用尺寸**：`t-dialog` 关闭后 **DOM 节点不消失**（`destroyOnClose` 只销毁内容/未开过的弹窗），**也没有 `t-dialog--hidden` 类**——实测可见弹窗与隐藏弹窗的 className 完全相同，唯一区别是 `getBoundingClientRect()`：可见 `width/height > 0`，隐藏 **`0×0`**。CDP 验收判定弹窗可见/已关闭**必须**用 `d.getBoundingClientRect().width > 0`，**不能**用 `!d.classList.contains('t-dialog--hidden')`（该判断恒真 → 会把隐藏弹窗当成打开，导致「点确定后弹窗未关闭」「找不到输入框」等误判）。**尤其当同一页面有多个标题相同的弹窗**（如两个 lov-list 字段引用同一 LovCode ⇒ 标题都是「选择 角色（前端直连）」）时，靠 header 文本无法区分，必须叠加尺寸过滤：`[...document.querySelectorAll('.t-dialog')].filter(d=>d.getBoundingClientRect().width>0).find(d=>headerText.includes(...))`。

- **NewLife.Cube 6.13.2026.802 NuGet 运行库的 `LovListConfig` 实体没有 `ProxyRequest` 属性**（cube_src master 源码有该字段）。若按 master 示例写 `new LovListConfig { ..., ProxyRequest = false }` 会报 CS0117。**正确做法**：直接**不写** `ProxyRequest`（运行库缺省 false，含义即「前端直连 requestUrl」）。`Program.cs` 未调 `AddCubeLov()` 的话，`ILovListDataProxy`/`IHttpClientFactory` 未注册 → 服务端 `/Admin/Lov/ListData` 代理必然失败——演示值集**必须**前端直连同应用实体列表（`requestUrl=/WeCom/Class`），范式对齐官方 `CubeDemo.Areas.Test.Controllers.TestFieldController`（`[LovList]` 标注 + `ProxyRequest=false` + 静态构造 `SetLov`）。不要尝试 `xcode` 重新生成实体来「修复」——运行库不会自动追加该属性。

- **`Lov/Meta` 端点 LIST 型键是 `data.meta`（小写），ENUM 型是 `data.Meta`（大写）——并存是历史约定**：`useLookups.fetchLovMeta`（ENUM 路径）取 `env.data.Meta[].Options`，`lov.ts.fetchLovListMeta`（LIST 路径）取 `env.data.meta[].type==='LIST'`。两者**不要互相抄写**——混用会找不到数据。开发时**实测一次**确认当前端点 JSON 结构（curl + token），不要凭印象。

- ★★ **CDP 同一弹窗内连续点开两个 `<t-select>` 必踩 stale-popup：选项必须从「最后一个可见 popup」里取（2026-09 父子表验收实测，13/17→17/17）**：写验收脚本时用 `[...document.querySelectorAll('.t-select-option,.t-option,.t-popup li')].find(e=>e.getBoundingClientRect().width>0)` 取「全局首个可见选项」，在**只开过一个**下拉时碰巧正确；一旦同一弹窗内**先后点开两个**下拉（如先选「仓库」再选「单据类型」），第二个下拉打开的瞬间 DOM 里会**同时存在两个可见 `.t-popup`**——第一个是上一个 select 刚关闭的残留（探针转储实证：索引0=「总务仓库」宽494 仍可见，索引1=「采购入库」才是刚打开的目标）。「全局 find 首个可见」命中残留 → **值填错且无任何报错**（单据类型被选成了仓库名）。根因：TDesign 的 `.t-select__dropdown` 关闭只做 `display:none`/`visibility:hidden`，**不卸载、不复位挂载顺序**，重开时新 popup 追加在后。**正确策略（三段式）**：① 等就绪——`[...document.querySelectorAll('.t-popup')].filter(p=>p.getBoundingClientRect().width>0)` 非空**且最后一个内有可见选项**；② 选点——在**最后一个**可见 popup 内部 `querySelectorAll('.t-select-option,.t-option,li')` 取首个可见项 `.click()`；③ 定位触发元素用 `t-form-item__<字段名>` class（如 `.t-dialog .t-form-item__warehouseID .t-select input`，FormDialog 渲染时自带），比 label 文本匹配稳（文本有全半角/空格/别名坑）。同理适用于任意「关闭不卸载」的浮层组件（tooltip 除外）。**判据**：若验收出现「A 字段的值出现在 B 字段」类串扰，先转储 `document.querySelectorAll('.t-popup')` 的宽高/可见性再下结论。

---

## G10 配置体系（CubeSetting / SysConfig 的真实入口，2026-09-13 反编译 + 实测取证）

> 本节结论全部来自「反编译 NewLife.Cube 6.15.2026.901 + NewLife.Core 11.19.2026.901 + 真实运行实测」。
> **旧文档曾称「appsettings.json 的 Cube 段可配 Copyright/CorsOrigins」——该结论错误，已作废。**

- ★★ **`CubeSetting` 的配置来源是【数据库】，不是任何文件**：`CubeSetting` 的静态构造函数里显式替换了配置提供者：

  ```csharp
  static CubeSetting()
  {
      Config<CubeSetting>.Provider = new DbConfigProvider { UserId = 0, Category = "Cube" };
  }
  ```

  ⇒ 真实入口 = **`Membership` 库 `Parameter` 表**中 `Category='Cube'` 且 `UserID=0` 的记录
  （`Name` = 属性名，`Value` = 值；共 100+ 条，含 `Copyright`/`LoginTip`/`CorsOrigins`/`JwtSecret`/`TokenExpire`/主题色…）。
  运维改配置应走 **Cube 后台「系统设置」页**，或直接改 `Parameter` 表后重启。

- **四种「看起来该生效」的方式实测全部无效**（逐条试过，`copyright` 始终 `null`）：

  | 写法 | 结果 |
  |---|---|
  | `appsettings.json` 的 `"Cube"` 段 | ❌ 无效 |
  | `appsettings.json` 的 `"CubeSetting"` 段 | ❌ 无效 |
  | 运行目录 `Config/Cube.config`（XML） | ❌ 无效 |
  | 运行目录 `Config/Cube.json` | ❌ 无效 |
  | **`Parameter` 表（`Category='Cube'`, `UserID=0`）** | ✅ **有效**（实测 `copyright` 由 `null` 变为 `© 2026 实验室管理平台 2026`） |

  判据：`GET /Auth/LoginConfig` 的 `copyright` / `loginTip` / `registration` 直接映射
  `LoginConfigModel` 的 `_set.GetCopyright()`、`_set.LoginTip`、`_set.Registration`
  （其中 `_set = Config<CubeSetting>.Current`，见反编译源码第 132 行）。
  改完**必须重启进程**（`DbConfigProvider` 有进程内缓存）。

- ⚠️ **`SysConfig` 走的是另一套（XML 文件），别和 `CubeSetting` 混**：
  `SysConfig` 由 `[Config("Sys")]` 决定文件名 → 只认运行目录 **`Config/Sys.config`**
  （`AppContext.BaseDirectory/Config/`，即 `bin/<cfg>/<tfm>/Config/Sys.config`）。
  改 `<DisplayName>` 才能改系统名（`/Auth/LoginConfig` 的 `name`）；文件不存在时按**程序集信息自动生成**。
  `appsettings.json` 里写 `"Sys": { "DisplayName": ... }` **实测完全无效**
  （决定性实验：删掉 `Config/Sys.config` 重启，`name` 仍回退为程序集名）。
  ⇒ 部署时**源码侧要保留一份 `Config/Sys.config` 副本**，否则发布包里的 `Config/` 是空的、系统名会变成程序集名。

- ★★ **`JwtSecret` 必须是 `HS256:xxx` 两段格式，否则被静默换成随机值**（`CubeSetting.OnLoaded` 源码）：

  ```csharp
  if (StringHelper.IsNullOrEmpty(JwtSecret) || JwtSecret.Split(':').Length != 2)
      JwtSecret = "HS256:" + Rand.NextString(16, false);
  ```

  写成裸密钥串（无冒号或冒号多于 1 个）→ 每次进程启动都换一个随机密钥 →
  **上一进程签发的 Token 全部失效**，症状是「昨天还好好的，今天全 401」，且**日志里没有任何提示**。
  实测 `Parameter.JwtSecret` 被写成 `HS256:rC9QZc5oCnIgSimC`（16 位随机）即此机制。
  ⇒ 生产必须显式写入 `HS256:<你的强密钥>` 并妥善保管。

- ★★ **`CorsOrigins` 只支持【单个源】或 `*`，逗号分隔多源会静默失效**：
  Cube 的 CORS 策略是 `builder.AllowAnyMethod().AllowAnyHeader().AllowCredentials().WithOrigins(set.CorsOrigins)`
  —— `WithOrigins` **不拆逗号**，整串被当成**一个** origin。实测（OPTIONS 预检）：

  | `CorsOrigins` 值 | 预检响应 |
  |---|---|
  | `http://localhost:3002,http://127.0.0.1:3002` | `204`，但**无任何 `Access-Control-*` 头** → 浏览器判定跨域失败 ❌ |
  | `http://127.0.0.1:3002`（单源） | `204` + `Access-Control-Allow-Origin` + `Allow-Credentials: true` + `Allow-Headers: authorization` ✅ |
  | `*` | 走 `SetIsOriginAllowed(_ => true)` 分支，回显请求 Origin ✅ |

  ⇒ 需要多源时必须写 `*`（配合 `AllowCredentials` 会回显 Origin），**不要**写逗号串。
  ⚠️ 只有**前端独立域名**时才需要配；dev 走 vite 代理是同源的，不配也能跑 —— 这也是本坑长期未被发现的原因。

- **`Copyright` 的程序集兜底**：`CubeSetting.OnLoaded` 中若 `Copyright` 为空，会取**入口程序集的
  `AssemblyCopyrightAttribute`**（即 `.csproj` 的 `<Copyright>`）并追加 `" {runtime}"`。
  `GetCopyright()` 支持占位符 `{runtime}`（替换为 .NET 版本链接）、`{framework}`、`{now:yyyy}`（动态年份）。
  故"想在代码里配版权"有两条路：`Parameter` 表，或 csproj 的 `<Copyright>`。

---

## G11 生成器行为（xcodetool / XCode Build.tt 实测，2026-09-13）

- **生成产物的可维护性分三档**（决定"业务代码该写哪"）：

  | 产物 | 覆盖策略 |
  |---|---|
  | `Xxx.cs` | **每次运行都覆盖** —— 绝不要在此写业务代码 |
  | `Xxx.Biz.cs` | **仅首次生成**，之后不覆盖 —— 业务钩子（`SetLov` / 权限位 / 自定义查询）写这里 |
  | `XxxController.cs`、`Areas/{Area}/*.cs` / `*.htm` | **已存在则跳过** —— 手工改动可幸存（实测给控制器加的 `SetLov` 在重跑生成器后仍在） |

- **`InsertOnly="True"` → 自动选择 `ReadOnlyEntityController`**：生成的控制器**没有任何写路由**
  （`Insert`/`Update`/`Delete`/`DeleteAll`/`DeleteSelect` 全部 404）。只读实体（日志类）用这条即可，无需手写。

- ⚠️ **裸 `xxxID` 字段会让生成器产出「实体/控制器 Search 签名不一致」**（实体 6 参 vs 控制器 7 参 → `CS1501`）。
  规避：给该字段补 `Map`（映射到真实实体）或在 `Model.xml` 中明确其角色，不要留裸外键字段。

- ⚠️ **`Map` 指向框架内置表的两个必需条件 + 一个禁止**：
  1. `Map` 必须写**完整命名空间**（如 `XCode.Membership.User`）；
  2. 实体 `Option/ExtendNameSpace` 必须填 `XCode.Membership`；
  3. **禁止**指向 `EntityTree<T>` 派生类（如 `Department`）—— 它没有 `FindById`，生成物编译报 `CS1061`。

- **金额字段必须显式 `Decimal` + `Precision`/`Scale`**：`DataType="Int32"`（图省事按"分"存）会让后端
  **正确拒收** `1.5`，报 `The JSON value could not be converted to System.Int32. Path: $`。
  声明为 `DataType="Decimal" Precision="18" Scale="2"` 后实体属性类型为 `Decimal`，前端表单可正常传小数。

- **表是【懒创建】的**：XCode `Migration: On` 不在启动时建全部表，而在**首次查询某表时**才建。
  故"表不存在"报错时，先对该实体发一次 `GET /api/{area}/{controller}` 触发建表，再查库。

- ★ **连接串里的相对路径基准是 `AppContext.BaseDirectory`（= bin 输出目录），不是工作目录**：
  `Data Source=Data/Lab.db` 实际落在 `backend/bin/Debug/net8.0/Data/Lab.db`。
  排查"数据写不进去 / 库是空壳（0 字节）"时，先确认你在看的库文件是不是同一个。
  （工作目录下若出现同名 0 字节文件，那只是误创建的壳，删掉即可。）

---

## G12 外键字典（lookups）解析：别用字段名猜控制器（2026-09-13 实测修复）

- ★★ **约定式「`xxxID` 去掉 ID 后缀即控制器名」在 `{Area}{Entity}` 命名下必然猜错**：
  `LabAsset.CategoryID` 的真实控制器是 **`LabCategory`**（XCode 模型普遍带区域前缀：
  `LabAsset` / `LabCategory` / `LabAssetItem` / `LabOrder` / `LabOrderLine`）。
  旧实现猜成 `Category` → 请求 `/api/Lab/Category` **404**，再兜底试 `/api/Cube/Category` 又一次 **404**。
  一个列表页因此产生 **6 条 404**（`Category`/`Parent`/`Asset` × 两个 area）。

- ⚠️ **404 不只是"噪音"，它直接吃掉一个功能**：字典拉不到 → `lookups` 为空 →
  **搜索栏的「所属分类」下拉没有选项 → 按分类筛选静默失效**。
  `GET /api/Lab/LabAsset/GetPage` 的 `search` 组里 `CategoryID` 是**裸 `Int32`**（无 `mapField`、无 `lovCode`），
  只能靠外键字典渲染下拉 ⇒ 字典为空 = 该筛选项不可用。
  **验收判据**：把「网络日志 404 计数 = 0」和「控制台错误 = 0」列为硬门禁，不要放过 404。

- **正确做法：用菜单树做权威目录**。`GET /api/Admin/Index/GetMenuTree` 返回
  `[{ name:'Lab', children:[{ name:'LabCategory', url:'/Lab/LabCategory' }, …] }, …]`，
  即 **`area → 控制器名清单`**。解析链（`assets/core/api/useLookups.ts` 已落地）：
  1. **自引用外键优先**：`Parent` / `ParentID` / `Parents` / `ParentIds`（或基名 == 当前控制器名）→
     直接用**当前实体控制器**（树形自关联指向自身），避免先浪费两次 404；
  2. **同 area 目录后缀匹配**：`controllers.filter(c => c.toLowerCase().endsWith(base.toLowerCase()))`，
     多命中取最长者（更具体）；
  3. 约定兜底：精确名 → `{Area}{base}`；
  4. area 候选仍是「当前 area → `Cube`」（框架系统实体如 `Area`/`Dictionary` 挂在 Cube area）。

  - 目录**模块级缓存**，全应用只拉一次（登录后侧边栏 / Dashboard 本就会拉这棵树）。
  - 另有**会话级负结果缓存**：同一 `(area, controller)` 确认 404 后不再重复探测。
  - ⚠️ `GetMenuTree` 是**区域族**端点 ⇒ 用 `getRaw('/api/Admin/Index/GetMenuTree')`
    （**要写全 `/api`**；用 `getApi` 会变成 `/api/api/...`）。
  - 修复后实测：`/api/Lab/LabCategory?pageSize=1000` → **200**、`/api/Lab/LabAsset?pageSize=1000` → **200**，
    全流程 404 = 0，且分类下拉有选项。

- **`useLookups` 需要知道"当前控制器名"**：签名为 `useLookups(area, overrides?, entityController?)` ——
  `ListPage.vue` 调用时必须把 `props.controller` 作为第 3 参传入，否则自引用外键（`ParentID`）无法解析。
  当目录也推断不出时，用 `overrides[baseName].controller` 显式覆盖。

- **枚举 / 静态字典别走外键通道**：`CreateUserID` / `UpdateUserID` 等**审计字段**必须排除
  （否则会去拉 `/api/{area}/CreateUser` 这类不存在的控制器）；纯枚举字段（无 `lovCode` / 无 `map` / 无 `dataSource`）
  走官方 `/Cube/Lookup`（**根族，无 `/api` 前缀**）。
  ⚠️ 探测顺序别写反：应先 `getRaw('/Cube/Lookup')`（实测 200），再兼容回退 `getApi`（带 `/api` → 404）。

## G13 菜单点击「没反应」：onNavigate 漏 `/entity/` 前缀 + 高亮读错 location.hash（2026-09-13 CubeSkillLab 真机验收发现）

- ★★★ **症状**：登录后左侧菜单点击任意业务项，URL 闪一下又回到 `/dashboard`，页面内容不变；
  品牌 logo / 用户菜单「返回仪表盘」也看似无效。**控制台无报错、网络无 404**（最隐蔽的一类）。

- ★★ **根因 1（导航失效）**：`BasicLayout.onNavigate()` 把后端菜单 url（如 `/Lab/LabAsset`）
  归一化成 `/{area}/{controller}`，但**路由表注册的是 `entity/:area/:controller`**（带 `entity` 前缀）。
  `/Lab/LabAsset` 没有对应路由 ⇒ 被 `router` 的 catch-all `/:pathMatch(.*)*` 重定向回 `/dashboard` ⇒
  观感「点击没反应」。
  - 修复：`onNavigate` 必须拼 `/entity/` 前缀 → `target = '/entity/' + parts.join('/')`。
  - ⚠️ **文档对、代码错**：SKILL.md §「url → 路由归一化」已写明落到 `/entity/{Area}/{Ctrl}`，
    但生成代码曾写成 `'/' + parts.join('/')` —— 这是与 D1 同类的「文档写了正确契约、生成代码相反」缺陷，
    **生成代码必须以文档契约为准**。

- ★★ **根因 2（高亮/展开永久失效）**：`MenuSidebar.syncActiveByRoute()` 原读 `location.hash`
  来判定当前路由。但路由用的是 `createWebHistory`（**无 hash**）⇒ `location.hash` 恒为空 ⇒
  高亮与父分组展开永远不触发（菜单虽能点，但当前项不高亮、父菜单不展开，观感「菜单是死的」）。
  - 修复：改用 `useRoute()` 的 `route.path`；并在 `onMounted` 外补 `watch(() => route.path, syncActiveByRoute)`
    （菜单组件随布局常驻、不随导航重挂载，不 watch 则跳回 dashboard 后高亮卡在旧项）。

- **验收判据（必须真机点一下，不能只断言渲染）**：
  用 CDP 直驱 headless Chrome：`login → 点击「实验室资产」→ 断言 location.pathname === '/entity/Lab/LabAsset'`
  `→ 点击品牌 logo → 断言 === '/dashboard'`。
  纯渲染断言（菜单有数据、列表有行）发现不了这个 bug——**导航必须实测跳转**。

- ★★★ **同源缺陷 D-16（dashboard 卡片「进入 →」链接点击无反应）**：与根因 1 同一机制，
  只是触发点不在菜单 `onNavigate`，而在 `DashboardView.go(area, controller)`。
  原代码 `router.push(\`/${area}/${controller}\`)` 同样漏 `/entity/` 前缀 ⇒ 点「进入 →」卡片也回 /dashboard。
  - 修复：`go()` 改为 `router.push(\`/entity/${area}/${controller}\`)`（与 `onNavigate` 保持同一形态）。
  - ⚠️ **凡是把后端菜单 url 转成前端路由的地方，都必须拼 `/entity/` 前缀**：
    目前已知两处——`BasicLayout.onNavigate` 与 `DashboardView.go`。新增任何「点 URL 跳路由」代码都要对齐。
  - 验收：`cdp-dash-test.mjs`（CDP 点 dashboard 卡片）5/5 全绿：进入卡片→/entity/Lab/LabLog、业务实体卡片→/entity/Lab/LabCategory、品牌→/dashboard。

---

## G14 与 Starter 脚手架「长得不像」：分清「骨架」与「演示页」（2026-09-13 CubeSkillLab 用户反馈）

- ★★ **症状**：项目跑起来后，用户对照 <https://tdesign.tencent.com/starter/vue-next/dashboard/base>
  说「前端样式还不是 Starter 的样式，是不是没按技能要求落地」。
  但实际 `check-starter-align.mjs` 已经 **44 通过 / 0 不一致 / 0 FAIL**。

- ★★ **根因：把「骨架」错当成「演示业务代码」来比对**。TDesign Starter 是**两层结构**：
  | 层 | 内容 | 技能策略 |
  |---|---|---|
  | **骨架** | `index.html` / `package.json` / `tsconfig` / `vite.config` / `main.ts` 接线 / 主题令牌 / `SettingPanel` / 布局外壳 | **必须原样继承**（判据 = `check-starter-align.mjs`） |
  | **演示业务代码** | `dashboard/base` 那套演示页（假数据 KPI、假排名表、假审计日志） | **属必删清单**，技能设计就是「继承骨架、替换演示」 |

  ⇒ 用户看到的「不像」，不是骨架没落地，而是**演示页被有意替换成了真实后端数据页**。
  这是设计取向，不是缺陷 —— **回答此类质疑要先跑 `check-starter-align.mjs` 拿数据**，不要盲目改样式。

- ★★ **但用户的真实诉求往往藏在「不像」里：版式（layout）没对齐**。
  用户明确要求是「**不改令牌**，但仪表盘版式 / 侧栏 / 顶栏对齐 Starter 默认布局」。落地口径（§11.3 / §11.4）：
  - **仪表盘**：照搬 Starter `dashboard/base` **四段式**（TopPanel KPI 卡 → MiddleChart 柱+环 → RankList 排名表+入口表 → OutputOverview 审计日志+汇总卡）；
  - **侧栏**：Starter 侧栏**底部不放用户条**（头像+用户名+退出属顶栏职责）；
  - **顶栏**：用户区 = `t-dropdown` 包裹「头像 + 用户名 + `chevron-down`」。

- ⚠️ **「不改令牌」不等于不能拿品牌色**：echarts 不要硬编码颜色，
  读**实时令牌** `getComputedStyle(document.documentElement).getPropertyValue('--td-brand-color')`，
  这样既保留原有设计令牌（政务蓝 `#0f4c9e` + cube chrome 令牌），图表又自动跟随品牌色。

- 验收：`cdp-dash-test.mjs` 14/14 全绿（四段式区块存在性 + `canvas >= 2` + 进入链接真机跳转 `/entity/...`）。

---

## G15 ★★★ 技能资产回补不完整：只改了 `assets/` 漏了 `references/scaffold/src/`（D-17，过程缺陷）

- ★★★ **症状**：从技能脚手架**新生成**的工程，编译直接报 `Cannot find name 'route'`（无法运行）。
  而**同一份代码在当前实测工程里是好的** —— 典型的「技能资产与实测工程漂移」。

- ★★★ **根因**：技能里的业务资产有**两处镜像**（**没有第三份**；历史上另有 lite 血统 demo，已于 2026-09-13 归档移出技能），改一处必须同步另一处：
  | 层 | 件数 | 角色 | 谁消费 |
  |---|---|---|---|
  | `references/scaffold/src/**` | 55 | **主真相源**：完整可运行工程（CLI 骨架 + 全部资产） | `check-starter-align.mjs` 默认校验目标；`vue-tsc` 验证场地 |
  | `assets/core/**` | 31 | **① 的严格子集**（= 55 − 24 骨架/上游件），**唯一拷贝源** | `cp -r assets/core/. src/`；`check-assets-copied.mjs` 比对工程 `src/` |
  | ~~`references/demo/src/**`~~ | 28 | **已于 2026-09-13 归档移出技能** → 现位于技能仓库 `.archive/cube-webapi-tdesign--demo-lite/`；它从来**不是副本**（lite 血统另一代工程，含 7 件 ① 没有的资产） | 技能内已无该目录；`tri-diff.mjs` 默认也不再拿它当对照根（需 `--demo` 显式启用） |

  D-15 修复 `MenuSidebar.syncActiveByRoute` 时**只写了 `assets/core/` 一份**，
  `references/scaffold/src/` 里那份 `MenuSidebar.vue` 就缺了 `const route = useRoute();` 这一行
  （第 98 行 `import { useRoute }`、第 262/268 行用 `route.path`，但没有实例化）。

- ★★★ **更关键的教训：跑错了闸门 —— 两个闸门判据正交，不能互相替代**：
  | 闸门 | 判据方向 | 能发现什么 | 发现不了什么 |
  |---|---|---|---|
  | `check-assets-copied.mjs` | 工程 `src/` ↔ 技能 `assets/` | 工程与资产漂移 | **技能内部两镜像之间**的漂移 |
  | `scan-assets-refs.mjs` | 技能内部 `assets/core/`(31) ↔ `scaffold/src/`(55) | 两镜像漂移、`② ⊂ ①` 被破坏、文档悬空引用 | 工程侧改动 |
  D-15 回补后**只跑了第一个**，它当然全绿（工程和 `assets/` 是一致的），
  于是漏掉了第二个。改用 `scan-assets-refs.mjs` 实测立刻报 **`core/scaffold 差异数: 1`**，修复后为 **0**。

- ⚠️ **调用口径（本次实际踩到）**：`check-assets-copied.mjs` / `check-starter-align.mjs` 的**目标参数是"含 `src/` 的那一层工程根"**，
  即前后端分离工程的 **`frontend/`**，**不是仓库根**。传仓库根 → 报「目标工程没有 src/ 目录」/「tsconfig.json 缺失」等一串 FAIL，
  看起来像全盘崩了，其实只是目录给错了一层。
  路径要用 **Windows 风格**（`C:/a/b/c`）；传 Git-Bash 风格 `/c/a/b/c` 会被解析成相对路径并拼成 `C:\c\a\b\c` 再次失败。

- **硬规则（写进 SKILL.md 收尾自检）**：
  1. **改一个文件就两处一起改**（主真相源 `references/scaffold/src/` → 派生 `assets/core/`），或直接跑 `sync-assets.mjs` 一条命令派生；
     历史 lite demo 层**已归档移出技能**，不再需要同步（`tri-diff.mjs` 默认也不再看它）；
  2. 回补后**两个闸门都要跑**，任一非绿不算完；
  3. 「工程能跑」**不能**作为技能资产正确的证据 —— 工程跑的是它自己的 `src/`。

- **另附本类缺陷的高频续发点：取证工具自身假阳性**（同一轮踩到两处）：
  - `assert(..., /实验室资产/.test(x) || true, ...)` —— **`|| true` 恒真**，把 Chrome 错误页也判成 PASS。
    删掉 `|| true` 后暴露真问题：`heading` 选择器命中的是 `.content [class*="title"]`（＝「Lab / LabAsset」区域/控制器名），
    根本不是中文标签。**改用真实 TDesign 表格表头做硬证据**（`.t-table th` ≥5 列且含中文），实测 19 列表头 + 8 行。
  - CDP 脚本里**硬编码端口**（`http://127.0.0.1:3003`）—— vite 端口漂移到 3002 后整脚本 ECONNREFUSED，
    一堆 FAIL 掩盖真问题。统一改 `process.env.APP_BASE || 'http://127.0.0.1:3002'`，
    并在脚本开头加**可达性哨兵**：检测到 Chrome 错误页（`ERR_CONNECTION_REFUSED` / 「拒绝了我们的连接请求」）直接 `FATAL` 中止，
    不要让后续断言在错误页上"跑完"。

## G16 ★★★ 列表页「操作列没固定」+「页面被撑出屏幕」：**两个症状同源**（D-19，2026-09-13 CubeSkillLab 用户反馈）

- ★★★ **症状**（用户原话两条，像是两个独立问题）：
  1. 「列表页没有把操作列固定在右侧」；
  2. 「列表页把页面宽度撑出屏幕了」。

- ★★★ **一句根因**：**内层 `t-layout` 作为 flex 子项，`min-width` 默认是 `auto`，不肯收缩到内容宽度以下。**
  于是 19 列表格的自然宽（1942px）把整条链一路顶宽，**溢出逃逸到 body**，
  表格自己反而失去了内部横向滚动 —— 而 **固定列（`position:sticky; right:0`）在「没有滚动可贴」时必然失效**。

- ★★★ **同源链路（务必按这个顺序量，不要分头调样式）**：
  ```
  table 自然宽 1942
    └─ section.t-layout（内层，min-width: auto ❌） 宽 1982   ← 元凶在这一层
        └─ main.content（已写 min-width:0 ✅ 但父级不让它收缩） 宽 1982
            └─ section.t-layout--with-sider 宽 1424 但 scrollWidth 2214
                └─ body 出现横向滚动条（docHasHScroll: true）
  .t-table__content  scrollWidth 1942 / clientWidth 1942  → 内部不滚动 → 固定列无滚动可贴
  ```

- ⚠️ **易踩的误判**：`BasicLayout.vue` 里 `.content` **本来就写了** `min-width: 0`（这一条是**对的**），
  但真正卡住收缩的是它**外面那一层** `t-layout`。**修错层 = 白改**。
  排查时别只看 `.content`，要把**整条 flex 祖先链**的 `min-width / clientWidth / scrollWidth` 全量出来。

- ✅ **修复（最小改动，不动表格列宽语义）**：
  ```vue
  <!-- BasicLayout.vue：给内层布局一个可收缩的类 -->
  <t-layout class="main-layout"> ... </t-layout>
  ```
  ```css
  /* 内层 flex 子项必须可收缩，否则超宽表格会把整页顶宽、且表格自己失去内部滚动 */
  .main-layout { min-width: 0; }
  ```
  **把「能收缩」还给 flex 子项，滚动权交还 `.content`（`overflow: auto`）**。

- 📊 **实测数据（修复前 → 修复后）**：
  | 指标 | 修复前 | 修复后 |
  |---|---|---|
  | 文档 `scrollWidth` | 2214 | **1424（= 视口宽）** |
  | 页面横向滚动条 | 有 ❌ | **无** ✅ |
  | 内层 `t-layout` `min-width` | `auto` | **`0px`** ✅ |
  | `.t-table__content` scroll/client | 1942 / 1942（不滚） | **1942 / 1152**（内部滚动）✅ |

- 🧪 **判据（写进回归脚本，别只看"类挂上了没"）**：
  1. `document.documentElement.scrollWidth <= 视口宽 + 2` 且 `document.body` 无横向滚动条；
  2. `.t-table__content` 的 `scrollWidth > clientWidth`（**表格内部确实能滚**）；
  3. **真机把表格横向滚到最右**，再量操作列（`.t-table__cell--fixed-right`）右缘是否**精确贴合容器右缘**（±2px）；
     滚动前量没意义 —— 不在最右时它本来就在原位；
  4. 固定列的背景必须**不透明**（半透明会导致滚动时内容穿透）；
  5. 操作列内多链接的间隙要量一下（本次 16px），确认没被挤成一坨；
  6. **补一个窄视口复测（如 1280）**，确认修复不是只对 1440 有效。
  > 纯渲染断言（"`fixed` 类存在吗"）**抓不到本缺陷** —— 类一直是正确挂上的。必须真机滚动 + 量几何。

- **硬规则（写进 SKILL.md §11.4）**：
  1. **flex 布局链上每一层都要能收缩**，`min-width: 0` 不是只加在内容容器上；
  2. **「固定列失效」绝大多数不是 `fixed` 配置问题，而是「表格内部没有滚动可贴」** —— 先查滚动，再查配置；
  3. 用户报「多个现象」时，**先假设它们同源**，用容器链几何数据验证，再决定改几处。

## G17 ★★★ 第①步「抄少了一件」：只拷 `assets/core` 会得到一个**跑不起来**的工程（2026-09-13 从零建 CubeAdmin 实测）

**症状分四档（按发现顺序）**：

| 症状 | 根因 | 一眼定位 |
|---|---|---|
| dev / 构建**直接失败**：`Cannot find module './modules'`（或 `./style/variables.less`） | 只执行了 `cp -r assets/core/. src/`；`src/router/index.ts` 仍是 CLI **上游版**（`import './modules'`，而 `src/router/modules/` 已被必删清单删掉）；`vite.config.ts` 同为上游版（引 `mock/`、`src/style/variables.less`） | `head -8 src/router/index.ts` 看是否上游 demo 路由 |
| 工程能起，但**样式全丢、右下角齿轮切不出暗黑** | `src/main.ts` 是上游版 —— 未引 `tokens.css` / `theme-dark.css`、未调 `setting.load()`（**铁律 C3 静默不达标**） | `grep -n "tokens.css\|theme-dark\|setting.load" src/main.ts` 应各命中 |
| 菜单出得来但**接口 404 / 菜单静默为空**；产物**没有分包** | `vite.config.ts` 是上游版：无 H3 代理（`/api` + `/Auth` `/Mfa` `/Sso` `/Cube` `/cube` `/Content`）、无 `codeSplitting.groups`（R4） | `grep -n "proxy\|codeSplitting" vite.config.ts` |
| 装依赖像"卡住"（`.bin` 长时间为 0） | **不是卡住，是 IO**：要向 NTFS 写约 **5 万个文件**（同规模工程实测 50,790 个），Defender 逐文件扫 | 看是否仍在写入：`find node_modules -maxdepth 2 -newermt "-60 seconds" \| wc -l` |
| 裁完依赖后 `check-starter-align.mjs` **变红** | 删掉了骨架 keep 清单里的**配置文件**（见下） | 报错直接点名缺哪个文件 |

**★ 正确做法：第④步必须三步都做**
`assets/core/.`（38 个文件）**＋** `references/scaffold/src/.`（再补 24 个文件）
**＋** `references/scaffold/` 的**工程根外壳**（`vite.config.ts` / `index.html` / `.env*` / `package.json`），
最终 `src/` 应为 **62 个文件 = 38 + 24**，与 `references/scaffold/src/` 同构。命令见 SKILL.md §4.1 步骤 ④。2026-09-13 的 55 = 31 + 24 已过时。

**★ 裁依赖 / 换包管理器的红线**
`check-starter-align.mjs` 的工具链清单缺下列文件记 **WARN**（不是 FAIL）：`.prettierrc.js` `.stylelintignore`
`commitlint.config.js` `eslint.config.js` `stylelint.config.js` `package-lock.json`。`.husky/` 与 `.vscode/` 不在清单里，缺了不要当成未对齐。
但它**只校验 4 个运行时依赖**。⇒ **只删依赖与相关 scripts，配置文件原地留着**；
`package-lock.json` 用 `npm install --package-lock-only` 重算对齐。详见 SKILL.md §4.1.1。

**★ 方法论（本条最值钱的部分）**：这是典型的「文档少写一步」型缺陷 —— 表现为**工程跑不起来**，
而技能自带的两个闸门**都会给出误导性的全绿**：
`check-assets-copied`（当时的 core 件数确实一致）绿、`check-starter-align`（骨架文件本来就在 CLI 产物里）也绿。
**缺陷只在"真的把工程跑起来"时才现形。**
⇒ **资产一致性 ≠ 工程可运行；骨架文件在场 ≠ 骨架接线正确。**
第①步的出口必须是「**能启动 + `vue-tsc` 0 错误**」，不能只看闸门颜色。

---

## G18 ★★★ 「老工程编译通过、新生成的工程 `vue-tsc` 报 TS2322」：依赖 caret 范围 + 组件库小版本收紧事件签名（2026-09-13 从零建 CubeAdmin 实测）

**症状**：技能资产在已验证工程里 `vue-tsc --noEmit` = 0 错误；但从同一份资产新生成一个工程，
类型检查立刻报两条（`src/layouts/BasicLayout.vue`）：

```
error TS2322: Type '(d: DropdownOption) => void' is not assignable to type
  '(dropdownItem: string | number | { [key: string]: any; } | undefined, context: { e: MouseEvent; }) => void'.
  Types of parameters 'd' and 'dropdownItem' are incompatible.
    Type 'undefined' is not assignable to type 'DropdownOption'.
```

**根因（两步，缺一不可）**：
1. 技能 `package.json` 声明 **caret 范围** `tdesign-vue-next: ^1.20.2`（继承 CLI 骨架，未锁小版本）；
2. **同一个类型名在不同小版本里不是同一个东西**——`t-dropdown` 的 `@click` 参数：
   `es/dropdown/type.d.ts` 里 `onClick?: (dropdownItem: TdDropdownItemProps['value'], …) => void`，
   而 `value?: string | number | { [key: string]: any } | undefined`（1.20.7）。
   旧写法直接把它标注成 `DropdownOption`（1.20.2 的声明），**参数位置按逆变检查** ⇒ 新版本下必然 TS2322。

| 工程 | 实装 tdesign-vue-next | `vue-tsc` |
|---|---|---|
| 已验证工程（早装，锁在旧小版本） | 1.20.2 | **0 错误**（假绿：只证明它锁在旧版本上） |
| 新生成工程（今天装） | **1.20.7** | **2 条 TS2322** |

**修法（版本无关，不要改回旧类型名）**：参数类型写成**与包内声明等宽的并集**，不引用会漂变的类型名：

```ts
// t-dropdown 的 @click 参数可能是 { value } 形状的对象，也可能是裸值；统一收敛后再分支。
type DropdownClickValue = string | number | { [key: string]: any } | undefined;
function onUserMenu(d: DropdownClickValue) {
  const value = d && typeof d === 'object' ? (d as { value?: string | number }).value : d;
  if (value === 'home') { goHome(); return }
  if (value === 'logout') { auth.logout(); router.push('/login') }
}
```
（同时把 `import type { …, DropdownOption }` 里不再使用的那个名字删掉，否则会被 `noUnusedLocals` 挡下。）

**为什么必须记这条**：这是**时间炸弹型**缺陷——它不会在你写它的那天报错，而是在
「下一个新工程」或「别人 clean install」时报错，且旧工程永远看起来是绿的。
**「已验证工程能编过」不能作为资产正确的证据。**

**通用规则**：凡依赖走 caret/`^` 范围的组件库，资产里**不要出现只在某个小版本成立的具体类型名**
（`DropdownOption`、`XxxProps['yyy']` 之类）；改用包内表达式的**结构**（并集/`Record<string, unknown>` 收敛）。
改依赖、换包管理器、或新建工程后，**必须重跑 `vue-tsc --noEmit`**。

---

## G19 ★★★ 真机验收脚本**自己**报的假 FAIL：6 类判据陷阱（TF-1~7，2026-09-14 从零建 CubeAdmin 实测）

**症状（最危险的一类）**：真机 CDP 验收一次报出 4 个 FAIL，**逐条取证后确认全是脚本判据写错、产品完全正常**。
危害在于：这类误报会让人去「修」本来正确的实现，或在修不动时**训练人忽略红灯**（与恒真断言同类）。

| 编号 | 误报 | 根因 | 正确做法 |
|---|---|---|---|
| **TF-1** | 「登录页未预填账号密码」 | **断言顺序错**：脚本先 `set(usr,'admin')` 填表，再断言「未预填」 | 「登录**前**状态」类断言（未预填 / 无实现细节文案 / 左栏文案）**必须在填表之前取证** |
| **TF-2** | 同上，残留 `["on"]` | 「记住我」checkbox 默认勾选，其 `.value` **恒为 `"on"`**，被计入「预填值」 | 采集时排除 `checkbox/radio/hidden/submit/button/image/file` |
| **TF-3** | 菜单分组名显示 `?`、`openedCount` 恒等于分组数 | 判据用了 `.t-submenu__title` —— 该 class **只存在于 tdesign 的 CSS**；DOM 里组标题挂的是 `.t-menu__item`（1.20.2/1.20.7 一致）⇒ 取 `innerText` 恒为空串 | 组名取 `li.t-submenu > div.t-menu__item > span.t-menu__content`；展开态判 `li.t-submenu > ul.t-menu__sub` 的 `getBoundingClientRect().height > 0`（详见 SKILL.md §七 M5 验收条） |
| **TF-4** | 「品牌色不对」「齿轮不存在」（**实际都对**） | 触发器选择器命中了 `.t-icon-setting` —— 它是 **SVGElement，没有 `click()`**，调用即抛 `TypeError` | 用组件真实的触发器：`t-button.setting-fab`（见 `assets/core/components/cube/SettingPanel.vue`） |
| **TF-5** | 同上（异常被**静默变成 `undefined`**） | CDP `Runtime.evaluate` 的异常有**两条**上报路径：① 无 objectId 时在**外层** `r.exceptionDetails`；② 有 objectId 时在 **`r.result.exceptionDetails`** 且 `r.result.result.subtype === 'error'`、`.value` 为 `undefined`。只查外层 ⇒ 页面里抛的异常变成 `undefined`，断言随即报出**误导性结论** | 两条路径都查，并把错误串塞进断言的 detail 里（否则永远看不到真因） |
| **TF-6** | 「抽屉没打开」（实际已打开） | 用 `el.offsetParent !== null` 判可见性 —— **`position:fixed` 元素（抽屉、固定列）的 `offsetParent` 恒为 `null`** | 改判组件自己的开关类 + `visibility`：`.t-drawer--open` + `getComputedStyle(d).visibility === 'visible'`；或量 `getBoundingClientRect()` |
| **TF-7** | 「实体页没渲染」（表格只有 1 列） | 表格列/数据是**异步**到位的（先空表头、后元数据与行）；脚本用固定 `sleep` 取一次 ⇒ 同一份代码两次运行分别量到 **19 列 / 1 列** | **轮询等待**到目标条件再断言（如「表头 ≥5 列」最多重试 20 次 × 600ms） |

**★★★ 方法论（本条最值钱的部分）**：断言写完后要验证**两件事**，缺一不可：

1. **它「能」变红** —— 注入一个人造违规，确认真的 FAIL + 非零退出码（否则与 `|| true` 同类）；
2. **它「不会」无故变红** —— 对已知正确的实现跑一遍，确认全绿。
   **误报与漏报同样有害**：漏报放过缺陷，误报让人不再相信红灯。

**取证工具本身要经得起怀疑**：本次 4 个 FAIL 里 3 个的直接原因是「脚本对 DOM 的假设与组件库实际结构不符」，
而非业务逻辑问题。**改判据前先 dump 真实 DOM/计算样式**（写个一次性探针脚本，把
`querySelectorAll` 命中的元素的 `className` + `getBoundingClientRect` + `getComputedStyle` 打出来），
比反复猜选择器快得多。另：**「命令失败了」也要先确认命令到底有没有真的执行**
（`EXIT`、日志**时间戳**、落盘变化）——见 SKILL.md §4.1.1「宿主环境三条硬约束」。

## G20 ★★★ 角色授权表格三连坑：0 掩码段不落库 / GetMenuTree 嵌套未摊平 / 数据源选错（2026-10-23 NV8021X 实测）

配方见 SKILL §4.12.1，组件 `assets/core/components/cube/RoleMenuEditor.vue`（`references/scaffold/src/` 同步）。

1. **`菜单ID#0` 段会被 XCode 丢弃** —— PUT `permission="19#0"` 读回 `""`；`"1#1,19#0"` 读回 `"1#1"`。
   ⇒ 「菜单可见但零操作」**无法表达**，开放的最小粒度只能是查看（1）。
   ⇒ 所有「取消到 0」的地方都要**删段**，`parse()` 忽略 0 段；写串后必须读回校验（静默消失，不报错）。
2. **`/api/Admin/Index/GetMenuTree` 返回嵌套树**（子节点在 `children` 里）。只存顶层数组 → 矩阵只渲染出
   几个分组、子级全丢（实测 9 行 vs 应有 37 行）。必须递归摊平成数组，再建 `byParent` 索引。
3. **数据源不能用 `/api/Admin/Menu` 扁平表**：它**不带 `permissions` 字典**，自定义位（16/32/64/128…）全丢。
   位列表唯一权威源 = GetMenuTree 节点 `permissions`；字典为空才回退内置 1/2/4/8。

验收脚本三坑（真机实测）：
- 列表操作列「编辑」是 `<a>` 不是 `<button>`；
- 拿「管理员」测父子联动会**方向反转**（它本来就全授权，点击等于取消）——换普通角色测；
- 保存后表格行序会漂移 —— 按行**名称**定位，别用 `nth(i)`。

## G21 ★★★ 编辑回填把 null 写进多选字段 → 首帧崩溃、弹窗打不开（2026-10-23 实测，`18642e2`）

症状：某实体编辑弹窗**点了没反应**（无弹窗、无网络错误），控制台反复
`TypeError: object null is not iterable`（TDesign 内部 `getMultipleContent` = select 多选回显迭代入参）。

根因：回填流程 `Object.assign(formData, row)` 把行里的 `null`（如 `Role.DataDepartmentIds`）写进多选字段，
`await res.getById()` 之间的**渲染间隙**让 `t-select multiple` 收到 null 当场崩；
归一化（`deserializeMultiValue` → `[]`）排在 await 之后，来不及兜。

修法：归一化抽成 `normalizeMultiFields()`，**每次 `Object.assign` 之后同步调用**（assign(row) 后一次、
assign(entity) 后一次），不依赖 await 之后的单次循环。

泛化铁律：**多选控件 v-model 永远不允许 null/undefined** —— 凡把后端行数据写进 `formData` 的路径
（初始 build / row 兜底 / entity 覆盖 / 编辑回填），每条落点都要跟一次归一化。

排查提示：症状像「弹窗组件坏了」时，先 `git stash` 暂存本次改动做**基线对照** —— 同样崩 = 存量缺陷，
别在原地怀疑刚写的新逻辑（实测该缺陷先于本次改动就存在）。

## G22 ★★★ 一条控件链只允许链首一个 v-if：误用会让链尾 v-else 兜底命中 → 同一字段两个控件（2026-10-23 实测，`7f8042c`）

症状：某控件类型渲染出**两个控件**（如权限表格旁多出一个 `permission` 明文输入框），界面上多一行。

根因：v-if / v-else-if 链里插入新分支时写成独立 `v-if`（而非接续上一分支），Vue 视其为**新链起点**；
原链尾的 `<t-input v-else>`（文本兜底）与前序条件无关，条件全 false 时照样命中。

排查：断言容器内 `querySelectorAll('input.t-input__inner').length`；或检查分支序列里是否出现两个连续 `v-if`。

铁律：**同一条控件链只允许链首一个 `v-if`**，其余一律 `v-else-if`，链尾才可 `v-else`。
新增控件分支时，把前一个 `v-if` 改成 `v-else-if`。

## G23 ★★ 「魔方原版界面长什么样」——本地 NuGet DLL 里能直接取到 Razor 源码（2026-10-23 实测）

需求：照着 MVC 版某个页面（如 `Role/SetPermission`）做 WebApi + Vue 的等价界面，但手上没有 MVC 源码工程。

做法：Razor 视图被**编译进 DLL 的 UTF-16LE 字面量**，本地 NuGet 缓存即可取原文，离线、无需外网：

```python
# C:/Users/<user>/.nuget/packages/newlife.cube.core/<ver>/lib/net8.0/NewLife.Cube.dll
data = open(dll, 'rb').read()
txt  = data.decode('utf-16-le', errors='ignore')   # 关键：UTF-16LE，不是 UTF-8
i = txt.find('操作权限')                            # 用界面上的中文列名/按钮文案定位
print(txt[max(0, i-3000):i+3000])                 # 取上下文即得完整视图结构 + 联动 JS
```

实测收获（`Role/SetPermission`）：四列 `名称 | 显示名 | 授权 | 操作权限`，授权列 checkbox class
`authorize` / `auth_child`，操作权限列 `pro_detail`（只读）/ `pro_all`（全部），父子用
`prochildkey` / `proparentkey` + `child$=` 选择器联动。

用途：① 对齐列/交互语义时**以原版为准**，别凭记忆猜；② 判断某个功能「框架到底自带没有」——
先取 DLL 看有没有对应视图/动作，比翻官网或源码仓库快。

## G24 ★★★ 框架 AI 助手接入的四类「静默失效」（2026-11-28 ERP/web-td 实测，`e082b7a`）

浮窗配方见 [`ai-assistant.md`](ai-assistant.md) §9。这四个坑的共同点：**都不报错**，只表现为「入口没出现」「答非所问」「输入框没了」「点了没反应」。

### G24-1 vite 代理漏 `/Cube` → AI 入口永不显示

症状：代码写完、开关也开了，页面右下角**始终没有悬浮球**；网络面板里 `/Cube/GetAiConfig` 返回 `200`，
响应体却是 `<!DOCTYPE html>`（SPA 兜底页）。

根因：代理白名单没有 `/Cube`，请求被 vite 的 history fallback 兜住并返回 `index.html`；
前端 `JSON.parse` 失败被 `try/catch` 静默吞掉 → `enabled` 保持 `false`。**这是 H3「代理白名单」的直接后果**，
而 H3 的清单里本来就有 `/Cube`——漏配属于偏离铁律。

修法：`vite.config.ts` 的 server.proxy 补 `/Cube`（与 `/api` `/Auth` `/Mfa` `/Sso` `/Content` 并列）。
自检：`curl -s -o /dev/null -w "%{content_type}" http://127.0.0.1:5174/Cube/GetAiConfig` → 必须是 `application/json`，出现 `text/html` 即漏配。

### G24-2 `page` 塞路由名 → 实体工具全丢，助手「答非所问」

症状：浮窗能开、能对话，但问「这个列表有哪些字段」时，回答泛泛而谈（「我无法看到当前页面数据」），
且**没有任何错误**。

根因：框架 `CubeAiChatRequest.Page` 的语义是**页面类型 `list`/`form`/`detail`**，不是路由名。
把它写成 `route.name`（如 `SaleOrderList`）→ 服务端解析目标控制器能力时判定异常 →
退回「非实体页」分支，只注册 `get_system_info`/`get_page_context`/`run_js`，
`get_data_context`/`get_form_schema`/`fill_form` 全部不注册。

修法：按路径后缀判定 `page`；`area`/`controller` 取 `route.meta.menuUrl` 拆段；`url` 用 `route.path`（勿 `fullPath`）。
回归防线：单测断言 `payload.page === 'list'`、`payload.area === 'Scm'`——这条断言的价值在于**锁语义**，
不是锁实现（语义漂移不会让任何测试自然变红）。

### G24-3 `t-drawer :footer="false"` 连 `#footer` 插槽一起禁用 → 输入区不渲染

症状：抽屉能弹出、标题正常、**底部输入框和发送按钮完全不存在**；不报错、无警告。

根因：TDesign `t-drawer` 的 `footer={false}` 不是「隐藏默认页脚」，而是「禁用整个 footer 区域」，
于是自定义 `<template #footer>` 也被丢弃——**插槽被吞掉，不是被覆盖**。

修法：去掉 `:footer="false"`，只用 `#footer` 插槽自带布局；或显式 `:footer="true"` 并接管插槽内容。
排查提示：这类「某块 DOM 凭空消失」优先怀疑**插槽/属性互斥**，而不是 v-if 条件写错——
用组件测试 `attachTo: document.body` 后 `document.querySelector` 断在不在，比肉眼盯模板快。

### G24-4 `EventSource` 调 `/Ai/AiChat` → 401，且无法补救

症状：`EventSource` 连接立即失败或返回 401；改用 query 传 token 也无效。

根因：该端点标注 `[EntityAuthorize(PermissionFlags.Detail)]`，需 `Authorization: Bearer`；
`EventSource` 协议**不支持自定义请求头**，把 token 放 query 后端也不认。

修法：`fetch` + `ReadableStream` 手工解析 SSE（帧 `data: {json}\n\n`，注意跨 chunk 半帧）；
`AbortController` 顺带解决「停止生成」。这是 H1「唯一 HTTP 层」的**唯一豁免点**——
豁免条件是「鉴权头必须复用同一令牌来源」，并在代码注释里写明理由，否则下次审查会被当违规改回去。

## G25 ★★★ 审计字段（Create*/Update*）跑进了新增/编辑表单：过滤全集与判定口径分家（2026-12-12 ATTS 实测修复）

症状：`Meta` 的 `form` 组里带 `CreateUserID`/`CreateTime`/`CreateIP`/`UpdateUserID`/`UpdateTime`/`UpdateIP`，
前端照单渲染 → 新增/编辑弹窗里出现 6 个「创建时间、更新 IP」之类输入框，**可以改、也会被提交**。

根因（三层，缺一层都修不干净）：
1. `buildFormItems` 只过滤 `primaryKey || isIdentity`，**没排除审计字段** → 渲染进表单；
2. `buildFormRules` 同样只跳过主键/自增 → 审计字段还会被推断成「必填」（`nullable=false` 时）；
3. `resolveFieldBehavior().readOnly` 只认后端下发的 `f.readOnly === true`，不认字段名 → 万一有人绕过 items 渲染，仍是可编辑态。

另有一个隐性问题：`SYSTEM_MANAGED_FIELDS` 常量**只服务 `inferRequired`**（防误判必填），
没复用到渲染/提交链路；`useLookups` 里还有一份**更窄的私有** `isAuditField`（只认
`createuserid/updateuserid/(create|update)userids`）用于「不拉外键字典」。两份实现口径不同 →
一个缺陷修了另一个还在。

修法（收敛成单一判定，四处共用）：
- `fieldRender.ts` 新增导出 `isAuditField(f: DataField | string)`，按**基名**判定：
  小写 → 剥尾部复数 `s`（`createuserids`→`createuserid`）→ 剥尾部 `name`/`id` → 比对
  `{createuser, createtime, createip, updateuser, updatetime, updateip}`。
  传对象时**连带检查 `mapField`**，覆盖 `CreateUserName`（映射自 `CreateUserID`）。
- `buildFormItems`：`if (!isSearch && isAuditField(f)) return false;` —— **搜索栏保留**（按创建时间/创建人筛是正当需求，且搜索项不写库）。
- `buildFormRules`：`if (withRequired && isAuditField(f)) continue;` —— 表单场景本就不渲染，搜索场景也不该有必填/格式规则。
- `resolveFieldBehavior`：`readOnly: f.readOnly === true || isAuditField(f)`。
- `useLookups`：删掉私有实现，`import { isAuditField } from './fieldRender'`。
- `FormDialog.onConfirm`：组装完 `payload` 后 `for (const k of Object.keys(payload)) if (isAuditField(k)) delete payload[k]` —— 纵深防御。

**为什么剔除提交键是安全的**：`PUT /{实体}/{id}` 语义是「省略字段 = 保留原值」。实测 `Holiday`：
POST 后 `createTime=01:17:07`；随后 PUT（body 无任何审计键）→ 响应里 `createTime` **仍是 01:17:07**，
`updateTime` 变成 `01:17:34` —— 剔除既不误清原值，后端 `OnUpdate` 也照常刷新。

实测取证（`Scheduling/Holiday` + `People/Employee`）：

| 核对点 | 结果 |
|---|---|
| `Meta.form` 下发审计列 | Holiday 13 项含 6 项审计 / Employee 28 项含 6 项 → **过滤确实在前端** |
| 新增弹窗表单项 | 6 / 21 项，审计项 **0** |
| 编辑弹窗表单项 | 同上，审计项 **0**，回填不发散 |
| `POST` 提交体 | 5 个业务键，审计键 **0** |
| `PUT` 提交体 | 7 个业务键，审计键 **0** |
| 列表表头 | 仍含「更新时间」→ 展示不受影响 |

排查提示：验收 E2E 时 **不要用 `.t-dialog` 裸选择器** —— TDesign 的 FormDialog 常驻 DOM，
关闭后节点仍在，`.t-dialog` 会命中隐藏实例，表现为「点了没反应/取到空值」。一律用
`.t-dialog:visible`，按钮要限定 `.t-dialog__footer` 内（否则会命中表格行内同名按钮或日期面板的「确定」）。

## G26 ★★★ 系统管理 → 设置中心（ConfigView）没有数据：只探 `GetFields`，本版已改叫 `Meta`

### 症状
进入「系统管理 → 设置中心」（`/entity/Admin/Cube`），导航条（基本设置/系统设置/…）正常显示，
卡片标题正常（`Admin / Cube`），但**表单区一个字段都没有**，只剩底部「保存」「重置」两个按钮。
没有报错、没有红字、没有控制台异常 —— 纯静默空白，容易误判成「没权限」或「数据库没配置」。
Cube / Sys / Core / XCode / Star 五个设置页**全部**如此。

### 根因
`ConfigView.loadMeta()` 只请求一个端点：

```ts
const env = await getApi<any>(`${_loadUrl.value}/GetFields?kind=${props.fieldsKind}`);
```

而本工程 **Cube 6.17 的 `GetFields` 已不存在**：

| 端点 | 6.13 | **6.17（本工程）** |
|------|------|-------------------|
| `GET /api/Admin/Cube/GetFields?kind=EditForm` | 200 | **404** |
| `GET /api/Admin/Cube/Meta` | — | **200**（`{entity,setting,form}`，form=112 项） |
| `GET /api/Admin/Cube`（单对象） | 200 | 200（112 个键） |

取不到元数据后代码走兜底，而兜底**又错了一处**：

```ts
const keys = metaLoaded.value ? metaFields... : Object.keys(model);  // ← model 此刻必为空
```

`model` 是上一次渲染的结果，`Object.keys(model)` 首次加载**必然返回空数组** → 推断不出任何字段
→ `renderFields` 为空 → 表单空白。两处叠加，表现为「完全没数据」。

### 修法（`components/cube/ConfigView.vue`，三处）

1. **动作按候选表回退**，禁止单点硬编码：

```ts
const META_ACTIONS = [
  { path: '/Meta', withKind: false },
  { path: '/GetFields', withKind: true },
];
async function loadMeta(): Promise<boolean> {
  for (const act of META_ACTIONS) {
    const url = `${_loadUrl.value}${act.path}${act.withKind ? `?kind=${props.fieldsKind}` : ''}`;
    try {
      const fields = extractMetaFields(unwrap(await getApi<any>(url)));
      if (fields.length) { metaFields.value = fields; metaLoaded.value = true; return true; }
    } catch { /* 该动作不可用 → 试下一个 */ }
  }
  metaFields.value = []; metaLoaded.value = false; return false;
}
```

2. **`extractMetaFields` 认 `Meta.form`**，优先序 `editForm → addForm → list → form`；
   再补 `raw.form` / `raw.fields` / 裸数组三条直读兜底（`normalizeSchema` 已能把 `form` 映射到
   `editForm`/`addForm`，但个别部署只回 `form` 不带 `setting`，需兜住）。

3. **兜底键取自刚取回的对象**（这是第二处 bug 的修复点）：

```ts
// ❌ 旧：首次加载 model 为空 → 推断不出字段
const keys = metaLoaded.value ? metaFields.map(...) : Object.keys(model);
// ✅ 新：用服务端刚返回的 obj
const keys = metaLoaded.value
  ? metaFields.value.map((f) => ({ name: formItemName(f), orig: f.name }))
  : Object.keys(obj).map((k) => ({ name: camel(k), orig: k }));
```

元数据与单对象**都为空**时补 `MessagePlugin.warning`，不留静默空白。

### 验证（Playwright 实测，2026-12-12）
| 页面 | 修复前 formItem | 修复后 formItem | tab |
|------|----------------|----------------|-----|
| `Admin/Cube` | **1**（只有提交行） | **15** | 8 个（通用/安全/用户登录/单点登录/存储/界面配置/AI/系统） |
| `Admin/Sys` | **1** | **9** | 1（无 category） |
| `Admin/Core` | **1** | **17** | 1 |
| `Admin/XCode` | **1** | **8** | 4 个（日志/数据库/迁移/缓存） |

请求序列确认：`200 /api/Admin/Cube/Meta` → `200 /api/Admin/Cube`，不再有 404 的 `GetFields`。

### 排查提示
- **先看请求，不要先怀疑权限**：F12 Network 里若只有 `GET /api/Admin/Cube` 而没有 `Meta`，
  就是端点名不对；`GetFields` 返回 404 且 body 为空，是「动作不存在」，不是「无权限」（无权限是 401/403）。
- **`Meta` 在配置控制器上 `list`/`add`/`detail`/`search` 都是空数组**，只有 `form` 有内容。
  别因为 `list=0` 就认为元数据没取到。
- 字段都带 `category`，tab 由 `groupFormItemsByCategory` 按它分组；`category` 全为空时退化为扁平表单
  （Sys/Core 就只有 1 组，这是正常的，不是 bug）。
## G27 ★★★ 设置中心能显示却存不上：保存方法不是 POST（本版 PUT），且载荷必须整对象

**症状**：G26 修好后表单字段正常渲染，但点「保存」只弹 `保存失败：Request failed with status code 404`；
Network 里 `POST /api/Admin/{Ctrl}` → **404 且响应体为空**。另一变体：换对方法后提示「配置已保存」，
但过一会儿发现**别处的设置全丢了**（某些字段变成 null）。

**根因（两条，必须一起修）**

1. **方法漂移**：`ConfigView` 的 `saveMethod` 默认 `'POST'`，而本版（Cube 6.17）配置单对象只认 `PUT`。
   实测 `POST /api/Admin/Sys` → 404；`PUT /api/Admin/Sys` → 200 回存整对象。
   ⚠️ 空响应体的 404 极易被误读成「路由没配对/没权限」——其实是方法不匹配。
2. **载荷不完整 → 静默清空**：`ConfigController<T>.Update` 是 `current.Copy(value, ignoreNull: **false**)`，
   第二参 false = **不忽略 null**。前端只回传表单里渲染的字段时，后端会把**没传到的字符串属性写成 null**。
   真实场景：`Admin/XCode` 后端 25 键、表单只渲染 8 项 → 按表单字段提交，另外 17 键全变 null。
   （后端侧同类事故见 `cube-webapi-backend` `references/troubleshooting.md` 的 `schoolDomain`/`operatorName` 变 null。）

**修法**

```ts
// ① 默认 PUT
saveMethod: 'PUT',
// ② 方法候选回退：只在 404/405 换方法，业务错误照抛
const methods = props.saveMethod === 'PUT' ? ['PUT', 'POST'] : ['POST', 'PUT'];
for (const m of methods) {
  try { await (m === 'PUT' ? putApi : postApi)(_saveUrl.value, payload); ok = true; break; }
  catch (e) {
    const st = e?.response?.status;
    if (st !== 404 && st !== 405) throw e;   // 信封 code≠0 等业务错误不要重试
  }
}
// ③ 整对象：以最近一次 GET 的原始对象为基底，再按大小写不敏感覆盖表单值
function buildPayload() {
  const base = { ...lastLoaded.value };            // load() 里存下的 obj
  const origByLower = new Map(Object.keys(base).map((k) => [k.toLowerCase(), k]));
  for (const [k, v] of Object.entries(model)) base[origByLower.get(k.toLowerCase()) ?? k] = v;
  return base;                                     // 按后端原键名（Pascal）提交，避免双键歧义
}
```

**验证（Playwright 实测，2026-12-12）**

| 页面 | 表单项 | 后端键数 | 保存响应 | 回存后逐键差异 |
|------|-------|---------|---------|--------------|
| `Admin/Cube` | 15 | 112 | `PUT 200` | **零差异** |
| `Admin/Sys` | 9 | 8 | `PUT 200` | 零差异 |
| `Admin/Core` | 17 | 16 | `PUT 200` | 零差异 |
| `Admin/XCode` | 8 | 25 | `PUT 200` | **零差异**（关键：17 个未渲染键未被清空） |
| `Admin/Star` | 12 | 11 | `PUT 200` | 零差异 |

四页均提示「配置已保存」。

**排查提示**
- 保存 404 先看**方法**再看路由：同一路径 `PUT` 200 / `POST` 404 就是这个问题，别去查 `[EntityAuthorize]`。
- 判断「有没有被清空」不要看 PUT 响应体（它回显的是提交值），要**保存前后各 `GET` 一次全量对象逐键比对**。
- 想只提交改动字段是**不可行**的：后端 `Copy(ignoreNull:false)` 决定了必须整对象回传。


## G28 ★★★ 字典字段做成下拉后，实体列表整片空白：字典串写进了 `mapField`（2026-12-12 ATTS 实测修复）

**症状（两种表现，根因同一个）**

1. **列表整片空白**：人员列表像是「没有数据」——表体只有一行占位「暂无数据」，可后端 `GET /api/People/Employee` 明明返回 1 行。刷新、换浏览器、清缓存都无效。
2. **控制台 404 噪声**：每进一个含字典字段的实体页，就冒出若干形如
   `/api/Scheduling/1=是,0=否?pageSize=1000`、`/api/Cube/1=个人,2=班组,3=部门,4=轮班自动?pageSize=1000` 的请求，全是 404。

**根因：`DataField.mapField` 是双语义的，而字典串只满足其中一半**

`mapField` 被两处代码以两种含义读取：

| 读取方 | 语义 | 拿到 `"1=男,2=女"` 时的行为 |
|---|---|---|
| 元数据侧（前端 `isMapDictField`/`isMappedField`） | 「映射字段」标记 | ✅ 判成下拉，**看起来生效了** |
| 数据侧（`EntityController.OnProject` 行投影） | **属性名**，要去实体取值 | ❌ 实体没这个属性 ⇒ **补一个同名 `null` 键** |

于是行 JSON 被污染（实测 `GET /api/People/Employee`）：

```json
{"empId":"T9001","gender":"1","1=男,2=女,9=未填":null,
 "postCategory":1,"1=教师,2=管理,3=教辅,4=工勤":null, ...}
```

行键数 **22 → 27**。前端按列配置渲染、按 `row-key` 取行，行里多出的怪键导致整片错位，最终只剩「暂无数据」。

而前端 `useLookups` 的 `fkFields` 过滤器当时只判「`mapField` 非空即外键」，于是把字典串当**控制器名**去探测 → 上面那批 404。

**修法（后端改载体 + 前端加判别，两处都要改）**

后端：字典写 `DataSource`，`MapField` 只放原始字段名。`DataSource` 带 `[JsonIgnore]` 但 `ToDictionary()` 会单独展开它，**不影响实体行**。

```csharp
// Common/DictionaryFields.cs
foreach (var f in fields)
{
    if (!f.MapField.IsNullOrEmpty() || !f.DataSource.IsNullOrEmpty()) continue; // 外键/枚举已有值，不动
    var dict = Parse(f.Description);        // "1=男,2=女,9=未填" → Dictionary<string,object>
    if (dict != null) f.DataSource = dict;  // ★ 只写 DataSource
}
```

前端：`useLookups.load()` 的 `fkFields` 过滤器在 `lovCode` 判定**之前**插一条

```ts
import { isMapDictField } from './fieldRender';
// …
if (isMapDictField(f)) return false;  // 字典串不是外键：选项已内含在串里，不能拿它当控制器名探测
```

`isMapDictField(f)` 判据是 `mapField` 含 `= , ，`（`fieldRender.ts` 的 `MAP_DICT_SHAPE`），与 `isMappedField`（纯标识符）互为补集。

**验收判据（三条必须同时成立）**

| 判据 | 检查方式 | 反例特征 |
|---|---|---|
| 实体行无假列 | `GET /api/{area}/{ctrl}` 行键数与列数一致，无任何含 `=` 的键 | 行键里出现字典串且值为 `null` |
| 元数据字典在 `dataSource` | `Meta` 的 `list`/`form`/`add`/`detail` 四段都有 `dataSource`，且**无字段 `mapField` 含 `=`** | `mapField` 里是 `"1=男,2=女"` |
| 前端零 404 噪声 | 页面控制台无 `/api/{区域}/1=…` 请求 | 有 `?pageSize=1000` 的字典串探测 |

**排查提示**

- 「列表空白但接口有数据」**先看接口返回的行键**，不要先怀疑分页或权限。行键里出现列里没有的怪键 ⇒ 就是本坑。
- 「`Meta` 里字典看着是对的」**不能证明没问题**：`mapField` 塞字典串时 `Meta` 也确实是下拉，正是这一点让人误判成「已经好了」。必须再抓一次**实体数据接口**。
- `DataSource` / `MapProvider` / `ValueField` 三者别混：`DataSource` = 多选数据源（字典），`MapProvider` = 映射提供者（`[JsonIgnore]` 不下发），`ValueField` = 列表取值重定向。
- 判别函数不要自己写正则：用 `isMapDictField` / `isMappedField`，否则 `RoleNames`（复数外键）与字典串的边界会再次判错。

## G29 ★★★ 列表页首屏与翻页顺序不一致：五条重载路径各传各的排序参数（2026-12-12 ATTS 实测修复，`17672fd`）

**症状**

首屏加载的顺序，与「点第 2 页再回第 1 页」看到的第 1 页顺序**不同**；刷新又变回首屏那套。用户观感是「数据在乱跳」，但接口一直 200、条数也对。

**根因：不是某一条路径错了，而是路径之间不一致**

`ListPage` 里能触发 `loadData` 的地方有五处，历史上各写各的：

| 触发路径 | 修复前实际下发 |
|---|---|
| 首屏 `init` | `{ sort:'ID', desc:false }`（硬编码默认） |
| 翻页 `onPageChange` | 只在父组件拼 `pageIndex/pageSize`，**不带 sort** |
| 搜索 `onSearch` | 带搜索参数，**不带 sort** |
| 增删改后 `reloadAfterMutation` | 不带 sort |
| 清空表后重载 | 不带 sort |

于是「带 sort」和「不带 sort」两套并存：首屏走 `sort=ID&desc=false`，翻页回第 1 页走后端默认（`SearchData` 在 `OrderByKey && Sort 空` 时补整型主键 **降序**）——**方向相反**，看起来就是数据换了顺序。

**关键判断：前端不该复刻后端默认排序**（第一版方案在此被自我否决）

最初想让前端「算出和后端一样的默认」再显式下发，查源码后发现做不到：基类 `ReadOnlyEntityController2.cs:118` 的默认只在 `OrderByKey && Sort 空 && OrderBy 空` 时生效，而**各控制器普遍覆写**——`LogController` 用 `ID.Desc()`、`AreaController` 用 `ID.Asc()`、`LovController` 用 `OrderBy(LovCode)`。前端没有可靠途径知道某个控制器最终按什么排。

⇒ 正确方向是**前端不干预**：默认排序完全交给后端，前端只在用户点表头时传 `sort`。

**修法：单一入口 `effectiveSortParams()`**

```ts
// 仅用户显式排序后才非 null；第三次点同一表头 TDesign 回传空 sortBy → 置回 null
const sortState = ref<{ sort: string; desc: boolean } | null>(null);

function effectiveSortParams(): Record<string, unknown> | undefined {
  return sortState.value
    ? { sort: sortState.value.sort, desc: sortState.value.desc }
    : undefined;   // ★ 返回 undefined，让参数彻底不出现
}
```

五条路径**一律**改成 `res.loadData(...{ ...params, ...effectiveSortParams() })` 或 `res.loadData(effectiveSortParams())`，不留例外。同时删掉已成死代码的 `orderByKey` computed（它的原用途就是「据此拼默认 sort」，正是要废掉的东西）。

**为什么返回 `undefined` 而不是空对象/空串**：`{ sort: undefined }` 在 axios 的 params 序列化下多数情况会被丢弃，但一旦某层做 `hasOwnProperty` 判断或字符串拼接，就会发出 `sort=undefined` → 后端报「不包含排序字段[undefined]」。返回 `undefined` 让展开运算符**什么都不加**，语义上也不可能出错。

**验收判据**

| 判据 | 检查方式 | 反例特征 |
|---|---|---|
| 五路径参数一致 | 抓首屏与翻页请求，query **逐键比对**（`pageIndex` 除外）应完全相同 | 首屏有 `sort=`、翻页没有 |
| 默认不干预 | 未点表头时请求里**不出现** `sort=` / `desc=` | 出现 `sort=ID` |
| 用户排序可跨页 | 点表头 → 翻页 → 仍带同一个 `sort` | 排序只在第一页生效 |
| 取消排序回默认 | 第三次点同一表头 → query 回到无 `sort` | 一直卡在 `desc=true` |

**排查提示**

- 「同一页顺序不一样」**先数请求参数**，不要先怀疑后端缓存或并发写入。
- 别指望用 Playwright 断言「行顺序」来验这件事——数据本身在变，顺序断言天然脆。**验 query 参数**才是稳定判据。
- 与 G8「页面多次自动刷新」相邻但不同根因：那条是**请求份数**异常，本条是**参数不一致**，两者都会表现成「数据看着乱」。


## G30 ★★★ 多标签的关闭按钮点了没反应：`.stop` 修饰符遇上 TDesign 自定义事件（2026-12-12 ATTS 实测修复，`1e8c13f`）

**症状**

点 Tab 上的 X，标签**不关闭**，反而重新跳转（或跳回）到同一个标签，像是点了标签本体。控制台一行 `TypeError: arg.stopPropagation is not a function`（或类似），无其它异常。

**根因：`@click.stop` 打在 `<t-icon>` 上，而它的 `click` 不是原生事件**

原始写法：

```vue
<!-- ❌ 修前 -->
<t-icon name="close" @click.stop="close(t)" />
```

`tdesign-icons-vue-next` 的图标 `onClick` 走 TDesign 自有约定——**以对象包装后回调**（`esm/components/close.js` 里是 `props.onClick({ e })`），不是原生 `MouseEvent`。而 Vue 的 `.stop` 修饰符实现是 `withModifiers`，它执行 `arg.stopPropagation()`：

```
1. 点击 X → 触发 t-icon 的 click
2. Vue 先跑修饰符：arg.stopPropagation()  ← arg 是 { e }，没有这个方法
3. 抛 TypeError，close(t) 一次都没执行
4. 事件未被阻止，冒泡到父级 .tab-item 的 @click="go(t)"
5. → 表现为「点 X 反而又跳同一个标签」
```

**实证（Node + `withModifiers` 复现，非推测）**

用 Vue 的 `withModifiers` 包一个同形态（首参 `{ e }`）的处理器，喂 `{ stopPropagation: undefined }` 形状的对象：修复前 `close 执行=false`（抛异常），改由原生元素承载后 `close 执行=true`。

**修法：事件绑到原生元素，图标降为纯视觉**

```vue
<!-- ✅ 修后 -->
<span
  v-if="!t.pinned"
  class="tab-close"
  role="button"
  :aria-label="`关闭 ${t.label}`"
  @click.stop="close(t)"
>
  <t-icon name="close" />
</span>
```

原生 `span` 的 `click` 是真 `MouseEvent`，`.stop` 正常工作；图标只负责画。样式同时改为 `16×16` + `inline-flex` 居中，保证点击热区正好包住图标而不是整个标签。

**同类风险的判别法（比记住这个坑更有用）**

`.stop` / `.prevent` / `.self` 这些修饰符**只能配原生元素或 `emits` 声明为原生事件对象的组件**。给组件挂修饰符前，先查它 `emit` 的首参：

- 首参是 `MouseEvent` / `Event` → 可加；
- 首参是 `{ e }` / `{ validateResult, firstError, e }` 这类**包装对象** → **加即 TypeError**，且**处理器完全不执行**。

本框架内已确认的两个包装型事件：`<t-form @submit>`（`{ validateResult, firstError, e }`，见 G6）与 `<t-icon @click>`（`{ e }`）。**通用处置一致**：包一层原生元素承载事件，或解构出内层 `e` 再手动调。

**验收判据**

| 判据 | 检查方式 | 反例特征 |
|---|---|---|
| 处理器真的执行 | 点 X 后标签数减 1 | 标签数不变、URL 重跳 |
| 无 TypeError | 控制台无 `stopPropagation is not a function` | 有该异常 |
| 首页标签不可关 | 首页标签无关闭按钮 | 首页能被关掉，落在无标签空壳 |
| 关闭后落点合理 | 关当前标签 → 落到相邻标签，不是 dashboard | 直接踢回首页 |

**排查提示**

- 「按钮点了没反应」**先看控制台有没有一行被忽略的 TypeError**。这类失败不会让按钮变灰、不会红框，功能层完全看不出「压根没绑上」。
- 断言不能只验「界面没报错」，要验「**副作用真的发生**」（标签数、行数、弹窗开关状态）。

## G31 ★★★ 列表/详情直接显示字段原始值：只有「值→文字」的 `labelOf`，没有「该用什么形态」的判定（2026-12-12 ATTS 实测修复）

**症状**

功能全对，观感全错。同一份元数据，表单侧控件选得好好的（下拉、日期选择器、富文本），一进**列表页**和**详情抽屉**就退回原始值——五类污染同时出现：

| 现象 | 实例 | 用户实际看到 |
|---|---|---|
| 日期带时分秒 | `birthDate` | `1985-03-12 00:00:00` |
| 空日期显示基准值 | `leaveDate` | `0001-01-01 00:00:00` |
| 摘要整段铺开 | `idCardHash` | 64 位 SHA-256 把「姓名」列挤成一条 |
| 裸外键 | `departmentId` | `0` |
| 该点的不给点 | `mobile` | `13800001111`（不可点击、不可复制成链接） |

**根因：`labelOf` 只回答「映射成什么文字」，回答不了「这一格该用什么形态」**

旧实现里，列表 `buildColumns` 与详情 `cellOf` 各自判「有没有字典」：

```ts
// ❌ 修前：判到 isMapped 就渲染，其余原样 toString
const isMapped = !!(map && Object.keys(map).length);
const cell = isMapped
  ? (_h, p) => map[p.row[key]] ?? p.row[key]
  : (_h, p) => p.row[key];        // ← 日期、摘要、外键、手机号全走这条
```

于是「映射」成了唯一的分支。`2026-12-01 00:00:00` 没有字典 → 原值；`0001-01-01` 没有字典 → 原值；手机号没有字典 → 纯文本。**判定的维度选错了**：需要的不是「有没有字典」，而是「这一格是什么品类」。

**修法：引入单元格视图模型 `CellView`，让列表与详情共用同一个 `resolveCell`**

```ts
export type CellKind =
  | 'empty' | 'text' | 'password' | 'image' | 'color' | 'file' | 'icon'
  | 'tags' | 'mapped' | 'dict-missing' | 'bool' | 'date' | 'datetime'
  | 'duration' | 'number' | 'mail' | 'tel' | 'url' | 'html' | 'link';

export interface CellView {
  kind: CellKind;   // 形态
  text: string;     // 主文本（兜底渲染 / tooltip）
  list: string[];   // tags/multi 用
  raw: unknown;     // 原值，供排序/导出
}
```

`resolveCell(f, value, lookups?, lovOptions?)` 做 10 步判定，**首个命中即采用**：

```
1 空值（含 XCode 空日期）        → empty
2 展示型 itemType（password/image/avatar/attachment/color/file/icon）
3 富文本（html/richtext/markdown）→ html（剥标签取纯文本入 text）
4 多值（multiple / 数组）        → tags
5 字典 / 外键                    → mapped | dict-missing
6 布尔                          → bool（是/否）
7 日期 / 时长                    → date | datetime | duration
8 联系 / 网址（tel/mail/url）    → tel | mail | url
9 数值（按 f.scale）             → number
10 兜底                         → text
```

列表侧：

```ts
// ✅ 修后
cell: (_h: any, params: any) =>
  renderCellView(_h, resolveCell(f, params?.row?.[key], getLookups?.(), getLovOptions?.()), f),
```

详情侧（`DetailDrawer.cellOf`）**调用同一个函数**，把判定链塌缩成一行：

```ts
function cellOf(f: DataField): DetailCell {
  return { name: f.name, label: f.displayName ?? f.name, f,
    cell: resolveCell(f, data.value?.[camel(f.name)], props.lookups, props.lovOptions) };
}
```

**关键设计：`dict-missing` —— 把「值没变」拆成两种语义**

这是本次改动最大的意外收益。原来的判定把两件事混为一谈：

| 场景 | 有字典源吗 | 原值意味着 | 正确 kind |
|---|---|---|---|
| 字段本来就没有值集（姓名、备注） | 无 | **原值即真相** | `text` |
| 字段有值集但没命中（`IdCardType=01` 而字典里只有 `1`） | **有** | **脏数据 / 值集不全** | `dict-missing` |

判据 `hasOptionSource(f, lookups, lovOptions)`。第二类必须显式区分：渲染成**灰字 + 虚线下划线 + tooltip「未匹配到字典项：01」**。ATTS 人员列表一上这个形态，**一次暴露 8 处值集缺项**（`身份证件类型=01`、`民族代码=01` …）——而旧实现把这些脏数据静默显示成原值，等于永久捂住。

> ★ **不要为了「看起来干净」把 `dict-missing` 悄悄退回 `text`**。退回的代价是缺陷永远不可见：用户以为「显示的就是对的值」，直到某天导出报表对不上账。

**日期判空的第二道闸**

XCode 的 `DateTime` 没有真 NULL，空值落 `0001-01-01`（`DateTime.MinValue`）；历史库还可能是 `1899-12-30`（Excel 基准）或 `1900-01-01`。所以判据不能写 `=== '0001-01-01'`：

```ts
function isEmptyDateValue(v: unknown): boolean {
  const t = new Date(String(v)).getTime();
  if (Number.isNaN(t)) return false;
  return new Date(t).getFullYear() <= 1901;   // ← 阈值 1901，覆盖三种脏值
}
```

`formatDateValue(v, withTime)`：`withTime=true` 且**时分均 00 → 退化为纯日期**。这一条专治 `2026-12-01 00:00:00`——业务上它就是「一天」，只是存储带了个零点。

**为什么必须抽子组件（而不是在模板里再抄一遍分支链）**

`DetailDrawer` 原模板把「按 kind 分支」的 11 条 `v-else-if` **写了两遍**（一段给常规字段、一段给跨列字段）。任何新 kind 都要改两处，漏一处就是「同一份数据在抽屉里两种样子」。修法是抽出 `DetailCellValue.vue`，模板只留一行：

```vue
<DetailCellValue :cell="c.cell" :f="c.f" />
```

> ⚠️ **抽组件时样式必须一起搬。** 写成子组件但样式留在父组件 `<style scoped>` 里，类名会被 scoped 哈希隔离 → 子组件内匹配不到规则，`check-ui-classes` 闸门直接判「悬空形态类」FAIL。反之，兜底 `<span>` 上**不要**加一个没有样式规则的类名（如 `dc-plain`），同样会被判悬空。

**实测数据（Playwright 12/12 PASS）**

| # | 判据 | 结果 |
|---|---|---|
| 1 | 页面不出现 `0001-01-01` | PASS |
| 2 | 日期不带 `00:00:00` | PASS（`1985-03-12`） |
| 3 | 表头 23 列完整 | PASS |
| 4 | 性别显示「男/女」而非 `1/2` | PASS |
| 5 | 手机号渲染为 `tel:` 链接 | PASS（2 个） |
| 6 | 字典缺项提示 | PASS（8 个 `dict-missing`） |
| 7~12 | 详情抽屉同项全部复检 | PASS（`1985-03-12` / `教师` / `事业编制` / `在职` / 灰字虚线 `01`） |

**排查提示**

- **`itemType` 常常是空的。** ATTS 的 `Model.xml` `grep -c itemType` = **0**——一个 `itemType` 都没声明。所以必须补「字段名语义兜底」`inferSemanticKind()`，但**只兜 `tel`/`mail`/`url` 三类**，并带后缀黑名单（`device|template|config|setting|log|count|time|date`）：
  ```ts
  function inferSemanticKind(name: string): 'mail' | 'tel' | 'url' | null {
    const n = name.toLowerCase();
    if (/(device|template|config|setting|log|count|time|date)$/.test(n)) return null;
    if (/(^|_)?(mobile|phone|tel|fax)(no|number)?$/.test(n)) return 'tel';
    if (/(^|_)?(email|mail)(address)?$/.test(n)) return 'mail';
    if (/(^|_)?(url|homepage|website|link)$/.test(n)) return 'url';
    return null;
  }
  ```
  **日期、数值、字典绝不靠字段名猜**——`updateTime` 是日期还是字符串、`count` 是数字还是编码，猜错的代价是整列渲染错形态且无报错。
- **TDesign `col.cell` 签名是 `(h, params)`**，第 1 参是渲染函数 h，行在 `params.row`。写成 `({ row }) => ...` 会把 h 当 params，`row` 恒 `undefined` → 整列空白，且**不报错**。
- **`table-layout: auto` 会让「摘要列」把其它列挤没**。列宽必须走权重，用内部字段 `_w`（`maxWidth` 在 TDesign 1.20.2 是死代码：唯一读取点 `hooks/useColumnResize.mjs:129` 的 `col.resize.maxWidth`，`base-table.mjs:467 renderColGroup()` 只输出 `width`/`minWidth`）。
  **⚠️ 但权重不能折成 `calc((100% - 操作列px) * 权重比)`**——该写法在 `<col>` 上**被浏览器直接忽略**（2026-12 实测 Chromium 151，推翻了早期结论）。正确写法见下条。
- 判定函数必须**唯一**。列表与详情各写一份 `resolveCell`，第一次能对，第二轮加 kind 就漂移——这类漂移不会报错，只会表现成「列表和详情显示不一样」。
- **⚠️ `<col>` 上的 `calc()` 被浏览器忽略，纯百分比是唯一可靠的相对宽度写法（2026-12 实测，推翻了 `calc((100% - Npx) * r)` 方案）**：`<col style="width: calc((100% - 256px) * 0.25)">` 被 Chrome 直接丢弃，该列退化为 auto。**三点极具迷惑性**：① CSSOM 仍把它化简成 `calc(9.0439% - 23.1524px)` 显示在 `style` 属性上；② `CSS.supports('width', 'calc((100% - 256px) * 0.25)')` 返回 `true`；③ `getComputedStyle(col).width` 返回一个具体 px 值。**只有 `getBoundingClientRect()` 实测宽度可信**。实验设计上还有个陷阱：**等权列无法区分「calc 生效」与「auto 均分」**——8 个等权列写 calc 时每列 133px（= `(1320-256)/8`），看着像生效；改成 1:2:3:4 不等权立刻暴露，声明 `calc(10% - 25.6px)` 的列实测只剩 6px。对照 `width: 40%` 在 1000px 表宽下精确得 400px。
  **正确契约**：`table-layout: fixed` + **流体列纯百分比**（`w / total * 100%`）+ **固定列 px**（操作列），两者同一量纲（px 当量），`total` = Σ权重 + Σ固定px 即「理想总宽」。浏览器在 fixed 下按容器宽与 total 的关系分两支：
  - 容器 **<** total：**固定列优先拿满**，百分比列等比压缩 → 不挤压按钮；
  - 容器 **>** total：百分比列按自身百分比精确放大，**余量全给固定列** → 无空白也无溢出。

  两支合起来 = **总宽恒等于容器宽，永不横向滚动**，且操作列任何宽度下都不低于其声明 px。实测（8 数据列 + 368px 操作列，total=1684）九档 `[640,768,1024,1280,1320,1440,1684,1920,2560]` 均无横滚、操作列 5 按钮全部单行。实现见 `references/scaffold/src/api/fieldRender.ts` 的 `applyColumnWidths()`。
  **舍入必须「末列取余量」**：逐列 `toFixed(6)` 会把误差累加（实测 Σ 为 `1.000100`）；让最后一个流体列取 `fluidPctTotal - acc`，Σ 严格等于 `100.000000%`。
  **表头必须单行截断，不能让折行**：该契约保证「永不横向滚动」，代价是容器窄时列必然被压窄（容器 640px、8 数据列 + 368px 操作列时流体列总和仅 248px，均摊约 31px）。此时表头若允许折行，会按单字换行把表头撑高——实测 640px 下「基本工资」列宽 20px，折成竖排 4 行，整行表头高度 113px（单行时 47px），首屏可见行数骤减且各列高度不齐。**修法**：`.cube-list-page :deep(.t-table th .t-table__th-cell-inner) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`，并在列定义上给 `attrs: { title }` 让悬停能看全称（TDesign 表头 `th` 的属性来源是 `col.attrs`，见 `components/thead.mjs` 的 `mergeProps({...}, attrs, ...)`；**不要用 `col.ellipsisTitle`**——它虽原生带 tooltip，但只在 `scrollWidth > clientWidth` 时弹出且需悬停 320ms，表头没必要引入这层结构）。实测截断后任何宽度下表头高度恒为 47px，`title` 全部就位。
  **操作列宽度按实测按钮尺寸推算**（TDesign 默认 14px 字号、`--td-comp-paddingLR-l: 16px`）：「详情/编辑/删除」各 48px 文字，「吊销令牌/强制下线」各 80px；3 个内置按钮需 `144 + 左右 padding 32 = 176px`，每个实体动作再加 `80 + 16 = 96px`。即 `opWidth = 176 + 实体动作数 × 96`。
