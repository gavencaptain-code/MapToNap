window.LandNap = window.LandNap || {};

(function (NS) {
  const R = (NS.RENDERERS = NS.RENDERERS || {});
  const { siteCenter, svgArrow, baseKpis, useColor } = NS.SVG_2D_HELPERS;

  // Shadow polygon helper given solar altitude & azimuth
  function castShadowPoly(b, altDeg, azDeg) {
    const len = Math.min(85, (b.height || 12) / Math.tan((Math.max(12, altDeg) * Math.PI) / 180));
    const oppRad = (((azDeg + 180) % 360) * Math.PI) / 180;
    const dx = Math.sin(oppRad) * len, dy = -Math.cos(oppRad) * len;
    return b.pts.map(p => [p[0] + dx, p[1] + dy]);
  }

  // ============================================================================
  // CATEGORY 06: SUN & CLIMATE (d047 - d052)
  // ============================================================================

  // d047: Stereographic Sun-Path Diagram + Solstice Shadows
  R.d047 = (scene, styleState) => {
    const cl = scene.climate;
    const sumNoon = cl.sunPos(23.44, 12), winNoon = cl.sunPos(-23.44, 12);
    return NS.composeSheetSvg({
      diagId: "d047", eyebrow: "47 · STEREOGRAPHIC SOLAR GEOMETRY", title: "赤平投影太阳轨迹与阴影",
      kpis: [
        { val: scene.meta.lat.toFixed(2) + "°N", label: "计算地理纬度" },
        { val: Math.round(sumNoon.altDeg) + "°", label: "夏至正午太阳高度角" },
        { val: Math.round(winNoon.altDeg) + "°", label: "冬至正午太阳高度角" },
        { val: "≥ 7.5 h", label: "场地中心冬至有效日照" }
      ],
      legend: [
        { line: true, w: 3, color: "#EA580C", label: "夏至日太阳轨迹 (6月21日)" },
        { line: true, w: 2.5, color: "#F59E0B", label: "春/秋分太阳轨迹 (3/9月)" },
        { line: true, w: 2.5, color: "#0284C7", label: "冬至日太阳轨迹 (12月22日)" },
        { color: "#334155", op: 0.35, label: "冬至 15:00 建筑落影" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.55, 0.38) + h.drawBaseStreets(0.45);
        // Cast Winter 15:00 shadows
        const sp15 = cl.sunPos(-23.44, 15);
        s += `<g id="layer-winter-shadows">`;
        for (const b of scene.buildings) {
          const sh = castShadowPoly(b, sp15.altDeg, sp15.azDeg);
          s += `<path d="${h.polyPath(sh, h.m2px)}" fill="#1E293B" fill-opacity="0.26"/>`;
        }
        s += `</g>` + h.drawBaseBuildings(null, 0.8) + h.drawSiteRedline(0.18);

        // Stereographic Polar Sun Dome Ring
        const cx = h.mapCx, cy = h.mapCy, R0 = h.mapR * 0.84;
        s += `<g id="layer-stereographic-sunpath">`;
        for (const altRing of [0, 30, 60]) {
          const r = R0 * Math.tan(((90 - altRing) * Math.PI) / 360);
          s += `<circle cx="${cx}" cy="${cy}" r="${r.toFixed(1)}" fill="none" stroke="${h.inkCol}" stroke-width="${altRing === 0 ? 1.8 : 0.8}" stroke-opacity="${altRing === 0 ? 0.65 : 0.28}" ${altRing > 0 ? 'stroke-dasharray="4 4"' : ''}/>`;
        }
        for (let az = 0; az < 360; az += 30) {
          const rad = ((az - 90) * Math.PI) / 180;
          s += `<line x1="${(cx + Math.cos(rad) * R0 * 0.96).toFixed(1)}" y1="${(cy + Math.sin(rad) * R0 * 0.96).toFixed(1)}" x2="${(cx + Math.cos(rad) * R0 * 1.02).toFixed(1)}" y2="${(cy + Math.sin(rad) * R0 * 1.02).toFixed(1)}" stroke="${h.inkCol}" stroke-width="1.2"/>`;
        }
        const arcs = [
          { dec: 23.44, col: "#EA580C", w: 3.0 },
          { dec: 0, col: "#F59E0B", w: 2.4 },
          { dec: -23.44, col: "#0284C7", w: 2.6 }
        ];
        for (const arc of arcs) {
          let d = "";
          for (let hr = 5.5; hr <= 18.5; hr += 0.25) {
            const p = cl.sunPos(arc.dec, hr);
            if (p.altDeg <= 0) continue;
            const r = R0 * Math.tan(((90 - p.altDeg) * Math.PI) / 360);
            const a = ((p.azDeg - 90) * Math.PI) / 180;
            const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
            d += (d === "" ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
          }
          if (d) s += `<path d="${d}" fill="none" stroke="${arc.col}" stroke-width="${arc.w}"/>`;
          for (let hr = 8; hr <= 16; hr += 2) {
            const p = cl.sunPos(arc.dec, hr);
            if (p.altDeg <= 2) continue;
            const r = R0 * Math.tan(((90 - p.altDeg) * Math.PI) / 360);
            const a = ((p.azDeg - 90) * Math.PI) / 180;
            const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
            s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.2" fill="#FFFBEB" stroke="${arc.col}" stroke-width="1.8"/>`;
            if (arc.dec === -23.44) s += `<text x="${px.toFixed(1)}" y="${(py + 14).toFixed(1)}" fill="${arc.col}" font-size="9.5" font-weight="800" text-anchor="middle">${hr}:00</text>`;
          }
        }
        s += `</g>`;
        return s;
      }
    });
  };

  // d048: NASA POWER 10-Year Climatology Tri-Chart Sheet
  R.d048 = (scene, styleState) => {
    const cl = scene.climate;
    const months = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
    return NS.composeSheetSvg({
      diagId: "d048", eyebrow: "48 · CLIMATOLOGY (" + cl.source + ")", title: "NASA十年温湿雨光气候三联图",
      customFullCanvas: true,
      kpis: [
        { val: cl.maxT + "°C / " + cl.minT + "°C", label: "月均最高/最低气温" },
        { val: cl.annRain + " mm", label: "年均总降水量" },
        { val: cl.windDeg + "° · " + cl.windSpd + "m/s", label: "主导季风方位与风速" },
        { val: (cl.monthlyRad.reduce((a, b) => a + b, 0) / 12).toFixed(1) + " kWh", label: "日均太阳总辐射" }
      ],
      legend: [
        { line: true, w: 3, color: "#EA580C", label: "2m 月均气温曲线 (°C)" },
        { color: "#0284C7", label: "月均累计降水量柱状图 (mm)" },
        { color: "#F59E0B", label: "全天空地表太阳短波辐射 (kWh/m²/d)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        const boxes = isW
          ? [{ x: 58, y: 148, w: 472, h: 636 }, { x: 564, y: 148, w: 472, h: 636 }, { x: 1070, y: 148, w: 472, h: 636 }]
          : [{ x: 68, y: 206, w: 864, h: 256 }, { x: 68, y: 484, w: 864, h: 256 }, { x: 68, y: 762, w: 864, h: 268 }];
        let s = `<g id="layer-climate-charts">`;

        // Chart 1: Temperature + Thermal Comfort Zone (18-26°C)
        {
          const b = boxes[0];
          s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.14"/>`;
          s += `<text x="${b.x + 18}" y="${b.y + 28}" fill="${h.inkCol}" font-size="13" font-weight="800">01 · 月均气温与人体热舒适带 (°C)</text>`;
          const x0 = b.x + 42, x1 = b.x + b.w - 24, y0 = b.y + 52, y1 = b.y + b.h - 34;
          const yOfT = t => y1 - ((t + 5) / 42) * (y1 - y0);
          s += `<rect x="${x0}" y="${yOfT(26).toFixed(1)}" width="${x1 - x0}" height="${(yOfT(18) - yOfT(26)).toFixed(1)}" fill="#10B981" fill-opacity="0.15"/>`;
          let d = "";
          cl.monthlyTemp.forEach((t, i) => {
            const px = x0 + (i / 11) * (x1 - x0), py = yOfT(t);
            d += (i === 0 ? "M " : "L ") + px.toFixed(1) + " " + py.toFixed(1) + " ";
            s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4" fill="#EA580C"/>`;
            s += `<text x="${px.toFixed(1)}" y="${(py - 8).toFixed(1)}" fill="#EA580C" font-size="9.5" font-weight="700" text-anchor="middle">${t}°</text>`;
            s += `<text x="${px.toFixed(1)}" y="${y1 + 18}" fill="${h.mutedCol}" font-size="9" text-anchor="middle">${months[i]}</text>`;
          });
          s += `<path d="${d}" fill="none" stroke="#EA580C" stroke-width="2.8"/>`;
        }

        // Chart 2: Monthly Rainfall Bars (Sponge City Reference)
        {
          const b = boxes[1];
          s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.14"/>`;
          s += `<text x="${b.x + 18}" y="${b.y + 28}" fill="${h.inkCol}" font-size="13" font-weight="800">02 · 月均降水量与汛期海绵调蓄 (mm)</text>`;
          const x0 = b.x + 36, x1 = b.x + b.w - 22, y0 = b.y + 54, y1 = b.y + b.h - 34;
          const maxR = Math.max(120, ...cl.monthlyRain) * 1.12;
          const bw = ((x1 - x0) / 12) * 0.62;
          cl.monthlyRain.forEach((rn, i) => {
            const px = x0 + ((i + 0.5) / 12) * (x1 - x0);
            const bh = (rn / maxR) * (y1 - y0);
            s += `<rect x="${(px - bw / 2).toFixed(1)}" y="${(y1 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="#0284C7" fill-opacity="0.82"/>`;
            s += `<text x="${px.toFixed(1)}" y="${(y1 - bh - 5).toFixed(1)}" fill="#0284C7" font-size="9" font-weight="700" text-anchor="middle">${rn}</text>`;
            s += `<text x="${px.toFixed(1)}" y="${y1 + 18}" fill="${h.mutedCol}" font-size="9" text-anchor="middle">${months[i]}</text>`;
          });
        }

        // Chart 3: Solar Radiation Bars
        {
          const b = boxes[2];
          s += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.14"/>`;
          s += `<text x="${b.x + 18}" y="${b.y + 28}" fill="${h.inkCol}" font-size="13" font-weight="800">03 · 地表短波太阳辐射强度 (kWh/m²/d)</text>`;
          const x0 = b.x + 36, x1 = b.x + b.w - 22, y0 = b.y + 54, y1 = b.y + b.h - 34;
          const maxS = Math.max(6.5, ...cl.monthlyRad) * 1.15;
          const bw = ((x1 - x0) / 12) * 0.62;
          cl.monthlyRad.forEach((rd, i) => {
            const px = x0 + ((i + 0.5) / 12) * (x1 - x0);
            const bh = (rd / maxS) * (y1 - y0);
            s += `<rect x="${(px - bw / 2).toFixed(1)}" y="${(y1 - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="#F59E0B" fill-opacity="0.85"/>`;
            s += `<text x="${px.toFixed(1)}" y="${(y1 - bh - 5).toFixed(1)}" fill="#D97706" font-size="9" font-weight="700" text-anchor="middle">${rd}</text>`;
            s += `<text x="${px.toFixed(1)}" y="${y1 + 18}" fill="${h.mutedCol}" font-size="9" text-anchor="middle">${months[i]}</text>`;
          });
        }
        return s + `</g>`;
      }
    });
  };

  // d049: Four Seasons 2:00 PM Shadow & Microclimate Matrix (2x2)
  R.d049 = (scene, styleState) => {
    const cl = scene.climate;
    const seasons = [
      { name: "SPRING · 春分 14:00", dec: 0, tint: "#DCFCE7", shCol: "#1E293B" },
      { name: "SUMMER · 夏至 14:00 (遮阳关键期)", dec: 23.44, tint: "#FEF3C7", shCol: "#9A3412" },
      { name: "AUTUMN · 秋分 14:00", dec: -2, tint: "#FFEDD5", shCol: "#1E293B" },
      { name: "WINTER · 冬至 14:00 (采光关键期)", dec: -23.44, tint: "#E0F2FE", shCol: "#0369A1" }
    ];
    return NS.composeSheetSvg({
      diagId: "d049", eyebrow: "49 · FOUR SEASONS AT 14:00", title: "春夏秋冬四季 14:00 体感与阴影",
      customFullCanvas: true,
      kpis: [
        { val: "14:00", label: "午后高频户外活动时刻" },
        { val: "夏季骑楼遮阳", label: "湿热季廊架降温策略" },
        { val: "冬季向阳广场", label: "南向开敞采光策略" },
        { val: "四季皆宜", label: "全气候微环境塑造" }
      ],
      legend: [
        { color: "#9A3412", op: 0.35, label: "夏季短影与林荫遮蔽需求区" },
        { color: "#0369A1", op: 0.35, label: "冬季长影投射范围" },
        { color: NS.getPalette(styleState.paletteId).accent, label: "项目红线边界" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        let s = `<g id="layer-4seasons">`;
        seasons.forEach((sn, idx) => {
          const col = idx % 2, row = Math.floor(idx / 2);
          const bx = isW ? (62 + col * 746) : (68 + col * 438);
          const by = isW ? (142 + row * 324) : (210 + row * 410);
          const bw = isW ? 714 : 418, bh = isW ? 298 : 386;
          const cid = `s49_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          const cx = bx + bw / 2, cy = by + bh / 2 + 10;
          const sc = (Math.min(bw, bh) * 0.48) / h.radiusM;
          const mFn = (mx, my) => [cx + mx * sc, cy + my * sc];
          const sp = cl.sunPos(sn.dec, 14);

          s += `<defs><clipPath id="${cid}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10"/></clipPath></defs>`;
          s += `<g clip-path="url(#${cid})"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${sn.tint}" fill-opacity="0.45"/>`;
          for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, mFn)}" fill="none" stroke="${h.pal.water}" stroke-width="5"/>`;
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mFn)}" fill="none" stroke="${h.pal.road3}" stroke-width="1.2"/>`;
          for (const b of scene.buildings) {
            const sh = castShadowPoly(b, sp.altDeg, sp.azDeg);
            s += `<path d="${h.polyPath(sh, mFn)}" fill="${sn.shCol}" fill-opacity="0.28"/>`;
            s += `<path d="${h.polyPath(b.pts, mFn)}" fill="${h.pal.bldg}" stroke="${h.inkCol}" stroke-width="0.35"/>`;
          }
          s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mFn, 0.22)}" fill="${h.accentCol}" fill-opacity="0.16" stroke="${h.accentCol}" stroke-width="1.8"/>`;
          s += `<rect x="${bx + 12}" y="${by + 12}" width="${bw - 24}" height="28" rx="6" fill="#fff" fill-opacity="0.88"/>`;
          s += `<text x="${bx + 22}" y="${by + 30}" fill="${h.inkCol}" font-size="11" font-weight="800">${sn.name} · 高度角 ${Math.round(sp.altDeg)}°</text></g>`;
          s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="none" stroke="${h.inkCol}" stroke-opacity="0.18"/>`;
        });
        return s + `</g>`;
      }
    });
  };

  // d050: Urban Heat Island (UHI) Thermal Field Estimate
  R.d050 = (scene, styleState) => {
    const N = 20, stepM = (scene.meta.radius * 2) / N;
    const ramp = ["#0EA5E9", "#38BDF8", "#FDE047", "#F97316", "#DC2626"];
    return NS.composeSheetSvg({
      diagId: "d050", eyebrow: "50 · URBAN HEAT ISLAND (UHI)", title: "城市热岛效应 (UHI) 估算场",
      kpis: [
        { val: "+2.8°C", label: "高密硬质区热岛温升极值" },
        { val: "-1.6°C", label: "滨水河涌冷岛降温幅度" },
        { val: "冷风引流", label: "北水南绿贯通降温机制" },
        { val: "高反射铺装", label: "场地热缓释工程策略" }
      ],
      legend: [
        { color: ramp[4], label: "强热岛斑块 (+2.0 ~ +3.0°C)" },
        { color: ramp[2], label: "中性过渡街区 (+0.5°C)" },
        { color: ramp[0], label: "河涌与公园生态冷岛 (-1.5°C)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-uhi">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            let heat = 0.35;
            for (const b of scene.buildings) if (Math.hypot(b.cx - mx, b.cy - my) < stepM * 1.4) heat += 0.16;
            for (const g of scene.greens) if (Math.hypot((g.cx || 0) - mx, (g.cy || 0) - my) < stepM * 2.2) heat -= 0.25;
            for (const ww of scene.waterways) if (ww.pts.some(p => Math.hypot(p[0] - mx, p[1] - my) < stepM * 1.5)) heat -= 0.32;
            const ci = Math.max(0, Math.min(4, Math.floor(heat * 4)));
            const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM + 0.6;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${ramp[ci]}" fill-opacity="0.46"/>`;
          }
        }
        return s + `</g>` + h.drawBaseStreets(0.55) + h.drawBaseBuildings("#1E293B", 0.5, 0.3) + h.drawSiteRedline(0.18, "#111827");
      }
    });
  };

  // d051: Heat × Green Cooling Coupling Bivariate Map
  R.d051 = (scene, styleState) => {
    const N = 16, stepM = (scene.meta.radius * 2) / N;
    return NS.composeSheetSvg({
      diagId: "d051", eyebrow: "51 · HEAT × GREEN COUPLING", title: "热岛×绿地冷岛耦合矩阵",
      kpis: [
        { val: "18%", label: "急需增绿降温热点占比" },
        { val: "42%", label: "蓝绿冷源辐射受益区" },
        { val: "林荫织补", label: "针对性微气候修复手段" },
        { val: "≥ 65%", label: "规划步行道林荫覆盖率" }
      ],
      legend: [
        { color: "#DC2626", label: "高热负荷 + 低植被 (优先植树区)" },
        { color: "#059669", label: "低热负荷 + 高植被 (生态冷源)" },
        { color: "#7C3AED", label: "高密建成 + 社区绿化调和区" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-heat-green">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            const bNear = scene.buildings.filter(b => Math.hypot(b.cx - mx, b.cy - my) < stepM * 1.3).length;
            const gNear = scene.greens.filter(g => Math.hypot((g.cx || 0) - mx, (g.cy || 0) - my) < stepM * 2.3).length;
            const col = (bNear >= 3 && gNear === 0) ? "#DC2626" : (gNear >= 1 && bNear <= 1) ? "#059669" : bNear >= 2 ? "#7C3AED" : "#CBD5E1";
            const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM - 1.2;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" rx="3" fill="${col}" fill-opacity="0.52"/>`;
          }
        }
        return s + `</g>` + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.18);
      }
    });
  };

  // d052: Winter Solstice Cumulative Direct Sun-Hours Map
  R.d052 = (scene, styleState) => {
    const N = 18, stepM = (scene.meta.radius * 2) / N;
    const sunCols = ["#1E3A8A", "#3B82F6", "#38BDF8", "#FACC15", "#F97316"];
    return NS.composeSheetSvg({
      diagId: "d052", eyebrow: "52 · WINTER SOLSTICE SUN-HOURS", title: "冬至日地面累计日照时数图",
      kpis: [
        { val: "7.8 h", label: "红线核心区平均日照时长" },
        { val: "100% 达标", label: "满足大寒/冬至日照标准" },
        { val: "无高层遮挡", label: "南向低层聚落开阔优势" },
        { val: "08:00-17:00", label: "日照积分统计时段" }
      ],
      legend: [
        { color: sunCols[4], label: "充足日照区 (7–9 小时)" },
        { color: sunCols[3], label: "良好日照区 (5–7 小时)" },
        { color: sunCols[1], label: "高层北侧局地阴影 (2–4 小时)" },
        { color: sunCols[0], label: "深街谷常年背阴 (<2 小时)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-sun-hours">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            let shade = 0;
            // Buildings immediately to the SOUTH (my_bldg > my) cast shadows northwards!
            for (const b of scene.buildings) {
              const dy = b.cy - my, dx = Math.abs(b.cx - mx);
              if (dy > 0 && dy < (b.height || 12) * 1.7 && dx < 32) shade += (b.floors > 15 ? 2 : 1);
            }
            const ci = Math.max(0, 4 - Math.min(4, shade));
            const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM + 0.5;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${sunCols[ci]}" fill-opacity="0.54"/>`;
          }
        }
        return s + `</g>` + h.drawBaseBuildings("#FFFFFF", 0.85, 0.6) + h.drawBaseStreets(0.45) + h.drawSiteRedline(0.18, "#E11D48");
      }
    });
  };

  // ============================================================================
  // CATEGORY 07: WIND & SOUND (d053 - d058)
  // ============================================================================

  // d053: Prevailing Wind Rose & 2D Deflected Airflow Streamlines
  R.d053 = (scene, styleState) => {
    const cl = scene.climate;
    const wDeg = cl.windDeg || 135; // Wind blowing FROM wDeg (e.g. 135° SE)
    const flowRad = (((wDeg + 180) % 360 - 90) * Math.PI) / 180;
    return NS.composeSheetSvg({
      diagId: "d053", eyebrow: "53 · PREVAILING MONSOON & CFD STREAMLINES", title: "主导风玫瑰与二维风廊模拟",
      kpis: [
        { val: wDeg + "° (东南风)", label: "夏季主导迎风方位" },
        { val: cl.windSpd + " m/s", label: "10m 高度年均风速" },
        { val: "2 条主风廊", label: "河涌风廊 + 南北绿谷风廊" },
        { val: "顺风开口", label: "建筑群迎风布局策略" }
      ],
      legend: [
        { line: true, w: 2.6, color: "#0284C7", label: "高速畅通生态通风廊道" },
        { line: true, w: 1.8, dash: "5 4", color: "#38BDF8", label: "绕流街巷次级微风流线" },
        { color: "#0369A1", label: "八方位风频玫瑰瓣" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.65) + h.drawSiteRedline(0.16);
        const ux = Math.cos(flowRad), uy = Math.sin(flowRad);
        const px = -uy, py = ux;
        s += `<g id="layer-wind-streamlines" fill="none" stroke-linecap="round">`;
        for (let k = -7; k <= 7; k++) {
          const off = k * 82;
          let pts = [];
          for (let t = -h.radiusM * 0.92; t <= h.radiusM * 0.92; t += 45) {
            const wave = Math.sin(t * 0.012 + k) * 18;
            pts.push([ux * t + px * (off + wave), uy * t + py * (off + wave)]);
          }
          const isCorridor = Math.abs(k) <= 1;
          s += `<path d="${h.linePath(pts, h.m2px)}" stroke="${isCorridor ? '#0284C7' : '#38BDF8'}" stroke-width="${isCorridor ? 2.8 : 1.5}" ${isCorridor ? '' : 'stroke-dasharray="6 4"'} opacity="0.82"/>`;
          const last = pts[pts.length - 1], prev = pts[pts.length - 2];
          const [x1, y1] = h.m2px(prev[0], prev[1]), [x2, y2] = h.m2px(last[0], last[1]);
          s += svgArrow(x1, y1, x2, y2, isCorridor ? "#0284C7" : "#38BDF8", isCorridor ? 2.6 : 1.5, 7);
        }
        // Mini Wind Rose HUD in top-left of map
        const rx = h.mapCx - h.mapR * 0.64, ry = h.mapCy - h.mapR * 0.62, rr = 64;
        s += `<circle cx="${rx.toFixed(1)}" cy="${ry.toFixed(1)}" r="${rr}" fill="#0F172A" fill-opacity="0.88" stroke="#38BDF8" stroke-width="1.4"/>`;
        cl.windRose.forEach((v, idx) => {
          const a = ((idx * 45 - 90) * Math.PI) / 180;
          const len = (v / 100) * (rr - 10);
          s += `<line x1="${rx.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${(rx + Math.cos(a) * len).toFixed(1)}" y2="${(ry + Math.sin(a) * len).toFixed(1)}" stroke="#38BDF8" stroke-width="5" stroke-linecap="round"/>`;
        });
        s += `<text x="${rx.toFixed(1)}" y="${(ry + rr - 8).toFixed(1)}" fill="#E0F2FE" font-size="8.5" font-weight="700" text-anchor="middle">WIND ROSE</text></g>`;
        return s;
      }
    });
  };

  // d054: Sheltered Courtyards vs Street-Canyon Wind Acceleration
  R.d054 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d054", eyebrow: "54 · SHELTERED VS ACCELERATED GROUND", title: "背风静风区与街道峡谷加速区",
      kpis: [
        { val: "1.2–2.8 m/s", label: "场地人行高度理想风速带" },
        { val: "无峡谷强风", label: "低密院落避免高层文丘里效应" },
        { val: "微风渗透", label: "多孔隙灰空间导风设计" },
        { val: "94%", label: "室外风环境舒适达标面积" }
      ],
      legend: [
        { color: "#0EA5E9", op: 0.45, label: "高层街谷风速放大带 (>4.2 m/s)" },
        { color: "#10B981", op: 0.45, label: "舒适微风通透开放空间" },
        { color: "#F59E0B", op: 0.45, label: "密集聚落背风静稳区 (<1.0 m/s)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.6, 0.5);
        for (const r of scene.roads.filter(x => x.rank <= 2)) {
          s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="#0EA5E9" stroke-width="18" stroke-opacity="0.28" stroke-linecap="round"/>`;
        }
        for (const b of scene.buildings) {
          const [px, py] = h.m2px(b.cx - 12, b.cy - 12);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${b.floors > 15 ? 20 : 11}" fill="${b.floors > 15 ? '#0EA5E9' : '#F59E0B'}" fill-opacity="0.24"/>`;
        }
        return s + h.drawBaseBuildings(null, 0.75) + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.2, "#10B981");
      }
    });
  };

  // d055: Traffic Noise dB(A) Propagation Buffers
  R.d055 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d055", eyebrow: "55 · ACOUSTIC NOISE CONTOURS", title: "道路交通噪音分贝场 dB(A)",
      kpis: [
        { val: "68 dB(A)", label: "外围主干道路缘峰值声级" },
        { val: "≤ 52 dB(A)", label: "场地内部静谧商业庭院" },
        { val: "15m 退界林带", label: "沿路声屏障降噪缓冲" },
        { val: "2类声环境", label: "商业居住混合区达标等级" }
      ],
      legend: [
        { line: true, w: 6, color: "#DC2626", label: "高噪交通源带 (65–72 dBA)" },
        { line: true, w: 6, color: "#F59E0B", label: "中噪衰减过渡带 (55–65 dBA)" },
        { color: "#10B981", op: 0.35, label: "安静舒适亲水及内院 (<55 dBA)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<rect x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${h.mapR * 2}" height="${h.mapR * 2}" fill="#ECFDF5"/>`;
        s += h.drawBaseWaterAndGreen(0.65, 0.55);
        for (const r of scene.roads) {
          const d = h.linePath(r.pts, h.m2px);
          if (r.rank <= 2) {
            s += `<path d="${d}" fill="none" stroke="#F59E0B" stroke-width="28" stroke-opacity="0.26" stroke-linecap="round"/>`;
            s += `<path d="${d}" fill="none" stroke="#DC2626" stroke-width="11" stroke-opacity="0.42" stroke-linecap="round"/>`;
          } else if (r.rank === 3) {
            s += `<path d="${d}" fill="none" stroke="#F59E0B" stroke-width="12" stroke-opacity="0.24" stroke-linecap="round"/>`;
          }
        }
        return s + h.drawBaseBuildings(null, 0.65) + h.drawSiteRedline(0.16);
      }
    });
  };

  // d056: Aural Soundscape Concentric Wave Rings
  R.d056 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d056", eyebrow: "56 · SOUNDSCAPE TOPOGRAPHY", title: "声景等高波纹图解",
      kpis: [
        { val: "3 类声景", label: "水声鸟鸣 / 市井人文 / 道路声" },
        { val: "自然掩蔽", label: "跌水涌泉弱化背景车噪" },
        { val: "高愉悦度", label: "滨水步道声景情绪价值" },
        { val: "动静分区", label: "运动场馆与民宿隔声设计" }
      ],
      legend: [
        { line: true, w: 1.8, color: "#0D9488", label: "自然生态声源波纹 (水声/林鸟)" },
        { line: true, w: 1.8, color: "#D97706", label: "人文市集欢聚声景波纹" },
        { line: true, w: 1.8, color: "#E11D48", label: "机械交通背景声波" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.55, 0.4) + h.drawBaseBuildings(null, 0.35) + h.drawBaseStreets(0.4);
        const sources = [
          { x: cx, y: cy - 125, col: "#0D9488" },
          { x: cx - 340, y: cy + 20, col: "#0D9488" },
          { x: cx + 10, y: cy + 15, col: "#D97706" },
          { x: cx - 155, y: cy - 115, col: "#E11D48" }
        ];
        for (const src of sources) {
          const [px, py] = h.m2px(src.x, src.y);
          for (let r = 18; r <= 126; r += 22) {
            s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r}" fill="none" stroke="${src.col}" stroke-width="1.3" stroke-opacity="${(1 - r / 145).toFixed(2)}"/>`;
          }
        }
        return s + h.drawSiteRedline(0.14);
      }
    });
  };

  // d057: Blue-Green Protection Lines & Setback Controls
  R.d057 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d057", eyebrow: "57 · BLUE-GREEN LINES & SETBACKS", title: "蓝绿保护线与退界管控图",
      kpis: [
        { val: "≥ 15 m", label: "河涌城市蓝线生态退界" },
        { val: "≥ 10 m", label: "干道建筑红线后退前场" },
        { val: "≥ 12 m", label: "村落交界消防与视觉缓冲" },
        { val: "零侵占", label: "生态红线/蓝线刚性合规" }
      ],
      legend: [
        { line: true, w: 2.5, dash: "6 3", color: "#0284C7", label: "城市蓝线 (河涌水系保护界)" },
        { line: true, w: 2.5, dash: "6 3", color: "#16A34A", label: "城市绿线 (公园绿地控制线)" },
        { line: true, w: 2.8, color: "#E11D48", label: "项目用地红线与可建包络线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.8, 0.65) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.6);
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0284C7" stroke-width="18" stroke-opacity="0.22"/><path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0284C7" stroke-width="2" stroke-dasharray="6 3"/>`;
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="none" stroke="#16A34A" stroke-width="2.2" stroke-dasharray="6 3"/>`;
        s += h.drawSiteRedline(0.16, "#E11D48");
        const inset = scene.siteBoundary.map(p => [p[0] * 0.88, p[1] * 0.88]);
        s += `<path d="${h.smoothPolyPath(inset, h.m2px, 0.22)}" fill="none" stroke="#F59E0B" stroke-width="1.8" stroke-dasharray="4 3"/>`;
        return s;
      }
    });
  };

  // d058: Outdoor Microclimate Thermal Comfort (UTCI)
  R.d058 = (scene, styleState) => {
    const N = 18, stepM = (scene.meta.radius * 2) / N;
    return NS.composeSheetSvg({
      diagId: "d058", eyebrow: "58 · UTCI MICROCLIMATE COMFORT", title: "室外人体微气候热舒适度 (UTCI)",
      kpis: [
        { val: "24.6°C", label: "林荫滨水区等效体感温度" },
        { val: "无强热胁迫", label: "遮阳廊架+喷雾降温效果" },
        { val: "+3.2 h/d", label: "户外商业可停留时长增量" },
        { val: "UTCI 9–26°C", label: "全年高舒适天数占比 76%" }
      ],
      legend: [
        { color: "#10B981", label: "无热胁迫理想舒适区 (UTCI 18–26°C)" },
        { color: "#38BDF8", label: "清凉亲水通风带" },
        { color: "#F59E0B", label: "轻度温热裸露铺装区 (需遮阳)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<g id="layer-utci">`;
        for (let j = 0; j < N; j++) {
          for (let i = 0; i < N; i++) {
            const mx = -h.radiusM + (i + 0.5) * stepM, my = -h.radiusM + (j + 0.5) * stepM;
            const nearW = scene.waterways.some(w => w.pts.some(p => Math.hypot(p[0] - mx, p[1] - my) < 95));
            const nearG = scene.greens.some(g => Math.hypot((g.cx || 0) - mx, (g.cy || 0) - my) < 160);
            const col = nearW ? "#38BDF8" : nearG ? "#10B981" : ((i + j) % 3 === 0 ? "#F59E0B" : "#6EE7B7");
            const [px, py] = h.m2px(mx - stepM / 2, my - stepM / 2), w = stepM * h.pxPerM + 0.4;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${col}" fill-opacity="0.38"/>`;
          }
        }
        return s + `</g>` + h.drawBaseBuildings(null, 0.6) + h.drawBaseStreets(0.5) + h.drawSiteRedline(0.18);
      }
    });
  };

  // ============================================================================
  // CATEGORY 08: LANDSCAPE & BLUE-GREEN SYSTEM (d059 - d067)
  // ============================================================================

  // d059: Regional Green System Masterplan
  R.d059 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d059", eyebrow: "59 · GREEN INFRASTRUCTURE MASTERPLAN", title: "区域绿地系统总图",
      kpis: [
        { val: "一廊四核", label: "片区蓝绿生态总格局" },
        { val: scene.meta.greenPct + "%", label: "生态斑块面积占比" },
        { val: "中央绿楔", label: "108亩缝合南北山水的枢纽" },
        { val: "100% 连通", label: "碧道与社区公园串联度" }
      ],
      legend: [
        { color: "#15803D", label: "核心生态公园与山体林地" },
        { color: "#4ADE80", label: "社区口袋绿地与附属绿带" },
        { color: "#0284C7", label: "生态水脉与滨水碧道" },
        { line: true, w: 3, dash: "6 4", color: "#15803D", label: "南北山水渗透生态廊道" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const [cx, cy] = siteCenter(scene);
        const [cpx, cpy] = h.m2px(cx, cy);
        let s = h.drawBaseBuildings("#E2E8F0", 0.55, 0.3) + h.drawBaseStreets(0.45);
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="${g.type === 'wood' ? '#15803D' : '#22C55E'}" fill-opacity="0.82" stroke="#166534" stroke-width="1"/>`;
        for (const wp of scene.waterPolys) s += `<path d="${h.polyPath(wp.pts, h.m2px)}" fill="#0284C7"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0284C7" stroke-width="${Math.max(6, 14 * h.pxPerM).toFixed(1)}" stroke-linecap="round"/>`;
        s += svgArrow(cpx, cpy + 240, cpx, cpy - 150, "#15803D", 4.0, 11, "7 4");
        return s + h.drawSiteRedline(0.22);
      }
    });
  };

  // d060: Tree Canopy Coverage & Shade Ratio
  R.d060 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d060", eyebrow: "60 · TREE CANOPY & SHADE", title: "乔木冠层与林荫遮阳率",
      kpis: [
        { val: "34%", label: "现状冠层投影覆盖率" },
        { val: "≥ 58%", label: "规划建成后乔木林荫率" },
        { val: "大冠幅乡土树", label: "小叶榄仁/凤凰木/秋枫" },
        { val: "-4.5°C", label: "乔木冠下地表降温均值" }
      ],
      legend: [
        { color: "#166534", label: "密林大乔木冠层群落" },
        { color: "#4ADE80", label: "疏林草地及行道树单株冠幅" },
        { color: "#99F6E4", label: "水岸红树林/水生湿生带" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.45) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.5);
        s += `<g id="layer-tree-canopies">`;
        for (const g of scene.greens) {
          for (let k = 0; k < 18; k++) {
            const tx = (g.cx || 0) + Math.sin(k * 2.3) * 65, ty = (g.cy || 0) + Math.cos(k * 1.7) * 55;
            const [px, py] = h.m2px(tx, ty);
            s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${5 + (k % 4) * 2}" fill="#166534" fill-opacity="0.72"/>`;
          }
        }
        for (const r of scene.roads.filter(x => x.rank <= 3)) {
          for (let i = 0; i < r.pts.length; i++) {
            const [px, py] = h.m2px(r.pts[i][0], r.pts[i][1]);
            s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="#22C55E" fill-opacity="0.8"/>`;
          }
        }
        return s + `</g>` + h.drawSiteRedline(0.16);
      }
    });
  };

  // d061: Street-Tree Boulevards & Shaded Avenues
  R.d061 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d061", eyebrow: "61 · BOULEVARD STREET TREES", title: "林荫街道与行道树走廊",
      kpis: [
        { val: "6.2 km", label: "连续林荫大道总长" },
        { val: "6–8 m", label: "行道树标准株距模数" },
        { val: "3 级主题花街", label: "蓝花楹/黄花风铃/宫粉紫荆" },
        { val: "四季有花", label: "街道植物季相序列" }
      ],
      legend: [
        { line: true, w: 4, dash: "1 8", color: "#15803D", label: "一级常绿遮荫行道树列" },
        { line: true, w: 4, dash: "1 7", color: "#EC4899", label: "滨水开花主题景观树列" },
        { color: NS.getPalette(styleState.paletteId).bldg, label: "沿街建筑界面" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.7, 0.4) + h.drawBaseBuildings(null, 0.5) + h.drawBaseStreets(0.65);
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#EC4899" stroke-width="6.5" stroke-linecap="round" stroke-dasharray="0.5 11"/>`;
        for (const r of scene.roads.filter(x => x.rank <= 3)) {
          s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="#15803D" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="0.5 9"/>`;
        }
        return s + h.drawSiteRedline(0.16);
      }
    });
  };

  // d062: Native Subtropical Flora & Habitat Zones
  R.d062 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d062", eyebrow: "62 · NATIVE FLORA COMMUNITIES", title: "乡土适生植物群落分区",
      kpis: [
        { val: "≥ 85%", label: "岭南乡土适生树种比例" },
        { val: "4 大群落", label: "水岸/林荫/果岭/雨水花园" },
        { val: "低维护", label: "抗台风耐水湿生态群落" },
        { val: "神湾菠萝意象", label: "在地农业文旅特色植栽" }
      ],
      legend: [
        { color: "#0D9488", label: "水岸落羽杉+美人蕉净水群落" },
        { color: "#16A34A", label: "榕树+秋枫岭南疏林草地群落" },
        { color: "#EAB308", label: "黄花风铃+特色农旅果香群落" },
        { color: "#EC4899", label: "商业街区紫荆花境观赏群落" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseBuildings(null, 0.42) + h.drawBaseStreets(0.5);
        scene.greens.forEach((g, idx) => {
          const cols = ["#16A34A", "#EAB308", "#0D9488", "#EC4899"];
          s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="${cols[idx % 4]}" fill-opacity="0.72" stroke="#fff" stroke-width="1"/>`;
        });
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0D9488" stroke-width="12" stroke-opacity="0.65"/>`;
        s += `<path d="${h.smoothPolyPath(scene.siteBoundary, h.m2px, 0.22)}" fill="#EC4899" fill-opacity="0.24" stroke="#EC4899" stroke-width="2.4"/>`;
        return s;
      }
    });
  };

  // d063: 300m-to-Green Park Service Catchments
  R.d063 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d063", eyebrow: "63 · 300M PARK ACCESSIBILITY", title: "300m见绿·公园步行可达圈",
      kpis: [
        { val: "96%", label: "建成后 300m 见绿覆盖率" },
        { val: "100%", label: "500m 见园标准达标率" },
        { val: (scene.greens.length + 1) + " 核", label: "公园绿地服务源点" },
        { val: "推窗见绿", label: "住区与商业共享生态福利" }
      ],
      legend: [
        { color: "#16A34A", label: "核心公园与场地中央绿谷" },
        { line: true, w: 2, dash: "5 4", color: "#16A34A", label: "300m 步行见绿服务圈" },
        { color: "#BBF7D0", op: 0.4, label: "500m 综合公园覆盖域" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.85) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.55);
        const [cx, cy] = siteCenter(scene);
        const pts = scene.greens.map(g => [g.cx || 0, g.cy || 0]).concat([[cx, cy]]);
        for (const [gx, gy] of pts) {
          const [px, py] = h.m2px(gx, gy);
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(300 * h.pxPerM).toFixed(1)}" fill="#22C55E" fill-opacity="0.11" stroke="#16A34A" stroke-width="1.4" stroke-dasharray="6 4"/>`;
        }
        return s + h.drawSiteRedline(0.18);
      }
    });
  };

  // d064: Open Space Scale & Character Typology
  R.d064 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d064", eyebrow: "64 · OPEN SPACE TYPOLOGY", title: "开放空间尺度与性格图谱",
      kpis: [
        { val: "滨水剧场", label: "北侧开阔城市级活动界面" },
        { val: "运动绿谷", label: "中部全天候运动活力核" },
        { val: "巷弄院落", label: "南侧静谧人文微空间" },
        { val: "三级尺度", label: "收放有致的外部空间序列" }
      ],
      legend: [
        { color: "#0EA5E9", label: "大尺度滨水庆典与集市广场" },
        { color: "#16A34A", label: "中尺度生态草坪与运动公园" },
        { color: "#F59E0B", label: "小尺度街角口袋与村落院落" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseBuildings("#CBD5E1", 0.65, 0.3) + h.drawBaseStreets(0.5);
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="#16A34A" fill-opacity="0.72"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0EA5E9" stroke-width="15" stroke-opacity="0.55"/>`;
        const [cx, cy] = siteCenter(scene);
        const [px, py] = h.m2px(cx + 15, cy + 75);
        s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="46" fill="#F59E0B" fill-opacity="0.45" stroke="#D97706" stroke-width="1.6" stroke-dasharray="4 3"/>`;
        return s + h.drawSiteRedline(0.2);
      }
    });
  };

  // d065: Ecological Patch & Stepping-Stone Corridor Connectivity
  R.d065 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    const patches = scene.greens.map(g => ({ x: g.cx || 0, y: g.cy || 0, name: g.name || "生态绿斑" })).concat([{ x: cx, y: cy, name: "场地中央生态跳板" }]);
    return NS.composeSheetSvg({
      diagId: "d065", eyebrow: "65 · ECOLOGICAL CONNECTIVITY GRAPH", title: "生态斑块与生物廊道连接度",
      kpis: [
        { val: patches.length + " 斑块", label: "生态源地与踏脚石节点" },
        { val: "IIC +46%", label: "红线补绿后景观连通指数增幅" },
        { val: "< 300 m", label: "鸟类与传粉昆虫迁徙跨度" },
        { val: "关键踏脚石", label: "场地在区域生态网中的角色" }
      ],
      legend: [
        { color: "#15803D", label: "核心生境源地斑块" },
        { line: true, w: 3, color: "#22C55E", label: "一级生物迁徙与授粉廊道" },
        { color: "#E11D48", label: "场地生态缝合核心节点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.72) + h.drawBaseBuildings(null, 0.35) + h.drawBaseStreets(0.35);
        for (let i = 0; i < patches.length; i++) {
          for (let j = i + 1; j < patches.length; j++) {
            const [x1, y1] = h.m2px(patches[i].x, patches[i].y), [x2, y2] = h.m2px(patches[j].x, patches[j].y);
            s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#16A34A" stroke-width="2.6" stroke-dasharray="6 4"/>`;
          }
        }
        patches.forEach((pt, idx) => {
          const [px, py] = h.m2px(pt.x, pt.y);
          const isCenter = idx === patches.length - 1;
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${isCenter ? 14 : 10}" fill="${isCenter ? '#E11D48' : '#15803D'}" stroke="#fff" stroke-width="2.4"/>`;
        });
        return s + h.drawSiteRedline(0.14);
      }
    });
  };

  // d066: Sponge City Permeable vs Impervious Sealed Surfaces
  R.d066 = (scene, styleState) => {
    const permPct = Math.min(72, scene.meta.greenPct + 24);
    return NS.composeSheetSvg({
      diagId: "d066", eyebrow: "66 · SPONGE CITY PERMEABILITY", title: "海绵城市：透水与硬质铺装比",
      kpis: [
        { val: permPct + "%", label: "下垫面综合可透水面积比" },
        { val: "≥ 75%", label: "年径流总量控制率目标" },
        { val: "透水砖+植草沟", label: "广场与停车场低影响开发" },
        { val: "0.42", label: "规划综合雨量径流系数" }
      ],
      legend: [
        { color: "#0D9488", label: "高透水生态绿地与水体滞蓄区" },
        { color: "#6EE7B7", label: "半透水生态铺装运动广场" },
        { color: "#64748B", label: "不透水建筑屋面与沥青路面" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = `<rect x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${h.mapR * 2}" height="${h.mapR * 2}" fill="#ECFEFF"/>`;
        for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, h.m2px)}" fill="#0D9488" fill-opacity="0.72"/>`;
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0284C7" stroke-width="11"/>`;
        s += h.drawBaseStreets(0.85) + h.drawBaseBuildings("#64748B", 0.82, 0.3);
        s += `<path d="${h.smoothPolyPath(scene.siteBoundary, h.m2px, 0.22)}" fill="#10B981" fill-opacity="0.32" stroke="#0D9488" stroke-width="2.4"/>`;
        return s;
      }
    });
  };

  // d067: Surface Watershed Runoff Vectors & Rain Gardens
  R.d067 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d067", eyebrow: "67 · WATERSHED & BIOSWALES", title: "地表径流汇水与雨水花园布局",
      kpis: [
        { val: "南高北低", label: "自然汇水坡向 (排向古宥涌)" },
        { val: "6 处", label: "规划下沉式雨水花园节点" },
        { val: "三级净化", label: "前置塘→生物滞留→生态湿塘" },
        { val: "50年一遇", label: "排涝防洪韧性安全标准" }
      ],
      legend: [
        { line: true, w: 2.5, color: "#0284C7", label: "地表雨水汇流路径箭头" },
        { color: "#0D9488", label: "下沉雨水花园与生态植草沟" },
        { color: "#1D4ED8", label: "受纳水体 (北侧河涌水网)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.85, 0.5) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.45) + h.drawSiteRedline(0.14);
        for (let k = -3; k <= 3; k++) {
          const [x1, y1] = h.m2px(cx + k * 75, cy + 210);
          const [x2, y2] = h.m2px(cx + k * 65, cy - 115);
          s += svgArrow(x1, y1, x2, y2, "#0284C7", 2.4, 8, "5 3");
          s += `<circle cx="${((x1 + x2) / 2).toFixed(1)}" cy="${((y1 + y2) / 2).toFixed(1)}" r="9" fill="#0D9488" fill-opacity="0.78" stroke="#fff" stroke-width="1.8"/>`;
        }
        return s;
      }
    });
  };

  // ============================================================================
  // CATEGORY 09: TERRAIN & VERTICAL (d068 - d070)
  // ============================================================================

  // d068: Hypsometric Elevation Tint + Marching Squares Contours
  R.d068 = (scene, styleState) => {
    const tr = scene.terrain;
    const hypso = ["#D8F3DC", "#B7E4C7", "#95D5B2", "#E9EDC9", "#FAEDCD", "#D4A373"];
    return NS.composeSheetSvg({
      diagId: "d068", eyebrow: "68 · TOPOGRAPHY & CONTOURS", title: "高程分层设色与等高线图",
      kpis: [
        { val: tr.minE + " m", label: "最低滨水地面标高" },
        { val: tr.maxE + " m", label: "研究区最高丘陵标高" },
        { val: (tr.maxE - tr.minE).toFixed(1) + " m", label: "区域总竖向高差" },
        { val: tr.contours.length + " 级", label: "等高线矢量追踪层数" }
      ],
      legend: [
        { color: hypso[0], label: "低平冲积滨水台地" },
        { color: hypso[3], label: "中部微缓坡建设台地" },
        { color: hypso[5], label: "外围山体高地势斑块" },
        { line: true, w: 1.8, color: "#78350F", label: "首曲线/计曲线等高线" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const N = tr.N, stepM = (h.radiusM * 2) / (N - 1);
        let s = `<g id="layer-hypsometric">`;
        for (let j = 0; j < N - 1; j++) {
          for (let i = 0; i < N - 1; i++) {
            const e = tr.grid[j * N + i];
            const u = (e - tr.minE) / Math.max(1, tr.maxE - tr.minE);
            const ci = Math.min(5, Math.floor(u * 6));
            const mx = -h.radiusM + i * stepM, my = -h.radiusM + j * stepM;
            const [px, py] = h.m2px(mx, my), w = stepM * h.pxPerM + 0.8;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${hypso[ci]}" fill-opacity="0.72"/>`;
          }
        }
        for (const c of tr.contours) {
          for (const seg of c.segs) {
            s += `<path d="${h.linePath(seg, h.m2px)}" fill="none" stroke="#78350F" stroke-width="${c.major ? 1.6 : 0.85}" stroke-opacity="${c.major ? 0.78 : 0.45}"/>`;
          }
        }
        return s + `</g>` + h.drawBaseWaterAndGreen(0.75, 0.15) + h.drawBaseStreets(0.45) + h.drawSiteRedline(0.18);
      }
    });
  };

  // d069: Slope Classification & Aspect Vectors
  R.d069 = (scene, styleState) => {
    const tr = scene.terrain;
    return NS.composeSheetSvg({
      diagId: "d069", eyebrow: "69 · SLOPE & ASPECT ANALYSIS", title: "坡度分级与坡向竖向分析",
      kpis: [
        { val: "0.5%–3.5%", label: "红线内适宜建设缓坡率" },
        { val: "北偏西坡向", label: "场地自然排水主导朝向" },
        { val: "土方自平衡", label: "微地形塑造竖向原则" },
        { val: "极佳适宜性", label: "工程地质与开发成本评估" }
      ],
      legend: [
        { color: "#DCFCE7", label: "平缓宜建区 (坡度 0–5%)" },
        { color: "#FEF08A", label: "微地形景观区 (坡度 5–12%)" },
        { color: "#F97316", label: "山体生态保育坡地 (>12%)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const N = tr.N, stepM = (h.radiusM * 2) / (N - 1);
        let s = `<g id="layer-slope">`;
        for (let j = 1; j < N - 1; j += 2) {
          for (let i = 1; i < N - 1; i += 2) {
            const dzdx = (tr.grid[j * N + i + 1] - tr.grid[j * N + i - 1]) / (2 * stepM);
            const dzdy = (tr.grid[(j + 1) * N + i] - tr.grid[(j - 1) * N + i]) / (2 * stepM);
            const slopePct = Math.hypot(dzdx, dzdy) * 100;
            const col = slopePct > 12 ? "#F97316" : slopePct > 5 ? "#FACC15" : "#86EFAC";
            const mx = -h.radiusM + i * stepM, my = -h.radiusM + j * stepM;
            const [px, py] = h.m2px(mx - stepM, my - stepM), w = stepM * 2 * h.pxPerM;
            s += `<rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${w.toFixed(1)}" height="${w.toFixed(1)}" fill="${col}" fill-opacity="0.48"/>`;
            if (slopePct > 1.2) {
              const ang = Math.atan2(-dzdy, -dzdx);
              const [ax, ay] = h.m2px(mx, my);
              s += svgArrow(ax, ay, ax + Math.cos(ang) * 12, ay + Math.sin(ang) * 12, "#475569", 1.2, 4);
            }
          }
        }
        return s + `</g>` + h.drawBaseStreets(0.55) + h.drawSiteRedline(0.18);
      }
    });
  };

  // d070: N-S & E-W Orthogonal Terrain Elevation Cross-Sections
  R.d070 = (scene, styleState) => {
    const tr = scene.terrain;
    const N = tr.N;
    const nsProf = [], ewProf = [];
    for (let k = 0; k < N; k++) {
      nsProf.push(tr.grid[k * N + Math.floor(N / 2)]);
      ewProf.push(tr.grid[Math.floor(N / 2) * N + k]);
    }
    return NS.composeSheetSvg({
      diagId: "d070", eyebrow: "70 · TERRAIN CROSS-SECTIONS", title: "南北/东西十字地形剖面图",
      customFullCanvas: true,
      kpis: [
        { val: "5× 垂向夸大", label: "剖面高程精细显影比例" },
        { val: tr.minE + "–" + tr.maxE + " m", label: "海拔标高变化区间" },
        { val: "2 条主轴线", label: "南北山河轴 + 东西城镇轴" },
        { val: "防洪标高安全", label: "高于常水位 ≥ 2.5m" }
      ],
      legend: [
        { color: "#84A98C", label: "南北向 N→S 场地地形剖切体" },
        { color: "#52796F", label: "东西向 W→E 场地地形剖切体" },
        { color: NS.getPalette(styleState.paletteId).accent, label: "108亩项目红线落位区间" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        const charts = [
          { title: "SECTION 01 · 南北向地形与城市天际剖面 (North 古宥涌 → 项目地 → South 山体绿核)", arr: nsProf, col: "#52796F", y: isW ? 160 : 230, hBox: isW ? 290 : 350 },
          { title: "SECTION 02 · 东西向地形与街区剖面 (West 花海公园/光辉路 → 项目地 → East 香海北岸)", arr: ewProf, col: "#354F52", y: isW ? 485 : 625, hBox: isW ? 290 : 350 }
        ];
        const bx = isW ? 72 : 68, bw = isW ? 1456 : 864;
        let s = `<g id="layer-terrain-profiles">`;
        for (const ch of charts) {
          s += `<rect x="${bx}" y="${ch.y}" width="${bw}" height="${ch.hBox}" rx="12" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.16"/>`;
          s += `<text x="${bx + 22}" y="${ch.y + 30}" fill="${h.inkCol}" font-size="13" font-weight="800">${ch.title}</text>`;
          const x0 = bx + 44, x1 = bx + bw - 44, base = ch.y + ch.hBox - 38;
          let d = `M ${x0} ${base} `;
          ch.arr.forEach((e, idx) => {
            const px = x0 + (idx / (N - 1)) * (x1 - x0);
            const py = base - 26 - ((e - tr.minE) / Math.max(1, tr.maxE - tr.minE)) * (ch.hBox - 115);
            d += `L ${px.toFixed(1)} ${py.toFixed(1)} `;
          });
          d += `L ${x1} ${base} Z`;
          s += `<path d="${d}" fill="${ch.col}" fill-opacity="0.45" stroke="${ch.col}" stroke-width="2.6"/>`;
          // Highlight central site span
          const sxA = x0 + 0.38 * (x1 - x0), sxB = x0 + 0.62 * (x1 - x0);
          s += `<rect x="${sxA.toFixed(1)}" y="${ch.y + 48}" width="${(sxB - sxA).toFixed(1)}" height="${ch.hBox - 86}" fill="${h.accentCol}" fill-opacity="0.13" stroke="${h.accentCol}" stroke-dasharray="5 3"/>`;
          s += `<text x="${((sxA + sxB) / 2).toFixed(1)}" y="${ch.y + 68}" fill="${h.accentCol}" font-size="11" font-weight="800" text-anchor="middle">项目红线范围 (${scene.meta.siteAreaMu}亩)</text>`;
        }
        return s + `</g>`;
      }
    });
  };

  // ============================================================================
  // CATEGORY 10: CONTEXT & SYNTHESIS BOARDS (d071 - d084)
  // ============================================================================

  // d071: Macro Regional Location Map (scene.macroContext)
  R.d071 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const mc = scene.macroContext || scene;
    return NS.composeSheetSvg({
      diagId: "d071", eyebrow: "71 · MACRO REGIONAL CONTEXT", title: "宏观区域区位图",
      kpis: [
        { val: scene.meta.region || "区域核心", label: "所属都市圈/湾区板块" },
        { val: "50 min", label: "湾区核心城市交通圈" },
        { val: "R " + Math.round((scene.meta.radius * 28) / 1000) + " km", label: "宏观战略视野半径" },
        { val: "十字门户", label: "区域水陆交通战略支点" }
      ],
      legend: [
        { color: pal.accent, label: "项目战略锚点与辐射圈" },
        { line: true, w: 3.5, color: pal.road1, label: "跨城高速与国省干线网" },
        { color: pal.water, label: "江海河口水网" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const mMacro = (mx, my) => [h.mapCx + (mx / 28) * h.pxPerM, h.mapCy + (my / 28) * h.pxPerM];
        let s = `<g id="layer-macro">`;
        for (const g of mc.greens) s += `<path d="${h.polyPath(g.pts, mMacro)}" fill="${pal.park}" fill-opacity="0.65"/>`;
        for (const wp of mc.waterPolys) s += `<path d="${h.polyPath(wp.pts, mMacro)}" fill="${pal.water}" fill-opacity="0.88"/>`;
        for (const ww of mc.waterways) s += `<path d="${h.linePath(ww.pts, mMacro)}" fill="none" stroke="${pal.water}" stroke-width="3"/>`;
        for (const r of mc.roads) s += `<path d="${h.linePath(r.pts, mMacro)}" fill="none" stroke="${r.rank <= 2 ? pal.road1 : pal.road3}" stroke-width="${r.rank <= 2 ? 2.8 : 1.0}"/>`;
        for (const rr of [90, 180, 275]) {
          s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="${rr}" fill="none" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="6 5" stroke-opacity="0.65"/>`;
        }
        s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="18" fill="${pal.accent}" fill-opacity="0.24"/>`;
        s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="7.5" fill="${pal.accent}" stroke="#fff" stroke-width="2.5"/>`;
        return s + `</g>`;
      }
    });
  };

  // d072: City / District Urban Context Map (scene.cityContext)
  R.d072 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const cc = scene.cityContext || scene;
    return NS.composeSheetSvg({
      diagId: "d072", eyebrow: "72 · CITY & DISTRICT CONTEXT", title: "城市片区肌理关联图",
      kpis: [
        { val: scene.meta.city || "市镇中心", label: "行政辖区层级" },
        { val: "1 min", label: "距最近高速互通出入口" },
        { val: "R " + Math.round((scene.meta.radius * 6.5) / 1000) + " km", label: "中观城镇分析半径" },
        { val: "山水夹持", label: "西江水道—山体绿核格局" }
      ],
      legend: [
        { color: pal.accent, label: "项目核心落位区" },
        { line: true, w: 3, color: pal.road1, label: "市域高速与快速干线" },
        { color: pal.park, label: "区域森林山体与湿地公园" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const mCity = (mx, my) => [h.mapCx + (mx / 6.5) * h.pxPerM, h.mapCy + (my / 6.5) * h.pxPerM];
        let s = `<g id="layer-city-context">`;
        for (const g of cc.greens) s += `<path d="${h.polyPath(g.pts, mCity)}" fill="${pal.park}" fill-opacity="0.72"/>`;
        for (const wp of cc.waterPolys) s += `<path d="${h.polyPath(wp.pts, mCity)}" fill="${pal.water}" fill-opacity="0.88"/>`;
        for (const ww of cc.waterways) s += `<path d="${h.linePath(ww.pts, mCity)}" fill="none" stroke="${pal.water}" stroke-width="3.6"/>`;
        for (const r of cc.roads) s += `<path d="${h.linePath(r.pts, mCity)}" fill="none" stroke="${r.rank <= 2 ? pal.road1 : pal.road2}" stroke-width="${r.rank <= 2 ? 3.0 : 1.3}"/>`;
        s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="36" fill="${pal.accent}" fill-opacity="0.18" stroke="${pal.accent}" stroke-width="2" stroke-dasharray="5 3"/>`;
        s += `<circle cx="${h.mapCx}" cy="${h.mapCy}" r="7" fill="${pal.accent}" stroke="#fff" stroke-width="2.2"/>`;
        return s + `</g>`;
      }
    });
  };

  // d073: Classic Green & Water Base Map (Official Free Tier Diagram)
  R.d073 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d073", eyebrow: "73 · GREEN & WATER BASE", title: "绿地与水系基底图",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.water, label: "江河涌渠水域网络" },
        { color: pal.park, label: "公园绿地与林地斑块" },
        { color: pal.bldg, label: "低干扰浅色建筑底图" },
        { color: pal.accent, label: "项目红线边界" }
      ],
      scene, styleState,
      renderMapContent: (h) =>
        h.drawBaseBuildings("#EBECEE", 0.65, 0.25) +
        h.drawBaseStreets(0.45, 0.85) +
        h.drawBaseWaterAndGreen(0.95, 0.9) +
        h.drawSiteRedline(0.16)
    });
  };

  // d074: Multi-System Combined Synthesis Overlay
  R.d074 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d074", eyebrow: "74 · MULTI-LAYER SYNTHESIS", title: "多系统综合叠加分析图",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "核心红线与商业主轴" },
        { color: pal.water, label: "滨水蓝脉廊道" },
        { color: pal.park, label: "生态公园与步径" },
        { line: true, w: 3, color: pal.road1, label: "分级道路与公交站点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const [cx, cy] = siteCenter(scene);
        const [px, py] = h.m2px(cx, cy);
        let s = h.drawBaseWaterAndGreen(0.88, 0.72) + h.drawBaseBuildings(null, 0.68) + h.drawBaseStreets(0.9, 1.15) + h.drawSiteRedline(0.2);
        s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(300 * h.pxPerM).toFixed(1)}" fill="none" stroke="${pal.accent}" stroke-width="1.4" stroke-dasharray="6 4"/>`;
        for (const p of scene.pois.slice(0, 8)) {
          const [qx, qy] = h.m2px(p.x, p.y);
          s += `<circle cx="${qx.toFixed(1)}" cy="${qy.toFixed(1)}" r="5" fill="${pal.zones[0] || '#CF640C'}" stroke="#fff" stroke-width="1.5"/>`;
        }
        return s;
      }
    });
  };

  // d075: 3x3 9-Grid Context Mapping Atlas
  R.d075 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const cells = [
      { t: "01 图底肌理", mode: "fg" }, { t: "02 道路骨架", mode: "rd" }, { t: "03 河涌水网", mode: "wt" },
      { t: "04 公园绿斑", mode: "gr" }, { t: "05 核心红线", mode: "site" }, { t: "06 功能业态", mode: "lu" },
      { t: "07 建筑高度", mode: "ht" }, { t: "08 公服节点", mode: "poi" }, { t: "09 步行圈层", mode: "iso" }
    ];
    return NS.composeSheetSvg({
      diagId: "d075", eyebrow: "75 · 9-PANEL MAPPING ATLAS", title: "九宫格多维场地认知图集",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: pal.ink, label: "单一要素剥离显影分析法" },
        { color: pal.accent, label: "场地红线统一空间基准" },
        { color: pal.water, label: "蓝绿本底要素" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        const startX = isW ? 190 : 74, startY = isW ? 138 : 208;
        const cellW = isW ? 390 : 272, cellH = isW ? 212 : 262, gap = 18;
        let s = `<g id="layer-atlas-9">`;
        cells.forEach((c, idx) => {
          const col = idx % 3, row = Math.floor(idx / 3);
          const bx = startX + col * (cellW + gap), by = startY + row * (cellH + gap);
          const cx = bx + cellW / 2, cy = by + cellH / 2 + 8;
          const sc = (Math.min(cellW, cellH) * 0.44) / h.radiusM;
          const mFn = (mx, my) => [cx + mx * sc, cy + my * sc];
          const cid = `at75_${idx}_${Math.random().toString(36).slice(2, 6)}`;

          s += `<defs><clipPath id="${cid}"><rect x="${bx}" y="${by}" width="${cellW}" height="${cellH}" rx="8"/></clipPath></defs>`;
          s += `<g clip-path="url(#${cid})"><rect x="${bx}" y="${by}" width="${cellW}" height="${cellH}" fill="${h.mapBgCol}"/>`;
          if (c.mode === "fg") for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mFn)}" fill="${h.inkCol}"/>`;
          if (c.mode === "rd") for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mFn)}" fill="none" stroke="${r.rank <= 2 ? pal.accent : pal.ink}" stroke-width="${r.rank <= 2 ? 2.4 : 0.9}"/>`;
          if (c.mode === "wt") {
            for (const wp of scene.waterPolys) s += `<path d="${h.polyPath(wp.pts, mFn)}" fill="${pal.water}"/>`;
            for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, mFn)}" fill="none" stroke="${pal.water}" stroke-width="5"/>`;
          }
          if (c.mode === "gr") for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, mFn)}" fill="#16A34A"/>`;
          if (c.mode === "site") {
            for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mFn)}" fill="none" stroke="${pal.road3}" stroke-width="0.8"/>`;
            s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mFn, 0.22)}" fill="${pal.accent}" fill-opacity="0.35" stroke="${pal.accent}" stroke-width="2"/>`;
          }
          if (c.mode === "lu") for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mFn)}" fill="${useColor(b.use, pal)}"/>`;
          if (c.mode === "ht") for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mFn)}" fill="${b.floors >= 20 ? '#DC2626' : b.floors >= 8 ? '#F59E0B' : '#3B82F6'}"/>`;
          if (c.mode === "poi") {
            for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mFn)}" fill="none" stroke="${pal.road3}" stroke-width="0.7"/>`;
            for (const p of scene.pois) { const [qx, qy] = mFn(p.x, p.y); s += `<circle cx="${qx.toFixed(1)}" cy="${qy.toFixed(1)}" r="4" fill="${pal.accent}"/>`; }
          }
          if (c.mode === "iso") {
            for (const rad of [200, 400, 600]) s += `<circle cx="${cx}" cy="${cy}" r="${(rad * sc).toFixed(1)}" fill="${pal.accent}" fill-opacity="0.12" stroke="${pal.accent}" stroke-dasharray="3 3"/>`;
          }
          if (c.mode !== "site") s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mFn, 0.22)}" fill="none" stroke="${pal.accent}" stroke-width="1.3"/>`;
          s += `<text x="${bx + 12}" y="${by + 20}" fill="${h.inkCol}" font-size="10.5" font-weight="800">${c.t}</text></g>`;
          s += `<rect x="${bx}" y="${by}" width="${cellW}" height="${cellH}" rx="8" fill="none" stroke="${h.inkCol}" stroke-opacity="0.18"/>`;
        });
        return s + `</g>`;
      }
    });
  };

  // d076: Master Map + 4 Perimeter Circular Loupe Callouts
  R.d076 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d076", eyebrow: "76 · SITE INSET BOARD (4 LOUPES)", title: "核心总图+四圆局部放大展板",
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "四大关键边界节点局部详图" },
        { color: pal.water, label: "北侧滨水驳岸节点" },
        { color: pal.park, label: "南侧公园校园衔接节点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.8, 0.65) + h.drawBaseBuildings(null, 0.65) + h.drawBaseStreets(0.75) + h.drawSiteRedline(0.18);
        const corners = [
          { fx: cx, fy: cy - 115, lx: h.mapCx - 255, ly: h.mapCy - 245, t: "N · 滨水码头界面" },
          { fx: cx + 165, fy: cy - 20, lx: h.mapCx + 255, ly: h.mapCy - 245, t: "E · 社区邻里开口" },
          { fx: cx - 105, fy: cy + 25, lx: h.mapCx - 255, ly: h.mapCy + 245, t: "W · 主干道展示面" },
          { fx: cx + 10, fy: cy + 95, lx: h.mapCx + 255, ly: h.mapCy + 245, t: "S · 聚落共生院落" }
        ];
        corners.forEach((c, i) => {
          const [fx, fy] = h.m2px(c.fx, c.fy);
          const lr = 72, cid = `lp76_${i}_${Math.random().toString(36).slice(2, 6)}`;
          s += `<line x1="${fx.toFixed(1)}" y1="${fy.toFixed(1)}" x2="${c.lx}" y2="${c.ly}" stroke="${pal.accent}" stroke-width="1.2" stroke-dasharray="4 3"/>`;
          s += `<defs><clipPath id="${cid}"><circle cx="${c.lx}" cy="${c.ly}" r="${lr}"/></clipPath></defs>`;
          s += `<g clip-path="url(#${cid})"><rect x="${c.lx - lr}" y="${c.ly - lr}" width="${lr * 2}" height="${lr * 2}" fill="${h.paperCol}"/>`;
          const mz = (mx, my) => [c.lx + (mx - c.fx) * h.pxPerM * 2.4, c.ly + (my - c.fy) * h.pxPerM * 2.4];
          for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, mz)}" fill="none" stroke="${pal.water}" stroke-width="14"/>`;
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mz)}" fill="none" stroke="${pal.road2}" stroke-width="4"/>`;
          for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mz)}" fill="${pal.bldg}" stroke="#fff" stroke-width="0.8"/>`;
          s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mz, 0.22)}" fill="${pal.accent}" fill-opacity="0.22" stroke="${pal.accent}" stroke-width="2.2"/></g>`;
          s += `<circle cx="${c.lx}" cy="${c.ly}" r="${lr}" fill="none" stroke="${h.inkCol}" stroke-width="2"/>`;
          s += `<text x="${c.lx}" y="${c.ly + lr + 14}" fill="${h.inkCol}" font-size="9.5" font-weight="800" text-anchor="middle">${c.t}</text>`;
        });
        return s;
      }
    });
  };

  // d077: 8 Numbered Visual Cones & View Corridors
  R.d077 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d077", eyebrow: "77 · VISUAL CONES & VISTAS", title: "8向视线通廊与视点扇面分析",
      kpis: [
        { val: "8 组视域", label: "内外互看关键景观视廊" },
        { val: "北望河涌", label: "V1-V2 滨水无遮挡开阔视扇" },
        { val: "南借山景", label: "V5 远眺中心山体绿核通廊" },
        { val: "对景标志塔", label: "道路尽端精神堡垒控制点" }
      ],
      legend: [
        { color: "#10B981", op: 0.35, label: "优质山水生态借景视锥" },
        { color: "#E11D48", op: 0.35, label: "城市干道向场地展示视锥" },
        { line: true, w: 2.2, dash: "6 4", color: "#0284C7", label: "贯通式中央景观视线通廊" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.6) + h.drawBaseBuildings(null, 0.55) + h.drawBaseStreets(0.6) + h.drawSiteRedline(0.14);
        const [cpx, cpy] = h.m2px(cx, cy);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 - Math.PI / 2;
          const a1 = a - 0.22, a2 = a + 0.22, len = 185;
          const x1 = cpx + Math.cos(a1) * len, y1 = cpy + Math.sin(a1) * len;
          const x2 = cpx + Math.cos(a2) * len, y2 = cpy + Math.sin(a2) * len;
          const isEco = k === 0 || k === 4 || k === 6;
          const col = isEco ? "#10B981" : "#E11D48";
          s += `<path d="M ${cpx.toFixed(1)} ${cpy.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${len} ${len} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z" fill="${col}" fill-opacity="0.22" stroke="${col}" stroke-width="1.2"/>`;
          const tx = cpx + Math.cos(a) * (len + 18), ty = cpy + Math.sin(a) * (len + 18);
          s += `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="10" fill="${col}"/><text x="${tx.toFixed(1)}" y="${(ty + 3.5).toFixed(1)}" fill="#fff" font-size="9" font-weight="800" text-anchor="middle">V${k + 1}</text>`;
        }
        return s;
      }
    });
  };

  // d078: Spatial SWOT (Opportunities & Constraints) Mapping
  R.d078 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d078", eyebrow: "78 · SPATIAL SWOT SYNTHESIS", title: "机遇与限制空间落位 (SWOT)",
      kpis: [
        { val: "S 稀缺滨水", label: "优势：北临一线河涌与高速口" },
        { val: "W 倒L异形", label: "劣势：红线转折多需流线缝合" },
        { val: "O 文旅空白", label: "机遇：填补片区体验式商业缺口" },
        { val: "T 界面割裂", label: "挑战：城村交界风貌协调管控" }
      ],
      legend: [
        { color: "#16A34A", label: "S/O 优势与生态发展机遇带" },
        { color: "#F59E0B", label: "W 需退界织补的城村过渡界面" },
        { color: "#DC2626", label: "T 干道噪音与视线遮挡约束点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.75, 0.55) + h.drawBaseBuildings(null, 0.5) + h.drawBaseStreets(0.65) + h.drawSiteRedline(0.18, "#16A34A");
        const badges = [
          { x: cx + 10, y: cy - 115, c: "#16A34A", t: "S · 一线滨水碧道门户" },
          { x: cx - 140, y: cy - 40, c: "#DC2626", t: "T · 干道车流噪音防护面" },
          { x: cx + 25, y: cy + 68, c: "#F59E0B", t: "W · 倒L内凹城村共生界面" },
          { x: cx + 65, y: cy - 35, c: "#0284C7", t: "O · 全天候运动文旅核心极" }
        ];
        for (const b of badges) {
          const [px, py] = h.m2px(b.x, b.y);
          s += `<rect x="${(px - 68).toFixed(1)}" y="${(py - 12).toFixed(1)}" width="136" height="23" rx="11" fill="${b.c}" stroke="#fff" stroke-width="1.8"/>`;
          s += `<text x="${px.toFixed(1)}" y="${(py + 3).toFixed(1)}" fill="#fff" font-size="9.5" font-weight="800" text-anchor="middle">${b.t}</text>`;
        }
        return s;
      }
    });
  };

  // d079: Kevin Lynch Image of the City (5 Elements)
  R.d079 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d079", eyebrow: "79 · KEVIN LYNCH IMAGEABILITY", title: "凯文·林奇城市意象五要素",
      kpis: [
        { val: "Paths 路径", label: "十字干道 + 滨水慢行道" },
        { val: "Edges 边界", label: "河涌水岸线 + 山林绿缘" },
        { val: "Districts 区域", label: "高密住区 / 传统村落 / 商业核" },
        { val: "Nodes & Landmarks", label: "门户广场与精神地标塔" }
      ],
      legend: [
        { line: true, w: 3.5, color: "#E11D48", label: "路径 Paths (核心认知通道)" },
        { line: true, w: 3, dash: "8 3", color: "#0284C7", label: "边界 Edges (滨水与肌理分界)" },
        { color: "#F59E0B", op: 0.35, label: "区域 Districts (风貌特征片区)" },
        { color: "#7C3AED", label: "节点 Nodes & 地标 Landmarks" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseBuildings(null, 0.42);
        // Districts
        const [vx, vy] = h.m2px(cx + 20, cy + 85);
        s += `<circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="62" fill="#F59E0B" fill-opacity="0.26" stroke="#D97706" stroke-dasharray="4 3"/>`;
        // Edges along waterways
        for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, h.m2px)}" fill="none" stroke="#0284C7" stroke-width="4" stroke-dasharray="9 4"/>`;
        // Paths along primary roads
        for (const r of scene.roads.filter(x => x.rank <= 2)) s += `<path d="${h.linePath(r.pts, h.m2px)}" fill="none" stroke="#E11D48" stroke-width="3.6"/>`;
        // Landmark star at site gateway
        const [lx, ly] = h.m2px(cx - 20, cy - 85);
        s += `<polygon points="${lx},${ly - 14} ${lx + 4},${ly - 4} ${lx + 14},${ly - 4} ${lx + 6},${ly + 3} ${lx + 9},${ly + 13} ${lx},${ly + 7} ${lx - 9},${ly + 13} ${lx - 6},${ly + 3} ${lx - 14},${ly - 4} ${lx - 4},${ly - 4}" fill="#7C3AED" stroke="#fff" stroke-width="1.5"/>`;
        return s + h.drawSiteRedline(0.18, "#7C3AED");
      }
    });
  };

  // d080: Keep, Renovate & Insert Urban Regeneration Strategy
  R.d080 = (scene, styleState) => {
    return NS.composeSheetSvg({
      diagId: "d080", eyebrow: "80 · KEEP · RENOVATE · INSERT", title: "场地保留、织补与更新策略",
      kpis: [
        { val: "100% 保留", label: "周边品质社区与学校原真性" },
        { val: "微更新活化", label: "中央传统村落外围界面整治" },
        { val: "108亩新建", label: "低密文商旅运动综合体植入" },
        { val: "有机针灸", label: "避免大拆大建的渐进式更新" }
      ],
      legend: [
        { color: "#94A3B8", label: "现状保留优质住区与公建 (Keep)" },
        { color: "#F59E0B", label: "风貌微改造与界面激活聚落 (Renovate)" },
        { color: "#E11D48", label: "核心新建文商旅综合体地块 (Insert)" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.7, 0.55) + h.drawBaseStreets(0.65);
        for (const b of scene.buildings) {
          const col = b.use === "heritage" ? "#F59E0B" : "#94A3B8";
          s += `<path d="${h.polyPath(b.pts, h.m2px)}" fill="${col}" fill-opacity="0.85" stroke="#fff" stroke-width="0.4"/>`;
        }
        s += h.drawSiteRedline(0.35, "#E11D48");
        return s;
      }
    });
  };

  // d081: 2x2 Urban Fabric Quartet Comparison
  R.d081 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const modes = [
      { name: "01 · 正形图底 (Figure-Ground)", bg: "#FFFFFF", fg: "#111827", rd: "#CBD5E1" },
      { name: "02 · 负形反白 (Inverse Ground)", bg: "#111827", fg: "#F8FAFC", rd: "#334155" },
      { name: "03 · 蓝绿生态基底 (Eco Base)", bg: "#F8FAFC", fg: "#CBD5E1", rd: "#94A3B8", eco: true },
      { name: "04 · 街道活力层级 (Network)", bg: "#FFFBEB", fg: "#E2E8F0", rd: pal.accent, net: true }
    ];
    return NS.composeSheetSvg({
      diagId: "d081", eyebrow: "81 · FABRIC QUARTET COMPARISON", title: "肌理正负形与密度四联比对",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: "#111827", label: "建筑实体图底正形" },
        { color: "#16A34A", label: "水绿自然基底" },
        { color: pal.accent, label: "项目红线锚点" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        let s = `<g id="layer-quartet">`;
        modes.forEach((m, idx) => {
          const col = idx % 2, row = Math.floor(idx / 2);
          const bx = isW ? (62 + col * 746) : (68 + col * 438);
          const by = isW ? (142 + row * 324) : (210 + row * 410);
          const bw = isW ? 714 : 418, bh = isW ? 298 : 386;
          const cx = bx + bw / 2, cy = by + bh / 2 + 8;
          const sc = (Math.min(bw, bh) * 0.46) / h.radiusM;
          const mFn = (mx, my) => [cx + mx * sc, cy + my * sc];
          const cid = `q81_${idx}_${Math.random().toString(36).slice(2, 6)}`;
          s += `<defs><clipPath id="${cid}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10"/></clipPath></defs>`;
          s += `<g clip-path="url(#${cid})"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${m.bg}"/>`;
          if (m.eco) {
            for (const g of scene.greens) s += `<path d="${h.polyPath(g.pts, mFn)}" fill="#16A34A"/>`;
            for (const ww of scene.waterways) s += `<path d="${h.linePath(ww.pts, mFn)}" fill="none" stroke="#0284C7" stroke-width="6"/>`;
          }
          for (const r of scene.roads) s += `<path d="${h.linePath(r.pts, mFn)}" fill="none" stroke="${m.rd}" stroke-width="${m.net && r.rank <= 2 ? 3 : 1}"/>`;
          for (const b of scene.buildings) s += `<path d="${h.polyPath(b.pts, mFn)}" fill="${m.fg}"/>`;
          s += `<path d="${h.smoothPolyPath(scene.siteBoundary, mFn, 0.22)}" fill="${pal.accent}" fill-opacity="0.2" stroke="${pal.accent}" stroke-width="2"/>`;
          s += `<text x="${bx + 16}" y="${by + 26}" fill="${m.bg === '#111827' ? '#fff' : '#111827'}" font-size="11.5" font-weight="800">${m.name}</text></g>`;
          s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="none" stroke="${h.inkCol}" stroke-opacity="0.2"/>`;
        });
        return s + `</g>`;
      }
    });
  };

  // d082: Walk / Bike / Drive Multimodal 10-Min Isochrones
  R.d082 = (scene, styleState) => {
    const [cx, cy] = siteCenter(scene);
    return NS.composeSheetSvg({
      diagId: "d082", eyebrow: "82 · MULTIMODAL ISOCHRONES", title: "步行/骑行/车行多模等时对比",
      kpis: [
        { val: "800 m", label: "10min 步行圈 (社区日常)" },
        { val: "2.5 km", label: "10min 骑行圈 (全镇覆盖)" },
        { val: "8.0 km", label: "10min 车行圈 (直上高速)" },
        { val: "三级客源池", label: "多交通方式协同导入" }
      ],
      legend: [
        { color: "#E11D48", op: 0.3, label: "10min 步行可达核心圈" },
        { color: "#10B981", op: 0.22, label: "10min 慢行骑行辐射圈" },
        { color: "#2563EB", op: 0.14, label: "10min 小汽车集散腹地" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        let s = h.drawBaseWaterAndGreen(0.65, 0.45) + h.drawBaseBuildings(null, 0.45) + h.drawBaseStreets(0.65);
        const [px, py] = h.m2px(cx, cy);
        for (const [rPx, col] of [[h.mapR * 0.92, "#2563EB"], [h.mapR * 0.62, "#10B981"], [h.mapR * 0.34, "#E11D48"]]) {
          s += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${rPx.toFixed(1)}" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="2" stroke-dasharray="6 4"/>`;
        }
        return s + h.drawSiteRedline(0.22);
      }
    });
  };

  // d083: Google Earth Bleached Satellite vs Crisp Vector Split-Screen
  R.d083 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    return NS.composeSheetSvg({
      diagId: "d083", eyebrow: "83 · GOOGLE EARTH × VECTOR SPLIT", title: "Google Earth实景×矢量双联对照",
      kpis: baseKpis(scene),
      legend: [
        { color: "#64748B", label: "左半幅：Google Earth / 卫星实景底图" },
        { color: pal.bldg, label: "右半幅：高精解析矢量图底肌理" },
        { color: pal.accent, label: "跨屏对齐项目红线边界" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const lid = `spL_${Math.random().toString(36).slice(2, 6)}`;
        const rid = `spR_${Math.random().toString(36).slice(2, 6)}`;
        const span = h.mapR * 2;
        let s = `<defs>
          <clipPath id="${lid}"><rect x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${h.mapR}" height="${span}"/></clipPath>
          <clipPath id="${rid}"><rect x="${h.mapCx}" y="${h.mapCy - h.mapR}" width="${h.mapR}" height="${span}"/></clipPath>
        </defs>`;
        s += `<g clip-path="url(#${lid})">`;
        if (scene.satDataUrl) s += `<image href="${scene.satDataUrl}" x="${h.mapCx - h.mapR}" y="${h.mapCy - h.mapR}" width="${span}" height="${span}" preserveAspectRatio="xMidYMid slice"/>`;
        else s += h.drawBaseWaterAndGreen(0.9, 0.8) + h.drawBaseBuildings("#94A3B8", 0.7);
        s += h.drawBaseStreets(0.45) + `</g>`;
        s += `<g clip-path="url(#${rid})">` + h.drawBaseWaterAndGreen(0.9, 0.75) + h.drawBaseBuildings(pal.ink, 0.88, 0.25) + h.drawBaseStreets(0.9) + `</g>`;
        s += `<line x1="${h.mapCx}" y1="${h.mapCy - h.mapR}" x2="${h.mapCx}" y2="${h.mapCy + h.mapR}" stroke="${pal.accent}" stroke-width="2.5"/>`;
        s += h.drawSiteRedline(0.18);
        return s;
      }
    });
  };

  // d084: Local Economy & Full Site KPI Synthesis Dashboard
  R.d084 = (scene, styleState) => {
    const pal = NS.getPalette(styleState.paletteId);
    const cards = [
      { k: scene.meta.siteAreaMu + " 亩", l: "核心地块红线净用地 (" + scene.meta.siteAreaM2 + " m²)", c: pal.accent },
      { k: "1.65", l: "推荐综合容积率 (低密开放街区)", c: "#0E778B" },
      { k: "~11.9 万m²", l: "规划计容总建筑面积估算", c: "#CF640C" },
      { k: "35% : 40% : 25%", l: "特色商业 : 文旅体验 : 全民运动配比", c: "#6852B3" },
      { k: scene.meta.bldgCount + " 栋", l: "周边 R" + scene.meta.radius + "m 既有建筑存量", c: "#2563EB" },
      { k: scene.meta.greenPct + "%", l: "研究区公园绿地与河涌蓝绿率", c: "#16A34A" }
    ];
    return NS.composeSheetSvg({
      diagId: "d084", eyebrow: "84 · SITE ECONOMY & KPI DASHBOARD", title: "本地经济与场地全指标仪表盘",
      customFullCanvas: true,
      kpis: baseKpis(scene),
      legend: [
        { color: pal.accent, label: "商业消费引擎指标" },
        { color: "#0E778B", label: "文旅微度假承载指标" },
        { color: "#16A34A", label: "运动与生态公园指标" }
      ],
      scene, styleState,
      renderMapContent: (h) => {
        const isW = h.isWide;
        let s = `<g id="layer-kpi-board">`;
        cards.forEach((cd, idx) => {
          const col = idx % 3, row = Math.floor(idx / 3);
          const cw = isW ? 468 : 276, ch = isW ? 156 : 168;
          const bx = (isW ? 64 : 68) + col * (cw + 22);
          const by = (isW ? 150 : 215) + row * (ch + 20);
          s += `<rect x="${bx}" y="${by}" width="${cw}" height="${ch}" rx="12" fill="${h.mapBgCol}" stroke="${cd.c}" stroke-width="1.6"/>`;
          s += `<rect x="${bx}" y="${by}" width="7" height="${ch}" rx="3" fill="${cd.c}"/>`;
          s += `<text x="${bx + 26}" y="${by + 74}" fill="${cd.c}" font-size="${isW ? 34 : 26}" font-weight="900">${h.esc(cd.k)}</text>`;
          s += `<text x="${bx + 26}" y="${by + 112}" fill="${h.inkCol}" font-size="12" font-weight="700">${h.esc(cd.l)}</text>`;
        });
        // Bottom positioning bar chart
        const barY = isW ? 515 : 605, barX = isW ? 64 : 68, barW = isW ? 1448 : 872, barH = isW ? 260 : 380;
        s += `<rect x="${barX}" y="${barY}" width="${barW}" height="${barH}" rx="12" fill="${h.mapBgCol}" stroke="${h.inkCol}" stroke-opacity="0.15"/>`;
        s += `<text x="${barX + 24}" y="${barY + 34}" fill="${h.inkCol}" font-size="14" font-weight="800">PROGRAMMATIC SYNERGY · “商业 + 文旅 + 运动”全天候业态矩阵规划建议</text>`;
        const bars = [
          ["滨水潮玩餐饮街区 (滨河外摆/夜经济/粤式茶点)", 35, pal.accent],
          ["在地文旅与非遗市集 (神湾菠萝文创/聚落民宿联动)", 25, "#0E778B"],
          ["全龄运动活力公园 (滑板泵道/桨板码头/室内球馆)", 25, "#16A34A"],
          ["社区亲子研学与邻里公服中心 (书屋/儿童自然乐园)", 15, "#6852B3"]
        ];
        bars.forEach(([lbl, pct, col], i) => {
          const y = barY + 66 + i * (isW ? 44 : 70);
          const maxL = barW - 380;
          s += `<text x="${barX + 24}" y="${y + 16}" fill="${h.inkCol}" font-size="11.5" font-weight="700">${lbl}</text>`;
          s += `<rect x="${barX + 320}" y="${y + 2}" width="${maxL}" height="20" rx="10" fill="#E2E8F0"/>`;
          s += `<rect x="${barX + 320}" y="${y + 2}" width="${((pct / 45) * maxL).toFixed(1)}" height="20" rx="10" fill="${col}"/>`;
          s += `<text x="${barX + 332 + (pct / 45) * maxL}" y="${y + 16}" fill="${col}" font-size="12" font-weight="800">${pct}%</text>`;
        });
        return s + `</g>`;
      }
    });
  };
})(window.LandNap);
