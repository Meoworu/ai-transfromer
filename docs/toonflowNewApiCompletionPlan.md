# Toonflow × New API 后续开发与收尾计划

更新日期：2026-11-29。状态：开发中，Task 1 基线核对完成。

本计划接续 [二期计划](toonflowNewApiPhase2Plan.md)与[节点能力计划](nodeModelCapabilitiesPlan.md)，以当前代码为起点，不重做已有接入。后续执行顺序和收尾标准以本文为准；旧文档保留需求背景。

## 1. Requirement Understanding

目标：用户使用 New API 账号登录 Toonflow 后，在各节点选择本人有权限且适合当前操作的模型，生成请求通过 New API 鉴权、路由和计费。

本轮范围：整理反重力留下的改动，收尾模型目录、文本与 Agent、图片、视频、语音朗读和转录，验证权限及账单，形成可提交的版本。

完成标准：每个开放能力至少有一个实际渠道完成“选择模型 → 执行 → 获取结果 → 查询对应账单”的闭环；未验证或不支持的模式不能作为已可用能力开放。零额度用户仍可登录、查看目录，生成时返回余额不足。

暂缓：音乐生成、任意厂商全协议兼容、批量新增更多模型、多租户扩展。本轮保留现有多租户边界，不修改该体系。

## 2. Assumptions and Open Questions

- 已确认约束：邮箱密码登录，沿用 New API 当前验证策略；不新增首次登录邮箱验证要求。
- 已确认约束：普通模型选项平铺展示名称，不展示供应商分组；后台保留模型来源和身份。
- 默认先验收现有 Vertex AI 渠道及已配置模型，其他厂商按同一验收标准逐个开放。
- 实际项目权限、模型地域和协议支持待运行验证；数据库中有模型不等于上游可调用。
- 收费联调前列出拟用模型、次数和费用上限，取得具体授权；本计划及静态验证不发起收费请求。
- 音乐及其他音频生成是否进入下一轮，不阻塞本轮文本、图片和已支持语音能力收尾。
- 截止日期价格的生效时区需要依据官方条款确认；不得默认使用开发机器时区。

## 3. Repository Reconnaissance

已核对根目录用户规范、两项目 `AGENTS.md`、原开发计划及 `new-proxy/.agents/rules/billing.md`。涉及计费表达式的开发开始前，重新完整读取 `new-proxy/pkg/billingexpr/expr.md`；涉及插件合约前读取 `new-proxy/docs/plugin-api/v1.md`。

Observed：当前主提交为 `44275aa`，工作区有 53 个已跟踪文件修改，另有媒体适配、转录、能力配置等新增文件。已有改动必须保留，先归类再修复，禁止整体回退或直接全部暂存。

Observed：本地数据库 Google 供应商现有 19 个模型，Vertex AI 渠道也有 19 个模型；未发现 `toonflow.model_capabilities` 显式配置。此前添加的数据库配置未被 Git 源码提交覆盖。

证据限制：本轮仅做源码及本地配置盘点，未重新运行完整构建、功能测试或收费生成。此前提到的 Electrobun 类型缺失属于历史阻塞，需在 Task 1 重新确认，不能当作当前唯一错误。

## 4. Existing Architecture

| 链路 | 已观察到的实现 | 收尾状态 |
|---|---|---|
| 账号 | `utils/newApiAccount.ts` 维护服务端会话及受管请求 | 已接入，需回归登录、Key 与缓存 |
| 授权目录 | `controller/model.go` 与 `model/toonflow_capability.go` 生成用户目录 | 有能力与协议字段，部分默认能力依赖名称或标签推断 |
| 能力管理 | `controller/model_meta.go` 和后台模型编辑面板保存能力约束 | 代码已写，本地尚无显式能力配置 |
| 节点选择 | `nodeAi.ts` 提供过滤，首页及多个节点已接入平铺列表 | 待节点矩阵验收 |
| 图片 | `utils/media/newApiProvider.ts` 支持 Gemini 图片及 OpenAI 图片入口 | 待参数、结果、编辑与计费联调 |
| 视频 | 同一适配已有提交、轮询、下载及远端任务 ID 持久化 | 尚未看到上游取消调用，恢复语义待验证 |
| 语音 | 已有 TTS、远程转录及浏览器转录兼容路径 | 通用音频生成仍无独立执行实现 |
| 文本去重 | 原二期计划要求持久执行记录 | 本次搜索未定位到对应受管执行记录，需要确认并补齐 |

