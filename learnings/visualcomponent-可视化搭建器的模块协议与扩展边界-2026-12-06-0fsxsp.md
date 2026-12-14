---
title: "VisualComponent 可视化搭建器的模块协议与扩展边界"
author: 查查
date: 2026-12-06
tags: [workflow, pattern, best-practice, config, 低代码]
session: { platform: codex, sessionId: 01a24617-014c-7503-981a-18ffb7a381f3 }
---

## Context

`eshop-admin-equity/src/VisualComponent` 不是普通 Vue 组件库，而是运营后台的可视化搭建器、低代码页面编辑器和页面装修引擎：它通过拖拽模块生成页面 JSON，再由商城 C 端按相同模块 ID 和数据协议渲染。团队成员问“VisualComponent 是什么/做什么”、有哪些可视化或低代码组件、以及如何编排和扩展物料时，应先区分可拖拽业务模块、编辑器基础控件和画布内部插件，再追踪其协议与实际调用链。

本 Learning 的适用范围仅限于 `eshop-admin-equity/src/VisualComponent` 的管理端可视化搭建与低代码装修协议，以及它与商城 C 端运行时之间的模块 ID、页面 JSON、事件和兼容性契约边界。它不适用于其他前端仓库的一般组件库、表单设计器或编辑器，也不把本项目的目录结构、35/32 模块统计、页面类型、事件枚举和 Canvas 插件约定推广为团队所有前端项目的通用规范。

排查、新增或修改装修组件时，不能只看目录名或 README。事实来源应依次是模块 `index.js`、`modules/index.js` 注册逻辑、`VisualSelect.vue` 的过滤逻辑、编辑器保存/初始化逻辑、实际业务调用方以及 C 端同协议实现。README 当前存在滞后，例如遗漏“文章资讯”，并把实际的 `ImageSingle` 写成 `ImageOne`。

本知识同时适用于 VisualComponent 组件、可视化组件、低代码组件、可视化搭建组件的编排扩展，以及页面搭建、页面装修、店铺装修、低代码编辑器、组件注册、装修模块、物料协议、模块 schema、配置面板、手机预览、运行时渲染和 C 端 JSON 协议等自然问法。

## Solution

### 1. 编辑器、业务模块与基础控件的边界

编辑器采用选择区、手机预览区、配置区的组合结构：

- `VisualSelect` 展示可拖拽物料，并按分组、`canUse` 和页面类型过滤。
- `VisualPreview` 在手机尺寸容器中完成预览、排序、选中和嵌套交互。
- 当前模块的 `Edit.vue` 构成配置面板；页面配置与模块配置由根编辑器统一管理。
- 根组件通过 `provide/inject` 共享 `visualConfig`、`pageConfig`、`pageType`、未保存检查和父容器定位能力。

`src/VisualComponent/modules` 是可被用户加入页面、进入持久化 JSON 的一级业务模块；`src/VisualComponent/components` 是编辑器内部复用控件，例如上传、颜色、圆角、边距、事件、列表和校验组件。后者不应被统计为可拖拽物料，也不应直接成为 C 端装修协议的一部分。

回答“当前低代码组件有哪些”或“当前可视化组件有哪些”时，统计口径应是 `modules` 下已完成自动注册的一级模块，再结合 `meta.canUse` 与 `meta.acceptType` 判断当前页面是否可选；不能把编辑器内部 `components` 控件、Canvas 二级插件或仅存在目录但未完整导出的实现混在同一组件清单中。

### 2. 模块自动注册协议

一级模块采用固定结构：

```text
modules/ModuleName/
├── index.js
├── Select.vue
├── Preview.vue
└── Edit.vue
```

缩略图等资源按模块需要附加。`modules/index.js` 使用 `import.meta.glob('./*/index.js', { eager: true })` 自动发现模块。只有同时导出 `Select`、`Preview`、`Edit`、`config` 的目录才会被注册，随后生成：

- `selectComponents[ModuleNameSelect]`
- `previewComponents[ModuleNamePreview]`
- `editComponents[ModuleNameEdit]`
- `modulesMap[id]`
- `modulesList`

