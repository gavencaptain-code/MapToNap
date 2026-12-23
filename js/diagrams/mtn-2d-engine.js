window.LandNap = window.LandNap || {};

(function (NS) {
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Compound SVG path supporting real courtyard inner holes via fill-rule="evenodd"
  function ringToSubpath(pts, m2px) {
    if (!pts || pts.length < 3) return "";
    let d = "";
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = m2px(pts[i][0], pts[i][1]);
      d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    }
    return d + "Z";
  }

  function polyWithHolesPath(outer, inners, m2px) {
    let d = ringToSubpath(outer, m2px);
    if (inners && inners.length) {
      for (const hole of inners) d += " " + ringToSubpath(hole, m2px);
    }
    return d;
  }

  function linePath(pts, m2px) {
    if (!pts || pts.length < 2) return "";
    let d = "";
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = m2px(pts[i][0], pts[i][1]);
      d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    }
    return d;
  }

  // === PURE 2D CATALOG REGISTRY (MapToNap Authentic Categories) ===
  const CATALOG_2D = [
    { id: "roads", cat: "交通与可达性", name: "道路与街道", en: "Roads & Streets", palGroup: "roads", defaultPal: "rd_classic" },
    { id: "landuse", cat: "用地与功能", name: "功能分区", en: "Functional Areas", palGroup: "landuse", defaultPal: "lu_vivid" },
    { id: "green_water", cat: "景观与生态", name: "绿地与水系", en: "Green & Water", palGroup: "green_water", defaultPal: "gw_fresh" },
    { id: "fabric", cat: "建筑形态与肌理", name: "城市肌理", en: "Urban Fabric", palGroup: "figure_ground", defaultPal: "fg_bw" },
    { id: "pedestrian", cat: "交通与可达性", name: "步行慢行网络", en: "Pedestrian Network", palGroup: "roads", defaultPal: "rd_vermilion" },
    { id: "walk_iso", cat: "交通与可达性", name: "步行等时圈", en: "Walk Accessibility", palGroup: "roads", defaultPal: "rd_navy" },
    { id: "transit", cat: "交通与可达性", name: "公共交通覆盖", en: "Transit Access", palGroup: "roads", defaultPal: "rd_navy" },
    { id: "nolli", cat: "建筑形态与肌理", name: "诺利地图", en: "Nolli Map", palGroup: "figure_ground", defaultPal: "fg_bw" },
    { id: "density", cat: "建筑形态与肌理", name: "建筑覆盖密度", en: "Building Density", palGroup: "figure_ground", defaultPal: "fg_kraft" },
    { id: "orientation", cat: "交通与可达性", name: "街道朝向玫瑰", en: "Orientation Rose", palGroup: "roads", defaultPal: "rd_classic" },
    { id: "sunpath", cat: "日照与气候", name: "赤平太阳轨迹", en: "Stereographic Sun Path", palGroup: "figure_ground", defaultPal: "fg_bw" },
    { id: "canopy", cat: "景观与生态", name: "乔木冠层与公园", en: "Tree Canopy & Parks", palGroup: "green_water", defaultPal: "gw_fresh" }
  ];

  // === MAPTONAP 1:1 SHEET COMPOSER (1000x1180 Architectural Monograph Proportions) ===
  function composeMtnSheet(opts) {
    const {
      id, title, scene, pal, globalStyle, kpis = [], legendHtml = "", renderLayers
    } = opts;

    const W = 1000, H = 1180;
    const mapCx = 500, mapCy = 572, mapR = 368;
    const radiusM = scene.meta.radius || 600;
    const pxPerM = mapR / radiusM;
    const m2px = (mx, my) => [mapCx + mx * pxPerM, mapCy + my * pxPerM];

    const crop = globalStyle.crop || "circle";
    const clipId = `mtn_clip_${id}_${Math.random().toString(36).slice(2, 7)}`;
    let clipShape = "";
    let subtleBorder = "";
    if (crop === "square") {
      clipShape = `<rect x="${mapCx - mapR}" y="${mapCy - mapR}" width="${mapR * 2}" height="${mapR * 2}"/>`;
      subtleBorder = `<rect x="${mapCx - mapR}" y="${mapCy - mapR}" width="${mapR * 2}" height="${mapR * 2}" fill="none" stroke="${pal.ink}" stroke-opacity="0.1" stroke-width="0.9"/>`;
    } else if (crop === "rounded") {
      clipShape = `<rect x="${mapCx - mapR}" y="${mapCy - mapR}" width="${mapR * 2}" height="${mapR * 2}" rx="34"/>`;
      subtleBorder = `<rect x="${mapCx - mapR}" y="${mapCy - mapR}" width="${mapR * 2}" height="${mapR * 2}" rx="34" fill="none" stroke="${pal.ink}" stroke-opacity="0.1" stroke-width="0.9"/>`;
    } else {
      clipShape = `<circle cx="${mapCx}" cy="${mapCy}" r="${mapR}"/>`;
      subtleBorder = `<circle cx="${mapCx}" cy="${mapCy}" r="${mapR}" fill="none" stroke="${pal.ink}" stroke-opacity="0.09" stroke-width="0.9"/>`;
    }

    // Optional Google Ecosystem Raster Underlay (0.0m GCJ-02/WGS-84 aligned!)
    let googleUnderlay = "";
    const imgHalf = (scene.googleRasterRadiusM || radiusM) * pxPerM;
    if (globalStyle.baseMode === "google_street" && scene.googleStreetUrl) {
      googleUnderlay = `<image href="${scene.googleStreetUrl}" x="${(mapCx - imgHalf).toFixed(1)}" y="${(mapCy - imgHalf).toFixed(1)}" width="${(imgHalf * 2).toFixed(1)}" height="${(imgHalf * 2).toFixed(1)}" preserveAspectRatio="xMidYMid slice" opacity="0.92"/>`;
    } else if (globalStyle.baseMode === "google_sat" && scene.googleSatUrl) {
      googleUnderlay = `<image href="${scene.googleSatUrl}" x="${(mapCx - imgHalf).toFixed(1)}" y="${(mapCy - imgHalf).toFixed(1)}" width="${(imgHalf * 2).toFixed(1)}" height="${(imgHalf * 2).toFixed(1)}" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>`;
    } else if (globalStyle.baseMode === "google_terrain" && scene.googleTerrainUrl) {
      googleUnderlay = `<image href="${scene.googleTerrainUrl}" x="${(mapCx - imgHalf).toFixed(1)}" y="${(mapCy - imgHalf).toFixed(1)}" width="${(imgHalf * 2).toFixed(1)}" height="${(imgHalf * 2).toFixed(1)}" preserveAspectRatio="xMidYMid slice" opacity="0.85"/>`;
    }

    const helpers = {
      W, H, mapCx, mapCy, mapR, radiusM, pxPerM, m2px, pal, esc,
      polyWithHolesPath, linePath,
      drawWater(col, op = 1) {
        let s = `<g id="layer-water" opacity="${op}">`;
        for (const wp of scene.waterPolys) {
          s += `<path d="${polyWithHolesPath(wp.outer, wp.inners, m2px)}" fill="${col}" fill-rule="evenodd"/>`;
        }
        for (const ww of scene.waterways) {
          const w = Math.max(2, (ww.cls === "river" ? 14 : 6) * pxPerM);
          s += `<path d="${linePath(ww.pts, m2px)}" fill="none" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
        }
        return s + `</g>`;
      },
      drawParks(parkCol, woodCol, op = 1, showNames = false) {
        let s = `<g id="layer-parks" opacity="${op}">`;
        for (const p of scene.parks) {
          const c = p.type === "wood" ? (woodCol || parkCol) : parkCol;
          s += `<path d="${polyWithHolesPath(p.outer, p.inners, m2px)}" fill="${c}" fill-rule="evenodd"/>`;
        }
        if (showNames) {
          const placed = [];
          for (const p of scene.parks) {
            if (!p.name || p.area < 1400 || Math.hypot(p.cx, p.cy) > radiusM * 0.85) continue;
            const [lx, ly] = m2px(p.cx, p.cy);
            if (placed.some(q => Math.hypot(q[0] - lx, q[1] - ly) < 62)) continue;
            placed.push([lx, ly]);
            s += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${pal.ink}" fill-opacity="0.72" font-size="10.5" font-weight="600" letter-spacing="1.1" text-anchor="middle">${esc(p.name.toUpperCase().slice(0, 26))}</text>`;
          }
        }
        return s + `</g>`;
      },
      drawSiteReticle() {
        if (globalStyle.showSitePin === false) return "";
        const ac = pal.accent || "#E8413A";
        return `<g id="layer-site-pin">
          <circle cx="${mapCx}" cy="${mapCy}" r="11" fill="none" stroke="${ac}" stroke-width="1.35"/>
          <line x1="${mapCx - 16}" y1="${mapCy}" x2="${mapCx - 7}" y2="${mapCy}" stroke="${ac}" stroke-width="1.25"/>
          <line x1="${mapCx + 7}" y1="${mapCy}" x2="${mapCx + 16}" y2="${mapCy}" stroke="${ac}" stroke-width="1.25"/>
          <line x1="${mapCx}" y1="${mapCy - 16}" x2="${mapCx}" y2="${mapCy - 7}" stroke="${ac}" stroke-width="1.25"/>
          <line x1="${mapCx}" y1="${mapCy + 7}" x2="${mapCx}" y2="${mapCy + 16}" stroke="${ac}" stroke-width="1.25"/>
          <circle cx="${mapCx}" cy="${mapCy}" r="3.2" fill="${ac}"/>
        </g>`;
      }
    };

    const innerSvg = renderLayers(helpers);

    // Header KPIs (MapToNap exact left-aligned Swiss hierarchy)
    const cityShort = scene.meta.name.split("·")[0].trim();
    let kpiSvg = "";
    kpis.slice(0, 4).forEach((k, i) => {
      const kx = 68 + i * 168;
      kpiSvg += `<text x="${kx}" y="150" fill="${pal.ink}" font-size="25" font-weight="800" letter-spacing="-0.4">${esc(k.val)}</text>`;
      kpiSvg += `<text x="${kx}" y="168" fill="${pal.muted}" font-size="11.5" font-weight="500">${esc(k.label)}</text>`;
    });

    // Scale Bar
    const scaleM = radiusM >= 550 ? 250 : 100;
    const scalePx = scaleM * pxPerM;

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-family:'Inter','Noto Sans SC','PingFang SC',sans-serif;">
      <defs><clipPath id="${clipId}">${clipShape}</clipPath></defs>
      <rect width="${W}" height="${H}" fill="${pal.paper}"/>

      <!-- Minimalist Swiss Header -->
      <g id="layer-header">
        <text x="68" y="76" fill="${pal.ink}" font-size="30" font-weight="800" letter-spacing="-0.4">${esc(title)}<tspan fill="${pal.muted}" font-weight="500"> · ${esc(cityShort)}</tspan></text>
        <text x="68" y="102" fill="${pal.muted}" font-size="12.5" font-family="'JetBrains Mono',monospace" letter-spacing="0.4">R ${radiusM} m · ${scene.meta.lat.toFixed(4)}°N, ${scene.meta.lng.toFixed(4)}°E</text>
        ${kpiSvg}
        <!-- Minimalist Spearhead North Arrow -->
        <g transform="translate(922, 92)">
          <line x1="0" y1="16" x2="0" y2="-16" stroke="${pal.ink}" stroke-width="1.35"/>
          <polygon points="0,-20 4.5,-8 0,-11 -4.5,-8" fill="${pal.ink}"/>
          <text x="0" y="31" fill="${pal.ink}" font-size="11.5" font-weight="700" text-anchor="middle">北</text>
        </g>
      </g>

      <!-- Main Map Viewport -->
      <g id="layer-map" clip-path="url(#${clipId})">
        <rect x="${mapCx - mapR}" y="${mapCy - mapR}" width="${mapR * 2}" height="${mapR * 2}" fill="${pal.bg}"/>
        ${googleUnderlay}
        ${innerSvg}
      </g>
      ${subtleBorder}

      <!-- Bottom Scale Bar & Micro-Legend -->
      <g id="layer-footer">
        <g transform="translate(68, 982)">
          <rect x="0" y="0" width="${(scalePx / 2).toFixed(1)}" height="4" fill="${pal.ink}"/>
          <rect x="${(scalePx / 2).toFixed(1)}" y="0" width="${(scalePx / 2).toFixed(1)}" height="4" fill="none" stroke="${pal.ink}" stroke-width="0.9"/>
          <text x="0" y="-7" fill="${pal.muted}" font-size="11" font-family="'JetBrains Mono',monospace">0</text>
          <text x="${scalePx.toFixed(1)}" y="-7" fill="${pal.muted}" font-size="11" font-family="'JetBrains Mono',monospace" text-anchor="end">${scaleM} m</text>
        </g>
        ${legendHtml}
        <text x="932" y="1146" fill="${pal.muted}" fill-opacity="0.7" font-size="9.5" font-family="'JetBrains Mono',monospace" text-anchor="end" letter-spacing="0.6">LANDNAP STUDIO · © OPENSTREETMAP CONTRIBUTORS · GOOGLE MAPS</text>
      </g>
    </svg>`;
  }

  // === 12 REFINED 1:1 MAPTONAP 2D RENDERERS ===
  function render2DDiagram(diagId, scene, palId, globalStyle) {
    const item = CATALOG_2D.find(x => x.id === diagId) || CATALOG_2D[0];
    const pal = NS.findPalette(item.palGroup, palId || item.defaultPal);
    const mt = scene.metrics;
    const isSat = globalStyle.baseMode && globalStyle.baseMode !== "vector";

    // 1. Roads & Streets (1:1 match to MapToNap card #1 in mtn_01_workspace_2d.png!)
    if (diagId === "roads") {
      const legItems = [
        { col: pal.r1, w: 3.0, lbl: "主干道", sub: `${mt.roadKm[1]} km` },
        { col: pal.r2, w: 2.0, lbl: "次干道", sub: `${mt.roadKm[2]} km` },
        { col: pal.r3, w: 1.2, lbl: "支路", sub: `${mt.roadKm[3]} km` },
        { col: pal.r4, w: 0.9, lbl: "步道", sub: `${mt.roadKm[4]} km`, dash: "3 2" }
      ];
      const legendHtml = legItems.map((it, i) => {
        const lx = 68 + i * 218, ly = 1044;
        return `<line x1="${lx}" y1="${ly - 5}" x2="${lx + 24}" y2="${ly - 5}" stroke="${it.col}" stroke-width="${it.w}" ${it.dash ? `stroke-dasharray="${it.dash}"` : ""}/>` +
               `<text x="${lx + 32}" y="${ly}" fill="${pal.ink}" font-size="13" font-weight="600">${it.lbl}</text>` +
               `<text x="${lx + 32}" y="${ly + 18}" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${it.sub}</text>`;
      }).join("");

      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [
          { val: `${mt.roadKm.total} km`, label: "路网总里程" },
          { val: `${mt.roadKm[1]} km`, label: "主干道" },
          { val: `${mt.roadKm[4]} km`, label: "步行与慢行" }
        ],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawParks(pal.green, pal.green, isSat ? 0.25 : 0.85) + h.drawWater(pal.water, isSat ? 0.55 : 0.95);
          if (!isSat) {
            s += `<g id="layer-bldg-ghost">`;
            for (const b of scene.buildings) s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-rule="evenodd"/>`;
            s += `</g>`;
          }
          s += `<g id="layer-roads-hierarchy" fill="none" stroke-linecap="round" stroke-linejoin="round">`;
          for (const rk of [4, 3, 2, 1]) {
            const col = rk === 1 ? pal.r1 : rk === 2 ? pal.r2 : rk === 3 ? pal.r3 : pal.r4;
            const w = rk === 1 ? 2.8 : rk === 2 ? 1.65 : rk === 3 ? 0.9 : 0.55;
            const dash = rk === 4 ? ` stroke-dasharray="2.5 2.5"` : "";
            for (const r of scene.roads) {
              if (r.rank !== rk) continue;
              s += `<path d="${h.linePath(r.pts, h.m2px)}" stroke="${col}" stroke-width="${w}"${dash}/>`;
            }
          }
          return s + `</g>` + h.drawSiteReticle();
        }
      });
    }

    // 2. Urban Fabric / Figure-Ground (1:1 match to MapToNap Schwarzplan!)
    if (diagId === "fabric") {
      const legendHtml = `
        <rect x="68" y="1032" width="16" height="12" rx="2" fill="${pal.bldg}"/>
        <text x="92" y="1043" fill="${pal.ink}" font-size="13" font-weight="600">建筑实体基底</text>
        <text x="92" y="1061" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${mt.bldgCoveragePct}% · ${mt.bldgCount} 栋</text>
        <rect x="310" y="1032" width="16" height="12" rx="2" fill="${pal.water}"/>
        <text x="334" y="1043" fill="${pal.ink}" font-size="13" font-weight="600">开放水域</text>
        <text x="334" y="1061" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${mt.waterHa} ha</text>
      `;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [
          { val: `${mt.bldgCoveragePct}%`, label: "建筑密度" },
          { val: `${mt.medianFootprintM2} m²`, label: "占地中位数" },
          { val: `${mt.bldgCount}`, label: "建筑数量" }
        ],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawWater(pal.water, isSat ? 0.45 : 0.9);
          s += `<g id="layer-figure-ground">`;
          for (const b of scene.buildings) {
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.82 : 1}" fill-rule="evenodd"/>`;
          }
          return s + `</g>` + h.drawSiteReticle();
        }
      });
    }

    // 3. Functional Areas (1:1 match to MapToNap card #2 in mtn_01_workspace_2d.png!)
    if (diagId === "landuse") {
      const cats = [
        { k: "res", lbl: "居住", col: pal.res },
        { k: "com", lbl: "商业", col: pal.com },
        { k: "pub", lbl: "公共", col: pal.pub },
        { k: "off", lbl: "办公", col: pal.off },
        { k: "ind", lbl: "工业", col: pal.ind },
        { k: "unk", lbl: "未分类", col: pal.unk }
      ];
      const legendHtml = cats.map((c, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        const lx = 68 + col * 285, ly = 1034 + row * 46;
        const st = mt.useStats[c.k] || { pct: 0, ha: 0 };
        return `<rect x="${lx}" y="${ly - 11}" width="15" height="11" rx="2.5" fill="${c.col}"/>` +
               `<text x="${lx + 23}" y="${ly - 1}" fill="${pal.ink}" font-size="13" font-weight="600">${c.lbl}</text>` +
               `<text x="${lx + 23}" y="${ly + 16}" fill="${pal.muted}" font-size="11" font-family="'JetBrains Mono',monospace">${st.pct}% · ${st.ha} ha</text>`;
      }).join("");

      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [
          { val: `${mt.useStats.res.pct}%`, label: "居住主导占比" },
          { val: `${mt.useStats.com.pct}%`, label: "商业与零售" },
          { val: `${mt.useStats.pub.pct}%`, label: "公共与文化" }
        ],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawParks(pal.green, pal.green, isSat ? 0.3 : 0.78) + h.drawWater(pal.water, isSat ? 0.5 : 0.92);
          s += `<g id="layer-landuse-buildings">`;
          for (const b of scene.buildings) {
            const fc = pal[b.use] || pal.unk;
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${fc}" fill-opacity="${isSat ? 0.78 : 0.95}" stroke="${pal.road}" stroke-width="0.35" fill-rule="evenodd"/>`;
          }
          return s + `</g>` + h.drawSiteReticle();
        }
      });
    }

    // 4. Green & Water (1:1 match to MapToNap card #3 in mtn_01_workspace_2d.png!)
    if (diagId === "green_water") {
      const items = [
        { col: pal.park, lbl: "公园绿地", sub: `${mt.parkHa} ha` },
        { col: pal.wood, lbl: "林地树冠", sub: `${mt.woodHa} ha` },
        { col: pal.water, lbl: "水域", sub: `${mt.waterHa} ha` }
      ];
      const legendHtml = items.map((it, i) => {
        const lx = 68 + i * 285, ly = 1044;
        return `<rect x="${lx}" y="${ly - 11}" width="16" height="11" rx="2.5" fill="${it.col}"/>` +
               `<text x="${lx + 24}" y="${ly}" fill="${pal.ink}" font-size="13" font-weight="600">${it.lbl}</text>` +
               `<text x="${lx + 24}" y="${ly + 18}" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${it.sub}</text>`;
      }).join("");

      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [
          { val: `${mt.parkHa} ha`, label: "公园绿地" },
          { val: `${mt.waterHa} ha`, label: "水域面积" },
          { val: `${scene.trees.length}`, label: "实测乔木点位" }
        ],
        legendHtml,
        renderLayers: (h) => {
          let s = "";
          if (!isSat) {
            s += `<g id="layer-bldg-subtle">`;
            for (const b of scene.buildings) s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-rule="evenodd"/>`;
            s += `</g>`;
          }
          s += h.drawParks(pal.park, pal.wood, isSat ? 0.68 : 0.92, true);
          s += h.drawWater(pal.water, isSat ? 0.65 : 0.96);
          if (scene.trees.length) {
            s += `<g id="layer-osm-trees">`;
            for (const t of scene.trees) {
              const [tx, ty] = h.m2px(t.x, t.y);
              s += `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="2.6" fill="${pal.wood}" fill-opacity="0.72"/>`;
            }
            s += `</g>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 5. Pedestrian Network
    if (diagId === "pedestrian") {
      const legendHtml = `
        <line x1="68" y1="1040" x2="94" y2="1040" stroke="${pal.r1}" stroke-width="2.6"/>
        <text x="104" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">步行专道与慢行广场</text>
        <text x="104" y="1063" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${mt.roadKm[4]} km</text>
        <line x1="360" y1="1040" x2="386" y2="1040" stroke="${pal.r3}" stroke-width="1.2"/>
        <text x="396" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">社区支路</text>
        <text x="396" y="1063" fill="${pal.muted}" font-size="11.5" font-family="'JetBrains Mono',monospace">${mt.roadKm[3]} km</text>
      `;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${mt.roadKm[4]} km`, label: "步行专道里程" }, { val: `${scene.parks.length}`, label: "串联开敞绿地" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawParks(pal.green, pal.green, isSat ? 0.22 : 0.75) + h.drawWater(pal.water, isSat ? 0.35 : 0.9);
          for (const b of scene.buildings) {
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.28 : 1}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.52" stroke-width="0.65"` : ""} fill-rule="evenodd"/>`;
          }
          for (const r of scene.roads) {
            const isPed = r.rank === 4 || r.hw === "living_street";
            s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${isPed ? pal.r1 : pal.r4}" stroke-width="${isPed ? 1.85 : 0.7}" stroke-linecap="round"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 6. Walk Accessibility (5 / 10 / 15 min Concentric + Road Highlight)
    if (diagId === "walk_iso") {
      const legendHtml = [
        [200, "5 min · ~400m", 0.14], [400, "10 min · ~800m", 0.09], [580, "15 min · ~1200m", 0.05]
      ].map(([, lbl, op], i) => {
        const lx = 68 + i * 260;
        return `<circle cx="${lx + 8}" cy="1040" r="7" fill="${pal.r1}" fill-opacity="${op * 3}" stroke="${pal.r1}" stroke-width="1.2"/>` +
               `<text x="${lx + 24}" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">${lbl}</text>`;
      }).join("");
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${scene.pois.length}`, label: "圈内生活设施" }, { val: "5/10/15m", label: "步行等时圈层" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawParks(pal.green, pal.green, isSat ? 0.22 : 0.7) + h.drawWater(pal.water, isSat ? 0.35 : 0.88);
          for (const b of scene.buildings) {
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.28 : 1}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.50" stroke-width="0.6"` : ""} fill-rule="evenodd"/>`;
          }
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${pal.r3}" stroke-width="${r.rank <= 2 ? 1.5 : 0.7}"/>`;
          for (const [frac, op] of [[0.92, 0.05], [0.62, 0.08], [0.33, 0.13]]) {
            s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="${(h.mapR * frac).toFixed(1)}" fill="${pal.r1}" fill-opacity="${op}" stroke="${pal.r1}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 7. Transit Access
    if (diagId === "transit") {
      const stops = scene.pois.filter(p => p.cat === "transit");
      const legendHtml = `<circle cx="76" cy="1040" r="6" fill="${pal.r1}"/><text x="92" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">轨道 / 公交站点 (${stops.length} 处)</text>`;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${stops.length}`, label: "公交/轨交站点" }, { val: "300 m", label: "核心步行接驳圈" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawParks(pal.green, pal.green, isSat ? 0.22 : 0.65) + h.drawWater(pal.water, isSat ? 0.35 : 0.88);
          for (const b of scene.buildings) {
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.28 : 1}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.50" stroke-width="0.6"` : ""} fill-rule="evenodd"/>`;
          }
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${pal.r3}" stroke-width="${r.rank <= 2 ? 1.4 : 0.65}"/>`;
          for (const st of stops.slice(0, 28)) {
            const [sx, sy] = h.m2px(st.x, st.y);
            s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${(180 * h.pxPerM).toFixed(1)}" fill="${pal.r1}" fill-opacity="0.06" stroke="${pal.r1}" stroke-opacity="0.35" stroke-width="0.9" stroke-dasharray="3 3"/>`;
            s += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="4.5" fill="${pal.r1}" stroke="${pal.paper}" stroke-width="1.5"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 8. Nolli Map (Public interior + Open Streets carved out of Private Poché)
    if (diagId === "nolli") {
      const legendHtml = `
        <rect x="68" y="1032" width="16" height="12" rx="2" fill="${pal.bldg}"/><text x="92" y="1043" fill="${pal.ink}" font-size="13" font-weight="600">私密建筑实体 (Poché)</text>
        <rect x="330" y="1032" width="16" height="12" rx="2" fill="${pal.accent}" fill-opacity="0.4"/><text x="354" y="1043" fill="${pal.ink}" font-size="13" font-weight="600">公共开放建筑室内</text>
      `;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${scene.buildings.filter(b => b.use === "pub").length}`, label: "公共开放建筑" }, { val: `${100 - mt.bldgCoveragePct}%`, label: "开放外部空间" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawWater(pal.water, isSat ? 0.35 : 0.85);
          for (const b of scene.buildings) {
            const isPub = b.use === "pub";
            const fillOp = isPub ? (isSat ? 0.32 : 0.35) : (isSat ? 0.42 : 0.94);
            const stCol = isPub ? pal.accent : (isSat ? pal.ink : "none");
            const stW = isPub ? 0.8 : (isSat ? 0.65 : 0);
            const stOp = isPub ? 0.9 : 0.65;
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${isPub ? pal.accent : pal.bldg}" fill-opacity="${fillOp}" stroke="${stCol}" stroke-opacity="${stOp}" stroke-width="${stW}" fill-rule="evenodd"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 9. Building Coverage Density (Smooth Soft Radial KDE Circles — zero ugly boxy mosaic!)
    if (diagId === "density") {
      const legendHtml = `<circle cx="76" cy="1040" r="7" fill="${pal.accent}" fill-opacity="0.45"/><text x="92" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">建筑高密聚集核 (平滑核密度)</text>`;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${mt.bldgCoveragePct}%`, label: "整体覆盖率" }, { val: `${mt.bldgCount}`, label: "统计建筑数" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawWater(pal.water, isSat ? 0.35 : 0.85);
          for (const b of scene.buildings) {
            const [bx, by] = h.m2px(b.cx, b.cy);
            const r = Math.min(34, Math.max(10, Math.sqrt(b.area) * 0.75));
            s += `<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${r.toFixed(1)}" fill="${pal.accent}" fill-opacity="0.065"/>`;
          }
          for (const b of scene.buildings) {
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.32 : 0.72}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.55" stroke-width="0.6"` : ""} fill-rule="evenodd"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 10. Street Orientation Polar Rose
    if (diagId === "orientation") {
      const bins = new Float32Array(36);
      for (const r of scene.roads) {
        for (let i = 1; i < r.pts.length; i++) {
          const dx = r.pts[i][0] - r.pts[i - 1][0], dy = r.pts[i][1] - r.pts[i - 1][1];
          const len = Math.hypot(dx, dy);
          if (len < 1) continue;
          const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
          const b1 = Math.floor(deg / 10) % 36;
          bins[b1] += len; bins[(b1 + 18) % 36] += len;
        }
      }
      const maxB = Math.max(1, ...bins);
      const domDeg = bins.indexOf(Math.max(...bins)) * 10;
      const legendHtml = `<rect x="68" y="1032" width="16" height="12" rx="2" fill="${pal.r1}"/><text x="92" y="1043" fill="${pal.ink}" font-size="13" font-weight="600">主导街道方位角 (${domDeg}° / ${(domDeg + 180) % 360}°)</text>`;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${domDeg}°`, label: "主轴方位角" }, { val: `${mt.roadKm.total} km`, label: "采样路网长度" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawWater(pal.water, isSat ? 0.28 : 0.5);
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="${pal.r3}" stroke-width="0.75" opacity="${isSat ? 0.55 : 0.45}"/>`;
          const R0 = h.mapR * 0.72;
          s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="${R0.toFixed(1)}" fill="${pal.paper}" fill-opacity="${isSat ? 0.62 : 0.86}" stroke="${pal.ink}" stroke-opacity="0.24" stroke-width="1"/>`;
          for (let b = 0; b < 36; b++) {
            const v = (bins[b] / maxB) * R0 * 0.92;
            if (v < 3) continue;
            const a1 = ((b * 10 - 94) * Math.PI) / 180, a2 = (((b + 1) * 10 - 90.6) * Math.PI) / 180;
            const x1 = h.mapCx + Math.cos(a1) * v, y1 = h.mapCy + Math.sin(a1) * v;
            const x2 = h.mapCx + Math.cos(a2) * v, y2 = h.mapCy + Math.sin(a2) * v;
            s += `<path d="M${h.mapCx} ${h.mapCy} L${x1.toFixed(1)} ${y1.toFixed(1)} A${v.toFixed(1)} ${v.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${v > R0 * 0.65 ? pal.accent : pal.r1}" fill-opacity="0.82"/>`;
          }
          return s;
        }
      });
    }

    // 11. Stereographic Sun Path & Winter Shadows
    if (diagId === "sunpath") {
      const sumN = scene.sunPos(23.44, 12), winN = scene.sunPos(-23.44, 12);
      const legendHtml = `
        <line x1="68" y1="1040" x2="94" y2="1040" stroke="#EA580C" stroke-width="2.5"/><text x="102" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">夏至轨迹 (${Math.round(sumN.altDeg)}°)</text>
        <line x1="300" y1="1040" x2="326" y2="1040" stroke="#0284C7" stroke-width="2.5"/><text x="334" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">冬至轨迹 (${Math.round(winN.altDeg)}°)</text>
      `;
      return composeMtnSheet({
        id: diagId, title: item.name, scene, pal, globalStyle,
        kpis: [{ val: `${Math.round(sumN.altDeg)}°`, label: "夏至正午高度角" }, { val: `${Math.round(winN.altDeg)}°`, label: "冬至正午高度角" }],
        legendHtml,
        renderLayers: (h) => {
          let s = h.drawWater(pal.water, isSat ? 0.30 : 0.6);
          const sp14 = scene.sunPos(-23.44, 14.5);
          const opp = (((sp14.azDeg + 180) % 360) * Math.PI) / 180;
          const lf = 1 / Math.tan((Math.max(12, sp14.altDeg) * Math.PI) / 180);
          for (const b of scene.buildings) {
            const shL = Math.min(60, b.height * lf);
            const dx = Math.sin(opp) * shL, dy = -Math.cos(opp) * shL;
            const shifted = b.outer.map(p => [p[0] + dx, p[1] + dy]);
            s += `<path d="${h.polyWithHolesPath(shifted, [], h.m2px)}" fill="${pal.ink}" fill-opacity="${isSat ? 0.22 : 0.14}"/>`;
            s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.24 : 0.28}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.55" stroke-width="0.6"` : ""} fill-rule="evenodd"/>`;
          }
          const R0 = h.mapR * 0.85;
          for (const alt of [0, 30, 60]) {
            const r = R0 * Math.tan(((90 - alt) * Math.PI) / 360);
            s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="${r.toFixed(1)}" fill="none" stroke="${pal.ink}" stroke-opacity="${alt === 0 ? 0.35 : 0.16}" stroke-dasharray="${alt > 0 ? '4 4' : ''}"/>`;
          }
          for (const [dec, col] of [[23.44, "#EA580C"], [0, "#F59E0B"], [-23.44, "#0284C7"]]) {
            let d = "";
            for (let hr = 5.5; hr <= 18.5; hr += 0.25) {
              const p = scene.sunPos(dec, hr);
              if (p.altDeg <= 0) continue;
              const r = R0 * Math.tan(((90 - p.altDeg) * Math.PI) / 360);
              const a = ((p.azDeg - 90) * Math.PI) / 180;
              d += (d === "" ? "M" : "L") + (h.mapCx + Math.cos(a) * r).toFixed(1) + " " + (h.mapCy + Math.sin(a) * r).toFixed(1);
            }
            if (d) s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.4"/>`;
          }
          return s + h.drawSiteReticle();
        }
      });
    }

    // 12. Tree Canopy & Open Parks (With Volumetric Architectural Shaded Tree Crowns!)
    const legendHtml = `
      <circle cx="76" cy="1040" r="7" fill="${pal.wood}"/><text x="92" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">实测乔木冠层 (${scene.trees.length} 株)</text>
      <rect x="330" y="1034" width="16" height="11" rx="2" fill="${pal.park}"/><text x="354" y="1045" fill="${pal.ink}" font-size="13" font-weight="600">公园绿地 (${mt.parkHa} ha)</text>
    `;
    return composeMtnSheet({
      id: diagId, title: item.name, scene, pal, globalStyle,
      kpis: [{ val: `${scene.trees.length}`, label: "OSM 实测单株乔木" }, { val: `${mt.parkHa} ha`, label: "公园绿地总面积" }],
      legendHtml,
      renderLayers: (h) => {
        let s = `<defs><radialGradient id="treeGrad_${diagId}" cx="35%" cy="35%" r="65%"><stop offset="0%" stop-color="${pal.park}"/><stop offset="100%" stop-color="${pal.wood}"/></radialGradient></defs>`;
        for (const b of scene.buildings) {
          s += `<path d="${h.polyWithHolesPath(b.outer, b.inners, h.m2px)}" fill="${pal.bldg}" fill-opacity="${isSat ? 0.26 : 1}"${isSat ? ` stroke="${pal.ink}" stroke-opacity="0.50" stroke-width="0.6"` : ""} fill-rule="evenodd"/>`;
        }
        s += h.drawWater(pal.water, isSat ? 0.35 : 0.9) + h.drawParks(pal.park, pal.wood, isSat ? 0.36 : 0.55, true);
        for (const t of scene.trees) {
          const [tx, ty] = h.m2px(t.x, t.y);
          s += `<circle cx="${(tx + 1.4).toFixed(1)}" cy="${(ty + 1.8).toFixed(1)}" r="4.5" fill="#000" fill-opacity="0.1"/>`;
          s += `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="4.5" fill="url(#treeGrad_${diagId})"/>`;
        }
        return s + h.drawSiteReticle();
      }
    });
  }

  NS.CATALOG_2D = CATALOG_2D;
  NS.render2DDiagram = render2DDiagram;
})(window.LandNap);