Inference：当前更接近“主要代码已写、集成尚待收尾”，不能按旧计划将媒体全部标成未开发，也不能按文件存在将其标为完成。

## 5. Relevant Files

以下路径相对工作区根目录；表中均为已存在文件，包括当前未跟踪的新文件。

| File | Existing or proposed | Responsibility and evidence | Requirement |
|---|---|---|---|
| `Toonflow-app/apps/server/src/utils/newApiAccount.ts` | Existing | 会话、用户目录、受管出站 | 身份与权限一致 |
| `new-proxy/model/toonflow_capability.go` | Existing，未跟踪 | 能力解析、协议与约束 | 准确模型分类 |
| `new-proxy/controller/model.go` | Existing | 用户授权目录 | 权限及可执行交集 |
| `new-proxy/web/src/features/models/components/drawers/model-mutate-drawer.tsx` | Existing | 能力维护入口 | 管理员显式配置 |
| `Toonflow-app/packages/nodeScaffold/src/nodeAi.ts` | Existing | 公共目录过滤与身份 | 各节点行为一致 |
| `Toonflow-app/apps/server/src/utils/media/newApiProvider.ts` | Existing，未跟踪 | 图片、视频、语音协议适配 | 媒体闭环 |
| `Toonflow-app/apps/server/src/utils/media/tasks.ts` | Existing | 本地任务状态及归属 | 恢复、取消与隔离 |
| `new-proxy/router/relay-router.go` | Existing | 受管文本和媒体入口 | 复用鉴权、路由与计费 |
| `Toonflow-app/apps/server/src/utils/ai/transcribe.ts` | Existing，未跟踪 | 远程转录 | 语音识别 |
| `new-proxy/model/model_pricing_config.go` | Existing | 价格验证与版本保护 | 价格变更一致性 |

具体任务列出主要改动文件；运行核对发现额外影响时，先更新任务边界再实施。

## 6. Existing Patterns to Reuse

- 复用 New API 受管 Key、用户分组、模型白名单、渠道分发和现有计费链路，长期 Key 不返回 Toonflow 页面。
- 复用 `filterNodeLanguageModels`、`filterNodeMediaModels` 和 `formatFlatNodeModels`，节点只声明当前操作要求。
- 复用 `utils/media/tasks.ts` 的持久任务和 `resumeTask`，恢复使用原远端任务 ID，不重新提交生成。
- 复用 `model_pricing_config.go` 的校验、版本冲突和定价读取；正式价格更新优先通过既有管理能力。
- 复用现有测试文件和检查入口。Toonflow 不新增测试、自检模块；功能矩阵交由人工和软测验收。

## 7. Impact Analysis

直接涉及目录契约、模型配置、节点过滤、受管请求与媒体任务；间接涉及 Agent、已有画布保存、账号切换及异步素材下载。

数据库新增执行记录时必须覆盖 SQLite、MySQL、PostgreSQL 的真实升级与重复启动验证。若无法完成三库验证，该任务不得标记完成。当前本地模型导入本身不代表支持三库部署。

开发检查可能生成路由及构建产物，须按仓库现有入口生成；本次计划不生成这些产物。上线需要双端版本兼容、配置备份及试点验证。

## 8. Proposed Architecture

