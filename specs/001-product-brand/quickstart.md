# Loomora Studio 品牌验收

**准备。** 按 `Toonflow-app/dev.md` 启动创作端。使用有历史项目的测试账号，记录其余额、专属 Key 状态与模型列表。只记录 Key 状态。保留上一版 Web 构建用于回滚验证。

1. 在 `Toonflow-app/apps/web` 执行 `bun run typecheck`，打开 `http://localhost:5174`。检查冷启动、登录、首页、历史画布和账号页的标题、图标、替代文字及帮助链接。
2. 用同一账号核对原项目、模型列表、余额和 Key 状态。打开关于页面核对原项目来源、版权、许可证和可访问的外部入口。切回上一版 Web 构建，重新登录并打开同一画布，验证回滚。

Web 检查可通过已有账单和模型目录完成。桌面发布时另用现有版本升级安装，检查图标、历史项目、数据目录和原有深链。

## 本地验证记录

- 改造前源码基线为根仓库提交 `fcacbe5`。已从该提交在隔离目录重建旧版 Web，并保存至本地 `Toonflow-app/build/rollback-web-fcacbe5`（被 Git 忽略，不会随提交发布）；其中 `index.html` 标题确认为 `Toonflow`。构建使用当前本地依赖缓存；`Toonflow-app/bun.lock` 与基线提交一致。当前新版产物为 `Toonflow-app/build/web`。需要重新生成旧版时，可从仓库根目录执行：

  ```sh
  BASELINE_DIR=$(mktemp -d /private/tmp/loomora-baseline.XXXXXX)
  git archive fcacbe5 Toonflow-app | tar -x -C "$BASELINE_DIR"
  cd "$BASELINE_DIR/Toonflow-app"
  bun install --frozen-lockfile
  (cd apps/web && bun run build)
  ```

  旧版产物位于 `$BASELINE_DIR/Toonflow-app/build/web`。发布系统切换静态目录之前先备份当前产物；验收完旧版后再切回当前产物。已验证旧版构建成功，尚未使用实际账号执行版本切换和历史画布验证。
- `bun run build` 已完成，输出位于 `Toonflow-app/build/web`。`bun run typecheck` 目前因既有 `.hutch/devkit/api/config/ElectrobunConfig` 缺失退出，尚无品牌改动对应的类型报错。
- 登录、历史画布、模型、积分、专属 Key 与旧版本回滚仍需使用实际账号验证。
- 桌面配置 `Toonflow-app/electrobun.config.ts` 包含应用标识 `local.toonflow.desktop` 和 `toonflow` URL scheme。改动安装身份前需验证旧版本升级及深链，此 Web 阶段保留原值。
