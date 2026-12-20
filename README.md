# @magpie-community/agent-poietica

[Poietica](https://github.com/xiaojianc916/poietica) 作为 [magpie](https://usemagpie.ai) 的 Agent 插件：
在 magpie 的 **Agent / 本机** 页面给 Poietica 选一个 magpie 的模型，magpie 把网关地址、本 Agent 专属
密钥和模型目录写入 Poietica 内置 omp 的配置；在 Poietica 里即可直接使用 magpie 聚合的供应商模型。

## 功能

- 在 magpie 的 Agent 页新增一行（图标、检测、模型选择、断开恢复）。
- 选中 magpie 模型后写入：
  - `%APPDATA%\Poietica\omp\agent\models.yml`：新增 `providers.magpie`，指向 magpie 网关，
    使用本 Agent 专属密钥 `magpie-poietica`，模型目录与 magpie 当前模型保持一致。
  - `%APPDATA%\Poietica\omp\agent\config.yml`：把 `modelRoles.default` 设为
    `magpie/<provider>/<model>`。
- magpie 的模型目录变化时自动同步 `models.yml`（`Sync`）。
- 选择 Poietica 自己的模型或断开连接时，magpie 把两个文件中它改过的键恢复原值。
- 模型映射对齐 magpie 内置 omp 适配（`internal/agent/omp.go`）：
  - `native_endpoints` 含 `/v1/messages` 时按 Anthropic Messages 直连，含 `/v1/responses` 时按 Responses，
    其余按 Chat Completions；
  - 4.6 及以上的 Claude 使用 `anthropic-adaptive` 思考模式，其余 Anthropic 模型使用 `budget`；
  - 推理档位按 omp 的顺序保存，附带每百万 token 的价格换算，供 Poietica 统计费用。

## 安装

在 magpie 中从本地目录安装：

```sh
magpie plugin add .        # 打包版 Poietica：%APPDATA%\Poietica
magpie plugin add ./dev    # 源码开发版（bun run dev）：%APPDATA%\com.poietica.Poietica
```

或在 **设置 → 插件 → 已安装** 里添加目录路径。安装后打开 **Agent / 本机**，找到 **Poietica**
（或 **Poietica Dev**）一行，在模型下拉框里选择 magpie 的模型。

nsh 的 `nsh.json` `dataDir` 只作用于打包版；`bun run dev` 的 nsh 开发宿主按 app id 使用
`%APPDATA%\com.poietica.Poietica`，所以源码运行时安装 `./dev` 子包（见 [dev/README.md](dev/README.md)）。

## 注意

- 未改动过的 Poietica 在启动时读取 `models.yml` 与 `config.yml`；切换模型后重启 Poietica 生效。
  `D:\xiaojianc\poietica` 已加入外部文件热重载：运行中的 Poietica 会在约 1 秒内重读
  `models.yml`、`config.yml` 并刷新模型列表、供应商和默认模型，无需重启。
- 根插件只修改 `%APPDATA%\Poietica`（打包版数据根）；`dev/` 子包只修改
  `%APPDATA%\com.poietica.Poietica`（源码运行数据根）。
- 如果之后在 Poietica 里手动改了默认模型，magpie 会把这一行标记为漂移，重新选择即恢复接线。

## 开发与测试

```sh
bun test
```

隔离环境端到端测试（临时 HOME / APPDATA，不影响本机 magpie 配置）：

```sh
magpie plugin add .
magpie poietica
magpie poietica model magpie/<provider>/<model>
magpie poietica disconnect
```

## 许可

MIT
