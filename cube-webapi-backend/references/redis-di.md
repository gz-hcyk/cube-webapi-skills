# Redis / 缓存依赖注入（NewLife.Redis 官方最佳实践）

> 权威来源：<https://newlifex.com/core/redis>（大石头，2024-10-18）。本文件把「依赖注入」章与「骨灰级操作」中与业务工程相关的结论固化为可套用规范。
> 一句话结论：**引入 `NewLife.Redis.Extensions`，`AddRedisCacheProvider()` 一次注册，业务只解析 `ICacheProvider` / `ICache`；禁止在业务代码里 `new FullRedis`。**

## 1. 为什么必须走 DI（而不是 new）

| 事实（原文） | 工程含义 |
|---|---|
| 「强烈建议 Redis/FullRedis 对象保持**单例**，内部有连接池，能很好支持多线程操作」 | 每次 `new FullRedis` = 每次新建连接池；高并发下连接爆炸、握手开销吃掉 200~600us 的低延迟优势 |
| 连接串/密码/库号不应写死在代码里 | 配置外置到 `appsettings.json`，多环境（开发/生产/多机房）只换配置 |
| X 组件缓存以 `ICache` + `ICacheProvider` 为统一抽象（MemoryCache / Redis / DbCache 可替换） | 业务依赖接口而非具体实现：单机测试用 MemoryCache、生产换 Redis 不改业务代码 |
| `ICacheProvider` 同时管缓存与队列（`RedisCache` / `RedisQueue` 两条连接串） | 缓存与队列**分库**（原文示例 db3 / db5），避免队列积压挤占缓存内存与淘汰 |

## 2. 注册（Program.cs）

```bash
dotnet add package NewLife.Redis.Extensions
```

```json
// appsettings.json —— 键名固定 RedisCache / RedisQueue（顶层），AddRedisCacheProvider 按名读取
{
  "RedisCache": "server=127.0.0.1:6379;password=***;db=3;timeout=3000",
  "RedisQueue": "server=127.0.0.1:6379;password=***;db=5;timeout=3000"
}
```

```csharp
// Program.cs —— 与 AddCube 无依赖顺序要求，建议紧随 AddControllers 之后统一注册基础设施
builder.Services.AddRedisCacheProvider();
```

其他官方重载（按需，不推荐作为默认）：

```csharp
services.AddRedis("server=127.0.0.1:6379;password=***;db=3");          // 直接给连接串
services.AddRedis("cache", "server=...;db=3", timeout: 5000);          // 命名实例
services.AddRedis("127.0.0.1", "pass", 3);                             // 地址/密码/库
services.AddRedis(new FullRedis("127.0.0.1:6379", "pass", 3));         // 已有实例
services.AddRedis(o => { o.Server = "..."; });                         // RedisOptions
```

> ⚠️ 配置读取：NewLife 的 `JsonConfigProvider` **直读 `appsettings.json`**，`RedisCache__X` 这类环境变量覆盖**不生效**（见全局铁律 12）。容器化部署改配置就改文件或挂载配置中心（星尘 `HttpConfigProvider`），不要指望环境变量。

## 3. 消费（控制器 / 服务）

```csharp
public class DeviceService
{
    private readonly ICacheProvider _provider;
    public DeviceService(ICacheProvider provider) => _provider = provider;

    public void Demo()
    {
        // ① 缓存：ICache 接口（与 MemoryCache 同签名，可随时替换实现）
        ICache cache = _provider.Cache;
        cache.Set("dev:1001", device, 3600);
        var dev = cache.Get<Device>("dev:1001");

        // ② 队列：走 provider 的队列通道（RedisQueue 独立库）
        var queue = _provider.GetQueue<String>("dev:cmd");
        queue.Add("reboot");

        // ③ 需要 Redis 专有能力（集合/锁/管道）时再向下转型，且只在确实需要时
        if (_provider.Cache is FullRedis rds)
        {
            using var lk = rds.AcquireLock("lock:dev:1001", 3000);
            // 临界区
        }
    }
}
```

选型顺序（从上到下，能用上层就不用下层）：

| 场景 | 用谁 | 理由 |
|---|---|---|
| 普通 KV 缓存 | `ICacheProvider.Cache`（`ICache`） | 实现可替换（内存/Redis/DbCache），业务零耦合 |
| 队列 / 列表 / 哈希 / Set | `ICacheProvider.GetQueue/GetList/GetDictionary/GetSet` | FullRedis 扩展结构；MemoryCache 同接口支持 |
| 分布式锁、管道、原子计数 | 转型 `FullRedis`（`is FullRedis`） | 这些是 Redis 专有语义，无抽象层 |
| 大数据量二进制 | `FullRedis` + 自定义 `Encoder` | 默认 JSON；1.4k 包原则见 §6 |

**注入到 Controller 时不要直接注入 `FullRedis` 当缓存用**——那等于把业务钉死在 Redis 上，且绕过了 `ICacheProvider` 的双库隔离设计。

## 4. 生命周期与线程安全

