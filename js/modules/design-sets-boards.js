window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // MODULE A: FROM SITE TO DESIGN (Architecture 6-Step & Landscape 6-Step Suites)
  // ============================================================================
  NS.mountDesignSets = function (container, appState, onSendToBoards) {
    const scene = appState.scene;
    let track = "landscape"; // landscape | arch
    let targetFar = 1.65;
    let greenRatio = 42;
    let mixComm = 40;

    function buildSuiteSvgs() {
      const st = Object.assign({}, appState.style, { aspect: "portrait" });
      if (track === "landscape") {
        return [
          { code: "L-01", title: "第一步：场地蓝绿基底与红线解读", svg: NS.renderDiagramById("d011", scene, st) },
          { code: "L-02", title: `第二步：功能分区泡泡图 (绿地率 ${greenRatio}%)`, svg: NS.renderDiagramById("d040", scene, st) },
          { code: "L-03", title: "第三步：海绵雨水花园与水岸策略", svg: NS.renderDiagramById("d067", scene, st) },
          { code: "L-04", title: "第四步：全龄慢行游线与出入口组织", svg: NS.renderDiagramById("d004", scene, st) },
          { code: "L-05", title: "第五步：岭南乡土植物群落配比", svg: NS.renderDiagramById("d062", scene, st) },
          { code: "L-06", title: "第六步：景观五层生态拆解爆炸轴测", svg: NS.renderDiagramById("d092", scene, st) }
        ];
      }
      return [
        { code: "A-01", title: "第一步：三级递进区位与上位条件", svg: NS.renderDiagramById("d046", scene, st) },
        { code: "A-02", title: "第二步：赤平投影日照与主导风廊校验", svg: NS.renderDiagramById("d047", scene, st) },
        { code: "A-03", title: "第三步：视线通廊与城村退界管控", svg: NS.renderDiagramById("d057", scene, st) },
        { code: "A-04", title: `第四步：参数化体块生成 (FAR ${targetFar} · 商业 ${mixComm}%)`, svg: NS.renderDiagramById("d086", scene, st) },
        { code: "A-05", title: "第五步：首层开放红毯与三维风光耦合", svg: NS.renderDiagramById("d096", scene, st) },
        { code: "A-06", title: "第六步：城市四层爆炸轴测总图解", svg: NS.renderDiagramById("d091", scene, st) }
      ];
    }

    function renderUI() {
      const items = buildSuiteSvgs();
      container.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;background:var(--bg-panel);padding:12px 16px;border-radius:12px;border:1px solid var(--border);flex-wrap:wrap;gap:12px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <button class="btn ${track === 'landscape' ? 'btn-primary' : ''}" id="dsBtnLand">🌿 景观规划 6 步推导套件</button>
            <button class="btn ${track === 'arch' ? 'btn-primary' : ''}" id="dsBtnArch">🏛️ 建筑与城市设计 6 步套件</button>
          </div>
          <div style="display:flex;align-items:center;gap:14px;font-size:12px;">
            <label>容积率 FAR: <strong>${targetFar}</strong> <input type="range" id="dsFar" min="0.8" max="3.2" step="0.05" value="${targetFar}" style="width:90px;"/></label>
            <label>目标绿地率: <strong>${greenRatio}%</strong> <input type="range" id="dsGrn" min="25" max="65" step="1" value="${greenRatio}" style="width:90px;"/></label>
            <button class="btn" id="dsExpPdf">📄 导出整套 6 页推导 PDF</button>
            <button class="btn btn-primary" id="dsToBoards">📐 一键送入展板排版器 (Boards)</button>
          </div>
        </div>
        <div class="cards-grid">
          ${items.map((it, idx) => `
            <div class="sheet-card">
              <div class="sheet-svg-wrap" data-ds-zoom="${idx}">${it.svg}</div>
              <div class="sheet-card-foot">
                <div>
                  <div class="sheet-card-title">${it.title}</div>
                  <div class="sheet-card-sub">${it.code} · 可分层编辑矢量图纸</div>
                </div>
                <div class="card-actions">
                  <button class="mini-btn" data-ds-svg="${idx}">SVG</button>
                  <button class="mini-btn" data-ds-png="${idx}">PNG</button>
                </div>
              </div>
            </div>
          `).join("")}
        </div>
      `;

      container.querySelector("#dsBtnLand").onclick = () => { track = "landscape"; renderUI(); };
      container.querySelector("#dsBtnArch").onclick = () => { track = "arch"; renderUI(); };
      container.querySelector("#dsFar").onchange = e => { targetFar = parseFloat(e.target.value); renderUI(); };
      container.querySelector("#dsGrn").onchange = e => { greenRatio = parseInt(e.target.value, 10); renderUI(); };
      container.querySelector("#dsExpPdf").onclick = () => NS.exportPrintPdf(items.map(x => x.svg), `${scene.meta.name}_6步设计推导`);
      container.querySelector("#dsToBoards").onclick = () => {
        if (onSendToBoards) onSendToBoards(track === "landscape" ? ["d011", "d040", "d067", "d004", "d062", "d092"] : ["d046", "d047", "d057", "d086", "d096", "d091"]);
      };
      container.querySelectorAll("[data-ds-svg]").forEach(b => b.onclick = () => {
        const it = items[parseInt(b.dataset.dsSvg, 10)];
        NS.exportSvgFile(it.svg, `${it.code}_${scene.meta.id}.svg`);
      });
      container.querySelectorAll("[data-ds-png]").forEach(b => b.onclick = () => {
        const it = items[parseInt(b.dataset.dsPng, 10)];
        NS.exportPngFile(it.svg, `${it.code}_${scene.meta.id}.png`, 2);
      });
    }
    renderUI();
  };

  // ============================================================================
  // MODULE B: BOARDS AUTO-LAYOUT STUDIO (16 Templates + 4 Paper Sizes + 8 Styles)
  // ============================================================================
  const PAPER_FORMATS = {
    w169: { name: "16:9 汇报宽屏 (1920×1080)", w: 1920, h: 1080 },
    a1v: { name: "A1 竞赛竖版展板 (1190×1684)", w: 1190, h: 1684 },
    a1h: { name: "A1 竞赛横版展板 (1684×1190)", w: 1684, h: 1190 },
    a3h: { name: "A3 作品集横版 (1400×990)", w: 1400, h: 990 }
  };

  const BOARD_THEMES = {
    gallery: { name: "美术馆纯白", bg: "#FFFFFF", card: "#FFFFFF", ink: "#111827", muted: "#64748B", accent: "#E8413A", line: "#E2E8F0" },
    ivory: { name: "暖米画册", bg: "#FBF8F3", card: "#F4EFE6", ink: "#292524", muted: "#78716C", accent: "#C84B31", line: "#E7E0D3" },
    dark: { name: "暗夜展览", bg: "#0E1117", card: "#161B24", ink: "#F8FAFC", muted: "#94A3B8", accent: "#FF5A4E", line: "#262F3F" },
    swiss: { name: "瑞士网格", bg: "#F4F5F7", card: "#FFFFFF", ink: "#0F172A", muted: "#475569", accent: "#DC2626", line: "#1E293B" },
    blueprint: { name: "钴蓝晒图", bg: "#0F3468", card: "#154282", ink: "#F8FAFC", muted: "#93C5FD", accent: "#FBBF24", line: "#3B82F6" },
    kraft: { name: "档案牛皮纸", bg: "#EFE8DC", card: "#F7F3EB", ink: "#3A2C1C", muted: "#85725E", accent: "#B84A2E", line: "#D6C9B6" },
    mint: { name: "生态薄荷", bg: "#F2F7F4", card: "#FFFFFF", ink: "#143628", muted: "#5F7D70", accent: "#16A34A", line: "#CBE0D4" },
    peacock: { name: "孔雀蓝朱红", bg: "#FAF7F2", card: "#FFFFFF", ink: "#18222B", muted: "#64748B", accent: "#0E778B", line: "#CBD5E1" }
  };

  // 16 Layout Slot Generators normalized to [0..1] inside content box [cx, cy, cw, ch]
  const LAYOUT_TEMPLATES = [
    { id: "t01", name: "01 主图左+右四宫格", slots: [[0, 0, 0.52, 1], [0.54, 0, 0.22, 0.48], [0.78, 0, 0.22, 0.48], [0.54, 0.52, 0.22, 0.48], [0.78, 0.52, 0.22, 0.48]] },
    { id: "t02", name: "02 瑞士经典三联屏", slots: [[0, 0, 0.32, 1], [0.34, 0, 0.32, 1], [0.68, 0, 0.32, 1]] },
    { id: "t03", name: "03 上二下四均衡网", slots: [[0, 0, 0.49, 0.52], [0.51, 0, 0.49, 0.52], [0, 0.55, 0.235, 0.45], [0.255, 0.55, 0.235, 0.45], [0.51, 0.55, 0.235, 0.45], [0.765, 0.55, 0.235, 0.45]] },
    { id: "t04", name: "04 巨幅英雄图+底栏4图", slots: [[0, 0, 1, 0.62], [0, 0.65, 0.235, 0.35], [0.255, 0.65, 0.235, 0.35], [0.51, 0.65, 0.235, 0.35], [0.765, 0.65, 0.235, 0.35]] },
    { id: "t05", name: "05 竞赛6图标准矩阵 (3×2)", slots: [[0, 0, 0.32, 0.48], [0.34, 0, 0.32, 0.48], [0.68, 0, 0.32, 0.48], [0, 0.52, 0.32, 0.48], [0.34, 0.52, 0.32, 0.48], [0.68, 0.52, 0.32, 0.48]] },
    { id: "t06", name: "06 中央爆炸轴测+两侧分析", slots: [[0, 0, 0.26, 0.48], [0, 0.52, 0.26, 0.48], [0.28, 0, 0.44, 1], [0.74, 0, 0.26, 0.48], [0.74, 0.52, 0.26, 0.48]] },
    { id: "t07", name: "07 黄金分割 1+3 画廊", slots: [[0, 0, 0.618, 1], [0.64, 0, 0.36, 0.31], [0.64, 0.345, 0.36, 0.31], [0.64, 0.69, 0.36, 0.31]] },
    { id: "t08", name: "08 极简双联对照 (2-Up)", slots: [[0, 0, 0.49, 1], [0.51, 0, 0.49, 1]] },
    { id: "t09", name: "09 八图全景矩阵 (4×2)", slots: [[0, 0, 0.235, 0.48], [0.255, 0, 0.235, 0.48], [0.51, 0, 0.235, 0.48], [0.765, 0, 0.235, 0.48], [0, 0.52, 0.235, 0.48], [0.255, 0.52, 0.235, 0.48], [0.51, 0.52, 0.235, 0.48], [0.765, 0.52, 0.235, 0.48]] },
    { id: "t10", name: "10 九宫格认知图集 (3×3)", slots: [[0, 0, 0.32, 0.31], [0.34, 0, 0.32, 0.31], [0.68, 0, 0.32, 0.31], [0, 0.345, 0.32, 0.31], [0.34, 0.345, 0.32, 0.31], [0.68, 0.345, 0.32, 0.31], [0, 0.69, 0.32, 0.31], [0.34, 0.69, 0.32, 0.31], [0.68, 0.69, 0.32, 0.31]] },
    { id: "t11", name: "11 顶通栏区位+下三分析", slots: [[0, 0, 1, 0.46], [0, 0.5, 0.32, 0.5], [0.34, 0.5, 0.32, 0.5], [0.68, 0.5, 0.32, 0.5]] },
    { id: "t12", name: "12 包豪斯非对称拼贴", slots: [[0, 0, 0.38, 0.62], [0.4, 0, 0.6, 0.38], [0, 0.65, 0.38, 0.35], [0.4, 0.41, 0.29, 0.59], [0.71, 0.41, 0.29, 0.59]] },
    { id: "t13", name: "13 右主图+左六小卡", slots: [[0, 0, 0.21, 0.31], [0.23, 0, 0.21, 0.31], [0, 0.345, 0.21, 0.31], [0.23, 0.345, 0.21, 0.31], [0, 0.69, 0.21, 0.31], [0.23, 0.69, 0.21, 0.31], [0.46, 0, 0.54, 1]] },
    { id: "t14", name: "14 四象限对称展板 (2×2)", slots: [[0, 0, 0.49, 0.48], [0.51, 0, 0.49, 0.48], [0, 0.52, 0.49, 0.48], [0.51, 0.52, 0.49, 0.48]] },
    { id: "t15", name: "15 A1 竞赛竖版叙事流", slots: [[0, 0, 1, 0.34], [0, 0.365, 0.49, 0.3], [0.51, 0.365, 0.49, 0.3], [0, 0.69, 0.32, 0.31], [0.34, 0.69, 0.32, 0.31], [0.68, 0.69, 0.32, 0.31]] },
    { id: "t16", name: "16 神湾三级区位+四色+双爆炸特辑", slots: [[0, 0, 0.56, 0.52], [0.58, 0, 0.42, 0.485], [0, 0.55, 0.27, 0.45], [0.29, 0.55, 0.27, 0.45], [0.58, 0.515, 0.42, 0.485]] }
  ];

  NS.mountBoardsStudio = function (container, appState) {
    const scene = appState.scene;
    let fmtKey = "w169";
    let tplId = "t01";
    let themeKey = "gallery";
    let activeSlotIdx = 0;
    let boardTitle = `${scene.meta.name} · 场地认知与空间策略总图板`;
    let boardSub = `URBAN & LANDSCAPE SITE ANALYSIS PORTFOLIO · ${scene.meta.lat.toFixed(4)}°N, ${scene.meta.lng.toFixed(4)}°E · SITE AREA ${scene.meta.siteAreaMu} 亩`;
    const slotDiagIds = (appState.boardDiagIds && appState.boardDiagIds.length)
      ? appState.boardDiagIds.slice()
      : ["d046", "d011", "d001", "d031", "d047", "d092", "d091", "d073", "d085"];
    const customSlotImages = {};

    function composeFullBoardSvg() {
      const fmt = PAPER_FORMATS[fmtKey];
      const th = BOARD_THEMES[themeKey];
      const tpl = LAYOUT_TEMPLATES.find(t => t.id === tplId) || LAYOUT_TEMPLATES[0];
      const W = fmt.w, H = fmt.h;
      const pad = 44, headH = 112, footH = 48;
      const cx = pad, cy = pad + headH, cw = W - pad * 2, ch = H - pad * 2 - headH - footH;

      let slotsSvg = "";
      tpl.slots.forEach(([ux, uy, uw, uh], idx) => {
        const sx = cx + ux * cw, sy = cy + uy * ch, sw = uw * cw, sh = uh * ch;
        const dId = slotDiagIds[idx % slotDiagIds.length] || "d001";
        const customImg = customSlotImages[idx];
        let inner = "";
        if (customImg) {
          inner = `<image href="${customImg}" x="${sx}" y="${sy}" width="${sw}" height="${sh}" preserveAspectRatio="xMidYMid slice"/>`;
        } else {
          const cardAspect = sw / sh > 1.22 ? "wide" : "portrait";
          const rawSvg = NS.renderDiagramById(dId, scene, Object.assign({}, appState.style, { aspect: cardAspect }));
          const innerXml = rawSvg.replace(/^<svg[^>]*>/i, "").replace(/<\/svg>\s*$/i, "");
          const vw = cardAspect === "wide" ? 1600 : 1000, vh = cardAspect === "wide" ? 900 : 1200;
          const slotClip = `bslot_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          inner = `<defs><clipPath id="${slotClip}"><rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" rx="8"/></clipPath></defs>` +
                  `<g clip-path="url(#${slotClip})"><svg x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" viewBox="0 0 ${vw} ${vh}" preserveAspectRatio="xMidYMid meet">${innerXml}</svg></g>`;
        }
        const isSel = idx === activeSlotIdx;
        slotsSvg += `
          <g class="board-slot" data-slot="${idx}" style="cursor:pointer;">
            <rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" rx="8" fill="${th.card}" stroke="${isSel ? th.accent : th.line}" stroke-width="${isSel ? 3.5 : 1.3}"/>
            ${inner}
          </g>`;
      });

      const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      const titleFs = W < 1300 ? (boardTitle.length > 20 ? 25 : 29) : (boardTitle.length > 24 ? 28 : 33);
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-family:'Inter','PingFang SC','Microsoft YaHei',sans-serif;">
        <rect width="${W}" height="${H}" fill="${th.bg}"/>
        <line x1="${pad}" y1="${pad + headH - 18}" x2="${W - pad}" y2="${pad + headH - 18}" stroke="${th.line}" stroke-width="1.8"/>
        <rect x="${pad}" y="${pad + 4}" width="8" height="58" rx="3" fill="${th.accent}"/>
        <text x="${pad + 24}" y="${pad + 38}" fill="${th.ink}" font-size="${titleFs}" font-weight="900">${esc(boardTitle)}</text>
        <text x="${pad + 24}" y="${pad + 64}" fill="${th.muted}" font-size="13" font-weight="600" letter-spacing="1.4">${esc(boardSub)}</text>
        <text x="${W - pad}" y="${pad + 36}" fill="${th.accent}" font-size="22" font-weight="900" text-anchor="end">${scene.meta.siteAreaMu} 亩 · R${scene.meta.radius}M</text>
        <text x="${W - pad}" y="${pad + 60}" fill="${th.muted}" font-size="11.5" font-weight="600" text-anchor="end">TEMPLATE ${tpl.id.toUpperCase()} · ${fmt.name.split(" ")[0]}</text>
        ${slotsSvg}
        <line x1="${pad}" y1="${H - pad - footH + 14}" x2="${W - pad}" y2="${H - pad - footH + 14}" stroke="${th.line}" stroke-width="1.2"/>
        <text x="${pad}" y="${H - pad}" fill="${th.muted}" font-size="12" font-weight="600">PROJECT: ${esc(scene.meta.name)}  |  BUILDING DENSITY: ${scene.meta.bldgDensityPct}%  |  ROAD NETWORK: ${scene.meta.roadKm} KM  |  ECO RATIO: ${scene.meta.greenPct}%</text>
        <text x="${W - pad}" y="${H - pad}" fill="${th.muted}" font-size="12" font-weight="700" text-anchor="end">LANDNAP GE STUDIO · VECTOR EXHIBITION BOARD</text>
      </svg>`;
    }

    function renderBoardsUI() {
      const currentSvg = composeFullBoardSvg();
      container.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 330px;gap:16px;height:calc(100vh - 148px);">
          <div style="background:#0a0d12;border:1px solid var(--border);border-radius:12px;padding:16px;display:flex;align-items:center;justify-content:center;overflow:hidden;" id="boardPreviewBox">
            <style>#boardSvgMount svg { max-width: 100%; max-height: calc(100vh - 188px); width: auto; height: auto; display: block; box-shadow: 0 16px 48px rgba(0,0,0,0.55); border-radius: 4px; }</style>
            <div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;" id="boardSvgMount">${currentSvg}</div>
          </div>

          <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:12px;padding:15px;overflow-y:auto;">
            <div class="ctrl-group">
              <div class="ctrl-label">01 · 图幅规格与版式母版 (16 套)</div>
              <select id="bdFmt" class="preset-select" style="width:100%;margin-bottom:8px;padding:7px 10px;">
                ${Object.entries(PAPER_FORMATS).map(([k, v]) => `<option value="${k}" ${k === fmtKey ? 'selected' : ''}>${v.name}</option>`).join("")}
              </select>
              <select id="bdTpl" class="preset-select" style="width:100%;padding:7px 10px;">
                ${LAYOUT_TEMPLATES.map(t => `<option value="${t.id}" ${t.id === tplId ? 'selected' : ''}>${t.name}</option>`).join("")}
              </select>
            </div>

            <div class="ctrl-group">
              <div class="ctrl-label">02 · 展板视觉主题 (8 种)</div>
              <div class="seg-row cols-2">
                ${Object.entries(BOARD_THEMES).map(([k, v]) => `<button class="seg-btn ${k === themeKey ? 'active' : ''}" data-bth="${k}">${v.name}</button>`).join("")}
              </div>
            </div>

            <div class="ctrl-group">
              <div class="ctrl-label">03 · 当前选中格位 <span>格位 #${activeSlotIdx + 1}</span></div>
              <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;">点击左侧展板任意格位后，可切换填入百图中的任一张或上传实景效果图：</div>
              <select id="bdSlotDiag" class="preset-select" style="width:100%;padding:7px 10px;margin-bottom:8px;">
                ${NS.ALL_ITEMS.map(it => `<option value="${it.id}" ${slotDiagIds[activeSlotIdx % slotDiagIds.length] === it.id ? 'selected' : ''}>[${it.code}] ${it.name}</option>`).join("")}
              </select>
              <label class="btn btn-sm" style="width:100%;cursor:pointer;">
                🖼️ 替换此格为本地效果图 / Google Earth 照片 <input type="file" id="bdSlotImg" accept="image/*" style="display:none;"/>
              </label>
            </div>

            <div class="ctrl-group">
              <div class="ctrl-label">04 · 展板主副标题编辑</div>
              <input type="text" id="bdInpTitle" value="${boardTitle}" style="width:100%;background:var(--bg-card);color:#fff;border:1px solid var(--border);border-radius:6px;padding:6px 8px;margin-bottom:6px;font-size:12px;"/>
              <input type="text" id="bdInpSub" value="${boardSub}" style="width:100%;background:var(--bg-card);color:var(--text-muted);border:1px solid var(--border);border-radius:6px;padding:6px 8px;font-size:11px;"/>
            </div>

            <div class="ctrl-group" style="border-bottom:none;">
              <div class="ctrl-label">05 · 印刷级成果导出</div>
              <div style="display:flex;flex-direction:column;gap:7px;">
                <button class="btn btn-primary" id="bdExpSvg">✒️ 导出全分层矢量展板 (.SVG → AI/CAD)</button>
                <button class="btn" id="bdExpPng">🖼️ 导出超高清汇报大图 (.PNG 2x)</button>
                <button class="btn" id="bdExpPdf">📄 导出印刷级矢量排版 (.PDF)</button>
              </div>
            </div>
          </div>
        </div>
      `;

      container.querySelectorAll(".board-slot").forEach(g => {
        g.addEventListener("click", () => {
          activeSlotIdx = parseInt(g.dataset.slot, 10);
          renderBoardsUI();
        });
      });

      container.querySelector("#bdFmt").onchange = e => { fmtKey = e.target.value; renderBoardsUI(); };
      container.querySelector("#bdTpl").onchange = e => { tplId = e.target.value; activeSlotIdx = 0; renderBoardsUI(); };
      container.querySelectorAll("[data-bth]").forEach(b => b.onclick = () => { themeKey = b.dataset.bth; renderBoardsUI(); });
      container.querySelector("#bdSlotDiag").onchange = e => {
        delete customSlotImages[activeSlotIdx];
        slotDiagIds[activeSlotIdx] = e.target.value;
        renderBoardsUI();
      };
      container.querySelector("#bdSlotImg").onchange = e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = () => { customSlotImages[activeSlotIdx] = rd.result; renderBoardsUI(); };
        rd.readAsDataURL(f);
      };
      container.querySelector("#bdInpTitle").onchange = e => { boardTitle = e.target.value; renderBoardsUI(); };
      container.querySelector("#bdInpSub").onchange = e => { boardSub = e.target.value; renderBoardsUI(); };

      container.querySelector("#bdExpSvg").onclick = () => NS.exportSvgFile(composeFullBoardSvg(), `${scene.meta.id}_board_${tplId}.svg`);
      container.querySelector("#bdExpPng").onclick = () => NS.exportPngFile(composeFullBoardSvg(), `${scene.meta.id}_board_${tplId}.png`, 2);
      container.querySelector("#bdExpPdf").onclick = () => NS.exportPrintPdf([composeFullBoardSvg()], boardTitle);
    }

    renderBoardsUI();
  };
})(window.LandNap);
