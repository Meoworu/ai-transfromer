# Toonflow 中转站接口对接方案

状态为联调草案。下文定义 Toonflow 需要的能力和建议契约，接口路径可以映射到中转站已有接口。

## 接入边界

- 用户先完成 Toonflow 登录。首次登录后，可信的 Toonflow 服务自动在中转站开户并绑定该账号专用的 API Key。后续登录复用绑定。中转站负责模型路由、余额预占、实际用量结算和账单。中转站模式的请求由这一套账务结算一次。
- 画布、Agent 和工具继续调用 Toonflow 的服务端入口，由服务端适配中转站。集中部署时，受控的 Toonflow Server 可直接集成。分发桌面客户端时，应用密钥和用户长期 API Key 由 Toonflow 云端的可信服务持有，桌面基于当前用户会话调用该服务。浏览器、画布文件、插件、日志和桌面安装包均不得获得这些密钥。
- 生产启用中转站模式后，所有受管模型调用都走中转站。原有供应方直连、模型调试和能自行请求上游的插件入口需要在该部署模式下限制。历史画布保留旧模型选择，按明确映射迁移。无映射或已下架时提示重选。

## 接口清单

| 方法与路径 | 鉴权 | 用途 |
| --- | --- | --- |
| `PUT /v1/integrations/{integrationId}/accounts/{externalUserId}` | 集成凭据 | 幂等开户并返回绑定状态 |
| `POST /v1/integrations/{integrationId}/accounts/{externalUserId}/keys` | 集成凭据 | 签发用户 API Key，支持凭据恢复时轮换 |
| `GET /v1/model-catalog` | 用户 API Key | 按能力查询当前账号可用的模型、供应方和参数 |
| `POST /v1/chat/completions` | 用户 API Key | 兼容现有文本 SDK，支持流式输出、视觉输入和工具调用 |
| `POST /v1/assets` | 用户 API Key | 上传工作区参考图、视频或音频 |
| `POST /v1/media/quotes` | 用户 API Key | 为媒体节点返回指定参数的预估价和扣费上限 |
| `POST /v1/media/tasks` | 用户 API Key | 提交图片、视频、音频等异步任务 |
| `GET /v1/media/tasks/{taskId}` | 用户 API Key | 查询进度、输出和结算状态 |
| `POST /v1/media/tasks/{taskId}/cancel` | 用户 API Key | 取消任务或查询已结束的状态 |
| `GET /v1/usage/requests/{requestId}` | 用户 API Key | 查询指定请求的执行状态、用量与账单 |
| `GET /v1/wallet` | 用户 API Key | 账号页需要展示余额时接入 |

集成凭据与用户 API Key 分别使用 `Authorization: Bearer <token>`。集成凭据绑定固定 `integrationId`，用户 Key 绑定唯一中转站账户。任务、素材、报价和账单都按账号校验归属。普通 JSON 接口成功返回 `{ "data": ... }`，失败返回 `{ "error": { "code": "MODEL_UNAVAILABLE", "message": "模型不可用", "requestId": "trace_123" } }`。`X-Request-Id` 是排查用的链路标识。下文计费用的 `requestId` 是客户端的执行标识，两者独立。

## 1. 自动开户与 API Key

`PUT .../accounts/{externalUserId}` 接收空对象 `{}`。`externalUserId` 由 Toonflow 服务端从已验证的登录态解析，使用身份系统提供的不可变 ID。同一身份系统使用固定命名空间，按 `(integrationId, externalUserId)` 建立唯一映射。现有 Toonflow 云账号登录适配只返回用户名、手机号和 Token，需先让认证服务提供稳定主体 ID，或增加服务端从登录会话解析主体的能力。[当前登录类型](../apps/server/src/utils/channel/types.ts)

首次创建返回 `201`，再次调用返回 `200`。`data` 为 `{ accountId: string, status: "active" | "disabled", activeKeyId: string | null }`。并发登录命中同一账号。密码、验证码、手机号和邮箱不传给中转站。

`POST .../keys` 使用 `Idempotency-Key` 保存签发操作标识。首次签发请求 `{}`，轮换时请求 `{ "replaceKeyId": "key_123" }`。成功返回 `201`，`data` 为 `{ accountId: string, keyId: string, apiKey: string }`。开户接口只返回 Key ID。已有有效 Key 时，普通重复登录直接复用，签发接口只有带当前 `replaceKeyId` 才允许主动轮换。

