# Toonflow 接入 New API 开发计划

## 1. Requirement Understanding

**New API 是唯一的用户系统。** 用户可以从任一项目注册，两个入口都创建同一个 New API 账户。已有 New API 账户可以直接在 Toonflow 使用。两端面向用户的登录统一使用邮箱和密码。注册和登录直接沿用 New API 现有的邮箱、密码、注册邮箱验证及登录安全策略，不额外增加首次登录邮箱验证。

首期交付注册、登录、会话与专属 API Key 绑定。后续接通按能力分类的模型目录、画布选型和模型计费。Toonflow 负责创作与工作区，New API 负责账号、模型权限、转发及计费。

## 2. Assumptions and Open Questions

- 一期面向独立模式下的 Toonflow 用户入口。现有超管控制、实验性多租户工作区授权与 New API 普通用户身份是不同的权限域。若要让现有多租户成员使用 New API 登录，需另行确定成员与项目权限如何认领。
- 不新增首次登录邮箱验证，不改 New API 现有注册和登录策略。New API 关闭邮箱验证时，Toonflow 使用邮箱作为 New API 用户名；New API 用户名上限为 20 字符，因此较长邮箱需先在 New API 开启其现有邮箱验证配置才能注册。
- 开放 Toonflow 注册前需确认 New API 服务地址和注册开关。只有 New API 开启邮箱验证时，才依赖其 SMTP 与发件人配置。
- 旧 Toonflow 云账号与 New API 账号没有已核实的对应关系。旧创作项目继续按已有工作区打开。旧钱包余额、订单、账户数据的迁移范围待另行确定。

## 3. Repository Reconnaissance

