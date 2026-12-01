# Loomora Studio 品牌实施计划

2026-12-01 · Git 分支 `main` · Spec Kit 功能 `001-product-brand` · [需求](spec.md)

主品牌确定为 **Loomora**，本阶段对外展示 **Loomora Studio**。品牌名称取意于英文 *loom*（织机），呼应创作者在画布上将模型与素材编成作品。商标与域名可用性待发布前核验。

## 实施顺序

| 顺序 | 开发内容 | 完成标准 |
| --- | --- | --- |
| 1 · 工作台 | 制作原创字标、图标和 favicon。统一首页侧栏、欢迎页、标签页、邮箱登录、账号面板、多租户登录入口及画布。盘点默认推广卡片与帮助链接。 | 新用户冷启动、老用户刷新和直接打开历史画布，均能认出 Loomora Studio。登录失败、Key 待开通和余额为零时，提示准确可操作。 |
| 2 · 来源信息 | 更新创作端关于页面和工作区根目录产品说明。展示原项目署名、版权与许可，核对支持、下载和项目入口。 | 用户可找到来源和许可证。显示的外部入口真实可用。 |
| 3 · 验收 | 检查账号、积分、专属 Key、历史画布与模型选择。记录 Web 构建和回滚步骤。桌面发布前另验窗口标题、安装图标、旧项目打开、升级和深链。 | Web 端验收通过即可单独发布。桌面安装包通过升级验证后再发布。 |

## 工程落点

- **Vue / Bun 工作台**。从 `Toonflow-app/apps/web/index.html`、`apps/web/src/pages/hello/index.vue`、`apps/web/src/pages/home/index.vue`、`apps/web/src/components/settings/panels/account/index.vue` 入手。用 `Toonflow-app/packages/assets` 提供静态品牌资产。
- **多租户与画布**。核对 `Toonflow-app/packages/multiTenant/userWeb/index.vue`、`adminWeb/index.vue` 和 `Toonflow-app/apps/web/src/pages/workspace/index.vue` 的可见名称、图标及帮助入口。
- **来源与发行**。更新 `Toonflow-app/apps/web/src/components/settings/panels/about/index.vue` 与根目录 `README.md`。保留 `Toonflow-app/LICENSE` 的原始版权和许可文本。
- **桌面兼容**。检查 `Toonflow-app/electrobun.config.ts` 的图标、名称、应用标识和 URL scheme。展示层品牌改动在 Web 端先行，桌面标识与深链的变更单独评估升级影响。
- **回滚**。保留上一版 Web 构建，用原测试账号重新打开历史画布并核对余额和专属 Key 状态。

## 项目约束检查

仓库的 Spec Kit 宪章仍为模板，以 `Toonflow-app/AGENTS.md` 和实际许可证为准。品牌改动集中于 `Toonflow-app` 的可见界面与工作区产品说明。`new-proxy` 的项目文件、运行设置和数据库保持原状。模型选择继续展示实际模型名称与可用状态。

[调研依据](research.md) · [配置与标识](data-model.md) · [界面约定](contracts/brand-ui.md) · [验收与回滚](quickstart.md)