签发响应丢失时，使用同一操作标识重试。中转站应在约定窗口内安全地重放原签发响应，建议至少 24 小时。凭据存储丢失且重放窗口已过时，按当前 `activeKeyId` 轮换。轮换后的 Key 可以查询同一账号此前的任务和账单。中转站暂时不可用时，Toonflow 保留登录态，将模型服务标为待开通，通过相同绑定及签发标识重试。

## 2. 模型目录与节点选择

`GET /v1/model-catalog?capability=imageToImage&limit=100&cursor=...`。省略 `capability` 返回该账户在中转站的全部可用能力，按 `data.nextCursor` 翻页，`null` 表示结束。返回 `data.catalogVersion`、`data.items`、`data.nextCursor`。账号切换时清空目录缓存，下次展开列表拉取新账号目录。

| `capabilities[].id` | 能力 | Toonflow 入口 |
| --- | --- | --- |
| `textToText` | 文本生成 | 文本节点、Agent、文本工具 |
| `imageToText` | 图片理解 | 带图文本、拉片分析 |
| `textToImage` | 文生图 | 图片生成节点，无参考图 |
| `imageToImage` | 图生图、参考图编辑 | 图片生成节点，有参考图 |
| `textToSpeech` | 文字转语音 | 音频生成节点 |
| `textToVideo` | 文生视频 | 视频生成节点，无参考媒体 |
| `imageToVideo` | 图生视频 | 视频生成节点，含首帧、首尾帧或参考图 |
| `referenceToVideo` | 多模态参考生视频 | 视频生成节点，使用模型允许的图、视频或音频参考 |
| `speechToText` | 语音转文字 | 音频转写。若启用全量中转，迁移现有浏览器语音识别入口 |

每个目录项返回稳定且全局唯一的 `modelId`、`displayName`、`provider`、`capabilities`，可选 `iconUrl`。`provider` 至少包含 `id`、`displayName`，可选 `iconUrl`。节点按当前输入和生成模式筛选能力，再按 `provider.id` 分组。一个模型可以支持多项能力，同名模型或不同供应线路各有自己的 `modelId`。画布保存 `modelId` 和生成能力 ID，改名后仍能找到原选项。中转站应按稳定 ID 接收实际生成请求，并在内部解析供应线路。

示例目录项

```json
{
  "modelId": "mdl_apimart_seedream5_lite",
  "displayName": "Doubao Seedream 5.0 Lite",
  "provider": { "id": "apimart", "displayName": "APIMart" },
  "capabilities": [
    {
      "id": "textToImage",
      "inputLimits": { "image": { "min": 0, "max": 0 } },
      "parameters": {
        "ratio": { "type": "string", "enum": ["16:9", "9:16", "1:1"], "default": "16:9" },
        "resolution": { "type": "string", "enum": ["1K", "2K"], "default": "2K" },
        "count": { "type": "integer", "minimum": 1, "maximum": 4, "default": 1 }
      }
    },
    {
      "id": "imageToImage",
      "inputLimits": { "image": { "min": 1, "max": 4 } },
      "parameters": {
        "ratio": { "type": "string", "enum": ["16:9", "1:1"], "default": "16:9" },
        "resolution": { "type": "string", "enum": ["2K"], "default": "2K" },
        "count": { "type": "integer", "minimum": 1, "maximum": 4, "default": 1 }
      }
    }
  ]
}
```

- `inputLimits` 按 `image`、`video`、`audio` 分别定义最少和最多素材数量，可加 `maxBytes`、`mimeTypes`。未声明的素材类型不可传入。`parameters` 用 `type`、`enum`、`minimum`、`maximum`、`default` 和 `required` 声明节点可选值。仅传声明过的参数，服务端按能力重新校验。
- 视频如有分辨率与时长的联合约束，通过能力项的 `durationResolutionMap` 声明，例如 `[{ "resolution": "1080p", "durations": [5, 10] }]`。`referenceModes` 的条目为 `{ id, label, requiredRoles, optionalRoles }`，例如 `id: "startEnd"` 需要 `firstFrame` 和 `lastFrame`，任务请求以 `parameters.referenceMode` 传对应 ID。TTS 可声明 `voice`、`speed`、`format`，其中可用音色可附 `voices: [{ id, label }]`。
- 文本能力提供 `contextWindow`、`maxOutputTokens`、`supportsTools`、`reasoningLevels`，必要时声明文件输入的可用类型与传输方式。视觉理解模型同时声明 `imageToText`。当前节点已按供应方分组，接入时补能力过滤和参数映射即可。[现有共享目录](../packages/nodeScaffold/src/modelCatalog.ts) · [现有节点 API](../packages/nodeScaffold/src/nodeAi.ts)