因此新增模块不需要手改总注册表，但目录名必须能被当前正则识别，四项导出缺一不可，模块 `id` 必须稳定且全局唯一。

模块 `index.js` 导出的 `config` 提供稳定 `id`、默认 `data`、`visible` 和 `meta`。关键字段包括：

- `id`：跨管理端、持久化数据和 C 端运行时的稳定协议标识。
- `meta.title`、`meta.sort`、`meta.type`：展示名、排序与分组。
- `meta.acceptType`：允许使用的页面类型。
- `meta.multiple`：是否允许同类模块重复添加。
- `meta.nestable`：是否允许进入容器。
- `meta.canUse`：是否出现在左侧选择面板；未配置或为 `true` 才显示。
- `data`：新建实例的默认业务数据。
- `visible`：时间、渠道等可见性结构。

### 3. 页面 JSON 与运行时契约

持久化结构的核心是：

```js
{
  pageConfig,
  moduleList: [{ id, vid, visible, data }]
}
```

初始化时通过 `modulesMap[id]` 补回模块目录名、元数据和 Vue 组件实现。`vid` 是页面内实例 ID，用于区分多个相同模块，不能用稳定模块 `id` 代替。

管理端与 C 端必须保持同名模块、同 ID 和向后兼容的数据结构。修改默认值不等于迁移历史 JSON；字段改名、删除或语义变化必须同时评估旧页面回显与 C 端运行时兼容性。未知模块 ID、缺失字段和停用模块也需要明确降级策略，不能只验证新建页面。

### 4. 当前低代码组件与可视化组件清单

注册分组包括 `img`、`assist`、`business`、`function`、`canvas`、`canvasTemplate`。当前没有实际注册的 `canvasTemplate` 一级模块。

页面类型包括：

- `home`：商城首页。
- `personal`：个人中心。
- `micro`：自定义页面或微页面。
- `static`：代码协议保留，但当前业务入口尚未完整开放。

当前低代码组件有哪些？按自动注册与选择面板的实际配置，当前源码共注册 35 个一级可视化模块，其中 32 个低代码组件在选择面板启用：

- 图片 8 个：单张图片、多张图片、自定义热区、轮播图、横向滚动、悬浮图标、宫格、图片列表。
- 辅助 11 个：标题文本、公告、容器、分类切换、辅助分割、富文本、搜索框、Excel 表格、背景音乐、视频、文章资讯。
- 画布 1 个：基础画布。
- 功能 3 个：弹窗、自动执行、授权弹窗；后两者 `canUse: false`。
- 业务 12 个：商品、会员卡片、首页用户信息、我的订单、个人中心用户信息、用户权益、用户积分、平台服务、限时秒杀、店铺、商户服务、拼团活动；会员卡片 `canUse: false`。

因此“目录存在”“已自动注册”“当前页面可选择”是三个不同状态。判断可用性必须同时检查四项导出、`meta.canUse` 和 `meta.acceptType`。

### 5. 编辑校验、嵌套与事件扩展边界

每个 `Edit.vue` 应通过 `defineExpose({ validate })` 暴露校验。保存时由校验容器隐藏渲染各模块编辑器并逐个执行校验；失败后选中并滚动到对应模块。仅完成表单界面而未接入 `validate`，会让无效配置进入页面 JSON。

当前树形能力是特例驱动，不是任意递归 schema：容器 `103` 与分类切换 `104` 在初始化、保存、校验、父模块定位和删除等流程中有专门处理。新增另一种嵌套容器时，不能只设置 `nestable`，必须逐条扩展整条树形生命周期。

事件由 `VEvent`、`VEnvEvent` 等编辑器控件统一配置，并按页面类型、嵌套状态及 `WX`、`WX_MINI`、`APPLET` 等运行环境过滤。事件目标覆盖链接、小程序、业务页面、自定义页面、商品专题、分类、店铺及营销活动。新增跳转目标或营销活动选择器时，需要同步核对事件编辑、序列化数据、环境过滤和 C 端执行器。

