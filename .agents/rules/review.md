# Code Review Rule

当用户要求 review / 审查 / 复查代码（包括 diff、PR、本次改动）时，**默认使用 `code-review-and-quality` skill**：

1. 先阅读 `/Users/qitmac001343/.agents/skills/code-review-and-quality/SKILL.md`，再按其中的多维度流程审查（正确性、可读性、架构、安全、性能）。
2. 同时遵守被审子项目的约定：`Toonflow-app/AGENTS.md`、`new-proxy/AGENTS.md` 及其 `.agents/rules`（涉及计费时必读 `billing.md`）。
3. 用户明确指定其他工具或 skill 时，以用户指定为准。
4. 用中文输出审查结论，按严重程度分级列出问题并附文件与行号链接。