```text
New API 账号与专属 Key
  → 用户分组 / Key 白名单 / 启用渠道
  → 显式能力与实际协议支持的交集
  → Toonflow 统一目录
  → 节点按当前素材及操作过滤
  → 服务端重新校验
  → New API 执行、用量结算
  → Toonflow 保存结果或继续查询原任务
```

能力配置负责“能做什么”，执行适配负责“如何调用”，计费配置负责“如何计量”。三者同时满足才开放对应操作。先完成文本和图片的纵向闭环，再进入视频和语音。

对长任务区分“停止等待”和“取消上游”：上游不支持取消时，页面如实提示停止等待后可能继续生成和计费，并允许查询原任务。不得将客户端断开视作退款证据。

## 9. Data / API Changes

- 优先完善现有目录字段 `capabilities`、各媒体协议及约束，不新建平行目录接口。旧画布保留 `providerId/modelId/routeId`。
- 文本去重采用服务端持久执行身份，按用户和逻辑执行唯一；Agent 每轮模型请求有独立子身份。首次请求进入 Relay 后，重复请求不能再次收费生成。
- 拟新增执行记录和状态查询，具体文件及路由在 Task 5 锁定；不得凭空承诺完整流重放。重复、进行中、已完成、结果不可恢复等状态应可区分。
- 媒体查询、恢复、下载、取消统一绑定提交时的用户与任务。账号切换后不得使用新账号继续旧任务请求。
- 价格自动切换优先采用持久的定价变更计划，复用版本保护，启动时补查到期任务；不得仅按月日判断跨年价格。存储位置由 Task 2 核对现有调度设施后确定。
- 不新增注册验证策略、不暴露 Key、不因目录失败改走其他收费来源。

## 10. Dependency Graph

```text
Task 1 → Task 2 → Task 3 → Task 4
Task 4 → Task 5 → Task 6 → Task 7 → Task 8 → Task 9
Task 2、Task 5、Task 6、Task 8、Task 9 → Task 10 → Task 11
```

Task 2 的定价核对先完成；自动切价若暂未验收，到期模型必须停止新生成，不能继续以过期价格开放。

## 11. Implementation Tasks

### Task 1: 固定当前改动与可构建基线

- 目标：明确哪些代码可用、哪些检查被阻塞。
- 涉及文件：`Toonflow-app/apps/server/package.json`、`Toonflow-app/apps/web/package.json`、`new-proxy/web/package.json`、本文档。
- 修改内容：归类现有改动及未跟踪文件；运行既有检查，记录实际失败及归属；只修复阻塞本轮接入的环境或构建问题，不扩大依赖升级范围。
- 依赖：无
- 验收标准：每个检查有结果；缺失生成类型等阻塞有具体解决方式；已有改动未丢失。
- 验证方式：执行第 12 节已发现的类型检查及构建命令，记录命令、退出结果和失败位置。
- 风险与回滚：检查可能产生构建产物，保留原始改动，不使用整体重置。

进度记录（2026-11-29）：保留了原有双项目改动；修复 Toonflow 媒体适配的类型问题、语音配置字段名及受管请求类型。New API Web 类型检查通过（1497 个文件）；Toonflow Server 类型检查现仅剩缺失的忽略目录 `.hutch/devkit/api/config/ElectrobunConfig`，该目录由 Hutch 提供且当前工作区未初始化，不能以临时伪造生成文件代替。Go 后端此前已有测试因沙箱禁止监听 localhost 失败；本轮 `go build ./...` 被沙箱对宿主 Go 构建缓存的访问限制阻断。以上环境阻塞需在可访问 Hutch/Go 缓存的开发环境复核；不影响 New API Web 类型基线。

### Task 2: 统一价格、计量及到期策略