基础画布内部还有自由画布插件体系，在 750px 设计宽度下支持拖拽、缩放、图层、复制、键盘微调和热区。当前 7 个画布插件中启用文本、图片、线条、按钮和商品，业务数据与商户服务暂时停用。它属于一级 `Canvas` 模块内部的二级协议，不能直接套用一级模块的自动注册结论。

### 6. 扩展检查清单

新增或修改 VisualComponent 物料时，至少检查：

1. 模块目录是否完整导出 `Select`、`Preview`、`Edit`、`config`。
2. 模块 ID 是否唯一、稳定，并与 C 端实现一致。
3. `meta.type`、`sort`、`multiple`、`nestable`、`canUse`、`acceptType` 是否符合业务场景。
4. 默认 `data`、历史 JSON 与 C 端运行时是否向后兼容。
5. `Edit.vue` 是否暴露并覆盖必填、异步和边界校验，失败后能正确定位。
6. 预览、选择缩略图、编辑态、保存回显、复制、排序、删除是否一致。
7. 若涉及嵌套，是否覆盖初始化、序列化、校验、父级定位、移动和删除。
8. 若涉及事件，是否覆盖不同页面类型、端环境和运行时执行器。
9. 是否验证 loading、空数据、成功、错误、禁用、权限或资源不可用状态。
10. README 和 C 端同名模块是否同步更新，且以源码验证结果为准。

## Lessons

- VisualComponent 的扩展单位不是一个 Vue 文件，而是一套跨编辑器、JSON 持久化和 C 端运行时的模块协议。
- 自动发现减少了总注册表维护，但不会替代 ID、页面类型、可用性、校验、嵌套与兼容性检查。
- `modules` 与 `components` 的边界必须明确：前者是装修物料，后者是编辑器基础控件。
- README 只能作为导航，组件清单和可用状态必须从模块配置及选择面板过滤逻辑确认。
- 为扩大团队知识复用，应在标题和正文中覆盖“可视化搭建、低代码、页面装修、物料、schema、运行时渲染”等同义检索入口，而不是只依赖项目专有名词 `VisualComponent`。

## 本项目差异点（在通用模块协议之上）

- **运行端与构建约定**：这是 Vue 3 + Vite 的 JavaScript 管理后台，组件目录通过 `unplugin-vue-components` 自动引入；新增模块应沿用 `<script setup>`、现有 Element Plus 封装和 `src/VisualComponent` 的局部 SCSS 约定，不把通用协议误解成 TypeScript 或独立组件包规范。
- **编辑器状态组织**：本项目的三栏编辑器由 `VisualComponent/index.vue` 统一持有 `visualConfig`、`pageConfig`，通过 `provide/inject` 给 `VisualSelect`、`VisualPreview`、`VisualConfig` 及深层控件使用；业务页面只负责接口读写 JSON、页面类型和发布流程。
- **功能模块的渲染差异**：`meta.type === 'function'` 的模块会从普通手机预览列表中分离，并由 `VFunctionalArea` 管理；新增弹窗、自动执行等非页面流模块时，不能只实现普通 `Preview.vue`。
- **嵌套扩展仍是核心边界**：`Container(103)` 与 `Tabs(104)` 之外没有通用递归容器协议；新增嵌套模块必须同步检查初始化、序列化、校验展平、父级定位、移动和删除，不能仅依赖 `meta.nestable`。
- **Canvas 是二级协议**：`Canvas(201)` 内部另有 `CustomCanvas/widgets` 自动注册体系，当前 7 个控件为文本、图片、业务数据、线条、按钮、商品、商户服务；这些控件的 `widget id`（如 `W001`）不等同于一级模块 ID，扩展时应分别维护 `widgetList/widgetMap` 与一级 `modulesMap`。
- **页面入口差异**：首页、个人中心、微页面通过 `siteConfig` API 保存和恢复 JSON，并支持历史版本/预发布信息；营销活动大厅存在旧接入方式，复用编辑器时应以站点配置页面的 `type`、`v-model`、`init/save/validate` 调用链为基线。
- **事实核对优先级**：仓库 README 对模块数量和命名存在滞后（例如 `ArticleInfo`、`ImageSingle`），实际可用性必须以 `modules/*/index.js`、`VisualSelect` 过滤和当前业务调用方为准。
