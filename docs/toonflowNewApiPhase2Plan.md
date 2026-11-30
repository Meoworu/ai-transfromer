# Toonflow × New API 二期落地方案

## 1. Requirement Understanding

二期对应[总计划 Task 7–8](toonflowNewApiDevelopmentPlan.md)。用户用一期的 New API 账号登录后，在首页、文本画布节点和交互式 Agent 里可选本人有权限的模型。生成时由 New API 解析该账号的 Toonflow 专属 Key，调用中转渠道并结算。用户无需补登旧云账号或填写 Key。

本期交付模型目录、文本流式生成、Agent 工具调用和计费。目录契约覆盖文生图、图生图、文字转语音、文生视频和图生视频等能力。媒体选项在对应链路通过验收后开放，媒体生成、素材上传、任务轮询与全入口切流依照总计划 Task 9–10 推进。

## 2. Assumptions and Open Questions

- 首批面向已完成一期接入的独立 Toonflow 实例，沿用 `TOONFLOW_NEW_API_URL` 和现有账号会话。实验性多租户使用现有身份和网关，设备互联及无浏览器会话的后台调用另行接入。
- 测试环境需要一个已有价格配置、支持 Chat Completions 流式输出和工具调用的文本模型，以及两个分组或模型权限不同的测试账号。真实渠道与账号由实施前确认。
- 首批从已确认的模型能力清单开放。管理员可使用已有展示名与供应方元数据，能力清单以服务端显式声明为准。规模扩大后再决定是否在 New API 控制台增加维护入口。

## 3. Repository Reconnaissance

- 依据两边仓库的 `AGENTS.md`、Toonflow 的多租户交接规则、New API 的 [计费规则](../new-proxy/.agents/rules/billing.md)、[一期开发计划](toonflowNewApiDevelopmentPlan.md)和[中转接口草案](../Toonflow-app/docs/modelRelayApi.md)。旧草案的开户和明文签发契约早于一期实现，二期沿用当前绑定模型。
- 根仓库工作区干净，`main` 本地已有启动修复提交。本次仅新增计划。
- 已有验证入口为 Toonflow 的 `bun run --cwd apps/server routes`、Server 与 Web 的 `typecheck` 和构建，以及 New API 的 `go test ./middleware ./controller ./model ./service ./router`。一期已在三种数据库跑通账号接口，二期尚无目录或模型扣费的运行证据。

## 4. Existing Architecture

| 链路 | 现状 |
| --- | --- |
| 账号与 Key | Toonflow Server 用 HttpOnly Cookie 找服务端会话，再调用 New API。New API 按 `user_id` 与 `toonflow` 绑定 Key，已实现创建、复用和状态查询。接口只返回 Key ID 与状态。 |
| 选择器 | 首页和 Agent 共用 `modelPopover.vue`。其空态仍检查 `toonflowAccountToken`，所以已登录 New API 时也可能提示登录旧 Toonflow。画布节点通过 `nodeAi` 和共享目录读取 `/api/ai/models` 或 `/api/ai/media/models`。 |
| 模型权限 | New API 的 `/v1/models` 由 `TokenAuth` 鉴权，`ListModels` 按分组、Key 模型白名单和计费配置过滤。`SupportedEndpointTypes` 是协议线索，单凭它无法判定参考图、工具调用或具体媒体参数。 |
| 执行与扣费 | Toonflow 文本生成走 `routes/ai/generate.ts`，交互式 Agent 由 `agent/runtime/model.ts` 和 `requests.ts` 解析模型和出站请求。现有多租户分支有独立钱包。New API 已有渠道分发、文本预占、结算和用量日志。 |

## 5. Relevant Files

