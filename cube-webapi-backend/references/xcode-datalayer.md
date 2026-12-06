# XCode 数据层要点归纳（官方手册 http://www.newlifex.com/xcode 全 36 篇提炼）

> 面向 **Cube WebApi 后端开发**：写 `/api` 接口时必然会踩的 XCode 数据层机制与红线。
> 本文是对官方手册的**提炼 + 校正**，标注了「手册原文」与「实测修正」两类来源。建模语法（Model.xml 属性）归 `xcode-data-modeling`；控制器/权限归主 SKILL.md。
>
> 定位：**先读主 SKILL.md，遇到数据层行为不符预期（更新不落库、查询慢、批量无 ID、分表查不到、缓存不刷新）时查本文。**

---

## 〇、手册地图（36 篇 → 什么时候查）

| 分组 | 篇目 | 本文件对应节 | 何时需要 |
|---|---|---|---|
| 基础 | curd（增删改查入门）、model、entity、setting、curd_adv、find、transaction、extend、search | §1 §2 §4 §5 §6 §9 | 日常 90% |
| 进阶 | readwrite、negative（反向工程）、initdata、dirty、additional、factory、import_export、stat | §3 §7 §8 §10 §11 §12 §13 | 性能/正确性关键 |
| 优化 | dbcache、entitycache、singlecache、100billion、division、batch、queue | §3 §14 §15 §16 §18 | 吞吐上不去时 |
| 超越 | membership、backup、bigdata | §17 §19 | 权限/迁移 |
| 经验 | tinyint_in_mysql、faq、no_entity、mysql（NewLife.MySql 驱动） | §20 §21 | 排障/换驱动 |

---

## 一、连接字符串（一切行为的入口）

### 1.1 连接名 = Model.xml 的 `ConnName`，与数据库类型无关

```jsonc
"ConnectionStrings": {
  "Zero":       "Data Source=..\\Data\\Zero.db;Provider=SQLite",
  "Membership": "Server=.;Port=3306;Database=zero;Uid=root;Pwd=root;Provider=MySql",
  "Log":        "MapTo=Membership",
  "Cube":       "MapTo=Membership"
}
```

- **同一份代码，只改连接串即可换库**（SQLite 开发 → MySQL 生产）。`Provider` 大小写不敏感：`sqlite / mysql / mssql|sqlclient / oracle / postgresql|npgsql`。
- **未配置任何连接串时 XCode 自动创建 SQLite 连接并建库建表**，永不报「找不到连接字符串」——这正是「测试库莫名出现在输出目录」的原因。
- `MapTo=Membership` 把多个连接名指向同一物理库（框架表共库常用）。
- 动态连接：`DAL.AddConnStr("Tenant1", connStr, null, "MySql")`；配置中心场景用 `DAL.OnResolve`。
- `DAL.Create(connName)` 是**单例**（每个连接名一个 DAL），`DAL.ConnStrs` 存全部连接名。

> ⚠️ 连接串里的转义：JSON 用 `\\`，Windows 路径与 Linux 部署统一改**正斜杠**（`Data Source=Data/Membership.db`），相对路径基准是 `AppContext.BaseDirectory` 而非进程 CWD（详见主 SKILL §1.2 / §14.8）。

### 1.2 连接串级高级参数（覆盖全局配置，常用于配置中心）

| 参数 | 作用 | 典型用法 |
|---|---|---|
| `Migration` | 反向工程档位 | 只读库/从库设 `Off` |
| `Readonly` | 该连接禁止 Insert/Update/Delete | 报表库、只读实例 |
| `DataCache` | 数据层缓存秒数 | `DataCache=60` |
| `ShowSQL` / `UseParameter` | 局部开关 | 排查慢 SQL 时单库打开 |
| `TablePrefix` | 该库下所有表加前缀 | 多系统共库防重名 |
| `Owner` | Schema/所属用户 | Oracle、PG |
| `Provider` | 数据库类型 | 配置中心必须显式给 |

SQLite 连接串未显式设置时，XCode 自动补齐 WAL 等参数以提升性能（**实测仍需显式写 `Journal Mode=Wal;Busy Timeout=30000`**，见主 SKILL §14.8——手册未覆盖并发写锁问题）。

