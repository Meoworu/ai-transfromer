# 安装与启动

适用于 macOS 本地开发。以下命令均在项目根目录 `Toonflow-app` 执行。

项目使用 **Bun 1.4.3** 管理依赖和运行服务，版本以 [package.json](./package.json) 的 `packageManager` 为准。

## 安装 Bun

未安装 Bun，或版本与项目不一致时，使用官方安装脚本指定版本：

```bash
curl -fsSL https://bun.com/install | bash -s "bun-v1.4.3"
```

安装后重新打开终端，确认输出为 `1.4.3`：

```bash
bun --version
```

安装方式参考 [Bun 官方文档](https://bun.com/docs/installation#installing-older-versions)。

## 首次准备

已拉取源码后，在根目录安装锁文件中指定的依赖，再构建开发用的节点、工具和扩展插件：

```bash
bun install --frozen-lockfile
bun run dev:plugins
```

`dev:plugins` 会构建插件并同步到开发数据目录。首次启动前必须执行；修改插件源码后也需要重新执行，`dev` 不会自动构建插件。

## 启动开发服务

```bash
bun run dev
```

该命令同时启动前端和后端：

| 服务        | 默认地址              | 说明                                             |
| ----------- | --------------------- | ------------------------------------------------ |
| 前端 Web    | http://localhost:5174 | 浏览器打开此地址，实际端口以 Vite 终端输出为准。 |
| 后端 Server | http://localhost:3301 | 前端开发服务会将 API 请求代理到这里。            |

看到 Vite 的访问地址和后端的“服务启动成功”后，即可打开页面。开发服务会继续运行，终端显示 Running 属于正常现象。按 `Ctrl+C` 停止服务。依赖变化后重新安装，插件变化后重新构建。

进入快速开始页后，使用 New API 的邮箱和密码登录，或选择“稍后配置”进入创作界面。Toonflow 默认连接 `http://127.0.0.1:3000` 的 New API，可用 `TOONFLOW_NEW_API_URL` 覆盖。注册邮箱是否需要验证码由 New API 控制。

部署共享 Toonflow 实例时，在 New API 的 `TRUSTED_PROXIES` 中显式信任 Toonflow 的出站地址，让账号接口按用户来源限流。如果 Toonflow 前还有反向代理，在 Toonflow 设置 `TOONFLOW_ACCOUNT_TRUSTED_PROXY` 为该代理的连接 IP，并让该代理覆盖 `X-Forwarded-For` 为单个真实来源 IP。未指定代理时，Toonflow 使用连接对端地址。

本地超管账号用于本地多租户管理，和 Toonflow 云端账号分开。首次配置请在本地服务的“设置 → 多租户”中设置超管账号和密码；不要把 `admin` 当作通用默认密码。

选择或创建工作目录后，可在设置中配置模型供应商和 API Key。

### 端口被占用时

若 Toonflow 后端 `3301` 被占用，可在一个终端指定其他端口：

```bash
TOONFLOW_SERVER_PORT=3302 bun run dev:server
```

再在另一个终端启动前端，并让 API 代理指向新后端端口：

```bash
TOONFLOW_SERVER_PORT=3302 bun run --cwd apps/web dev --host 127.0.0.1 --port 5175
```

然后打开 http://127.0.0.1:5175。前后端必须使用相同的 `TOONFLOW_SERVER_PORT` 值，前端可通过 `--port` 选择其他端口。

## 常用命令

| 命令                    | 用途                                                |
| ----------------------- | --------------------------------------------------- |
| `bun run dev`         | 同时启动前端和后端（默认端口 `5174`、`3301`）。 |
| `bun run dev:web`     | 只启动前端，接口功能需要后端配合。                  |
| `bun run dev:server`  | 只启动后端。                                        |
| `bun run dev:plugins` | 构建并同步开发插件。                                |

## 运行构建后的服务

完成依赖安装后，如需使用单个服务提供前端页面和 API，可执行以下命令，无需同时运行 `dev`：

```bash
bun run build:server
bun run start:server
```

看到“服务启动成功”后，打开 http://localhost:3301。可通过 `TOONFLOW_SERVER_PORT` 修改后端端口，例如 `TOONFLOW_SERVER_PORT=3302 bun run start:server`。此模式不提供开发热更新，代码修改后需重新构建并启动。

## 常见问题

| 问题                                               | 处理方法                                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| `npm i` 报 `Unsupported URL Type "workspace:"` | 本项目依赖使用 `workspace:*` 协议，请改用 `bun install --frozen-lockfile`。 |
| `bun: command not found`                         | 重新打开终端；仍失败时，按官方安装文档将 `~/.bun/bin` 加入 `PATH`。         |
| 页面缺少内置插件                                   | 先停止服务，执行 `bun run dev:plugins`，再重新启动。                          |
| 前端请求后端失败                                   | 确认终端有后端启动成功日志，默认端口 `3301` 未被其他服务占用。                |
| `start:server` 找不到构建文件                    | 先执行 `bun run build:server`。                                               |

本地配置、插件等默认保存在根目录的 `data/`。不要通过删除该目录解决启动问题；备份时也应保留实际选择的项目工作目录。

更多说明见 [开发与扩展指南](./docs/development.md)。
