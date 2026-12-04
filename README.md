# dsh-workspace-file-export

![](example.png)

DeepSeek-Harness 插件，提供文件导出（下载到本地）功能。

在文档预览头部添加「Download」操作，通过与预览相同的 `workspaceFiles` 会话读取链路下载文件。

## 为何不使用名称 dsh-workspace-download

因 npm 禁止上传含 download 的包名，因此使用 dsh-workspace-file-export 。

## 功能

- 侧边栏打开工作区文件预览时，标题栏 actions 区出现 **Download**
- 下载调用 `workspaceFiles.readBytes(sessionId, absolutePath, ...)`，使用与文档预览相同的 session scope、文件系统和读取权限
- 不再以 `workspaceRegistry` 作为下载边界：**预览能够读取的工作区外绝对路径文件，也可以下载**
- 按 byte range 分片读取，默认每片 2 MiB；若部署配置的 `maxBytes` 更小，会自动降低分片大小
- 文件名取 Host 返回的 `absolutePath` basename，支持中文等 Unicode 文件名
- 下载期间显示状态，失败时可重试；组件卸载会中止读取

## 安装

```sh
git clone https://github.com/honghe/dsh-workspace-file-export.git
cd dsh-workspace-file-export
dsh plugin --profile web add ./
```

也可以直接从 GitHub 安装（仓库里已提交构建好的 `client.js`，安装时无需构建）：

```sh
dsh plugin --profile web add github:honghe/dsh-workspace-file-export
```

也可以从 npm 安装（包名是 `dsh-workspace-file-export`，GitHub 仓库名仍为 `dsh-workspace-file-export`）：

```sh
dsh plugin --profile web add dsh-workspace-file-export
```

也可以在 GUI 里安装：侧边栏 → **插件** → **添加插件** → **安装第三方插件** → 填本目录绝对路径 → 安装并启用。

首次安装 bundle 后需重启一次 `dsh web` 生效（之后对配置/开关的修改走热加载）。

## 使用

1. 在侧边栏打开任意文件（右侧文档预览）
2. 点击预览头部的 **Download**
3. 浏览器取得全部分片后开始保存

## 下载行为与限制

- 本插件不再提供 `GET /api/workspace-download`；旧 HTTP 接口已移除。
- 是否允许读取由 dsh 的 `workspaceFiles` / 文件系统策略决定。`read/stat` 不做 workspace 目录包含检查，因此工作区外文件并非一律拒绝；目录、末端符号链接、不可读文件等仍按预览相同的规则失败。
- 浏览器需要先收集完整文件内容再生成 Blob，因此大文件会占用较多内存，也不支持断点续传。
- 该实现依赖 dsh 的 `workspaceFiles` Remote 服务和 session slot 运行时注入的 `sessionId`；当前按 dsh `0.2.2-rc.5` 的接口实现。

## 目录结构

- `index.js` — Host bundle 挂载入口，不再注册 HTTP 路由
- `src/client/index.tsx` → `client.js` — Client 半区：Download 操作、分片读取与浏览器保存
- `cordis.patch.yml` — bundle 层，插入 Host 挂载行
- `locale/` — 插件页展示的标题与描述
- `tsdown.config.ts` — 重建 `client.js` 的构建配置（tsdown / Rolldown）

## 开发

- Host 半区是纯 ESM、无依赖，不需要构建
- 首次构建先在本目录 `pnpm install`（安装 devDependency tsdown）
- 改 `src/client/index.tsx` 后运行 `pnpm run build` 重建 `client.js`；`tsdown.config.ts` 用 banner/intro/footer 把产物包成 `window.__ModuleLoader__.load(...)`，与 dsh 自己的 client 产物形状一致
- `pnpm pack` / `pnpm publish` 前会自动执行 `prepack`（即 `tsdown`），打包进的是最新 `client.js`；因此打包机需要先 `pnpm install`
- CI（[.github/workflows/ci.yml](.github/workflows/ci.yml)）会执行 `pnpm install --frozen-lockfile && pnpm run build`，并校验 `client.js` 与源码一致：改了 `src/` 忘记重建的提交会直接失败
- 本插件以 `link:` 方式安装，代码修改后需重启 `dsh web`；普通安装不会触发任何构建脚本

## License

MIT — 见 [LICENSE](LICENSE)。