### 1.3 `Config/XCode.config`（首次使用自动创建，`XCode.Setting.Current` 可读写）

| 配置项 | 默认 | 说明 / 生产建议 |
|---|---|---|
| `Debug` | true | 输出 XCode 内部行为日志（含**最终生效连接串**，学配置时很有用） |
| `ShowSQL` | true | 生产必须 `false`（每分 >30 次查询就会写爆日志盘） |
| `SQLPath` | 空 | 生产指向站点外独立目录 |
| `TraceSQLTime` | 1000 | 慢 SQL 阈值（毫秒） |
| `SQLMaxLength` | 4096 | 日志中 SQL 截断长度，0 不截断 |
| `UseParameter` | false | 参数化添删改（防注入 / 命中执行计划缓存） |
| `CommandTimeout` | 0 | 0=不限制；生产建议 15~30 秒 |
| `RetryOnFailure` | 0 | 超时重试次数 |
| `DataCacheExpire` | 0 | 数据层缓存（一级），网站建议 10~60 |
| `EntityCacheExpire` | 10 | 实体缓存（二级，整表） |
| `SingleCacheExpire` | 10 | 对象缓存（三级，按主键） |
| `ExtendExpire` | 10 | 扩展属性缓存 |
| `Migration` | On | 反向工程档位 |
| `NameFormat` | Default | 表/字段大小写：Upper/Lower/Underline（MySQL on Linux 大小写敏感时必须关注） |
| `SQLiteDbPath` / `BackupPath` | ..\Data / ..\Backup | 默认 SQLite 库与备份目录 |
| `ConnMaps` | 空 | 连接名映射 `#`、表名映射 `@` |

> ★ **魔方场景易错**：`Config/XCode.config` 必须落到**运行目录**（不是源码目录），否则配置静默不生效（主 SKILL §1.3 已记）。

---

## 二、实体类的构成（充血模型）

`xcode` 每个表生成 4 个文件：数据类（每次覆盖）、`*.Biz.cs`（仅首次，安全区）、接口 `IEntity`、内嵌类 `_` / `__`。

| 成员 | 用途 |
|---|---|
| `Meta` | 实体一切元数据入口（Meta.Table / Fields / Factory / Cache / SingleCache / Session / ShardPolicy） |
| `_` / `__` | 字段 Field 引用（`_.Name`）/ 字段名常量（`__.Name`，避免拼错） |
| `Meta.Factory` | `AdditionalFields`、`AllFields`、`MasterTime`、`Snow`、`Unique` |
| `Meta.Modules` | 实体过滤器（UserModule/TimeModule/IPModule） |
| `Meta.Count` | 表总行数（带缓存；<100 万精确，>100 万走快速估算） |
| `Meta.Cache` / `Meta.SingleCache` | 二级 / 三级缓存 |

静态构造函数是**所有高级行为的注册点**（累加字段、过滤器、从键缓存、分表策略）：

```csharp
static User()
{
    Meta.Factory.AdditionalFields.Add(__.Logins);   // 累加字段
    Meta.Modules.Add<UserModule>();                 // 审计字段自动填充
    Meta.Modules.Add<TimeModule>();
    Meta.Modules.Add<IPModule>();

    var sc = Meta.SingleCache;                      // 从键缓存（按名称查）
    sc.FindSlaveKeyMethod = k => Find(__.Name, k);
    sc.GetSlaveKeyMethod  = e => e.Name;
}
```

---

## 三、三级缓存 + 扩展属性缓存（决定「读到的为什么是旧数据」）

