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

## 修复后复查（2026-12-01）

分支 main，基线 fcacbe5，力度 high，内置审查。收集脚本比较 HEAD 后返回空列表，另行核对工作区修复。品牌范围的已跟踪差异为 45 个文件，新增 110 行、删除 283 行，另有两个新增 SVG。

原有 4 项指定修复已落实。首页已移除旧广告请求，两个安装失败弹窗已移除上游下载链接，助手使用 img 显示图标，欢迎语和助手提示在 22 份字典中均有新品牌词条。

阻断项 0。建议项 1。

| 文件与行 | severity | confidence | category | 影响与建议 |
| --- | --- | --- | --- | --- |
| Toonflow-app/apps/web/src/pages/hello/index.vue:42、Toonflow-app/apps/web/src/App.vue:32 | medium | high | bug | 本次更名和更新提示还有未入字典的词条。调用实际 translate 函数，英文环境下页脚仍返回「© 2026 Loomora Studio · 保留所有权利。」，安装失败提示整句也回退成中文。建议按本次变更提取其他新增界面消息，同步受支持语言并核对英文输出。 |

git diff --check 通过。T012、T013 的实际账号及回滚验收仍待完成。

GATE: PASS
