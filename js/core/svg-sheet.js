window.LandNap = window.LandNap || {};

(function (NS) {
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // Smooth corner-rounded closed polygon path (prevents harsh jagged redline corners!)
  function smoothPolyPath(pts, mapFn, cornerRatio = 0.22) {
    if (!pts || pts.length < 3) return "";
    const sp = pts.map(p => mapFn(p[0], p[1]));
    const n = sp.length;
    let d = "";
    for (let i = 0; i < n; i++) {
      const pPrev = sp[(i - 1 + n) % n];
      const pCurr = sp[i];
      const pNext = sp[(i + 1) % n];
      const v1x = pCurr[0] - pPrev[0], v1y = pCurr[1] - pPrev[1];
      const v2x = pNext[0] - pCurr[0], v2y = pNext[1] - pCurr[1];
      const aX = pCurr[0] - v1x * cornerRatio, aY = pCurr[1] - v1y * cornerRatio;
      const bX = pCurr[0] + v2x * cornerRatio, bY = pCurr[1] + v2y * cornerRatio;
      if (i === 0) d += `M ${aX.toFixed(1)} ${aY.toFixed(1)} `;
      else d += `L ${aX.toFixed(1)} ${aY.toFixed(1)} `;
      d += `Q ${pCurr[0].toFixed(1)} ${pCurr[1].toFixed(1)} ${bX.toFixed(1)} ${bY.toFixed(1)} `;
    }
    return d + "Z";
  }

  function polyPath(pts, mapFn) {
    if (!pts || pts.length < 3) return "";
    let d = "";
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = mapFn(pts[i][0], pts[i][1]);
      d += (i === 0 ? "M " : "L ") + x.toFixed(1) + " " + y.toFixed(1) + " ";
    }
    return d + "Z";
  }

  function linePath(pts, mapFn) {
    if (!pts || pts.length < 2) return "";
    let d = "";
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = mapFn(pts[i][0], pts[i][1]);
      d += (i === 0 ? "M " : "L ") + x.toFixed(1) + " " + y.toFixed(1) + " ";
    }
    return d.trim();
  }

  // Isometric 3D Projection Helper for all 16 Axonometric Diagrams
  function createIsoProjector(cx, cy, radiusM, viewSpanPx, angleDeg = -38, tilt = 0.56, zScale = 1.45) {
    const rad = (angleDeg * Math.PI) / 180;
    const ca = Math.cos(rad), sa = Math.sin(rad);
    const s = (viewSpanPx * 0.46) / radiusM;
    return function (mx, my, mz = 0) {
      const rx = (mx * ca - my * sa) * s;
      const ry = (mx * sa + my * ca) * s * tilt - mz * s * zScale;
      return [cx + rx, cy + ry];
    };
  }

  // Render an extruded 3D prism into crisp SVG faces (Left/Right Walls + Top Roof)
  function svgExtrudedPrism(pts, baseZ, topZ, isoFn, topFill, sideFill1, sideFill2, strokeCol = "rgba(0,0,0,0.18)", strokeW = 0.55) {
    if (!pts || pts.length < 3) return "";
    const topPts = pts.map(p => isoFn(p[0], p[1], topZ));
    const botPts = pts.map(p => isoFn(p[0], p[1], baseZ));
    let walls = "";
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      // Only draw front-facing walls (or sort lightly; drawing all walls before roof works cleanly for convex/near-convex footprints!)
      const dy = topPts[j][0] - topPts[i][0];
      const fill = dy >= 0 ? sideFill1 : sideFill2;
      walls += `<polygon points="${botPts[i][0].toFixed(1)},${botPts[i][1].toFixed(1)} ${botPts[j][0].toFixed(1)},${botPts[j][1].toFixed(1)} ${topPts[j][0].toFixed(1)},${topPts[j][1].toFixed(1)} ${topPts[i][0].toFixed(1)},${topPts[i][1].toFixed(1)}" fill="${fill}" stroke="${strokeCol}" stroke-width="${strokeW}"/>`;
    }
    const roofStr = topPts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
    return walls + `<polygon points="${roofStr}" fill="${topFill}" stroke="${strokeCol}" stroke-width="${strokeW}"/>`;
  }

  // Color shading helper
  function shadeHex(hex, pct) {
    const h = (hex || "#cccccc").replace("#", "");
    if (h.length !== 6) return hex;
    let r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    r = Math.max(0, Math.min(255, Math.round(r * (1 + pct))));
    g = Math.max(0, Math.min(255, Math.round(g * (1 + pct))));
    b = Math.max(0, Math.min(255, Math.round(b * (1 + pct))));
    return "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
  }

  // === MASTER LAYERED SVG SHEET COMPOSER ===
  // Supports aspect="portrait" (1000x1200 MapToNap card) or aspect="wide" (1600x900 16:9 Presentation Slide!)
  function composeSheetSvg(opts) {
    const {
      diagId, eyebrow, title, subtitle, kpis = [], legend = [],
      scene, styleState, renderMapContent, customFullCanvas = false
    } = opts;

    const pal = NS.getPalette(styleState.paletteId);
    const fontFam = NS.FONTS[styleState.font] || NS.FONTS.sans;
    const isWide = styleState.aspect === "wide";
    const W = isWide ? 1600 : 1000;
    const H = isWide ? 900 : 1200;

    const isDarkMode = styleState.mapMode === "dark" || pal.paper.toLowerCase() < "#333333";
    const paperCol = styleState.mapMode === "dark" ? "#111317" : pal.paper;
    const mapBgCol = styleState.mapMode === "dark" ? "#161A20" : pal.bg;
    const inkCol = styleState.mapMode === "dark" ? "#F2F4F8" : pal.ink;
    const mutedCol = styleState.mapMode === "dark" ? "#8A94A6" : pal.muted;
    const accentCol = pal.accent || "#E8413A";

    // Map viewport coordinates
    const mapCx = isWide ? 800 : 500;
    const mapCy = isWide ? 476 : 624;
    const mapR = isWide ? 318 : 386; // Radius in px
    const radiusM = scene.meta.radius || 600;
    const pxPerM = mapR / radiusM;

    const m2px = (mx, my) => [mapCx + mx * pxPerM, mapCy + my * pxPerM];

    // Crop geometry
    const cropType = styleState.crop || "circle";
    let clipShapeSvg = "";
    let frameOutlineSvg = "";
    if (cropType === "circle") {
      clipShapeSvg = `<circle cx="${mapCx}" cy="${mapCy}" r="${mapR}"/>`;
      if (styleState.showCropBorder !== false) frameOutlineSvg = `<circle cx="${mapCx}" cy="${mapCy}" r="${mapR}" fill="none" stroke="${inkCol}" stroke-width="1.4" stroke-opacity="0.35"/>`;
    } else if (cropType === "rounded") {
      const rx = isWide ? 1180 : 792, ry = isWide ? 636 : 772;
      clipShapeSvg = `<rect x="${mapCx - rx / 2}" y="${mapCy - ry / 2}" width="${rx}" height="${ry}" rx="28"/>`;
      if (styleState.showCropBorder !== false) frameOutlineSvg = `<rect x="${mapCx - rx / 2}" y="${mapCy - ry / 2}" width="${rx}" height="${ry}" rx="28" fill="none" stroke="${inkCol}" stroke-width="1.3" stroke-opacity="0.3"/>`;
    } else if (cropType === "boundary") {
      const bPath = smoothPolyPath(scene.siteBoundary.map(p => [p[0] * 2.1, p[1] * 2.1]), m2px, 0.2);
      clipShapeSvg = `<path d="${bPath}"/>`;
      if (styleState.showCropBorder !== false) frameOutlineSvg = `<path d="${bPath}" fill="none" stroke="${accentCol}" stroke-width="2" stroke-dasharray="6 4"/>`;
    } else {
      // square / wide-rect
      const rx = isWide ? 1488 : 840, ry = isWide ? 644 : 780;
      clipShapeSvg = `<rect x="${mapCx - rx / 2}" y="${mapCy - ry / 2}" width="${rx}" height="${ry}"/>`;
      if (styleState.showCropBorder !== false) frameOutlineSvg = `<rect x="${mapCx - rx / 2}" y="${mapCy - ry / 2}" width="${rx}" height="${ry}" fill="none" stroke="${inkCol}" stroke-width="1.2" stroke-opacity="0.3"/>`;
    }

    const clipId = `clip_${diagId}_${Math.random().toString(36).slice(2, 7)}`;
    const patId = `hatch_${diagId}_${Math.random().toString(36).slice(2, 7)}`;

    // Satellite Hybrid Underlay (when mapMode === "ge_hybrid" or forced by diagram)
    let satSvg = "";
    if ((styleState.mapMode === "ge_hybrid" || opts.forceSatellite) && scene.satDataUrl && !customFullCanvas) {
      const spanPx = mapR * 2;
      const op = opts.satOpacity != null ? opts.satOpacity : (styleState.satOpacity != null ? styleState.satOpacity : 0.88);
      satSvg = `<g id="layer-ge-satellite-bleached" opacity="${op}">
        <image href="${scene.satDataUrl}" x="${mapCx - spanPx / 2}" y="${mapCy - spanPx / 2}" width="${spanPx}" height="${spanPx}" preserveAspectRatio="xMidYMid slice"/>
      </g>`;
    }

    // Standard Base Context Helper (Water, Greens, Streets, Buildings) that individual diagrams can selectively invoke
    const baseHelpers = {
      pal, inkCol, mutedCol, accentCol, mapBgCol, paperCol, isDarkMode, isWide,
      W, H, mapCx, mapCy, mapR, radiusM, pxPerM, m2px, esc,
      smoothPolyPath, polyPath, linePath, createIsoProjector, svgExtrudedPrism, shadeHex,
      drawBaseWaterAndGreen(waterOp = 0.85, greenOp = 0.7) {
        let s = `<g id="layer-water-green">`;
        for (const g of scene.greens) {
          s += `<path d="${polyPath(g.pts, m2px)}" fill="${g.type === 'park' ? pal.park : pal.green}" fill-opacity="${greenOp}"/>`;
        }
        for (const wp of scene.waterPolys) {
          s += `<path d="${polyPath(wp.pts, m2px)}" fill="${pal.water}" fill-opacity="${waterOp}"/>`;
        }
        for (const ww of scene.waterways) {
          const w = (ww.cls === "river" ? 14 : 7) * pxPerM;
          s += `<path d="${linePath(ww.pts, m2px)}" fill="none" stroke="${pal.water}" stroke-width="${Math.max(2.2, w).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${waterOp}"/>`;
        }
        return s + `</g>`;
      },
      drawBaseStreets(op = 0.9, weightMult = 1.0) {
        let s = `<g id="layer-streets-hierarchy" opacity="${op}" stroke-linecap="round" stroke-linejoin="round" fill="none">`;
        const order = [5, 4, 3, 2, 1];
        for (const rk of order) {
          const col = rk === 1 ? pal.road1 : rk === 2 ? pal.road2 : rk === 3 ? pal.road3 : pal.road4;
          const w = (rk === 1 ? 4.2 : rk === 2 ? 2.8 : rk === 3 ? 1.8 : 0.95) * weightMult;
          const dash = rk === 5 ? ` stroke-dasharray="3 3"` : "";
          for (const r of scene.roads) {
            if (r.rank !== rk) continue;
            s += `<path d="${linePath(r.pts, m2px)}" stroke="${col}" stroke-width="${w.toFixed(2)}"${dash}/>`;
          }
        }
        return s + `</g>`;
      },
      drawBaseBuildings(fillOverride, op = 0.88, strokeW = 0.5) {
        let s = `<g id="layer-buildings-fabric" opacity="${op}">`;
        const fc = fillOverride || pal.bldg;
        for (const b of scene.buildings) {
          s += `<path d="${polyPath(b.pts, m2px)}" fill="${fc}" stroke="${pal.bldgStroke}" stroke-width="${strokeW}"/>`;
        }
        return s + `</g>`;
      },
      drawSiteRedline(fillAlpha = 0.18, strokeCol = accentCol, showCrosshair = true) {
        if (styleState.showSiteMarker === false) return "";
        const d = smoothPolyPath(scene.siteBoundary, m2px, 0.22);
        let s = `<g id="layer-site-redline">`;
        s += `<path d="${d}" fill="${strokeCol}" fill-opacity="${fillAlpha}" stroke="#FFFFFF" stroke-width="4.2" stroke-opacity="0.72" stroke-linejoin="round"/>`;
        s += `<path d="${d}" fill="url(#${patId})" stroke="${strokeCol}" stroke-width="2.4" stroke-linejoin="round"/>`;
        if (showCrosshair) {
          let sx = 0, sy = 0;
          scene.siteBoundary.forEach(p => { sx += p[0]; sy += p[1]; });
          const [cxp, cyp] = m2px(sx / scene.siteBoundary.length, sy / scene.siteBoundary.length);
          s += `<circle cx="${cxp.toFixed(1)}" cy="${cyp.toFixed(1)}" r="8" fill="none" stroke="${strokeCol}" stroke-width="1.4"/>`;
          s += `<line x1="${(cxp - 13).toFixed(1)}" y1="${cyp.toFixed(1)}" x2="${(cxp + 13).toFixed(1)}" y2="${cyp.toFixed(1)}" stroke="${strokeCol}" stroke-width="1.2"/>`;
          s += `<line x1="${cxp.toFixed(1)}" y1="${(cyp - 13).toFixed(1)}" x2="${cxp.toFixed(1)}" y2="${(cyp + 13).toFixed(1)}" stroke="${strokeCol}" stroke-width="1.2"/>`;
        }
        return s + `</g>`;
      }
    };

    const innerContent = renderMapContent(baseHelpers);

    // Header & KPI Strip (Top)
    const padX = isWide ? 56 : 68;
    let headerSvg = "";
    if (styleState.showLabels !== false) {
      let kpiSvg = "";
      kpis.slice(0, 4).forEach((k, idx) => {
        const kx = isWide ? (620 + idx * 195) : (padX + idx * 212);
        const ky = isWide ? 62 : 162;
        if (idx > 0) kpiSvg += `<line x1="${kx - 16}" y1="${ky - 20}" x2="${kx - 16}" y2="${ky + 12}" stroke="${mutedCol}" stroke-opacity="0.3"/>`;
        kpiSvg += `<text x="${kx}" y="${ky - 3}" fill="${inkCol}" font-size="${isWide ? 20 : 21}" font-weight="800">${esc(k.val)}</text>`;
        kpiSvg += `<text x="${kx}" y="${ky + 13}" fill="${mutedCol}" font-size="10.5" letter-spacing="0.4">${esc(k.label)}</text>`;
      });

      headerSvg = `<g id="layer-header-kpis">
        <text x="${padX}" y="${isWide ? 42 : 66}" fill="${mutedCol}" font-size="11" font-weight="600" letter-spacing="1.6">${esc((eyebrow || "SITE ANALYSIS").toUpperCase())}</text>
        <text x="${padX}" y="${isWide ? 74 : 102}" fill="${inkCol}" font-size="${isWide ? 26 : 28}" font-weight="800">${esc(title)} <tspan fill="${accentCol}">· ${esc(scene.meta.name.split("·")[0])}</tspan></text>
        <text x="${padX}" y="${isWide ? 96 : 124}" fill="${mutedCol}" font-size="11" letter-spacing="1.2">${esc(subtitle || `R ${radiusM} M · ${scene.meta.lat.toFixed(4)}°N, ${scene.meta.lng.toFixed(4)}°E`)}</text>
        ${kpiSvg}
        <!-- Minimalist Spearhead North Arrow -->
        <g transform="translate(${W - padX - 10}, ${isWide ? 64 : 88})">
          <line x1="0" y1="16" x2="0" y2="-16" stroke="${inkCol}" stroke-width="1.5"/>
          <polygon points="0,-20 5,-6 0,-10 -5,-6" fill="${inkCol}"/>
          <text x="0" y="29" fill="${inkCol}" font-size="11" font-weight="700" text-anchor="middle">北</text>
        </g>
      </g>`;
    }

    // Footer Scale Bar & Multi-Column Legend
    let footerSvg = "";
    if (styleState.showLabels !== false) {
      const hasTb = styleState.frame === "titleblock";
      const fy = isWide ? (hasTb ? 794 : 828) : (hasTb ? 1044 : 1068);
      const scaleM = radiusM >= 600 ? 250 : 100;
      const scalePx = scaleM * pxPerM;
      let legSvg = "";
      const cols = isWide ? Math.min(6, Math.max(3, legend.length)) : 3;
      const colW = isWide ? 185 : 225;
      const legStartX = isWide ? 310 : padX;
      const legStartY = isWide ? fy + 6 : fy + 38;

      legend.slice(0, 6).forEach((item, idx) => {
        const c = idx % cols, r = Math.floor(idx / cols);
        const lx = legStartX + c * colW;
        const ly = legStartY + r * 24;
        if (item.line) {
          legSvg += `<line x1="${lx}" y1="${ly - 4}" x2="${lx + 20}" y2="${ly - 4}" stroke="${item.color}" stroke-width="${item.w || 3}" ${item.dash ? `stroke-dasharray="${item.dash}"` : ""}/>`;
        } else {
          legSvg += `<rect x="${lx}" y="${ly - 10}" width="14" height="10" rx="2" fill="${item.color}" fill-opacity="${item.op || 0.9}" stroke="${inkCol}" stroke-opacity="0.15"/>`;
        }
        legSvg += `<text x="${lx + 22}" y="${ly}" fill="${inkCol}" font-size="11" font-weight="600">${esc(item.label)}${item.pct ? ` <tspan fill="${mutedCol}" font-weight="400">${esc(item.pct)}</tspan>` : ""}</text>`;
      });

      footerSvg = `<g id="layer-scale-legend-footer">
        ${!customFullCanvas ? `
        <g transform="translate(${padX}, ${fy})">
          <rect x="0" y="0" width="${(scalePx / 2).toFixed(1)}" height="4.5" fill="${inkCol}"/>
          <rect x="${(scalePx / 2).toFixed(1)}" y="0" width="${(scalePx / 2).toFixed(1)}" height="4.5" fill="none" stroke="${inkCol}" stroke-width="1"/>
          <text x="0" y="-6" fill="${mutedCol}" font-size="10" font-weight="600">0</text>
          <text x="${scalePx.toFixed(1)}" y="-6" fill="${mutedCol}" font-size="10" font-weight="600" text-anchor="end">${scaleM} m</text>
        </g>` : ""}
        ${legSvg}
        <text x="${W - padX}" y="${H - 22}" fill="${mutedCol}" font-size="9.5" text-anchor="end" letter-spacing="0.6">LANDNAP STUDIO · © OPENSTREETMAP / GOOGLE EARTH HYBRID / NASA POWER</text>
      </g>`;
    }

    // Optional Titleblock / Architectural Frame Borders
    let borderSvg = "";
    if (styleState.frame === "thin") {
      borderSvg = `<rect x="24" y="24" width="${W - 48}" height="${H - 48}" fill="none" stroke="${inkCol}" stroke-width="1.2" stroke-opacity="0.5"/>`;
    } else if (styleState.frame === "double") {
      borderSvg = `<rect x="20" y="20" width="${W - 40}" height="${H - 40}" fill="none" stroke="${inkCol}" stroke-width="1.8" stroke-opacity="0.7"/>
                   <rect x="27" y="27" width="${W - 54}" height="${H - 54}" fill="none" stroke="${inkCol}" stroke-width="0.7" stroke-opacity="0.45"/>`;
    } else if (styleState.frame === "titleblock") {
      borderSvg = `<g id="layer-titleblock" stroke="${inkCol}" stroke-opacity="0.65" fill="none">
        <rect x="22" y="22" width="${W - 44}" height="${H - 44}" stroke-width="1.5"/>
        <line x1="22" y1="${H - 52}" x2="${W - 22}" y2="${H - 52}" stroke-width="1"/>
        <text x="38" y="${H - 31}" fill="${inkCol}" stroke="none" font-size="10.5" font-weight="700">PROJECT: ${esc(scene.meta.name)}  |  DRAWING: ${esc(title)}  |  SITE AREA: ${scene.meta.siteAreaMu} 亩 (${scene.meta.siteAreaM2} m²)</text>
      </g>`;
    }

    // Optional Paper Grain Overlay
    const grainSvg = styleState.grain
      ? `<rect width="${W}" height="${H}" fill="url(#grainPat_${diagId})" opacity="0.06" pointer-events="none"/>`
      : "";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="font-family:${esc(fontFam)};">
      <defs>
        <clipPath id="${clipId}">${clipShapeSvg}</clipPath>
        <pattern id="${patId}" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
          <line x1="0" y1="0" x2="0" y2="8" stroke="${accentCol}" stroke-width="1" stroke-opacity="0.32"/>
        </pattern>
        ${styleState.grain ? `<pattern id="grainPat_${diagId}" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.7" fill="${inkCol}"/><circle cx="4" cy="4" r="0.6" fill="${inkCol}"/></pattern>` : ""}
      </defs>
      <rect id="layer-paper-bg" width="${W}" height="${H}" fill="${paperCol}"/>
      ${customFullCanvas ? `<g id="layer-custom-canvas">${innerContent}</g>` : `
      <g id="layer-map-clipped" clip-path="url(#${clipId})">
        <rect x="0" y="0" width="${W}" height="${H}" fill="${mapBgCol}"/>
        ${satSvg}
        ${innerContent}
      </g>
      ${frameOutlineSvg}`}
      ${headerSvg}
      ${footerSvg}
      ${borderSvg}
      ${grainSvg}
    </svg>`;
  }

  // === VECTOR & RASTER EXPORTERS (Layered SVG / HiDPI PNG / Print PDF / Laser-Cut DXF) ===
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function exportSvgFile(svgString, filename) {
    const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + svgString], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, filename.endsWith(".svg") ? filename : filename + ".svg");
  }

  function exportPngFile(svgString, filename, scale = 2) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgString, "image/svg+xml");
    const svgEl = doc.documentElement;
    const w = parseFloat(svgEl.getAttribute("width") || "1000");
    const h = parseFloat(svgEl.getAttribute("height") || "1200");
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const cvs = document.createElement("canvas");
      cvs.width = w * scale; cvs.height = h * scale;
      const ctx = cvs.getContext("2d");
      ctx.drawImage(img, 0, 0, cvs.width, cvs.height);
      URL.revokeObjectURL(url);
      cvs.toBlob(pngBlob => downloadBlob(pngBlob, filename.endsWith(".png") ? filename : filename + ".png"), "image/png");
    };
    img.src = url;
  }

  function exportPrintPdf(svgStrings, title) {
    const win = window.open("", "_blank");
    if (!win) { alert("请允许浏览器弹出打印窗口以导出矢量 PDF"); return; }
    const firstIsWide = svgStrings[0] && svgStrings[0].includes('width="1600"');
    win.document.write(`<!DOCTYPE html><html><head><title>${esc(title)}</title>
      <style>
        @page { size: ${firstIsWide ? "16in 9in" : "A3 portrait"}; margin: 0; }
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { background: #fff; }
        .page { page-break-after: always; width: 100vw; height: 100vh; display: flex; align-items: center; justify-content: center; }
        .page:last-child { page-break-after: auto; }
        svg { width: 100%; height: 100%; }
      </style></head><body>
      ${svgStrings.map(s => `<div class="page">${s}</div>`).join("")}
      <script>setTimeout(() => { window.print(); }, 450);<\/script>
    </body></html>`);
    win.document.close();
  }

  // Export Real Layered AutoCAD / Laser-Cutting DXF (BUILDINGS, ROADS, WATER, CONTOURS, SITE_REDLINE)
  function exportLaserDxf(scene, filename) {
    let dxf = "0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n6\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n";
    function addLwPoly(pts, layer, closed, elev = 0) {
      if (!pts || pts.length < 2) return;
      dxf += `0\nLWPOLYLINE\n8\n${layer}\n90\n${pts.length}\n70\n${closed ? 1 : 0}\n38\n${elev}\n`;
      for (const p of pts) dxf += `10\n${p[0].toFixed(3)}\n20\n${(-p[1]).toFixed(3)}\n`;
    }
    addLwPoly(scene.siteBoundary, "SITE_REDLINE", true, 0);
    for (const b of scene.buildings) addLwPoly(b.pts, "BUILDINGS", true, b.height || 10);
    for (const r of scene.roads) addLwPoly(r.pts, "ROADS_R" + r.rank, false, 0);
    for (const wp of scene.waterPolys) addLwPoly(wp.pts, "WATER", true, 0);
    for (const ww of scene.waterways) addLwPoly(ww.pts, "WATERWAY", false, 0);
    for (const g of scene.greens) addLwPoly(g.pts, "GREEN_PARKS", true, 0);
    if (scene.terrain && scene.terrain.contours) {
      for (const c of scene.terrain.contours) {
        for (const seg of c.segs) addLwPoly(seg, "CONTOURS", false, c.elev);
      }
    }
    dxf += "0\nENDSEC\n0\nEOF\n";
    downloadBlob(new Blob([dxf], { type: "application/dxf" }), filename || "site_lasercut_model.dxf");
  }

  NS.composeSheetSvg = composeSheetSvg;
  NS.smoothPolyPath = smoothPolyPath;
  NS.polyPath = polyPath;
  NS.linePath = linePath;
  NS.createIsoProjector = createIsoProjector;
  NS.svgExtrudedPrism = svgExtrudedPrism;
  NS.shadeHex = shadeHex;
  NS.exportSvgFile = exportSvgFile;
  NS.exportPngFile = exportPngFile;
  NS.exportPrintPdf = exportPrintPdf;
  NS.exportLaserDxf = exportLaserDxf;
})(window.LandNap);