| 层级 | 位置 | key | 默认过期 | 失效方式 | 适用 |
|---|---|---|---|---|---|
| 一级 数据层 | `DAL` 内部（`DataCacheExpire`/`DataCache=`） | SQL 语句 | 0=关闭 | **该 DAL 上任意 Execute 清空全部缓存** | 命中率极高但一致性弱，网站 10~60s |
| 二级 实体列表 | `Meta.Cache`（`Meta.Cache.Entities` / `.Find` / `.FindAll`） | 无（整表） | 10s | 实体添删改**改对应项**；过期异步刷新 | 表 <1000 行、少改（字典/分类/配置） |
| 三级 单对象 | `Meta.SingleCache[id]`（并发字典 + LRU，默认上限 1 万） | 主键（+从键） | 10s | 同上 | 大表单点查询（用户/产品/设备） |
| 扩展属性 | `Extends` 字典 | 属性名 | 10s（`ExtendExpire`） | 随对象 | 替代 Join |

**必记的三条事实**：

1. **过期策略 = 定时异步刷新**（过期后先返回旧值，后台更新），不是「过期即失效」→ 业务上必须容许 `EntityCacheExpire/SingleCacheExpire` 秒级的延迟。
2. **缓存只认实体操作**：`DAL` 直写 SQL、其它服务器/节点改库，**都不会**让本进程的实体/对象缓存失效 → 只能等定时过期。多节点 + 强一致场景要么调小过期时间，要么绕开缓存（`Find` 走真查询）。
3. 分表实体在分表后 `Meta.Session.Count` 会变成 0 → 生成代码里的 `if (Meta.Count < 1000) return Meta.Cache.Find(...)` 必须注释掉，否则**恒走空缓存**查不到数据（见 §15）。

**阈值经验**：`Meta.Count < 1000` 走实体缓存优于数据库；1000~10000 逐次变差；>10000 不要用整表缓存。

---

## 四、脏数据（Update 只写被改的字段）

`Update()` 生成的 `set` 子句**只包含脏字段**，非脏字段不动——这是「多线程改同一行不同列不会互相覆盖」的基础。

字段赋值三种方式，行为**不同**：

| 写法 | 是否设脏数据 |
|---|---|
| `entity.Name = "x"` | 值变化时设 |
| `entity.SetItem("Name", "x")` | 同上（强类型 + 弱类型结合） |
| `entity["Name"] = "x"` | **永不设脏数据**（纯赋值） |

> ★ **高频事故**：用索引器 `entity["Field"] = v` 或 `CopyFrom`/`Copy` 之类的弱类型赋值后调 `Update()`，**生成的 SQL 里没有这个字段 → 静默不落库**。要落库必须用强类型属性或 `SetItem`。
>
> ★ 另一个方向的事故：`Update()` 前没有任何脏字段 → 生成空 set（或直接跳过），表现为「保存成功但没变」。

相等判定（决定「算不算脏」）：整数统一转 `Int64` 比较；日期只比到秒；字符串 `null` 与 `""` 相等；单/双精度比到 6 位小数；Decimal 比到 12 位。

API：`IsDirty("Name")` / `IsDirty(__.Name)`（推荐，不实例化集合，海量对象省内存）、`Dirtys["Name"]`（会实例化集合，慎用于百万级内存对象）、`Dirtys.Clear()` 清空。

---

## 五、增量累加（并发改同一行数值）

```csharp
static VisitStat() => Meta.Factory.AdditionalFields.Add(__.Times);
```

生成 `Update VisitStat Set Times=Times+123, ... Where ID=1`。实现原理：**查出对象时备份原值，更新时算差值**，因此业务代码照常 `stat.Times += 1`，无需事务/加锁。

- 支持整数与小数。
- ⚠️ 字段允许 NULL 且库里当前为 NULL 时，`x=x+123` 得不到预期结果 → 累加字段建表时给默认值 0 且非空。
- 与 `SaveAsync(ms)` 组合可把 N 次写合并成 1 次（见 §7）。

---

## 六、事务

```csharp
using var tran = Order.Meta.CreateTrans();   // 未 Commit 离开作用域 = 自动回滚
// ... 业务
tran.Commit();
```

调用链：`Entity.Meta.BeginTrans/CreateTrans → EntitySession → DAL.BeginTransaction(ReadCommitted) → DbConnection`。

