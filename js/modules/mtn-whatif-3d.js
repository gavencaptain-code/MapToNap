window.LandNap = window.LandNap || {};

(function (NS) {
  // ============================================================================
  // 1:1 MAPTONAP STUDY 08 "WHAT IF?" INTERACTIVE 3D WHITE-CLAY MASSING ENGINE
  // Orbit (Left-Drag) · Tilt · Pan (Shift/Right-Drag) · Zoom (Wheel) · 3D Pick!
  // Zero External CDN Dependencies · Native 2x Retina Crisp Architectural Edges
  // ============================================================================

  function createCamera(radiusM) {
    return {
      yaw: -0.35,       // natural South-looking-North perspective matching 2D map orientation
      pitch: 0.68,      // sculptural architectural 3D perspective angle matching MapToNap!
      zoom: 1.48,       // hero framing covering full 600m square/circle model cleanly
      panX: 0,
      panY: 8,
      dist: radiusM * 2.25,
      fov: 0.68
    };
  }

  // Exact 3D perspective camera basis (+X East -> Screen Right, -Y North -> Screen Up, +Z Height -> Up)
  function buildCameraMath(cam, w, h, radiusM) {
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const d = cam.dist / cam.zoom;

    // Camera eye in world meters (+X East, +Y South, +Z Up)
    const ex = cam.panX + d * cp * sy;
    const ey = cam.panY + d * cp * cy;
    const ez = d * sp;

    // Forward unit vector (eye -> target)
    const fx = -cp * sy, fy = -cp * cy, fz = -sp;
    // Right unit vector: at yaw=0 facing North (fx=0, fy=-cp), Right MUST be East (+1, 0, 0)
    const rLen = Math.hypot(fy, fx) || 1;
    const rx = -fy / rLen, ry = fx / rLen, rz = 0;
    // Camera Up = forward x right (guarantees orthogonal unit vector with uz = +cp > 0!)
    const ux = fy * rz - fz * ry;
    const uy = fz * rx - fx * rz;
    const uz = fx * ry - fy * rx;

    const focal = Math.min(w, h) * 1.12;
    const cx = w * 0.5, cyS = h * 0.54;

    function project(wx, wy, wz) {
      const dx = wx - ex, dy = wy - ey, dz = wz - ez;
      const vx = dx * rx + dy * ry + dz * rz;
      const vy = dx * ux + dy * uy + dz * uz;
      const vz = dx * fx + dy * fy + dz * fz;
      if (vz < 8) return null;
      const s = focal / vz;
      return [cx + vx * s, cyS - vy * s, vz];
    }

    // Analytical ray-plane intersection with ground Z = 0
    function screenToGround(sx, syS) {
      const nx = (sx - cx) / focal;
      const ny = -(syS - cyS) / focal;
      const rdx = fx + nx * rx + ny * ux;
      const rdy = fy + nx * ry + ny * uy;
      const rdz = fz + nx * rz + ny * uz;
      if (Math.abs(rdz) < 1e-5) return [cam.panX, cam.panY];
      const t = -ez / rdz;
      if (t <= 0) return [cam.panX, cam.panY];
      return [ex + rdx * t, ey + rdy * t];
    }

    return { ex, ey, ez, fx, fy, fz, rx, ry, rz, ux, uy, uz, focal, project, screenToGround };
  }

  // Exact Sutherland-Hodgman 2D Polygon Box Clipper (prevents sheared riverbanks near tile/baseplate boundaries!)
  function clipPolyToBox(pts, lim) {
    if (!pts || pts.length < 3) return [];
    const edges = [
      { inside: p => p[0] >= -lim, intersect: (a, b) => { const t = (-lim - a[0]) / ((b[0] - a[0]) || 1e-9); return [-lim, a[1] + (b[1] - a[1]) * t]; } },
      { inside: p => p[0] <= lim,  intersect: (a, b) => { const t = (lim - a[0]) / ((b[0] - a[0]) || 1e-9);  return [lim,  a[1] + (b[1] - a[1]) * t]; } },
      { inside: p => p[1] >= -lim, intersect: (a, b) => { const t = (-lim - a[1]) / ((b[1] - a[1]) || 1e-9); return [a[0] + (b[0] - a[0]) * t, -lim]; } },
      { inside: p => p[1] <= lim,  intersect: (a, b) => { const t = (lim - a[1]) / ((b[1] - a[1]) || 1e-9);  return [a[0] + (b[0] - a[0]) * t, lim]; } }
    ];
    let output = pts;
    for (const edge of edges) {
      if (!output.length) return [];
      const input = output;
      output = [];
      let S = input[input.length - 1];
      for (const E of input) {
        if (edge.inside(E)) {
          if (!edge.inside(S)) output.push(edge.intersect(S, E));
          output.push(E);
        } else if (edge.inside(S)) {
          output.push(edge.intersect(S, E));
        }
        S = E;
      }
    }
    return output;
  }

  function drawClippedTri(ctx, img, s0, s1, s2, uv0, uv1, uv2) {
    const denom = uv0[0] * (uv1[1] - uv2[1]) + uv1[0] * (uv2[1] - uv0[1]) + uv2[0] * (uv0[1] - uv1[1]);
    if (Math.abs(denom) < 1e-5) return;
    // Slight 0.65px centroid expansion suppresses sub-pixel hairlines between adjacent mesh triangles
    const mx = (s0[0] + s1[0] + s2[0]) / 3, my = (s0[1] + s1[1] + s2[1]) / 3;
    const exp = p => {
      const dx = p[0] - mx, dy = p[1] - my, d = Math.hypot(dx, dy) || 1;
      return [p[0] + (dx / d) * 0.65, p[1] + (dy / d) * 0.65];
    };
    const e0 = exp(s0), e1 = exp(s1), e2 = exp(s2);
    const a = (s0[0] * (uv1[1] - uv2[1]) + s1[0] * (uv2[1] - uv0[1]) + s2[0] * (uv0[1] - uv1[1])) / denom;
    const c = (s0[0] * (uv2[0] - uv1[0]) + s1[0] * (uv0[0] - uv2[0]) + s2[0] * (uv1[0] - uv0[0])) / denom;
    const e = (s0[0] * (uv1[0] * uv2[1] - uv2[0] * uv1[1]) + s1[0] * (uv2[0] * uv0[1] - uv0[0] * uv2[1]) + s2[0] * (uv0[0] * uv1[1] - uv1[0] * uv0[1])) / denom;
    const b = (s0[1] * (uv1[1] - uv2[1]) + s1[1] * (uv2[1] - uv0[1]) + s2[1] * (uv0[1] - uv1[1])) / denom;
    const d = (s0[1] * (uv2[0] - uv1[0]) + s1[1] * (uv0[0] - uv2[0]) + s2[1] * (uv1[0] - uv0[0])) / denom;
    const f = (s0[1] * (uv1[0] * uv2[1] - uv2[0] * uv1[1]) + s1[1] * (uv2[0] * uv0[1] - uv0[0] * uv2[1]) + s2[1] * (uv0[0] * uv1[1] - uv1[0] * uv0[1])) / denom;
    const tr = ctx.getTransform();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(e0[0], e0[1]); ctx.lineTo(e1[0], e1[1]); ctx.lineTo(e2[0], e2[1]);
    ctx.closePath();
    ctx.clip();
    ctx.setTransform(
      tr.a * a + tr.c * b, tr.b * a + tr.d * b,
      tr.a * c + tr.c * d, tr.b * c + tr.d * d,
      tr.a * e + tr.c * f + tr.e, tr.b * e + tr.d * f + tr.f
    );
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function drawTexturedGround3D(ctx, img, cm, diskR, rasterRadM, alpha = 0.92) {
    if (!img || !rasterRadM) return;
    const N = 10;
    const span = diskR * 1.04;
    const iw = img.naturalWidth || img.width || 1800;
    const ih = img.naturalHeight || img.height || 1800;
    const pts = [];
    const uvs = [];
    for (let gy = 0; gy <= N; gy++) {
      const rowP = [], rowU = [];
      const wy = -span + (2 * span * gy) / N;
      const v = ((wy / rasterRadM) * 0.5 + 0.5) * ih;
      for (let gx = 0; gx <= N; gx++) {
        const wx = -span + (2 * span * gx) / N;
        const u = ((wx / rasterRadM) * 0.5 + 0.5) * iw;
        rowP.push(cm.project(wx, wy, 0));
        rowU.push([u, v]);
      }
      pts.push(rowP);
      uvs.push(rowU);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        const p00 = pts[gy][gx], p10 = pts[gy][gx + 1], p01 = pts[gy + 1][gx], p11 = pts[gy + 1][gx + 1];
        const u00 = uvs[gy][gx], u10 = uvs[gy][gx + 1], u01 = uvs[gy + 1][gx], u11 = uvs[gy + 1][gx + 1];
        if (p00 && p10 && p11) drawClippedTri(ctx, img, p00, p10, p11, u00, u10, u11);
        if (p00 && p11 && p01) drawClippedTri(ctx, img, p00, p11, p01, u00, u11, u01);
      }
    }
    ctx.restore();
  }

  function pointInPoly2D(px, py, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
      const hit = ((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function pill3D(ctx, text, x, y, bg = "#ffffff", fg = "#18181b", border = "rgba(0,0,0,0.18)") {
    ctx.save();
    ctx.font = "700 10.5px Inter, 'Noto Sans SC', sans-serif";
    const tw = ctx.measureText(text).width;
    const bw = tw + 16, bh = 21;
    const rx = x - bw / 2, ry = y - bh / 2;
    ctx.shadowColor = "rgba(0,0,0,0.16)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(rx, ry, bw, bh, 10.5); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 1.1; ctx.stroke(); }
    ctx.fillStyle = fg; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function drawPoly3D(ctx, pts3, proj, fill, stroke, lw = 0.7, dash = null) {
    const sp = [];
    for (let i = 0; i < pts3.length; i++) {
      const p = proj(pts3[i][0], pts3[i][1], pts3[i][2]);
      if (!p) return null;
      sp.push(p);
    }
    ctx.beginPath();
    for (let i = 0; i < sp.length; i++) i ? ctx.lineTo(sp[i][0], sp[i][1]) : ctx.moveTo(sp[i][0], sp[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) {
      if (dash) ctx.setLineDash(dash);
      ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
      if (dash) ctx.setLineDash([]);
    }
    return sp;
  }

  // Reusable offscreen shadow buffer for uniform matte 3D cast shadows (eliminates quad self-overlap double-banding!)
  const sh3dCvs = document.createElement("canvas");
  const sh3dCtx = sh3dCvs.getContext("2d");

  function renderWhatIf3D(ctx, w, h, opts) {
    const {
      scene, roadGraph, bldgBounds, cam, sc, cropShape, radiusM,
      sp, lens, selBldg, hoverBldg, getBlockOuter, hitCacheOut,
      showHint, grainOn, grainPat, titleMain, titleSub, DM,
      baseLayer = "vector", streetImg = null, satImg = null
    } = opts;

    const cm = buildCameraMath(cam, w, h, radiusM);
    const diskR = radiusM;
    const inBaseplate = (x, y, margin = 1.0) => (
      cropShape === "square"
        ? (Math.abs(x) <= diskR * margin && Math.abs(y) <= diskR * margin)
        : (Math.hypot(x, y) <= diskR * margin)
    );

    // Clear pure crisp white architectural studio background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, w, h);

    // Build ground boundary clip polygon in 3D perspective (Circular disk OR Square ground pad!)
    const baseClipPts = [];
    if (cropShape === "square") {
      const s = diskR;
      const steps = 16;
      for (let i = 0; i < steps; i++) baseClipPts.push([-s + (2 * s * i) / steps, -s, 0]);
      for (let i = 0; i < steps; i++) baseClipPts.push([s, -s + (2 * s * i) / steps, 0]);
      for (let i = 0; i < steps; i++) baseClipPts.push([s - (2 * s * i) / steps, s, 0]);
      for (let i = 0; i < steps; i++) baseClipPts.push([-s, s - (2 * s * i) / steps, 0]);
    } else {
      for (let i = 0; i < 84; i++) {
        const a = (i / 84) * Math.PI * 2;
        baseClipPts.push([Math.cos(a) * diskR, Math.sin(a) * diskR, 0]);
      }
    }

    // Project ground disk & clip ground features cleanly inside the 3D circular/square architectural baseplate
    ctx.save();
    const diskScreen = drawPoly3D(ctx, baseClipPts, cm.project, "#fbfbfa", "#d4d4d8", 1.1);
    if (diskScreen) {
      ctx.save();
      ctx.beginPath();
      diskScreen.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.closePath();
      ctx.clip();

      const wLim = diskR * 1.06;
      const hasRaster = (baseLayer === "street" && streetImg) || (baseLayer === "sat" && satImg);

      if (hasRaster) {
        const img = baseLayer === "street" ? streetImg : satImg;
        drawTexturedGround3D(ctx, img, cm, diskR, scene.googleRasterRadiusM || radiusM, baseLayer === "street" ? 0.94 : 0.88);
      } else {
        // 1. Parks on 3D Ground Plane (exact Sutherland-Hodgman clipped polygons + inner holes!)
        for (const pk of scene.parks) {
          if (!pk.outer || pk.outer.length < 3) continue;
          const clippedOuter = clipPolyToBox(pk.outer, wLim);
          if (clippedOuter.length < 3) continue;
          const outerS = [];
          for (const p of clippedOuter) {
            const pr = cm.project(p[0], p[1], 0);
            if (pr) outerS.push(pr);
          }
          if (outerS.length < 3) continue;
          ctx.beginPath();
          outerS.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
          ctx.closePath();
          if (pk.inners && pk.inners.length) {
            for (const inn of pk.inners) {
              const clippedIn = clipPolyToBox(inn, wLim);
              const is = [];
              for (const p of clippedIn) {
                const pr = cm.project(p[0], p[1], 0);
                if (pr) is.push(pr);
              }
              if (is.length >= 3) {
                is.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
                ctx.closePath();
              }
            }
          }
          ctx.fillStyle = "#97b687";
          ctx.fill("evenodd");
          ctx.strokeStyle = "#84a474";
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }

        // 2. Water Polygons on 3D Ground Plane (exact Sutherland-Hodgman box clip prevents diagonal riverbank shear!)
        for (const wp of scene.waterPolys) {
          const clippedOuter = clipPolyToBox(wp.outer, wLim);
          if (clippedOuter.length < 3) continue;
          const outerS = [];
          for (const p of clippedOuter) {
            const pr = cm.project(p[0], p[1], 0);
            if (pr) outerS.push(pr);
          }
          if (outerS.length < 3) continue;
          ctx.beginPath();
          outerS.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
          ctx.closePath();
          if (wp.inners) {
            for (const inn of wp.inners) {
              const clippedIn = clipPolyToBox(inn, wLim);
              const is = [];
              for (const p of clippedIn) {
                const pr = cm.project(p[0], p[1], 0);
                if (pr) is.push(pr);
              }
              if (is.length >= 3) {
                is.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
                ctx.closePath();
              }
            }
          }
          ctx.fillStyle = "#7f9db9";
          ctx.fill("evenodd");
        }

        // 2b. Linear Waterways (canals / creeks / narrow river channels bridging across narrow segments!)
        if (scene.waterways && scene.waterways.length) {
          ctx.save();
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          for (const ww of scene.waterways) {
            if (!ww.pts || ww.pts.length < 2) continue;
            const wWidthM = ww.cls === "river" ? 16 : ww.cls === "canal" ? 10 : 5.5;
            for (let i = 1; i < ww.pts.length; i++) {
              const a = ww.pts[i - 1], b = ww.pts[i];
              if (!inBaseplate(a[0], a[1], 1.15) && !inBaseplate(b[0], b[1], 1.15)) continue;
              const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
              const steps = Math.max(1, Math.ceil(segLen / 28));
              for (let s = 0; s < steps; s++) {
                const f0 = s / steps, f1 = (s + 1) / steps;
                const p0 = cm.project(a[0] + (b[0] - a[0]) * f0, a[1] + (b[1] - a[1]) * f0, 0);
                const p1 = cm.project(a[0] + (b[0] - a[0]) * f1, a[1] + (b[1] - a[1]) * f1, 0);
                if (!p0 || !p1) continue;
                const zMid = Math.max(40, (p0[2] + p1[2]) * 0.5);
                ctx.beginPath();
                ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
                ctx.strokeStyle = "#7f9db9";
                ctx.lineWidth = Math.max(2.2, (wWidthM * cm.focal) / zMid);
                ctx.stroke();
              }
            }
          }
          ctx.restore();
        }

        // 3. Crisp Architectural Road Lines & Bridge Deck Stripes on 3D Ground Plane (keep square-corner roads!)
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        for (const r of scene.roads) {
          if (!r.pts || r.pts.length < 2) continue;
          const mid = r.pts[r.pts.length >> 1];
          if (!inBaseplate(mid[0], mid[1], 1.16)) continue;
          ctx.beginPath();
          let started = false;
          for (const p of r.pts) {
            const pr = cm.project(p[0], p[1], 0);
            if (!pr) continue;
            if (!started) { ctx.moveTo(pr[0], pr[1]); started = true; } else ctx.lineTo(pr[0], pr[1]);
          }
          if (!started) continue;
          ctx.strokeStyle = r.rank <= 2 ? "rgba(218, 220, 226, 0.95)" : "rgba(228, 230, 234, 0.85)";
          ctx.lineWidth = r.rank <= 2 ? 2.4 : 1.0;
          ctx.stroke();
        }
      }

      // 4. Active Evaluation Lens Ground Overlay (Walk / View)
      if (lens === "walk" && DM) {
        const startId = DM.findNearestNode(roadGraph, 0, 0, sc.closedEdges);
        const dj = DM.runDijkstra(roadGraph, startId, 460, sc.closedEdges);
        ctx.save(); ctx.lineCap = "round";
        for (const e of roadGraph.edges) {
          if (e.isStitch || Math.min(dj.dist[e.a], dj.dist[e.b]) > 460) continue;
          const p0 = cm.project(e.x0, e.y0, 0.2), p1 = cm.project(e.x1, e.y1, 0.2);
          if (!p0 || !p1) continue;
          ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
          ctx.strokeStyle = "rgba(186, 62, 48, 0.65)"; ctx.lineWidth = e.rank <= 2 ? 2.6 : 1.3; ctx.stroke();
        }
        ctx.restore();
      } else if (lens === "view" && DM) {
        const dynBounds = bldgBounds.filter(bb => sc.bldgOverrides[bb.idx] !== 0);
        sc.newBlocks.forEach((nb, ni) => {
          const pts = getBlockOuter(nb);
          dynBounds.push({ idx: 9000 + ni, b: { outer: pts }, minX: nb.cx - nb.w, maxX: nb.cx + nb.w, minY: nb.cy - nb.d, maxY: nb.cy + nb.d });
        });
        const vIso = DM.computeIsovist1080(cam.panX, cam.panY, dynBounds, [], [], 340, 220);
        drawPoly3D(ctx, vIso.poly.map(p => [p[0], p[1], 0.2]), cm.project, "rgba(229, 83, 75, 0.22)", "rgba(229, 57, 53, 0.6)", 1.1);
      }

      // 5. Real-Time Projected 3D Sun Shadows on Ground Plane (Soft Architectural Grey!)
      const hasSun = sp && sp.altDeg > 3;
      let shDx = 0, shDy = 0;
      if (hasSun) {
        const oppRad = (((sp.azDeg + 180) % 360) * Math.PI) / 180;
        const cotAlt = 1 / Math.tan((Math.max(8, sp.altDeg) * Math.PI) / 180);
        shDx = Math.sin(oppRad) * cotAlt;
        shDy = -Math.cos(oppRad) * cotAlt;
      }

      // Gather visible buildings & new blocks inside baseplate (keep full square corners in square mode!)
      const items = [];
      for (let i = 0; i < scene.buildings.length; i++) {
        const b = scene.buildings[i];
        if (!inBaseplate(b.cx, b.cy, 1.0)) continue;
        const ovF = sc.bldgOverrides[i];
        const isDemolished = ovF === 0;
        const hM = isDemolished ? (b.height || 15) : (ovF != null ? Math.max(3.2, ovF * 3.2) : (b.height || 14));
        const distCam = (b.cx - cm.ex) * cm.fx + (b.cy - cm.ey) * cm.fy;
        items.push({
          type: "bldg", idx: i, outer: b.outer, inners: b.inners || [],
          cx: b.cx, cy: b.cy, hM, distCam, isDemolished,
          isEdited: ovF != null && ovF !== 0,
          isSelected: i === selBldg, isHovered: i === hoverBldg,
          name: b.name || ""
        });
      }
      sc.newBlocks.forEach((nb, ni) => {
        const outer = getBlockOuter(nb);
        const hM = Math.max(3.2, nb.floors * 3.2);
        const distCam = (nb.cx - cm.ex) * cm.fx + (nb.cy - cm.ey) * cm.fy;
        items.push({ type: "new", idx: 10000 + ni, outer, inners: [], cx: nb.cx, cy: nb.cy, hM, distCam, floors: nb.floors });
      });
      sc.trees.forEach((tr, ti) => {
        const distCam = (tr.x - cm.ex) * cm.fx + (tr.y - cm.ey) * cm.fy;
        items.push({ type: "tree", idx: 20000 + ti, x: tr.x, y: tr.y, r: tr.r, sp: tr.sp, distCam });
      });

      // Draw Ground Sun Shadows FIRST via offscreen scratchpad at uniform alpha=0.24 (zero quad double-banding!)
      if (hasSun && (lens === "sun" || lens === "tree")) {
        const dpr3 = (ctx.getTransform && ctx.getTransform().a) || 1;
        const pw = Math.max(1, Math.round(w * dpr3)), ph = Math.max(1, Math.round(h * dpr3));
        if (sh3dCvs.width !== pw || sh3dCvs.height !== ph) { sh3dCvs.width = pw; sh3dCvs.height = ph; }
        sh3dCtx.setTransform(dpr3, 0, 0, dpr3, 0, 0);
        sh3dCtx.clearRect(0, 0, w, h);
        sh3dCtx.fillStyle = "#222a38";
        for (const it of items) {
          if (it.type === "tree" || it.isDemolished) continue;
          const sx = Math.max(-120, Math.min(120, shDx * it.hM));
          const sy = Math.max(-120, Math.min(120, shDy * it.hM));
          const out = it.outer;
          for (let k = 0; k < out.length; k++) {
            const p0 = out[k], p1 = out[(k + 1) % out.length];
            const q0 = cm.project(p0[0], p0[1], 0), q1 = cm.project(p1[0], p1[1], 0);
            const q2 = cm.project(p1[0] + sx, p1[1] + sy, 0), q3 = cm.project(p0[0] + sx, p0[1] + sy, 0);
            if (!q0 || !q1 || !q2 || !q3) continue;
            sh3dCtx.beginPath();
            sh3dCtx.moveTo(q0[0], q0[1]); sh3dCtx.lineTo(q1[0], q1[1]); sh3dCtx.lineTo(q2[0], q2[1]); sh3dCtx.lineTo(q3[0], q3[1]);
            sh3dCtx.closePath(); sh3dCtx.fill();
          }
          // Shifted roof footprint shadow
          sh3dCtx.beginPath();
          let ok = true;
          for (let k = 0; k < out.length; k++) {
            const pr = cm.project(out[k][0] + sx, out[k][1] + sy, 0);
            if (!pr) { ok = false; break; }
            k ? sh3dCtx.lineTo(pr[0], pr[1]) : sh3dCtx.moveTo(pr[0], pr[1]);
          }
          if (ok) { sh3dCtx.closePath(); sh3dCtx.fill(); }
        }
        ctx.save();
        ctx.globalAlpha = 0.24;
        ctx.drawImage(sh3dCvs, 0, 0, w, h);
        ctx.restore();
      }

      // Draw Tree Ground Shade Contours (Exact MapToNap 2h & 4h Green Shade Contours!)
      for (const tr of sc.trees) {
        const sdx = hasSun ? shDx * tr.r * 1.4 : tr.r * 0.6;
        const sdy = hasSun ? shDy * tr.r * 1.4 : -tr.r * 0.7;
        for (const mult of [1.85, 1.25]) {
          const ring = [];
          for (let k = 0; k < 20; k++) {
            const a = (k / 20) * Math.PI * 2;
            ring.push([tr.x + sdx * (mult * 0.55) + Math.cos(a) * tr.r * mult, tr.y + sdy * (mult * 0.55) + Math.sin(a) * tr.r * mult, 0.15]);
          }
          drawPoly3D(ctx, ring, cm.project, lens === "tree" ? "rgba(56, 152, 76, 0.24)" : "rgba(56, 152, 76, 0.15)", "rgba(44, 128, 62, 0.65)", 0.9);
        }
      }

      // Draw Closed Streets on 3D Ground Plane (Bold Red Dashed Ribbon + "关闭" Pill)
      for (const eIdx of sc.closedEdges) {
        const e = roadGraph.edges[eIdx];
        if (!e) continue;
        const p0 = cm.project(e.x0, e.y0, 0.4), p1 = cm.project(e.x1, e.y1, 0.4);
        if (!p0 || !p1) continue;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 6.5; ctx.stroke();
        ctx.strokeStyle = "#e53935"; ctx.lineWidth = 3.8; ctx.setLineDash([6, 4]); ctx.stroke();
        ctx.restore();
        pill3D(ctx, `关闭${e.name ? " · " + e.name.slice(0, 10) : ""}`, (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5 - 14, "#e53935", "#ffffff", null);
      }

      ctx.restore(); // end ground disk clip so tall buildings rise proudly ABOVE the circular horizon rim!
    }

    // 6. Painter's Sort All 3D Objects Back-to-Front (Farthest distCam First!)
    // Collect visible items again for clean back-to-front 3D extrusion
    const drawList = [];
    for (let i = 0; i < scene.buildings.length; i++) {
      const b = scene.buildings[i];
      if (Math.hypot(b.cx, b.cy) > diskR * 0.99) continue;
      const ovF = sc.bldgOverrides[i];
      const isDemolished = ovF === 0;
      const hM = isDemolished ? (b.height || 15) : (ovF != null ? Math.max(3.2, ovF * 3.2) : (b.height || 14));
      const distCam = (b.cx - cm.ex) * cm.fx + (b.cy - cm.ey) * cm.fy;
      drawList.push({
        type: "bldg", idx: i, outer: b.outer, inners: b.inners || [],
        cx: b.cx, cy: b.cy, hM, distCam, isDemolished,
        isEdited: ovF != null && ovF !== 0,
        isSelected: i === selBldg, isHovered: i === hoverBldg,
        floors: ovF != null ? ovF : (b.floors || 5)
      });
    }
    sc.newBlocks.forEach((nb, ni) => {
      const outer = getBlockOuter(nb);
      const hM = Math.max(3.2, nb.floors * 3.2);
      const distCam = (nb.cx - cm.ex) * cm.fx + (nb.cy - cm.ey) * cm.fy;
      drawList.push({ type: "new", idx: 10000 + ni, outer, inners: [], cx: nb.cx, cy: nb.cy, hM, distCam, floors: nb.floors });
    });
    sc.trees.forEach((tr, ti) => {
      const distCam = (tr.x - cm.ex) * cm.fx + (tr.y - cm.ey) * cm.fy;
      drawList.push({ type: "tree", idx: 20000 + ti, x: tr.x, y: tr.y, r: tr.r, sp: tr.sp, distCam });
    });

    drawList.sort((a, b) => b.distCam - a.distCam);

    // Directional Sun Vector for Architectural White-Clay Facade Shading
    const sunAzR = sp ? (sp.azDeg * Math.PI) / 180 : 2.3;
    const lx = Math.sin(sunAzR), ly = -Math.cos(sunAzR);

    if (hitCacheOut) hitCacheOut.length = 0;

    for (const it of drawList) {
      if (it.type === "tree") {
        // 7 Distinct 3D Architectural Tree Species Models Matching MapToNap!
        const spType = it.sp || "圆冠";
        const base = cm.project(it.x, it.y, 0);
        if (!base) continue;
        const focalPx = Math.min(w, h) * 1.12;

        if (spType === "针叶") {
          // Tiered 3-Level Conical Pine / Spruce Tree
          const tTop = cm.project(it.x, it.y, it.r * 0.7);
          if (!tTop) continue;
          const rPx = Math.max(5.5, (it.r * focalPx) / tTop[2]);
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(tTop[0], tTop[1]);
          ctx.strokeStyle = "#5c4030"; ctx.lineWidth = Math.max(2.0, rPx * 0.22); ctx.lineCap = "round"; ctx.stroke();
          const tiers = [
            { zB: 0.55, zT: 1.75, rw: 0.96, cL: "#4e8a59", cR: "#244e30" },
            { zB: 1.15, zT: 2.40, rw: 0.76, cL: "#5c9b66", cR: "#2a5b38" },
            { zB: 1.75, zT: 3.10, rw: 0.52, cL: "#6eb077", cR: "#346b42" }
          ];
          for (const tr of tiers) {
            const pB = cm.project(it.x, it.y, it.r * tr.zB);
            const pT = cm.project(it.x, it.y, it.r * tr.zT);
            if (!pB || !pT) continue;
            const tw = Math.max(3.5, (it.r * tr.rw * focalPx) / pB[2]);
            const gr = ctx.createLinearGradient(pB[0] - tw, pB[1], pB[0] + tw, pB[1]);
            gr.addColorStop(0, tr.cL); gr.addColorStop(1, tr.cR);
            ctx.beginPath();
            ctx.moveTo(pT[0], pT[1]);
            ctx.lineTo(pB[0] - tw, pB[1]);
            ctx.quadraticCurveTo(pB[0], pB[1] + tw * 0.24, pB[0] + tw, pB[1]);
            ctx.closePath();
            ctx.fillStyle = gr; ctx.fill();
            ctx.strokeStyle = "rgba(22, 48, 28, 0.58)"; ctx.lineWidth = 0.75; ctx.stroke();
          }
        } else if (spType === "柱形") {
          // Tall Ultra-Slim Columnar Italian Cypress / Lombardy Poplar
          const pB = cm.project(it.x, it.y, it.r * 0.45);
          const pM = cm.project(it.x, it.y, it.r * 2.1);
          const pT = cm.project(it.x, it.y, it.r * 3.85);
          if (!pB || !pM || !pT) continue;
          const rw = Math.max(3.8, (it.r * 0.44 * focalPx) / pM[2]);
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(pB[0], pB[1]);
          ctx.strokeStyle = "#5b4232"; ctx.lineWidth = Math.max(1.8, rw * 0.34); ctx.stroke();
          const gr = ctx.createLinearGradient(pM[0] - rw, pM[1], pM[0] + rw, pM[1]);
          gr.addColorStop(0, "#649c68"); gr.addColorStop(0.55, "#3d7345"); gr.addColorStop(1, "#1e4226");
          ctx.beginPath();
          ctx.moveTo(pT[0], pT[1]);
          ctx.bezierCurveTo(pM[0] - rw * 1.15, pT[1] + (pB[1] - pT[1]) * 0.28, pM[0] - rw * 1.1, pB[1] - (pB[1] - pT[1]) * 0.14, pB[0], pB[1]);
          ctx.bezierCurveTo(pM[0] + rw * 1.1, pB[1] - (pB[1] - pT[1]) * 0.14, pM[0] + rw * 1.15, pT[1] + (pB[1] - pT[1]) * 0.28, pT[0], pT[1]);
          ctx.closePath();
          ctx.fillStyle = gr; ctx.fill();
          ctx.strokeStyle = "rgba(20, 44, 24, 0.65)"; ctx.lineWidth = 0.8; ctx.stroke();
        } else if (spType === "白桦") {
          // Silver Birch: Iconic White Striated Bark Trunk + Airy High Ovate Lime-Green Foliage
          const pMid = cm.project(it.x, it.y, it.r * 1.35);
          const pCr = cm.project(it.x, it.y, it.r * 2.15);
          if (!pMid || !pCr) continue;
          const rPx = Math.max(5.5, (it.r * 0.88 * focalPx) / pCr[2]);
          // Pure white slender birch trunk with dark horizontal lenticel bark dashes!
          ctx.save();
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(pMid[0], pMid[1]);
          ctx.strokeStyle = "#f4f4f0"; ctx.lineWidth = Math.max(2.6, rPx * 0.24); ctx.lineCap = "round"; ctx.stroke();
          ctx.strokeStyle = "#52525b"; ctx.lineWidth = Math.max(1.0, rPx * 0.14); ctx.setLineDash([1.6, 3.4]); ctx.stroke();
          ctx.restore();
          // Tall delicate airy light-green double-ovate crown
          const gr = ctx.createRadialGradient(pCr[0] - rPx * 0.28, pCr[1] - rPx * 0.45, 1, pCr[0], pCr[1], rPx * 1.25);
          gr.addColorStop(0, "#ecfccb"); gr.addColorStop(0.55, "#a3d977"); gr.addColorStop(1, "#5c9646");
          ctx.beginPath();
          ctx.ellipse(pCr[0], pCr[1], rPx * 0.82, rPx * 1.22, 0, 0, Math.PI * 2);
          ctx.fillStyle = gr; ctx.fill();
          ctx.strokeStyle = "rgba(62, 108, 44, 0.45)"; ctx.lineWidth = 0.75; ctx.stroke();
        } else if (spType === "开花") {
          // Flowering Cherry / Magnolia: Billowing Multi-Lobe Pink Blossom Clusters
          const pTr = cm.project(it.x, it.y, it.r * 0.95);
          const pCr = cm.project(it.x, it.y, it.r * 1.55);
          if (!pTr || !pCr) continue;
          const rPx = Math.max(6.0, (it.r * 1.05 * focalPx) / pCr[2]);
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(pTr[0], pTr[1]);
          ctx.strokeStyle = "#61423a"; ctx.lineWidth = Math.max(2.0, rPx * 0.22); ctx.lineCap = "round"; ctx.stroke();
          // 3 billowing blossom clouds
          const lobes = [
            [-rPx * 0.42, rPx * 0.12, rPx * 0.68],
            [rPx * 0.42, rPx * 0.14, rPx * 0.64],
            [0, -rPx * 0.22, rPx * 0.78]
          ];
          for (const [ox, oy, rr] of lobes) {
            const gr = ctx.createRadialGradient(pCr[0] + ox - rr * 0.3, pCr[1] + oy - rr * 0.35, 1, pCr[0] + ox, pCr[1] + oy, rr);
            gr.addColorStop(0, "#fff1f6"); gr.addColorStop(0.55, "#f9a8c9"); gr.addColorStop(1, "#d45c8a");
            ctx.beginPath(); ctx.arc(pCr[0] + ox, pCr[1] + oy, rr, 0, Math.PI * 2);
            ctx.fillStyle = gr; ctx.fill();
            ctx.strokeStyle = "rgba(157, 23, 77, 0.32)"; ctx.lineWidth = 0.65; ctx.stroke();
          }
        } else if (spType === "垂柳") {
          // Weeping Willow: Broad Arching Umbrella Dome + Flowing Vertical Pendulous Frond Curtain!
          const pTr = cm.project(it.x, it.y, it.r * 0.95);
          const pCr = cm.project(it.x, it.y, it.r * 1.50);
          if (!pTr || !pCr) continue;
          const rPx = Math.max(6.8, (it.r * 1.24 * focalPx) / pCr[2]);
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(pTr[0], pTr[1]);
          ctx.strokeStyle = "#6e5540"; ctx.lineWidth = Math.max(2.2, rPx * 0.20); ctx.lineCap = "round"; ctx.stroke();
          // Arching umbrella silhouette draping downward toward the ground
          const gr = ctx.createRadialGradient(pCr[0] - rPx * 0.25, pCr[1] - rPx * 0.4, 1, pCr[0], pCr[1], rPx * 1.25);
          gr.addColorStop(0, "#d4f0b2"); gr.addColorStop(0.58, "#88c274"); gr.addColorStop(1, "#4a7f4c");
          ctx.beginPath();
          ctx.arc(pCr[0], pCr[1], rPx, Math.PI, 0);
          ctx.lineTo(pCr[0] + rPx * 1.06, base[1] - rPx * 0.14);
          // Scalloped hanging willow curtain hem
          const segs = 6;
          for (let s = segs - 1; s >= 0; s--) {
            const xEnd = pCr[0] - rPx * 1.06 + (2 * rPx * 1.06 * s) / segs;
            const xMid = xEnd + (rPx * 1.06) / segs;
            ctx.quadraticCurveTo(xMid, base[1] + rPx * 0.08, xEnd, base[1] - rPx * 0.16);
          }
          ctx.closePath();
          ctx.fillStyle = gr; ctx.fill();
          ctx.strokeStyle = "rgba(42, 82, 46, 0.45)"; ctx.lineWidth = 0.75; ctx.stroke();
          // Delicate weeping willow vertical frond lines
          ctx.save();
          ctx.strokeStyle = "rgba(232, 250, 210, 0.45)"; ctx.lineWidth = 0.7;
          for (let k = -3; k <= 3; k++) {
            const fx = pCr[0] + k * rPx * 0.28;
            ctx.beginPath();
            ctx.moveTo(fx, pCr[1] - rPx * 0.45);
            ctx.quadraticCurveTo(fx + k * 0.8, pCr[1] + rPx * 0.2, fx + k * 1.4, base[1] - rPx * 0.14);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          // Default 圆冠 (Broadleaf Plane / Oak): Sculpted Multi-Lobe Volumetric Spherical Architectural Canopy
          const pTr = cm.project(it.x, it.y, it.r * 0.92);
          const pCr = cm.project(it.x, it.y, it.r * 1.55);
          if (!pTr || !pCr) continue;
          const rPx = Math.max(6.2, (it.r * 1.05 * focalPx) / pCr[2]);
          ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(pTr[0], pTr[1]);
          ctx.strokeStyle = "#765740"; ctx.lineWidth = Math.max(2.2, rPx * 0.22); ctx.lineCap = "round"; ctx.stroke();
          // Subtle shadow base lobe + bright sunlit crown dome
          const lobes = [
            [-rPx * 0.32, rPx * 0.14, rPx * 0.72, "#7ab872", "#34693a"],
            [rPx * 0.34, rPx * 0.16, rPx * 0.68, "#6ead67", "#2e5f34"],
            [0, -rPx * 0.14, rPx * 0.86, "#aedc9e", "#427c47"]
          ];
          for (const [ox, oy, rr, c0, c1] of lobes) {
            const gr = ctx.createRadialGradient(pCr[0] + ox - rr * 0.32, pCr[1] + oy - rr * 0.36, 1, pCr[0] + ox, pCr[1] + oy, rr);
            gr.addColorStop(0, c0); gr.addColorStop(1, c1);
            ctx.beginPath(); ctx.arc(pCr[0] + ox, pCr[1] + oy, rr, 0, Math.PI * 2);
            ctx.fillStyle = gr; ctx.fill();
            ctx.strokeStyle = "rgba(32, 66, 36, 0.38)"; ctx.lineWidth = 0.7; ctx.stroke();
          }
        }
        continue;
      }

      const out = it.outer;
      const n = out.length;
      if (n < 3) continue;

      // Exact MapToNap Demolished Building: 3D Green Dashed Wireframe Cage + Floating White "拆除" Tag!
      if (it.isDemolished) {
        const gPts = [], rPts = [];
        let ok = true;
        for (let k = 0; k < n; k++) {
          const gp = cm.project(out[k][0], out[k][1], 0.2);
          const rp = cm.project(out[k][0], out[k][1], it.hM);
          if (!gp || !rp) { ok = false; break; }
          gPts.push(gp); rPts.push(rp);
        }
        if (!ok) continue;
        // Translucent mint ground plot
        ctx.save();
        ctx.beginPath();
        gPts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
        ctx.closePath();
        ctx.fillStyle = "rgba(68, 168, 84, 0.16)"; ctx.fill();
        ctx.strokeStyle = "#2f7a38"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]); ctx.stroke();
        // Vertical dashed green cage struts + dashed top roof rim
        ctx.beginPath();
        for (let k = 0; k < n; k++) {
          ctx.moveTo(gPts[k][0], gPts[k][1]); ctx.lineTo(rPts[k][0], rPts[k][1]);
        }
        rPts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
        ctx.closePath();
        ctx.strokeStyle = "rgba(47, 122, 56, 0.78)"; ctx.lineWidth = 1.05; ctx.setLineDash([3, 3]); ctx.stroke();
        ctx.restore();

        const topC = cm.project(it.cx, it.cy, it.hM + 3);
        if (topC) pill3D(ctx, "拆除", topC[0], topC[1], "#ffffff", "#2f7a38", "#2f7a38");
        if (hitCacheOut) hitCacheOut.push({ idx: it.idx, poly: gPts });
        continue;
      }

      // Project Base & Roof Vertices
      const gPts = [], rPts = [];
      let ok = true;
      for (let k = 0; k < n; k++) {
        const gp = cm.project(out[k][0], out[k][1], 0);
        const rp = cm.project(out[k][0], out[k][1], it.hM);
        if (!gp || !rp) { ok = false; break; }
        gPts.push(gp); rPts.push(rp);
      }
      if (!ok) continue;

      const isRedAccent = it.isSelected || it.isHovered || it.isEdited || it.type === "new";
      const creaseCol = it.isSelected || it.isHovered ? "#d9382e" : it.type === "new" ? "#e53935" : "#aba9a2";

      // Draw Visible Front-Facing Extruded Walls (backface-culled by 2D screen cross-product!)
      for (let k = 0; k < n; k++) {
        const k2 = (k + 1) % n;
        const p0 = out[k], p1 = out[k2];
        // Outward wall normal in world XY
        const exW = p1[0] - p0[0], eyW = p1[1] - p0[1];
        const eLen = Math.hypot(exW, eyW) || 1;
        const nx = eyW / eLen, ny = -exW / eLen;
        // Check facing camera: dot(normal, eye - wallMid) > 0
        const midX = (p0[0] + p1[0]) * 0.5, midY = (p0[1] + p1[1]) * 0.5;
        const viewDot = nx * (cm.ex - midX) + ny * (cm.ey - midY);
        // Handle both CW & CCW footprints gracefully via screen-space quad orientation if needed
        const q0 = gPts[k], q1 = gPts[k2], q2 = rPts[k2], q3 = rPts[k];
        const cross2 = (q1[0] - q0[0]) * (q3[1] - q0[1]) - (q1[1] - q0[1]) * (q3[0] - q0[0]);
        if (cross2 > 0 && viewDot < -5) continue;

        const sunDot = Math.max(-1, Math.min(1, nx * lx + ny * ly));
        let fillWall;
        if (it.isHovered) fillWall = sunDot > 0 ? "#f4a9a5" : "#e58883";
        else if (it.isSelected || it.isEdited) fillWall = sunDot > 0 ? "#f6c1be" : "#e4a29e";
        else if (it.type === "new") fillWall = sunDot > 0 ? "#3f3f46" : "#27272a";
        else {
          // Pure MapToNap Architectural White-Clay Matte Diffuse Shading!
          const lum = Math.round(202 + (sunDot * 0.5 + 0.5) * 32); // 202..234
          fillWall = `rgb(${lum}, ${lum - 1}, ${lum - 5})`;
        }

        ctx.beginPath();
        ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]); ctx.lineTo(q3[0], q3[1]);
        ctx.closePath();
        ctx.fillStyle = fillWall; ctx.fill();
        ctx.strokeStyle = creaseCol; ctx.lineWidth = isRedAccent ? 0.95 : 0.55; ctx.stroke();
      }

      // Draw Crisp Roof Polygon (with exact Courtyard Holes via evenodd!)
      ctx.beginPath();
      rPts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
      ctx.closePath();
      if (it.inners && it.inners.length) {
        for (const inn of it.inners) {
          const ir = [];
          let iok = true;
          for (const p of inn) { const pr = cm.project(p[0], p[1], it.hM); if (!pr) { iok = false; break; } ir.push(pr); }
          if (iok && ir.length >= 3) {
            ir.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
            ctx.closePath();
          }
        }
      }
      ctx.fillStyle = it.isHovered ? "#f9c5c2" : (it.isSelected || it.isEdited) ? "#fbd6d4" : it.type === "new" ? "#52525b" : "#f4f3ef";
      ctx.fill("evenodd");
      ctx.strokeStyle = creaseCol;
      ctx.lineWidth = isRedAccent ? 1.35 : 0.65;
      ctx.stroke();

      // Floating pill badge on edited buildings or new blocks
      if (it.isEdited || it.type === "new") {
        const topC = cm.project(it.cx, it.cy, it.hM + 4);
        if (topC) {
          pill3D(ctx, it.type === "new" ? `新体块 · ${it.floors}层` : `${it.floors}层 · ${Math.round(it.hM)}m`, topC[0], topC[1], "#e53935", "#ffffff", null);
        }
      }

      if (hitCacheOut && it.type === "bldg") {
        hitCacheOut.push({ idx: it.idx, poly: rPts });
      }
    }

    // Subtle film grain if enabled
    if (grainOn && grainPat) {
      ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = grainPat; ctx.fillRect(0, 0, w, h); ctx.restore();
    }

    // Exact MapToNap Top-Left Title Typography
    ctx.save();
    ctx.font = "800 30px Inter, 'Noto Sans SC', sans-serif";
    ctx.fillStyle = "#18181b"; ctx.textAlign = "left";
    ctx.strokeStyle = "rgba(255,255,255,0.94)"; ctx.lineWidth = 5; ctx.lineJoin = "round";
    ctx.strokeText(titleMain, 24, 42); ctx.fillText(titleMain, 24, 42);
    ctx.font = "600 12.5px Inter, 'Noto Sans SC', sans-serif";
    ctx.fillStyle = "#52525b";
    ctx.strokeText(titleSub, 24, 63); ctx.fillText(titleSub, 24, 63);
    ctx.restore();

    // Floating MapToNap Onboarding Pill Hint (matching step_59_shot_2_study08_initial.png!)
    if (showHint) {
      pill3D(ctx, "✦ 点一栋建筑改它的高度，拖动旋转 3D 素模，或切换到「街道」关闭一条街", w * 0.5, 92, "rgba(255,255,255,0.96)", "#18181b", "rgba(0,0,0,0.12)");
    }

    // Bottom-left 3D Orbit Controls Hint + Bottom-right Attribution
    ctx.save();
    ctx.font = "600 10.5px Inter, 'Noto Sans SC', sans-serif";
    ctx.fillStyle = "#71717a"; ctx.textAlign = "left";
    ctx.fillText("🖱️ 左键拖拽 360° 旋转俯仰 · Shift 拖拽平移 · 滚轮缩放 3D 素模", 22, h - 12);
    ctx.textAlign = "right";
    ctx.font = "500 10px Inter, 'JetBrains Mono', sans-serif";
    ctx.fillText("LandNap 3D Massing Sandbox · © OpenStreetMap · Google Maps", w - 22, h - 12);
    ctx.restore();

    return cm;
  }

  function pickBuildingFromCache(hitCache, sx, sy) {
    // Search in reverse (frontmost rendered building first!)
    for (let i = hitCache.length - 1; i >= 0; i--) {
      if (pointInPoly2D(sx, sy, hitCache[i].poly)) return hitCache[i].idx;
    }
    return -1;
  }

  NS.WHATIF_3D = {
    createCamera,
    buildCameraMath,
    renderWhatIf3D,
    pickBuildingFromCache
  };
})(window.LandNap);
