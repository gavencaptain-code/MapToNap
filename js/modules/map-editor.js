window.LandNap = window.LandNap || {};

(function (NS) {
  // Interactive Canvas2D Google Earth Hybrid + Smooth Redline + Building Supplement Editor
  NS.mountMapEditor = function (container, appState, onSceneUpdated) {
    const scene = appState.scene;
    let mode = "pan"; // pan | redline | add_bldg
    let camX = 0, camY = 0, zoom = 1.0;
    let draftPts = [];
    let dragVertIdx = -1;
    let isPanning = false, lastMouse = [0, 0];
    let bldgStart = null, bldgCurr = null;
    let newFloors = 6, newUse = "commercial";
    let bleachVal = Math.round((appState.bleachAmount ?? 0.52) * 100);
    let showSat = true;

    let satImg = null;
    function reloadSatImg() {
      if (scene.satDataUrl) {
        const im = new Image();
        im.onload = () => { satImg = im; draw(); };
        im.src = scene.satDataUrl;
      } else {
        satImg = null;
      }
    }
    reloadSatImg();

    container.innerHTML = `
      <div class="map-editor-wrap" id="geEditorWrap">
        <canvas class="map-editor-canvas" id="geEditorCanvas"></canvas>
        <div class="map-hud">
          <button class="btn btn-sm active" data-mode="pan">✋ 漫游/拖拽红线顶点</button>
          <button class="btn btn-sm" data-mode="redline">✏️ 重新绘制平滑红线</button>
          <button class="btn btn-sm" data-mode="add_bldg">🏢 框选补绘缺失建筑</button>
          <span style="border-left:1px solid var(--border);margin:0 4px;"></span>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#d5dce6;">
            <input type="checkbox" id="geToggleSat" checked/> Google Earth 底图
          </label>
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#d5dce6;">
            白化度 <input type="range" id="geBleachRange" min="0" max="85" value="${bleachVal}" style="width:78px;"/>
            <span id="geBleachLabel" style="font-family:var(--font-mono);color:var(--accent);">${bleachVal}%</span>
          </label>
          <span id="bldgOptsSpan" style="display:none;align-items:center;gap:6px;">
            层数:<input type="number" id="newBldgFloors" value="6" min="1" max="50" style="width:46px;background:#1b1f28;color:#fff;border:1px solid var(--border);border-radius:4px;padding:2px 4px;"/>
            业态:<select id="newBldgUse" class="preset-select" style="padding:2px 6px;">
              <option value="commercial">商业文旅</option>
              <option value="residential">居住住宅</option>
              <option value="heritage">传统村落</option>
              <option value="education">文教公服</option>
              <option value="industrial">产业研发</option>
            </select>
          </span>
          <button class="btn btn-sm" id="btnFinishPoly" style="display:none;background:#16a34a;border-color:#16a34a;color:#fff;">✔ 完成红线闭合</button>
          <label class="btn btn-sm" style="cursor:pointer;">
            📷 上传 Google Earth 截图 <input type="file" id="inpGeUpload" accept="image/*" style="display:none;"/>
          </label>
          <label class="btn btn-sm" style="cursor:pointer;">
            📂 导入 GeoJSON/KML <input type="file" id="inpGeoJson" accept=".json,.geojson,.kml" style="display:none;"/>
          </label>
          <button class="btn btn-sm btn-primary" id="btnSyncScene">⚡ 同步更新全量百图</button>
        </div>
        <div style="position:absolute;bottom:12px;left:14px;background:rgba(12,14,18,0.86);padding:6px 12px;border-radius:8px;border:1px solid var(--border);font-size:11.5px;color:var(--text-muted);" id="geHintBar">
          提示：滚轮缩放地图 · 在【漫游】模式下可直接拖拽红线白色圆点微调圆角边界 · 实时计算红线亩数：<strong style="color:#fff;" id="liveMuText">${scene.meta.siteAreaMu} 亩 (${scene.meta.siteAreaM2} m²)</strong>
        </div>
      </div>
    `;

    const wrap = container.querySelector("#geEditorWrap");
    const cvs = container.querySelector("#geEditorCanvas");
    const ctx = cvs.getContext("2d");

    function resize() {
      const rect = wrap.getBoundingClientRect();
      cvs.width = Math.max(640, rect.width);
      cvs.height = Math.max(480, rect.height);
      draw();
    }

    function pxPerM() {
      return ((Math.min(cvs.width, cvs.height) * 0.43) / (scene.meta.radius || 600)) * zoom;
    }
    function m2c(mx, my) {
      const s = pxPerM();
      return [cvs.width / 2 + (mx - camX) * s, cvs.height / 2 + (my - camY) * s];
    }
    function c2m(px, py) {
      const s = pxPerM();
      return [camX + (px - cvs.width / 2) / s, camY + (py - cvs.height / 2) / s];
    }

    function recalcSiteArea() {
      const sb = scene.siteBoundary;
      let a = 0;
      for (let i = 0, j = sb.length - 1; i < sb.length; j = i++) a += sb[j][0] * sb[i][1] - sb[i][0] * sb[j][1];
      scene.meta.siteAreaM2 = Math.round(Math.abs(a) * 0.5);
      scene.meta.siteAreaMu = Math.round((scene.meta.siteAreaM2 / 666.67) * 10) / 10;
      const el = container.querySelector("#liveMuText");
      if (el) el.textContent = `${scene.meta.siteAreaMu} 亩 (${scene.meta.siteAreaM2} m²)`;
    }

    function drawSmoothPoly2D(pts, ratio = 0.22) {
      if (!pts || pts.length < 3) return;
      const sp = pts.map(p => m2c(p[0], p[1]));
      const n = sp.length;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const p0 = sp[(i - 1 + n) % n], p1 = sp[i], p2 = sp[(i + 1) % n];
        const ax = p1[0] - (p1[0] - p0[0]) * ratio, ay = p1[1] - (p1[1] - p0[1]) * ratio;
        const bx = p1[0] + (p2[0] - p1[0]) * ratio, by = p1[1] + (p2[1] - p1[1]) * ratio;
        if (i === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
        ctx.quadraticCurveTo(p1[0], p1[1], bx, by);
      }
      ctx.closePath();
    }

    function draw() {
      ctx.fillStyle = "#F4F6F9";
      ctx.fillRect(0, 0, cvs.width, cvs.height);

      // 1. Satellite / Google Earth Underlay + Dynamic White Veil Bleaching
      if (showSat && satImg) {
        const spanPx = scene.meta.radius * 2 * pxPerM();
        const [ox, oy] = m2c(-scene.meta.radius, -scene.meta.radius);
        ctx.drawImage(satImg, ox, oy, spanPx, spanPx);
        if (bleachVal > 0) {
          ctx.fillStyle = `rgba(250, 251, 253, ${(bleachVal / 100) * 0.72})`;
          ctx.fillRect(0, 0, cvs.width, cvs.height);
        }
      }

      // 2. Greens & Waterways
      for (const g of scene.greens) {
        ctx.beginPath();
        g.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath();
        ctx.fillStyle = "rgba(46, 175, 112, 0.35)"; ctx.fill();
      }
      for (const ww of scene.waterways) {
        ctx.beginPath();
        ww.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.strokeStyle = "rgba(14, 119, 139, 0.72)";
        ctx.lineWidth = Math.max(4, 12 * pxPerM());
        ctx.lineCap = "round"; ctx.stroke();
      }

      // 3. Roads
      for (const r of scene.roads) {
        ctx.beginPath();
        r.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.strokeStyle = r.rank <= 2 ? "#D95D1E" : "rgba(100,116,139,0.65)";
        ctx.lineWidth = r.rank <= 2 ? 3.2 : 1.3;
        ctx.stroke();
      }

      // 4. Buildings
      for (const b of scene.buildings) {
        ctx.beginPath();
        b.pts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.closePath();
        ctx.fillStyle = b.use === "commercial" ? "rgba(232,65,58,0.62)" : b.use === "heritage" ? "rgba(217,119,6,0.62)" : "rgba(51,65,85,0.52)";
        ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.7; ctx.stroke();
      }

      // 5. Smooth Site Redline + Editable Vertex Handles
      drawSmoothPoly2D(scene.siteBoundary, 0.22);
      ctx.fillStyle = "rgba(232, 65, 58, 0.20)"; ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4.6; ctx.stroke();
      ctx.strokeStyle = "#E8413A"; ctx.lineWidth = 2.6; ctx.stroke();

      scene.siteBoundary.forEach((p) => {
        const [vx, vy] = m2c(p[0], p[1]);
        ctx.beginPath(); ctx.arc(vx, vy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff"; ctx.fill();
        ctx.strokeStyle = "#E8413A"; ctx.lineWidth = 2.2; ctx.stroke();
      });

      // Draft redline polygon in progress
      if (mode === "redline" && draftPts.length > 0) {
        ctx.beginPath();
        draftPts.forEach((p, i) => { const [x, y] = m2c(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
        ctx.strokeStyle = "#16A34A"; ctx.lineWidth = 2.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
        for (const p of draftPts) {
          const [x, y] = m2c(p[0], p[1]);
          ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fillStyle = "#16A34A"; ctx.fill();
        }
      }

      // Draft rectangle building in progress
      if (mode === "add_bldg" && bldgStart && bldgCurr) {
        const [x1, y1] = m2c(bldgStart[0], bldgStart[1]);
        const [x2, y2] = m2c(bldgCurr[0], bldgCurr[1]);
        ctx.fillStyle = "rgba(37, 99, 235, 0.35)";
        ctx.strokeStyle = "#2563EB"; ctx.lineWidth = 2;
        ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
        ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      }
    }

    // Mode Buttons
    container.querySelectorAll("[data-mode]").forEach(btn => {
      btn.addEventListener("click", () => {
        mode = btn.dataset.mode;
        draftPts = []; bldgStart = null; bldgCurr = null;
        container.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("active", b === btn));
        container.querySelector("#btnFinishPoly").style.display = mode === "redline" ? "inline-flex" : "none";
        container.querySelector("#bldgOptsSpan").style.display = mode === "add_bldg" ? "inline-flex" : "none";
        draw();
      });
    });

    container.querySelector("#btnFinishPoly").addEventListener("click", () => {
      if (draftPts.length >= 3) {
        scene.siteBoundary = draftPts.slice();
        draftPts = [];
        recalcSiteArea();
        draw();
      }
    });

    container.querySelector("#geToggleSat").addEventListener("change", e => { showSat = e.target.checked; draw(); });
    container.querySelector("#geBleachRange").addEventListener("input", e => {
      bleachVal = parseInt(e.target.value, 10);
      appState.bleachAmount = bleachVal / 100;
      container.querySelector("#geBleachLabel").textContent = bleachVal + "%";
      draw();
    });
    container.querySelector("#newBldgFloors").addEventListener("change", e => { newFloors = Math.max(1, parseInt(e.target.value || "6", 10)); });
    container.querySelector("#newBldgUse").addEventListener("change", e => { newUse = e.target.value; });

    // Upload custom Google Earth image & bleach into scene.satDataUrl
    container.querySelector("#inpGeUpload").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        scene.satDataUrl = reader.result;
        reloadSatImg();
      };
      reader.readAsDataURL(f);
    });

    // Import GeoJSON or KML site boundary
    container.querySelector("#inpGeoJson").addEventListener("change", e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const txt = String(reader.result);
          let coords = [];
          if (f.name.toLowerCase().endsWith(".kml")) {
            const m = txt.match(/<coordinates>([\s\S]*?)<\/coordinates>/i);
            if (m) coords = m[1].trim().split(/\s+/).map(s => s.split(",").map(Number)).filter(a => a.length >= 2);
          } else {
            const js = JSON.parse(txt);
            const feat = js.features ? js.features[0] : js;
            const g = feat.geometry || feat;
            coords = g.type === "Polygon" ? g.coordinates[0] : g.type === "MultiPolygon" ? g.coordinates[0][0] : [];
          }
          if (coords.length >= 3) {
            scene.siteBoundary = coords.slice(0, -1).map(([lng, lat]) => NS.lngLatToMeters(lng, lat, scene.meta.lng, scene.meta.lat));
            recalcSiteArea(); draw();
          }
        } catch (err) { alert("文件解析失败，请确认是有效的 GeoJSON 或 KML 多边形文件。"); }
      };
      reader.readAsText(f);
    });

    container.querySelector("#btnSyncScene").addEventListener("click", () => {
      recalcSiteArea();
      scene.meta.bldgCount = scene.buildings.length;
      if (onSceneUpdated) onSceneUpdated(scene);
    });

    // Canvas Pointer Events
    cvs.addEventListener("mousedown", e => {
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (mode === "pan") {
        // Check if grabbing a redline vertex handle
        const hitIdx = scene.siteBoundary.findIndex(p => {
          const [vx, vy] = m2c(p[0], p[1]);
          return Math.hypot(vx - px, vy - py) < 10;
        });
        if (hitIdx >= 0) { dragVertIdx = hitIdx; return; }
        isPanning = true; lastMouse = [px, py];
      } else if (mode === "redline") {
        draftPts.push(c2m(px, py));
        draw();
      } else if (mode === "add_bldg") {
        bldgStart = c2m(px, py); bldgCurr = bldgStart;
      }
    });

    window.addEventListener("mousemove", e => {
      if (!cvs.isConnected) return;
      const rect = cvs.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      if (dragVertIdx >= 0) {
        scene.siteBoundary[dragVertIdx] = c2m(px, py);
        recalcSiteArea(); draw();
      } else if (isPanning) {
        const s = pxPerM();
        camX -= (px - lastMouse[0]) / s;
        camY -= (py - lastMouse[1]) / s;
        lastMouse = [px, py];
        draw();
      } else if (mode === "add_bldg" && bldgStart) {
        bldgCurr = c2m(px, py);
        draw();
      }
    });

    window.addEventListener("mouseup", () => {
      dragVertIdx = -1; isPanning = false;
      if (mode === "add_bldg" && bldgStart && bldgCurr) {
        const x0 = Math.min(bldgStart[0], bldgCurr[0]), x1 = Math.max(bldgStart[0], bldgCurr[0]);
        const y0 = Math.min(bldgStart[1], bldgCurr[1]), y1 = Math.max(bldgStart[1], bldgCurr[1]);
        if (x1 - x0 > 4 && y1 - y0 > 4) {
          const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
          scene.buildings.push({
            pts, area: (x1 - x0) * (y1 - y0), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2,
            floors: newFloors, height: newFloors * 3.2, use: newUse, name: "补绘建筑"
          });
        }
        bldgStart = null; bldgCurr = null; draw();
      }
    });

    cvs.addEventListener("dblclick", () => {
      if (mode === "redline" && draftPts.length >= 3) {
        scene.siteBoundary = draftPts.slice();
        draftPts = []; recalcSiteArea(); draw();
      }
    });

    cvs.addEventListener("wheel", e => {
      e.preventDefault();
      zoom = Math.max(0.35, Math.min(4.5, zoom * (e.deltaY < 0 ? 1.14 : 0.88)));
      draw();
    }, { passive: false });

    setTimeout(resize, 30);
    window.addEventListener("resize", resize);
  };
})(window.LandNap);