| 事实 | 说明 |
|---|---|
| 事务开在**连接**上 | 同 `ConnName` 的所有实体共用一个 DAL，任选其一开事务即可（`UserX.Meta.Session.Dal == Role.Meta.Session.Dal == DAL.Create("Membership")`） |
| 跨库必须多开 | 不同 `ConnName` 需各自 `CreateTrans()`，用多个 `using` 嵌套，分别 Commit |
| 默认隔离级别 | `ReadCommitted`（并发优于 RepeatableRead）；金融场景显式 `BeginTransaction(IsolationLevel.RepeatableRead/Serializable)` |
| 自增不归还 | 事务回滚后已占用的自增值**不回退**，ID 出现断层属正常 |
| 读写分离 | 事务内的查询**强制走主库**（§14） |

在 WebApi 里：一个请求涉及 2 张以上表且必须同成败，一律 `CreateTrans`，不要依赖单条语句原子性。

---

## 七、实体队列 / 延迟保存（多线程高频写）

```csharp
entity.SaveAsync(5_000);   // 5 秒后延迟保存（进实体队列）
```

- 本质：`DeferredQueue`（并发字典 + 定时凑批），`EntityDeferredQueue` 提供 `Save/Insert/Update/Upsert/Delete` 行为。
- 默认参数：`Period=10s`、`MaxEntity=100000`（超则阻塞）、`BatchSize=5000`、`WaitForBusy=3s`、`TraceCount=1000`、`Async=true`。
- 统计类场景标准写法（Windows）：`GetOrAdd(key, k => FindByKey(k) ?? new X())` → 内存累加（`Interlocked.Increment`）→ `Commit(key)`，10 秒积攒一批批量落库，写入次数可降 2~3 个数量级。
- ⚠️ **Period 之内数据只在内存**，进程非法退出即丢。高价值数据不要走这条路；允许 <0.01% 误差的统计/埋点/物联网采集才用。

---

## 八、批量操作（慎用边界）

| 操作 | 写法 | 支持面 / 红线 |
|---|---|---|
| 批量 Insert | `list.Insert(true)`（true=事务保护） | MySQL/SQLite 多值 VALUES、Oracle 数组绑定、SqlServer SqlBatcher |
| 指定列 Insert | `list.BatchInsert(columns)` | 只插指定列，SQL 极短 |
| 批量 Update | `list.Update()` 逐行循环；`list.BatchUpdate(columns, updateColumns, addColumns)` | **只有 Oracle 是真批量**，其余库逐行 |
| Upsert | `list.Upsert()` | MySQL `on duplicate key update` / SQLite `On Conflict(唯一索引)` / Oracle / SqlServer 两种实现 |
| 批量 Delete | `list.Delete()` → `Delete From T Where ID In(...)` | 按主键 |

**红线**：

1. **批量插入拿不到自增 ID**（与逐行 `Insert()` 行为不同）。需要回填 ID 时逐行插，或改雪花 ID。
2. 每批 ≤ 1 万行（SQL 过长）；小表（几十/几百行）不要用批量，逐行更快更安全。
3. 只在百万级表上考虑批量。

---

## 九、查询（五参数是本质）

```csharp
IList<TEntity> FindAll(Expression where, PageParameter page = null, String selects = null)
IList<TEntity> FindAll(String where, String order, String selects, Int64 startRowIndex, Int64 maximumRows)  // 最底层
```

所有查询最终都是 `Select {selects} From {table} Where {where} Order By {order} Limit {start},{max}`（各库由 `PageSplit` 转换）。

| 方法 | 语义 | 坑 |
|---|---|---|
| `Find(exp)` | 满足条件**第一行**，无则 `null` | 必须保证条件能唯一定位，否则拿到哪条不确定 |
| `FindAll(exp, page, selects)` | 列表，无数据返回**空列表** | — |
| `FindAll()` | 全表，>1000 行慎用 | — |
| `FindAllWithCache()` | 从实体缓存取全量 | 表 >1000 行不要用 |
| `FindCount(exp)` | 计数 | 千万级慎用（`select count` 慢） |
| `FindMax/FindMin(field, exp)` | 数值极值 | **只支持数值字段**，传 DateTime 抛 `InvalidCastException`（被 catch 时静默拿默认值） |
| `FindByKey(id)` | 主键 | 内部带缓存，日志里看不到 where 属正常 |
| `FindSQL/FindSQLWithKey` | 只构造子查询 SQL，不执行 | 配 `_.Field.In(subSql)` 替代 Join |
| `LoadData(DbTable)` | 结果集映射实体 | 多余字段进 `Extends` |
| `Search(start, end, key, page)` | 内置高级查询 | 时间区间按 `Meta.Factory.MasterTime`（默认第一个索引首位时间字段，通常 UpdateTime）；key 对**所有字符串字段** `%key%` —— 大表上等于全表扫描，业务要自己封装 `Search` |

