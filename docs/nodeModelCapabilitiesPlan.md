# 节点模型分类与选择开发计划

## 1. Requirement Understanding

用户在每个节点中只看到当前账号有权限、符合当前操作、已经接通执行的模型。下拉框平铺显示模型名称，移除供应商分组、供应商名称与供应商图标。后台保留来源与路由身份，继续使用当前用户在 New API 绑定的专属 Key 鉴权和计费。

验收目标包括文本节点选择文本模型、文生图选择文生图模型、图生图选择图像编辑模型、视频节点根据输入选择文生视频或图生视频模型、朗读选择 TTS 模型。

## 2. Assumptions and Open Questions

- 默认“可用”表示用户权限允许、渠道启用、满足输入要求且执行适配已上线。目录不主动发起收费探测。
- 零积分账号可以查看模型，生成时由 New API 校验余额。
- 节点收到新素材或切换生成模式后重新过滤模型，不擅自替换用户原有选择并自动生成。
- 不同模型支持的参考图数量、首尾帧、蒙版、时长、声音等约束必须保留。
- 自定义模型别名的真实能力无法可靠地从名称推导，需要管理员配置。已有默认文本配置兼容策略需在 Task 1 明确，禁止把所有默认 OpenAI 端点直接认定为文本能力。
- 当前只确认本地已配置的三个模型，媒体模型的实际协议与参数需在 Task 2 按渠道配置核对。不能承诺所有厂商采用同一种媒体协议。

## 3. Repository Reconnaissance

- 已读取 Toonflow-app/AGENTS.md、new-proxy/AGENTS.md 与当前二期计划。
- 已盘点 packages/nodes 下十类节点，检查 nodeAi、媒体目录、New API 目录和共享选择器。
- 当前工作区已有未提交修复，开发时保留这些修改，单独识别本计划产生的变更。
- 已有检查入口包括 apps/server 的 bun run routes、bun run typecheck，以及 apps/web 的 bun run typecheck。当前服务端类型检查受缺失 .hutch/devkit 类型文件影响。
- 本计划没有调用收费模型，没有新增测试文件。

## 4. Existing Architecture

已观察到的调用路径如下。

- 文本模型通过 /api/ai/models 返回，utils/ai/index.ts 负责目录和文本执行。
- New API 目录在 controller/model.go 的 ListToonflowModels 中生成，目前仅提供文本能力。
- 媒体节点通过 /api/ai/media/models 获取 utils/media/generation.ts 的 listMediaModels，当前主要按 image、video、audio 分类，数据来自已安装的供应商适配。
- packages/nodeScaffold/src/nodeAi.ts 提供身份、目录与生成 API。modelCatalog.ts 的缓存目前只有 language 和 media 两类。
- packages/nodeShared/src/components/modelSelect.vue 提供共享选择器，实际选项与供应商分组主要由各调用组件生成。
- 视频生成已有 text、singleImage、startEndRequired 等模式约束。能力分类必须衔接这些模式。

节点盘点与拟定能力映射如下。一个节点中的不同操作分别匹配。

| 节点目录 | 操作 | 所需能力 |
|---|---|---|
| textNode | 生成文本 | textToText，附图片时需图像理解 |
| imageGenerationNode | 无参考图生图、参考图编辑、局部重绘 | textToImage、imageToImage、imageInpainting |
| imageNode | 素材显示、变体生成 | 显示无需模型，变体使用 imageToImage |
| videoGenerationNode | 纯文本生成、单图生成、首尾帧生成 | textToVideo、imageToVideo、firstLastFrameToVideo |
| videoNode | 视频素材播放与编辑 | 基础操作无需生成模型，附属 AI 操作按实际调用单独登记 |
| audioGenerationNode | 文本朗读、其他声音生成 | textToSpeech、textToAudio 分开处理 |
| audioNode | 音频素材与附属转录 | 素材操作无需模型，远程转录需 speechToText |
| frameAnalysisNode | 本地切镜、AI 辅助拉片 | 本地切镜无需模型，AI 分析按实际帧输入需图像理解 |
| director3dNode | 本地三维编辑、截图辅助生成 | 本地编辑无需模型，图像生成或图像理解按实际请求分开 |
| trumanMap | 文本生成、Agent 对话 | textToText，工具调用需 tools，图片输入需图像理解 |

## 5. Relevant Files

