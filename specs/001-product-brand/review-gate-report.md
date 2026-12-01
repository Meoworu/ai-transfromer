# Loomora Studio 品牌改造审查

分支 main，基线 HEAD / fcacbe5aa3afd86aad21baf46f701738f1ca37ed，审查力度 high，使用 Review Gate 内置审查。收集脚本仅比较提交，返回空差异。本次补查工作区品牌实现（21 个已跟踪文件，新增 68 行、删除 220 行）及两个新增 SVG，以功能目录内的界面约定为验收依据。

## Blocking findings

无。

## Advisory findings

| 文件与行 | severity | confidence | category | 触发条件、影响与修复建议 |
| --- | --- | --- | --- | --- |
| Toonflow-app/apps/web/src/pages/home/index.vue:192 | medium | high | bug | 首页读取原 Toonflow 广告接口，只检查目标和正文是否含一个 GitHub 地址。旧官网或社群链接仍可作为 Loomora 推广展示。自有广告源就绪前收起该来源的广告，保留已有自有入口。 |
| Toonflow-app/apps/web/src/components/settings/panels/about/index.vue:131 | medium | high | bug | 桌面更新失败后，结果弹窗仍提供下载按钮。服务端 desktop/index.ts:64 将目标固定为上游 Toonflow 安装包，用户可能安装错误产品。与页内失败提示统一，并核对 App.vue:37 的同类入口。 |
| Toonflow-app/apps/web/src/pages/hello/index.vue:23 | medium | high | bug | 欢迎语与助手提示修改后，现有翻译目录仍按旧中文原文索引。外语界面失去这些消息的译文。同步消息清单与受支持语言的字典，用英语验证欢迎页和画布。 |
| Toonflow-app/apps/web/src/components/agent/conversation/messageList.vue:8 | low | high | bug | 空对话欢迎图标使用 SVG 作为透明度遮罩。新 SVG 有不透明圆角底板，内部字形与底板合并成实心块。直接展示 SVG 或使用透明底字形。 |

本次为静态审查。T012、T013 对应的实际账号与回滚验收仍待完成。

GATE: PASS

## 修复记录

- 首页停止加载旧运营广告，开发预览继续使用 Loomora 自有链接。
- 关于页和启动时的更新失败弹窗不再指向上游安装包。
- 欢迎页与助手的新文案已同步到 22 个语言字典及消息来源清单，英文翻译已运行验证。
- 助手欢迎图标直接显示 SVG，避免不透明底板遮罩造成实心块。
- 修复后 Web 构建通过，`git diff --check` 通过。原有 Electrobun 类型生成文件缺失仍使 `bun run typecheck` 无法完成，实际账号与回滚验收仍按 T012、T013 跟进。

## 模型目录与视频轮询复查

基线 HEAD / d31c28d098de779fd783752edc58014890e1f492，分支 main，力度 high，Review Gate 内置审查。差异脚本只返回已提交范围，本轮补查当前工作区的模型筛选和视频轮询实现。另有 googleModelSync 文件删除，不属于本轮修复范围。

### Blocking findings

- file 为 Toonflow-app/packages/nodeScaffold/src/modelCatalog.ts，line 为 74，severity 为 high，confidence 为 high，category 为 bug。共享目录无条件只保留 providerId=newApi，导致多租户部署的文本、图片、视频和音频模型全部被过滤。服务端在 modelGateway.enabled() 时返回网关目录，packages/multiTenant/gateway/index.ts:328 生成的 providerId 固定为 multiTenant，因而这些账号即使有可用且已授权的模型也会得到空列表。建议根据目录响应的 New API 状态标记区分账号来源，在 New API 账号模式中应用限定，同时保留现有多租户网关目录及节点能力筛选。

### Advisory findings

无。

视频状态读取已兼容顶层和 data 包装，覆盖 New API 专属路由返回的 succeeded/failed/processing 状态。查询与下载超时会进入 interrupted，保留已有远端任务信息供复查。静态检查未发现这部分新的阻断项。git diff --check 通过。实际任务恢复显示尚待验证。

GATE: BLOCKED

### 本轮阻断项修复记录

共享目录现仅在响应带有有效 New API 账号状态时限定 providerId=newApi。多租户响应未带该状态时保留网关目录。已验证 language/media 两类目录在 ok、signedOut、error 及无账号状态四种响应下的筛选结果。节点开发构建与 Web 构建通过，git diff --check 通过。此记录表示修复和验证完成，正式 Review Gate 复查待执行。

## 当前工作区复查（2026-12-01）

