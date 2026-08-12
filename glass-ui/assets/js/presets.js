/**
 * GlassForge · 主题注册表（组件库 + 预设家族库 + 引擎参数库）
 * -------------------------------------------------------------
 * 架构（2026-08 定稿）：
 *   网站主体 → 大主题 THEMES → 每个主题下三个库：
 *     1. 组件库 components：类型目录（跨主题共享），形状 shapes 可按主题覆盖
 *     2. 预设家族库 families：玻璃观感预设，p 只写观感、绝不写 borderRadius
 *     3. 引擎参数库 engine：三类参数
 *        base      公共基础类：本主题所有组件/家族可见
 *        generic   通用类：本主题全体组件可开，默认值按组件区分（defaultOn）
 *        dedicated 专用类：仅部分组件（onlyFor）或预设家族（engine+fx）开放；家族专用默认隐藏
 *
 * 架构铁律（用户明确）：
 *   - 「形状（圆角/尺寸）」由组件类型决定，主题可覆盖 —— 见 shapes。
 *   - 「玻璃观感（模糊/颜色/边框/阴影/特效）」由样式家族决定。
 *   家族预设 p 是引擎默认值的覆盖项，可继续被侧栏手动覆盖。
 *   新家族 = 在当前主题 families 加一个条目 → 观感自动覆盖到该主题所有组件。
 */