| 路径 | 状态 | 职责 |
|---|---|---|
| new-proxy/model/model_meta.go | 已有 | 模型元数据与名称匹配 |
| new-proxy/controller/model_meta.go | 已有 | 元数据管理接口 |
| new-proxy/controller/model.go | 已有 | 用户可访问模型过滤与 Toonflow 目录 |
| new-proxy/router/relay-router.go | 已有 | Toonflow 执行接口与计费链路 |
| new-proxy/web/src/features/models | 已有 | 管理员模型配置 |
| Toonflow-app/apps/server/src/utils/newApiAccount.ts | 已有 | 账号会话、目录与受管请求 |
| Toonflow-app/apps/server/src/utils/ai/index.ts | 已有 | 文本目录与执行 |
| Toonflow-app/apps/server/src/utils/media/generation.ts | 已有 | 媒体目录和任务执行 |
| Toonflow-app/packages/nodeScaffold/src/nodeAi.ts | 已有 | 通用请求类型、身份和生成 |
| Toonflow-app/packages/nodeScaffold/src/modelCatalog.ts | 已有 | 目录缓存和状态广播 |
| Toonflow-app/packages/nodeShared/src/components/modelSelect.vue | 已有 | 共享选择器 |
| Toonflow-app/apps/web/src/components/modelPopover.vue | 已有 | 首页与 Agent 模型选择 |
| Toonflow-app/packages/nodes | 已有 | 十类节点及其操作能力声明 |

新增模块和持久字段的最终名称在 Task 1 确定，遵循小驼峰规范。

## 6. Existing Patterns to Reuse

复用 New API 当前的账号、分组、渠道可用性、Key 模型白名单与计费检查。复用 Toonflow 的媒体持久任务、取消、恢复、结果落盘和模型身份，不重新搭建任务系统。能力过滤集中在公共目录逻辑中，各节点声明操作需求。

## 7. Impact Analysis

涉及 New API 模型元数据与管理 UI、目录契约、Toonflow 文本与媒体适配、共享选择器和节点调用方。供应商身份仍用于后台路由与历史选择恢复，用户界面显示模型名称。新媒体协议会影响参数校验、上传、任务状态查询、取消及扣费对账，需要逐类验收。

## 8. Proposed Architecture

New API 保存模型能力与约束，结合当前用户的分组、专属 Key、启用渠道生成授权目录。Toonflow Server 再与已经上线的执行适配取交集，节点按当前操作和输入要求筛选，最后以平铺列表显示。

可选集合 = 用户有权限的模型 ∩ 当前操作所需能力 ∩ 输入约束匹配 ∩ 已接通的执行适配。

能力使用数组，同一模型可以同时支持文生图和图生图。图像理解属于文本输出能力，不能与图像生成混为一类。Agent 的工具调用能力独立声明。

界面选择同名模型时使用 New API 的公开模型 ID 辅助区分，避免展示供应商。同一个公开模型 ID 由 New API 路由到多个渠道时只显示一次。

## 9. Data / API Changes

- 扩展现有 New API Toonflow 模型目录，保留 model_id、display_name、protocol，补充能力数组、输入输出模态与模式约束。
- 约束包含参考图数量、蒙版、首尾帧、时长、尺寸、比例、声音等，沿用已有 mode、rules、voices 表示方式，必要差异由服务端适配。
- 扩展现有 /api/ai/models 和 /api/ai/media/models 的响应字段，保留现有数组与错误状态契约。
- 首版缓存完整的已授权目录，在共享层本地过滤，避免每次切换模式触发上游请求。如果以后增加查询参数，缓存键必须同时包含能力及模式。
- 新增能力配置需由 New API 管理界面维护，与渠道适配可执行能力校验，禁止单靠模型名称猜分类。
- 服务端生成时重新校验权限、能力和参数，拒绝伪造的模型 ID、操作类型或不符合输入要求的请求。
- 媒体任务 ID 与当前用户绑定，查询、取消、下载和恢复均需鉴权。

## 10. Dependency Graph

Task 1 → Task 2 → Task 3 → Task 4 → Task 5 → Task 6 → Task 7

## 11. Implementation Tasks

### Task 1: 锁定能力与节点操作契约

- 目标：形成完整的节点操作与能力映射。
- 涉及文件：nodeAi.ts、媒体运行时类型、各节点调用入口、model_meta.go。
- 修改内容：核对附属操作与实际输入，确定能力、约束和版本兼容规则。
- 依赖：无
- 验收标准：十类节点每项调用都有能力要求，本地操作标记为无需远程模型。
- 验证方式：逐一对照目录、生成入口和输入处理。
- 风险与回滚：仅增加兼容字段，保留现有选择身份。

### Task 2: New API 维护能力并返回授权目录

- 目标：管理员可配置能力，用户只能读到有权限的模型。
- 涉及文件：model_meta.go、controller/model_meta.go、controller/model.go、web/src/features/models。
- 修改内容：增加能力配置及约束校验，沿用分组和 Key 白名单过滤，明确默认模型迁移规则。
- 依赖：Task 1。
- 验收标准：多能力模型可声明多个操作，未知能力不会被错误开放，零积分仍能查看。
- 验证方式：两名用户、不同分组和白名单对照目录。
- 风险与回滚：配置可回退，旧字段继续可读。

### Task 3: Toonflow 统一目录与共享过滤