分支 main，基线 HEAD / d31c28d098de779fd783752edc58014890e1f492，内置审查，力度 high。脚本的提交范围为空，另行审查工作区。写本报告前已跟踪差异为 12 个文件、增加 33 行、删除 277 行，另有新增 AGENTS.md。googleModelSync 技能及其导入清单在工作区显示为删除。

### Blocking findings

0 项。上轮多租户目录被过滤的问题已修复。静态核对了视频轮询与 New API 两种响应结构。本轮未执行真实视频生成或画布恢复验收。

### Advisory findings

| file | line | severity | confidence | category | 影响与建议 |
| --- | --- | --- | --- | --- | --- |
| Toonflow-app/packages/nodes/trumanMap/src/agentConversation/agentModelPicker.vue | 13 | medium | high | bug | 场景编辑器仍引导用户在 Toonflow 设置添加文本模型，第 21 行还声称其他已配置模型可用。共享目录现在会过滤这些模型。同步这里的空列表和故障提示，指向 New API 账号与目录。 |
| Toonflow-app/apps/web/src/components/modelPopover.vue | 40 | low | high | bug | 新增的账号检查提示缺少语言字典条目，英文环境发生目录错误时仍显示中文。将该句加入宿主消息源及语言字典。 |

git diff --check 通过。前述门禁状态为历史记录，以下为本轮结论。

GATE: PASS

## 当前工作区建议项修复

场景编辑器模型选择器已移除旧 Toonflow 设置引导，空列表提示改为当前无可用模型，并更新 New API 故障提示。宿主模型弹窗的账号检查说明已补入 22 份语言字典及消息来源索引。Truman Map 节点构建、Web 构建、i18n 类型检查和 `git diff --check` 均通过。

## 2026-12-01 模型弹窗修复复查

分支 main，基线 HEAD（d31c28d），内置审查，力度 high。复查前工作区有 36 个已跟踪文件差异（+104/-300）及新增 AGENTS.md。本轮重点核对上次两项建议的源码、节点产物与宿主翻译输出。

阻断项 0，建议项 2。

| file | line | severity | confidence | category | 发现与建议 |
| --- | --- | --- | --- | --- | --- |
| Toonflow-app/packages/nodeScaffold/index.ts | 57 | medium | high | bug | 本地节点未同步。分别解包 build/nodes 与 data/nodes 的 trumanMap.umd.js，开发目录仍含旧的添加文本模型提示和其他模型可用的说明。用 NODE_ENV=dev 构建该节点并核对同步产物。 |
| Toonflow-app/apps/web/src/components/modelPopover.vue | 40 | low | high | bug | 英文下的账号检查说明已正确翻译，但告警标题沿用缺少翻译的消息键。调用实际 translate 函数，参数 503 时标题仍为中文。建议补齐标题模板译文，保留上游原因参数。 |

本轮以编译转换、翻译函数和节点产物核实，未做浏览器手动验收。

GATE: PASS

## 2026-12-01 建议项修复记录

已在 22 份语言字典与消息来源索引补齐“New API 模型暂不可用：{0}”。英文翻译实际输出为“New API models are temporarily unavailable: 503”，其余语言均保留动态错误参数。Truman Map 以 NODE_ENV=dev 构建后，build/nodes 与 data/nodes 文件哈希一致，解包核对均包含新说明且无旧提示。i18n 类型检查、Web 构建和 git diff --check 通过。画布中的实际交互未手动验证。

## 2026-12-01 再次复查

分支 main，基线 HEAD（d31c28d），力度 high，内置审查。差异脚本仅覆盖提交范围，本轮补查 36 个已跟踪工作区差异与新增 AGENTS.md，重点核对模型目录筛选、视频轮询、七个节点文案、22 份语言字典及开发加载产物。googleModelSync 的两项删除记录为独立工作区变更。

阻断项 0，建议项 0。宿主两条消息经提取器识别，22 种语言均能输出完整译文与动态参数。Truman Map 及其余六个改动节点的 build/nodes 与 data/nodes 文件哈希一致。模型目录的 New API 与多租户分支和视频任务的顶层及 data 包装状态均已核对。实际账号和画布视频恢复仍待手动验收。

提交中断后再次核对，HEAD 仍为 d31c28d，暂存区为空。当前差异为 36 个已跟踪文件（+156/-300）及新增 AGENTS.md。已检查宿主组件的实际编译输出，模型选择框的空状态和告警标题、说明均调用翻译函数，错误原因作为参数传入。本次复查未发现新增问题。

GATE: PASS
