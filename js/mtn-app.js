window.LandNap = window.LandNap || {};

(function (NS) {
  const state = {
    activeSection: "analysis", // analysis | deeplab
    viewMode: "grid",       // map | grid | list
    site: Object.assign({}, NS.BENCHMARK_CITIES[0]), // Default neutral Paris Pont au Change for exact 1:1 visual comparison with MapToNap!
    scene: null,
    // User-chosen analyses on workspace (freely add/remove ANY 2D analyses via "+ 画新的分析" — NO forced 4-card concept!)
    activeIds: ["roads", "landuse", "green_water", "fabric"],
    cardPalettes: {},       // per-card selected palette id
    globalStyle: {
      crop: "circle",       // circle | square | rounded
      baseMode: "vector",   // vector | google_sat | google_terrain
      showSitePin: true
    },
    mapTileType: "m",       // m (Google Maps) | s (Google Satellite) | p (Google Terrain)
    pickerState: null       // preserves { lat, lng, rad, zoom } across map tile switches!
  };

  const svgMemo = new Map();

  function setStatus(txt, loading = false) {
    const el = document.getElementById("mtnStatusText");
    if (el) el.textContent = txt;
    const bar = document.getElementById("mtnLoadingBar");
    if (bar) bar.classList.toggle("active", loading);
  }

  function getCardSvg(diagId) {
    const item = NS.CATALOG_2D.find(x => x.id === diagId) || NS.CATALOG_2D[0];
    const palId = state.cardPalettes[diagId] || item.defaultPal;
    const key = `${diagId}|${palId}|${state.globalStyle.crop}|${state.globalStyle.baseMode}|${state.scene.meta.lat}|${state.scene.meta.lng}|${state.scene.meta.radius}`;
    if (svgMemo.has(key)) return svgMemo.get(key);
    const svg = NS.render2DDiagram(diagId, state.scene, palId, state.globalStyle);
    svgMemo.set(key, svg);
    return svg;
  }

  function updateHeader() {
    const cityShort = state.site.name.split("·")[0].trim();
    const isLab = state.activeSection === "deeplab";
    const isBoards = state.activeSection === "boards";
    const isGis = state.activeSection === "gis";
    const stageEl = document.querySelector(".mtn-stage");
    const stageHead = document.querySelector(".stage-head");
    if (stageEl) stageEl.classList.toggle("boards-mode", isBoards);
    if (stageHead) stageHead.style.display = isBoards ? "none" : "";

    const h1 = document.querySelector(".stage-h1");
    if (h1) h1.textContent = isBoards ? "自由画册展板" : (isGis ? "GIS 空间分析与地形" : (isLab ? "深度空间分析" : "你的分析图"));
    document.getElementById("hdrCountCity").textContent = isGis
      ? `DEM 地形 / 坡度坡向 / 缓冲 / 核密度 / SHP·DXF · ${cityShort}`
      : (isLab ? `8 项实时交互 2D 空间研究 · ${cityShort}` : `${state.activeIds.length} 张 2D 分析图 · ${cityShort}`);
    document.getElementById("hdrLocName").textContent = state.site.name;
    document.getElementById("hdrLocRad").textContent = `· ${state.site.radius} m`;

    const actionBar = document.querySelector(".action-bar");
    if (actionBar) actionBar.style.display = (isLab || isBoards || isGis) ? "none" : "flex";
    const crumb = document.getElementById("topSectionName");
    if (crumb) crumb.textContent = isBoards ? "Boards 展板" : (isGis ? "GIS 空间" : (isLab ? "深度分析" : "场地分析"));

    document.querySelectorAll("[data-section]").forEach(b => b.classList.toggle("active", b.dataset.section === state.activeSection));

    const baseLbl = { vector: "底图：纯净矢量", google_street: "底图：中文详图 (商铺/医院)", google_sat: "底图：Google 卫星 (0偏移)", google_terrain: "底图：Google 地形" }[state.globalStyle.baseMode];
    const btnBase = document.getElementById("btnCycleGoogleBase");
    if (btnBase) btnBase.textContent = "🌍 " + baseLbl;

    document.querySelectorAll("[data-view]").forEach(b => b.classList.toggle("active", b.dataset.view === state.viewMode));
    document.querySelectorAll("[data-crop]").forEach(b => b.classList.toggle("active", b.dataset.crop === state.globalStyle.crop));
    if (state.scene) {
      const modeTag = isBoards ? "BOARDS SEMANTIC STUDIO" : (isGis ? "GIS TERRAIN & SPATIAL TOOLBOX" : (isLab ? "8 DEEP LAB STUDIES READY" : `${state.activeIds.length} ANALYSES READY`));
      setStatus(`${modeTag} · ${state.scene.metrics.bldgCount} 栋建筑 · ${state.scene.metrics.roadKm.total} km 路网 · ${state.scene.source}`, false);
    }
  }

  function renderWorkspace() {
    const host = document.getElementById("workspaceHost");
    if (!host || !state.scene) return;
    if (state.activeSection === "boards") {
      host.style.height = "100%";
      updateHeader();
      if (typeof NS.mountMtnBoards === "function") {
        NS.mountMtnBoards(host, state.scene, {
          getActiveDiagramList: () => state.activeIds.map(id => {
            const it = NS.CATALOG_2D.find(x => x.id === id);
            return it ? { id, name: it.name, svg: getCardSvg(id) } : null;
          }).filter(Boolean)
        });
      }
      return;
    }
    host.style.height = "";
    updateHeader();

    if (state.activeSection === "gis") {
      if (typeof NS.mountMtnGisStudio === "function") {
        NS.mountMtnGisStudio(host, state.scene, state.globalStyle);
      }
      return;
    }

    if (state.activeSection === "deeplab") {
      NS.mountMtnDeepLab(host, state.scene, state.globalStyle);
      return;
    }

    if (state.viewMode === "map") {
      mountInteractiveGoogleMapPicker(host);
      return;
    }

    if (state.activeIds.length === 0) {
      host.innerHTML = `<div style="padding:80px 20px;text-align:center;color:var(--text-2);">
        <p style="font-size:16px;font-weight:700;color:#fff;margin-bottom:10px;">工作区暂无分析图</p>
        <p style="margin-bottom:18px;">点击上方红色的【+ 画新的分析】按钮，自由选择任意 2D 场地分析图解。</p>
        <button class="pill-btn red" onclick="document.getElementById('btnOpenPicker').click()">+ 画新的分析</button>
      </div>`;
      return;
    }

    host.innerHTML = `<div class="mtn-grid ${state.viewMode === 'list' ? 'list-mode' : ''}" id="mtnCardsGrid"></div>`;
    const grid = document.getElementById("mtnCardsGrid");

    state.activeIds.forEach((diagId, idx) => {
      const item = NS.CATALOG_2D.find(x => x.id === diagId);
      if (!item) return;
      const palList = NS.getGroupPalettes(item.palGroup);
      const currPalId = state.cardPalettes[diagId] || item.defaultPal;
      const svg = getCardSvg(diagId);

      const card = document.createElement("div");
      card.className = "mtn-card";
      card.style.animationDelay = `${idx * 45}ms`;
      card.innerHTML = `
        <div class="mtn-card-svg" data-zoom="${diagId}" title="点击全屏检视高清矢量细节">${svg}</div>
        <div class="mtn-card-foot">
          <div class="mtn-card-row">
            <div class="mtn-card-name">${item.name}</div>
            <div class="mtn-card-tools">
              <button class="icon-chip" data-send-board="${diagId}" title="放入 Boards 展板等候区">+展板</button>
              <button class="icon-chip" data-zoom="${diagId}" title="全屏检视">⤢</button>
              <button class="icon-chip" data-dl-svg="${diagId}" title="下载分层 SVG">SVG</button>
              <button class="icon-chip" data-dl-png="${diagId}" title="下载 3x 高清 PNG">PNG</button>
              <button class="icon-chip" data-remove="${diagId}" title="从工作区移除">✕</button>
            </div>
          </div>
          <div class="pal-dots-row">
            ${palList.map(p => `
              <button class="pal-dot ${p.id === currPalId ? 'active' : ''}"
                data-pick-pal="${diagId}|${p.id}"
                title="${p.name}"
                style="background:linear-gradient(135deg, ${p.swatch[0]} 50%, ${p.swatch[1]} 50%);"></button>
            `).join("")}
          </div>
        </div>
      `;
      grid.appendChild(card);
    });

    // Event delegation with smooth palette crossfade transition!
    grid.onclick = e => {
      const dot = e.target.closest("[data-pick-pal]");
      if (dot) {
        const [diagId, palId] = dot.dataset.pickPal.split("|");
        state.cardPalettes[diagId] = palId;
        const card = dot.closest(".mtn-card");
        const svgWrap = card.querySelector(".mtn-card-svg");
        card.querySelectorAll(".pal-dot").forEach(d => d.classList.toggle("active", d === dot));
        svgWrap.classList.add("fading");
        requestAnimationFrame(() => {
          svgWrap.innerHTML = getCardSvg(diagId);
          setTimeout(() => svgWrap.classList.remove("fading"), 40);
        });
        return;
      }

      const rm = e.target.closest("[data-remove]");
      if (rm) {
        state.activeIds = state.activeIds.filter(x => x !== rm.dataset.remove);
        renderWorkspace();
        return;
      }

      const sb = e.target.closest("[data-send-board]");
      if (sb) {
        const id = sb.dataset.sendBoard;
        const it = NS.CATALOG_2D.find(x => x.id === id);
        if (it && typeof NS.sendToBoardsTray === "function") {
          NS.sendToBoardsTray({
            key: `2d:${id}:${state.site.name}`,
            title: it.name,
            sourceTag: "场地分析",
            role: "analysis",
            svgString: getCardSvg(id)
          });
        }
        return;
      }

      const dSvg = e.target.closest("[data-dl-svg]");
      if (dSvg) {
        const id = dSvg.dataset.dlSvg;
        NS.exportSvgFile(getCardSvg(id), `${state.site.name.split("·")[0].trim()}_${id}.svg`);
        return;
      }

      const dPng = e.target.closest("[data-dl-png]");
      if (dPng) {
        const id = dPng.dataset.dlPng;
        NS.exportPngFile(getCardSvg(id), `${state.site.name.split("·")[0].trim()}_${id}.png`, 3);
        return;
      }

      const zm = e.target.closest("[data-zoom]");
      if (zm) openLightbox(zm.dataset.zoom);
    };
  }

  // === INTERACTIVE GOOGLE ECOSYSTEM LIVE SITE PICKER MAP ===
  function mountInteractiveGoogleMapPicker(host) {
    if (!state.pickerState) {
      state.pickerState = { lat: state.site.lat, lng: state.site.lng, rad: state.site.radius, zoom: 15 };
    }
    if (host._pickerAbort) host._pickerAbort.abort();
    const ac = new AbortController();
    host._pickerAbort = ac;

    const ps = state.pickerState;
    const tileCache = new Map();

    host.innerHTML = `
      <div class="map-picker-box" id="googleMapBox">
        <canvas class="map-picker-canvas" id="googleMapCanvas"></canvas>
        <div class="map-picker-hud">
          <div class="map-hud-group">
            <button class="mtn-pill-ghost ${state.mapTileType === 'm' ? 'active' : ''}" data-gtile="m" style="${state.mapTileType === 'm' ? 'background:#fff;color:#0e1015;' : ''}">Google 街道</button>
            <button class="mtn-pill-ghost ${state.mapTileType === 's' ? 'active' : ''}" data-gtile="s" style="${state.mapTileType === 's' ? 'background:#fff;color:#0e1015;' : ''}">Google 卫星</button>
            <button class="mtn-pill-ghost ${state.mapTileType === 'p' ? 'active' : ''}" data-gtile="p" style="${state.mapTileType === 'p' ? 'background:#fff;color:#0e1015;' : ''}">Google 地形</button>
          </div>
          <div class="map-hud-group">
            <span style="font-size:12px;color:var(--text-2);">研究半径</span>
            <input type="range" id="mapRadSlider" min="300" max="1000" step="50" value="${ps.rad}" style="width:110px;accent-color:var(--red);"/>
            <span id="mapRadVal" style="font-family:var(--font-mono);color:#fff;width:48px;">${ps.rad} m</span>
            <button class="pill-btn red" id="btnApplyMapPick" style="height:30px;padding:0 14px;font-size:12px;">以此选址生成 2D 分析</button>
          </div>
        </div>
        <div style="position:absolute;bottom:14px;left:16px;background:rgba(12,14,18,0.85);padding:6px 12px;border-radius:10px;font-size:11.5px;color:var(--text-2);font-family:var(--font-mono);">
          拖拽平移地图 · 滚轮缩放 · 当前中心：<strong style="color:#fff;" id="mapCoordTxt">${ps.lat.toFixed(5)}°N, ${ps.lng.toFixed(5)}°E</strong>
        </div>
      </div>
    `;

    const box = host.querySelector("#googleMapBox");
    const cvs = host.querySelector("#googleMapCanvas");
    const ctx = cvs.getContext("2d");

    const lng2t = (lng, z) => ((lng + 180) / 360) * Math.pow(2, z);
    const lat2t = (lat, z) => {
      const cLat = Math.max(-85, Math.min(85, lat));
      const r = (cLat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
    };
    const t2lng = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
    const t2lat = (y, z) => {
      const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
      return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    };

    const tileTypeNeedsGcj = () => (state.mapTileType === "m" || state.mapTileType === "p") && NS.isInMainlandChina && NS.isInMainlandChina(ps.lat, ps.lng);
    let actualTileIsGcj = tileTypeNeedsGcj();
    let googleTileOk = 0, fallbackTileOk = 0;
    const usesGcjTiles = () => tileTypeNeedsGcj() && actualTileIsGcj;
    const toDispCoord = (lat, lng) => usesGcjTiles() ? NS.wgs84ToGcj02(lat, lng) : [lat, lng];
    const fromDispCoord = (dLat, dLng) => usesGcjTiles() ? NS.gcj02ToWgs84(dLat, dLng) : [dLat, dLng];

    function tileUrlFor(type, z, x, y, fallback = false) {
      const n = Math.pow(2, z);
      const wx = ((x % n) + n) % n;
      const tdtKey = readChinaKeys().tdtKey;
      const inCn = NS.isInMainlandChina && NS.isInMainlandChina(ps.lat, ps.lng);
      if (type === "s" && inCn) {
        if (!fallback && tdtKey) {
          return `/api/tdt-tile?T=img_w&x=${wx}&y=${y}&l=${z}&tk=${encodeURIComponent(tdtKey)}`;
        }
        return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wx}`;
      }
      if (!fallback) return `https://mt${Math.abs(wx + y) % 4}.google.com/vt/lyrs=${type}&x=${wx}&y=${y}&z=${z}&scale=2&hl=zh-CN`;
      if (type === "m") return `https://a.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wx}/${y}.png`;
      if (type === "p") return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${wx}`;
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wx}`;
    }

    function drawMap() {
      if (!cvs.isConnected) return;
      ctx.fillStyle = "#141820";
      ctx.fillRect(0, 0, cvs.width, cvs.height);

      const [dLat, dLng] = toDispCoord(ps.lat, ps.lng);
      const cxT = lng2t(dLng, ps.zoom), cyT = lat2t(dLat, ps.zoom);
      const maxT = Math.pow(2, ps.zoom) - 1;
      const minX = Math.floor(cxT - cvs.width / 512) - 1, maxX = Math.ceil(cxT + cvs.width / 512) + 1;
      const minY = Math.max(0, Math.floor(cyT - cvs.height / 512) - 1), maxY = Math.min(maxT, Math.ceil(cyT + cvs.height / 512) + 1);

      let drawnG = 0, drawnFb = 0;
      for (let tx = minX; tx <= maxX; tx++) {
        for (let ty = minY; ty <= maxY; ty++) {
          const dx = cvs.width / 2 + (tx - cxT) * 256;
          const dy = cvs.height / 2 + (ty - cyT) * 256;
          const key = `${state.mapTileType}/${ps.zoom}/${tx}/${ty}`;
          const cached = tileCache.get(key);
          if (cached && cached.complete && cached.naturalWidth > 0) {
            ctx.drawImage(cached, dx, dy, 256, 256);
            if (cached.dataset.fb === "1") drawnFb++; else drawnG++;
          } else if (!cached) {
            const reqType = state.mapTileType;
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.dataset.fb = "0";
            const tm = setTimeout(() => {
              if (!img.complete || img.naturalWidth === 0) {
                if (img.dataset.fb !== "1") { img.dataset.fb = "1"; img.src = tileUrlFor(reqType, ps.zoom, tx, ty, true); }
              }
            }, 2200);
            img.onload = () => {
              clearTimeout(tm);
              if (reqType === state.mapTileType) {
                if (img.dataset.fb === "1") fallbackTileOk++; else googleTileOk++;
                actualTileIsGcj = tileTypeNeedsGcj() && !(fallbackTileOk > 0 && googleTileOk === 0);
              }
              drawMap();
            };
            img.onerror = () => {
              if (img.dataset.fb !== "1") {
                img.dataset.fb = "1";
                img.src = tileUrlFor(reqType, ps.zoom, tx, ty, true);
              }
            };
            img.src = tileUrlFor(reqType, ps.zoom, tx, ty, false);
            tileCache.set(key, img);
          }
        }
      }

      const nextGcj = tileTypeNeedsGcj() && !(drawnFb > 0 && drawnG === 0) && !(fallbackTileOk > 0 && googleTileOk === 0);
      if (nextGcj !== actualTileIsGcj) {
        actualTileIsGcj = nextGcj;
        requestAnimationFrame(drawMap);
        return;
      }

      const mPerPx = (40075016.686 / (256 * Math.pow(2, ps.zoom))) * Math.cos((ps.lat * Math.PI) / 180);
      const rPx = ps.rad / mPerPx;
      ctx.beginPath();
      ctx.arc(cvs.width / 2, cvs.height / 2, rPx, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232, 65, 58, 0.12)";
      ctx.fill();
      ctx.strokeStyle = "#E8413A";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath(); ctx.arc(cvs.width / 2, cvs.height / 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#E8413A"; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke();
    }

    function resize() {
      const r = box.getBoundingClientRect();
      cvs.width = Math.max(540, r.width);
      cvs.height = Math.max(440, r.height);
      drawMap();
    }

    let drag = false, lx = 0, ly = 0;
    cvs.onmousedown = e => { drag = true; lx = e.clientX; ly = e.clientY; cvs.style.cursor = "grabbing"; };
    window.addEventListener("mousemove", e => {
      if (!drag || !cvs.isConnected) return;
      const dx = e.clientX - lx, dy = e.clientY - ly;
      lx = e.clientX; ly = e.clientY;
      const [dLat, dLng] = toDispCoord(ps.lat, ps.lng);
      const nDLng = t2lng(lng2t(dLng, ps.zoom) - dx / 256, ps.zoom);
      const nDLat = Math.max(-84, Math.min(84, t2lat(lat2t(dLat, ps.zoom) - dy / 256, ps.zoom)));
      const [wLat, wLng] = fromDispCoord(nDLat, nDLng);
      ps.lng = wLng;
      ps.lat = wLat;
      const el = host.querySelector("#mapCoordTxt");
      if (el) el.textContent = `${ps.lat.toFixed(5)}°N, ${ps.lng.toFixed(5)}°E`;
      drawMap();
    }, { signal: ac.signal });
    window.addEventListener("mouseup", () => { drag = false; if (cvs.isConnected) cvs.style.cursor = "grab"; }, { signal: ac.signal });
    cvs.onwheel = e => {
      e.preventDefault();
      ps.zoom = Math.max(12, Math.min(18, ps.zoom + (e.deltaY < 0 ? 1 : -1)));
      drawMap();
    };

    host.querySelectorAll("[data-gtile]").forEach(btn => {
      btn.onclick = () => { state.mapTileType = btn.dataset.gtile; mountInteractiveGoogleMapPicker(host); };
    });
    host.querySelector("#mapRadSlider").oninput = e => {
      ps.rad = parseInt(e.target.value, 10);
      host.querySelector("#mapRadVal").textContent = ps.rad + " m";
      drawMap();
    };
    host.querySelector("#btnApplyMapPick").onclick = () => {
      state.viewMode = "grid";
      loadSite({ name: `自定义选址 (${ps.lat.toFixed(3)}, ${ps.lng.toFixed(3)})`, lat: ps.lat, lng: ps.lng, radius: ps.rad });
    };

    setTimeout(resize, 25);
  }

  // === OPEN "+ 画新的分析" PICKER MODAL ===
  function openAnalysisPicker() {
    const modal = document.getElementById("pickerModal");
    const body = document.getElementById("pickerBody");
    body.innerHTML = `
      <div class="picker-grid">
        ${NS.CATALOG_2D.map(it => {
          const sel = state.activeIds.includes(it.id);
          return `<div class="picker-card ${sel ? 'selected' : ''}" data-toggle-diag="${it.id}">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong style="font-size:13.5px;color:#fff;">${it.name}</strong>
              <span style="font-size:11px;color:${sel ? 'var(--red)' : 'var(--text-3)'};font-weight:700;">${sel ? '✓ 已添加' : '+ 添加'}</span>
            </div>
            <div style="font-size:11px;color:var(--text-2);">${it.en} · ${it.cat}</div>
          </div>`;
        }).join("")}
      </div>
    `;
    body.querySelectorAll("[data-toggle-diag]").forEach(card => {
      card.onclick = () => {
        const id = card.dataset.toggleDiag;
        if (state.activeIds.includes(id)) state.activeIds = state.activeIds.filter(x => x !== id);
        else state.activeIds.push(id);
        openAnalysisPicker();
        renderWorkspace();
      };
    });
    modal.classList.add("open");
  }

  // === OPEN GLOBAL SITE SWITCHER MODAL WITH LIVE INTERACTIVE MAP PICKER ===
  let modalMapCtl = null;

  function mountModalSitePickerMap(host, initCfg) {
    if (host._modalPickerAbort) host._modalPickerAbort.abort();
    if (host._modalPickerRo) host._modalPickerRo.disconnect();
    const ac = new AbortController();
    host._modalPickerAbort = ac;

    const ms = {
      lat: initCfg.lat,       // WGS-84 map view center
      lng: initCfg.lng,
      pinLat: initCfg.lat,    // WGS-84 picked site coordinate
      pinLng: initCfg.lng,
      pinName: initCfg.name || "",
      rad: initCfg.radius || 600,
      zoom: 15,
      tileType: state.mapTileType === "s" ? "s" : (state.mapTileType === "p" ? "p" : "m")
    };
    const tileCache = new Map();
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    host.innerHTML = `
      <canvas id="modalMapCvs" style="width:100%;height:100%;display:block;cursor:crosshair;"></canvas>
      <div style="position:absolute;top:10px;left:10px;display:flex;gap:6px;z-index:3;">
        <button class="mtn-pill-ghost" data-mtile="m" style="height:28px;padding:0 10px;font-size:11.5px;background:rgba(14,16,21,0.86);backdrop-filter:blur(6px);">街道地图 (含商铺/医院)</button>
        <button class="mtn-pill-ghost" data-mtile="s" style="height:28px;padding:0 10px;font-size:11.5px;background:rgba(14,16,21,0.86);backdrop-filter:blur(6px);">高清卫星 (零偏移)</button>
        <button class="mtn-pill-ghost" data-mtile="p" style="height:28px;padding:0 10px;font-size:11.5px;background:rgba(14,16,21,0.86);backdrop-filter:blur(6px);">地形图</button>
      </div>
      <div style="position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:4px;z-index:3;">
        <button class="mtn-pill-ghost" id="btnModalZoomIn" style="width:30px;height:30px;padding:0;justify-content:center;font-size:16px;font-weight:800;background:rgba(14,16,21,0.88);color:#fff;">+</button>
        <button class="mtn-pill-ghost" id="btnModalZoomOut" style="width:30px;height:30px;padding:0;justify-content:center;font-size:16px;font-weight:800;background:rgba(14,16,21,0.88);color:#fff;">−</button>
      </div>
      <div style="position:absolute;bottom:10px;left:10px;background:rgba(12,14,18,0.86);padding:5px 11px;border-radius:9px;font-size:11px;color:#d4d4d8;pointer-events:none;">
        🖱️ <strong>单击地图任意位置</strong>放置红点 · 拖拽平移 · 滚轮缩放 · 中国区自动 GCJ-02 零偏移校准 (<span id="modalZoomTxt" class="mono">z${ms.zoom}</span>)
      </div>
    `;

    const cvs = host.querySelector("#modalMapCvs");
    const ctx = cvs.getContext("2d");
    let cssW = 820, cssH = 390;

    const lng2t = (lng, z) => ((lng + 180) / 360) * Math.pow(2, z);
    const lat2t = (lat, z) => {
      const cLat = Math.max(-85, Math.min(85, lat));
      const r = (cLat * Math.PI) / 180;
      return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
    };
    const t2lng = (x, z) => (x / Math.pow(2, z)) * 360 - 180;
    const t2lat = (y, z) => {
      const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
      return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    };

    // Automatic WGS-84 <-> GCJ-02 display transform when viewing Google Street (m) or Terrain (p) inside Mainland China.
    // Tracks actualTileIsGcj per tile load so WGS-84 fallback tiles (CartoDB/ArcGIS) never apply a false GCJ-02 click shift.
    const tileTypeNeedsGcj = () => (ms.tileType === "m" || ms.tileType === "p") && NS.isInMainlandChina && NS.isInMainlandChina(ms.lat, ms.lng);
    let actualTileIsGcj = tileTypeNeedsGcj();
    let googleTileOk = 0, fallbackTileOk = 0;
    const usesGcjTiles = () => tileTypeNeedsGcj() && actualTileIsGcj;
    const toDispCoord = (lat, lng) => usesGcjTiles() ? NS.wgs84ToGcj02(lat, lng) : [lat, lng];
    const fromDispCoord = (dLat, dLng) => usesGcjTiles() ? NS.gcj02ToWgs84(dLat, dLng) : [dLat, dLng];

    function tileUrl(type, z, x, y, fb = false) {
      const n = Math.pow(2, z);
      const wx = ((x % n) + n) % n;
      const tdtKey = readChinaKeys().tdtKey;
      const inCn = NS.isInMainlandChina && NS.isInMainlandChina(ms.lat, ms.lng);
      if (type === "s" && inCn) {
        if (!fb && tdtKey) {
          return `/api/tdt-tile?T=img_w&x=${wx}&y=${y}&l=${z}&tk=${encodeURIComponent(tdtKey)}`;
        }
        return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wx}`;
      }
      if (!fb) {
        return `https://mt${Math.abs(wx + y) % 4}.google.com/vt/lyrs=${type}&x=${wx}&y=${y}&z=${z}&scale=2&hl=zh-CN`;
      }
      if (type === "m") return `https://a.basemaps.cartocdn.com/rastertiles/voyager/${z}/${wx}/${y}.png`;
      if (type === "p") return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${wx}`;
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${wx}`;
    }

    function syncTileBtns() {
      host.querySelectorAll("[data-mtile]").forEach(b => {
        const active = b.dataset.mtile === ms.tileType;
        b.style.background = active ? "#ffffff" : "rgba(14,16,21,0.86)";
        b.style.color = active ? "#0e1015" : "#d4d4d8";
        b.style.fontWeight = active ? "700" : "500";
      });
    }

    function updateReadout() {
      const lbl = document.getElementById("modalPickedLabel");
      if (lbl) lbl.textContent = `${ms.pinLat.toFixed(5)}°N, ${ms.pinLng.toFixed(5)}°E${ms.pinName ? " · " + ms.pinName : ""}`;
      const zt = host.querySelector("#modalZoomTxt");
      if (zt) zt.textContent = `z${ms.zoom}`;
    }

    function draw() {
      if (!cvs.isConnected) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#161b24";
      ctx.fillRect(0, 0, cssW, cssH);

      const [dLat, dLng] = toDispCoord(ms.lat, ms.lng);
      const cxT = lng2t(dLng, ms.zoom), cyT = lat2t(dLat, ms.zoom);
      const maxT = Math.pow(2, ms.zoom) - 1;
      const minX = Math.floor(cxT - cssW / 512) - 1, maxX = Math.ceil(cxT + cssW / 512) + 1;
      const minY = Math.max(0, Math.floor(cyT - cssH / 512) - 1), maxY = Math.min(maxT, Math.ceil(cyT + cssH / 512) + 1);

      let drawnG = 0, drawnFb = 0;
      for (let tx = minX; tx <= maxX; tx++) {
        for (let ty = minY; ty <= maxY; ty++) {
          const dx = cssW / 2 + (tx - cxT) * 256;
          const dy = cssH / 2 + (ty - cyT) * 256;
          const key = `${ms.tileType}/${ms.zoom}/${tx}/${ty}`;
          const cached = tileCache.get(key);
          if (cached && cached.complete && cached.naturalWidth > 0) {
            ctx.drawImage(cached, dx, dy, 256.5, 256.5);
            if (cached.dataset.fb === "1") drawnFb++; else drawnG++;
          } else if (!cached) {
            const reqType = ms.tileType;
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.dataset.fb = "0";
            const tm = setTimeout(() => {
              if (!img.complete || img.naturalWidth === 0) {
                if (img.dataset.fb !== "1") { img.dataset.fb = "1"; img.src = tileUrl(reqType, ms.zoom, tx, ty, true); }
              }
            }, 2400);
            img.onload = () => {
              clearTimeout(tm);
              if (reqType === ms.tileType) {
                if (img.dataset.fb === "1") fallbackTileOk++; else googleTileOk++;
                actualTileIsGcj = tileTypeNeedsGcj() && !(fallbackTileOk > 0 && googleTileOk === 0);
              }
              draw();
            };
            img.onerror = () => {
              if (img.dataset.fb !== "1") { img.dataset.fb = "1"; img.src = tileUrl(reqType, ms.zoom, tx, ty, true); }
            };
            img.src = tileUrl(reqType, ms.zoom, tx, ty, false);
            tileCache.set(key, img);
          }
        }
      }

      const nextGcj = tileTypeNeedsGcj() && !(drawnFb > 0 && drawnG === 0) && !(fallbackTileOk > 0 && googleTileOk === 0);
      if (nextGcj !== actualTileIsGcj) {
        actualTileIsGcj = nextGcj;
        requestAnimationFrame(draw);
        return;
      }

      // Draw Exact Picked Pin & Real Ground Radius Circle (0.0m aligned in BOTH China & Global!)
      const [pDLat, pDLng] = toDispCoord(ms.pinLat, ms.pinLng);
      const px = cssW / 2 + (lng2t(pDLng, ms.zoom) - cxT) * 256;
      const py = cssH / 2 + (lat2t(pDLat, ms.zoom) - cyT) * 256;
      const mPerPx = (40075016.686 / (256 * Math.pow(2, ms.zoom))) * Math.cos((ms.pinLat * Math.PI) / 180);
      const rPx = Math.max(8, ms.rad / mPerPx);

      ctx.save();
      ctx.beginPath(); ctx.arc(px, py, rPx, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(232, 65, 58, 0.14)"; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3.2; ctx.stroke();
      ctx.strokeStyle = "#e53935"; ctx.lineWidth = 1.8; ctx.setLineDash([5, 4]); ctx.stroke();
      ctx.restore();

      // Luminous center pin
      const gr = ctx.createRadialGradient(px, py, 2, px, py, 22);
      gr.addColorStop(0, "rgba(229,57,53,0.48)"); gr.addColorStop(1, "rgba(229,57,53,0)");
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(px, py, 22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#e53935"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.2; ctx.stroke();
    }

    function resize() {
      const r = host.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) return;
      cssW = Math.floor(r.width); cssH = Math.floor(r.height);
      cvs.width = Math.round(cssW * dpr); cvs.height = Math.round(cssH * dpr);
      draw();
    }

    let ptr = null;
    cvs.onmousedown = e => {
      const r = cvs.getBoundingClientRect();
      ptr = { x: e.clientX - r.left, y: e.clientY - r.top, lx: e.clientX, ly: e.clientY, moved: 0 };
      cvs.style.cursor = "grabbing";
    };
    const onMove = e => {
      if (!ptr || !cvs.isConnected) return;
      const dx = e.clientX - ptr.lx, dy = e.clientY - ptr.ly;
      ptr.lx = e.clientX; ptr.ly = e.clientY;
      ptr.moved += Math.hypot(dx, dy);
      if (ptr.moved > 3) {
        const [dLat, dLng] = toDispCoord(ms.lat, ms.lng);
        const nDLng = t2lng(lng2t(dLng, ms.zoom) - dx / 256, ms.zoom);
        const nDLat = Math.max(-84, Math.min(84, t2lat(lat2t(dLat, ms.zoom) - dy / 256, ms.zoom)));
        const [wLat, wLng] = fromDispCoord(nDLat, nDLng);
        ms.lat = wLat; ms.lng = wLng;
        draw();
      }
    };
    const onUp = () => {
      if (!ptr) return;
      const wasClick = ptr.moved < 5;
      const cx = ptr.x, cy = ptr.y;
      ptr = null;
      if (cvs.isConnected) cvs.style.cursor = "crosshair";
      if (wasClick) {
        // Drop red site pin EXACTLY where the user clicked (only applies GCJ-02 -> WGS-84 when actual rendered tiles are GCJ-02!)
        const [dLat, dLng] = toDispCoord(ms.lat, ms.lng);
        const cxT = lng2t(dLng, ms.zoom), cyT = lat2t(dLat, ms.zoom);
        const cDLng = t2lng(cxT + (cx - cssW / 2) / 256, ms.zoom);
        const cDLat = Math.max(-84, Math.min(84, t2lat(cyT + (cy - cssH / 2) / 256, ms.zoom)));
        const [wLat, wLng] = fromDispCoord(cDLat, cDLng);
        ms.pinLat = wLat; ms.pinLng = wLng;
        ms.pinName = "";
        updateReadout();
        draw();
      }
    };
    window.addEventListener("mousemove", onMove, { signal: ac.signal });
    window.addEventListener("mouseup", onUp, { signal: ac.signal });

    cvs.onwheel = e => {
      e.preventDefault();
      ms.zoom = Math.max(3, Math.min(18, ms.zoom + (e.deltaY < 0 ? 1 : -1)));
      updateReadout(); draw();
    };

    host.querySelector("#btnModalZoomIn").onclick = () => { ms.zoom = Math.min(18, ms.zoom + 1); updateReadout(); draw(); };
    host.querySelector("#btnModalZoomOut").onclick = () => { ms.zoom = Math.max(3, ms.zoom - 1); updateReadout(); draw(); };
    host.querySelectorAll("[data-mtile]").forEach(b => {
      b.onclick = () => {
        ms.tileType = b.dataset.mtile;
        state.mapTileType = ms.tileType;
        googleTileOk = 0; fallbackTileOk = 0;
        actualTileIsGcj = tileTypeNeedsGcj();
        syncTileBtns(); draw();
      };
    });

    // ResizeObserver guarantees 100% full-width crisp painting on every modal open/re-open!
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => resize());
      ro.observe(host);
      host._modalPickerRo = ro;
    }
    syncTileBtns();
    updateReadout();
    requestAnimationFrame(resize);
    setTimeout(resize, 160);

    return {
      state: ms,
      flyTo(lat, lng, name = "", zoom = 15) {
        ms.lat = lat; ms.lng = lng; ms.pinLat = lat; ms.pinLng = lng; ms.pinName = name; ms.zoom = zoom;
        googleTileOk = 0; fallbackTileOk = 0;
        actualTileIsGcj = tileTypeNeedsGcj();
        updateReadout(); draw();
      },
      setRadius(r) { ms.rad = r; draw(); },
      resize
    };
  }

  function openSiteModal() {
    const modal = document.getElementById("siteModal");
    const list = document.getElementById("benchmarkList");
    const radSlider = document.getElementById("modalRadSlider");
    const radVal = document.getElementById("modalRadVal");
    radSlider.value = state.site.radius || 600;
    radVal.textContent = (state.site.radius || 600) + " m";

    modal.classList.add("open");
    modalMapCtl = mountModalSitePickerMap(document.getElementById("siteModalMapHost"), state.site);

    radSlider.oninput = e => {
      const rv = parseInt(e.target.value, 10);
      radVal.textContent = rv + " m";
      if (modalMapCtl) modalMapCtl.setRadius(rv);
    };

    document.getElementById("btnConfirmMapSite").onclick = () => {
      if (!modalMapCtl) return;
      const ms = modalMapCtl.state;
      const nm = ms.pinName || `地图选点 (${ms.pinLat.toFixed(4)}°N, ${ms.pinLng.toFixed(4)}°E)`;
      modal.classList.remove("open");
      loadSite({ name: nm, lat: ms.pinLat, lng: ms.pinLng, radius: ms.rad });
    };

    list.innerHTML = NS.BENCHMARK_CITIES.map((c, idx) => `
      <button class="picker-card" data-city-idx="${idx}" style="text-align:left;padding:8px 10px;">
        <strong style="color:#fff;font-size:12px;">📍 ${c.name}</strong>
        <span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-2);">${c.lat.toFixed(4)}°N, ${c.lng.toFixed(4)}°E</span>
      </button>
    `).join("");
    list.querySelectorAll("[data-city-idx]").forEach(btn => {
      btn.onclick = () => {
        const c = NS.BENCHMARK_CITIES[parseInt(btn.dataset.cityIdx, 10)];
        if (modalMapCtl) modalMapCtl.flyTo(c.lat, c.lng, c.name, 15);
      };
      btn.ondblclick = () => {
        const c = NS.BENCHMARK_CITIES[parseInt(btn.dataset.cityIdx, 10)];
        modal.classList.remove("open");
        loadSite(Object.assign({}, c));
      };
    });
  }

  function openLightbox(diagId) {
    const item = NS.CATALOG_2D.find(x => x.id === diagId);
    const svg = getCardSvg(diagId);
    document.getElementById("lbTitle").textContent = `${item.name} · ${state.site.name}`;
    document.getElementById("lbBody").innerHTML = svg;
    const sbBtn = document.getElementById("lbSendBoard");
    if (sbBtn) {
      sbBtn.onclick = () => {
        if (typeof NS.sendToBoardsTray === "function") {
          NS.sendToBoardsTray({
            key: `2d:${diagId}:${state.site.name}`,
            title: item.name,
            sourceTag: "场地分析",
            role: "analysis",
            svgString: svg
          });
        }
      };
    }
    document.getElementById("lbDlSvg").onclick = () => NS.exportSvgFile(svg, `${diagId}.svg`);
    document.getElementById("lbDlPng").onclick = () => NS.exportPngFile(svg, `${diagId}.png`, 3);
    document.getElementById("lightboxModal").classList.add("open");
  }

  // === SMART GEOCODER (China AMap/Tianditu First -> Nominatim limit=5 Settlement Priority) ===
  async function geocodePlaceSmart(query) {
    const q = String(query || "").trim();
    if (!q) throw new Error("请输入城市、地标或经纬度坐标");

    const m = q.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (m) {
      const a = parseFloat(m[1]), b = parseFloat(m[2]);
      const lat = Math.abs(a) <= 90 ? a : b;
      const lng = Math.abs(a) <= 90 ? b : a;
      return { name: `坐标选址 (${lat.toFixed(4)}, ${lng.toFixed(4)})`, city: "", lat, lng, radius: 600 };
    }

    const keys = readChinaKeys();
    if ((keys.amapKey || keys.tdtKey) && NS.CHINA_ENRICH && typeof NS.CHINA_ENRICH.geocodeChinaPlace === "function") {
      try {
        const cn = await NS.CHINA_ENRICH.geocodeChinaPlace(q);
        if (cn && Number.isFinite(cn.lat) && Number.isFinite(cn.lng)) {
          return { name: cn.name || q, city: cn.city || "", lat: cn.lat, lng: cn.lng, radius: cn.radius || 600 };
        }
      } catch (_e) {}
    }

    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { "Accept-Language": "zh-CN,en" } });
    const arr = await res.json();
    if (Array.isArray(arr) && arr.length > 0) {
      // Prefer settlement nodes (place: city/town/suburb/village) over administrative boundary centroids
      const picked =
        arr.find(it => it.class === "place") ||
        arr.find(it => it.class && it.class !== "boundary") ||
        arr[0];
      const parts = (picked.display_name || q).split(",");
      return {
        name: (parts[0] || q).trim(),
        city: (parts[1] || "").trim(),
        lat: parseFloat(picked.lat),
        lng: parseFloat(picked.lon),
        radius: 600
      };
    }
    throw new Error("未找到该地址，请输入城市地标或经纬度（如 22.3274, 113.3468）");
  }
  NS.geocodeAddress = geocodePlaceSmart;

  // === CHINA KEY SETTINGS HELPERS ===
  function readChinaKeys() {
    if (NS.CHINA_ENRICH && typeof NS.CHINA_ENRICH.getChinaKeys === "function") {
      return NS.CHINA_ENRICH.getChinaKeys() || { amapKey: "", tdtKey: "" };
    }
    try {
      return {
        amapKey: localStorage.getItem("landnap_amap_key") || "",
        tdtKey: localStorage.getItem("landnap_tdt_key") || ""
      };
    } catch (_e) {
      return { amapKey: "", tdtKey: "" };
    }
  }

  function writeChinaKeys(amapKey, tdtKey) {
    const cleanAmap = String(amapKey || "").trim();
    const cleanTdt = String(tdtKey || "").trim();
    if (NS.CHINA_ENRICH && typeof NS.CHINA_ENRICH.setChinaKeys === "function") {
      NS.CHINA_ENRICH.setChinaKeys({ amapKey: cleanAmap, tdtKey: cleanTdt });
    }
    try {
      if (cleanAmap) localStorage.setItem("landnap_amap_key", cleanAmap);
      else localStorage.removeItem("landnap_amap_key");
      if (cleanTdt) localStorage.setItem("landnap_tdt_key", cleanTdt);
      else localStorage.removeItem("landnap_tdt_key");
    } catch (_e) {}
    return { amapKey: cleanAmap, tdtKey: cleanTdt };
  }

  function syncChinaModalBadges(amapKey, tdtKey) {
    const badge = document.getElementById("badgeChinaPoiStatus");
    if (!badge) return;
    const active = [];
    if (amapKey) active.push("高德 AMap");
    if (tdtKey) active.push("天地图");
    if (active.length > 0) {
      badge.textContent = `高德 / 天地图真实商铺·菜场·医院 ✓ (${active.join(" + ")})`;
      badge.style.background = "rgba(34,197,94,0.14)";
      badge.style.color = "#4ade80";
      badge.style.borderColor = "rgba(34,197,94,0.32)";
    } else {
      badge.textContent = "高德 / 天地图真实商铺·菜场·医院 · 未配置 Key";
      badge.style.background = "rgba(255,255,255,0.06)";
      badge.style.color = "var(--text-2)";
      badge.style.borderColor = "var(--border)";
    }
  }

  function openChinaKeyModal() {
    const keys = readChinaKeys();
    const inpA = document.getElementById("inpAmapKey");
    const inpT = document.getElementById("inpTdtKey");
    if (inpA) inpA.value = keys.amapKey || "";
    if (inpT) inpT.value = keys.tdtKey || "";
    syncChinaModalBadges(keys.amapKey, keys.tdtKey);
    const testBox = document.getElementById("chinaKeyTestResult");
    if (testBox) { testBox.style.display = "none"; testBox.innerHTML = ""; }
    const modal = document.getElementById("chinaKeyModal");
    if (modal) modal.classList.add("open");
  }

  // === GEOJSON & KML BUILDING / REDLINE IMPORTER HELPERS ===
  function geoDistM(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function ringStatsLocal(pts) {
    if (!pts || pts.length < 3) return { area: 0, cx: 0, cy: 0 };
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const c = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
      a += c; cx += (pts[j][0] + pts[i][0]) * c; cy += (pts[j][1] + pts[i][1]) * c;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-4) return { area: 0, cx: pts[0][0], cy: pts[0][1] };
    return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
  }

  function normalizeImportedUse(props, name = "") {
    const raw = String(props.use || props.landuse || props.function || props.building || props.class || props.type || "").toLowerCase();
    const nm = String(name || "").toLowerCase();
    const txt = `${raw} ${nm}`;
    if (/com|retail|shop|mall|hotel|commercial|商|铺|市|店|酒店/.test(txt)) return "com";
    if (/pub|civic|school|hospital|clinic|museum|library|gov|public|学|医|馆|公|政|校/.test(txt)) return "pub";
    if (/off|office|写字楼|办公/.test(txt)) return "off";
    if (/ind|factory|warehouse|industrial|厂|仓|工/.test(txt)) return "ind";
    if (/res|apartment|house|residential|住|宅|居/.test(txt)) return "res";
    return "unk";
  }

  function extractHeightAndFloors(props) {
    const numFrom = (...keys) => {
      for (const k of keys) {
        if (props[k] !== undefined && props[k] !== null && props[k] !== "") {
          const v = parseFloat(String(props[k]).replace(/[^\d.\-]/g, ""));
          if (Number.isFinite(v) && v > 0) return v;
        }
      }
      return 0;
    };
    let height = numFrom("height", "Height", "HEIGHT", "building:height", "render_height", "elev", "elevation", "z");
    let floors = numFrom("floors", "Floors", "FLOORS", "levels", "building:levels", "storey", "stories", "floor");
    const hasExplicitDim = height > 0 || floors > 0;
    if (height > 0 && !floors) floors = Math.max(1, Math.round(height / 3.3));
    else if (floors > 0 && !height) height = floors * 3.3;
    else if (!hasExplicitDim) { floors = 4; height = 13.2; }
    return { height, floors: Math.max(1, Math.round(floors)), hasExplicitDim };
  }

  function isRedlineProps(props, name) {
    const tag = String(props.type || props.layer || props.role || props.category || "").toLowerCase();
    const nm = String(name || "").toLowerCase();
    return /redline|boundary|site_boundary|parcel|红线|用地范围|基地范围/.test(`${tag} ${nm}`);
  }

  function parseGeoJsonImport(txt) {
    const gj = JSON.parse(txt);
    const items = [];
    const fallbackPts = [];

    const collectGeom = (geom, props) => {
      if (!geom) return;
      if (geom.type === "Polygon" && Array.isArray(geom.coordinates) && geom.coordinates.length) {
        items.push({ outer: geom.coordinates[0], inners: geom.coordinates.slice(1), props });
      } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
        for (const poly of geom.coordinates) {
          if (Array.isArray(poly) && poly.length) items.push({ outer: poly[0], inners: poly.slice(1), props });
        }
      } else if (geom.type === "GeometryCollection" && Array.isArray(geom.geometries)) {
        for (const sub of geom.geometries) collectGeom(sub, props);
      } else if (geom.type === "Point" && Array.isArray(geom.coordinates)) {
        fallbackPts.push(geom.coordinates);
      } else if (geom.type === "LineString" && Array.isArray(geom.coordinates)) {
        for (const p of geom.coordinates) fallbackPts.push(p);
      } else if (geom.type === "MultiLineString" && Array.isArray(geom.coordinates)) {
        for (const line of geom.coordinates) for (const p of line) fallbackPts.push(p);
      }
    };

    if (gj.type === "FeatureCollection" && Array.isArray(gj.features)) {
      for (const feat of gj.features) collectGeom(feat.geometry, feat.properties || {});
    } else if (gj.type === "Feature") {
      collectGeom(gj.geometry, gj.properties || {});
    } else if (gj.type) {
      collectGeom(gj, {});
    }
    return { items, fallbackPts };
  }

  function parseKmlCoords(coordText) {
    return String(coordText || "")
      .trim()
      .split(/\s+/)
      .map(s => s.split(",").map(Number))
      .filter(a => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1]));
  }

  function parseKmlImport(txt) {
    const items = [];
    const fallbackPts = [];
    try {
      const doc = new DOMParser().parseFromString(txt, "text/xml");
      if (doc && !doc.querySelector("parsererror")) {
        const placemarks = Array.from(doc.querySelectorAll("Placemark"));
        const containers = placemarks.length ? placemarks : [doc];
        for (const pm of containers) {
          const props = {};
          const nameEl = pm.querySelector(":scope > name") || pm.querySelector("name");
          if (nameEl && nameEl.textContent) props.name = nameEl.textContent.trim();
          pm.querySelectorAll("SimpleData").forEach(sd => {
            const k = sd.getAttribute("name");
            if (k) props[k] = sd.textContent.trim();
          });
          pm.querySelectorAll("Data").forEach(d => {
            const k = d.getAttribute("name");
            const val = d.querySelector("value");
            if (k && val) props[k] = val.textContent.trim();
          });

          const polys = Array.from(pm.querySelectorAll("Polygon"));
          if (polys.length) {
            for (const poly of polys) {
              const outerEl = poly.querySelector("outerBoundaryIs coordinates") || poly.querySelector("coordinates");
              const outer = outerEl ? parseKmlCoords(outerEl.textContent) : [];
              if (outer.length < 3) continue;
              const inners = Array.from(poly.querySelectorAll("innerBoundaryIs coordinates"))
                .map(el => parseKmlCoords(el.textContent))
                .filter(r => r.length >= 3);
              items.push({ outer, inners, props });
            }
          } else {
            pm.querySelectorAll("coordinates").forEach(el => {
              for (const p of parseKmlCoords(el.textContent)) fallbackPts.push(p);
            });
          }
        }
        return { items, fallbackPts };
      }
    } catch (_e) {}

    // Fallback regex for malformed KML snippets
    const matches = txt.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/gi);
    for (const m of matches) {
      const pts = parseKmlCoords(m[1]);
      if (pts.length >= 3) items.push({ outer: pts, inners: [], props: {} });
      else for (const p of pts) fallbackPts.push(p);
    }
    return { items, fallbackPts };
  }

  function recomputeImportedMetrics(scene) {
    if (typeof NS.computeMetrics === "function") {
      scene.metrics = NS.computeMetrics(scene, scene.meta.radius);
      return;
    }
    const radiusM = scene.meta.radius || 600;
    const circleAreaM2 = Math.PI * radiusM * radiusM;
    const bIn = scene.buildings.filter(b => Math.hypot(b.cx, b.cy) <= radiusM);
    const areas = bIn.map(b => b.area).sort((a, b) => a - b);
    const bSum = areas.reduce((s, a) => s + a, 0);
    const useArea = { res: 0, com: 0, pub: 0, off: 0, ind: 0, unk: 0 };
    for (const b of bIn) useArea[b.use] = (useArea[b.use] || 0) + b.area;
    const totalUse = Math.max(1, Object.values(useArea).reduce((a, b) => a + b, 0));

    scene.metrics = Object.assign({}, scene.metrics, {
      bldgCount: bIn.length,
      bldgCoveragePct: Math.min(78, Math.round((bSum / circleAreaM2) * 100)),
      medianFootprintM2: areas.length ? Math.round(areas[Math.floor(areas.length / 2)]) : 0,
      useStats: Object.fromEntries(Object.entries(useArea).map(([k, v]) => [k, {
        pct: Math.round((v / totalUse) * 100),
        ha: Math.round((v / 10000) * 10) / 10
      }]))
    });
  }

  // === TRACED BUILDINGS STORAGE & SCENE SYNC HELPERS ===
  function tracedStorageKey(lat, lng) {
    return `landnap_traced_${Number(lat).toFixed(4)}_${Number(lng).toFixed(4)}`;
  }

  function loadSavedTracedForSite(lat, lng) {
    try {
      const raw = localStorage.getItem(tracedStorageKey(lat, lng));
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  }

  function saveTracedForSite(lat, lng, tracedList, proj) {
    try {
      const key = tracedStorageKey(lat, lng);
      if (!tracedList || !tracedList.length) {
        localStorage.removeItem(key);
        return;
      }
      const serialized = tracedList.map(b => ({
        outer: b.outer,
        wgsOuter: proj ? b.outer.map(p => proj.toLngLat(p[0], p[1])) : b.wgsOuter,
        floors: b.floors,
        height: b.height,
        use: b.use,
        name: b.name
      }));
      localStorage.setItem(key, JSON.stringify(serialized));
    } catch {}
  }

  function applyTracedToScene(scene, rawTracedList, renderNow = true) {
    if (!scene) return;
    const proj = scene.proj || NS.createSiteProjector(scene.meta.lng, scene.meta.lat);
    const utils = NS.TRACER_UTILS;
    const built = (rawTracedList || []).map(tb => {
      const outer = (tb.wgsOuter && proj) ? tb.wgsOuter.map(ll => proj.toLocal(ll[0], ll[1])) : tb.outer;
      return utils ? utils.makeBuildingObj(outer, tb) : Object.assign({}, tb, { outer, traced: true, imported: true, hasRealHeight: true });
    }).filter(b => b && Array.isArray(b.outer) && b.outer.length >= 3);

    // Strip previous traced buildings, keep existing base/imported buildings (deduping overlaps right under traced roofs)
    const baseBldgs = scene.buildings.filter(b => !b.traced).filter(eb =>
      !built.some(tb => Math.hypot(eb.cx - tb.cx, eb.cy - tb.cy) < 10 && eb.area > tb.area * 0.35 && eb.area < tb.area * 2.5)
    );
    scene.buildings = baseBldgs.concat(built);

    const baseSrc = String(scene.source || "").replace(/\s*\+\s*自绘补全\s*\(\d+栋\)/g, "");
    scene.source = built.length > 0 ? `${baseSrc} + 自绘补全 (${built.length}栋)` : baseSrc;
    recomputeImportedMetrics(scene);
    if (renderNow) {
      svgMemo.clear();
      renderWorkspace();
    }
  }

  function openTraceBuildingsModal() {
    if (!state.scene || typeof NS.mountBuildingTracer !== "function") return;
    const modal = document.getElementById("traceModal");
    const body = document.getElementById("traceModalBody");
    const title = document.getElementById("traceModalTitle");
    if (title) {
      const prov = state.scene.satProvider ? ` · ${state.scene.satProvider}` : "";
      title.textContent = `✏️ 照高清卫星补画现状建筑（${state.site.name}${prov} · 同步全站 01–08）`;
    }
    modal.classList.add("open");
    NS.mountBuildingTracer(body, state.scene, tracedList => {
      saveTracedForSite(state.scene.meta.lat, state.scene.meta.lng, tracedList, state.scene.proj);
      applyTracedToScene(state.scene, tracedList, true);
      modal.classList.remove("open");
    });
  }

  async function loadSite(cfg) {
    state.site = cfg;
    state.pickerState = null;
    setStatus(`正在拉取 ${cfg.name} 高精度原始矢量几何与高清底图...`, true);
    try {
      state.scene = await NS.loadUniversalSite(cfg, msg => setStatus(msg, true));
      const savedTraced = loadSavedTracedForSite(cfg.lat, cfg.lng);
      if (savedTraced.length) {
        applyTracedToScene(state.scene, savedTraced, false);
      }
      svgMemo.clear();
      renderWorkspace();
      setStatus(`${state.activeIds.length} ANALYSES READY · ${state.scene.metrics.bldgCount} 栋建筑 · ${state.scene.metrics.roadKm.total} km 路网 · ${state.scene.source}`, false);
    } catch (err) {
      console.error(err);
      setStatus("数据加载失败：" + err.message, false);
    }
  }

  function boot() {
    document.querySelectorAll("[data-section]").forEach(btn => {
      btn.onclick = () => {
        state.activeSection = btn.dataset.section;
        renderWorkspace();
      };
    });

    document.getElementById("btnOpenPicker").onclick = openAnalysisPicker;
    document.getElementById("btnChangeSite").onclick = openSiteModal;

    document.getElementById("btnCycleGoogleBase").onclick = () => {
      const order = ["vector", "google_street", "google_sat", "google_terrain"];
      state.globalStyle.baseMode = order[(order.indexOf(state.globalStyle.baseMode) + 1) % order.length];
      svgMemo.clear();
      renderWorkspace();
    };

    document.querySelectorAll("[data-view]").forEach(btn => {
      btn.onclick = () => { state.viewMode = btn.dataset.view; renderWorkspace(); };
    });

    document.querySelectorAll("[data-crop]").forEach(btn => {
      btn.onclick = () => { state.globalStyle.crop = btn.dataset.crop; svgMemo.clear(); renderWorkspace(); };
    });

    document.getElementById("btnExportPdf").onclick = () => {
      const svgs = state.activeIds.map(id => getCardSvg(id));
      if (svgs.length) NS.exportPrintPdf(svgs, `${state.site.name}_2D分析图集`);
    };

    const runModalSearch = async () => {
      const q = document.getElementById("siteSearchInp").value.trim();
      if (!q) return;
      const btn = document.getElementById("btnSearchCity");
      const origTxt = btn ? btn.textContent : "";
      if (btn) { btn.disabled = true; btn.textContent = "定位中..."; }
      try {
        const res = await NS.geocodeAddress(q);
        if (modalMapCtl) modalMapCtl.flyTo(res.lat, res.lng, res.name, 15);
      } catch (err) {
        alert(err.message);
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = origTxt; }
      }
    };
    document.getElementById("btnSearchCity").onclick = runModalSearch;
    document.getElementById("siteSearchInp").onkeydown = e => { if (e.key === "Enter") runModalSearch(); };

    // China Key Settings & Roof Tracer Modal wiring
    const btnChinaSettings = document.getElementById("btnChinaSettings");
    if (btnChinaSettings) btnChinaSettings.onclick = openChinaKeyModal;
    const btnTraceBuildings = document.getElementById("btnTraceBuildings");
    if (btnTraceBuildings) btnTraceBuildings.onclick = openTraceBuildingsModal;

    const btnSaveChinaKeys = document.getElementById("btnSaveChinaKeys");
    if (btnSaveChinaKeys) {
      btnSaveChinaKeys.onclick = async () => {
        const amapEl = document.getElementById("inpAmapKey");
        const tdtEl = document.getElementById("inpTdtKey");
        const amapKey = amapEl ? amapEl.value : "";
        const tdtKey = tdtEl ? tdtEl.value : "";
        const saved = writeChinaKeys(amapKey, tdtKey);
        syncChinaModalBadges(saved.amapKey, saved.tdtKey);
        const modal = document.getElementById("chinaKeyModal");
        if (modal) modal.classList.remove("open");
        await loadSite(Object.assign({}, state.site));
      };
    }

    const btnTestChinaKeys = document.getElementById("btnTestChinaKeys");
    if (btnTestChinaKeys) {
      btnTestChinaKeys.onclick = async () => {
        const testBox = document.getElementById("chinaKeyTestResult");
        const inpA = document.getElementById("inpAmapKey");
        const inpT = document.getElementById("inpTdtKey");
        const amapKey = inpA ? inpA.value.trim() : "";
        const tdtKey = inpT ? inpT.value.trim() : "";
        if (!NS.CHINA_ENRICH || typeof NS.CHINA_ENRICH.testChinaKeys !== "function") return;
        const origText = btnTestChinaKeys.textContent;
        btnTestChinaKeys.disabled = true;
        btnTestChinaKeys.textContent = "检测中...";
        if (testBox) {
          testBox.style.display = "block";
          testBox.innerHTML = `<span style="color:var(--text-2);">正在实测高德 / 天地图接口连通性与权限，请稍候...</span>`;
        }
        try {
          const lat = (state.site && Number.isFinite(state.site.lat)) ? state.site.lat : 22.30152;
          const lng = (state.site && Number.isFinite(state.site.lng)) ? state.site.lng : 113.35815;
          const res = await NS.CHINA_ENRICH.testChinaKeys(amapKey, tdtKey, lat, lng);
          const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]));
          const row = (label, item) => {
            const col = !item.configured ? "var(--text-2)" : item.ok ? "#4ade80" : "#f87171";
            return `<div><strong style="color:#fff;">${label}：</strong><span style="color:${col};">${esc(item.message)}</span></div>`;
          };
          if (testBox) testBox.innerHTML = row("高德 (AMap)", res.amap) + row("天地图 (Tianditu)", res.tdt);
        } finally {
          btnTestChinaKeys.disabled = false;
          btnTestChinaKeys.textContent = origText;
        }
      };
    }

    const btnClearChinaKeys = document.getElementById("btnClearChinaKeys");
    if (btnClearChinaKeys) {
      btnClearChinaKeys.onclick = () => {
        const inpA = document.getElementById("inpAmapKey");
        const inpT = document.getElementById("inpTdtKey");
        const testBox = document.getElementById("chinaKeyTestResult");
        if (inpA) inpA.value = "";
        if (inpT) inpT.value = "";
        if (testBox) { testBox.style.display = "none"; testBox.innerHTML = ""; }
        writeChinaKeys("", "");
        syncChinaModalBadges("", "");
        setStatus("已清空高德 / 天地图 API Key（当前使用内置免费数据源）", false);
      };
    }

    // GeoJSON & KML Building + Redline Importer
    document.getElementById("inpKmlImport").onchange = async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const trimmed = txt.trim();
        const isJson = /\.geo?json$/i.test(f.name) || trimmed.startsWith("{") || trimmed.startsWith("[");
        const parsed = isJson ? parseGeoJsonImport(txt) : parseKmlImport(txt);
        const allCoords = [];
        for (const it of parsed.items) {
          for (const p of it.outer) {
            if (Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) allCoords.push(p);
          }
        }
        if (!allCoords.length) {
          for (const p of parsed.fallbackPts) allCoords.push(p);
        }
        if (!allCoords.length) {
          alert("未在文件中识别到有效的 GeoJSON / KML 坐标几何");
          return;
        }

        const avgLng = allCoords.reduce((s, p) => s + p[0], 0) / allCoords.length;
        const avgLat = allCoords.reduce((s, p) => s + p[1], 0) / allCoords.length;
        const baseName = f.name.replace(/\.[^.]+$/, "");

        if (!state.scene || geoDistM(state.site.lat, state.site.lng, avgLat, avgLng) > 2000) {
          await loadSite({ name: baseName, lat: avgLat, lng: avgLng, radius: state.site.radius || 600 });
        }
        if (!state.scene) return;

        const proj = state.scene.proj || NS.createSiteProjector(state.scene.meta.lng, state.scene.meta.lat);
        const importedBuildings = [];
        const importedRedlines = [];

        for (const it of parsed.items) {
          const props = it.props || {};
          const name = String(props.name || props.Name || props.title || props.id || "").trim();
          const outer = it.outer
            .filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
            .map(p => proj.toLocal(p[0], p[1]));
          if (outer.length < 3) continue;
          const inners = (it.inners || [])
            .map(ring => ring.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(p => proj.toLocal(p[0], p[1])))
            .filter(r => r.length >= 3);

          const st = ringStatsLocal(outer);
          const innerArea = inners.reduce((s, r) => s + ringStatsLocal(r).area, 0);
          const netArea = Math.max(8, st.area - innerArea);
          if (st.area < 8) continue;

          const { height, floors, hasExplicitDim } = extractHeightAndFloors(props);
          if (isRedlineProps(props, name) || (!hasExplicitDim && netArea > 120000)) {
            importedRedlines.push({ outer, inners, area: netArea, cx: st.cx, cy: st.cy, name: name || "用地红线" });
            continue;
          }

          importedBuildings.push({
            outer,
            inners,
            area: netArea,
            cx: st.cx,
            cy: st.cy,
            floors,
            height,
            use: normalizeImportedUse(props, name),
            name,
            hasRealHeight: true,
            imported: true
          });
        }

        if (importedRedlines.length) {
          state.scene.importedRedlines = (state.scene.importedRedlines || []).concat(importedRedlines);
        }

        if (importedBuildings.length) {
          // Deduplicate non-imported buildings directly underneath imported footprints
          state.scene.buildings = state.scene.buildings.filter(eb => {
            if (eb.imported) return true;
            return !importedBuildings.some(ib => Math.hypot(eb.cx - ib.cx, eb.cy - ib.cy) < 8 && eb.area > ib.area * 0.45 && eb.area < ib.area * 2.2);
          }).concat(importedBuildings);

          recomputeImportedMetrics(state.scene);
          const baseSrc = String(state.scene.source || "").replace(/\s*\+\s*导入\s*\d+\s*栋建筑$/, "");
          const totalImp = state.scene.buildings.filter(b => b.imported).length;
          state.scene.source = `${baseSrc} + 导入 ${totalImp} 栋建筑`;
        }

        svgMemo.clear();
        renderWorkspace();
        setStatus(`已导入 ${importedBuildings.length} 栋建筑${importedRedlines.length ? ` · ${importedRedlines.length} 条红线` : ""} · 总计 ${state.scene.metrics.bldgCount} 栋建筑`, false);
      } catch (err) {
        console.error(err);
        alert("导入失败：" + err.message);
      } finally {
        e.target.value = "";
      }
    };

    // Modal closers
    document.querySelectorAll("[data-close-modal]").forEach(b => {
      b.onclick = () => b.closest(".mtn-modal-bg").classList.remove("open");
    });
    document.querySelectorAll(".mtn-modal-bg").forEach(bg => {
      bg.onclick = e => { if (e.target === bg) bg.classList.remove("open"); };
    });

    // Boot neutral global benchmark (Paris Pont au Change) for 1:1 visual inspection against MapToNap!
    loadSite(state.site);
  }

  window.addEventListener("DOMContentLoaded", boot);
})(window.LandNap);