| 路径 | 状态 | 二期用途 |
| --- | --- | --- |
| [New API Key 绑定](../new-proxy/model/integration_token.go)、[鉴权](../new-proxy/middleware/auth.go)、[路由白名单](../new-proxy/middleware/access_token_routes.go) | 已有 | 从经过验证的用户会话解析专属 Key，复用 Relay 的权限校验 |
| [New API 模型目录](../new-proxy/controller/model.go)、[模型元数据](../new-proxy/model/model_meta.go)、[Relay 路由](../new-proxy/router/relay-router.go) | 已有 | 提取现有模型过滤逻辑，补充能力目录与文本入口 |
| `new-proxy` 中持久化文本执行记录和对应查询路由 | 拟新增 | 按用户和执行 ID 去重，关联 New API 用量记录 |
| [Toonflow 账号桥接](../Toonflow-app/apps/server/src/utils/newApiAccount.ts)、[文本目录](../Toonflow-app/apps/server/src/routes/ai/models.ts)、[媒体目录](../Toonflow-app/apps/server/src/routes/ai/media/models.ts) | 已有 | 复用当前会话，把 New API 目录适配成宿主和节点现有格式 |
| [共享目录](../Toonflow-app/packages/nodeScaffold/src/modelCatalog.ts)、[节点 API](../Toonflow-app/packages/nodeScaffold/src/nodeAi.ts)、[模型弹层](../Toonflow-app/apps/web/src/components/modelPopover.vue)、[节点选择器](../Toonflow-app/packages/nodeShared/src/components/modelSelect.vue) | 已有 | 保留现有选型交互，更新空态和账户切换行为 |
| [文本生成路由](../Toonflow-app/apps/server/src/routes/ai/generate.ts)、[流式调用](../Toonflow-app/apps/server/src/utils/ai/index.ts)、[Agent 模型](../Toonflow-app/apps/server/src/agent/runtime/model.ts)、[Agent 请求](../Toonflow-app/apps/server/src/agent/runtime/requests.ts) | 已有 | 在已有入口增加 New API 出站适配，复用交互与工具循环 |

## 6. Existing Patterns to Reuse

- New API 复用 `GetUserIntegrationToken`、`TokenAuth` 的 Token 状态与用户校验、`ListModels` 的权限过滤、`ModelRequestRateLimit`、`Distribute` 和 `controller.Relay`。`SetupContextForToken` 只写上下文，需要在完整校验通过后调用。
- Toonflow 复用 `readNodeModels`、`invalidateNodeModels` 和 `[providerId, modelId]` 的选择键，沿用语言与媒体现有接口响应结构和已有 SSE 事件转换。
- 新增 Toonflow 路由时按项目约定一文件一路由，经 `bun run routes` 生成路由表。Toonflow 侧使用现有构建、类型检查和手工联调，按仓库规范保留业务校验。

## 7. Impact Analysis

- 影响首页、文本节点及交互式 Agent 的模型目录和执行。共享弹层的其他调用处先盘点，按实际执行入口逐一启用，防止展示可选模型却仍调用旧链路。
- 现有画布、用户配置、旧模型和历史账单保留。New API 仍负责账单、余额、管理员定价及渠道配置。
- 若新增持久去重记录，New API 增加迁移与清理策略。用量日志关联 New API 请求 ID 和业务执行 ID，避免把模型上下文、Bearer 或 Key 写入日志。

## 8. Proposed Architecture

```mermaid
flowchart LR
    UI[首页、文本节点、交互式 Agent] --> TF[Toonflow Server]
    TF -->|现有账号会话| NA[New API 受管模型入口]
    NA --> K[当前用户的 Toonflow Key]
    K --> C[分组、白名单、能力目录]
    K --> R[现有 Relay、渠道与计费]
```

