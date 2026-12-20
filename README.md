# @magpie-community/agent-poietica

[Poietica](https://github.com/xiaojianc916/poietica) 作为 [magpie](https://usemagpie.ai) 的 Agent 插件：
在 magpie 的 **Agent / 本机** 页面给 Poietica 选一个 magpie 的模型，magpie 把网关地址、本 Agent 专属
密钥和模型目录写入 Poietica 内置 omp 的配置；在 Poietica 里即可直接使用 magpie 聚合的供应商模型。

## 功能

- 在 magpie 的 Agent 页新增一行（图标、检测、模型选择、断开恢复）。
- 选中 magpie 模型后写入：
  - `omp/agent/models.yml`：新增 `providers.magpie`，指向 magpie 网关，使用本 Agent 专属密钥
    `magpie-poietica`，模型目录与 magpie 当前模型保持一致。
  - `omp/agent/config.yml`：把 `modelRoles.default` 设为 `magpie/<provider>/<model>`。
- 模型映射对齐 magpie 内置 omp 适配（`internal/agent/omp.go`）：
  - `native_endpoints` 含 `/v1/messages` 时按 Anthropic Messages 直连，含 `/v1/responses` 时按 Responses，
    其余按 Chat Completions；
  - Claude 4.6 及以上使用 `anthropic-adaptive` 思考模式，其余 Anthropic 模型使用 `budget`；
  - 推理档位按 omp 的顺序保存；`maxTokens` 不超过上下文窗口；价格换算为 omp 的每百万 token `cost`；
  - 请求带 `x-session-affinity` 会话头，并按 `magpie-poietica` 计入用量。
- 接入 magpie 资源库（`library`），写入位置与 omp 一致：
  - 指令：`omp/agent/AGENTS.md`
  - MCP：`omp/agent/mcp.json`（`mcpFormat: "omp"`）
  - 技能：`omp/agent/skills/`
- magpie 的模型目录变化时自动同步 `models.yml`（`Sync`）。
- 选择 Poietica 自己的模型或断开连接时，magpie 把两个文件中它改过的键恢复原值。

## 安装

### 打包版 Poietica（数据根 `%APPDATA%\Poietica`）

```sh
magpie plugin add D:\magpie-poietica
# 或推送后按 magpie 的 git spec：
magpie plugin add github:xiaojianc916/magpie-poietica#main
```

Agent 页显示为 **Poietica**，网关密钥为 `magpie-poietica`。

### 源码开发版（`bun run dev`，数据根 `%APPDATA%\com.poietica.Poietica`）

nsh 的 `nsh.json` `dataDir` 只作用于打包版；开发宿主按 app id 使用默认数据根。源码运行时安装 `dev/` 子包：

```sh
magpie plugin add D:\magpie-poietica\dev
```

Agent 页显示为 **Poietica Dev**，网关密钥为 `magpie-poietica-dev`。两套数据根并存时两行都会出现，
各自只改自己数据根下的文件。详见 [dev/README.md](dev/README.md)。

## 生效方式

- 模型切换：`D:\xiaojianc\poietica` 已加入外部文件热重载，运行中的 Poietica 约 1 秒内重读
  `models.yml`、`config.yml` 并刷新模型列表、供应商与默认模型；未包含该热重载的旧版 Poietica
  需要在切换后重启。
- 资源库（`AGENTS.md`、`mcp.json`、`skills/`）：新开会话时由 omp 读取，修改后重启 Poietica 最稳妥。
- 如果之后在 Poietica 里手动改了默认模型，magpie 会把这一行标记为漂移，重新选择即恢复接线。
- 若在 Poietica 模型页取消勾选过某些模型（`enabledModels` 非空），新出现的 magpie 模型默认不在
  聊天模型选择器里，需要在模型页勾选启用；默认角色本身不受影响。

## 开发与测试

```sh
bun test           # 单元测试：模型映射、价格、边界、打包/开发双入口一致性
bun run test:e2e   # 隔离沙箱端到端：需要 PATH 上的 magpie 或设置 MAGPIE_BIN
```

`test:e2e` 使用临时 `HOME` / `APPDATA` / `XDG_*` 与独立的 `MAGPIE_ADDR`，不改动本机 magpie 或
Poietica 的数据；校验安装、接线、原生 API 选择、`sync` 同步新模型、资源库写入，以及断开后
`models.yml` / `config.yml` 逐字节恢复。

## 兼容性

- 在 Windows 11、magpie 0.1.6875、Poietica 0.6.1（随包 omp 19.1.1）上验证。
- 插件为单文件 moejs 模块，不依赖 Node API。

## 许可

MIT