### 9.1 WhereExpression / Field 操作符全表

`Equals/==`、`!=`、`>`、`>=`、`<`、`<=`、`StartsWith`（`like 'x%'`，**可走索引**）、`EndsWith`、`Contains`（`%x%`，不走索引）、`In`（集合 / 字符串子查询 / `SelectBuilder`；单元素自动退化相等）、`NotIn`、`IsNull`、`NotIsNull`、`IsNullOrEmpty`、`NotIsNullOrEmpty`、`IsTrue`、`IsFalse`、`Between`（`>=start && <end`，两端都只有日期时结束自动 +1 天）、`Asc`、`Desc`、`GroupBy`、`As`、`Count`、`Sum`、`Min`、`Max`、`Avg`。

```csharp
var exp = new WhereExpression();
exp &= _.Enable == true;                       // &= 是 And
exp &= _.Name.Contains(key) | _.Code == key;   // | 是 Or
exp &= _.Id.Between(start, end, Meta.Factory.Snow);   // 雪花 ID 时间区间
```

> ★ **`Field != null` / `IsNull()` 写在查询表达式里恒假**（实测，见 `newlife-xcode` 与全局记忆）：表里有值也命中 0 行，且**不抛异常**，报告「成功但无数据」。空值判定只能在内存里做（`IsNullOrEmpty()`）。需要「字段为空」的查询用 `IsNullOrEmpty()` 或显式 `== ""`。

> ★ 参数化注意：`SelectBuilder.Parameters` 传参易丢；`dal.Query` 参数字典的键**不要带 `@`**。

### 9.2 PageParameter（分页 / 排序 / 总数 / 汇总）

| 属性 | 作用 |
|---|---|
| `PageIndex` / `PageSize` | 页号 / 页大小 |
| `Sort` / `Desc` | 排序字段（**必须是真实数据库列名**）/ 是否倒序 |
| `RetrieveTotalCount` | true 时先执行 `FindCount` → `TotalCount`、`PageCount`（**多一次查询**） |
| `RetrieveState` | true 时再执行一次聚合（数字字段 Sum）→ `State`（**最多 3 次查询**） |

大表分页的三个关键机制：

1. **命中索引才能分页**。单表 >1000 万，任何查询必须走索引；索引过滤后目标行数尽量 <1 万；大表索引 ≤2~3 个。
2. `RetrieveTotalCount=true` 且表 >100 万、查询**无 where** 时，`TotalCount` 直接取 `Meta.Count` 估算值（避免 `select count` 卡死）——所以「无条件的总数」可能是近似值。
3. **倒置分页**：>100 万行的表查后半段时反向查再倒序，避免深翻页越翻越慢。

---

## 十、统计（分组 + 聚合）

```csharp
var exp = new WhereExpression();
exp &= _.Enable == true;

return FindAll(
    exp.GroupBy(_.RoleID, _.DepartmentID),          // group by 多字段
    null,
    _.ID.Count() & _.Logins.Sum() & _.LastLogin.Max() & _.RoleID & _.DepartmentID);
```

生成：`Select Count(ID) as ID, Sum(Logins) as Logins, Max(LastLogin) as LastLogin, RoleID, DepartmentID From User Where Enable=1 Group By RoleID,DepartmentID`。

- 聚合结果**映射到同名字段**读：`list[0].Logins` 即 Sum 值；非实体字段用 `As("别名")` 后 `list[0]["别名"]`。
- 分组字段**不能放第一位**（运算符重载限制），放第二位起。
- 单字段分组也可写 `exp + _.RoleID.GroupBy()`。
- 需要 `case when` 类聚合（仅 Oracle `CaseSum`）→ 自己在项目里扩展 `FieldItem`。
- 返回值是「分组行」而非原表实体，`p.TotalCount` 语义会失真，报表接口请显式返回分组行数。

