window.LandNap = window.LandNap || {};

(function (NS) {
  function ringStatsLocal(pts) {
    if (!pts || pts.length < 3) return { area: 0, cx: 0, cy: 0 };
    let a = 0, cx = 0, cy = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const c = pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
      a += c;
      cx += (pts[j][0] + pts[i][0]) * c;
      cy += (pts[j][1] + pts[i][1]) * c;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-4) return { area: 0, cx: pts[0][0], cy: pts[0][1] };
    return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
  }

  function pointInPoly2D(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      const hit = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function makeBuildingObj(outer, props) {
    const st = ringStatsLocal(outer);
    const floors = Math.max(1, Math.min(80, parseInt(props.floors, 10) || 4));
    const height = Math.round(floors * 3.1 * 10) / 10;
    return {
      outer: outer.map(p => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]),
      inners: [],
      area: Math.max(10, Math.round(st.area)),
      cx: st.cx,
      cy: st.cy,
      floors,
      height,
      use: props.use || "res",
      name: String(props.name || "").trim(),
      hasRealHeight: true,
      heightSource: "Traced",
      traced: true,
      imported: true
    };
  }

  function cloneTracedList(buildings) {
    return (buildings || [])
      .filter(b => b && b.traced && Array.isArray(b.outer) && b.outer.length >= 3)
      .map(b => makeBuildingObj(b.outer, b));
  }

  function exportTracedGeoJson(tracedList, scene) {
    const proj = (scene && scene.proj) || (scene && scene.meta && NS.createSiteProjector ? NS.createSiteProjector(scene.meta.lng, scene.meta.lat) : null);
    if (!proj) return;
    const features = tracedList.map((b, idx) => {
      const ring = b.outer.map(pt => {
        const [lng, lat] = proj.toLngLat(pt[0], pt[1]);
        return [Math.round(lng * 1e7) / 1e7, Math.round(lat * 1e7) / 1e7];
      });
      if (ring.length) ring.push(ring[0].slice());
      return {
        type: "Feature",
        properties: {
          id: idx + 1,
          name: b.name || `自绘建筑-${idx + 1}`,
          floors: b.floors,
          height: b.height,
          use: b.use || "res",
          source: "LandNap-Traced"
        },
        geometry: {
          type: "Polygon",
          coordinates: [ring]
        }
      };
    });
    const fc = {
      type: "FeatureCollection",
      name: (scene && scene.meta && scene.meta.name) || "LandNap_Traced_Buildings",
      features
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const safeName = String((scene && scene.meta && scene.meta.name) || "site").replace(/[^\w\u4e00-\u9fa5-]+/g, "_");
    a.download = `${safeName}_traced_buildings.geojson`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  NS.mountBuildingTracer = function mountBuildingTracer(hostEl, scene, onApply) {
    if (!hostEl || !scene) return;
    if (hostEl._trAbort) hostEl._trAbort.abort();
    const ac = new AbortController();
    hostEl._trAbort = ac;

    const radiusM = (scene.meta && scene.meta.radius) || 600;
    const rasterRadM = scene.googleRasterRadiusM || radiusM;
    const existingBldgs = (scene.buildings || []).filter(b => !b.traced);
    let traced = cloneTracedList(scene.buildings);

    let tool = "rect3";     // "rect3" | "poly" | "select" | "pan"
    let bgType = (scene.rawSatUrl || scene.googleSatUrl) ? "sat" : "street";
    let bgOpacity = 0.92;
    let draftFloors = 28;
    let draftUse = "res";
    let draftName = "";
    let selectedIdx = -1;

    // 3-pt rectangle & polygon state in world meters
    let rectPts = [];
    let polyPts = [];
    let cursorM = [0, 0];
    let hasCursor = false;

    // View camera in tracer canvas (zoom-to-cursor + pan)
    let zoom = 1.05;
    let panX = 0, panY = 0; // world center in meters
    let cssW = 860, cssH = 540;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    let satImg = null, streetImg = null;
    if (scene.rawSatUrl || scene.googleSatUrl) {
      const im = new Image();
      im.onload = () => { satImg = im; draw(); };
      im.src = scene.rawSatUrl || scene.googleSatUrl;
    }
    if (scene.googleStreetUrl) {
      const im2 = new Image();
      im2.onload = () => { streetImg = im2; draw(); };
      im2.src = scene.googleStreetUrl;
    }

    const satLabel = scene.satProvider ? `🛰️ ${scene.satProvider}` : "🛰️ 原彩高清卫星";

    hostEl.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <!-- Toolbar Row 1: Tools + Properties -->
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:12px;background:var(--bg-surface);border:1px solid var(--border);">
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
            <button class="dl-chip active" data-tr-tool="rect3">▭ 三点矩形（推荐）</button>
            <button class="dl-chip" data-tr-tool="poly">⬠ 自由多边形</button>
            <button class="dl-chip" data-tr-tool="select">🗑️ 点选编辑/删除</button>
            <button class="dl-chip" data-tr-tool="pan">✋ 拖动画布</button>
            <button class="dl-chip" id="btnTrUndo">↩ 撤销</button>
            <button class="dl-chip" id="btnTrDelSel" style="display:none;color:#fca5a5;border-color:rgba(239,68,68,0.45);">删除选中</button>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px;">
            <div style="display:flex;gap:4px;">
              <button class="dl-chip active" data-tr-bg="sat">${satLabel}</button>
              <button class="dl-chip" data-tr-bg="street">🗺️ 街道详图</button>
            </div>
            <label style="display:inline-flex;align-items:center;gap:5px;color:var(--text-2);font-size:11.5px;">
              底图亮度
              <input type="range" id="rngTrBgOp" min="35" max="100" value="92" style="width:68px;accent-color:var(--red);" />
            </label>
            <button class="dl-chip" id="btnTrZoomOut">−</button>
            <button class="dl-chip" id="btnTrZoomReset">重置</button>
            <button class="dl-chip" id="btnTrZoomIn">+</button>
          </div>
        </div>

        <!-- Toolbar Row 2: Height / Use / Name Props -->
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:8px 12px;border-radius:12px;background:rgba(255,255,255,0.03);border:1px solid var(--border);font-size:12px;">
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="color:var(--text-2);">楼层:</span>
            <input type="number" id="inpTrFloors" min="1" max="60" value="${draftFloors}"
              style="width:54px;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:8px;padding:4px 8px;color:#fff;font-family:var(--font-mono);font-size:12px;"/>
            <span id="lblTrHeight" class="mono" style="color:var(--text-2);font-size:11.5px;">(${Math.round(draftFloors * 3.1)} m)</span>
            <button class="dl-chip" data-tr-preset="2,res">2层村屋</button>
            <button class="dl-chip" data-tr-preset="4,ind">4层厂房</button>
            <button class="dl-chip" data-tr-preset="12,res">12层小高层</button>
            <button class="dl-chip active" data-tr-preset="28,res">28层高层</button>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span style="color:var(--text-2);">功能:</span>
            <select id="selTrUse" style="background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:8px;padding:4px 8px;color:#fff;font-size:12px;">
              <option value="res" selected>住宅 (小区楼栋)</option>
              <option value="ind">工业厂房 / 仓库</option>
              <option value="com">商业 / 市场</option>
              <option value="pub">公建 / 学校 / 医院</option>
              <option value="off">办公研发</option>
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex:1;min-width:160px;">
            <span style="color:var(--text-2);">名称:</span>
            <input type="text" id="inpTrName" placeholder="如：时代香海北岸（可选）"
              style="flex:1;background:var(--bg-surface);border:1px solid var(--border-strong);border-radius:8px;padding:4px 10px;color:#fff;font-size:12px;outline:none;"/>
          </div>
        </div>

        <!-- Interactive Canvas -->
        <div id="trCanvasBox" style="position:relative;width:100%;height:500px;border-radius:14px;overflow:hidden;border:1px solid var(--border-strong);background:#0f131a;">
          <canvas id="trCanvas" style="width:100%;height:100%;display:block;cursor:crosshair;"></canvas>
          <div id="trTipBadge" style="position:absolute;top:10px;left:10px;background:rgba(12,15,22,0.86);backdrop-filter:blur(6px);padding:6px 12px;border-radius:9px;font-size:11.5px;color:#e4e4e7;border:1px solid rgba(255,255,255,0.12);pointer-events:none;">
            矩形描边：依次点击 ①角点 → ②沿外墙定长与朝向 → ③垂直拉出宽度 · 滚轮缩放 · 右键/空格拖拽平移
          </div>
          <div style="position:absolute;bottom:10px;left:10px;background:rgba(12,15,22,0.86);padding:5px 11px;border-radius:9px;font-size:11px;color:#d4d4d8;pointer-events:none;display:flex;gap:12px;">
            <span><i style="display:inline-block;width:10px;height:10px;background:rgba(56,189,248,0.45);border:1px solid #38bdf8;margin-right:4px;vertical-align:-1px;"></i>已有开源建筑 (${existingBldgs.length})</span>
            <span id="trCountLegend"><i style="display:inline-block;width:10px;height:10px;background:rgba(229,57,53,0.45);border:1px solid #e53935;margin-right:4px;vertical-align:-1px;"></i>自绘补全建筑 (${traced.length})</span>
          </div>
        </div>

        <!-- Footer Bar -->
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding-top:2px;">
          <div style="display:flex;gap:8px;align-items:center;">
            <button class="mtn-pill-ghost" id="btnTrClear">清空自绘建筑</button>
            <button class="mtn-pill-ghost" id="btnTrExportGeo">💾 导出 .GeoJSON 存档</button>
            <span id="trStatusMsg" style="font-size:12px;color:var(--text-2);"></span>
          </div>
          <button class="pill-btn red" id="btnTrApply" style="height:36px;padding:0 20px;">✅ 同步应用到全站（01–08）</button>
        </div>
      </div>
    `;

    const box = hostEl.querySelector("#trCanvasBox");
    const cvs = hostEl.querySelector("#trCanvas");
    const ctx = cvs.getContext("2d");
    const tipEl = hostEl.querySelector("#trTipBadge");
    const countLegEl = hostEl.querySelector("#trCountLegend");
    const statusMsgEl = hostEl.querySelector("#trStatusMsg");
    const inpFloors = hostEl.querySelector("#inpTrFloors");
    const lblHeight = hostEl.querySelector("#lblTrHeight");
    const selUse = hostEl.querySelector("#selTrUse");
    const inpName = hostEl.querySelector("#inpTrName");
    const btnDelSel = hostEl.querySelector("#btnTrDelSel");

    function basePxPerM() {
      return (Math.min(cssW, cssH) * 0.45) / radiusM;
    }
    function m2c(mx, my) {
      const ppm = basePxPerM() * zoom;
      return [cssW * 0.5 + (mx - panX) * ppm, cssH * 0.5 + (my - panY) * ppm];
    }
    function c2m(px, py) {
      const ppm = basePxPerM() * zoom;
      return [panX + (px - cssW * 0.5) / ppm, panY + (py - cssH * 0.5) / ppm];
    }

    function compute3PtRect(p0, p1, p2) {
      const vx = p1[0] - p0[0], vy = p1[1] - p0[1];
      const len = Math.hypot(vx, vy);
      if (len < 1.5) return null;
      const ux = vx / len, uy = vy / len;
      const nx = -uy, ny = ux;
      const depth = (p2[0] - p1[0]) * nx + (p2[1] - p1[1]) * ny;
      const ox = nx * depth, oy = ny * depth;
      return {
        pts: [p0, p1, [p1[0] + ox, p1[1] + oy], [p0[0] + ox, p0[1] + oy]],
        lenM: len,
        widM: Math.abs(depth)
      };
    }

    function updateUiCounts() {
      if (countLegEl) {
        countLegEl.innerHTML = `<i style="display:inline-block;width:10px;height:10px;background:rgba(229,57,53,0.45);border:1px solid #e53935;margin-right:4px;vertical-align:-1px;"></i>自绘补全建筑 (${traced.length})`;
      }
      if (btnDelSel) btnDelSel.style.display = (selectedIdx >= 0 && selectedIdx < traced.length) ? "inline-flex" : "none";
      const msg = {
        rect3: rectPts.length === 0 ? "矩形描边：点击第 1 个角点 · 滚轮缩放 · 右键/空格拖动平移"
             : rectPts.length === 1 ? "移动鼠标点击第 2 个角点（确定屋顶长边朝向）"
             : "垂直移动鼠标点击第 3 次（拉出屋顶宽度即可成楼）",
        poly: polyPts.length === 0 ? "自由多边形：依次点击建筑拐角点 · 双击或按 Enter 闭合"
            : `已点选 ${polyPts.length} 个顶点 · 双击 / 点击起点 / Enter 闭合（Esc 取消）`,
        select: selectedIdx >= 0 ? `已选中第 ${selectedIdx + 1} 栋自绘建筑（可直接改右侧层数/功能，或按 Delete 删除）`
              : "点击任意红色自绘建筑选中编辑或删除",
        pan: "左键拖动画布 · 滚轮放大缩小细节"
      }[tool];
      if (tipEl && msg) tipEl.textContent = msg;
    }

    function drawPoly(pts, fill, stroke, lw = 1.2, dash = null) {
      if (!pts || pts.length < 3) return;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const [sx, sy] = m2c(pts[i][0], pts[i][1]);
        i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) {
        if (dash) ctx.setLineDash(dash);
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
      }
      ctx.restore();
    }

    function draw() {
      if (!cvs.isConnected) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#10141c";
      ctx.fillRect(0, 0, cssW, cssH);

      // 1. Raster basemap aligned to world [-rasterRadM, +rasterRadM]
      const im = bgType === "street" ? (streetImg || satImg) : (satImg || streetImg);
      if (im) {
        const [x0, y0] = m2c(-rasterRadM, -rasterRadM);
        const [x1, y1] = m2c(rasterRadM, rasterRadM);
        ctx.save();
        ctx.globalAlpha = bgOpacity;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(im, x0, y0, x1 - x0, y1 - y0);
        ctx.restore();
      }

      // Study square & radius boundary guides
      const [bx0, by0] = m2c(-radiusM, -radiusM);
      const [bx1, by1] = m2c(radiusM, radiusM);
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.42)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
      ctx.beginPath();
      const [ccx, ccy] = m2c(0, 0);
      ctx.arc(ccx, ccy, radiusM * basePxPerM() * zoom, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 2. Existing OSM / Overture / TUM buildings (cyan outlines so gaps jump out immediately)
      for (const b of existingBldgs) {
        if (!b.outer || b.outer.length < 3) continue;
        drawPoly(b.outer, "rgba(56, 189, 248, 0.16)", "rgba(56, 189, 248, 0.72)", 1.0);
      }

      // 3. User-traced buildings
      traced.forEach((b, idx) => {
        const sel = idx === selectedIdx;
        drawPoly(
          b.outer,
          sel ? "rgba(251, 191, 36, 0.36)" : "rgba(229, 57, 53, 0.30)",
          sel ? "#fbbf24" : "#e53935",
          sel ? 2.4 : 1.7
        );
        const [lx, ly] = m2c(b.cx, b.cy);
        const label = b.name ? `${b.name} · ${b.floors}层` : `${b.floors}层 (${Math.round(b.height)}m)`;
        ctx.save();
        ctx.font = "700 11px Inter, 'Noto Sans SC', sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(15,18,25,0.85)";
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = sel ? "#fde68a" : "#ffffff";
        ctx.fillText(label, lx, ly);
        ctx.restore();
      });

      // 4. Live Sketch Preview
      if (tool === "rect3" && rectPts.length > 0 && hasCursor) {
        if (rectPts.length === 1) {
          const [ax, ay] = m2c(rectPts[0][0], rectPts[0][1]);
          const [bx, by] = m2c(cursorM[0], cursorM[1]);
          const len = Math.hypot(cursorM[0] - rectPts[0][0], cursorM[1] - rectPts[0][1]);
          ctx.save();
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
          ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.2; ctx.stroke();
          ctx.beginPath(); ctx.arc(ax, ay, 4.5, 0, Math.PI * 2); ctx.fillStyle = "#fbbf24"; ctx.fill();
          ctx.font = "700 11px 'JetBrains Mono', monospace";
          ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 3;
          ctx.strokeText(`${len.toFixed(1)} m`, (ax + bx) * 0.5, (ay + by) * 0.5 - 10);
          ctx.fillStyle = "#fde68a";
          ctx.fillText(`${len.toFixed(1)} m`, (ax + bx) * 0.5, (ay + by) * 0.5 - 10);
          ctx.restore();
        } else if (rectPts.length === 2) {
          const rec = compute3PtRect(rectPts[0], rectPts[1], cursorM);
          if (rec) {
            drawPoly(rec.pts, "rgba(251, 191, 36, 0.28)", "#fbbf24", 2.0, [4, 3]);
            const [cxP, cyP] = m2c(cursorM[0], cursorM[1]);
            ctx.save();
            ctx.font = "700 11px 'JetBrains Mono', monospace";
            ctx.strokeStyle = "rgba(0,0,0,0.85)"; ctx.lineWidth = 3;
            const dimTxt = `${rec.lenM.toFixed(1)} × ${rec.widM.toFixed(1)} m`;
            ctx.strokeText(dimTxt, cxP + 12, cyP - 12);
            ctx.fillStyle = "#fde68a";
            ctx.fillText(dimTxt, cxP + 12, cyP - 12);
            ctx.restore();
          }
        }
      } else if (tool === "poly" && polyPts.length > 0) {
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i < polyPts.length; i++) {
          const [sx, sy] = m2c(polyPts[i][0], polyPts[i][1]);
          i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy);
        }
        if (hasCursor) {
          const [cxP, cyP] = m2c(cursorM[0], cursorM[1]);
          ctx.lineTo(cxP, cyP);
        }
        ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 2.0; ctx.stroke();
        for (let i = 0; i < polyPts.length; i++) {
          const [sx, sy] = m2c(polyPts[i][0], polyPts[i][1]);
          ctx.beginPath(); ctx.arc(sx, sy, i === 0 ? 5.5 : 3.5, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? "#ef4444" : "#fbbf24"; ctx.fill();
        }
        ctx.restore();
      }
    }

    function commitPoly(pts) {
      if (!pts || pts.length < 3) return;
      const b = makeBuildingObj(pts, { floors: draftFloors, use: draftUse, name: draftName });
      traced.push(b);
      selectedIdx = -1; // keep just-drawn building independent from next building's height/name edits
      if (statusMsgEl) statusMsgEl.textContent = `已添加第 ${traced.length} 栋（${b.floors}层 · 占地 ${b.area} m²），可继续描下一栋或点击右下角同步应用`;
      updateUiCounts();
      draw();
    }

    function resize() {
      if (!box.isConnected) return;
      const r = box.getBoundingClientRect();
      if (r.width < 30 || r.height < 30) return;
      cssW = Math.floor(r.width);
      cssH = Math.floor(r.height);
      cvs.width = Math.round(cssW * dpr);
      cvs.height = Math.round(cssH * dpr);
      draw();
    }

    // Pan + Sketch interaction
    let panPtr = null;
    let spaceHeld = false;

    cvs.addEventListener("contextmenu", e => e.preventDefault());
    cvs.addEventListener("wheel", e => {
      e.preventDefault();
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const [wxBefore, wyBefore] = c2m(px, py);
      const factor = e.deltaY < 0 ? 1.18 : 0.85;
      zoom = Math.max(0.65, Math.min(8.5, zoom * factor));
      const ppmAfter = basePxPerM() * zoom;
      panX = wxBefore - (px - cssW * 0.5) / ppmAfter;
      panY = wyBefore - (py - cssH * 0.5) / ppmAfter;
      draw();
    }, { passive: false });

    cvs.addEventListener("mousedown", e => {
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (e.button === 1 || e.button === 2 || spaceHeld || tool === "pan") {
        panPtr = { lx: e.clientX, ly: e.clientY };
        cvs.style.cursor = "grabbing";
        return;
      }
      const [mx, my] = c2m(px, py);
      cursorM = [mx, my];
      hasCursor = true;

      if (tool === "rect3") {
        if (rectPts.length === 0) {
          rectPts.push([mx, my]);
        } else if (rectPts.length === 1) {
          if (Math.hypot(mx - rectPts[0][0], my - rectPts[0][1]) >= 2) rectPts.push([mx, my]);
        } else if (rectPts.length === 2) {
          const rec = compute3PtRect(rectPts[0], rectPts[1], [mx, my]);
          rectPts = [];
          if (rec && rec.widM >= 1.5 && rec.lenM >= 1.5) commitPoly(rec.pts);
        }
        updateUiCounts(); draw();
      } else if (tool === "poly") {
        if (polyPts.length >= 3) {
          const [p0x, p0y] = m2c(polyPts[0][0], polyPts[0][1]);
          if (Math.hypot(px - p0x, py - p0y) < 12) {
            const donePts = polyPts.slice();
            polyPts = [];
            commitPoly(donePts);
            return;
          }
        }
        polyPts.push([mx, my]);
        updateUiCounts(); draw();
      } else if (tool === "select") {
        selectedIdx = -1;
        for (let i = traced.length - 1; i >= 0; i--) {
          if (pointInPoly2D(mx, my, traced[i].outer)) { selectedIdx = i; break; }
        }
        if (selectedIdx >= 0) {
          const sel = traced[selectedIdx];
          draftFloors = sel.floors;
          draftUse = sel.use;
          draftName = sel.name;
          inpFloors.value = sel.floors;
          lblHeight.textContent = `(${Math.round(sel.floors * 3.1)} m)`;
          selUse.value = sel.use;
          inpName.value = sel.name;
        }
        updateUiCounts(); draw();
      }
    });

    cvs.addEventListener("dblclick", () => {
      if (tool === "poly" && polyPts.length >= 3) {
        const donePts = polyPts.slice();
        polyPts = [];
        commitPoly(donePts);
      }
    });

    window.addEventListener("mousemove", e => {
      if (!cvs.isConnected) return;
      if (panPtr) {
        const dx = e.clientX - panPtr.lx, dy = e.clientY - panPtr.ly;
        panPtr.lx = e.clientX; panPtr.ly = e.clientY;
        const ppm = basePxPerM() * zoom;
        panX -= dx / ppm; panY -= dy / ppm;
        draw();
        return;
      }
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (px >= 0 && py >= 0 && px <= cssW && py <= cssH) {
        cursorM = c2m(px, py);
        hasCursor = true;
        if (rectPts.length > 0 || polyPts.length > 0) draw();
      }
    }, { signal: ac.signal });

    window.addEventListener("mouseup", () => {
      if (panPtr) { panPtr = null; if (cvs.isConnected) cvs.style.cursor = tool === "pan" ? "grab" : "crosshair"; }
    }, { signal: ac.signal });

    window.addEventListener("keydown", e => {
      if (!cvs.isConnected) return;
      if (e.code === "Space" && document.activeElement !== inpName) spaceHeld = true;
      if (e.key === "Escape") { rectPts = []; polyPts = []; updateUiCounts(); draw(); }
      if (e.key === "Enter" && tool === "poly" && polyPts.length >= 3) {
        const donePts = polyPts.slice(); polyPts = []; commitPoly(donePts);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && tool === "select" && selectedIdx >= 0 && document.activeElement !== inpName && document.activeElement !== inpFloors) {
        traced.splice(selectedIdx, 1); selectedIdx = -1; updateUiCounts(); draw();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (traced.length) { traced.pop(); selectedIdx = -1; updateUiCounts(); draw(); }
      }
    }, { signal: ac.signal });
    window.addEventListener("keyup", e => { if (e.code === "Space") spaceHeld = false; }, { signal: ac.signal });

    // Tool & BG controls
    hostEl.querySelectorAll("[data-tr-tool]").forEach(btn => {
      btn.onclick = () => {
        tool = btn.dataset.trTool;
        rectPts = []; polyPts = [];
        cvs.style.cursor = tool === "pan" ? "grab" : tool === "select" ? "pointer" : "crosshair";
        hostEl.querySelectorAll("[data-tr-tool]").forEach(b => b.classList.toggle("active", b === btn));
        updateUiCounts(); draw();
      };
    });
    hostEl.querySelectorAll("[data-tr-bg]").forEach(btn => {
      btn.onclick = () => {
        bgType = btn.dataset.trBg;
        hostEl.querySelectorAll("[data-tr-bg]").forEach(b => b.classList.toggle("active", b === btn));
        draw();
      };
    });
    hostEl.querySelector("#rngTrBgOp").oninput = e => { bgOpacity = parseInt(e.target.value, 10) / 100; draw(); };
    hostEl.querySelector("#btnTrZoomIn").onclick = () => { zoom = Math.min(8.5, zoom * 1.28); draw(); };
    hostEl.querySelector("#btnTrZoomOut").onclick = () => { zoom = Math.max(0.65, zoom * 0.78); draw(); };
    hostEl.querySelector("#btnTrZoomReset").onclick = () => { zoom = 1.05; panX = 0; panY = 0; draw(); };
    hostEl.querySelector("#btnTrUndo").onclick = () => {
      if (rectPts.length) { rectPts.pop(); draw(); return; }
      if (polyPts.length) { polyPts.pop(); draw(); return; }
      if (traced.length) { traced.pop(); selectedIdx = -1; updateUiCounts(); draw(); }
    };
    btnDelSel.onclick = () => {
      if (selectedIdx >= 0 && selectedIdx < traced.length) {
        traced.splice(selectedIdx, 1); selectedIdx = -1; updateUiCounts(); draw();
      }
    };

    const syncSelectedProps = () => {
      if (selectedIdx >= 0 && traced[selectedIdx]) {
        traced[selectedIdx] = makeBuildingObj(traced[selectedIdx].outer, { floors: draftFloors, use: draftUse, name: draftName });
        draw();
      }
    };
    inpFloors.oninput = () => {
      draftFloors = Math.max(1, Math.min(80, parseInt(inpFloors.value, 10) || 1));
      lblHeight.textContent = `(${Math.round(draftFloors * 3.1)} m)`;
      syncSelectedProps();
    };
    selUse.onchange = () => { draftUse = selUse.value; syncSelectedProps(); };
    inpName.oninput = () => { draftName = inpName.value; syncSelectedProps(); };
    hostEl.querySelectorAll("[data-tr-preset]").forEach(btn => {
      btn.onclick = () => {
        const [fl, u] = btn.dataset.trPreset.split(",");
        draftFloors = parseInt(fl, 10);
        draftUse = u;
        inpFloors.value = draftFloors;
        lblHeight.textContent = `(${Math.round(draftFloors * 3.1)} m)`;
        selUse.value = draftUse;
        hostEl.querySelectorAll("[data-tr-preset]").forEach(b => b.classList.toggle("active", b === btn));
        syncSelectedProps();
      };
    });

    hostEl.querySelector("#btnTrClear").onclick = () => {
      traced = []; rectPts = []; polyPts = []; selectedIdx = -1;
      if (statusMsgEl) statusMsgEl.textContent = "已清空当前列表，点击「同步应用」即可更新全站";
      updateUiCounts(); draw();
    };
    hostEl.querySelector("#btnTrExportGeo").onclick = () => exportTracedGeoJson(traced, scene);
    hostEl.querySelector("#btnTrApply").onclick = () => {
      if (typeof onApply === "function") onApply(cloneTracedList(traced));
    };

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => resize());
      ro.observe(box);
      ac.signal.addEventListener("abort", () => ro.disconnect());
    }
    updateUiCounts();
    requestAnimationFrame(resize);
    setTimeout(resize, 120);
  };

  NS.TRACER_UTILS = { makeBuildingObj, cloneTracedList, exportTracedGeoJson };
})(window.LandNap);
