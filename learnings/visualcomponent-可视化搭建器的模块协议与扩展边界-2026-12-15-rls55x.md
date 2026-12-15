---
title: "VisualComponent 可视化搭建器的模块协议与扩展边界"
author: 查查
date: 2026-12-15
tags: [workflow, pattern, best-practice, config, 低代码]
session: { platform: codex, sessionId: 01a2774d-fa89-7311-9a30-395ab6697cbd }
---

## Context

`eshop-admin-equity/src/VisualComponent` 是运营后台的可视化搭建器、低代码页面编辑器和页面装修引擎。它通过拖拽模块生成页面 JSON，并与商城 C 端共享模块 ID、数据结构、事件和运行时渲染协议。

适用范围：仅适用于 eshop-admin-equity/src/VisualComponent 管理端装修协议及其商城 C 端契约边界；不适用于其他仓库的一般组件库、表单设计器或编辑器，也不把本项目的模块数量、页面类型和 Canvas 插件约定推广为团队通用规则。

排查、新增或修改装修组件时，不能只看目录名或 README。事实来源应依次查看：`src/VisualComponent/modules/*/index.js` 的模块配置、`modules/index.js` 自动注册、`VisualSelect.vue` 的 `canUse`/`acceptType`/分组过滤、根编辑器初始化/校验/保存逻辑、实际业务调用方及商城 C 端同协议实现。README 只能作为导航，目前存在滞后，例如遗漏 `ArticleInfo`，并把实际的 `ImageSingle` 写成 `ImageOne`。

本知识覆盖 VisualComponent 组件、可视化组件、低代码组件、可视化搭建组件的编排扩展、页面搭建/装修、店铺装修、模块注册、物料协议、schema、配置面板、运行时渲染和 C 端 JSON 协议等自然问法。

## Solution

### 1. 编辑器、业务模块与基础控件的边界

- `src/VisualComponent/modules`：可加入页面并进入持久化 JSON 的一级装修物料。
- `src/VisualComponent/components`：上传、颜色、圆角、边距、事件、列表、校验等编辑器内部复用控件，不计入一级物料数量，也不直接成为 C 端装修协议。
- `src/VisualComponent/CustomCanvas/widgets`：一级 `Canvas` 模块内部的二级自由画布插件，拥有独立 `widgetList/widgetMap` 与 `Wxxx` ID。

编辑器采用选择区、手机预览区和配置区组合：`VisualSelect` 按分组、`canUse` 和页面类型过滤可拖拽物料；`VisualPreview` 负责预览、排序、选中和嵌套交互；当前模块的 `Edit.vue` 构成配置面板。根编辑器统一管理 `visualConfig`、`pageConfig`、`pageType`、未保存检查和父容器定位，并通过 `provide/inject` 提供给深层控件。

回答“当前低代码/可视化组件有哪些”时，默认统计 `modules` 下已完整自动注册的一级模块；再区分已注册、全局启用和当前页面可选，不把编辑器控件或 Canvas 二级插件混入一级计数。

### 2. 一级模块注册与配置协议

模块通常包含：

```text
modules/ModuleName/
├── index.js
├── Select.vue
├── Preview.vue
└── Edit.vue
```

`modules/index.js` 使用 `import.meta.glob('./*/index.js', { eager: true })` 自动发现模块。目录必须完整导出 `Select`、`Preview`、`Edit`、`config` 才会生成 `selectComponents`、`previewComponents`、`editComponents`、`modulesMap[id]` 和 `modulesList`。新增模块通常不需手改总注册表，但目录名必须符合当前识别规则，模块 `id` 必须稳定且全局唯一。

模块 `config` 的关键字段：

- `id`：管理端、持久化数据和 C 端共享的稳定协议标识。
- `data`、`visible`：新建实例的默认业务数据和可见性结构。
- `meta.title`、`meta.sort`、`meta.type`：选择面板标题、排序和分组。
- `meta.acceptType`：允许使用的页面类型；`meta.canUse`：是否全局显示在选择面板，未配置或为 `true` 才启用。
- `meta.multiple`、`meta.nestable`：是否允许同类重复添加、是否允许进入容器。`nestable` 本身不会实现完整嵌套生命周期。

### 3. 页面 JSON 与运行时契约

持久化核心结构为：

```js
{
  pageConfig,
  moduleList: [{ id, vid, visible, data }]
}
```

初始化时通过 `modulesMap[id]` 补回模块目录名、元数据和 Vue 实现。`id` 是稳定模块协议 ID；`vid` 是页面内实例 ID，用于区分多个相同模块，不能互相替代。

管理端与 C 端必须保持同名模块、同 ID 和向后兼容的数据语义。修改默认值不等于迁移历史 JSON；字段改名、删除或语义变化必须评估旧页面回显与 C 端运行时。未知模块 ID、缺失字段和停用模块也需要明确降级策略，不能只验证新建页面。

### 4. 当前一级可视化物料清单

截至 2026-12-15，源码完整注册 35 个一级模块，其中 `canUse !== false` 的有 32 个。选择面板还会按 `pageType` 的 `home`、`personal`、`micro`、`static` 过滤，因此 32 不是任何页面都会同时展示的数量。