---

## 十一、反向工程（Migration）

| 档位 | 行为 | 用在哪 |
|---|---|---|
| `Off` | 不检查、不执行 | 生产（DBA 管表）、只读库 |
| `ReadOnly` | 异步对比，差异 DDL **只写日志** | 生产排错：看「本该改什么」 |
| `On`（默认） | 建表、加字段、建索引；**不改类型/长度、不删字段** | 开发/测试/首发上线 |
| `Full` | 额外可改类型长度、删字段/索引 | 仅开发初期，慎用（丢数据） |

- 原则：**开发用 SQLite 零脚本，生产靠 `On` 自动补字段**；10 余年经验表明默认 `On` 最合理。
- 正向工程：`dal.Tables`（`IDataTable/IDataColumn/IDataIndex`）读库结构，可导出为模型；反向高级用法 `DAL.SetTables(tables)`。
- 反向工程是「数万级分表」的前提：表不存在时自动建。
- ⚠️ 并发密集建库建表有失败概率，重试即可；**多节点同时首启**易撞 SQLite 锁（主 SKILL §14.8）。

---

## 十二、数据初始化与生命周期钩子

| 钩子 | 时机 | 用途 |
|---|---|---|
| `static Xxx()` | 首次访问实体任意成员前 | 累加字段、过滤器、从键缓存、分表策略、`Meta.Factory` 定制 |
| `InitData()` | **首次读写数据库之前**（异步执行，主线程最多阻塞 3s） | 空表灌默认数据（用 `Meta.Count==0` 判断）、清理脏数据/死菜单 |
| `Valid(Boolean isNew)` | Insert/Update 之前 | 校验（抛参数异常 → 魔方表单可定位字段）+ **补全/规范化字段** |
| `EntityModule` | Valid 之后、落库之前 | 审计字段自动填充（`CreateUser/CreateTime/CreateIP` 与 `UpdateXxx`） |
| `OnInsert/OnUpdate/OnDelete` | 落库动作 | 级联、操作日志、假删除（OnDelete 里改 Update） |

执行顺序：**`Insert() → Valid → EntityModule → OnInsert → 落库`**。重载 `Insert/Update/Delete` 可整体替换默认 SQL 行为。

> 魔方 `LogOnChange`/审计靠 `EntityModule` 与 `OnInsert/OnUpdate` 实现，不要另建审计中间件（见 `newlife-conventions`）。

---

## 十三、DAL 直连与「无实体」用法

```csharp
var dal = DAL.Create("Membership");              // 单例，按连接名

dal.Select(sql);            // DataSet
dal.Query(sql);             // DbTable（XCode 自有轻量结构，可转二进制/文件）
dal.SelectCount(sql);       // Int32
dal.Execute(sql);           // Int32 影响行数 / 存储过程
dal.InsertAndGetIdentity(sql);
dal.Query<T>(sql, new { id = 1 });              // 参数化映射
dal.Insert(new { A = 1 }, "TableName");
dal.Update(new { A = 1 }, new { Id = 1 }, "TableName");
dal.Delete("TableName", new { Id = 1 });
dal.Tables;                 // 库结构
dal.GetCreateTableSql(table);
DAL.AddConnStr("X", conn, null, "MySql");
```

- **跨库/异构查询不要写裸 SQL 方言**：优先 `SelectBuilder { Table, Where, OrderBy }`，切库不改代码。
- 多表 Join 只能走 DAL（`dal.Query(sql)` + `Entity.LoadData(db)`），但**分表分库实体禁止跨表 Join**。
- 无实体场景（只读第三方库、临时取数）完全可行，注意别把实体缓存/审计字段的便利一起丢了。

---

## 十四、读写分离（零代码，纯配置）

```jsonc
"ConnectionStrings": {
  "Membership":          "Server=主库...",
  "Membership.readonly": "Server=从库..."
}
```

