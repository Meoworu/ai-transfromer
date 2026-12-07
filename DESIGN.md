---
name: Loomora Studio
description: 深色专业影视与 AI 视觉创作工作台设计系统（黑曜石剪辑室）
colors:
  primary: "#d96b43"
  primary-hover: "#e67f58"
  primary-muted: "#3b251d"
  canvas-deep: "#0d0e11"
  surface-base: "#14161a"
  surface-raised: "#1c1f26"
  surface-hover: "#242832"
  border-subtle: "#282c36"
  border-strong: "#3a404f"
  text-primary: "#f2f3f5"
  text-secondary: "#a1a7b3"
  text-muted: "#6b7280"
  status-success: "#34c77b"
  status-warning: "#e5a93c"
  status-danger: "#e55353"
typography:
  display:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "0em"
  body:
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Microsoft YaHei, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  label:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.02em"
rounded:
  sm: "6px"
  md: "10px"
  lg: "14px"
  xl: "18px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.text-primary}"
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
  card-project:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.xl}"
    padding: "16px"
  input-field:
    backgroundColor: "{colors.canvas-deep}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
  nav-item-active:
    backgroundColor: "{colors.primary-muted}"
    textColor: "{colors.primary-hover}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
---

# Design System: Loomora Studio

## Overview

**Creative North Star: "The Obsidian Cutting Room（黑曜石剪辑室）"**

Loomora Studio 是一套专为 AI 图片生成、多阶段 MV 制作与自由画布创作打造的**深色专业影视剪辑工作台**设计系统。它摒弃早期浅暖纸张背景对高饱和视觉素材的色彩干扰，改用低反射、极克制的黑曜石与冷石墨多层暗面，让用户生成的每一张角色设定图、分镜首帧与视频成片都像在专业调色监视器上一样准确、通透、跃然屏上。

系统延续 Loomora 标志性的**陶土暖焰橙**作为唯一主强调色——克制地用于核心生成动作、激活状态与关键焦点指示，像专业剪辑台上的录制指示灯一样精准引导视线，而不与作品本身抢戏。整体气质属于高效率的 Operate 工作台模式：信息扫描清晰、边界利落、密度适中、长时间创作不累眼。

**Key Characteristics:**
- **暗室衬画**：四级低饱和深灰层次（深渊底板 → 工作区基面 → 抬升卡片 → 悬停表面）构建自然景深，绝不使用纯黑 `#000000` 与纯白 `#ffffff` 硬撞。
- **陶土暖焰单强调色**：全屏仅保留单一品牌强调色，与绿色成功/琥珀预警/绯红错误状态色清晰区隔。
- **影视级数字规范**：时长（`10s`）、分辨率（`1080p`）、比例（`16:9`）、分镜编号（`#01`）与合成进度统一等宽对齐。
- **步骤即节奏**：MV 五阶段工作流与图片直出区采用“顶部聚焦控制 + 主画幅内容预览 + 底部明确推进”的稳定空间语法。

## Colors

以低反射冷石墨中性色构建四层工作台暗面，以提亮后的陶土暖焰橙作为唯一主行动强调色。

### Primary
- **Terracotta Ember（陶土暖焰）** (`{colors.primary}`): 主行动按钮（如「AI 生成剧本」「批量生成」「合成 MV」「新建 MV」）、焦点描边与激活指示。
- **Terracotta Glow（暖焰高光）** (`{colors.primary-hover}`): 主按钮悬停态与侧栏激活态文字图标高亮。
- **Ember Tint（余烬暗底）** (`{colors.primary-muted}`): 侧栏当前激活导航项、当前工作流步骤高亮胶囊及微妙选中态底色。

### Neutral
- **Obsidian Deep（黑曜石深底）** (`{colors.canvas-deep}`): 媒体画幅底板、输入框内凹背景、视频播放器容器底色。
- **Graphite Base（石墨基面）** (`{colors.surface-base}`): 应用主背景与左侧常驻导航栏底色。
- **Slate Raised（石板抬升面）** (`{colors.surface-raised}`): 项目卡片、分镜卡片、资产卡片、弹窗与浮层表面。
- **Slate Hover（石板悬停面）** (`{colors.surface-hover}`): 卡片次级按钮、列表行悬停与下拉菜单选中背景。
- **Hairline Border（结构细线）** (`{colors.border-subtle}`): 1px 卡片轮廓、侧栏分割线与面板内部分隔。
- **Strong Border（交互边界）** (`{colors.border-strong}`): 输入框悬停边界、次级按钮描边与选中态过渡边框。
- **Studio White（柔亮主字）** (`{colors.text-primary}`): 标题、正文、按钮主文案与分镜名称。
- **Mist Gray（雾灰次字）** (`{colors.text-secondary}`): 副标题、规格标签、时间与阶段描述。
- **Ash Muted（烟灰弱字）** (`{colors.text-muted}`): 输入占位符、禁用文案与次要辅助说明。

