# 本地开发

## 依赖

- Go：`go.mod` 指定 Go 1.26.10。Go 会按需自动下载对应工具链。
- Bun：用于安装和运行 `web/` 前端依赖。
- Docker Compose：仅容器化开发后端时需要；本地直接启动后端可使用默认 SQLite。

## 本地启动

在项目根目录打开两个终端。

终端一，启动 Go 后端（默认端口 3000）：

```bash
go run .
```

终端二，安装前端依赖并启动开发服务器（默认端口 5173）：

```bash
cd web
bun install --frozen-lockfile
bun run dev -- --port 5173
```

访问 [http://localhost:5173](http://localhost:5173)。前端开发服务器会将 API 请求代理到本机 3000 端口。

如果 Go 工具链或模块下载超时，并且本机 HTTP 代理监听 7890，可在启动前端和后端的终端分别设置：

```bash
export HTTPS_PROXY=http://127.0.0.1:7890
export HTTP_PROXY=http://127.0.0.1:7890
```

## Docker 开发后端

需要 PostgreSQL 和 Redis 时，在项目根目录运行：

```bash
docker compose -f docker-compose.dev.yml up -d
```

再按上面的方式启动前端。停止服务：

```bash
docker compose -f docker-compose.dev.yml down
```

该开发 Compose 使用独立数据卷；`down -v` 会删除开发数据库数据。

## 构建与检查

```bash
cd web
bun install --frozen-lockfile
bun run typecheck
bun run build
cd ..
go test ./...
```

前端构建会生成后端嵌入的 `web/dist`。首次使用 Go 命令时，Go 可能需要联网下载项目依赖和指定工具链。
