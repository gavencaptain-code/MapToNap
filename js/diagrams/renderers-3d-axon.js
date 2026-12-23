window.LandNap = window.LandNap || {};

(function (NS) {
  const R = (NS.RENDERERS = NS.RENDERERS || {});
  const { siteCenter, baseKpis } = NS.SVG_2D_HELPERS;

  // Painter's algorithm sort for isometric projection (back-to-front)
  function sortBuildingsIso(buildings, angleDeg = -38) {
    const rad = (angleDeg * Math.PI) / 180;
    const sa = Math.sin(rad), ca = Math.cos(rad);
    return buildings.slice().sort((a, b) => (a.cx * sa + a.cy * ca) - (b.cx * sa + b.cy * ca));
  }

  function drawIsoBaseSlab(scene, iso, slabR, bgFill, waterCol, greenCol, roadCol, accentCol) {
    const slab = [[-slabR, -slabR], [slabR, -slabR], [slabR, slabR], [-slabR, slabR]];
    let s = NS.svgExtrudedPrism(slab, -14, 0, iso, bgFill, NS.shadeHex(bgFill, -0.14), NS.shadeHex(bgFill, -0.24), "rgba(0,0,0,0.18)", 0.8);
    // Greens on Z=0
    for (const g of scene.greens) {
      const pts = g.pts.filter(p => Math.abs(p[0]) < slabR * 1.05 && Math.abs(p[1]) < slabR * 1.05);
      if (pts.length >= 3) {
        const sp = pts.map(p => iso(p[0], p[1], 0.5).map(v => v.toFixed(1)).join(",")).join(" ");
        s += `<polygon points="${sp}" fill="${greenCol}" fill-opacity="0.78"/>`;
      }
    }
    // Waterways on Z=0
    for (const ww of scene.waterways) {
      const pts = ww.pts.filter(p => Math.abs(p[0]) < slabR * 1.08 && Math.abs(p[1]) < slabR * 1.08);
      if (pts.length >= 2) {
        const d = pts.map((p, i) => (i === 0 ? "M " : "L ") + iso(p[0], p[1], 0.3).map(v => v.toFixed(1)).join(" ")).join(" ");
        s += `<path d="${d}" fill="none" stroke="${waterCol}" stroke-width="${ww.cls === 'river' ? 9 : 5.5}" stroke-linecap="round"/>`;
      }
    }
    // Roads on Z=0.6
    for (const r of scene.roads) {
      const pts = r.pts.filter(p => Math.abs(p[0]) < slabR * 1.04 && Math.abs(p[1]) < slabR * 1.04);
      if (pts.length < 2) continue;
      const d = pts.map((p, i) => (i === 0 ? "M " : "L ") + iso(p[0], p[1], 0.6).map(v => v.toFixed(1)).join(" ")).join(" ");
      s += `<path d="${d}" fill="none" stroke="${roadCol}" stroke-width="${r.rank <= 2 ? 3.2 : 1.3}" stroke-linecap="round" stroke-opacity="0.82"/>`;
    }
    // Smooth Site Redline on Z=1.2
    const sb = scene.siteBoundary.map(p => iso(p[0], p[1], 1.4));
    if (sb.length >= 3) {
      const sp = sb.map(p => p.map(v => v.toFixed(1)).join(",")).join(" ");
      s += `<polygon points="${sp}" fill="${accentCol}" fill-opacity="0.22" stroke="${accentCol}" stroke-width="2.4"/>`;
    }
    return s;
  }

  // d085: Urban Context Axonometric (Height-Colored + Cardinal Pills — Official Free Tier)
  R.d085 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d085", eyebrow: "85 · URBAN CONTEXT AXONOMETRIC", title: "城市文脉轴测 (高度分级设色)",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "高层住区塔楼 (≥18F)" },
        { color: pal.zones[0] || "#E5AA78", label: "中层公建与住区 (6–17F)" },
        { color: pal.bldg, label: "低层传统聚落肌理 (1–5F)" },
        { color: pal.water, label: "三维河涌水脉底座" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -38, 0.56, 1.55);
        let s = `<g id="layer-axon-85">` + drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, h.mapBgCol, pal.water, pal.park, pal.road2, pal.accent);
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          const top = b.floors >= 18 ? pal.accent : b.floors >= 6 ? (pal.zones[0] || "#E5AA78") : pal.bldg;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.15, iso, top, h.shadeHex(top, -0.16), h.shadeHex(top, -0.3), "rgba(0,0,0,0.22)", 0.5);
        }
        // Cardinal N/E/S/W Pills around base slab
        for (const [mx, my, lbl] of [[0, -h.radiusM * 0.95, "N 北"], [h.radiusM * 0.95, 0, "E 东"], [0, h.radiusM * 0.95, "S 南"], [-h.radiusM * 0.95, 0, "W 西"]]) {
          const [px, py] = iso(mx, my, 0);
          s += `<rect x="${(px - 22).toFixed(1)}" y="${(py - 10).toFixed(1)}" width="44" height="20" rx="10" fill="${h.inkCol}"/><text x="${px.toFixed(1)}" y="${(py + 4).toFixed(1)}" fill="#fff" font-size="9.5" font-weight="800" text-anchor="middle">${lbl}</text>`;
        }
        return s + `</g>`;
      }
    });
  };

  // d086: Pure White Architectural Clay Massing Axonometric
  R.d086 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d086", eyebrow: "86 · PURE CLAY ISOMETRIC MASSING", title: "纯净等轴测体块白模",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: "#FFFFFF", label: "高精石膏白模建筑体块" },
        { color: "#CBD5E1", label: "环境光遮蔽 (AO) 侧墙阴影" },
        { color: pal.accent, label: "108亩项目建议低密聚落体块" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -42, 0.57, 1.5);
        const slabC = h.isDarkMode ? "#1E2530" : "#F1F5F9";
        const bTop = h.isDarkMode ? "#E2E8F0" : "#FFFFFF";
        const bS1 = h.isDarkMode ? "#94A3B8" : "#E2E8F0";
        const bS2 = h.isDarkMode ? "#64748B" : "#CBD5E1";
        let s = `<g id="layer-axon-clay">` + drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, slabC, h.pal.water, h.pal.park, h.pal.road2, pal.accent);
        // Proposed conceptual courtyard pavilions inside site redline
        const [scx, scy] = siteCenter(scene);
        const prop = [
          { pts: [[scx - 85, scy - 75], [scx - 25, scy - 75], [scx - 25, scy - 35], [scx - 85, scy - 35]], h: 16 },
          { pts: [[scx + 5, scy - 82], [scx + 78, scy - 82], [scx + 78, scy - 38], [scx + 5, scy - 38]], h: 20 },
          { pts: [[scx + 95, scy - 68], [scx + 148, scy - 68], [scx + 148, scy - 12], [scx + 95, scy - 12]], h: 15 }
        ];
        for (const b of sortBuildingsIso(scene.buildings, -42)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.1, iso, bTop, bS1, bS2, "#94A3B8", 0.45);
        }
        for (const pb of prop) {
          s += h.svgExtrudedPrism(pb.pts, 0, pb.h * 1.25, iso, h.shadeHex(pal.accent, 0.15), pal.accent, h.shadeHex(pal.accent, -0.22), "#fff", 0.7);
        }
        return s + `</g>`;
      }
    });
  };

  // d087: Building Floor-Height Heatmap Axonometric
  R.d087 = (scene, styleState) => {
    const hCols = ["#38BDF8", "#10B981", "#F59E0B", "#E11D48"];
    return NS.composeSheetSvg({
      diagId: "d087", eyebrow: "87 · HEIGHT SPECTRUM AXONOMETRIC", title: "建筑高度层数热力轴测",
      customFullCanvas: true,
      kpis: [
        { val: "1–4 F", label: "传统聚落与公服裙房" },
        { val: "5–15 F", label: "多层产业与早期社区" },
        { val: "16–24 F", label: "西侧神洲湾畔/南湾豪庭" },
        { val: "25–32 F", label: "东侧香海北岸天际制高点" }
      ],
      legend: [
        { color: hCols[3], label: "超高/高层塔楼 (≥24F)" },
        { color: hCols[2], label: "中高层住宅 (12–23F)" },
        { color: hCols[1], label: "多层建筑 (5–11F)" },
        { color: hCols[0], label: "低层院落民居 (1–4F)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -35, 0.56, 1.7);
        let s = `<g id="layer-axon-heights">` + drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, h.mapBgCol, h.pal.water, h.pal.park, h.pal.road3, "#E11D48");
        for (const b of sortBuildingsIso(scene.buildings, -35)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          const top = b.floors >= 24 ? hCols[3] : b.floors >= 12 ? hCols[2] : b.floors >= 5 ? hCols[1] : hCols[0];
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.2, iso, top, h.shadeHex(top, -0.15), h.shadeHex(top, -0.28), "#fff", 0.45);
        }
        return s + `</g>`;
      }
    });
  };

  // d088: Cobalt-Blue Blueprint Technical Line Axonometric
  R.d088 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d088", eyebrow: "88 · COBALT BLUEPRINT AXONOMETRIC", title: "钴蓝技术线稿消隐轴测",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { line: true, w: 2, color: "#FFFFFF", label: "工程正等轴测消隐白线" },
        { color: "#0F3468", label: "晒图钴蓝施工底板" },
        { color: "#FBBF24", label: "项目红线基准框" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 490 : 640, span = h.isWide ? 700 : 790;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -38, 0.56, 1.5);
        let s = `<rect x="48" y="${h.isWide ? 128 : 196}" width="${h.W - 96}" height="${h.isWide ? 672 : 842}" rx="12" fill="#0F3468"/>`;
        // Subtle technical coordinate grid
        for (let g = -h.radiusM * 0.8; g <= h.radiusM * 0.8; g += 150) {
          const [x1, y1] = iso(g, -h.radiusM * 0.85, 0), [x2, y2] = iso(g, h.radiusM * 0.85, 0);
          const [x3, y3] = iso(-h.radiusM * 0.85, g, 0), [x4, y4] = iso(h.radiusM * 0.85, g, 0);
          s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#38BDF8" stroke-opacity="0.2" stroke-width="0.8"/>`;
          s += `<line x1="${x3.toFixed(1)}" y1="${y3.toFixed(1)}" x2="${x4.toFixed(1)}" y2="${y4.toFixed(1)}" stroke="#38BDF8" stroke-opacity="0.2" stroke-width="0.8"/>`;
        }
        s += drawIsoBaseSlab(scene, iso, h.radiusM * 0.86, "#133E7C", "#1E5AA8", "#174A8E", "#60A5FA", "#FBBF24");
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.85 || Math.abs(b.cy) > h.radiusM * 0.85) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.15, iso, "#17468A", "#123870", "#0C2954", "#F8FAFC", 0.95);
        }
        return s;
      }
    });
  };

  // d089: Minimalist Monochrome Hidden-Line Architectural Axonometric
  R.d089 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d089", eyebrow: "89 · MONOCHROME HIDDEN-LINE AXON", title: "极简黑白建筑线稿轴测",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { line: true, w: 1.8, color: "#111827", label: "建筑矢量轮廓消隐黑线" },
        { color: "#FFFFFF", label: "纯白面遮挡消隐" },
        { color: "#E11D48", label: "红线矢量导引框" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -38, 0.56, 1.5);
        let s = `<g id="layer-mono-axon">` + drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, "#FFFFFF", "#E2E8F0", "#F1F5F9", "#94A3B8", "#E11D48");
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.15, iso, "#FFFFFF", "#F8FAFC", "#E5E7EB", "#111827", 0.95);
        }
        return s + `</g>`;
      }
    });
  };

  // d090: Axonometric + 4 Circular Zoom Callout Loupes
  R.d090 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d090", eyebrow: "90 · AXONOMETRIC 4-LOUPE CALLOUTS", title: "轴测引注+四圆局部放大镜",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "轴测四大空间节点特写" },
        { color: pal.bldg, label: "周边三维建筑群" },
        { color: pal.water, label: "河涌与生态绿脉" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 560 : 620;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -38, 0.55, 1.45);
        let s = `<g id="layer-axon-90">` + drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, h.mapBgCol, pal.water, pal.park, pal.road2, pal.accent);
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.1, iso, pal.bldg, h.shadeHex(pal.bldg, -0.15), h.shadeHex(pal.bldg, -0.28), "rgba(0,0,0,0.2)", 0.45);
        }
        const [scx, scy] = siteCenter(scene);
        const callouts = [
          { mx: scx, my: scy - 110, lx: cx - (h.isWide ? 510 : 320), ly: cy - 220, t: "01 · 滨水游船与商业外摆码头" },
          { mx: scx + 150, my: scy - 30, lx: cx + (h.isWide ? 510 : 320), ly: cy - 220, t: "02 · 东侧社区慢行活力入口" },
          { mx: scx - 105, my: scy + 40, lx: cx - (h.isWide ? 510 : 320), ly: cy + 210, t: "03 · 西侧门户形象展示广场" },
          { mx: scx + 20, my: scy + 85, lx: cx + (h.isWide ? 510 : 320), ly: cy + 210, t: "04 · 传统聚落文创织补院落" }
        ];
        callouts.forEach((c, idx) => {
          const [fx, fy] = iso(c.mx, c.my, 12);
          s += `<circle cx="${fx.toFixed(1)}" cy="${fy.toFixed(1)}" r="6" fill="${pal.accent}" stroke="#fff" stroke-width="2"/>`;
          s += `<line x1="${fx.toFixed(1)}" y1="${fy.toFixed(1)}" x2="${c.lx}" y2="${c.ly}" stroke="${pal.accent}" stroke-width="1.5" stroke-dasharray="5 3"/>`;
          s += `<circle cx="${c.lx}" cy="${c.ly}" r="66" fill="${h.paperCol}" stroke="${pal.accent}" stroke-width="2.2"/>`;
          const zIso = h.createIsoProjector(c.lx, c.ly + 12, 160, 125, -38, 0.55, 1.5);
          for (const b of scene.buildings.filter(x => Math.hypot(x.cx - c.mx, x.cy - c.my) < 150)) {
            const relPts = b.pts.map(p => [p[0] - c.mx, p[1] - c.my]);
            s += h.svgExtrudedPrism(relPts, 0, b.height * 0.7, zIso, pal.zones[idx % 4], h.shadeHex(pal.zones[idx % 4], -0.18), h.shadeHex(pal.zones[idx % 4], -0.32), "#fff", 0.5);
          }
          s += `<text x="${c.lx}" y="${c.ly + 84}" fill="${h.inkCol}" font-size="10" font-weight="800" text-anchor="middle">${c.t}</text>`;
        });
        return s + `</g>`;
      }
    });
  };

  // d091: 4-Tier Exploded Urban Axonometric (Berlin Architectural Competition Classic!)
  R.d091 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const tiers = [
      { zName: "LAYER 04 · 三维建筑体量肌理", en: "3D Urban Massing & Site Envelope", dy: 0 },
      { zName: "LAYER 03 · 用地功能与公服分区", en: "Functional Land Use & Program", dy: 1 },
      { zName: "LAYER 02 · 分级道路与慢行骨架", en: "Hierarchical Mobility Network", dy: 2 },
      { zName: "LAYER 01 · 河涌水系与生态绿底", en: "Hydrology & Ecological Base", dy: 3 }
    ];
    return NS.composeSheetSvg({
      diagId: "d091", eyebrow: "91 · 4-TIER EXPLODED URBAN AXONOMETRIC", title: "城市四层爆炸轴测图解",
      customFullCanvas: true,
      kpis: [
        { val: "4 层剥离", label: "生态→路网→用地→三维体量" },
        { val: "垂直对位", label: "等轴测空间坐标严格对齐" },
        { val: scene.meta.siteAreaMu + " 亩", label: "核心红线贯通锚点" },
        { val: "竞赛级母版", label: "可直接导入 AI 分层编辑" }
      ],
      legend: [
        { color: pal.accent, label: "核心红线垂直投影贯通轴" },
        { color: pal.bldg, label: "顶层：三维建筑体块" },
        { color: pal.road1, label: "中层：分级交通与功能" },
        { color: pal.water, label: "底层：水系与公园绿底" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.isWide ? h.W * 0.44 : h.W * 0.43;
        const startY = h.isWide ? 245 : 305;
        const stepY = h.isWide ? 162 : 212;
        const span = h.isWide ? 470 : 510;
        const slabR = h.radiusM * 0.85;
        const corners = [[-slabR, -slabR], [slabR, -slabR], [slabR, slabR], [-slabR, slabR]];
        let s = `<g id="layer-exploded-urban-4">`;

        // Draw bottom-to-top so upper layers cleanly overlap vertical guide lines
        for (let idx = 3; idx >= 0; idx--) {
          const cy = startY + idx * stepY;
          const iso = h.createIsoProjector(cx, cy, slabR, span, -38, 0.46, 1.25);
          const slabPoly = corners.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ");
          s += `<polygon points="${slabPoly}" fill="${h.paperCol}" fill-opacity="0.92" stroke="${h.inkCol}" stroke-width="1.3" stroke-opacity="0.55"/>`;

          if (idx === 3) {
            for (const g of scene.greens) {
              const pts = g.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
              if (pts.length >= 3) s += `<polygon points="${pts.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ")}" fill="#22C55E" fill-opacity="0.8"/>`;
            }
            for (const ww of scene.waterways) {
              const pts = ww.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
              if (pts.length >= 2) s += `<path d="${pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(' ')).join(' ')}" fill="none" stroke="${pal.water}" stroke-width="8" stroke-linecap="round"/>`;
            }
          } else if (idx === 2) {
            for (const r of scene.roads) {
              const pts = r.pts.filter(p => Math.abs(p[0]) < slabR && Math.abs(p[1]) < slabR);
              if (pts.length >= 2) s += `<path d="${pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(' ')).join(' ')}" fill="none" stroke="${r.rank <= 2 ? pal.accent : pal.road1}" stroke-width="${r.rank <= 2 ? 3.2 : 1.2}"/>`;
            }
          } else if (idx === 1) {
            for (const b of scene.buildings) {
              if (Math.abs(b.cx) > slabR * 0.92 || Math.abs(b.cy) > slabR * 0.92) continue;
              const col = NS.SVG_2D_HELPERS.useColor(b.use, pal);
              s += `<polygon points="${b.pts.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ")}" fill="${col}" fill-opacity="0.85"/>`;
            }
          } else if (idx === 0) {
            for (const b of sortBuildingsIso(scene.buildings, -38)) {
              if (Math.abs(b.cx) > slabR * 0.92 || Math.abs(b.cy) > slabR * 0.92) continue;
              s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.15, iso, pal.bldg, h.shadeHex(pal.bldg, -0.16), h.shadeHex(pal.bldg, -0.3), "rgba(0,0,0,0.22)", 0.45);
            }
          }

          // Site boundary on every tier
          const sb = scene.siteBoundary.map(p => iso(p[0], p[1], 1).map(v => v.toFixed(1)).join(",")).join(" ");
          s += `<polygon points="${sb}" fill="${pal.accent}" fill-opacity="0.22" stroke="${pal.accent}" stroke-width="2"/>`;

          // Right-hand leader label for each exploded tier
          const [rx, ry] = iso(slabR, 0, 0);
          const tx = h.isWide ? 1140 : 685;
          s += `<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${tx - 10}" y2="${ry.toFixed(1)}" stroke="${h.inkCol}" stroke-width="1.1" stroke-dasharray="4 3"/>`;
          s += `<text x="${tx}" y="${(ry - 3).toFixed(1)}" fill="${h.inkCol}" font-size="12.5" font-weight="800">${tiers[idx].zName}</text>`;
          s += `<text x="${tx}" y="${(ry + 13).toFixed(1)}" fill="${h.mutedCol}" font-size="9.5" font-weight="600">${tiers[idx].en}</text>`;
        }

        // Vertical dashed alignment guides through site center & slab corners
        const isoTop = h.createIsoProjector(cx, startY, slabR, span, -38, 0.46, 1.25);
        const isoBot = h.createIsoProjector(cx, startY + 3 * stepY, slabR, span, -38, 0.46, 1.25);
        for (const pt of corners.concat([siteCenter(scene)])) {
          const [x1, y1] = isoTop(pt[0], pt[1], 0), [x2, y2] = isoBot(pt[0], pt[1], 0);
          s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${pal.accent}" stroke-width="1" stroke-dasharray="4 4" stroke-opacity="0.48"/>`;
        }
        return s + `</g>`;
      }
    });
  };

  // d092: 5-Tier Exploded Landscape Ecological Axonometric (Signature Landscape Masterpiece!)
  R.d092 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const lTiers = [
      { t: "05 · 乡土乔木林荫冠层", sub: "Canopy Shade & Flowering Trees" },
      { t: "04 · 文商旅低密廊架与场馆", sub: "Pavilions, Pergolas & Sports Halls" },
      { t: "03 · 滨水碧道与全龄漫步游线", sub: "Promenade & Slow-Mobility Loop" },
      { t: "02 · 海绵雨水花园与植草沟", sub: "Sponge Bioswales & Rain Gardens" },
      { t: "01 · 场地微地形与古宥涌水岸", sub: "Landform Grading & River Edge" }
    ];
    return NS.composeSheetSvg({
      diagId: "d092", eyebrow: "92 · 5-TIER LANDSCAPE EXPLODED AXON", title: "景观五层生态拆解爆炸轴测",
      customFullCanvas: true,
      kpis: [
        { val: "5 层景观体系", label: "竖向→海绵→游线→构筑→植物" },
        { val: scene.meta.siteAreaMu + " 亩", label: "聚焦场地红线深化拆解" },
        { val: "≥ 75%", label: "海绵雨水年径流控制率" },
        { val: "全天候游憩", label: "日夜兼备的立体景观体验" }
      ],
      legend: [
        { color: "#15803D", label: "顶层：乔木植物群落" },
        { color: "#EA580C", label: "四层：特色构筑与驿站" },
        { line: true, w: 3, color: "#D61F69", label: "三层：活力慢行主环线" },
        { color: "#0D9488", label: "一/二层：海绵湿塘与水岸" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.isWide ? h.W * 0.42 : h.W * 0.41;
        const startY = h.isWide ? 215 : 275;
        const stepY = h.isWide ? 132 : 172;
        const span = h.isWide ? 450 : 480;
        const slabR = 260;
        const [scx, scy] = siteCenter(scene);
        const relSite = scene.siteBoundary.map(p => [p[0] - scx, p[1] - scy]);
        let s = `<g id="layer-landscape-5tier">`;

        for (let idx = 4; idx >= 0; idx--) {
          const cy = startY + idx * stepY;
          const iso = h.createIsoProjector(cx, cy, slabR, span, -36, 0.44, 1.3);
          const box = [[-slabR, -slabR], [slabR, -slabR], [slabR, slabR], [-slabR, slabR]];
          s += `<polygon points="${box.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ")}" fill="${h.paperCol}" fill-opacity="0.88" stroke="${h.inkCol}" stroke-opacity="0.3"/>`;
          const sitePoly = relSite.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ");
          s += `<polygon points="${sitePoly}" fill="${idx === 4 ? '#DCFCE7' : '#F8FAFC'}" stroke="${pal.accent}" stroke-width="1.8"/>`;

          if (idx === 4) {
            // River + Landform contours
            const riv = [[-slabR, -145], [slabR, -138], [slabR, -112], [-slabR, -118]];
            s += `<polygon points="${riv.map(p => iso(p[0], p[1], 0).map(v => v.toFixed(1)).join(",")).join(" ")}" fill="#0284C7" fill-opacity="0.82"/>`;
          } else if (idx === 3) {
            // Sponge rain gardens
            for (const [gx, gy, gr] of [[-65, -55, 28], [45, -48, 32], [110, -15, 24], [-55, 95, 26]]) {
              const [px, py] = iso(gx, gy, 1);
              s += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="${gr}" ry="${gr * 0.52}" fill="#0D9488" fill-opacity="0.72" stroke="#115E59" stroke-width="1.2"/>`;
            }
          } else if (idx === 2) {
            // Primary magenta pedestrian & sports loop
            const loop = [[-95, -75], [125, -72], [135, 10], [15, -5], [-68, 45], [-52, 145], [-88, 95]];
            const d = loop.map((p, i) => (i === 0 ? "M " : "L ") + iso(p[0], p[1], 2).map(v => v.toFixed(1)).join(" ")).join(" ") + " Z";
            s += `<path d="${d}" fill="none" stroke="#D61F69" stroke-width="3.6" stroke-linejoin="round"/>`;
          } else if (idx === 1) {
            // Low-density architectural pavilions & canopy structures
            const pavs = [
              [[-95, -82], [-32, -82], [-32, -42], [-95, -42], 14],
              [[12, -85], [82, -85], [82, -45], [12, -45], 18],
              [[98, -65], [148, -65], [148, -10], [98, -10], 12],
              [[-85, 65], [-38, 65], [-38, 135], [-85, 135], 13]
            ];
            for (const pv of pavs) s += h.svgExtrudedPrism(pv.slice(0, 4), 0, pv[4], iso, "#F97316", "#EA580C", "#C2410C", "#fff", 0.6);
          } else if (idx === 0) {
            // 3D Tree Canopy Spheres & Trunks
            const trees = [[-110, -95], [-60, -95], [-5, -92], [55, -92], [115, -88], [155, -35], [40, -18], [-45, 25], [-72, 115], [-35, 155]];
            for (const [tx, ty] of trees) {
              const [bx, by] = iso(tx, ty, 0), [kx, ky] = iso(tx, ty, 14);
              s += `<line x1="${bx.toFixed(1)}" y1="${by.toFixed(1)}" x2="${kx.toFixed(1)}" y2="${ky.toFixed(1)}" stroke="#5C4033" stroke-width="1.8"/>`;
              s += `<circle cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="11" fill="#16A34A" fill-opacity="0.88" stroke="#14532D" stroke-width="0.8"/>`;
            }
          }

          const [rx, ry] = iso(slabR, 0, 0);
          const tx = h.isWide ? 1110 : 665;
          s += `<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${tx - 10}" y2="${ry.toFixed(1)}" stroke="${h.inkCol}" stroke-width="1.1" stroke-dasharray="4 3"/>`;
          s += `<text x="${tx}" y="${(ry - 3).toFixed(1)}" fill="${h.inkCol}" font-size="12" font-weight="800">${lTiers[idx].t}</text>`;
          s += `<text x="${tx}" y="${(ry + 12).toFixed(1)}" fill="${h.mutedCol}" font-size="9.5" font-weight="600">${lTiers[idx].sub}</text>`;
        }
        return s + `</g>`;
      }
    });
  };

  // d093: 3D Solar Trajectory Dome × Prevailing Monsoon Composite Axonometric
  R.d093 = (scene, styleState) => {
    const cl = scene.climate;
    return NS.composeSheetSvg({
      diagId: "d093", eyebrow: "93 · 3D SOLAR DOME & MONSOON AXONOMETRIC", title: "三维太阳轨迹穹顶×季风复合轴测",
      customFullCanvas: true,
      kpis: [
        { val: "3D 天球轨迹", label: "夏至/春秋分/冬至三维日轨" },
        { val: cl.windDeg + "° 季风", label: "东南向暖湿海风导入方向" },
        { val: "光风耦合", label: "南向采光 + 顺风开口协同" },
        { val: "节能减碳", label: "被动式生态建筑形体依据" }
      ],
      legend: [
        { line: true, w: 3.2, color: "#EA580C", label: "夏至三维太阳高仰角拱弧" },
        { line: true, w: 2.8, color: "#F59E0B", label: "冬至三维太阳低仰角拱弧" },
        { line: true, w: 3.0, color: "#0284C7", label: "主导季风三维空间穿行流线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 525 : 685, span = h.isWide ? 640 : 720;
        const domeR = h.radiusM * 0.85;
        const iso = h.createIsoProjector(cx, cy, domeR, span, -38, 0.54, 1.0);
        const slabC = h.isDarkMode ? "#1B222E" : "#F8FAFC";
        const bTop = h.isDarkMode ? "#2E3A4E" : "#FFFFFF";
        const bS1 = h.isDarkMode ? "#222C3C" : "#E2E8F0";
        const bS2 = h.isDarkMode ? "#18202C" : "#CBD5E1";
        let s = `<g id="layer-sun-wind-3d">` + drawIsoBaseSlab(scene, iso, domeR, slabC, h.pal.water, h.pal.park, h.pal.road3, "#E11D48");
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > domeR * 0.9 || Math.abs(b.cy) > domeR * 0.9) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.35, iso, bTop, bS1, bS2, h.isDarkMode ? "#475569" : "#94A3B8", 0.45);
        }
        // Ground compass ring
        let ringD = "";
        for (let a = 0; a <= 360; a += 5) {
          const rad = (a * Math.PI) / 180;
          const [px, py] = iso(Math.cos(rad) * domeR, Math.sin(rad) * domeR, 2);
          ringD += (a === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
        }
        s += `<path d="${ringD}" fill="none" stroke="${h.inkCol}" stroke-width="1.6" stroke-dasharray="6 4"/>`;

        // 3D Solar Arcs on celestial hemisphere of radius domeR
        for (const [dec, col, lbl] of [[23.44, "#EA580C", "夏至日轨"], [0, "#F59E0B", "春秋分"], [-23.44, "#D97706", "冬至日轨"]]) {
          let arcD = "";
          for (let hr = 6; hr <= 18; hr += 0.25) {
            const sp = cl.sunPos(dec, hr);
            if (sp.altDeg <= 0) continue;
            const altR = (sp.altDeg * Math.PI) / 180, azR = (sp.azDeg * Math.PI) / 180;
            const mx = Math.sin(azR) * Math.cos(altR) * domeR;
            const my = -Math.cos(azR) * Math.cos(altR) * domeR;
            const mz = Math.sin(altR) * domeR * 0.72;
            const [px, py] = iso(mx, my, mz);
            arcD += (arcD === "" ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
            if (hr === 12) {
              s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="8" fill="#FDE047" stroke="${col}" stroke-width="2.5"/>`;
              s += `<text x="${(px + 14).toFixed(1)}" y="${(py + 4).toFixed(1)}" fill="${col}" font-size="10.5" font-weight="800">${lbl} 12:00</text>`;
            }
          }
          if (arcD) s += `<path d="${arcD}" fill="none" stroke="${col}" stroke-width="3"/>`;
        }

        // 3D Monsoon Streamlines sweeping SE -> NW at Z=28m
        for (let k = -3; k <= 3; k++) {
          const [x1, y1] = iso(domeR * 0.85, domeR * 0.75 + k * 75, 28);
          const [x2, y2] = iso(-domeR * 0.85, -domeR * 0.75 + k * 75, 28);
          s += NS.SVG_2D_HELPERS.svgArrow(x1, y1, x2, y2, "#0284C7", 2.4, 9, "7 4");
        }
        return s + `</g>`;
      }
    });
  };

  // d094: 2m / 14m / 28m Multi-Level 3D Wind Flow Axonometric + Dark Wind-Rose HUD
  R.d094 = (scene, styleState) => {
    const cl = scene.climate;
    return NS.composeSheetSvg({
      diagId: "d094", eyebrow: "94 · 3D MULTI-ALTITUDE CFD WIND FLOW", title: "2m/14m/28m 三维风场流线轴测",
      customFullCanvas: true,
      kpis: [
        { val: "2 m 层", label: "近人行尺度微风绕流层" },
        { val: "14 m 层", label: "商业屋顶花园穿行风层" },
        { val: "28 m 层", label: "冠层上方自由梯度风层" },
        { val: cl.windSpd + " m/s", label: "基准输入季风风速" }
      ],
      legend: [
        { line: true, w: 2.8, color: "#10B981", label: "Z = 2m 人行高度风流线" },
        { line: true, w: 2.8, color: "#0EA5E9", label: "Z = 14m 裙房屋顶风流线" },
        { line: true, w: 2.8, color: "#6366F1", label: "Z = 28m 高空畅通季风流线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 510 : 660, span = h.isWide ? 670 : 760;
        const slabR = h.radiusM * 0.86;
        const iso = h.createIsoProjector(cx, cy, slabR, span, -40, 0.55, 1.6);
        const slabC = h.isDarkMode ? "#1B222E" : "#F1F5F9";
        const bTop = h.isDarkMode ? "#2E3A4E" : "#FFFFFF";
        let s = `<g id="layer-3d-wind">` + drawIsoBaseSlab(scene, iso, slabR, slabC, h.pal.water, h.pal.park, h.pal.road3, "#E11D48");
        for (const b of sortBuildingsIso(scene.buildings, -40)) {
          if (Math.abs(b.cx) > slabR * 0.9 || Math.abs(b.cy) > slabR * 0.9) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.1, iso, bTop, h.shadeHex(bTop, -0.14), h.shadeHex(bTop, -0.26), "#64748B", 0.4);
        }
        for (const [zM, col] of [[3, "#10B981"], [24, "#0EA5E9"], [52, "#6366F1"]]) {
          for (let k = -4; k <= 4; k += 2) {
            let d = "";
            for (let t = -slabR * 0.85; t <= slabR * 0.85; t += 45) {
              const mx = -t * 0.72 + k * 75 + Math.sin(t * 0.014 + zM) * 24;
              const my = -t * 0.68 - k * 65;
              const [px, py] = iso(mx, my, zM);
              d += (d === "" ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
            }
            s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" stroke-opacity="0.86"/>`;
          }
        }
        return s + `</g>`;
      }
    });
  };

  // d095: Circular Disc Transit & Mobility Layered Axonometric
  R.d095 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d095", eyebrow: "95 · CIRCULAR TRANSIT DISC AXON", title: "交通与慢行圆盘分层轴测",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: "#0EA5E9", label: "上盘：滨水慢行与公交覆盖" },
        { color: pal.accent, label: "下盘：车行主次干道与三维肌理" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy1 = h.isWide ? 560 : 735, cy2 = h.isWide ? 335 : 430, span = h.isWide ? 580 : 650;
        const iso1 = h.createIsoProjector(cx, cy1, h.radiusM * 0.85, span, -38, 0.5, 1.3);
        const iso2 = h.createIsoProjector(cx, cy2, h.radiusM * 0.85, span, -38, 0.5, 1.3);
        let s = `<g id="layer-disc-axon">`;
        for (const [isoFn, fill, stroke] of [[iso1, h.mapBgCol, h.inkCol], [iso2, "#F0F9FF", "#0284C7"]]) {
          let d = "";
          for (let a = 0; a <= 360; a += 6) {
            const rad = (a * Math.PI) / 180;
            const [px, py] = isoFn(Math.cos(rad) * h.radiusM * 0.85, Math.sin(rad) * h.radiusM * 0.85, 0);
            d += (a === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
          }
          s += `<path d="${d}Z" fill="${fill}" fill-opacity="0.88" stroke="${stroke}" stroke-width="1.8"/>`;
        }
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.hypot(b.cx, b.cy) > h.radiusM * 0.82) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 0.9, iso1, pal.bldg, h.shadeHex(pal.bldg, -0.15), h.shadeHex(pal.bldg, -0.28), "rgba(0,0,0,0.2)", 0.4);
        }
        for (const r of scene.roads) {
          const pts = r.pts.filter(p => Math.hypot(p[0], p[1]) < h.radiusM * 0.83);
          if (pts.length >= 2) s += `<path d="${pts.map((p, i) => (i === 0 ? 'M ' : 'L ') + iso2(p[0], p[1], 1).map(v => v.toFixed(1)).join(' ')).join(' ')}" fill="none" stroke="${r.rank <= 2 ? pal.accent : '#0284C7'}" stroke-width="${r.rank <= 2 ? 3.2 : 1.5}"/>`;
        }
        return s + `</g>`;
      }
    });
  };

  // d096: Ground-Floor Public Realm Axonometric
  R.d096 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d096", eyebrow: "96 · PUBLIC REALM CARPET AXON", title: "首层公共开放空间轴测",
      customFullCanvas: true,
      kpis: [
        { val: "连续红毯", label: "首层无界开放空间系统" },
        { val: "68%", label: "红线内地面开敞率" },
        { val: "亲水看台", label: "北侧古宥涌水岸退台剧场" },
        { val: "灰空间骑楼", label: "岭南全天候商业外摆走廊" }
      ],
      legend: [
        { color: "#F97316", label: "首层高活力商业广场与滨水看台" },
        { color: "#22C55E", label: "公共开放草坪与儿童乐园" },
        { color: "#FFFFFF", label: "半透明消隐上层建筑体块" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.9, span, -38, 0.56, 1.45);
        let s = drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, "#FFFBEB", "#38BDF8", "#22C55E", "#FDBA74", "#EA580C");
        const sb = scene.siteBoundary.map(p => iso(p[0], p[1], 2).map(v => v.toFixed(1)).join(",")).join(" ");
        s += `<polygon points="${sb}" fill="#F97316" fill-opacity="0.52" stroke="#EA580C" stroke-width="2.5"/>`;
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.05, iso, "rgba(255,255,255,0.82)", "rgba(226,232,240,0.78)", "rgba(203,213,225,0.78)", "#64748B", 0.5);
        }
        return s;
      }
    });
  };

  // d097: Active Vitality Frontages vs Lost Underutilized Spaces Axonometric
  R.d097 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d097", eyebrow: "97 · ACTIVE VS LOST SPACES AXON", title: "积极活力空间 vs 消极灰空间轴测",
      customFullCanvas: true,
      kpis: [
        { val: "积极激活", label: "沿河与沿街高可达界面" },
        { val: "消极织补", label: "城村背街闲置边角空地" },
        { val: "12 处微节点", label: "口袋花园针灸改造点" },
        { val: "100% 消盲", label: "消除夜间治安视觉死角" }
      ],
      legend: [
        { color: "#10B981", label: "积极开放活力界面 (Active)" },
        { color: "#E11D48", label: "待更新消极闲置空地 (Lost Space)" },
        { color: "#CBD5E1", label: "周边既有建筑体量" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.9, span, -38, 0.56, 1.45);
        let s = drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, "#F8FAFC", "#0EA5E9", "#10B981", "#94A3B8", "#E11D48");
        const [scx, scy] = siteCenter(scene);
        for (const [lx, ly] of [[scx - 45, scy + 55], [scx + 55, scy + 42], [scx - 95, scy + 125]]) {
          const [px, py] = iso(lx, ly, 2);
          s += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="32" ry="18" fill="#E11D48" fill-opacity="0.48" stroke="#E11D48" stroke-width="1.6" stroke-dasharray="4 3"/>`;
        }
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          const active = b.use === "commercial" || b.use === "education";
          const top = active ? "#10B981" : "#E2E8F0";
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.05, iso, top, h.shadeHex(top, -0.14), h.shadeHex(top, -0.26), "#64748B", 0.4);
        }
        return s;
      }
    });
  };

  // d098: Spring Cherry-Blossom Illustrated Site Block Axonometric
  R.d098 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d098", eyebrow: "98 · SPRING ILLUSTRATED AXONOMETRIC", title: "春季繁花插画风街区轴测",
      customFullCanvas: true,
      kpis: [
        { val: "宫粉紫荆季", label: "春季滨水浪漫花海意象" },
        { val: "暖米手绘风", label: "竞赛汇报人文艺术表现" },
        { val: "神湾花海联动", label: "呼应西侧花海公园主题" },
        { val: "高传播度", label: "文旅打卡IP空间视觉" }
      ],
      legend: [
        { color: "#F472B6", label: "春季盛放宫粉紫荆/樱花林带" },
        { color: "#4ADE80", label: "阳光疏林草坪" },
        { color: "#FDE68A", label: "暖石米白人文建筑群" },
        { color: "#38BDF8", label: "清澈古宥涌水脉" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 495 : 645, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.9, span, -38, 0.56, 1.45);
        let s = drawIsoBaseSlab(scene, iso, h.radiusM * 0.88, "#FFFBEB", "#38BDF8", "#86EFAC", "#FDE68A", "#EC4899");
        for (const b of sortBuildingsIso(scene.buildings, -38)) {
          if (Math.abs(b.cx) > h.radiusM * 0.86 || Math.abs(b.cy) > h.radiusM * 0.86) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.05, iso, "#FEF3C7", "#FDE68A", "#F59E0B", "#92400E", 0.45);
        }
        // Pink blossom trees along waterways & site perimeter
        for (const ww of scene.waterways) {
          ww.pts.forEach((p, idx) => {
            if (Math.abs(p[0]) < h.radiusM * 0.8 && Math.abs(p[1]) < h.radiusM * 0.8) {
              const [px, py] = iso(p[0], p[1] + 22, 10);
              s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${7 + (idx % 3) * 2}" fill="#F472B6" fill-opacity="0.88" stroke="#DB2777" stroke-width="0.7"/>`;
            }
          });
        }
        for (const p of scene.siteBoundary) {
          const [px, py] = iso(p[0], p[1], 11);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="8.5" fill="#FB7185" fill-opacity="0.85"/>`;
        }
        return s;
      }
    });
  };

  // d099: 3D Terrain Wireframe Mesh + Extruded Massing Axonometric
  R.d099 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const tr = scene.terrain;
    return NS.composeSheetSvg({
      diagId: "d099", eyebrow: "99 · 3D DEM TERRAIN WIREFRAME AXON", title: "三维地形线框网格与体块轴测",
      customFullCanvas: true,
      kpis: [
        { val: tr.N + "×" + tr.N, label: "三维高程 DEM 网格采样" },
        { val: tr.minE + "–" + tr.maxE + " m", label: "真实地形起伏包络" },
        { val: "随形就势", label: "台地建筑与竖向衔接" },
        { val: "DXF/OBJ 可导", label: "对接 Rhino/SketchUp 地形" }
      ],
      legend: [
        { line: true, w: 1.5, color: "#0D9488", label: "三维地形等值经纬网格" },
        { color: pal.bldg, label: "贴合地表标高的建筑体量" },
        { color: pal.accent, label: "场地红线三维投影" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const cx = h.W / 2, cy = h.isWide ? 515 : 670, span = h.isWide ? 690 : 780;
        const iso = h.createIsoProjector(cx, cy, h.radiusM * 0.92, span, -36, 0.54, 1.55);
        const N = tr.N, step = (h.radiusM * 1.76) / (N - 1);
        const zExag = 3.2;
        let s = `<g id="layer-terrain-wireframe" fill="none">`;
        for (let j = 0; j < N; j += 2) {
          let d = "";
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM * 0.88 + i * step, my = -h.radiusM * 0.88 + j * step;
            const mz = (tr.grid[j * N + i] - tr.minE) * zExag;
            const [px, py] = iso(mx, my, mz);
            d += (i === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
          }
          s += `<path d="${d}" stroke="#0D9488" stroke-width="1.0" stroke-opacity="0.68"/>`;
        }
        for (let i = 0; i < N; i += 2) {
          let d = "";
          for (let j = 0; j < N; j++) {
            const mx = -h.radiusM * 0.88 + i * step, my = -h.radiusM * 0.88 + j * step;
            const mz = (tr.grid[j * N + i] - tr.minE) * zExag;
            const [px, py] = iso(mx, my, mz);
            d += (j === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
          }
          s += `<path d="${d}" stroke="#0D9488" stroke-width="1.0" stroke-opacity="0.52"/>`;
        }
        s += `</g>`;
        for (const b of sortBuildingsIso(scene.buildings, -36)) {
          if (Math.abs(b.cx) > h.radiusM * 0.84 || Math.abs(b.cy) > h.radiusM * 0.84) continue;
          s += h.svgExtrudedPrism(b.pts, 4, 4 + b.height * 1.05, iso, pal.bldg, h.shadeHex(pal.bldg, -0.15), h.shadeHex(pal.bldg, -0.28), "rgba(0,0,0,0.22)", 0.45);
        }
        const sb = scene.siteBoundary.map(p => iso(p[0], p[1], 6).map(v => v.toFixed(1)).join(",")).join(" ");
        s += `<polygon points="${sb}" fill="${pal.accent}" fill-opacity="0.24" stroke="${pal.accent}" stroke-width="2.4"/>`;
        return s;
      }
    });
  };

  // d100: Low-Altitude Drone Bird's-Eye Perspective Massing (#100 Finale!)
  R.d100 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d100", eyebrow: "100 · DRONE BIRD'S-EYE PERSPECTIVE", title: "低空无人机鸟瞰透视体块",
      customFullCanvas: true,
      kpis: [
        { val: "180 m 航高", label: "南偏东 35° 无人机俯瞰机位" },
        { val: "近大远小", label: "真实透视灭点空间纵深感" },
        { val: scene.meta.siteAreaMu + " 亩", label: "核心滨水门户形象焦点" },
        { val: "百图收官", label: "全维度分析到空间体验闭环" }
      ],
      legend: [
        { color: pal.accent, label: "108亩文商旅综合体核心焦点" },
        { color: pal.bldg, label: "透视景深城市建筑群" },
        { color: pal.water, label: "远景河涌与天际大气透视" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const vx = h.W / 2, vy = h.isWide ? 165 : 235;
        const camDist = h.radiusM * 1.95;
        function persp(mx, my, mz = 0) {
          const rad = (-22 * Math.PI) / 180;
          const rx = mx * Math.cos(rad) - my * Math.sin(rad);
          const ry = mx * Math.sin(rad) + my * Math.cos(rad);
          const depth = Math.max(220, camDist - ry);
          const f = (h.isWide ? 820 : 760) / depth;
          return [vx + rx * f, vy + 380 - (ry * 0.34 + mz * 1.55) * f];
        }
        let s = `<rect x="52" y="${h.isWide ? 132 : 202}" width="${h.W - 104}" height="${h.isWide ? 662 : 836}" rx="12" fill="${h.mapBgCol}"/>`;
        // Horizon atmospheric band
        s += `<rect x="52" y="${h.isWide ? 132 : 202}" width="${h.W - 104}" height="120" rx="12" fill="${pal.water}" fill-opacity="0.16"/>`;
        for (const ww of scene.waterways) {
          const d = ww.pts.map((p, i) => (i === 0 ? "M " : "L ") + persp(p[0], p[1], 0).map(v => v.toFixed(1)).join(" ")).join(" ");
          s += `<path d="${d}" fill="none" stroke="${pal.water}" stroke-width="12" stroke-linecap="round"/>`;
        }
        for (const r of scene.roads) {
          const d = r.pts.map((p, i) => (i === 0 ? "M " : "L ") + persp(p[0], p[1], 0).map(v => v.toFixed(1)).join(" ")).join(" ");
          s += `<path d="${d}" fill="none" stroke="${pal.road2}" stroke-width="${r.rank <= 2 ? 3.2 : 1.2}"/>`;
        }
        const sb = scene.siteBoundary.map(p => persp(p[0], p[1], 1).map(v => v.toFixed(1)).join(",")).join(" ");
        s += `<polygon points="${sb}" fill="${pal.accent}" fill-opacity="0.28" stroke="${pal.accent}" stroke-width="2.6"/>`;
        // Back-to-front perspective sort (by ry ascending)
        const rad = (-22 * Math.PI) / 180;
        const sorted = scene.buildings.slice().sort((a, b) => (a.cx * Math.sin(rad) + a.cy * Math.cos(rad)) - (b.cx * Math.sin(rad) + b.cy * Math.cos(rad)));
        for (const b of sorted) {
          if (Math.abs(b.cx) > h.radiusM * 0.9 || Math.abs(b.cy) > h.radiusM * 0.9) continue;
          s += h.svgExtrudedPrism(b.pts, 0, b.height * 1.15, persp, pal.bldg, h.shadeHex(pal.bldg, -0.15), h.shadeHex(pal.bldg, -0.28), "rgba(0,0,0,0.22)", 0.45);
        }
        return s;
      }
    });
  };

  // === MASTER UNIFIED DISPATCHER FOR ALL 100 DIAGRAMS ===
  NS.renderDiagramById = function (diagId, scene, styleState) {
    const fn = R[diagId];
    if (typeof fn === "function") {
      try {
        return fn(scene, styleState);
      } catch (err) {
        console.error("Diagram render error [" + diagId + "]:", err);
      }
    }
    return R.d001(scene, styleState);
  };
})(window.LandNap);
