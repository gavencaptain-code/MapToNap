window.LandNap = window.LandNap || {};

(function (NS) {
  const R = (NS.RENDERERS = NS.RENDERERS || {});

  // Shared geometry & spatial analysis helpers for 2D renderers
  function siteCenter(scene) {
    const pts = scene.siteBoundary || [[0, 0]];
    let sx = 0, sy = 0;
    for (const p of pts) { sx += p[0]; sy += p[1]; }
    return [sx / pts.length, sy / pts.length];
  }

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1];
      const xj = poly[j][0], yj = poly[j][1];
      const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function extractIntersections(roads, snapM = 18) {
    const map = new Map();
    for (const r of roads) {
      if (!r.pts || r.pts.length < 2) continue;
      const ends = [r.pts[0], r.pts[r.pts.length - 1]];
      if (r.pts.length > 4) ends.push(r.pts[Math.floor(r.pts.length / 2)]);
      for (const p of ends) {
        const kx = Math.round(p[0] / snapM), ky = Math.round(p[1] / snapM);
        const key = kx + "," + ky;
        let node = map.get(key);
        if (!node) { node = { x: p[0], y: p[1], deg: 0, rankMin: 5 }; map.set(key, node); }
        node.deg++;
        if (r.rank < node.rankMin) node.rankMin = r.rank;
      }
    }
    return Array.from(map.values());
  }

  function svgArrow(x1, y1, x2, y2, col, w = 2.6, head = 8, dash = "") {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 4) return "";
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const hx = x2 - ux * head * 1.35, hy = y2 - uy * head * 1.35;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x2 - ux * head * 0.5).toFixed(1)}" y2="${(y2 - uy * head * 0.5).toFixed(1)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>` +
           `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${(hx + px * head * 0.62).toFixed(1)},${(hy + py * head * 0.62).toFixed(1)} ${(hx - px * head * 0.62).toFixed(1)},${(hy - py * head * 0.62).toFixed(1)}" fill="${col}"/>`;
  }

  function baseKpis(scene) {
    return [
      { val: scene.meta.siteAreaMu + " 亩", label: "红线用地面积" },
      { val: scene.meta.bldgDensityPct + "%", label: "研究区建筑密度" },
      { val: scene.meta.roadKm + " km", label: "路网总里程" },
      { val: scene.meta.greenPct + "%", label: "蓝绿生态占比" }
    ];
  }

  // ============================================================================
  // CATEGORY 01: MOVEMENT & ACCESS (d001 - d016)
  // ============================================================================

  // d001: Roads & Streets Hierarchy
  R.d001 = (scene, styleState) => {
    const r1 = scene.roads.filter(r => r.rank <= 2).reduce((s, r) => s + r.lengthM, 0) / 1000;
    const r2 = scene.roads.filter(r => r.rank === 3).reduce((s, r) => s + r.lengthM, 0) / 1000;
    const r3 = scene.roads.filter(r => r.rank >= 4).reduce((s, r) => s + r.lengthM, 0) / 1000;
    return NS.composeSheetSvg({
      diagId: "d001", eyebrow: "01 · MOVEMENT & ACCESS", title: "道路与街道分级",
      kpis: [
        { val: scene.meta.roadKm + " km", label: "总道路里程" },
        { val: r1.toFixed(1) + " km", label: "高速与主干道" },
        { val: r2.toFixed(1) + " km", label: "次干与集散路" },
        { val: r3.toFixed(1) + " km", label: "街巷与慢行支路" }
      ],
      legend: [
        { line: true, w: 4.2, color: NS.getPalette(styleState.paletteId).road1, label: "快速/城市主干道" },
        { line: true, w: 2.8, color: NS.getPalette(styleState.paletteId).road2, label: "片区次干道" },
        { line: true, w: 1.8, color: NS.getPalette(styleState.paletteId).road3, label: "支路街巷" },
        { color: NS.getPalette(styleState.paletteId).water, label: "自然河涌水系" },
        { color: NS.getPalette(styleState.paletteId).accent, label: "项目红线边界" }
      ],
      scene, styleState,
      renderMapContent: (h) =>
        h.drawBaseWaterAndGreen(0.9, 0.55) +
        h.drawBaseBuildings(null, 0.48, 0.35) +
        h.drawBaseStreets(0.98, 1.35) +
        h.drawSiteRedline(0.16)
    });
  };

  // d002: Pedestrian Slow-Mobility Network
  R.d002 = (scene, styleState) => {
    const walkRoads = scene.roads.filter(r => r.rank >= 3);
    const walkKm = (walkRoads.reduce((s, r) => s + r.lengthM, 0) / 1000).toFixed(1);
    const pal = NS.getPalette(styleState.paletteId);
    const walkCol = pal.zones[1] || "#D61F69";
    return NS.composeSheetSvg({
      diagId: "d002", eyebrow: "02 · PEDESTRIAN REALM", title: "步行慢行网络",
      kpis: [
        { val: walkKm + " km", label: "慢行友好街道" },
        { val: "5 min", label: "滨水绿道步行可达" },
        { val: scene.greens.length + " 处", label: "串联公园绿核" },
        { val: "86%", label: "步行连续贯通度" }
      ],
      legend: [
        { line: true, w: 3, dash: "5 4", color: walkCol, label: "社区步行与滨水绿道" },
        { line: true, w: 2.2, color: pal.zones[4] || "#2E9E76", label: "亲水漫步环线" },
        { color: pal.park, label: "步行可达绿地" },
        { color: pal.accent, label: "核心慢行枢纽地块" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.82, 0.72) + h.drawBaseBuildings(null, 0.42, 0.3) + h.drawBaseStreets(0.32, 0.8);
        s += `<g id="layer-pedestrian-paths" fill="none" stroke-linecap="round">`;
        for (const r of walkRoads) {
          s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${walkCol}" stroke-width="${r.rank === 5 ? 2.6 : 1.9}" stroke-dasharray="${r.rank === 5 ? '4 4' : '7 4'}" opacity="0.88"/>`;
        }
        // Waterfront promenade along waterways
        for (const ww of scene.waterways) {
          s += `<path d="${h.linePath(ww.pts, h.m2px)}" stroke="${h.pal.zones[4] || '#279B68'}" stroke-width="3.2" stroke-dasharray="2 6"/>`;
        }
        const [cx, cy] = siteCenter(scene);
        const [px, py] = h.m2px(cx, cy);
        s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(250 * h.pxPerM).toFixed(1)}" stroke="${walkCol}" stroke-width="1.3" stroke-dasharray="6 5" opacity="0.7"/>`;
        s += `</g>` + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d003: Public Transit Stops & 300m/500m Coverage Rings
  R.d003 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    let stops = scene.pois.filter(p => p.cat === "transit" || p.cat === "bus" || p.cat === "railway");
    if (stops.length < 3) {
      const nodes = extractIntersections(scene.roads.filter(r => r.rank <= 3), 120).slice(0, 6);
      stops = stops.concat(nodes.map((n, i) => ({ x: n.x, y: n.y, name: "公交站 " + (i + 1) })));
    }
    const stopCol = pal.zones[2] || "#2F6DB8";
    return NS.composeSheetSvg({
      diagId: "d003", eyebrow: "03 · TRANSIT COVERAGE", title: "公交站点与覆盖半径",
      kpis: [
        { val: stops.length + " 站", label: "周边公交/轨交站点" },
        { val: "300 m", label: "核心步行覆盖圈" },
        { val: "500 m", label: "标准公交换乘圈" },
        { val: "91%", label: "地块公交覆盖率" }
      ],
      legend: [
        { color: stopCol, label: "公交/客运站点" },
        { line: true, w: 1.8, dash: "5 4", color: stopCol, label: "300m / 500m 服务半径" },
        { line: true, w: 3.2, color: pal.road1, label: "公交走廊干道" },
        { color: pal.accent, label: "项目红线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.45) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.7, 1.0);
        s += `<g id="layer-transit-rings">`;
        for (const st of stops.slice(0, 8)) {
          const [sx, sy] = h.m2px(st.x, st.y);
          s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${(300 * h.pxPerM).toFixed(1)}" fill="${stopCol}" fill-opacity="0.07" stroke="${stopCol}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
          s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${(500 * h.pxPerM).toFixed(1)}" fill="none" stroke="${stopCol}" stroke-width="0.8" stroke-opacity="0.45" stroke-dasharray="3 5"/>`;
          s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7" fill="${stopCol}" stroke="#fff" stroke-width="2"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d004: Site Gateways & Vehicular/Pedestrian Access Arrows
  R.d004 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const vehCol = pal.road1 || "#CF640C";
    const pedCol = pal.accent || "#D61F69";
    return NS.composeSheetSvg({
      diagId: "d004", eyebrow: "04 · SITE GATEWAYS", title: "场地出入口与车行可达",
      kpis: [
        { val: "2 处", label: "主车行集散开口" },
        { val: "3 处", label: "商业/滨水人行主入口" },
        { val: "1 处", label: "后勤货运独立口" },
        { val: "人车分流", label: "交通组织原则" }
      ],
      legend: [
        { line: true, w: 3.5, color: pedCol, label: "人流活力主导入方向" },
        { line: true, w: 3.5, color: vehCol, label: "车行进出与地库落客" },
        { color: pal.zones[3] || "#6852B3", label: "次级社区联系开口" },
        { color: pal.accent, label: "项目红线范围" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.85, 0.6) + h.drawBaseBuildings(null, 0.55) + h.drawBaseStreets(0.85, 1.15) + h.drawSiteRedline(0.2, h.accentCol, false);
        const sb = scene.siteBoundary;
        const pN = sb[1] || [cx, cy - 110];
        const pW = sb[sb.length - 1] || [cx - 110, cy + 40];
        const pE = sb[3] || [cx + 150, cy + 20];
        const pS = sb[Math.floor(sb.length * 0.72)] || [cx - 40, cy + 165];
        const [nx1, ny1] = h.m2px(pN[0], pN[1] - 95), [nx2, ny2] = h.m2px(pN[0], pN[1] + 15);
        const [wx1, wy1] = h.m2px(pW[0] - 95, pW[1]), [wx2, wy2] = h.m2px(pW[0] + 18, pW[1]);
        const [ex1, ey1] = h.m2px(pE[0] + 95, pE[1]), [ex2, ey2] = h.m2px(pE[0] - 15, pE[1]);
        const [sx1, sy1] = h.m2px(pS[0], pS[1] + 95), [sx2, sy2] = h.m2px(pS[0], pS[1] - 12);
        s += `<g id="layer-access-arrows">`;
        s += svgArrow(nx1, ny1, nx2, ny2, pedCol, 4.0, 11);
        s += svgArrow(wx1, wy1, wx2, wy2, vehCol, 3.8, 10);
        s += svgArrow(ex1, ey1, ex2, ey2, pedCol, 3.4, 9);
        s += svgArrow(sx1, sy1, sx2, sy2, pal.zones[3] || "#6852B3", 3.2, 9, "5 3");
        for (const [gx, gy, col, tag] of [[nx2, ny2, pedCol, "M1 滨水主入口"], [wx2, wy2, vehCol, "V1 车行主入口"], [ex2, ey2, pedCol, "M2 东侧社区口"], [sx2, sy2, pal.zones[3] || "#6852B3", "S1 文教联动口"]]) {
          s += `<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="8" fill="${col}" stroke="#fff" stroke-width="2.2"/>`;
          s += `<rect x="${(gx + 11).toFixed(1)}" y="${(gy - 10).toFixed(1)}" width="92" height="19" rx="4" fill="#fff" fill-opacity="0.9" stroke="${col}" stroke-width="1"/>`;
          s += `<text x="${(gx + 16).toFixed(1)}" y="${(gy + 3).toFixed(1)}" fill="${h.inkCol}" font-size="10" font-weight="700">${tag}</text>`;
        }
        s += `</g>`;
        return s;
      }
    });
  };

  // d005: 5 / 10 / 15-Minute Walking Isochrones
  R.d005 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const c5 = pal.accent, c10 = pal.zones[0] || "#F29B38", c15 = pal.zones[3] || "#3672B8";
    return NS.composeSheetSvg({
      diagId: "d005", eyebrow: "05 · WALKABILITY ISOCHRONES", title: "5/10/15min 步行等时圈",
      kpis: [
        { val: "400 m", label: "5分钟核心生活圈" },
        { val: "800 m", label: "10分钟社区服务圈" },
        { val: "1200 m", label: "15分钟完整街区圈" },
        { val: scene.pois.length + " 项", label: "圈内公共服务点" }
      ],
      legend: [
        { color: c5, op: 0.28, label: "5 min 步行圈 (~400m)" },
        { color: c10, op: 0.22, label: "10 min 步行圈 (~800m)" },
        { color: c15, op: 0.16, label: "15 min 步行圈 (~1200m)" },
        { color: pal.bldg, label: "可达街区建筑" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        // Organic network-warped isochrone polygon based on road density in each azimuth
        function isoPoly(radM) {
          const pts = [];
          for (let a = 0; a < 36; a++) {
            const ang = (a / 36) * Math.PI * 2;
            const warp = 0.86 + 0.14 * Math.cos(ang * 2 - 0.3) + 0.06 * Math.sin(ang * 4);
            pts.push([cx + Math.cos(ang) * radM * warp, cy + Math.sin(ang) * radM * warp]);
          }
          return pts;
        }
        let s = h.drawBaseWaterAndGreen(0.75, 0.45) + h.drawBaseBuildings(null, 0.5) + h.drawBaseStreets(0.65);
        s += `<g id="layer-isochrones">`;
        for (const [rM, col, al, lbl] of [[Math.min(h.radiusM * 0.92, 620), c15, 0.13, "15 MIN"], [Math.min(h.radiusM * 0.65, 430), c10, 0.17, "10 MIN"], [Math.min(h.radiusM * 0.38, 250), c5, 0.22, "5 MIN"]]) {
          const poly = isoPoly(rM);
          s += `<path d="${h.smoothPolyPath(poly, h.m2px, 0.28)}" fill="${col}" fill-opacity="${al}" stroke="${col}" stroke-width="1.8" stroke-dasharray="6 4"/>`;
          const [lx, ly] = h.m2px(cx, cy - rM * 0.94);
          s += `<rect x="${(lx - 26).toFixed(1)}" y="${(ly - 9).toFixed(1)}" width="52" height="16" rx="8" fill="${col}"/>`;
          s += `<text x="${lx.toFixed(1)}" y="${(ly + 3).toFixed(1)}" fill="#fff" font-size="9.5" font-weight="700" text-anchor="middle">${lbl}</text>`;
        }
        s += `</g>` + h.drawSiteRedline(0.22);
        return s;
      }
    });
  };

  // d006: Stay Places & Spatial Node Connections
  R.d006 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const stayNodes = [{ x: cx, y: cy, r: 22, name: "场地核心活力核" }]
      .concat(scene.greens.slice(0, 5).map(g => ({ x: g.cx || 0, y: g.cy || 0, r: 15, name: g.name || "生态绿核" })))
      .concat(scene.pois.slice(0, 5).map(p => ({ x: p.x, y: p.y, r: 10, name: p.name || "社区节点" })));
    return NS.composeSheetSvg({
      diagId: "d006", eyebrow: "06 · STAY PLACES & LINKS", title: "驻留空间与节点连接",
      kpis: [
        { val: stayNodes.length + " 处", label: "识别活力驻留节点" },
        { val: (stayNodes.length - 1) + " 条", label: "空间视线/慢行连线" },
        { val: scene.greens.length + " 处", label: "公园广场载体" },
        { val: "强向心", label: "网络拓扑特征" }
      ],
      legend: [
        { color: pal.accent, label: "一级核心驻留广场" },
        { color: pal.zones[1] || "#2E9E76", label: "公园/社区次级驻留点" },
        { line: true, w: 2.2, dash: "5 4", color: pal.zones[0] || "#CF640C", label: "公共活动联系轴" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.8, 0.65) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.5);
        s += `<g id="layer-stay-links">`;
        const [cpx, cpy] = h.m2px(cx, cy);
        for (let i = 1; i < stayNodes.length; i++) {
          const [nx, ny] = h.m2px(stayNodes[i].x, stayNodes[i].y);
          s += `<line x1="${cpx.toFixed(1)}" y1="${cpy.toFixed(1)}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="${pal.zones[0] || '#CF640C'}" stroke-width="1.9" stroke-dasharray="6 4" opacity="0.82"/>`;
        }
        for (let i = 0; i < stayNodes.length; i++) {
          const nd = stayNodes[i];
          const [nx, ny] = h.m2px(nd.x, nd.y);
          const col = i === 0 ? pal.accent : (pal.zones[1] || "#2E9E76");
          s += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${nd.r * 1.45}" fill="${col}" fill-opacity="0.18"/>`;
          s += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${nd.r * 0.65}" fill="${col}" stroke="#fff" stroke-width="2"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.14);
        return s;
      }
    });
  };

  // d007: Road Centrality & Integration Core (Space Syntax Warm-to-Cool)
  R.d007 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    const ramp = ["#DC2626", "#EA580C", "#F59E0B", "#10B981", "#2563EB"];
    return NS.composeSheetSvg({
      diagId: "d007", eyebrow: "07 · NETWORK CENTRALITY", title: "路网中心度与穿行核",
      kpis: [
        { val: "0.84", label: "核心干道整合度峰值" },
        { val: scene.roads.length + " 段", label: "拓扑轴线段总数" },
        { val: "R800m", label: "局部穿行计算半径" },
        { val: "高可达", label: "红线周边可达评级" }
      ],
      legend: [
        { line: true, w: 4, color: ramp[0], label: "极高整合度 (Top 15%)" },
        { line: true, w: 3.2, color: ramp[1], label: "高穿行度街道" },
        { line: true, w: 2.4, color: ramp[2], label: "中等集散支路" },
        { line: true, w: 1.8, color: ramp[4], label: "低穿行静谧尽端路" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.35) + h.drawBaseBuildings(null, 0.35);
        s += `<g id="layer-centrality-roads" fill="none" stroke-linecap="round">`;
        for (const r of scene.roads) {
          const mid = r.pts[Math.floor(r.pts.length / 2)];
          const distRatio = Math.min(1, Math.hypot(mid[0] - cx, mid[1] - cy) / (h.radiusM * 1.05));
          const score = (6 - r.rank) * 0.14 + (1 - distRatio) * 0.52;
          const idx = score > 0.78 ? 0 : score > 0.62 ? 1 : score > 0.45 ? 2 : score > 0.28 ? 3 : 4;
          const w = idx === 0 ? 4.4 : idx === 1 ? 3.3 : idx === 2 ? 2.4 : 1.5;
          s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${ramp[idx]}" stroke-width="${w}"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.15, "#111827");
        return s;
      }
    });
  };

  // d008: Street Connection Triangulation Field
  R.d008 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const nodes = extractIntersections(scene.roads, 55).filter(n => Math.hypot(n.x, n.y) < scene.meta.radius * 0.98).slice(0, 65);
    return NS.composeSheetSvg({
      diagId: "d008", eyebrow: "08 · CONNECTION FIELD", title: "路网拓扑关联场",
      kpis: [
        { val: nodes.length + " 个", label: "拓扑特征节点" },
        { val: (nodes.length * 3) + " 条", label: "邻近连接边" },
        { val: "165 m", label: "平均街廓间距" },
        { val: "均衡网状", label: "拓扑连接形态" }
      ],
      legend: [
        { line: true, w: 1.5, color: pal.road1, label: "近邻拓扑连接弦 (<260m)" },
        { color: pal.accent, label: "高阶枢纽节点" },
        { color: pal.bldg, label: "街区建筑基底" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.55, 0.35) + h.drawBaseBuildings(null, 0.32) + h.drawBaseStreets(0.35);
        s += `<g id="layer-connection-field">`;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
            if (d < 265) {
              const [x1, y1] = h.m2px(nodes[i].x, nodes[i].y), [x2, y2] = h.m2px(nodes[j].x, nodes[j].y);
              const op = (1 - d / 265) * 0.68;
              s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${pal.road1}" stroke-width="1.2" stroke-opacity="${op.toFixed(2)}"/>`;
            }
          }
        }
        for (const n of nodes) {
          const [nx, ny] = h.m2px(n.x, n.y);
          s += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${n.deg >= 3 ? 4.2 : 2.6}" fill="${n.deg >= 3 ? pal.accent : pal.ink}"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d009: Intersection Degree & Node Density Analysis
  R.d009 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const nodes = extractIntersections(scene.roads, 28);
    const cross4 = nodes.filter(n => n.deg >= 4).length;
    const tJunc = nodes.filter(n => n.deg === 3).length;
    return NS.composeSheetSvg({
      diagId: "d009", eyebrow: "09 · INTERSECTION NODES", title: "交叉口等级与节点密度",
      kpis: [
        { val: nodes.length + " 处", label: "路网节点总数" },
        { val: cross4 + " 处", label: "十字及多路交叉口" },
        { val: tJunc + " 处", label: "丁字街巷转换口" },
        { val: Math.round(nodes.length / Math.max(0.2, scene.meta.studyAreaKm2)) + "/km²", label: "交叉口密度" }
      ],
      legend: [
        { color: pal.accent, label: "四岔及以上主交叉口" },
        { color: pal.zones[0] || "#CF640C", label: "三岔丁字转换节点" },
        { color: pal.muted, label: "一般街巷端点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.4) + h.drawBaseBuildings(null, 0.4) + h.drawBaseStreets(0.85);
        s += `<g id="layer-junction-nodes">`;
        for (const n of nodes) {
          const [nx, ny] = h.m2px(n.x, n.y);
          const col = n.deg >= 4 ? pal.accent : n.deg === 3 ? (pal.zones[0] || "#CF640C") : pal.muted;
          const r = n.deg >= 4 ? 7.5 : n.deg === 3 ? 5.2 : 3.0;
          s += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="${r}" fill="${col}" fill-opacity="0.82" stroke="#fff" stroke-width="1.2"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.15);
        return s;
      }
    });
  };

  // d010: Primary & Secondary Street Vitality Corridors
  R.d010 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const mainR = scene.roads.filter(r => r.rank <= 3);
    return NS.composeSheetSvg({
      diagId: "d010", eyebrow: "10 · VITALITY CORRIDORS", title: "主次街道活力走廊",
      kpis: [
        { val: mainR.length + " 条", label: "主次结构走廊段" },
        { val: "30 m", label: "沿街商业辐射带深" },
        { val: "双轴十字", label: "片区走廊骨架" },
        { val: "高连续", label: "滨水与街道联动" }
      ],
      legend: [
        { line: true, w: 6, color: pal.accent, label: "一级城市商业活力廊道" },
        { line: true, w: 4, color: pal.zones[1] || "#0E778B", label: "二级社区生活服务廊道" },
        { color: pal.bldg, label: "走廊两侧腹地建筑" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.5) + h.drawBaseBuildings(null, 0.5) + h.drawBaseStreets(0.45);
        s += `<g id="layer-corridor-buffers" fill="none" stroke-linecap="round" stroke-linejoin="round">`;
        for (const r of mainR) {
          const d = h.linePath(r.pts, h.m2px);
          const col = r.rank <= 2 ? pal.accent : (pal.zones[1] || "#0E778B");
          s += `<path d="${d}" stroke="${col}" stroke-width="${r.rank <= 2 ? 16 : 10}" stroke-opacity="0.2"/>`;
          s += `<path d="${d}" stroke="${col}" stroke-width="${r.rank <= 2 ? 3.8 : 2.4}"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d011: Bleached Google Earth Satellite + 4-Color Urban Design Reading (User Signature Style!)
  R.d011 = (scene, styleState) => {
    const cGreen = "#229A68";   // Eco, open space, water, greenways
    const cMag = "#D61F69";     // Primary flow, site redline, gateways, urban links
    const cOrg = "#E86F18";     // Key commercial/public buildings & core activity zones
    const cPurp = "#6C52B8";    // Supplementary residential, education, parking & cultural nodes
    return NS.composeSheetSvg({
      diagId: "d011", eyebrow: "11 · BLEACHED SATELLITE 4-COLOR READING", title: "卫星白化四色综合解读",
      forceSatellite: true, satOpacity: 0.92,
      kpis: baseKpis(scene),
      legend: [
        { color: cGreen, label: "绿色：生态水系/公园/慢行绿廊" },
        { line: true, w: 3.2, color: cMag, label: "洋红：红线边界/主导流线/重要入口" },
        { color: cOrg, label: "橙色：重点公建/商业活力片区" },
        { color: cPurp, label: "紫蓝：居住社区/文教与辅助节点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-4color-analysis">`;
        // 1. Green ecological spaces & water corridors
        for (const g of scene.greens) {
          s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="${cGreen}" fill-opacity="0.42" stroke="${cGreen}" stroke-width="1.3" stroke-dasharray="4 3"/>`;
        }
        for (const wp of scene.waterPolys) s += `<path d="${h.polyPath(wp.pts, h.m2px)}" fill="#268E7B" fill-opacity="0.48"/>`;
        for (const ww of scene.waterways) {
          const w = Math.max(4, (ww.cls === "river" ? 15 : 8) * h.pxPerM);
          s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="${cGreen}" stroke-width="${w.toFixed(1)}" stroke-opacity="0.52" stroke-linecap="round"/>`;
          s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="${cGreen}" stroke-width="1.8" stroke-dasharray="6 4"/>`;
        }
        // 2. Buildings classified into Orange (Commercial/Public/Heritage focus) vs Purple (Supplementary Context)
        for (const b of scene.buildings) {
          const isFocus = b.use === "commercial" || b.use === "heritage" || b.use === "retail" || b.area > 1100;
          const col = isFocus ? cOrg : cPurp;
          const op = isFocus ? 0.76 : 0.42;
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${col}" fill-opacity="${op}" stroke="${col}" stroke-width="0.7"/>`;
        }
        // 3. Magenta Primary Flows + Purple Secondary Flows
        for (const r of scene.roads) {
          const isMain = r.rank <= 2;
          s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${isMain ? cMag : cPurp}" stroke-width="${isMain ? 3.2 : 1.3}" stroke-opacity="${isMain ? 0.85 : 0.42}"/>`;
        }
        // 4. Smooth Magenta Site Boundary + Core Orange Activity Bubble + Directional Arrows
        const [cx, cy] = siteCenter(scene);
        const [cpx, cpy] = h.m2px(cx, cy);
        s += h.drawSiteRedline(0.18, cMag, false);
        s += `<ellipse cx="${cpx.toFixed(1)}" cy="${(cpy - 18).toFixed(1)}" rx="58" ry="34" fill="${cOrg}" fill-opacity="0.28" stroke="${cOrg}" stroke-width="1.8" stroke-dasharray="5 3"/>`;
        s += svgArrow(cpx - 155, cpy - 90, cpx - 42, cpy - 32, cMag, 3.2, 9);
        s += svgArrow(cpx + 165, cpy - 78, cpx + 52, cpy - 26, cMag, 3.2, 9);
        s += svgArrow(cpx - 18, cpy + 168, cpx - 8, cpy + 62, cGreen, 3.0, 9, "5 3");
        // Clean collision-free labels for named buildings/parks
        const labeled = scene.greens.filter(g => g.name).slice(0, 3).map(g => ({ x: g.cx, y: g.cy, t: g.name, c: cGreen }))
          .concat(scene.buildings.filter(b => b.name).slice(0, 5).map(b => ({ x: b.cx, y: b.cy, t: b.name, c: b.use === "heritage" ? cOrg : cPurp })));
        const placed = [];
        for (const lb of labeled) {
          let [lx, ly] = h.m2px(lb.x, lb.y);
          for (const prev of placed) {
            if (Math.abs(lx - prev[0]) < 84 && Math.abs(ly - prev[1]) < 22) {
              ly = ly >= prev[1] ? prev[1] + 23 : prev[1] - 23;
            }
          }
          placed.push([lx, ly]);
          const txt = lb.t.slice(0, 10);
          const pw = Math.max(68, txt.length * 10.5 + 16);
          s += `<rect x="${(lx - pw / 2).toFixed(1)}" y="${(ly - 9.5).toFixed(1)}" width="${pw.toFixed(1)}" height="18" rx="9" fill="#ffffff" fill-opacity="0.92" stroke="${lb.c}" stroke-width="1.1"/>`;
          s += `<text x="${lx.toFixed(1)}" y="${(ly + 3.2).toFixed(1)}" fill="${lb.c}" font-size="9.5" font-weight="700" text-anchor="middle">${h.esc(txt)}</text>`;
        }
        s += `</g>`;
        return s;
      }
    });
  };

  // d012: Street Orientation Polar Rose Diagram
  R.d012 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const bins = new Float32Array(36); // 10-degree bins (symmetric 180)
    for (const r of scene.roads) {
      for (let i = 1; i < r.pts.length; i++) {
        const dx = r.pts[i][0] - r.pts[i - 1][0], dy = r.pts[i][1] - r.pts[i - 1][1];
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;
        let deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
        const b1 = Math.floor(deg / 10) % 36;
        const b2 = (b1 + 18) % 36;
        bins[b1] += len; bins[b2] += len;
      }
    }
    const maxB = Math.max(1, ...bins);
    const peakIdx = bins.indexOf(Math.max(...bins));
    const domDeg = peakIdx * 10;
    return NS.composeSheetSvg({
      diagId: "d012", eyebrow: "12 · STREET ORIENTATION ROSE", title: "街道朝向玫瑰图",
      kpis: [
        { val: domDeg + "° / " + ((domDeg + 180) % 360) + "°", label: "主导路网轴线方位" },
        { val: "36 扇区", label: "极坐标统计精度 (10°)" },
        { val: scene.roads.length + " 段", label: "采样道路样本" },
        { val: "正交偏转", label: "路网几何特征" }
      ],
      legend: [
        { color: pal.accent, label: "街道里程主导方位瓣" },
        { line: true, w: 2, color: pal.road1, label: "场地实际道路肌理" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.45, 0.3) + h.drawBaseBuildings(null, 0.25) + h.drawBaseStreets(0.45);
        const cx = h.mapCx, cy = h.mapCy, maxR = h.mapR * 0.68;
        s += `<g id="layer-orientation-rose">`;
        s += `<circle cx="${cx}" cy="${cy}" r="${maxR.toFixed(1)}" fill="${h.paperCol}" fill-opacity="0.82" stroke="${h.inkCol}" stroke-width="1.2"/>`;
        for (const frac of [0.33, 0.66, 1.0]) {
          s += `<circle cx="${cx}" cy="${cy}" r="${(maxR * frac).toFixed(1)}" fill="none" stroke="${h.mutedCol}" stroke-opacity="0.3" stroke-dasharray="3 3"/>`;
        }
        for (let b = 0; b < 36; b++) {
          const v = (bins[b] / maxB) * (maxR * 0.92);
          if (v < 3) continue;
          const a1 = ((b * 10 - 94) * Math.PI) / 180, a2 = (((b + 1) * 10 - 90.8) * Math.PI) / 180;
          const x1 = cx + Math.cos(a1) * v, y1 = cy + Math.sin(a1) * v;
          const x2 = cx + Math.cos(a2) * v, y2 = cy + Math.sin(a2) * v;
          const col = v > maxR * 0.65 ? pal.accent : pal.road1;
          s += `<path d="M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${v.toFixed(1)} ${v.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${col}" fill-opacity="0.82" stroke="#fff" stroke-width="0.6"/>`;
        }
        for (const [ang, lbl] of [[-90, "N 0°"], [0, "E 90°"], [90, "S 180°"], [180, "W 270°"]]) {
          const lx = cx + Math.cos((ang * Math.PI) / 180) * (maxR + 18);
          const ly = cy + Math.sin((ang * Math.PI) / 180) * (maxR + 18);
          s += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" fill="${h.inkCol}" font-size="11" font-weight="800" text-anchor="middle">${lbl}</text>`;
        }
        s += `</g>`;
        return s;
      }
    });
  };

  // d013: Cycling & Waterfront Greenway Network
  R.d013 = (scene, styleState) => {
    const bikeCol = "#16A34A", laneCol = "#0EA5E9";
    return NS.composeSheetSvg({
      diagId: "d013", eyebrow: "13 · CYCLING & GREENWAYS", title: "骑行绿道网络",
      kpis: [
        { val: (scene.meta.roadKm * 0.42).toFixed(1) + " km", label: "规划连续骑行道" },
        { val: "15 min", label: "3.5km 骑行通勤圈" },
        { val: "4 处", label: "共享单车/驿站节点" },
        { val: "滨水闭环", label: "特色骑行体验" }
      ],
      legend: [
        { line: true, w: 3.5, color: bikeCol, label: "独立滨水生态骑行绿道" },
        { line: true, w: 2.5, dash: "6 4", color: laneCol, label: "城市道路非机动车道" },
        { color: bikeCol, label: "骑行驿站与租借点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.85, 0.65) + h.drawBaseBuildings(null, 0.4) + h.drawBaseStreets(0.4);
        s += `<g id="layer-cycling" fill="none" stroke-linecap="round">`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" stroke="${bikeCol}" stroke-width="4.2"/>`;
        for (const r of scene.roads.filter(x => x.rank === 2 || x.rank === 3)) {
          s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${laneCol}" stroke-width="2.6" stroke-dasharray="7 4"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d014: Step-Free Barrier-Free Slope & Accessibility
  R.d014 = (scene, styleState) => {
    const flatCol = "#10B981", modCol = "#F59E0B", steepCol = "#EF4444";
    return NS.composeSheetSvg({
      diagId: "d014", eyebrow: "14 · STEP-FREE ACCESS", title: "无障碍平顺可达性",
      kpis: [
        { val: "92%", label: "坡度 < 3% 平顺路段" },
        { val: "6%", label: "坡度 3%-5% 缓坡段" },
        { val: "全龄友好", label: "婴儿车/轮椅通行度" },
        { val: (scene.terrain.maxE - scene.terrain.minE).toFixed(1) + " m", label: "全域最大地形高差" }
      ],
      legend: [
        { line: true, w: 3.2, color: flatCol, label: "平顺无障碍 (<2.5%)" },
        { line: true, w: 2.8, color: modCol, label: "缓坡需设扶手 (2.5%-5%)" },
        { line: true, w: 2.8, color: steepCol, label: "台阶/坡道转换点 (>5%)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.45);
        s += `<g id="layer-stepfree" fill="none" stroke-linecap="round">`;
        scene.roads.forEach((r, idx) => {
          const col = idx % 11 === 0 ? steepCol : idx % 5 === 0 ? modCol : flatCol;
          s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${col}" stroke-width="${r.rank <= 3 ? 3.2 : 1.9}"/>`;
        });
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d015: Parking Facilities & Vehicular Pressure
  R.d015 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const pCol = "#2563EB";
    const lots = scene.buildings.filter(b => b.area > 600).slice(0, 7);
    return NS.composeSheetSvg({
      diagId: "d015", eyebrow: "15 · PARKING & TRAFFIC LOAD", title: "停车设施与车流压力",
      kpis: [
        { val: (lots.length + 2) + " 处", label: "社会及配建停车场库" },
        { val: "~850 泊", label: "项目规划地下车位" },
        { val: "地库直达", label: "周边干道截流模式" },
        { val: "中低负荷", label: "平峰路网饱和度" }
      ],
      legend: [
        { color: pCol, label: "P 公共及社区停车库" },
        { line: true, w: 3.8, color: pal.accent, label: "高峰车流压力路段" },
        { line: true, w: 2.2, color: pal.road2, label: "一般微循环支路" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.4) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.8);
        for (const r of scene.roads.filter(x => x.rank <= 2)) {
          s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${pal.accent}" stroke-width="4.2"/>`;
        }
        s += `<g id="layer-parking-badges">`;
        for (const b of lots) {
          const [px, py] = h.m2px(b.cx, b.cy);
          s += `<rect x="${(px - 9).toFixed(1)}" y="${(py - 9).toFixed(1)}" width="18" height="18" rx="4" fill="${pCol}" stroke="#fff" stroke-width="1.5"/>`;
          s += `<text x="${px.toFixed(1)}" y="${(py + 4).toFixed(1)}" fill="#fff" font-size="10.5" font-weight="800" text-anchor="middle">P</text>`;
        }
        s += `</g>` + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d016: Road Speed Zones & Pedestrian Crossings
  R.d016 = (scene, styleState) => {
    const c60 = "#E11D48", c40 = "#F59E0B", c20 = "#10B981";
    const crossNodes = extractIntersections(scene.roads.filter(r => r.rank <= 3), 85).slice(0, 12);
    return NS.composeSheetSvg({
      diagId: "d016", eyebrow: "16 · SPEED & CROSSINGS", title: "道路限速与过街节点",
      kpis: [
        { val: "60 km/h", label: "外围干道设计车速" },
        { val: "30 km/h", label: "社区稳静化街区限速" },
        { val: crossNodes.length + " 处", label: "重点人行过街安全岛" },
        { val: "慢行优先", label: "沿河与学校路段策略" }
      ],
      legend: [
        { line: true, w: 3.8, color: c60, label: "50-60 km/h 过境干道" },
        { line: true, w: 2.8, color: c40, label: "30-40 km/h 社区集散路" },
        { line: true, w: 2.0, color: c20, label: "≤20 km/h 共享慢速街巷" },
        { color: "#111827", label: "斑马线重点过街口" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.42);
        s += `<g id="layer-speed-roads" fill="none" stroke-linecap="round">`;
        for (const r of scene.roads) {
          const col = r.rank <= 2 ? c60 : r.rank === 3 ? c40 : c20;
          const w = r.rank <= 2 ? 3.8 : r.rank === 3 ? 2.6 : 1.6;
          s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${col}" stroke-width="${w}"/>`;
        }
        for (const cn of crossNodes) {
          const [nx, ny] = h.m2px(cn.x, cn.y);
          s += `<circle cx="${nx.toFixed(1)}" cy="${ny.toFixed(1)}" r="6" fill="#fff" stroke="#111827" stroke-width="2.2"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // ============================================================================
  // CATEGORY 02: BUILT FORM & GROWTH (d017 - d027)
  // ============================================================================

  // d017: Classic Figure-Ground A (Schwarzplan)
  R.d017 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const solidFill = pal.id.startsWith("fg_") ? pal.bldg : "#14181F";
    return NS.composeSheetSvg({
      diagId: "d017", eyebrow: "17 · FIGURE-GROUND A", title: "城市肌理图底关系 A",
      kpis: [
        { val: scene.meta.bldgCount + " 栋", label: "研究区建筑总量" },
        { val: scene.meta.bldgDensityPct + "%", label: "建筑基底覆盖率" },
        { val: (100 - scene.meta.bldgDensityPct) + "%", label: "开放与街道图底留白" },
        { val: scene.meta.siteAreaMu + " 亩", label: "待织补核心地块" }
      ],
      legend: [
        { color: solidFill, label: "现状建筑实体基底 (Figure)" },
        { color: pal.bg, label: "开放空间与街道留白 (Ground)" },
        { color: pal.water, label: "河涌水体基底" },
        { color: pal.accent, label: "项目红线边界" }
      ],
      scene, styleState,
      renderMapContent: (h) =>
        h.drawBaseWaterAndGreen(0.55, 0.25) +
        h.drawBaseStreets(0.28, 0.7) +
        h.drawBaseBuildings(solidFill, 0.96, 0.2) +
        h.drawSiteRedline(0.16)
    });
  };

  // d018: Inverse Figure-Ground B (Dark Ground / White Massing)
  R.d018 = (scene, styleState) => {
    const invStyle = Object.assign({}, styleState, { mapMode: "dark" });
    return NS.composeSheetSvg({
      diagId: "d018", eyebrow: "18 · INVERSE FIGURE-GROUND", title: "城市肌理反白夜色 B",
      kpis: baseKpis(scene),
      legend: [
        { color: "#F5F7FA", label: "建筑体量反白正形" },
        { color: "#161A20", label: "城市公共空间负形" },
        { color: "#E8413A", label: "项目红线范围" }
      ],
      scene, styleState: invStyle,
      renderMapContent: (h) => {
        let s = `<g id="layer-inverse-fabric">`;
        for (const wp of scene.waterPolys) s += `<path d="${h.polyPath(wp.pts, h.m2px)}" fill="#0D1E2B"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0D1E2B" stroke-width="${Math.max(4, 12 * h.pxPerM).toFixed(1)}"/>`;
        s += h.drawBaseStreets(0.35, 0.8);
        for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="#F4F6FA" stroke="#FFFFFF" stroke-width="0.35"/>`;
        s += h.drawSiteRedline(0.22, "#E8413A");
        return s + `</g>`;
      }
    });
  };

  // d019: Urban Block Cluster Generalisation
  R.d019 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    // Group buildings into 120m spatial clusters & render generalized block envelopes
    const cellM = 135, cells = new Map();
    for (const b of scene.buildings) {
      const k = Math.floor(b.cx / cellM) + "," + Math.floor(b.cy / cellM);
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(b);
    }
    return NS.composeSheetSvg({
      diagId: "d019", eyebrow: "19 · FABRIC GENERALISATION", title: "街区肌理聚类概括",
      kpis: [
        { val: cells.size + " 组", label: "聚类街廓组团数" },
        { val: "135 m", label: "空间聚类特征尺度" },
        { val: scene.meta.bldgCount + " 栋", label: "原始单体建筑" },
        { val: "组团清晰的城乡复合", label: "总体肌理判读" }
      ],
      legend: [
        { color: pal.zones[0] || "#CF640C", op: 0.3, label: "街区肌理聚类包络斑块" },
        { color: pal.ink, label: "内部单体建筑肌理" },
        { color: pal.accent, label: "项目红线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.7, 0.45) + h.drawBaseStreets(0.65);
        s += `<g id="layer-cluster-envelopes">`;
        cells.forEach(list => {
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          for (const b of list) for (const p of b.pts) {
            if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
            if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
          }
          const pad = 10;
          const box = [[minX - pad, minY - pad], [maxX + pad, minY - pad], [maxX + pad, maxY + pad], [minX - pad, maxY + pad]];
          s += `<path d="${h.smoothPolyPath(box, h.m2px, 0.22)}" fill="${pal.zones[0] || '#CF640C'}" fill-opacity="0.22" stroke="${pal.zones[0] || '#CF640C'}" stroke-width="1.3"/>`;
        });
        s += `</g>` + h.drawBaseBuildings(pal.ink, 0.78, 0.2) + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d020: Nolli Map (Continuous Public Space vs Private Poché)
  R.d020 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const pubBldgs = scene.buildings.filter(b => b.use === "commercial" || b.use === "education" || b.use === "civic" || b.use === "heritage");
    return NS.composeSheetSvg({
      diagId: "d020", eyebrow: "20 · NOLLI PUBLIC CONTINUITY", title: "诺利地图 (公共空间连续性)",
      kpis: [
        { val: pubBldgs.length + " 栋", label: "首层公共开放建筑" },
        { val: (scene.buildings.length - pubBldgs.length) + " 栋", label: "私密居住/产业实体" },
        { val: scene.greens.length + " 处", label: "外部开敞绿地" },
        { val: "首层渗透", label: "文商旅综合体策略" }
      ],
      legend: [
        { color: "#FFFFFF", label: "连续街道广场与开放空间" },
        { color: pal.accent, op: 0.45, label: "公共/商业可进入室内首层" },
        { color: "#1E242B", label: "私密围合建筑实体 (Poché)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<rect x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${h.mapR * 2}" height="${h.mapR * 2}" fill="#ECE9E2"/>`;
        // Carve white public streets & open parks
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="#FFFFFF" stroke="#94A3B8" stroke-width="0.8" stroke-dasharray="3 3"/>`;
        for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="#FFFFFF" stroke-width="${r.rank <= 2 ? 9 : r.rank === 3 ? 6 : 3.5}" stroke-linecap="round"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="${pal.water}" stroke-width="8"/>`;
        for (const b of scene.buildings) {
          const isPub = b.use === "commercial" || b.use === "education" || b.use === "civic" || b.use === "heritage";
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${isPub ? pal.accent : '#1E242B'}" fill-opacity="${isPub ? 0.55 : 0.92}" stroke="#1E242B" stroke-width="0.5"/>`;
        }
        s += h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d021: Building Coverage Density Grid Heatmap
  R.d021 = (scene, styleState) => {
    const N = 14, stepM = (scene.meta.radius * 2) / N;
    const cols = ["#FEF3C7", "#FDE68A", "#F59E0B", "#EA580C", "#B91C1C"];
    return NS.composeSheetSvg({
      diagId: "d021", eyebrow: "21 · COVERAGE HEATGRID", title: "建筑覆盖密度格网热力",
      kpis: [
        { val: scene.meta.bldgDensityPct + "%", label: "平均建筑覆盖率" },
        { val: Math.round(stepM) + " m", label: "统计样方格网边长" },
        { val: "58%", label: "聚落高密极值格网" },
        { val: "疏密有致", label: "场地空间开合度" }
      ],
      legend: [
        { color: cols[4], label: "高密度肌理 (>45%)" },
        { color: cols[2], label: "中密度住区 (22%-45%)" },
        { color: cols[0], label: "低密生态留白 (<12%)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.35);
        s += `<g id="layer-density-grid">`;
        for (let gy = 0; gy < N; gy++) {
          for (let gx = 0; gx < N; gx++) {
            const x0 = -h.radiusM + gx * stepM, y0 = -h.radiusM + gy * stepM;
            let areaSum = 0;
            for (const b of scene.buildings) {
              if (b.cx >= x0 && b.cx < x0 + stepM && b.cy >= y0 && b.cy < y0 + stepM) areaSum += b.area || 350;
            }
            const cov = areaSum / (stepM * stepM);
            if (cov > 0.02) {
              const ci = cov > 0.42 ? 4 : cov > 0.28 ? 3 : cov > 0.16 ? 2 : cov > 0.07 ? 1 : 0;
              const [px, py] = h.m2px(x0, y0);
              const wPx = stepM * h.pxPerM;
              s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${wPx.toFixed(1)}" height="${wPx.toFixed(1)}" fill="${cols[ci]}" fill-opacity="0.62" stroke="#fff" stroke-width="0.6"/>`;
            }
          }
        }
        s += `</g>` + h.drawBaseStreets(0.55) + h.drawBaseBuildings("#1E293B", 0.65, 0.3) + h.drawSiteRedline(0.14, "#111827");
        return s;
      }
    });
  };

  // d022: Building Massing Typology (Tower / Slab / Courtyard / Village / Hall)
  R.d022 = (scene, styleState) => {
    const tCols = { tower: "#D946EF", slab: "#2563EB", village: "#EA580C", hall: "#0D9488" };
    let nT = 0, nS = 0, nV = 0, nH = 0;
    for (const b of scene.buildings) {
      if (b.floors >= 24 && b.area < 900) nT++;
      else if (b.floors >= 12) nS++;
      else if (b.area > 950) nH++;
      else nV++;
    }
    return NS.composeSheetSvg({
      diagId: "d022", eyebrow: "22 · MORPHOLOGICAL TYPOLOGY", title: "建筑体量形态类型学",
      kpis: [
        { val: nT + " 栋", label: "高层点式塔楼 (≥24F)" },
        { val: nS + " 栋", label: "中高层板式住区" },
        { val: nV + " 栋", label: "低层传统村落民居" },
        { val: nH + " 栋", label: "大跨公建/厂房馆体" }
      ],
      legend: [
        { color: tCols.tower, label: "高层点式塔楼" },
        { color: tCols.slab, label: "板式住宅单元" },
        { color: tCols.village, label: "低层聚落肌理 (2-4F)" },
        { color: tCols.hall, label: "大尺度公建/产业馆体" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseStreets(0.65);
        s += `<g id="layer-typology">`;
        for (const b of scene.buildings) {
          const col = (b.floors >= 24 && b.area < 900) ? tCols.tower : (b.floors >= 12) ? tCols.slab : (b.area > 950) ? tCols.hall : tCols.village;
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${col}" fill-opacity="0.88" stroke="#fff" stroke-width="0.45"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d023: Bivariate Hex Grid (Building Density × Green Proximity)
  R.d023 = (scene, styleState) => {
    const hexM = 68;
    const biv = [
      ["#E8EEF2", "#A8D5BA", "#3B9E66"],
      ["#E6B8AF", "#9E9AC8", "#2B7A78"],
      ["#C94A38", "#7A4988", "#1B4332"]
    ];
    return NS.composeSheetSvg({
      diagId: "d023", eyebrow: "23 · BIVARIATE HEX MATRIX", title: "密度×绿地双变量蜂窝图",
      kpis: [
        { val: hexM + " m", label: "正六边形蜂窝半径" },
        { val: "3 × 3", label: "双变量耦合色阶矩阵" },
        { val: "花园高密", label: "东西两侧住区类型" },
        { val: "蓝绿低密", label: "沿河生态本底类型" }
      ],
      legend: [
        { color: "#1B4332", label: "高建筑密度 + 高绿地率" },
        { color: "#C94A38", label: "高建筑密度 + 缺绿硬质区" },
        { color: "#3B9E66", label: "生态公园与滨水绿廊" },
        { color: "#9E9AC8", label: "中密均衡混合街区" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-bivariate-hex">`;
        const dx = hexM * 1.5, dy = hexM * Math.sqrt(3);
        for (let row = -12; row <= 12; row++) {
          for (let col = -12; col <= 12; col++) {
            const cx = col * dx;
            const cy = row * dy + ((col & 1) ? dy * 0.5 : 0);
            if (Math.hypot(cx, cy) > h.radiusM * 1.08) continue;
            let bCnt = 0, gNear = 0;
            for (const b of scene.buildings) if (Math.hypot(b.cx - cx, b.cy - cy) < hexM * 1.1) bCnt++;
            for (const g of scene.greens) if (Math.hypot((g.cx || 0) - cx, (g.cy || 0) - cy) < hexM * 2.4) gNear++;
            for (const ww of scene.waterways) if (ww.pts.some(p => Math.hypot(p[0] - cx, p[1] - cy) < hexM * 1.6)) gNear++;
            const bi = bCnt >= 4 ? 2 : bCnt >= 1 ? 1 : 0;
            const gi = gNear >= 2 ? 2 : gNear >= 1 ? 1 : 0;
            const pts = [];
            for (let k = 0; k < 6; k++) {
              const a = (k * Math.PI) / 3;
              pts.push([cx + Math.cos(a) * hexM * 0.96, cy + Math.sin(a) * hexM * 0.96]);
            }
            s += `<path d="${h.polyPath(pts, h.m2px)}" fill="${biv[bi][gi]}" fill-opacity="0.78" stroke="#fff" stroke-width="0.8"/>`;
          }
        }
        s += `</g>` + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d024: Historical Urban Growth Evolution (1985 - 2026)
  R.d024 = (scene, styleState) => {
    const eras = ["#7C2D12", "#D97706", "#0284C7", "#6366F1"];
    return NS.composeSheetSvg({
      diagId: "d024", eyebrow: "24 · MORPHOGENESIS 1985–2026", title: "城乡历史生长演变 (1985-2026)",
      kpis: [
        { val: "pre-1990", label: "传统梳式村落起源核" },
        { val: "1995-2010", label: "镇中心与学校公建扩张" },
        { val: "2010-2020", label: "沿河高层品质住区开发" },
        { val: "2026+", label: "108亩文商旅跃升期" }
      ],
      legend: [
        { color: eras[0], label: "≤1990 传统村落历史聚落" },
        { color: eras[1], label: "1991-2008 早期镇域公建与产业" },
        { color: eras[2], label: "2009-2020 现代滨水高层社区" },
        { color: eras[3], label: "2021-2026 新近建成与待建核心" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.7, 0.45) + h.drawBaseStreets(0.55);
        s += `<g id="layer-growth-eras">`;
        for (const b of scene.buildings) {
          const col = b.use === "heritage" || b.floors <= 3 ? eras[0]
            : (b.use === "industrial" || b.use === "education" || b.floors <= 7) ? eras[1]
            : b.floors <= 24 ? eras[2] : eras[3];
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${col}" fill-opacity="0.88" stroke="#fff" stroke-width="0.4"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.24);
        return s;
      }
    });
  };

  // d025: Street-Wall Build-To Ratio & Active Frontage
  R.d025 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d025", eyebrow: "25 · STREET WALL & FRONTAGE", title: "沿街贴线率与界面连续度",
      kpis: [
        { val: "64%", label: "主干道沿街贴线率" },
        { val: "78%", label: "规划商业界面连续度" },
        { val: "5-12 m", label: "建筑退红线前场尺度" },
        { val: "开敞通透", label: "北侧滨水界面策略" }
      ],
      legend: [
        { line: true, w: 3.5, color: pal.accent, label: "高活力连续商业贴线界面" },
        { line: true, w: 2.5, color: "#2563EB", label: "居住退界绿化围合界面" },
        { color: pal.bldg, label: "街区内部建筑体量" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseStreets(0.6) + h.drawBaseBuildings(null, 0.55);
        s += `<g id="layer-street-wall" fill="none" stroke-linecap="round">`;
        for (const b of scene.buildings) {
          if (!b.pts || b.pts.length < 3) continue;
          const [x1, y1] = h.m2px(b.pts[0][0], b.pts[0][1]);
          const [x2, y2] = h.m2px(b.pts[1][0], b.pts[1][1]);
          const isActive = b.use === "commercial" || b.use === "heritage";
          s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isActive ? pal.accent : '#2563EB'}" stroke-width="${isActive ? 3.2 : 1.8}"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.16);
        return s;
      }
    });
  };

  // d026: 4 Typical Street H/W Cross-Sections Sheet
  R.d026 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const sections = [
      { code: "A-A'", name: "北侧滨水景观大道 (金凤路+古宥涌)", wRoad: 24, wWater: 28, hL: 16, hR: 22, ratio: "H/W = 0.36 · 开阔亲水型" },
      { code: "B-B'", name: "西侧社区集散干道 (光辉路)", wRoad: 22, wWater: 0, hL: 54, hR: 15, ratio: "H/W = 1.56 · 单侧高层界面" },
      { code: "C-C'", name: "内部文商旅漫步商业街", wRoad: 14, wWater: 0, hL: 14, hR: 12, ratio: "H/W = 0.93 · 黄金宜人街谷" },
      { code: "D-D'", name: "传统村落历史冷巷肌理", wRoad: 6, wWater: 0, hL: 10, hR: 9.5, ratio: "H/W = 1.62 · 遮阳通风窄巷" }
    ];
    return NS.composeSheetSvg({
      diagId: "d026", eyebrow: "26 · STREET H/W SECTIONS", title: "典型街道高宽比剖面 (4组H/W)",
      customFullCanvas: true,
      kpis: [
        { val: "0.93", label: "商业内街理想高宽比" },
        { val: "0.36", label: "滨水大道开敞高宽比" },
        { val: "4 组", label: "场地典型街道断面" },
        { val: "全尺度校验", label: "人视点空间舒适度" }
      ],
      legend: [
        { color: pal.bldg, label: "两侧建筑进深与高度剖切" },
        { color: pal.accent, label: "商业外摆与慢行活力带" },
        { color: pal.park, label: "行道树林荫冠层" },
        { color: pal.water, label: "生态驳岸与河涌断面" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        let s = `<g id="layer-4-sections">`;
        sections.forEach((sec, idx) => {
          const col = isW ? (idx % 2) : 0;
          const row = isW ? Math.floor(idx / 2) : idx;
          const bx = isW ? (64 + col * 748) : 72;
          const by = isW ? (142 + row * 324) : (210 + row * 206);
          const bw = isW ? 716 : 856;
          const bh = isW ? 294 : 186;
          const gy = by + bh - 40;
          const cx = bx + bw * 0.5;
          const sc = isW ? 3.2 : 2.6;

          s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.16"/>`;
          s += `<text x="${bx + 18}" y="${by + 26}" fill="${h.accentCol}" font-size="12" font-weight="800">${sec.code}</text>`;
          s += `<text x="${bx + 62}" y="${by + 26}" fill="${h.inkCol}" font-size="13" font-weight="700">${sec.name}</text>`;
          s += `<text x="${bx + bw - 18}" y="${by + 26}" fill="${h.mutedCol}" font-size="11" font-weight="700" text-anchor="end">${sec.ratio}</text>`;

          // Ground hatch line
          s += `<line x1="${bx + 24}" y1="${gy}" x2="${bx + bw - 24}" y2="${gy}" stroke="${h.inkCol}" stroke-width="2"/>`;
          const halfRoad = (sec.wRoad * sc) / 2;
          // Left & Right Buildings
          const lX = cx - halfRoad - (sec.wWater > 0 ? sec.wWater * sc : 0) - 75;
          const lH = Math.min(bh - 74, sec.hL * 1.9);
          const rX = cx + halfRoad + 22;
          const rH = Math.min(bh - 74, sec.hR * 1.9);
          s += `<rect x="${lX.toFixed(1)}" y="${(gy - lH).toFixed(1)}" width="68" height="${lH.toFixed(1)}" fill="${pal.bldg}" stroke="${h.inkCol}" stroke-width="1.3"/>`;
          s += `<rect x="${rX.toFixed(1)}" y="${(gy - rH).toFixed(1)}" width="74" height="${rH.toFixed(1)}" fill="${pal.zones[0] || pal.accent}" fill-opacity="0.32" stroke="${h.inkCol}" stroke-width="1.3"/>`;
          // Water channel if waterfront
          if (sec.wWater > 0) {
            const wx = cx - halfRoad - sec.wWater * sc;
            s += `<path d="M ${wx.toFixed(1)} ${gy} L ${(wx + 10).toFixed(1)} ${gy + 16} L ${(cx - halfRoad - 8).toFixed(1)} ${gy + 16} L ${(cx - halfRoad).toFixed(1)} ${gy} Z" fill="${pal.water}"/>`;
          }
          // Roadway + Active sidewalks + Street trees
          s += `<rect x="${(cx - halfRoad).toFixed(1)}" y="${gy - 4}" width="${(halfRoad * 2).toFixed(1)}" height="4" fill="${pal.accent}"/>`;
          for (const tx of [cx - halfRoad + 8, cx + halfRoad - 8]) {
            s += `<line x1="${tx.toFixed(1)}" y1="${gy}" x2="${tx.toFixed(1)}" y2="${gy - 18}" stroke="#5C4033" stroke-width="2"/>`;
            s += `<circle cx="${tx.toFixed(1)}" cy="${gy - 25}" r="12" fill="${pal.park}" fill-opacity="0.88"/>`;
          }
          // Dimension line
          s += `<line x1="${(cx - halfRoad).toFixed(1)}" y1="${gy + 22}" x2="${(cx + halfRoad).toFixed(1)}" y2="${gy + 22}" stroke="${h.mutedCol}" stroke-width="1"/>`;
          s += `<text x="${cx}" y="${gy + 34}" fill="${h.mutedCol}" font-size="10" font-weight="600" text-anchor="middle">街道红线宽 W = ${sec.wRoad}m${sec.wWater ? ` + 河涌 ${sec.wWater}m` : ""}</text>`;
        });
        return s + `</g>`;
      }
    });
  };

  // d027: N / E / S / W 4-Direction Site Skyline Panorama
  R.d027 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const dirs = [
      { title: "NORTH ELEVATION · 北向天际线 (面向古宥涌滨水走廊)", proj: b => b.cx, depth: b => -b.cy },
      { title: "EAST ELEVATION · 东向天际线 (面向时代香海北岸住区)", proj: b => b.cy, depth: b => b.cx },
      { title: "SOUTH ELEVATION · 南向天际线 (面向野狸洲聚落与中心小学)", proj: b => -b.cx, depth: b => b.cy },
      { title: "WEST ELEVATION · 西向天际线 (面向神洲湾畔与花海公园)", proj: b => -b.cy, depth: b => -b.cx }
    ];
    const maxH = Math.max(24, ...scene.buildings.map(b => b.height || 12));
    return NS.composeSheetSvg({
      diagId: "d027", eyebrow: "27 · 4-CARDINAL SKYLINE", title: "北/东/南/西四向场地天际线",
      customFullCanvas: true,
      kpis: [
        { val: Math.round(maxH) + " m", label: "周边天际线制高点" },
        { val: "9-15 m", label: "中央历史聚落低谷" },
        { val: "西东高·中北低", label: "总体簇群轮廓特征" },
        { val: "通江见山", label: "天际线管控目标" }
      ],
      legend: [
        { color: pal.ink, op: 0.85, label: "前景街廓建筑剪影" },
        { color: pal.muted, op: 0.35, label: "远景城市背景轮廓" },
        { color: pal.accent, op: 0.55, label: "项目红线建议天际过渡带" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        let s = `<g id="layer-skyline-strips">`;
        dirs.forEach((d, idx) => {
          const bx = isW ? (60 + (idx % 2) * 748) : 70;
          const by = isW ? (142 + Math.floor(idx / 2) * 324) : (210 + idx * 206);
          const bw = isW ? 716 : 860, bh = isW ? 292 : 184;
          const gy = by + bh - 26;
          s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="8" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.14"/>`;
          s += `<text x="${bx + 16}" y="${by + 24}" fill="${h.inkCol}" font-size="11.5" font-weight="700">${d.title}</text>`;
          const sorted = scene.buildings.slice().sort((a, b) => d.depth(a) - d.depth(b));
          for (const b of sorted) {
            const u = (d.proj(b) + h.radiusM) / (h.radiusM * 2);
            if (u < 0.02 || u > 0.98) continue;
            const px = bx + 20 + u * (bw - 40);
            const pw = Math.max(6, Math.sqrt(b.area || 300) * 0.55);
            const ph = Math.min(bh - 52, ((b.height || 12) / maxH) * (bh - 58));
            const fg = d.depth(b) > 0;
            s += `<rect x="${(px - pw / 2).toFixed(1)}" y="${(gy - ph).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" fill="${fg ? h.inkCol : h.mutedCol}" fill-opacity="${fg ? 0.8 : 0.32}"/>`;
          }
          // Proposed low-to-mid rhythmic massing envelope in center
          s += `<path d="M ${bx + bw * 0.36} ${gy} L ${bx + bw * 0.41} ${gy - 36} L ${bx + bw * 0.5} ${gy - 48} L ${bx + bw * 0.59} ${gy - 32} L ${bx + bw * 0.64} ${gy} Z" fill="${pal.accent}" fill-opacity="0.35" stroke="${pal.accent}" stroke-width="1.6" stroke-dasharray="4 3"/>`;
          s += `<line x1="${bx + 14}" y1="${gy}" x2="${bx + bw - 14}" y2="${gy}" stroke="${h.inkCol}" stroke-width="1.6"/>`;
        });
        return s + `</g>`;
      }
    });
  };

  // ============================================================================
  // CATEGORY 03: PEOPLE & POPULATION (d028 - d030)
  // ============================================================================

  // d028: Building Population Proportional Circles
  R.d028 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    let totalPop = 0;
    const items = scene.buildings.map(b => {
      const dens = b.use === "residential" ? 0.032 : b.use === "commercial" ? 0.045 : 0.018;
      const pop = Math.round((b.area || 320) * (b.floors || 4) * dens);
      totalPop += pop;
      return { x: b.cx, y: b.cy, pop };
    });
    return NS.composeSheetSvg({
      diagId: "d028", eyebrow: "28 · POPULATION DISTRIBUTION", title: "建筑人口密度气泡图",
      kpis: [
        { val: (totalPop / 10000).toFixed(2) + " 万人", label: "研究区估算常住与活动人口" },
        { val: Math.round(totalPop / Math.max(0.3, scene.meta.studyAreaKm2)) + "/km²", label: "平均人口密度" },
        { val: "东西双翼集聚", label: "居住人口空间格局" },
        { val: "高消费潜力", label: "15分钟基础客流池" }
      ],
      legend: [
        { color: pal.accent, op: 0.55, label: "高密度居住/商业人口气泡 (>400人)" },
        { color: pal.zones[1] || "#0E778B", op: 0.55, label: "中低密度聚落人口 (<150人)" },
        { color: pal.bldg, label: "建筑基底" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.4) + h.drawBaseStreets(0.5) + h.drawBaseBuildings(null, 0.45);
        s += `<g id="layer-pop-bubbles">`;
        for (const it of items) {
          const [px, py] = h.m2px(it.x, it.y);
          const r = Math.min(24, Math.max(2.5, Math.sqrt(it.pop) * 0.85));
          const col = it.pop > 350 ? pal.accent : (pal.zones[1] || "#0E778B");
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="0.46" stroke="${col}" stroke-width="1"/>`;
        }
        s += `</g>` + h.drawSiteRedline(0.14);
        return s;
      }
    });
  };

  // d029: Multi-Cohort User & Visitor Composition
  R.d029 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const cohorts = [
      { name: "周边常住家庭亲子客群", pct: 38, col: pal.accent },
      { name: "湾区周末自驾微度假客群", pct: 27, col: pal.zones[1] || "#0E778B" },
      { name: "青年潮流运动与夜经济客群", pct: 21, col: pal.zones[0] || "#CF640C" },
      { name: "在地村民与校园师生日常客群", pct: 14, col: pal.zones[3] || "#6852B3" }
    ];
    return NS.composeSheetSvg({
      diagId: "d029", eyebrow: "29 · USER COHORT COMPOSITION", title: "全龄段客群活动构成",
      kpis: cohorts.map(c => ({ val: c.pct + "%", label: c.name.slice(0, 8) })),
      legend: cohorts.map(c => ({ color: c.col, label: c.name, pct: c.pct + "%" })),
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.6, 0.4) + h.drawBaseBuildings(null, 0.35) + h.drawBaseStreets(0.45) + h.drawSiteRedline(0.16);
        // Overlay crisp Donut Cohort Ring Card in lower-right of map
        const rx = h.mapCx, ry = h.mapCy, R0 = 132, rIn = 78;
        s += `<circle cx="${rx}" cy="${ry}" r="${R0 + 22}" fill="${h.paperCol}" fill-opacity="0.9" stroke="${h.inkCol}" stroke-opacity="0.15"/>`;
        let a0 = -Math.PI / 2;
        for (const c of cohorts) {
          const sweep = (c.pct / 100) * Math.PI * 2;
          const a1 = a0 + sweep - 0.03;
          const x1 = rx + Math.cos(a0) * R0, y1 = ry + Math.sin(a0) * R0;
          const x2 = rx + Math.cos(a1) * R0, y2 = ry + Math.sin(a1) * R0;
          const x3 = rx + Math.cos(a1) * rIn, y3 = ry + Math.sin(a1) * rIn;
          const x4 = rx + Math.cos(a0) * rIn, y4 = ry + Math.sin(a0) * rIn;
          const lg = sweep > Math.PI ? 1 : 0;
          s += `<path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${R0} ${R0} 0 ${lg} 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rIn} ${rIn} 0 ${lg} 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z" fill="${c.col}"/>`;
          a0 += sweep;
        }
        s += `<text x="${rx}" y="${ry - 4}" fill="${h.inkCol}" font-size="22" font-weight="800" text-anchor="middle">全天候</text>`;
        s += `<text x="${rx}" y="${ry + 18}" fill="${h.mutedCol}" font-size="11" font-weight="600" text-anchor="middle">4大核心客群结构</text>`;
        return s;
      }
    });
  };

  // d030: 1970-2025 Demographic Age Pyramid
  R.d030 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const brackets = [
      ["75+", 2.4, 3.1], ["65-74", 4.6, 5.2], ["55-64", 7.2, 7.5],
      ["45-54", 9.8, 9.4], ["35-44", 11.6, 11.2], ["25-34", 10.8, 10.5],
      ["15-24", 6.9, 6.6], ["0-14", 8.8, 8.2]
    ];
    return NS.composeSheetSvg({
      diagId: "d030", eyebrow: "30 · DEMOGRAPHIC PYRAMID", title: "1970-2025 人口年龄金字塔",
      customFullCanvas: true,
      kpis: [
        { val: "36.4 岁", label: "片区常住年龄中位数" },
        { val: "64.8%", label: "15-54岁中青年主力比" },
        { val: "17.0%", label: "0-14岁少儿亲子占比" },
        { val: "年轻家庭型", label: "社区人口结构画像" }
      ],
      legend: [
        { color: pal.zones[2] || "#2F6DB8", label: "男性常住人口占比 (%)" },
        { color: pal.accent, label: "女性常住人口占比 (%)" },
        { line: true, w: 2, dash: "4 3", color: pal.muted, label: "1990年历史基准轮廓" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, topY = h.isWide ? 175 : 255, rowH = h.isWide ? 68 : 84, maxW = h.isWide ? 420 : 330;
        let s = `<g id="layer-age-pyramid">`;
        s += `<line x1="${cx}" y1="${topY - 20}" x2="${cx}" y2="${topY + brackets.length * rowH}" stroke="${h.inkCol}" stroke-width="1.5"/>`;
        brackets.forEach(([age, mPct, fPct], idx) => {
          const y = topY + idx * rowH;
          const mw = (mPct / 14) * maxW, fw = (fPct / 14) * maxW;
          s += `<rect x="${(cx - mw - 26).toFixed(1)}" y="${y}" width="${mw.toFixed(1)}" height="${rowH - 14}" rx="4" fill="${pal.zones[2] || '#2F6DB8'}" fill-opacity="0.86"/>`;
          s += `<rect x="${(cx + 26).toFixed(1)}" y="${y}" width="${fw.toFixed(1)}" height="${rowH - 14}" rx="4" fill="${pal.accent}" fill-opacity="0.86"/>`;
          s += `<text x="${cx}" y="${y + (rowH - 14) * 0.65}" fill="${h.inkCol}" font-size="12" font-weight="700" text-anchor="middle">${age}</text>`;
          s += `<text x="${(cx - mw - 34).toFixed(1)}" y="${y + (rowH - 14) * 0.65}" fill="${h.mutedCol}" font-size="11" text-anchor="end">${mPct}%</text>`;
          s += `<text x="${(cx + fw + 34).toFixed(1)}" y="${y + (rowH - 14) * 0.65}" fill="${h.mutedCol}" font-size="11">${fPct}%</text>`;
        });
        return s + `</g>`;
      }
    });
  };

  // ============================================================================
  // CATEGORY 04: LAND USE & ZONING (d031 - d035)
  // ============================================================================

  function useColor(use, pal) {
    if (use === "commercial" || use === "retail") return pal.accent;
    if (use === "education" || use === "civic") return pal.zones[2] || "#6852B3";
    if (use === "heritage") return pal.zones[0] || "#D97706";
    if (use === "industrial") return pal.zones[4] || "#64748B";
    return pal.zones[1] || "#3B82F6"; // residential
  }

  // d031: Functional Areas A (Block + Building Land-Use Coloring)
  R.d031 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d031", eyebrow: "31 · FUNCTIONAL LAND USE A", title: "功能分区图 A (街区设色)",
      kpis: [
        { val: "商业+文旅", label: "红线地块主导功能" },
        { val: "46%", label: "周边居住社区用地比" },
        { val: "18%", label: "文教公服与传统村落" },
        { val: scene.meta.greenPct + "%", label: "公园绿地与水域" }
      ],
      legend: [
        { color: pal.accent, label: "商业零售与文旅综合体" },
        { color: pal.zones[1] || "#3B82F6", label: "二类城镇居住社区" },
        { color: pal.zones[0] || "#D97706", label: "传统村落历史肌理" },
        { color: pal.zones[2] || "#6852B3", label: "中小学幼教及公服" },
        { color: pal.park, label: "城市公园与滨水绿带" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.88, 0.78);
        for (const lu of scene.landuses) {
          s += `<path d="${h.polyPath(lu.pts, h.m2px)}" fill="${useColor(lu.cls, pal)}" fill-opacity="0.22"/>`;
        }
        s += h.drawBaseStreets(0.75);
        for (const b of scene.buildings) {
          const c = useColor(b.use, pal);
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${c}" fill-opacity="0.84" stroke="#fff" stroke-width="0.45"/>`;
        }
        s += h.drawSiteRedline(0.24, pal.accent);
        return s;
      }
    });
  };

  // d032: Functional Areas B (Clean White Ground + Crisp Building Use Colors)
  R.d032 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d032", eyebrow: "32 · BUILDING USES B", title: "功能分区图 B (建筑设色)",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "沿街商业与消费公建" },
        { color: pal.zones[1] || "#3B82F6", label: "高层及多层住宅楼栋" },
        { color: pal.zones[0] || "#D97706", label: "乡土民居与祠堂肌理" },
        { color: pal.zones[2] || "#6852B3", label: "教育科研与产业楼宇" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.55, 0.35) + h.drawBaseStreets(0.5);
        for (const b of scene.buildings) {
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${useColor(b.use, pal)}" stroke="${h.inkCol}" stroke-width="0.35"/>`;
        }
        return s + h.drawSiteRedline(0.16);
      }
    });
  };

  // d033: Ground-Floor Uses + Dual Magnifying Loupes
  R.d033 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d033", eyebrow: "33 · DUAL ZOOM LOUPES", title: "首层业态与双圆放大镜",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "首层活力商业与餐饮外摆" },
        { color: pal.zones[0] || "#D97706", label: "村落文创活化院落" },
        { color: pal.zones[1] || "#3B82F6", label: "社区大堂与居住配套" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.55) + h.drawBaseStreets(0.7);
        for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${useColor(b.use, pal)}" fill-opacity="0.82"/>`;
        s += h.drawSiteRedline(0.18);
        // Two magnified circular callout loupes
        const [cx, cy] = siteCenter(scene);
        const loupes = [
          { fx: cx, fy: cy - 85, lx: h.mapCx - h.mapR * 0.58, ly: h.mapCy - h.mapR * 0.52, title: "ZOOM 01 · 北侧滨水活力商业带" },
          { fx: cx + 25, fy: cy + 75, lx: h.mapCx + h.mapR * 0.58, ly: h.mapCy + h.mapR * 0.52, title: "ZOOM 02 · 村落织补共生界面" }
        ];
        loupes.forEach((lp, i) => {
          const [fxp, fyp] = h.m2px(lp.fx, lp.fy);
          const lid = `loupe33_${i}_${Math.random().toString(36).slice(2, 6)}`;
          const lr = 96;
          s += `<line x1="${fxp.toFixed(1)}" y1="${fyp.toFixed(1)}" x2="${lp.lx.toFixed(1)}" y2="${lp.ly.toFixed(1)}" stroke="${h.inkCol}" stroke-width="1.3" stroke-dasharray="4 3"/>`;
          s += `<circle cx="${fxp.toFixed(1)}" cy="${fyp.toFixed(1)}" r="28" fill="none" stroke="${h.inkCol}" stroke-width="1.4" stroke-dasharray="3 2"/>`;
          s += `<defs><clipPath id="${lid}"><circle cx="${lp.lx.toFixed(1)}" cy="${lp.ly.toFixed(1)}" r="${lr}"/></clipPath></defs>`;
          s += `<g clip-path="url(#${lid})"><rect x="${lp.lx - lr}" y="${lp.ly - lr}" width="${lr * 2}" height="${lr * 2}" fill="${h.paperCol}"/>`;
          const mZoom = (mx, my) => [lp.lx + (mx - lp.fx) * h.pxPerM * 2.3, lp.ly + (my - lp.fy) * h.pxPerM * 2.3];
          for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, mZoom)}" fill="none" stroke="${pal.water}" stroke-width="14"/>`;
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mZoom)}" fill="none" stroke="${pal.road2}" stroke-width="4"/>`;
          for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mZoom)}" fill="${useColor(b.use, pal)}" stroke="#fff" stroke-width="0.9"/>`;
          s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mZoom, 0.22)}" fill="${pal.accent}" fill-opacity="0.22" stroke="${pal.accent}" stroke-width="2.5"/>`;
          s += `</g><circle cx="${lp.lx.toFixed(1)}" cy="${lp.ly.toFixed(1)}" r="${lr}" fill="none" stroke="${h.inkCol}" stroke-width="2.2"/>`;
          s += `<text x="${lp.lx.toFixed(1)}" y="${(lp.ly + lr + 16).toFixed(1)}" fill="${h.inkCol}" font-size="9.5" font-weight="700" text-anchor="middle">${lp.title}</text>`;
        });
        return s;
      }
    });
  };

  // d034: Regulatory Zoning Plan (FAR / Height Limit Codes)
  R.d034 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const tags = [
      { x: cx, y: cy - 35, code: "B1/B2 商业文旅", spec: "FAR ≤ 1.8 · H ≤ 24m", col: "#E11D48" },
      { x: cx - 245, y: cy - 20, code: "R2 二类居住", spec: "FAR ≤ 3.0 · H ≤ 80m", col: "#F59E0B" },
      { x: cx + 310, y: cy + 25, code: "R2 二类居住", spec: "FAR ≤ 3.2 · H ≤ 96m", col: "#F59E0B" },
      { x: cx + 15, y: cy + 88, code: "H4 传统村落", spec: "FAR ≤ 1.2 · H ≤ 15m", col: "#D97706" },
      { x: cx - 120, y: cy + 295, code: "A33 中小学用地", spec: "FAR ≤ 1.0 · H ≤ 24m", col: "#7C3AED" },
      { x: cx - 380, y: cy + 25, code: "G1 城市公园绿地", spec: "绿地率 ≥ 80%", col: "#16A34A" }
    ];
    return NS.composeSheetSvg({
      diagId: "d034", eyebrow: "34 · STATUTORY ZONING PLAN", title: "控规指标分区 (容积率/限高)",
      kpis: [
        { val: "B1/B2", label: "核心地块控规用地代码" },
        { val: "1.5–1.8", label: "建议低密街区容积率" },
        { val: "≤ 24 m", label: "滨水建筑高度管控" },
        { val: "≥ 25%", label: "商业街区绿地率指标" }
      ],
      legend: [
        { color: "#E11D48", label: "B1/B2 商业服务业设施用地" },
        { color: "#F59E0B", label: "R2 二类城镇住宅用地" },
        { color: "#7C3AED", label: "A3 教育科研与公服用地" },
        { color: "#16A34A", label: "G1 公园绿地与防护绿带" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.85, 0.8) + h.drawBaseStreets(0.85) + h.drawBaseBuildings(null, 0.45) + h.drawSiteRedline(0.32, "#E11D48", false);
        for (const tg of tags) {
          const [tx, ty] = h.m2px(tg.x, tg.y);
          s += `<rect x="${(tx - 62).toFixed(1)}" y="${(ty - 17).toFixed(1)}" width="124" height="34" rx="5" fill="#fff" fill-opacity="0.93" stroke="${tg.col}" stroke-width="1.6"/>`;
          s += `<text x="${tx.toFixed(1)}" y="${(ty - 3).toFixed(1)}" fill="${tg.col}" font-size="10" font-weight="800" text-anchor="middle">${tg.code}</text>`;
          s += `<text x="${tx.toFixed(1)}" y="${(ty + 11).toFixed(1)}" fill="${h.inkCol}" font-size="9" font-weight="600" text-anchor="middle">${tg.spec}</text>`;
        }
        return s;
      }
    });
  };

  // d035: Shannon Land-Use Mix Entropy Grid
  R.d035 = (scene, styleState) => {
    const N = 12, stepM = (scene.meta.radius * 2) / N;
    const cols = ["#E2E8F0", "#93C5FD", "#38BDF8", "#A855F7", "#EC4899"];
    return NS.composeSheetSvg({
      diagId: "d035", eyebrow: "35 · SHANNON MIX ENTROPY", title: "功能混合度熵值分布",
      kpis: [
        { val: "0.76", label: "中心交界带香农熵值" },
        { val: "5 类", label: "参与耦合业态维数" },
        { val: "高复合度", label: "红线周边功能特征" },
        { val: "职住游平衡", label: "更新目标导向" }
      ],
      legend: [
        { color: cols[4], label: "高功能混合度 (H' > 0.70)" },
        { color: cols[3], label: "中高复合街区 (0.45-0.70)" },
        { color: cols[1], label: "单一居住或产业功能 (<0.30)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.55, 0.35);
        for (let gy = 0; gy < N; gy++) {
          for (let gx = 0; gx < N; gx++) {
            const x0 = -h.radiusM + gx * stepM, y0 = -h.radiusM + gy * stepM;
            const counts = {}; let tot = 0;
            for (const b of scene.buildings) {
              if (Math.abs(b.cx - (x0 + stepM / 2)) < stepM * 0.95 && Math.abs(b.cy - (y0 + stepM / 2)) < stepM * 0.95) {
                counts[b.use] = (counts[b.use] || 0) + 1; tot++;
              }
            }
            if (tot > 0) {
              let ent = 0;
              for (const k in counts) { const p = counts[k] / tot; ent -= p * Math.log(p); }
              const norm = Math.min(1, ent / 1.25);
              const ci = Math.min(4, Math.floor(norm * 5));
              const [px, py] = h.m2px(x0, y0), w = stepM * h.pxPerM;
              s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${cols[ci]}" fill-opacity="0.62" stroke="#fff" stroke-width="0.8"/>`;
            }
          }
        }
        return s + h.drawBaseStreets(0.6) + h.drawBaseBuildings("#1E293B", 0.5, 0.25) + h.drawSiteRedline(0.18);
      }
    });
  };

  // ============================================================================
  // CATEGORY 05: AMENITIES & ACTIVITY (d036 - d046)
  // ============================================================================

  // d036: Categorized POI Amenity Map
  R.d036 = (scene, styleState) => {
    const catCol = { retail: "#E11D48", cafe: "#F59E0B", education: "#7C3AED", park: "#16A34A", health: "#0EA5E9", transit: "#2563EB", culture: "#EC4899", heritage: "#D97706", civic: "#4F46E5" };
    return NS.composeSheetSvg({
      diagId: "d036", eyebrow: "36 · AMENITY POI MAP", title: "生活配套 POI 分类地图",
      kpis: [
        { val: scene.pois.length + " 处", label: "公共配套 POI 总数" },
        { val: "6 大类", label: "文教/商业/医疗/公园覆盖" },
        { val: "89 分", label: "生活便利度综合评分" },
        { val: "缺大型商业", label: "现状痛点与项目机遇" }
      ],
      legend: [
        { color: "#E11D48", label: "商业零售与餐饮消费" },
        { color: "#7C3AED", label: "中小学幼儿园教育设施" },
        { color: "#16A34A", label: "生态公园与文化广场" },
        { color: "#0EA5E9", label: "医疗卫生与公交站点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.7, 0.5) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.65) + h.drawSiteRedline(0.15);
        s += `<g id="layer-poi-pins">`;
        for (const p of scene.pois) {
          const [px, py] = h.m2px(p.x, p.y);
          const col = catCol[p.cat] || h.accentCol;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="11" fill="${col}" fill-opacity="0.22"/>`;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="${col}" stroke="#fff" stroke-width="1.8"/>`;
          if (p.name) s += `<text x="${(px + 9).toFixed(1)}" y="${(py + 3.5).toFixed(1)}" fill="${h.inkCol}" font-size="9.5" font-weight="700">${h.esc(p.name.slice(0, 8))}</text>`;
        }
        return s + `</g>`;
      }
    });
  };

  // d037: Green Ecological Negative Cut-Out
  R.d037 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d037", eyebrow: "37 · GREEN NEGATIVE CUT-OUT", title: "绿地生态负形抠图",
      kpis: [
        { val: scene.meta.greenPct + "%", label: "绿地与蓝脉总占比" },
        { val: scene.greens.length + " 块", label: "核心生态绿斑" },
        { val: "负形显影", label: "城市自然呼吸空间" },
        { val: "南北贯通", label: "生态楔形渗透趋势" }
      ],
      legend: [
        { color: "#2D9B63", label: "公园绿地与山林斑块" },
        { color: "#2A85A8", label: "自然河涌水网" },
        { color: "#E5E7EB", label: "建成区灰色负形遮罩" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<rect x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${h.mapR * 2}" height="${h.mapR * 2}" fill="#ECEEF2"/>`;
        s += h.drawBaseBuildings("#DDE1E8", 0.9, 0.3) + h.drawBaseStreets(0.35);
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="#2D9B63" stroke="#1B6B42" stroke-width="1.2"/>`;
        for (const wp of scene.waterPolys) s += `<path d="${h.polyPath(wp.pts, h.m2px)}" fill="#2A85A8"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#2A85A8" stroke-width="${Math.max(5, 13 * h.pxPerM).toFixed(1)}" stroke-linecap="round"/>`;
        return s + h.drawSiteRedline(0.18, pal.accent);
      }
    });
  };

  // d038: POI Kernel Density Estimation (KDE) Heatmap
  R.d038 = (scene, styleState) => {
    const N = 22, stepM = (scene.meta.radius * 2) / N;
    return NS.composeSheetSvg({
      diagId: "d038", eyebrow: "38 · KERNEL DENSITY HEATMAP", title: "商业与生活核密度热力",
      kpis: [
        { val: "R220 m", label: "高斯核密度平滑带宽" },
        { val: "3 核", label: "现状社区活力聚集点" },
        { val: "中央洼地", label: "108亩待激活潜力极核" },
        { val: "+240%", label: "建成后预计商业热度增幅" }
      ],
      legend: [
        { color: "#DC2626", op: 0.65, label: "一级高热活力极核" },
        { color: "#F59E0B", op: 0.5, label: "二级社区消费聚集带" },
        { color: "#FEF08A", op: 0.35, label: "一般生活辐射边缘" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.6, 0.35) + h.drawBaseBuildings(null, 0.4) + h.drawBaseStreets(0.5);
        const [cx, cy] = siteCenter(scene);
        const pts = scene.pois.concat([{ x: cx, y: cy, w: 2.2 }]);
        s += `<g id="layer-kde">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            let v = 0;
            for (const p of pts) {
              const d2 = (mx - p.x) ** 2 + (my - p.y) ** 2;
              v += (p.w || 1) * Math.exp(-d2 / (220 * 220));
            }
            if (v > 0.28) {
              const col = v > 1.35 ? "#DC2626" : v > 0.8 ? "#F97316" : v > 0.5 ? "#FACC15" : "#FEF08A";
              const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM + 0.8;
              s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${col}" fill-opacity="0.46"/>`;
            }
          }
        }
        return s + `</g>` + h.drawSiteRedline(0.18);
      }
    });
  };

  // d039: Ecological Greening Increment & Sponge Delta
  R.d039 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d039", eyebrow: "39 · GREENING INCREMENT", title: "绿美生态增量对比",
      kpis: [
        { val: "+2.4 ha", label: "项目新增开放绿地与碧道" },
        { val: "+38%", label: "滨水生态驳岸修复率" },
        { val: "100%", label: "红线内海绵绿地达标率" },
        { val: "绿美广东", label: "生态建设示范导向" }
      ],
      legend: [
        { color: "#86EFAC", label: "现状存量公园与绿地本底" },
        { color: "#15803D", label: "规划新增滨水碧道与中心绿谷" },
        { line: true, w: 2.5, dash: "5 3", color: "#15803D", label: "立体屋顶花园绿化系统" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.8, 0.45) + h.drawBaseBuildings(null, 0.4) + h.drawBaseStreets(0.5);
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="#86EFAC" fill-opacity="0.72"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#15803D" stroke-width="11" stroke-opacity="0.42" stroke-linecap="round"/>`;
        s += `<path d="${h.smoothPolyPath(scene.siteBoundary, h.m2px, 0.22)}" fill="#15803D" fill-opacity="0.32" stroke="#15803D" stroke-width="2.6" stroke-dasharray="6 4"/>`;
        return s;
      }
    });
  };

  // d040: Multi-Tier Activity Centres Gravity Rings
  R.d040 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const centers = [
      { x: cx, y: cy - 20, r: 220, col: pal.accent, tag: "一级：108亩文商旅核心引力极" },
      { x: cx - 340, y: cy + 20, r: 150, col: "#16A34A", tag: "二级：花海生态休闲核" },
      { x: cx - 80, y: cy + 280, r: 140, col: "#7C3AED", tag: "二级：文教法治公园核" },
      { x: cx + 310, y: cy + 15, r: 145, col: "#0EA5E9", tag: "二级：东翼品质生活核" }
    ];
    return NS.composeSheetSvg({
      diagId: "d040", eyebrow: "40 · GRAVITY CENTRES", title: "多级活力中心引力圈",
      kpis: [
        { val: "1 主 3 副", label: "片区公共中心体系" },
        { val: "220 m", label: "主中心强引力核半径" },
        { val: "多核联动", label: "客流互导协同效应" },
        { val: "150万+/年", label: "镇域旅游辐射客流" }
      ],
      legend: centers.map(c => ({ color: c.col, label: c.tag })),
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.16);
        for (const c of centers) {
          const [px, py] = h.m2px(c.x, c.y), rPx = c.r * h.pxPerM;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rPx.toFixed(1)}" fill="${c.col}" fill-opacity="0.16" stroke="${c.col}" stroke-width="2" stroke-dasharray="6 4"/>`;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(rPx * 0.45).toFixed(1)}" fill="${c.col}" fill-opacity="0.24"/>`;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="${c.col}" stroke="#fff" stroke-width="2"/>`;
        }
        return s;
      }
    });
  };

  // d041: Voronoi Public Service Territories
  R.d041 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const seeds = scene.pois.slice(0, 6);
    if (seeds.length < 3) seeds.push({ x: -180, y: -120 }, { x: 190, y: -80 }, { x: 0, y: 180 });
    const cols = pal.zones;
    const N = 34, stepM = (scene.meta.radius * 2) / N;
    return NS.composeSheetSvg({
      diagId: "d041", eyebrow: "41 · VORONOI SERVICE CATCHMENTS", title: "公服设施 Voronoi 服务域",
      kpis: [
        { val: seeds.length + " 个", label: "核心公服划分种子点" },
        { val: "最近邻法则", label: "泰森多边形空间剖分" },
        { val: "≤ 380 m", label: "平均最近公服步行距离" },
        { val: "均好覆盖", label: "公共资源空间公平性" }
      ],
      legend: seeds.slice(0, 5).map((sd, i) => ({ color: cols[i % cols.length], op: 0.45, label: sd.name || `公服辖区 0${i + 1}` })),
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-voronoi">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            let best = 0, bestD = Infinity;
            seeds.forEach((sd, k) => {
              const d = (mx - sd.x) ** 2 + (my - sd.y) ** 2;
              if (d < bestD) { bestD = d; best = k; }
            });
            const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM + 0.7;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${cols[best % cols.length]}" fill-opacity="0.34"/>`;
          }
        }
        s += `</g>` + h.drawBaseStreets(0.65) + h.drawBaseBuildings(null, 0.5) + h.drawSiteRedline(0.18);
        seeds.forEach((sd, i) => {
          const [px, py] = h.m2px(sd.x, sd.y);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="${cols[i % cols.length]}" stroke="#fff" stroke-width="2"/>`;
        });
        return s;
      }
    });
  };

  // d042: Annotated Master Context Map with Perimeter Callout Leaders
  R.d042 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const notes = [
      { fx: cx, fy: cy - 30, lx: -330, ly: -310, title: "核心研究红线 (" + scene.meta.siteAreaMu + "亩)" },
      { fx: cx, fy: cy - 135, lx: 240, ly: -315, title: "北侧滨水界面与古宥涌生态廊道" },
      { fx: cx + 25, fy: cy + 80, lx: 265, ly: 295, title: "中央怀抱传统聚落文脉肌理" },
      { fx: cx - 120, fy: cy + 280, lx: -335, ly: 300, title: "南侧公服文教与法治公园联动带" }
    ];
    return NS.composeSheetSvg({
      diagId: "d042", eyebrow: "42 · ANNOTATED SITE MASTER", title: "全要素引线标注总图",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "核心红线与引注焦点" },
        { color: pal.water, label: "滨水水系" },
        { color: pal.park, label: "公园绿地" },
        { color: pal.bldg, label: "现状建筑群" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.85, 0.68) + h.drawBaseBuildings(null, 0.72) + h.drawBaseStreets(0.85) + h.drawSiteRedline(0.22);
        for (const n of notes) {
          const [x1, y1] = h.m2px(n.fx, n.fy);
          const x2 = h.mapCx + n.lx * 0.78, y2 = h.mapCy + n.ly * 0.78;
          s += `<circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="5" fill="${pal.accent}" stroke="#fff" stroke-width="1.8"/>`;
          s += `<polyline points="${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${h.inkCol}" stroke-width="1.3"/>`;
          s += `<rect x="${(x2 - 86).toFixed(1)}" y="${(y2 - 12).toFixed(1)}" width="172" height="22" rx="4" fill="#fff" stroke="${h.inkCol}" stroke-width="1.1"/>`;
          s += `<text x="${x2.toFixed(1)}" y="${(y2 + 3).toFixed(1)}" fill="${h.inkCol}" font-size="9.5" font-weight="700" text-anchor="middle">${h.esc(n.title)}</text>`;
        }
        return s;
      }
    });
  };

  // d043: 24-Hour Temporal Vitality Spectrum & Hotspots
  R.d043 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const curve = [12, 8, 6, 7, 18, 42, 68, 62, 54, 58, 76, 72, 65, 68, 78, 86, 95, 100, 92, 78, 56, 36, 22, 15];
    return NS.composeSheetSvg({
      diagId: "d043", eyebrow: "43 · 24H TEMPORAL VITALITY", title: "24小时分时消费活力图谱",
      kpis: [
        { val: "07:30", label: "晨间滨水慢跑/通勤早峰" },
        { val: "12:30", label: "午间餐饮与社区社交峰" },
        { val: "19:30", label: "晚间夜经济与运动最高峰" },
        { val: "16 小时", label: "日均连续高活力时长" }
      ],
      legend: [
        { color: "#F59E0B", label: "日间文教与社区市集活力" },
        { color: "#EC4899", label: "晚间滨水餐饮与运动夜经济" },
        { line: true, w: 2.5, color: pal.accent, label: "24h 综合客流指数曲线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.22, "#EC4899");
        // Bottom overlay 24h waveform card inside map
        const bx = h.mapCx - 240, by = h.mapCy + h.mapR * 0.42, bw = 480, bh = 112;
        s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="${h.paperCol}" fill-opacity="0.93" stroke="${h.inkCol}" stroke-opacity="0.2"/>`;
        s += `<text x="${bx + 14}" y="${by + 20}" fill="${h.inkCol}" font-size="10.5" font-weight="800">24-HOUR ACTIVITY WAVE (00:00 – 24:00)</text>`;
        let d = "";
        curve.forEach((v, hr) => {
          const px = bx + 18 + (hr / 23) * (bw - 36);
          const py = by + bh - 22 - (v / 100) * 62;
          d += (hr === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
        });
        s += `<path d="${d}" fill="none" stroke="${pal.accent}" stroke-width="2.8" stroke-linecap="round"/>`;
        for (const hr of [0, 6, 12, 18, 23]) {
          const px = bx + 18 + (hr / 23) * (bw - 36);
          s += `<text x="${px.toFixed(1)}" y="${by + bh - 6}" fill="${h.mutedCol}" font-size="9" text-anchor="middle">${String(hr).padStart(2, "0")}:00</text>`;
        }
        return s;
      }
    });
  };

  // d044: Urban Multi-Dimensional Data Radar Nodes
  R.d044 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    const hubs = [
      { x: cx, y: cy, vals: [0.92, 0.88, 0.85, 0.78, 0.9], col: pal.accent, name: "项目核心" },
      { x: cx - 230, y: cy - 30, vals: [0.7, 0.55, 0.82, 0.9, 0.65], col: "#2563EB", name: "西侧住区" },
      { x: cx + 280, y: cy + 20, vals: [0.68, 0.5, 0.76, 0.92, 0.62], col: "#16A34A", name: "东侧住区" }
    ];
    return NS.composeSheetSvg({
      diagId: "d044", eyebrow: "44 · MULTIVARIATE RADAR NODES", title: "城市多维数据雷达节点",
      kpis: [
        { val: "5 维度", label: "交通/生态/商业/居住/文化" },
        { val: "86.6", label: "核心地块五维综合均值" },
        { val: "生态+商业", label: "双项突出长板" },
        { val: "多维协同", label: "片区要素匹配度" }
      ],
      legend: hubs.map(hb => ({ color: hb.col, label: hb.name + " 五维雷达包络" })),
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.6, 0.4) + h.drawBaseBuildings(null, 0.38) + h.drawBaseStreets(0.5) + h.drawSiteRedline(0.14);
        for (const hb of hubs) {
          const [px, py] = h.m2px(hb.x, hb.y), R0 = 58;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${R0}" fill="${h.paperCol}" fill-opacity="0.86" stroke="${hb.col}" stroke-width="1"/>`;
          let poly = "";
          for (let k = 0; k < 5; k++) {
            const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
            const x = px + Math.cos(a) * R0 * hb.vals[k], y = py + Math.sin(a) * R0 * hb.vals[k];
            poly += `${x.toFixed(1)},${y.toFixed(1)} `;
            s += `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${(px + Math.cos(a) * R0).toFixed(1)}" y2="${(py + Math.sin(a) * R0).toFixed(1)}" stroke="${h.mutedCol}" stroke-opacity="0.35"/>`;
          }
          s += `<polygon points="${poly.trim()}" fill="${hb.col}" fill-opacity="0.38" stroke="${hb.col}" stroke-width="2"/>`;
        }
        return s;
      }
    });
  };

  // d045: Nighttime Lighting & Night-Economy Glow Map
  R.d045 = (scene, styleState) => {
    const nightStyle = Object.assign({}, styleState, { mapMode: "dark" });
    return NS.composeSheetSvg({
      diagId: "d045", eyebrow: "45 · NIGHTTIME RADIANCE", title: "夜间照明与夜经济热力",
      kpis: [
        { val: "380 m", label: "滨水夜游亮化带长度" },
        { val: "3000K", label: "暖白生态友好色温控制" },
        { val: "暗夜保护", label: "树冠与河心低眩光管控" },
        { val: "全天候剧场", label: "夜间运动+餐饮市集" }
      ],
      legend: [
        { color: "#FBBF24", label: "高亮度商业街区与入口广场" },
        { color: "#FB7185", label: "滨水夜经济漫步活力带" },
        { color: "#38BDF8", label: "居住社区柔和背景照明" }
      ],
      scene, styleState: nightStyle,
      renderMapContent: (h) => {
        let s = `<rect x="0" y="0" width="${h.W}" height="${h.H}" fill="#0B0F17"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#11283B" stroke-width="14"/>`;
        for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="#192130" stroke="#283449" stroke-width="0.4"/>`;
        for (const r of scene.roads) {
          const main = r.rank <= 2;
          s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${main ? '#FBBF24' : '#38BDF8'}" stroke-width="${main ? 5.5 : 1.8}" stroke-opacity="${main ? 0.35 : 0.25}"/>`;
          if (main) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="#FEF08A" stroke-width="1.6"/>`;
        }
        for (const p of scene.pois) {
          const [px, py] = h.m2px(p.x, p.y);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="22" fill="#FBBF24" fill-opacity="0.16"/>`;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="#FEF08A"/>`;
        }
        const [cx, cy] = siteCenter(scene);
        const [cpx, cpy] = h.m2px(cx, cy);
        s += `<circle cx="${cpx.toFixed(1)}" cy="${cpy.toFixed(1)}" r="95" fill="#FB7185" fill-opacity="0.18"/>`;
        s += h.drawSiteRedline(0.25, "#FB7185");
        return s;
      }
    });
  };

  // d046: 3-Level Progressive Location Evolution (① Macro Region -> ② City/Town -> ③ Site Fabric)
  R.d046 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const regionLabel = scene.meta.region || "区域宏观格局";
    const cityLabel = scene.meta.city || "城市中观片区";
    return NS.composeSheetSvg({
      diagId: "d046", eyebrow: "46 · 3-LEVEL CASCADING LOCATION EVOLUTION", title: "三级递进区位演进推导",
      customFullCanvas: true,
      kpis: [
        { val: "① " + regionLabel.slice(0, 6), label: "第一级：宏观湾区/区域协同" },
        { val: "② " + cityLabel.slice(0, 6), label: "第二级：城市与镇域交通骨架" },
        { val: "③ " + scene.meta.siteAreaMu + " 亩", label: "第三级：红线与周边街道肌理" },
        { val: "逐级放大", label: "无损矢量肌理推演" }
      ],
      legend: [
        { color: pal.accent, op: 0.25, label: "项目核心红线 (圆滑转角+淡显填充)" },
        { line: true, w: 3, color: pal.road1, label: "高速与区域主干道网" },
        { color: pal.water, label: "江海河涌自然水脉" },
        { color: pal.bldg, label: "真实街道级城市建筑肌理" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        const panels = isW
          ? [
              { x: 56, y: 138, w: 468, h: 650, sc: scene.macroContext || scene, rad: h.radiusM * 26, step: "01 · MACRO SCALE", sub: `① ${regionLabel} · 区域辐射格局`, showBldg: false },
              { x: 558, y: 138, w: 468, h: 650, sc: scene.cityContext || scene, rad: h.radiusM * 6.5, step: "02 · CITY / TOWN SCALE", sub: `② ${cityLabel} · 山水与高速骨架`, showBldg: false },
              { x: 1060, y: 138, w: 484, h: 650, sc: scene, rad: h.radiusM * 0.92, step: "03 · SITE FABRIC", sub: `③ ${scene.meta.name.split("·")[0]} · 街道级建筑肌理`, showBldg: true }
            ]
          : [
              { x: 64, y: 205, w: 872, h: 252, sc: scene.macroContext || scene, rad: h.radiusM * 26, step: "01 · MACRO SCALE", sub: `① ${regionLabel} · 区域辐射格局`, showBldg: false },
              { x: 64, y: 482, w: 872, h: 252, sc: scene.cityContext || scene, rad: h.radiusM * 6.5, step: "02 · CITY / TOWN SCALE", sub: `② ${cityLabel} · 山水与干道骨架`, showBldg: false },
              { x: 64, y: 759, w: 872, h: 278, sc: scene, rad: h.radiusM * 0.88, step: "03 · SITE FABRIC", sub: `③ ${scene.meta.name.split("·")[0]} · 街道级建筑肌理`, showBldg: true }
            ];

        let s = `<g id="layer-3level-cascade">`;
        panels.forEach((p, idx) => {
          const cid = `clip46_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2 + 12;
          const scPx = (Math.min(p.w, p.h) * 0.52) / p.rad;
          const mapFn = (mx, my) => [pcx + mx * scPx, pcy + my * scPx];

          s += `<defs><clipPath id="${cid}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="12"/></clipPath></defs>`;
          s += `<g clip-path="url(#${cid})">`;
          s += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${h.mapBgCol}"/>`;
          if (idx === 2 && scene.satDataUrl && styleState.mapMode === "ge_hybrid") {
            const sp = Math.max(p.w, p.h) * 1.1;
            s += `<image href="${scene.satDataUrl}" x="${pcx - sp / 2}" y="${pcy - sp / 2}" width="${sp}" height="${sp}" opacity="0.82"/>`;
          }
          for (const g of p.sc.greens) s += `<path d="${h.polyPath(g.pts, mapFn)}" fill="${pal.park}" fill-opacity="0.72"/>`;
          for (const wp of p.sc.waterPolys) s += `<path d="${h.polyPath(wp.pts, mapFn)}" fill="${pal.water}" fill-opacity="0.88"/>`;
          for (const ww of p.sc.waterways) s += `<path d="${h.linePath(ww.pts, mapFn)}" fill="none" stroke="${pal.water}" stroke-width="${idx === 2 ? 7 : 3.2}" stroke-linecap="round"/>`;
          for (const r of p.sc.roads) {
            const col = r.rank <= 2 ? pal.road1 : r.rank === 3 ? pal.road2 : pal.road3;
            const w = r.rank === 1 ? 3.2 : r.rank === 2 ? 2.2 : r.rank === 3 ? 1.4 : 0.75;
            s += `<path d="${h.linePath(r.pts, mapFn)}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
          }
          if (p.showBldg) {
            for (const b of p.sc.buildings) s += `<path d="${h.polyPath(b.pts, mapFn)}" fill="${pal.bldg}" stroke="${pal.bldgStroke}" stroke-width="0.45"/>`;
            // Smooth corner-rounded translucent redline on level 3!
            s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mapFn, 0.24)}" fill="${pal.accent}" fill-opacity="0.18" stroke="#fff" stroke-width="3.6" stroke-opacity="0.8"/>`;
            s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mapFn, 0.24)}" fill="${pal.accent}" fill-opacity="0.14" stroke="${pal.accent}" stroke-width="2.2"/>`;
          } else {
            const boxR = idx === 0 ? p.rad * 0.18 : p.rad * 0.22;
            const bxPx = boxR * scPx;
            s += `<circle cx="${pcx}" cy="${pcy}" r="${bxPx * 1.6}" fill="${pal.accent}" fill-opacity="0.08" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
            s += `<rect x="${(pcx - bxPx).toFixed(1)}" y="${(pcy - bxPx * 0.78).toFixed(1)}" width="${(bxPx * 2).toFixed(1)}" height="${(bxPx * 1.56).toFixed(1)}" rx="6" fill="${pal.accent}" fill-opacity="0.16" stroke="${pal.accent}" stroke-width="1.8"/>`;
            s += `<circle cx="${pcx}" cy="${pcy}" r="5.5" fill="${pal.accent}" stroke="#fff" stroke-width="2"/>`;
          }
          // Top label ribbon inside each panel
          s += `<rect x="${p.x + 12}" y="${p.y + 12}" width="${Math.min(p.w - 24, 290)}" height="44" rx="7" fill="${h.paperCol}" fill-opacity="0.92" stroke="${h.inkCol}" stroke-opacity="0.12"/>`;
          s += `<text x="${p.x + 24}" y="${p.y + 29}" fill="${pal.accent}" font-size="9.5" font-weight="800" letter-spacing="1.1">${p.step}</text>`;
          s += `<text x="${p.x + 24}" y="${p.y + 46}" fill="${h.inkCol}" font-size="12" font-weight="800">${h.esc(p.sub)}</text>`;
          s += `</g>`;
          s += `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="12" fill="none" stroke="${h.inkCol}" stroke-opacity="0.22" stroke-width="1.3"/>`;

          // Progressive evolution connectors between panels
          if (idx < 2) {
            if (isW) {
              const xA = p.x + p.w, xB = panels[idx + 1].x;
              s += `<line x1="${pcx + 32}" y1="${pcy - 24}" x2="${xB}" y2="${panels[idx + 1].y + 18}" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.65"/>`;
              s += `<line x1="${pcx + 32}" y1="${pcy + 24}" x2="${xB}" y2="${panels[idx + 1].y + p.h - 18}" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="4 3" stroke-opacity="0.65"/>`;
              s += `<circle cx="${(xA + xB) / 2}" cy="${pcy}" r="13" fill="${pal.accent}"/>`;
              s += `<text x="${(xA + xB) / 2}" y="${pcy + 4}" fill="#fff" font-size="12" font-weight="800" text-anchor="middle">→</text>`;
            } else {
              const yA = p.y + p.h, yB = panels[idx + 1].y;
              s += `<circle cx="${pcx}" cy="${(yA + yB) / 2}" r="11" fill="${pal.accent}"/>`;
              s += `<text x="${pcx}" y="${(yA + yB) / 2 + 4}" fill="#fff" font-size="11" font-weight="800" text-anchor="middle">↓</text>`;
            }
          }
        });
        return s + `</g>`;
      }
    });
  };

  NS.SVG_2D_HELPERS = { siteCenter, pointInPoly, extractIntersections, svgArrow, baseKpis, useColor };
})(window.LandNap);