- 目标：任何开放模型都有可验证的美元计费和价格有效期。
- 涉及文件：`new-proxy/model/model_pricing_config.go`、`new-proxy/setting/billing_setting/builtin_billing.go`、`new-proxy/pkg/billingexpr/expr.md`、本文档；持久切价配置拟新增，具体位置实施前确定。
- 修改内容：核对当前管理员价、分组倍率和用量维度；补齐音频输入及缓存价格的可表达性判断；设计带完整生效时间、版本保护及重启补执行的切价机制。先处理 2026-12-01、2027-01-01 到期项。
- 实施发现：New API 的 Google / Vertex Veo 走任务插件，插件上报 `seconds` 用量；`fixed(x)` 是每个成功请求一次的美元价，不能表示表格里的每秒单价。Veo 应使用 `u("seconds") * 单价`，并按分辨率分层；Vertex 的音频/静音价格还需依 `generate_audio` 分开。现有插件兼容校验会拒绝 task 价格中的 `fixed()`，保持该限制，不绕过它。
- 调价计划存储优先复用已有 `Options` 与 `SystemTask`；计划保存完整 UTC 时间戳、应用前模型定价版本及目标价。到期执行需在同一事务内比较版本并写入，版本冲突保留人工价格并记录冲突状态。Google 仅公布日期未注明具体时区，等待明确时区后才写入具体计划时间。
- 依赖：Task 1
- 验收标准：当前价、未来价、时区、应用状态可追踪；重启不漏执行，重复执行不覆盖人工新价格；无法准确计量的能力暂不开放。
- 验证方式：复用既有表达式与定价测试文件，验证上下文边界、缓存、图片数量、视频秒数及价格冲突；真实账单在后续联调核对。
- 风险与回滚：保留管理员覆盖；切换失败需明确告警，并阻止到期模型的新生成，不冻结用户登录。

### Task 3: 落实能力配置与授权目录

- 目标：目录只返回用户有权限、能力准确且协议已接入的选项。
- 涉及文件：`new-proxy/model/toonflow_capability.go`、`new-proxy/controller/model.go`、`new-proxy/controller/model_meta.go`、`new-proxy/web/src/features/models/components/drawers/model-mutate-drawer.tsx`、`new-proxy/web/src/features/models/lib/model-form.ts`。
- 修改内容：核对现有模型逐项声明能力和约束；减少名称猜测误判；确保管理配置与实际渠道协议取交集，未验证模式保持关闭。
- 依赖：Task 2
- 验收标准：文本、图像理解、生图、视频、TTS、STT 可区分；零余额可浏览；停用渠道和 Key 白名单均影响目录。
- 验证方式：使用两名不同权限用户对照目录；复用现有 `toonflow_capability_test.go`、`metadata-editing.test.tsx` 中相关验证。
- 风险与回滚：旧配置有明确兼容策略；通过能力配置关闭单个模式，不删除模型或用户记录。

### Task 4: 收尾节点筛选与账号切换

- 目标：节点只展示符合当前操作的模型，模型选择仅显示名称。
- 涉及文件：`Toonflow-app/packages/nodeScaffold/src/nodeAi.ts`、`Toonflow-app/packages/nodeScaffold/src/modelCatalog.ts`、`Toonflow-app/packages/nodeShared/src/components/modelSelect.vue`、`Toonflow-app/apps/web/src/components/modelPopover.vue`、`Toonflow-app/apps/server/src/utils/newApiAccount.ts`。
- 修改内容：校准公共过滤、目录错误及登录空态；逐项检查已有节点调用方，发现例外时按节点单独修复；无效选择明确提示，不静默换模型生成。
- 依赖：Task 3
- 验收标准：参考图、首尾帧、图像理解及 tools 要求影响列表；切换账号清空旧目录；历史画布可恢复身份。
- 验证方式：人工覆盖文本、图片、视频、音频、拉片、3D 辅助和 trumanMap 的模型入口及素材切换。
- 风险与回滚：保留保存格式；取消展示供应商不改变后台路由身份。

### Task 5: 文本与 Agent 的可靠执行

