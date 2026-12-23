window.LandNap = window.LandNap || {};

(function (NS) {
  const appState = {
    activeModule: "diagrams", // diagrams | mapeditor | three | deeplab | designsets | boards
    drawerTab: "catalog",     // catalog | palettes | layout
    selectedIds: new Set(NS.PRESET_BUNDLES.starter8.ids),
    perCardPalette: {},
    searchDiagQuery: "",
    openCats: new Set(["movement", "builtform", "landuse", "amenities", "sunclimate", "axon3d"]),
    siteKey: "shenwan",
    bleachAmount: 0.52,
    scene: null,
    boardDiagIds: null,
    style: {
      paletteId: "peacock_amber",
      aspect: "portrait",     // portrait | wide
      crop: "circle",         // circle | square | rounded | boundary
      mapMode: "vector",      // vector | ge_hybrid | dark
      frame: "none",          // none | thin | double | titleblock
      font: "sans",           // sans | swiss | serif | mono
      grain: false,
      showLabels: true,
      showSiteMarker: true,
      showCropBorder: true,
      satOpacity: 0.88
    }
  };

  const svgCache = new Map();

  function setStatus(msg) {
    const el = document.getElementById("statusText");
    if (el) el.textContent = msg;
  }

  function updateKpiToolbar() {
    const sc = appState.scene;
    if (!sc) return;
    const el = document.getElementById("kpiBar");
    if (!el) return;
    el.innerHTML = `
      <div class="kpi-chip"><strong>${sc.meta.name.split("·")[0]}</strong><span>当前研究场地</span></div>
      <div class="kpi-chip"><strong>${sc.meta.siteAreaMu} 亩</strong><span>红线净用地 (${sc.meta.siteAreaM2} m²)</span></div>
      <div class="kpi-chip"><strong>${sc.meta.bldgCount} 栋 / ${sc.meta.bldgDensityPct}%</strong><span>建筑存量与密度</span></div>
      <div class="kpi-chip"><strong>${sc.meta.roadKm} km</strong><span>路网总里程</span></div>
      <div class="kpi-chip"><strong>${sc.meta.greenPct}%</strong><span>蓝绿生态率</span></div>
      <div class="kpi-chip"><strong style="color:var(--accent);">${appState.selectedIds.size} / 100 张</strong><span>当前激活图解</span></div>
    `;
  }

  function renderDrawer() {
    const body = document.getElementById("drawerBody");
    if (!body) return;

    document.querySelectorAll(".drawer-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.dtab === appState.drawerTab);
    });

    if (appState.drawerTab === "catalog") {
      const q = appState.searchDiagQuery.trim().toLowerCase();
      body.innerHTML = `
        <div class="ctrl-group">
          <div class="ctrl-label">一键套图方案 <span>100 DIAGRAMS</span></div>
          <div class="seg-row cols-2" style="margin-bottom:8px;">
            <button class="seg-btn" data-bundle="starter8">⭐ 精选 8 图</button>
            <button class="seg-btn" data-bundle="free5">经典基础 5 图</button>
            <button class="seg-btn" data-bundle="landscape18">景观深度 18 图</button>
            <button class="seg-btn" data-bundle="all100">🔥 全量百图 (100)</button>
          </div>
          <input type="text" id="diagFilterInput" placeholder="搜索图解编号或名称 (如 爆炸 / 日照 / 区位 / 46)..." value="${appState.searchDiagQuery}"
            style="width:100%;background:var(--bg-card);border:1px solid var(--border);border-radius:7px;padding:7px 10px;color:#fff;font-size:12px;outline:none;"/>
        </div>

        <div id="catAccordionWrap">
          ${NS.CATEGORIES.map(cat => {
            const filtered = cat.items.filter(it => !q || it.name.toLowerCase().includes(q) || it.en.toLowerCase().includes(q) || it.code.includes(q) || it.id.includes(q));
            if (q && filtered.length === 0) return "";
            const isOpen = q ? true : appState.openCats.has(cat.id);
            const selInCat = cat.items.filter(it => appState.selectedIds.has(it.id)).length;
            return `
              <div class="cat-block">
                <div class="cat-head" data-cat-toggle="${cat.id}">
                  <span>${isOpen ? "▾" : "▸"} ${cat.name}</span>
                  <span style="font-family:var(--font-mono);font-size:10.5px;color:${selInCat > 0 ? 'var(--accent)' : 'var(--text-dim)'};">${selInCat}/${cat.count}</span>
                </div>
                ${isOpen ? `
                  <div class="cat-list">
                    ${filtered.map(it => `
                      <label class="diag-check">
                        <input type="checkbox" data-diag-chk="${it.id}" ${appState.selectedIds.has(it.id) ? "checked" : ""}/>
                        <span class="code">${it.code}</span>
                        <span style="flex:1;color:${appState.selectedIds.has(it.id) ? '#fff' : 'inherit'};font-weight:${appState.selectedIds.has(it.id) ? '600' : '400'};">${it.name}</span>
                        <span style="font-size:9.5px;padding:1px 5px;border-radius:4px;background:${it.dim === '3D' ? 'rgba(14,119,139,0.28)' : 'rgba(255,255,255,0.06)'};color:${it.dim === '3D' ? '#38bdf8' : 'var(--text-dim)'};">${it.dim}</span>
                      </label>
                    `).join("")}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `;

      body.querySelectorAll("[data-bundle]").forEach(btn => {
        btn.onclick = () => {
          const b = NS.PRESET_BUNDLES[btn.dataset.bundle];
          if (b) {
            appState.selectedIds = new Set(b.ids);
            appState.activeModule = "diagrams";
            syncNavButtons();
            renderDrawer();
            renderStage();
          }
        };
      });

      const inp = body.querySelector("#diagFilterInput");
      if (inp) {
        inp.oninput = e => {
          appState.searchDiagQuery = e.target.value;
          renderDrawer();
          const inp2 = document.getElementById("diagFilterInput");
          if (inp2) { inp2.focus(); inp2.setSelectionRange(inp2.value.length, inp2.value.length); }
        };
      }

      body.querySelectorAll("[data-cat-toggle]").forEach(hd => {
        hd.onclick = () => {
          const cid = hd.dataset.catToggle;
          if (appState.openCats.has(cid)) appState.openCats.delete(cid); else appState.openCats.add(cid);
          renderDrawer();
        };
      });

      body.querySelectorAll("[data-diag-chk]").forEach(chk => {
        chk.onchange = () => {
          const id = chk.dataset.diagChk;
          if (chk.checked) appState.selectedIds.add(id); else appState.selectedIds.delete(id);
          if (appState.activeModule !== "diagrams") { appState.activeModule = "diagrams"; syncNavButtons(); }
          renderDrawer();
          renderStage();
        };
      });

    } else if (appState.drawerTab === "palettes") {
      const groups = [];
      NS.PALETTES.forEach(p => { if (!groups.includes(p.group)) groups.push(p.group); });
      body.innerHTML = groups.map(grp => `
        <div class="ctrl-group">
          <div class="ctrl-label">${grp} <span>${NS.PALETTES.filter(p => p.group === grp).length} 套</span></div>
          <div class="palette-grid">
            ${NS.PALETTES.filter(p => p.group === grp).map(p => `
              <div class="pal-card ${appState.style.paletteId === p.id ? 'active' : ''}" data-pal="${p.id}">
                <div class="pal-name"><span>${p.name}</span></div>
                <div class="pal-swatches">
                  <span style="background:${p.bg}"></span>
                  <span style="background:${p.bldg}"></span>
                  <span style="background:${p.road1}"></span>
                  <span style="background:${p.water}"></span>
                  <span style="background:${p.park}"></span>
                  <span style="background:${p.accent}"></span>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      `).join("");

      body.querySelectorAll("[data-pal]").forEach(card => {
        card.onclick = () => {
          appState.style.paletteId = card.dataset.pal;
          appState.perCardPalette = {};
          svgCache.clear();
          renderDrawer();
          renderStage();
        };
      });

    } else if (appState.drawerTab === "layout") {
      const st = appState.style;
      body.innerHTML = `
        <div class="ctrl-group">
          <div class="ctrl-label">画幅比例 (Aspect Ratio)</div>
          <div class="seg-row cols-2">
            <button class="seg-btn ${st.aspect === 'portrait' ? 'active' : ''}" data-set-aspect="portrait">竖版标准卡 (5:6)</button>
            <button class="seg-btn ${st.aspect === 'wide' ? 'active' : ''}" data-set-aspect="wide">16:9 文本宽屏</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label">底图视觉模式 (Google Earth 融合)</div>
          <div class="seg-row cols-3">
            <button class="seg-btn ${st.mapMode === 'vector' ? 'active' : ''}" data-set-mode="vector">纯净矢量</button>
            <button class="seg-btn ${st.mapMode === 'ge_hybrid' ? 'active' : ''}" data-set-mode="ge_hybrid">GE白化叠底</button>
            <button class="seg-btn ${st.mapMode === 'dark' ? 'active' : ''}" data-set-mode="dark">暗夜模式</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label">地图裁切形态 (Crop Shape)</div>
          <div class="seg-row">
            <button class="seg-btn ${st.crop === 'circle' ? 'active' : ''}" data-set-crop="circle">正圆</button>
            <button class="seg-btn ${st.crop === 'square' ? 'active' : ''}" data-set-crop="square">矩形</button>
            <button class="seg-btn ${st.crop === 'rounded' ? 'active' : ''}" data-set-crop="rounded">圆角</button>
            <button class="seg-btn ${st.crop === 'boundary' ? 'active' : ''}" data-set-crop="boundary">红线随形</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label">制图边框与图签 (Sheet Frame)</div>
          <div class="seg-row">
            <button class="seg-btn ${st.frame === 'none' ? 'active' : ''}" data-set-frame="none">极简无框</button>
            <button class="seg-btn ${st.frame === 'thin' ? 'active' : ''}" data-set-frame="thin">单细线</button>
            <button class="seg-btn ${st.frame === 'double' ? 'active' : ''}" data-set-frame="double">古典双线</button>
            <button class="seg-btn ${st.frame === 'titleblock' ? 'active' : ''}" data-set-frame="titleblock">工程图签</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label">排版字体族 (Typography)</div>
          <div class="seg-row">
            <button class="seg-btn ${st.font === 'sans' ? 'active' : ''}" data-set-font="sans">现代黑体</button>
            <button class="seg-btn ${st.font === 'swiss' ? 'active' : ''}" data-set-font="swiss">瑞士国际</button>
            <button class="seg-btn ${st.font === 'serif' ? 'active' : ''}" data-set-font="serif">人文宋体</button>
            <button class="seg-btn ${st.font === 'mono' ? 'active' : ''}" data-set-font="mono">工程等宽</button>
          </div>
        </div>

        <div class="ctrl-group">
          <div class="ctrl-label">制图细节开关</div>
          <div style="display:flex;flex-direction:column;gap:8px;font-size:12px;">
            <label><input type="checkbox" id="chkLabels" ${st.showLabels ? 'checked' : ''}/> 显示顶部指标条与底部比例尺图例</label>
            <label><input type="checkbox" id="chkMarker" ${st.showSiteMarker ? 'checked' : ''}/> 显示圆滑红线边界与十字靶心</label>
            <label><input type="checkbox" id="chkGrain" ${st.grain ? 'checked' : ''}/> 叠加艺术微喷纸张肌理噪点</label>
          </div>
        </div>

        <div class="ctrl-group" style="border-bottom:none;">
          <div class="ctrl-label">样式模板存取 (.JSON)</div>
          <div class="seg-row cols-2">
            <button class="btn btn-sm" id="btnSaveStyle">💾 保存当前样式</button>
            <label class="btn btn-sm" style="cursor:pointer;">📂 载入样式 <input type="file" id="inpLoadStyle" accept=".json" style="display:none;"/></label>
          </div>
        </div>
      `;

      const bindSeg = (attr, key) => {
        body.querySelectorAll(`[${attr}]`).forEach(b => b.onclick = () => {
          appState.style[key] = b.getAttribute(attr);
          svgCache.clear(); renderDrawer(); renderStage();
        });
      };
      bindSeg("data-set-aspect", "aspect");
      bindSeg("data-set-mode", "mapMode");
      bindSeg("data-set-crop", "crop");
      bindSeg("data-set-frame", "frame");
      bindSeg("data-set-font", "font");

      body.querySelector("#chkLabels").onchange = e => { st.showLabels = e.target.checked; svgCache.clear(); renderStage(); };
      body.querySelector("#chkMarker").onchange = e => { st.showSiteMarker = e.target.checked; svgCache.clear(); renderStage(); };
      body.querySelector("#chkGrain").onchange = e => { st.grain = e.target.checked; svgCache.clear(); renderStage(); };

      body.querySelector("#btnSaveStyle").onclick = () => {
        const blob = new Blob([JSON.stringify(appState.style, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = "landnap_style_preset.json"; a.click();
      };
      body.querySelector("#inpLoadStyle").onchange = e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => {
          try { Object.assign(appState.style, JSON.parse(String(r.result))); svgCache.clear(); renderDrawer(); renderStage(); } catch {}
        };
        r.readAsText(f);
      };
    }
  }

  function getCardSvg(diagId) {
    const cardPal = appState.perCardPalette[diagId] || appState.style.paletteId;
    const key = `${diagId}|${cardPal}|${JSON.stringify(appState.style)}|${appState.scene.meta.siteAreaM2}|${appState.scene.buildings.length}`;
    if (svgCache.has(key)) return svgCache.get(key);
    const st = Object.assign({}, appState.style, { paletteId: cardPal });
    const svg = NS.renderDiagramById(diagId, appState.scene, st);
    svgCache.set(key, svg);
    return svg;
  }

  function openModalForDiag(diagId) {
    const item = NS.ALL_ITEMS.find(x => x.id === diagId);
    if (!item) return;
    const svg = getCardSvg(diagId);
    const modal = document.getElementById("svgModal");
    document.getElementById("modalTitle").textContent = `[${item.code}] ${item.name} · ${item.en}`;
    document.getElementById("modalBody").innerHTML = svg;
    document.getElementById("modalDlSvg").onclick = () => NS.exportSvgFile(svg, `${item.code}_${item.id}_${appState.scene.meta.id}.svg`);
    document.getElementById("modalDlPng").onclick = () => NS.exportPngFile(svg, `${item.code}_${item.id}_${appState.scene.meta.id}.png`, 3);
    modal.classList.add("open");
  }

  function renderStage() {
    const stage = document.getElementById("stageContent");
    if (!stage || !appState.scene) return;
    updateKpiToolbar();

    if (appState.activeModule === "mapeditor") {
      NS.mountMapEditor(stage, appState, () => {
        svgCache.clear();
        appState.activeModule = "diagrams";
        syncNavButtons();
        renderStage();
        setStatus("已将自定义 Google Earth 底图、圆角红线与补绘建筑同步刷新至全量 100 张分析图！");
      });
      return;
    }

    if (appState.activeModule === "three") {
      NS.mountThreeBuilder(stage, appState);
      return;
    }

    if (appState.activeModule === "deeplab") {
      NS.mountDeepLab(stage, appState);
      return;
    }

    if (appState.activeModule === "designsets") {
      NS.mountDesignSets(stage, appState, (ids) => {
        appState.boardDiagIds = ids;
        appState.activeModule = "boards";
        syncNavButtons();
        renderStage();
      });
      return;
    }

    if (appState.activeModule === "boards") {
      NS.mountBoardsStudio(stage, appState);
      return;
    }

    // Default: 100-Diagram Gallery Cards Grid (Incremental batch rendering when 100 cards selected so UI stays 60fps!)
    const orderedSelected = NS.ALL_ITEMS.filter(it => appState.selectedIds.has(it.id));
    if (orderedSelected.length === 0) {
      stage.innerHTML = `<div style="height:60vh;display:grid;place-items:center;color:var(--text-muted);text-align:center;">
        <div><p style="font-size:16px;font-weight:700;color:#fff;margin-bottom:8px;">尚未勾选分析图纸</p>
        <p>请在左侧【百图目录】勾选需要的分析图，或点击一键套图按钮。</p></div></div>`;
      return;
    }

    stage.innerHTML = `<div class="cards-grid ${appState.style.aspect === 'wide' ? 'wide-16x9' : ''}" id="diagCardsGrid"></div>`;
    const grid = stage.querySelector("#diagCardsGrid");

    let cursor = 0;
    const chunkSize = 16;
    function renderChunk() {
      if (!grid.isConnected) return;
      const slice = orderedSelected.slice(cursor, cursor + chunkSize);
      let html = "";
      for (const it of slice) {
        const svg = getCardSvg(it.id);
        html += `
          <div class="sheet-card" data-card-id="${it.id}">
            <div class="sheet-svg-wrap" data-zoom-id="${it.id}" title="点击放大检视全分层矢量细节">${svg}</div>
            <div class="sheet-card-foot">
              <div>
                <div class="sheet-card-title">[${it.code}] ${it.name}</div>
                <div class="sheet-card-sub">${it.en} · ${it.dim}</div>
              </div>
              <div class="card-actions">
                <button class="mini-btn" data-cycle-pal="${it.id}" title="单独切换此卡配色">🎨 换色</button>
                <button class="mini-btn" data-dl-svg="${it.id}" title="下载分层可编辑矢量 SVG">SVG</button>
                <button class="mini-btn" data-dl-png="${it.id}" title="下载超清 PNG">PNG</button>
              </div>
            </div>
          </div>
        `;
      }
      grid.insertAdjacentHTML("beforeend", html);
      cursor += slice.length;
      if (cursor < orderedSelected.length) {
        setStatus(`正在渲染全量百图矢量画板 (${cursor}/${orderedSelected.length})...`);
        requestAnimationFrame(renderChunk);
      } else {
        setStatus(`就绪 · 已完成 ${orderedSelected.length} 张可编辑矢量分析图渲染（支持 AI / Rhino / SketchUp / AutoCAD 全链路导出）`);
      }
    }
    renderChunk();

    // Event delegation on grid
    grid.onclick = e => {
      const z = e.target.closest("[data-zoom-id]");
      if (z) { openModalForDiag(z.dataset.zoomId); return; }

      const cp = e.target.closest("[data-cycle-pal]");
      if (cp) {
        const id = cp.dataset.cyclePal;
        const curr = appState.perCardPalette[id] || appState.style.paletteId;
        const idx = NS.PALETTES.findIndex(p => p.id === curr);
        const next = NS.PALETTES[(idx + 1) % NS.PALETTES.length].id;
        appState.perCardPalette[id] = next;
        const card = grid.querySelector(`[data-card-id="${id}"] .sheet-svg-wrap`);
        if (card) card.innerHTML = getCardSvg(id);
        return;
      }

      const dSvg = e.target.closest("[data-dl-svg]");
      if (dSvg) {
        const id = dSvg.dataset.dlSvg;
        const it = NS.ALL_ITEMS.find(x => x.id === id);
        NS.exportSvgFile(getCardSvg(id), `${it.code}_${id}_${appState.scene.meta.id}.svg`);
        return;
      }

      const dPng = e.target.closest("[data-dl-png]");
      if (dPng) {
        const id = dPng.dataset.dlPng;
        const it = NS.ALL_ITEMS.find(x => x.id === id);
        NS.exportPngFile(getCardSvg(id), `${it.code}_${id}_${appState.scene.meta.id}.png`, 2);
      }
    };
  }

  function syncNavButtons() {
    document.querySelectorAll("[data-nav-mod]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.navMod === appState.activeModule);
    });
    const shell = document.querySelector(".studio-shell");
    if (shell) {
      const fullStage = appState.activeModule === "mapeditor" || appState.activeModule === "three" || appState.activeModule === "deeplab" || appState.activeModule === "boards";
      shell.classList.toggle("drawer-collapsed", fullStage);
    }
  }

  async function switchSiteConfig(cfg) {
    try {
      setStatus("正在拉取实时地图数据与卫星高程气象...");
      appState.scene = await NS.loadSiteScene(cfg, setStatus);
      svgCache.clear();
      renderDrawer();
      renderStage();
      setStatus(`已加载场地：${appState.scene.meta.name} · 红线 ${appState.scene.meta.siteAreaMu} 亩`);
    } catch (err) {
      console.error(err);
      setStatus("加载场地时发生异常：" + err.message);
    }
  }

  function initApp() {
    // Left Nav Rail
    document.querySelectorAll("[data-nav-mod]").forEach(btn => {
      btn.addEventListener("click", () => {
        appState.activeModule = btn.dataset.navMod;
        syncNavButtons();
        renderStage();
      });
    });

    // Drawer Tabs
    document.querySelectorAll(".drawer-tab").forEach(tab => {
      tab.addEventListener("click", () => {
        appState.drawerTab = tab.dataset.dtab;
        renderDrawer();
      });
    });

    // Preset Selector
    const presetSel = document.getElementById("presetSiteSelect");
    presetSel.addEventListener("change", () => {
      const p = NS.PRESET_SITES[presetSel.value];
      if (p) {
        appState.siteKey = p.id;
        document.getElementById("radiusSelect").value = String(p.radius);
        switchSiteConfig(Object.assign({}, p, { bleach: appState.bleachAmount }));
      }
    });

    // Radius Selector
    const radSel = document.getElementById("radiusSelect");
    radSel.addEventListener("change", () => {
      if (!appState.scene) return;
      const base = NS.PRESET_SITES[appState.siteKey] || {
        id: "custom", name: appState.scene.meta.name, city: appState.scene.meta.city,
        lat: appState.scene.meta.lat, lng: appState.scene.meta.lng
      };
      switchSiteConfig(Object.assign({}, base, { radius: parseInt(radSel.value, 10), bleach: appState.bleachAmount }));
    });

    // Global Search Bar
    const doSearch = async () => {
      const q = document.getElementById("globalAddressInput").value.trim();
      if (!q) return;
      try {
        setStatus(`正在检索全球坐标/地标：${q}...`);
        const geo = await NS.geocodeAddress(q);
        appState.siteKey = "custom";
        geo.radius = parseInt(radSel.value, 10) || 600;
        await switchSiteConfig(geo);
      } catch (err) {
        alert(err.message);
        setStatus("地址搜索未命中");
      }
    };
    document.getElementById("btnSearchGo").addEventListener("click", doSearch);
    document.getElementById("globalAddressInput").addEventListener("keydown", e => { if (e.key === "Enter") doSearch(); });

    // Top Batch Export Actions
    document.getElementById("btnBatchPdf").addEventListener("click", () => {
      const svgs = NS.ALL_ITEMS.filter(it => appState.selectedIds.has(it.id)).map(it => getCardSvg(it.id));
      if (!svgs.length) return;
      NS.exportPrintPdf(svgs, `${appState.scene.meta.name}_分析图集`);
    });

    document.getElementById("btnBatchDxf").addEventListener("click", () => {
      if (appState.scene) NS.exportLaserDxf(appState.scene, `${appState.scene.meta.id}_lasercut_cad.dxf`);
    });

    document.getElementById("btnOpenBoardsQuick").addEventListener("click", () => {
      appState.boardDiagIds = Array.from(appState.selectedIds);
      appState.activeModule = "boards";
      syncNavButtons();
      renderStage();
    });

    // Modal close
    document.getElementById("modalCloseBtn").addEventListener("click", () => document.getElementById("svgModal").classList.remove("open"));
    document.getElementById("svgModal").addEventListener("click", e => {
      if (e.target.id === "svgModal") e.target.classList.remove("open");
    });

    // Initial Boot -> Load Default Shenwan 108-Mu Site!
    renderDrawer();
    switchSiteConfig(Object.assign({}, NS.PRESET_SITES.shenwan, { bleach: appState.bleachAmount }));
  }

  window.addEventListener("DOMContentLoaded", initApp);
})(window.LandNap);
