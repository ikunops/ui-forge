---
name: glassforge
description: "Use when: 用户要求生成或修改毛玻璃/玻璃拟态样式 (glassmorphism, frosted glass, 半透明模糊卡片, backdrop-filter), 或涉及 GlassForge 项目开发 (新增组件类型、新增样式家族、新增参数、修改 engine.js / presets.js / app.js / SCHEMA / DEFAULTS / FAMILIES)。"
---

# GlassForge Skill

GlassForge 是一个「玻璃拟态 (Glassmorphism) 组件生成器」:可视化调节 50+ 个毛玻璃参数,生成可复制的 CSS 或自包含 HTML。本 Skill 提供两层知识:**A. 通用毛玻璃 CSS 配方**(跨项目可用);**B. GlassForge 项目开发指南**(项目内架构与扩展手册)。

## A. 通用毛玻璃 CSS 知识(跨项目)

### A1. 核心配方

玻璃拟态 = 半透明背景 + 背景模糊 + 半透明白色描边 + 柔和投影。最小可用版:

```css
.glass {
  background: rgba(255, 255, 255, 0.25);
  backdrop-filter: blur(16px) saturate(180%) brightness(100%) contrast(100%);
  -webkit-backdrop-filter: blur(16px) saturate(180%); /* Safari 前缀 */
  border: 1px solid rgba(255, 255, 255, 0.5);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.37);
}
```

注意:`backdrop-filter` 只对「背后的内容」生效,元素自身背景必须半透明才能透出模糊效果;无背景图时需在容器放渐变光斑或图片。

### A2. 常用参数速查(与 GlassForge 引擎同名同义)

| 参数 | 类型/范围 | 作用 |
|------|-----------|------|
| `blur` | 0–60px,默认 16 | 背景模糊强度,玻璃感核心 |
| `bgOpacity` | 0–1,默认 0.25 | 背景透明度,越低越透 |
| `bgColor` | 色值 | 玻璃底色(白/彩) |
| `saturate` | 50–300%,默认 180 | 背景色彩饱和度,液态玻璃常用 200+ |
| `brightness` / `contrast` | 50–150% | 背景亮度/对比度,液态效果常用微调 |
| `borderWidth` / `borderOpacity` | 0–px / 0–1 | 描边,默认白色半透明描边是玻璃质感关键 |
| `shadowX/Y/Blur/Opacity` | 偏移/模糊/透明度 | 投影,`shadowColor` 可染成彩色(如 `#007AFF`)营造辉光 |
| `liquid` + `liquidIntensity` + `materialThickness` | 开关/0–100 | 「液态玻璃」:材质厚度带来的折射感 |
| `flow` + `flowDirection` + `flowSpeed` | 开关/方向/速度 | 流动扫光动画(horizontal/vertical/diagonal/radial) |
| `jelly` | 开关 | 果冻弹性 |
| `innerShadow` | 开关 | 内阴影,增强体积感(厚玻璃) |
| `gradientBorder` + `gradFrom`/`gradTo`/`gradAngle` | 开关/色值 | 渐变描边 |
| `hoverScale` | 1.0+ | 悬停放大 |
| `tilt` + `tiltStrength` | 开关/度数 | 鼠标倾斜 3D 跟随 |
| `spot` + `spotStrength` | 开关/0–1 | 顶部聚光高光点 |
| `bevel` + `bevelStrength` | 开关/强度 | 法式斜边:棱镜色散描边 + 方向性切面 |
| `pressEffect` | 开关 | 按压下沉(仅按钮型组件) |

### A3. 风格阶梯参考

- **经典玻璃**:blur 10–16,白底 0.25,白边 1px/0.5,阴影 0 8px 32px/0.18
- **苹果 Vision Pro**:blur 20,白底 0.15,0.5px 白边,彩色长阴影,saturate 200+
- **液态水晶**:blur 30,saturate 300,彩色阴影 `#FF3B30`,liquid + flow 全开
- **3D 壁厚**:blur 24 + 彩色渐变底 + 背光轮廓 + 内暗影 + 出射折射光带 + 高光罩
- **法式液态**:bgOpacity 压到 0.05(几乎全透)+ 内阴影体积感 + 顶部折射高光 + 彩色辉光阴影

## B. GlassForge 项目开发指南

