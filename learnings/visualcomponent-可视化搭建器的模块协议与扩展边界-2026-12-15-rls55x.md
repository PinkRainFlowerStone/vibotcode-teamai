---
title: "VisualComponent 可视化搭建器的模块协议与扩展边界"
author: 查查
date: 2026-12-15
tags: [workflow, pattern, best-practice, config, 低代码]
related:
  SUPERSEDES: [learnings/visualcomponent-可视化搭建器的模块协议与扩展边界-2026-12-06-0fsxsp.md]
session: { platform: codex, sessionId: 01a2774d-fa89-7311-9a30-395ab6697cbd }
---

## Context

`eshop-admin-equity/src/VisualComponent` 是运营后台的可视化搭建器、低代码页面编辑器和页面装修引擎。它通过拖拽模块生成页面 JSON，并与商城 C 端共享模块 ID、数据结构、事件和运行时渲染协议。

本 Learning 仅适用于 `eshop-admin-equity/src/VisualComponent` 的管理端装修协议及其 C 端契约边界，不适用于其他仓库的一般组件库、表单设计器或编辑器，也不把本项目的模块数量、页面类型和 Canvas 插件约定推广为团队通用规则。

2026-12-15 再次按源码核验组件清单。事实来源应依次查看：

1. `src/VisualComponent/modules/*/index.js` 的模块配置；
2. `src/VisualComponent/modules/index.js` 的自动注册协议；
3. `src/VisualComponent/VisualSelect.vue` 的 `canUse`、`acceptType` 和分组过滤；
4. 根编辑器的初始化、校验和保存逻辑；
5. 实际业务调用方及商城 C 端同协议实现。

README 只能作为导航，目前存在滞后：遗漏 `ArticleInfo`，并把实际的 `ImageSingle` 写成 `ImageOne`。

## Solution

### 1. 先区分三类组件

- `src/VisualComponent/modules`：可加入页面并进入持久化 JSON 的一级装修物料。
- `src/VisualComponent/components`：上传、颜色、圆角、边距、事件、列表、校验等编辑器基础控件，不计入一级物料数量。
- `src/VisualComponent/CustomCanvas/widgets`：一级 `Canvas` 模块内部的二级自由画布插件，拥有独立 `widgetList/widgetMap` 与 `Wxxx` ID。

回答“VisualComponent 有哪些组件”时，默认口径应是已经自动注册的一级模块，并分别说明已注册、全局启用和当前页面可选三个状态；不要把编辑器基础控件或 Canvas 二级插件混入一级物料计数。

### 2. 一级模块注册协议

模块通常包含 `index.js`、`Select.vue`、`Preview.vue`、`Edit.vue`。`modules/index.js` 通过 `import.meta.glob('./*/index.js', { eager: true })` 自动发现模块，只有完整导出 `Select`、`Preview`、`Edit`、`config` 才会进入：

- `selectComponents[ModuleNameSelect]`
- `previewComponents[ModuleNamePreview]`
- `editComponents[ModuleNameEdit]`
- `modulesMap[id]`
- `modulesList`

`config.id` 是管理端、持久化 JSON 和 C 端运行时共享的稳定协议标识；`meta.title`、`sort`、`type` 控制选择面板；`acceptType` 控制页面类型；`canUse` 控制是否全局启用；`multiple`、`nestable`、`visible` 和 `data` 共同构成编辑与运行时契约。

### 3. 2026-12-15 当前一级物料清单

当前源码完整注册 35 个一级模块，其中 `canUse !== false` 的有 32 个。实际选择面板还会按 `pageType` 的 `home`、`personal`、`micro`、`static` 过滤，因此 32 不是任一页面都会同时展示的数量。

