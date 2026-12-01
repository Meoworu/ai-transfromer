# 品牌调研决策

| 决策 | 仓库依据与取舍 |
| --- | --- |
| Loomora Studio 为创作端品牌 | 首页侧栏、欢迎页、账号面板和浏览器标题存在 Toonflow 硬编码。统一这些用户入口可覆盖首次使用和老用户回访。 |
| 使用创作端本地资产 | `Toonflow-app/packages/assets/logo.svg` 被多个页面引用。新增原创 Loomora 资产并在目标页面引用，保留已有桌面图标和协议，便于分阶段验收。 |
| 维护可访问的运营入口 | 首页默认卡片及关于页面有上游仓库、旧社群和下载链接。替换为实际运营资源或收起对应入口，同时保留原项目的来源和版权信息。 |
| 品牌工作限定于创作端 | `new-proxy` 继续提供账号、模型和积分服务。此阶段的源代码与运行配置变更都只落在 `Toonflow-app` 和根目录产品说明。 |

仓库依据为 `Toonflow-app/AGENTS.md`、`Toonflow-app/LICENSE`、`Toonflow-app/apps/web/src/pages/home/index.vue`、`Toonflow-app/apps/web/src/components/settings/panels/about/index.vue`。

## 实施前入口盘点

- 首次打开与登录：`Toonflow-app/apps/web/index.html`、`apps/web/src/pages/hello/index.vue`、`apps/web/src/components/settings/panels/account/index.vue`。
- 首页与画布：`apps/web/src/pages/home/index.vue`、`apps/web/src/pages/home/pages/home/index.vue`、`apps/web/src/pages/workspace/index.vue`。首页后台广告由 `/api/channel/community/getAdvertisements` 提供，实际内容需在运行时核对。
- 多租户：`apps/web/src/bootstrap/multiTenant.ts`、`apps/web/src/pages/multiTenant/index.vue` 向 `packages/multiTenant/userWeb/index.vue` 与 `adminWeb/index.vue` 传递原品牌 Logo。
- 旧运营入口：画布帮助菜单含旧教程、反馈表、社群和商务二维码；关于页面含原社群、赞助、下载及更新入口。旧社群和商务入口将在 Web 品牌版收起。
- 原项目出处：`Toonflow-app/LICENSE` 和关于页链接继续指向 `HBAI-Ltd/Toonflow-app`；专属云供应商的名称和图标仍代表其原服务。
