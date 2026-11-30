---
name: googleModelSync
description: 批量整理 Google Cloud Agent Platform 的 Google 模型，关联 New API 的 Google 供应商，核对官方美元价格并生成、验证、按授权保存计费表达式。用于预览新增及价格变更。
---

# Google 模型与美元计费同步

用于当前 ai-transfrom 工作区。供应商指 New API 模型的供应商归属，渠道指实际执行的上游配置，两者分别核对。

## 调用参数

输入目标实例、Google 供应商、Cloud 项目、实际渠道、地域、服务等级、销售倍率和预览/执行模式。
示例为“预览 Google Cloud Standard global 的 Google 模型，以官方 USD 原价生成导入清单”。
地域、服务等级和加价倍率不明确时先询问，仍可继续只读整理候选模型。
Cloud 项目不等于所有模型已获调用权限。

## 必读

- 工作区与 new-proxy 的 AGENTS.md。
- new-proxy/.agents/rules/billing.md 全文。
- new-proxy/pkg/billingexpr/expr.md 全文。
- 实际模型、供应商、渠道与定价管理接口的路由和控制器。
- new-proxy/setting/billing_setting/builtin_billing.go，核对内置价和管理员覆盖。

## 官方来源

- https://console.cloud.google.com/agent-platform/model-garden
- https://cloud.google.com/gemini-enterprise-agent-platform/generative-ai/pricing
- https://cloud.google.com/vertex-ai/generative-ai/pricing
- https://ai.google.dev/gemini-api/docs/pricing

每次同步重新读取官方页面，记录抓取时间、模型版本、价格生效日期、地域、计费单位和来源链接。
Cloud 与 Gemini Developer API 分属不同价表，不能互相补价。
控制台要求登录时可读取公开目录，但不能声称已读取项目的可用模型。
仅导入发布者为 Google 的官方模型。排除 Anthropic/Claude，以及 Model Garden 中其他第三方发布者的模型，即使它们可通过 Google Cloud 调用。
按官方发布者标识和模型文档确认归属，不能仅凭渠道名称为 Google 或模型名称推断。发布者无法确认时跳过并列明原因。
本次排除只作用于导入清单，不删除或修改实例中已有的 Claude 或其他第三方模型。
展示名称、实际 API ID、preview/GA 版本和别名分别记录。

## 执行流程

1. 只读盘点供应商真实 ID、现有模型、渠道、价格和倍率，避免同名重复创建。核对运行实例已加载所需接口。
2. 汇总官方模型和目标渠道支持列表，标注文本、图像理解、图片生成/编辑、视频、TTS、转录、embedding 等能力。供应商归类不代表渠道已经可调用。
3. 提取结构化 USD 价格，区分输入、输出及思考 tokens、缓存读取、缓存存储、图片、视频和音频。附带上下文阈值、分辨率、时长与音轨条件。缺失价格保持未知，不能填零或借用相似型号价格。
4. 生成新增、保持、官方价变化、自定义覆盖、退役和不支持项的差异清单。已有管理员价格仅在用户明确要求时覆盖。不默认删除模型或修改全局币种、汇率和分组倍率。
5. 按引擎语义生成表达式，使用已有编译/预览能力，并与官方公式逐笔对账。缺少必需用量字段或协议支持的模型列为待处理，不启用为准确计费模型。
6. 首次输出具体清单和验证结果，用户授权该清单后分批调用已有管理 API 写入。记录成功和失败项，重试不能重复创建。
7. 写后重新读取供应商归属、生效表达式、配置版本和渠道模型允许列表。实际收费调用另需明确授权，配置验证不等于真实结算验收。

## 表达式关键规则

- 新建定价采用自包含表达式。新增内置默认价按仓库规则写 builtin_billing.go，不扩展旧倍率表。
- token 表达式系数是 USD / 百万 tokens。引擎负责百万单位换算，不能额外除一次。
- p/c 自动排除表达式单独计价的子类别，不手动再次扣缓存。上下文阶梯使用 len，按官方阈值处理等于边界的情况。
- 图片按张、视频按秒、音频按时长和按 token 分别处理。不能把媒体价格统一当文本 token 价格。
- 任务表达式直接返回 USD，使用插件实际 usageSchema/usageProfiles 中声明的 u() 字段。不能混用聊天 p/c 或普通 image_count。
- token 与任务的换算不同，任务中的 token 单价需按 expr.md 的规则显式换算。
- 缓存存储 token-hour、搜索接地、工具附加费、实时交互、地域溢价、不同画质和音轨逐项核对。缺少计量数据时明确阻塞，不暗中漏项。
- Batch 优惠仅适用于真实 Batch 执行。限时价格记录到期时间。
- 官方基准价、销售倍率与最终扣费分别展示。groupRatio、请求倍率及工具附加费仍可能影响最终费用。
- USD 表达式不等于界面一定显示美元，也不能保证等于含税、汇率和商业折扣后的 Google 账单。

## 管理接口

仓库已有 GET /api/option/model_pricing、POST /api/option/model_pricing/preview、
PATCH /api/option/model_pricing。调用前读取当前请求结构，使用快照和 expected_version。
模型、供应商和渠道接口从 router/api-router.go 及控制器中确认，不猜路径和请求体。
版本冲突后重新读取并预览，不覆盖并发修改，不直接写数据库绕过校验。
模型元数据、渠道和价格可能不在同一事务中，分别记录进度。定价未验证或未保存成功的条目不开放到用户目录。

## 验证与输出

每种实际支持的分支验证普通请求、阶梯阈值前/等于/后、无缓存/全缓存、
图片数量、视频时长与音轨、音频输入输出及缺失用量。独立期望金额使用十进制定点计算。
分别比较官方公式、表达式求值和配额换算。明确归一化、舍入与倍率。
复用既有设施，遵守仓库测试约定。收费联调时核对预扣、结算、取消和失败退款，未执行时明确说明。
最终中文简报列出数量、跳过型号、USD 口径、价格来源时间、验证层级和待处理项。
不要承诺未知协议、未知价格或未核实附加费的绝对正确性。