- 图片 8：`ImageSingle` 单张图片、`ImageMultiple` 多张图片、`HotZone` 自定义热区、`Carousel` 轮播图、`HorizontalScroll` 横向滚动、`FloatingIcon` 悬浮图标、`Grid` 宫格、`ImageList` 图片列表。
- 辅助 11：`Title` 标题文本、`Notice` 公告、`Container` 容器、`Tabs` 分类切换、`SplitLine` 辅助分割、`RichText` 富文本、`Search` 搜索框、`Excel` Excel 表格、`Music` 背景音乐、`Video` 视频、`ArticleInfo` 文章资讯。
- 画布 1：`Canvas` 基础画布。
- 功能 3：`Popup` 弹窗、`AutoEvent` 自动执行、`AuthPopup` 授权弹窗；后两者 `canUse: false`。
- 业务 12：`Goods` 商品、`VipCard` 会员卡片、`UserInformation` 首页用户信息、`MyOrder` 我的订单、`PersonalCentreUserInfo` 个人中心用户信息、`PersonalCenterUserEquity` 用户权益、`PersonalCenterUserPoints` 用户积分、`PersonalCenterUserService` 平台服务、`FlashSale` 限时秒杀、`ShopClassify` 店铺、`MerchantService` 商户服务、`GroupPurchase` 拼团活动；`VipCard` 为 `canUse: false`。

其中 `UserInformation` 与 `PersonalCentreUserInfo` 的界面标题都配置为“用户信息”，必须结合内部模块名与 `acceptType` 区分首页和个人中心场景。

### 4. Canvas 二级插件

`CustomCanvas/widgets` 当前注册 7 个插件：

- 启用 5：`CanvasText` 文本、`CanvasImage` 图片、`CanvasLine` 线条、`CanvasButton` 按钮、`CanvasGoods` 商品。
- 停用 2：`CanvasData` 业务数据、`CanvasMerchantServices` 商户服务。

二级插件的 `W001` 等 ID 不等同于一级模块 ID，不能直接套用一级模块的注册、选择和持久化结论。

### 5. 页面 JSON、校验和扩展边界

页面持久化核心结构为 `{ pageConfig, moduleList: [{ id, vid, visible, data }] }`。初始化时通过 `modulesMap[id]` 补回模块实现；`id` 是稳定协议 ID，`vid` 是页面内实例 ID。

管理端与 C 端必须保持模块 ID、字段语义和历史 JSON 向后兼容。修改默认值不等于迁移历史数据；字段改名、删除或语义变化必须同步评估旧页面回显与 C 端运行时。

各模块 `Edit.vue` 应沿用现有 `validate` 暴露和统一保存校验。`Container(103)` 与 `Tabs(104)` 的嵌套能力目前是特例驱动，不是任意递归 schema；新增容器时必须同步覆盖初始化、序列化、校验展平、父级定位、移动和删除。

`meta.type === 'function'` 的模块由功能区单独管理。事件扩展还要同步核对 `VEvent`、页面类型、运行环境过滤、序列化结构和 C 端执行器。

### 6. 新增或修改物料检查清单

1. 四项导出是否完整，模块 ID 是否唯一稳定并与 C 端一致。
2. `meta.type`、`sort`、`multiple`、`nestable`、`canUse`、`acceptType` 是否符合业务场景。
3. 默认 `data`、历史 JSON 与 C 端运行时是否兼容。
4. 选择缩略图、预览、编辑、校验、保存回显、复制、排序和删除是否一致。
5. 嵌套模块是否覆盖完整树形生命周期。
6. 事件是否覆盖不同页面类型、端环境和运行时执行器。
7. loading、空数据、成功、错误、禁用、权限或资源不可用状态是否明确。
8. README 与 C 端同名模块是否需要同步更新，且最终结论以源码为准。

## Lessons

- VisualComponent 的扩展单位不是单个 Vue 文件，而是一套跨编辑器、JSON 持久化与 C 端运行时的模块协议。
- “目录存在”“完整注册”“全局启用”“当前页面可选”是不同状态；组件清单必须注明统计口径和核验日期。
- `modules`、编辑器 `components` 与 Canvas `widgets` 的边界必须明确。
- README 不能作为组件清单的唯一事实来源，应从模块配置与选择面板过滤逻辑核验。
- 组件名重复或界面标题相同的场景，应保留内部模块名并结合 `acceptType` 表达业务含义。
