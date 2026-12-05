# dev-review

对已有 `specs/<feature>/spec.md`、`plan.md`、`tasks.md` 执行 Claude 或 Codex 编码与 Review Gate。`BLOCKED` 时修复并复审，`PASS` 时结束；最多 10 轮，超限则失败。每轮实现会在本地提交，工作流不会推送或合并。

在干净的功能分支、项目根目录运行：

```bash
qspec workflow run ./workflows/dev-review/workflow.yml \
  -i feature=011-pmo-workflow-progress -i base=origin/master -i agent=claude

# Codex
qspec workflow run ./workflows/dev-review/workflow.yml \
  -i feature=011-pmo-workflow-progress -i base=origin/master -i agent=codex
```

其他需求替换 `feature`；其他仓库按需替换 `base`，并把整个 `workflows/dev-review/` 目录复制过去。目标项目需安装 QSpec、所选 Agent 和 `review-gate` 扩展，并有对应的 skills。失败后可执行 `qspec workflow resume <run-id>` 从失败步骤重试。