- 两侧的 `AGENTS.md` 约束已纳入计划。New API 的认证变更需按适用的 ASVS 控制验证，数据库变化需对真实 SQLite、MySQL 和 PostgreSQL 做新库与升级回归。 [认证与数据库约定](../new-proxy/AGENTS.md)
- 当前本机 New API 状态接口显示注册和密码登录已开启，邮箱验证关闭。New API 只在邮箱验证开启时保存独立邮箱字段；关闭时 Toonflow 以邮箱作为 New API 用户名，并在账号摘要中将该用户名作为邮箱标识。 [注册实现](../new-proxy/controller/user.go#L217)
- Toonflow `/api/account/*` 后端适配已接入登录、注册、会话续期、退出和 New API 原有 TOTP 挑战；登录后会尝试确保 New API 中存在用户专属 Toonflow Key。受管 Key 与两端端到端联调尚未完成。Server 与 Web 类型检查目前被缺失的本地 Electrobun DevKit 类型阻断。 [账号适配](../Toonflow-app/apps/server/src/utils/newApiAccount.ts) · [账号表单](../Toonflow-app/apps/web/src/components/settings/panels/account/index.vue)
- 已有命令包括 Toonflow 的 `bun run --cwd apps/server routes`、`bun run --cwd apps/server typecheck`、`bun run --cwd apps/web typecheck`、`bun run build:server`，以及 New API 的 `make test` 和 `go test ./controller ./service ./model ./router ./middleware`。在两个本地服务使用不同端口的情况下联调，New API 可用 3000，Toonflow 可用 3301。 [Toonflow 本地开发](../Toonflow-app/dev.md) · [New API 本地开发](../new-proxy/dev.md)

## 4. Existing Architecture

- **Toonflow。** 首次引导、设置账号页和首页账号菜单使用旧 `toonflowAccount`。旧账号页将云 Token 保存到应用设置，部分旧余额、供应商和插件依赖该 Token。新入口需要接独立的服务端会话状态。 [账号页](../Toonflow-app/apps/web/src/components/settings/panels/account/index.vue#L324) · [首页账号菜单](../Toonflow-app/apps/web/src/pages/home/homeAccount.vue#L45)
- **New API。** `POST /api/user/login` 目前查用户名或邮箱。注册验证码服务和安全的邮箱换绑流程已经存在。登录验证策略目前包含 TOTP 和 Passkey。成功登录会返回用户 ID 和短期访问令牌，并通过 HttpOnly Cookie 设置刷新令牌。 [登录](../new-proxy/controller/user.go#L53) · [邮箱换绑](../new-proxy/service/email_binding.go) · [会话](../new-proxy/service/auth_session.go)
- **Key 和模型。** `/api/token` 按当前用户创建和读取 Key。现有接口可创建多条 Key，需要为 Toonflow 增加幂等绑定。 `/v1/models` 根据 Key 与分组列出模型，端点类型只能提示协议，文生图、图生图及视频参考方式等需要更明确的元数据。 [Key 实现](../new-proxy/controller/token.go#L299) · [模型列表](../new-proxy/controller/model.go#L233)

## 5. Relevant Files

| 位置 | 状态 | 用途 |
| --- | --- | --- |
| [New API 登录与注册](../new-proxy/controller/user.go)、[API 路由](../new-proxy/router/api-router.go)、[登录校验](../new-proxy/controller/login_verification.go) | 已有 | 两端共用的邮箱登录、注册和挑战 |
| [登录策略与挑战](../new-proxy/service/login_verification.go)、[AuthFlow](../new-proxy/model/auth_flow.go)、[用户会话](../new-proxy/model/user_session.go) | 已有 | New API 登录挑战过期、消费及会话建立 |
| [New API 前端认证模块](../new-proxy/web/src/features/auth)、[Toonflow 账号页](../Toonflow-app/apps/web/src/components/settings/panels/account/index.vue) | 已有 | 邮箱表单、验证码、登录状态 |
| [Toonflow 账号适配](../Toonflow-app/apps/server/src/utils/newApiAccount.ts)、[账号路由](../Toonflow-app/apps/server/src/routes/account) | 未完成 | 代理 New API 账号接口，服务端托管会话 |
| [New API Key 模型](../new-proxy/model/token.go)、[迁移入口](../new-proxy/model/main.go) | 已有 | 受管 Key 签发、归属、迁移；绑定模型拟新增 |
| [Toonflow 共享目录](../Toonflow-app/packages/nodeScaffold/src/modelCatalog.ts)、[节点选择器](../Toonflow-app/packages/nodeShared/src/components/modelSelect.vue)、[媒体任务](../Toonflow-app/apps/server/src/utils/media/tasks.ts) | 已有 | 模型目录、输入筛选、后续执行适配 |

## 6. Existing Patterns to Reuse

- 邮箱使用 New API 既有的规范化、注册、SMTP 和重置密码。注册邮件仅在 New API 当前配置要求时发送；登录复用现有挑战，不增加邮件首登验证码。
- 复用 New API 的 `UserAuth`、会话续期、注销与 `authVersion` 失效规则。TOTP／Passkey 要求完全遵循 New API 当前行为。
- 复用 New API 的 Key、用户分组、额度和现有 Relay 计费。Toonflow 继续沿用现有 AI 目录、生成接口和画布选择器。旧 [中转接口草案](../Toonflow-app/docs/modelRelayApi.md) 的模型能力和媒体任务可作参考，账号部分以本计划为准。

## 7. Impact Analysis

- New API 的登录、注册、邮箱变更、会话与 Token 管理会受影响，需要同时验证控制台与 Toonflow。密码登录的现有用户名调用方和无邮箱管理员需要在切换前迁移。
- Toonflow 的首次引导、设置账号页、首页账号菜单、登录态恢复与退出需要统一接入。旧官方云余额、充值、任务历史、模型安装与插件凭据使用独立的旧 API，切换后账号界面应只显示已接通的 New API 数据。
- 默认以单实例受控 Toonflow Server 完成首期联调。现有会话适配尝试把凭据保存在进程内，服务重启会要求重新登录。多实例上线需事先接共享会话存储，并验证上游刷新令牌的并发轮换与失效。
- 只在阶段一切换账号。模型切流按单独开关分阶段开始，避免账号切换与扣费来源变更同时上线。

## 8. Proposed Architecture

```text
Toonflow 邮箱表单 → Toonflow Server → New API 注册／登录／登录验证
New API 控制台  ─────────────────→ 同一组 New API 接口
                                          ↓
                                  New API user.id
                                          ↓
                             账户专属 Toonflow API Key
```

**注册。** Toonflow 提交邮箱、密码及 New API 当前配置要求的验证码。邮箱验证关闭时，New API 不保存独立邮箱字段，注册用户名使用邮箱（受 20 字符限制）；启用验证时，New API 保存已验证邮箱，Toonflow 使用由邮箱摘要生成的内部用户名。用户 ID、额度和分组全部来自 New API。已存在账号按 New API 登录／找回密码流程处理。

**首次登录。** 两个项目调用同一个邮箱密码认证入口。注册和登录完全复用 New API 现有服务端流程及其配置，包括可选注册邮箱验证码、登录挑战、TOTP、Passkey、会话和限流。Toonflow 只传递所需输入并呈现已有流程状态，不增加新的首登验证规则。

**会话。** Toonflow Server 调用 New API，向页面只返回当前用户摘要和流程状态，通过独立的 HttpOnly Cookie 标识本地会话。上游凭据留在服务端。刷新、注销、旧会话失效和账号切换都由后端验证，页面清理当前用户数据和目录缓存。部署使用固定 New API 服务地址，远端走 HTTPS，本地联调使用回环地址。服务端不得转发请求提供的任意目标地址。

**Key。** 首次成功建立 New API 用户会话后，Toonflow Server 调用受 New API 登录会话保护的幂等接口。New API 用 `user.id` 及唯一 `(user_id, integration_id)` 绑定保证每人一把 Toonflow Key，创建 Key 和绑定同一事务提交；重复调用复用已有 Key，删除后下次登录可重新开通。响应仅含 Key ID 和状态，不含明文 Key。Key 分组跟随 New API 用户分组，停用 Key 不因再次登录恢复。

**执行。** 后续在 New API 增加面向已认证 Toonflow 会话的模型入口，在 New API 内部解析绑定 Key 并沿用现有 Relay 授权、限流和结算。这样分发端也可以调用模型，长期 Key 留在 New API。用绑定后的 Key 对应权限计算目录。用户所属模型和账单用同一 ID 贯穿。

## 9. Data / API Changes

| 契约 | 现有基础与计划变更 |
| --- | --- |
| New API 注册 | 复用 `GET /api/verification` 和 `POST /api/user/register`。验证码是否必需以及邮件投递完全由 New API 当前邮箱验证配置决定；关闭验证时邮箱作为用户名，开启时使用符合用户名限制的内部用户名并由 New API 保存已验证邮箱。 |
| New API 登录 | 复用 `POST /api/user/login` 的响应契约，邮箱查询使用归一化后精确匹配。保留迁移窗口内的兼容控制，普通用户入口完成迁移后收敛至邮箱。 |
| New API 登录策略 | 不新增接口或数据字段，复用现有登录、注册、邮箱验证码及安全挑战。 |
| Toonflow 账号 | 完成 `/api/account/{config,register,sendCode,login,verify,session,logout}`，按需要增加重发路径。给页面的业务状态包括待验邮、待其他验证、已登录和服务不可达。 |
| New API 受管 Key | 拟新增 `PUT /api/user/self/integrations/toonflow/token`，以已验证会话鉴权。请求无需传用户 ID。响应只给 `keyId`、`status` 等摘要。绑定表拟使用联合唯一约束并原子创建。核对面板明文读取、批量获取和导出路径对受管 Token 的披露规则。 |
| 后续模型目录 | 拟新增用户级能力目录，保留现有 `/v1/models` 的权限过滤。目录返回稳定模型 ID、供应方、能力数组和各能力的输入限制及参数。Toonflow 映射至现有文本／媒体目录。 |

认证与 Key 接口响应设 `Cache-Control: no-store`，日志保留请求标识和必要操作结果。审计排除密码、验证码、可用令牌和完整 Key。结合仓库要求映射适用的 ASVS 控制并记录验证证据。 [OWASP ASVS 5.0.0](https://asvs.owasp.org/) · [认证指南](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) · [会话指南](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

## 10. Dependency Graph

```text
Task 1 → Task 2 → Task 3
Task 2、Task 3 → Task 4
Task 2 → Task 5
Task 4、Task 5 → Task 6
Task 6 → Task 7
Task 7 → Task 8
Task 7 → Task 9
Task 8、Task 9 → Task 10
```

## 11. Implementation Tasks

### Task 1: 接入 New API 现有注册策略

- 目标：Toonflow 复用 New API 当前注册配置，不额外改变邮箱验证策略。
- 涉及文件：Toonflow `apps/server/src/utils/newApiAccount.ts`、账号路由和账号页。
- 修改内容：读取 New API 注册和邮箱验证开关；验证开启时复用现有验证码接口并生成符合 New API 用户名限制的内部用户名，关闭时用邮箱作为用户名并服从其长度限制。
- 依赖：无
- 验收标准：开启验证时错误或过期验证码被 New API 拒绝；关闭验证时无需发验证码；两种设置下创建的账号都能用邮箱登录且重复用户名被拒绝。
- 验证方式：在隔离环境切换 New API 现有邮箱验证设置，检查注册响应、用户记录和登录。
- 风险与回滚：按 New API 注册开关关闭 Toonflow 注册入口，保留账号数据。

### Task 2: 在 Toonflow 接入 New API 邮箱登录

- 目标：两个项目共用同一邮箱登录规则，按 New API 当前安全策略通过认证后建立会话。
- 涉及文件：Toonflow `apps/server/src/utils/newApiAccount.ts` 和账号路由。
- 修改内容：调用现有登录接口，以邮箱作为用户名或查询字段；沿用 New API 当前 TOTP／Passkey 挑战、会话及限流行为，不增加首次登录验证。
- 依赖：Task 1
- 验收标准：密码错误不能建立会话；New API 已启用的登录挑战仍有效；任一端注册的账号能在另一端使用相同邮箱和密码登录。
- 验证方式：覆盖 New API 原有密码登录、挑战和会话流程，并联调 Toonflow 登录与会话恢复。
- 风险与回滚：按入口回滚，保留用户、Key 和历史账单。

### Task 3: 保持 New API 现有认证入口

- 目标：确认 New API 控制台注册与登录流程保持现状，Toonflow 创建的账号可由其既有入口使用。
- 涉及文件：New API 现有登录与注册入口，仅作兼容性核对。
- 修改内容：不修改 New API 用户系统、表单或验证策略；核对 Toonflow 提交的数据符合 New API 当前配置。
- 依赖：Task 2
- 验收标准：New API 原有用户仍可按当前入口登录，Toonflow 创建的新用户可通过对应的 New API 登录入口登录。
- 验证方式：在现有 New API 配置下检查注册和登录兼容性。
- 风险与回滚：如接口契约不符，暂缓切换 Toonflow 入口，不修改 New API 策略。

### Task 4: 接通 Toonflow 注册与登录

- 目标：Toonflow 从引导、设置和首页均使用同一 New API 登录状态。
- 涉及文件：Toonflow `utils/newApiAccount.ts`、`routes/account/`、账号页、`pages/hello/index.vue`、`pages/home/homeAccount.vue`。
- 修改内容：完成现有后端适配，接入邮箱注册、登录挑战、刷新和退出。恢复已登录状态只靠服务端会话。替换旧云账号注册登录入口；找回密码仍由 New API 现有入口处理。启用 Turnstile 或仅有 Passkey 的部署需先验证挑战兼容性，保留 New API 安全检查。
- 依赖：Task 2, Task 3
- 验收标准：Toonflow 注册的用户能登录 New API，New API 现有账户能登录 Toonflow；换号和退出清理旧状态；账号操作的出站请求指向配置的 New API。
- 验证方式：跑 Toonflow 路由生成、类型检查、构建和双服务页面联调，覆盖 Cookie 来源校验、刷新并发和上游故障。
- 风险与回滚：先修复或补齐本地 Electrobun DevKit 验证条件。新入口分批切换，保留工作区数据。

### Task 5: 绑定用户专属 Key

- 目标：每个 New API 用户拥有独立、可重复读取状态的 Toonflow 绑定。
- 涉及文件：New API `router/api-router.go`、`controller/token.go`、`model/token.go`、`model/main.go` 和拟新增的集成绑定模型。
- 修改内容：基于当前用户会话做受管 Key 签发，用数据库唯一约束与事务消除重复，保留分组、额度和禁用语义。界面与常规 API 对受管 Key 只展示摘要，核对敏感操作权限。
- 实现状态：New API 新增 `/api/user/self/integrations/toonflow/token`，要求有效 Dashboard 登录会话，按 `(user_id, integration_id)` 原子创建或读取；Toonflow 登录后调用并在账号页显示 Key 状态。数据库迁移和跨项目联调待验证。
- 依赖：Task 2
- 验收标准：重复登录、双设备首次登录、提交后响应丢失重试均只有一条有效绑定。不同账号及指定权限受限模型互相隔离。
- 验证方式：在三种数据库实测并发、重试、停用、用户切换及凭据返回范围。
- 风险与回滚：停用新开通入口，保留已有绑定、Key、用量和账单；停用 Key 使用既有失效逻辑。

### Task 6: 验收一期并切换账号入口

- 目标：注册、首次登录、复登与 Key 归属在同一条跨项目链路可操作。
- 涉及文件：Toonflow 账号适配、账号页和 New API 受管 Key 接口。
- 修改内容：成功登录后尝试确保 Key；开通失败时保留账号会话并提示模型服务待开通，下次有效请求按同一绑定重试。切换前确认管理员账号和 New API 服务地址；启用邮箱验证时核对 SMTP。
- 依赖：Task 4, Task 5
- 验收标准：A 在 Toonflow 注册并登录 New API，B 从 New API 登录 Toonflow，双方会话对应各自 New API 用户 ID。两人各一把 Key，重复登录只复用绑定；受管 Key 可在测试后端查询其可用模型。
- 验证方式：双端浏览器、服务端日志和测试数据库记录交叉核对，验证用户禁用与密码重置后旧会话失效。
- 风险与回滚：按受管部署开关灰度，保留旧账号历史、本地项目和已建立的 New API 映射。

### Task 7: 接模型能力目录与画布选型

- 目标：节点按输入能力列出当前账号可用模型。
- 涉及文件：New API `controller/model.go` 与模型元数据，Toonflow `routes/ai/`、节点目录和共享模型选择器。按目录提供与节点消费分别实现。
- 修改内容：按 Key 权限返回文本、文生图、图生图、文字转语音、文生视频、图生视频能力。支持单模型多能力、后端参数验证和用户级缓存。画布保存稳定模型 ID 和能力。
- 依赖：Task 6
- 验收标准：下拉按能力和供应方筛选，切换账号后不出现旧目录，旧模型无法映射时可重选。
- 验证方式：用不同分组测试用户覆盖六类模式和画布保存恢复。
- 风险与回滚：保留旧选择原值与显式别名，按能力开关切换。

### Task 8: 接通文本与 Agent 计费

- 目标：文本与 Agent 请求走用户绑定 Key 的 New API Relay。
- 涉及文件：Toonflow `routes/ai/generate.ts`、`utils/ai/index.ts`、`agent/runtime/model.ts` 和拟新增的 New API 受管模型入口。
- 修改内容：对接流式响应、工具调用、取消和用量归属。复用 New API 计费，处理断线后未知结果与请求幂等。受管模型的旧 Toonflow 本地扣费不参与这条链路。
- 依赖：Task 7
- 验收标准：账单归属提交用户；受控重试不会盲目再次提交；同一次执行只计费一次。
- 验证方式：真实测试渠道核对流式输出、取消、断线和用量日志。
- 风险与回滚：按文本入口逐步切流，保留已产生的账单查询。

### Task 9: 接通媒体任务与计费

- 目标：图片、语音和视频从中转站返回结果并正确计费。
- 涉及文件：New API `router/task-router.go`、渠道插件、Toonflow `routes/ai/media/` 和 `utils/media/tasks.ts`。
- 修改内容：对接素材、提交、状态、产物与支持的取消方式。保存中转任务 ID，使用原任务恢复查询。补齐能力需要的报价和执行幂等。
- 依赖：Task 7
- 验收标准：五类媒体能力各有可用测试渠道，结果可保存到工作区，断线恢复不重复提交或收费。
- 验证方式：逐类实测生成、状态轮询、结果重取、余额不足、取消与跨账号任务隔离。
- 风险与回滚：已提交任务按原渠道继续查询。按模型能力分批开放。

### Task 10: 核对模型调用覆盖

- 目标：已纳入受管部署的模型入口全部由 New API 处理。
- 涉及文件：Toonflow AI 网关、工具、MCP／A2A、转写与模型直连入口，按入口分批。
- 修改内容：将所有受管入口统一到账号授权、目录和计费。梳理第三方插件、调试和本地直连范围，受管部署中的未支持入口给出明确状态。
- 依赖：Task 8, Task 9
- 验收标准：按各入口审计出站目标、账号归属和唯一扣费；模型下架与旧任务能正确处理。
- 验证方式：场景矩阵覆盖节点、Agent、工具、媒体任务恢复和旧工作区。
- 风险与回滚：按入口回滚，保留未完任务、账号和历史账单。

## 12. Test Plan

| 层级 | 关键场景 |
| --- | --- |
| 认证服务 | 邮箱规范化、用户名兼容迁移、重复注册、密码错误、按当前 New API 配置验证邮箱注册验证码及已有 TOTP／Passkey 登录挑战。验证既有 MFA、密码重置、会话注销与禁用。 |
| 数据库 | 按 New API 规范测试真实 SQLite、MySQL、PostgreSQL。覆盖空库、从最新发布版升级、重复迁移、并发创建、数据与唯一索引保持；若审计表或机制有改动，覆盖独立日志库。 |
| 跨项目 | 两个项目互相注册及登录，同一用户 ID；A/B 账号切换，Key 绑定失败恢复，登录与退出后归属正确；SMTP 不可用、New API 不可达、浏览器跨站请求时返回可解释状态。 |
| 后续模型 | 权限目录、六类画布选项、异步媒体任务状态、跨账号任务、余额不足、用量与扣费、重复生成请求。 |

## 13. Risks / Edge Cases

- **邮箱验证关闭时未存独立邮箱。** 此时 New API 按用户名查找，Toonflow 注册用户名使用邮箱且受 20 字符上限约束；更长邮箱只有在 New API 开启邮箱验证后才能注册。
- **老账号没有邮箱。** 分批引导使用 New API 自身受保护的绑定流程。管理员先验证救援路径，再切普通用户登录方式。历史记录与账户 ID 保持原值。
- **注册邮箱未绑定。** New API 关闭邮箱验证时现有注册处理不保存独立邮箱；Toonflow 以邮箱作为用户名，并在登录摘要中使用该用户名显示邮箱。登录挑战和会话仍由 New API 策略处理。
- **重复 Key 与权限扩大。** 并发依赖数据库约束，受管 Key 沿用账户分组与计费策略。服务端从已验证会话获取用户 ID，Key 暴露范围覆盖普通列表、明文读取、导出和日志。
- **账号切换与模型错扣。** 服务端每次生成绑定本人身份，前端切账号清目录及结果视图；执行中的任务按提交时的账户和权限恢复。
- **媒体协议差异。** 通用任务路由已有提交、查询和产物读取。统一取消、报价、素材和幂等提交的保证需按渠道实测。

## 14. Rollback / Compatibility

上线按 New API 后端兼容迁移、New API 控制台、Toonflow 新账号入口排序。上线前完成管理员邮箱验证和存量账号迁移检查。异常时暂停生效开关及 Key 开通，保留用户、现有 Key 和账单。账号故障与模型故障分别回滚。已提交任务按原渠道和归属查询。历史 Toonflow 工作区和数据继续使用原持久化方式。

## 15. Implementation Order and Checkpoints

1. **Task 1–2，New API 基础验收。** 验证现有邮箱注册、登录和会话流程。
2. **Task 3–4，两端账号验收。** 实测两个入口可交叉注册、登录、退出与找回密码。
3. **Task 5–6，一期完成。** 两个测试账号分别持有自己的受管 Key，重复及并发登录可恢复且只有一条绑定。
4. **Task 7–8，目录与文本验收。** 画布可选、权限准确，文本和 Agent 实际通过中转计费。
5. **Task 9–10，媒体与全量验收。** 逐类验证媒体任务恢复，并完成受管模型入口覆盖。

## 16. Approval Gate

- Status: Pending review
- 实施前核实 New API 测试地址和 SMTP、历史账号邮箱覆盖及管理员迁移路径。
- Application code changed: No。本轮更新计划文档，保留上一轮工作区已有的未完成改动。