- 目标：文本流式生成、工具续写与重复请求都有明确行为。
- 涉及文件：`Toonflow-app/apps/server/src/routes/ai/generate.ts`、`Toonflow-app/apps/server/src/agent/runtime/model.ts`、`new-proxy/router/relay-router.go`；拟新增受管执行记录及状态接口，位置实施前锁定。
- 修改内容：确认并补齐持久执行身份和重复提交处理；核对首页、文本节点和 Agent 出站；断流后返回可查询状态，不自动重新调用收费模型。
- 依赖：Task 4
- 验收标准：并发相同逻辑执行只进入一次 Relay；Agent 不同轮次正常执行；账号切换不串账；零余额仅阻止生成。
- 验证方式：授权后完成流式、工具续写、重复提交、断流和余额不足验证；新增持久表须跑三种数据库真实验证。
- 风险与回滚：客户端响应丢失不能保证上游未执行，必须保留不确定状态；按入口关闭新提交，保留执行记录。

### Task 6: 完成图片生成与编辑闭环

- 目标：文生图、图生图与实际支持的局部重绘可生成并正确结算。
- 涉及文件：`Toonflow-app/apps/server/src/utils/media/newApiProvider.ts`、`Toonflow-app/apps/server/src/utils/media/generation.ts`、`Toonflow-app/packages/nodes/imageGenerationNode/src/index.vue`、`Toonflow-app/packages/nodes/imageNode/src/components/imageVariationGenerator.vue`、`new-proxy/router/relay-router.go`。
- 修改内容：核对 Gemini 原生与 OpenAI 图片协议参数、参考图、蒙版、比例、尺寸、返回载荷及落盘；不将提示词引导编辑直接等同原生蒙版能力。
- 依赖：Task 5
- 验收标准：至少一个文生图及一个图生图模型闭环；重绘仅在已验证模式开放；失败和重复提交不产生额外生成。
- 验证方式：授权后生成并对照返回图片、数量、输出 token、用户 Key 及消费记录；无图片、超参考图数和非法尺寸返回明确错误。
- 风险与回滚：关闭单一协议或模式即可回退，保留已生成素材与任务。

### Task 7: 校准视频模型及提交协议

- 目标：视频提交参数与实际插件、渠道能力一致。
- 涉及文件：`Toonflow-app/apps/server/src/utils/media/newApiProvider.ts`、`Toonflow-app/packages/nodes/videoGenerationNode/src/index.vue`、`new-proxy/model/toonflow_capability.go`、`new-proxy/router/relay-router.go`。
- 修改内容：逐模型核对纯文本、单图、首尾帧、时长、分辨率、比例和音轨；用真实插件 schema 计算用量，不能以每次固定价代替每秒价。
- 依赖：Task 6
- 验收标准：不支持的组合在提交前拒绝；返回远端任务 ID 并持久保存；至少一种实际视频模型可提交。
- 验证方式：先核对实际启用插件，再以授权请求检查上游收到的参数及预扣数量；插件确需修改时单列跟进任务并读取插件规范。
- 风险与回滚：不自动扩展插件模型名单；关闭新提交不影响已创建任务查询。

### Task 8: 收尾视频任务恢复与取消

- 目标：长任务跨刷新、重启、取消及账号切换有一致结果。
- 涉及文件：`Toonflow-app/apps/server/src/utils/media/tasks.ts`、`Toonflow-app/apps/server/src/utils/media/newApiProvider.ts`、`new-proxy/router/relay-router.go`。
- 修改内容：验证查询、下载、恢复归属；恢复始终查询原任务；核对各上游取消能力，支持时接入，不支持时明确“停止等待”语义；原任务的结果仍可复查。
- 依赖：Task 7
- 验收标准：重启恢复不会新建上游任务；用户 B 不能访问 A 的任务；重复查询及取消不重复扣费或退款；取消与完成竞态有最终可查询状态。
- 验证方式：在授权视频任务上验证刷新、重启、账号切换、查询失败、完成时取消及结果下载，不为了验证重复发起生成。
- 风险与回滚：上游可能继续收费，不显示虚假退款承诺；保留原路由和任务数据。

