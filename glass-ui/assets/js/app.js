/**
 * GlassForge · 应用逻辑
 * -------------------------------------------------------------
   * 状态：当前组件 / 当前选中的预设模块 / 每实例的参数覆盖（跨模块、跨组件切换均保留，
   * 与内存态同生命周期，刷新页面才重置为家族默认）。
 * 渲染：顶部组件切换标签、中部纵向下滑展示区、右侧粘性参数面板（控件 + 实时 CSS）。
 * 交互：点组件模块 → 载入参数到右侧面板 → 实时预览 + 可复制 CSS（含骨架 + 手动调整）。
 */
(function () {
  'use strict';

  const GF = window.GlassForge;
  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  const num = function (v) { return typeof v === 'number' ? v : parseFloat(v) || 0; };

  const state = {
    component: 'card',
    theme: 'glass',        // 大主题：驱动 THEMES[state.theme] 的组件/家族/引擎三库
    selected: null,
    search: '',            // 预设/家族搜索词
    collapsed: {}          // { [comp]: { [fam]: true } }，各组件折叠状态独立记忆
  };
  let overrides = {}; // key: `${comp}|${fam}|${idx}` -> params（切换主题时整体重置）

  // —— 大主题访问器：三库（组件库/预设家族库/引擎参数库）均取自 THEMES[state.theme] ——
  function currentTheme() {
    return (GF.THEMES && GF.THEMES[state.theme]) || GF.THEMES.glass;
  }
  function currentFamilies() {
    return currentTheme().families || {};
  }

  // 默认背景风景照（免费 Unsplash 图片，已下载至 assets/img/bg），以及纯色背景项
  const DEFAULT_BGS = [
    { name: '雪山', url: 'assets/img/bg/snow-mountain.jpg' },
    { name: '海洋', url: 'assets/img/bg/sea.jpg' },
    { name: '森林', url: 'assets/img/bg/forest.jpg' },
    { name: '沙漠', url: 'assets/img/bg/desert.jpg' },
    { name: '极光', url: 'assets/img/bg/aurora.jpg' },
    { name: '湖泊', url: 'assets/img/bg/lake-mountain.jpg' },
    { name: '绿野', url: 'assets/img/bg/green-hills.jpg' },
    { name: '雾山', url: 'assets/img/bg/foggy-mountains.jpg' },
    { name: '多彩光影', url: 'assets/img/bg/aurora-flow.svg' },
    { name: '3D 背景', color: '#e6e9ef' },
    { name: '透明', url: 'assets/img/bg/transparent.png', clear: true }
  ];
  const customBgs = [];        // 用户上传：{ name, url(objectURL) }
  let currentBg = DEFAULT_BGS[0].url;
  let lightAngle = 135;        // 全局光源方向（度），与 tokens.css 的 --gf-light-angle 同步
  const progressValues = {};   // key: `${fam}|${idx}` -> 0~100，进度条可拖动并记忆

  const RADIAL_FLOW_BLACKLIST = ['progress', 'segmented', 'switch', 'power-switch', 'sidebar', 'statusbar'];
  const keyOf = function (comp, fam, idx) { return comp + '|' + fam + '|' + idx; };
  const isColorValue = function (value) {
    return typeof value === 'string' && (/^(#|rgb|hsl)/i.test(value) || value === 'transparent');
  };

// 流动动画与动态光斑互斥：只允许同时开启一个（flow 优先；开 spot 时自动关 flow）
function enforceSpotFlowExclusive(p) {
  if (p.flow && p.spot) {
    const copy = Object.assign({}, p);
    copy.spot = false;
    return copy;
  }
  return p;
}

function normalizeFlowParams(comp, p) {
  p = enforceSpotFlowExclusive(p);
  if (p.flow && p.flowDirection === 'radial' && RADIAL_FLOW_BLACKLIST.indexOf(comp) >= 0) {
    const copy = Object.assign({}, p);
    copy.flowDirection = 'horizontal';
    return copy;
  }
  return p;
}

  /** 按压下沉组件级默认（通用类参数）：按引擎 schema 的 defaultOn 决定——列表内组件默认开，其余默认关但可手动打开。
   *  家族 closed 名单含 pressEffect 时（如 3D 壁厚家族）强制关——3D 家族的按压统一由专用 pressActive 管 */
  function applyPressDefaults(comp, fam, merged) {
    const famObj = (fam && currentFamilies()[fam]) || {};
    if (famObj.closed && famObj.closed.indexOf('pressEffect') >= 0) {
      merged.pressEffect = false;
      return merged;
    }
    const eng = GF.getSchema(state.theme);
    let on = false;
    if (eng) {
      eng.generic.forEach(function (g) {
        (g.items || []).forEach(function (it) {
          if (it.key === 'pressEffect' && it.defaultOn && it.defaultOn.indexOf(comp) >= 0) on = true;
        });
      });
    }
    merged.pressEffect = on;
    return merged;
  }

  function paramsFor(comp, fam, idx) {
    const k = keyOf(comp, fam, idx);
    if (overrides[k]) return overrides[k];
    const v = currentFamilies()[fam].variants[idx];
    // 形状（圆角）由组件类型决定（主题 shapes 可覆盖），家族预设不携带 borderRadius，这里强制套用组件形状
    let merged = Object.assign({}, GF.getDefaults(state.theme, comp), v.p);
    merged.borderRadius = (currentTheme().shapes[comp] || GF.COMPONENT_SHAPE[comp]) || merged.borderRadius;
    applyPressDefaults(comp, fam, merged);
    merged = enforceSpotFlowExclusive(merged);
    return merged;
  }

  function modsOf(p) { return GF.modifierClasses(state.theme, p); }

  /** 组件级修饰类：进度条不做液态/流动特效（扫光在进度条上不好看），其余组件照常 */
  function modsFor(comp, p) {
    if (comp === 'progress') return '';
    return modsOf(p);
  }

  function paramsWithFlow(comp, p) {
    return normalizeFlowParams(comp, p);
  }

  /** 把有效参数序列化为共享判定 key（全部 DEFAULTS 键、排序、数值归一化） */
  function serializeParams(p) {
    return Object.keys(p).sort().map(function (k) {
      return k + '=' + (typeof p[k] === 'number' ? +p[k] : p[k]);
    }).join('&');
  }

  let sharedCache = { keyToInfo: {}, modToCls: {} }; // 当前组件各模块的共享类分组缓存

  /** 按「完整有效参数集合是否相同」给当前组件所有模块分组，分配共享类名（.gf-s0, .gf-s1 …）。
   *  相同参数的模块共用一条 CSS 规则，只注入一份；不同组件 borderRadius 不同天然不共享，
   *  进度条剥离特效后再参与共享，避免横跨组件/特效差异误合并。 */
  function computeShared() {
    const comp = state.component;
    const keyToInfo = {};
    const modToCls = {};
    let n = 0;
    for (const fam in currentFamilies()) {
      if (!currentFamilies().hasOwnProperty(fam)) continue;
      currentFamilies()[fam].variants.forEach(function (v, i) {
        const p = paramsFor(comp, fam, i);
        const pf = paramsWithFlow(comp, p);
        // 进度条：剥离液态/流动/粗糙度，只保留磨砂玻璃本体（扫光在进度条上不好看）
        const pc = (comp === 'progress')
          ? Object.assign({}, p, { flow: false, liquid: false, roughness: 0, refraction: 0 })
          : pf;
        const key = serializeParams(pc);
        if (!keyToInfo[key]) keyToInfo[key] = { cls: 'gf-s' + (n++), p: pc };
        modToCls[fam + '|' + i] = keyToInfo[key].cls;
      });
    }
    sharedCache = { keyToInfo: keyToInfo, modToCls: modToCls };
  }

  /** 注入当前组件全部实例的实时 CSS（相同参数只生成一份，各模块共享引用；
   *  关键帧仍按方向去重统一注入，避免同名 @keyframes 互相覆盖）
   *  注意：这只是页面内预览的样式注入；「查看 CSS →」导出走 buildCssText，
   *  始终给当前预设生成完整的自包含 .glass 规则，绝不引用这里的共享类。 */
  function buildLiveStyle() {
    computeShared();
    const kfDirs = {};
    let css = '';
    Object.keys(sharedCache.keyToInfo).forEach(function (key) {
      const info = sharedCache.keyToInfo[key];
      css += GF.generateCSS(state.theme, '.' + info.cls, info.p, false);
      if (info.p.flow) kfDirs[info.p.flowDirection] = true;
    });
    let kf = '';
    Object.keys(kfDirs).forEach(function (d) { kf += GF.flowKeyframes(d).css + '\n'; });
    $('#live-styles').textContent = kf + css;
  }

  /** 参数变化时，把最新修饰类（is-liquid / is-flow 等）同步到当前选中模块的实时预览元素。
   *  否则仅重建 CSS 而不更新 DOM 类名，手动开启液态/流动后页面上看不到任何变化。 */
  function refreshSelectedClass() {
    if (!state.selected) return;
    const mod = $('.module.active');
    if (!mod) return;
    const root = mod.querySelector('.stage > *');
    if (!root) return;
    const p = overrides[keyOf(state.component, state.selected.fam, state.selected.idx)] || paramsFor(state.component, state.selected.fam, state.selected.idx);
    ['is-liquid', 'is-rough', 'is-refract', 'is-flow', 'is-jelly', 'is-french', 'is-block'].forEach(function (cls) {
      root.classList.remove(cls);
    });
    const m = modsFor(state.component, p);
    if (m) m.split(/\s+/).forEach(function (cls) { if (cls) root.classList.add(cls); });
  }

  /** 切换模块后，把所有舞台网格里各组件模块的修饰类（is-liquid / is-flow / is-jelly / is-refract / is-rough）
   *  重新按「当前参数」对齐一遍，保证 DOM 类名与参数一致（参数持久保留，通常为幂等操作，
   *  但选中态/重建后仍值得重刷一遍，避免类名与实时 CSS 失配）。 */
  function resyncModClasses() {
    $$('#center .module').forEach(function (m) {
      const fam = m.dataset.fam, i = parseInt(m.dataset.idx, 10);
      const root = m.querySelector('.stage > *');
      if (!root) return;
      const p = paramsFor(state.component, fam, i);
      ['is-liquid', 'is-rough', 'is-refract', 'is-flow', 'is-jelly', 'is-french', 'is-block'].forEach(function (cls) {
        root.classList.remove(cls);
      });
      const m2 = modsFor(state.component, p);
      if (m2) m2.split(/\s+/).forEach(function (cls) { if (cls) root.classList.add(cls); });
    });
  }

  /** 组件结构骨架：root 元素挂上玻璃类 .g-... + 修饰类，并注入 .gf-fx 液态/流动特效层 */
  function skeleton(comp, cls, fam, idx) {
    const FX = '<span class="gf-fx" aria-hidden="true"><span class="gf-flow"></span></span><span class="gf-spot" aria-hidden="true"></span>';
    switch (comp) {
      case 'tabs':
        return '<div class="gf-tabs ' + cls + '"><button class="gf-tab active">概览</button><button class="gf-tab">项目</button><button class="gf-tab">设置</button>' + FX + '</div>';
      case 'button':
        return '<button class="gf-btn ' + cls + '">立即体验 <span class="gf-arrow">→</span>' + FX + '</button>';
      case 'input':
        return '<span class="gf-input-host ' + cls + '"><input class="gf-input" placeholder="输入搜索内容…" />' + FX + '</span>';
      case 'card':
        return '<div class="gf-card ' + cls + '"><div class="gf-card-h"><span class="gf-dot"></span><h3>玻璃卡片</h3></div><p>这是一段示范文本，展示毛玻璃卡片的质感与可读性。</p><div class="gf-card-foot"><span class="gf-pill">Premium</span><button class="gf-card-cta">了解更多 →</button></div>' + FX + '</div>';
      case 'statusbar':
        return '<div class="gf-status ' + cls + '"><span class="gf-dot"></span><span>系统运行正常</span><span class="gf-meta">98%</span>' + FX + '</div>';
      case 'sidebar':
        return '<div class="gf-side ' + cls + '"><div class="gf-logo">◈</div><a class="active">仪表盘</a><a>分析</a><a>设置</a>' + FX + '</div>';
      case 'progress': {
        const pp = paramsFor(comp, fam, idx);
        return '<div class="gf-progress">' +
                 '<div class="gf-progress-top"><span class="gf-progress-name">存储空间</span><span class="gf-progress-val">0%</span></div>' +
                 '<div class="gf-progress-track ' + cls + '">' +
                   '<div class="gf-progress-fill" style="background:' + pp.progressFill + '"></div>' +
                   '<div class="gf-progress-thumb"></div>' +
                 '</div></div>';
      }
      case 'segmented': {
        // 3D 壁厚家族：滑块挂引擎玻璃类（跟随家族参数，忠实参考 3d.html 的 .segment-slider.glass-base）；
        // 其他家族保持骨架固定白渐变滑块，不被引擎规则干扰
        const sliderCls = (fam === 'thickness3d') ? ('gf-seg-slider ' + cls) : 'gf-seg-slider';
        return '<div class="gf-segmented ' + cls + '"><span class="' + sliderCls + '"></span><button class="gf-seg-item active">网格</button><button class="gf-seg-item">列表</button><button class="gf-seg-item">详情</button>' + FX + '</div>';
      }
      case 'switch':
        return '<span class="gf-switch-row">' +
                 '<span class="gf-switch on ' + cls + '"><span class="gf-switch-node"></span>' + FX + '</span>' +
                 '<span class="gf-switch ' + cls + '"><span class="gf-switch-node"></span>' + FX + '</span>' +
               '</span>';
      case 'power-switch':
        return '<span class="gf-power-row">' +
                 '<span class="gf-power on ' + cls + '"><span class="gf-power-ic"></span>' + FX + '</span>' +
                 '<span class="gf-power ' + cls + '"><span class="gf-power-ic"></span>' + FX + '</span>' +
               '</span>';
      case 'badge':
        // FX 必须放在 root 内（其他组件一致），特效层才能相对玻璃面定位；放外面会错位到舞台
        return '<span class="gf-badge ' + cls + '">ACTIVE' + FX + '</span>';
    }
    return '';
  }

  /** 顶部组件切换标签 */
  function renderTabs() {
    const nav = $('#comp-tabs');
    nav.innerHTML = (currentTheme().components || GF.COMPONENTS || []).map(function (c) {
      return '<button class="comp-tab ' + (c.key === state.component ? 'active' : '') + '" data-key="' + c.key + '">' + c.label + '</button>';
    }).join('');
    $$('#comp-tabs .comp-tab').forEach(function (b) {
      b.addEventListener('click', function () {
        state.component = b.dataset.key;
        state.selected = null;
        renderTabs(); renderCenter(); renderSidebar();
      });
    });
  }

  /** 展示区工具栏状态：按钮文本 + 结果计数 */
  function syncTools() {
    const comp = state.component;
    const m = state.collapsed[comp] || {};
    const fams = Object.keys(currentFamilies());
    const anyCollapsed = fams.some(function (f) { return m[f]; });
    const btn = $('#gf-toggle-all');
    if (btn) btn.textContent = anyCollapsed ? '全部展开' : '全部折叠';
    // 计数：当前搜索词下实际可见的模块数
    const q = (state.search || '').trim().toLowerCase();
    let shown = 0, total = 0;
    fams.forEach(function (f) {
      const fam = currentFamilies()[f];
      total += fam.variants.length;
      if (!q) { shown += fam.variants.length; return; }
      const famHit = fam.label.toLowerCase().indexOf(q) >= 0;
      fam.variants.forEach(function (v) {
        if (famHit || v.name.toLowerCase().indexOf(q) >= 0) shown++;
      });
    });
    const cnt = $('#gf-count');
    if (cnt) cnt.textContent = q ? (shown + ' / ' + total + ' 个匹配') : (total + ' 个预设');
  }

  /** 记录当前视口内最上方的家族：第一个进入视口（bottom>0）的 section */
  function viewportAnchor() {
    const sects = document.querySelectorAll('#center .section');
    for (let i = 0; i < sects.length; i++) {
      if (sects[i].getBoundingClientRect().bottom > 0) return sects[i].dataset.fam;
    }
    return null;
  }

  /** 重建后滚动回锚点家族，避免折叠/展开导致文档高度骤变、视口被强制回顶 */
  function scrollToAnchor(fam) {
    if (!fam) return;
    const s = document.querySelector('#center .section[data-fam="' + fam + '"]');
    if (!s) return;
    const r = s.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r.top - 84, behavior: 'smooth' });
  }

  function renderCenter() {
    buildLiveStyle();
    const comp = state.component;
    const q = (state.search || '').trim().toLowerCase();
    const collapsedMap = state.collapsed[comp] || {};
    let html = '';
    let anyShown = false;
    for (const fam in currentFamilies()) {
      if (!currentFamilies().hasOwnProperty(fam)) continue;
      const f = currentFamilies()[fam];
      // 搜索过滤：家族 label 命中 → 整族显示；否则只留名字命中的变体；全不命中 → 整段隐藏
      let items = null;
      if (q) {
        const famHit = f.label.toLowerCase().indexOf(q) >= 0;
        items = [];
        if (famHit) {
          f.variants.forEach(function (v, i) { items.push({ v: v, i: i }); });
        } else {
          f.variants.forEach(function (v, i) {
            if (v.name.toLowerCase().indexOf(q) >= 0) items.push({ v: v, i: i });
          });
        }
        if (!items.length) continue;
      } else {
        items = f.variants.map(function (v, i) { return { v: v, i: i }; });
      }
      anyShown = true;
      // 折叠：无搜索词时按记忆折叠；搜索命中时强制展开，保证结果可见
      const collapsed = !q && !!collapsedMap[fam];
      html += '<section class="section' + (collapsed ? ' collapsed' : '') + '" data-fam="' + fam + '">' +
              '<div class="section-head" role="button" tabindex="0" aria-expanded="' + (!collapsed) + '">' +
                '<span class="fold-arrow">▾</span>' +
                '<span class="section-title">' + f.label + '</span>' +
                '<span class="section-sub">' + items.length + ' 个预设</span>' +
              '</div><div class="module-grid">';
      items.forEach(function (it) {
        const v = it.v, i = it.i;
        // 样式类 = 共享类（按参数集合去重后的 CSS 规则）+ 唯一标识类（DOM 定位用，无规则）+ 修饰类
        const p = paramsFor(comp, fam, i);
        const cls = (sharedCache.modToCls[fam + '|' + i] || 'g-' + comp + '-' + fam + '-' + i) +
                    ' g-' + comp + '-' + fam + '-' + i + ' ' + modsFor(comp, p);
        html += '<div class="module" data-fam="' + fam + '" data-idx="' + i + '">' +
                  '<div class="stage gf-stage">' + skeleton(comp, cls, fam, i) + '</div>' +
                  '<div class="m-foot"><span class="m-name">' + v.name + '</span><span class="m-open">查看 CSS →</span></div>' +
                '</div>';
      });
      html += '</div></section>';
    }
    if (!anyShown) {
      if ((state.search || '').trim()) {
        html = '<div class="gf-empty">没有匹配「' + (state.search || '').trim() + '」的预设，换个关键词试试</div>';
      } else if (!Object.keys(currentFamilies()).length) {
        html = '<div class="gf-empty">「' + currentTheme().label + '」主题的家族库尚未建设，等待添加预设家族</div>';
      } else {
        html = '<div class="gf-empty">该组件下暂无可用预设</div>';
      }
    }
    const wrap = $('#center');
    wrap.innerHTML = html;
    $$('#center .section-head').forEach(function (h) {
      h.addEventListener('click', function () {
        const fam = h.closest('.section').dataset.fam;
        const m = state.collapsed[comp] || (state.collapsed[comp] = {});
        if (m[fam]) delete m[fam]; else m[fam] = true;
        renderCenter();
      });
      h.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.click(); }
      });
    });
    $$('#center .module').forEach(function (m) {
      m.addEventListener('click', function (e) {
        if (e.target.closest('.m-open')) {
          selectModule(m.dataset.fam, parseInt(m.dataset.idx, 10));
          openCssModal();
        } else {
          selectModule(m.dataset.fam, parseInt(m.dataset.idx, 10));
        }
      });
    });
    wireTabs();
    wireProgress();
    wireSegmented();
    wireSwitch();
    wireInteractions();
    highlightSelected();
    syncTools();
  }

  /** 标签页：点击切换 active，激活标签实时联动视觉（激活态样式来自引擎按压/高亮族） */
  function wireTabs() {
    $$('#center .gf-tabs').forEach(function (tb) {
      const tabs = Array.prototype.slice.call(tb.querySelectorAll('.gf-tab'));
      tabs.forEach(function (t) {
        t.addEventListener('click', function (e) {
          tabs.forEach(function (x) { x.classList.remove('active'); });
          t.classList.add('active');
          e.stopPropagation();
        });
      });
    });
  }

  /** 分段选择器：点击切换选中项，滑块平移动画 */
  function wireSegmented() {
    $$('#center .gf-segmented').forEach(function (seg) {
      const items = Array.prototype.slice.call(seg.querySelectorAll('.gf-seg-item'));
      const slider = seg.querySelector('.gf-seg-slider');
      function place() {
        const act = seg.querySelector('.gf-seg-item.active');
        if (!act || !slider) return;
        slider.style.width = act.offsetWidth + 'px';
        // slider 初始 left: 4px（容器 padding），translateX 需减去该偏移，否则滑块整体偏右
        slider.style.transform = 'translateX(' + (act.offsetLeft - 4) + 'px)';
      }
      requestAnimationFrame(place);
      items.forEach(function (it) {
        it.addEventListener('click', function (e) {
          items.forEach(function (x) { x.classList.remove('active'); });
          it.classList.add('active');
          place();
          e.stopPropagation();
        });
      });
    });
  }

  /** 开关/电源键：点击切换 on/off */
  function wireSwitch() {
    $$('#center .gf-switch').forEach(function (sw) {
      sw.addEventListener('click', function (e) {
        sw.classList.toggle('on');
        e.stopPropagation();
      });
    });
    $$('#center .gf-power').forEach(function (pw) {
      pw.addEventListener('click', function (e) {
        pw.classList.toggle('on');
        e.stopPropagation();
      });
    });
  }

  /** 微倾斜隆起 + 动态光斑：鼠标位置实时写入 CSS 变量
   *  tilt：--rx/--ry（最大角度 = tiltStrength°）/--lift（定向隆起，边缘 6px）
   *  spot：--mouse-x/--mouse-y（百分比，驱动 .gf-spot 径向光斑跟随）
   *  参数判断放在 onMove 内部实时读取：开/关开关无需重建 DOM，移动鼠标即生效。 */
  function wireInteractions() {
    $$('#center .module').forEach(function (mod) {
      const comp = state.component, fam = mod.dataset.fam, idx = parseInt(mod.dataset.idx, 10);
      const el = mod.querySelector('.stage > *');
      if (!el) return;
      function onMove(e) {
        const p = paramsFor(comp, fam, idx);
        if (!p.tilt && !p.spot && !p.bevelFollow) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const x = e.clientX - r.left, y = e.clientY - r.top;
        const xo = (x / r.width - 0.5) * 2, yo = (y / r.height - 0.5) * 2;
        if (p.tilt) {
          el.style.setProperty('--rx', (-yo * p.tiltStrength).toFixed(2) + 'deg');
          el.style.setProperty('--ry', (xo * p.tiltStrength).toFixed(2) + 'deg');
          el.style.setProperty('--lift', (Math.sqrt(xo * xo + yo * yo) * 6).toFixed(2) + 'px');
        }
        if (p.spot) {
          el.style.setProperty('--mouse-x', (x / r.width * 100).toFixed(1) + '%');
          el.style.setProperty('--mouse-y', (y / r.height * 100).toFixed(1) + '%');
          // 光斑尺寸按组件短边 50% 自适应（预览时组件在舞台中尺寸随组件类型变化）
          el.style.setProperty('--spot-size', (Math.min(r.width, r.height) * 0.5).toFixed(1) + 'px');
        }
        if (p.bevelFollow) {
          el.style.setProperty('--bevel-angle', (Math.atan2(yo, xo) * 180 / Math.PI + 90).toFixed(1) + 'deg');
        }
      }
      function onLeave() {
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
        el.style.setProperty('--lift', '0px');
        el.style.setProperty('--mouse-x', '50%');
        el.style.setProperty('--mouse-y', '0%');
        el.style.setProperty('--spot-size', '');
        el.style.setProperty('--bevel-angle', '135deg');
      }
      el.addEventListener('mousemove', onMove);
      el.addEventListener('mouseleave', onLeave);
    });
  }

  /** 进度条组件：可拖动调节，并记忆每个模块的值 */
  function wireProgress() {
    $$('#center .gf-progress-track').forEach(function (track) {
      const mod = track.closest('.module');
      const key = mod.dataset.fam + '|' + mod.dataset.idx;
      const fill = track.querySelector('.gf-progress-fill');
      const thumb = track.querySelector('.gf-progress-thumb');
      const valEl = track.closest('.gf-progress').querySelector('.gf-progress-val');
      function apply(v) {
        v = Math.max(0, Math.min(100, Math.round(v)));
        progressValues[key] = v;
        fill.style.width = v + '%';
        thumb.style.left = v + '%';
        valEl.textContent = v + '%';
      }
      if (progressValues[key] == null) progressValues[key] = 62;
      apply(progressValues[key]);
      let dragging = false;
      function fromX(clientX) {
        const r = track.getBoundingClientRect();
        apply((clientX - r.left) / r.width * 100);
      }
      track.addEventListener('pointerdown', function (e) {
        dragging = true; track.setPointerCapture(e.pointerId); fromX(e.clientX); e.preventDefault();
      });
      track.addEventListener('pointermove', function (e) { if (dragging) fromX(e.clientX); });
      function end(e) { dragging = false; try { track.releasePointerCapture(e.pointerId); } catch (_) {} }
      track.addEventListener('pointerup', end);
      track.addEventListener('pointercancel', end);
      track.addEventListener('click', function (e) { e.stopPropagation(); }); // 拖动时不要误触发模块选中
    });
  }

  function highlightSelected() {
    $$('.module').forEach(function (m) { m.classList.remove('active'); });
    if (!state.selected) return;
    const el = $('.module[data-fam="' + state.selected.fam + '"][data-idx="' + state.selected.idx + '"]');
    if (el) el.classList.add('active');
  }

  function selectModule(fam, idx) {
    // 点击当前已选中的模块：不重置、不重建，保持正在编辑的状态
    if (state.selected && state.selected.fam === fam && state.selected.idx === idx) return;

    const newKey = keyOf(state.component, fam, idx);

    const v = currentFamilies()[fam].variants[idx];
    state.selected = { fam: fam, idx: idx, name: v.name };
    if (!overrides[newKey]) {
      overrides[newKey] = Object.assign({}, GF.getDefaults(state.theme, state.component), v.p);
    }
    // 选中时圆角强制为该组件的形状（主题 shapes 覆盖默认，家族不决定形状），手动拖拽后存回 overrides 才会覆盖
    overrides[newKey].borderRadius = (currentTheme().shapes[state.component] || GF.COMPONENT_SHAPE[state.component]);
    // 按压下沉组件级默认（通用类）：按钮等 defaultOn 组件默认开，其余默认关但可手动打开；家族 closed 含 pressEffect 时强制关
    applyPressDefaults(state.component, fam, overrides[newKey]);

    // 关键：重新生成所有模块的实时 CSS + 重新对齐各模块修饰类，确保上一个模块视觉也回到默认
    buildLiveStyle();
    resyncModClasses();
    renderSidebar(); highlightSelected();
    refreshDimText(); // 选中模块的玻璃参数（bgOpacity/bgColor）影响混合亮度，切换后重算自适应文字
  }

  /** 左侧背景图栏：默认风景照缩略图 + 上传按钮 */
  function renderBgRail() {
    const rail = $('#bg-rail');
    let html = '<div class="rail-title">背景图</div><div class="rail-scroll">';
    DEFAULT_BGS.concat(customBgs).forEach(function (b) {
      const value = b.url || b.color;
      const active = (value === currentBg) ? ' active' : '';
      const thumbStyle = b.color ? 'background:' + b.color + ';' : 'background-image:url(\'' + b.url + '\');';
      html += '<button class="bg-thumb' + active + '" data-url="' + value + '" title="' + b.name + '">' +
                '<span class="bt-img" style="' + thumbStyle + '"></span>' +
                '<span class="bt-label">' + b.name + '</span></button>';
    });
    html += '</div><button id="bg-add" class="bg-add">+ 添加背景图</button>' +
            '<input type="file" id="bg-file" accept="image/*" multiple hidden />';
    rail.innerHTML = html;
    $$('#bg-rail .bg-thumb').forEach(function (btn) {
      btn.addEventListener('click', function () { setBg(btn.dataset.url); });
    });
    $('#bg-add').addEventListener('click', function () { $('#bg-file').click(); });
    $('#bg-file').addEventListener('change', function (e) {
      const files = Array.prototype.slice.call(e.target.files || []);
      files.forEach(function (f) {
        customBgs.push({ name: (f.name || '自定义').replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) });
      });
      if (files.length) setBg(customBgs[customBgs.length - 1].url);
      else renderBgRail();
    });
  }

  /** 未选中文字自适应对比度：按当前背景（纯色直接算 / 图片 canvas 采样中央区域）混合玻璃色，
   *  亮度 < 0.5 时设置 --gf-dim-text 浅色，否则移除（回骨架默认深灰）。
   *  解决深色背景（极光/湖泊等）下分段器/标签页未选中文字与背景重叠看不清的问题。 */
  function refreshDimText() {
    const setDim = function (lum) {
      if (lum < 0.5) {
        document.documentElement.style.setProperty('--gf-dim-text', 'rgba(226, 232, 240, 0.9)');
      } else {
        document.documentElement.style.removeProperty('--gf-dim-text');
      }
    };
    // 玻璃色：当前选中模块的 bgColor/bgOpacity（无选中时回退 DEFAULTS 白 0.25）
    const selectedP = state.selected ? (overrides[keyOf(state.component, state.selected.fam, state.selected.idx)] || null) : null;
    const glass = selectedP || GF.getDefaults(state.theme, state.component);
    const ga = Math.max(0, Math.min(1, num(glass.bgOpacity) || 0.25));
    const gRgb = GF.hexToRgb(glass.bgColor || '#ffffff');
    const gLum = (0.299 * gRgb[0] + 0.587 * gRgb[1] + 0.114 * gRgb[2]) / 255;
    // 透明项（页面浅色光斑底）保持默认深字
    if (DEFAULT_BGS.some(function (b) { return b.url === currentBg && b.clear; })) return;
    if (isColorValue(currentBg)) {
      const rgb = GF.hexToRgb(currentBg);
      const lum = ((0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255) * (1 - ga) + gLum * ga;
      setDim(lum);
      return;
    }
    // 图片背景：canvas 采样中央区域（组件所在位置），本地图片/objectURL 无跨域污染
    const img = new Image();
    img.onload = function () {
      try {
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 64, 64);
        const d = ctx.getImageData(24, 24, 16, 16).data; // 中央 16x16 采样块
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 64) continue; // 跳过透明像素（避免透明图误判为深色）
          r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        }
        if (!n) return;
        const lum = ((0.299 * r + 0.587 * g + 0.114 * b) / 255 / n) * (1 - ga) + gLum * ga;
        setDim(lum);
      } catch (e) { /* 跨域污染等：保持默认 */ }
    };
    img.onerror = function () {};
    img.src = currentBg;
  }

  /** 切换全局背景图：所有组件舞台随之更新；透明项把页面底色转为纯白，避免露出默认的粉色渐变 */
  function setBg(url) {
    currentBg = url;
    if (isColorValue(url)) {
      document.documentElement.style.removeProperty('--gf-bg-image');
      document.documentElement.style.setProperty('--bg-grad', url);
    } else {
      var cssUrl = url;
      try { cssUrl = new URL(url, document.baseURI).href; } catch (e) {}
      document.documentElement.style.setProperty('--gf-bg-image', "url('" + cssUrl + "')");
      const isClear = (DEFAULT_BGS.filter(function (b) { return b.url === url && b.clear; })[0]);
      if (isClear) {
        document.documentElement.style.setProperty('--bg-grad', 'transparent');
      } else {
        document.documentElement.style.removeProperty('--bg-grad');
      }
    }
    renderBgRail();
    refreshDimText();
  }

  function fmt(v) {
    return (typeof v === 'number' && v % 1 !== 0) ? v.toFixed(2) : v;
  }

  /** 右侧：参数控件（自动由主题引擎参数库渲染：base 公共基础 / generic 通用 / dedicated 专用） */
  function renderSidebar() {
    const sb = $('#inspector-controls');
    if (!state.selected) {
      sb.innerHTML = '<div class="sb-empty">点击任意组件模块<br/>即可在此调整参数并实时预览</div>';
      return;
    }
    const p = overrides[keyOf(state.component, state.selected.fam, state.selected.idx)];
    const famObj = currentFamilies()[state.selected.fam] || {};
    let html = '<div class="sb-head">参数调整<div class="sb-sub">' + famObj.label + ' · ' + state.selected.name + '</div></div>';
    const eng = GF.getSchema(state.theme);
    const tiers = eng ? [['base', eng.base], ['generic', eng.generic], ['dedicated', eng.dedicated]] : [];
    tiers.forEach(function (pair) {
      const tierName = pair[0];
      (pair[1] || []).forEach(function (group) {
        let inner = '';
        (group.items || []).forEach(function (it) {
          if (it.hidden) return;                       // 引擎内部默认 / 家族专用引擎：不渲染
          if (it.showIf && !p[it.showIf]) return;
          if (it.onlyFor && it.onlyFor !== state.component) return;   // 组件专用：仅对应组件可见
          if (tierName === 'dedicated' && !it.onlyFor) {
            // 家族专用引擎：仅当前家族 fx 声明该引擎时开放（3D 壁厚 / 法式光学），否则保持隐藏
            if (!(it.engine && famObj.fx && famObj.fx.indexOf(it.engine) >= 0)) return;
          }        // 家族专用引擎：默认隐藏
          if (tierName === 'generic' && it.engine && famObj.closed && famObj.closed.indexOf(it.engine) >= 0) return; // 家族 closed 引擎不开放
          const val = p[it.key];
          // 开关类（toggle）控制宽度敏感，整行横跨；其余（滑杆/颜色/下拉）两列网格排布，吃掉右侧横向空白
          // 标记 wide: true 的控件也独占一行（如渐变角度，让起点/终点两色并排成对）
          const wide = (it.type === 'toggle' || it.wide) ? ' ctrl-wide' : '';
          inner += '<div class="ctrl ctrl-' + it.type + wide + '">';
          inner += '<label>' + it.label + (it.unit ? ' <em>' + it.unit + '</em>' : '') + (it.type === 'range' ? ' <b>' + fmt(val) + '</b>' : '') + '</label>';
          if (it.type === 'range') {
            inner += '<div class="gf-slider" data-key="' + it.key + '" data-min="' + it.min + '" data-max="' + it.max +
                    '" data-step="' + it.step + '" data-val="' + val + '" role="slider" tabindex="0"' +
                    ' aria-label="' + it.label + '" aria-valuemin="' + it.min + '" aria-valuemax="' + it.max + '" aria-valuenow="' + val + '">' +
                      '<div class="gf-slider-fill"></div><div class="gf-slider-thumb"></div>' +
                    '</div>';
          } else if (it.type === 'color') {
            inner += '<input type="color" data-key="' + it.key + '" value="' + val + '" />';
          } else if (it.type === 'select') {
            inner += '<select class="ctrl-select" data-key="' + it.key + '">' +
              it.options.map(function (o) {
                return '<option value="' + o.value + '"' + (val === o.value ? ' selected' : '') + '>' + o.label + '</option>';
              }).join('') + '</select>';
          } else if (it.type === 'toggle') {
            inner += '<label class="switch"><input type="checkbox" data-key="' + it.key + '"' + (val ? ' checked' : '') + ' /><span class="slider"></span></label>';
          }
          inner += '</div>';
        });
        if (!inner) return; // 空组不渲染（hidden 组 / 家族 closed 整组 / 组件专用不匹配）
        html += '<div class="sb-group"><div class="sb-gtitle">' + group.group + '</div><div class="sb-items">' + inner + '</div></div>';
      });
    });
    sb.innerHTML = html;
    $$('#inspector-controls input, #inspector-controls select').forEach(function (inp) {
      const evt = inp.tagName === 'SELECT' ? 'change' : 'input';
      inp.addEventListener(evt, function () {
        let v;
        if (inp.type === 'checkbox') v = inp.checked;
        else if (inp.tagName === 'SELECT') v = inp.value;
        else v = inp.value;
        // 颜色类控件（input[type=color]）若重建面板会把原生取色器顶掉，导致一选就关闭；
        // 颜色变更不影响 showIf 联动，故跳过面板重建（skipRerender）。
        const skip = inp.type === 'color';
        onParamChange(inp.dataset.key, v, skip);
      });
    });
    wireSliders();
  }

  /** 参数滑杆：自定义指针拖拽 + 键盘调节（与原生 range 解耦，确保可拖动） */
  function wireSliders() {
    $$('#inspector-controls .gf-slider').forEach(function (sl) {
      const min = parseFloat(sl.dataset.min), max = parseFloat(sl.dataset.max), step = parseFloat(sl.dataset.step) || 1;
      const fill = sl.querySelector('.gf-slider-fill');
      const thumb = sl.querySelector('.gf-slider-thumb');
      const valEl = sl.closest('.ctrl').querySelector('label b');
      function setVisual(v) {
        const pct = Math.max(0, Math.min(100, (v - min) / (max - min) * 100));
        fill.style.width = pct + '%';
        thumb.style.left = pct + '%';
        if (valEl) valEl.textContent = fmt(v);
        sl.setAttribute('aria-valuenow', v);
        sl.dataset.val = v;
      }
      setVisual(parseFloat(sl.dataset.val));
      function valueFromX(clientX) {
        const r = sl.getBoundingClientRect();
        let pct = (clientX - r.left) / r.width;
        pct = Math.max(0, Math.min(1, pct));
        let v = min + pct * (max - min);
        v = Math.round(v / step) * step;
        v = Math.max(min, Math.min(max, v));
        return v;
      }
      function apply(v, skipRerender) {
        setVisual(v);
        onParamChange(sl.dataset.key, v, skipRerender);
      }
      sl.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        sl.setPointerCapture(e.pointerId);
        sl.classList.add('dragging');
        apply(valueFromX(e.clientX), true);
        function move(ev) { apply(valueFromX(ev.clientX), true); }
        function up(ev) {
          sl.classList.remove('dragging');
          sl.removeEventListener('pointermove', move);
          sl.removeEventListener('pointerup', up);
          sl.removeEventListener('pointercancel', up);
        }
        sl.addEventListener('pointermove', move);
        sl.addEventListener('pointerup', up);
        sl.addEventListener('pointercancel', up);
      });
      sl.addEventListener('keydown', function (e) {
        let v = parseFloat(sl.dataset.val);
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v -= step;
        else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v += step;
        else if (e.key === 'Home') v = min;
        else if (e.key === 'End') v = max;
        else return;
        e.preventDefault();
        v = Math.max(min, Math.min(max, v));
        apply(v, true);
      });
    });
  }

  function onParamChange(key, value, skipRerender) {
    if (!state.selected) return;
    const p = overrides[keyOf(state.component, state.selected.fam, state.selected.idx)];
    const def = GF.getDefaults(state.theme, state.component);
    p[key] = (typeof def[key] === 'number') ? Number(value) : value;
    // 流动动画与动态光斑互斥：开一个自动关另一个
    if (key === 'flow' && value === true) p.spot = false;
    if (key === 'spot' && value === true) p.flow = false;
    buildLiveStyle();
    refreshSelectedClass(); // 关键：把 is-flow / is-liquid 等修饰类同步到实时预览元素
    // 进度条前景色：直接同步到当前选中模块的填充层（无需重建中心区）
    if (key === 'progressFill') {
      const mod = $('.module.active');
      const fill = mod && mod.querySelector('.gf-progress-fill');
      if (fill) fill.style.background = value;
    }
    if (!skipRerender) renderSidebar(); // 刷新 showIf 联动显隐（拖动时跳过，避免重建滑杆打断拖拽）
  }

  /** 构建当前选中模块的完整 CSS 文本（含骨架 + 手动参数 + 注释） */
  function buildCssText() {
    if (!state.selected) return '';
    const raw = overrides[keyOf(state.component, state.selected.fam, state.selected.idx)];
    const p = normalizeFlowParams(state.component, raw);
    const compLabel = ((currentTheme().components || []).filter(function (c) { return c.key === state.component; })[0] || {}).label;
    const headerNote = '/* ' + currentFamilies()[state.selected.fam].label + ' · ' + state.selected.name + ' · ' + compLabel + ' */\n';
    const bgNote =
      '/* 背景：本项目不内置背景图。如需毛玻璃折射背景，请自行定义：\n' +
      '   :root { --gf-bg-image: url(你的图片); } */\n' +
      '/* 全局光源方向（0°=上 顺时针；驱动受光边/背光轮廓/斜向高光），默认 135° = 左上光 */\n' +
      ':root { --gf-light-angle: ' + lightAngle + 'deg; }\n\n';
    const mods = modsFor(state.component, p);
    const note = mods ? '\n/* 根元素需追加类名: ' + mods + ' */\n' : '';
    let css = headerNote + bgNote + GF.generateCSS(state.theme, '.glass', p, true) + note;
    if (p.liquid || p.roughness > 0 || p.flow || p.spot) {
      css += '\n/* 液态/流动/光斑依赖元素内部的特效层，复制结构时请保留：\n' +
             '   <div class="glass ' + modsFor(state.component, p) + '">\n' +
             '     你的内容…\n' +
             '     <span class="gf-fx"><span class="gf-flow"></span></span><span class="gf-spot"></span>\n' +
             '   </div> */\n';
    }
    if (p.tilt || p.spot || p.bevelFollow) {
      css += '\n/* 微倾斜隆起 + 动态光斑 + 色散跟随鼠标：鼠标跟随脚本（倾斜强度 ' + p.tiltStrength + '°，隆起最大 6px）\n' +
             '   将下面脚本粘贴到页面（.glass 换成你的玻璃元素选择器） */\n' +
             '/*\n<script>\n' + tiltSpotScript(p) + '</script>\n*/\n';
    }
    if (state.component === 'progress') {
      css += '\n/* 进度条填充与滑块（.glass 作为轨道，width/left 由 JS 控制 0~100%） */\n' +
        '.glass-fill { position: absolute; top: 0; left: 0; bottom: 0; width: 62%; background: ' + p.progressFill + '; border-radius: 999px; }\n' +
        '.glass-thumb { position: absolute; top: 50%; left: 62%; transform: translate(-50%, -50%); width: 20px; height: 20px; border-radius: 50%; background: #fff; border: 2px solid #6366f1; box-shadow: 0 2px 8px rgba(30, 41, 59, .35); }';
    }
    return css;
  }

  /** 倾斜隆起 + 动态光斑 + 色散跟随（bevelFollow）的鼠标跟随脚本正文（导出完整 HTML 时真实执行；查看 CSS 时以注释形式附在注释里） */
  function tiltSpotScript(p) {
    let s = '  document.querySelectorAll(\'.glass\').forEach(function (el) {\n' +
            '    el.addEventListener(\'mousemove\', function (e) {\n' +
            '      var r = el.getBoundingClientRect();\n' +
            '      if (!r.width) return;\n' +
            '      var xo = (e.clientX - r.left) / r.width * 2 - 1;\n' +
            '      var yo = (e.clientY - r.top) / r.height * 2 - 1;\n';
    if (p.tilt) {
      s += '      el.style.setProperty(\'--rx\', (-yo * ' + p.tiltStrength + ') + \'deg\');\n' +
           '      el.style.setProperty(\'--ry\', (xo * ' + p.tiltStrength + ') + \'deg\');\n' +
           '      el.style.setProperty(\'--lift\', (Math.sqrt(xo * xo + yo * yo) * 6) + \'px\');\n';
    }
    if (p.spot) {
      s += '      el.style.setProperty(\'--mouse-x\', ((e.clientX - r.left) / r.width * 100) + \'%\');\n' +
           '      el.style.setProperty(\'--mouse-y\', ((e.clientY - r.top) / r.height * 100) + \'%\');\n' +
           '      el.style.setProperty(\'--spot-size\', (Math.min(r.width, r.height) * 0.5) + \'px\');\n';
    }
    if (p.bevelFollow) {
      s += '      el.style.setProperty(\'--bevel-angle\', (Math.atan2(yo, xo) * 180 / Math.PI + 90) + \'deg\');\n';
    }
    s += '    });\n' +
         '    el.addEventListener(\'mouseleave\', function () {\n' +
         '      el.style.setProperty(\'--rx\', \'0deg\');\n' +
         '      el.style.setProperty(\'--ry\', \'0deg\');\n' +
         '      el.style.setProperty(\'--lift\', \'0px\');\n' +
         '      el.style.setProperty(\'--mouse-x\', \'50%\');\n' +
         '      el.style.setProperty(\'--mouse-y\', \'0%\');\n' +
         '      el.style.setProperty(\'--spot-size\', \'\');\n' +
         '      el.style.setProperty(\'--bevel-angle\', \'135deg\');\n' +
         '    });\n' +
         '  });\n';
    return s;
  }

  /** 导出 HTML 的组件交互脚本：与预览 wire* 逻辑等价（点击切换/拖动），自包含原生 JS，
   *  不依赖 GlassForge。预览页交互由 app.js 挂载；导出的 HTML 不含 app.js，必须内嵌等价脚本，
   *  否则标签页/分段器/开关/电源开关无法点击、进度条无法拖动。 */
  function interactScript(comp) {
    switch (comp) {
      case 'tabs':
        return '<script>\n' +
          '  var tabs = document.querySelectorAll(\'.gf-tab\');\n' +
          '  tabs.forEach(function (t) {\n' +
          '    t.addEventListener(\'click\', function () {\n' +
          '      tabs.forEach(function (x) { x.classList.remove(\'active\'); });\n' +
          '      t.classList.add(\'active\');\n' +
          '    });\n' +
          '  });\n' +
          '</script>\n';
      case 'segmented':
        return '<script>\n' +
          '  var seg = document.querySelector(\'.gf-segmented\');\n' +
          '  if (seg) {\n' +
          '    var items = Array.prototype.slice.call(seg.querySelectorAll(\'.gf-seg-item\'));\n' +
          '    var slider = seg.querySelector(\'.gf-seg-slider\');\n' +
          '    function place() {\n' +
          '      var act = seg.querySelector(\'.gf-seg-item.active\');\n' +
          '      if (!act || !slider) return;\n' +
          '      slider.style.width = act.offsetWidth + \'px\';\n' +
          '      slider.style.transform = \'translateX(\' + (act.offsetLeft - 4) + \'px)\';\n' +
          '    }\n' +
          '    window.addEventListener(\'load\', place);\n' +
          '    items.forEach(function (it) {\n' +
          '      it.addEventListener(\'click\', function () {\n' +
          '        items.forEach(function (x) { x.classList.remove(\'active\'); });\n' +
          '        it.classList.add(\'active\');\n' +
          '        place();\n' +
          '      });\n' +
          '    });\n' +
          '  }\n' +
          '</script>\n';
      case 'switch':
        return '<script>\n' +
          '  document.querySelectorAll(\'.gf-switch\').forEach(function (sw) {\n' +
          '    sw.addEventListener(\'click\', function () { sw.classList.toggle(\'on\'); });\n' +
          '  });\n' +
          '</script>\n';
      case 'power-switch':
        return '<script>\n' +
          '  document.querySelectorAll(\'.gf-power\').forEach(function (pw) {\n' +
          '    pw.addEventListener(\'click\', function () { pw.classList.toggle(\'on\'); });\n' +
          '  });\n' +
          '</script>\n';
      case 'progress':
        // 初始值对齐 62%（骨架填充即 62%）+ 完整拖动逻辑（pointer 事件，按 x 计算百分比）
        return '<script>\n' +
          '  window.addEventListener(\'load\', function () {\n' +
          '    var track = document.querySelector(\'.gf-progress-track\');\n' +
          '    if (!track) return;\n' +
          '    var fill = track.querySelector(\'.gf-progress-fill\');\n' +
          '    var thumb = track.querySelector(\'.gf-progress-thumb\');\n' +
          '    var valEl = track.closest(\'.gf-progress\').querySelector(\'.gf-progress-val\');\n' +
          '    function apply(v) {\n' +
          '      v = Math.max(0, Math.min(100, Math.round(v)));\n' +
          '      fill.style.width = v + \'%\';\n' +
          '      thumb.style.left = v + \'%\';\n' +
          '      if (valEl) valEl.textContent = v + \'%\';\n' +
          '    }\n' +
          '    apply(62);\n' +
          '    var dragging = false;\n' +
          '    function fromX(clientX) {\n' +
          '      var r = track.getBoundingClientRect();\n' +
          '      apply((clientX - r.left) / r.width * 100);\n' +
          '    }\n' +
          '    track.addEventListener(\'pointerdown\', function (e) {\n' +
          '      dragging = true;\n' +
          '      if (track.setPointerCapture) track.setPointerCapture(e.pointerId);\n' +
          '      fromX(e.clientX);\n' +
          '      e.preventDefault();\n' +
          '    });\n' +
          '    track.addEventListener(\'pointermove\', function (e) { if (dragging) fromX(e.clientX); });\n' +
          '    function end(e) { dragging = false; try { track.releasePointerCapture(e.pointerId); } catch (err) {} }\n' +
          '    track.addEventListener(\'pointerup\', end);\n' +
          '    track.addEventListener(\'pointercancel\', end);\n' +
          '  });\n' +
          '</script>\n';
    }
    return '';
  }

  /** 导出 HTML 的未选中文字自适应脚本：load 后读取 body 背景图，canvas 采样中央区域，
   *  近似混白玻璃 0.25 后按亮度设置 --gf-dim-text（深背景 → 浅字）。
   *  下载者自行配置深色背景时未选中文字保持可读；无背景/白底/跨域污染均静默保持默认。 */
  function dimTextScript() {
    return '<script>\n' +
      '  window.addEventListener(\'load\', function () {\n' +
      '    try {\n' +
      '      var bg = getComputedStyle(document.body).backgroundImage || \'\';\n' +
      '      var m = bg.match(/url\\([\'"]?([^\'")]+)[\'"]?\\)/);\n' +
      '      if (!m || m[1] === \'none\') return;\n' +
      '      var img = new Image();\n' +
      '      img.crossOrigin = \'anonymous\';\n' +
      '      img.onload = function () {\n' +
      '        try {\n' +
      '          var c = document.createElement(\'canvas\');\n' +
      '          c.width = 64; c.height = 64;\n' +
      '          var ctx = c.getContext(\'2d\');\n' +
      '          ctx.drawImage(img, 0, 0, 64, 64);\n' +
      '          var d = ctx.getImageData(24, 24, 16, 16).data;\n' +
      '          var r = 0, g = 0, b = 0, n = 0;\n' +
      '          for (var i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }\n' +
      '          if (!n) return;\n' +
      '          var lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255 / n;\n' +
      '          lum = lum * 0.75 + 0.25;\n' + // 近似混白玻璃 0.25（导出的 .glass 背景多为半透明白）
      '          if (lum < 0.5) document.documentElement.style.setProperty(\'--gf-dim-text\', \'rgba(226, 232, 240, 0.9)\');\n' +
      '        } catch (err) {}\n' +
      '      };\n' +
      '      img.onerror = function () {};\n' +
      '      img.src = m[1];\n' +
      '    } catch (err) {}\n' +
      '  });\n' +
      '</script>\n';
  }

  let exportCssCache = { tokens: '', skeleton: '' }; // 导出内嵌样式的同步兜底缓存
  let exportCssReady = null;                          // 首次点击时异步 fetch 并缓存

  /** 拉取并缓存「完整 HTML 导出」需要内嵌的样式：tokens.css 全文 + app.css 中骨架区段
   *  （骨架样式与组件结构同源，用 @@GF-EXPORT-SKELETON-START/END@@ 标记切片，避免维护两份样式） */
  function getExportCss() {
    if (!exportCssReady) {
      exportCssReady = Promise.all([
        fetch('assets/css/tokens.css').then(function (r) { return r.text(); }),
        fetch('assets/css/app.css').then(function (r) { return r.text(); })
      ]).then(function (arr) {
        const appCss = arr[1];
        const s = appCss.indexOf('@@GF-EXPORT-SKELETON-START@@');
        const e0 = appCss.indexOf('@@GF-EXPORT-SKELETON-END@@');
        // 切到 END 标记对应的 `*/` 之后：骨架区段以 /*@@GF-EXPORT-SKELETON-END@@*/ 结尾，
        // 若只取到标记开始处会把 `/*` 留在切片末尾、`*/` 切掉，导致导出 CSS 后续规则全被注释吞掉。
        const e = e0 >= 0 ? (appCss.indexOf('*/', e0) + 2) : -1;
        exportCssCache = {
          tokens: arr[0],
          skeleton: (s >= 0 && e > s)
            ? appCss.slice(s + '@@GF-EXPORT-SKELETON-START@@'.length, e)
            : ''
        };
        return exportCssCache;
      }).catch(function () { return exportCssCache; });
    }
    return exportCssReady;
  }

  /** 构建当前选中模块的「完整自包含 HTML」：骨架结构 + 令牌 + 骨架样式 + 引擎玻璃 CSS + 真实脚本。
   *  与 CSS 导出一致，全部内联在单个 .html 文件里，浏览器打开即为成品，不依赖 GlassForge 任何外部资源。
   *  不内置背景图：页面底色纯白，玻璃折射背景由使用方自行提供。 */
  function buildExportHTML() {
    if (!state.selected) return '';
    const comp = state.component, fam = state.selected.fam, idx = state.selected.idx;
    const raw = overrides[keyOf(comp, fam, idx)];
    const p = normalizeFlowParams(comp, raw);
    const mods = modsFor(comp, p);
    const cls = 'glass' + (mods ? ' ' + mods : '');
    const famLabel = (currentFamilies()[fam] || {}).label || fam;
    const name = state.selected.name || '';
    const body = skeleton(comp, cls, fam, idx);
    const glassCss = GF.generateCSS(state.theme, '.glass', p, true); // emitKeyframes=true：流动关键帧内嵌，无需去重
    let script = '';
    if (p.tilt || p.spot || p.bevelFollow) script = '<script>\n' + tiltSpotScript(p) + '</script>\n';
    const interact = interactScript(comp); // 交互组件（标签页/分段器/开关/电源开关/进度条）的点击切换与拖动脚本
    return '<!doctype html>\n<html lang="zh-CN">\n<head>\n' +
      '<meta charset="utf-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1" />\n' +
      '<title>' + famLabel + ' · ' + name + ' · 拟态组件生成器</title>\n' +
      '<style>\n' +
      exportCssCache.tokens + '\n' +
      exportCssCache.skeleton + '\n' +
      ':root { --gf-light-angle: ' + lightAngle + 'deg; }\n' +
      'body { margin: 0; min-height: 100vh; box-sizing: border-box; display: flex; align-items: center; justify-content: center; padding: 48px 24px; font-family: var(--font); background: #ffffff; }\n' +
      glassCss + '\n' +
      '</style>\n</head>\n<body>\n' +
      body + '\n' +
      interact +
      dimTextScript() +
      script +
      '</body>\n</html>';
  }

  function openCssModal() {
    var modal = document.getElementById('css-modal');
    var code = document.getElementById('css-modal-code');
    if (modal && code) {
      code.textContent = buildCssText();
      modal.classList.add('open');
    }
  }
  function closeCssModal() {
    var modal = document.getElementById('css-modal');
    if (modal) modal.classList.remove('open');
  }

  function copyCss(css, btn) {
    var orig = btn ? btn.textContent : '';
    var done = function () {
      if (btn) { btn.textContent = '已复制 ✓'; setTimeout(function () { btn.textContent = orig; }, 1500); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(css).then(done).catch(function () { fallbackCopy(css, done); });
    } else {
      fallbackCopy(css, done);
    }
  }
  function fallbackCopy(css, done) {
    const ta = document.createElement('textarea');
    ta.value = css; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (e) {}
    document.body.removeChild(ta);
  }

  // 大主题切换：顶部胶囊由 THEMES 注册表渲染，点击切换主题（组件/家族/引擎三库随之切换）
  function renderThemePills() {
    const wrap = document.querySelector('.styles');
    if (!wrap) return;
    wrap.innerHTML = Object.keys(GF.THEMES || {}).map(function (key) {
      const t = GF.THEMES[key];
      return '<button type="button" class="style-pill' + (key === state.theme ? ' active' : '') + '" data-theme="' + key + '">' + t.label + '</button>';
    }).join('');
    $$('.styles .style-pill').forEach(function (b) {
      b.addEventListener('click', function () { switchTheme(b.dataset.theme); });
    });
  }
  function switchTheme(key) {
    if (!GF.THEMES || !GF.THEMES[key] || key === state.theme) return;
    state.theme = key;
    state.selected = null;
    state.collapsed = {};
    overrides = {}; // 主题间参数独立：切换即重置
    renderThemePills();
    renderTabs(); renderCenter(); renderSidebar();
  }

  // 初始化；先渲染背景栏并应用默认背景，再选中第一个模块
  renderBgRail();
  setBg(DEFAULT_BGS[0].url);
  renderThemePills();
  renderTabs(); renderCenter(); renderSidebar();
  selectModule('classic', 0);

  // 全局光源方向：滑块实时写 --gf-light-angle（tokens 派生 --gf-lx/--gf-ly），受光边/背光/斜光整体旋转
  const lightInput = document.getElementById('gf-light-angle-input');
  if (lightInput) {
    lightInput.value = lightAngle;
    lightInput.addEventListener('input', function () {
      lightAngle = parseInt(this.value, 10);
      document.documentElement.style.setProperty('--gf-light-angle', lightAngle + 'deg');
    });
  }

  // 搜索：实时过滤预设（搜索框为静态元素，重建中心区不失焦）
  const searchInput = $('#gf-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', function () {
      state.search = this.value;
      renderCenter();
    });
    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { this.value = ''; state.search = ''; renderCenter(); this.blur(); }
    });
  }
  // 全部展开/收起
  const toggleAll = $('#gf-toggle-all');
  if (toggleAll) {
    toggleAll.addEventListener('click', function () {
      const comp = state.component;
      const m = state.collapsed[comp] || (state.collapsed[comp] = {});
      const fams = Object.keys(currentFamilies());
      const anyCollapsed = fams.some(function (f) { return m[f]; });
      if (anyCollapsed) {
        // 全部展开：以当前视口最上方的家族为锚点，展开后留在该家族
        const anchor = viewportAnchor();
        delete state.collapsed[comp];
        renderCenter();
        scrollToAnchor(anchor);
      } else {
        // 全部折叠：收拢后回到顶部默认态，一览所有家族标题
        fams.forEach(function (f) { m[f] = true; });
        renderCenter();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  function initModal() {
    var close = document.getElementById('css-modal-close');
    if (close) close.addEventListener('click', closeCssModal);
    var copyBtn = document.getElementById('copy-btn');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyCss(buildCssText(), copyBtn);
      });
    }
    // 完整 HTML：复制（异步先拉取内嵌样式缓存，再构建，避免首次点击时骨架样式为空）
    var copyHtmlBtn = document.getElementById('copy-html-btn');
    if (copyHtmlBtn) {
      copyHtmlBtn.addEventListener('click', function () {
        getExportCss().then(function () { copyCss(buildExportHTML(), copyHtmlBtn); });
      });
    }
    var dlBtn = document.getElementById('dl-html-btn');
    if (dlBtn) {
      dlBtn.addEventListener('click', function () {
        getExportCss().then(function () {
          const html = buildExportHTML();
          const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = (state.selected ? state.selected.fam : 'glassforge') + '.html';
          a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
        });
      });
    }
  }
  initModal();
})();
