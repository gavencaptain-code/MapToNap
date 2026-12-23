window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // STAGE 04 · GIS SPATIAL ANALYSIS & TERRAIN WORKBENCH
  // ============================================================================

  const STUDIES = [
    { id: "dem", code: "01", name: "地形高程与等高线", en: "DEM & Contours" },
    { id: "slope", code: "02", name: "坡度分级", en: "Slope Suitability" },
    { id: "aspect", code: "03", name: "坡向朝向", en: "Aspect Exposure" },
    { id: "buffer", code: "04", name: "水系/道路缓冲", en: "Buffer Zones" },
    { id: "kde", code: "05", name: "POI 核密度", en: "Kernel Density" },
    { id: "voronoi", code: "06", name: "设施泰森区", en: "Service Catchment" },
    { id: "height", code: "07", name: "建筑高度/密度", en: "Height & FAR" }
  ];

  const RAMPS = {
    topo: [
      [0.0, [29, 78, 137]],
      [0.18, [56, 142, 140]],
      [0.42, [130, 178, 108]],
      [0.68, [224, 188, 104]],
      [0.86, [186, 114, 72]],
      [1.0, [130, 62, 48]]
    ],
    swiss_gray: [
      [0.0, [242, 244, 247]],
      [0.35, [203, 210, 220]],
      [0.68, [120, 130, 145]],
      [1.0, [30, 36, 46]]
    ],
    hydro: [
      [0.0, [235, 247, 255]],
      [0.3, [147, 210, 240]],
      [0.65, [37, 136, 200]],
      [1.0, [15, 58, 118]]
    ],
    thermal: [
      [0.0, [246, 244, 240]],
      [0.25, [253, 212, 132]],
      [0.55, [249, 115, 22]],
      [0.82, [220, 38, 38]],
      [1.0, [127, 29, 29]]
    ]
  };

  const UNDERLAY_OPTIONS = [
    { id: "none", name: "底图：纯净 GIS 纸面" },
    { id: "tdt_ter", name: "底图：天地图地形" },
    { id: "tdt_img", name: "底图：天地图高清卫星" },
    { id: "carto_light", name: "底图：Carto 极简灰底" },
    { id: "osm_topo", name: "底图：OpenTopoMap" },
    { id: "custom_xyz", name: "底图：自定义 XYZ URL" }
  ];

  function lerpRgb(ramp, t) {
    const u = Math.max(0, Math.min(1, t));
    for (let i = 1; i < ramp.length; i++) {
      if (u <= ramp[i][0]) {
        const [t0, c0] = ramp[i - 1];
        const [t1, c1] = ramp[i];
        const f = (u - t0) / Math.max(1e-5, t1 - t0);
        return [
          Math.round(c0[0] + (c1[0] - c0[0]) * f),
          Math.round(c0[1] + (c1[1] - c0[1]) * f),
          Math.round(c0[2] + (c1[2] - c0[2]) * f)
        ];
      }
    }
    return ramp[ramp.length - 1][1];
  }

  const gridOffCvs = document.createElement("canvas");
  const gridOffCtx = gridOffCvs.getContext("2d");

  NS.mountMtnGisStudio = function (host, scene, globalStyle) {
    if (host._gisAbort) { try { host._gisAbort.abort(); } catch {} }
    const ac = new AbortController();
    host._gisAbort = ac;
    const sig = ac.signal;

    const G = NS.GIS_ENGINE;
    if (!G) {
      host.innerHTML = `<div style="padding:40px;color:#f87171;">GIS 核心计算引擎未能加载，请刷新页面重试。</div>`;
      return;
    }

    const radiusM = (scene && scene.meta && scene.meta.radius) || 600;
    const cityName = (scene && scene.meta && scene.meta.name) || "Site";
    const cityShort = cityName.split("·")[0].trim();

    const st = (NS._gisUiState = NS._gisUiState || {
      activeStudy: "dem",
      crop: (globalStyle && globalStyle.crop === "square") ? "square" : "circle",
      ramp: "topo",
      underlay: "none",
      customXyzUrl: "",
      underlayAlpha: 0.45,
      contourStepM: 2,
      hillshadeOn: true,
      bufferTarget: "water",
      bufferRings: [30, 60, 120],
      kdeBandwidth: 120,
      kdeFilter: "all",
      voronoiMode: "transit",
      heightView: "height", // height | density
      csvAsGcj: true,
      customLayers: []
    });

    // Cached analysis products per site
    let dem = null;
    let terrain = null;
    let contours = [];
    let bufferRes = null;
    let kdeRes = null;
    let voronoiRes = null;
    let heightRes = null;
    let demLoading = true;
    let underlayImg = null;
    let underlayKey = "";
    let probeInfo = "移动鼠标查看空间坐标与当前专题数值";

    const dpr = Math.min(2.5, Math.max(2, window.devicePixelRatio || 2));
    let cssW = 840, cssH = 630;

    function getExtraPoints() {
      const pts = [];
      for (const cl of st.customLayers) {
        if (!cl.visible) continue;
        for (const f of cl.features) {
          if (f.geomType === "Point") pts.push([f.pt[0], f.pt[1], Number(f.props && f.props.value) || 1, f.props && f.props.name]);
        }
      }
      return pts;
    }

    function readTdtKey() {
      try { return localStorage.getItem("landnap_tdt_key") || ""; } catch { return ""; }
    }

    function fetchUnderlayCanvas() {
      if (st.underlay === "none" || !scene || !scene.proj) {
        underlayImg = null;
        return;
      }
      const key = `${st.underlay}|${st.customXyzUrl}|${cityName}|${radiusM}`;
      if (key === underlayKey && underlayImg) return;
      underlayKey = key;

      const tdtKey = readTdtKey();
      if ((st.underlay === "tdt_ter" || st.underlay === "tdt_img") && !tdtKey) {
        underlayImg = null;
        return;
      }

      const z = radiusM <= 450 ? 16 : 15;
      const lng2t = lng => ((lng + 180) / 360) * Math.pow(2, z);
      const lat2t = lat => {
        const c = Math.max(-85, Math.min(85, lat));
        const r = (c * Math.PI) / 180;
        return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Math.pow(2, z);
      };

      const [minLng, maxLat] = scene.proj.toLngLat(-radiusM, -radiusM);
      const [maxLng, minLat] = scene.proj.toLngLat(radiusM, radiusM);
      const x0 = Math.floor(lng2t(minLng)), x1 = Math.floor(lng2t(maxLng));
      const y0 = Math.floor(lat2t(maxLat)), y1 = Math.floor(lat2t(minLat));

      const tileUrlFor = (tx, ty) => {
        if (st.underlay === "tdt_ter") return `/api/tdt-tile?T=ter_w&x=${tx}&y=${ty}&l=${z}&tk=${encodeURIComponent(tdtKey)}`;
        if (st.underlay === "tdt_img") return `/api/tdt-tile?T=img_w&x=${tx}&y=${ty}&l=${z}&tk=${encodeURIComponent(tdtKey)}`;
        if (st.underlay === "carto_light") return `https://a.basemaps.cartocdn.com/light_all/${z}/${tx}/${ty}.png`;
        if (st.underlay === "osm_topo") return `https://a.tile.opentopomap.org/${z}/${tx}/${ty}.png`;
        if (st.underlay === "custom_xyz" && st.customXyzUrl) {
          return st.customXyzUrl.replace("{z}", z).replace("{x}", tx).replace("{y}", ty);
        }
        return "";
      };

      const cols = x1 - x0 + 1, rows = y1 - y0 + 1;
      const stCvs = document.createElement("canvas");
      stCvs.width = cols * 256;
      stCvs.height = rows * 256;
      const sctx = stCvs.getContext("2d");

      const jobs = [];
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const u = tileUrlFor(tx, ty);
          if (!u) continue;
          jobs.push(new Promise(res => {
            const im = new Image();
            im.crossOrigin = "anonymous";
            im.onload = () => { sctx.drawImage(im, (tx - x0) * 256, (ty - y0) * 256, 256, 256); res(true); };
            im.onerror = () => res(false);
            im.src = u;
          }));
        }
      }
      Promise.all(jobs).then(() => {
        underlayImg = {
          canvas: stCvs,
          fx0: lng2t(minLng) - x0,
          fy0: lat2t(maxLat) - y0,
          fw: lng2t(maxLng) - lng2t(minLng),
          fh: lat2t(minLat) - lat2t(maxLat)
        };
        draw();
      });
    }

    function ensureStudyComputed() {
      if (st.activeStudy === "dem" || st.activeStudy === "slope" || st.activeStudy === "aspect") {
        if (dem && !terrain) terrain = G.computeTerrainDerivatives(dem);
        if (dem && st.activeStudy === "dem") contours = G.extractContours(dem, st.contourStepM);
      } else if (st.activeStudy === "buffer") {
        bufferRes = G.computeBufferField(scene, st.bufferTarget, 96);
      } else if (st.activeStudy === "kde") {
        kdeRes = G.computePoiKde(scene, st.kdeBandwidth, st.kdeFilter, getExtraPoints(), 96);
      } else if (st.activeStudy === "voronoi") {
        voronoiRes = G.computeVoronoiField(scene, st.voronoiMode, getExtraPoints(), 96);
      } else if (st.activeStudy === "height") {
        heightRes = G.computeBuildingChoropleth(scene, 100);
      }
    }

    function renderGridToScratch(N, pixelFn) {
      if (gridOffCvs.width !== N || gridOffCvs.height !== N) {
        gridOffCvs.width = N;
        gridOffCvs.height = N;
      }
      const img = gridOffCtx.createImageData(N, N);
      const data = img.data;
      for (let i = 0; i < N * N; i++) {
        const [r, g, b, a] = pixelFn(i);
        const o = i * 4;
        data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = a;
      }
      gridOffCtx.putImageData(img, 0, 0);
      return gridOffCvs;
    }

    // Build layout geometry metrics shared by drawing & probe
    function getGeom() {
      const mapR = Math.min(cssW * 0.36, cssH * 0.38);
      const cx = cssW * 0.44;
      const cy = cssH * 0.53;
      const scale = mapR / radiusM;
      const m2c = (mx, my) => [cx + mx * scale, cy + my * scale];
      const c2m = (px, py) => [(px - cx) / scale, (py - cy) / scale];
      return { cx, cy, mapR, scale, m2c, c2m };
    }

    function draw() {
      const cvs = host.querySelector("#gisMainCanvas");
      if (!cvs || !cvs.isConnected) return;
      const ctx = cvs.getContext("2d");
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Clean Swiss Paper Background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cssW, cssH);

      const study = STUDIES.find(s => s.id === st.activeStudy) || STUDIES[0];
      const g = getGeom();

      // Header Cartographic Metadata
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = "#e8413a";
      ctx.font = "700 11px 'JetBrains Mono', monospace";
      ctx.fillText(`GIS ${study.code} · ${study.en.toUpperCase()}`, 28, 22);

      ctx.fillStyle = "#111318";
      ctx.font = "800 22px 'Inter', 'Noto Sans SC', sans-serif";
      ctx.fillText(`${study.name} · ${cityShort}`, 28, 39);

      let subText = `${scene.meta.lat.toFixed(4)}°N, ${scene.meta.lng.toFixed(4)}°E · R=${radiusM}m`;
      if (st.activeStudy === "dem" && dem) {
        subText = `海拔 ${dem.minZ.toFixed(1)}–${dem.maxZ.toFixed(1)} m (高差 ${dem.reliefM.toFixed(1)} m) · 等高线间距 ${st.contourStepM} m · ${dem.source}`;
      } else if (st.activeStudy === "slope" && terrain) {
        const flatPct = terrain.slopeStats[0].pct + terrain.slopeStats[1].pct;
        subText = `可建设平缓坡 (<8°) 占比 ${flatPct}% · Horn 3×3 地形算法`;
      } else if (st.activeStudy === "buffer") {
        subText = `${st.bufferTarget === "water" ? "水系/河道" : "路网"}多环缓冲 (${st.bufferRings.join(" / ")} m)`;
      } else if (st.activeStudy === "kde" && kdeRes) {
        subText = `参与计算点位 ${kdeRes.count} 个 · 核密度搜索半径 ${st.kdeBandwidth} m`;
      } else if (st.activeStudy === "voronoi" && voronoiRes) {
        subText = `空间泰森服务分区 ${voronoiRes.seeds.length} 个核心设施`;
      } else if (st.activeStudy === "height" && heightRes) {
        subText = `${heightRes.bldgCount} 栋建筑 · 平均高度 ${heightRes.meanHeight} m · 最高 ${heightRes.maxHeight} m`;
      }
      ctx.fillStyle = "#64748b";
      ctx.font = "500 11.5px 'Inter', 'Noto Sans SC', sans-serif";
      ctx.fillText(subText, 28, 68);

      // Clip Map Viewport (Circle or Square)
      ctx.save();
      ctx.beginPath();
      if (st.crop === "square") {
        ctx.rect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
      } else {
        ctx.arc(g.cx, g.cy, g.mapR, 0, Math.PI * 2);
      }
      ctx.clip();

      ctx.fillStyle = "#f4f6f9";
      ctx.fillRect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);

      // Optional Draped XYZ Tile Underlay
      if (underlayImg && st.underlay !== "none") {
        ctx.save();
        ctx.globalAlpha = st.underlayAlpha;
        ctx.drawImage(
          underlayImg.canvas,
          underlayImg.fx0 * 256,
          underlayImg.fy0 * 256,
          underlayImg.fw * 256,
          underlayImg.fh * 256,
          g.cx - g.mapR,
          g.cy - g.mapR,
          g.mapR * 2,
          g.mapR * 2
        );
        ctx.restore();
      }

      // Draw Thematic Raster Layer per Study
      const ramp = RAMPS[st.ramp] || RAMPS.topo;
      const drawScratchScaled = srcCvs => {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.globalAlpha = underlayImg && st.underlay !== "none" ? 0.78 : 0.92;
        ctx.drawImage(srcCvs, g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
        ctx.restore();
      };

      if (st.activeStudy === "dem" && dem) {
        const span = Math.max(0.5, dem.maxZ - dem.minZ);
        const src = renderGridToScratch(dem.N, i => {
          const t = (dem.grid[i] - dem.minZ) / span;
          let [r, gC, b] = lerpRgb(ramp, t);
          if (st.hillshadeOn && terrain) {
            const shade = 0.62 + terrain.hillshade[i] * 0.48;
            r = Math.min(255, Math.round(r * shade));
            gC = Math.min(255, Math.round(gC * shade));
            b = Math.min(255, Math.round(b * shade));
          }
          return [r, gC, b, 255];
        });
        drawScratchScaled(src);

        // Draw Marching Squares Contours
        for (const lv of contours) {
          ctx.beginPath();
          for (const seg of lv.segs) {
            const [x1, y1] = g.m2c(seg[0][0], seg[0][1]);
            const [x2, y2] = g.m2c(seg[1][0], seg[1][1]);
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
          }
          ctx.strokeStyle = lv.isMajor ? "rgba(17,19,24,0.72)" : "rgba(17,19,24,0.28)";
          ctx.lineWidth = lv.isMajor ? 1.35 : 0.6;
          ctx.stroke();

          if (lv.isMajor && lv.labelPt) {
            const [lx, ly] = g.m2c(lv.labelPt[0], lv.labelPt[1]);
            ctx.font = "700 9.5px 'JetBrains Mono', monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.lineWidth = 3;
            ctx.strokeStyle = "rgba(255,255,255,0.88)";
            ctx.strokeText(`${lv.elev}m`, lx, ly);
            ctx.fillStyle = "#111318";
            ctx.fillText(`${lv.elev}m`, lx, ly);
          }
        }
      } else if (st.activeStudy === "slope" && terrain) {
        const src = renderGridToScratch(dem.N, i => {
          const sl = terrain.slopeDeg[i];
          if (sl < 3) return [34, 197, 94, 215];
          if (sl < 8) return [132, 204, 22, 225];
          if (sl < 15) return [234, 179, 8, 235];
          if (sl < 25) return [249, 115, 22, 240];
          return [239, 68, 68, 245];
        });
        drawScratchScaled(src);
      } else if (st.activeStudy === "aspect" && terrain) {
        const src = renderGridToScratch(dem.N, i => {
          const asp = terrain.aspectDeg[i];
          if (asp < 0) return [226, 232, 240, 200];
          if (asp >= 337.5 || asp < 22.5) return [56, 189, 248, 225];
          if (asp < 67.5) return [96, 165, 250, 225];
          if (asp < 112.5) return [129, 140, 248, 225];
          if (asp < 157.5) return [245, 158, 11, 225];
          if (asp < 202.5) return [239, 68, 68, 230];
          if (asp < 247.5) return [251, 146, 60, 225];
          if (asp < 292.5) return [250, 204, 21, 225];
          return [45, 212, 191, 225];
        });
        drawScratchScaled(src);
      } else if (st.activeStudy === "buffer" && bufferRes) {
        const [r1, r2, r3] = st.bufferRings;
        const src = renderGridToScratch(bufferRes.N, i => {
          const d = bufferRes.distGrid[i];
          if (d <= r1) return [232, 65, 58, 190];
          if (d <= r2) return [249, 115, 22, 145];
          if (d <= r3) return [250, 204, 21, 105];
          return [241, 245, 249, 30];
        });
        drawScratchScaled(src);
      } else if (st.activeStudy === "kde" && kdeRes) {
        const thermalRamp = RAMPS.thermal;
        const src = renderGridToScratch(kdeRes.N, i => {
          const v = kdeRes.grid[i];
          if (v < 0.04) return [245, 246, 248, 20];
          const [r, gC, b] = lerpRgb(thermalRamp, v);
          return [r, gC, b, Math.round(70 + v * 175)];
        });
        drawScratchScaled(src);
      } else if (st.activeStudy === "voronoi" && voronoiRes) {
        const palette = [
          [59, 130, 246], [16, 185, 129], [245, 158, 11], [239, 68, 68],
          [139, 92, 246], [236, 72, 153], [20, 184, 166], [99, 102, 241]
        ];
        const N = voronoiRes.N;
        const src = renderGridToScratch(N, i => {
          const o = voronoiRes.owner[i];
          if (o < 0) return [240, 242, 245, 120];
          const rIdx = Math.floor(i / N), cIdx = i % N;
          const isEdge = (cIdx + 1 < N && voronoiRes.owner[i + 1] !== o) || (rIdx + 1 < N && voronoiRes.owner[i + N] !== o);
          if (isEdge) return [17, 19, 24, 215];
          const col = palette[o % palette.length];
          const fade = Math.max(0.28, 1 - voronoiRes.distGrid[i] / (radiusM * 1.1));
          return [col[0], col[1], col[2], Math.round(fade * 145)];
        });
        drawScratchScaled(src);
      } else if (st.activeStudy === "height" && heightRes && st.heightView === "density") {
        // 100m Choropleth Grid Cells
        for (const cell of heightRes.cells) {
          if (Math.hypot(cell.x + cell.size * 0.5, cell.y + cell.size * 0.5) > radiusM * 1.15) continue;
          const t = Math.min(1, cell.far / Math.max(1.5, heightRes.maxFar));
          const [r, gC, b] = lerpRgb(RAMPS.thermal, t);
          const [px, py] = g.m2c(cell.x, cell.y);
          const sz = cell.size * g.scale;
          ctx.fillStyle = `rgba(${r},${gC},${b},${0.16 + t * 0.72})`;
          ctx.fillRect(px, py, sz, sz);
          ctx.strokeStyle = "rgba(17,19,24,0.16)";
          ctx.lineWidth = 0.7;
          ctx.strokeRect(px, py, sz, sz);
          if (cell.count > 0 && sz > 34) {
            ctx.fillStyle = t > 0.55 ? "#ffffff" : "#111318";
            ctx.font = "700 9px 'JetBrains Mono', monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(cell.far.toFixed(1), px + sz / 2, py + sz / 2);
          }
        }
      }

      // Overlay Contextual Reference Vectors (Water, Roads, Buildings)
      for (const wp of (scene.waterPolys || [])) {
        if (!wp.outer || wp.outer.length < 3) continue;
        ctx.beginPath();
        wp.outer.forEach((p, idx) => { const [sx, sy] = g.m2c(p[0], p[1]); idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
        ctx.closePath();
        ctx.fillStyle = st.activeStudy === "buffer" && st.bufferTarget === "water" ? "rgba(37,99,235,0.78)" : "rgba(120,175,215,0.45)";
        ctx.fill();
      }
      for (const ww of (scene.waterways || [])) {
        if (!ww.pts || ww.pts.length < 2) continue;
        ctx.beginPath();
        ww.pts.forEach((p, idx) => { const [sx, sy] = g.m2c(p[0], p[1]); idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
        ctx.strokeStyle = "rgba(37,99,235,0.8)";
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      for (const rd of (scene.roads || [])) {
        if (!rd.pts || rd.pts.length < 2) continue;
        ctx.beginPath();
        rd.pts.forEach((p, idx) => { const [sx, sy] = g.m2c(p[0], p[1]); idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
        ctx.strokeStyle = st.activeStudy === "buffer" && st.bufferTarget.startsWith("roads") ? "rgba(17,19,24,0.65)" : "rgba(17,19,24,0.22)";
        ctx.lineWidth = (rd.rank || 3) <= 2 ? 1.5 : 0.7;
        ctx.stroke();
      }

      // Buildings (Choropleth color-coded in Study 07 height mode, subtle wire/fill otherwise)
      for (const b of (scene.buildings || [])) {
        if (!b.outer || b.outer.length < 3) continue;
        ctx.beginPath();
        b.outer.forEach((p, idx) => { const [sx, sy] = g.m2c(p[0], p[1]); idx === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
        ctx.closePath();
        if (st.activeStudy === "height" && st.heightView === "height") {
          const h = b.height || (b.floors || 3) * 3.3;
          let col = "#e2e8f0";
          if (h > 80) col = "#e8413a";
          else if (h > 40) col = "#f97316";
          else if (h > 20) col = "#3b82f6";
          else if (h > 10) col = "#93c5fd";
          ctx.fillStyle = col;
          ctx.fill();
          ctx.strokeStyle = "rgba(15,23,42,0.45)";
          ctx.lineWidth = 0.6;
          ctx.stroke();
        } else {
          ctx.fillStyle = "rgba(17,19,24,0.22)";
          ctx.fill();
          ctx.strokeStyle = "rgba(17,19,24,0.38)";
          ctx.lineWidth = 0.45;
          ctx.stroke();
        }
      }

      // Voronoi Seed Markers
      if (st.activeStudy === "voronoi" && voronoiRes) {
        voronoiRes.seeds.forEach((s, idx) => {
          const [sx, sy] = g.m2c(s.x, s.y);
          ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = "#111318"; ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke();
          ctx.fillStyle = "#111318";
          ctx.font = "700 9px 'JetBrains Mono', monospace";
          ctx.textAlign = "left";
          ctx.fillText(String(idx + 1), sx + 6, sy - 3);
        });
      }

      // Custom Imported Layers (SHP + CSV)
      for (const cl of st.customLayers) {
        if (!cl.visible) continue;
        for (const f of cl.features) {
          if (f.geomType === "Point") {
            const [sx, sy] = g.m2c(f.pt[0], f.pt[1]);
            ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = cl.color || "#e8413a"; ctx.fill();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
          } else if (f.geomType === "LineString") {
            ctx.strokeStyle = cl.color || "#e8413a";
            ctx.lineWidth = 2;
            f.rings.forEach(rg => {
              ctx.beginPath();
              rg.forEach((p, i) => { const [sx, sy] = g.m2c(p[0], p[1]); i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
              ctx.stroke();
            });
          } else if (f.geomType === "Polygon") {
            ctx.fillStyle = "rgba(232,65,58,0.22)";
            ctx.strokeStyle = cl.color || "#e8413a";
            ctx.lineWidth = 1.6;
            f.rings.forEach(rg => {
              ctx.beginPath();
              rg.forEach((p, i) => { const [sx, sy] = g.m2c(p[0], p[1]); i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            });
          }
        }
      }

      ctx.restore(); // End Viewport Clip

      // Crisp Map Viewport Frame & Lat/Lng Graticule Ticks
      ctx.strokeStyle = "#111318";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      if (st.crop === "square") {
        ctx.rect(g.cx - g.mapR, g.cy - g.mapR, g.mapR * 2, g.mapR * 2);
      } else {
        ctx.arc(g.cx, g.cy, g.mapR, 0, Math.PI * 2);
      }
      ctx.stroke();

      // Right-Hand Thematic Cartographic Legend Column
      const legX = g.cx + g.mapR + 28;
      let legY = Math.max(96, g.cy - g.mapR + 8);
      if (legX + 145 < cssW) {
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "#111318";
        ctx.font = "800 12px 'Inter', 'Noto Sans SC', sans-serif";
        ctx.fillText("图例 LEGEND", legX, legY);
        legY += 22;

        let items = [];
        if (st.activeStudy === "dem" && dem) {
          const minZ = dem.minZ, maxZ = dem.maxZ;
          for (let k = 4; k >= 0; k--) {
            const frac = k / 4;
            const [r, gC, b] = lerpRgb(ramp, frac);
            const val = minZ + frac * (maxZ - minZ);
            items.push({ col: `rgb(${r},${gC},${b})`, label: `${val.toFixed(1)} m` });
          }
        } else if (st.activeStudy === "slope" && terrain) {
          items = terrain.slopeStats.map(x => ({ col: x.col, label: `${x.label} (${x.pct}%)` }));
        } else if (st.activeStudy === "aspect" && terrain) {
          items = terrain.aspectStats.slice(0, 8).map(x => ({ col: x.col, label: `${x.label} (${x.pct}%)` }));
        } else if (st.activeStudy === "buffer") {
          const [r1, r2, r3] = st.bufferRings;
          items = [
            { col: "#e8413a", label: `核心影响区 ≤${r1} m` },
            { col: "#f97316", label: `过渡影响区 ≤${r2} m` },
            { col: "#facc15", label: `外围辐射区 ≤${r3} m` }
          ];
        } else if (st.activeStudy === "kde") {
          items = [
            { col: "#7f1d1d", label: "极高集聚区" },
            { col: "#dc2626", label: "高密度热点" },
            { col: "#f97316", label: "中度活跃区" },
            { col: "#fdd484", label: "低密度外缘" }
          ];
        } else if (st.activeStudy === "voronoi" && voronoiRes) {
          const pal = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];
          items = voronoiRes.seeds.slice(0, 6).map((s, idx) => ({
            col: pal[idx % pal.length],
            label: `${idx + 1}. ${s.name.slice(0, 8)} (${s.areaHa}ha)`
          }));
        } else if (st.activeStudy === "height" && heightRes) {
          items = st.heightView === "height"
            ? heightRes.tiers.map(t => ({ col: t.col, label: `${t.label} · ${t.count}栋` }))
            : [
                { col: "#7f1d1d", label: "高强度 FAR ≥3.0" },
                { col: "#dc2626", label: "中高密度 FAR 1.8–3.0" },
                { col: "#f97316", label: "中密度 FAR 0.8–1.8" },
                { col: "#fdd484", label: "低密度 FAR <0.8" }
              ];
        }

        items.forEach((it, idx) => {
          const iy = legY + idx * 23;
          ctx.fillStyle = it.col;
          ctx.fillRect(legX, iy + 2, 13, 13);
          ctx.strokeStyle = "rgba(17,19,24,0.2)";
          ctx.lineWidth = 0.8;
          ctx.strokeRect(legX, iy + 2, 13, 13);
          ctx.fillStyle = "#334155";
          ctx.font = "600 11px 'Inter', 'Noto Sans SC', sans-serif";
          ctx.fillText(it.label, legX + 20, iy + 2, cssW - legX - 30);
        });

        // Precision North Arrow & Metric Scale Bar
        const naY = cssH - 86;
        ctx.save();
        ctx.translate(legX + 12, naY);
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(7, 6); ctx.lineTo(0, 2); ctx.closePath();
        ctx.fillStyle = "#111318"; ctx.fill();
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(-7, 6); ctx.lineTo(0, 2); ctx.closePath();
        ctx.strokeStyle = "#111318"; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = "#111318";
        ctx.font = "800 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("N", 0, 10);
        ctx.restore();

        const barM = radiusM >= 600 ? 200 : 100;
        const barPx = barM * g.scale;
        ctx.fillStyle = "#111318";
        ctx.fillRect(legX + 34, naY - 2, barPx, 3.5);
        ctx.font = "700 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText(`0 — ${barM} m`, legX + 34, naY + 6);
      }

      if (demLoading && ["dem", "slope", "aspect"].includes(st.activeStudy)) {
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        ctx.fillRect(g.cx - 95, g.cy - 18, 190, 36);
        ctx.strokeStyle = "#e4e4e7";
        ctx.strokeRect(g.cx - 95, g.cy - 18, 190, 36);
        ctx.fillStyle = "#111318";
        ctx.font = "700 12px 'Inter', 'Noto Sans SC', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("正在解析全球 DEM 高程...", g.cx, g.cy);
      }

      ctx.restore();
    }

    // UI Shell
    host.innerHTML = `
      <div class="gis-wrap">
        <div class="gis-tabs" id="gisTabs">
          ${STUDIES.map(s => `
            <button class="gis-tab ${st.activeStudy === s.id ? "active" : ""}" data-gis-study="${s.id}">
              <span class="gis-code">${s.code}</span>
              <span>${s.name}</span>
            </button>
          `).join("")}
        </div>

        <div class="gis-bar">
          <div class="gis-bar-group">
            <div class="view-seg">
              <button class="${st.crop === "circle" ? "active" : ""}" data-gis-crop="circle">正圆</button>
              <button class="${st.crop === "square" ? "active" : ""}" data-gis-crop="square">方形</button>
            </div>
            <select class="gis-select" id="gisSelRamp">
              <option value="topo" ${st.ramp === "topo" ? "selected" : ""}>色带：建筑地形</option>
              <option value="swiss_gray" ${st.ramp === "swiss_gray" ? "selected" : ""}>色带：瑞士灰度</option>
              <option value="hydro" ${st.ramp === "hydro" ? "selected" : ""}>色带：水文青蓝</option>
              <option value="thermal" ${st.ramp === "thermal" ? "selected" : ""}>色带：热力光谱</option>
            </select>
            <select class="gis-select" id="gisSelUnderlay">
              ${UNDERLAY_OPTIONS.map(u => `<option value="${u.id}" ${st.underlay === u.id ? "selected" : ""}>${u.name}</option>`).join("")}
            </select>
          </div>
          <div class="gis-bar-group">
            <label class="mtn-pill-ghost" style="cursor:pointer;">
              📦 导入 SHP (.zip)
              <input type="file" id="gisInpShp" accept=".zip" style="display:none;" />
            </label>
            <label class="mtn-pill-ghost" style="cursor:pointer;">
              📊 导入 CSV 坐标
              <input type="file" id="gisInpCsv" accept=".csv,.txt" style="display:none;" />
            </label>
            <button class="mtn-pill-ghost" id="gisBtnXyz">🌐 自定义 XYZ</button>
          </div>
        </div>

        <div class="gis-body">
          <div class="gis-canvas-card" id="gisCanvasCard">
            <canvas id="gisMainCanvas"></canvas>
            <div class="gis-probe" id="gisProbe">${probeInfo}</div>
          </div>
          <aside class="gis-panel" id="gisPanel"></aside>
        </div>
      </div>
    `;

    const cardEl = host.querySelector("#gisCanvasCard");
    const cvs = host.querySelector("#gisMainCanvas");
    const probeEl = host.querySelector("#gisProbe");
    const panelEl = host.querySelector("#gisPanel");

    function renderPanel() {
      ensureStudyComputed();
      let specificHtml = "";

      if (st.activeStudy === "dem") {
        const minZ = dem ? dem.minZ.toFixed(1) : "--";
        const maxZ = dem ? dem.maxZ.toFixed(1) : "--";
        const rel = dem ? dem.reliefM.toFixed(1) : "--";
        const avg = dem ? dem.meanZ.toFixed(1) : "--";
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>高程指标</span><span style="font-size:10.5px;color:var(--text-2);">${dem ? dem.source : "加载中"}</span></div>
            <div class="gis-kpi-grid">
              <div class="gis-kpi"><div class="gis-kpi-val">${minZ} m</div><div class="gis-kpi-lbl">最低高程</div></div>
              <div class="gis-kpi"><div class="gis-kpi-val">${maxZ} m</div><div class="gis-kpi-lbl">最高高程</div></div>
              <div class="gis-kpi"><div class="gis-kpi-val">${rel} m</div><div class="gis-kpi-lbl">场地高差</div></div>
              <div class="gis-kpi"><div class="gis-kpi-val">${avg} m</div><div class="gis-kpi-lbl">平均海拔</div></div>
            </div>
            <div class="gis-blk-title" style="margin-top:4px;">等高线间距</div>
            <div class="gis-chips">
              ${[1, 2, 5, 10].map(v => `<button class="gis-chip ${st.contourStepM === v ? "active" : ""}" data-g-cstep="${v}">${v} m</button>`).join("")}
            </div>
            <div class="gis-chips">
              <button class="gis-chip ${st.hillshadeOn ? "active" : ""}" id="gisBtnHillshade">${st.hillshadeOn ? "✓ 山体阴影叠底：开" : "山体阴影叠底：关"}</button>
            </div>
          </div>
        `;
      } else if (st.activeStudy === "slope" && terrain) {
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>坡度工程分级统计</span><span>Horn 3×3</span></div>
            ${terrain.slopeStats.map(s => `
              <div class="gis-stat-row">
                <span>${s.label}</span>
                <div class="gis-stat-track"><div class="gis-stat-fill" style="width:${s.pct}%;background:${s.col};"></div></div>
                <span style="font-family:var(--font-mono);text-align:right;">${s.pct}%</span>
              </div>
            `).join("")}
          </div>
        `;
      } else if (st.activeStudy === "aspect" && terrain) {
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>八向坡向占比</span><span>朝向分布</span></div>
            ${terrain.aspectStats.map(s => `
              <div class="gis-stat-row">
                <span>${s.label}</span>
                <div class="gis-stat-track"><div class="gis-stat-fill" style="width:${s.pct}%;background:${s.col};"></div></div>
                <span style="font-family:var(--font-mono);text-align:right;">${s.pct}%</span>
              </div>
            `).join("")}
          </div>
        `;
      } else if (st.activeStudy === "buffer" && bufferRes) {
        const ringCounts = G.countBuildingsInRings(scene, bufferRes, st.bufferRings);
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>缓冲要素选择</span></div>
            <div class="gis-chips">
              <button class="gis-chip ${st.bufferTarget === "water" ? "active" : ""}" data-g-btgt="water">水系/河道蓝线</button>
              <button class="gis-chip ${st.bufferTarget === "roads_major" ? "active" : ""}" data-g-btgt="roads_major">主干道噪音控制</button>
              <button class="gis-chip ${st.bufferTarget === "roads" ? "active" : ""}" data-g-btgt="roads">全路网可达缓冲</button>
            </div>
            <div class="gis-blk-title" style="margin-top:4px;">多级环带半径 (m)</div>
            <div class="gis-chips">
              <button class="gis-chip ${st.bufferRings[0] === 20 ? "active" : ""}" data-g-brings="20,50,100">20 / 50 / 100m</button>
              <button class="gis-chip ${st.bufferRings[0] === 30 ? "active" : ""}" data-g-brings="30,60,120">30 / 60 / 120m</button>
              <button class="gis-chip ${st.bufferRings[0] === 50 ? "active" : ""}" data-g-brings="50,100,200">50 / 100 / 200m</button>
            </div>
            <div class="gis-kpi-grid" style="margin-top:4px;">
              <div class="gis-kpi"><div class="gis-kpi-val">${ringCounts[0]} 栋</div><div class="gis-kpi-lbl">≤${st.bufferRings[0]}m 核心区内建筑</div></div>
              <div class="gis-kpi"><div class="gis-kpi-val">${ringCounts[1]} 栋</div><div class="gis-kpi-lbl">${st.bufferRings[0]}–${st.bufferRings[1]}m 过渡建筑</div></div>
            </div>
          </div>
        `;
      } else if (st.activeStudy === "kde" && kdeRes) {
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>POI 核密度热点 (KDE)</span><span>${kdeRes.count} 点</span></div>
            <div class="gis-chips">
              <button class="gis-chip ${st.kdeFilter === "all" ? "active" : ""}" data-g-kf="all">全部业态</button>
              <button class="gis-chip ${st.kdeFilter === "food_shop" ? "active" : ""}" data-g-kf="food_shop">餐饮商业</button>
              <button class="gis-chip ${st.kdeFilter === "public_svc" ? "active" : ""}" data-g-kf="public_svc">公共医疗教育</button>
              <button class="gis-chip ${st.kdeFilter === "transit" ? "active" : ""}" data-g-kf="transit">公交轨交站点</button>
            </div>
            <div class="gis-range-row">
              <span>搜索半径</span>
              <input type="range" id="gisKdeBw" min="60" max="260" step="20" value="${st.kdeBandwidth}" />
              <span>${st.kdeBandwidth} m</span>
            </div>
          </div>
        `;
      } else if (st.activeStudy === "voronoi" && voronoiRes) {
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>泰森多边形服务核心</span><span>${voronoiRes.seeds.length} 个</span></div>
            <div class="gis-chips">
              <button class="gis-chip ${st.voronoiMode === "transit" ? "active" : ""}" data-g-vm="transit">公交地铁枢纽</button>
              <button class="gis-chip ${st.voronoiMode === "public" ? "active" : ""}" data-g-vm="public">学校医疗公服</button>
              <button class="gis-chip ${st.voronoiMode === "parks" ? "active" : ""}" data-g-vm="parks">公园绿地入口</button>
              <button class="gis-chip ${st.voronoiMode === "custom" ? "active" : ""}" data-g-vm="custom">导入自定义点</button>
            </div>
            <div style="max-height:145px;overflow-y:auto;display:flex;flex-direction:column;gap:5px;margin-top:4px;">
              ${voronoiRes.seeds.slice(0, 8).map((s, idx) => `
                <div class="gis-layer-row">
                  <span>${idx + 1}. ${s.name.slice(0, 12)}</span>
                  <span style="font-family:var(--font-mono);color:var(--text-2);">${s.areaHa} ha · 均距 ${s.meanDistM}m</span>
                </div>
              `).join("")}
            </div>
          </div>
        `;
      } else if (st.activeStudy === "height" && heightRes) {
        specificHtml = `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>专题表达模式</span></div>
            <div class="gis-chips">
              <button class="gis-chip ${st.heightView === "height" ? "active" : ""}" data-g-hv="height">建筑层高/高度分级</button>
              <button class="gis-chip ${st.heightView === "density" ? "active" : ""}" data-g-hv="density">百米网格容积强度 (FAR)</button>
            </div>
            ${heightRes.tiers.map(t => `
              <div class="gis-stat-row">
                <span>${t.label.split(" ")[0]} ${t.label.split(" ")[1]}</span>
                <div class="gis-stat-track"><div class="gis-stat-fill" style="width:${t.pct}%;background:${t.col};"></div></div>
                <span style="font-family:var(--font-mono);text-align:right;">${t.count}</span>
              </div>
            `).join("")}
          </div>
        `;
      }

      panelEl.innerHTML = `
        ${specificHtml}
        ${st.underlay !== "none" ? `
          <div class="gis-blk">
            <div class="gis-blk-title"><span>底图叠透浓度</span></div>
            <div class="gis-range-row">
              <span>底图不透明</span>
              <input type="range" id="gisUnderAlpha" min="0.1" max="1" step="0.05" value="${st.underlayAlpha}" />
              <span>${Math.round(st.underlayAlpha * 100)}%</span>
            </div>
          </div>
        ` : ""}
        <div class="gis-blk">
          <div class="gis-blk-title">
            <span>导入的 GIS 自定义图层</span>
            <label style="font-size:11px;font-weight:500;color:var(--text-2);display:flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="checkbox" id="gisCsvGcj" ${st.csvAsGcj ? "checked" : ""} /> CSV按GCJ02纠偏
            </label>
          </div>
          ${st.customLayers.length ? st.customLayers.map((cl, idx) => `
            <div class="gis-layer-row">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" data-g-ltog="${idx}" ${cl.visible ? "checked" : ""} />
                <span>${cl.name} (${cl.features.length})</span>
              </label>
              <button class="mtn-pill-ghost" data-g-ldel="${idx}" style="padding:2px 8px;font-size:10.5px;">移除</button>
            </div>
          `).join("") : `<div style="font-size:11.5px;color:var(--text-3);">支持导入 WGS-84 的 Shapefile (.zip) 或含 lng/lat 经纬度的 CSV 表格。</div>`}
        </div>

        <button class="pill-btn red" id="gisSendBoard" style="width:100%;justify-content:center;height:38px;">📐 放进展板 (Boards · GIS 专题)</button>
        <div class="gis-export-grid">
          <button class="pill-btn white" id="gisExpPng" style="justify-content:center;height:35px;font-size:12px;">🖼️ 导出 2× PNG</button>
          <button class="mtn-pill-ghost" id="gisExpGeoJson" style="justify-content:center;height:35px;">🌍 导出 GeoJSON</button>
          <button class="mtn-pill-ghost" id="gisExpDxf" style="grid-column:span 2;justify-content:center;height:35px;">📐 导出分层 AutoCAD .DXF (含等高线与建筑)</button>
        </div>
      `;

      // Bind Panel Events
      panelEl.querySelectorAll("[data-g-cstep]").forEach(b => {
        b.onclick = () => { st.contourStepM = Number(b.dataset.gCstep); renderPanel(); draw(); };
      });
      const bHs = panelEl.querySelector("#gisBtnHillshade");
      if (bHs) bHs.onclick = () => { st.hillshadeOn = !st.hillshadeOn; renderPanel(); draw(); };

      panelEl.querySelectorAll("[data-g-btgt]").forEach(b => {
        b.onclick = () => { st.bufferTarget = b.dataset.gBtgt; renderPanel(); draw(); };
      });
      panelEl.querySelectorAll("[data-g-brings]").forEach(b => {
        b.onclick = () => { st.bufferRings = b.dataset.gBrings.split(",").map(Number); renderPanel(); draw(); };
      });
      panelEl.querySelectorAll("[data-g-kf]").forEach(b => {
        b.onclick = () => { st.kdeFilter = b.dataset.gKf; renderPanel(); draw(); };
      });
      const kdeBw = panelEl.querySelector("#gisKdeBw");
      if (kdeBw) kdeBw.oninput = e => { st.kdeBandwidth = Number(e.target.value); renderPanel(); draw(); };

      panelEl.querySelectorAll("[data-g-vm]").forEach(b => {
        b.onclick = () => { st.voronoiMode = b.dataset.gVm; renderPanel(); draw(); };
      });
      panelEl.querySelectorAll("[data-g-hv]").forEach(b => {
        b.onclick = () => { st.heightView = b.dataset.gHv; renderPanel(); draw(); };
      });
      const ua = panelEl.querySelector("#gisUnderAlpha");
      if (ua) ua.oninput = e => { st.underlayAlpha = Number(e.target.value); if (ua.nextElementSibling) ua.nextElementSibling.textContent = `${Math.round(st.underlayAlpha * 100)}%`; draw(); };

      const csvGcj = panelEl.querySelector("#gisCsvGcj");
      if (csvGcj) csvGcj.onchange = e => { st.csvAsGcj = e.target.checked; };

      panelEl.querySelectorAll("[data-g-ltog]").forEach(cb => {
        cb.onchange = () => {
          const i = Number(cb.dataset.gLtog);
          if (st.customLayers[i]) st.customLayers[i].visible = cb.checked;
          if (st.activeStudy === "kde" || st.activeStudy === "voronoi") renderPanel();
          draw();
        };
      });
      panelEl.querySelectorAll("[data-g-ldel]").forEach(b => {
        b.onclick = () => {
          st.customLayers.splice(Number(b.dataset.gLdel), 1);
          renderPanel();
          draw();
        };
      });

      panelEl.querySelector("#gisSendBoard").onclick = () => {
        if (typeof NS.sendToBoardsTray !== "function") return;
        const stObj = STUDIES.find(s => s.id === st.activeStudy) || STUDIES[0];
        NS.sendToBoardsTray({
          key: `gis:${st.activeStudy}:${st.crop}:${cityName}`,
          title: `${stObj.name} · ${cityShort}`,
          sourceTag: "GIS 专题",
          role: "gis",
          dataUrl: cvs.toDataURL("image/png"),
          w: cvs.width,
          h: cvs.height
        });
      };
      panelEl.querySelector("#gisExpPng").onclick = () => {
        cvs.toBlob(blob => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `LandNap_GIS_${st.activeStudy}_${cityShort}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
        });
      };
      panelEl.querySelector("#gisExpGeoJson").onclick = () => {
        if (dem && !contours.length) contours = G.extractContours(dem, st.contourStepM);
        G.exportStandardGeoJson(scene, contours, st.customLayers, `LandNap_GIS_${cityShort}.geojson`);
      };
      panelEl.querySelector("#gisExpDxf").onclick = () => {
        if (dem && !contours.length) contours = G.extractContours(dem, st.contourStepM);
        G.exportCadDxf(scene, contours, st.customLayers, `LandNap_CAD_${cityShort}.dxf`);
      };
    }

    // Bind Top Controls
    host.querySelectorAll("[data-gis-study]").forEach(b => {
      b.onclick = () => {
        st.activeStudy = b.dataset.gisStudy;
        host.querySelectorAll("[data-gis-study]").forEach(x => x.classList.toggle("active", x === b));
        renderPanel();
        draw();
      };
    });
    host.querySelectorAll("[data-gis-crop]").forEach(b => {
      b.onclick = () => {
        st.crop = b.dataset.gisCrop;
        host.querySelectorAll("[data-gis-crop]").forEach(x => x.classList.toggle("active", x === b));
        draw();
      };
    });
    host.querySelector("#gisSelRamp").onchange = e => { st.ramp = e.target.value; draw(); };
    host.querySelector("#gisSelUnderlay").onchange = e => {
      st.underlay = e.target.value;
      if (st.underlay === "custom_xyz" && !st.customXyzUrl) {
        const inp = window.prompt("请输入 XYZ 瓦片地址模板（如 https://tile.openstreetmap.org/{z}/{x}/{y}.png）：");
        if (inp) st.customXyzUrl = inp.trim();
      }
      fetchUnderlayCanvas();
      renderPanel();
      draw();
    };
    host.querySelector("#gisBtnXyz").onclick = () => {
      const inp = window.prompt("输入自定义 XYZ 瓦片 URL 模板：", st.customXyzUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png");
      if (inp) {
        st.customXyzUrl = inp.trim();
        st.underlay = "custom_xyz";
        host.querySelector("#gisSelUnderlay").value = "custom_xyz";
        fetchUnderlayCanvas();
        renderPanel();
        draw();
      }
    };

    host.querySelector("#gisInpShp").onchange = async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const buf = await f.arrayBuffer();
        const lyr = await G.parseShapefileZip(buf, scene.proj, f.name.replace(/\.zip$/i, ""));
        st.customLayers.push(lyr);
        renderPanel();
        draw();
      } catch (err) {
        alert("Shapefile 导入失败：" + err.message);
      } finally {
        e.target.value = "";
      }
    };

    host.querySelector("#gisInpCsv").onchange = async e => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const txt = await f.text();
        const lyr = G.parseCsvPoints(txt, scene.proj, st.csvAsGcj, f.name.replace(/\.[^.]+$/, ""));
        st.customLayers.push(lyr);
        renderPanel();
        draw();
      } catch (err) {
        alert("CSV 导入失败：" + err.message);
      } finally {
        e.target.value = "";
      }
    };

    // Interactive Cursor Spatial Probe
    cvs.onmousemove = e => {
      const r = cvs.getBoundingClientRect();
      const px = e.clientX - r.left, py = e.clientY - r.top;
      const g = getGeom();
      const [mx, my] = g.c2m(px, py);
      if (Math.abs(mx) > radiusM * 1.15 || Math.abs(my) > radiusM * 1.15) return;

      const [pLng, pLat] = scene.proj ? scene.proj.toLngLat(mx, my) : [scene.meta.lng, scene.meta.lat];
      let msg = `${pLat.toFixed(5)}°N, ${pLng.toFixed(5)}°E`;

      if (dem) {
        const gc = Math.max(0, Math.min(dem.N - 1, Math.round((mx + radiusM) / dem.cellM)));
        const gr = Math.max(0, Math.min(dem.N - 1, Math.round((my + radiusM) / dem.cellM)));
        const idx = gr * dem.N + gc;
        msg += ` · 高程 ${dem.grid[idx].toFixed(1)}m`;
        if (terrain) {
          msg += ` · 坡度 ${terrain.slopeDeg[idx].toFixed(1)}°`;
          const asp = terrain.aspectDeg[idx];
          if (asp >= 0) msg += ` · 朝向 ${Math.round(asp)}°`;
        }
      }
      if (st.activeStudy === "buffer" && bufferRes) {
        const gc = Math.max(0, Math.min(bufferRes.N - 1, Math.round((mx + radiusM) / bufferRes.cellM)));
        const gr = Math.max(0, Math.min(bufferRes.N - 1, Math.round((my + radiusM) / bufferRes.cellM)));
        msg += ` · 距目标 ${Math.round(bufferRes.distGrid[gr * bufferRes.N + gc])}m`;
      } else if (st.activeStudy === "kde" && kdeRes) {
        const gc = Math.max(0, Math.min(kdeRes.N - 1, Math.round((mx + radiusM) / kdeRes.cellM)));
        const gr = Math.max(0, Math.min(kdeRes.N - 1, Math.round((my + radiusM) / kdeRes.cellM)));
        msg += ` · 活力指数 ${Math.round(kdeRes.grid[gr * kdeRes.N + gc] * 100)}%`;
      }
      probeEl.textContent = msg;
    };

    function resize() {
      if (!cardEl.isConnected) return;
      const rc = cardEl.getBoundingClientRect();
      cssW = Math.max(520, Math.floor(rc.width));
      cssH = Math.max(460, Math.floor(rc.height));
      cvs.width = Math.round(cssW * dpr);
      cvs.height = Math.round(cssH * dpr);
      draw();
    }

    window.addEventListener("resize", resize, { signal: sig });
    setTimeout(() => {
      resize();
      fetchUnderlayCanvas();
      renderPanel();
      G.fetchDemGrid(scene, 128).then(res => {
        if (!host.isConnected) return;
        dem = res;
        terrain = G.computeTerrainDerivatives(dem);
        contours = G.extractContours(dem, st.contourStepM);
        demLoading = false;
        renderPanel();
        draw();
      });
    }, 25);
  };
})(window.LandNap);