- 目标：节点使用一致的授权目录和能力判断。
- 涉及文件：newApiAccount.ts、utils/ai/index.ts、utils/media/generation.ts、modelCatalog.ts、nodeAi.ts。
- 修改内容：适配文本及媒体目录，公共过滤器支持能力集合和素材约束，保留账号切换失效与并发合并。
- 依赖：Task 2。
- 验收标准：无权限、能力不符或执行未接通的模型不会进入选项，旧账号响应不能覆盖新账号。
- 验证方式：切换账号、停用 Key、改变素材和生成模式。
- 风险与回滚：按执行类别开放目录，缓存仅承担展示。

### Task 4: 接通图片生成与编辑

- 目标：文生图、图生图与重绘模型可实际执行并计费。
- 涉及文件：new-proxy/router/relay-router.go、Toonflow 媒体适配、generation.ts、imageGenerationNode、imageNode 变体操作。
- 修改内容：针对实际渠道协议接入生成、参考图和蒙版，复用任务恢复及素材落盘。
- 依赖：Task 3。
- 验收标准：按输入正确筛选，生成记录归属当前用户，重复提交及恢复不重复扣费。
- 验证方式：每种已开放模式完成一次生成、取消和恢复对账。
- 风险与回滚：未验收模式不开放，已提交任务保留原执行数据。

### Task 5: 接通视频模型与模式

- 目标：视频节点按文本、单图及首尾帧要求展示可执行模型。
- 涉及文件：New API 视频路由、Toonflow 媒体适配、videoGenerationNode 及模式设置。
- 修改内容：适配异步提交、用户归属、状态查询、取消和结果下载，衔接现有 mode 约束。
- 依赖：Task 4。
- 验收标准：首尾帧不出现在仅支持单图的模型中，用户不能查询他人任务。
- 验证方式：按可用渠道逐模式联调并核对失败、恢复和计费。
- 风险与回滚：长任务按原路由继续恢复，停止开放新提交不丢任务。

### Task 6: 接通语音及文本多模态能力

- 目标：区分 TTS、其他声音生成、转录、图像理解和 Agent 工具调用。
- 涉及文件：New API 对应执行路由、Toonflow 媒体适配、audioGenerationNode、nodeAi.ts、文本 Agent 入口。
- 修改内容：按实际语音协议接入，保留本地转录路径，文本执行校验图像和工具能力。
- 依赖：Task 5。
- 验收标准：朗读不显示纯音乐模型，图像分析不显示纯文本模型，工具调用按模型声明开放。
- 验证方式：语音、图像输入和工具调用分别联调并对账。
- 风险与回滚：协议未支持时保持该能力不可选。

### Task 7: 平铺模型选择并覆盖所有节点

- 目标：所有相关选择器只显示模型，不显示供应商。
- 涉及文件：modelSelect.vue、modelPopover.vue、modelLabel.vue、各节点及 trumanMap 的模型选项生成处。
- 修改内容：移除供应商分组与图标，按公共过滤结果生成选项，模式变化时提示无效选择和重新选择。
- 依赖：Task 6。
- 验收标准：首页、Agent、画布节点行为一致；同名模型可区分；空列表准确说明登录、权限、能力或服务错误。
- 验证方式：按节点矩阵逐项人工验收，已有画布打开后可恢复原模型身份。
- 风险与回滚：保留保存的来源和模型 ID，选择器变更不重写历史画布。

## 12. Test Plan

开发执行现有类型检查和构建入口，遵守 Toonflow 不新增测试模块的约定。人工验收覆盖正常生成、零积分浏览、余额不足、无权限、停用 Key、账号切换、模式切换、参考图不足、取消与恢复、媒体异步失败、重复扣费以及旧画布恢复。每类模型从目录到执行再到 New API 使用日志完成闭环。

## 13. Risks / Edge Cases

模型名称和通用 OpenAI 端点不能证明能力。能力声明与实际渠道不一致时服务端必须拒绝错误参数。视频和图片任务可能使用不同协议。供应商信息隐藏后依然需要稳定后台身份。同名模型、模型下架、权限变化和在途任务必须有明确状态，不能静默换模型或换计费来源。

## 14. Rollback / Compatibility

保留 providerId、modelId、routeId 的身份与旧画布格式。旧本地配置继续可解析，受管请求失败不得自动改走另一收费来源。新增能力和执行适配按类别开放及关闭，已提交媒体任务继续使用提交时的任务信息恢复。

## 15. Implementation Order and Checkpoints

- Task 1–2 后确认节点矩阵、能力配置入口和两用户权限目录。
- Task 3–4 后验收文本与图片目录、生成及扣费，再进入视频适配。
- Task 5–6 后验收视频、语音和多模态的任务归属与计费。
- Task 7 后按十类节点完成全量人工验收，检查供应商信息已从模型选择中移除。

## 16. Approval Gate

- Status: Pending review

计划等待确认，本轮仅新增计划文档。