### Task 9: 收尾语音朗读与转录

- 目标：TTS 和 STT 分开选型、执行与计费。
- 涉及文件：`Toonflow-app/apps/server/src/utils/media/newApiProvider.ts`、`Toonflow-app/apps/server/src/utils/ai/transcribe.ts`、`Toonflow-app/apps/server/src/routes/ai/transcribe.ts`、`Toonflow-app/packages/nodeScaffold/src/nodeAsr.ts`、`Toonflow-app/packages/nodes/audioGenerationNode/src/index.vue`。
- 修改内容：核对音色、格式、语速、文本及上传限制；远程转录失败不得悄然掩盖权限或计费错误；本地回退策略明确；不把只有 speech 接口的模型声明为音乐生成。
- 依赖：Task 8
- 验收标准：朗读不显示纯音乐模型；TTS 可播放、STT 可返回转录文本；显式选择远程模型时失败行为清楚；不支持的音频缓存计费路径关闭。
- 验证方式：类型检查及人工验证格式、音色、文件边界和本地兼容；授权后核对 TTS、STT 各一条真实消费记录。
- 风险与回滚：保持本地转录可用；独立关闭远程能力，不更改其他节点模型。

### Task 10: 完成回归矩阵与审查

- 目标：将代码存在转为有证据的交付状态。
- 涉及文件：本文档、`Toonflow-app/dev.md`、`new-proxy/dev.md`；缺陷按所属任务文件修复。
- 修改内容：汇总双端构建与功能结果，记录模型、渠道、请求及任务标识、预扣、结算和错误；使用全局 `open-code-review-delegate` 进行代码审查并处理实际发现。
- 依赖：Task 2, Task 5, Task 6, Task 8, Task 9
- 验收标准：开放能力全部通过矩阵；未完成能力明确关闭；无阻塞缺陷；启动和人工验收步骤可复现。
- 验证方式：执行第 12 节矩阵；遵守 Toonflow 不新增测试模块的规则；审查结论与实际运行证据分别记录。
- 风险与回滚：编译通过不替代功能和账单验收；没有上游渠道时标记待验收，不伪造完成。

### Task 11: 分批提交与交付

- 目标：形成可追踪、可恢复的收尾版本。
- 涉及文件：本文档、两项目开发说明及本轮实际改动文件。
- 修改内容：按能力目录、文本可靠性、媒体适配、验收文档等边界选择性提交；补齐未跟踪的必需源码；明确本地数据库配置迁移方式。提交需在用户要求开发交付时执行，本次不提交。
- 依赖：Task 10
- 验收标准：各提交范围清晰；没有凭据、数据库和备份文件进入 Git；版本与配置都能在新环境复现。
- 验证方式：检查最终 diff、提交清单及 Git 状态，隔离环境核对配置导入和启动步骤。
- 风险与回滚：按提交和配置分别回退；保留用户原始修改，不为清空工作区而丢弃无关文件。

## 12. Test Plan

执行目录与已有命令如下。本轮只生成计划，尚未执行这些检查。

| 目录 | 已有命令 | 用途 |
|---|---|---|
| `Toonflow-app/apps/server` | `bun run routes`、`bun run typecheck`、`bun run build` | 路由、服务端类型和构建 |
| `Toonflow-app/apps/web` | `bun run typecheck`、`bun run build` | 宿主界面类型和构建 |
| `Toonflow-app` | `bun run build:nodes` | 节点打包；会重建输出目录，执行前确认产物范围 |
| `new-proxy` | `go test ./middleware ./controller ./model ./service ./router` | 复用原二期计划的后端验证入口 |
| `new-proxy/web` | `bun run typecheck`、`bun run test`、`bun run build` | 模型管理界面和既有回归 |

