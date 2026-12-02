<!--
Sync Impact Report
Version: 未建立 → 1.0.0（首次确立项目准则）
Modified principles: 模板占位原则 I–V → 技术边界、代码组织、验证、依赖、变更安全
Added sections: 仓库事实与适用范围、开发与验收流程
Removed sections: 无；原文件仅含未填写的模板占位内容
Follow-up TODOs: 原始采纳日期未知，待项目负责人确认
提交本文件前移除本注释。
-->
# Loomora Studio Constitution

## Core Principles

### I. 尊重双项目技术边界

**现有约定：** `Toonflow-app/` 是 Bun 工作区，Web 使用 Vue、Vite、TypeScript，
Server 使用 Bun、Express、TypeScript。`new-proxy/` 后端使用 Go、Gin，
`web/` 使用 React、TypeScript、Rsbuild。开发 Loomora 时，未获明确要求不得修改
`new-proxy/`。跨项目接入必须遵守各自公开接口与适用的子项目 `AGENTS.md`。
理由是两个项目有独立的运行方式、依赖和验证规则，不能以一套规则覆盖另一套。

### II. 保持代码组织与数据边界

**现有约定：** Toonflow 的插件专属逻辑放所属插件，跨插件节点逻辑放
`packages/nodeShared`，通用节点基础能力放 `packages/nodeScaffold`。
文件操作复用 `@toonflow/file` 和前端 `useWorkspaceFiles`，完整快照覆盖写入使用
原子写入。Server 的路由按文件生成，路由变动后运行 `bun run routes`。
`new-proxy/` 的 Go 网关按其 `router/`、`controller/`、`service/`、`model/`、
`relay/` 等边界组织，独立 Go 模块遵循各自 `go.mod`。
新增代码必须遵守目标子项目的命名、接口和持久化规则，防止状态与文件误写。

### III. 按子项目验证并准确报告

**现有约定：** Toonflow 不新增测试模块、测试框架或 CI 自动测试入口。
开发时按改动显式执行已有 `typecheck`、构建和必要的手动验证。
New API 已有 Go 测试与 Web Vitest 测试，后端按 `Makefile` 的 `make test`
覆盖根模块、`relaykit/`、`tokenkit/`，Web 使用现有 `typecheck`、`lint`、
`test`、`build` 脚本。两边必须遵守各自 `AGENTS.md` 中更细的验证要求。
报告必须写清执行过的命令、结果及未验证的行为，不能以构建通过代替功能验证。

### IV. 审慎引入依赖

**现有约定：** Toonflow 优先复用现有代码、标准库、平台能力及已安装依赖。
其依赖由 Bun 工作区和 `bun.lock` 管理，`package.json` 指定 Bun 1.4.3。
New API 的 Go 版本以各模块 `go.mod` 为准，Web 依赖由 Bun 与 `web/bun.lock`
管理。各项目已有依赖和补丁配置必须作为兼容性约束。
**建议：** 新依赖应先说明现有实现为何不足，限定安装到实际使用的子项目，
更新相应锁文件，并执行受影响子项目的构建或检查。
理由是跨项目依赖或未锁定版本会增加复现和发布风险。

### V. 控制变更范围并保护数据

**现有约定：** 只完成用户指定阶段。Toonflow 禁止未经针对性确认删除线上
OSS 或数据库内容，验证优先使用不接触线上资源的检查。
涉及多租户或 New API 的认证、计费、数据库、插件时，必须先读取对应
`AGENTS.md` 指向的专项规则。修改共享逻辑前应检查调用方，并保留错误处理、
权限和路径边界。理由是这类改动可能影响既有账户、积分和工作区文件。

## 仓库事实与适用范围

**现有事实：** 根目录 `README.md` 将仓库定义为 Loomora Studio，包含
`Toonflow-app/` 与 `new-proxy/`。Toonflow 的 `bun run dev` 启动 Web 与 Server；
内置节点、工具、扩展需要另行执行 `bun run dev:plugins`，改动插件源码后也需重建。
New API 的 `go run .` 启动后端，`web/` 下的 `bun run dev` 启动控制台。
具体版本、端口、命令以各子项目的 `package.json`、`go.mod`、`dev.md` 为准。

**待确认：** 是否制定全仓统一的依赖审批人、固定安全扫描工具和发布门槛，
现有根目录文档没有给出共同规则。在确认前仅执行子项目已有规则。

## 开发与验收流程

**现有约定：** 需求、计划、任务、实现及审查使用根目录 `AGENTS.md` 指定的
Spec Kit 技能。执行 review 或 plan 前读取根目录和目标子目录适用的
`AGENTS.md`。审查范围包括已暂存、未暂存和新文件。

**建议：** 每项变更记录受影响子项目、实际验证、剩余限制和所依赖的配置。
涉及节点脚本的界面修改还应重建对应插件，再检查运行效果；Web 构建本身
不会重建开发插件。未完成的手动验收应明确记录，不作为已通过项。

## Governance

本文件记录全仓共同准则；子项目 `AGENTS.md` 在其范围内提供更具体的规则。
修改本文件时必须核对仓库现状，标明规则来自已有约定还是新增建议，
并记录版本、日期与影响。规则冲突时先核对适用范围与用户当前指令。
版本使用语义化版本：不兼容的治理变更升主版本，新增原则或实质扩展升次版本，
澄清文字升修订版本。需求计划、实现和代码审查应核对适用准则；发现无法从
仓库证实的要求时标为待确认，不写成强制规则。

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE): 原始采纳日期待确认 | **Last Amended**: 2026-12-02