1. **身份。** 浏览器只向 Toonflow 同源服务发请求。Toonflow 从一期会话读取用户身份，将会话访问凭据发给配置好的 New API。New API 校验 Dashboard 会话，从该会话导出用户 ID，加载其绑定 Key，再执行普通 Relay 的用户、Key、IP、分组和限流校验。拒绝客户端提供的 `userId`、`keyId`、目标地址和渠道选择。完整 Key 留在 New API。
2. **目录。** 从当前绑定 Key 可访问且具备计费配置的模型出发，与明确的能力配置取交集。首批开启已联调的文本模型。零积分仍可浏览目录，执行时由 New API 判断额度。使用稳定的 `newApi` 来源及 New API 暴露的模型 ID 保存选择，展示名可独立更新。确有多种能力时在能力数组中声明；媒体能力接通执行前不进入可选项。
3. **选择器。** 登录或失败状态驱动空态。未登录提示使用 New API 账号，Key 待开通提示重试，权限为空提示联系管理员，网络错误保留重试入口。账号退出、切换、Key 状态变化时清除两类目录，并防止旧请求把目录写回。服务端每次生成仍重新确认权限。
4. **执行。** 文本和交互式 Agent 共用受管出站适配。复用 Chat Completions 协议及现有 SSE、取消、工具调用逻辑。新增入口需要明确映射到现有 Chat Completions 路由模式和渠道过滤规则，不能只换 URL 后隐式依赖 `Path2RelayMode`。Agent 每次实际模型调用单独绑定执行 ID，重取已经失效的账号会话时要求重新登录。
5. **扣费。** 受管调用只走 New API 的预占与结算。Toonflow 保留状态与请求号，隔离本地多租户钱包。New API 在提交 Relay 前按用户和执行 ID 原子登记，同 ID 再来时返回已有状态或冲突。提交后断线或结果未知时，可查账或显示待确认，SDK 和应用均不自动重发。保留 New API 对上游用量的既有结算语义。

## 9. Data / API Changes

以下 New API 地址均为拟新增，统一放在受控的 Toonflow 集成入口，普通 `/v1` 客户端契约保持兼容。

| 接口 | 关键约定 |
| --- | --- |
| `GET /api/user/self/integrations/toonflow/models` | 返回 `items`，含稳定 `modelId`、`displayName`、供应方、协议和能力数组。文字能力可带工具支持、推理档位、上下文与输出上限。媒体能力预留素材数量和可选参数。结果按用户取权限并禁止通用缓存。 |
| `POST /api/user/self/integrations/toonflow/chat/completions` | 请求携带模型 ID、标准文本消息、可选工具和一个必填执行 ID。已放行的模型按项目现有令牌上限校验。返回标准 JSON 或 SSE，带可追踪的 New API 请求 ID。 |
| `GET /api/user/self/integrations/toonflow/executions/:executionId` | 仅查询本账号执行。最小状态包括已登记、已完成、提交前拒绝、结果未知。只有拿到权威结算结果才展示实际费用。 |
| Toonflow 现有 `/api/ai/models`、`/api/ai/media/models`、`/api/ai/generate` | 复用节点接口与响应结构。受管模式按会话返回目录或原因，生成按受管模型走 New API。Toonflow 账户配置可增加受管模型是否启用的公开标志。 |

目录按能力分类，展示分组可使用供应方元数据。调用身份固定为 `providerId: "newApi"` 加公开 `modelId`，供应方展示名与底层渠道 ID 只承担各自的展示和路由职责。同模型可声明多种能力。

| 能力 ID | 对应选型 | 开放条件 |
| --- | --- | --- |
| `textToText` | 首页、文本节点、交互式 Agent | 二期，模型通过流式和计费验收。Agent 另外验证工具支持。 |
| `textToImage` | 图片节点，无参考图 | 媒体链路通过后开放 |
| `imageToImage` | 图片节点，有参考图 | 媒体链路及参考图约束通过后开放 |
| `textToSpeech` | 语音节点 | 媒体链路及音色、格式约束通过后开放 |
| `textToVideo` | 视频节点，无参考媒体 | 媒体链路及分辨率、时长约束通过后开放 |
| `imageToVideo` | 视频节点，含参考图或首尾帧 | 媒体链路及参考模式通过后开放 |

错误区分会话过期、Key 待开通或停用、无模型权限、余额不足、上游不可用和已提交重复请求。返回给页面的值只包含业务信息和排查请求号。

去重记录唯一键为 `(user_id, execution_id)`，写入后再进入 Relay。记录只存必要状态、参数摘要和关联的请求号。同一执行 ID 参数不一致时返回冲突。首批保留已提交记录，确保并发提交和跨进程重启都不会开启第二次 Relay。上线前按调用量和对账要求确定归档规则。跨数据库验证包含新库、旧库升级、重复启动和唯一约束。进程异常留下的记录按未知结果查账。

## 10. Dependency Graph

```text
Task 1 → Task 2 → Task 3
Task 2 → Task 4
Task 3、Task 4 → Task 5 → Task 6
```

## 11. Implementation Tasks

### Task 1: 接通专属 Key 和模型权限