### Status
- **Monitor Green（就绪绿）** (`{colors.status-success}`): 阶段/分镜已完成、资产生成成功。
- **Amber Cue（待更新琥珀）** (`{colors.status-warning}`): 上游变更导致的 `stale` 待更新提示、部分分镜缺失警告。
- **Signal Red（告警红）** (`{colors.status-danger}`): 生成失败提示、删除项目/移除音频等破坏性操作。

### Named Rules
**The One Ember Rule.** 主强调色（Terracotta Ember）在任意单屏中的视觉面积不得超过 10%，且同一视图区域内只允许存在 1 个最高优先级的主操作按钮；它的克制正是引导力的来源。

**The Media-First Contrast Rule.** 所有图片、资产预览、分镜首帧与视频播放器容器一律置于最深层 `canvas-deep` 底板上，禁止在媒体周围叠加彩色渐变或高饱和装饰边框，避免干扰创作者判断画面色彩与曝光。

## Typography

**Display & Body Font:** `Inter`, `-apple-system`, `BlinkMacSystemFont`, `"PingFang SC"`, `"Microsoft YaHei"`, `sans-serif`
**Label / Timecode Font:** `"JetBrains Mono"`, `ui-monospace`, `"SFMono-Regular"`, `Menlo`, `monospace`

**Character:** 现代无衬线字体保证中英文混排在暗色背景下的锐利清晰度；等宽数字字体专门服务于分镜编号、时长、画幅比例与进度百分比，赋予剪辑工作台精准的工程节奏感。

### Hierarchy
- **Display** (600, `2rem` / `32px`, `1.25` 行高, `-0.02em`): 首页欢迎主标题等极少数开场标题。
- **Headline** (600, `1.375rem` / `22px`, `1.35` 行高, `-0.015em`): 各工作区顶栏主标题（「图片创作」「MV制作」「画布创作」）。
- **Title** (600, `1rem` / `16px`, `1.5` 行高): 卡片标题、歌曲名、弹窗标题与工作流阶段标题。
- **Body** (400, `0.875rem` / `14px`, `1.6` 行高): 歌词、剧本、提示词输入、说明文案与常规表单文本（长文本阅读容器宽度控制在 `65–75ch` 以内）。
- **Label** (500, `0.75rem` / `12px`, `1.4` 行高, `+0.02em`): 规格徽章（`16:9` / `1080p` / `10s`）、分镜序号（`#01`）、状态标签与时间戳。

### Named Rules
**The Timecode Tabular Rule.** 所有时长、分辨率、比例、进度百分比和分镜序号必须启用 `font-variant-numeric: tabular-nums`（优先使用等宽 Label 字体），确保批量任务进度刷新与分镜列表纵向对齐不抖动。

## Layout

- **整体框架**：左侧固定可折叠导航栏（展开 `220px`，收起 `64px`）+ 右侧独立滚动主工作区（`surface-base`）。
- **内容容器**：项目管理与创作页主容器最大宽度 `1280px` 居中，页面内边距 `24px–32px`；窄屏（`< 768px`）缩减为 `16px`，网格自动退化为单列。
- **项目卡片网格**：`repeat(auto-fill, minmax(min(100%, 240px), 1fr))`，间距 `20px`，首格固定为虚线「新建」启动卡，与「画布创作」「MV制作」保持完全一致的浏览心智。
- **MV 五阶段工作流布局**：顶部简洁单行返回栏 + 清晰五步横向步骤条（可点击回看已完成步骤）+ 中部紧凑控制条（选模型/参数/一键生成）+ 下方宽敞的主编辑/网格预览区 + 右下角明确的「保存并下一步」推进动作。
- **间距节律**：严格以 `4px` 为基数、`8px / 12px / 16px / 24px / 32px` 五档控制组件内距与区块留白。

## Elevation & Depth

本系统采用**以明度分层为主、微弱阴影为辅**的暗室深度体系。在深色模式下，过度依赖黑色投影既不自然又会脏污画面，因此静态层级主要通过 `canvas-deep` → `surface-base` → `surface-raised` 的明度递进配合 `1px solid border-subtle` 表达；柔和阴影仅用于交互态悬停反馈与模态浮层。