(function () {
  'use strict';

  // 形状（圆角）默认表：由「组件类型」决定；主题可在 shapes 中覆盖（如赛博风用更锐利的圆角/更扁的尺寸）。
  const SHAPE_DEFAULT = {
    tabs: 14, button: 12, input: 12, card: 20, statusbar: 16, sidebar: 18, progress: 999, segmented: 999, switch: 999, badge: 999, 'power-switch': 999
  };

  // 组件库：跨主题共享的类型目录。
  const COMPONENTS = [
    { key: 'tabs', label: '标签页' },
    { key: 'button', label: '按钮' },
    { key: 'input', label: '输入框' },
    { key: 'card', label: '卡片' },
    { key: 'statusbar', label: '状态栏' },
    { key: 'sidebar', label: '侧边栏' },
    { key: 'progress', label: '进度条' },
    { key: 'segmented', label: '分段器' },
    { key: 'switch', label: '开关' },
    { key: 'power-switch', label: '电源开关' },
    { key: 'badge', label: '标签' }
  ];

  const THEMES = {
    // ================= 大主题：玻璃拟态 =================
    glass: {
      label: '玻璃拟态',
      components: COMPONENTS,
      shapes: Object.assign({}, SHAPE_DEFAULT),
      families: {
        classic: {
          label: '经典样式',
          variants: [
            { name: '经典玻璃', p: { accent: '#6366f1', blur: 10, bgOpacity: 0.25, borderWidth: 1, borderOpacity: 0.5, shadowX: 0, shadowY: 8, shadowBlur: 32, shadowOpacity: 0.18, bgColor: '#ffffff', shadowColor: '#000000', saturate: 180, textColor: '#1a1a2e' } },
            { name: '极简白', p: { blur: 8, bgOpacity: 0.6, borderWidth: 0, shadowBlur: 32, shadowOpacity: 0.15, bgColor: '#ffffff', textColor: '#1a1a1a', saturate: 180 } },
            { name: '柔和模糊', p: { blur: 25, bgOpacity: 0.15, borderWidth: 1, borderOpacity: 0.1, shadowBlur: 50, shadowOpacity: 0.2, bgColor: '#ffffff', saturate: 150 } },
            { name: '微透玻璃', p: { accent: '#38bdf8', blur: 5.5, bgOpacity: 0.08, borderWidth: 0.5, borderOpacity: 0.15, shadowX: 0, shadowY: 8, shadowBlur: 8, shadowOpacity: 0.05, bgColor: '#ffffff', shadowColor: '#000000', saturate: 100, textColor: '#ffffff' } }
          ]
        },
        apple: {
          label: '苹果风格',
          variants: [
            { name: 'Vision Pro', p: { accent: '#0a84ff', blur: 20, borderWidth: 0.5, borderOpacity: 0.3, shadowX: 0, shadowY: 16, shadowBlur: 60, shadowOpacity: 0.25, bgColor: '#ffffff', bgOpacity: 0.15, shadowColor: '#000000', saturate: 200, contrast: 120, brightness: 110, liquid: true, liquidIntensity: 80, materialThickness: 80, flow: true, flowDirection: 'radial', flowSpeed: 2, innerShadow: true } },
            { name: 'iOS18 液态', p: { blur: 15, borderWidth: 1, borderOpacity: 0.25, shadowX: 0, shadowY: 12, shadowBlur: 40, shadowOpacity: 0.3, bgColor: '#007AFF', bgOpacity: 0.2, shadowColor: '#007AFF', saturate: 220, contrast: 115, brightness: 105, liquid: true, liquidIntensity: 70, materialThickness: 60, flow: true, flowDirection: 'horizontal', flowSpeed: 4, gradientBorder: true, gradientStyle: 'linear', gradAngle: 45, gradFrom: '#007AFF', gradTo: '#5856D6' } },
            { name: 'iOS26 Ultra', p: { blur: 35, borderWidth: 0.5, borderOpacity: 0.4, shadowX: 0, shadowY: 20, shadowBlur: 80, shadowOpacity: 0.2, bgColor: '#007AFF', bgOpacity: 0.08, shadowColor: '#007AFF', saturate: 280, contrast: 140, brightness: 95, liquid: true, liquidIntensity: 95, materialThickness: 95, flow: true, flowDirection: 'radial', flowSpeed: 2.5, gradientBorder: true, gradAngle: 135, gradFrom: '#007AFF', gradTo: '#FF2D55', innerShadow: true } },
            { name: 'macOS Sequoia', p: { accent: '#0a84ff', blur: 25, borderWidth: 0, shadowX: 0, shadowY: 20, shadowBlur: 80, shadowOpacity: 0.4, bgColor: '#1D1D1F', bgOpacity: 0.12, shadowColor: '#000000', saturate: 250, contrast: 130, brightness: 90, liquid: true, liquidIntensity: 90, materialThickness: 90, flow: true, flowDirection: 'vertical', flowSpeed: 1.5, textColor: '#ffffff' } }
          ]
        },
        liquid: {
          label: '液态效果',
          variants: [
            { name: '液态水晶', p: { blur: 5, borderWidth: 2, borderOpacity: 0.4, shadowX: 0, shadowY: 24, shadowBlur: 100, shadowOpacity: 0.5, bgColor: '#FF3B30', bgOpacity: 0.10, shadowColor: '#FF3B30', saturate: 300, contrast: 150, brightness: 120, liquid: true, liquidIntensity: 100, materialThickness: 80, flow: true, flowDirection: 'radial', flowSpeed: 5 } },
            
          ]
        },
        // —— 来自主题包的玻璃向预设 ——
        /* `glass` 家族已移除，避免和 classic/浅色重复 */
        gradient: {
          label: '渐变果冻',
          variants: [
            // 源 liquid.css 的 card 是「渐变填充背景 + 白边 + 流动动画」，并非渐变描边；去掉 gradientBorder，用淡紫实色近似蓝→粉渐变，保留流动。
            { name: '渐变果冻', p: { blur: 8, bgOpacity: 0.22, bgColor: '#d8ccff', borderWidth: 1, borderOpacity: 0.5, shadowX: 0, shadowY: 6, shadowBlur: 20, shadowColor: '#6366f1', shadowOpacity: 0.15, saturate: 150, contrast: 100, brightness: 102, flow: true, flowDirection: 'horizontal', flowSpeed: 8, textColor: '#222222' } }
          ]
        },
        aurora: {
          label: '暗色极光',
          variants: [
            // 源 aurora.css 的 card 是「紫/粉/青 渐变填充 + 白边」，并非渐变描边；去掉 gradientBorder，保留白边 + 紫晕影。
            { name: '暗色极光', p: { blur: 14, bgOpacity: 0.16, bgColor: '#6d28d9', borderWidth: 1, borderOpacity: 0.12, shadowX: 0, shadowY: 8, shadowBlur: 32, shadowColor: '#8b5cf6', shadowOpacity: 0.18, saturate: 150, contrast: 100, brightness: 100, textColor: '#ffffff' } },
            { name: '极光玻璃', p: { accent: '#8b5cf6', blur: 12, bgOpacity: 0.22, bgColor: '#00ffc8', bgGradient: true, bgGradTo: '#ff00b4', bgGradOpacity: 0.2, bgGradAngle: 135, borderWidth: 1, borderOpacity: 0.4, shadowX: 0, shadowY: 8, shadowBlur: 32, shadowColor: '#000000', shadowOpacity: 0.2, saturate: 160, contrast: 100, brightness: 100, textColor: '#ffffff' } }
          ]
        },
        // —— 法式液态玻璃（用户参考图）：通透水晶玻璃 + 内阴影体积感 + 顶部/边缘折射高光 + 材质厚度染色辉光 ——
        // 透明是核心：bgOpacity 压到极低（只留被透明玻璃挡住的错觉）；已取消渐变描边，颜色仅由阴影色(薄荷/青柠/奶油)体现。
        french: {
          label: '法式液态玻璃',
          fx: ['frenchOptics'],
          variants: [
{ name: '法式薄荷', p: { blur: 14, bgOpacity: 0.04, bgColor: '#ffffff', borderWidth: 1.5, borderColor: '#ffffff', borderOpacity: 0.55, shadowX: 0, shadowY: 16, shadowBlur: 40, shadowColor: '#2dd4bf', shadowOpacity: 0.28, saturate: 170, contrast: 105, brightness: 105, textColor: '#134e4a', liquid: true, liquidIntensity: 25, materialThickness: 70, jelly: true, flow: false, roughness: 0, refraction: 35, innerShadow: true, hoverScale: 1.03, tilt: true, tiltStrength: 8, spot: true, spotStrength: 0.85, bevel: true, bevelStrength: 75, blockTint: '#a7f3d0', frenchOptics: true, topGlow: 0.45, glassThickness: 4, lensBump: 1, causticSize: 4, causticColor: '#5eead4', highlightAlpha: 0.85, innerShadeAlpha: 0.22 } },
{ name: '法式冰感', p: { blur: 12, bgOpacity: 0.05, bgColor: '#ffffff', borderWidth: 1, borderColor: '#ffffff', borderOpacity: 0.5, shadowX: 0, shadowY: 6, shadowBlur: 30, shadowColor: '#000000', shadowOpacity: 0.22, saturate: 130, contrast: 105, brightness: 100, textColor: '#0f172a', refraction: 20, hoverScale: 1.02, tilt: true, tiltStrength: 6, spot: true, spotStrength: 0.7, frenchOptics: true, topGlow: 0.6, glassThickness: 6, lensBump: 3, causticSize: 6, causticColor: '#a7f3d0', highlightAlpha: 0.85, innerShadeAlpha: 0.25 } },
{ name: '冰感磨砂', p: { blur: 18, bgOpacity: 0.06, bgColor: '#ffffff', borderWidth: 1, borderColor: '#ffffff', borderOpacity: 0.4, shadowX: 0, shadowY: 8, shadowBlur: 28, shadowColor: '#000000', shadowOpacity: 0.18, saturate: 120, contrast: 102, brightness: 100, textColor: '#334155', frenchOptics: true, topGlow: 0.45, glassThickness: 4, lensBump: 2, causticSize: 4, causticColor: '#a7f3d0', highlightAlpha: 0.8, innerShadeAlpha: 0.2 } }
          ]
        },
        // —— 来自 glass-buttons.html 的按钮玻璃风格集合 ——
        // 注意：按钮是「组件类型」（见 COMPONENTS），这些玻璃风格是「样式预设」（样式家族），
        // 各自独立成族，可套用到全部组件（含按钮），与 classic/apple/liquid 平级。
        // 形状由组件决定，这里不再写 borderRadius。
        iridescent: {
          label: '虹彩聚光',
          variants: [
            // 源 glass-buttons.html 的 .glass-btn-1(Iridescent Spotlight) 是「白边 + 内部彩色辉光(::after 模糊渐变)」，并无渐变描边；去掉 gradientBorder，保留流动近似那道彩色辉光。
            { name: '虹彩聚光', p: { accent: '#a855f7', blur: 20, bgOpacity: 0.25, bgColor: '#ffffff', borderWidth: 1, borderOpacity: 0.6, shadowX: 0, shadowY: 8, shadowBlur: 32, shadowColor: '#000000', shadowOpacity: 0.08, saturate: 170, contrast: 100, brightness: 100, textColor: '#333333', flow: true, flowDirection: 'horizontal', flowSpeed: 6 } },
            
          ]
        },
        mint: {
          label: '薄荷厚亚克力',
          variants: [
            { name: '薄荷厚亚克力', p: { accent: '#10b981', blur: 16, bgOpacity: 0.45, bgColor: '#b4d2b4', borderWidth: 2, borderOpacity: 0.8, shadowX: 0, shadowY: 4, shadowBlur: 16, shadowColor: '#005000', shadowOpacity: 0.1, saturate: 150, contrast: 100, brightness: 100, innerShadow: true, textColor: '#1a3a1a' } }
          ]
        },
        halo: {
          label: '双层光晕白',
          variants: [
            { name: '双层光晕白', p: { blur: 20, bgOpacity: 0.7, bgColor: '#ffffff', borderWidth: 1, borderOpacity: 0.9, shadowX: 0, shadowY: 4, shadowBlur: 20, shadowColor: '#3c64b4', shadowOpacity: 0.08, saturate: 150, contrast: 100, brightness: 100, refraction: 30, textColor: '#1a3670' } }
          ]
        },
        glow: {
          label: '底部虹彩辉光',
          variants: [
            // 源 glass-buttons.html 的 .glass-btn-4(Bottom Iridescent Glow) 是「白边 + 底部内部彩色辉光(::after)」，并无渐变描边；去掉 gradientBorder，保留流动近似底部辉光。
            { name: '底部虹彩辉光', p: { accent: '#a855f7', blur: 24, bgOpacity: 0.2, bgColor: '#ffffff', borderWidth: 1, borderOpacity: 0.5, shadowX: 0, shadowY: 10, shadowBlur: 30, shadowColor: '#000000', shadowOpacity: 0.08, saturate: 160, contrast: 100, brightness: 100, textColor: '#444444', flow: true, flowDirection: 'horizontal', flowSpeed: 7 } }
          ]
        },
        frosted: {
          label: '空白磨砂',
          variants: [
            // 「空白磨砂」= 干净通透的磨砂玻璃，不应带彩色渐变描边（与名称矛盾）；移除 gradientBorder。
            { name: '空白磨砂', p: { accent: '#94a3b8', blur: 18, bgOpacity: 0.1, bgColor: '#ffffff', borderWidth: 1, borderOpacity: 0.35, shadowX: 0, shadowY: 4, shadowBlur: 20, shadowColor: '#000000', shadowOpacity: 0.12, saturate: 120, contrast: 100, brightness: 100, textColor: '#333333' } }
          ]
        },
        thick: {
          label: '厚透玻璃',
          variants: [
            { name: '厚透玻璃', p: { accent: '#818cf8', blur: 12, bgOpacity: 0.18, bgColor: '#ffffff', borderWidth: 1, borderOpacity: 0.4, shadowX: 0, shadowY: 8, shadowBlur: 24, shadowColor: '#000000', shadowOpacity: 0.12, saturate: 150, contrast: 100, brightness: 100, innerShadow: true, textColor: '#333333' } }
          ]
        },
        // —— 3D 壁厚折射液态玻璃（本地参考图 新建文本文档(5)/(7).html）：渐变背景 + 受光边/背光轮廓 +
        //     接触影/远端落影 + 内暗影/内壁亮腹 + 出射折射光带 + 顶部凸透高光罩 + 按压厚度压缩 ——
        //     单独成族，不与其他家族混用；主阴影参数即「远端被推开的落体阴影」。
        //     fx：该家族启用的「专用」参数引擎（专属参数默认隐藏，由家族预设自带特色，见 engine.dedicated）。
        //     closed：本家族对其「不开放」的「通用」参数引擎（3D 壁厚自带 transform/按压/悬停物理，
        //             与 液态/果冻/流动/粗糙/折射/倾斜/光斑/悬停放大 冲突，故整组关闭）。
        thickness3d: {
          label: '3D 壁厚液态',
          fx: ['thickness3d'],
          // closed：本家族对其「不开放」的「通用」参数引擎（3D 壁厚自带 transform/按压/悬停物理，
          //             与 液态/果冻/流动/粗糙/折射/倾斜/光斑/悬停放大 冲突，故整组关闭；
          //             按压下沉 pressEffect 也关闭——3D 家族的按压统一由专用 pressActive 管，避免两条 :active 冲突）
          closed: ['liquid', 'jelly', 'flow', 'roughness', 'refraction', 'tilt', 'spot', 'hoverScale', 'pressEffect'],
          variants: [
            // 3D 水晶 = 参考 3d.html 白色 glass-base：背光/内暗影/出射带走引擎默认值（黑背光 0.09 / 内暗影 0.07 / 白出射带）
            { name: '3D 水晶', p: { accent: '#38bdf8', blur: 24, bgOpacity: 0.48, bgColor: '#ffffff', bgGradient: true, bgGradTo: '#ffffff', bgGradOpacity: 0.12, bgGradAngle: 180, borderWidth: 0, shadowX: 6, shadowY: 20, shadowBlur: 36, shadowColor: '#000000', shadowOpacity: 0.08, saturate: 190, contrast: 100, brightness: 100, textColor: '#0f172a', thickness3d: true, exitRim: true, glossyCap: true, pressActive: true } },
            // 紫色焦散 = 参考 3d.html btn-purple：紫色背光/内暗影 + 紫色出射带（色调/强度），保留紫色渐变底与紫色落影
            { name: '紫色焦散', p: { blur: 24, bgOpacity: 0.5, bgColor: '#d8b4fe', bgGradient: true, bgGradTo: '#c084fc', bgGradOpacity: 0.2, bgGradAngle: 180, borderWidth: 0, shadowX: 6, shadowY: 22, shadowBlur: 38, shadowColor: '#9333ea', shadowOpacity: 0.32, saturate: 190, contrast: 100, brightness: 100, textColor: '#3b0764', thickness3d: true, exitRim: true, glossyCap: true, pressActive: true, backlightColor: '#9333ea', backlightOpacity: 0.25, innerShadeOpacity: 0.12, exitRimColor: '#c084fc', exitRimIntensity: 1.05 } }
          ]
        }
      },
      // —— 引擎参数库：三类 ——
      engine: {
        // 公共基础类：本主题所有组件/家族可见
        base: [
          { group: '基础', items: [
            { key: 'blur', label: '模糊度', type: 'range', min: 0, max: 60, step: 1, unit: 'px', default: 16 },
            { key: 'bgOpacity', label: '透明度', type: 'range', min: 0, max: 1, step: 0.01, default: 0.25 },
            { key: 'bgColor', label: '背景色', type: 'color', default: '#ffffff' },
            { key: 'bgGradient', label: '背景渐变', type: 'toggle', default: false },
            { key: 'bgGradTo', label: '渐变终点色', type: 'color', showIf: 'bgGradient', default: '#ffffff' },
            { key: 'bgGradOpacity', label: '终点透明度', type: 'range', min: 0, max: 1, step: 0.01, showIf: 'bgGradient', default: 0.12 },
            { key: 'bgGradAngle', label: '渐变角度', type: 'range', min: 0, max: 360, step: 5, unit: '°', showIf: 'bgGradient', default: 180 },
            { key: 'borderRadius', label: '圆角', type: 'range', min: 0, max: 40, step: 1, unit: 'px', default: 16 }
          ]},
          { group: '滤镜', items: [
            { key: 'brightness', label: '亮度', type: 'range', min: 50, max: 150, step: 1, unit: '%', default: 100 },
            { key: 'saturate', label: '饱和度', type: 'range', min: 0, max: 300, step: 1, unit: '%', default: 180 },
            { key: 'contrast', label: '对比度', type: 'range', min: 50, max: 200, step: 1, unit: '%', default: 100 }
          ]},
          { group: '边框', items: [
            { key: 'borderWidth', label: '边框宽度', type: 'range', min: 0, max: 4, step: 0.5, unit: 'px', default: 1 },
            { key: 'borderColor', label: '边框色', type: 'color', default: '#ffffff' },
            { key: 'borderOpacity', label: '边框透明度', type: 'range', min: 0, max: 1, step: 0.01, default: 0.2 },
            { key: 'gradientBorder', label: '渐变描边', type: 'toggle', default: false },
            // 渐变类型固定为线性（环形渐变已移除：双色大跨度时 RGB 中点发灰、90° 分段产生生硬接缝）
            // gradAngle 独占一行（wide），让「渐变起点 / 渐变终点」两个颜色控件并排成对
            { key: 'gradAngle', label: '渐变角度', type: 'range', min: 0, max: 360, step: 5, unit: '°', wide: true, showIf: 'gradientBorder', default: 135 },
            { key: 'gradFrom', label: '渐变起点', type: 'color', showIf: 'gradientBorder', default: '#ff6b6b' },
            { key: 'gradTo', label: '渐变终点', type: 'color', showIf: 'gradientBorder', default: '#4ecdc4' }
          ]},
          { group: '阴影', items: [
            { key: 'shadowY', label: '阴影偏移Y', type: 'range', min: 0, max: 30, step: 1, unit: 'px', default: 8 },
            { key: 'shadowBlur', label: '阴影模糊', type: 'range', min: 6, max: 100, step: 1, unit: 'px', default: 32 },
            { key: 'shadowOpacity', label: '阴影透明度', type: 'range', min: 0, max: 1, step: 0.01, default: 0.37 },
            { key: 'shadowColor', label: '阴影色', type: 'color', default: '#000000' },
            { key: 'innerShadow', label: '内阴影', type: 'toggle', default: false }
          ]},
          { group: '法式斜边', items: [
            { key: 'bevel', label: '法式斜边', type: 'toggle', default: false },
            { key: 'bevelStrength', label: '斜边强度', type: 'range', min: 0, max: 100, step: 1, unit: '%', showIf: 'bevel', default: 70 },
            { key: 'bevelFollow', label: '色散跟随鼠标', type: 'toggle', showIf: 'bevel', default: false }
          ]},
          { group: '玻璃砖', items: [
            { key: 'block', label: '玻璃砖', type: 'toggle', default: false },
            { key: 'blockStrength', label: '砖体强度', type: 'range', min: 0, max: 100, step: 1, unit: '%', showIf: 'block', default: 70 },
            { key: 'blockTint', label: '砖体微色', type: 'color', showIf: 'block', default: '#a7f3d0' }
          ]},
          // 引擎内部默认：无控件，只提供默认值（hidden 项不渲染）
          { group: '引擎内部默认', items: [
            { key: 'shadowX', label: '', type: 'hidden', hidden: true, default: 0 },
            { key: 'shadowSpread', label: '', type: 'hidden', hidden: true, default: 0 },
            { key: 'textColor', label: '', type: 'hidden', hidden: true, default: '#333333' },
            { key: 'gradientStyle', label: '', type: 'hidden', hidden: true, default: 'linear' }
          ]}
        ],
        // 通用类：本主题全体组件可开，默认值按组件区分（defaultOn 列表内的组件默认开启，其余默认关闭但可手动打开）
        generic: [
          { group: '高级效果', items: [
            { key: 'liquid', label: '液态效果', type: 'toggle', engine: 'liquid', default: false },
            { key: 'liquidIntensity', label: '液态强度', type: 'range', min: 0, max: 100, step: 1, engine: 'liquid', showIf: 'liquid', default: 60 },
            { key: 'materialThickness', label: '材质厚度', type: 'range', min: 0, max: 100, step: 1, engine: 'liquid', showIf: 'liquid', default: 0 },
            { key: 'flow', label: '流动动画', type: 'toggle', engine: 'flow', showIf: 'liquid', default: false },
            { key: 'flowDirection', label: '流动方向', type: 'select', engine: 'flow', showIf: 'flow', default: 'horizontal',
              options: [
                { value: 'horizontal', label: '水平' },
                { value: 'vertical', label: '垂直' },
                { value: 'diagonal', label: '对角' },
                { value: 'radial', label: '径向' }
              ] },
            { key: 'flowSpeed', label: '流动速度', type: 'range', min: 1, max: 8, step: 0.5, unit: 's', engine: 'flow', showIf: 'flow', default: 3 },
            { key: 'jelly', label: '果冻高光', type: 'toggle', engine: 'jelly', default: false },
            { key: 'roughness', label: '粗糙度', type: 'range', min: 0, max: 100, step: 1, engine: 'roughness', default: 0 },
            { key: 'refraction', label: '折射', type: 'range', min: 0, max: 100, step: 1, engine: 'refraction', default: 0 },
            { key: 'hoverScale', label: '悬停放大', type: 'range', min: 1, max: 1.1, step: 0.01, engine: 'hoverScale', default: 1.02 },
            { key: 'tilt', label: '微倾斜隆起', type: 'toggle', engine: 'tilt', default: false },
            { key: 'tiltStrength', label: '倾斜强度', type: 'range', min: 0, max: 20, step: 1, unit: '°', engine: 'tilt', showIf: 'tilt', default: 8 },
            { key: 'spot', label: '动态光斑', type: 'toggle', engine: 'spot', default: false },
            { key: 'spotStrength', label: '光斑强度', type: 'range', min: 0, max: 1, step: 0.05, engine: 'spot', showIf: 'spot', default: 0.35 }
          ]},
          { group: '交互', items: [
            { key: 'pressEffect', label: '按压下沉', type: 'toggle', engine: 'pressEffect', default: false, defaultOn: ['button', 'switch', 'power-switch', 'tabs'] },
            { key: 'pressDepth', label: '沉降深度', type: 'range', min: 0, max: 40, step: 1, unit: 'px', engine: 'pressEffect', showIf: 'pressEffect', default: 22 },
            { key: 'pressScale', label: '按压缩放', type: 'range', min: 0.9, max: 1, step: 0.01, engine: 'pressEffect', showIf: 'pressEffect', default: 0.96 }
          ]}
        ],
        // 专用类：仅部分组件（onlyFor）或预设家族（engine+fx）开放；家族专用默认隐藏（hidden），特色由家族预设携带
        dedicated: [
          { group: '进度专用', items: [
            { key: 'progressFill', label: '进度前景色', type: 'color', onlyFor: 'progress', default: '#c9d3e9' }
          ]},
          // 3D 壁厚：家族专用引擎，默认隐藏；由声明 fx: ['thickness3d'] 的家族预设自带特色值
          { group: '3D 壁厚', items: [
            { key: 'thickness3d', label: '3D 壁厚', type: 'toggle', engine: 'thickness3d', default: false },
            // 背光轮廓 / 内暗影：3D 壁厚专属（色 + 透明度），跟随厚度开关
            { key: 'backlightColor', label: '背光轮廓色', type: 'color', engine: 'thickness3d', showIf: 'thickness3d', default: '#000000' },
            { key: 'backlightOpacity', label: '背光透明度', type: 'range', min: 0, max: 0.5, step: 0.01, engine: 'thickness3d', showIf: 'thickness3d', default: 0.09 },
            { key: 'innerShadeOpacity', label: '内暗影深度', type: 'range', min: 0, max: 0.5, step: 0.01, engine: 'thickness3d', showIf: 'thickness3d', default: 0.07 },
            // 出射光带 / 高光罩 / 按压反馈：独立开关，不跟随 thickness3d 显隐（3D 壁厚只管自己）
            { key: 'exitRim', label: '出射光带', type: 'toggle', engine: 'thickness3d', default: false },
            { key: 'exitRimColor', label: '出射带色调', type: 'color', engine: 'thickness3d', showIf: 'exitRim', default: '#ffffff' },
            { key: 'exitRimIntensity', label: '出射带强度', type: 'range', min: 0.5, max: 1.5, step: 0.05, engine: 'thickness3d', showIf: 'exitRim', default: 1 },
            { key: 'glossyCap', label: '顶部高光罩', type: 'toggle', engine: 'thickness3d', default: false },
            { key: 'pressActive', label: '按压反馈', type: 'toggle', engine: 'thickness3d', default: false }
          ]},
          // 法式光学：法式液态玻璃家族专用引擎（fx: ['frenchOptics']），开放可调；冰感预设自带特色值
          { group: '法式光学', items: [
            { key: 'frenchOptics', label: '法式光学', type: 'toggle', engine: 'frenchOptics', default: false },
            { key: 'topGlow', label: '左上介质透光', type: 'range', min: 0, max: 1, step: 0.01, engine: 'frenchOptics', showIf: 'frenchOptics', default: 0.6 },
            { key: 'glassThickness', label: '边缘厚度感', type: 'range', min: 0, max: 15, step: 1, unit: 'px', engine: 'frenchOptics', showIf: 'frenchOptics', default: 6 },
            { key: 'lensBump', label: '中间凹凸折射', type: 'range', min: 0, max: 12, step: 1, unit: 'px', engine: 'frenchOptics', showIf: 'frenchOptics', default: 3 },
            { key: 'causticSize', label: '法式焦散透光', type: 'range', min: 0, max: 20, step: 1, unit: 'px', engine: 'frenchOptics', showIf: 'frenchOptics', default: 6 },
            { key: 'causticColor', label: '焦散颜色', type: 'color', engine: 'frenchOptics', showIf: 'frenchOptics', default: '#a7f3d0' },
            { key: 'highlightAlpha', label: '高光强度', type: 'range', min: 0, max: 1, step: 0.01, engine: 'frenchOptics', showIf: 'frenchOptics', default: 0.85 },
            { key: 'innerShadeAlpha', label: '深层内阴影', type: 'range', min: 0, max: 0.8, step: 0.01, engine: 'frenchOptics', showIf: 'frenchOptics', default: 0.25 }
          ]}
        ]
      }
    },

    // ================= 待建设主题（占位）：新增家族/引擎即填充 =================
    cyber:  { label: '赛博风', components: COMPONENTS, shapes: {}, families: {}, engine: { base: [], generic: [], dedicated: [] } },
    flat:   { label: '扁平化', components: COMPONENTS, shapes: {}, families: {}, engine: { base: [], generic: [], dedicated: [] } },
    cartoon: { label: '卡通', components: COMPONENTS, shapes: {}, families: {}, engine: { base: [], generic: [], dedicated: [] } },
    minimal: { label: '极简', components: COMPONENTS, shapes: {}, families: {}, engine: { base: [], generic: [], dedicated: [] } }
  };

  window.GlassForge = window.GlassForge || {};
  window.GlassForge.THEMES = THEMES;
  window.GlassForge.COMPONENTS = COMPONENTS;
  window.GlassForge.COMPONENT_SHAPE = SHAPE_DEFAULT; // 默认形状兜底（主题 shapes 未覆盖时使用）
})();