- 图片 8：`ImageSingle` 单张图片、`ImageMultiple` 多张图片、`HotZone` 自定义热区、`Carousel` 轮播图、`HorizontalScroll` 横向滚动、`FloatingIcon` 悬浮图标、`Grid` 宫格、`ImageList` 图片列表。
- 辅助 11：`Title` 标题文本、`Notice` 公告、`Container` 容器、`Tabs` 分类切换、`SplitLine` 辅助分割、`RichText` 富文本、`Search` 搜索框、`Excel` Excel 表格、`Music` 背景音乐、`Video` 视频、`ArticleInfo` 文章资讯。
- 画布 1：`Canvas` 基础画布。
- 功能 3：`Popup` 弹窗、`AutoEvent` 自动执行、`AuthPopup` 授权弹窗；后两者 `canUse: false`。
- 业务 12：`Goods` 商品、`VipCard` 会员卡片、`UserInformation` 首页用户信息、`MyOrder` 我的订单、`PersonalCentreUserInfo` 个人中心用户信息、`PersonalCenterUserEquity` 用户权益、`PersonalCenterUserPoints` 用户积分、`PersonalCenterUserService` 平台服务、`FlashSale` 限时秒杀、`ShopClassify` 店铺、`MerchantService` 商户服务、`GroupPurchase` 拼团活动；`VipCard` 为 `canUse: false`。

页面类型包括 `home`（商城首页）、`personal`（个人中心）、`micro`（自定义/微页面）和 `static`（代码协议保留但业务入口尚未完整开放）。`UserInformation` 与 `PersonalCentreUserInfo` 界面标题均为“用户信息”，必须结合内部模块名及 `acceptType` 区分。判断实际可用性要分别检查四项导出、`canUse` 和 `acceptType`。

### 5. 编辑校验、嵌套、事件与 Canvas 边界

每个 `Edit.vue` 应通过 `defineExpose({ validate })` 暴露校验。保存时统一校验容器隐藏渲染各模块编辑器并逐个执行校验；失败后选中并滚动到对应模块。仅完成表单界面而未接入校验，会让无效配置进入页面 JSON。

当前树形能力是特例驱动，不是任意递归 schema。容器 `103` 与分类切换 `104` 在初始化、保存、校验展平、父模块定位、移动和删除等流程中有专门处理。新增嵌套模块时不能只设置 `nestable`，必须覆盖整条树形生命周期。

事件由 `VEvent`、`VEnvEvent` 等控件统一配置，并按页面类型、嵌套状态及 `WX`、`WX_MINI`、`APPLET` 等环境过滤。事件目标包括链接、小程序、业务/自定义页面、商品专题、分类、店铺及营销活动。新增跳转目标或营销活动选择器时，应同步检查编辑、序列化、环境过滤和 C 端执行器。

基础 `Canvas` 内部是独立自由画布协议，在 750px 设计宽度下支持拖拽、缩放、图层、复制、键盘微调和热区。当前 `CustomCanvas/widgets` 注册 7 个插件：启用 `CanvasText` 文本、`CanvasImage` 图片、`CanvasLine` 线条、`CanvasButton` 按钮、`CanvasGoods` 商品；停用 `CanvasData` 业务数据与 `CanvasMerchantServices` 商户服务。插件 `W001` 等 ID 不等于一级模块 ID，不能套用一级注册或持久化结论。

### 6. 新增或修改物料检查清单

1. 模块是否完整导出 `Select`、`Preview`、`Edit`、`config`，且 ID 稳定唯一并与 C 端一致。
2. `meta.type`、`sort`、`multiple`、`nestable`、`canUse`、`acceptType` 是否符合业务场景。
3. 默认 `data`、历史 JSON 和 C 端运行时是否向后兼容。
4. 选择缩略图、预览、编辑、校验、保存回显、复制、排序和删除是否一致。
5. 嵌套时是否覆盖初始化、序列化、校验、父级定位、移动和删除。
6. 事件是否覆盖页面类型、运行环境和运行时执行器。
7. 是否验证 loading、空数据、成功、错误、禁用、权限或资源不可用状态。
8. README 和 C 端同名模块是否需要同步更新；结论以源码为准。

## Lessons

- VisualComponent 的扩展单位不是单个 Vue 文件，而是跨编辑器、JSON 持久化与 C 端运行时的一套模块协议。
- 自动发现减少总注册表维护，但不替代 ID、页面类型、可用性、校验、嵌套与兼容性检查。
- `modules`、编辑器 `components` 与 Canvas `widgets` 的边界必须明确。
- “目录存在”“完整注册”“全局启用”“当前页面可选”是不同状态；清单必须注明统计口径和核验日期。
- README 不能作为物料清单的唯一事实来源；应从模块配置、选择面板过滤及实际调用方核验。
- 为扩大检索覆盖，应自然覆盖“可视化搭建、低代码、页面装修、物料、schema、运行时渲染”等同义表达，不机械堆砌关键词。

## 本项目差异点

- 这是 Vue 3 + Vite JavaScript 管理后台；组件通过 `unplugin-vue-components` 自动引入，新增模块沿用 `<script setup>`、现有 Element Plus 封装和 `src/VisualComponent` 局部 SCSS 约定。
- 三栏编辑器由 `VisualComponent/index.vue` 持有 `visualConfig`、`pageConfig`，通过 `provide/inject` 传递给 `VisualSelect`、`VisualPreview`、`VisualConfig` 和深层控件；业务页面负责接口读写 JSON、页面类型和发布流程。
- `meta.type === 'function'` 的模块从普通手机预览列表分离，由 `VFunctionalArea` 管理，不能只实现普通 `Preview.vue`。
- 首页、个人中心和微页面通过 `siteConfig` API 保存/恢复 JSON，并涉及历史版本和预发布信息；营销活动大厅存在旧接入方式，复用编辑器时应以站点配置页面的 `type`、`v-model`、`init/save/validate` 调用链为基线。
