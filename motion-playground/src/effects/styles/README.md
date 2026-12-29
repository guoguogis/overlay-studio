# 全局风格 · 结构版

2026-09-13：初版统一底板方案被用户否定，已改为透明内容结构。11 个工程 style ID 保持不变，旧工程仍能读取。

## 实现

- `catalog.ts`：风格目录与色彩；旧材质变量保留供独立绘制组件使用，不再用于通用大底板。
- `motionStyles.css`：逐卡透明表面，以及 11 套对标题、人物、引用、解释、列表、比较、图表和流程节点的排版/图形规则。数据柱长度、图表比例、图像像素由原组件负责。
- `designMotion.tsx`：对明确列出的内部内容单元逐项揭示和移动；使用卡片时间与现有倍速，支持回拖。原 HUD / sketch 路径不运行此时钟。
- `identify.tsx`：所有注册组件统一进入风格作用域，保留原组件和参数。
- `FamilyGallery.tsx`：开发态 `?style-family=1`，八种真实卡片对照，可换视频、横竖版、明暗和时间点。
- `StyleGallery.tsx`：开发态 `?style-gallery=1`，逐卡检查全部注册组件。

这里的“全库接入”不代表每个动效独立重新编写：内容卡按语义类共享设计规则；特殊 3D、媒体、粒子与纯运镜保留其功能结构，应用适合的字体、图形或绘制调色。真实页面、视频、图片与 Lottie 内部内容不重绘。玻璃底幕本身就是用户选择的画面处理，因此与装饰性标题底板区别处理。

## 验证

本地 Vite 地址需为 `http://localhost:5177`。

```sh
npm run test:styles
npm run verify:style-families
node scripts/verify-style-families.mjs --vertical
node scripts/verify-style-families.mjs --light
npm run verify:style-export
npm run verify:style-ui
npm run verify:styles
npm run check:cards
npm run build
```

整套检查包括八种代表卡在 11 个风格中的透明表面、边界与最终读数；导出检查比较单卡/整片和先回拖再返回的帧状态。全库检查覆盖注册根、样式目标和运行异常，不是全库卡片逐帧人工审美验收。用户设计验收尚未完成；未打包替换桌面 App。
