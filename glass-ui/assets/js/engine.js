/**
 * GlassForge · 主题驱动 CSS 生成引擎
 * -------------------------------------------------------------
 * 设计原则：参数模型与生成逻辑解耦，主题通过 THEMES 注册表插拔。
 * 当前实现 glass 主题；后续赛博风/扁平化/卡通等只需新增一个主题条目，
 * 复用同一套参数化生成流程，不需要重写引擎。
 */
(function () {
  'use strict';

  function hexToRgb(hex) {
    hex = String(hex).replace('#', '');
    if (hex.length === 3) hex = hex.split('').map(function (c) { return c + c; }).join('');
    const n = parseInt(hex, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(hex, a) {
    const rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + a + ')';
  }
  function num(v) { return typeof v === 'number' ? v : parseFloat(v) || 0; }
  /** 两色 RGB 均值的中间色（用于渐变描边 4 色标平滑过渡与边缘渐晕，消除双色突变/硬边界） */
  function mixHex(a, b) {
    const x = hexToRgb(a), y = hexToRgb(b);
    const c = function (v) { return ('0' + Math.round(v).toString(16)).slice(-2); };
    return '#' + c((x[0] + y[0]) / 2) + c((x[1] + y[1]) / 2) + c((x[2] + y[2]) / 2);
  }

  /**
   * 流动方向 → 关键帧 + 扫光渐变定义。
   * 关键帧按方向命名（gfFlowHorizontal / Vertical / Diagonal / Radial），
   * 避免多模块共用同名 @keyframes 导致 CSS 级联互相覆盖、只剩一种方向生效。
   */
  const FLOW_DIRS = {
    horizontal: {
      kf: '0% { transform: translateX(-100%); } 50% { transform: translateX(100%); } 100% { transform: translateX(-100%); }',
      grad: function (a) { return 'linear-gradient(90deg, transparent 35%, ' + a + ' 50%, transparent 65%)'; }
    },
    vertical: {
      kf: '0% { transform: translateY(-100%); } 50% { transform: translateY(100%); } 100% { transform: translateY(-100%); }',
      grad: function (a) { return 'linear-gradient(180deg, transparent 35%, ' + a + ' 50%, transparent 65%)'; }
    },
    diagonal: {
      kf: '0% { transform: translate(-100%, -100%); } 50% { transform: translate(100%, 100%); } 100% { transform: translate(-100%, -100%); }',
      grad: function (a) { return 'linear-gradient(45deg, transparent 30%, ' + a + ' 50%, transparent 70%)'; }
    },
    radial: {
      kf: '0% { transform: scale(0.92) rotate(0deg); opacity: 0.5; } 50% { transform: scale(1.03) rotate(180deg); opacity: 0.85; } 100% { transform: scale(0.92) rotate(360deg); opacity: 0.5; }',
      grad: function (a) { return 'radial-gradient(circle at 50% 50%, ' + a + ' 0%, ' + a + ' 15%, transparent 45%)'; }
    }
  };
  function flowKeyframes(dir) {
    const d = FLOW_DIRS[dir] || FLOW_DIRS.horizontal;
    const name = 'gfFlow' + (dir.charAt(0).toUpperCase() + dir.slice(1));
    return { name: name, css: '@keyframes ' + name + ' {\n  ' + d.kf.replace(/;/g, ';\n  ') + '\n}' };
  }
  function flowGradient(dir, intensity, accent) {
    // 支持用 accent 着色（回退到白色），radial 保留核心 plateau。
    const col = accent || '#ffffff';
    if (dir === 'radial' && accent) {
      const a = (0.6 + Math.min(0.3, intensity / 333)).toFixed(3);
      const core = rgba(col, a);
      return 'radial-gradient(circle at 50% 50%, ' + core + ' 0%, ' + core + ' 15%, transparent 42%)';
    }
    const d = FLOW_DIRS[dir] || FLOW_DIRS.horizontal;
    const a = (0.05 + intensity / 1000).toFixed(3);
    return d.grad(rgba(col, a));
  }

  /** 由主题引擎参数库解析默认值。
   *  base 全部 item.default；generic 按组件 defaultOn 开启（部分组件默认开、其余默认关）；dedicated 提供 item.default。
   *  component 省略时返回不含 defaultOn 的基础默认（供 generateCSS 兜底合并）。
   *  数据见 presets.js 的 THEMES[theme].engine。
   */
  function getDefaults(themeKey, component) {
    const T = window.GlassForge.THEMES;
    const eng = (T && T[themeKey]) ? T[themeKey].engine : null;
    const out = {};
    if (!eng) return out;
    [eng.base, eng.generic, eng.dedicated].forEach(function (tier) {
      if (!tier) return;
      tier.forEach(function (g) {
        if (!g || !g.items) return;
        g.items.forEach(function (it) {
          if (it.default !== undefined) out[it.key] = it.default;
          if (tier === eng.generic && it.defaultOn && component !== undefined && it.defaultOn.indexOf(component) >= 0) {
            out[it.key] = true;
          }
        });
      });
    });
    return out;
  }

  /** 主题引擎参数库（三类：base 公共基础 / generic 通用 / dedicated 专用），数据见 presets.js THEMES。 */
  function getSchema(themeKey) {
    const T = window.GlassForge.THEMES;
    return (T && T[themeKey]) ? T[themeKey].engine : null;
  }

  /**
   * 核心：根据参数生成一段完整可复制的 CSS。
   * selector 即目标类名（实时预览用实例类名，导出时用 .glass）。
   */
  function generateCSS(themeKey, selector, params, emitKeyframes, withComments) {
    if (emitKeyframes === undefined) emitKeyframes = true; // 导出时自带关键帧，实时预览时由调用方去重后统一注入
    const p = Object.assign({}, getDefaults(themeKey), params || {});
    const bf = 'blur(' + p.blur + 'px) saturate(' + p.saturate + '%) contrast(' + p.contrast + '%) brightness(' + p.brightness + '%)';
    const C = withComments;

    let css = selector + ' {\n';
    css += '  position: relative;\n';
    if (p.thickness3d || p.glossyCap) {
      // 3D 壁厚 / 高光罩：GPU 独立复合层隔离（参考 3d.html 的 .glass-base，Safari 阴影裁切/圆角锯齿修复；
      // 高光罩 z-index:-1 依赖隔离层收住负 z，否则会穿出 root 被外层背景盖住）
      css += '  isolation: isolate;\n  transform: translateZ(0);\n';
    }
    // 背景：block（玻璃砖）→ 左上聚光点 + 介质渐变（微色随 blockTint/强度）；bgGradient → 起点色/终点色；普通 → 单色
    let bgCss;
    if (p.block) {
      const bs = Math.max(0.05, +(num(p.blockStrength) / 70).toFixed(3));
      bgCss = 'radial-gradient(circle at 18% 18%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 35%),\n' +
        '    linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 45%, ' +
        rgba(p.blockTint, (0.28 * bs).toFixed(3)) + ' 85%, ' + rgba(p.blockTint, (0.15 * bs).toFixed(3)) + ' 100%)';
    } else if (p.bgGradient) {
      bgCss = 'linear-gradient(' + (p.bgGradAngle || 180) + 'deg, ' + rgba(p.bgColor, p.bgOpacity) + ', ' + rgba(p.bgGradTo, p.bgGradOpacity) + ')';
    } else {
      bgCss = rgba(p.bgColor, p.bgOpacity);
    }
    css += (C ? '  /* 背景 */\n' : '') + '  background: ' + bgCss + ';\n';
    if (p.block) css += '  background-blend-mode: overlay, normal;\n';
    css += (C ? '  /* 模糊度 + 饱和度 + 对比度 + 亮度 */\n' : '') + '  backdrop-filter: ' + bf + ';\n';
    css += '  -webkit-backdrop-filter: ' + bf + ';\n';
    if (p.block) {
      css += '  border: none;\n';
    } else if (p.gradientBorder) {
      const gAngle = p.gradAngle || 135;
      const gBorder = 'linear-gradient(' + gAngle + 'deg, ' + rgba(p.gradFrom, 1) + ', ' + rgba(p.gradTo, 1) + ')';
      // 边缘渐晕层：玻璃面内侧叠一圈中间色的淡晕（中心透明 → 边缘 0.14），
      // 让描边与玻璃面之间的边界柔化过渡，不再「中心透明 vs 四周饱和」的硬对比
      const rimFade = 'radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, ' + rgba(mixHex(p.gradFrom, p.gradTo), 0.14) + ' 100%)';
      css += '  border: ' + p.borderWidth + 'px solid transparent;\n';
      css += '  background-image: ' + gBorder + ', ' + rimFade + ', linear-gradient(' + rgba(p.bgColor, p.bgOpacity) + ', ' + rgba(p.bgColor, p.bgOpacity) + ');\n';
      css += '  background-origin: border-box;\n';
      css += '  background-clip: border-box, padding-box, padding-box;\n';
    } else {
      css += (C ? '  /* 边框 */\n' : '') + '  border: ' + p.borderWidth + 'px solid ' + rgba(p.borderColor, p.borderOpacity) + ';\n';
    }
    css += '  border-radius: ' + (p.block ? 28 : p.borderRadius) + 'px;\n';
    let sh;
    if (p.thickness3d) {
      // 3D 壁厚物理阴影组：左上受光边 + 右下背光轮廓 + 接触影 + 远端落影(主阴影参数) + 内暗影 + 内壁亮腹
      // 受光边/背光轮廓随 --gf-light-angle 旋转（--gf-lx/--gf-ly 由 tokens 派生，默认 135° 等价原 -1px -1px / 1px 1px）
      sh = '  box-shadow:\n    var(--gf-lx) var(--gf-ly) 0px 0.5px rgba(255, 255, 255, 0.95),\n' +
           '    calc(var(--gf-lx) * -1) calc(var(--gf-ly) * -1) 0px 0.5px ' + rgba(p.backlightColor, p.backlightOpacity) + ',\n' +
           '    0px 2px 4px rgba(0, 0, 0, 0.05),\n' +
           '    ' + p.shadowX + 'px ' + p.shadowY + 'px ' + p.shadowBlur + 'px ' + p.shadowSpread + 'px ' + rgba(p.shadowColor, p.shadowOpacity) + ',\n' +
           '    inset 3px 3px 8px ' + rgba(p.backlightColor, p.innerShadeOpacity) + ',\n' +
           '    inset -6px -6px 14px rgba(255, 255, 255, 0.9)';
    } else if (p.frenchOptics) {
      // 法式光学：参考 ice.html「法式玻璃材质实验室」——焦散投影 + 左上介质体积光 + 厚度内阴影 + 右下全反射高光
      const t = num(p.glassThickness), tg = num(p.topGlow), ca = num(p.causticSize), ha = num(p.highlightAlpha), sa = num(p.innerShadeAlpha);
      sh = '  box-shadow:\n' +
           '    ' + ca + 'px ' + ca + 'px ' + (ca * 2) + 'px 0px ' + rgba(p.causticColor, 0.6) + ',\n' +
           '    -2px -2px 10px 0px ' + rgba('#ffffff', (tg * 0.4).toFixed(3)) + ',\n' +
           '    ' + (t * 2.5).toFixed(1) + 'px ' + (t * 3).toFixed(1) + 'px 40px -10px ' + rgba(p.shadowColor, 0.4) + ',\n' +
           '    inset ' + (t * 0.6).toFixed(1) + 'px ' + (t * 0.6).toFixed(1) + 'px ' + (t * 1.5).toFixed(1) + 'px 0px ' + rgba('#ffffff', tg.toFixed(3)) + ',\n' +
           '    inset ' + (t * 1.8).toFixed(1) + 'px ' + (t * 1.8).toFixed(1) + 'px ' + (t * 2.5).toFixed(1) + 'px ' + (-t * 0.5).toFixed(1) + 'px ' + rgba('#000000', sa) + ',\n' +
           '    inset ' + (-t * 0.8).toFixed(1) + 'px ' + (-t * 0.8).toFixed(1) + 'px ' + t + 'px 0px ' + rgba('#ffffff', (ha * 0.8).toFixed(3)) + ',\n' +
           '    inset -1px -1px 3px 0px ' + rgba('#000000', sa);
    } else {
      sh = '  box-shadow: ' + p.shadowX + 'px ' + p.shadowY + 'px ' + p.shadowBlur + 'px ' + p.shadowSpread + 'px ' + rgba(p.shadowColor, p.shadowOpacity);
      if (p.innerShadow) {
        // 内阴影：顶部亮线 + 底部内凹暗影 + 下缘柔和收光，让玻璃边缘有厚度/内凹感，开关开启可明显辨识
        sh += ',\n    inset 0 1px 0 0 rgba(255, 255, 255, .28),\n    inset 0 -2px 6px -1px ' + rgba(p.shadowColor, 0.22) + ',\n    inset 0 14px 22px -14px ' + rgba(p.shadowColor, 0.2);
      }
    }
    if (p.block) {
      // 玻璃砖：整体替换为三明治阴影（左上柔光聚光 + 右下内沉体积影 + 底部微色焦散），零四边硬框线
      const bs = Math.max(0.05, +(num(p.blockStrength) / 70).toFixed(3));
      sh = '  box-shadow:\n    -2px -2px 8px 0px ' + rgba('#ffffff', Math.min(1, 0.45 * bs)) + ',\n' +
           '    inset -8px -10px 24px -4px ' + rgba(p.shadowColor, Math.min(1, 0.12 * bs)) + ',\n' +
           '    0px 22px 45px -10px ' + rgba(p.blockTint, Math.min(1, 0.45 * bs));
    } else if (p.bevel) {
      // 法式斜边：柔和方向性斜面（负 spread + 大模糊让光晕从内侧晕开，不贴边成硬线），仅左上受光、右下轻暗
      const bs = Math.max(0.05, +(num(p.bevelStrength) / 70).toFixed(3));
      sh += ',\n    inset ' + (8 * bs).toFixed(1) + 'px ' + (8 * bs).toFixed(1) + 'px ' + (20 * bs).toFixed(1) + 'px ' + (-8 * bs).toFixed(1) + 'px ' + rgba('#ffffff', Math.min(1, 0.45 * bs).toFixed(3)) +
            ',\n    inset ' + (-10 * bs).toFixed(1) + 'px ' + (-12 * bs).toFixed(1) + 'px ' + (26 * bs).toFixed(1) + 'px ' + (-10 * bs).toFixed(1) + 'px ' + rgba('#000000', Math.min(1, 0.10 * bs).toFixed(3));
    }
    css += (C ? '  /* 阴影 */\n' : '') + sh + ';\n';
    css += '  color: ' + p.textColor + ';\n';
    if (p.tilt) {
      // 微倾斜 + 定向隆起：CSS 变量由 JS 按鼠标位置计算（--rx/--ry/--lift）
      css += (C ? '  /* 微倾斜+隆起：JS 写入 --rx/--ry/--lift，最大角度由 tiltStrength 决定 */\n' : '') +
             '  transform: perspective(1200px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translateZ(var(--lift, 0px));\n';
      css += '  transition: transform .55s cubic-bezier(.34, 1.56, .64, 1), box-shadow .3s ease;\n';
    } else if (p.pressEffect) {
      // 按压下沉：基础态挂载 Z 轴透视（归零）与弹性回弹曲线，按下时 translateZ 进入负向
      css += (C ? '  /* 按压下沉：基础 Z 轴归零 + 松手弹性回弹曲线 */\n' : '') +
             '  transform: perspective(1200px) translateZ(0);\n';
      css += '  transition: transform .55s cubic-bezier(.34, 1.56, .64, 1), box-shadow .3s ease;\n';
    } else if (p.thickness3d) {
      css += '  transition: transform .25s cubic-bezier(.16, 1, .3, 1), box-shadow .25s cubic-bezier(.16, 1, .3, 1);\n';
    } else {
      css += '  transition: all .3s cubic-bezier(.4, 0, .2, 1);\n';
    }
    css += '}\n';

    // 悬停态：tilt = 快速响应（transform 保持变量，不缩放不近大远小）；3D 壁厚 = 上浮；按压下沉/普通 = 放大上浮
    // hover 增强阴影（按压下沉 / 普通分支共享）：主阴影增强 + block/bevel 特判
    let hs = '  box-shadow: ' + p.shadowX + 'px ' + (p.shadowY + 4) + 'px ' + (p.shadowBlur + 10) + 'px ' + (p.shadowSpread + 2) + 'px ' + rgba(p.shadowColor, Math.min(1, p.shadowOpacity + 0.1));
    if (p.block) {
      const bs = Math.max(0.05, +(num(p.blockStrength) / 70).toFixed(3));
      hs = '  box-shadow:\n    -2px -2px 10px 0px ' + rgba('#ffffff', Math.min(1, 0.5 * bs)) + ',\n' +
           '    inset -8px -10px 24px -4px ' + rgba(p.shadowColor, Math.min(1, 0.13 * bs)) + ',\n' +
           '    0px 26px 52px -10px ' + rgba(p.blockTint, Math.min(1, 0.5 * bs));
    } else if (p.bevel) {
      // 悬停时斜边切面更挺（左上更亮、右下更深）：bevelStrength +12
      const bs = Math.max(0.05, +(Math.min(100, num(p.bevelStrength) + 12) / 70).toFixed(3));
      hs += ',\n    inset ' + (8 * bs).toFixed(1) + 'px ' + (8 * bs).toFixed(1) + 'px ' + (20 * bs).toFixed(1) + 'px ' + (-8 * bs).toFixed(1) + 'px ' + rgba('#ffffff', Math.min(1, 0.45 * bs).toFixed(3)) +
            ',\n    inset ' + (-10 * bs).toFixed(1) + 'px ' + (-12 * bs).toFixed(1) + 'px ' + (26 * bs).toFixed(1) + 'px ' + (-10 * bs).toFixed(1) + 'px ' + rgba('#000000', Math.min(1, 0.10 * bs).toFixed(3));
    }
    if (p.tilt) {
      css += selector + ':hover {\n';
      css += '  transition: transform .08s ease-out, box-shadow .3s ease;\n';
      css += '  box-shadow: ' + p.shadowX + 'px ' + (p.shadowY + 4) + 'px ' + (p.shadowBlur + 10) + 'px ' + (p.shadowSpread + 2) + 'px ' + rgba(p.shadowColor, Math.min(1, p.shadowOpacity + 0.1)) + ';\n';
      css += '}\n';
    } else if (p.thickness3d) {
      css += selector + ':hover {\n';
      css += '  transform: translateY(-2px);\n';
      css += '  box-shadow:\n    var(--gf-lx) var(--gf-ly) 0px 0.5px rgba(255, 255, 255, 1),\n' +
             '    calc(var(--gf-lx) * -1) calc(var(--gf-ly) * -1) 0px 0.5px rgba(0, 0, 0, 0.12),\n' +
             '    0px 4px 8px rgba(0, 0, 0, 0.06),\n' +
             '    8px 24px 42px 0px rgba(0, 0, 0, 0.11),\n' +
             '    inset 4px 4px 10px rgba(0, 0, 0, 0.09),\n' +
             '    inset -7px -7px 16px rgba(255, 255, 255, 0.95);\n';
      css += '}\n';
    } else if (p.pressEffect) {
      css += selector + ':hover {\n';
      css += '  transform: perspective(1200px) translateZ(0) translateY(-2px) scale(' + p.hoverScale + ');\n';
      css += '  transition: transform .2s ease-out, box-shadow .3s ease;\n';
      css += hs + ';\n';
      css += '}\n';
    } else {
      css += selector + ':hover {\n';
      css += '  transform: scale(' + p.hoverScale + ');\n';
      css += hs + ';\n';
      css += '}\n';
    }

    // 按压反馈（独立开关，不跟随 thickness3d）：下压 + 微缩 + 阴影收紧。
    // 3D 壁厚开启时用厚度压缩组（受光边/背光 + 固定落影 3px 10px 20px，参考 3d.html :active）；
    // 关闭时退化为普通阴影收紧（无厚度阴影组）。
    if (p.pressActive) {
      let actShadow;
      if (p.thickness3d) {
        actShadow = '  box-shadow:\n    var(--gf-lx) var(--gf-ly) 0px 0.5px rgba(255, 255, 255, 0.8),\n' +
                    '    calc(var(--gf-lx) * -1) calc(var(--gf-ly) * -1) 0px 0.5px rgba(0, 0, 0, 0.1),\n' +
                    '    0px 1px 2px rgba(0, 0, 0, 0.08),\n' +
                    '    3px 10px 20px 0px rgba(0, 0, 0, 0.06),\n' +
                    '    inset 2px 2px 5px rgba(0, 0, 0, 0.12),\n' +
                    '    inset -4px -4px 8px rgba(255, 255, 255, 0.7)';
      } else {
        actShadow = '  box-shadow: ' + p.shadowX + 'px ' + Math.round(p.shadowY * 0.35) + 'px ' +
          Math.round(p.shadowBlur * 0.30) + 'px ' + Math.round(p.shadowSpread * 0.5) + 'px ' +
          rgba(p.shadowColor, Math.min(1, +(p.shadowOpacity + 0.12).toFixed(3)));
      }
      css += selector + ':active {\n';
      css += '  transform: translateY(1px) scale(0.985);\n';
      css += actShadow + ';\n';
      css += '  transition: transform .05s ease-out, box-shadow .05s ease;\n';
      css += '}\n';
    }

    // 3D 壁厚：出射折射光带（紧贴下/右转角的出射光环，色调/强度可调）
    if (p.exitRim) {
      const ri = Math.max(0, Math.min(1.5, num(p.exitRimIntensity) || 1));
      css += selector + '::after {\n';
      css += '  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 2;\n';
      css += '  box-shadow:\n    inset 0px -2.5px 4px ' + rgba(p.exitRimColor, Math.min(1, 0.9 * ri).toFixed(3)) + ',\n' +
             '    1.5px 3.5px 7px 0px ' + rgba(p.exitRimColor, Math.min(1, 0.85 * ri).toFixed(3)) + ';\n';
      css += '}\n';
    }
    // 3D 壁厚：顶部凸透高光罩。全尺寸（inset:0）+ border-radius:inherit —— 罩子尺寸=容器尺寸，
    // 圆角无 clamp 限制，顶角弧线 100% 跟随容器圆角（正圆/胶囊/任意圆角值均贴合）；
    // mask 渐变只显示顶部 ~40%（38% 全显 → 62% 全隐，柔和过渡），视觉同旧版 44% 高罩子，但跟随圆角。
    // z-index:-1：罩子属于「背景高光」语义，落在玻璃背景之上、一切内容（含裸文本节点）之下——
    // 否则正 z 会盖住按钮/badge 等非元素包裹的裸文本（层叠顺序中 inline 文本低于正 z 定位元素）。
    // 负 z 靠 root 的 isolation:isolate 收住，不穿出组件。
    if (p.glossyCap) {
      css += selector + '::before {\n';
      css += '  content: ""; position: absolute; inset: 0;\n';
      css += '  border-radius: inherit;\n';
      css += '  background: linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.25) 60%, rgba(255,255,255,0) 100%);\n';
      css += '  -webkit-mask: linear-gradient(180deg, #fff 0%, #fff 38%, transparent 62%);\n';
      css += '  mask: linear-gradient(180deg, #fff 0%, #fff 38%, transparent 62%);\n';
      css += '  pointer-events: none; z-index: -1;\n';
      css += '}\n';
    }
    // 出射带/高光罩覆盖全表面，内容需要提到遮罩之上
    // 注意：绝对定位的控件子元素（分段滑块/开关节点/进度条填充）必须排除，否则会被改造成
    // relative 并掉进 flex 流里占位（分段器「最左边空一格」就是这个原因）
    if (p.exitRim || p.glossyCap || p.frenchOptics) {
      css += selector + ' > *:not(.gf-fx):not(.gf-seg-slider):not(.gf-switch-node):not(.gf-progress-fill):not(.gf-progress-thumb) { position: relative; z-index: 4; }\n';
    }

    // 法式玻璃砖：锥形倒角弧光（::before 单点聚光随 --gf-light-angle）+ 后壁凸透镜折射（::after）
    if (p.block) {
      const bs = Math.max(0.05, +(num(p.blockStrength) / 70).toFixed(3));
      css += selector + '.is-block::before {\n';
      css += '  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 1;\n';
      css += '  background: conic-gradient(from calc(var(--gf-light-angle, 135deg) + 95deg) at 20% 20%, rgba(255,255,255,0.95) 0deg, rgba(255,255,255,0.2) 60deg, transparent 120deg, transparent 280deg, ' + rgba(p.blockTint, Math.min(1, 0.5 * bs).toFixed(3)) + ' 340deg, rgba(255,255,255,0.95) 360deg);\n';
      css += '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);\n';
      css += '  -webkit-mask-composite: xor;\n';
      css += '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);\n';
      css += '  mask-composite: exclude;\n';
      css += '}\n';
      css += selector + '.is-block::after {\n';
      css += '  content: ""; position: absolute; inset: 3px; border-radius: calc(28px - 3px); pointer-events: none; z-index: -1;\n';
      css += '  backdrop-filter: blur(8px) contrast(108%);\n';
      css += '  -webkit-backdrop-filter: blur(8px) contrast(108%);\n';
      css += '  background: radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.15) 0%, transparent 70%);\n';
      css += '}\n';
    }

    // 法式斜边：棱镜高光切线（::after 1px 细线，mask 只留最外圈，不压字）
    // 角度默认 135°（当前版光源）；开启 bevelFollow 时改用 --bevel-angle 跟随鼠标旋转
    // 法式光学：中间凹凸透镜层（::before，inset 随 lensBump 收缩，折射高光 + 微模糊）
    if (p.frenchOptics && num(p.lensBump) > 0) {
      const lb = num(p.lensBump), br = p.block ? 28 : p.borderRadius;
      css += selector + '::before {\n';
      css += '  content: ""; position: absolute; inset: ' + lb + 'px;\n';
      css += '  border-radius: ' + Math.max(0, br - lb) + 'px;\n';
      css += '  pointer-events: none; z-index: 2;\n';
      css += '  backdrop-filter: blur(4px) contrast(105%);\n';
      css += '  -webkit-backdrop-filter: blur(4px) contrast(105%);\n';
      css += '  background: radial-gradient(ellipse at 30% 20%, rgba(255,255,255,0.08) 0%, transparent 60%);\n';
      css += '}\n';
    }
    if (p.bevel) {
      const ang = p.bevelFollow ? 'var(--bevel-angle, 135deg)' : 'var(--gf-light-angle, 135deg)';
      css += selector + '.is-french::after {\n';
      css += '  content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 1;\n';
      css += '  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);\n';
      css += '  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);\n';
      css += '  -webkit-mask-composite: destination-out;\n';
      css += '  mask-composite: exclude;\n';
      css += '  background: linear-gradient(' + ang + ', rgba(255,255,255,0.7) 0%, rgba(186,230,253,0.5) 22%, transparent 58%);\n';
      css += '}\n';
    }

    // 液态玻璃增强层（镜面高光 / 斜向高光 / 辉光）——可见效果的来源
    if (p.liquid || p.roughness > 0 || p.flow) {
      css += selector + ' .gf-fx { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; z-index: 0; }\n';
      css += selector + ' .gf-flow { position: absolute; inset: -25%; width: 150%; height: 150%; opacity: 0; pointer-events: none; border-radius: inherit; }\n';
    }

    // 液态：增强 backdrop-filter + 镜面高光 + 材质辉光
    if (p.liquid) {
      const e = p.liquidIntensity / 100;
      const lb = (p.blur + p.liquidIntensity / 10).toFixed(2);
      const ls = (p.saturate + 0.5 * p.liquidIntensity).toFixed(2);
      css += selector + '.is-liquid {\n';
      css += '  backdrop-filter: blur(' + lb + 'px) saturate(' + ls + '%) contrast(' + p.contrast + '%) brightness(' + p.brightness + '%);\n';
      css += '  -webkit-backdrop-filter: blur(' + lb + 'px) saturate(' + ls + '%) contrast(' + p.contrast + '%) brightness(' + p.brightness + '%);\n';
      css += '  transform-style: preserve-3d;\n  will-change: transform, filter;\n';
      if (p.materialThickness > 50) {
        const gr = (p.materialThickness / 10 * e).toFixed(2);
        css += '  filter: drop-shadow(0 0 ' + gr + 'px ' + rgba(p.shadowColor, p.shadowOpacity) + ');\n';
      }
      css += '}\n';
      // 两侧透镜反光（强度随液态强度）
      const spec = (e * 0.5).toFixed(3);
      css += selector + '.is-liquid .gf-fx::before {\n';
      css += '  content: ""; position: absolute; inset: 0; border-radius: inherit;\n';
      css += '  background-image:\n    radial-gradient(circle at 20% 50%, rgba(255,255,255,' + spec + ') 0%, transparent 50%),\n    radial-gradient(circle at 80% 50%, rgba(255,255,255,' + spec + ') 0%, transparent 50%);\n';
      css += '  pointer-events: none;\n}\n';
      // 高强度时叠加斜向高光带
      if (p.liquidIntensity > 70) {
        const sh = ((p.liquidIntensity - 70) / 300).toFixed(3);
        css += selector + '.is-liquid .gf-fx::after {\n';
        css += '  content: ""; position: absolute; inset: 0; border-radius: inherit;\n';
        css += '  background-image: linear-gradient(var(--gf-light-angle), rgba(255,255,255,' + sh + ') 0%, transparent 50%, rgba(255,255,255,' + (sh / 2).toFixed(3) + ') 100%);\n';
        css += '  pointer-events: none;\n}\n';
      }
    }

    // 粗糙度：SVG 噪声叠加（改挂到 .gf-fx，避免与液态伪元素冲突）
    if (p.roughness > 0) {
      const op = (p.roughness / 100 * 0.5).toFixed(3);
      css += selector + '.is-rough .gf-fx {\n';
      css += '  background-image: url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27120%27 height=%27120%27%3E%3Cfilter id=%27n%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%270.9%27 numOctaves=%272%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23n)%27 opacity=%270.5%27/%3E%3C/svg%3E");\n';
      css += '  opacity: ' + op + '; mix-blend-mode: overlay; pointer-events: none;\n}\n';
    }

    // 折射：内发光边缘
    if (p.refraction > 0) {
      const ro = (p.refraction / 100 * 0.6).toFixed(3);
      css += selector + '.is-refract {\n';
      css += '  box-shadow: ' + p.shadowX + 'px ' + p.shadowY + 'px ' + p.shadowBlur + 'px ' + p.shadowSpread + 'px ' + rgba(p.shadowColor, p.shadowOpacity) + ',\n    inset 0 0 ' + Math.round(p.refraction) + 'px ' + rgba('#ffffff', ro) + ';\n';
      css += '}\n';
    }

    // 流动动画：在 .gf-flow 子层上做扫光，方向/速度可控
    // 关键帧按方向命名（gfFlowHorizontal 等），每个模块独立引用，互不覆盖
    if (p.flow) {
      if (emitKeyframes) css += flowKeyframes(p.flowDirection).css + '\n';
      const kf = flowKeyframes(p.flowDirection);
      css += selector + '.is-flow .gf-flow {\n';
      css += '  opacity: 1;\n';
      css += '  background: ' + flowGradient(p.flowDirection, p.liquidIntensity) + ';\n';
      css += '  animation: ' + kf.name + ' ' + p.flowSpeed + 's ease-in-out infinite;\n}\n';
    }

    // 动态光斑：跟随鼠标的径向高光（JS 写 --mouse-x/--mouse-y 百分比）
    // 独立 .gf-spot 元素（::before 已用于 glossyCap、::after 已用于 exitRim），soft-light 混合不打乱内容层次
    if (p.spot) {
      const sa = Math.min(1, +num(p.spotStrength).toFixed(3));
      const sa2 = Math.min(1, +(sa * 0.2).toFixed(3));
      css += selector + ' .gf-spot {\n';
      css += '  display: block; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 0;\n';
      css += '  background: radial-gradient(clamp(140px, var(--spot-size, 260px), 420px) circle at var(--mouse-x, 50%) var(--mouse-y, 0%), rgba(255,255,255,' + sa + ') 0%, rgba(255,255,255,' + sa2 + ') 35%, transparent 75%);\n';
      css += '  mix-blend-mode: soft-light;\n}\n';
    }

    // 开关开启态：轨道填充预设主色（accent 优先，回退 shadowColor），关态保持玻璃底，一眼可辨两种状态
    // 黑色阴影色（经典玻璃/3D 水晶等）会由各自的 accent 兜底成品牌色，避免黑漆漆的轨道
    const onColor = p.accent || p.shadowColor;
    css += selector + '.on {\n';
    css += '  background: linear-gradient(180deg, ' + rgba(onColor, 0.95) + ' 0%, ' + rgba(onColor, 0.72) + ' 100%);\n';
    css += '  box-shadow: 0 0 14px ' + rgba(onColor, 0.45) + ', inset 0 1px 0 ' + rgba('#ffffff', 0.35) + ';\n';
    css += '}\n';

    // 按压下沉态：点击沿 Z 轴负向沉降 + 微缩，阴影收缩硬化（贴近底面、模糊收缩、颜色加深），松手弹性回弹
    if (p.pressEffect && num(p.pressDepth) > 0) {
      const depth = num(p.pressDepth);
      let actShadow = '  box-shadow: ' + p.shadowX + 'px ' + Math.round(p.shadowY * 0.35) + 'px ' +
        Math.round(p.shadowBlur * 0.30) + 'px ' + Math.round(p.shadowSpread * 0.5) + 'px ' +
        rgba(p.shadowColor, Math.min(1, +(p.shadowOpacity + 0.12).toFixed(3)));
      if (p.bevel) {
        // 按压态保留法式斜边切面（下沉时磨边不消失）
        const bs = Math.max(0.05, +(num(p.bevelStrength) / 70).toFixed(3));
        actShadow += ',\n    inset ' + (8 * bs).toFixed(1) + 'px ' + (8 * bs).toFixed(1) + 'px ' + (20 * bs).toFixed(1) + 'px ' + (-8 * bs).toFixed(1) + 'px ' + rgba('#ffffff', Math.min(1, 0.45 * bs).toFixed(3)) +
          ',\n    inset ' + (-10 * bs).toFixed(1) + 'px ' + (-12 * bs).toFixed(1) + 'px ' + (26 * bs).toFixed(1) + 'px ' + (-10 * bs).toFixed(1) + 'px ' + rgba('#000000', Math.min(1, 0.10 * bs).toFixed(3));
      }
      const actTransform = p.tilt
        ? 'perspective(1200px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) translateZ(calc(var(--lift, 0px) - ' + depth + 'px)) scale(' + p.pressScale + ')'
        : 'perspective(1200px) translateZ(-' + depth + 'px) scale(' + p.pressScale + ')';
      css += selector + ':active {\n';
      css += '  transform: ' + actTransform + ';\n';
      css += actShadow + ';\n';
      css += '  transition: transform .05s ease-out, box-shadow .05s ease;\n';
      css += '}\n';
    }

    return css;
  }

  /** 返回需要附加到根元素的修饰类名（导出/预览时配套使用） */
  function modifierClasses(themeKey, params) {
    const p = Object.assign({}, getDefaults(themeKey), params || {});
    const a = [];
    if (p.liquid) a.push('is-liquid');
    if (p.roughness > 0) a.push('is-rough');
    if (p.refraction > 0) a.push('is-refract');
    if (p.flow) a.push('is-flow');
    if (p.jelly) a.push('is-jelly');
    if (p.bevel) a.push('is-french');
    if (p.block) a.push('is-block');
    return a.join(' ');
  }

  window.GlassForge = window.GlassForge || {};
  window.GlassForge.getDefaults = getDefaults;
  window.GlassForge.getSchema = getSchema;
  window.GlassForge.generateCSS = generateCSS;
  window.GlassForge.modifierClasses = modifierClasses;
  window.GlassForge.flowKeyframes = flowKeyframes;
  window.GlassForge.hexToRgb = hexToRgb;
  window.GlassForge.rgba = rgba;
})();