| 场景 | 预期与证据 |
|---|---|
| 邮箱登录、已有 Key、额度为零 | 可登录并浏览；不反复创建 Key；生成余额校验明确 |
| 两账号、分组、白名单、禁用 Key / 渠道 | 目录和执行权限一致；旧缓存不能覆盖新账号 |
| 文本、工具、图像理解 | 各入口按能力选型并完成执行；工具循环不被误判重复提交 |
| 图片数量、尺寸、参考图和蒙版 | 实际协议符合配置；图片 token 与按张价格使用正确计量 |
| 视频时长、音轨、首尾帧和恢复 | 参数匹配、账单数量正确、原任务可继续查询 |
| 取消与失败 | 区分停止等待、上游取消和退款，不重复提交或结算 |
| TTS、STT、本地兼容 | 选择与执行一致；错误不会被无条件回退隐藏 |
| 到期切价、版本冲突及重启 | 以完整日期切价；预扣与结算沿用同次请求的价格快照策略，不能临时改变在途请求价格 |
| 历史画布与生成素材 | 选型身份保留，旧素材不删除；失败不会覆盖已有结果 |
| 新增持久记录 | SQLite / MySQL / PostgreSQL 实例验证，升级及重复启动有记录 |

## 13. Risks / Edge Cases

| 风险 | 处理 |
|---|---|
| 模型已进渠道，但上游无权限或 ID 不支持 | 配置与执行分别验收，错误不自动换模型 |
| 名称推断能力过宽 | 以明确配置和协议交集校准；真实能力未知时不开放 |
| 本地 DB 写入未刷新运行中缓存 | 重启 New API 后重新读取目录与价格；旧编辑表单不得覆盖新配置 |
| 优惠价到期、进程离线或人工改价 | 持久计划、启动补查及版本冲突处理；到期未切价阻止新生成 |
| 上游受理后本地未保存任务 ID | 不自动重发；保留不确定状态，通过请求标识调查 |
| 图片或视频下载失败但上游已完成 | 重试下载原结果，不重复生成 |
| 工作区存在并行开发改动 | 每个任务开始重新检查状态，不批量覆盖或整体暂存 |

## 14. Rollback / Compatibility

双端先确认目录字段兼容，再开放能力。按能力关闭新提交，保留已提交任务及其查询、下载和对账路径。模型选择格式继续兼容已有画布。

代码和管理员配置分开备份、迁移和回退；不把本地 SQLite 文件提交到 Git。回退价格先核对变更后的新账单，不整体覆盖其他管理员并发配置。遵循 Toonflow 线上文件与数据库保护规范，本计划不授权删除记录或素材。

## 15. Implementation Order and Checkpoints

1. Task 1–3：完成基线、价格及能力目录。
2. Task 4–6：完成节点、文本与图片。
3. Task 7–9：完成视频任务及语音。
4. Task 10–11：完成验收、审查和交付。

### Checkpoint 1: Task 1–3 后

检查结果可追踪；当前价及到期策略明确；用户目录只包含权限允许且能力匹配的条目。

### Checkpoint 2: Task 4–6 后

首页、Agent、文本与图片节点闭环完成，账号切换不串账，重复操作不会重新生成收费。

### Checkpoint 3: Task 7–9 后

视频可按原任务恢复，取消语义清楚，TTS/STT 独立验收；没有真实验收的能力继续关闭。

### Checkpoint 4: Task 10–11 后

检查、人工验收及审查有记录；必需源码和配置迁移说明齐全，提交范围可复查。

后续扩展单列：音乐生成、更多厂商协议、批量模型价格同步增强、多租户接入。不用这些扩展拖延本轮已支持能力交付。

## 16. Approval Gate

- Status: Development in progress
- Blocking decisions: Task 2 按 New API 现有 system-task 调度实现持久价格切换；真实收费联调仍需另行授权。缺少 `.hutch` 的桌面配置类型与 Go 缓存权限是当前本地构建验证限制。
- Application code changed: Yes
- Task 1 已修复类型问题并完成可运行检查；尚未修改数据库、未提交代码。下一步进入 Task 2 价格和到期切换实现。
