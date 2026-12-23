window.LandNap = window.LandNap || {};

(function (NS) {
  // Interactive 3D Site Studio + Real Wavefront OBJ / Binary GLB (glTF 2.0) / Rhino Python / AutoCAD DXF Exporters!
  const PRESET_LOOKS = {
    clay: { name: "石膏白模", bg: "#141923", slab: "#E8ECF2", bldg: "#FFFFFF", side: "#CBD5E1", water: "#93C5FD", green: "#DCE7DC", road: "#FFFFFF", red: "#E8413A" },
    diagram: { name: "图解分析", bg: "#10141C", slab: "#FBF7F2", bldg: "#D4CFC9", side: "#A8A29E", water: "#0E778B", green: "#C8DEC4", road: "#CF640C", red: "#D61F69" },
    comp: { name: "竞赛暖灰", bg: "#16181D", slab: "#F2EFE9", bldg: "#E7E2D8", side: "#BEB5A6", water: "#7FA6B8", green: "#B9CBB2", road: "#78716C", red: "#C83428" },
    dark: { name: "暗夜流光", bg: "#080B11", slab: "#121824", bldg: "#232F46", side: "#162032", water: "#0C3B5E", green: "#123528", road: "#F59E0B", red: "#FF5A4E" },
    vermilion: { name: "朱红焦点", bg: "#14161A", slab: "#FFFFFF", bldg: "#F1F5F9", side: "#CBD5E1", water: "#BAE6FD", green: "#DCFCE7", road: "#334155", red: "#E11D48" },
    landscape: { name: "生态景观", bg: "#0E1714", slab: "#F2F8F4", bldg: "#E2E8F0", side: "#CBD5E1", water: "#0284C7", green: "#22C55E", road: "#94A3B8", red: "#EA580C" },
    blossom: { name: "繁花森林", bg: "#18131A", slab: "#FFFBEB", bldg: "#FEF3C7", side: "#FDE68A", water: "#38BDF8", green: "#4ADE80", road: "#FDBA74", red: "#EC4899" }
  };

  // === REAL WAVEFRONT .OBJ EXPORTER ===
  function exportWavefrontObj(scene, zScale = 1.0) {
    let obj = "# LandNap 3D Site Model (.OBJ) - Units: Meters\n";
    let vIdx = 1;
    function addExtruded(pts, z0, z1) {
      if (!pts || pts.length < 3) return;
      const n = pts.length, base = vIdx;
      for (const p of pts) { obj += `v ${p[0].toFixed(3)} ${z0.toFixed(3)} ${p[1].toFixed(3)}\n`; vIdx++; }
      for (const p of pts) { obj += `v ${p[0].toFixed(3)} ${z1.toFixed(3)} ${p[1].toFixed(3)}\n`; vIdx++; }
      // Walls
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        obj += `f ${base + i} ${base + j} ${base + n + j} ${base + n + i}\n`;
      }
      // Roof face
      let roof = "f";
      for (let i = 0; i < n; i++) roof += " " + (base + n + i);
      obj += roof + "\n";
    }
    const r = scene.meta.radius;
    obj += "g BASE_SLAB\n";
    addExtruded([[-r, -r], [r, -r], [r, r], [-r, r]], -4, 0);
    obj += "g SITE_REDLINE\n";
    addExtruded(scene.siteBoundary, 0, 1.5);
    obj += "g BUILDINGS\n";
    for (const b of scene.buildings) addExtruded(b.pts, 0, (b.height || 12) * zScale);
    obj += "g PARKS_GREEN\n";
    for (const g of scene.greens) addExtruded(g.pts, 0, 0.4);

    const blob = new Blob([obj], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${scene.meta.id || "site"}_3d_model.obj`;
    a.click();
  }

  // === REAL BINARY glTF 2.0 (.GLB) EXPORTER ===
  function exportBinaryGlb(scene, zScale = 1.0) {
    const positions = [];
    const normals = [];
    function pushTri(ax, ay, az, bx, by, bz, cx, cy, cz) {
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
      normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    function extrudeToTris(pts, y0, y1) {
      if (!pts || pts.length < 3) return;
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const x0 = pts[i][0], z0 = pts[i][1], x1 = pts[j][0], z1 = pts[j][1];
        pushTri(x0, y0, z0, x1, y0, z1, x1, y1, z1);
        pushTri(x0, y0, z0, x1, y1, z1, x0, y1, z0);
      }
      for (let i = 1; i < n - 1; i++) {
        pushTri(pts[0][0], y1, pts[0][1], pts[i][0], y1, pts[i][1], pts[i + 1][0], y1, pts[i + 1][1]);
      }
    }
    const r = scene.meta.radius * 0.9;
    extrudeToTris([[-r, -r], [r, -r], [r, r], [-r, r]], -3, 0);
    for (const b of scene.buildings) extrudeToTris(b.pts, 0, (b.height || 12) * zScale);

    const posArr = new Float32Array(positions);
    const nrmArr = new Float32Array(normals);
    const vertCount = posArr.length / 3;
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < posArr.length; i += 3) {
      if (posArr[i] < minX) minX = posArr[i]; if (posArr[i] > maxX) maxX = posArr[i];
      if (posArr[i + 1] < minY) minY = posArr[i + 1]; if (posArr[i + 1] > maxY) maxY = posArr[i + 1];
      if (posArr[i + 2] < minZ) minZ = posArr[i + 2]; if (posArr[i + 2] > maxZ) maxZ = posArr[i + 2];
    }

    const posBytes = posArr.byteLength, nrmBytes = nrmArr.byteLength;
    const binLen = posBytes + nrmBytes;
    const gltf = {
      asset: { version: "2.0", generator: "LandNap GE Studio" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: "SiteUrbanMassing" }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.92, 0.93, 0.95, 1], metallicFactor: 0.05, roughnessFactor: 0.85 } }],
      buffers: [{ byteLength: binLen }],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: posBytes, target: 34962 },
        { buffer: 0, byteOffset: posBytes, byteLength: nrmBytes, target: 34962 }
      ],
      accessors: [
        { bufferView: 0, componentType: 5126, count: vertCount, type: "VEC3", min: [minX, minY, minZ], max: [maxX, maxY, maxZ] },
        { bufferView: 1, componentType: 5126, count: vertCount, type: "VEC3" }
      ]
    };
    let jsonStr = JSON.stringify(gltf);
    while (jsonStr.length % 4 !== 0) jsonStr += " ";
    const jsonBuf = new TextEncoder().encode(jsonStr);
    const totalLen = 12 + 8 + jsonBuf.byteLength + 8 + binLen;
    const out = new ArrayBuffer(totalLen);
    const dv = new DataView(out);
    dv.setUint32(0, 0x46546C67, true); // 'glTF'
    dv.setUint32(4, 2, true);
    dv.setUint32(8, totalLen, true);
    dv.setUint32(12, jsonBuf.byteLength, true);
    dv.setUint32(16, 0x4E4F534A, true); // 'JSON'
    new Uint8Array(out, 20, jsonBuf.byteLength).set(jsonBuf);
    const binHead = 20 + jsonBuf.byteLength;
    dv.setUint32(binHead, binLen, true);
    dv.setUint32(binHead + 4, 0x004E4942, true); // 'BIN\0'
    new Uint8Array(out, binHead + 8, posBytes).set(new Uint8Array(posArr.buffer));
    new Uint8Array(out, binHead + 8 + posBytes, nrmBytes).set(new Uint8Array(nrmArr.buffer));

    const blob = new Blob([out], { type: "model/gltf-binary" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${scene.meta.id || "site"}_3d_massing.glb`;
    a.click();
  }

  // === RHINO 7/8 LAYERED NURBS PYTHON BUILDER SCRIPT ===
  function exportRhinoScript(scene) {
    let py = `# -*- coding: utf-8 -*-\n# Rhino 7/8 RunPythonScript -> Instant Layered 3D Urban Model\nimport rhinoscriptsyntax as rs\n\n`;
    py += `for ly, col in [("SITE_REDLINE",(232,65,58)),("BUILDINGS",(235,238,242)),("ROADS",(120,130,145)),("WATER",(14,119,139)),("PARKS",(46,160,100))]:\n    if not rs.IsLayer(ly): rs.AddLayer(ly, col)\n\n`;
    py += `rs.CurrentLayer("SITE_REDLINE")\nrs.AddPolyline(${JSON.stringify(scene.siteBoundary.concat([scene.siteBoundary[0]]).map(p => [p[0], -p[1], 0]))})\n`;
    py += `rs.CurrentLayer("BUILDINGS")\n`;
    for (const b of scene.buildings.slice(0, 180)) {
      const ring = b.pts.concat([b.pts[0]]).map(p => [Math.round(p[0] * 10) / 10, Math.round(-p[1] * 10) / 10, 0]);
      py += `crv = rs.AddPolyline(${JSON.stringify(ring)})\nif crv:\n    srf = rs.ExtrudeCurveStraight(crv, (0,0,0), (0,0,${(b.height || 12).toFixed(1)}))\n    if srf: rs.CapPlanarHoles(srf)\n`;
    }
    const blob = new Blob([py], { type: "text/x-python;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${scene.meta.id || "site"}_rhino_3dm_builder.py`;
    a.click();
  }

  NS.mountThreeBuilder = function (container, appState) {
    const scene = appState.scene;
    let yaw = -38, pitch = 0.56, zoom = 1.0, zExag = 1.25;
    let lookKey = "clay";
    let sunHour = 14.5, sunMonth = 12;
    const layers = { terrain: true, bldg: true, road: true, walk: true, green: true, water: true, tree: true, contour: false, redline: true, shadow: true };

    container.innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 310px;gap:16px;height:calc(100vh - 148px);">
        <div class="map-editor-wrap" id="threeStageWrap">
          <canvas id="threeCanvas" class="map-editor-canvas" style="cursor:grab;"></canvas>
          <div class="map-hud">
            ${Object.entries(PRESET_LOOKS).map(([k, v]) => `<button class="btn btn-sm ${k === lookKey ? 'active' : ''}" data-look="${k}">${v.name}</button>`).join("")}
          </div>
          <div style="position:absolute;bottom:12px;left:14px;background:rgba(12,15,20,0.86);padding:6px 12px;border-radius:8px;border:1px solid var(--border);font-size:11.5px;color:var(--text-muted);">
            🖱️ 左键拖拽 360° 旋转视角 · 滚轮无级缩放 · 支持直导 SketchUp / Blender / Rhino / AutoCAD 激光切模
          </div>
        </div>

        <div style="background:var(--bg-panel);border:1px solid var(--border);border-radius:12px;padding:16px;overflow-y:auto;">
          <div class="ctrl-group">
            <div class="ctrl-label">01 · 三维图层独立开关 <span>10 LAYERS</span></div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;font-size:12px;">
              <label><input type="checkbox" data-ly="terrain" checked/> 🏔️ 三维地形底座</label>
              <label><input type="checkbox" data-ly="bldg" checked/> 🏢 建筑体块</label>
              <label><input type="checkbox" data-ly="road" checked/> 🛣️ 车行路网</label>
              <label><input type="checkbox" data-ly="walk" checked/> 🚶 慢行绿道</label>
              <label><input type="checkbox" data-ly="green" checked/> 🌳 公园绿地</label>
              <label><input type="checkbox" data-ly="water" checked/> 💧 河涌水系</label>
              <label><input type="checkbox" data-ly="tree" checked/> 🌲 乔木树阵</label>
              <label><input type="checkbox" data-ly="contour"/> ⛰️ 地形等高线</label>
              <label><input type="checkbox" data-ly="redline" checked/> 🎯 场地红线</label>
              <label><input type="checkbox" data-ly="shadow" checked/> ☀️ 太阳落影</label>
            </div>
          </div>

          <div class="ctrl-group">
            <div class="ctrl-label">02 · 太阳阴影与体量倍增 <span class="val" id="sunTimeLbl">12月 · 14:30</span></div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:4px;">月份 (1–12月)</div>
            <input type="range" id="rngMonth" min="1" max="12" step="1" value="12"/>
            <div style="font-size:11px;color:var(--text-muted);margin:6px 0 4px;">时刻 (07:00 – 17:30)</div>
            <input type="range" id="rngHour" min="7" max="17.5" step="0.25" value="14.5"/>
            <div style="font-size:11px;color:var(--text-muted);margin:6px 0 4px;">高度夸张系数 (<span id="zExagVal">1.25×</span>)</div>
            <input type="range" id="rngZExag" min="0.5" max="3.0" step="0.05" value="1.25"/>
          </div>

          <div class="ctrl-group" style="border-bottom:none;">
            <div class="ctrl-label">03 · 工程三维模型与 CAD 导出</div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button class="btn btn-primary" id="btnExpGlb">📦 导出 Binary .GLB (Blender / PPT / Web3D)</button>
              <button class="btn" id="btnExpObj">🧊 导出 Wavefront .OBJ (SketchUp / 3dsMax)</button>
              <button class="btn" id="btnExpRhino">🦏 导出 Rhino 分层实体脚本 (.PY / 3DM)</button>
              <button class="btn" id="btnExpDxf3d">📐 导出 AutoCAD 激光切模线稿 (.DXF)</button>
              <button class="btn" id="btnExp3dPng">🖼️ 导出当前视角高清渲染图 (.PNG)</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const wrap = container.querySelector("#threeStageWrap");
    const cvs = container.querySelector("#threeCanvas");
    const ctx = cvs.getContext("2d");

    function render3D() {
      const look = PRESET_LOOKS[lookKey];
      ctx.fillStyle = look.bg;
      ctx.fillRect(0, 0, cvs.width, cvs.height);

      const slabR = scene.meta.radius * 0.9;
      const span = Math.min(cvs.width, cvs.height) * 0.88 * zoom;
      const iso = NS.createIsoProjector(cvs.width / 2, cvs.height * 0.56, slabR, span, yaw, pitch, zExag);

      function poly2d(pts3, fill, stroke, lw = 0.6) {
        if (pts3.length < 3) return;
        ctx.beginPath();
        pts3.forEach((p, i) => { if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); });
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
      }

      // Base Slab
      if (layers.terrain) {
        const sb = [[-slabR, -slabR], [slabR, -slabR], [slabR, slabR], [-slabR, slabR]];
        const topS = sb.map(p => iso(p[0], p[1], 0)), botS = sb.map(p => iso(p[0], p[1], -16));
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          poly2d([botS[i], botS[j], topS[j], topS[i]], NS.shadeHex(look.slab, -0.22), "rgba(0,0,0,0.25)");
        }
        poly2d(topS, look.slab, "rgba(0,0,0,0.2)");
      }

      if (layers.green) {
        for (const g of scene.greens) {
          const pts = g.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
          poly2d(pts.map(p => iso(p[0], p[1], 0.4)), look.green, null);
        }
      }
      if (layers.water) {
        for (const ww of scene.waterways) {
          const pts = ww.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
          if (pts.length < 2) continue;
          ctx.beginPath();
          pts.forEach((p, i) => { const [x, y] = iso(p[0], p[1], 0.3); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
          ctx.strokeStyle = look.water; ctx.lineWidth = Math.max(5, 8 * zoom); ctx.lineCap = "round"; ctx.stroke();
        }
      }
      if (layers.contour) {
        for (const c of scene.terrain.contours) {
          for (const seg of c.segs) {
            const [a, b] = [iso(seg[0][0], seg[0][1], 0.5), iso(seg[1][0], seg[1][1], 0.5)];
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
            ctx.strokeStyle = "rgba(120,53,15,0.45)"; ctx.lineWidth = 1; ctx.stroke();
          }
        }
      }
      if (layers.road) {
        for (const r of scene.roads) {
          if (!layers.walk && r.rank === 5) continue;
          const pts = r.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
          if (pts.length < 2) continue;
          ctx.beginPath();
          pts.forEach((p, i) => { const [x, y] = iso(p[0], p[1], 0.6); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
          ctx.strokeStyle = r.rank === 5 ? "#16A34A" : look.road;
          ctx.lineWidth = (r.rank <= 2 ? 3.2 : 1.3) * zoom;
          ctx.stroke();
        }
      }
      if (layers.redline) {
        poly2d(scene.siteBoundary.map(p => iso(p[0], p[1], 1.2)), "rgba(232,65,58,0.22)", look.red, 2.4);
      }

      // Solar Shadows
      const decl = -23.44 * Math.cos(((sunMonth * 30 - 10) / 365) * Math.PI * 2);
      const sp = scene.climate.sunPos(decl, sunHour);
      if (layers.shadow && sp.altDeg > 3) {
        const opp = (((sp.azDeg + 180) % 360) * Math.PI) / 180;
        const lenF = 1 / Math.tan((Math.max(10, sp.altDeg) * Math.PI) / 180);
        for (const b of scene.buildings) {
          if (Math.abs(b.cx) > slabR * 0.92 || Math.abs(b.cy) > slabR * 0.92) continue;
          const shL = Math.min(95, (b.height || 12) * lenF);
          const dx = Math.sin(opp) * shL, dy = -Math.cos(opp) * shL;
          poly2d(b.pts.map(p => iso(p[0] + dx, p[1] + dy, 0.7)), "rgba(15,23,42,0.22)", null);
        }
      }

      // Depth-sorted extruded buildings
      if (layers.bldg) {
        const rad = (yaw * Math.PI) / 180;
        const sorted = scene.buildings.slice().sort((a, b) => (a.cx * Math.sin(rad) + a.cy * Math.cos(rad)) - (b.cx * Math.sin(rad) + b.cy * Math.cos(rad)));
        for (const b of sorted) {
          if (Math.abs(b.cx) > slabR * 0.92 || Math.abs(b.cy) > slabR * 0.92) continue;
          const hTop = (b.height || 12) * 1.1;
          const tP = b.pts.map(p => iso(p[0], p[1], hTop));
          const bP = b.pts.map(p => iso(p[0], p[1], 0));
          const isFocus = lookKey === "vermilion" && b.use === "commercial";
          const roofC = isFocus ? "#E11D48" : look.bldg;
          const sideC = isFocus ? "#BE123C" : look.side;
          for (let i = 0; i < b.pts.length; i++) {
            const j = (i + 1) % b.pts.length;
            const shade = tP[j][0] - tP[i][0] >= 0 ? sideC : NS.shadeHex(sideC, -0.15);
            poly2d([bP[i], bP[j], tP[j], tP[i]], shade, "rgba(0,0,0,0.18)", 0.45);
          }
          poly2d(tP, roofC, "rgba(0,0,0,0.22)", 0.55);
        }
      }

      // Trees
      if (layers.tree) {
        for (const g of scene.greens) {
          for (let k = 0; k < 8; k++) {
            const tx = (g.cx || 0) + Math.sin(k * 2.1) * 45, ty = (g.cy || 0) + Math.cos(k * 1.6) * 45;
            if (Math.abs(tx) > slabR * 0.9 || Math.abs(ty) > slabR * 0.9) continue;
            const [px, py] = iso(tx, ty, 9);
            ctx.beginPath(); ctx.arc(px, py, 5.5 * zoom, 0, Math.PI * 2);
            ctx.fillStyle = lookKey === "blossom" && k % 2 === 0 ? "#F472B6" : "#16A34A";
            ctx.fill();
          }
        }
      }
    }

    function resize() {
      const r = wrap.getBoundingClientRect();
      cvs.width = Math.max(520, r.width);
      cvs.height = Math.max(460, r.height);
      render3D();
    }

    let dragging = false, lx = 0, ly = 0;
    cvs.addEventListener("mousedown", e => { dragging = true; lx = e.clientX; ly = e.clientY; cvs.style.cursor = "grabbing"; });
    window.addEventListener("mousemove", e => {
      if (!dragging || !cvs.isConnected) return;
      yaw += (e.clientX - lx) * 0.45;
      pitch = Math.max(0.26, Math.min(0.85, pitch + (e.clientY - ly) * 0.003));
      lx = e.clientX; ly = e.clientY;
      render3D();
    });
    window.addEventListener("mouseup", () => { dragging = false; if (cvs.isConnected) cvs.style.cursor = "grab"; });
    cvs.addEventListener("wheel", e => { e.preventDefault(); zoom = Math.max(0.45, Math.min(2.8, zoom * (e.deltaY < 0 ? 1.1 : 0.9))); render3D(); }, { passive: false });

    container.querySelectorAll("[data-look]").forEach(btn => {
      btn.addEventListener("click", () => {
        lookKey = btn.dataset.look;
        container.querySelectorAll("[data-look]").forEach(b => b.classList.toggle("active", b === btn));
        render3D();
      });
    });

    container.querySelectorAll("[data-ly]").forEach(chk => {
      chk.addEventListener("change", () => { layers[chk.dataset.ly] = chk.checked; render3D(); });
    });

    function updateSunLabel() {
      const hh = Math.floor(sunHour), mm = Math.round((sunHour - hh) * 60);
      container.querySelector("#sunTimeLbl").textContent = `${sunMonth}月 · ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      render3D();
    }
    container.querySelector("#rngMonth").addEventListener("input", e => { sunMonth = parseInt(e.target.value, 10); updateSunLabel(); });
    container.querySelector("#rngHour").addEventListener("input", e => { sunHour = parseFloat(e.target.value); updateSunLabel(); });
    container.querySelector("#rngZExag").addEventListener("input", e => {
      zExag = parseFloat(e.target.value);
      container.querySelector("#zExagVal").textContent = zExag.toFixed(2) + "×";
      render3D();
    });

    container.querySelector("#btnExpGlb").addEventListener("click", () => exportBinaryGlb(scene, zExag));
    container.querySelector("#btnExpObj").addEventListener("click", () => exportWavefrontObj(scene, zExag));
    container.querySelector("#btnExpRhino").addEventListener("click", () => exportRhinoScript(scene));
    container.querySelector("#btnExpDxf3d").addEventListener("click", () => NS.exportLaserDxf(scene, `${scene.meta.id || "site"}_lasercut.dxf`));
    container.querySelector("#btnExp3dPng").addEventListener("click", () => {
      cvs.toBlob(b => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${scene.meta.id || "site"}_3d_render.png`;
        a.click();
      });
    });

    setTimeout(resize, 30);
    window.addEventListener("resize", resize);
  };
})(window.LandNap);