- 目标：New API 根据当前用户会话解析专属 Key，得到与 Relay 一致的授权结果。
- 涉及文件：`new-proxy/middleware/auth.go`、`middleware/access_token_routes.go`、`model/integration_token.go`、`router/api-router.go`。
- 修改内容：增加集成会话鉴权，复用完整 Token 校验，确认 Key 所属、状态、分组和 IP 限制。
- 依赖：无
- 验收标准：A/B 只能使用各自绑定，停用或注销后拒绝，响应与日志无明文 Key。
- 验证方式：在 New API 的现有鉴权测试模式中补充集成场景，使用两个隔离账号交叉核对。
- 风险与回滚：独立控制集成入口，关闭时原有 Relay 客户端和一期登录继续工作。

### Task 2: 发布账户级能力目录

- 目标：只返回当前账号有权使用的模型及已确认能力。
- 涉及文件：`new-proxy/controller/model.go`、`model/model_meta.go`、`router/api-router.go`，拟新增能力配置适配。
- 修改内容：复用 `/v1/models` 的权限与计费配置过滤，新增能力映射和稳定 ID。
- 依赖：Task 1
- 验收标准：分组和白名单变更后目录生效，零积分仍能查询，缺少明确能力配置的模型不会误标。
- 验证方式：以具有部分重合白名单的两个账号对照实际 Relay 授权结果。
- 风险与回滚：按能力关闭发布，保持公开 `/v1/models` 契约。

### Task 3: 接入首页和画布选择器

- 目标：登录后可选自己的 New API 文本模型，异常时显示对应原因。
- 涉及文件：`Toonflow-app/apps/server/src/routes/ai/models.ts`、`utils/newApiAccount.ts`、`apps/web/src/components/modelPopover.vue`、`apps/web/src/stores/settings.ts`、`packages/nodeScaffold/src/modelCatalog.ts`，按需调整节点空态。
- 修改内容：沿用现有选型接口，按当前账号加载目录，替换旧登录提示并处理账号切换和重选。
- 依赖：Task 2
- 验收标准：首页、画布文本节点和 Agent 列表正确，切换账号时看不到上一账号结果，保存并重开画布能恢复选中项。
- 验证方式：手动验证登录、A/B 切换、退出、停用 Key、空目录和请求失败。
- 风险与回滚：目录和实际执行一起开放，回滚时保留旧画布选择并在不可用时提示重选。

### Task 4: 接入 New API 文本 Relay 与去重

- 目标：同一用户的同一执行只提交一次，New API 按绑定 Key 计费。
- 涉及文件：`new-proxy/router/api-router.go`、`router/relay-router.go`、`middleware/distributor.go`、`controller/relay.go`，以及拟新增的执行记录、迁移与状态查询。
- 修改内容：经 Task 1 鉴权进入现有文本 Relay，显式使用 Chat Completions 的路由模式、参数验证和渠道过滤。持久化执行 ID 与追踪信息，关联既有账单。
- 依赖：Task 2
- 验收标准：并发重复请求只进入一次 Relay，账单归属用户和 Key，余额不足或无权限时拒绝。断流不触发自动重放。
- 验证方式：复用 New API 文本流和分发测试模式。使用真实测试渠道对账，并在三种数据库验证迁移与并发去重。
- 风险与回滚：按入口关闭新执行，保留已有执行记录供对账。

### Task 5: 切换 Toonflow 文本与 Agent 出站调用

- 目标：首页、文本节点和交互式 Agent 都使用当前账号的 New API 计费。
- 涉及文件：`Toonflow-app/apps/server/src/routes/ai/generate.ts`、`utils/ai/index.ts`、`agent/runtime/model.ts`、`agent/runtime/requests.ts`，拟新增受管文本适配。
- 修改内容：按受管模型选择固定 New API 入口，沿用流式输出、Agent 工具循环和取消语义。每次模型调用独立跟踪，禁用对已提交请求的自动重发。
- 依赖：Task 3, Task 4
- 验收标准：从三个入口都可生成，Agent 可完成一次工具调用并续写。运行期间切换账号不会把后续调用归到另一账号。本地钱包无扣款。
- 验证方式：手工触发文本生成、Agent 工具调用、重登、取消和断线，对照 New API 账单。
- 风险与回滚：开关控制受管文本入口，关闭后旧连接按原有模式工作，已提交请求可继续查账。

