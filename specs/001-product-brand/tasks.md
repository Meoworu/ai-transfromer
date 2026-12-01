---
description: "Loomora Studio 创作端品牌改造任务"
---

# Tasks: Loomora Studio 品牌改造

**Input**: `specs/001-product-brand/spec.md`、`plan.md`、`research.md`、`data-model.md`、`contracts/brand-ui.md`、`quickstart.md`

**Organization**: 现有 `spec.md` 没有显式 P1/P2 标记。根据两个用户目标，推定 US1 为创作端识别，US2 为来源与支持信息。桌面安装包和移动入口只做后续发布检查。

**Tests**: 需求未指定新增自动化测试。每组故事通过独立验收标准和现有类型检查验证。

## Format: `[ID] [P?] [Story] Description`

- **[P]**：不同文件且不依赖同阶段未完成任务，可并行执行。
- **[USn]**：对应一个用户故事，仅用于故事阶段。
- 所有路径均相对仓库根目录。

## Phase 1: Setup（共享准备）

**Purpose**: 明确品牌资产、原有外部入口与回滚版本。

- [X] T001 在 `specs/001-product-brand/research.md` 核对并记录创作端 Web 入口、品牌资源、默认推广链接及运营内容的实际来源，标明需要替换或收起的入口。
- [X] T002 [P] 在 `specs/001-product-brand/quickstart.md` 记录上一版 `Toonflow-app/apps/web` 构建的保存位置和回滚步骤，避免记录凭据。

## Phase 2: Foundational（品牌资产）

**Purpose**: 提供 Loomora Studio 的本地视觉资产。

- [X] T003 制作原创 Loomora 图标及字标，放入 `Toonflow-app/packages/assets/loomora.svg`，并按 `specs/001-product-brand/contracts/brand-ui.md` 核对显示名称与图标替代文字。

**Checkpoint**: 创作端可引用新资产，两个故事可按依赖实施。

## Phase 3: User Story 1 — 创作者进入 Loomora Studio（Priority: P1）🎯 MVP

**Goal**: 登录、首页和画布入口形成一致的 Loomora Studio 识别，已有账号与作品继续可用。

**Independent Test**: 首次打开 `localhost:5174`，完成邮箱登录并进入历史画布，核对标签页、欢迎页、侧栏、账号面板的名称和图标；模拟未登录、余额为零、专属 Key 待开通时检查提示。

### Implementation for User Story 1

- [X] T004 [P] [US1] 更新 `Toonflow-app/apps/web/index.html` 的浏览器标题与 favicon，验证首次加载时即显示 Loomora Studio。
- [X] T005 [P] [US1] 更新 `Toonflow-app/apps/web/src/pages/hello/index.vue` 的欢迎语、品牌图标、版权文案和替代文字，保留现有邮箱登录及第三方模型配置入口。
- [X] T006 [P] [US1] 更新 `Toonflow-app/apps/web/src/pages/home/index.vue` 的侧栏品牌和默认推广卡片；仅展示已有自有目的地，缺少目的地的推广位按 `plan.md` 收起。
- [X] T007 [P] [US1] 更新 `Toonflow-app/apps/web/src/components/settings/panels/account/index.vue` 的可见产品称呼与图标替代文字，保留专属 Key、余额、登录错误和退出登录的真实状态说明。
- [X] T008 [P] [US1] 更新 `Toonflow-app/packages/multiTenant/userWeb/index.vue` 与 `Toonflow-app/packages/multiTenant/adminWeb/index.vue` 的入口品牌文字和替代文字，复用现有 `logoUrl` 属性。
- [X] T009 [US1] 清理 `Toonflow-app/apps/web/src/pages/workspace/index.vue` 中指向旧品牌支持渠道的入口及提示，并核对 `Toonflow-app/apps/web/src/components/loadingPage.vue` 的加载图标与新品牌一致；保留可访问的画布操作入口。

**Checkpoint**: 按 `specs/001-product-brand/quickstart.md` 独立验收 US1，并运行 `Toonflow-app/apps/web` 的 `bun run typecheck`。

## Phase 4: User Story 2 — 用户查看项目来源与支持入口（Priority: P2）

**Goal**: 创作者能在品牌化界面中查到原项目署名、版权、许可证和真实可用的支持入口。

**Independent Test**: 打开创作端关于页面，核对原项目来源、MIT 许可证及外部入口；阅读根目录产品说明，确认现有服务集成的描述准确。

### Implementation for User Story 2

- [X] T010 [P] [US2] 调整 `Toonflow-app/apps/web/src/components/settings/panels/about/index.vue` 的产品介绍和旧社群、赞助、下载入口，仅展示真实可用入口，并保留 `Toonflow-app/LICENSE` 所需的版权与许可信息。
- [X] T011 [P] [US2] 更新根目录 `README.md` 的 Loomora Studio 产品介绍和创作端入口，保留两个子项目各自的来源、许可证链接与版权文件。

**Checkpoint**: 按 `specs/001-product-brand/contracts/brand-ui.md` 独立验收来源信息和运营入口。

## Phase 5: Polish & Cross-Cutting Concerns

**Purpose**: 验证最终构建和回滚路径。

- [ ] T012 按 `specs/001-product-brand/quickstart.md` 执行 `Toonflow-app/apps/web` 的类型检查与构建，用同一账号核对登录、历史画布、模型、积分与专属 Key 状态，记录结果。
- [ ] T013 在 `specs/001-product-brand/quickstart.md` 补记回滚验证结果，并检查 `Toonflow-app/electrobun.config.ts` 中窗口名称、应用标识、图标、数据路径及 `toonflow://` 深链的兼容影响；桌面发布前另行安排升级测试。

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1/US2。T003 完成后，两个故事可以按不同文件并行推进。
- US1 的 T004–T008 可并行；T009 在画布和登录文案确定后收尾。
- US2 的 T010 与 T011 可并行。Phase 5 在两个故事都通过独立验收后执行。

## Parallel Examples

- US1 可并行处理 T004 `Toonflow-app/apps/web/index.html`、T005 `Toonflow-app/apps/web/src/pages/hello/index.vue`、T007 `Toonflow-app/apps/web/src/components/settings/panels/account/index.vue`。
- US2 可并行处理 T010 `Toonflow-app/apps/web/src/components/settings/panels/about/index.vue` 与 T011 `README.md`。

## Implementation Strategy

1. 完成 T001–T003 和 US1，在本地独立验收 Loomora Studio 的登录与画布路径，作为 Web MVP。
2. 完成 US2 的来源与支持信息，再执行 T012–T013 的构建、回滚与发布检查。

商标、域名与自有运营链接尚需发布前核验。品牌实施文件均位于 `Toonflow-app` 或根目录产品说明，New API 项目不参与此次改造。