### B1. 架构铁律(最高优先级,违反即 bug)

- **「形状(圆角/尺寸)」由组件类型决定** —— 见 `presets.js` 的 `COMPONENT_SHAPE`。
- **「玻璃观感(模糊/颜色/边框/阴影/特效)」由样式家族决定** —— 见 `presets.js` 的 `FAMILIES`。
- 因此:**家族预设只写观感,绝不写 `borderRadius`**。同一块玻璃面在不同组件上只是形状/尺寸不同。
- 预设 `p` 是 `engine.js` `DEFAULTS` 的覆盖项,可继续被侧栏手动覆盖。

### B2. 文件职责与加载顺序

```
index.html       骨架,script 顺序:engine.js → presets.js → app.js
assets/js/engine.js    核心引擎:参数模型 + CSS 生成,不碰 DOM
assets/js/presets.js   纯数据:组件类型 + 样式家族
assets/js/app.js       应用层:渲染/交互/导出(最大)
assets/css/tokens.css  设计令牌(含全局光源向量)
server.js        Node 原生静态服务器(node server.js → http://localhost:8080),零依赖
```

全部 IIFE + `window.GlassForge` 共享命名空间,零依赖零模块系统。

### B3. 新增一个组件类型

1. `presets.js` → `COMPONENTS` 数组加 `{ key, label }`。
2. `presets.js` → `COMPONENT_SHAPE` 加圆角(`999` = 全圆角胶囊,用于 progress/segmented/switch/badge 等)。
3. 若该组件需要专属参数(如 progress 的 `progressFill`),在 `engine.js` → `SCHEMA` 用 `onlyFor` 标注。
4. 按压类组件(button/switch/power-switch/tabs)已在 `PRESS_COMPONENTS` 白名单;其余组件侧栏自动隐去 `pressEffect`。

### B4. 新增一个样式家族

1. `presets.js` → `FAMILIES` 加条目 `{ label, variants: [{ name, p }] }`。
2. `p` 只写观感参数(blur/bgColor/border/shadow/saturate/liquid/flow…),**不写 borderRadius**。
3. 需要「专用参数引擎」时用 `fx` 字段(如 `thickness3d: { fx: ['thickness3d'] }`),面板仅在选中该家族时显示这些控件。
4. 与公共引擎冲突时用 `closed` 字段整组关闭(3D 家族关闭了 liquid/jelly/flow/roughness/refraction/tilt/spot/hoverScale/pressEffect,因为它自带 transform/按压/悬停物理)。

### B5. 新增一个参数

1. `engine.js` → `DEFAULTS` 加默认值。
2. `engine.js` → `SCHEMA` 加控件定义(`type: range | color | toggle`,`showIf` 表示依赖某开关才显示,`onlyFor` 限定组件)。
3. `engine.js` → `generateCSS(selector, params, ...)` 中消费该参数。
4. 需要时在 `FAMILIES` 各家族的 `p` 里覆盖。

### B6. 常用开发操作

- **跑起来**:`node server.js`,浏览器打开 `http://localhost:8080`。
- **导出**:app.js 支持复制 CSS、复制完整 HTML、下载自包含 HTML(内嵌 tokens.css + 骨架 CSS + 交互脚本)。
- **组件清单**:tabs 标签页 / button 按钮 / input 输入框 / card 卡片 / statusbar 状态栏 / sidebar 侧边栏 / progress 进度条 / segmented 分段器 / switch 开关 / power-switch 电源开关 / badge 标签。
- **已有家族**:classic 经典 / apple 苹果 / liquid 液态 / gradient 渐变果冻 / aurora 暗色极光 / french 法式液态 / iridescent 虹彩聚光 / mint 薄荷厚亚克力 / halo 双层光晕白 / glow 底部虹彩辉光 / frosted 空白磨砂 / thick 厚透玻璃 / thickness3d 3D 壁厚液态。

### B7. 注意事项

- 流动动画关键帧按方向命名(`gfFlowHorizontal/Vertical/Diagonal/Radial`),避免多模块共用同名 `@keyframes` 互相覆盖。
- 新增家族/参数后,确保 `SCHEMA` 控件能驱动它,否则侧栏调不到。
- `reference/` 目录是开发时的竞品(ToolJSON)快照,仅作样式灵感,不参与构建、不要修改。