- `FullRedis` / `Redis` / `ICacheProvider`：**单例**。内部连接池 + 线程安全，多线程直接共用，**不需要**自己加锁或做对象池。
- 官方 AddRedis 系列默认按单例注册；若自行 `services.AddSingleton<FullRedis>(...)` 同样成立。
- 禁止：`new FullRedis(...)` 写在 Controller/Service 方法体内；`using var rds = new FullRedis()` 每请求创建。
- 例外：控制台工具、一次性脚本、Bench 压测——此时也只需一个实例贯穿全程。

## 5. 连接字符串可用属性

```
server=127.0.0.1:6379,127.0.0.1:7000;password=***;db=9;timeout=5000;MaxMessageSize=1024000;Expire=3600
```

| 属性 | 默认 | 说明 |
|---|---|---|
| `server` | — | 可逗号分隔多地址：**主备故障转移**（第一地址不可达自动切下一地址）；Redis Cluster 填任一节点自动发现槽位 |
| `db` | 0 | 库号；缓存/队列分库 |
| `timeout` | 3000ms | TCP 层超时。内网小值利于快速切备；有慢操作时勿设过小，避免误判失败 |
| `Retry` | 3 | 网络抖动自动重发；公有云环境特别有效 |
| `MaxMessageSize` | 1MB | 超限命令报错；大 value 场景调大或改二进制序列化 |
| `Expire` | — | 默认过期秒数 |
| `Encoder` | JSON | 对象存储格式；可换二进制/自定义序列化 |

哨兵场景：**哨兵地址放前面、真实节点地址放后面**，组件靠「连不上就切下一个」实现故障转移（原生不支持哨兵协议）。

## 6. 使用要点（按价值排序）

1. **批量 > 循环**：`GetAll` / `SetAll` 相比逐个 Get/Set 常有 10 倍以上吞吐差；列表页/权限位这类 N 项读取先想批量。
2. **包大小控制在 ~1.4KB**：单次网络包过大会显著抬高延迟；大对象拆分或压缩。
3. **幂等用 `Add`（SETNX）**：key 不存在才写入，天然去重；不要「先 ContainsKey 再 Set」（非原子）。
4. **原子计数用 `Increment`/`Decrement`**：勿读-改-写。
5. **锁必须 `using`**：`using var lk = rds.AcquireLock(key, msTimeout);` 离开作用域自动释放；锁有保护期，业务执行时间必须小于保护期，否则他人可抢。
6. **管道**：`AutoPipeline > 0` 时批量写走管道，**取返回值前先 `StopPipeline(true)` 刷出**（原文示例：`Remove` 的返回值在管道里，需 flush 后才拿得到）。
7. **序列化**：默认 JSON，方便排查；轨迹/大对象场景换二进制 Encoder（362G 存百亿条的实践）。

## 7. 常见坑

| 症状 | 根因 | 修复 |
|---|---|---|
| 高并发下连接数暴涨 / 偶发超时 | 每请求 `new FullRedis`，连接池重复创建 | 改 DI 单例（§2/§4） |
| 改了 `appsettings.json` 的 Redis 地址不生效 | 环境变量覆盖无效（JsonConfigProvider 直读文件） | 改文件/挂载配置；或接配置中心 |
| 队列消息大量堆积后缓存命中骤降 | 缓存与队列同库，队列挤占内存触发 LRU | `RedisCache` / `RedisQueue` 分库 |
| `Remove`/`Increment` 返回 0 或旧值 | AutoPipeline 未刷出 | `StopPipeline(true)` 后再取结果 |
| 锁「提前失效」被他人抢 | 业务耗时 > 锁保护期（msTimeout） | 保护期覆盖最长业务耗时；必要时分段续期 |
| 生产 Redis 抖动导致请求批量失败 | `timeout` 过小 + `Retry` 默认 3 次不够 | 按内网 RTT 调整 timeout；依赖 Retry 抗抖动 |
| 拿 `ICache` 却调不到列表/队列 API | `ICache` 只有基础 KV；集合在 FullRedis 扩展 | 用 `ICacheProvider` 的集合方法，或转型 FullRedis |
| 单机开发没有 Redis 就起不来 | 强依赖 Redis 实现 | 业务只依赖 `ICache`，开发环境注册 `MemoryCache` 实现 |

## 8. 与 Cube 的集成位置

- 注册放 `Program.cs` 基础设施区（`AddControllers()` / `AddCube()` 附近），**不要**写在某个 Controller 的构造函数里。
- 实体缓存仍由 XCode 自身管理（`Entity` 静态缓存 + `Meta.Cache`），**不要**把实体列表再手工灌一层 Redis——两套缓存会打架；Redis 用于**跨进程/多实例**共享的会话、配置、幂等键、分布式锁、队列。
- 权限/会话类数据若放 Redis，key 前缀带租户与用户维度（如 `cube:{tenant}:perm:{userId}`），便于失效与排查。

## 9. 验收探针（启动后 30 秒完成）

```csharp
// 开发期一次性冒烟：注册正确、双库可达、读写闭环
var sp = app.Services;
var p = sp.GetRequiredService<ICacheProvider>();
p.Cache.Set("cube:probe", DateTime.Now, 60);
var ok = p.Cache.Get<DateTime>("cube:probe") != default;
app.Logger.LogInformation("Redis DI probe: {Result}", ok ? "OK" : "FAIL");
```

启动日志出现 `SELECT 3` / `SELECT 5`（原文示例形态）即说明两条连接串分别命中缓存库与队列库。