### Task 6: 完成双端验收与发布准备

- 目标：确认二期可按小范围上线。
- 涉及文件：`Toonflow-app/dev.md`、`new-proxy/dev.md`、`docs/toonflowNewApiPhase2Plan.md`。
- 修改内容：记录测试模型、验证结果、开关位置、错误码和回滚步骤。收敛待解决问题，记录媒体下一阶段所需的真实模型和通道。
- 依赖：Task 5
- 验收标准：验收矩阵有可复查的账单和权限结果。先启用试点账号，再按测试结果推广。
- 验证方式：双端浏览器、服务端请求 ID 与 New API 账单交叉核对。
- 风险与回滚：发现凭据泄露、错扣或重复计费时关闭受管入口，冻结扩大发布。

## 12. Test Plan

| 层 | 验收场景 | 期望结果 |
| --- | --- | --- |
| 鉴权与目录 | 两账号权限不同，注销、Key 停用、白名单修改、零积分 | 权限仅来自当前会话和 Key。零积分可登录和看列表，余额不足时生成被拒绝。 |
| 页面与工作区 | 首页、画布、Agent、旧项目重开、切账号时旧请求迟到 | 模型列表正确，无旧云登录提示。旧选项失效时提示重选，历史文件未被改写。 |
| 执行与账单 | 文本 SSE、工具调用、超限、用户取消、同 ID 重复提交、代理断线 | 可追踪到本人用量记录。每个执行最多一次进入 Relay，未知状态可排查，Toonflow 钱包无扣款。 |
| 数据库 | SQLite、MySQL、PostgreSQL 新库、存量升级、重复迁移、并发登记 | 唯一约束和存量绑定正常，已有账单与账号归属可复核。 |
| 构建与兼容 | 现有 `typecheck`、Web/Server 构建和 New API 后端验证，受管开关关闭回归 | 两边构建和类型检查通过。若 Electrobun DevKit 仍缺失，记录阻断并补齐后再验收。 |

## 13. Risks / Edge Cases

- **目录和执行权限不一致。** 共用 New API 授权过滤，执行再校验实时权限。目录缓存只能用于展示。
- **重复提交被二次扣费。** New API 入口原子去重，关闭受管 SDK 的不确定重试。区分客户端停止接收与上游是否已结算。
- **Agent 运行时拿到全局凭据。** 每次交互绑定发起会话，服务端请求上下文只存本次运行身份引用，不进入磁盘、对话历史或插件接口。
- **配置声称支持但渠道实际上不可用。** 测试环境先只开放已验证文本能力，参考图、语音、视频参数按各渠道单独验收。

## 14. Rollback / Compatibility

先上线 New API 后端的迁移和新增入口，再部署 Toonflow 适配。受管模型开关默认关闭，目录和受管文本执行同批启用。旧模型配置、画布选择与已发生账单保留。回滚时先停新提交，再处理在途请求和查账。受管部署期间，余额不足或中转失败应直接返回错误，避免悄悄走其他供应方。

## 15. Implementation Order and Checkpoints

1. **Task 1–2，先证明目录权限。** 用两名用户对照当前模型权限，确认 Key 不泄露。
2. **Task 3–4，选型和计费分别验收。** 首页与文本画布能稳定显示正确列表。同一文本执行在 New API 得到唯一受管记录和账单。联测环境暂不对真实用户开放。
3. **Task 5–6，完成二期。** 首页、节点与 Agent 真实生成，核对扣费、账号切换、取消和断线，再小范围开放。

## 16. Approval Gate

- Status: In progress
- 首个开发增量：New API 新增 Toonflow 专属模型目录接口，使用当前浏览器会话查找服务端绑定 Key，再走现有 Key 鉴权和模型权限过滤；目录暂只列出已配置 Chat Completions 能力的模型。Toonflow 已增加目录读取适配与旧登录提示文案修正，并在 New API 账号切换时清理模型缓存。
- 当前未开放模型执行入口；目录与真实文本执行须联通后一起开放，避免出现可选但不可生成的模型。
- Application code changed: Yes