### Shadow Vocabulary
- **Card Hover Lift** (`box-shadow: 0 12px 28px rgb(0 0 0 / 38%)`): 项目卡片、作品卡片悬停上浮 `2px` 时的环境深度。
- **Overlay & Popover** (`box-shadow: 0 18px 42px rgb(0 0 0 / 52%)`): 下拉菜单、模型选择浮层与新建项目弹窗。
- **Focus Ring** (`box-shadow: 0 0 0 2px rgb(217 107 67 / 42%)`): 键盘焦点与输入框激活时的克制暖焰光环。

### Named Rules
**The Tonal Layering Rule.** 静态卡片与面板依靠 `surface-raised` 与 `1px border-subtle` 建立层级，禁止给静止面板堆叠厚重投影；仅在悬停、拖拽或弹出浮层时释放阴影。

## Shapes

- **圆角阶梯**：紧凑标签与微控件 `6px`（`rounded.sm`）、按钮与输入框 `10px`（`rounded.md`）、内部功能面板与分镜块 `14px`（`rounded.lg`）、项目主卡片与弹窗 `18px`（`rounded.xl`）。
- **虚线启动卡**：新建项目卡片采用 `1px dashed` 混合主强调色边框，传达“待填充的创作位”语义，悬停切换为实色暖焰边框。
- **媒体裁剪**：项目封面采用统一 `16:10` 或固定高度 `object-fit: cover` 裁切；资产图与分镜首帧图保留原始画幅预览或清晰缩略框，不拉伸变形。

## Components

### Buttons
- **Character:** 干脆利落、状态清晰，异步任务中必须原地切换 loading 态防重复触发。
- **Shape:** 中圆角（`10px`）。
- **Primary:** 实心 `primary` 底色 + `text-primary` 文字，内边距 `10px 18px`，悬停提亮至 `primary-hover`。
- **Secondary / Ghost:** `surface-raised` 底色 + `1px border-strong` 描边，悬停切换至 `surface-hover`；次级工具按钮使用透明底 + 悬停 `surface-hover`。
- **Destructive:** 仅用于删除项目/资产/音频，默认文字态或弱边框态，悬停呈现 `status-danger`。

### Cards / Containers
- **Character:** 稳重内敛的媒体承载容器。
- **Corner Style:** 项目主卡片 `18px`，内部模块面板 `14px`。
- **Background & Border:** `surface-raised` + `1px solid border-subtle`，悬停边框转向 `primary` 45% 混合色并微幅上浮 `2px`。
- **Actions:** 右上角 `...` 菜单默认隐藏，悬停、键盘聚焦或触控设备上显现。

### Inputs / Fields
- **Character:** 微内凹的暗色输入槽，与抬升卡片形成明确前后景对比。
- **Style:** `canvas-deep` 底色 + `1px solid border-subtle` + `10px` 圆角，内边距 `10px 12px`。
- **Focus:** 边框切换为 `primary` 并附带 `Focus Ring`，无浏览器默认蓝色生硬外框。

### Navigation
- **Sidebar:** `surface-base` 底色 + 右侧 `1px border-subtle` 分隔线；菜单项 `10px` 圆角，默认 `text-secondary`，悬停 `surface-hover` + `text-primary`，当前页采用 `primary-muted` 底色 + `primary-hover` 文字与线性图标。
- **Workflow Stepper:** 5 阶段横向步骤条清晰区分未开始（`text-muted`）、进行中（`primary` 脉冲/高亮）、已完成（`status-success`）、待更新（`status-warning`）与失败（`status-danger`）。

## Do's and Don'ts

### Do:
- **Do** 严格通过四级暗色表面（`canvas-deep` / `surface-base` / `surface-raised` / `surface-hover`）区分层级，并用 `1px border-subtle` 保持利落边界。
- **Do** 让图片、分镜首帧与视频预览占据页面最大视觉焦点，并将高频控制项收束在紧凑单行控制条内。
- **Do** 为所有 AI 生成、批量处理与 FFmpeg 合成按钮提供明确的 `loading` 态与单项进度反馈。
- **Do** 默认折叠高阶配置（如「画面风格设定」），先让用户 1 步拿到结果再按需展开微调。

### Don't:
- **Don't** 在暗色工作台中使用刺眼纯黑 `#000000` 或纯白 `#ffffff` 大面积背景，避免视觉眩光。
- **Don't** 在同一页面区域放置多个主强调色实心按钮，违反 *The One Ember Rule*。
- **Don't** 在面向创作者的界面中展示 `New API`、`newApi`、模型供应商内部 ID 或晦涩工程术语。
- **Don't** 在媒体缩略图或视频画面周围叠加霓虹发光渐变或花哨装饰动画。