## 3. 文本生成

`POST /v1/chat/completions` 使用 Chat Completions 兼容格式。请求 `model` 传目录中的 `modelId`，支持 `messages`、`stream`、`tools`、`tool_choice`、`max_completion_tokens`，工具定义和图像输入依据目录能力使用。流式生成返回 `text/event-stream`，按兼容协议提供文本增量、工具调用增量、结束原因，以及请求 `stream_options.include_usage` 时的用量帧和 `[DONE]`。非流式响应沿用 `id`、`choices`、`usage` 标准结构。中途断开可用执行标识查账。中转站按实际可确认用量结算。[Chat Completions 格式](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)

一次 Agent 运行可能发起多次模型调用，每次调用使用自己的执行标识。文本与视觉理解的账单按当前执行实际采用的能力记账。视觉请求使用兼容格式的图片内容，双方联调图片大小和传输形式。

## 4. 媒体上传、报价与任务

`POST /v1/assets` 接收 `multipart/form-data` 的 `file` 字段，成功返回 `201`，`data` 为 `{ assetId, mimeType, sizeBytes, expiresAt }`。Toonflow 从获准的工作区读取文件并上传。消费任务按当前账号和媒体验证素材，接单后保证素材在任务运行期间可用。上传大小上限和 MIME 支持范围由中转站在联调时提供。

`POST /v1/media/quotes` 和 `POST /v1/media/tasks` 复用同一组生成字段，提交任务时另加 `quoteId`。`parameters` 由目录能力声明，例如 TTS 音色、视频时长、图片比例等。每个 `assets` 项传 `assetId` 与 `role`，角色由能力声明，例如 `reference`、`firstFrame`、`lastFrame`、`mask`、`sourceAudio`。`prompt` 用于图像和视频等生成，`text` 用于 TTS。以下示例为图生图提交。

```json
{
  "modelId": "mdl_apimart_seedream5_lite",
  "capability": "imageToImage",
  "input": {
    "prompt": "保留人物构图，将背景改为夜景",
    "assets": [{ "assetId": "ast_123", "role": "reference" }]
  },
  "parameters": { "ratio": "16:9", "resolution": "2K", "count": 1 },
  "quoteId": "quo_123"
}
```

- 报价成功返回 `data: { quoteId, currency, estimatedAmount, maxAmount, expiresAt }`。金额使用十进制字符串，币种使用 `CNY` 或 `USD`。报价绑定账户、生成参数和价格版本，无扣费副作用。报价过期、生成参数变动或价格变动导致报价失效时返回 `409`，重新报价后提交。节点可在选择模型和参数后显示预估价，计价依赖素材时在素材上传后更新。
- 任务接单返回 `202`，`data` 包含 `taskId`、`requestId`、`status`，建议响应头 `Location` 指向任务详情。执行标识为请求的 `Idempotency-Key`。任务状态为 `queued`、`running`、`succeeded`、`failed` 或 `canceled`。查询可返回 `progress`（0 至 100）、`result`、`billing` 或 `error`。取消请求可重复，若已进入终态则直接返回终态。
- `result.assets[]` 返回 `{ mediaType, mimeType, downloadUrl, expiresAt }`，需要时附 `durationSeconds`。`speechToText` 输出 `result.text`。有效期内可再次查询任务获得可用下载链接。Toonflow 下载并保存输出到工作区。双方联调时约定任务查询、结果下载和账单查询的保留窗口，建议任务恢复窗口至少 7 天。

## 5. 结算、重试与错误