规则（记住这张表就够）：

| 走主库 | 走从库 |
|---|---|
| Insert/Update/Delete | 非事务查询 |
| **事务内的所有查询** | 实体缓存、对象缓存 |
| 正向/反向工程 | 显式指定 `.readonly` 连接 |
| 显式指定主连接 | |

⚠️ 从库同步延迟 → 「刚写完立刻查不到」。写后读场景（下单后跳详情页）必须走主库或做延迟容忍设计。

---

## 十五、分表分库（IoT/日志必用，红线最多）

### 15.1 全自动（推荐）

```csharp
static DeviceData()
{
    Meta.ShardPolicy = new TimeShardPolicy(nameof(Id), Meta.Factory)
    {
        ConnPolicy  = "{0}",              // 分库：{0}=原连接名
        TablePolicy = "{0}_{1:yyyyMMdd}",  // 分表：{1}=时间
        Step        = TimeSpan.FromDays(1),
    };
}
```

- 分表依据优先用 **雪花 ID**（含毫秒时间）或 `CreateTime`；`Field = _.ID`。
- 添删改查全程无感：从 ID 解析时间 → 算表名。**批量查询必须带时间区间且用 `WhereExpression`，否则直接抛异常**（无法确定查哪些表）。
- 标准写法：`exp &= _.Id.Between(start, end, Meta.Factory.Snow);`
- 半自动：`Meta.AutoShard(end, start, () => FindAll(exp, page))`（时间**倒序**传，从近到远查，命中即停）。
- 手工：`using var split = Meta.CreateShard(start);` 或 `Meta.CreateSplit(connName, tableName)` / `ProcessWithSplit(conn, table, func)`，退出作用域自动还原（勿手写 `Meta.ConnName = ...` 后忘了置空）。

### 15.2 红线

1. **分表就不能 Join / Union**，不支持跨表关联查询；也不建议视图 union。
2. 自动分表用主键时**禁用自增**：`<Column Name="ID" DataType="Int64" PrimaryKey="True" />`（雪花）。
3. 分表后 `Meta.Session.Count == 0` → 生成代码中 `if (Meta.Count < 1000) Meta.Cache.Find(...)` 必须注释，并重写用到的 `FindAll/Find`。
4. 最常见事故：**忘了设置表名/连接名 → 在默认表上查，永远查不到**（或数据写进主表）。
5. 命名规律化（`{0}_{1:yyyyMMdd}`、`HDB_{0:yyMM}`），连接名必须唯一；给 `DAL.AddConnStr` 时 `provider` 别写错。

---

## 十六、性能与容量（百亿级经验谈）

| 结论 | 说明 |
|---|---|
| 单表 >1000 万，**任何查询必须走索引** | 否则数据库直接崩；索引过滤后目标行数 <1 万 |
| 大表索引 ≤2~3 个 | 主要使用方式各建一个 |
| 能存 ID 就别存 Name | 名称展示走扩展属性 + 缓存 |
| 大表少 Join，宁可多次单表查 | 单表小查询有多级缓存加持，常比 Join 快 |
| 先查出来再在内存算 | 数据库是瓶颈，应用服务器往往过剩 |
| `select *` 优先 | 只读列优化在 <100qps 场景无意义 |
| 时间序列表按时间戳轮数据 | 每批 5000~20000 行，依次推进时间区间（ETL 标准姿势） |

实测参考：SQLite 单表 4 亿行、1C1G 阿里云，查第 1000 页 16ms（索引 + `Meta.Count` 估算 + 倒置分页）。

---

## 十七、序列化 / 导入导出 / 备份同步

