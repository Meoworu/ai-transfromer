# Loomora 项目协作约定

使用中文简短回答，优先给结论。需要用户操作时，每次给 1–2 个步骤。对不确定且可能变化的外部信息，联网核对官方来源。开发 Loomora 时遵循 `Toonflow-app/AGENTS.md`，除非用户明确要求，否则保持 `new-proxy/`（New API）只读。

## 按中文指令调用技能

用户可以直接描述要做的事。结合当前功能和对话识别意图，读取并执行 `.agents/skills/<技能名>/SKILL.md`。用户明确点名的技能优先。一次执行用户要求的阶段。

| 用户常用说法 | 执行的技能 | 结果 |
| --- | --- | --- |
| 写需求、把这个想法整理成需求 | `speckit-specify` | 生成当前功能的 `spec.md` |
| 完善需求、澄清需求、补齐边界 | `speckit-clarify` | 基于已有规格逐项澄清，把确认的答案写回 `spec.md`。当前功能还没有规格时先用 `speckit-specify` |
| plan、做计划、出落地方案 | `speckit-plan` | 根据规格生成 `plan.md` 和配套设计 |
| 拆任务、生成 tasks | `speckit-tasks` | 根据计划生成按依赖排序的 `tasks.md` |
| 检查需求质量、列需求检查清单 | `speckit-checklist` | 生成当前功能的需求质量检查清单 |
| 检查需求、计划和任务是否一致 | `speckit-analyze` | 在任务生成后检查遗漏、冲突和覆盖情况 |
| 开始开发、继续实现、修复本次审查发现 | `speckit-implement` | 按当前任务或指定审查报告实施并验证 |
| 对照需求查漏补缺、盘点还有哪些没开发 | `speckit-converge` | 对照规格、计划、任务和代码，把待实现项补入任务清单 |
| review 一下、代码审查、CR、跑审查门禁 | `speckit-review-gate-review` | 审查功能差异并生成门禁报告 |
| 制定项目原则、更新项目宪章 | `speckit-constitution` | 更新项目宪章 |

执行 review 或 plan 前，先读取仓库根目录和目标子目录适用的 AGENTS.md，优先使用项目技能。项目没有适用技能时再使用全局技能。审查当前修改时核对已暂存、未暂存和新文件。

## 确定当前功能

用户指定功能目录时，以该目录设置 `SPECIFY_FEATURE_DIRECTORY`。省略目录时，结合最近明确的功能与 `.specify/feature.json` 核对目标；若两者冲突且无法判断，只问一次要处理哪个功能。新需求使用独立功能目录，避免写入上一个功能的文档。