- 文本生成和媒体提交都带 `Idempotency-Key`，值由 Toonflow 为每次实际执行生成并在发请求前保留。相同账号、相同标识和相同规范化请求只执行一次，同一标识配不同内容返回 `409 IDEMPOTENCY_CONFLICT`。中转站先查已有执行，再校验新报价或素材有效期。已有媒体任务直接返回。`quoteId` 仅用于首次接单时校验，所以同样的生成内容可在报价过期且尚未接单时用新报价和原执行标识重试。文本同标识重试若无法重放流则返回 `409 REQUEST_ALREADY_ACCEPTED`，随后按原执行标识查账。中转站先记录执行标识再请求供应方，幂等记录的保留期须覆盖任务恢复窗口。
- `GET /v1/usage/requests/{requestId}` 返回 `data`，字段包含 `requestId`、`modelId`、`capability`、`executionStatus`（`queued`、`running`、`succeeded`、`failed`、`canceled`）、`billingStatus`（`pending`、`settled`、`released`）、`currency`、`chargedAmount`、`usage`，已结算时带唯一 `billId`。`chargedAmount` 未定时为 `null`。`usage` 可含 Token、图片张数、视频／音频秒数或字符数。账号余额接口可返回各币种 `currency`、`availableAmount`、`reservedAmount`。
- 中转站按请求预占并按实际可计费用量结算。失败或取消且未产生可计费用量时释放预占。已产生可计费用量时按实际用量结算。媒体最终扣费不得超过该任务确认的 `maxAmount`。工作区保存失败后重试下载原结果。

| HTTP | 错误码示例 | Toonflow 行为 |
| --- | --- | --- |
| `401` / `403` | `INVALID_API_KEY` / `ACCESS_DENIED` | 核对登录绑定或提示权限限制 |
| `402` | `INSUFFICIENT_BALANCE` | 提示余额不足 |
| `404` | `TASK_NOT_FOUND` / `REQUEST_NOT_FOUND` | 核对标识与账号，执行结果未知时按原幂等键处理 |
| `409` | `QUOTE_EXPIRED` / `PRICE_CHANGED` / `IDEMPOTENCY_CONFLICT` | 重新报价或核对原请求，依据错误码处理 |
| `422` | `MODEL_UNAVAILABLE` / `UNSUPPORTED_CAPABILITY` / `INVALID_PARAMETERS` | 刷新目录、重选模型或修正参数 |
| `429` / `503` | `RATE_LIMITED` / `UPSTREAM_UNAVAILABLE` | 尊重 `Retry-After`，重试时沿用原执行标识 |

## 接入计划

1. **打通登录和账户绑定。** 确认账号来源、稳定主体 ID、部署形态和安全存储位置。在现有 `Channel` 的身份与业务渠道边界接开户和绑 Key，先核验首次登录、并发登录、失败重试和换号隔离。[渠道契约](../apps/server/src/utils/channel/types.ts)
2. **接入模型目录和画布选择。** 中转站目录适配到现有 `/api/ai/models` 与 `/api/ai/media/models`。复用节点模型选择器，按能力过滤和供应方分组，依据目录生成比例、分辨率、时长、张数或音色选项。旧选项按显式映射兼容。[图片生成节点](../packages/nodes/imageGenerationNode/src/index.vue)
3. **接入执行并核对账单。** 在现有文本／Agent 与媒体入口适配中转站。媒体任务保存中转站任务 ID 以恢复查询。启用中转站模式时，全链路只由中转站结算，包含 Agent 工具、单 Agent、A2A、MCP 转发及已授权的多租户模型入口。浏览器语音识别目前使用宿主能力，若要求全部归集，文件转写改用 `speechToText`，实时听写另行确认流式协议或改成录完上传。最后按真实使用场景联调切换账号、刷新目录、六类基础能力、下架重选、断线恢复和重复提交只生成／扣费一次。[文本执行](../apps/server/src/utils/ai/index.ts) · [Agent 配置](../apps/server/src/agent/runtime/model.ts) · [媒体任务](../apps/server/src/utils/media/tasks.ts) · [多租户网关](../packages/multiTenant/gateway/index.ts) · [浏览器语音识别](../packages/asr/src/index.ts)

联调前确认两项。第一，采用 Toonflow 云账号还是本地多租户账号作为身份源，以及中转站是否已有可复用的开户和签发接口。第二，中转站现有推理协议、模型能力样例、计费口径和媒体保留窗口，由双方据此确定接口映射与验收范围。