| 能力 | API | 说明 |
|---|---|---|
| JSON | `obj.ToJson(缩进, 写空值, 驼峰)`、`json.ToJsonEntity<T>()` | 全局扩展方法；WebApi 返回实体时框架另有 STJ 配置（主 SKILL §14.2） |
| XML | `ToXml()` / `ToXmlEntity()` | 老旧接口 |
| 二进制 | `IAccessor` + `Binary`；重载 `OnWrite` | 39 字节级，NewLife.Redis 默认走它，不是 JSON |
| 列表落盘 | `SaveFile` / `LoadFile` / `Write` / `Read` | 本地缓存基础数据（几十台节点同时启动防打爆库） |
| CSV | `CsvFile`（**流式**，百万级不爆内存） | 魔方 Excel/Csv/Json/Xml 导出底层都用它 |
| 备份/恢复/同步 | `DbPackage`：`Backup/BackupAll/Restore/RestoreAll/Sync/SyncAll` | 备份文件是**数据库无关中性二进制**（含表结构），可跨库恢复；Actor 双线并行；`IgnoreError=true` 默认容忍单表失败 |

---

## 十八、驱动与已知缺陷

| 项 | 结论 |
|---|---|
| MySQL 字段 `tinyint(1)` | ADO.NET 驱动按 **Boolean** 读取 → 值 >1 全变 1。**建模时用 `tinyint(4)`/`Int32`**，否则 RoleID=4 读出来是 1 |
| 推荐驱动 | `NewLife.MySql`（MIT、零第三方依赖、真异步、内置管道化批量）：`PackageReference Include="NewLife.MySql"`，XCode 通过 `MySqlClientFactory` 自动注册；连接串 `Pipeline=true` 可把万级批量提速 3~10× |
| Oracle 批量 | 数组绑定 + `ArrayBindCount`，`BindByName=true` |
| SQLite 并发 | 同页 3+ 并发读会死锁；连接串必须 `Journal Mode=Wal;Busy Timeout=30000`（**注意 `BusyTimeout=` 无空格写法会被 System.Data.SQLite 静默忽略**，§全局记忆） |

---

## 十九、WebApi 落库行为速查（把手册结论映射到接口）

| 接口动作 | XCode 行为 | 注意 |
|---|---|---|
| `POST` 新增 | `Insert()` 写**全部字段**（未赋值给默认值/自增除外） | 空对象插入会写入 0/""，不是 NULL |
| `PUT` 修改 | 绑定整实体 → `Update()` 只写**脏字段** | 但模型绑定会把未传字段置为默认值 → 默认值 ≠ 原值也算脏 → **等于整行覆盖**（主 SKILL §十二 4 的事故根因） |
| `PUT` 局部更新 | 按 `id` 先 `FindByKey` 再改字段 | 想真做 PATCH 语义必须「先查后改」，不能直接 `Update` 绑定对象 |
| `DELETE` | `Delete()` 只按主键 | 级联删除写 `OnDelete` |
| 列表 | `FindAll(exp, page)` | `RetrieveTotalCount` 决定有无总数；大表无条件时总数为估算 |
| 导出 | `ExportFile?format=csv` → CsvFile 流式 | WebApi 版 `excel` 实际输出 CSV |
| 分布式锁/幂等 | 无内置 | 用 `AdditionalFields` 累加或唯一索引 + Upsert 兜底 |

---

## 二十、红线清单（本项目实测踩过的）

1. `entity["Field"] = v` 后 `Update()` → **不落库**（无脏数据）；用强类型属性或 `SetItem`。
2. `FindMax/FindMin` 传 DateTime → `InvalidCastException`；按主键倒序取一条代替。
3. 查询表达式里 `Field != null` / `IsNull()` → **恒假不报错**，结果空。
4. `list.Insert(true)` 批量插入 → **拿不到自增 ID**。
5. 累加字段允许 NULL 且库值为 NULL → 累加失效。
6. 分表实体忘设 `Meta.TableName/ConnName` → 查主表永远空；分表后 `Meta.Session.Count==0` 使 `Meta.Count<1000` 缓存分支失效。
7. 实体缓存/对象缓存不感知 DAL 直写与其它节点写 → 出现「刚改的数据查不到/旧数据」先怀疑缓存，再怀疑库。
8. 事务回滚后自增 ID 断层属正常，不要当数据丢失。
9. 数据层缓存任何写操作**清空整个 DAL 缓存**（不再按表精细失效），高写库上开 DataCache 会几乎无命中。
10. `Meta.Count` 在 >100 万行时是估算值，不能当精确业务数字用。
