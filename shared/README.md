# shared/ —— 两个 Vue 前端技能的共享层

`cube-webapi-tdesign`（TDesign Vue Next）与 `cube-webapi-element`（Element Plus）都是「魔方 WebApi 元数据 → Vue 前端」的生成技能。字段契约、取值语义、单元格形态判定这些内容**与 UI 库无关**，此前在两仓各写一遍，改一处要记得改另一处。

这里放它们的单一维护源。

## 为什么是「注入」而不是「引用」

最自然的做法是把通用内容抽成 `shared/xxx.md`，技能文档里写一行链接指过去。**这条路在本仓走不通**：

技能是独立安装单元，通过 junction 挂载：

```
~/.workbuddy/skills/cube-webapi-tdesign  ->  <repo>/cube-webapi-tdesign
~/.workbuddy/skills/cube-webapi-element  ->  <repo>/cube-webapi-element
```

装上之后，`cube-webapi-tdesign/references/metadata-contract.md` 里的 `../shared/formatvalue.md` 会解析到
`~/.workbuddy/skills/shared/formatvalue.md` —— **那里不存在**。技能就断链了。

所以共享内容必须**物理落进**技能文件。`shared/` 只是维护源，构建时把内容注入到技能文档的标记块里。
好处是：技能单独拷走仍然自洽；改 `shared/` 一处，两个技能同步更新。

## 目录

```
shared/
├── blocks/                  # 共享块（每个文件一整块，首尾带 SHARED 标记）
│   ├── formatvalue.md       # ViewHelper.FormatValue 的语义字典
│   ├── meta-contract.md     # itemType 白名单 + ToDictionary 展开 + 必填相关框架事实
│   ├── mapfield-redline.md  # mapField 与 dataSource 的分工红线
│   └── cellview.md          # CellKind / CellView / resolveCell 十步判定（最核心）
├── scripts/
│   └── inject-shared.mjs    # 注入器
├── inject-map.json          # 块 → 目标文件映射 + 各仓变量
└── README.md
```

## 怎么改

**改共享内容**：编辑 `shared/blocks/*.md`，然后

```bash
node shared/scripts/inject-shared.mjs --write
```

**不要**直接编辑技能文档里 `<!-- SHARED:xxx -->` 与 `<!-- /SHARED:xxx -->` 之间的内容——下次注入会覆盖。
块内第二行有一句提示，是给未来的人看的。

**改某个技能专属的内容**：改技能文档中标记块**之外**的部分即可。目录里那句「两仓在此有意分叉」的地方不要合并。

## 两种变量

块内可写 `{{NAME}}` 占位，由 `inject-map.json` 按目标取值。这是「同一段算法、不同渲染宿主」的表达方式，例如：

| 变量 | tdesign | element |
|---|---|---|
| `RENDER_LIST` | `buildColumns` 的 `col.cell` → `renderCellView(h, cell, f)` | `ListPage.vue` → `cellOf(f, v)` |
| `EMPTY_MARK` | `-` | `—` |
| `CHECK_ALL` | `vue-tsc` → `vite build` → `check-all.mjs` | `npm run build` → `check-project.mjs` |
| `H_DATE` | `### 10.4` | `### 8.5` |
| `SEC_DATE` | `§10.4` | `§8.5` |

注意有两组「同义不同形」的章节号变量：带 `H_` 前缀的是**标题行**（`### 10.4 日期：…`），不带的是**正文里的引用**（`见 §10.4`）。
两者必须同时给，只给一个会出现「标题有编号、正文引用却指不到」或反之。

规则是**恰好覆盖**：

- 块里用了、map 里没声明 → 渲染时 `process.exit(1)`，报出是哪个块、哪个目标（防拼错变量名后静默留占位符）
- map 里声明了、块里没用 → 告警（防映射表腐化）

改动变量只需编辑 `inject-map.json`，不用碰脚本。

## 三档运行模式

```bash
node shared/scripts/inject-shared.mjs           # 只校验不写盘（默认）
node shared/scripts/inject-shared.mjs --write   # 渲染并写盘
node shared/scripts/inject-shared.mjs --check   # 与默认相同，但发现漂移时退出码 1
```

默认模式就是校验模式，CI 直接跑它。注意：`--check` 与默认行为目前一致，区别只在语义表达上——写 `--check` 让人一眼看出意图是「给流水线判退出码」。

## 已知约束

**章节编号必须保留。** 注入只替换块体，不替换章节标题行——因为两仓正文里有大量 `§4.5` / `§10.4` / `§8.5` 之类的交叉引用，块被合并或重新编号就会断链。所以 `## 4.5` 这行留在标记块**外面**，由各仓自己维护编号。

**块内的小节标题也要编号，且编号归各仓所有。** 第二层标题（`### 10.4 日期：…`）原本在块内，抽到共享层后编号会丢。
解法是把标题前缀做成变量 `{{H_DATE}}`，值就是 `### 10.4` 整串。这样块体共用、编号各管各的。
这一步曾漏做，导致 tdesign 的 12 处 `§10.x` 引用和 element 的 8 处 `§8.x` 引用全部指向不存在的小节——
**注入完必须跑一遍引用落点检查**，只看「块注入成功」不够。

**换行风格按目标文件走。** 仓库内 CRLF/LF 混存，注入器读目标文件判断风格，渲染结果先归一到该风格再插入。否则写盘时统一转换会让「读回比较」永远不等，脚本失去幂等性（这个 bug 已踩过一次）。

**必填判定不在共享层。** `required` / `nullable` 的框架行为是通用的，但「`nullable` 未下发算可空还是必填」这一兜底方向，两仓代码是**有意分叉**的：

| | 判据 | 「`nullable` 未下发」 |
|---|---|---|
| tdesign | `f.nullable !== false` | 不必填（缺省宽松，依据「恒下发」实证） |
| element | `f.nullable !== true` | 必填（依据 Cube 6.15 省略键实测） |

共享块只写**框架层事实**（`required` 恒 `false`、布尔键不省略），判据与兜底方向留给各仓的「必填 / 只读 / 主键」一节，并在两处互相标注「此为有意分叉，不要合并」。强行统一等于改 element 的行为——那是语义变更，不是文档整理。

## 接入流水线

`cube-webapi-tdesign/references/scripts/check-all.mjs` 已追加一道 `inject-shared` 闸门（`abs: true`，指向本目录的脚本），把漂移变成可判的退出码。跑 `node references/scripts/check-all.mjs` 时它会在 8 道闸门里一起出现：

```
PASS  inject-shared          exit=0 判据命中
```

闸门判据是「全部与 shared/blocks 一致」这一行；漂移时它会 FAIL 并原样回吐差异文件名。

element 仓的 `scripts/check-project.mjs` 职责是「校验已生成工程」，不校验技能自身，故未接入。
在 element 仓改完文档后，请手动跑一次 `node shared/scripts/inject-shared.mjs`。
