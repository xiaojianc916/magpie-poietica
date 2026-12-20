# @poietica/agent-poietica-dev

[Poietica](https://github.com/xiaojianc916/poietica) **源码开发版**（`bun run dev` / `nsh run apps/desktop`）的 magpie Agent 插件。

nsh 的 `nsh.json` `dataDir` 只作用于打包版；开发宿主忽略它，按 app id 使用默认数据根：

- 开发版：`%APPDATA%\com.poietica.Poietica`
- 打包版：`%APPDATA%\Poietica`（由仓库根目录的 `@magpie-community/agent-poietica` 负责）

本包与根插件的模型映射、价格换算、思考档位和恢复逻辑一致，只是把 `models.yml`、`config.yml` 指向开发版数据根，Agent 页显示为 **Poietica Dev**。

## 安装

```sh
magpie plugin add ./dev
```

打包版与开发版数据根并存时，Agent 页会出现两行（`Poietica` 对应打包版，`Poietica Dev` 对应 `bun run dev`）。

## 许可

MIT
