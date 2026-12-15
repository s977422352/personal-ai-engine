---
version: alpha
name: {{PROJECT_NAME}}
description: "{{PRODUCT_TYPE}} 项目的视觉与交互规范。Token 为规范值，正文说明原因与用法。"
colors:
  canvas: "#FFFFFF"
  surface: "#F7F7F8"
  surface-2: "#EFEFF1"
  border: "#D9D9DE"
  border-strong: "#B4B4BD"
  text: "#17171A"
  text-muted: "#5F606B"
  text-subtle: "#8A8B96"
  accent: "#1F5AE0"
  on-accent: "#FFFFFF"
  accent-hover: "#1848B8"
  success: "#1E7F4F"
  warning: "#9A6400"
  danger: "#C22B2B"
  info: "#1F5AE0"
typography:
  display:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
  heading:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
  mono:
    fontFamily: "'JetBrains Mono', 'SF Mono', Consolas, monospace"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
rounded:
  none: 0px
  sm: 4px
  md: 6px
  lg: 10px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
motion:
  fast:
    duration: 120ms
    easing: "cubic-bezier(0.2, 0, 0, 1)"
  normal:
    duration: 180ms
    easing: "cubic-bezier(0.2, 0, 0, 1)"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.md}"
    padding: 10px
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.md}"
    padding: 10px
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.text}"
    rounded: "{rounded.sm}"
    padding: 8px
---

# {{PROJECT_NAME}} 设计规范

> 技术栈：{{STACK_SUMMARY}} · 产品类型：{{PRODUCT_TYPE}}
> 本文件是项目级设计唯一权威来源；优先级：用户当前指令 > 本文件 > 全局个人偏好 > PDE 默认风格。

## Overview

<!-- 用 2–4 句说明产品是什么、给谁用、设计方向的一句话主张（例如：高密度、键盘优先、桌面原生感）。不要只写形容词，说明取舍。 -->

## Colors

- **canvas / surface / surface-2**：页面底色、面板、次级表面；靠表面差分层级，避免给所有内容套卡片。
- **border / border-strong**：常规分隔与需要强调的边界；边框用于结构，不用作装饰条。
- **text / text-muted / text-subtle**：主要文本、辅助信息、弱提示（仍需满足对比度：正文 ≥ 4.5:1）。
- **accent**：唯一主操作色，用于主按钮、选中态、链接与焦点环；大面积背景不使用 accent。
- **success / warning / danger / info**：仅表达语义状态，不用于纯装饰。

## Typography

- 正文 14px/22px（信息密集工具可 13px/20px）；标签 12px；页面标题 20–28px。
- 中文界面优先系统字体栈，确保离线可用与跨平台一致；不默认依赖在线字体。
- 数字列/标识符使用等宽字体或 `font-variant-numeric: tabular-nums`。
- 全大写仅用于小标签，不用于长句；长文本必须允许换行，不截断关键信息。

## Layout & Spacing

- 使用 4/8px 间距刻度；组件内边距 8–12px，区块间距 16–24px，页面边距 16–32px。
- 信息密集界面优先单层表面 + 分隔线，而不是卡片套卡片。
- 主内容区必须有明确的滚动容器；禁止页面级横向溢出。
- 响应式断点：≥1280 三栏/双栏，768–1279 折叠侧栏，<768 单栏 + 可访问导航。

## Components

- 按钮：主操作每区域最多一个实心主按钮；其余为次级/幽灵/危险。所有可点击元素有 hover 与 focus-visible 态。
- 表单：标签始终可见（不用 placeholder 代替标签）；错误信息就近显示并带 aria 关联。
- 表格：行高 ≥ 36px（紧凑 32px），支持键盘操作与空/加载/错误态。
- 浮层/菜单：使用成熟可访问原语（Radix/Fluent/Ring UI 等），焦点陷阱与 Esc 关闭必须存在。

## Interaction & Motion

- 状态反馈 120–180ms；尊重 `prefers-reduced-motion`。
- 禁用态、加载态、空态、错误态、长文本溢出、多语言扩展是必需状态，不是可选项。
- 键盘可达：Tab 顺序符合视觉顺序，焦点环清晰（≥2px 对比）。

## Responsive Strategy

- 优先保证 390px / 768px / 1440px 三个关键宽度无溢出、无遮挡、触控目标 ≥ 32px（触屏 44px）。
- 表格/工具栏在小屏允许横向滚动容器或折叠，不允许撑破页面。

## Accessibility

- 目标 WCAG 2.1 AA：文本对比 ≥ 4.5:1、非文本 UI 对比 ≥ 3:1、可见焦点、语义化标题层级、表单标签、图片 alt、可访问名称。
- 不以颜色作为唯一信息载体（配合图标/文本）。

## Forbidden Patterns / Exceptions

- 禁止：无意义的大圆角卡片、卡片嵌套卡片、渐变文字、紫色渐变背景、滥用玻璃拟态、无意义装饰图标、胶囊标签泛滥、emoji 充当图标。
- 例外：若产品场景确需某个被标记元素，在此写明理由与适用范围。

## Acceptance Criteria

- `pde review <url|file>` 无 critical / high 问题，无门禁触发；达到 85 分建议目标（未覆盖维度需视觉/人工确认）。
- 加载/空/错误/禁用/长文本状态齐全；业务功能与既有测试无回归。
- 关键页面截图保存于 `.pde/screenshots/baseline/`（经用户确认后）。
